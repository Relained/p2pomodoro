/**
 * routes/auth.js — 회원가입 / 로그인 / 로그아웃 API
 */

const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

router.post('/register', async (req, res, next) => {
  const { email, username, password } = req.body || {};

  if (typeof email !== 'string' || typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Invalid input fields' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedUsername = username.trim();

  if (
    !/^[^\s@]+@[^\s@]+$/.test(normalizedEmail) ||
    trimmedUsername.length < 2 ||
    trimmedUsername.length > 30 ||
    password.length < 8
  ) {
    return res.status(400).json({ error: 'Invalid input fields' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const result = db.prepare(`
      INSERT INTO users (email, username, password_hash)
      VALUES (?, ?, ?)
      ON CONFLICT(email) DO NOTHING
    `).run(normalizedEmail, trimmedUsername, passwordHash);

    if (result.changes === 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    return res.status(201).json({
      user: {
        id: Number(result.lastInsertRowid),
        email: normalizedEmail,
        username: trimmedUsername,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const account = db.prepare(`
      SELECT id, email, username, password_hash
      FROM users
      WHERE email = ?
    `).get(email.trim().toLowerCase());

    if (!account || !(await bcrypt.compare(password, account.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const { id, username, email: accountEmail } = account;

    req.session.regenerate((err) => {
      if (err) return next(err);

      req.session.userId = id;
      req.session.email = accountEmail;
      req.session.username = username;

      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.status(200).json({ user: { id, email: accountEmail, username } });
      });
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', requireAuth, (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);

    res.clearCookie('connect.sid');
    return res.status(200).json({ message: 'Logged out' });
  });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, email, username FROM users WHERE id = ?')
    .get(req.session.userId);

  if (!user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  return res.status(200).json({ user });
});

module.exports = router;
