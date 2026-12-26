import { useState, useEffect } from 'react';

// What the print window (components/common/PrintWindow) needs to know: the size of the
// letters in a table, and an estimate of how many A4 pages the settings produce.

export const printCellFont = (font, autoPx) => (font === 'auto' ? autoPx : Number(font));

// Printable height of an A4 page in CSS px (96dpi, ~8–10mm margins).
const PAGE_H = { portrait: 1040, landscape: 715 };

// Live page estimate: measures the on-screen printable container and converts
// to printed pages under the chosen zoom + font. `screenZoom` is any CSS zoom
// already applied to the container on screen (so we can un-apply it), and
// `fontRatio` approximates how a font override changes content height.
export function usePageEstimate({ containerId, scale, font, autoPx = 11, landscape = false, screenZoom = 1, headerPx = 60, deps = [] }) {
  const [pages, setPages] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => {
      const el = document.getElementById(containerId);
      if (!el) { setPages(null); return; }
      const raw = el.scrollHeight / (screenZoom || 1);
      const fontRatio = font === 'auto' ? 1 : Math.max(0.5, Number(font) / autoPx);
      const printed = (raw * fontRatio + headerPx) * ((scale || 100) / 100);
      const pageH = landscape ? PAGE_H.landscape : PAGE_H.portrait;
      setPages(Math.max(1, Math.ceil(printed / pageH)));
    }, 120); // let the DOM settle after the change
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerId, scale, font, autoPx, landscape, screenZoom, headerPx, ...deps]);
  return pages;
}

// Grayscale filter string: apply to a print container (and preview) for a
// clean black-and-white output on mono printers. Slight contrast lift keeps
// grayed colour fills legible.
export const BW_FILTER = 'grayscale(1) contrast(1.05)';
