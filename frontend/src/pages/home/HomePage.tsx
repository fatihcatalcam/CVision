import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { ArrowRight, Brain, BarChart3, Check, FileText, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Reveal } from '../../components/ui/Reveal';
import { Collapse } from '../../components/ui/Collapse';
import { HeroMockup } from '../../components/home/HeroMockup';
import { useSeo } from '../../hooks/useSeo';
import { useLocalizedNav } from '../../hooks/useLocalizedNav';
import { DeveloperCredit } from '../../components/ui/DeveloperCredit';
import { COVER_LETTER_PAGE } from '../../content/coverLetterExamples';
import { CV_BUILDER_HERO, CV_BUILDER_LINK, CV_BUILDER_NAV, CV_TEMPLATES_NAV, CV_TEMPLATES_PAGE } from '../../content/cvTemplates';
import { LINKEDIN_URL } from '../../constants/social';
import { CV_FIX_COST } from '../../constants/credits';
import { TEMPLATE_IDS } from '../../services/cvFixApi';

// The sample page draws a whole CV; kept out of the first load of the page.
const TemplateThumb = lazy(() => import('../cvTemplates/TemplateThumb').then((m) => ({ default: m.TemplateThumb })));
const FIX_POINTS = ['cvFix.points.experience', 'cvFix.points.content', 'cvFix.points.ats', 'cvFix.entry.includesFree'] as const;

