import { UserPlus } from 'lucide-react';
import { count, kes, money } from '../../lib/format';
import { allowancesOf, grossOf } from '../../lib/usePayroll';
import { sum } from '../../modules/finance/amounts';
import { Badge } from '../../ui';
import Listing from '../common/Listing';

const isPaid = (row) => !!row.pay?.is_active && grossOf(row.pay) > 0;

// Payroll, Employees: who is on the payroll, and what they get in a month.
export default function Employees({ book, onOpen }) {
  return (
    <Listing
      title="Employees" rows={book.staff} placeholder="Name, work or KRA PIN" textOf={(row) => [row.full_name, row.work, row.pay?.kra_pin].join(' ')}
      filter={{ label: 'Which', start: 'all', options: { all: { name: 'All staff' }, on: { name: 'On the payroll', test: isPaid }, off: { name: 'Not on the payroll', test: (row) => !isPaid(row), none: 'All staff are on the payroll.' } } }}
      describe={(rows) => `${count(rows.filter(isPaid).length, 'employee')} on the payroll, for ${kes(sum(rows.filter(isPaid), (row) => grossOf(row.pay)))} a month before tax.`}
      empty={{ icon: UserPlus, title: 'There is no staff yet', text: 'Add them under People, Staff. Then set up here what each is paid.' }}
      columns={[
        { key: 'name', label: 'Name', render: (row) => <><button type="button" className="ui-link" onClick={() => onOpen('pay', { id: row.id })}>{row.full_name}</button><span className="ui-small">{[row.work, isPaid(row) && !row.pay.kra_pin && 'no KRA PIN'].filter(Boolean).join(', ')}</span></> },
        { key: 'basic', label: 'Basic', align: 'right', isWide: true, render: (row) => (row.pay ? money(row.pay.basic_salary) : '–') },
        { key: 'more', label: 'Allowances', align: 'right', isWide: true, render: (row) => (row.pay ? money(allowancesOf(row.pay)) : '–') },
        { key: 'gross', label: 'In a month', align: 'right', render: (row) => (isPaid(row) ? <strong>{money(grossOf(row.pay))}</strong> : <Badge>{row.pay && !row.pay.is_active ? 'Not paid now' : 'Not set up'}</Badge>) },
      ]}
    />
  );
}
