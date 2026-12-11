import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingScreen } from './components/LoadingScreen';
import { ThemeProvider } from './context/ThemeProvider';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { DownloadGateProvider } from './context/DownloadGateContext';
import { PlatformDataProvider } from './context/PlatformDataContext';
import { ExamProvider } from './context/ExamContext';
import { Prepskm2Provider } from './context/Prepskm2Context';
import { QuestionBankImportProvider } from './context/QuestionBankImportContext';
import { MoreVaultProvider } from './context/MoreVaultContext';
import { DownloadGateModal } from './components/monetization/DownloadGateModal';
import { CommandPalette } from './components/CommandPalette';
import { ZenStudyOverlay } from './components/ZenStudyOverlay';
import { LiveTeacherModal } from './components/live-teacher/LiveTeacherModal';
import { ThemeStudioModal } from './components/theme/ThemeStudioModal';
import { ScrollToTop } from './components/ScrollToTop';
import { OfflineSyncBanner } from './components/OfflineSyncBanner';
import { BackgroundZipImportBanner } from './components/admin/BackgroundZipImportBanner';
import { FloatingPrepsBot } from './components/FloatingPrepsBot';

const HomePage = lazy(() => import('./pages/HomePage'));
const WorkspacePage = lazy(() => import('./pages/WorkspacePage'));
const LearnHub = lazy(() => import('./pages/LearnHub'));
const Community = lazy(() => import('./pages/Community'));
const Pricing = lazy(() => import('./pages/Pricing'));
const ArenaPage = lazy(() => import('./pages/ArenaPage'));
const MaterialsPage = lazy(() => import('./pages/MaterialsPage'));
const MorePage = lazy(() => import('./pages/MorePage'));
const MaterialDetailPage = lazy(() => import('./pages/MaterialDetailPage'));
const LecturesPage = lazy(() => import('./pages/LecturesPage'));
const CbtMocksPage = lazy(() => import('./pages/CbtMocksPage'));
const CustomMockBuilderPage = lazy(() => import('./pages/CustomMockBuilderPage'));
const CbtMockDetailPage = lazy(() => import('./pages/CbtMockDetailPage'));
const DppPage = lazy(() => import('./pages/DppPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const MistakeNotebookPage = lazy(() => import('./pages/MistakeNotebookPage'));
const PrepsAiPage = lazy(() => import('./pages/PrepsAiPage'));
const MentorsPage = lazy(() => import('./pages/MentorsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const TukkaLabPage = lazy(() => import('./pages/TukkaLabPage'));
const SocialSquadsPage = lazy(() => import('./pages/SocialSquadsPage'));
const ContributePage = lazy(() => import('./pages/ContributePage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const PdfCropperPage = lazy(() => import('./pages/PdfCropperPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function RouteProgressBar() {
  const location = useLocation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(true);
    const id = window.setTimeout(() => setVisible(false), 320);
    return () => window.clearTimeout(id);
  }, [location.pathname, location.search]);

  if (!visible) return null;
  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2.5px] z-[9999] pointer-events-none overflow-hidden"
      style={{ backgroundColor: 'transparent' }}
    >
      <div
        className="h-full w-2/3 animate-pulse"
        style={{ backgroundColor: 'var(--accent-primary, #00D4FF)' }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <ThemeProvider>
            <MoreVaultProvider>
              <QuestionBankImportProvider>
                <DownloadGateProvider>
                  <PlatformDataProvider>
                    <ExamProvider>
                      <Prepskm2Provider>
                        <BrowserRouter>
                      <RouteProgressBar />
                      <ScrollToTop />
                      <Suspense
                        fallback={<LoadingScreen fullScreen message="Loading PREPSKM workspace..." />}
                      >
                        <Routes>
                          <Route path="/" element={<HomePage />} />
                          <Route path="/workspace" element={<WorkspacePage />} />
                          <Route path="/planner" element={<Navigate to="/workspace" replace />} />
                          <Route path="/learn" element={<LearnHub />} />
                          <Route path="/community" element={<Community />} />
                          <Route path="/pricing" element={<Pricing />} />
                          <Route path="/arena" element={<ArenaPage />} />
                          <Route path="/materials" element={<MaterialsPage />} />
                          <Route path="/more" element={<MorePage />} />
                          <Route
                            path="/materials/:classSlug/:subjectSlug/:chapterSlug"
                            element={<MaterialDetailPage />}
                          />
                          <Route path="/materials/:slug" element={<MaterialDetailPage />} />
                          <Route path="/pyqs/:slug" element={<MaterialDetailPage />} />
                          <Route path="/lectures" element={<LecturesPage />} />
                          <Route path="/cbt-mocks" element={<CbtMocksPage />} />
                          <Route path="/cbt-mocks/builder" element={<CustomMockBuilderPage />} />
                          <Route path="/tests" element={<Navigate to="/cbt-mocks" replace />} />
                          <Route path="/cbt-mocks/:examSlug/:testSlug" element={<CbtMockDetailPage />} />
                          <Route path="/cbt-mocks/:slug" element={<CbtMockDetailPage />} />
                          <Route path="/dpp" element={<DppPage />} />
                          <Route path="/dpp/:classSlug/:chapterSlug" element={<CbtMockDetailPage />} />
                          <Route path="/analytics" element={<AnalyticsPage />} />
                          <Route path="/analysis" element={<Navigate to="/analytics" replace />} />
                          <Route path="/mistakes" element={<MistakeNotebookPage />} />
                          <Route path="/mistake-notebook" element={<Navigate to="/mistakes" replace />} />
                          <Route path="/preps-ai" element={<PrepsAiPage />} />
                          <Route path="/mentors" element={<MentorsPage />} />
                          <Route path="/profile" element={<ProfilePage />} />
                          <Route path="/settings" element={<Navigate to="/profile?tab=settings" replace />} />
                          <Route path="/about" element={<AboutPage />} />
                          <Route path="/tukka-lab" element={<TukkaLabPage />} />
                          <Route path="/social" element={<SocialSquadsPage />} />
                          <Route path="/contribute" element={<ContributePage />} />
                          <Route path="/admin" element={<AdminPage />} />
                          <Route path="/admin/pdf-cropper" element={<PdfCropperPage />} />
                          <Route path="/tools/pdf-cropper" element={<PdfCropperPage />} />
                          <Route path="*" element={<NotFoundPage />} />
                        </Routes>
                      </Suspense>
                      <DownloadGateModal />
                      <CommandPalette />
                      <ZenStudyOverlay />
                      <LiveTeacherModal />
                      <ThemeStudioModal />
                      <OfflineSyncBanner />
                      <BackgroundZipImportBanner />
                      <FloatingPrepsBot />
                    </BrowserRouter>
                    </Prepskm2Provider>
                  </ExamProvider>
                </PlatformDataProvider>
              </DownloadGateProvider>
            </QuestionBankImportProvider>
          </MoreVaultProvider>
        </ThemeProvider>
      </AuthProvider>
    </LanguageProvider>
  </ErrorBoundary>
  );
}
