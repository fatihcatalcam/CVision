import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, Eye, Loader2, ScanSearch, X } from 'lucide-react';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import toast from 'react-hot-toast';
import { TEMPLATE_IDS, type ResumeDocument, type TemplateId } from '../../services/cvFixApi';
import { ContentTab } from '../../components/cvFix/ContentTab';
import { DesignTab } from '../../components/cvFix/DesignTab';
import { PreviewPane } from '../../components/cvFix/PreviewPane';
import { downloadPdf, fitToOnePage, renderPdfFile, type Fit } from '../../components/cvFix/downloadPdf';
import { emptyDocument, loadDraft, saveDraft, type CvLang, type Draft } from '../../components/cvBuilder/draft';
import { useAuth } from '../../context/AuthContext';
import { track } from '../../utils/track';
import { useSeo } from '../../hooks/useSeo';
import { CV_BUILDER_PAGE } from '../../content/cvTemplates';

/**
 * /cv-olustur - the free CV builder.
 *
 * The same form, templates, photo and PDF as the CV fix, with the draft kept
 * in this browser (see cvBuilder/draft.ts). Filling in and previewing are
 * open to anyone; the PDF needs a free account; "analyse" hands the PDF to the
 * existing uploader (/dashboard signed in, /try signed out), so it costs
 * exactly what any other upload costs. No watermark: the free PDF is the hook.
 */

type Tab = 'content' | 'design';

function asTemplate(value: string | null): TemplateId | null {
  return value && TEMPLATE_IDS.includes(value as TemplateId) ? (value as TemplateId) : null;
}

function initialDraft(sablon: string | null, uiLanguage: string): Draft {
  const saved = loadDraft();
  const picked = asTemplate(sablon);
  if (saved) return picked ? { ...saved, template: picked } : saved;
  return {
    doc: emptyDocument(),
    template: picked ?? 'klasik',
    lang: uiLanguage.startsWith('tr') ? 'tr' : 'en',
    photo: null,
  };
}

const primary = 'inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-[var(--radius-md)] disabled:opacity-50 transition-colors';

