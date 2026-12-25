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

// 5 -> "Five", for the beginning of a sentence.
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const numberWord = (n) => NUMBERS[n] || n.toLocaleString('en-KE');
