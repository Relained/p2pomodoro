/**
 * Security Test 2: User B cannot see, edit, or delete User A's records.
 * - User A가 생성한 포모도로 기록을 User B가 목록 조회, 단건 조회, 수정, 삭제할 수 없는지 검증
 */

const assert = require('node:assert/strict');
const { startTestServer, request } = require('./_helper');

(async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    // 1. User A, User B 회원가입 및 로그인
    const registerA = await request(baseUrl, 'POST', '/api/register', {
      body: { email: 'usera@test.com', username: 'UserA', password: 'password123' },
    });
    const registerB = await request(baseUrl, 'POST', '/api/register', {
      body: { email: 'userb@test.com', username: 'UserB', password: 'password123' },
    });
    assert.equal(registerA.status, 201, 'User A registration must succeed');
    assert.equal(registerB.status, 201, 'User B registration must succeed');

    const loginA = await request(baseUrl, 'POST', '/api/login', {
      body: { email: 'usera@test.com', password: 'password123' },
    });
    const loginB = await request(baseUrl, 'POST', '/api/login', {
      body: { email: 'userb@test.com', password: 'password123' },
    });

    assert.equal(loginA.status, 200);
    assert.equal(loginB.status, 200);
    assert.ok(loginA.cookie, 'User A must receive a session cookie');
    assert.ok(loginB.cookie, 'User B must receive a session cookie');
    assert.notEqual(loginA.cookie, loginB.cookie, 'Users must have separate sessions');

    // 2. User A가 포모도로 기록 생성
    const created = await request(baseUrl, 'POST', '/api/pomodoros', {
      cookie: loginA.cookie,
      body: { sessionDate: '2026-12-03', minutes: 25, memo: 'User A secret focus' },
    });
    assert.equal(created.status, 201, `Expected 201 creating pomodoro, got ${created.status}`);
    const recordId = created.data.pomodoro.id;

    // 3. User B의 목록 조회에 User A의 기록이 포함되지 않아야 함
    const listA = await request(baseUrl, 'GET', '/api/pomodoros', { cookie: loginA.cookie });
    assert.equal(listA.status, 200);
    assert.ok(listA.data.pomodoros.some((record) => record.id === recordId), 'User A must see their own record');
    const listB = await request(baseUrl, 'GET', '/api/pomodoros', { cookie: loginB.cookie });
    assert.equal(listB.status, 200);
    assert.deepEqual(listB.data.pomodoros, [], "User B's list must not leak User A's records");

    // 4. User B가 User A의 ID로 단건 조회 / 수정 / 삭제 시도 -> 403 또는 404 차단
    const getByB = await request(baseUrl, 'GET', `/api/pomodoros/${recordId}`, {
      cookie: loginB.cookie,
    });
    assert.ok([403, 404].includes(getByB.status), `Expected 403/404 on GET, got ${getByB.status}`);

    const updateByB = await request(baseUrl, 'PUT', `/api/pomodoros/${recordId}`, {
      cookie: loginB.cookie,
      body: { minutes: 50, memo: 'Tampered by B' },
    });
    assert.ok([403, 404].includes(updateByB.status), `Expected 403/404 on PUT, got ${updateByB.status}`);

    const deleteByB = await request(baseUrl, 'DELETE', `/api/pomodoros/${recordId}`, {
      cookie: loginB.cookie,
    });
    assert.ok([403, 404].includes(deleteByB.status), `Expected 403/404 on DELETE, got ${deleteByB.status}`);

    // 5. User A의 원본 데이터가 변조되지 않았는지 재확인
    const checkA = await request(baseUrl, 'GET', `/api/pomodoros/${recordId}`, {
      cookie: loginA.cookie,
    });
    assert.equal(checkA.status, 200);
    assert.equal(checkA.data.pomodoro.minutes, 25);
    assert.equal(checkA.data.pomodoro.memo, 'User A secret focus');

    console.log("PASS [Test 2] User B cannot read, edit, or delete User A's records");
  } finally {
    await cleanup();
  }
})().catch((err) => {
  console.error('FAIL [Test 2]:', err.message);
  process.exit(1);
});
