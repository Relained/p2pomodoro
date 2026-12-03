const { execFileSync } = require('child_process');
const path = require('path');

const tests = [
  '01-login-401.test.js',
  '02-isolation.test.js',
  '03-logout-cookie.test.js',
];

let failed = 0;
for (const file of tests) {
  try {
    execFileSync(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit' });
  } catch (_) {
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\n${failed} security test(s) failed.`);
  process.exit(1);
}
console.log('\nAll 3 security tests passed!');
