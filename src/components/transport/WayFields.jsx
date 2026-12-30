import { changeWay, seatsInWords, stopsFor, takesBus, WAYS } from '../../lib/transport';
import { Field } from '../../ui';

// The boxes for how one learner comes and goes.
//   form    wayForm(). onChange gets the whole form, with what changes along (changeWay)
//   setup   get_transport_setup()
//   wrong   what is wrong, by box
export default function WayFields({ form, onChange, setup, wrong = {} }) {
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => onChange(changeWay(form, { [key]: event.target.value })) });
  const ways = <><option value="">Not known</option>{Object.entries(WAYS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</>;
  const buses = setup.buses.filter((one) => one.is_active);
  const stops = stopsFor(setup, form.bus_id);
  const stopList = (when) => <><option value="">Not chosen yet</option>{stops.map((one) => <option key={one.id} value={one.id}>{one.name}{one[when] ? `, ${one[when]}` : ''}</option>)}</>;
  const isCollected = form.go_by && (form.go_by !== 'bus' || form.collect_by || form.collect_phone);
  return (
    <>
      <div className="ui-form">
        <Field as="select" label="Comes to school by" {...box('come_by')}>{ways}</Field>
        <Field as="select" label="Goes home by" {...box('go_by')}>{ways}</Field>
      </div>
      {takesBus(form) && (
        <div className="ui-form">
          <Field as="select" label="Bus" {...box('bus_id')}>
            <option value="">No seat yet</option>
            {buses.map((one) => <option key={one.id} value={one.id}>{one.name} ({seatsInWords(one)})</option>)}
          </Field>
          {form.bus_id && form.come_by === 'bus' && <Field as="select" label="Gets on at" {...box('on_stop_id')}>{stopList('morning')}</Field>}
          {form.bus_id && form.go_by === 'bus' && <Field as="select" label="Gets off at" {...box('off_stop_id')}>{stopList('afternoon')}</Field>}
        </div>
      )}
      {takesBus(form) && !buses.length && <p className="ui-note">There are no buses yet. Whoever has full control of Transport adds them under Buses.</p>}
      {form.bus_id && !stops.length && <p className="ui-note">This bus has no route with stops yet.</p>}
      {isCollected && (
        <div className="ui-form">
          <Field label="Who may collect them" placeholder="Such as Aunt Rose" {...box('collect_by')} />
          <Field label="Their phone" type="tel" {...box('collect_phone')} />
        </div>
      )}
      <Field label="Note" placeholder="Such as walks with an older sister" {...box('note')} />
    </>
  );
}
