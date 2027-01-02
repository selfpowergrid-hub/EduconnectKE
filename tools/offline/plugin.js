import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Writes sw.js at the end of a build: service-worker.js, with the files that a teacher needs without
// internet. That is the app itself and these pages. The other pages are kept once they were opened.
const PAGES = ['src/pages/ExamEntries.jsx', 'src/pages/Attendance.jsx', 'src/pages/Dashboard.jsx'];

const here = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

export default function offline() {
  let root;
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    configResolved(config) { root = config.root; },
    generateBundle(_, bundle) {
      const files = new Set();
      const add = (name) => {
        const file = bundle[name];
        if (!file || files.has(name)) return;
        files.add(name);
        file.imports?.forEach(add);
        file.viteMetadata?.importedCss.forEach((css) => files.add(css));
        file.viteMetadata?.importedAssets.forEach((asset) => files.add(asset));
      };
      const pages = PAGES.map((page) => {
        const found = Object.values(bundle).find((one) => one.facadeModuleId?.replaceAll('\\', '/').endsWith(`/${page}`));
        if (!found) throw new Error(`offline: ${page} is not in the build`);
        return found;
      });
      const entries = Object.values(bundle).filter((one) => one.isEntry);
      [...entries, ...pages].forEach((one) => add(one.fileName));

      // The letters that few names have come when they are needed.
      const list = [...files].filter((name) => !name.includes('-latin-ext-')).sort().map((name) => `/${name}`);
      const version = createHash('sha256').update(JSON.stringify(list)).update(readFileSync(`${root}/index.html`)).update(here('./service-worker.js')).digest('hex').slice(0, 12);
      const source = here('./service-worker.js').replace('__VERSION__', version).replace("['__FILES__']", () => JSON.stringify(list, null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
