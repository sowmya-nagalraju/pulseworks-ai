module.exports = {
  testEnvironment: 'node',

  testMatch: [
    '<rootDir>/tests/**/*.test.cjs',
  ],

  clearMocks: true,

  testTimeout: 30000,

  verbose: true,
}