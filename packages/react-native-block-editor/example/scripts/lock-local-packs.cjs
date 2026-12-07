/**
 * @author 黄斌杰 <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-07
 * @description Refresh local tarball hashes after packaging both packages from the checkout.
 */
const {createHash} = require('node:crypto');
const {readFileSync, writeFileSync} = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const lockFile = path.join(root, 'package-lock.json');
const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

for (const name of ['react-native-inline-text', 'react-native-block-editor']) {
  const locator = manifest.dependencies[name];
  const entry = lock.packages['node_modules/' + name];
  if (!locator.startsWith('file:../') || entry.resolved !== locator) {
    throw new Error(`The local archive for ${name} changed. Run npm install to update the lockfile.`);
  }
  const archive = readFileSync(path.resolve(root, locator.slice('file:'.length)));
  entry.integrity = 'sha512-' + createHash('sha512').update(archive).digest('base64');
}
writeFileSync(lockFile, JSON.stringify(lock, null, 2) + '\n');
