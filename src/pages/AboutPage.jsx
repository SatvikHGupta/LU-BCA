import { Link } from 'react-router-dom';
import { aboutData } from '../lib/aboutData.js';
import { notesTree } from '../lib/notesLoader.js';

const data = aboutData(notesTree);

export default function AboutPage() {
  return (
    <article className="about-page">
      <h1>{data.heading}</h1>
      <p>{data.intro}</p>
      {data.faq.map(([q, a]) => (
        <section key={q}>
          <h2>{q}</h2>
          <p>{a}</p>
        </section>
      ))}
      <p><Link to="/contact">Contact</Link></p>
      {data.streams.map((s) => (
        <section key={s.href}>
          <h2><Link to={s.href}>{s.name} notes</Link></h2>
          {s.groups.map((g) => (
            <div key={g.href}>
              <h3><Link to={g.href}>{g.title}</Link></h3>
              <ul>{g.links.map((l) => <li key={l.href}><Link to={l.href}>{l.text}</Link></li>)}</ul>
            </div>
          ))}
        </section>
      ))}
    </article>
  );
}
