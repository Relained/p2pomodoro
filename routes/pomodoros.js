/**
 * routes/pomodoros.js — 카테고리·포모도로 CRUD 및 통계 API
 */

const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');
const router = express.Router();

const POMODORO_SELECT = `
  SELECT
    p.id,
    p.owner_id,
    p.category_id AS categoryId,
    c.name AS categoryName,
    c.color AS categoryColor,
    p.session_date AS sessionDate,
    p.minutes,
    p.memo,
    p.created_at AS createdAt
  FROM pomodoros p
  LEFT JOIN categories c ON p.category_id = c.id
`;

router.use(requireAuth);

function getTodayString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPomodoroRow(pomodoroId) {
  return db.prepare(`${POMODORO_SELECT} WHERE p.id = ?`).get(pomodoroId);
}

function formatPomodoro(row) {
  const { owner_id, ...rest } = row;
  return rest;
}

function validatePomodoroPayload(body, userId, defaults) {
  const finalDate =
    body.sessionDate === undefined || body.sessionDate === ''
      ? defaults.sessionDate
      : body.sessionDate;
  if (
    typeof finalDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(finalDate) ||
    Number.isNaN(Date.parse(finalDate))
  ) {
    return { status: 400, error: 'Invalid sessionDate format (YYYY-MM-DD)' };
  }
  const finalMinutes = body.minutes !== undefined ? body.minutes : defaults.minutes;
  if (!Number.isInteger(finalMinutes) || finalMinutes < 1 || finalMinutes > 180) {
    return { status: 400, error: 'Invalid minutes range' };
  }
  const finalCategoryId =
    body.categoryId !== undefined ? body.categoryId : defaults.categoryId;
  if (finalCategoryId !== null) {
    if (!Number.isInteger(finalCategoryId)) {
      return { status: 400, error: 'Invalid categoryId' };
    }
    const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(finalCategoryId);
    if (!cat) return { status: 404, error: 'Category not found' };
    if (cat.owner_id !== userId) return { status: 403, error: 'Forbidden' };
  }
  const rawMemo = body.memo !== undefined ? body.memo : defaults.memo;
  const finalMemo = rawMemo === null ? '' : rawMemo;
  if (typeof finalMemo !== 'string' || finalMemo.length > 200) {
    return { status: 400, error: 'Invalid memo format' };
  }
  return {
    data: {
      sessionDate: finalDate,
      minutes: finalMinutes,
      categoryId: finalCategoryId,
      memo: finalMemo.trim(),
    },
  };
}

// category CRUD
router.get('/categories', (req, res) => {
  const userId = req.session.userId;
  const categories = db
    .prepare('SELECT id, name, color FROM categories WHERE owner_id = ? ORDER BY id ASC')
    .all(userId);
  return res.status(200).json({ categories });
});

router.post('/categories', (req, res) => {
  const userId = req.session.userId;
  const { name, color } = req.body;

  if (typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'Category name is required' });
  }
  const cleanName = name.trim();
  const cleanColor = (typeof color === 'string' && color.trim() ? color.trim() : '#ef4444');

  const result = db
    .prepare('INSERT INTO categories (owner_id, name, color) VALUES (?, ?, ?)')
    .run(userId, cleanName, cleanColor);

  const newId = Number(result.lastInsertRowid);
  return res.status(201).json({
    category: { id: newId, name: cleanName, color: cleanColor },
  });
});

router.put('/categories/:id', (req, res) => {
  const userId = req.session.userId;
  const categoryId = Number(req.params.id);
  const { name, color } = req.body;

  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId);
  if (!existing) {
    return res.status(404).json({ error: 'Category not found' });
  }

  if (existing.owner_id !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  if (typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'Category name is required' });
  }

  const nextName = name.trim();
  const nextColor = (typeof color === 'string' && color.trim()) ? color.trim() : existing.color;

  db.prepare('UPDATE categories SET name = ?, color = ? WHERE id = ?')
    .run(nextName, nextColor, categoryId);

  return res.status(200).json({
    category: { id: categoryId, name: nextName, color: nextColor },
  });
});

router.delete('/categories/:id', (req, res) => {
  const userId = req.session.userId;
  const categoryId = Number(req.params.id);

  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId);
  if (!existing) {
    return res.status(404).json({ error: 'Category not found' });
  }

  if (existing.owner_id !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  db.prepare('DELETE FROM categories WHERE id = ?').run(categoryId);

  return res.status(200).json({ message: 'Deleted' });
});

