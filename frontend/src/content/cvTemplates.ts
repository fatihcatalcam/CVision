import type { TemplateId } from '../services/cvFixApi';
import type { GuideSection } from './atsGuide';

/**
 * The free CV builder and the template pages, Turkish only.
 *
 * "CV şablonu", "ATS uyumlu CV şablonu" and "CV oluştur" are large Turkish
 * searches, and the people behind them want to use a template now. So every
 * template page leads into the builder with that template already picked.
 * Like /on-yazi-ornekleri these have no English twin and no hreflang (see
 * TURKISH_ONLY_PATHS in i18n/routes.ts), and their copy lives here rather than
 * in the i18n bundles.
 *
 * Each template page says what is particular to that template - how it looks,
 * who it suits, what an ATS reads in it - so the nine pages are not one page
 * with the name swapped.
 */

export const CV_BUILDER_PATH = '/cv-olustur';
export const CV_TEMPLATES_PATH = '/cv-sablonlari';

/** The builder's name in links: footers and the prerendered nav. */
export const CV_BUILDER_LINK = 'Ücretsiz CV oluştur';

/** Short names for the Turkish home page's top menu. */
export const CV_BUILDER_NAV = 'CV oluştur';
export const CV_TEMPLATES_NAV = 'CV şablonları';

/** Under the home page's main button, for someone with no CV to upload. */
export const CV_BUILDER_HERO = { lead: "Henüz CV'n yok mu?", link: 'Ücretsiz şablonla kendin oluştur' };

export const CV_BUILDER_PAGE = {
  metaTitle: 'Ücretsiz CV Oluştur: ATS Uyumlu 9 Şablon, PDF İndir | CVision',
  metaDescription:
    'CV\'ni tarayıcıda doldur, ATS uyumlu 9 tek sütunlu şablondan birini seç ve PDF olarak indir. Doldurmak ve önizlemek için hesap gerekmez.',
} as const;

export const CV_TEMPLATES_PAGE = {
  metaTitle: 'ATS Uyumlu CV Şablonları: 9 Ücretsiz Şablon | CVision',
  metaDescription:
    'ATS\'nin okuyabildiği tek sütunlu 9 ücretsiz CV şablonu. Şablonu seç, bilgilerini gir, PDF olarak indir. Türkçe ve İngilizce CV için.',
  back: 'Ana sayfaya dön',
  title: 'ATS uyumlu CV şablonları',
  definition:
    'Buradaki dokuz şablonun hepsi tek sütunlu: başlıklar, tarihler ve maddeler yukarıdan aşağı tek bir sırayla akar. İşe alım yazılımları (ATS) CV\'yi bu sırayla okuduğu için iki sütunlu, tablolu ya da metni resim içinde tutan tasarımlarda olduğu gibi bilgiler birbirine karışmaz. Şablonları renk, yazı tipi ve başlık biçimi ayırır; okunma sırası hepsinde aynıdır.',
  ctaTitle: 'Şablonunu seç, CV\'ni doldur',
  ctaButton: 'CV oluştur',
  ctaNote: 'Doldurmak ve önizlemek için hesap gerekmez. PDF\'i indirmek için ücretsiz hesap açman yeterli.',
} as const;

export const CV_TEMPLATES_SECTIONS: GuideSection[] = [
  {
    heading: 'Hangi şablonu seçmeliyim?',
    intro:
      'ATS açısından dokuzu da aynı şekilde okunur; seçimi sektörüne ve CV\'nin uzunluğuna göre yapabilirsin. Deneyimin çoksa ve tek sayfaya sığdırmakta zorlanıyorsan Kompakt\'a bak. Finans, hukuk ve kamu gibi alanlarda sade olan Klasik ya da Merkez daha az dikkat dağıtır. Teknoloji ve satış başvurularında Modern ya da Çizgi daha güncel görünür.',
  },
  {
    heading: 'Sık sorulan sorular',
    faq: true,
    items: [
      {
        title: 'Şablonlar ücretsiz mi?',
        body: 'Evet. CV\'ni doldurmak, şablonları denemek ve önizlemek için hesap bile gerekmez. PDF\'i indirmek için ücretsiz bir hesap açman yeterli; indirdiğin PDF\'te filigran olmaz.',
      },
      {
        title: 'Word dosyası olarak indirebilir miyim?',
        body: 'Hayır, şablonlar PDF olarak iner. PDF her bilgisayarda aynı görünür ve metni seçilebilir olduğu için ATS de okuyabilir.',
      },
      {
        title: 'CV\'ye fotoğraf eklemeli miyim?',
        body: 'Türkiye\'de birçok ilanda fotoğraf bekleniyor, yurt dışı başvurularda ise çoğu zaman istenmiyor. Fotoğraf eklemek isteğe bağlı; eklemezsen şablonda boş bir çerçeve kalmaz. ATS fotoğrafı okumaz, bu yüzden puanını etkilemez.',
      },
      {
        title: 'İngilizce CV hazırlayabilir miyim?',
        body: 'Evet. Tasarım sekmesinde CV\'nin dilini İngilizce seçersen bölüm başlıkları "Work Experience", "Education" gibi İngilizce yazılır.',
      },
      {
        title: 'CV\'m tek sayfaya sığmazsa ne olur?',
        body: 'Oluşturucu yazı aralıklarını, gerektiği kadar sıkılaştırarak CV\'yi tek sayfaya sığdırmaya çalışır. Yine de sığmıyorsa CV iki sayfa olarak iner; önizlemede kaç sayfa olduğunu görürsün.',
      },
      {
        title: 'Bilgilerim nerede saklanıyor?',
        body: 'Taslağın sadece kullandığın tarayıcıda durur; biz görmeyiz. Çıkış yaptığında o cihazdaki taslak silinir. CV\'ni analiz ettirmek istersen PDF o zaman yüklenir.',
      },
    ],
  },
];

