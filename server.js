/**
 * server.js — 메인 Express 서버 엔트리포인트
 */

require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');

const authRoutes = require('./routes/auth');
const pomodoroRoutes = require('./routes/pomodoros');
const lobbyRoutes = require('./routes/lobbies');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev_fallback_secret_at_least_32_characters_long',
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

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`p2pomodoro server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
