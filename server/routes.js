const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { JWT_SECRET, authenticateToken } = require('./auth');

// --- AUTH ROUTER ---

// Register
router.post('/auth/register', async (req, res) => {
  const { username, password, display_name } = req.body;

  if (!username || !password || !display_name) {
    return res.status(400).json({ error: 'Username, password, and display name are required' });
  }

  const normalizedUsername = username.trim().toLowerCase();

  try {
    // Check if user exists
    const existingUser = await db.get('SELECT id FROM users WHERE username = ?', [normalizedUsername]);
    if (existingUser) {
      return res.status(400).json({ error: 'Username is already taken' });
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);
    // Create random gradient/color avatar or simple UI avatar
    const randomSeed = Math.floor(Math.random() * 1000);
    const avatarUrl = `https://api.dicebear.com/7.x/bottts/svg?seed=${randomSeed}`;

    const result = await db.run(
      'INSERT INTO users (username, password_hash, display_name, avatar_url, bio) VALUES (?, ?, ?, ?, ?)',
      [normalizedUsername, passwordHash, display_name.trim(), avatarUrl, 'Hello, I am new here!']
    );

    const token = jwt.sign({ id: result.id, username: normalizedUsername }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: result.id,
        username: normalizedUsername,
        display_name: display_name.trim(),
        avatar_url: avatarUrl,
        bio: 'Hello, I am new here!'
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error occurred during registration' });
  }
});

// Login
router.post('/auth/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  const normalizedUsername = username.trim().toLowerCase();

  try {
    const user = await db.get('SELECT * FROM users WHERE username = ?', [normalizedUsername]);
    if (!user) {
      return res.status(400).json({ error: 'Invalid username or password' });
    }

    const isMatch = bcrypt.compareSync(password, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid username or password' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        bio: user.bio
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error occurred during login' });
  }
});

// Get current user profile
router.get('/auth/me', authenticateToken, async (req, res) => {
  try {
    const user = await db.get(
      'SELECT id, username, display_name, bio, avatar_url, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error retrieving user details' });
  }
});


// --- POSTS ROUTER ---

// Get all posts or followed posts
router.get('/posts', authenticateToken, async (req, res) => {
  const { filter } = req.query; // 'following' or 'all'
  
  try {
    let query = `
      SELECT 
        p.id, p.content, p.image_url, p.created_at, p.user_id,
        u.display_name, u.username, u.avatar_url,
        (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as likes_count,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comments_count,
        EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
    `;

    const params = [req.user.id];

    if (filter === 'following') {
      query += ` WHERE p.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?) OR p.user_id = ? `;
      params.push(req.user.id, req.user.id);
    }

    query += ` ORDER BY p.created_at DESC `;

    const posts = await db.all(query, params);
    res.json(posts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to retrieve posts' });
  }
});

// Create a post
router.post('/posts', authenticateToken, async (req, res) => {
  const { content, image_url } = req.body;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Post content cannot be empty' });
  }

  try {
    const result = await db.run(
      'INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)',
      [req.user.id, content.trim(), image_url ? image_url.trim() : null]
    );

    const newPost = await db.get(`
      SELECT 
        p.id, p.content, p.image_url, p.created_at, p.user_id,
        u.display_name, u.username, u.avatar_url,
        0 as likes_count,
        0 as comments_count,
        0 as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `, [result.id]);

    res.status(201).json(newPost);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create post' });
  }
});

