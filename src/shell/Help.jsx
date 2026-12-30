import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Button, Field, Section } from '../ui';

// Words that say nothing about what is asked.
const SMALL_WORDS = new Set(['how', 'do', 'to', 'an', 'the', 'my', 'of', 'in', 'on', 'can', 'is', 'are', 'and', 'for', 'with', 'you', 'your', 'me', 'it', 'we', 'our', 'school', 'schools', 'set', 'up']);
const singular = (word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word);

// The articles that fit a question best. It only compares words, on this device.
function findArticles(articles, question) {
  const words = question.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !SMALL_WORDS.has(word)).map(singular);
  return articles
    .map((article) => {
      const body = [article.what, ...(article.steps || []), ...(article.tips || [])].join(' ');
      const score = words.reduce((sum, word) => {
        const begins = new RegExp(`\\b${word}`, 'i'); // "stream" finds "streams", but "form" not "information"
        return sum + (begins.test(article.title) ? 5 : 0) + (article.keywords.includes(word) ? 3 : 0) + (begins.test(body) ? 1 : 0);
      }, 0);
      return { article, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ article }) => article);
}

// What the help window shows: a search box, help for the page that is open, and the
// articles by module. sections: [{ label, pages, articles }], see helpLoader.jsx.
export default function Help({ sections, page, title, access, go }) {
  const [question, setQuestion] = useState('');
  const [reading, setReading] = useState(null);
  const found = useMemo(() => findArticles(sections.flatMap((section) => section.articles), question), [sections, question]);
  const forPage = [page?.id, page?.as].flatMap((id) => sections.map((section) => section.pages[id])).find(Boolean);

  if (reading) {
    const target = reading.page && access.find(reading.page);
    return (
      <>
        <div><Button small icon={ArrowLeft} onClick={() => setReading(null)}>All help</Button></div>
        <Section level={3} title={reading.title}><Guide text={reading} /></Section>
        {target && <div><Button variant="primary" onClick={() => go(target.id)}>Open {target.label}</Button></div>}
      </>
    );
  }
  return (
    <>
      <Field label="What do you want to do?" placeholder="For example: print a receipt" value={question} onChange={(event) => setQuestion(event.target.value)} />
      {question.trim() ? (
        <Section level={3} title={found.length ? 'This may help' : 'Nothing found'}>
          {found.length ? <Topics articles={found} onRead={setReading} /> : <p>Try other words, such as the name of the page: fees, marks, streams, receipts.</p>}
        </Section>
      ) : (
        <>
          {forPage && <Section level={3} title={title}><Guide text={forPage} /></Section>}
          {sections.filter((section) => section.articles.length).map((section) => (
            <Section key={section.label} level={3} title={section.label}><Topics articles={section.articles} onRead={setReading} /></Section>
          ))}
        </>
      )}
    </>
  );
}

function Topics({ articles, onRead }) {
  return (
    <div className="sh-rows">
      {articles.map((article) => (
        <button key={article.id} type="button" className="sh-row" onClick={() => onRead(article)}>
          <span className="sh-row-label">{article.title}</span><ChevronRight size={19} />
        </button>
      ))}
    </div>
  );
}

function Guide({ text }) {
  return (
    <div className="sh-guide">
      {text.what && <p>{text.what}</p>}
      {text.why && <p>{text.why}</p>}
      {text.steps?.length > 0 && <ol>{text.steps.map((step) => <li key={step}>{step}</li>)}</ol>}
      {text.tips?.length > 0 && <ul>{text.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>}
    </div>
  );
}
