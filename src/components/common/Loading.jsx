// Parts for a page that loads figures (load comes from lib/useLoad).

const over = { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap' };

// A print, download or save button. It works only when the figures have arrived.
// While they load it says so without changing size, so the page does not jump.
export function LoadButton({ load, disabled = false, title, style, children, ...rest }) {
  const waiting = load.status === 'loading';
  const failed = load.status === 'failed';
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || waiting || failed}
      aria-busy={waiting || undefined}
      title={waiting ? 'Loading the figures' : failed ? 'The figures did not load' : title}
      style={{ ...style, position: 'relative', ...((waiting || failed) && { opacity: 0.6, cursor: waiting ? 'wait' : 'not-allowed' }) }}
    >
      <span style={{ display: 'inherit', alignItems: 'inherit', justifyContent: 'inherit', gap: 'inherit', visibility: waiting ? 'hidden' : undefined }}>{children}</span>
      {waiting && <span style={over}>Loading…</span>}
    </button>
  );
}

// The Run button of a report (report comes from useReport).
export function RunButton({ report, style, children = 'Run', ...rest }) {
  const load = { status: report.status === 'loading' ? 'loading' : 'ready' };
  return <LoadButton load={load} style={{ ...style, minWidth: 92 }} {...rest}>{children}</LoadButton>;
}

// Shown in place of the figures while they load, or when they did not arrive.
export function LoadNotice({ load }) {
  if (load.status !== 'failed') {
    return (
      <div role="status" style={{ padding: 40, textAlign: 'center', color: '#8A8FA8', fontSize: 13 }}>
        <div className="spinner" style={{ margin: '0 auto 12px', width: 26, height: 26, border: '3px solid #e6dfd8', borderTop: '3px solid #1B6B3A', borderRadius: '50%' }} />
        Loading…
      </div>
    );
  }
  return (
    <div role="alert" style={{ padding: 40, textAlign: 'center', color: '#4A4A6A', fontSize: 13 }}>
      <div style={{ marginBottom: 12 }}>This did not load. Check your internet connection, then try again.</div>
      <button type="button" onClick={load.reload} style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid #1A5F9C', background: '#fff', color: '#1A5F9C', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
        Try again
      </button>
    </div>
  );
}
