module.exports = {
  testTimeout: 30000,
  projects: [
    {
      displayName: 'main',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/__tests__/main/**/*.test.js'],
      moduleFileExtensions: ['js', 'json'],
    },
    {
      displayName: 'renderer',
      testEnvironment: 'jsdom',
      testMatch: ['<rootDir>/__tests__/renderer/**/*.test.{js,jsx}'],
      moduleFileExtensions: ['js', 'jsx', 'json'],
      setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
      moduleNameMapper: {
        '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
        '^@/(.*)$': '<rootDir>/src/$1',
      },
      transformIgnorePatterns: [
        'node_modules/(?!(@testing-library)/)',
      ],
    },
    {
      displayName: 'utils',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/__tests__/utils/**/*.test.js'],
      moduleFileExtensions: ['js', 'json'],
    },
    {
      displayName: 'integration',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/__tests__/integration/**/*.test.js'],
    },
  ],
  collectCoverageFrom: [
    'src/**/*.{js,jsx}',
    'public/**/*.js',
    '!src/index.js',
    '!src/reportWebVitals.js',
    '!**/node_modules/**',
    '!**/__tests__/**',
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },
  coverageReporters: ['text', 'lcov', 'html'],
  verbose: true,
};
