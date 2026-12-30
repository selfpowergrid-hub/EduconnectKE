import { useState } from 'react';
import { CircleStop } from 'lucide-react';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { timeOf } from '../../lib/transport';
import { Button, useAsk, useToast } from '../../ui';

const QUIET = 10 * 60_000;

// For a trip that no phone ends any more, because it broke or was lost. Only once nothing was heard for
// ten minutes: until then its crew does it. heard: when that was. now: in milliseconds.
export default function EndTrip({ bus, trip, school, heard, now, onDone }) {
  const ask = useAsk();
  const say = useToast();
  const [busy, setBusy] = useState(false);
  if (now - Date.parse(heard) < QUIET) return null;
  const end = async () => {
    if (!await ask({
      title: `End the trip of ${bus.name}?`, action: 'End the trip', danger: true,
      body: `Its phone has not said where it is since ${timeOf(heard)}. First call the crew, and make sure that nobody is left on the bus. If the phone comes back, what it still has is added.`,
    })) return;
    setBusy(true);
    try {
      await get(supabase.rpc('end_transport_trip', { p_school_id: school.id, p_trip_id: trip.id }));
      await onDone();
      say(`The trip of ${bus.name} has ended.`);
    } catch (error) { say(saveProblem(error), 'bad'); }
    setBusy(false);
  };
  return <div><Button small icon={CircleStop} busy={busy} onClick={end}>End this trip</Button></div>;
}
