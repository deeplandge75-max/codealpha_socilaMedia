/**
 * VibeNet - Client Application Logic
 */

const API_URL = '/api';

class VibeNetApp {
  constructor() {
    this.token = localStorage.getItem('token') || null;
    this.user = null;
    this.currentTab = 'feed';
    this.feedFilter = 'all'; // 'all' or 'following'
    
    // Active profiles
    this.activeProfileId = null;
    this.viewedProfile = null;
    
    // Previews/base64 cache
    this.postImageBase64 = null;
    this.editAvatarBase64 = null;

    // DOM bindings
    this.bindEvents();
  }

  bindEvents() {
    // Auth Forms
    document.getElementById('login-form').addEventListener('submit', (e) => this.handleLogin(e));
    document.getElementById('register-form').addEventListener('submit', (e) => this.handleRegister(e));
    
    document.getElementById('switch-to-register').addEventListener('click', (e) => {
      e.preventDefault();
      this.toggleAuthForms('register');
    });
    document.getElementById('switch-to-login').addEventListener('click', (e) => {
      e.preventDefault();
      this.toggleAuthForms('login');
    });

    // Global Search
    const searchInput = document.getElementById('global-search');
    searchInput.addEventListener('input', (e) => this.handleSearch(e.target.value));
  }

  // Toast System
  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle';
    if (type === 'error') iconName = 'alert-triangle';

    toast.innerHTML = `
      <i data-lucide="${iconName}"></i>
      <span>${message}</span>
    `;
    
    container.appendChild(toast);
    lucide.createIcons(); // Render toast icon

