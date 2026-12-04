/**
 * server.js — 메인 Express 서버 엔트리포인트
 */

require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const { startServers } = require('./network/startServers');

const testMode = process.env.APP_MODE === 'test';
const configuredHash = process.env.CONSOLE_ADMIN_PASSWORD_HASH || '';
const consoleHash = configuredHash.startsWith('$') ? configuredHash : Buffer.from(configuredHash, 'base64').toString('utf8');
if (testMode && !/^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(consoleHash)) {
  throw new Error('CONSOLE_ADMIN_PASSWORD_HASH must be a bcrypt hash (raw or Base64) in test mode');
}

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret || sessionSecret.trim().length < 32) {
  throw new Error('SESSION_SECRET must be at least 32 characters long');
}

const authRoutes = require('./routes/auth');
const pomodoroRoutes = require('./routes/pomodoros');
const lobbyRoutes = require('./routes/lobbies');

const app = express();
const publicDir = path.join(__dirname, 'public');

app.use(express.json());

let testConsole;
let consoleOriginOnly;
if (testMode) {
  const { createConsole, consoleOriginOnly: requireLocalConsole } = require('./routes/console');
  consoleOriginOnly = requireLocalConsole;
  testConsole = createConsole({ app, secret: sessionSecret, adminHash: consoleHash,
    adminName: process.env.CONSOLE_ADMIN_USERNAME || 'admin' });
  app.use('/api/console', testConsole.router);
  app.get('/console', consoleOriginOnly, (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));
} else {
  app.use('/api/console', (_req, res) => res.status(404).json({ error: 'API route not found' }));
}
app.use('/console', (_req, res) => res.sendStatus(404));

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

if (testMode) {
  app.use('/api', (_req, res, next) => {
    if (app.locals.resetting) return res.status(503).json({ error: 'Test database is being reset' });
    return next();
  });
  app.post('/api/test-login', consoleOriginOnly, testConsole.redeem);
}

app.use('/api', authRoutes);
app.use('/api', pomodoroRoutes);
app.use('/api', lobbyRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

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
  startServers(app, { testMode }).then((servers) => {
    async function shutdown() {
      await servers.stop();
    }
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  }).catch((error) => {
    console.error(`Could not start p2pomodoro: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = app;
