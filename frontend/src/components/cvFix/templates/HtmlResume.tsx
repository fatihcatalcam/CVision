import type { CSSProperties, ReactNode } from 'react';
import type { ResumeDocument, TemplateId } from '../../../services/cvFixApi';
import { cssFamily } from './fonts';
import {
  PAGE_WIDTH, TEMPLATES, contactParts, dateRange, fitTokens, headingsFor, printable, upper,
  type HeadingKey, type TemplateTokens,
} from './tokens';

/**
 * The CV as HTML, for the live preview in the editor.
 *
 * Mirrors PdfResume element for element, reading the same tokens. Every
 * section, item and bullet carries data-cv-path (the card target_path it
 * stands for), which is how the preview finds what a selected card points at.
 * Empty sections are left out entirely.
 */

interface Props {
  doc: ResumeDocument;
  template: TemplateId;
  lang: string | null;
  /** How far the template is tightened to stay on one page (fitTokens). */
  fit?: number;
}

function Heading({ t, lang, children }: { t: TemplateTokens; lang: string | null; children: string }) {
  const base: CSSProperties = {
    fontSize: `${t.headingSize}pt`,
    fontWeight: 700,
    letterSpacing: '0.06em',
    color: t.accent,
    margin: `${t.sectionGap}pt 0 ${t.itemGap * 0.6}pt`,
  };
  const variant: CSSProperties =
    t.headingStyle === 'rule'
      ? { borderBottom: `0.75pt solid ${t.text}`, paddingBottom: '2pt' }
      : t.headingStyle === 'band'
        ? { background: t.bandColor, padding: '1.5pt 4pt' }
        : {};
  return <div style={{ ...base, ...variant }}>{upper(children, lang)}</div>;
}

function Row({ left, right, t }: { left: ReactNode; right: string; t: TemplateTokens }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12pt' }}>
      <div style={{ fontWeight: 700 }}>{left}</div>
      {right && <div style={{ color: t.muted, whiteSpace: 'nowrap' }}>{right}</div>}
    </div>
  );
}

function Bullets({ items, basePath }: { items: string[]; basePath: string }) {
  const shown = items.map((b, i) => [b, i] as const).filter(([b]) => b.trim());
  if (!shown.length) return null;
  return (
    <ul style={{ margin: '2pt 0 0', paddingLeft: '12pt', listStyleType: 'disc' }}>
      {shown.map(([b, i]) => (
        <li key={i} data-cv-path={`${basePath}.bullets[${i}]`} style={{ margin: '1pt 0' }}>{b}</li>
      ))}
    </ul>
  );
}

export function HtmlResume({ doc, template, lang, fit = 0 }: Props) {
  const t = fitTokens(TEMPLATES[template], fit);
  const h = headingsFor(lang);
  const section = (key: HeadingKey, body: ReactNode) => (
    <section data-cv-path={key}>
      <Heading t={t} lang={lang}>{h[key]}</Heading>
      {body}
    </section>
  );
  const contact = contactParts(doc.contact);
  const shown = printable(doc);
  const skills = shown.skills;

  return (
    <div
      className="cv-paper"
      style={{
        width: `${PAGE_WIDTH}pt`,
        boxSizing: 'border-box',
        padding: `${t.pagePadding}pt`,
        fontFamily: cssFamily(t.fontFamily),
        fontSize: `${t.baseSize}pt`,
        lineHeight: t.lineHeight,
        color: t.text,
        background: '#ffffff',
        textAlign: 'left',
      }}
    >
      <header data-cv-path="contact" style={{ textAlign: t.nameAlign }}>
        <div style={{ fontSize: `${t.nameSize}pt`, fontWeight: 700, color: t.accent, lineHeight: 1.15 }}>
          {doc.contact.full_name}
        </div>
        {doc.contact.headline && (
          <div data-cv-path="contact.headline" style={{ fontSize: `${t.headlineSize}pt`, color: t.accent, marginTop: '2pt' }}>
            {doc.contact.headline}
          </div>
        )}
        {contact.length > 0 && (
          <div style={{ color: t.muted, marginTop: '3pt' }}>{contact.join('  ·  ')}</div>
        )}
      </header>

      {doc.summary.trim() && section('summary', <div data-cv-path="summary">{doc.summary}</div>)}

      {shown.experience.length > 0 && section('experience', shown.experience.map((e) => (
        <div key={e.id} data-cv-path={`experience[${e.id}]`} style={{ marginBottom: `${t.itemGap}pt` }}>
          <Row t={t} right={dateRange(e.start, e.end, e.current, h)} left={[e.title, e.company].filter(Boolean).join(' · ')} />
          {e.location && <div style={{ color: t.muted }}>{e.location}</div>}
          <Bullets items={e.bullets} basePath={`experience[${e.id}]`} />
        </div>
      )))}

      {shown.education.length > 0 && section('education', shown.education.map((e) => (
        <div key={e.id} data-cv-path={`education[${e.id}]`} style={{ marginBottom: `${t.itemGap}pt` }}>
          <Row t={t} right={dateRange(e.start, e.end, false, h)} left={[e.degree, e.school].filter(Boolean).join(' · ')} />
          {e.location && <div style={{ color: t.muted }}>{e.location}</div>}
          {e.details && <div>{e.details}</div>}
        </div>
      )))}

      {skills.length > 0 && section('skills', skills.map((g, i) => (
        <div key={i}>
          {g.group && <span style={{ fontWeight: 700 }}>{g.group}: </span>}
          {g.items.filter((x) => x.trim()).join(', ')}
        </div>
      )))}

      {shown.projects.length > 0 && section('projects', shown.projects.map((p) => (
        <div key={p.id} data-cv-path={`projects[${p.id}]`} style={{ marginBottom: `${t.itemGap}pt` }}>
          <Row t={t} right="" left={p.name} />
          {(p.link || p.tech) && <div style={{ color: t.muted }}>{[p.link, p.tech].filter(Boolean).join(' · ')}</div>}
          <Bullets items={p.bullets} basePath={`projects[${p.id}]`} />
        </div>
      )))}

      {shown.languages.length > 0 && section('languages', (
        <div>{shown.languages.map((l) => [l.name, l.level && `(${l.level})`].filter(Boolean).join(' ')).join(' · ')}</div>
      ))}

      {shown.certificates.length > 0 && section('certificates', shown.certificates.map((c, i) => (
        <div key={i}>{[c.name, c.issuer, c.date].filter(Boolean).join(' · ')}</div>
      )))}

      {shown.other.map(({ section: o, index }) => (
        <section key={index} data-cv-path={`other[${index}]`}>
          {o.heading.trim() && <Heading t={t} lang={lang}>{o.heading}</Heading>}
          {o.items.filter((x) => x.trim()).map((item, j) => <div key={j}>{item}</div>)}
        </section>
      ))}
    </div>
  );
}
