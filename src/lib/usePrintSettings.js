import { useState } from 'react';

// How something is printed: its size on the paper, the size of the text in its tables, and
// colour or black and white. A page keeps this with usePrintSettings(), makes its document
// from it, and works out the number of pages with usePageEstimate (PrintSizer.jsx).
export function usePrintSettings() {
  const [settings, setSettings] = useState({ scale: 100, font: 'auto', bw: false });
  return [settings, (change) => setSettings((was) => ({ ...was, ...change }))];
}
