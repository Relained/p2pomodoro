/**
 * routes/pomodoros.js — 카테고리·포모도로 CRUD 및 통계 API
 */

const express = require('express');
const router = express.Router();

const notImplemented = (req, res) =>
  res.status(501).json({ error: 'Route not implemented yet' });

router.get('/categories', notImplemented);
router.post('/categories', notImplemented);
router.put('/categories/:id', notImplemented);
router.delete('/categories/:id', notImplemented);

router.get('/pomodoros/stats', notImplemented);
router.get('/pomodoros', notImplemented);
router.get('/pomodoros/:id', notImplemented);
router.post('/pomodoros', notImplemented);
router.put('/pomodoros/:id', notImplemented);
router.delete('/pomodoros/:id', notImplemented);

module.exports = router;
