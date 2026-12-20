const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../js/update-core.js');

test('versions compare by number, with or without a v', () => {
  assert.equal(U.compareVersions('2.3.0', '2.2.0'), 1);
  assert.equal(U.compareVersions('v2.10.0', '2.9.9'), 1);
  assert.equal(U.compareVersions('2.2.0', 'v2.2.0'), 0);
  assert.equal(U.compareVersions('2.2.0', '3.0.0'), -1);
  assert.equal(U.compareVersions('garbage', '2.2.0'), 0);
});

test('a release keeps only GitHub download links for Motion', () => {
  const base = 'https://github.com/Arnax308/Motion/releases/download/v2.3.0/';
  const rel = U.readRelease({
    tag_name: 'v2.3.0', html_url: 'https://github.com/Arnax308/Motion/releases/tag/v2.3.0',
    assets: [
      { name: 'Motion-2.3.0-android.apk', browser_download_url: base + 'Motion-2.3.0-android.apk' },
      { name: 'Motion-Portable-2.3.0.exe', browser_download_url: base + 'Motion-Portable-2.3.0.exe' },
      { name: 'Motion-Setup-2.3.0.exe', browser_download_url: 'https://evil.example/Motion-Setup-2.3.0.exe' }
    ]
  });
  assert.equal(rel.version, '2.3.0');
  assert.equal(rel.apk, base + 'Motion-2.3.0-android.apk');
  assert.equal(rel.portable, base + 'Motion-Portable-2.3.0.exe');
  assert.equal(rel.installer, null);
  assert.equal(rel.page, 'https://github.com/Arnax308/Motion/releases/tag/v2.3.0');
});

test('drafts, pre-releases and odd tags are ignored', () => {
  assert.equal(U.readRelease({ tag_name: 'v2.3.0', draft: true }), null);
  assert.equal(U.readRelease({ tag_name: 'v2.3.0', prerelease: true }), null);
  assert.equal(U.readRelease({ tag_name: 'latest' }), null);
  assert.equal(U.readRelease(null), null);
});

test('a release page from somewhere else falls back to Motion\'s releases', () => {
  assert.equal(U.readRelease({ tag_name: 'v2.3.0', html_url: 'https://evil.example/x', assets: [] }).page, U.RELEASES_PAGE);
});
