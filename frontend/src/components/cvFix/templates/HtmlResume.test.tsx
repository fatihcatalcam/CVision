import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { HtmlResume } from './HtmlResume';
import { MAX_FIT, headingsFor } from './tokens';
import type { ResumeDocument } from '../../../services/cvFixApi';

function doc(over: Partial<ResumeDocument> = {}): ResumeDocument {
  return {
    contact: { full_name: 'Örnek Aday', headline: 'Pazarlama Uzmanı', email: 'aday@ornek.com', phone: '', location: 'İstanbul', links: [] },
    summary: 'Dijital pazarlama süreçlerini uçtan uca yürüttüm.',
    experience: [
      {
        id: 'exp_1', title: 'Pazarlama Uzmanı', company: 'Örnek Teknoloji A.Ş.', location: 'İstanbul',
        start: '03/2022', end: '', current: true, bullets: ['Kampanyaları yönettim', 'Raporları hazırladım'],
      },
    ],
    education: [{ id: 'edu_1', degree: 'İşletme', school: 'Örnek Üniversitesi', location: '', start: '2016', end: '2020', details: '' }],
    skills: [{ group: '', items: ['Excel', 'Google Analytics'] }],
    projects: [],
    languages: [{ name: 'İngilizce', level: 'B2' }],
    certificates: [],
    other: [],
    ...over,
  };
}

describe('HtmlResume', () => {
  it('leaves out a section that has nothing in it', () => {
    const { container } = render(<HtmlResume doc={doc({ experience: [] })} template="modern" lang="tr" />);
    expect(container.textContent).not.toContain('İŞ DENEYİMİ');
    expect(container.querySelector('[data-cv-path="experience"]')).toBeNull();
    expect(container.querySelector('[data-cv-path="projects"]')).toBeNull();
  });

  it('uppercases Turkish headings with Turkish rules', () => {
    const { container } = render(<HtmlResume doc={doc()} template="klasik" lang="tr" />);
    expect(container.textContent).toContain('İŞ DENEYİMİ');
    expect(container.textContent).not.toContain('IŞ DENEYIMI');
  });

  it('uses Azerbaijani headings for an Azerbaijani CV', () => {
    const { container } = render(<HtmlResume doc={doc()} template="modern" lang="az" />);
    expect(headingsFor('az').experience).toBe('İş Təcrübəsi');
    expect(container.textContent).toContain('İŞ TƏCRÜBƏSİ');
  });

  it('marks every bullet with its path so the preview can find it', () => {
    const { container } = render(<HtmlResume doc={doc()} template="kompakt" lang="tr" />);
    expect(container.querySelector('[data-cv-path="experience[exp_1].bullets[1]"]')?.textContent).toBe('Raporları hazırladım');
    expect(container.querySelector('[data-cv-path="summary"]')).not.toBeNull();
    expect(container.querySelector('[data-cv-path="experience[exp_1]"]')).not.toBeNull();
  });

  it('says "until now" in the CV language for a current job', () => {
    const { container } = render(<HtmlResume doc={doc()} template="modern" lang="tr" />);
    expect(container.textContent).toContain('03/2022 – Günümüz');
  });

  it('uses no tables', () => {
    for (const template of ['klasik', 'modern', 'kompakt'] as const) {
      const { container } = render(<HtmlResume doc={doc()} template={template} lang="tr" />);
      expect(container.querySelector('table')).toBeNull();
    }
  });

  it('falls back to English headings for an unknown language', () => {
    expect(headingsFor('pt').education).toBe('Education');
  });

  it('leaves out a section whose items are all blank', () => {
    const blankJob = { id: 'exp_9', title: '', company: '', location: '', start: '', end: '', current: false, bullets: [''] };
    const { container } = render(
      <HtmlResume doc={doc({ experience: [blankJob], languages: [{ name: '', level: '' }] })} template="klasik" lang="tr" />,
    );
    expect(container.textContent).not.toContain('İŞ DENEYİMİ');
    expect(container.textContent).not.toContain('DİLLER');
  });

  it('keeps the path of an extra section stable when an earlier one is empty', () => {
    const other = [{ heading: 'Gönüllülük', items: [''] }, { heading: 'Ödüller', items: ['Yılın çalışanı'] }];
    const { container } = render(<HtmlResume doc={doc({ other })} template="modern" lang="tr" />);
    expect(container.querySelector('[data-cv-path="other[1]"]')?.textContent).toContain('Yılın çalışanı');
    expect(container.querySelector('[data-cv-path="other[0]"]')).toBeNull();
  });

  it('marks bullets the way the PDF does, whatever the page CSS resets', () => {
    const { container } = render(<HtmlResume doc={doc()} template="modern" lang="tr" />);
    expect((container.querySelector('ul') as HTMLElement).style.listStyleType).toBe('disc');
  });

  it('draws a CV tightened to one page smaller than the template as designed', () => {
    const size = (fit: number) => {
      const { container } = render(<HtmlResume doc={doc()} template="modern" lang="tr" fit={fit} />);
      return parseFloat((container.querySelector('.cv-paper') as HTMLElement).style.fontSize);
    };
    expect(size(MAX_FIT)).toBeLessThan(size(0));
  });
});
