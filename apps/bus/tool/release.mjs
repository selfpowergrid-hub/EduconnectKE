// Makes the release of the bus app. README.md, "A release", says what goes before and after.
//
//   node tool/release.mjs key [folder]   once: makes the key that signs every version
//   node tool/release.mjs build          the app as a file (.apk)
//   node tool/release.mjs build play     the same, and the one for Google Play (.aab)
//
// Needs flutter, java and the Android SDK (FLUTTER, JAVA_HOME and ANDROID_HOME when they are not on the PATH).

import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(APP, '../..');
const PROPERTIES = join(APP, 'android/key.properties');
const onWindows = process.platform === 'win32';
const stop = (words) => { console.error(words); process.exit(1); };
const slashes = (path) => path.replaceAll('\\', '/');
const java = (name) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', name) : name);
const run = (program, args, options = {}) => execFileSync(program, args, { cwd: APP, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });

// The key and its password go to a folder outside this public repository. Neither is ever shown.
function makeKey(folder = join(homedir(), 'EduConnect-keys')) {
  const place = resolve(folder);
  const fromHere = relative(REPO, place);
  if (!fromHere.startsWith('..') && !isAbsolute(fromHere)) stop('Choose a folder outside this repository: it is public.');
  const store = join(place, 'bus-app.jks');
  if (existsSync(store)) stop(`There is a key already: ${store}. Without it no phone takes an update, so this script never replaces it.`);
  if (existsSync(PROPERTIES)) stop(`${PROPERTIES} is there already, for another key.`);
  mkdirSync(place, { recursive: true });
  const password = randomBytes(24).toString('base64url');
  run(java('keytool'), ['-genkeypair', '-keystore', store, '-alias', 'bus-app', '-keyalg', 'RSA', '-keysize', '4096', '-validity', '12000', '-dname', 'CN=ShuleRide', '-storepass:env', 'BUS_KEY', '-keypass:env', 'BUS_KEY'], { env: { ...process.env, BUS_KEY: password }, stdio: 'pipe' });
  const lines = [`storeFile=${slashes(store)}`, `storePassword=${password}`, 'keyAlias=bus-app', `keyPassword=${password}`, ''].join('\n');
  writeFileSync(join(place, 'key.properties'), lines);
  writeFileSync(PROPERTIES, lines);
  console.log(`The key is in ${place}.\nCopy that whole folder to a second safe place, such as a USB stick. Without it no version can ever follow this one.`);
}

// What goes into the app can be read by anyone who has it, so a secret key must never be among it.
function readSettings() {
  const file = join(APP, 'env.json');
  if (!existsSync(file)) stop('Make env.json first: README.md, "Run it".');
  const { SUPABASE_URL: url = '', SUPABASE_ANON_KEY: key = '', SITE_URL: site = '' } = JSON.parse(readFileSync(file, 'utf8'));
  const role = (() => { try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch { return null; } })();
  if (!(role === 'anon' || key.startsWith('sb_publishable_'))) stop('SUPABASE_ANON_KEY in env.json is not the public key. Never build with the secret one.');
  if (![url, site].every((address) => /^https:\/\/[^/]+$/.test(address))) stop('SUPABASE_URL and SITE_URL in env.json start with https:// and have no "/" at the end.');
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(0)} MB`;

function build(forPlay) {
  readSettings();
  if (!existsSync(PROPERTIES)) stop('There is no key yet: node tool/release.mjs key');
  const [, version, number] = /^version:\s*([\d.]+)\+(\d+)\s*$/m.exec(readFileSync(join(APP, 'pubspec.yaml'), 'utf8')) || stop('The version in pubspec.yaml looks like 1.0.0+1.');
  const flutter = process.env.FLUTTER || 'flutter';
  const make = (what, more = []) => run(flutter, ['build', what, '--release', '--dart-define-from-file=env.json', `--dart-define=APP_BUILD=${number}`, ...more], { shell: onWindows, stdio: 'inherit' });
  // Gradle stays in memory after a build, and on Windows it then holds the folder.
  try { run(join(APP, 'android', onWindows ? 'gradlew.bat' : 'gradlew'), ['--stop'], { cwd: join(APP, 'android'), shell: onWindows, stdio: 'ignore' }); } catch { /* it has never run here */ }
  rmSync(join(APP, 'build/app'), { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 }); // nothing of an earlier build gets in
  try { make('apk', ['--target-platform=android-arm,android-arm64']); } catch { stop('The app was not built. The reason is above.'); } // every phone; the others are emulators

  const out = join(APP, 'build/release');
  mkdirSync(out, { recursive: true });
  const apk = join(out, `shuleride-${version}.apk`);
  copyFileSync(join(APP, 'build/app/outputs/flutter-apk/app-release.apk'), apk);

  // Signed with our key, and not with the one of this computer that every developer has.
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (onWindows ? join(process.env.LOCALAPPDATA, 'Android/Sdk') : join(homedir(), 'Android/Sdk'));
  const tools = join(sdk, 'build-tools', readdirSync(join(sdk, 'build-tools')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1));
  const signed = run(java('java'), ['-jar', join(tools, 'lib/apksigner.jar'), 'verify', '--print-certs', apk]);
  if (!/CN=ShuleRide/.test(signed)) stop(`The app is not signed with the key of ${PROPERTIES}.`);

  const file = readFileSync(apk);
  console.log(`\nVersion ${version}, build ${number}: ${mb(statSync(apk).size)}\n${out}\n\nPut the .apk where people can download it. Then public/bus-app/app.json becomes:\n`);
  console.log(JSON.stringify({ version, build: Number(number), day: new Date().toISOString().slice(0, 10), size: mb(file.length), sha256: createHash('sha256').update(file).digest('hex'), file: 'https://…' }, null, 2));
  if (!forPlay) return;
  try { make('appbundle'); } catch { stop('The version for Google Play did not come through. If it says "failed to strip debug symbols", install "Android SDK Command-line Tools" in Android Studio, under SDK Manager: flutter checks the file with them.'); }
  copyFileSync(join(APP, 'build/app/outputs/bundle/release/app-release.aab'), join(out, `shuleride-${version}.aab`));
}

const [what, folder] = process.argv.slice(2);
if (what === 'key') makeKey(folder); else if (what === 'build') build(folder === 'play'); else stop('Say which: node tool/release.mjs key, or node tool/release.mjs build');