    // Fade out and remove
    setTimeout(() => {
      toast.classList.add('fade-out');
      toast.addEventListener('animationend', () => {
        toast.remove();
      });
    }, 3000);
  }

  // Helper for requests
  async fetchAPI(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong');
      }

      return data;
    } catch (err) {
      this.showToast(err.message, 'error');
      if (err.message === 'Invalid or expired token' || err.message === 'Access token required') {
        this.logout();
      }
      throw err;
    }
  }

  // Initialization
  async init() {
    if (this.token) {
      try {
        this.user = await this.fetchAPI('/auth/me');
        this.showApp();
        this.switchTab('feed');
        this.loadSuggestions();
      } catch (err) {
        console.error('Failed token validation:', err);
        this.logout();
      }
    } else {
      this.showAuth();
    }
    lucide.createIcons();
  }

  // Toggle visible sections
  showAuth() {
    document.getElementById('auth-section').classList.remove('hidden');
    document.getElementById('app-section').classList.add('hidden');
  }

  showApp() {
    document.getElementById('auth-section').classList.add('hidden');
    document.getElementById('app-section').classList.remove('hidden');

    // Populate header & sidebar user profile details
    document.getElementById('header-avatar').src = this.user.avatar_url;
    document.getElementById('header-display-name').textContent = this.user.display_name;
    document.getElementById('creator-avatar').src = this.user.avatar_url;

    // Fetch quick stats for sidebar
    this.refreshSidebarStats();
  }

  async refreshSidebarStats() {
    if (!this.user) return;
    try {
      const { profile } = await this.fetchAPI(`/users/${this.user.id}`);
      document.getElementById('sidebar-followers-count').textContent = profile.followers_count;
      document.getElementById('sidebar-following-count').textContent = profile.following_count;
    } catch (err) {
      console.error('Failed to get sidebar stats', err);
    }
  }

  // Toggle Auth Forms (Login / Register)
  toggleAuthForms(formType) {
    const loginForm = document.getElementById('login-form-container');
    const registerForm = document.getElementById('register-form-container');

    if (formType === 'register') {
      loginForm.classList.remove('active');
      registerForm.classList.add('active');
    } else {
      registerForm.classList.remove('active');
      loginForm.classList.add('active');
    }
    lucide.createIcons();
  }

  // Handle Login submission
  async handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;

    try {
      const data = await this.fetchAPI('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });

      this.token = data.token;
      this.user = data.user;
      localStorage.setItem('token', data.token);

      this.showToast('Logged in successfully!', 'success');
      this.showApp();
      this.switchTab('feed');
      this.loadSuggestions();
      
      // Clear forms
      document.getElementById('login-form').reset();
    } catch (err) {
      console.error(err);
    }
  }

  // Handle Register submission
  async handleRegister(e) {
    e.preventDefault();
    const display_name = document.getElementById('register-display-name').value;
    const username = document.getElementById('register-username').value;
    const password = document.getElementById('register-password').value;

    try {
      const data = await this.fetchAPI('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ display_name, username, password })
      });

      this.token = data.token;
      this.user = data.user;
      localStorage.setItem('token', data.token);

      this.showToast('Account created successfully!', 'success');
      this.showApp();
      this.switchTab('feed');
      this.loadSuggestions();

      document.getElementById('register-form').reset();
    } catch (err) {
      console.error(err);
    }
  }

  logout() {
    this.token = null;
    this.user = null;
    localStorage.removeItem('token');
    this.showAuth();
    this.showToast('Logged out successfully.', 'info');
  }

  // SPA Tab Routing
  switchTab(tabName) {
    this.currentTab = tabName;

    // Update nav classes
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    
    // Hide all panes
    document.querySelectorAll('.tab-pane').forEach(el => el.classList.remove('active'));

    if (tabName === 'feed') {
      document.getElementById('nav-feed').classList.add('active');
      document.getElementById('tab-feed').classList.add('active');
      this.loadFeed();
    } else if (tabName === 'explore') {
      document.getElementById('nav-explore').classList.add('active');
      document.getElementById('tab-explore').classList.add('active');
      this.loadExplore();
    } else if (tabName === 'profile') {
      document.getElementById('nav-profile').classList.add('active');
      document.getElementById('tab-profile').classList.add('active');
    }
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
    lucide.createIcons();
  }

  // ==========================================================================
  // FEED ACTIONS & VIEWS
  // ==========================================================================
  
  changeFeedFilter(filter) {
    this.feedFilter = filter;
    
    const allTab = document.getElementById('feed-tab-all');
    const followingTab = document.getElementById('feed-tab-following');

    if (filter === 'all') {
      allTab.classList.add('active');
      followingTab.classList.remove('active');
    } else {
      followingTab.classList.add('active');
      allTab.classList.remove('active');
    }
    
    this.loadFeed();
  }

  async loadFeed() {
    const container = document.getElementById('posts-container');
    container.innerHTML = `
      <div class="shimmer-placeholder">
        <div class="shimmer-avatar"></div>
        <div class="shimmer-lines">
          <div class="shimmer-line"></div>
          <div class="shimmer-line short"></div>
        </div>
      </div>
    `;

    try {
      const posts = await this.fetchAPI(`/posts?filter=${this.feedFilter}`);
      this.renderPosts(posts, container);
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><i data-lucide="alert-circle"></i><h3>Failed to load feed</h3><p>Please try again later.</p></div>`;
      lucide.createIcons();
    }
  }

  // Handle post image select and convert to base64
  handlePostImageSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) { // 2MB Limit
      this.showToast('Image size should be less than 2MB', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      this.postImageBase64 = e.target.result;
      
      const previewImg = document.getElementById('post-image-preview');
      const previewContainer = document.getElementById('post-image-preview-container');
      
      previewImg.src = e.target.result;
      previewContainer.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  }

  promptImageUrl() {
    const url = prompt('Enter a direct image URL:');
    if (url && url.trim()) {
      this.postImageBase64 = url.trim();
      const previewImg = document.getElementById('post-image-preview');
      const previewContainer = document.getElementById('post-image-preview-container');
      
      previewImg.src = url.trim();
      previewContainer.classList.remove('hidden');
    }
  }

  removePostImagePreview() {
    this.postImageBase64 = null;
    document.getElementById('post-image-file').value = '';
    document.getElementById('post-image-preview-container').classList.add('hidden');
  }

  async createPost() {
    const input = document.getElementById('post-input');
    const content = input.value;

    if (!content.trim() && !this.postImageBase64) {
      this.showToast('Please type some text or add an image!', 'error');
      return;
    }

    try {
      const newPost = await this.fetchAPI('/posts', {
        method: 'POST',
        body: JSON.stringify({
          content,
          image_url: this.postImageBase64
        })
      });

      this.showToast('Vibe published!', 'success');
      input.value = '';
      this.removePostImagePreview();
      
      // reload feed or append new post to top
      if (this.currentTab === 'feed') {
        this.loadFeed();
      }
      this.refreshSidebarStats();
    } catch (err) {
      console.error(err);
    }
  }

  focusPostInput() {
    this.switchTab('feed');
    document.getElementById('post-input').focus();
  }

  // Like / Unlike Post (Optimistic UI Update)
  async toggleLike(postId, btn) {
    const isLiked = btn.classList.contains('liked');
    const likeIcon = btn.querySelector('i');
    const likeCountSpan = btn.querySelector('.like-count');
    
    let currentLikes = parseInt(likeCountSpan.textContent);

    // Optimistic Update
    if (isLiked) {
      btn.classList.remove('liked');
      likeCountSpan.textContent = Math.max(0, currentLikes - 1);
      btn.innerHTML = `<i data-lucide="heart"></i> <span class="like-count">${Math.max(0, currentLikes - 1)}</span>`;
    } else {
      btn.classList.add('liked');
      likeCountSpan.textContent = currentLikes + 1;
      btn.innerHTML = `<i data-lucide="heart" fill="#f43f5e"></i> <span class="like-count">${currentLikes + 1}</span>`;
    }
    lucide.createIcons();

    try {
      const endpoint = isLiked ? `/posts/${postId}/unlike` : `/posts/${postId}/like`;
      await this.fetchAPI(endpoint, { method: 'POST' });
    } catch (err) {
      // Revert on error
      if (isLiked) {
        btn.classList.add('liked');
        btn.innerHTML = `<i data-lucide="heart" fill="#f43f5e"></i> <span class="like-count">${currentLikes}</span>`;
      } else {
        btn.classList.remove('liked');
        btn.innerHTML = `<i data-lucide="heart"></i> <span class="like-count">${currentLikes}</span>`;
      }
      lucide.createIcons();
    }
  }

  // Renders a list of posts into target container
  renderPosts(posts, container) {
    if (posts.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <i data-lucide="inbox"></i>
          <h3>No vibes here yet</h3>
          <p>Be the first to share your thoughts, or follow more people!</p>
        </div>
      `;
      lucide.createIcons();
      return;
    }

    container.innerHTML = '';
    
    posts.forEach(post => {
      const formattedDate = this.formatTimeAgo(post.created_at);
      const postEl = document.createElement('article');
      postEl.className = 'card post-card glass';
      
      const likeFill = post.is_liked ? 'fill="#f43f5e"' : '';
      const likeClass = post.is_liked ? 'liked' : '';

      postEl.innerHTML = `
        <div class="post-header">
          <div class="post-author-info cursor-pointer" onclick="app.viewUserProfile(${post.user_id})">
            <img class="avatar-sm" src="${post.avatar_url}" alt="${post.display_name}">
            <div class="post-author-details">
              <span class="post-author-name">${post.display_name}</span>
              <div class="post-meta-row">
                <span class="username">@${post.username}</span>
                <span class="post-time">• ${formattedDate}</span>
              </div>
            </div>
          </div>
        </div>
        <div class="post-content-area">
          <p class="post-text">${this.escapeHTML(post.content)}</p>
          ${post.image_url ? `
            <div class="post-image">
              <img src="${post.image_url}" alt="Post image" loading="lazy">
            </div>
          ` : ''}
        </div>
        <div class="post-footer">
          <button class="post-action-btn ${likeClass}" onclick="app.toggleLike(${post.id}, this)">
            <i data-lucide="heart" ${likeFill}></i>
            <span class="like-count">${post.likes_count}</span>
          </button>
          
          <button class="post-action-btn" id="comment-toggle-${post.id}" onclick="app.toggleComments(${post.id})">
            <i data-lucide="message-square"></i>
            <span class="comment-count">${post.comments_count}</span>
          </button>
        </div>
        
        <!-- Comments Drawer -->
        <div class="comments-section" id="comments-section-${post.id}">
          <form onsubmit="app.addComment(event, ${post.id})" class="comment-input-row">
            <img src="${this.user.avatar_url}" alt="Avatar">
            <input type="text" id="comment-input-${post.id}" placeholder="Write a comment..." required>
            <button type="submit" class="btn btn-primary btn-sm"><i data-lucide="send"></i></button>
          </form>
          <div class="comments-list" id="comments-list-${post.id}">
            <!-- Loaded on demand -->
          </div>
        </div>
      `;
      
      container.appendChild(postEl);
    });

    lucide.createIcons();
  }

  // ==========================================================================
  // COMMENT ACTIONS
  // ==========================================================================

  async toggleComments(postId) {
    const section = document.getElementById(`comments-section-${postId}`);
    const toggleBtn = document.getElementById(`comment-toggle-${postId}`);
    const isOpen = section.classList.contains('open');

    if (isOpen) {
      section.classList.remove('open');
      toggleBtn.classList.remove('comment-active');
    } else {
      section.classList.add('open');
      toggleBtn.classList.add('comment-active');
      await this.loadComments(postId);
    }
  }

  async loadComments(postId) {
    const list = document.getElementById(`comments-list-${postId}`);
    list.innerHTML = `<div class="no-comments-placeholder">Loading comments...</div>`;

    try {
      const comments = await this.fetchAPI(`/posts/${postId}/comments`);
      
      if (comments.length === 0) {
        list.innerHTML = `<div class="no-comments-placeholder">No comments yet. Start the conversation!</div>`;
        return;
      }

      list.innerHTML = '';
      comments.forEach(comment => {
        const commentRow = document.createElement('div');
        commentRow.className = 'comment-row';
        commentRow.innerHTML = `
          <img src="${comment.avatar_url}" alt="${comment.display_name}" class="cursor-pointer" onclick="app.viewUserProfile(${comment.user_id})">
          <div class="comment-content-box">
            <div class="comment-meta">
              <span class="comment-author cursor-pointer" onclick="app.viewUserProfile(${comment.user_id})">${comment.display_name} <span class="username">@${comment.username}</span></span>
              <span class="comment-time">${this.formatTimeAgo(comment.created_at)}</span>
            </div>
            <p class="comment-text">${this.escapeHTML(comment.content)}</p>
          </div>
        `;
        list.appendChild(commentRow);
      });
      lucide.createIcons();
    } catch (err) {
      list.innerHTML = `<div class="no-comments-placeholder" style="color: #ef4444;">Failed to load comments</div>`;
    }
  }

  async addComment(event, postId) {
    event.preventDefault();
    const input = document.getElementById(`comment-input-${postId}`);
    const content = input.value;

    if (!content.trim()) return;

    try {
      const newComment = await this.fetchAPI(`/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content })
      });

      this.showToast('Comment added!', 'success');
      input.value = '';

      // Increment count on UI
      const toggleBtn = document.getElementById(`comment-toggle-${postId}`);
      const countSpan = toggleBtn.querySelector('.comment-count');
      countSpan.textContent = parseInt(countSpan.textContent) + 1;

      // Reload comments list
      await this.loadComments(postId);
    } catch (err) {
      console.error(err);
    }
  }

  // ==========================================================================
  // PROFILE ACTIONS
  // ==========================================================================

  viewCurrentUserProfile() {
    this.viewUserProfile(this.user.id);
  }

  async viewUserProfile(userId) {
    this.switchTab('profile');
    this.activeProfileId = userId;
    
    // Hide buttons initially
    document.getElementById('profile-edit-btn').classList.add('hidden');
    document.getElementById('profile-follow-btn').classList.add('hidden');
    document.getElementById('avatar-edit-btn').classList.add('hidden');

    try {
      const data = await this.fetchAPI(`/users/${userId}`);
      this.viewedProfile = data.profile;
      
      // Render details
      document.getElementById('profile-avatar').src = data.profile.avatar_url;
      document.getElementById('profile-display-name').textContent = data.profile.display_name;
      document.getElementById('profile-username').textContent = `@${data.profile.username}`;
      document.getElementById('profile-bio').textContent = data.profile.bio || 'This user has not written a bio yet.';
      
      document.getElementById('profile-posts-count').textContent = data.profile.posts_count;
      document.getElementById('profile-followers-count').textContent = data.profile.followers_count;
      document.getElementById('profile-following-count').textContent = data.profile.following_count;

      // Determine follow or edit profile button
      if (userId === this.user.id) {
        document.getElementById('profile-edit-btn').classList.remove('hidden');
        document.getElementById('avatar-edit-btn').classList.remove('hidden');
      } else {
        const followBtn = document.getElementById('profile-follow-btn');
        followBtn.classList.remove('hidden');
        
        if (data.profile.is_following) {
          followBtn.textContent = 'Unfollow';
          followBtn.className = 'btn btn-secondary';
        } else {
          followBtn.textContent = 'Follow';
          followBtn.className = 'btn btn-primary';
        }
      }

      // Render posts
      const postsContainer = document.getElementById('profile-posts-container');
      this.renderPosts(data.posts, postsContainer);
    } catch (err) {
      console.error(err);
    }
  }

  async toggleFollowProfile() {
    if (!this.viewedProfile) return;
    const isFollowing = this.viewedProfile.is_following;
    const followBtn = document.getElementById('profile-follow-btn');
    const followersSpan = document.getElementById('profile-followers-count');
    
    let currentFollowers = parseInt(followersSpan.textContent);

    // Optimistic Update
    if (isFollowing) {
      this.viewedProfile.is_following = false;
      followBtn.textContent = 'Follow';
      followBtn.className = 'btn btn-primary';
      followersSpan.textContent = Math.max(0, currentFollowers - 1);
    } else {
      this.viewedProfile.is_following = true;
      followBtn.textContent = 'Unfollow';
      followBtn.className = 'btn btn-secondary';
      followersSpan.textContent = currentFollowers + 1;
    }

    try {
      const endpoint = isFollowing ? `/users/${this.viewedProfile.id}/unfollow` : `/users/${this.viewedProfile.id}/follow`;
      await this.fetchAPI(endpoint, { method: 'POST' });
      this.refreshSidebarStats();
      this.loadSuggestions();
    } catch (err) {
      // Revert on error
      this.viewedProfile.is_following = isFollowing;
      if (isFollowing) {
        followBtn.textContent = 'Unfollow';
        followBtn.className = 'btn btn-secondary';
        followersSpan.textContent = currentFollowers;
      } else {
        followBtn.textContent = 'Follow';
        followBtn.className = 'btn btn-primary';
        followersSpan.textContent = currentFollowers;
      }
    }
  }

  // Profile Edit Modal
  openEditProfileModal() {
    if (!this.user) return;
    document.getElementById('edit-display-name').value = this.user.display_name;
    document.getElementById('edit-bio').value = this.user.bio || '';
    document.getElementById('edit-avatar-preview').src = this.user.avatar_url;
    
    this.editAvatarBase64 = this.user.avatar_url;
    document.getElementById('edit-profile-modal').classList.remove('hidden');
    lucide.createIcons();
  }

  closeEditProfileModal() {
    document.getElementById('edit-profile-modal').classList.add('hidden');
    document.getElementById('edit-avatar-file').value = '';
    this.editAvatarBase64 = null;
  }

  handleAvatarSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 1.5 * 1024 * 1024) { // 1.5MB Limit
      this.showToast('Avatar image should be less than 1.5MB', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      this.editAvatarBase64 = e.target.result;
      document.getElementById('edit-avatar-preview').src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  promptAvatarUrl() {
    const url = prompt('Enter a direct image URL for your avatar:');
    if (url && url.trim()) {
      this.editAvatarBase64 = url.trim();
      document.getElementById('edit-avatar-preview').src = url.trim();
    }
  }

  async saveProfile(event) {
    event.preventDefault();
    const display_name = document.getElementById('edit-display-name').value;
    const bio = document.getElementById('edit-bio').value;

    try {
      const data = await this.fetchAPI('/users/profile', {
        method: 'PUT',
        body: JSON.stringify({
          display_name,
          bio,
          avatar_url: this.editAvatarBase64
        })
      });

      this.showToast('Profile updated!', 'success');
      this.user = data.user;
      
      // Refresh user elements
      this.showApp();
      this.closeEditProfileModal();
      this.viewUserProfile(this.user.id);
    } catch (err) {
      console.error(err);
    }
  }

  // ==========================================================================
  // EXPLORE & SUGGESTION VIEWS
  // ==========================================================================

  async loadExplore() {
    const grid = document.getElementById('explore-users-grid');
    grid.innerHTML = `<div class="shimmer-placeholder" style="grid-column: 1/-1;"><div class="shimmer-lines"><div class="shimmer-line"></div></div></div>`;

    try {
      const users = await this.fetchAPI('/users/explore');
      
      if (users.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column: 1/-1;">
            <i data-lucide="users"></i>
            <h3>No other users</h3>
            <p>You are the only member on VibeNet so far!</p>
          </div>
        `;
        lucide.createIcons();
        return;
      }

      grid.innerHTML = '';
      users.forEach(u => {
        const card = document.createElement('div');
        card.className = 'card user-card glass glass-hover';
        
        const btnClass = u.is_following ? 'btn-secondary' : 'btn-primary';
        const btnText = u.is_following ? 'Unfollow' : 'Follow';

        card.innerHTML = `
          <img src="${u.avatar_url}" alt="${u.display_name}" class="cursor-pointer" onclick="app.viewUserProfile(${u.id})">
          <h4 class="cursor-pointer" onclick="app.viewUserProfile(${u.id})">${u.display_name}</h4>
          <span class="username">@${u.username}</span>
          <p class="bio">${this.escapeHTML(u.bio || 'Sharing vibes on VibeNet.')}</p>
          <button class="btn ${btnClass} btn-sm btn-block" onclick="app.toggleFollowExplore(${u.id}, this)">
            ${btnText}
          </button>
        `;
        grid.appendChild(card);
      });
      lucide.createIcons();
    } catch (err) {
      grid.innerHTML = `<div class="empty-state" style="grid-column: 1/-1;"><i data-lucide="alert-circle"></i><h3>Error loading users</h3></div>`;
      lucide.createIcons();
    }
  }

  async toggleFollowExplore(userId, btn) {
    const isFollowing = btn.textContent.trim() === 'Unfollow';
    
    if (isFollowing) {
      btn.textContent = 'Follow';
      btn.className = 'btn btn-primary btn-sm btn-block';
    } else {
      btn.textContent = 'Unfollow';
      btn.className = 'btn btn-secondary btn-sm btn-block';
    }

    try {
      const endpoint = isFollowing ? `/users/${userId}/unfollow` : `/users/${userId}/follow`;
      await this.fetchAPI(endpoint, { method: 'POST' });
      this.refreshSidebarStats();
    } catch (err) {
      // Revert
      if (isFollowing) {
        btn.textContent = 'Unfollow';
        btn.className = 'btn btn-secondary btn-sm btn-block';
      } else {
        btn.textContent = 'Follow';
        btn.className = 'btn btn-primary btn-sm btn-block';
      }
    }
  }

  async loadSuggestions() {
    const list = document.getElementById('suggested-users-list');
    list.innerHTML = `<div style="font-size:0.8rem; color:var(--text-muted);">Finding Vibers...</div>`;

    try {
      const users = await this.fetchAPI('/users/explore');
      
      // Pick up to 4 non-followed users
      const suggestions = users.filter(u => !u.is_following).slice(0, 4);

      if (suggestions.length === 0) {
        list.innerHTML = `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding: 12px 0;">All caught up! Following everyone.</div>`;
        return;
      }

      list.innerHTML = '';
      suggestions.forEach(u => {
        const row = document.createElement('div');
        row.className = 'suggestion-row';
        row.innerHTML = `
          <div style="display:flex; align-items:center; min-width:0; flex:1;">
            <img src="${u.avatar_url}" alt="${u.display_name}" class="cursor-pointer" onclick="app.viewUserProfile(${u.id})">
            <div class="suggestion-user-info">
              <span class="name cursor-pointer" onclick="app.viewUserProfile(${u.id})">${u.display_name}</span>
              <span class="username">@${u.username}</span>
            </div>
          </div>
          <button class="btn btn-primary btn-sm" style="padding: 4px 10px; font-size: 0.75rem; border-radius: 8px;" onclick="app.followFromSuggestions(${u.id})">
            Follow
          </button>
        `;
        list.appendChild(row);
      });
      lucide.createIcons();
    } catch (err) {
      list.innerHTML = `<div style="font-size:0.8rem; color:#ef4444;">Failed to load suggestions</div>`;
    }
  }

  async followFromSuggestions(userId) {
    try {
      await this.fetchAPI(`/users/${userId}/follow`, { method: 'POST' });
      this.showToast('Followed user!', 'success');
      this.refreshSidebarStats();
      this.loadSuggestions();
      if (this.currentTab === 'feed') this.loadFeed();
      if (this.currentTab === 'explore') this.loadExplore();
    } catch (err) {
      console.error(err);
    }
  }

  // Quick Client Search Filter
  handleSearch(query) {
    const q = query.trim().toLowerCase();
    
    if (this.currentTab === 'feed') {
      const posts = document.querySelectorAll('.post-card');
      posts.forEach(post => {
        const text = post.querySelector('.post-text').textContent.toLowerCase();
        const author = post.querySelector('.post-author-name').textContent.toLowerCase();
        const username = post.querySelector('.username').textContent.toLowerCase();

        if (text.includes(q) || author.includes(q) || username.includes(q)) {
          post.classList.remove('hidden');
        } else {
          post.classList.add('hidden');
        }
      });
    } else if (this.currentTab === 'explore') {
      const cards = document.querySelectorAll('.user-card');
      cards.forEach(card => {
        const name = card.querySelector('h4').textContent.toLowerCase();
        const username = card.querySelector('.username').textContent.toLowerCase();
        const bio = card.querySelector('.bio').textContent.toLowerCase();

        if (name.includes(q) || username.includes(q) || bio.includes(q)) {
          card.classList.remove('hidden');
        } else {
          card.classList.add('hidden');
        }
      });
    }
  }

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  // Escapes simple HTML tag injectors
  escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
      tag => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
      }[tag] || tag)
    );
  }

  // Friendly time ago strings
  formatTimeAgo(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    
    // Normalize timezone offsets to compare absolute time
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.max(1, Math.floor(diffMs / 1000));
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffSec < 60) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHour < 24) return `${diffHour}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }
}

// Global App Initialization
const app = new VibeNetApp();
window.addEventListener('DOMContentLoaded', () => app.init());
