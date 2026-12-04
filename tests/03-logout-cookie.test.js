/**
 * Security Test 3: An old session cookie stops working after logout.
 * - 로그인 시 발급받은 세션 쿠키를 저장해 두었다가, 로그아웃 후 재전송했을 때 401이 반환되는지 검증
 */

const assert = require('node:assert/strict');
const { startTestServer, request } = require('./_helper');

(async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    const registration = await request(baseUrl, 'POST', '/api/register', {
      body: { email: 'session@test.com', username: 'SessionUser', password: 'password123' },
    });
    assert.equal(registration.status, 201, 'Registration must succeed');

    const login = await request(baseUrl, 'POST', '/api/login', {
      body: { email: 'session@test.com', password: 'password123' },
    });
    assert.equal(login.status, 200);
    const savedCookie = login.cookie;
    assert.ok(savedCookie, 'Login must set a session cookie');

    // 로그아웃 전에는 보호된 라우트 정상 접근(200)
    const beforeLogout = await request(baseUrl, 'GET', '/api/me', { cookie: savedCookie });
    assert.equal(beforeLogout.status, 200);

    // 로그아웃 요청
    const logout = await request(baseUrl, 'POST', '/api/logout', { cookie: savedCookie });
    assert.equal(logout.status, 200);
    assert.deepEqual(logout.data, { message: 'Logged out' });
    assert.equal(logout.cookie, 'connect.sid=', 'Logout must clear the session cookie');

    // 로그아웃 후 이전 쿠키 재사용 시도 -> 반드시 401 차단
    const afterLogout = await request(baseUrl, 'GET', '/api/me', { cookie: savedCookie });
    assert.equal(afterLogout.status, 401, `Old cookie on /api/me must return 401, got ${afterLogout.status}`);
    assert.deepEqual(afterLogout.data, { error: 'Authentication required' });

    const afterLogoutPomodoros = await request(baseUrl, 'GET', '/api/pomodoros', {
      cookie: savedCookie,
    });
    assert.equal(
      afterLogoutPomodoros.status,
      401,
      `Old cookie on /api/pomodoros must return 401, got ${afterLogoutPomodoros.status}`
    );
    assert.deepEqual(afterLogoutPomodoros.data, { error: 'Authentication required' });

    console.log('PASS [Test 3] Old session cookie is invalidated after logout');
  } finally {
    await cleanup();
  }
})().catch((err) => {
  console.error('FAIL [Test 3]:', err.message);
  process.exit(1);
});
