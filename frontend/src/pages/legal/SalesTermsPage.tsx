import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { SELLER, salesTermsFor } from '../../content/salesTerms';
import { useSeo } from '../../hooks/useSeo';

/** The sales contract, delivery and refund terms, and who the seller is. */
export function SalesTermsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const terms = salesTermsFor(i18n.language);

  // noindex: a private person's phone and address. Buyers reach it by link.
  useSeo({ title: `${terms.title} - CVision`, noindex: true });

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash]);

  const sellerRows = [
    [terms.seller.name, SELLER.name],
    [terms.seller.address, SELLER.address],
    [terms.seller.phone, SELLER.phone],
    [terms.seller.email, SELLER.email],
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--color-background)' }}>
      <header
        className="sticky top-0 z-50 backdrop-blur-sm border-b border-[#EAEAEA] dark:border-white/[0.07]"
        style={{ background: 'color-mix(in srgb, var(--color-background) 95%, transparent)' }}
      >
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center justify-between">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-sm text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('common.back')}
          </button>
          <span className="text-sm font-bold text-[#111111] dark:text-[#e8e7e4]">CVision</span>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto px-6 py-14 w-full">
        <h1 className="text-3xl font-black text-[#111111] dark:text-[#e8e7e4] tracking-tight mb-2">{terms.title}</h1>
        <p className="text-sm text-[#6B6A65] dark:text-[#908d89] mb-6">{terms.updated}</p>
        <p className="text-base leading-relaxed text-[#444] dark:text-[#c8c6c3] mb-10">{terms.intro}</p>

        <div className="space-y-10">
          {terms.sections.map((section) => (
            <section key={section.id} id={section.id} className="space-y-3 scroll-mt-20">
              <h2 className="text-lg font-bold text-[#111111] dark:text-[#e8e7e4]">{section.heading}</h2>
              {/* 16px: the regulation asks for at least 12 points. */}
              {section.paragraphs.map((p) => (
                <p key={p} className="text-base leading-relaxed text-[#444] dark:text-[#c8c6c3]">{p}</p>
              ))}
              {section.id === 'iletisim' && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-base text-[#444] dark:text-[#c8c6c3]">
                  {sellerRows.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-[#6B6A65] dark:text-[#908d89]">{label}</dt>
                      <dd className="break-words min-w-0">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
