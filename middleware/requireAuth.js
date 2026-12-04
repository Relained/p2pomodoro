/**
 * middleware/requireAuth.js — 세션 로그인 확인 미들웨어
 */

module.exports = function requireAuth(req, res, next) {
  if (!req.session?.userId || req.session.authEpoch !== req.app.locals.authEpoch) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
};
