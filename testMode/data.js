const { randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');
const db = require('../db');

const email = 'demo@example.test';
const username = 'Demo';
// The demo can sign in through the console. It has no published password.
const passwordHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 10);

function getDemoAccount() {
  return db.prepare('SELECT id, email, username FROM users WHERE email = ?').get(email);
}

const reset = db.transaction(() => {
  db.exec('DELETE FROM users');
  const { lastInsertRowid: userId } = db.prepare(
    'INSERT INTO users (email, username, password_hash) VALUES (?, ?, ?)'
  ).run(email, username, passwordHash);
  const { lastInsertRowid: categoryId } = db.prepare(
    'INSERT INTO categories (owner_id, name, color) VALUES (?, ?, ?)'
  ).run(userId, '샘플 카테고리', '#10b981');
  db.prepare(`
    INSERT INTO pomodoros (owner_id, category_id, session_date, minutes, memo)
    VALUES (?, ?, date('now', 'localtime'), 25, ?)
  `).run(userId, categoryId, '샘플 집중 기록');
});

module.exports = { reset, getDemoAccount };
