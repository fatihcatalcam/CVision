import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { ReactNode } from 'react';
import type { ResumeDocument, TemplateId } from '../../../services/cvFixApi';
import {
  TEMPLATES, contactParts, dateRange, fitTokens, headingsFor, printable, upper,
  type HeadingKey, type TemplateTokens,
} from './tokens';

/**
 * The CV as a PDF (react-pdf). Mirrors HtmlResume element for element and
 * reads the same tokens, so the download looks like the preview.
 *
 * ATS rules this keeps: one column, real text in an embedded font (no images),
 * nothing in a page header or footer, standard headings in the CV's language.
 * A heading never ends a page on its own (minPresenceAhead).
 */

function styles(t: TemplateTokens) {
  return StyleSheet.create({
    page: {
      fontFamily: t.fontFamily,
      fontSize: t.baseSize,
      lineHeight: t.lineHeight,
      color: t.text,
      padding: t.pagePadding,
    },
    name: { fontSize: t.nameSize, fontWeight: 700, color: t.accent, lineHeight: 1.15, textAlign: t.nameAlign },
    headline: { fontSize: t.headlineSize, color: t.accent, marginTop: 2, textAlign: t.nameAlign },
    contact: { color: t.muted, marginTop: 3, textAlign: t.nameAlign },
    heading: {
      fontSize: t.headingSize,
      fontWeight: 700,
      letterSpacing: t.headingSize * 0.06,
      color: t.accent,
      marginTop: t.sectionGap,
      marginBottom: t.itemGap * 0.6,
      ...(t.headingStyle === 'rule' ? { borderBottomWidth: 0.75, borderBottomColor: t.text, paddingBottom: 2 } : {}),
      ...(t.headingStyle === 'band' ? { backgroundColor: t.bandColor, paddingVertical: 1.5, paddingHorizontal: 4 } : {}),
    },
    item: { marginBottom: t.itemGap },
    row: { flexDirection: 'row', justifyContent: 'space-between' },
    rowLeft: { fontWeight: 700, flexShrink: 1, paddingRight: 12 },
    rowRight: { color: t.muted },
    muted: { color: t.muted },
    bulletRow: { flexDirection: 'row', marginTop: 1, paddingLeft: 4 },
    bulletMark: { width: 8 },
    bulletText: { flex: 1 },
    bold: { fontWeight: 700 },
  });
}

interface Props {
  doc: ResumeDocument;
  template: TemplateId;
  lang: string | null;
  /** How far the template is tightened to stay on one page (fitTokens). */
  fit?: number;
}

export function PdfResume({ doc, template, lang, fit = 0 }: Props) {
  const t = fitTokens(TEMPLATES[template], fit);
  const s = styles(t);
  const h = headingsFor(lang);
  const contact = contactParts(doc.contact);
  const shown = printable(doc);
  const skills = shown.skills;

  const heading = (text: string) => (
    <Text style={s.heading} minPresenceAhead={36}>{upper(text, lang)}</Text>
  );
  const section = (key: HeadingKey, body: ReactNode) => (
    <View>
      {heading(h[key])}
      {body}
    </View>
  );
  const row = (left: string, right: string) => (
    <View style={s.row} wrap={false}>
      <Text style={s.rowLeft}>{left}</Text>
      {right ? <Text style={s.rowRight}>{right}</Text> : null}
    </View>
  );
  const bullets = (items: string[]) =>
    items.filter((b) => b.trim()).map((b, i) => (
      <View key={i} style={s.bulletRow}>
        <Text style={s.bulletMark}>•</Text>
        <Text style={s.bulletText}>{b}</Text>
      </View>
    ));

  return (
    <Document title={doc.contact.full_name ? `${doc.contact.full_name} CV` : 'CV'} author={doc.contact.full_name} creator="CVision" producer="CVision">
      <Page size="A4" style={s.page}>
        <View>
          <Text style={s.name}>{doc.contact.full_name}</Text>
          {doc.contact.headline ? <Text style={s.headline}>{doc.contact.headline}</Text> : null}
          {contact.length > 0 ? <Text style={s.contact}>{contact.join('  ·  ')}</Text> : null}
        </View>

        {doc.summary.trim() ? section('summary', <Text>{doc.summary}</Text>) : null}

        {shown.experience.length > 0 ? section('experience', shown.experience.map((e) => (
          <View key={e.id} style={s.item}>
            {row([e.title, e.company].filter(Boolean).join(' · '), dateRange(e.start, e.end, e.current, h))}
            {e.location ? <Text style={s.muted}>{e.location}</Text> : null}
            {bullets(e.bullets)}
          </View>
        ))) : null}

        {shown.education.length > 0 ? section('education', shown.education.map((e) => (
          <View key={e.id} style={s.item}>
            {row([e.degree, e.school].filter(Boolean).join(' · '), dateRange(e.start, e.end, false, h))}
            {e.location ? <Text style={s.muted}>{e.location}</Text> : null}
            {e.details ? <Text>{e.details}</Text> : null}
          </View>
        ))) : null}

        {skills.length > 0 ? section('skills', skills.map((g, i) => (
          <Text key={i}>
            {g.group ? <Text style={s.bold}>{`${g.group}: `}</Text> : null}
            {g.items.filter((x) => x.trim()).join(', ')}
          </Text>
        ))) : null}

        {shown.projects.length > 0 ? section('projects', shown.projects.map((p) => (
          <View key={p.id} style={s.item}>
            {row(p.name, '')}
            {p.link || p.tech ? <Text style={s.muted}>{[p.link, p.tech].filter(Boolean).join(' · ')}</Text> : null}
            {bullets(p.bullets)}
          </View>
        ))) : null}

        {shown.languages.length > 0 ? section('languages', (
          <Text>{shown.languages.map((l) => [l.name, l.level && `(${l.level})`].filter(Boolean).join(' ')).join(' · ')}</Text>
        )) : null}

        {shown.certificates.length > 0 ? section('certificates', shown.certificates.map((c, i) => (
          <Text key={i}>{[c.name, c.issuer, c.date].filter(Boolean).join(' · ')}</Text>
        ))) : null}

        {shown.other.map(({ section: o, index }) => (
          <View key={index}>
            {o.heading.trim() ? heading(o.heading) : null}
            {o.items.filter((x) => x.trim()).map((item, j) => <Text key={j}>{item}</Text>)}
          </View>
        ))}
      </Page>
    </Document>
  );
}
