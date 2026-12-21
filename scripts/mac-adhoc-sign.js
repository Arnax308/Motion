// electron-builder afterPack hook. Motion's Mac build has no Apple Developer certificate, so
// electron-builder skips signing (mac.identity is null). Macs with Apple chips refuse to run
// an app with no signature at all, and packing changes Electron's files, which breaks the
// signature it ships with. Signing ad hoc ("-") gives the app a valid local signature.
// It still isn't from an identified developer, so macOS asks once before the first launch.
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function adhocSign(context) {
  if (context.electronPlatformName !== 'darwin' || process.platform !== 'darwin') return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  console.log(`  • ad-hoc signing ${path.basename(app)}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
};
