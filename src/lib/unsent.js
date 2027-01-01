import { useEffect, useSyncExternalStore } from 'react';
import { bringAlong } from './bringAlong';
import { count } from './format';
import { isKeeping } from './kept';
import { closeDrafts, getDrafts, openDrafts, saveMarks, subscribe } from './markDrafts';
import { closeRegisters, getRegisters, openRegisters, sendRegisters, subscribeRegisters } from './registerDrafts';

// What was typed or marked here and has not reached the school yet, of marks and registers together.

const wordsFor = (marks, registers) => [marks.count && count(marks.count, 'mark'), registers.days && count(registers.days, 'register')].filter(Boolean).join(' and ');

// '3 marks and 1 register', or '' when everything is sent.
export const unsentNow = () => wordsFor(getDrafts(), getRegisters());

export function useUnsent() {
  const marks = useSyncExternalStore(subscribe, getDrafts);
  const registers = useSyncExternalStore(subscribeRegisters, getRegisters);
  const times = [marks.since, registers.since].filter(Boolean);
  const asks = (of) => Object.keys(of.clash).length + Object.keys(of.refused).length;
  return {
    words: wordsFor(marks, registers),
    since: times.length ? Math.min(...times) : null,
    isOffline: marks.offline || registers.offline,
    asksMarks: asks(marks), asksRegisters: asks(registers),
  };
}

const atMost = (ms) => new Promise((done) => { setTimeout(done, ms); });

// Send it now, but do not wait for long.
export const sendNow = () => Promise.race([Promise.all([saveMarks(), sendRegisters()]), atMost(5000)]);

// For as long as this person is signed in. isOn: whether they work with marks and registers.
// exams: null until they are known.
export function useSending({ isOn, school, person, email, access, exams }) {
  useEffect(() => {
    if (!isOn) return undefined;
    openRegisters(school, person, email);
    return () => { closeRegisters(); closeDrafts(); };
  }, [isOn, school, person, email]);

  useEffect(() => { if (isOn && exams) openDrafts(school, person, exams); }, [isOn, school, person, exams]);

  useEffect(() => {
    if (!isOn || !exams) return undefined;
    if (isKeeping()) navigator.storage?.persist?.(); // so that the phone does not clear it when it is short of room
    const go = () => bringAlong(school, access, exams);
    const soon = setTimeout(go, 4000);
    const hourly = setInterval(go, 60 * 60 * 1000);
    window.addEventListener('online', go);
    return () => {
      clearTimeout(soon);
      clearInterval(hourly);
      window.removeEventListener('online', go);
    };
  }, [isOn, school, access, exams]);
}