export interface CvTemplatePage {
  id: TemplateId;
  slug: string;
  name: string;
  metaTitle: string;
  metaDescription: string;
  /** What it looks like, in two or three sentences. */
  intro: string;
  /** Who it suits. */
  suits: string;
  /** What an ATS reads in this particular template. */
  why: string;
}

export const CV_TEMPLATE_PAGES: CvTemplatePage[] = [
  {
    id: 'klasik',
    slug: 'klasik-cv-sablonu',
    name: 'Klasik',
    metaTitle: 'Klasik CV Şablonu: Sade, Siyah-Beyaz, ATS Uyumlu | CVision',
    metaDescription: 'Tırnaklı yazı tipi ve ortalanmış isimle siyah-beyaz klasik CV şablonu. Finans, hukuk, kamu ve akademi başvuruları için ücretsiz, PDF olarak indir.',
    intro: 'Klasik şablon tırnaklı bir yazı tipiyle yazılır, isim sayfanın ortasında durur ve renk kullanılmaz. Bölüm başlıkları büyük harfle ve altları çizgiyle ayrılır. Basılı bir CV gibi görünür; dikkat içerikte kalır.',
    suits: 'Görünüşün geri planda kalmasının beklendiği alanlar için: finans ve bankacılık, hukuk, kamu kurumları, akademi. Renkli bir CV\'nin ciddiyetsiz bulunabileceği başvurularda güvenli seçimdir.',
    why: 'Siyah-beyaz ve tek sütun olduğu için siyah-beyaz yazıcıdan da, ATS\'nin metin çıkarıcısından da aynı çıkar. Ortalanmış isim yalnızca görünüşü etkiler; metin sırası yine isim, iletişim bilgileri ve bölümler şeklindedir.',
  },
  {
    id: 'modern',
    slug: 'modern-cv-sablonu',
    name: 'Modern',
    metaTitle: 'Modern CV Şablonu: Lacivert Başlıklar, ATS Uyumlu | CVision',
    metaDescription: 'Düz yazı tipi, isim altında unvan ve lacivert başlıklarla modern CV şablonu. Teknoloji, pazarlama ve satış başvuruları için ücretsiz, PDF olarak indir.',
    intro: 'Modern şablonda isim sola yaslı ve büyük, hemen altında unvanın yazar. Düz (tırnaksız) bir yazı tipi kullanılır, bölüm başlıkları lacivert renktedir. Tek bir vurgu rengi sayfayı canlandırır ama kalabalıklaştırmaz.',
    suits: 'Teknoloji, yazılım, pazarlama ve satış başvuruları için. Unvanın ismin hemen altında durması, CV\'ye bakan kişinin ilk saniyede hangi pozisyon için başvurduğunu görmesini sağlar.',
    why: 'Renk sadece başlık metnine uygulanır; başlıklar yine düz metindir, resim ya da şekil değildir. ATS "İş Deneyimi" ve "Eğitim" başlıklarını diğer şablonlardaki gibi tanır.',
  },
  {
    id: 'kompakt',
    slug: 'kompakt-cv-sablonu',
    name: 'Kompakt',
    metaTitle: 'Kompakt CV Şablonu: Tek Sayfaya Sığan CV | CVision',
    metaDescription: 'Sıkı aralıklar ve gri bant başlıklarla kompakt CV şablonu. Deneyimi uzun olup CV\'sini tek sayfada tutmak isteyenler için ücretsiz, PDF olarak indir.',
    intro: 'Kompakt şablon satır ve bölüm aralıklarını daraltır, yazı boyutunu bir kademe küçültür. Bölüm başlıkları açık gri bir bandın içinde durur, böylece sıkı sayfada bile bölümler kolay ayırt edilir.',
    suits: 'On yıldan fazla deneyimi ya da çok sayıda projesi olan, ama CV\'sini tek sayfada tutmak isteyenler için. Diğer şablonlarda iki sayfaya taşan bir CV bu şablonda çoğu zaman tek sayfaya iner.',
    why: 'Gri bant yalnızca arka plan rengidir; başlık metni bandın üstünde normal yazı olarak durur, ATS onu düz başlık olarak okur. Daha küçük yazı metnin çıkarılmasını etkilemez.',
  },
  {
    id: 'serit',
    slug: 'serit-cv-sablonu',
    name: 'Şerit',
    metaTitle: 'Şerit CV Şablonu: Bordo Başlıklı Sıcak Bir Tasarım | CVision',
    metaDescription: 'Bordo şerit başlıklar ve tırnaklı isimle CV şablonu. Otelcilik, perakende ve müşteri ilişkileri başvuruları için ücretsiz, ATS uyumlu, PDF olarak indir.',
    intro: 'Şerit şablonda her bölüm başlığı bordo bir şeridin içine beyaz harflerle yazılır, isim tırnaklı ve büyük durur. Başlıklar sayfada kolayca seçilir; görünüm canlı ama ağırbaşlıdır.',
    suits: 'İnsanlarla yüz yüze çalışılan işler için: otelcilik ve turizm, perakende mağazacılık, müşteri ilişkileri, restoran ve hizmet sektörü.',
    why: 'Şerit, başlığın arka plan rengidir; başlık metni şeridin üstünde düz yazı olarak durur ve ATS onu diğer başlıklar gibi okur. Sayfa yine tek sütundur.',
  },
  {
    id: 'zarif',
    slug: 'zarif-cv-sablonu',
    name: 'Zarif',
    metaTitle: 'Zarif CV Şablonu: Büyük Tırnaklı İsim, Sade Başlıklar | CVision',
    metaDescription: 'İsmin üstünde küçük unvan, büyük tırnaklı isim ve sade başlıklarla zarif CV şablonu. Tasarım, iletişim ve yayıncılık için ücretsiz, PDF olarak indir.',
    intro: 'Zarif şablon unvanı küçük harflerle ismin üstüne koyar, ismi ise büyük ve tırnaklı yazar. Bölüm başlıkları süssüz ve ince tutulur; sayfada bolca boşluk kalır.',
    suits: 'Görsel zevkin de değerlendirildiği alanlar için: grafik ve ürün tasarımı, iletişim ve halkla ilişkiler, yayıncılık ve editörlük.',
    why: 'Unvan görsel olarak ismin üstünde dursa da metinde ayrı bir satırdır; ATS ismi ve unvanı karıştırmadan ayrı ayrı okur.',
  },
  {
    id: 'kart',
    slug: 'kart-cv-sablonu',
    name: 'Kart',
    metaTitle: 'Kart CV Şablonu: Her Bölüm Ayrı Bir Kutuda | CVision',
    metaDescription: 'Her bölümün ince çerçeveli bir kutuda durduğu, tırnaklı başlıklı CV şablonu. Bölümleri net ayırmak isteyenler için ücretsiz, ATS uyumlu, PDF olarak indir.',
    intro: 'Kart şablonda deneyim, eğitim, beceriler gibi her bölüm ince çerçeveli ayrı bir kutunun içinde durur. Fotoğraf eklersen sol tarafa yerleşir, isim ve iletişim bilgileri yanında kalır.',
    suits: 'Farklı türden çok bölümü olanlar için: hem iş deneyimi hem projeleri hem sertifikaları olan, bunların karışmamasını isteyenler. Okuyan kişi aradığı bölümü bir bakışta bulur.',
    why: 'Kutular sadece çerçeve çizgisidir, tablo değildir; içlerindeki metin sırayla akar. ATS\'nin çok sütunlu tablolarda yaşadığı karışıklık burada olmaz.',
  },
  {
    id: 'merkez',
    slug: 'merkez-cv-sablonu',
    name: 'Merkez',
    metaTitle: 'Merkez CV Şablonu: Kurumsal ve Yönetici CV\'leri İçin | CVision',
    metaDescription: 'Ortada büyük harfli isim ve altında çizgiyle kurumsal CV şablonu. Kurumsal başvurular ve yönetim pozisyonları için ücretsiz, ATS uyumlu, PDF olarak indir.',
    intro: 'Merkez şablonda isim büyük harflerle ve geniş harf aralığıyla sayfanın ortasına yazılır, altından boydan boya bir çizgi geçer. Düzenli ve resmi bir ilk izlenim bırakır.',
    suits: 'Kurumsal şirketlere yapılan başvurular, yönetici ve müdür pozisyonları, danışmanlık. Resmi bir görünüm isteyen ama Klasik\'ten biraz daha güçlü bir başlık arayanlar için.',
    why: 'Büyük harf yalnızca görünüşte uygulanır; metinde ismin kendisi değişmez, ATS ismini doğru yazımıyla alır.',
  },
  {
    id: 'sicak',
    slug: 'sicak-cv-sablonu',
    name: 'Sıcak',
    metaTitle: 'Sıcak CV Şablonu: Kahve Tonlarında Yumuşak Bir Tasarım | CVision',
    metaDescription: 'Kahve tonlu başlıklar ve çizgiler, tırnaklı isimle CV şablonu. İnsan kaynakları, eğitim ve sağlık başvuruları için ücretsiz, ATS uyumlu, PDF olarak indir.',
    intro: 'Sıcak şablon başlıkları ve ayırıcı çizgileri kahve tonlarında çizer, ismi tırnaklı yazar. Siyah yerine yumuşak tonlar kullandığı için sayfa daha sakin ve samimi görünür.',
    suits: 'İnsanla ilgilenen meslekler için: insan kaynakları, öğretmenlik ve eğitim, hemşirelik ve sağlık, sosyal hizmetler.',
    why: 'Kahve tonları metnin okunurluğunu bozmayacak koyulukta seçildi. ATS rengi değil metni okur; başlıklar ve maddeler diğer şablonlarla aynı sırada çıkar.',
  },
  {
    id: 'cizgi',
    slug: 'cizgi-cv-sablonu',
    name: 'Çizgi',
    metaTitle: 'Çizgi CV Şablonu: Mühendislik ve Teknik Pozisyonlar İçin | CVision',
    metaDescription: 'Mavi başlıklar ve altlarında ince çizgiyle CV şablonu. Mühendislik ve teknik pozisyonlar için ücretsiz, ATS uyumlu, PDF olarak indir.',
    intro: 'Çizgi şablonda bölüm başlıkları mavi yazılır ve her birinin altından ince bir çizgi geçer. Düz yazı tipi ve düzenli aralıklarla teknik bir belge kadar derli toplu görünür.',
    suits: 'Mühendislik, üretim, bilişim ve teknik destek pozisyonları için. Becerileri ve kullandığı araçları ayrı ayrı listelemek isteyenler için düzenli bir zemin sunar.',
    why: 'Başlık altındaki çizgi bir kenarlıktır, metne karışmaz. Beceriler grup grup düz metin olarak yazıldığı için ATS her aracı ayrı bir anahtar kelime olarak yakalar.',
  },
];

