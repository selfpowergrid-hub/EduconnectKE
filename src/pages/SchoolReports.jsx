import { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer, Users } from 'lucide-react';
import { Bars } from '../components/Bars';
import ClassSelect from '../components/common/ClassSelect';
import PrintDialog from '../components/PrintDialog';
import { usePageEstimate } from '../components/PrintSizer';
import { saveExcel } from '../lib/excel';
import { isBoarder } from '../lib/feeBalance';
import { className, count, genderOf, longDate, nameOf } from '../lib/format';
import { printReport, REPORT_CELL } from '../lib/printReport';
import { excelOf, LISTS, schoolLists } from '../lib/schoolLists';
import { gradeCodesForSchool, levelNamesForSchool, levelOfClass } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { answers, useLoad } from '../lib/useLoad';
import { usePrintSettings } from '../lib/usePrintSettings';
import { PageLink } from '../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, Table, useToast, Waiting } from '../ui';
import SchoolListPaper from './SchoolListPaper';
import './Marksheets.css';

// People, School reports: lists of learners for the office, for families and for the ministry.

const EVERY = 'all';
const LEVEL = 'level '; // in front of the name of a level, in the list of classes
const PAPER = 'school-report-print';

export default function SchoolReports({ school, access }) {
  const order = useMemo(() => gradeCodesForSchool(school.schoolType), [school.schoolType]);
  const levels = levelNamesForSchool(school.schoolType);
  const [id, setId] = useState('students');
  const [classes, setClasses] = useState(EVERY); // all, one level or one class
  const [stream, setStream] = useState(EVERY);
  const [sort, setSort] = useState('name');
  const [got, setGot] = useState({ learners: [], guardians: [], streams: [], info: null });
  const table = (name) => supabase.from(name).select('*').eq('school_id', school.id);
  const load = useLoad(school.id, () => answers({
    learners: table('students'), guardians: table('student_guardians').order('created_at'), streams: table('streams'), info: table('school_information').maybeSingle(),
  }), ({ learners, guardians, streams, info }) => setGot({ learners: learners || [], guardians: guardians || [], streams: streams || [], info }));

  const { learners, info } = got;
  const report = LISTS.find((one) => one.id === id);
  const isCount = id === 'enrolment';
  const isClass = order.includes(classes);
  // A stream belongs to a class when one of its learners is in it.
  const streams = useMemo(() => got.streams.filter((one) => learners.some((learner) => learner.level_id === classes && learner.stream_id === one.id)), [got.streams, learners, classes]);
  const ofStream = !isCount && isClass && stream !== EVERY ? stream : null;
  const list = useMemo(() => {
    const codes = classes === EVERY ? order : order.includes(classes) ? [classes] : order.filter((code) => levelOfClass(code) === classes.slice(LEVEL.length));
    return schoolLists({ ...got, codes, order, stream: ofStream, sort });
  }, [got, classes, order, ofStream, sort]);
  const outside = learners.filter((one) => !order.includes(one.level_id)).length;

  const streamName = streams.find((one) => one.id === ofStream)?.name;
  const scope = classes === EVERY ? 'All Classes' : isClass ? [className(classes), streamName].filter(Boolean).join(' · ') : classes.slice(LEVEL.length);
  const where = classes === EVERY ? 'every class' : isClass ? className(classes, streamName) : classes.slice(LEVEL.length);
  return (
    <div className="ui ui-page" data-department="people">
      <div className="ui-filters-many">
        <div className="ui-filter-long">
          <Field as="select" label="Report" value={id} onChange={(event) => setId(event.target.value)}>
            {LISTS.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        </div>
        <ClassSelect schoolType={school.schoolType} label="Classes" value={classes} onChange={(event) => { setClasses(event.target.value); setStream(EVERY); }}>
          <option value={EVERY}>Every class</option>
          {levels.length > 1 && levels.map((one) => <option key={one} value={LEVEL + one}>All of {one}</option>)}
        </ClassSelect>
        {!isCount && streams.length > 0 && (
          <Field as="select" label="Stream" value={stream} onChange={(event) => setStream(event.target.value)}>
            <option value={EVERY}>All streams</option>
            {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        {!isCount && (
          <Field as="select" label="In order of" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="name">Name</option>
            <option value="adm">Admission number</option>
          </Field>
        )}
      </div>
      {load.status !== 'ready' ? <Waiting label="Loading the list" rows={8} failed={load.status === 'failed'} onRetry={load.reload} />
        : !(isCount ? list.enrolment : list.rows).length ? <EmptyState icon={Users} title={`There are no learners in ${where}`} />
        : (
          <Section
            title={`${report.name}, ${where}`}
            description={`${report.about} ${count(isCount ? list.total.total : list.rows.length, 'learner')}.`}
            actions={<><ExcelFile {...{ report, list, scope }} /><PrintList key={id} {...{ report, list, scope, school, info }} /></>}
          >
            {outside > 0 && classes === EVERY && <Notice tone="warn">{count(outside, 'learner')} {outside === 1 ? 'is' : 'are'} not on any list here, because {outside === 1 ? 'the class is' : 'their classes are'} not one that the school teaches.</Notice>}
            <List {...{ id, list }} learnerPage={access.find('learner')} />
          </Section>
        )}
    </div>
  );
}

function PrintList({ report, list, scope, school, info }) {
  const [isOpen, setIsOpen] = useState(false);
  const [own, setOwn] = useState(''); // a title in place of the usual one
  const [settings, change] = usePrintSettings();
  const title = own.trim() || report.title;
  const pages = usePageEstimate({ containerId: PAPER, scale: settings.scale, font: settings.font, autoPx: REPORT_CELL(false), deps: [isOpen, list] });
  return (
    <>
      <Button icon={Printer} onClick={() => setIsOpen(true)}>Print</Button>
      <PrintDialog open={isOpen} onClose={() => setIsOpen(false)} title={`Print: ${report.name}`} {...{ settings, pages }} onChange={change} onPrint={() => printReport({ from: PAPER, title, isList: true, settings })}>
        <Field label="Title on the paper" value={own} placeholder={report.title} maxLength={90} onChange={(event) => setOwn(event.target.value)} />
      </PrintDialog>
      {isOpen && <div className="paper" aria-hidden="true"><div id={PAPER}><SchoolListPaper id={report.id} {...{ list, title, scope, school, info }} /></div></div>}
    </>
  );
}

function ExcelFile({ report, list, scope }) {
  const say = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const save = async () => {
    setIsBusy(true);
    try {
      await saveExcel({ name: `${report.name} ${scope}`, sheet: report.name, ...excelOf(report.id, list) });
    } catch (error) {
      console.error('The Excel file was not made:', error);
      say('The file was not made. Check your internet connection, then try again.', 'bad');
    }
    setIsBusy(false);
  };
  return <Button icon={FileSpreadsheet} disabled={isBusy} onClick={save}>Excel</Button>;
}

/* ---- The lists on the screen ---- */

const MANY = 50;
const right = { align: 'right' };
const NONE = '–';
const Missing = ({ children }) => <span className="ui-warn">{children}</span>;
const Phone = ({ number }) => <a className="ui-nowrap" href={`tel:${number.replace(/[^\d+]/g, '')}`}>{number}</a>;
const gender = ({ learner }) => ({ M: 'Boy', F: 'Girl' }[genderOf(learner)] || <Missing>Not on record</Missing>);
const boarding = ({ learner }) => (isBoarder(learner) ? 'Boarder' : 'Day');

function List({ id, list, learnerPage }) {
  const { rows, missing, total } = list;
  const name = {
    key: 'name', label: 'Learner',
    render: ({ learner }) => (
      <>
        {learnerPage ? <PageLink page={learnerPage} open={{ learner: learner.id }}>{nameOf(learner)}</PageLink> : nameOf(learner)}
        <span className="ui-small">{learner.adm_no}</span>
      </>
    ),
  };
  const ofClass = { key: 'class', label: 'Class', render: (row) => className(row.learner.level_id, row.stream) };
  const all = { rows, most: MANY, rowKey: (row) => row.learner.id };

  if (id === 'students') {
    return <Table label="Learners" {...all} columns={[name, ofClass, { key: 'gender', label: 'Gender', render: gender }, { key: 'boarding', label: 'Boarding', isWide: true, render: boarding }]} />;
  }
  if (id === 'guardians') {
    return (
      <>
        {missing.guardian > 0 && <Notice tone="warn">{count(missing.guardian, 'learner')} {missing.guardian === 1 ? 'has' : 'have'} no parent or guardian on record.</Notice>}
        <Table label="Parents and guardians" {...all} columns={[
          name, { ...ofClass, isWide: true },
          {
            key: 'family', label: 'Parents and guardians',
            render: ({ learner, family }) => (family.length ? family.map((one) => (
              <div key={one.id}>
                {one.full_name || 'No name'}
                <span className="ui-small">{one.relationship}{one.is_primary && family.length > 1 && ', to call first'}{one.phone && <>, <Phone number={one.phone} /></>}{one.email && <>, {one.email}</>}</span>
              </div>
            )) : <><Missing>None on record</Missing>{learner.parent_phone && <span className="ui-small">Only a number: <Phone number={learner.parent_phone} /></span>}</>),
          },
        ]} />
      </>
    );
  }
  if (id === 'emergency') {
    return (
      <>
        {missing.phone > 0 && <Notice tone="warn">{count(missing.phone, 'learner')} {missing.phone === 1 ? 'has' : 'have'} no number to call.</Notice>}
        <Table label="Emergency contacts" {...all} columns={[
          name, { ...ofClass, isWide: true },
          { key: 'who', label: 'Whom to call', render: ({ contact }) => (contact ? <>{contact.full_name || 'No name on record'}<span className="ui-small">{contact.relationship}</span></> : <Missing>Nobody on record</Missing>) },
          { key: 'phone', label: 'Phone', render: ({ contact }) => (contact?.phone ? <Phone number={contact.phone} /> : <Missing>Missing</Missing>) },
        ]} />
      </>
    );
  }
  if (id === 'kemis') {
    const text = (value) => value || <Missing>Missing</Missing>;
    return (
      <>
        <Bars label="What is on record" rows={list.captured.map((one) => ({ label: { 'Birth Cert No': 'Birth certificate', 'Date of Birth': 'Date of birth' }[one.label] || one.label, value: one.percent, text: `${one.percent}%` }))} />
        <p>What is missing can be filled in on the Learners page. Then press Excel to get the list for KEMIS.</p>
        <div className="ms-table">
          <Table label="KEMIS register" {...all} columns={[
            name, ofClass,
            { key: 'upi', label: 'UPI / Maisha', render: ({ learner }) => text(learner.upi_number) },
            { key: 'birth', label: 'Birth certificate', render: ({ learner }) => text(learner.birth_cert_no) },
            { key: 'born', label: 'Born', render: ({ learner }) => (learner.date_of_birth ? longDate(learner.date_of_birth) : text()) },
            { key: 'gender', label: 'Gender', render: gender },
            { key: 'nationality', label: 'Nationality', render: ({ learner }) => learner.nationality || 'Kenyan' },
            { key: 'boarding', label: 'Boarding', render: boarding },
            { key: 'needs', label: 'Special needs', render: ({ learner }) => learner.special_needs || NONE },
          ]} />
        </div>
      </>
    );
  }
  return (
    <>
      {total.unknown > 0 && <Notice tone="warn">{count(total.unknown, 'learner')} {total.unknown === 1 ? 'has' : 'have'} no gender on record, so boys and girls do not add up to the total. It can be set on the Learners page.</Notice>}
      <div className="ms-table sr-count">
        <Table label="Enrolment" rows={list.enrolment} rowKey={(row) => row.code} total={{ ...total, name: 'Together' }} columns={[
          { key: 'name', label: 'Class' }, { key: 'boys', label: 'Boys', ...right }, { key: 'girls', label: 'Girls', ...right },
          { key: 'total', label: 'Total', ...right, render: (row) => <strong>{row.total}</strong> }, { key: 'boarders', label: 'Boarders', ...right }, { key: 'day', label: 'Day', ...right },
        ]} />
      </div>
    </>
  );
}
