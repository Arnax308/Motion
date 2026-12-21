// Release checks shared by the laptop (main process) and the phone: where Motion's releases
// are published, and whether one is newer than the running version.
(function (root) {
  const REPO = 'Arnax308/Motion';
  const LATEST_API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;

  // "v2.3.0" or "2.3.0" → [2, 3, 0]; anything else → null
  function parseVersion(v) {
    const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim());
    return m ? m.slice(1).map(Number) : null;
  }

  // 1 if a is newer than b, -1 if older, 0 if the same or either can't be read
  function compareVersions(a, b) {
    const x = parseVersion(a);
    const y = parseVersion(b);
    if (!x || !y) return 0;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
    return 0;
  }

  // What the phone, the portable laptop app and the Mac app need from GitHub's "latest release" answer.
  // Only GitHub's own download links are kept.
  function readRelease(json) {
    if (!json || json.draft || json.prerelease || !parseVersion(json.tag_name)) return null;
    const assets = Array.isArray(json.assets) ? json.assets : [];
    const safe = url => typeof url === 'string' && url.startsWith(`https://github.com/${REPO}/releases/download/`);
    const find = re => {
      const a = assets.find(x => re.test(x.name || '') && safe(x.browser_download_url));
      return a ? a.browser_download_url : null;
    };
    const page = typeof json.html_url === 'string' && json.html_url.startsWith(`https://github.com/${REPO}/releases/`) ? json.html_url : RELEASES_PAGE;
    return {
      version: parseVersion(json.tag_name).join('.'),
      page,
      apk: find(/\.apk$/i),
      portable: find(/^Motion-Portable-.*\.exe$/i),
      installer: find(/^Motion-Setup-.*\.exe$/i),
      macArm: find(/^Motion-.*-mac-arm64\.dmg$/i),
      macIntel: find(/^Motion-.*-mac-x64\.dmg$/i)
    };
  }

  const api = { REPO, LATEST_API, RELEASES_PAGE, parseVersion, compareVersions, readRelease };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.Motion = root.Motion || {}).UpdateCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
