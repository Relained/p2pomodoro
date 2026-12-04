const { randomUUID } = require('node:crypto');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const { startUserSession } = require('../middleware/userSession');
const { reset, getDemoAccount } = require('../testMode/data');

const consoleCookie = 'p2pomodoro.console.sid';
const grantCookie = 'p2pomodoro.demo.grant';
const grantPath = '/api/test-login';
const grantMaxAge = 30_000;

function consoleOriginOnly(req, res, next) {
  const host = req.get('host');
  if (req.socket.remoteAddress !== '127.0.0.1' || !/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(host || '')) {
    return res.sendStatus(404);
  }
  if (req.method === 'POST' && req.get('origin') !== `http://${host}`) {
    return res.status(403).json({ error: 'Same-origin request required' });
  }
  res.set('Cache-Control', 'no-store');
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.session.admin) return res.status(401).json({ error: 'Administrator authentication required' });
  return next();
}

function createConsole({ app, secret, adminName, adminHash }) {
  const router = express.Router();
  const grants = new Map();
  const cookie = { httpOnly: true, sameSite: 'strict', path: '/api/console', maxAge: 3_600_000 };
  const grantOptions = { httpOnly: true, sameSite: 'strict', path: grantPath };

  reset();
  app.locals.authEpoch = randomUUID();
  router.use(consoleOriginOnly);
  router.use(session({ name: consoleCookie, secret, resave: false, saveUninitialized: false, cookie }));

  router.post('/login', async (req, res, next) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    try {
      const matches = await bcrypt.compare(password, adminHash);
      if (username !== adminName || !matches) return res.status(401).json({ error: 'Invalid administrator credentials' });
      return req.session.regenerate((error) => {
        if (error) return next(error);
        req.session.admin = true;
        req.session.save((saveError) => saveError ? next(saveError) : res.json({ username: adminName }));
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/me', requireAdmin, (_req, res) => res.json({ username: adminName }));

  router.post('/logout', requireAdmin, (req, res, next) => {
    for (const [token, grant] of grants) {
      if (grant.sessionId === req.sessionID) grants.delete(token);
    }
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie(consoleCookie, { path: cookie.path });
      return res.json({ message: 'Logged out' });
    });
  });

  router.post('/test-login', requireAdmin, (req, res) => {
    if (app.locals.resetting) return res.status(503).json({ error: 'Test database is being reset' });
    for (const [token, grant] of grants) {
      if (grant.sessionId === req.sessionID) grants.delete(token);
    }
    const token = randomUUID();
    grants.set(token, { sessionId: req.sessionID, authEpoch: app.locals.authEpoch, expires: Date.now() + grantMaxAge });
    setTimeout(() => grants.delete(token), grantMaxAge).unref();
    res.cookie(grantCookie, token, { ...grantOptions, maxAge: grantMaxAge });
    return res.json({ message: 'Test login authorized' });
  });

  router.post('/reset-db', requireAdmin, async (req, res, next) => {
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Database reset confirmation required' });
    if (app.locals.resetting) return res.status(409).json({ error: 'Database reset is already in progress' });
    app.locals.resetting = true;
    try {
      reset();
      app.locals.authEpoch = randomUUID();
      grants.clear();
      await app.locals.lobbyTransport?.clear();
      return res.json({ message: 'Test database reset' });
    } catch (error) {
      return next(error);
    } finally {
      app.locals.resetting = false;
    }
  });

  router.use((_req, res) => res.status(404).json({ error: 'Console API route not found' }));

  function redeem(req, res, next) {
    const cookieValue = req.headers.cookie?.split(';').map((value) => value.trim())
      .find((value) => value.startsWith(`${grantCookie}=`));
    const token = cookieValue?.slice(grantCookie.length + 1);
    const grant = grants.get(token);
    grants.delete(token);
    res.clearCookie(grantCookie, grantOptions);
    if (!grant || grant.authEpoch !== app.locals.authEpoch || grant.expires <= Date.now()) {
      return res.status(401).json({ error: 'Test login authorization expired' });
    }
    return startUserSession(req, res, next, getDemoAccount(), grant.authEpoch);
  }

  return { router, redeem };
}

module.exports = { createConsole, consoleOriginOnly };
