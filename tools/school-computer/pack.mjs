// Makes the folder that goes on the USB drive for a school computer:
//
//   npm run school-computer        -> school-computer/out/taaluma-school-computer.tar.gz
//
// In it: school-computer/, the pages of the app built for a school's own computer, the server functions, and
// the updates of the database that are newer than school-computer/database/start.sql.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, loadEnv } from 'vite';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const FROM = `${ROOT}school-computer`;
const OUT = `${FROM}/out`;
const NAME = 'taaluma-school-computer';
const TO = `${OUT}/${NAME}`;

// The last update that start.sql has in it. It stays as it is: a school computer that was made from an older
// folder would never get what is between.
const START = '20270126100000';

const FUNCTIONS = ['staff-sign-in', 'staff-account', 'send-report-card', 'parent-portal'];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(TO, { recursive: true });
// Written on Windows or not, Linux wants its own line ends.
const TEXT = /\.(sh|sql|yml|service|timer|js|html|txt|conf)$|[\\/](taaluma|Caddyfile)$/;
for (const file of readdirSync(FROM, { recursive: true, withFileTypes: true })) {
  const path = `${file.parentPath}/${file.name}`.replaceAll('\\', '/');
  const name = path.slice(FROM.length + 1);
  if (name.startsWith('out') || !file.isFile()) continue;
  mkdirSync(`${TO}/${name.split('/').slice(0, -1).join('/')}`, { recursive: true });
  if (TEXT.test(path)) writeFileSync(`${TO}/${name}`, readFileSync(path, 'utf8').replaceAll('\r\n', '\n'));
  else cpSync(path, `${TO}/${name}`);
}

mkdirSync(`${TO}/database/updates`, { recursive: true });
for (const file of readdirSync(`${ROOT}supabase/migrations`).filter((name) => name.endsWith('.sql') && name.split('_')[0] > START)) {
  writeFileSync(`${TO}/database/updates/${file}`, readFileSync(`${ROOT}supabase/migrations/${file}`, 'utf8').replaceAll('\r\n', '\n'));
}

console.log('The pages');
process.env.VITE_SCHOOL_COMPUTER = 'yes';
await build({ root: ROOT, logLevel: 'warn', build: { outDir: `${TO}/pages`, emptyOutDir: true } });

console.log('The server functions');
for (const name of FUNCTIONS) {
  await build({
    configFile: false,
    root: ROOT,
    logLevel: 'warn',
    resolve: { alias: { 'https://esm.sh/@supabase/supabase-js@2': '@supabase/supabase-js' } },
    ssr: { noExternal: true, target: 'webworker' },
    build: {
      ssr: `${ROOT}supabase/functions/${name}/index.ts`, outDir: `${TO}/functions`, emptyOutDir: false, minify: false, target: 'es2023', copyPublicDir: false,
      rollupOptions: { output: { entryFileNames: `${name}.js`, format: 'es', codeSplitting: false } },
    },
  });
}

// Where the online copy goes to: the same place as the online app.
const online = process.env.VITE_SUPABASE_URL || loadEnv('production', ROOT).VITE_SUPABASE_URL;
if (!online) throw new Error('VITE_SUPABASE_URL is missing. Without it a school computer has nowhere to send its copy to.');
writeFileSync(`${TO}/functions/address.json`, `${JSON.stringify({ online })}\n`);

const git = (...words) => execFileSync('git', words, { cwd: ROOT, encoding: 'utf8' }).trim();
const changed = git('status', '--porcelain') ? ', with changes that are not committed' : '';
writeFileSync(`${TO}/version`, `${new Date().toISOString().slice(0, 10)} (${git('rev-parse', '--short', 'HEAD')}${changed})\n`);

execFileSync('tar', ['-czf', `${NAME}.tar.gz`, NAME], { cwd: OUT });
console.log(`Made ${OUT}/${NAME}.tar.gz`);
