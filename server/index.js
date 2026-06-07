const express = require('express');
const cors = require('cors');
const path = require('path');
const apiRoutes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS for frontend API calls
app.use(cors());

// Support JSON/urlencoded parsing
app.use(express.json({ limit: '10mb' })); // Support Base64 images in body
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../public')));

// Mount API routes
app.use('/api', apiRoutes);

// Catch-all to serve index.html for SPA router
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(` VibeNet backend running on port ${PORT} `);
  console.log(` URL: http://localhost:${PORT}           `);
  console.log(`=========================================`);
});
