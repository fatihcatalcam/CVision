import { Document, Image, Link, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { Fragment, type ReactNode } from 'react';
import type { ResumeDocument, SectionKey, TemplateId } from '../../../services/cvFixApi';
import {
  TEMPLATES, contactParts, dateRange, fitTokens, headingText, headingsFor, linkHref, linkText, photoRadius, printable,
  sectionOrder, upper, type HeadingKey, type TemplateTokens, type TextPart,
} from './tokens';

/**
 * The CV as a PDF (react-pdf). Mirrors HtmlResume element for element and
 * reads the same tokens, so the download looks like the preview.
 *
 * ATS rules this keeps: one column, real text in an embedded font, nothing in a
 * page header or footer, standard headings in the CV's language. The only image
 * is the optional photo, and without one nothing is drawn or reserved for it.
 * A heading never ends a page on its own (minPresenceAhead).
 */

function styles(t: TemplateTokens) {
  const boxed = t.headingStyle === 'box';
  const frame = { borderWidth: 0.75, borderColor: t.ruleColor, borderRadius: 4, paddingVertical: 6, paddingHorizontal: 8 };
  return StyleSheet.create({
    page: {
      fontFamily: t.fontFamily,
      fontSize: t.baseSize,
      lineHeight: t.lineHeight,
      color: t.text,
      padding: t.pagePadding,
    },
    header: {
      flexDirection: t.photo.side === 'left' ? 'row-reverse' : 'row',
      alignItems: 'center',
      ...(t.headerRule ? { borderBottomWidth: 0.75, borderBottomColor: t.ruleColor, paddingBottom: 8 } : {}),
      ...(boxed ? frame : {}),
    },
    headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
    photo: {
      width: t.photo.size,
      height: t.photo.size,
      borderRadius: photoRadius(t.photo),
      objectFit: 'cover',
      flexShrink: 0,
      ...(t.photo.side === 'left' ? { marginRight: 14 } : { marginLeft: 14 }),
    },
    eyebrow: { fontSize: t.headlineSize, fontWeight: 700, letterSpacing: t.headlineSize * 0.14, color: t.muted, marginBottom: 3, textAlign: t.nameAlign },
    name: {
      fontFamily: t.nameFont,
      fontSize: t.nameSize,
      fontWeight: 700,
      color: t.nameColor,
      lineHeight: 1.15,
      letterSpacing: t.nameSize * t.nameSpacing,
      textAlign: t.nameAlign,
    },
    headline: { fontSize: t.headlineSize, color: t.accent, marginTop: 2, textAlign: t.nameAlign },
    contact: { color: t.muted, marginTop: 3, textAlign: t.nameAlign },
    section: boxed ? { ...frame, marginTop: t.sectionGap } : {},
    heading: {
      fontFamily: t.headingFont,
      fontSize: t.headingSize,
      fontWeight: 700,
      letterSpacing: t.headingSize * (t.headingUpper ? 0.06 : 0.01),
      color: t.accent,
      marginTop: boxed ? 0 : t.sectionGap,
      marginBottom: t.itemGap * 0.6,
      ...(t.headingStyle === 'rule' ? { borderBottomWidth: 0.75, borderBottomColor: t.ruleColor, paddingBottom: 2 } : {}),
      ...(t.headingStyle === 'band' ? { backgroundColor: t.bandColor, paddingVertical: 1.5, paddingHorizontal: 4 } : {}),
      ...(t.headingStyle === 'bar' ? { backgroundColor: t.accent, color: '#ffffff', paddingVertical: 2, paddingHorizontal: 6 } : {}),
    },
    item: { marginBottom: t.itemGap },
    row: { flexDirection: 'row', justifyContent: 'space-between' },
    rowLeft: { fontWeight: 700, flexShrink: 1, paddingRight: 12 },
    rowRight: { color: t.muted },
    rowWrap: { flexWrap: 'wrap' },
    link: { color: t.muted, textDecoration: 'underline' },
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
  /** Optional photo (JPEG/PNG data URL). */
  photo?: string | null;
}

export function PdfResume({ doc, template, lang, fit = 0, photo }: Props) {
  const t = fitTokens(TEMPLATES[template], fit);
  const s = styles(t);
  const h = headingsFor(lang);
  const contact = contactParts(doc.contact);
  const shown = printable(doc);
  const skills = shown.skills;
  const headline = doc.contact.headline;

  const heading = (text: string) => (
    <Text style={s.heading} minPresenceAhead={36}>{headingText(text, t, lang)}</Text>
  );
  const section = (key: HeadingKey, body: ReactNode) => (
    <View style={s.section}>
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
  const linked = (part: TextPart) => (part.href ? <Link src={part.href} style={s.link}>{part.text}</Link> : part.text);
  // A link too long to sit beside the title drops below it, as in HtmlResume.
  const linkRow = (left: string, link: string) => (
    <View style={[s.row, s.rowWrap]} wrap={false}>
      <Text style={s.rowLeft}>{left}</Text>
      <Text style={s.rowRight}>{linked({ text: linkText(link), href: linkHref(link) })}</Text>
    </View>
  );
  const bullets = (items: string[]) =>
    items.filter((b) => b.trim()).map((b, i) => (
      <View key={i} style={s.bulletRow}>
        <Text style={s.bulletMark}>•</Text>
        <Text style={s.bulletText}>{b}</Text>
      </View>
    ));

  const blocks: Record<SectionKey, ReactNode> = {
    summary: doc.summary.trim() ? section('summary', <Text>{doc.summary}</Text>) : null,
    experience: shown.experience.length > 0 ? section('experience', shown.experience.map((e) => (
      <View key={e.id} style={s.item}>
        {row([e.title, e.company].filter(Boolean).join(' · '), dateRange(e.start, e.end, e.current, h))}
        {e.location ? <Text style={s.muted}>{e.location}</Text> : null}
        {bullets(e.bullets)}
      </View>
    ))) : null,
    education: shown.education.length > 0 ? section('education', shown.education.map((e) => (
      <View key={e.id} style={s.item}>
        {row([e.degree, e.school].filter(Boolean).join(' · '), dateRange(e.start, e.end, false, h))}
        {e.location ? <Text style={s.muted}>{e.location}</Text> : null}
        {e.details ? <Text>{e.details}</Text> : null}
      </View>
    ))) : null,
    skills: skills.length > 0 ? section('skills', skills.map((g, i) => (
      <Text key={i}>
        {g.group ? <Text style={s.bold}>{`${g.group}: `}</Text> : null}
        {g.items.filter((x) => x.trim()).join(', ')}
      </Text>
    ))) : null,
    projects: shown.projects.length > 0 ? section('projects', shown.projects.map((p) => (
      <View key={p.id} style={s.item}>
        {p.link.trim() ? linkRow(p.name, p.link) : row(p.name, '')}
        {p.tech ? <Text style={s.muted}>{p.tech}</Text> : null}
        {bullets(p.bullets)}
      </View>
    ))) : null,
    languages: shown.languages.length > 0 ? section('languages', (
      <Text>{shown.languages.map((l) => [l.name, l.level && `(${l.level})`].filter(Boolean).join(' ')).join(' · ')}</Text>
    )) : null,
    certificates: shown.certificates.length > 0 ? section('certificates', shown.certificates.map((c, i) => (
      <Text key={i}>{[c.name, c.issuer, c.date].filter(Boolean).join(' · ')}</Text>
    ))) : null,
    other: shown.other.map(({ section: o, index }) => (
      <View key={index} style={s.section}>
        {o.heading.trim() ? heading(o.heading) : null}
        {o.items.filter((x) => x.trim()).map((item, j) => <Text key={j}>{item}</Text>)}
      </View>
    )),
  };

  return (
    <Document title={doc.contact.full_name ? `${doc.contact.full_name} CV` : 'CV'} author={doc.contact.full_name} creator="CVision" producer="CVision">
      <Page size="A4" style={s.page}>
        <View style={s.header} wrap={false}>
          <View style={s.headerText}>
            {t.headlineFirst && headline ? <Text style={s.eyebrow}>{upper(headline, lang)}</Text> : null}
            <Text style={s.name}>{t.nameUpper ? upper(doc.contact.full_name, lang) : doc.contact.full_name}</Text>
            {!t.headlineFirst && headline ? <Text style={s.headline}>{headline}</Text> : null}
            {contact.length > 0 ? (
              <Text style={s.contact}>
                {contact.map((part, i) => <Fragment key={i}>{i > 0 ? '  ·  ' : ''}{linked(part)}</Fragment>)}
              </Text>
            ) : null}
          </View>
          {photo ? <Image src={photo} style={s.photo} /> : null}
        </View>

        {sectionOrder(doc).map((key) => <Fragment key={key}>{blocks[key]}</Fragment>)}
      </Page>
    </Document>
  );
}
