import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Calendar,
  CheckSquare,
  ListTodo,
  GraduationCap,
  FileText,
  ClipboardList,
  Dna,
  MessageCircle,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'motion/react';

const mobileNavItems = [
  { icon: LayoutDashboard, label: 'Dashboard', to: '/app', end: true },
  { icon: BookOpen, label: 'Notes', to: '/app/notes' },
  { icon: Dna, label: 'DNA', to: '/app/genome' },
  { icon: CheckSquare, label: 'Homework', to: '/app/homework' },
  { icon: Calendar, label: 'Planner', to: '/app/planner' },
  { icon: ListTodo, label: 'Routines', to: '/app/routines' },
  { icon: GraduationCap, label: 'Tutor', to: '/app/tutor' },
  { icon: FileText, label: 'Workspace', to: '/app/workspace' },
  { icon: ClipboardList, label: 'Exams', to: '/app/exams' },
  { icon: MessageCircle, label: 'Messages', to: '/app/messages' },
];

const PRIMARY_ROUTES = new Set(['/app', '/app/notes', '/app/planner', '/app/tutor']);
const primaryNavItems = mobileNavItems.filter((item) => PRIMARY_ROUTES.has(item.to));
const moreNavItems = mobileNavItems.filter((item) => !PRIMARY_ROUTES.has(item.to));

function isRouteActive(pathname: string, item: (typeof mobileNavItems)[number]) {
  return item.end ? pathname === item.to : pathname.startsWith(item.to);
}

