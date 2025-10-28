const express = require('express');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-dev-secret';
const REFRESH_SECRET = process.env.REFRESH_SECRET || 'your-refresh-secret';

app.use(cors());
app.use(bodyParser.json());

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const DB_PATH = path.join(DATA_DIR, 'db.sqlite');
const db = new sqlite3.Database(DB_PATH);

function runAsync(sql, params=[]) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function allAsync(sql, params=[]) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function getAsync(sql, params=[]) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

// init tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE, password TEXT, role TEXT)`);
  db.run(`CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, imageUrl TEXT, audioUrl TEXT, createdAt TEXT)`);
  db.run(`CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id INTEGER, user TEXT, text TEXT, createdAt TEXT)`);

  // seed demo post if empty
  db.get('SELECT COUNT(*) as c FROM posts', (err, row) => {
    if (!err && row && row.c === 0) {
      const now = new Date().toISOString();
      db.run('INSERT INTO posts (title, body, imageUrl, audioUrl, createdAt) VALUES (?, ?, ?, ?, ?)', ['Welcome to Dagleaners', 'This is a demo post.', null, null, now]);
      db.run('INSERT INTO posts (title, body, imageUrl, audioUrl, createdAt) VALUES (?, ?, ?, ?, ?)', ['Daily Devotional', 'Be strong and courageous.', null, null, now]);
    }
  });

  // create a demo user (email: admin@demo.com, password: password)
  db.get('SELECT COUNT(*) as c FROM users', (err, row) => {
    if (!err && row && row.c === 0) {
      const id = uuidv4();
      const pw = bcrypt.hashSync('password', 10);
      db.run('INSERT INTO users (id, email, password, role) VALUES (?, ?, ?, ?)', [id, 'admin@demo.com', pw, 'admin']);
      console.log('Created demo user: admin@demo.com / password');
    }
  });
});

// Helpers
function generateAccessToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
}
function generateRefreshToken(payload) {
  return jwt.sign(payload, REFRESH_SECRET, { expiresIn: '7d' });
}

// Routes

app.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email & password required' });
  try {
    const user = await getAsync('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) return res.status(401).json({ error: 'invalid credentials' });
    const ok = bcrypt.compareSync(password, user.password);
    if (!ok) return res.status(401).json({ error: 'invalid credentials' });
    const access = generateAccessToken({ sub: user.id, email: user.email, role: user.role });
    const refresh = generateRefreshToken({ sub: user.id });
    return res.json({ access, refresh });
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
});

app.post('/token/refresh', async (req, res) => {
  const { refresh } = req.body || {};
  if (!refresh) return res.status(400).json({ error: 'refresh required' });
  try {
    const payload = jwt.verify(refresh, REFRESH_SECRET);
    const userId = payload.sub;
    const user = await getAsync('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) return res.status(401).json({ error: 'invalid refresh' });
    const access = generateAccessToken({ sub: user.id, email: user.email, role: user.role });
    return res.json({ access });
  } catch (e) {
    return res.status(401).json({ error: 'invalid refresh' });
  }
});

app.get('/posts', async (req, res) => {
  try {
    const rows = await allAsync('SELECT * FROM posts ORDER BY createdAt DESC');
    return res.json(rows);
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
});

app.get('/posts/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const row = await getAsync('SELECT * FROM posts WHERE id = ?', [id]);
    if (!row) return res.status(404).json({ error: 'not found' });
    return res.json(row);
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
});

app.get('/chatrooms/:id/messages', async (req, res) => {
  const roomId = parseInt(req.params.id || '1');
  try {
    const rows = await allAsync('SELECT * FROM messages WHERE room_id = ? ORDER BY id ASC', [roomId]);
    return res.json(rows.map(r => ({ id: r.id, user: r.user, text: r.text, createdAt: r.createdAt })));
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
});

app.post('/chatrooms/:id/messages', async (req, res) => {
  const roomId = parseInt(req.params.id || '1');
  const { text } = req.body || {};
  if (!text) return res.status(400).json({ error: 'text required' });
  try {
    const now = new Date().toISOString();
    const info = await runAsync('INSERT INTO messages (room_id, user, text, createdAt) VALUES (?, ?, ?, ?)', [roomId, 'user', text, now]);
    const id = info.lastID || null;
    return res.json({ id, user: 'user', text, createdAt: now });
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
});

// Google auth exchange placeholder (DO NOT use in production without verifying token)
app.post('/auth/google', async (req, res) => {
  const { idToken } = req.body || {};
  if (!idToken) return res.status(400).json({ error: 'idToken required' });
  try {
    // Placeholder: in production, verify idToken with Google APIs and extract user info.
    const fakeId = 'google-' + idToken.slice(0, 8);
    // create or find user
    let user = await getAsync('SELECT * FROM users WHERE email = ?', [fakeId + '@google.local']);
    if (!user) {
      const id = uuidv4();
      await runAsync('INSERT INTO users (id, email, password, role) VALUES (?, ?, ?, ?)', [id, fakeId + '@google.local', '', 'user']);
      user = await getAsync('SELECT * FROM users WHERE id = ?', [id]);
    }
    const access = generateAccessToken({ sub: user.id, email: user.email, role: user.role });
    const refresh = generateRefreshToken({ sub: user.id });
    return res.json({ access, refresh });
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
});

app.listen(PORT, () => {
  console.log(`Dagleaners backend listening on port ${PORT}`);
});
