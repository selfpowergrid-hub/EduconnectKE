const arrived = new Map(); // load -> the page, once it is here
const coming = new Map(); // load -> a promise, while it is on its way

export const pageIfHere = (load) => arrived.get(load) || null;

// Fetch a page's file. Also called when the pointer or the keyboard reaches a link, so
// the page is usually there by the time the link is pressed.
export function fetchPage(load) {
  if (arrived.has(load)) return Promise.resolve(arrived.get(load));
  if (!coming.has(load)) {
    coming.set(load, load()
      .then((file) => { arrived.set(load, file.default); return file.default; })
      .finally(() => coming.delete(load)));
  }
  return coming.get(load);
}
