import type { ResumeDocument } from '../../../services/cvFixApi';

/**
 * A fictional CV ("Örnek Aday") for tests, the PDF fixtures and the example
 * image on the report page. Invented on purpose: no real person, company or
 * school. The summary uses every Turkish letter (ğ ş ı İ ö ü ç) so a test can
 * prove the PDF keeps them.
 */
export const SAMPLE_SUMMARY =
  'Müşteri ilişkileri ve dijital pazarlama alanında çalışan, İstanbul merkezli pazarlama uzmanı. ' +
  'Ağırlıklı olarak kampanya kurulumu, raporlama ve ölçüm süreçleri üzerinde çalıştım.';

export const SAMPLE_DOC: ResumeDocument = {
  contact: {
    full_name: 'Örnek Aday',
    headline: 'Dijital Pazarlama Uzmanı',
    email: 'aday@ornek.com',
    phone: '0555 000 00 00',
    location: 'İstanbul',
    links: [{ label: 'LinkedIn', url: 'linkedin.com/in/ornekaday' }],
  },
  summary: SAMPLE_SUMMARY,
  experience: [
    {
      id: 'exp_1', title: 'Dijital Pazarlama Uzmanı', company: 'Örnek Teknoloji A.Ş.', location: 'İstanbul',
      start: '03/2022', end: '', current: true,
      bullets: [
        'Meta ve Google reklam kampanyalarını kurulumdan raporlamaya tek başıma yönettim.',
        "Haftalık performans raporunu Looker Studio'ya taşıyarak ekibin ortak aracı haline getirdim.",
        'Ürün ve satış ekipleriyle lansman takvimini birlikte planladım.',
      ],
    },
    {
      id: 'exp_2', title: 'Pazarlama Asistanı', company: 'Örnek Perakende Ltd.', location: 'İstanbul',
      start: '06/2020', end: '02/2022', current: false,
      bullets: ['Sosyal medya içerik takvimini hazırladım ve ajansla iletişimi yürüttüm.'],
    },
  ],
  education: [
    { id: 'edu_1', degree: 'İşletme, Lisans', school: 'Örnek Üniversitesi', location: '', start: '2016', end: '2020', details: '' },
  ],
  skills: [{ group: '', items: ['Google Analytics 4', 'Meta Ads', 'Google Ads', 'SEO', 'Looker Studio', 'Excel'] }],
  projects: [],
  languages: [{ name: 'Türkçe', level: 'Anadil' }, { name: 'İngilizce', level: 'B2' }],
  certificates: [],
  other: [],
};

/** The sample stretched past one page, to test page breaks. */
export function longSampleDoc(): ResumeDocument {
  const jobs = Array.from({ length: 9 }, (_, n) => ({
    ...SAMPLE_DOC.experience[0],
    id: `exp_${n + 1}`,
    start: `0${(n % 9) + 1}/201${n % 10}`,
    end: `0${(n % 9) + 1}/201${(n % 10) + 1}`,
    current: false,
  }));
  return { ...SAMPLE_DOC, experience: jobs };
}
