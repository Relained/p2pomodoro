/**
 * server.js — 메인 Express 서버 엔트리포인트
 */

require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret || sessionSecret.trim().length < 32) {
  throw new Error('SESSION_SECRET must be at least 32 characters long');
}

const authRoutes = require('./routes/auth');
const pomodoroRoutes = require('./routes/pomodoros');
const lobbyRoutes = require('./routes/lobbies');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24,
    },
  })
);

app.use('/api', authRoutes);
app.use('/api', pomodoroRoutes);
app.use('/api', lobbyRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

app.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }

  console.error('Request failed:', req.method, err.code || err.name);
  return res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`p2pomodoro server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
