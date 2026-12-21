/**
 * The terms for credit packs paid through PayTR, where we are the seller.
 *
 * Covers what PayTR asks a site to show before going live (contact, address,
 * delivery, sales contract, cancellation and refund) and the advance
 * information of the Mesafeli Sözleşmeler Yönetmeliği (md. 5, 12, 15).
 *
 * Every acceptance is stored with SALES_TERMS_VERSION. Change the text, change
 * the version: it is the only record of which wording a buyer agreed to.
 */

export const SALES_TERMS_PATH = '/satis-kosullari';
export const SALES_TERMS_VERSION = '2026-12-22';

export const SELLER = {
  name: 'Fatih Çatalçam',
  address: 'Fevzi Çakmak, Saadet Sk. No:8, 34194 Bahçelievler/İstanbul',
  phone: '0538 373 27 09',
  email: 'fthctlcm@outlook.com',
};

export interface SalesTermsSection {
  /** Anchor, the same in both languages. */
  id: 'kapsam' | 'hizmet' | 'teslimat' | 'iade' | 'sozlesme' | 'iletisim';
  heading: string;
  paragraphs: string[];
}

export interface SalesTerms {
  title: string;
  updated: string;
  intro: string;
  sections: SalesTermsSection[];
  seller: { name: string; address: string; phone: string; email: string };
}

const tr: SalesTerms = {
  title: 'Satış, teslimat ve iade koşulları',
  updated: 'Son güncelleme: 22 Aralık 2026',
  intro:
    "Bu sayfa, CVision'dan kredi paketi satın almadan önce bilmeniz gerekenleri ve mesafeli satış sözleşmesini içerir. Ödemeden önce bu koşulları onaylamanız istenir.",
  sections: [
    {
      id: 'kapsam',
      heading: '1. Hangi satışlar için geçerli?',
      paragraphs: [
        "Bu koşullar, CVision'dan satın alınan kredi paketleri için geçerlidir. Satıcı Fatih Çatalçam'dır (CVision); ödemeler PayTR üzerinden alınır.",
        "Daha önce Lemon Squeezy üzerinden ödediğiniz paketlerde satıcı Lemon Squeezy'dir ve onun koşulları uygulanır.",
      ],
    },
    {
      id: 'hizmet',
      heading: '2. Hizmet ve fiyat',
      paragraphs: [
        'Satın aldığınız şey, CVision hesabınızda kullanacağınız kredidir. Krediler CV analizi, iş ilanı eşleştirme, ön yazı ve CV düzeltme gibi işlemlerde harcanır. Her işlemin kaç kredi tuttuğu kredi paketleri sayfasında yazar.',
        'Paketteki kredi sayısı ve ödeyeceğiniz toplam tutar, ödemeden hemen önce gösterilir. Gösterilen tutar ödeyeceğiniz son tutardır; üzerine vergi veya başka bir ücret eklenmez.',
        'Paketler tek seferliktir. Abonelik yoktur, kartınızdan kendiliğinden tekrar ödeme alınmaz. Satın alınan kredilerin son kullanma tarihi yoktur.',
        "Ödeme, banka veya kredi kartıyla PayTR'nin güvenli formunda yapılır. Kart bilgileriniz CVision'ın sunucularına ulaşmaz.",
      ],
    },
    {
      id: 'teslimat',
      heading: '3. Teslimat',
      paragraphs: [
        'Krediler dijitaldir; kargo veya fiziksel teslimat yoktur, teslimat ücreti alınmaz.',
        'Ödemeniz onaylandığında krediler hesabınıza otomatik yüklenir. Bu genellikle birkaç dakika içinde olur.',
        'Krediler 24 saat içinde hesabınıza gelmezse bize yazın. Ödemenizi kontrol eder, kredileri yükleriz; yükleyemezsek ödemenizi iade ederiz.',
      ],
    },
    {
      id: 'iade',
      heading: '4. İptal, cayma hakkı ve iade',
      paragraphs: [
        'Satın aldığınız kredileri harcamadıysanız, satın alma tarihinden itibaren 14 gün içinde sebep göstermeden vazgeçebilir ve ödediğiniz tutarın tamamını geri alabilirsiniz.',
        'Hesabınızda önceden kredi varsa önce onlar harcanmış sayılır. Bakiyeniz satın aldığınız paketteki kredi sayısından az değilse paketi harcamamış kabul edilirsiniz.',
        'Paketten kredi harcamaya başladığınızda hizmet onayınızla anında yerine getirilmiş olur ve o paket için cayma hakkınız sona erer (Mesafeli Sözleşmeler Yönetmeliği md. 15/1-ğ ve 15/1-h).',
        'Bizden kaynaklanan bir hata yüzünden işlem tamamlanmazsa harcanan kredi hesabınıza geri yüklenir.',
        'İade için aşağıdaki e-posta adresine, CVision hesabınızın e-postasını ve satın alma tarihini yazmanız yeterlidir. Talebiniz bize ulaştıktan sonra en geç 14 gün içinde tutarı, ödediğiniz karta tek seferde ve kesinti yapmadan iade ederiz. İade edilen paketin kredileri hesabınızdan düşülür. Tutarın kartınıza yansıma süresi bankanıza göre değişebilir.',
      ],
    },
    {
      id: 'sozlesme',
      heading: '5. Mesafeli satış sözleşmesi',
      paragraphs: [
        'Taraflar: Satıcı, iletişim bilgileri aşağıda yazan Fatih Çatalçam (CVision). Alıcı, CVision hesabıyla satın alma yapan ve hesabında adı ile e-posta adresi kayıtlı olan kişidir.',
        'Konu: Alıcının seçtiği kredi paketinin, ödeme öncesinde gösterilen toplam tutar karşılığında satışı ve kredilerin alıcının CVision hesabına yüklenmesidir.',
        'Kuruluş: Alıcı bu sayfadaki bilgileri onaylayıp ödemeyi tamamladığında sözleşme kurulur. Siparişi onaylamak ödeme yükümlülüğü doğurur.',
        'Tarafların hakları: Hizmet, teslimat, cayma hakkı ve iade için bu sayfanın 2, 3 ve 4. bölümleri geçerlidir. Bu bölümler sözleşmenin parçasıdır.',
        'Kayıt: Siparişinize ve bu koşulları onayladığınıza dair kayıtları en az 3 yıl saklarız. İstediğinizde bize yazarak bir örneğini alabilirsiniz.',
        'Uyuşmazlık: Önce bize yazmanızı rica ederiz. Çözüm bulunamazsa, yürürlükteki parasal sınırlara göre yerleşim yerinizdeki veya işlemin yapıldığı yerdeki Tüketici Hakem Heyetine ya da Tüketici Mahkemesine başvurabilirsiniz. Bu koşullar, tüketici mevzuatının size tanıdığı hakları sınırlamaz.',
      ],
    },
    {
      id: 'iletisim',
      heading: '6. Satıcı ve iletişim bilgileri',
      paragraphs: ['Soru, şikâyet ve iade talepleriniz için:'],
    },
  ],
  seller: { name: 'Satıcı', address: 'Adres', phone: 'Telefon', email: 'E-posta' },
};