export default function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isVisibleOnScroll, setIsVisibleOnScroll] = useState(true);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [glassQuality, setGlassQuality] = useState<'standard' | 'high'>(() => {
    if (typeof window === 'undefined') return 'standard';
    return localStorage.getItem('studyos_glass_quality') === 'high' ? 'high' : 'standard';
  });

  const isChromium =
    typeof navigator !== 'undefined' &&
    /Chrome|Chromium|Edg|Android/i.test(navigator.userAgent) &&
    !/Firefox|FxiOS/i.test(navigator.userAgent);
  const useHighQualityLens = glassQuality === 'high' && isChromium;

  const lastScrollY = useRef(0);
  const routeChangedAtRef = useRef(0);

  const isAnyMoreActive = moreNavItems.some((item) => isRouteActive(location.pathname, item));

  // Close the "More" sheet on route change and ensure dock is visible
  useEffect(() => {
    setIsMoreOpen(false);
    setIsVisibleOnScroll(true);
    setIsKeyboardOpen(false);
    routeChangedAtRef.current = Date.now();
    lastScrollY.current = Math.max(0, window.scrollY);
  }, [location.pathname]);

  // Close sheet on Escape key
  useEffect(() => {
    if (!isMoreOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMoreOpen]);

  // Listen for Glass Quality setting changes from Settings page
  useEffect(() => {
    const handleGlassQualityChange = (e: Event) => {
      const detail = (e as CustomEvent<'standard' | 'high'>).detail;
      if (detail === 'high' || detail === 'standard') {
        setGlassQuality(detail);
      } else {
        setGlassQuality(
          localStorage.getItem('studyos_glass_quality') === 'high' ? 'high' : 'standard'
        );
      }
    };
    window.addEventListener('studyos:glass-quality-change', handleGlassQualityChange);
    return () => window.removeEventListener('studyos:glass-quality-change', handleGlassQualityChange);
  }, []);

  // Hide on scroll down, show on scroll up; always show at top
  useEffect(() => {
    const handleScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      if (Date.now() - routeChangedAtRef.current < 600) {
        lastScrollY.current = currentY;
        return;
      }
      if (currentY <= 16) {
        setIsVisibleOnScroll(true);
        lastScrollY.current = currentY;
        return;
      }

      const delta = currentY - lastScrollY.current;
      if (delta > 10) {
        setIsVisibleOnScroll(false);
        lastScrollY.current = currentY;
      } else if (delta < -10) {
        setIsVisibleOnScroll(true);
        lastScrollY.current = currentY;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Hide while software keyboard is open (Capacitor Keyboard plugin + WebView fallback)
  useEffect(() => {
    const capKeyboard = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          Keyboard?: {
            addListener?: (
              eventName: string,
              cb: () => void
            ) => Promise<{ remove: () => void }> | { remove: () => void };
          };
        };
      };
    }).Capacitor?.Plugins?.Keyboard;

    const listenerHandles: Array<{ remove: () => void }> = [];
    let cancelled = false;

    const registerCapListener = async (eventName: string, open: boolean) => {
      if (!capKeyboard?.addListener) return;
      try {
        const handle = await capKeyboard.addListener(eventName, () => {
          setIsKeyboardOpen(open);
        });
        if (cancelled) {
          handle?.remove?.();
        } else if (handle) {
          listenerHandles.push(handle);
        }
      } catch {
        // Ignore if plugin is unavailable in web browser
      }
    };

    void registerCapListener('keyboardWillShow', true);
    void registerCapListener('keyboardDidShow', true);
    void registerCapListener('keyboardWillHide', false);
    void registerCapListener('keyboardDidHide', false);

    // WebView / mobile browser fallback via visualViewport & focus
    const initialHeight = window.innerHeight;
    const handleViewportResize = () => {
      if (!window.visualViewport) return;
      const heightRatio = window.visualViewport.height / initialHeight;
      setIsKeyboardOpen(heightRatio < 0.78);
    };

    const isTextInput = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        el.isContentEditable
      );
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (isTextInput(e.target) && window.innerWidth < 768) {
        setIsKeyboardOpen(true);
      }
    };

    const handleFocusOut = () => {
      window.setTimeout(() => {
        if (!isTextInput(document.activeElement)) {
          setIsKeyboardOpen(false);
        }
      }, 100);
    };

    const hasVisualViewport = typeof window !== 'undefined' && Boolean(window.visualViewport);
    if (hasVisualViewport) {
      window.visualViewport?.addEventListener('resize', handleViewportResize);
    } else {
      document.addEventListener('focusin', handleFocusIn);
      document.addEventListener('focusout', handleFocusOut);
    }

    return () => {
      cancelled = true;
      listenerHandles.forEach((h) => h.remove?.());
      if (hasVisualViewport) {
        window.visualViewport?.removeEventListener('resize', handleViewportResize);
      } else {
        document.removeEventListener('focusin', handleFocusIn);
        document.removeEventListener('focusout', handleFocusOut);
      }
    };
  }, []);

  const isDockVisible = !isKeyboardOpen && (isVisibleOnScroll || isMoreOpen);

  return (
    <>
      {useHighQualityLens && (
        <svg className="sr-only" aria-hidden="true" width="0" height="0">
          <defs>
            <filter id="lens" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.015"
                numOctaves="2"
                seed="2"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="6"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}
      <motion.nav
        aria-label="Mobile navigation"
        initial={false}
        animate={{
          y: isDockVisible && !isMoreOpen ? 0 : 96,
          opacity: isDockVisible && !isMoreOpen ? 1 : 0,
        }}
        transition={
          shouldReduceMotion
            ? { duration: 0.15 }
            : { type: 'spring', stiffness: 400, damping: 28 }
        }
        style={
          useHighQualityLens
            ? {
                backdropFilter: 'blur(8px) saturate(1.85) brightness(1.04) url(#lens)',
                WebkitBackdropFilter: 'blur(8px) saturate(1.85) brightness(1.04) url(#lens)',
              }
            : undefined
        }
        className={cn(
          'fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 md:hidden',
          'h-16 rounded-full glass',
          (!isDockVisible || isMoreOpen) && 'pointer-events-none'
        )}
      >
        <LayoutGroup id="mobile-bottom-nav">
          <div className="relative z-10 grid grid-cols-5 items-center h-full px-1.5 gap-1">
            {primaryNavItems.map((item) => {
              const isActive = isRouteActive(location.pathname, item) && !isMoreOpen;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative flex items-center justify-center h-12 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isActive && (
                    <motion.div
                      layoutId="liquid-drop"
                      style={{ borderRadius: 9999 }}
                      className="absolute inset-0 rounded-full bg-white/25 dark:bg-white/12 ring-1 ring-slate-900/20 dark:ring-white/45 shadow-sm"
                      initial={false}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0.15 }
                          : { type: 'spring', stiffness: 400, damping: 25 }
                      }
                    />
                  )}
                  <motion.div
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                    className={cn(
                      'relative z-10 flex flex-col items-center justify-center gap-0.5 px-2 py-1 transition-colors',
                      isActive ? 'text-foreground' : 'text-muted-foreground'
                    )}
                  >
                    <item.icon className="w-5 h-5 shrink-0" />
                    <span className="text-[10.5px] font-semibold leading-none whitespace-nowrap">
                      {item.label}
                    </span>
                  </motion.div>
                </NavLink>
              );
            })}

            {/* More slot */}
            <button
              type="button"
              onClick={() => setIsMoreOpen((prev) => !prev)}
              aria-expanded={isMoreOpen}
              aria-label="More navigation routes"
              className="relative flex items-center justify-center h-12 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {(isMoreOpen || isAnyMoreActive) && (
                <motion.div
                  layoutId="liquid-drop"
                  style={{ borderRadius: 9999 }}
                  className="absolute inset-0 rounded-full bg-white/25 dark:bg-white/12 ring-1 ring-slate-900/20 dark:ring-white/45 shadow-sm"
                  initial={false}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0.15 }
                      : { type: 'spring', stiffness: 400, damping: 25 }
                  }
                />
              )}
              <motion.div
                whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                className={cn(
                  'relative z-10 flex flex-col items-center justify-center gap-0.5 px-2 py-1 transition-colors',
                  isMoreOpen || isAnyMoreActive ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                <MoreHorizontal className="w-5 h-5 shrink-0" />
                <span className="text-[10.5px] font-semibold leading-none whitespace-nowrap">
                  More
                </span>
              </motion.div>
            </button>
          </div>
        </LayoutGroup>
      </motion.nav>

      {/* Glass Bottom Sheet for "More" routes */}
      <AnimatePresence>
        {isMoreOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsMoreOpen(false)}
              className="fixed inset-0 z-40 bg-black/45 backdrop-blur-sm md:hidden"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="More pages"
              initial={shouldReduceMotion ? { opacity: 0 } : { y: '100%', opacity: 0.6 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { y: '100%', opacity: 0 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.15 }
                  : { type: 'spring', stiffness: 360, damping: 32 }
              }
              className="fixed inset-x-0 bottom-0 z-50 md:hidden glass-strong rounded-t-[32px] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))]"
            >
              <div className="relative z-10">
                {/* Drag handle */}
                <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/20" />

                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-semibold text-foreground">More</span>
                  <button
                    type="button"
                    onClick={() => setIsMoreOpen(false)}
                    aria-label="Close more menu"
                    className="p-1.5 rounded-full text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {moreNavItems.map((item) => {
                    const active = isRouteActive(location.pathname, item);
                    return (
                      <motion.button
                        key={item.to}
                        type="button"
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          setIsMoreOpen(false);
                          navigate(item.to);
                        }}
                        className={cn(
                          'flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-2xl transition-colors',
                          active
                            ? 'bg-white/65 dark:bg-white/15 ring-1 ring-slate-900/20 dark:ring-white/40 text-foreground shadow-sm'
                            : 'bg-white/35 dark:bg-white/5 border border-slate-900/10 dark:border-white/10 hover:bg-white/50 text-foreground/80 hover:text-foreground'
                        )}
                      >
                        <item.icon className="w-5 h-5" />
                        <span className="text-[11px] font-semibold leading-tight">
                          {item.label}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
