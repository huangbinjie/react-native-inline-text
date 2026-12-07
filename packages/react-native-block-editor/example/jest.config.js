const path = require('node:path');

const source = path.join(
  path.dirname(require.resolve('react-native-block-editor/package.json')),
  'src',
);

module.exports = {
  preset: '@react-native/jest-preset',
  moduleNameMapper: {
    '^@rte-test/(.*)$': path.join(source, 'components/molecules/editor/$1'),
  },
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|react-native-block-editor|@react-native)/)',
  ],
};
