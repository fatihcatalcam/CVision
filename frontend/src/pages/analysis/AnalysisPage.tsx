import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { loadDraft } from '../../components/cvBuilder/draft';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Zap, FileText,
  Sparkles, Briefcase, ListChecks, ScanSearch, Scale, Compass, ArrowRight, ChevronDown, ChevronUp, Copy, Check, Lock, RefreshCw,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { Card } from '../../components/ui/Card';
import { ReportHero } from '../../components/analysis/ReportHero';
import { ReportTabs } from '../../components/analysis/ReportTabs';
import { fixPoints } from '../../components/analysis/reportHelpers';
import { SkillTags } from '../../components/analysis/SkillTags';
import { SuggestionList } from '../../components/analysis/SuggestionList';
import { RoleMatcher } from '../../components/analysis/RoleMatcher';
import { PDFViewerModal } from '../../components/analysis/PDFViewerModal';
import { AtsXraySection, type LayoutXray } from '../../components/analysis/AtsXraySection';
import { AnalyzingScreen } from '../../components/analysis/AnalyzingScreen';
import { ImagePdfHelp } from '../../components/analysis/ImagePdfHelp';
import { JDInputModal } from '../../components/match/JDInputModal';
import { Collapse } from '../../components/ui/Collapse';
import { MatchResultCard } from '../../components/match/MatchResultCard';
import { CoverLetterModal } from '../../components/match/CoverLetterModal';
import { CvFixOffer } from '../../components/cvFix/CvFixOffer';
import { createCoverLetter, type MatchResponse } from '../../services/matchApi';
import { MATCH_COST, COVER_LETTER_COST, FULL_ANALYSIS_COST } from '../../constants/credits';
import { isOutOfCredits, notifyOutOfCredits } from '../../utils/outOfCredits';
import type { PaidAction } from '../../utils/track';
import { parseRewriteHint } from '../../utils/rewriteHint';
import { localizedPath, type UrlLanguage } from '../../i18n/routes';

// â”€â”€â”€ Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface AISuggestion {
  category: string;
  priority: string;
  message: string | null;
  rewrite_hint: string | null;
  is_locked: boolean;
}

interface AnalysisData {
  id: string;
  cv_id: string;
  scores: {
    overall_score: number;
    ats_score: number;
    keyword_score: number;
    completeness_score: number;
    experience_score: number;
  };
  summary: string | null;
  strengths: string[];
  weaknesses: string[];
  extracted_text: string | null;
  suggestions: any[];
  extracted_skills: any[];
  career_recommendations?: any[];
  ai_summary: string | null;
  is_summary_locked: boolean;
  ai_suggestions: AISuggestion[];
  ai_enhanced: boolean;
  layout_xray?: LayoutXray | null;
}

// â”€â”€â”€ Priority styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

// Mirrors CREDIT_UNLOCK in backend/app/config.py — display only; the server
// decides what is actually charged.
const UNLOCK_COST = 2;

const PRIORITY_META: Record<string, { dot: string; bg: string; text: string; labelKey: string }> = {
  high:   { dot: 'bg-[#9F2F2D]', bg: 'bg-[#9F2F2D]/10', text: 'text-[#9F2F2D]', labelKey: 'analysis.priorityHigh' },
  medium: { dot: 'bg-[#956400]', bg: 'bg-[#956400]/10', text: 'text-[#956400]', labelKey: 'analysis.priorityMedium' },
  low:    { dot: 'bg-[#346538]', bg: 'bg-[#346538]/10', text: 'text-[#346538]', labelKey: 'analysis.priorityLow' },
};