export const templatePagePath = (id: TemplateId) =>
  `${CV_TEMPLATES_PATH}/${CV_TEMPLATE_PAGES.find((p) => p.id === id)!.slug}`;

export const CV_TEMPLATE_PATHS = CV_TEMPLATE_PAGES.map((p) => `${CV_TEMPLATES_PATH}/${p.slug}`);

export const templatePageTitle = (page: CvTemplatePage) => `${page.name} CV şablonu`;

/** The fixed lines every template page carries around its own copy. */
export const TEMPLATE_PAGE_COPY = {
  back: 'Tüm şablonlar',
  ctaTitle: (page: CvTemplatePage) => `CV'ni ${page.name} şablonuyla hazırla`,
  ctaButton: 'Bu şablonla oluştur',
  ctaNote: CV_TEMPLATES_PAGE.ctaNote,
  sampleNote: 'Görseldeki kişi ve bilgiler örnektir.',
  // The CV fix offers the same nine templates, and it is what people pay for.
  fixLead: 'Hazır bir CV\'n var mı? Yükle, düzeltilmiş hâlini bu şablonla PDF olarak indir.',
  fixLink: 'Yükle ve düzelt',
  others: 'Diğer şablonlar',
  guideLead: 'CV\'ni şablona geçirmeden önce içeriğini de gözden geçirmek istersen',
  guideLink: 'ATS uyumlu CV nasıl hazırlanır',
  guideTail: 'rehberine bak.',
} as const;

/** The sections a template page shows, shared by the live page and the prerender. */
export function templatePageSections(page: CvTemplatePage): GuideSection[] {
  return [
    { heading: 'Kimlere uygun?', intro: page.suits },
    { heading: 'ATS bu şablonu nasıl okur?', intro: page.why },
  ];
}
