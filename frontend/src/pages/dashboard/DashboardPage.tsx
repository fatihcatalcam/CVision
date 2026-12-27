import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBuiltCv } from '../../components/cvBuilder/handoff';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import api from '../../services/api';
import { Shield, Settings, LogOut, Plus } from 'lucide-react';
import { ScoreHeroCard } from '../../components/dashboard/ScoreHeroCard';
import { CareerInsightCard } from '../../components/dashboard/CareerInsightCard';
import { NextStepCard } from '../../components/dashboard/NextStepCard';
import { CvFixNudge, type LatestFix } from '../../components/dashboard/CvFixNudge';
import { CreditCard } from '../../components/dashboard/CreditCard';
import { MobileCreditBar } from '../../components/dashboard/MobileCreditBar';
import { RecentAnalysesList } from '../../components/dashboard/RecentAnalysesList';
import { CVUploader } from '../../components/cv/CVUploader';
import { UploadModal } from '../../components/dashboard/UploadModal';

interface DashboardSummary {
  total_cvs: number;
  total_analyses: number;
  average_score: number | null;
  latest_score: number | null;
  latest_ats_score: number | null;
  latest_keyword_score: number | null;
  latest_completeness_score: number | null;
  latest_analysis_id: number | null;
  latest_cv_id: string | null;
  latest_fix?: LatestFix | null;
  score_delta: number | null;
  latest_role_title: string | null;
  latest_role_match: number | null;
  top_suggestion: string | null;
}

interface HistoryItem {
  cv_id: string;
  original_filename: string;
  target_domain: string | null;
  status: string;
  uploaded_at: string;
  overall_score: number | null;
  ats_score: number | null;
  keyword_score: number | null;
  analysis_id: number | null;
}

function Avatar({ name }: { name: string }) {
  const initials = name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();
  const bgColors = ['bg-[#1B3A6B]', 'bg-[#1F6C9F]', 'bg-[#346538]', 'bg-[#956400]'];
  return (
    <div
      className={`w-9 h-9 rounded-xl ${bgColors[name.charCodeAt(0) % 4]} flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-lg`}
    >
      {initials}
    </div>
  );
}



