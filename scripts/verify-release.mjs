import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const validCode = n => Number.isSafeInteger(n) && n > 0;
const repo = 'phariqueee/lampa-plugins';
const versionPattern = /^\d+\.\d+\.\d+$/;

function parseSums(text) {
  const sums = new Map();
  for (const line of text.trim().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64}) +\*?([\w.-]+)$/.exec(line);
    assert(match, 'Invalid checksum entry: ' + line);
    const [, hash, name] = match;
    assert(!sums.has(name), 'Duplicate checksum: ' + name);
    sums.set(name, hash);
  }
  return sums;
}

function files(version) {
  return ['arm64-v8a.apk', 'armeabi-v7a.apk', 'x86.apk', 'x86_64.apk',
    'source.zip', 'universal.apk'].map(suffix => 'CrabServer-TV-' + version + '-' + suffix);
}

const plugin = json('plugin-update.json');
const tv = json('android/update.json');
assert(validCode(plugin.versionCode) && validCode(tv.versionCode), 'Invalid versionCode');
assert.equal(plugin.ref, 'r' + plugin.versionCode);
assert.equal(typeof tv.versionName, 'string');
assert.match(tv.versionName, versionPattern);
const code = readFileSync('c.js');
assert(code.equals(readFileSync('crabserver-settings.js')), 'Plugin aliases differ');
const localCode = Number(code.toString().match(/\bvar PLUGIN_RELEASE_CODE\s*=\s*(\d+)/)?.[1]);
// A new build can be staged before its stable manifest is switched.
assert(localCode >= plugin.versionCode, 'Stable plugin is ahead of local JS');
const local = parseSums(readFileSync('android/SHA256SUMS', 'utf8'));
for (const name of files(tv.versionName)) {
  assert(local.has(name), 'Missing checksum: ' + name);
  if (!name.endsWith('-universal.apk')) {
    assert.equal(sha(readFileSync('android/' + name)), local.get(name), name);
  }
}
console.log('Verified local TV ' + tv.versionName + ', stable ' + plugin.ref + ', JS R' + localCode);

function download(url) {
  return execFileSync('curl', ['-fsSL', '--proto', '=https', '--retry', '3',
    '--max-time', '45', url], { maxBuffer: 8 * 1024 * 1024 });
}

if (process.argv.includes('--published')) {
  const stable = download('https://raw.githubusercontent.com/' + repo + '/' + plugin.ref + '/c.js');
  assert.equal(Number(stable.toString().match(/\bvar PLUGIN_RELEASE_CODE\s*=\s*(\d+)/)?.[1]), plugin.versionCode);
  if (localCode === plugin.versionCode) assert.equal(sha(stable), sha(code), plugin.ref);

  const tag = process.env.RELEASE_TAG || 'tv-v' + tv.versionName;
  assert.match(tag, /^tv-v\d+\.\d+\.\d+$/);
  const version = tag.slice(4);
  const release = JSON.parse(download('https://api.github.com/repos/' + repo + '/releases/tags/' + tag));
  assert.equal(release.tag_name, tag);
  const assets = new Map(release.assets.map(a => [a.name, a]));
  const raw = download('https://github.com/' + repo + '/releases/download/' + tag + '/SHA256SUMS');
  assert.equal(assets.get('SHA256SUMS')?.digest, 'sha256:' + sha(raw), 'SHA256SUMS');
  assets.delete('SHA256SUMS');
  const sums = parseSums(raw.toString());
  for (const name of files(version)) assert(sums.has(name), 'Missing release file: ' + name);
  assert.equal(sums.size, assets.size, 'Unlisted or missing release files');
  for (const [name, hash] of sums) {
    const asset = assets.get(name);
    assert(asset?.state === 'uploaded' && asset.size > 0, 'Missing or empty: ' + name);
    assert.equal(asset.digest, 'sha256:' + hash, name);
    if (local.has(name)) assert.equal(local.get(name), hash, 'Mirror: ' + name);
  }
  console.log('Verified ' + sums.size + ' published assets for ' + tag + ' and ' + plugin.ref);
}
