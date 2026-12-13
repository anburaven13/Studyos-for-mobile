import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import StudyTimer from './StudyTimer';
import { useHotkeys } from 'react-hotkeys-hook';
import { motion, useReducedMotion } from 'motion/react';
import { Menu } from 'lucide-react';
import { cn } from '../../lib/utils';
import UsernamePromptModal from './UsernamePromptModal';
import { RouteSkeletonLoader } from '../skeletons/PageSkeletons';

const CommandPalette = React.lazy(() => import('../CommandPalette'));
const InteractiveGrapher = React.lazy(() => import('../math/InteractiveGrapher'));

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMathGrapherOpen, setIsMathGrapherOpen] = useState(false);
  const [mathEquation, setMathEquation] = useState<string | undefined>();

  useHotkeys('ctrl+n, meta+n', (e) => {
    e.preventDefault();
    navigate('/app/notes');
  });

  useHotkeys('ctrl+k, meta+k', (e) => {
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('studyos:open-command-palette'));
  }, { enableOnFormTags: true, preventDefault: true });

  useHotkeys('ctrl+p, meta+p', (e) => {
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('studyos:open-command-palette'));
  }, { enableOnFormTags: true, preventDefault: true });

  useEffect(() => {
    const handleOpenMath = (e: any) => {
      setMathEquation(e.detail?.initialEquation);
      setIsMathGrapherOpen(true);
    };
    window.addEventListener('studyos:open-math-grapher', handleOpenMath);
    return () => window.removeEventListener('studyos:open-math-grapher', handleOpenMath);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row relative selection:bg-primary/30 overflow-x-clip">
      {/* Lightweight Ambient Lights (pure radial gradients — avoids heavy mobile GPU blur repaints) */}
      <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808008_1px,transparent_1px),linear-gradient(to_bottom,#80808008_1px,transparent_1px)] bg-[size:24px_24px]"></div>
        <div
          className="absolute -top-24 -left-24 w-[460px] h-[460px] rounded-full opacity-55 dark:opacity-35"
          style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.45) 0%, transparent 70%)' }}
        />
        <div
          className="hidden md:block absolute top-1/3 -left-32 w-[420px] h-[520px] rounded-full opacity-45 dark:opacity-25"
          style={{ background: 'radial-gradient(circle, rgba(168,85,247,0.4) 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-36 left-1/4 w-[520px] h-[520px] rounded-full opacity-45 dark:opacity-25"
          style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.4) 0%, transparent 70%)' }}
        />
      </div>

      <Sidebar isOpen={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
      
      <main
        className={cn(
          "flex-1 min-w-0 md:ml-[264px] min-h-screen flex flex-col relative z-0",
          !location.pathname.startsWith('/app/notes') &&
            !location.pathname.startsWith('/app/messages') &&
            "pb-28 md:pb-0"
        )}
      >
        {/* Mobile / Split Screen Floating Glass Header */}
        <div className="md:hidden sticky top-[calc(8px+env(safe-area-inset-top))] mx-3 mt-[calc(8px+env(safe-area-inset-top))] h-14 rounded-full glass flex items-center px-4 justify-between z-30 [will-change:transform]">
          <button 
            onClick={() => setIsMobileMenuOpen(true)} 
            className="relative z-10 p-2 -ml-2 text-muted-foreground hover:text-foreground transition-colors"
            title="Open Menu"
          >
            <Menu className="w-6 h-6" />
          </button>
          <span className="relative z-10 font-bold tracking-tight flex items-center space-x-2">
            <img src="/favicon.svg" alt="StudyOS" className="w-6 h-6 rounded-md object-contain shadow-sm border border-white/10" />
            <span>StudyOS</span>
          </span>
          <button onClick={() => navigate('/app/settings')} className="relative z-10 p-2 -mr-2 text-muted-foreground hover:text-foreground transition-colors" title="Settings">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-settings"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
        </div>
        
        <motion.div
          key={location.pathname}
          initial={shouldReduceMotion ? false : { opacity: 0.85, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            shouldReduceMotion
              ? { duration: 0.1 }
              : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
          }
          className="flex-1 flex flex-col w-full h-full min-h-0"
        >
          <React.Suspense fallback={<RouteSkeletonLoader />}>
            <Outlet />
          </React.Suspense>
        </motion.div>
      </main>
      <BottomNav />
      <StudyTimer />
      <UsernamePromptModal />
      <React.Suspense fallback={null}>
        <CommandPalette onOpenMathGrapher={() => setIsMathGrapherOpen(true)} />
      </React.Suspense>
      {isMathGrapherOpen && (
        <React.Suspense fallback={null}>
          <InteractiveGrapher
            isOpen={isMathGrapherOpen}
            onClose={() => setIsMathGrapherOpen(false)}
            initialEquation={mathEquation}
          />
        </React.Suspense>
      )}
    </div>
  );
}
