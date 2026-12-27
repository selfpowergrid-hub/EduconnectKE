import { longDate } from '../../lib/format';
import { LOSSES, moreAbout } from '../../lib/followUp';
import { daysLate, dueInWords } from '../../lib/lending';
import { Badge } from '../../ui';

// Small parts of the pages about missing books.

const thisYear = () => String(new Date().getFullYear());

// Until when someone has a book. Late: in red.
export const Due = ({ loan }) => (loan.due_on ? <span className={`ui-small${daysLate(loan) ? ' lb-late' : ''}`}>{dueInWords(loan)}</span> : null);

// The books that a learner has, side by side. Library books say until when, and textbooks from an
// earlier year say since when.
export const BooksOut = ({ books }) => (
  <span className="lb-has">
    {books.map((one) => (
      <span key={one.id} className="lb-has-one">{one.title} <span className="lb-number">{one.number}</span>{one.due_on ? <Due loan={one} /> : one.given_on.slice(0, 4) < thisYear() && <span className="ui-small lb-few">since {longDate(one.given_on)}</span>}</span>
    ))}
  </span>
);

// How it stands with a lost book.
export const LossState = ({ loss }) => <><Badge tone={LOSSES[loss.state].tone}>{LOSSES[loss.state].name}</Badge>{moreAbout(loss) && <span className="ui-small">{moreAbout(loss)}</span>}</>;

// Whom to call. Only who works in the library gets it from the database.
export function Contact({ contact }) {
  if (!contact) return '–';
  return <>{contact.name}{contact.phone && <a className={contact.name ? 'ui-small ui-link lb-phone' : 'ui-link lb-phone'} href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>{contact.phone}</a>}</>;
}
