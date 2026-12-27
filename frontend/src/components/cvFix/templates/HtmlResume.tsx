import { Fragment, type CSSProperties, type ReactNode } from 'react';
import type { ResumeDocument, SectionKey, TemplateId } from '../../../services/cvFixApi';
import { cssFamily } from './fonts';
import {
  PAGE_WIDTH, TEMPLATES, contactParts, dateRange, fitTokens, headingText, headingsFor, linkHref, linkText,
  photoRadius, printable, sectionOrder, upper, type HeadingKey, type TemplateTokens, type TextPart,
} from './tokens';

/**
 * The CV as HTML, for the live preview in the editor.
 *
 * Mirrors PdfResume element for element, reading the same tokens. Every
 * section, item and bullet carries data-cv-path (the card target_path it
 * stands for), which is how the preview finds what a selected card points at.
 * Empty sections are left out entirely, and so is the photo slot when there is
 * no photo: nothing is reserved for it.
 */

interface Props {
  doc: ResumeDocument;
  template: TemplateId;
  lang: string | null;
  /** How far the template is tightened to stay on one page (fitTokens). */
  fit?: number;
  /** Optional photo (data URL). */
  photo?: string | null;
  /** Whether links open. Off in thumbnails, which sit inside a button or a link of their own. */
  clickable?: boolean;
}

/** The light rounded frame of the "box" heading style, around a section or the header. */
function boxFrame(t: TemplateTokens): CSSProperties {
  return { border: `0.75pt solid ${t.ruleColor}`, borderRadius: '4pt', padding: '6pt 8pt' };
}

function Heading({ t, lang, children }: { t: TemplateTokens; lang: string | null; children: string }) {
  const boxed = t.headingStyle === 'box';
  const base: CSSProperties = {
    fontFamily: cssFamily(t.headingFont),
    fontSize: `${t.headingSize}pt`,
    fontWeight: 700,
    letterSpacing: t.headingUpper ? '0.06em' : '0.01em',
    color: t.accent,
    margin: boxed ? `0 0 ${t.itemGap * 0.6}pt` : `${t.sectionGap}pt 0 ${t.itemGap * 0.6}pt`,
  };
  const variant: CSSProperties =
    t.headingStyle === 'rule'
      ? { borderBottom: `0.75pt solid ${t.ruleColor}`, paddingBottom: '2pt' }
      : t.headingStyle === 'band'
        ? { background: t.bandColor, padding: '1.5pt 4pt' }
        : t.headingStyle === 'bar'
          ? { background: t.accent, color: '#ffffff', padding: '2pt 6pt' }
          : {};
  return <div style={{ ...base, ...variant }}>{headingText(children, t, lang)}</div>;
}

function LinkedText({ part, clickable }: { part: TextPart; clickable: boolean }) {
  if (!part.href) return <>{part.text}</>;
  const style: CSSProperties = { color: 'inherit', textDecoration: 'underline' };
  if (!clickable) return <span style={style}>{part.text}</span>;
  return <a href={part.href} target="_blank" rel="noopener noreferrer" style={style}>{part.text}</a>;
}

