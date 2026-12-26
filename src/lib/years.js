// The years to choose from on a page about results: from the first ones in the app to this
// one, last first, and the one that is shown if it is another.
export function yearsToChoose(shown, now = new Date()) {
  const last = Math.max(now.getFullYear(), shown);
  const first = Math.min(2024, shown);
  return Array.from({ length: last - first + 1 }, (_, i) => last - i);
}