// Like a post
router.post('/posts/:id/like', authenticateToken, async (req, res) => {
  const postId = req.params.id;
  try {
    // Check if already liked
    const existingLike = await db.get('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?', [postId, req.user.id]);
    if (existingLike) {
      return res.status(400).json({ error: 'Post already liked' });
    }

    await db.run('INSERT INTO likes (post_id, user_id) VALUES (?, ?)', [postId, req.user.id]);
    res.json({ message: 'Post liked successfully', is_liked: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to like post' });
  }
});

// Unlike a post
router.post('/posts/:id/unlike', authenticateToken, async (req, res) => {
  const postId = req.params.id;
  try {
    await db.run('DELETE FROM likes WHERE post_id = ? AND user_id = ?', [postId, req.user.id]);
    res.json({ message: 'Post unliked successfully', is_liked: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to unlike post' });
  }
});


// --- COMMENTS ROUTER ---

// Get comments for a post
router.get('/posts/:id/comments', authenticateToken, async (req, res) => {
  const postId = req.params.id;
  try {
    const comments = await db.all(`
      SELECT 
        c.id, c.content, c.created_at, c.user_id,
        u.display_name, u.username, u.avatar_url
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC
    `, [postId]);
    res.json(comments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to retrieve comments' });
  }
});

// Create a comment
router.post('/posts/:id/comments', authenticateToken, async (req, res) => {
  const postId = req.params.id;
  const { content } = req.body;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Comment content cannot be empty' });
  }

  try {
    const result = await db.run(
      'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
      [postId, req.user.id, content.trim()]
    );

    const newComment = await db.get(`
      SELECT 
        c.id, c.content, c.created_at, c.user_id,
        u.display_name, u.username, u.avatar_url
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `, [result.id]);

    res.status(201).json(newComment);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to add comment' });
  }
});


// --- USER & FOLLOW ROUTER ---

// Explore users
router.get('/users/explore', authenticateToken, async (req, res) => {
  try {
    // Returns other users and flags if following
    const users = await db.all(`
      SELECT 
        u.id, u.username, u.display_name, u.bio, u.avatar_url,
        EXISTS(SELECT 1 FROM follows f WHERE f.following_id = u.id AND f.follower_id = ?) as is_following
      FROM users u
      WHERE u.id != ?
      ORDER BY u.created_at DESC
    `, [req.user.id, req.user.id]);
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to retrieve users' });
  }
});

// Get user profile
router.get('/users/:id', authenticateToken, async (req, res) => {
  const userId = req.params.id;
  try {
    const profile = await db.get(`
      SELECT 
        u.id, u.username, u.display_name, u.bio, u.avatar_url, u.created_at,
        (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) as posts_count,
        (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) as followers_count,
        (SELECT COUNT(*) FROM follows f WHERE f.follower_id = u.id) as following_count,
        EXISTS(SELECT 1 FROM follows f WHERE f.following_id = u.id AND f.follower_id = ?) as is_following
      FROM users u
      WHERE u.id = ?
    `, [req.user.id, userId]);

    if (!profile) {
      return res.status(404).json({ error: 'User not found' });
    }

    const posts = await db.all(`
      SELECT 
        p.id, p.content, p.image_url, p.created_at, p.user_id,
        u.display_name, u.username, u.avatar_url,
        (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as likes_count,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comments_count,
        EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC
    `, [req.user.id, userId]);

    res.json({ profile, posts });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to retrieve profile details' });
  }
});

// Update profile
router.put('/users/profile', authenticateToken, async (req, res) => {
  const { display_name, bio, avatar_url } = req.body;

  if (!display_name || !display_name.trim()) {
    return res.status(400).json({ error: 'Display name is required' });
  }

  try {
    await db.run(
      'UPDATE users SET display_name = ?, bio = ?, avatar_url = ? WHERE id = ?',
      [display_name.trim(), bio ? bio.trim() : null, avatar_url ? avatar_url.trim() : null, req.user.id]
    );

    const updatedUser = await db.get(
      'SELECT id, username, display_name, bio, avatar_url FROM users WHERE id = ?',
      [req.user.id]
    );

    res.json({ message: 'Profile updated successfully', user: updatedUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Follow user
router.post('/users/:id/follow', authenticateToken, async (req, res) => {
  const followingId = parseInt(req.params.id);
  const followerId = req.user.id;

  if (followerId === followingId) {
    return res.status(400).json({ error: 'You cannot follow yourself' });
  }

  try {
    // Check if already followed
    const existingFollow = await db.get('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', [followerId, followingId]);
    if (existingFollow) {
      return res.status(400).json({ error: 'Already following this user' });
    }

    await db.run('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)', [followerId, followingId]);
    res.json({ message: 'User followed successfully', is_following: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to follow user' });
  }
});

// Unfollow user
router.post('/users/:id/unfollow', authenticateToken, async (req, res) => {
  const followingId = parseInt(req.params.id);
  const followerId = req.user.id;

  try {
    await db.run('DELETE FROM follows WHERE follower_id = ? AND following_id = ?', [followerId, followingId]);
    res.json({ message: 'User unfollowed successfully', is_following: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to unfollow user' });
  }
});

module.exports = router;