/** A title with its dates or link on the right. A right side that does not fit drops below the title. */
function Row({ left, right, t }: { left: ReactNode; right: ReactNode; t: TemplateTokens }) {
  return (
    <div data-cv-row style={{ display: 'flex', justifyContent: 'space-between', columnGap: '12pt', ...(typeof right === 'string' ? {} : { flexWrap: 'wrap' }) }}>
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

export function HtmlResume({ doc, template, lang, fit = 0, photo, clickable = false }: Props) {
  const t = fitTokens(TEMPLATES[template], fit);
  const h = headingsFor(lang);
  const boxed = t.headingStyle === 'box';
  const sectionStyle: CSSProperties | undefined = boxed ? { ...boxFrame(t), marginTop: `${t.sectionGap}pt` } : undefined;
  const section = (key: HeadingKey, body: ReactNode) => (
    <section data-cv-path={key} style={sectionStyle}>
      <Heading t={t} lang={lang}>{h[key]}</Heading>
      {body}
    </section>
  );
  const contact = contactParts(doc.contact);
  const shown = printable(doc);
  const skills = shown.skills;
  const headline = doc.contact.headline;

  const blocks: Record<SectionKey, ReactNode> = {
    summary: doc.summary.trim() && section('summary', <div data-cv-path="summary">{doc.summary}</div>),
    experience: shown.experience.length > 0 && section('experience', shown.experience.map((e) => (
      <div key={e.id} data-cv-path={`experience[${e.id}]`} style={{ marginBottom: `${t.itemGap}pt` }}>
        <Row t={t} right={dateRange(e.start, e.end, e.current, h)} left={[e.title, e.company].filter(Boolean).join(' · ')} />
        {e.location && <div style={{ color: t.muted }}>{e.location}</div>}
        <Bullets items={e.bullets} basePath={`experience[${e.id}]`} />
      </div>
    ))),
    education: shown.education.length > 0 && section('education', shown.education.map((e) => (
      <div key={e.id} data-cv-path={`education[${e.id}]`} style={{ marginBottom: `${t.itemGap}pt` }}>
        <Row t={t} right={dateRange(e.start, e.end, false, h)} left={[e.degree, e.school].filter(Boolean).join(' · ')} />
        {e.location && <div style={{ color: t.muted }}>{e.location}</div>}
        {e.details && <div>{e.details}</div>}
      </div>
    ))),
    skills: skills.length > 0 && section('skills', skills.map((g, i) => (
      <div key={i}>
        {g.group && <span style={{ fontWeight: 700 }}>{g.group}: </span>}
        {g.items.filter((x) => x.trim()).join(', ')}
      </div>
    ))),
    projects: shown.projects.length > 0 && section('projects', shown.projects.map((p) => (
      <div key={p.id} data-cv-path={`projects[${p.id}]`} style={{ marginBottom: `${t.itemGap}pt` }}>
        <Row
          t={t}
          left={p.name}
          right={p.link.trim() ? <LinkedText part={{ text: linkText(p.link), href: linkHref(p.link) }} clickable={clickable} /> : ''}
        />
        {p.tech && <div style={{ color: t.muted }}>{p.tech}</div>}
        <Bullets items={p.bullets} basePath={`projects[${p.id}]`} />
      </div>
    ))),
    languages: shown.languages.length > 0 && section('languages', (
      <div>{shown.languages.map((l) => [l.name, l.level && `(${l.level})`].filter(Boolean).join(' ')).join(' · ')}</div>
    )),
    certificates: shown.certificates.length > 0 && section('certificates', shown.certificates.map((c, i) => (
      <div key={i}>{[c.name, c.issuer, c.date].filter(Boolean).join(' · ')}</div>
    ))),
    other: shown.other.map(({ section: o, index }) => (
      <section key={index} data-cv-path={`other[${index}]`} style={sectionStyle}>
        {o.heading.trim() && <Heading t={t} lang={lang}>{o.heading}</Heading>}
        {o.items.filter((x) => x.trim()).map((item, j) => <div key={j}>{item}</div>)}
      </section>
    )),
  };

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
      <header
        data-cv-path="contact"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '14pt',
          flexDirection: t.photo.side === 'left' ? 'row-reverse' : 'row',
          ...(t.headerRule ? { borderBottom: `0.75pt solid ${t.ruleColor}`, paddingBottom: '8pt' } : {}),
          ...(boxed ? boxFrame(t) : {}),
        }}
      >
        <div data-cv-header-text style={{ flex: '1 1 0%', minWidth: '0px', textAlign: t.nameAlign }}>
          {t.headlineFirst && headline && (
            <div
              data-cv-path="contact.headline"
              style={{ fontSize: `${t.headlineSize}pt`, fontWeight: 700, letterSpacing: '0.14em', color: t.muted, marginBottom: '3pt' }}
            >
              {upper(headline, lang)}
            </div>
          )}
          <div
            style={{
              fontFamily: cssFamily(t.nameFont),
              fontSize: `${t.nameSize}pt`,
              fontWeight: 700,
              color: t.nameColor,
              lineHeight: 1.15,
              letterSpacing: `${t.nameSpacing}em`,
            }}
          >
            {t.nameUpper ? upper(doc.contact.full_name, lang) : doc.contact.full_name}
          </div>
          {!t.headlineFirst && headline && (
            <div data-cv-path="contact.headline" style={{ fontSize: `${t.headlineSize}pt`, color: t.accent, marginTop: '2pt' }}>
              {headline}
            </div>
          )}
          {contact.length > 0 && (
            <div style={{ color: t.muted, marginTop: '3pt' }}>
              {contact.map((part, i) => (
                <Fragment key={i}>{i > 0 && '  ·  '}<LinkedText part={part} clickable={clickable} /></Fragment>
              ))}
            </div>
          )}
        </div>
        {photo && (
          <img
            data-cv-photo
            src={photo}
            alt=""
            style={{
              width: `${t.photo.size}pt`,
              height: `${t.photo.size}pt`,
              objectFit: 'cover',
              borderRadius: `${photoRadius(t.photo)}pt`,
              flexShrink: 0,
            }}
          />
        )}
      </header>

      {sectionOrder(doc).map((key) => <Fragment key={key}>{blocks[key]}</Fragment>)}
    </div>
  );
}
