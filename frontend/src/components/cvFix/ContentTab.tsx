import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type {
  CertificateItem, EducationItem, ExperienceItem, LanguageItem, OtherSection, ProjectItem, ResumeDocument, SkillGroup,
} from '../../services/cvFixApi';

/**
 * Every part of the CV as a form. Each change hands a new document up; the
 * page re-checks which cards it made stale and the preview updates at once.
 */

const input = 'w-full px-3 py-2 text-sm rounded-[var(--radius-md)] border border-[#EAEAEA] dark:border-white/10 bg-white dark:bg-[#1b1b1a] text-[#111111] dark:text-[#e8e7e4] focus:outline-none focus:ring-2 focus:ring-[#22c55e]/40';
const iconButton = 'p-1.5 rounded-md text-[#6B6A65] hover:text-[#111111] hover:bg-[#F1F1EF] dark:hover:bg-white/[0.06] dark:hover:text-[#e8e7e4] disabled:opacity-30';
const addButton = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-[var(--radius-md)] bg-[#F1F1EF] dark:bg-white/[0.06] text-[#111111] dark:text-[#e8e7e4] hover:bg-[#E8E8E5]';

const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const out = [...list];
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}

function Field({ label, value, onChange, multiline }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean }) {
  return (
    <label className="block text-xs text-[#6B6A65]">
      {label}
      {multiline ? (
        <textarea className={`${input} mt-1 min-h-[72px] resize-y`} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={`${input} mt-1`} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function Section({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-b border-[#EAEAEA] dark:border-white/10">
      <summary className="cursor-pointer list-none px-5 py-3 text-sm font-semibold text-[#111111] dark:text-[#e8e7e4] flex justify-between">
        {title}
        <span className="text-[#6B6A65] transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>
      </summary>
      <div className="px-5 pb-4 space-y-3">{children}</div>
    </details>
  );
}

function ItemTools({ index, count, onMove, onRemove }: { index: number; count: number; onMove: (to: number) => void; onRemove: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-end gap-1">
      <button type="button" className={iconButton} aria-label={t('cvFix.content.moveUp')} disabled={index === 0} onClick={() => onMove(index - 1)}><ArrowUp className="w-4 h-4" /></button>
      <button type="button" className={iconButton} aria-label={t('cvFix.content.moveDown')} disabled={index === count - 1} onClick={() => onMove(index + 1)}><ArrowDown className="w-4 h-4" /></button>
      <button type="button" className={iconButton} aria-label={t('cvFix.content.removeItem')} onClick={onRemove}><Trash2 className="w-4 h-4" /></button>
    </div>
  );
}

function Bullets({ items, onChange }: { items: string[]; onChange: (items: string[]) => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <p className="text-xs text-[#6B6A65]">{t('cvFix.content.bullets')}</p>
      {items.map((b, i) => (
        <div key={i} className="flex gap-1 items-start">
          <textarea className={`${input} min-h-[52px] resize-y`} value={b}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" className={iconButton} aria-label={t('cvFix.content.removeBullet')}
            onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      <button type="button" className={addButton} onClick={() => onChange([...items, ''])}>
        <Plus className="w-4 h-4" />{t('cvFix.content.addBullet')}
      </button>
    </div>
  );
}

interface Props {
  doc: ResumeDocument;
  onChange: (doc: ResumeDocument) => void;
}

export function ContentTab({ doc, onChange }: Props) {
  const { t } = useTranslation();
  const set = <K extends keyof ResumeDocument>(key: K, value: ResumeDocument[K]) => onChange({ ...doc, [key]: value });
  const c = doc.contact;
  const setContact = (patch: Partial<typeof c>) => set('contact', { ...c, ...patch });

  const list = <T,>(key: 'experience' | 'education' | 'projects' | 'languages' | 'certificates' | 'skills' | 'other', items: T[]) => ({
    update: (i: number, patch: Partial<T>) => set(key, items.map((x, j) => (j === i ? { ...x, ...patch } : x)) as never),
    remove: (i: number) => set(key, items.filter((_, j) => j !== i) as never),
    move: (i: number, to: number) => set(key, move(items, i, to) as never),
    add: (item: T) => set(key, [...items, item] as never),
  });

  const exp = list<ExperienceItem>('experience', doc.experience);
  const edu = list<EducationItem>('education', doc.education);
  const prj = list<ProjectItem>('projects', doc.projects);
  const lng = list<LanguageItem>('languages', doc.languages);
  const crt = list<CertificateItem>('certificates', doc.certificates);
  const skl = list<SkillGroup>('skills', doc.skills);
  const oth = list<OtherSection>('other', doc.other);

  const item = 'rounded-lg border border-[#EAEAEA] dark:border-white/10 p-3 space-y-2';

  return (
    <div className="h-full overflow-auto">
      <Section title={t('cvFix.sections.contact')} open>
        <Field label={t('cvFix.content.fullName')} value={c.full_name} onChange={(v) => setContact({ full_name: v })} />
        <Field label={t('cvFix.content.headline')} value={c.headline} onChange={(v) => setContact({ headline: v })} />
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('cvFix.content.email')} value={c.email} onChange={(v) => setContact({ email: v })} />
          <Field label={t('cvFix.content.phone')} value={c.phone} onChange={(v) => setContact({ phone: v })} />
        </div>
        <Field label={t('cvFix.content.location')} value={c.location} onChange={(v) => setContact({ location: v })} />
        {c.links.map((l, i) => (
          <div key={i} className="flex gap-1 items-end">
            <div className="flex-1"><Field label={t('cvFix.content.link')} value={l.url}
              onChange={(v) => setContact({ links: c.links.map((x, j) => (j === i ? { ...x, url: v } : x)) })} /></div>
            <button type="button" className={iconButton} aria-label={t('cvFix.content.removeItem')}
              onClick={() => setContact({ links: c.links.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => setContact({ links: [...c.links, { label: '', url: '' }] })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addLink')}
        </button>
      </Section>

      <Section title={t('cvFix.sections.summary')}>
        <Field label={t('cvFix.sections.summary')} value={doc.summary} onChange={(v) => set('summary', v)} multiline />
      </Section>

      <Section title={t('cvFix.sections.experience')} open>
        {doc.experience.map((e, i) => (
          <div key={e.id} className={item}>
            <ItemTools index={i} count={doc.experience.length} onMove={(to) => exp.move(i, to)} onRemove={() => exp.remove(i)} />
            <Field label={t('cvFix.content.jobTitle')} value={e.title} onChange={(v) => exp.update(i, { title: v })} />
            <Field label={t('cvFix.content.company')} value={e.company} onChange={(v) => exp.update(i, { company: v })} />
            <div className="grid grid-cols-2 gap-2">
              <Field label={t('cvFix.fields.start')} value={e.start} onChange={(v) => exp.update(i, { start: v })} />
              <Field label={t('cvFix.fields.end')} value={e.end} onChange={(v) => exp.update(i, { end: v })} />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#6B6A65]">
              <input type="checkbox" checked={e.current} onChange={(ev) => exp.update(i, { current: ev.target.checked })} />
              {t('cvFix.content.current')}
            </label>
            <Field label={t('cvFix.content.location')} value={e.location} onChange={(v) => exp.update(i, { location: v })} />
            <Bullets items={e.bullets} onChange={(bullets) => exp.update(i, { bullets })} />
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => exp.add({
          id: newId('exp'), title: '', company: '', location: '', start: '', end: '', current: false, bullets: [''],
        })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addExperience')}
        </button>
      </Section>

      <Section title={t('cvFix.sections.education')}>
        {doc.education.map((e, i) => (
          <div key={e.id} className={item}>
            <ItemTools index={i} count={doc.education.length} onMove={(to) => edu.move(i, to)} onRemove={() => edu.remove(i)} />
            <Field label={t('cvFix.content.degree')} value={e.degree} onChange={(v) => edu.update(i, { degree: v })} />
            <Field label={t('cvFix.content.school')} value={e.school} onChange={(v) => edu.update(i, { school: v })} />
            <div className="grid grid-cols-2 gap-2">
              <Field label={t('cvFix.fields.start')} value={e.start} onChange={(v) => edu.update(i, { start: v })} />
              <Field label={t('cvFix.fields.end')} value={e.end} onChange={(v) => edu.update(i, { end: v })} />
            </div>
            <Field label={t('cvFix.content.details')} value={e.details} onChange={(v) => edu.update(i, { details: v })} multiline />
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => edu.add({
          id: newId('edu'), degree: '', school: '', location: '', start: '', end: '', details: '',
        })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addEducation')}
        </button>
      </Section>

      <Section title={t('cvFix.sections.skills')}>
        {doc.skills.map((g, i) => (
          <div key={i} className={item}>
            <ItemTools index={i} count={doc.skills.length} onMove={(to) => skl.move(i, to)} onRemove={() => skl.remove(i)} />
            <Field label={t('cvFix.content.skillGroup')} value={g.group} onChange={(v) => skl.update(i, { group: v })} />
            <Field label={t('cvFix.content.skillItems')} value={g.items.join(', ')}
              onChange={(v) => skl.update(i, { items: v.split(',').map((x) => x.trimStart()) })} />
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => skl.add({ group: '', items: [] })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addSkillGroup')}
        </button>
      </Section>

      <Section title={t('cvFix.sections.projects')}>
        {doc.projects.map((p, i) => (
          <div key={p.id} className={item}>
            <ItemTools index={i} count={doc.projects.length} onMove={(to) => prj.move(i, to)} onRemove={() => prj.remove(i)} />
            <Field label={t('cvFix.content.projectName')} value={p.name} onChange={(v) => prj.update(i, { name: v })} />
            <Field label={t('cvFix.content.projectLink')} value={p.link} onChange={(v) => prj.update(i, { link: v })} />
            <Field label={t('cvFix.content.tech')} value={p.tech} onChange={(v) => prj.update(i, { tech: v })} />
            <Bullets items={p.bullets} onChange={(bullets) => prj.update(i, { bullets })} />
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => prj.add({ id: newId('prj'), name: '', link: '', tech: '', bullets: [''] })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addProject')}
        </button>
      </Section>

      <Section title={t('cvFix.sections.languages')}>
        {doc.languages.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
            <Field label={t('cvFix.content.language')} value={l.name} onChange={(v) => lng.update(i, { name: v })} />
            <Field label={t('cvFix.content.level')} value={l.level} onChange={(v) => lng.update(i, { level: v })} />
            <button type="button" className={iconButton} aria-label={t('cvFix.content.removeItem')} onClick={() => lng.remove(i)}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => lng.add({ name: '', level: '' })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addLanguage')}
        </button>
      </Section>

      <Section title={t('cvFix.sections.certificates')}>
        {doc.certificates.map((x, i) => (
          <div key={i} className={item}>
            <ItemTools index={i} count={doc.certificates.length} onMove={(to) => crt.move(i, to)} onRemove={() => crt.remove(i)} />
            <Field label={t('cvFix.content.certificate')} value={x.name} onChange={(v) => crt.update(i, { name: v })} />
            <div className="grid grid-cols-2 gap-2">
              <Field label={t('cvFix.content.issuer')} value={x.issuer} onChange={(v) => crt.update(i, { issuer: v })} />
              <Field label={t('cvFix.content.date')} value={x.date} onChange={(v) => crt.update(i, { date: v })} />
            </div>
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => crt.add({ name: '', issuer: '', date: '' })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addCertificate')}
        </button>
      </Section>

      {/* Volunteering, courses, references, hobbies... whatever the CV had
          under a heading of its own. They print, so they must be editable. */}
      <Section title={t('cvFix.sections.other')}>
        {doc.other.map((o, i) => (
          <div key={i} className={item}>
            <ItemTools index={i} count={doc.other.length} onMove={(to) => oth.move(i, to)} onRemove={() => oth.remove(i)} />
            <Field label={t('cvFix.content.sectionHeading')} value={o.heading} onChange={(v) => oth.update(i, { heading: v })} />
            <Bullets items={o.items} onChange={(items) => oth.update(i, { items })} />
          </div>
        ))}
        <button type="button" className={addButton} onClick={() => oth.add({ heading: '', items: [''] })}>
          <Plus className="w-4 h-4" />{t('cvFix.content.addOtherSection')}
        </button>
      </Section>
    </div>
  );
}