function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 mb-8">
      <div className="surface h-64 shimmer" />
      <div className="flex flex-col gap-4">
        <div className="surface h-28 shimmer" />
        <div className="surface h-24 shimmer" />
        <div className="surface h-32 shimmer" />
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  // `?upload=1` opens straight into the upload dialog. The analysis page sends
  // people here after an unreadable file with "Upload a different file" - a
  // button that landed on the plain dashboard would make them hunt for it.
  // A PDF from the CV builder arrives ready to upload: in the first-run
  // uploader, or in the dialog opened straight away for everyone else.
  const builtCv = useBuiltCv();
  const [showUploadModal, setShowUploadModal] = useState(() => searchParams.get('upload') === '1');

  // Consume the flag, so a reload or Back does not keep reopening the dialog.
  useEffect(() => {
    if (!searchParams.has('upload')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('upload');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentItems, setRecentItems] = useState<HistoryItem[]>([]);
  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [summaryRes, histRes] = await Promise.all([
          api.get('/dashboard/summary'),
          api.get('/dashboard/history?limit=5&skip=0'),
        ]);
        setSummary(summaryRes.data);
        setRecentItems(histRes.data.items);
        await refreshUser();
      } catch (error) {
        console.error('Dashboard fetch failed', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchAll();
  }, []);

  function getGreeting() {
    const h = new Date().getHours();
    // Late night (22:00–04:59) must not say "Good morning".
    if (h < 5 || h >= 22) return t('dashboard.greeting.night');
    if (h < 12) return t('dashboard.greeting.morning');
    if (h < 17) return t('dashboard.greeting.afternoon');
    return t('dashboard.greeting.evening');
  }

  const hasAnalyses = !!(summary && summary.total_analyses > 0);
  // Someone with analyses has no inline uploader, so the built PDF opens the
  // dialog; a first-run user already sees it in the uploader on the page.
  const builtCvShown = useRef(false);
  useEffect(() => {
    if (!builtCv || builtCvShown.current || isLoading) return;
    builtCvShown.current = true;
    if (hasAnalyses) setShowUploadModal(true);
  }, [builtCv, hasAnalyses, isLoading]);

  return (
    <div className="min-h-screen flex flex-col">
    <div className="w-full max-w-6xl mx-auto px-4 py-8 animate-in flex-1">

      {/* Header */}
      <div className="flex justify-between items-center mb-10">
        <div className="flex items-center gap-3.5">
          <Avatar name={user?.full_name || 'U'} />
          <div>
            <p className="text-xs text-[#6B6A65] dark:text-[#908d89] font-medium">
              {getGreeting()},
            </p>
            <h1 className="font-sans text-2xl tracking-tight text-[#111111] dark:text-[#e8e7e4]">
              {user?.full_name}
            </h1>
          </div>
          {/* A "Pro" badge used to sit here for plan_type === 'premium'. The
              plan stopped deciding anything when credits arrived, so the badge
              announced a status that buys nothing - and its translation key was
              removed with the rest of the subscription copy, leaving the raw
              "dashboard.proBadge" on screen for anyone still flagged premium. */}
        </div>

        <div className="flex items-center gap-2">
          {user?.role === 'admin' && (
            <button
              onClick={() => navigate('/hq-portal')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/[0.08] border border-amber-500/20 text-amber-400 text-xs font-bold hover:bg-amber-500/15 transition-all"
            >
              <Shield className="w-3.5 h-3.5" /> {t('dashboard.admin')}
            </button>
          )}
          <LanguageSwitcher />
          <ThemeToggle />
          <button
            onClick={() => navigate('/settings')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[#6B6A65] hover:text-[#111111] dark:hover:text-[#e8e7e4] bg-white dark:bg-[#1c1c1a] hover:bg-[#F7F6F3] dark:hover:bg-[#272725] border border-[#8A8985] dark:border-white/[0.36] transition-all text-xs font-medium"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('dashboard.settings')}</span>
          </button>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[#6B6A65] hover:text-[#111111] dark:hover:text-[#e8e7e4] bg-white dark:bg-[#1c1c1a] hover:bg-[#F7F6F3] dark:hover:bg-[#272725] border border-[#8A8985] dark:border-white/[0.36] transition-all text-xs font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('dashboard.signOut')}</span>
          </button>
        </div>
      </div>

      {/* The balance, above the fold on phones. The sidebar card that
          carries it on desktop stacks about three cards down once the
          grid collapses to one column. */}
      {!isLoading && (
        <MobileCreditBar credits={user?.credits ?? 0} />
      )}

      {/* Main content */}
      {isLoading ? (
        <DashboardSkeleton />
      ) : !hasAnalyses ? (
        /* Someone with no analyses yet gets the same dashboard as everyone
           else, minus the cards that would have nothing to show. It used to be
           a separate marketing page promising "your first analysis is free" -
           untrue since credits, and it hid the balance and the price at the one
           moment both matter most. Same grid, uploader where the score card
           goes, credits in the sidebar. */
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 mb-8">
          <div className="surface rounded-2xl p-6 border border-[#EAEAEA] dark:border-white/[0.07]">
            <h2 className="font-sans text-xl tracking-tight text-[#111111] dark:text-[#e8e7e4] mb-1">
              {t('dashboard.firstRun.title')}
            </h2>
            <p className="text-sm text-[#6B6A65] dark:text-[#908d89] leading-relaxed mb-6">
              {t('dashboard.firstRun.subtext')}
            </p>
            <CVUploader embedded initialFile={builtCv} onUploadSuccess={(cvId) => navigate(`/analysis/${cvId}`)} />
          </div>
          <div className="flex flex-col gap-4">
            <CreditCard
              credits={user?.credits ?? 0}
            />
          </div>
        </div>
      ) : (
        <>
          {/* 2-column grid */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 mb-8">
            <ScoreHeroCard
              latestScore={summary!.latest_score!}
              latestCvId={summary!.latest_cv_id!}
              latestRoleTitle={summary!.latest_role_title}
              scoreDelta={summary!.score_delta}
              atsScore={summary!.latest_ats_score}
              keywordScore={summary!.latest_keyword_score}
              completenessScore={summary!.latest_completeness_score}
              totalAnalyses={summary!.total_analyses}
              averageScore={summary!.average_score}
              onNewAnalysis={() => setShowUploadModal(true)}
            />
            <div className="flex flex-col gap-4">
              {summary!.latest_role_title && summary!.latest_role_match !== null && (
                <CareerInsightCard
                  roleTitle={summary!.latest_role_title}
                  matchScore={summary!.latest_role_match}
                />
              )}
              {summary!.top_suggestion && (
                <NextStepCard suggestion={summary!.top_suggestion} />
              )}
              {summary!.latest_fix && summary!.latest_cv_id && (
                <CvFixNudge
                  credits={user?.credits ?? 0}
                  freeFixAvailable={!!user?.free_fix_available}
                  latestFix={summary!.latest_fix}
                  latestCvId={summary!.latest_cv_id}
                  onNewUpload={() => setShowUploadModal(true)}
                />
              )}
              <CreditCard
                credits={user?.credits ?? 0}
              />
            </div>
          </div>

          <RecentAnalysesList items={recentItems} />
        </>
      )}

      {/* Upload modal */}
      <UploadModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        onUploadSuccess={(cvId) => navigate(`/analysis/${cvId}`)}
        initialFile={builtCv}
      />

      {/* Mobile FAB */}
      <button
        onClick={() => setShowUploadModal(true)}
        className="sm:hidden fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-[#111111] dark:bg-[#e8e7e4] text-white dark:text-[#111111] flex items-center justify-center shadow-[0_4px_20px_rgba(0,0,0,0.25)] active:scale-95 transition-all"
        aria-label={t('dashboard.newAnalysis')}
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>

    {/* Footer */}
    <footer className="border-t border-[#EAEAEA] dark:border-white/[0.07] bg-white dark:bg-[#1c1c1a] mt-auto">
      <div className="max-w-6xl mx-auto px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
        <span className="text-sm font-bold text-[#111111] dark:text-[#e8e7e4] tracking-tight">
          CVision
        </span>
        <div className="flex items-center gap-5 text-xs text-[#6B6A65] dark:text-[#908d89]">
          <a href="/privacy" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('common.privacy')}</a>
          <a href="/terms" className="hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors">{t('common.terms')}</a>
          <span>{t('common.copyright')}</span>
        </div>
      </div>
    </footer>

    </div>
  );
}
