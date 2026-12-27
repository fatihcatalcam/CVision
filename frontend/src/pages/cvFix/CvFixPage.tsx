import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Eye, Loader2, Lock, X } from 'lucide-react';
import { answerCard, getCvFix, setCvFixPhoto, unlockCvFix, type CvFix } from '../../services/cvFixApi';
import { PreviewPane } from '../../components/cvFix/PreviewPane';
import { SuggestionsTab } from '../../components/cvFix/SuggestionsTab';
import type { AnswerResult } from '../../components/cvFix/SuggestionCard';
import { useCvFixState } from '../../components/cvFix/useCvFixState';
import { ContentTab } from '../../components/cvFix/ContentTab';
import { DesignTab } from '../../components/cvFix/DesignTab';
import { useAutosave } from '../../components/cvFix/useAutosave';
import { downloadPdf, fitToOnePage, type Fit } from '../../components/cvFix/downloadPdf';
import { track } from '../../utils/track';
import { isOutOfCredits, notifyOutOfCredits } from '../../utils/outOfCredits';
import { CV_FIX_COST } from '../../constants/credits';
import { useAuth } from '../../context/AuthContext';

/**
 * The paid CV editor: review the AI's cards, edit, pick a template, download.
 * Left: tabs. Right: the live A4 preview. On a phone the preview opens full
 * screen from a button instead of sitting beside the tabs.
 *
 * An account's first fix is a free preview (fix.paid false): a watermark over
 * the paper, two cards open, the others locked, no hand editing and no
 * download. Unlocking pays for it and fills the locked cards in place, so
 * nothing the person did in the preview is lost.
 */

type Tab = 'suggestions' | 'content' | 'design';

