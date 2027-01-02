import { useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle } from 'lucide-react';
import { longDate } from '../../lib/format';
import { AT_SCHOOL } from '../../lib/place';
import { useLoad } from '../../lib/useLoad';
import { Button, Dialog, Notice, Waiting } from '../../ui';

// How the crew gets the bus app: the address of the page to install it from, to copy or to send. The page
// and what it says about the newest version are in public/bus-app.
export default function BusAppWindow(props) {
  return AT_SCHOOL ? <NotHere {...props} /> : <TheApp {...props} />;
}

// The phone of a bus is on the road, where it cannot reach the school’s own computer.
function NotHere({ onClose }) {
  return (
    <Dialog open title="The bus app" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <p>The bus app works over the internet, and this app is on the school’s own computer. So it cannot be used here yet. Print the bus lists for the crew instead: they are under Transport, Bus lists.</p>
    </Dialog>
  );
}

function TheApp({ onClose }) {
  const page = `${window.location.origin}/bus-app/index.html`;
  const [app, setApp] = useState(null);
  const [copied, setCopied] = useState(false);
  const load = useLoad('bus-app', async () => {
    const answer = await fetch('/bus-app/app.json', { cache: 'no-store' });
    if (!answer.ok) throw new Error('The page of the bus app did not answer.');
    return answer.json();
  }, setApp);
  const copy = async () => { await navigator.clipboard.writeText(page); setCopied(true); };
  const words = `The app for the school bus. Open this on the phone of the bus, and install it: ${page}`;
  return (
    <Dialog open title="Give the crew the bus app" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      {!app ? <Waiting label="Looking for the newest version" rows={3} failed={load.status === 'failed'} onRetry={load.reload}>The page of the app did not load.</Waiting> : !app.file ? (
        <Notice>The bus app is not out yet. When it is, its address stands here.</Notice>
      ) : (
        <>
          <p>Open this address on the phone of the bus. The page says how to install the app, in English and Kiswahili. It is for Android phones.</p>
          <p className="tr-address"><strong>{page}</strong><span className="ui-small">Version {app.version}, {longDate(app.day)}</span></p>
          <div className="ui-actions">
            {navigator.clipboard && <Button icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy the address'}</Button>}
            <a className="ui-button ui-button-secondary" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true" />Send by WhatsApp</a>
            <a className="ui-button ui-button-secondary" href={page} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden="true" />Look at the page</a>
          </div>
          <p className="ui-note">They sign in with the email address or phone number, and the password, that they have for the school. The app needs a screen lock on the phone, since it shows children’s names.</p>
        </>
      )}
    </Dialog>
  );
}
