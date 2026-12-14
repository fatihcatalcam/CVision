import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LanguageBoundary } from './components/LanguageBoundary';
import { ScrollToTop } from './components/ScrollToTop';
import { OutOfCreditsDialog } from './components/credits/OutOfCreditsDialog';
// HomePage is the landing route ("/") and the LCP page — keep it eager so the
// first paint has no lazy-chunk waterfall. Every other route is code-split so
// heavy, auth-only screens (admin + recharts, analysis + PDF viewer, match)
// never ship in the initial bundle a mobile visitor downloads.
import { HomePage } from './pages/home/HomePage';
import { SALES_TERMS_PATH } from './content/salesTerms';

const LoginPage = lazy(() => import('./pages/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage').then(m => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage').then(m => ({ default: m.VerifyEmailPage })));
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
const AnalysisPage = lazy(() => import('./pages/analysis/AnalysisPage').then(m => ({ default: m.AnalysisPage })));
const AdminPage = lazy(() => import('./pages/admin/AdminPage').then(m => ({ default: m.AdminPage })));
const PricingPage = lazy(() => import('./pages/pricing/PricingPage').then(m => ({ default: m.PricingPage })));
const SuccessPage = lazy(() => import('./pages/payment/SuccessPage').then(m => ({ default: m.SuccessPage })));
const CancelPage = lazy(() => import('./pages/payment/CancelPage').then(m => ({ default: m.CancelPage })));
const CheckoutPage = lazy(() => import('./pages/payment/CheckoutPage').then(m => ({ default: m.CheckoutPage })));
const HistoryPage = lazy(() => import('./pages/history/HistoryPage').then(m => ({ default: m.HistoryPage })));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage').then(m => ({ default: m.SettingsPage })));
const PrivacyPage = lazy(() => import('./pages/legal/PrivacyPage').then(m => ({ default: m.PrivacyPage })));
const SalesTermsPage = lazy(() => import('./pages/legal/SalesTermsPage').then(m => ({ default: m.SalesTermsPage })));
const TermsPage = lazy(() => import('./pages/legal/TermsPage').then(m => ({ default: m.TermsPage })));
const AboutPage = lazy(() => import('./pages/about/AboutPage').then(m => ({ default: m.AboutPage })));
const HowAtsWorksPage = lazy(() => import('./pages/guide/HowAtsWorksPage').then(m => ({ default: m.HowAtsWorksPage })));
const AtsCvHowToPage = lazy(() => import('./pages/guide/AtsCvHowToPage').then(m => ({ default: m.AtsCvHowToPage })));
const CoverLetterExamplesPage = lazy(() => import('./pages/guide/CoverLetterExamplesPage').then(m => ({ default: m.CoverLetterExamplesPage })));
const CvBuilderPage = lazy(() => import('./pages/cvBuilder/CvBuilderPage').then(m => ({ default: m.CvBuilderPage })));
const CvTemplatesPage = lazy(() => import('./pages/cvTemplates/CvTemplatesPage').then(m => ({ default: m.CvTemplatesPage })));
const CvTemplatePage = lazy(() => import('./pages/cvTemplates/CvTemplatePage').then(m => ({ default: m.CvTemplatePage })));
const MatchPage = lazy(() => import('./pages/match/MatchPage').then(m => ({ default: m.MatchPage })));
const CvFixPage = lazy(() => import('./pages/cvFix/CvFixPage').then(m => ({ default: m.CvFixPage })));
const TryPage = lazy(() => import('./pages/try/TryPage').then(m => ({ default: m.TryPage })));

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[#EAEAEA] border-t-[#111111] rounded-full animate-spin" />
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
      <BrowserRouter>
        {/* Nothing resets the window offset inside a SPA, so every route change
            used to open the next page wherever the last one was scrolled to. */}
        <ScrollToTop />
        {/* Mounted once: any refused paid action anywhere raises this. */}
        <OutOfCreditsDialog />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/analysis/:id" element={<AnalysisPage />} />
              <Route path="/hq-portal" element={<AdminPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/payment/checkout/:oid" element={<CheckoutPage />} />
              <Route path="/payment/success" element={<SuccessPage />} />
              <Route path="/payment/cancel" element={<CancelPage />} />
              <Route path="/match" element={<MatchPage />} />
              <Route path="/cv-fix/:id" element={<CvFixPage />} />
            </Route>

            <Route path="/" element={<HomePage />} />
            {/* Public on purpose. It used to sit inside ProtectedRoute, so
                nobody could find out what CVision costs without first creating
                an account - and robots.txt had to Disallow it, which put the
                prices out of search too. PricingPage handles the logged-out
                case: no balance line, and Buy sends them to signup. */}
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/how-ats-works" element={<HowAtsWorksPage />} />
            {/* Turkish slug in the Turkish tree, English slug under /en - the
                slug is the strongest on-page signal a URL carries. See
                i18n/routes.ts. */}
            <Route path="/ats-uyumlu-cv-nasil-hazirlanir" element={<AtsCvHowToPage />} />
            {/* Turkish only, so it has no /en twin. See TURKISH_ONLY_PATHS. */}
            <Route path="/on-yazi-ornekleri" element={<CoverLetterExamplesPage />} />
            <Route path="/cv-olustur" element={<CvBuilderPage />} />
            <Route path="/cv-sablonlari" element={<CvTemplatesPage />} />
            <Route path="/cv-sablonlari/:slug" element={<CvTemplatePage />} />
            <Route path="/try" element={<TryPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path={SALES_TERMS_PATH} element={<SalesTermsPage />} />

            {/* The English tree. Same components, same order, one prefix.
                Turkish keeps the bare paths because it is ~80% of traffic and
                holds the rankings; moving it under /tr would ask Google to
                re-learn every URL for nothing. See i18n/routes.ts.
                Only the public pages are localized - the app behind login has
                no SEO stake and no reason to double its URLs. */}
            <Route path="/en" element={<LanguageBoundary lang="en" />}>
              <Route index element={<HomePage />} />
              <Route path="try" element={<TryPage />} />
              <Route path="how-ats-works" element={<HowAtsWorksPage />} />
              <Route path="how-to-write-an-ats-friendly-cv" element={<AtsCvHowToPage />} />
              <Route path="pricing" element={<PricingPage />} />
              <Route path="about" element={<AboutPage />} />
              <Route path="privacy" element={<PrivacyPage />} />
              <Route path="terms" element={<TermsPage />} />
            </Route>
            {/* A real 404 rather than a redirect into a protected route.
                See NotFoundPage: the old catch-all sent a logged-out visitor
                with a stale link to /dashboard and from there to /login, with
                nothing explaining why. */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
