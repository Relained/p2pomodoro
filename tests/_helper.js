const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

function startTestServer(label) {
  const dbPath = path.join(os.tmpdir(), `pomo-sec-test-${label}-${Date.now()}.db`);
  process.env.DB_PATH = dbPath;
  process.env.SESSION_SECRET = 'test_session_secret_at_least_32_characters_long_12345';

  const app = require('../server');
  const server = http.createServer(app);

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      const cleanup = () =>
        new Promise((done) => {
          server.close(() => {
            for (const suffix of ['', '-journal', '-wal', '-shm']) {
              try {
                if (fs.existsSync(dbPath + suffix)) fs.unlinkSync(dbPath + suffix);
              } catch (_) {}
            }
            done();
          });
        });

      resolve({ baseUrl, cleanup });
    });
  });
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
