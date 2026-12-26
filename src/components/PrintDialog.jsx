import { Minus, Plus } from 'lucide-react';
import { count } from '../lib/format';
import { Button, Dialog, Field, IconButton, Switch } from '../ui';
import './PrintDialog.css';

// The window before something is printed. settings: from usePrintSettings (lib/usePrintSettings).
//   per       when the pages are those of one of many, such as "learner"
//   children  anything else to choose
export default function PrintDialog({ open, onClose, title, settings, onChange, pages, per, onPrint, children }) {
  const { scale, font, bw } = settings;
  const size = (by) => onChange({ scale: Math.min(120, Math.max(50, scale + by)) });
  return (
    <Dialog
      open={open} title={title} onClose={onClose} onSubmit={() => { onClose(); onPrint(); }}
      footer={<><Button type="submit" variant="primary">Print</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      <div className="pd-line">
        <span>Size</span>
        <span className="pd-size">
          <IconButton icon={Minus} label="Smaller" disabled={scale <= 50} onClick={() => size(-5)} />
          <output aria-label="Size">{scale}%</output>
          <IconButton icon={Plus} label="Larger" disabled={scale >= 120} onClick={() => size(5)} />
        </span>
      </div>
      <div className="pd-line"><span>Black and white</span><Switch on={bw} label="Black and white" onChange={(on) => onChange({ bw: on })} /></div>
      <Field as="select" label="Text in the table" value={font} onChange={(event) => onChange({ font: event.target.value })}>
        <option value="auto">As usual</option>
        {[6, 7, 8, 9, 10, 11, 12].map((px) => <option key={px} value={px}>Size {px}</option>)}
      </Field>
      {children}
      {pages !== null && <p role="status">About {count(pages, 'page')} of A4{per && ` for each ${per}`}.</p>}
    </Dialog>
  );
}