const en: SalesTerms = {
  title: 'Sales, delivery and refund terms',
  updated: 'Last updated: 22 December 2026',
  intro:
    'This page covers what you need to know before buying a CVision credit pack, and the distance sales contract. You are asked to accept these terms before you pay.',
  sections: [
    {
      id: 'kapsam',
      heading: '1. Which sales do these terms cover?',
      paragraphs: [
        'These terms cover credit packs bought from CVision. The seller is Fatih Çatalçam (CVision); payments are taken through PayTR.',
        'For packs you paid for earlier through Lemon Squeezy, Lemon Squeezy is the seller and its terms apply.',
      ],
    },
    {
      id: 'hizmet',
      heading: '2. The service and its price',
      paragraphs: [
        'You are buying credits to use in your CVision account. Credits are spent on CV analysis, job matching, cover letters and CV fixes. The credit packs page shows how many credits each one takes.',
        'The number of credits and the total you will pay are shown right before payment. That total is final; no tax or fee is added to it.',
        'Packs are one-off purchases. There is no subscription and your card is never charged again automatically. Purchased credits do not expire.',
        "You pay by debit or credit card in PayTR's secure form. Your card details never reach CVision's servers.",
      ],
    },
    {
      id: 'teslimat',
      heading: '3. Delivery',
      paragraphs: [
        'Credits are digital. Nothing is shipped and there is no delivery fee.',
        'Credits are added to your account automatically once your payment is confirmed, usually within a few minutes.',
        'If they have not arrived within 24 hours, write to us. We will check your payment and add them; if we cannot, we will refund you.',
      ],
    },
    {
      id: 'iade',
      heading: '4. Cancellation, right of withdrawal and refunds',
      paragraphs: [
        'If you have not spent the credits you bought, you can change your mind within 14 days of purchase, without giving a reason, and get the full amount back.',
        'Credits you already had count as spent first. If your balance is not below the number of credits in the pack, the pack counts as unspent.',
        'Once you start spending credits from the pack, the service has been performed immediately with your consent and your right of withdrawal for that pack ends (Turkish Distance Contracts Regulation, art. 15/1-ğ and 15/1-h).',
        'If something fails because of us, the credits it used are returned to your account.',
        'To ask for a refund, write to the e-mail address below with the e-mail of your CVision account and the purchase date. We refund the card you paid with, in one payment and without deductions, within 14 days of receiving your request. The credits of the refunded pack are removed from your account. How soon the money shows up depends on your bank.',
      ],
    },
    {
      id: 'sozlesme',
      heading: '5. Distance sales contract',
      paragraphs: [
        'Parties: the seller is Fatih Çatalçam (CVision), whose contact details are below. The buyer is the person purchasing with a CVision account, identified by the name and e-mail address on that account.',
        'Subject: the sale of the credit pack the buyer chose, for the total shown before payment, and adding those credits to the buyer’s CVision account.',
        'Formation: the contract is formed when the buyer accepts the information on this page and completes the payment. Confirming the order creates an obligation to pay.',
        'Rights of the parties: sections 2, 3 and 4 of this page govern the service, delivery, withdrawal and refunds, and are part of this contract.',
        'Records: we keep the record of your order and of your acceptance of these terms for at least 3 years. Write to us if you want a copy.',
        'Disputes: please write to us first. If we cannot resolve it, you can apply to the Consumer Arbitration Committee or Consumer Court where you live or where the purchase was made, depending on the monetary limits in force. Nothing here limits the rights consumer law gives you.',
      ],
    },
    {
      id: 'iletisim',
      heading: '6. Seller and contact details',
      paragraphs: ['For questions, complaints and refund requests:'],
    },
  ],
  seller: { name: 'Seller', address: 'Address', phone: 'Phone', email: 'E-mail' },
};

/** Turkish for Turkish, English for everyone else. */
export const salesTermsFor = (language: string | undefined): SalesTerms =>
  (language ?? '').split('-')[0] === 'tr' ? tr : en;
