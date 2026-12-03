/**
 * routes/auth.js — 회원가입 / 로그인 / 로그아웃 API
 */

const express = require('express');
const router = express.Router();

const notImplemented = (req, res) =>
  res.status(501).json({ error: 'Route not implemented yet' });

router.post('/register', notImplemented);
router.post('/login', notImplemented);
router.post('/logout', notImplemented);
router.get('/me', notImplemented);

module.exports = router;
