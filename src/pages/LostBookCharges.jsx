import { BookX } from 'lucide-react';
import LossCharges from '../components/finance/LossCharges';
import { books } from '../lib/library';

const BOOKS = {
  title: 'Lost books', thing: 'Book', one: 'a lost book', each: 'Each book', none: 'No lost book was charged this year', icon: BookX, many: books, isNumbered: true,
  department: 'The Library', inText: 'the Library', back: 'These are back in the library.',
  reads: 'get_library_charges', charges: 'charge_library_losses', takesOff: 'take_off_library_charge', settles: 'settle_library_losses', row: (one) => one,
};

// Finance, Lost books: what the Library asks to be charged, and charges for books that were found.
export default function LostBookCharges({ school, access }) {
  return <div className="ui ui-page" data-department="finance"><LossCharges school={school} access={access} of={BOOKS} /></div>;
}
