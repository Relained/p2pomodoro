/**
 * routes/lobbies.js — 로비 검색 및 임시 서버 호스팅 API
 */

const express = require('express');
const router = express.Router();

const notImplemented = (req, res) =>
  res.status(501).json({ error: 'Route not implemented yet' });

router.get('/lobbies', notImplemented);
router.post('/lobbies/host', notImplemented);
router.delete('/lobbies/:id', notImplemented);

module.exports = router;
