module.exports = {
  testEnvironment: 'node',
  collectCoverageFrom: [
    'src/js/weapons/**/*.js',
    'src/js/characters/**/*.js',
    'src/js/game.js',
    'src/js/logger.js',
    '!src/js/**/index.js',
  ],
  coverageThreshold: {
    global: {
      lines: 70,
    },
  },
};
