const { once } = require('node:events');

async function startTestServer() {
  process.env.APP_MODE = 'normal';
  process.env.DB_PATH = ':memory:';
  process.env.SESSION_SECRET = 'test_session_secret_at_least_32_characters_long_12345';

  const app = require('../server');
  const db = require('../db');
  const server = app.listen(0, '127.0.0.1');

  try {
    await once(server, 'listening');
  } catch (err) {
    db.close();
    throw err;
  }

  const { port } = server.address();
  const cleanup = async () => {
    try {
      await new Promise((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    } finally {
      db.close();
    }
  };

  return { baseUrl: `http://127.0.0.1:${port}`, cleanup };
}

async function request(baseUrl, method, route, { body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const setCookie = res.headers.get('set-cookie');
  const sessionCookie = setCookie ? setCookie.split(';')[0] : null;
  const data = await res.json().catch(() => ({}));

  return { status: res.status, data, cookie: sessionCookie };
}

module.exports = { startTestServer, request };
