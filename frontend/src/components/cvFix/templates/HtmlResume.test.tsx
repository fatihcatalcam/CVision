import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { HtmlResume } from './HtmlResume';
import { MAX_FIT, TEMPLATES, headingsFor } from './tokens';
import { TEST_PHOTO } from './testPhoto';
import { TEMPLATE_IDS, type ResumeDocument } from '../../../services/cvFixApi';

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

describe('HtmlResume with a photo', () => {
  it('shows the photo in every template when there is one', () => {
    for (const id of TEMPLATE_IDS) {
      const { container, unmount } = render(<HtmlResume doc={doc()} template={id} lang="tr" photo={TEST_PHOTO} />);
      const img = container.querySelector('img[data-cv-photo]') as HTMLImageElement;
      expect(img, id).not.toBeNull();
      expect(img.getAttribute('src')).toBe(TEST_PHOTO);
      expect(img.style.width).toBe(`${TEMPLATES[id].photo.size}pt`);
      unmount();
    }
  });

  it('leaves no frame or placeholder without a photo', () => {
    for (const id of TEMPLATE_IDS) {
      for (const photo of [null, undefined, '']) {
        const { container, unmount } = render(<HtmlResume doc={doc()} template={id} lang="tr" photo={photo} />);
        expect(container.querySelector('img'), id).toBeNull();
        expect(container.querySelector('[data-cv-photo]'), id).toBeNull();
        unmount();
      }
    }
  });

  it('lets a very long name wrap beside the photo instead of pushing it out', () => {
    const long = doc({ contact: { ...doc().contact, full_name: 'Ayşe Gülşen Karaosmanoğlu Büyükçekmeceli Yıldırımoğulları' } });
    const { container } = render(<HtmlResume doc={long} template="cizgi" lang="tr" photo={TEST_PHOTO} />);
    const text = container.querySelector('[data-cv-header-text]') as HTMLElement;
    expect(text.style.minWidth).toBe('0px');
    expect(text.style.flex).toContain('1');
    expect((container.querySelector('img[data-cv-photo]') as HTMLElement).style.flexShrink).toBe('0');
  });

  it('puts the photo on the side the template asks for', () => {
    const { container } = render(<HtmlResume doc={doc()} template="kart" lang="tr" photo={TEST_PHOTO} />);
    const header = container.querySelector('header') as HTMLElement;
    expect(header.style.flexDirection).toBe('row-reverse');
  });
});

describe('HtmlResume heading styles', () => {
  it('draws solid bars for serit and boxed sections for kart', () => {
    const serit = render(<HtmlResume doc={doc()} template="serit" lang="tr" />).container;
    const bar = serit.querySelector('[data-cv-path="experience"] > div') as HTMLElement;
    expect(bar.style.background).not.toBe('');
    expect(bar.style.color).toBe('rgb(255, 255, 255)');

    const kart = render(<HtmlResume doc={doc()} template="kart" lang="tr" />).container;
    const box = kart.querySelector('[data-cv-path="experience"]') as HTMLElement;
    expect(box.style.border).toContain('solid');
    expect(box.style.borderRadius).not.toBe('');
  });

  it('keeps title case where the template asks for it', () => {
    const { container } = render(<HtmlResume doc={doc()} template="cizgi" lang="tr" />);
    expect(container.textContent).toContain('İş Deneyimi');
    expect(container.textContent).not.toContain('İŞ DENEYİMİ');
  });

  it('puts the headline above the name for zarif', () => {
    const { container } = render(<HtmlResume doc={doc()} template="zarif" lang="tr" />);
    const text = container.querySelector('[data-cv-header-text]')!.textContent!;
    expect(text.indexOf('PAZARLAMA UZMANI')).toBeLessThan(text.indexOf('Örnek Aday'));
  });

  it('puts the sections in the person’s order', () => {
    // A new graduate often wants education above experience.
    const { container } = render(
      <HtmlResume doc={doc({ section_order: ['education', 'summary', 'experience'] })} template="modern" lang="tr" />,
    );
    const order = [...container.querySelectorAll('section[data-cv-path]')].map((el) => el.getAttribute('data-cv-path'));
    expect(order.slice(0, 3)).toEqual(['education', 'summary', 'experience']);
  });

  const project = { id: 'prj_1', name: 'Stok Takip', link: 'github.com/aday/stok', tech: 'React', bullets: [] };

  it('puts a project link on the title row, where the dates of a job sit', () => {
    const { container } = render(<HtmlResume doc={doc({ projects: [project] })} template="modern" lang="tr" clickable />);
    const link = container.querySelector<HTMLAnchorElement>('[data-cv-path="projects[prj_1]"] a')!;
    expect(link.getAttribute('href')).toBe('https://github.com/aday/stok');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.textContent).toBe('github.com/aday/stok');
    const row = link.closest('[data-cv-row]')!;
    expect(row.firstElementChild!.textContent).toBe('Stok Takip');
    expect(row.textContent).not.toContain('React');
  });

  it('links the e-mail and the profile links in the header', () => {
    const contact = { ...doc().contact, links: [{ label: 'LinkedIn', url: 'https://linkedin.com/in/aday' }, { label: 'GitHub', url: '' }] };
    const { container } = render(<HtmlResume doc={doc({ contact })} template="modern" lang="tr" clickable />);
    const hrefs = [...container.querySelectorAll('header a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['mailto:aday@ornek.com', 'https://linkedin.com/in/aday']);
    expect(container.querySelector('header')!.textContent).toContain('GitHub');
  });

  it('has no real links in a thumbnail, which sits inside a button', () => {
    const { container } = render(<HtmlResume doc={doc({ projects: [project] })} template="modern" lang="tr" />);
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('github.com/aday/stok');
  });
});
