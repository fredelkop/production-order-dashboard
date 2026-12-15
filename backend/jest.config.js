/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  clearMocks: true,
  // scrypt at N=2^17 costs ~0.8s per hash on a busy laptop, and a lockout test pays it four times.
  testTimeout: 15000,
};
