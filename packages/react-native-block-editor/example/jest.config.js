const path = require('node:path');

const source = path.join(
  path.dirname(require.resolve('react-native-block-editor/package.json')),
  'src',
);

module.exports = {
  setupFilesAfterEnv: ['<rootDir>/jest/setup.js'],
  preset: '@react-native/jest-preset',
  moduleNameMapper: {
    '\\.(svg)$': '<rootDir>/jest/svgMock.js',
    '^@test-harness/(.*)$': '<rootDir>/jest/$1',
    '^@package-test/(.*)$': path.join(source, '$1'),
    '^@rte-test/(.*)$': path.join(source, 'components/molecules/editor/$1'),
  },
  transformIgnorePatterns: [
    'node_modules/(?!(react-native(?:-[^/]+)?|react-native-block-editor|@react-native|@react-navigation|react-native-paper|react-native-vector-icons|@react-native-vector-icons|react-semantic-layout|reanimated-color-picker|@tanstack|jotai|ahooks|es-toolkit)/)',
  ],
};