// â”€â”€â”€ AI Suggestion Card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function AISuggestionCard(
  { suggestion, index, onUnlock, unlocking }:
  { suggestion: AISuggestion; index: number; onUnlock: () => void; unlocking: boolean }
) {
  const { t } = useTranslation();
  // Declared before the locked branch returns. React counts hooks per render,
  // and unlocking flips is_locked on a MOUNTED card - so with these below the
  // early return the card went from zero hooks to two mid-life and React tore
  // the tree down ("rendered more hooks than during the previous render"),
  // which is the grey screen that only a reload fixed. Unreachable before the
  // unlock button existed, because the locked card used to navigate away.
  const [expanded, setExpanded] = useState(index === 0);
  const [copied, setCopied] = useState(false);

  if (suggestion.is_locked) {
    return (
      <div className="border border-[#EAEAEA] dark:border-white/[0.07] rounded-xl overflow-hidden relative min-h-[168px]">
        <div className="w-full flex items-start gap-3 p-4 text-left opacity-30 blur-[2px] pointer-events-none select-none">
          <div className="mt-1.5 w-2 h-2 rounded-full bg-[#787774] flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#F1F1EF] dark:bg-white/[0.06] text-[#6B6A65]">{t('match.lockedInsightBadge')}</span>
            </div>
            <p className="text-sm text-[#111111] dark:text-[#e8e7e4]">{t('match.lockedInsightDesc')}</p>
          </div>
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 dark:bg-[#111110]/70 backdrop-blur-sm">
           <div className="p-2 mb-2 bg-[#F1F1EF] dark:bg-white/[0.06] dark:bg-white/[0.08] rounded-full">
             <Lock className="w-5 h-5 text-[#6B6A65] dark:text-[#908d89]" />
           </div>
           <p className="text-xs font-semibold text-[#111111] dark:text-[#e8e7e4] mb-3">{t('analysis.unlockTitle')}</p>
           <button
             onClick={onUnlock}
             disabled={unlocking}
             className="px-4 py-2 bg-[#111111] dark:bg-[#e8e7e4] text-white dark:text-[#111111] text-sm font-medium rounded-[var(--radius-md)] hover:bg-[#2a2a2a] dark:hover:bg-[#f2f1ee] disabled:opacity-60 transition-colors"
           >
             {unlocking ? t('analysis.unlocking') : t('analysis.unlockCta', { cost: UNLOCK_COST })}
           </button>
        </div>
      </div>
    );
  }

  const meta = PRIORITY_META[suggestion.priority] ?? PRIORITY_META.medium;

  const hint = suggestion.rewrite_hint?.trim() ?? '';
  const hasRewrite = hint.length > 5;

  const { before: beforeText, after: afterText } = parseRewriteHint(hint);

  const handleCopy = () => {
    navigator.clipboard.writeText(afterText || hint);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`border rounded-xl overflow-hidden transition-all duration-200 ${expanded ? 'border-[#BDBDBD]' : 'border-[#EAEAEA]'}`}>
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-start gap-3 p-4 text-left hover:bg-[#F7F7F5] dark:bg-white/[0.03] dark:hover:bg-white/[0.04] transition-colors"
      >
        <div className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${meta.dot}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${meta.bg} ${meta.text}`}>
              {t(meta.labelKey)}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6A65] px-2 py-0.5 rounded-full bg-[#F1F1EF] dark:bg-white/[0.06]">
              {suggestion.category}
            </span>
            {hasRewrite && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B6A65] px-2 py-0.5 rounded-full bg-[#F1F1EF] dark:bg-white/[0.06] flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" /> {t('analysis.rewriteAvailable')}
              </span>
            )}
          </div>
          <p className="text-sm text-[#111111] dark:text-[#e8e7e4] leading-snug">{suggestion.message}</p>
        </div>
        {hasRewrite && (expanded
          ? <ChevronUp   className="w-4 h-4 text-[#6B6A65] flex-shrink-0 mt-1" />
          : <ChevronDown className="w-4 h-4 text-[#6B6A65] flex-shrink-0 mt-1" />)}
      </button>

      <Collapse open={expanded && hasRewrite}>
        <div className="border-t border-[#EAEAEA] bg-[#F7F7F5] dark:bg-white/[0.03] p-4 space-y-3">
          {beforeText ? (
            <>
              <div className="p-3 bg-[#9F2F2D]/5 border border-[#9F2F2D]/20 rounded-lg">
                <p className="text-[10px] uppercase font-bold text-[#9F2F2D] mb-1">✗ {t('analysis.beforeCurrent')}</p>
                <p className="text-sm text-[#111111] dark:text-[#e8e7e4] italic">"{beforeText}"</p>
              </div>
              <div className="flex justify-center">
                <ArrowRight className="w-4 h-4 text-[#6B6A65]" />
              </div>
              <div className="p-3 bg-[#346538]/5 border border-[#346538]/20 rounded-lg">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-[10px] uppercase font-bold text-[#346538] flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> {t('analysis.afterRewrite')}
                  </p>
                  <button onClick={handleCopy} className="flex items-center gap-1 text-[10px] text-[#6B6A65] hover:text-[#111111] dark:hover:text-[#e8e7e4] dark:text-[#e8e7e4] transition-colors">
                    {copied ? <Check className="w-3 h-3 text-[#346538]" /> : <Copy className="w-3 h-3" />}
                    {copied ? t('analysis.copied') : t('analysis.copy')}
                  </button>
                </div>
                <p className="text-sm text-[#111111] dark:text-[#e8e7e4]">"{afterText}"</p>
              </div>
            </>
          ) : (
            <div className="p-3 bg-[#F1F1EF] dark:bg-white/[0.06] border border-[#EAEAEA] rounded-lg">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] uppercase font-bold text-[#6B6A65] flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> {t('try.aiTipLabel')}
                </p>
                <button onClick={handleCopy} className="flex items-center gap-1 text-[10px] text-[#6B6A65] hover:text-[#111111] dark:hover:text-[#e8e7e4] dark:text-[#e8e7e4] transition-colors">
                  {copied ? <Check className="w-3 h-3 text-[#346538]" /> : <Copy className="w-3 h-3" />}
                  {copied ? t('analysis.copied') : t('analysis.copy')}
                </button>
              </div>
              <p className="text-sm text-[#111111] dark:text-[#e8e7e4]">{hint}</p>
            </div>
          )}
        </div>
      </Collapse>
    </div>
  );
}

// â”€â”€â”€ Main Page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function AnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const uiLang = (i18n.language ?? '').split('-')[0];
  const guideLang: UrlLanguage | null = uiLang === 'tr' || uiLang === 'en' ? uiLang : null;
  const { refreshUser } = useAuth();
  // Someone who came here from the CV builder still has their draft in this
  // browser; the report is where they decide what to change in it.
  const [hasBuilderDraft] = useState(() => loadDraft() !== null);
  const [data, setData] = useState<AnalysisData | null>(null);
  const [isNewAnalysis, setIsNewAnalysis] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState(() => t('analysis.loadingInit'));
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [imagePdf, setImagePdf] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState<any | null>(null);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ai' | 'classic'>('ai');
  const [showJDModal, setShowJDModal] = useState(false);
  const [matchResult, setMatchResult] = useState<MatchResponse | null>(null);
  const [matchJdId, setMatchJdId] = useState<string | null>(null);
  const [coverLetterContent, setCoverLetterContent] = useState<string | null>(null);
  const [isGeneratingCoverLetter, setIsGeneratingCoverLetter] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);

  // Buying the full report. The server returns the unlocked payload, so the page
  // swaps to it in place rather than refetching - and refreshUser pulls the new
  // balance so the header does not keep showing what the user had a moment ago.
  // Every paid action on this page ends up here when the balance falls short:
  // pull the real balance so the numbers on screen stop lying, and offer the
  // way to more credits in the user's language.
  const handleOutOfCredits = (cost: number, action: PaidAction) => {
    void refreshUser();
    notifyOutOfCredits(cost, action);
  };

  const handleUnlock = async () => {
    if (!id || isUnlocking) return;
    setIsUnlocking(true);
    try {
      const { data: unlocked } = await api.post(`/analysis/${id}/unlock`);
      setData(unlocked);
      await refreshUser();
      toast.success(t('analysis.unlockedToast'));
    } catch (err: any) {
      if (isOutOfCredits(err)) {
        handleOutOfCredits(UNLOCK_COST, 'unlock');
      } else {
        toast.error(
          err.response?.data?.detail || err.response?.data?.message || t('analysis.unlockFailed')
        );
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  // Animated progress bar - only when doing a new analysis
  useEffect(() => {
    if (!isNewAnalysis || data || error) return;
    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev < 30) return prev + 2;
        if (prev < 60) return prev + 1;
        if (prev < 90) return prev + 0.5;
        if (prev < 95) return prev + 0.1;
        return prev;
      });
    }, 200);
    return () => clearInterval(interval);
  }, [isNewAnalysis, data, error]);

  useEffect(() => {
    if (!id || data || error) return;
    let active = true;

    const init = async () => {
      // 1. Try to get results immediately - handles navigating back to an existing analysis
      try {
        const { data: result } = await api.get(`/analysis/${id}/results`);
        if (active) { setData(result); setProgress(100); }
        return;
      } catch (err: any) {
        if (err.response?.status !== 404) {
          // Real error (e.g. 400 bad ID, 403 forbidden)
          if (active) setError(err.response?.data?.detail || t('analysis.errorLoad'));
          return;
        }
        // 404 = analysis not done yet → show loading screen and poll
      }

      // 2. Analysis not ready - show loading screen and poll
      setIsNewAnalysis(true);
      const startTime = Date.now();
      const timeout = 60000;

      const check = async () => {
        if (!active) return;
        if (Date.now() - startTime > timeout) {
          if (active) setError(t('analysis.errorTimeout'));
          return;
        }
        try {
          const { data: status } = await api.get(`/analysis/${id}/status`);
          if (status.status === 'failed_no_text') {
            if (active) setImagePdf(true);
            return;
          }
          if (status.status === 'failed') {
            if (active) setError(status.error_message || t('analysis.errorFailed'));
            return;
          }
          if (status.status === 'completed') {
            setLoadingMsg(t('analysis.loadingFinalizing'));
            setProgress(99);
            try {
              const { data: result } = await api.get(`/analysis/${id}/results`);
              if (active) { setData(result); setProgress(100); }
            } catch {
              if (active) setError(t('analysis.errorResults'));
            }
            return;
          }
          if (status.status === 'pending')    setLoadingMsg(t('analysis.loadingQueue'));
          if (status.status === 'processing') setLoadingMsg(t('try.processingSub'));
          setTimeout(check, 2000);
        } catch (err: any) {
          if (err.response?.status === 404) { if (active) setError(t('analysis.errorNotFound')); }
          else setTimeout(check, 3000);
        }
      };
      check();
    };

    init();
    return () => { active = false; };
  }, [id]);

  // Before the loading screen, which would otherwise keep spinning: this is a
  // finished outcome, not an error message, and it has its own way forward.
  if (imagePdf) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-lg">
          <ImagePdfHelp
            refunded
            onUploadOther={() => navigate('/dashboard?upload=1')}
            secondary={
              <button
                onClick={() => navigate('/dashboard')}
                className="mt-3 w-full h-11 rounded-xl text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-accent)] transition-colors"
              >
                {t('common.backToDashboard')}
              </button>
            }
          />
        </Card>
      </div>
    );
  }

  // Loading screen (only for new analyses being processed)
  if (!data && !error && isNewAnalysis) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <AnalyzingScreen
          progress={progress}
          heading={t('try.processingHeading')}
          message={loadingMsg}
          steps={[
            { label: t('try.step1'), threshold: 20 },
            { label: t('try.step2'), threshold: 45 },
            { label: t('try.step3'), threshold: 70 },
            { label: t('try.step4'), threshold: 90 },
          ]}
          footer={t('try.processingFooter')}
        />
      </div>
    );
  }

  // â”€â”€ Error screen â”€â”€
  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <Card className="text-center max-w-lg">
          <div className="w-16 h-16 mx-auto bg-[#9F2F2D]/10 text-[#9F2F2D] rounded-2xl flex items-center justify-center mb-5">
            <Zap className="w-8 h-8" />
          </div>
          <h2 className="font-sans text-2xl tracking-tight text-[#111111] dark:text-[#e8e7e4] mb-2">{t('analysis.errorTitle')}</h2>
          <p className="text-[#6B6A65] text-sm mb-6 leading-relaxed">{error}</p>
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 px-5 py-2.5 rounded-[var(--radius-md)] bg-[#F1F1EF] dark:bg-white/[0.06] border border-[#EAEAEA] text-[#111111] dark:text-[#e8e7e4] hover:bg-[#EAEAEA] transition-colors text-sm font-medium mx-auto"
          >
            <ArrowLeft className="w-4 h-4" /> {t('common.backToDashboard')}
          </button>
        </Card>
      </div>
    );
  }

  // Guard: data not yet loaded (first render while fetching an existing analysis)
  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#EAEAEA] border-t-[#111111] rounded-full animate-spin" />
      </div>
    );
  }

  const handleGenerateCoverLetter = async () => {
    if (!data?.cv_id || !matchJdId) return;
    setIsGeneratingCoverLetter(true);
    try {
      const letter = await createCoverLetter(data.cv_id, matchJdId);
      setCoverLetterContent(letter.content);
    } catch (err) {
      // This used to be the only branch, so a refusal for credits just stopped
      // the spinner and said nothing at all.
      if (isOutOfCredits(err)) handleOutOfCredits(COVER_LETTER_COST, 'cover_letter');
      else console.error('Cover letter generation failed', err);
    } finally {
      setIsGeneratingCoverLetter(false);
    }
  };

  const modalSnippets = (activeSuggestion?.snippets ?? []).map((s: string) => ({
    text: s,
    priority: activeSuggestion?.priority ?? 'medium',
  }));

  const hasAI = data!.ai_enhanced && data!.ai_suggestions.length > 0;
  // Without AI suggestions the AI list does not exist; open the rule-based one.
  const suggestionsTab = hasAI ? activeTab : 'classic';
  // An X-Ray that failed stores {available: false, reason: 'error'} and draws nothing.
  const xray = data!.layout_xray;
  const showXray = !!xray && (xray.available || xray.reason === 'plain_text');

  return (
    <>
      <div className="w-full max-w-6xl mx-auto px-4 py-8 animate-in delay-150">

        {/* Back, and the uploaded file. Quiet on purpose: the page's one loud
            action is the fix below. */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center text-sm font-medium text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t('common.backToDashboard')}
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsPdfModalOpen(true)}
              className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4] hover:bg-[#F1F1EF] dark:hover:bg-white/[0.06] transition-colors"
            >
              <FileText className="w-4 h-4" />
              {t('analysis.viewOriginalCv')}
            </button>
          </div>
        </div>

        <div className="space-y-5">

          {/* Scores first, large: the thing the person came for. */}
          <ReportHero
            scores={data!.scores}
            aiSummary={data!.ai_summary}
            summaryLocked={data!.is_summary_locked}
            onUnlock={handleUnlock}
            unlocking={isUnlocking}
            unlockCost={UNLOCK_COST}
          />

          {/* The paid fix, built from this report's own problems. */}
          {id && <CvFixOffer cvId={id} onOutOfCredits={handleOutOfCredits} points={fixPoints(data!.ai_suggestions)} />}
          {hasBuilderDraft && (
            <Link to="/cv-olustur" className="inline-block text-sm font-medium underline text-[#1B3A6B] dark:text-[#4a7dd1]">
              {t('cvBuilder.backToBuilder')}
            </Link>
          )}

          {/* Secondary next steps. A match result opens in place below them. */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowJDModal(true)}
                className="px-3.5 py-2 flex items-center gap-2 text-sm font-medium rounded-[var(--radius-md)] border border-[#D6D5D1] dark:border-white/[0.22] text-[#111111] dark:text-[#e8e7e4] hover:bg-[#F7F6F3] dark:hover:bg-white/[0.05] active:scale-[0.98] transition-all"
              >
                <Briefcase className="w-3.5 h-3.5" />
                {matchResult ? t('match.tryAnotherJD') : t('match.openModal')}
                <span className="font-mono font-bold whitespace-nowrap text-[#956400] dark:text-[#c4890a]">
                  {t('credits.costSuffix', { cost: MATCH_COST })}
                </span>
              </button>
              <button
                onClick={() => navigate('/dashboard?upload=1')}
                className="px-3.5 py-2 flex items-center gap-2 text-sm font-medium rounded-[var(--radius-md)] border border-[#D6D5D1] dark:border-white/[0.22] text-[#111111] dark:text-[#e8e7e4] hover:bg-[#F7F6F3] dark:hover:bg-white/[0.05] active:scale-[0.98] transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t('analysis.nextStep.reanalyse')}
                <span className="font-mono font-bold whitespace-nowrap text-[#956400] dark:text-[#c4890a]">
                  {t('credits.costSuffix', { cost: FULL_ANALYSIS_COST })}
                </span>
              </button>
            </div>
            {/* The guide exists in Turkish and English; the other languages
                would land on a page of headings with nothing under them. */}
            {guideLang && (
              <p className="mt-3 text-xs text-[#6B6A65] dark:text-[#908d89]">
                {t('analysis.nextStep.guide')}{' '}
                <a
                  href={localizedPath('/ats-uyumlu-cv-nasil-hazirlanir', guideLang)}
                  className="underline underline-offset-2 hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors"
                >
                  {t('home.nav.atsCvHowTo')}
                </a>
              </p>
            )}
            {matchResult && (
              <div className="mt-4">
                <MatchResultCard
                  match={matchResult}
                  onGenerateCoverLetter={handleGenerateCoverLetter}
                  isGeneratingCoverLetter={isGeneratingCoverLetter}
                />
              </div>
            )}
          </div>

          <ReportTabs tabs={[
            {
              id: 'issues',
              label: t('report.tabs.issues'),
              icon: ListChecks,
              count: data!.ai_suggestions.length + data!.suggestions.length,
              content: (
                <Card>
                  <div className="flex border-b border-[#EAEAEA] dark:border-white/[0.08] mb-6">
                    {hasAI && (
                      <button
                        onClick={() => setActiveTab('ai')}
                        className={[
                          'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px',
                          suggestionsTab === 'ai'
                            ? 'border-[#111111] dark:border-[#e8e7e4] text-[#111111] dark:text-[#e8e7e4]'
                            : 'border-transparent text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4]',
                        ].join(' ')}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {t('analysis.aiSuggestionsTab')}
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F1F1EF] dark:bg-white/[0.06] text-[#6B6A65] font-bold">
                          {data!.ai_suggestions.length}
                        </span>
                      </button>
                    )}
                    <button
                      onClick={() => setActiveTab('classic')}
                      className={[
                        'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px',
                        suggestionsTab === 'classic'
                          ? 'border-[#111111] dark:border-[#e8e7e4] text-[#111111] dark:text-[#e8e7e4]'
                          : 'border-transparent text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4]',
                      ].join(' ')}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {t('analysis.ruleBasedTab')}
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F1F1EF] dark:bg-white/[0.06] text-[#6B6A65] font-bold">
                        {data!.suggestions.length}
                      </span>
                    </button>
                  </div>

                  {suggestionsTab === 'ai' && hasAI && (
                    <div className="space-y-3">
                      {data!.ai_suggestions.map((s, i) => (
                        <AISuggestionCard key={i} suggestion={s} index={i} onUnlock={handleUnlock} unlocking={isUnlocking} />
                      ))}
                    </div>
                  )}

                  {suggestionsTab === 'classic' && (
                    <>
                      <div className="flex justify-between items-center mb-4">
                        <p className="text-sm text-[#6B6A65]">
                          {t('analysis.classicHint')}
                        </p>
                        {activeSuggestion?.snippets?.length > 0 && (
                          <button
                            onClick={() => setIsPdfModalOpen(true)}
                            className="text-xs font-semibold px-3 py-1.5 rounded-[var(--radius-md)] bg-[#F1F1EF] dark:bg-white/[0.06] text-[#111111] dark:text-[#e8e7e4] border border-[#EAEAEA] hover:bg-[#EAEAEA] transition-colors flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            {t('analysis.viewInCv', { count: activeSuggestion.snippets.length })}
                          </button>
                        )}
                      </div>
                      <SuggestionList
                        suggestions={data!.suggestions}
                        activeSuggestionId={activeSuggestion?.id}
                        onSelectSuggestion={(s) => setActiveSuggestion(activeSuggestion?.id === s.id ? null : s)}
                      />
                    </>
                  )}
                </Card>
              ),
            },
            ...(showXray ? [{
              id: 'xray',
              label: t('report.tabs.xray'),
              icon: ScanSearch,
              content: <AtsXraySection xray={xray!} cvId={data!.cv_id} />,
            }] : []),
            ...((data!.strengths.length > 0 || data!.weaknesses.length > 0) ? [{
              id: 'strengths',
              label: t('report.tabs.strengths'),
              icon: Scale,
              content: (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Card noPadding className="overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#EAEAEA] dark:border-white/[0.08] bg-[#F7F7F5] dark:bg-white/[0.03]">
                      <h3 className="font-semibold text-base text-[#111111] dark:text-[#e8e7e4]">{t('analysis.keyStrengths')}</h3>
                    </div>
                    <ul className="p-5 space-y-2.5">
                      {data!.strengths.map((s, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-sm text-[#111111] dark:text-[#e8e7e4]">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#346538] flex-shrink-0" />
                          {s}
                        </li>
                      ))}
                    </ul>
                  </Card>
                  <Card noPadding className="overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#EAEAEA] dark:border-white/[0.08] bg-[#F7F7F5] dark:bg-white/[0.03]">
                      <h3 className="font-semibold text-base text-[#111111] dark:text-[#e8e7e4]">{t('analysis.areasToImprove')}</h3>
                    </div>
                    <ul className="p-5 space-y-2.5">
                      {data!.weaknesses.map((w, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-sm text-[#111111] dark:text-[#e8e7e4]">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#9F2F2D] flex-shrink-0" />
                          {w}
                        </li>
                      ))}
                    </ul>
                  </Card>
                </div>
              ),
            }] : []),
            {
              id: 'career',
              label: t('report.tabs.career'),
              icon: Compass,
              content: (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card noPadding className="overflow-hidden">
                    <div className="p-6 border-b border-[#EAEAEA] dark:border-white/[0.08] bg-[#F7F7F5] dark:bg-white/[0.03]">
                      <h3 className="font-sans text-xl tracking-tight text-[#111111] dark:text-[#e8e7e4]">{t('analysis.careerMatches')}</h3>
                      <p className="text-sm text-[#6B6A65] mt-1">{t('analysis.careerMatchesDesc')}</p>
                    </div>
                    <div className="p-6">
                      <RoleMatcher recommendations={data!.career_recommendations ?? []} />
                    </div>
                  </Card>
                  <Card>
                    <h3 className="font-sans text-xl tracking-tight text-[#111111] dark:text-[#e8e7e4] mb-4">{t('analysis.extractedSkills')}</h3>
                    <SkillTags skills={data!.extracted_skills} />
                  </Card>
                </div>
              ),
            },
          ]} />

        </div>
      </div>

      {/* `isOpen` rather than a `&&`, so closing has a tree left to animate. */}
      <JDInputModal
        isOpen={showJDModal && !!data?.cv_id}
        cvId={data?.cv_id ?? ''}
        onClose={() => setShowJDModal(false)}
        onOutOfCredits={() => handleOutOfCredits(MATCH_COST, 'match')}
        onMatchComplete={(match, jdId) => {
          setMatchResult(match);
          setMatchJdId(jdId);
          setShowJDModal(false);
        }}
      />
      {/* Rendered unconditionally so it can animate out; `content: null` is
          what closes it. A `&&` here would rip the tree out mid-exit. */}
      <CoverLetterModal
        content={coverLetterContent}
        onClose={() => setCoverLetterContent(null)}
      />
      <PDFViewerModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        cvId={data!.cv_id}
        activeSnippets={modalSnippets}
      />
    </>
  );
}
