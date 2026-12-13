import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider } from './lib/AuthContext';
import { ThemeProvider } from './components/ThemeProvider';
import ProtectedRoute from './components/layout/ProtectedRoute';
import { RootSkeletonLoader } from './components/skeletons/PageSkeletons';

// Code-splitting routes & authenticated shell for faster initial web & mobile load
const AppLayout = React.lazy(() => import('./components/layout/AppLayout'));
const Login = React.lazy(() => import('./pages/Login'));
const Onboarding = React.lazy(() => import('./pages/Onboarding'));
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const Notes = React.lazy(() => import('./pages/Notes'));
const Homework = React.lazy(() => import('./pages/Homework'));
const Planner = React.lazy(() => import('./pages/Planner'));
const Tutor = React.lazy(() => import('./pages/Tutor'));
const ExamHub = React.lazy(() => import('./pages/ExamHub'));
const LastMinuteMode = React.lazy(() => import('./pages/LastMinuteMode'));
const Workspace = React.lazy(() => import('./pages/Workspace'));
const Landing = React.lazy(() => import('./pages/Landing'));
const FAQ = React.lazy(() => import('./pages/FAQ'));
const Support = React.lazy(() => import('./pages/Support'));
const Terms = React.lazy(() => import('./pages/Terms'));
const Privacy = React.lazy(() => import('./pages/Privacy'));
const Routines = React.lazy(() => import('./pages/Routines'));
const Genome = React.lazy(() => import('./pages/Genome'));
const Settings = React.lazy(() => import('./pages/Settings'));
const Messages = React.lazy(() => import('./pages/Messages'));
const NotFound = React.lazy(() => import('./pages/NotFound'));

// Ensures page scrolls to top on route change
const ScrollToTop = () => {
  const { pathname } = useLocation();
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

// A simple loading fallback
const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
  </div>
);

function App() {
  return (
    <HelmetProvider>
      <ThemeProvider defaultTheme="system" storageKey="studyos-theme">
        <AuthProvider>
          <BrowserRouter>
            <ScrollToTop />
            <Suspense fallback={<RootSkeletonLoader />}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/onboarding" element={<Onboarding />} />
                
                <Route path="/" element={<Landing />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="/support" element={<Support />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/404" element={<NotFound />} />
                <Route element={<ProtectedRoute />}>
                  <Route path="/app" element={<AppLayout />}>
                    <Route index element={<Dashboard />} />
                    <Route path="notes" element={<Notes />} />
                    <Route path="homework" element={<Homework />} />
                    <Route path="planner" element={<Planner />} />
                    <Route path="tutor" element={<Tutor />} />
                    <Route path="exams" element={<ExamHub />} />
                    <Route path="exams/:examId/last-minute" element={<LastMinuteMode />} />
                    <Route path="routines" element={<Routines />} />
                    <Route path="workspace" element={<Workspace />} />
                    <Route path="messages" element={<Messages />} />
                    <Route path="genome" element={<Genome />} />
                    <Route path="settings" element={<Settings />} />
                  </Route>
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </HelmetProvider>
  );
}

export default App;