export function CvBuilderPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const [draft, setDraft] = useState<Draft>(() => initialDraft(params.get('sablon'), i18n.language ?? 'tr'));
  const [tab, setTab] = useState<Tab>('content');
  const [saved, setSaved] = useState(true);
  const [{ fit, pages }, setFit] = useState<Fit>({ fit: 0, pages: 1 });
  const [busy, setBusy] = useState<'download' | 'analyse' | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const started = useRef(false);
  useSeo({ title: CV_BUILDER_PAGE.metaTitle, description: CV_BUILDER_PAGE.metaDescription });

  const { doc, template, lang, photo } = draft;
  const hasName = doc.contact.full_name.trim() !== '';

  // Saved shortly after the last change; the first save also covers a
  // ?sablon= that overrode the stored template.
  useEffect(() => {
    const timer = setTimeout(() => setSaved(saveDraft(draft)), 500);
    return () => clearTimeout(timer);
  }, [draft]);

  // Same one-page fitting as the CV fix, so the preview shows what downloads.
  useEffect(() => {
    if (!hasName) return;
    let live = true;
    const timer = setTimeout(() => {
      fitToOnePage(doc, template, lang, photo).then((f) => { if (live) setFit(f); }).catch(() => {});
    }, 800);
    return () => { live = false; clearTimeout(timer); };
  }, [doc, template, lang, photo, hasName]);

  const update = (patch: Partial<Draft>) => {
    if (!started.current) {
      started.current = true;
      track('builder_started');
    }
    setDraft((d) => ({ ...d, ...patch }));
  };

  const download = async () => {
    if (!isAuthenticated) {
      navigate('/register', { state: { from: '/cv-olustur' } });
      return;
    }
    setBusy('download');
    try {
      const f = await fitToOnePage(doc, template, lang, photo);
      await downloadPdf(doc, template, lang, f.fit, photo);
      track('builder_download', { template });
    } catch {
      // A lazy PDF chunk gone after a deploy, or a font that would not load.
      toast.error(t('cvBuilder.failed'));
    } finally {
      setBusy(null);
    }
  };

  const analyse = async () => {
    setBusy('analyse');
    try {
      track('builder_analyze', { signed_in: isAuthenticated });
      const file = await renderPdfFile(doc, template, lang, fit, photo);
      navigate(isAuthenticated ? '/dashboard' : '/try', { state: { builtCv: file } });
    } catch {
      toast.error(t('cvBuilder.failed'));
    } finally {
      setBusy(null);
    }
  };

  const langPicker = (
    <div role="radiogroup" aria-label={t('cvBuilder.langLabel')} className="p-3 rounded-xl border border-[#EAEAEA] dark:border-white/10">
      <p className="text-sm font-semibold text-[#111111] dark:text-[#e8e7e4]">{t('cvBuilder.langLabel')}</p>
      <div className="mt-2 flex gap-2">
        {(['tr', 'en'] as CvLang[]).map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={lang === l}
            onClick={() => update({ lang: l })}
            className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-md)] border transition-colors ${
              lang === l ? 'border-[#22c55e]/60 bg-[#22c55e]/10 text-[#111111] dark:text-[#e8e7e4]' : 'border-[#EAEAEA] dark:border-white/10 text-[#6B6A65]'
            }`}
          >
            {t(l === 'tr' ? 'cvBuilder.langTr' : 'cvBuilder.langEn')}
          </button>
        ))}
      </div>
    </div>
  );

  const preview = (
    <PreviewPane doc={doc} template={template} lang={lang} pages={pages} fit={fit} selectedPath={null} flash={null} photo={photo} />
  );

  const tabs: { id: Tab; label: string }[] = [
    { id: 'content', label: t('cvFix.tabs.content') },
    { id: 'design', label: t('cvFix.tabs.design') },
  ];

  return (
    <div className="min-h-screen" style={{ background: 'var(--color-background)' }}>
    {/* A public page outside the app shell: without this, someone arriving
        from search had no way to the rest of the site. */}
    <header className="border-b border-[#EAEAEA] dark:border-white/[0.07]">
      <div className="max-w-[1400px] mx-auto px-4 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-1.5 text-sm text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">
          <ArrowLeft className="w-4 h-4" />{t('cvBuilder.home')}
        </Link>
        <span className="text-sm font-bold text-[#111111] dark:text-[#e8e7e4]">CVision</span>
        <ThemeToggle />
      </div>
    </header>
    <div className="w-full max-w-[1400px] mx-auto px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-2xl tracking-tight text-[#111111] dark:text-[#e8e7e4]">{t('cvBuilder.title')}</h1>
          <p className="mt-1 text-sm text-[#6B6A65]">{t('cvBuilder.intro')}</p>
          <p className={`mt-1 text-xs ${saved ? 'text-[#6B6A65]' : 'text-[#b45309]'}`} role="status">
            {saved ? t('cvBuilder.localOnly') : t('cvBuilder.notSaved')}
          </p>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-[var(--radius-md)] bg-[#F1F1EF] dark:bg-white/[0.06] text-[#111111] dark:text-[#e8e7e4]"
          >
            <Eye className="w-4 h-4" />{t('cvFix.page.preview')}
          </button>
          <button
            type="button"
            onClick={analyse}
            disabled={!hasName || busy !== null}
            title={hasName ? undefined : t('cvBuilder.needName')}
            className={`${primary} bg-[#F1F1EF] dark:bg-white/[0.06] text-[#111111] dark:text-[#e8e7e4] hover:bg-[#E8E8E5]`}
          >
            {busy === 'analyse' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
            {t('cvBuilder.analyse')}
          </button>
          <button
            type="button"
            onClick={download}
            disabled={!hasName || busy !== null}
            title={hasName ? (isAuthenticated ? undefined : t('cvBuilder.signInToDownload')) : t('cvBuilder.needName')}
            className={`${primary} bg-[#16a34a] text-white hover:bg-[#15803d]`}
          >
            {busy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {t('cvBuilder.download')}
          </button>
        </div>
      </div>
      {!hasName && <p className="mb-3 text-xs text-[#6B6A65]">{t('cvBuilder.needName')}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(340px,440px)_minmax(0,1fr)] gap-5">
        <div className="min-w-0 flex flex-col border border-[#EAEAEA] dark:border-white/10 rounded-2xl bg-white dark:bg-[#151514] lg:h-[calc(100vh-9rem)] min-h-[480px]">
          <div role="tablist" className="flex border-b border-[#EAEAEA] dark:border-white/10">
            {tabs.map((x) => (
              <button
                key={x.id}
                role="tab"
                type="button"
                aria-selected={tab === x.id}
                onClick={() => setTab(x.id)}
                className={`flex-1 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  tab === x.id
                    ? 'border-[#111111] dark:border-[#e8e7e4] text-[#111111] dark:text-[#e8e7e4]'
                    : 'border-transparent text-[#6B6A65] hover:text-[#111111] dark:hover:text-[#e8e7e4]'
                }`}
              >
                {x.label}
              </button>
            ))}
          </div>
          <div className="flex-1 min-h-0">
            {tab === 'content' && (
              <ContentTab doc={doc} onChange={(next: ResumeDocument) => update({ doc: next })} />
            )}
            {tab === 'design' && (
              <DesignTab
                doc={doc}
                lang={lang}
                template={template}
                onChange={(next) => update({ template: next })}
                photo={photo}
                onPhotoChange={(next) => update({ photo: next })}
                persistPhoto={async () => {}}
                onOrderChange={(order) => update({ doc: { ...doc, section_order: order } })}
                header={langPicker}
              />
            )}
          </div>
          <p className="px-5 py-2 text-[11px] text-[#6B6A65] border-t border-[#EAEAEA] dark:border-white/10">{t('cvBuilder.logoutNote')}</p>
        </div>

        <div className="hidden lg:block lg:h-[calc(100vh-9rem)] rounded-2xl overflow-hidden border border-[#EAEAEA] dark:border-white/10">
          {preview}
        </div>
      </div>

      {previewOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col bg-[#F1F1EF] dark:bg-[#1b1b1a]">
          <div className="flex justify-end p-3">
            <button type="button" aria-label={t('cvFix.page.closePreview')} onClick={() => setPreviewOpen(false)}
              className="p-2 rounded-full bg-white dark:bg-[#151514]">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 min-h-0">{preview}</div>
        </div>
      )}
    </div>
    </div>
  );
}
