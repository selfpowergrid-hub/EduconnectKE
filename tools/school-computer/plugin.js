import process from 'node:process';
import { WORDS } from './words.js';

// Puts the words of a school computer into its pages, while they are built (pack.mjs). Does nothing else,
// and nothing at all in the build for the internet.
export default function schoolComputer() {
  const left = new Set(WORDS);
  return {
    name: 'school-computer',
    enforce: 'pre',
    apply: () => process.env.VITE_SCHOOL_COMPUTER === 'yes',
    transform(code, id) {
      if (!/[\\/]src[\\/].*\.jsx?$/.test(id)) return null;
      let text = code;
      for (const pair of WORDS) {
        if (!text.includes(pair[0])) continue;
        text = text.replaceAll(...pair);
        left.delete(pair);
      }
      return text === code ? null : { code: text, map: null };
    },
    buildEnd(error) {
      if (!error && left.size) this.error(`tools/school-computer/words.js: not in the app any more: ${[...left].map(([old]) => old).join(' | ')}`);
    },
  };
}
