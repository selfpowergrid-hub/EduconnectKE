import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, Timer } from 'lucide-react';
import '../../components/sports/sports.css';
import TestingDayWindow from '../../components/sports/TestingDayWindow';
import { get, saveProblem } from '../../lib/saving';
import { count, longDate } from '../../lib/format';
import { classesOf } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Notice, Section, Table, useToast, Waiting } from '../../ui';

// Sports, Testing: the testing days of the school.
export default function Testing({ school, access }) {
  const say = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const load = useLoad(school.id, async () => {
    const [days, tests] = await Promise.all([
      get(supabase.rpc('get_sports_testing_days', { p_school_id: school.id })),
      get(supabase.rpc('get_sports_tests', { p_school_id: school.id })),
    ]);
    return { ...days, tests: tests.tests };
  }, setData);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  if (!data) return <div className="ui ui-page" data-department="sports"><Waiting label="Loading the testing days" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>The testing days did not load.</Waiting></div>;

  const mayEdit = access.can('sports.edit');
  const maySetUp = access.can('sports.setup');
  const usable = data.tests.filter((one) => one.is_active);
  const addUsual = async () => {
    setBusy(true);
    setProblem('');
    try {
      const added = await get(supabase.rpc('add_usual_sport_tests', { p_school_id: school.id }));
      await load.reload();
      say(`${count(added, 'test')} added. Change them in Sports settings.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  const open = (id) => navigate(addressOf(access.find('sports-testing-day'), { day: id }));

  return (
    <div className="ui ui-page" data-department="sports">
      {problem && <Notice tone="bad">{problem}</Notice>}
      {!usable.length && !data.days.length ? (
        <EmptyState icon={Timer} title="First choose the tests" action={maySetUp && <Button variant="primary" busy={busy} onClick={addUsual}>Add the usual tests</Button>}>
          {maySetUp ? 'Nine tests that need a stopwatch, a tape and a ball: a sprint, a jump, a run and more, with height and weight. You can change them afterwards.' : 'The head of sports has to choose the fitness tests first.'}
        </EmptyState>
      ) : (
        <Section
          title="Testing days" description="On a testing day, classes do a few tests, such as a sprint and a jump. The talent list is worked out from the figures."
          actions={mayEdit && usable.length > 0 && <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>New testing day</Button>}
        >
          {!data.days.length ? <EmptyState icon={Timer} title="No testing day yet">{mayEdit ? 'Set one up, then type the figures or print blank sheets.' : 'The games teachers set them up.'}</EmptyState> : (
            <Table
              label="Testing days" rows={data.days}
              columns={[
                { key: 'name', label: 'Testing day', render: (one) => <><PageLink page={access.find('sports-testing-day')} open={{ day: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small ui-phone-only">{classesOf(one)}</span></> },
                { key: 'day', label: 'Day', render: (one) => longDate(one.day) },
                { key: 'classes', label: 'Classes', isWide: true, render: classesOf },
                { key: 'tests', label: 'Tests', align: 'right', isWide: true, render: (one) => one.test_ids.length },
                { key: 'tested', label: 'Tested', align: 'right' },
              ]}
            />
          )}
        </Section>
      )}
      {adding && <TestingDayWindow day={null} classes={data.classes} tests={data.tests} school={school} onClose={() => setAdding(false)} onSaved={open} />}
    </div>
  );
}
