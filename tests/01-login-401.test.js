/**
 * Security Test 1: An invalid login returns 401 with a uniform message.
 * - 미등록 이메일 로그인 시도와 잘못된 비밀번호 로그인 시도가 모두 401과 완전히 동일한 에러 메시지를 반환하는지 검증
 */

const assert = require('node:assert/strict');
const { startTestServer, request } = require('./_helper');

(async () => {
  const { baseUrl, cleanup } = await startTestServer('01-login');
  try {
    // 1. 정상 유저 가입
    const reg = await request(baseUrl, 'POST', '/api/register', {
      body: { email: 'alice@test.com', username: 'Alice', password: 'password123' },
    });
    assert.equal(reg.status, 201, `Expected 201 on register, got ${reg.status}`);

    // 2. 존재하지 않는 이메일로 로그인 시도
    const unknownEmail = await request(baseUrl, 'POST', '/api/login', {
      body: { email: 'nobody@test.com', password: 'password123' },
    });

    // 3. 존재하는 이메일 + 틀린 비밀번호로 로그인 시도
    const wrongPassword = await request(baseUrl, 'POST', '/api/login', {
      body: { email: 'alice@test.com', password: 'wrongpassword999' },
    });

    assert.equal(unknownEmail.status, 401, 'Unknown email must return 401');
    assert.equal(wrongPassword.status, 401, 'Wrong password must return 401');
    assert.ok(unknownEmail.data.error, 'Error message must be non-empty');
    assert.equal(
      unknownEmail.data.error,
      wrongPassword.data.error,
      'Unknown email and wrong password must return the exact same error message'
    );

    console.log('PASS [Test 1] Invalid login returns 401 with uniform message:', unknownEmail.data.error);
  } finally {
    await cleanup();
  }
})().catch((err) => {
  console.error('FAIL [Test 1]:', err.message);
  process.exit(1);
});
