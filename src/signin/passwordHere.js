// Opening the lock without internet. Only the server knows passwords, so a teacher at home could
// not get past the lock. After the server has said that a password is right, this device keeps a
// one-way sum of it, slow to work out, with which it can tell the same password again. The password cannot be
// read from it. It is kept only for someone who works without internet (see AuthContext), and
// goes when they sign out. It opens the lock and nothing else: it never signs anyone in.

const KEY = 'taaluma-password';
const ROUNDS = 600000;
const TRIES = 10; // wrong ones in a row. After that only the server can open it

const toText = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function sumOf(password, salt, rounds) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return toText(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256));
}

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const write = (value) => localStorage.setItem(KEY, JSON.stringify(value));

// The password that the server has just accepted, until it is known whether this person needs this.
let accepted = null;
export function accept(email, password) {
  accepted = { who: email.toLowerCase(), password };
}

export async function keepPassword(email) {
  const now = accepted;
  accepted = null;
  if (now?.who !== email.toLowerCase() || !crypto.subtle) return;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  write({ who: now.who, salt: toText(salt), rounds: ROUNDS, sum: await sumOf(now.password, salt, ROUNDS), wrong: 0 });
}

export function forgetPassword() {
  accepted = null;
  localStorage.removeItem(KEY);
}

// true, false, or null when this device cannot tell.
export async function isPasswordHere(email, password) {
  const kept = read();
  if (kept?.who !== email.toLowerCase() || !crypto.subtle || kept.wrong >= TRIES) return null;
  const isRight = await sumOf(password, toBytes(kept.salt), kept.rounds) === kept.sum;
  write({ ...kept, wrong: isRight ? 0 : kept.wrong + 1 });
  return isRight;
}