// pomodoro CRUD
router.get('/pomodoros/stats', (req, res) => {
  const userId = req.session.userId;

  const dailyCounts = db.prepare(`
    SELECT
      session_date AS date,
      COUNT(*) AS count,
      SUM(minutes) AS minutes
    FROM pomodoros
    WHERE owner_id = ?
    GROUP BY session_date
    ORDER BY session_date ASC
  `).all(userId);

  if (dailyCounts.length === 0) {
    return res.status(200).json({
      totalCount: 0,
      totalMinutes: 0,
      dailyAverage: 0,
      dailyCounts: [],
    });
  }

  let totalCount = 0;
  let totalMinutes = 0;
  for (const day of dailyCounts) {
    totalCount += Number(day.count);
    totalMinutes += Number(day.minutes);
  }

  const latestDate = dailyCounts[dailyCounts.length - 1].date;
  const latestMs = new Date(`${latestDate}T00:00:00Z`).getTime();
  const windowStartStr = new Date(latestMs - 29 * 86400000).toISOString().slice(0, 10);

  const inWindow = dailyCounts.filter((d) => d.date >= windowStartStr);
  let windowCount = 0;
  for (const d of inWindow) {
    windowCount += Number(d.count);
  }
  const firstMs = new Date(`${inWindow[0].date}T00:00:00Z`).getTime();
  const days = Math.floor((latestMs - firstMs) / 86400000) + 1;
  const dailyAverage = Math.round((windowCount / days) * 100) / 100;

  return res.status(200).json({
    totalCount,
    totalMinutes,
    dailyAverage,
    dailyCounts,
  });
});

router.get('/pomodoros', (req, res) => {
  const userId = req.session.userId;

  const rows = db
    .prepare(`${POMODORO_SELECT} WHERE p.owner_id = ? ORDER BY p.session_date DESC, p.id DESC`)
    .all(userId);

  const pomodoros = rows.map(formatPomodoro);
  return res.status(200).json({ pomodoros });
});

router.get('/pomodoros/:id', (req, res) => {
  const userId = req.session.userId;
  const pomodoroId = Number(req.params.id);

  const row = getPomodoroRow(pomodoroId);
  if (!row) {
    return res.status(404).json({ error: 'Pomodoro not found' });
  }
  if (row.owner_id !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  return res.status(200).json({ pomodoro: formatPomodoro(row) });
});

router.post('/pomodoros', (req, res) => {
  const userId = req.session.userId;
  const check = validatePomodoroPayload(req.body, userId, {
    sessionDate: getTodayString(),
    minutes: undefined,
    categoryId: null,
    memo: '',
  });

  if (check.error) {
    return res.status(check.status).json({ error: check.error });
  }
  const { categoryId, sessionDate, minutes, memo } = check.data;

  const result = db
    .prepare(
      'INSERT INTO pomodoros (owner_id, category_id, session_date, minutes, memo) VALUES (?, ?, ?, ?, ?)'
    )
    .run(userId, categoryId, sessionDate, minutes, memo);
  const createdRow = getPomodoroRow(Number(result.lastInsertRowid));

  return res.status(201).json({ pomodoro: formatPomodoro(createdRow) });
});

router.put('/pomodoros/:id', (req, res) => {
  const userId = req.session.userId;
  const pomodoroId = Number(req.params.id);

  const existing = getPomodoroRow(pomodoroId);
  if (!existing) return res.status(404).json({ error: 'Pomodoro not found' });
  if (existing.owner_id !== userId) return res.status(403).json({ error: 'Forbidden' });

  const check = validatePomodoroPayload(req.body, userId, existing);
  if (check.error) {
    return res.status(check.status).json({ error: check.error });
  }
  const { categoryId, sessionDate, minutes, memo } = check.data;

  db.prepare(
    'UPDATE pomodoros SET category_id = ?, session_date = ?, minutes = ?, memo = ? WHERE id = ?'
  ).run(categoryId, sessionDate, minutes, memo, pomodoroId);
  const updatedRow = getPomodoroRow(pomodoroId);

  return res.status(200).json({ pomodoro: formatPomodoro(updatedRow) });
});

router.delete('/pomodoros/:id', (req, res) => {
  const userId = req.session.userId;
  const pomodoroId = Number(req.params.id);

  if (pomodoroId !== undefined && pomodoroId !== null) {
    if (!Number.isInteger(pomodoroId)) {
      return res.status(400).json({ error: 'Invalid pomodoroId' });
    }

    const pom = getPomodoroRow(pomodoroId);
    if (!pom) {
      return res.status(404).json({ error: 'Pomodoro not found' });
    }

    if (pom.owner_id !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  }

  const result = db
    .prepare('DELETE FROM pomodoros WHERE id = ?').run(pomodoroId);

  return res.status(200).json({ message: 'Deleted' });
});

module.exports = router;