function Editor({ fix }: { fix: CvFix }) {
  const { t } = useTranslation();
  const { state, accept, acceptAll, dismiss, undo, replaceCard, editDoc, setTemplate, unlock: openCards, startOver } = useCvFixState(fix);
  const { refreshUser } = useAuth();
  const [paid, setPaid] = useState(fix.paid);
  const [unlocking, setUnlocking] = useState(false);
  const [tab, setTab] = useState<Tab>('suggestions');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [answersLeft, setAnswersLeft] = useState(fix.answers_left);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [{ fit: fitLevel, pages }, setFit] = useState<Fit>({ fit: 0, pages: 1 });
  const [downloading, setDownloading] = useState(false);
  const [photo, setPhoto] = useState<string | null>(fix.photo ?? null);
  const { status: saveStatus } = useAutosave(fix.id, state);

  // The real page count comes from rendering the PDF. A CV that spills onto a
  // second page is tightened, as little as it takes, to stay on one; the
  // preview is drawn at the same level, so it shows what will be downloaded.
  // Debounced: rendering a PDF per keystroke is waste.
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      fitToOnePage(state.doc, state.template, fix.language, photo)
        .then((f) => { if (live) setFit(f); })
        .catch(() => {});
    }, 800);
    return () => { live = false; clearTimeout(timer); };
  }, [state.doc, state.template, fix.language, photo]);

  const download = async () => {
    setDownloading(true);
    try {
      const { pages: n } = await downloadPdf(state.doc, state.template, fix.language, fitLevel, photo);
      setFit((f) => (f.pages === n ? f : { ...f, pages: n }));
      track('cv_fix_download', { template: state.template });
    } finally {
      setDownloading(false);
    }
  };

  const unlock = async () => {
    setUnlocking(true);
    try {
      const full = await unlockCvFix(fix.id);
      openCards(full.cards);
      setPaid(true);
      track('cv_fix_unlock');
      void refreshUser();
    } catch (err) {
      if (isOutOfCredits(err)) notifyOutOfCredits(CV_FIX_COST, 'cv_fix');
    } finally {
      setUnlocking(false);
    }
  };
  const lockedCount = paid ? 0 : state.cards.filter((c) => c.locked && c.status !== 'stale').length;

  const selected = state.cards.find((c) => c.id === selectedId && c.status !== 'stale') ?? null;

  const onAnswer = useCallback(async (id: string, answer: string): Promise<AnswerResult> => {
    try {
      const card = await answerCard(fix.id, id, answer);
      replaceCard(card);
      setAnswersLeft((n) => Math.max(0, n - 1));
      return 'ok';
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      if (status === 409) { setAnswersLeft(0); return 'limit'; }
      if (status === 422) { setAnswersLeft((n) => Math.max(0, n - 1)); return 'rejected'; }
      return 'failed';
    }
  }, [fix.id, replaceCard]);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'suggestions', label: t('cvFix.tabs.suggestions') },
    { id: 'content', label: t('cvFix.tabs.content') },
    { id: 'design', label: t('cvFix.tabs.design') },
  ];

  const preview = (
    <PreviewPane
      doc={state.doc}
      template={state.template}
      lang={fix.language}
      pages={pages}
      fit={fitLevel}
      selectedPath={tab === 'suggestions' ? selected?.target_path ?? null : null}
      flash={state.flash}
      watermark={paid ? undefined : t('cvFix.preview.watermark')}
      photo={photo}
    />
  );

  return (
    <div className="w-full max-w-[1400px] mx-auto px-4 py-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <Link
            to={`/analysis/${fix.cv_id}`}
            className="inline-flex items-center text-sm font-medium text-[#6B6A65] hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />{t('cvFix.page.back')}
          </Link>
          <h1 className="mt-1 text-2xl tracking-tight text-[#111111] dark:text-[#e8e7e4]">{t('cvFix.page.title')}</h1>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className={`hidden sm:inline text-xs ${saveStatus === 'error' ? 'text-[#b45309]' : 'text-[#6B6A65]'}`} role="status">
            {t(`cvFix.save.${saveStatus}`)}
          </span>
          <span
            className={`hidden sm:inline text-xs tabular-nums ${pages > 1 ? 'text-[#b45309]' : 'text-[#6B6A65]'}`}
            title={pages > 1 ? t('cvFix.page.overflow') : undefined}
          >
            {t('cvFix.page.pages', { count: pages })}
          </span>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-[var(--radius-md)] bg-[#F1F1EF] dark:bg-white/[0.06] text-[#111111] dark:text-[#e8e7e4]"
          >
            <Eye className="w-4 h-4" />{t('cvFix.page.preview')}
          </button>
          {paid ? (
            <button
              type="button"
              onClick={download}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-[var(--radius-md)] bg-[#16a34a] text-white hover:bg-[#15803d] disabled:opacity-60 transition-colors"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {downloading ? t('cvFix.page.downloading') : t('cvFix.page.download')}
            </button>
          ) : (
            <button
              type="button"
              onClick={unlock}
              disabled={unlocking}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[var(--radius-md)] bg-[#16a34a] text-white hover:bg-[#15803d] disabled:opacity-60 transition-colors"
            >
              {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {t('cvFix.unlock.cta', { cost: CV_FIX_COST })}
            </button>
          )}
        </div>
      </div>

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
            {tab === 'suggestions' && (
              <SuggestionsTab
                doc={state.doc}
                cards={state.cards}
                selectedId={selected?.id ?? null}
                answersLeft={answersLeft}
                onSelect={(id) => setSelectedId((cur) => (cur === id ? null : id))}
                onAccept={accept}
                onAcceptAll={acceptAll}
                onDismiss={dismiss}
                onUndo={undo}
                onAnswer={onAnswer}
                lockedCount={lockedCount}
                onUnlock={unlock}
                unlocking={unlocking}
                onStartOver={fix.original ? () => startOver(fix.original!) : undefined}
              />
            )}
            {tab === 'content' && (paid ? <ContentTab doc={state.doc} onChange={editDoc} /> : (
              <div className="h-full flex flex-col items-center justify-center gap-3 p-8 text-center">
                <Lock className="w-6 h-6 text-[#16a34a]" aria-hidden />
                <p className="text-sm text-[#111111] dark:text-[#e8e7e4] max-w-xs">{t('cvFix.content.locked')}</p>
                <button
                  type="button"
                  onClick={unlock}
                  disabled={unlocking}
                  className="px-4 py-2 text-sm font-semibold rounded-[var(--radius-md)] bg-[#16a34a] text-white hover:bg-[#15803d] disabled:opacity-60 transition-colors"
                >
                  {t('cvFix.unlock.cta', { cost: CV_FIX_COST })}
                </button>
              </div>
            ))}
            {tab === 'design' && (
              <DesignTab
                doc={state.doc}
                lang={fix.language}
                template={state.template}
                onChange={setTemplate}
                photo={photo}
                onPhotoChange={setPhoto}
                persistPhoto={(p) => setCvFixPhoto(fix.id, p)}
                onOrderChange={(order) => editDoc({ ...state.doc, section_order: order })}
              />
            )}
          </div>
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
  );
}

export function CvFixPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const [fix, setFix] = useState<CvFix | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!id) return;
    let live = true;
    getCvFix(id)
      .then((f) => { if (live) setFix(f); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [id]);

  if (failed) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-[#111111] dark:text-[#e8e7e4]">{t('cvFix.page.loadFailed')}</p>
        <Link to="/dashboard" className="text-sm underline text-[#6B6A65]">{t('common.backToDashboard')}</Link>
      </div>
    );
  }
  if (!fix) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#6B6A65]" aria-label={t('cvFix.page.loading')} />
      </div>
    );
  }
  return <Editor fix={fix} />;
}