export function HomePage() {
  const { t, i18n } = useTranslation();
  const hasGuide = ['tr', 'en'].includes((i18n.language ?? '').split('-')[0]);
  const navigate = useNavigate();
  // Links must stay in the visitor's language tree: on /en these have to point
  // at /en/about, not at the Turkish page of the same name.
  const { href, go, lang } = useLocalizedNav();
  const { isAuthenticated } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useSeo({
    title: t('home.metaTitle'),
    description: t('home.metaDescription'),
  });

  return (
    <div className="min-h-screen" style={{ background: 'var(--color-background)' }}>

      {/* Nav */}
      <header className="sticky top-0 z-50 backdrop-blur-sm border-b" style={{ background: 'color-mix(in srgb, var(--color-background) 95%, transparent)', borderColor: 'var(--color-card-border)' }}>
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          {/* Clarity: 4 dead clicks on the wordmark - people expect a logo to
              be clickable. We are already home, so take them back to the top. */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t('home.nav.backToTop')}
            className="font-mono font-medium tracking-tight text-base cursor-pointer bg-transparent border-0 p-0"
            style={{ color: 'var(--color-foreground)' }}
          >
            CVision
          </button>
          {/* lg, not md: with the builder and the templates in it the menu no
              longer fits beside the buttons on a tablet; the phone menu takes over. */}
          <nav className="hidden lg:flex items-center gap-6 text-sm" style={{ color: 'var(--color-muted)' }}>
            {/* Turkish only: the pages exist only there. They were in the
                footer alone, where nobody found them. */}
            {lang === 'tr' && (
              <>
                <a href="/cv-olustur" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{CV_BUILDER_NAV}</a>
                <a href="/cv-sablonlari" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{CV_TEMPLATES_NAV}</a>
              </>
            )}
            <a href="#how-it-works" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.howItWorks')}</a>
            <a href="#features" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.features')}</a>
            <a href="#faq" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.faq')}</a>
            <a href={href('/about')} onClick={(e) => { e.preventDefault(); go('/about'); }} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.about')}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
            {isAuthenticated ? (
              <Button variant="primary" size="sm" onClick={() => navigate('/dashboard')}>
                {t('home.nav.dashboard')}
              </Button>
            ) : (
              <>
                {/* secondary, not ghost: a ghost button is bare text, and next
                    to the solid "Get started" it did not read as a control at
                    all on the light background. */}
                <Button variant="secondary" size="sm" onClick={() => navigate('/login')}>{t('home.nav.signIn')}</Button>
                <Button variant="primary" size="sm" onClick={() => navigate('/register')}>{t('home.nav.getStarted')}</Button>
              </>
            )}
            <button
              onClick={() => setMobileNavOpen(o => !o)}
              className="lg:hidden flex items-center justify-center w-8 h-8 rounded-lg text-[#6B6A65] dark:text-[#908d89] hover:bg-[#F7F6F3] dark:hover:bg-white/[0.06] transition-colors"
              aria-label="Menu"
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile nav panel */}
        <Collapse open={mobileNavOpen} className="lg:hidden">
          <nav className="border-t px-6 py-4 flex flex-col gap-4 text-sm" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-muted)', background: 'var(--color-background)' }}>
            {lang === 'tr' && (
              <>
                <a href="/cv-olustur" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{CV_BUILDER_NAV}</a>
                <a href="/cv-sablonlari" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{CV_TEMPLATES_NAV}</a>
              </>
            )}
            <a href="#how-it-works" onClick={() => setMobileNavOpen(false)} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.howItWorks')}</a>
            <a href="#features" onClick={() => setMobileNavOpen(false)} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.features')}</a>
            <a href="#faq" onClick={() => setMobileNavOpen(false)} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.faq')}</a>
            <a href={href('/about')} onClick={(e) => { e.preventDefault(); setMobileNavOpen(false); go('/about'); }} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.about')}</a>
          </nav>
        </Collapse>
      </header>

      <main>

      {/* Hero */}
      <section className="max-w-5xl mx-auto px-6 pt-20 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-14 lg:gap-12 items-center">
          <div className="stagger-hero">
            <p className="label-sm mb-6">{t('home.hero.label')}</p>
            <h1 className="display-xl mb-6">
              {t('home.hero.title')}
            </h1>
            <p className="text-lg leading-relaxed mb-10 max-w-xl" style={{ color: 'var(--color-muted)' }}>
              {t('home.hero.subtitle')}
            </p>
            <div className="flex items-center gap-3 flex-wrap">
              {isAuthenticated ? (
                <Button size="lg" onClick={() => navigate('/dashboard')}>
                  {t('home.hero.ctaDashboard')}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              ) : (
                <>
                  <Button size="lg" onClick={() => go('/try')}>
                    {t('home.hero.ctaAnalyze')}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                  <Button variant="secondary" size="lg" onClick={() => navigate('/login')}>
                    {t('home.hero.ctaSignIn')}
                  </Button>
                </>
              )}
            </div>
            {lang === 'tr' && (
              <p className="mt-5 text-sm" style={{ color: 'var(--color-muted)' }}>
                {CV_BUILDER_HERO.lead}{' '}
                <a href="/cv-olustur" className="inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:opacity-80 transition-opacity" style={{ color: 'var(--color-foreground)' }}>
                  {CV_BUILDER_HERO.link}
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </p>
            )}
          </div>

          {/* Clarity: visitors click the product preview - it is the clearest
              picture of what they get. Make it a route into the product instead
              of a dead end. The visual stays aria-hidden; this button carries
              the accessible name. */}
          <button
            type="button"
            onClick={() => (isAuthenticated ? navigate('/dashboard') : go('/try'))}
            aria-label={isAuthenticated ? t('home.hero.ctaDashboard') : t('home.hero.ctaAnalyze')}
            className="block w-full text-left cursor-pointer bg-transparent border-0 p-0"
          >
            <HeroMockup />
          </button>
        </div>
      </section>

      <div className="divider max-w-5xl mx-auto px-6" />

      {/* How it works */}
      <Reveal as="section" className="max-w-5xl mx-auto px-6 py-20">
        <div id="how-it-works">
        <h2 className="label-sm mb-12">{t('home.howItWorks.label')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
          {([
            { n: '01', titleKey: 'home.howItWorks.step1Title', descKey: 'home.howItWorks.step1Desc' },
            { n: '02', titleKey: 'home.howItWorks.step2Title', descKey: 'home.howItWorks.step2Desc' },
            { n: '03', titleKey: 'home.howItWorks.step3Title', descKey: 'home.howItWorks.step3Desc' },
          ] as const).map(({ n, titleKey, descKey }) => (
            <div key={n}>
              <span className="stat-number text-4xl font-medium block mb-4" style={{ color: 'var(--color-card-border)' }}>{n}</span>
              <h3 className="text-base font-semibold mb-2" style={{ color: 'var(--color-foreground)' }}>{t(titleKey)}</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--color-muted)' }}>{t(descKey)}</p>
            </div>
          ))}
        </div>
        </div>
      </Reveal>

      <div className="divider max-w-5xl mx-auto px-6" />

      {/* CV fix. Every buyer so far bought credits for it, and it used to be
          offered only inside a report. */}
      <Reveal as="section" className="max-w-5xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-10 items-center">
          <div>
            <p className="label-sm mb-4">{t('home.fixSection.label')}</p>
            <h2 className="font-sans text-3xl tracking-tight mb-6" style={{ color: 'var(--color-foreground)' }}>
              {t('home.fixSection.title')}
            </h2>
            <ul className="flex flex-col gap-2.5 mb-6">
              {FIX_POINTS.map((key) => (
                <li key={key} className="flex items-start gap-2.5 text-sm leading-relaxed" style={{ color: 'var(--color-foreground)' }}>
                  <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#448361]" strokeWidth={2} />
                  {t(key)}
                </li>
              ))}
            </ul>
            <p className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>
              {t('home.fixSection.templates', { count: TEMPLATE_IDS.length })}
            </p>
            <p className="text-sm mb-8" style={{ color: 'var(--color-muted)' }}>
              {t('home.fixSection.price', { cost: CV_FIX_COST })}
            </p>
            <Button size="lg" onClick={() => (isAuthenticated ? navigate('/dashboard') : go('/try'))}>
              {t('home.fixSection.cta')}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
          <figure className="hidden md:block m-0" aria-label={t('cvFix.entry.exampleAlt')}>
            <div className="rounded shadow-[0_1px_8px_rgba(0,0,0,0.12)] overflow-hidden bg-white">
              <Suspense fallback={<div style={{ aspectRatio: '210 / 297' }} />}>
                <TemplateThumb template="modern" maxWidth={240} />
              </Suspense>
            </div>
            <figcaption className="mt-2 text-center text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>
              {t('cvFix.entry.exampleLabel')}
            </figcaption>
          </figure>
        </div>
      </Reveal>

      <div className="divider max-w-5xl mx-auto px-6" />

      {/* Features bento */}
      <Reveal as="section" className="max-w-5xl mx-auto px-6 py-20">
        <div id="features">
        <h2 className="label-sm mb-12">{t('home.features.label')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="surface hover-lift p-8 md:row-span-2">
            <div className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center mb-6" style={{ background: 'var(--color-accent)' }}>
              <Brain className="w-4 h-4" style={{ color: 'var(--color-primary)' }} strokeWidth={1.5} />
            </div>
            <h3 className="font-sans text-2xl tracking-tight mb-3" style={{ color: 'var(--color-foreground)' }}>{t('home.features.scoringTitle')}</h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--color-muted)' }}>
              {t('home.features.scoringDesc')}
            </p>
          </div>
          <div className="surface hover-lift p-6">
            <div className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center mb-4" style={{ background: 'var(--color-success-bg)' }}>
              <BarChart3 className="w-4 h-4" style={{ color: 'var(--color-success)' }} strokeWidth={1.5} />
            </div>
            <h3 className="font-semibold mb-2" style={{ color: 'var(--color-foreground)' }}>{t('home.features.careerTitle')}</h3>
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>{t('home.features.careerDesc')}</p>
          </div>
          <div className="surface hover-lift p-6">
            <div className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center mb-4" style={{ background: 'var(--color-warning-bg)' }}>
              <FileText className="w-4 h-4" style={{ color: 'var(--color-warning)' }} strokeWidth={1.5} />
            </div>
            <h3 className="font-semibold mb-2" style={{ color: 'var(--color-foreground)' }}>{t('home.features.skillsTitle')}</h3>
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>{t('home.features.skillsDesc')}</p>
          </div>
        </div>
        </div>
      </Reveal>

      <div className="divider max-w-5xl mx-auto px-6" />

      {/* Stats */}
      <Reveal as="section" className="max-w-5xl mx-auto px-6 py-16">
        <div className="grid grid-cols-3 divide-x" style={{ borderColor: 'var(--color-card-border)' }}>
          {([
            { value: '10K+',  labelKey: 'home.stats.cvsLabel' },
            { value: '24',    labelKey: 'home.stats.domainsLabel' },
            { value: '< 30s', labelKey: 'home.stats.timeLabel' },
          ] as const).map(({ value, labelKey }) => (
            <div key={labelKey} className="px-8 first:pl-0 last:pr-0">
              <span className="stat-number text-3xl font-semibold block mb-1" style={{ color: 'var(--color-foreground)' }}>{value}</span>
              <span className="text-sm" style={{ color: 'var(--color-muted)' }}>{t(labelKey)}</span>
            </div>
          ))}
        </div>
      </Reveal>

      <div className="divider max-w-5xl mx-auto px-6" />

      {/* FAQ */}
      <Reveal as="section" className="max-w-5xl mx-auto px-6 py-20">
        <div id="faq">
          <h2 className="label-sm mb-12">{t('home.faq.label')}</h2>
          <div className="max-w-3xl space-y-8">
            {([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const).map((i) => (
              <div key={i}>
                <h3 className="text-base font-semibold mb-2" style={{ color: 'var(--color-foreground)' }}>
                  {t(`home.faq.q${i}`)}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--color-muted)' }}>
                  {t(`home.faq.a${i}`)}
                </p>
              </div>
            ))}
            {/* Only where the guide has its long form; the languages without
                URLs get a page of headings with nothing under them. */}
            {hasGuide && (
              <p className="text-sm leading-relaxed" style={{ color: 'var(--color-muted)' }}>
                {t('home.guideLink')}{' '}
                <a
                  href={href('/ats-uyumlu-cv-nasil-hazirlanir')}
                  onClick={(e) => { e.preventDefault(); go('/ats-uyumlu-cv-nasil-hazirlanir'); }}
                  className="underline underline-offset-2 hover:text-[var(--color-foreground)] transition-colors"
                >
                  {t('home.nav.atsCvHowTo')}
                </a>
              </p>
            )}
          </div>
        </div>
      </Reveal>

      <div className="divider max-w-5xl mx-auto px-6" />

      {/* CTA */}
      <Reveal as="section" className="max-w-5xl mx-auto px-6 py-20 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <h2 className="font-sans text-3xl tracking-tight mb-2" style={{ color: 'var(--color-foreground)' }}>
            {t('home.cta.title')}
          </h2>
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>{t('home.cta.subtitle')}</p>
        </div>
        {isAuthenticated ? (
          <Button size="lg" onClick={() => navigate('/dashboard')}>
            {t('home.cta.ctaDashboard')}
            <ArrowRight className="w-4 h-4" />
          </Button>
        ) : (
          <Button size="lg" onClick={() => navigate('/register')}>
            {t('home.cta.button')}
            <ArrowRight className="w-4 h-4" />
          </Button>
        )}
      </Reveal>

      </main>

      {/* Footer */}
      <footer className="border-t" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}>
        <div className="max-w-5xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="font-mono font-medium tracking-tight text-sm" style={{ color: 'var(--color-foreground)' }}>CVision</span>
          {/* Wraps: seven links do not fit one line on a phone, and unwrapped
              they pushed the whole page 66px wider than a 390px screen. */}
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ color: 'var(--color-muted)' }}>
            {/* A real <a>, not a Button. Every other route into /try is a
                <button onClick={navigate}>, so the main conversion page had no
                crawlable link anywhere on the site - Google only knew it from
                the sitemap, and no internal link weight ever reached it. */}
            <a href={href('/try')} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.tryFree')}</a>
            <a href={href('/about')} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.about')}</a>
            <a href={href('/how-ats-works')} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.howAts')}</a>
            <a href={href('/ats-uyumlu-cv-nasil-hazirlanir')} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('home.nav.atsCvHowTo')}</a>
            {/* Turkish only, so linked only from the Turkish tree. */}
            {lang === 'tr' && (
              <>
                <a href="/on-yazi-ornekleri" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{COVER_LETTER_PAGE.title}</a>
                <a href="/cv-sablonlari" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{CV_TEMPLATES_PAGE.title}</a>
                <a href="/cv-olustur" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{CV_BUILDER_LINK}</a>
              </>
            )}
            <a href={href('/pricing')} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('packs.title')}</a>
            <a href={href('/privacy')} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('common.privacy')}</a>
            <a href={href('/terms')} className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('common.terms')}</a>
            <a href="/satis-kosullari" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('common.salesTerms')}</a>
            <a href={LINKEDIN_URL} target="_blank" rel="noopener" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">LinkedIn</a>
            <span>{t('common.copyright')}</span>
          </div>
        </div>
        <DeveloperCredit className="max-w-5xl mx-auto px-6 pb-8 -mt-4 text-center sm:text-left" />
      </footer>

    </div>
  );
}
