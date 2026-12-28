// "Mwanga Academy" -> "MA", "St. Mary's Girls" -> "SM". For the school's mark.
export const initials = (name) => (name || '')
  .split(/\s+/)
  .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ''))
  .filter(Boolean)
  .slice(0, 2)
  .map((word) => word[0].toUpperCase())
  .join('');

export function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  return hour < 17 ? 'Good afternoon' : 'Good evening';
}

// What the search box says it can find: "Find a learner, receipt or page".
const either = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words.at(-1)}` : words[0]);
export function searchWords(sources) {
  const each = (key) => [...new Set(sources.map((source) => source[key]).filter(Boolean))]; // two departments may find learners
  const finds = each('finds');
  const all = finds.map((one) => `${one}s`).join(', ').replace(/, (\w+)$/, ' and $1');
  return {
    box: `Find ${/^[aeiou]/.test(finds[0] || '') ? 'an' : 'a'} ${finds.length > 1 ? either([...finds, 'page']) : either([...finds, `${finds.length ? 'a ' : ''}page`])}`,
    type: `Type ${either([...each('type'), 'a page'])}`,
    all: all && all[0].toUpperCase() + all.slice(1),
  };
}

// 5 -> "Five", for the beginning of a sentence.
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const numberWord = (n) => NUMBERS[n] || n.toLocaleString('en-KE');
