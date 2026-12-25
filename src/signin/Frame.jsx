import { ArrowLeft } from 'lucide-react';
import emblem from '../assets/emblem.webp';
import { DEPARTMENTS } from '../modules';
import { Notice } from '../ui';
import './signin.css';

export const Brand = () => (
  <div className="si-brand"><img src={emblem} alt="" width={44} height={43} />LogiQ-Taaluma</div>
);

// The page around the forms: a form on the left and, on a wide screen, the departments on
// the right. onBack adds a way back to the sign-in form, foot is the line at the bottom.
export default function Frame({ title, about, onBack, foot, children }) {
  return (
    <div className="ui si">
      <main className="si-main">
        <Brand />
        <div className="si-body">
          {onBack && <button type="button" className="si-back" onClick={onBack}><ArrowLeft size={18} />Back to sign in</button>}
          <div className="si-head">
            <h1>{title}</h1>
            {about && <p>{about}</p>}
          </div>
          {children}
        </div>
        <p className="si-foot">{foot}</p>
      </main>
      <aside className="si-side">
        <Compass />
        <p>One sign-in for every department. You land on the work that is yours.</p>
      </aside>
    </div>
  );
}

// What went wrong, just above the button that was pressed.
export const Trouble = ({ children }) => (children ? <Notice tone="bad">{children}</Notice> : null);

// The compass from the logo, with a department at each of its points. New departments join
// by themselves.
function Compass() {
  const point = (i) => {
    const angle = (i / DEPARTMENTS.length) * 2 * Math.PI;
    return { left: `${50 + 41.1 * Math.sin(angle)}%`, top: `${50 - 41.1 * Math.cos(angle)}%` };
  };
  return (
    <div className="si-compass" aria-hidden="true">
      <svg viewBox="0 0 540 540">
        <circle cx="270" cy="270" r="262" fill="#0F2C49" />
        <circle cx="270" cy="270" r="222" fill="none" stroke="#3B6A95" strokeWidth="2" />
        <circle cx="270" cy="270" r="248" fill="none" stroke="#5C86AC" strokeWidth="10" strokeDasharray="2 19.64" />
        <circle cx="270" cy="270" r="160" fill="#14385B" />
        {[0, 90, 180, 270].map((turn) => (
          <g key={turn} transform={`rotate(${turn} 270 270)`}>
            <path d="M270 78 L300 240 L270 270 Z" fill={turn ? '#1F5F97' : '#8FA6BC'} />
            <path d="M270 78 L240 240 L270 270 Z" fill={turn ? '#3E82BB' : '#D3DCE5'} />
          </g>
        ))}
        <circle cx="270" cy="270" r="100" fill="#FFFFFF" />
      </svg>
      <img src={emblem} alt="" />
      {DEPARTMENTS.map((department, i) => {
        const Icon = department.icon;
        return (
          <span key={department.key} className="si-point" data-department={department.key} style={point(i)}>
            <Icon size={20} strokeWidth={1.9} />{department.label}
          </span>
        );
      })}
    </div>
  );
}
