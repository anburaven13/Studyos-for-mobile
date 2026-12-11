import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  LayoutDashboard,
  BookOpen,
  Bot,
  Target,
  Calendar,
  CheckSquare,
  FolderGit2,
  MessageSquare,
  Dna,
  Settings,
  PlusCircle,
  Sparkles,
  SunMoon,
  LineChart,
  ArrowRight,
  X,
} from 'lucide-react';
import { useTheme } from './ThemeProvider';
import { cn } from '../lib/utils';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

interface CommandPaletteProps {
  onOpenMathGrapher?: () => void;
}

interface DialItem {
  id: string;
  num: string;
  label: string;
  fullTitle: string;
  desc: string;
  icon: React.ComponentType<{ className?: string; size?: number; strokeWidth?: number }>;
  angle: number;
  action: () => void;
  keywords: string[];
}

interface FallbackAction {
  id: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string; size?: number; strokeWidth?: number }>;
  action: () => void;
}

const WHEEL_VIEWBOX = 520;
const WHEEL_CENTER = WHEEL_VIEWBOX / 2;
const INNER_RADIUS = 112;
const OUTER_RADIUS = 232;
const WEDGE_GAP_DEG = 2.4;
const SECTOR_SPAN_DEG = 45;
const ICON_RADIUS = 166;
const BADGE_RADIUS = 212;
const SELECT_OUTWARD_PX = 10;

const LOW_BLUR_GLASS_STYLE: React.CSSProperties = {
  backdropFilter: 'blur(2.5px) saturate(1.8) brightness(1.04)',
  WebkitBackdropFilter: 'blur(2.5px) saturate(1.8) brightness(1.04)',
};

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * Builds an annular sector path from innerRadius to outerRadius centered around `centerDeg`.
 */
function buildWedgePath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  centerDeg: number
): string {
  const halfSpan = SECTOR_SPAN_DEG / 2 - WEDGE_GAP_DEG;
  const startDeg = centerDeg - halfSpan;
  const endDeg = centerDeg + halfSpan;

  const outerStart = polarToCartesian(cx, cy, outerRadius, startDeg);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, endDeg);
  const innerEnd = polarToCartesian(cx, cy, innerRadius, endDeg);
  const innerStart = polarToCartesian(cx, cy, innerRadius, startDeg);

  return [
    `M ${outerStart.x.toFixed(3)} ${outerStart.y.toFixed(3)}`,
    `A ${outerRadius} ${outerRadius} 0 0 1 ${outerEnd.x.toFixed(3)} ${outerEnd.y.toFixed(3)}`,
    `L ${innerEnd.x.toFixed(3)} ${innerEnd.y.toFixed(3)}`,
    `A ${innerRadius} ${innerRadius} 0 0 0 ${innerStart.x.toFixed(3)} ${innerStart.y.toFixed(3)}`,
    'Z',
  ].join(' ');
}

/**
 * Computes GTA-style directional wedge index (0..7) relative to wheel center.
 * Distances inside 20% of wheel width return null (deadzone inside center hub).
 */
function getDirectionalWedgeIndex(
  clientX: number,
  clientY: number,
  rect: DOMRect
): number | null {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);

  if (dist < rect.width * 0.2) {
    return null;
  }

  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const index = Math.floor(((angleDeg + 90 + 22.5 + 360) % 360) / 45) % 8;
  return index;
}

export default function CommandPalette({ onOpenMathGrapher }: CommandPaletteProps) {
  const shouldReduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedWedgeIndex, setSelectedWedgeIndex] = useState<number | null>(null);
  const [fallbackSelectedIndex, setFallbackSelectedIndex] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();

  // 8 Radial Wheel Items clockwise from top (-90 deg)
  const dialItems: DialItem[] = useMemo(
    () => [
      {
        id: 'tutor',
        num: '1',
        label: 'AI Tutor',
        fullTitle: 'AI Tutor 24/7 Chat',
        desc: 'Ask homework, syllabus, and study questions',
        icon: Bot,
        angle: -90,
        action: () => navigate('/app/tutor'),
        keywords: ['tutor', 'ai', 'chat', 'ask', 'question', 'help', 'doubt'],
      },
      {
        id: 'math',
        num: '2',
        label: 'Math Grapher',
        fullTitle: 'Interactive Math & Function Grapher',
        desc: 'Plot 2D mathematical curves with parameter sliders',
        icon: LineChart,
        angle: -45,
        action: () => {
          if (onOpenMathGrapher) {
            onOpenMathGrapher();
          } else {
            window.dispatchEvent(new CustomEvent('studyos:open-math-grapher'));
          }
        },
        keywords: ['math', 'grapher', 'graph', 'plot', 'formula', 'curve', 'sine', 'stem', 'mafs'],
      },
      {
        id: 'notes',
        num: '3',
        label: 'Notes & FSRS',
        fullTitle: 'Notes & Spaced Repetition',
        desc: 'Study notes and smart FSRS flashcard reviews',
        icon: BookOpen,
        angle: 0,
        action: () => navigate('/app/notes'),
        keywords: ['notes', 'flashcards', 'fsrs', 'review', 'deck', 'cards', 'spaced'],
      },
      {
        id: 'routines',
        num: '4',
        label: 'Routines',
        fullTitle: 'Daily Routines & Habits',
        desc: 'Track consistent daily study streaks and routines',
        icon: CheckSquare,
        angle: 45,
        action: () => navigate('/app/routines'),
        keywords: ['routines', 'habits', 'streak', 'daily', 'checklist', 'routine'],
      },
      {
        id: 'exams',
        num: '5',
        label: 'Exam Hub',
        fullTitle: 'Exams & Timetables',
        desc: 'Exam dates, countdowns, and Last-Minute Mode',
        icon: Target,
        angle: 90,
        action: () => navigate('/app/exams'),
        keywords: ['exam', 'exams', 'hub', 'countdown', 'test', 'last-minute', 'schedule'],
      },
      {
        id: 'planner',
        num: '6',
        label: 'Planner',
        fullTitle: 'Weekly Study Planner',
        desc: 'Schedule study blocks and track homework tasks',
        icon: Calendar,
        angle: 135,
        action: () => navigate('/app/planner'),
        keywords: ['planner', 'calendar', 'homework', 'timetable', 'week', 'schedule'],
      },
      {
        id: 'workspace',
        num: '7',
        label: 'Workspace',
        fullTitle: 'PDF Workspace Q&A',
        desc: 'Extract knowledge and chat with PDFs and notes',
        icon: FolderGit2,
        angle: 180,
        action: () => navigate('/app/workspace'),
        keywords: ['workspace', 'pdf', 'document', 'upload', 'textbook', 'syllabus'],
      },
      {
        id: 'genome',
        num: '8',
        label: 'Genome',
        fullTitle: 'Knowledge Genome & Analytics',
        desc: 'Visualize mastery, retention scores, and stats',
        icon: Dna,
        angle: 225,
        action: () => navigate('/app/genome'),
        keywords: ['genome', 'dna', 'stats', 'analytics', 'mastery', 'knowledge', 'progress'],
      },
    ],
    [navigate, onOpenMathGrapher]
  );

  // Quick actions + additional searchable fallback commands
  const extraActions = useMemo(
    () => [
      {
        id: 'theme',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        shortLabel: 'Toggle Dark/Light Theme',
        desc: `Toggle Dark/Light Theme (currently ${theme})`,
        icon: SunMoon,
        action: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
        keywords: ['theme', 'dark', 'light', 'mode', 'color', 'toggle'],
      },
      {
        id: 'settings',
        label: 'Settings',
        shortLabel: 'Settings',
        desc: 'Manage account, username, and security profile',
        icon: Settings,
        action: () => navigate('/app/settings'),
        keywords: ['settings', 'account', 'profile', 'username', 'security', 'password'],
      },
      {
        id: 'messages',
        label: 'Messages',
        shortLabel: 'Messages',
        desc: 'Peer messaging and academic file attachments',
        icon: MessageSquare,
        action: () => navigate('/app/messages'),
        keywords: ['messages', 'chat', 'friends', 'dm', 'peer', 'social'],
      },
      {
        id: 'dashboard',
        label: 'Dashboard Overview',
        shortLabel: 'Dashboard',
        desc: 'Main StudyOS productivity home',
        icon: LayoutDashboard,
        action: () => navigate('/app'),
        keywords: ['dashboard', 'home', 'overview', 'main'],
      },
      {
        id: 'add-exam',
        label: 'Add Exam / Countdown',
        shortLabel: 'Add Exam',
        desc: 'Quickly create a new exam countdown',
        icon: PlusCircle,
        action: () => navigate('/app/exams'),
        keywords: ['add', 'new', 'exam', 'create'],
      },
    ],
    [navigate, setTheme, theme]
  );

  const normalizedQuery = search.trim().toLowerCase();

  const matchingWedgeSet = useMemo(() => {
    const matched = new Set<number>();
    if (!normalizedQuery) return matched;
    dialItems.forEach((item, idx) => {
      if (
        item.fullTitle.toLowerCase().includes(normalizedQuery) ||
        item.label.toLowerCase().includes(normalizedQuery) ||
        item.desc.toLowerCase().includes(normalizedQuery) ||
        item.num === normalizedQuery ||
        item.keywords.some((k) => k.includes(normalizedQuery))
      ) {
        matched.add(idx);
      }
    });
    return matched;
  }, [normalizedQuery, dialItems]);

  const matchingWedgeIndices = useMemo(
    () => Array.from(matchingWedgeSet),
    [matchingWedgeSet]
  );

  // Fallback list runs whenever search matches zero wedges
  const isFallbackMode = normalizedQuery.length > 0 && matchingWedgeIndices.length === 0;

  const fallbackMatches: FallbackAction[] = useMemo(() => {
    if (!isFallbackMode) return [];
    const matchedExtras = extraActions
      .filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.desc.toLowerCase().includes(normalizedQuery) ||
          item.keywords.some((k) => k.includes(normalizedQuery))
      )
      .map((item) => ({
        id: item.id,
        title: item.label,
        desc: item.desc,
        icon: item.icon,
        action: item.action,
      }));
    return matchedExtras;
  }, [isFallbackMode, extraActions, normalizedQuery]);

  // Auto-select first matching wedge while searching; reset when cleared
  useEffect(() => {
    if (!normalizedQuery) {
      setSelectedWedgeIndex(null);
      setFallbackSelectedIndex(0);
      return;
    }
    if (matchingWedgeIndices.length > 0) {
      setSelectedWedgeIndex(matchingWedgeIndices[0]);
    } else {
      setSelectedWedgeIndex(null);
      setFallbackSelectedIndex(0);
    }
  }, [normalizedQuery, matchingWedgeIndices]);

  const closePalette = useCallback(() => {
    setOpen(false);
    setSearch('');
    setSelectedWedgeIndex(null);
    setFallbackSelectedIndex(0);
  }, []);

  const executeAction = useCallback(
    (action: () => void) => {
      closePalette();
      action();
    },
    [closePalette]
  );

  // Precompute wedge SVG paths & label/icon coordinates
  const wedgeGeometries = useMemo(
    () =>
      dialItems.map((item) => {
        const rad = (item.angle * Math.PI) / 180;
        const ux = Math.cos(rad);
        const uy = Math.sin(rad);
        return {
          path: buildWedgePath(WHEEL_CENTER, WHEEL_CENTER, INNER_RADIUS, OUTER_RADIUS, item.angle),
          ux,
          uy,
          ix: WHEEL_CENTER + ICON_RADIUS * ux,
          iy: WHEEL_CENTER + ICON_RADIUS * uy,
          bx: WHEEL_CENTER + BADGE_RADIUS * ux,
          by: WHEEL_CENTER + BADGE_RADIUS * uy,
        };
      }),
    [dialItems]
  );

  // Global keyboard & custom open/close listeners
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          closePalette();
          return;
        }
      }

      const isK = e.key === 'k' || e.key === 'K' || e.code === 'KeyK';
      const isP = e.key === 'p' || e.key === 'P' || e.code === 'KeyP';
      const isModifier = e.metaKey || e.ctrlKey;

      if (isModifier && (isK || isP)) {
        e.preventDefault();
        e.stopPropagation();
        setOpen((prev) => {
          if (!prev) {
            setTimeout(() => inputRef.current?.focus(), 50);
          } else {
            setSearch('');
            setSelectedWedgeIndex(null);
          }
          return !prev;
        });
        return;
      }

      if (!open) return;

      // 1-8 direct jump hotkeys when query is empty
      if (!search.trim()) {
        const digit = parseInt(e.key, 10);
        if (digit >= 1 && digit <= dialItems.length) {
          e.preventDefault();
          const targetItem = dialItems[digit - 1];
          if (targetItem) executeAction(targetItem.action);
          return;
        }
      }

      // Keyboard navigation across fallback list or wheel wedges
      if (isFallbackMode) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (fallbackMatches.length > 0) {
            setFallbackSelectedIndex((prev) => (prev + 1) % fallbackMatches.length);
          }
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (fallbackMatches.length > 0) {
            setFallbackSelectedIndex(
              (prev) => (prev - 1 + fallbackMatches.length) % fallbackMatches.length
            );
          }
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          const match = fallbackMatches[fallbackSelectedIndex];
          if (match) {
            executeAction(match.action);
          } else if (search.trim()) {
            executeAction(() =>
              navigate(`/app/tutor?prompt=${encodeURIComponent(search.trim())}`)
            );
          }
          return;
        }
      } else {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          const pool =
            matchingWedgeIndices.length > 0
              ? matchingWedgeIndices
              : dialItems.map((_, idx) => idx);
          setSelectedWedgeIndex((prev) => {
            if (prev === null) return pool[0];
            const pos = pool.indexOf(prev);
            return pool[(pos + 1) % pool.length];
          });
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          const pool =
            matchingWedgeIndices.length > 0
              ? matchingWedgeIndices
              : dialItems.map((_, idx) => idx);
          setSelectedWedgeIndex((prev) => {
            if (prev === null) return pool[pool.length - 1];
            const pos = pool.indexOf(prev);
            return pool[(pos - 1 + pool.length) % pool.length];
          });
          return;
        }
        if (e.key === 'Enter') {
          if (selectedWedgeIndex !== null && dialItems[selectedWedgeIndex]) {
            e.preventDefault();
            executeAction(dialItems[selectedWedgeIndex].action);
          } else if (matchingWedgeIndices.length > 0) {
            e.preventDefault();
            executeAction(dialItems[matchingWedgeIndices[0]].action);
          }
        }
      }
    };

    const handleCustomOpen = () => {
      setOpen(true);
      setTimeout(() => inputRef.current?.focus(), 50);
    };

    window.addEventListener('keydown', down, { capture: true });
    window.addEventListener('studyos:open-command-palette', handleCustomOpen);
    window.addEventListener('studyos:close-command-palette', closePalette);

    return () => {
      window.removeEventListener('keydown', down, { capture: true });
      window.removeEventListener('studyos:open-command-palette', handleCustomOpen);
      window.removeEventListener('studyos:close-command-palette', closePalette);
    };
  }, [
    open,
    search,
    dialItems,
    isFallbackMode,
    fallbackMatches,
    fallbackSelectedIndex,
    selectedWedgeIndex,
    matchingWedgeIndices,
    closePalette,
    executeAction,
    navigate,
  ]);

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelRef.current || isFallbackMode) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const idx = getDirectionalWedgeIndex(e.clientX, e.clientY, rect);
    setSelectedWedgeIndex(idx);
  };

  const handleWheelPointerLeave = () => {
    if (!normalizedQuery) {
      setSelectedWedgeIndex(null);
    }
  };

  const handleWheelClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!wheelRef.current || isFallbackMode) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const idx = getDirectionalWedgeIndex(e.clientX, e.clientY, rect);
    if (idx === null) return;
    const target = dialItems[idx];
    if (target) {
      executeAction(target.action);
    }
  };

  if (!open) return null;

  const isDarkTheme = theme === 'dark';
  const selectedItem =
    selectedWedgeIndex !== null ? dialItems[selectedWedgeIndex] ?? null : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/50 select-none overflow-y-auto"
      onClick={closePalette}
    >
      {/* Scoped Clear Low-Blur Liquid Glass Tokens (2.5px blur, see-through, specular rim) */}
      <style>{`
        .cmd-liquid-glass {
          background: rgba(255, 255, 255, 0.035);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.5),
            inset 0 0 18px rgba(255, 255, 255, 0.08),
            0 8px 32px rgba(0, 0, 0, 0.2);
        }
        :where(.cmd-liquid-glass):not(.absolute):not(.fixed):not(.sticky) {
          position: relative;
        }
        .dark .cmd-liquid-glass {
          background: rgba(24, 24, 32, 0.07);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.5),
            inset 0 0 18px rgba(255, 255, 255, 0.08),
            0 8px 32px rgba(0, 0, 0, 0.5);
        }
        .cmd-liquid-glass::before {
          content: "";
          position: absolute;
          inset: 0;
          padding: 1px;
          border-radius: inherit;
          background: linear-gradient(
            135deg,
            rgba(255, 255, 255, 0.8) 0%,
            rgba(255, 255, 255, 0.05) 45%,
            rgba(255, 255, 255, 0.42) 100%
          );
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          mask-composite: exclude;
          pointer-events: none;
          z-index: 2;
        }
        .cmd-label-shadow {
          text-shadow: 0 1px 6px rgba(0, 0, 0, 0.35);
        }
      `}</style>

      <motion.div
        initial={shouldReduceMotion ? { opacity: 0 } : { scale: 0.95, opacity: 0 }}
        animate={shouldReduceMotion ? { opacity: 1 } : { scale: 1, opacity: 1 }}
        transition={
          shouldReduceMotion
            ? { duration: 0.14 }
            : { type: 'spring', stiffness: 380, damping: 28 }
        }
        className="relative z-10 flex flex-col items-center justify-center w-full max-w-2xl my-auto gap-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Liquid Glass Search Pill */}
        <div
          style={LOW_BLUR_GLASS_STYLE}
          className="cmd-liquid-glass w-full max-w-md mx-auto flex items-center px-4 py-2.5 rounded-full text-white"
        >
          <Search className="w-4 h-4 text-white/80 mr-3 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Type a command, page, or question…"
            aria-label="Command palette search"
            className="w-full bg-transparent outline-none text-sm placeholder:text-white/65 text-white font-normal cmd-label-shadow relative z-10"
            autoFocus
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="relative z-10 p-1 text-white/75 hover:text-white text-xs transition-colors"
              title="Clear search"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={closePalette}
              className="relative z-10 flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[10px] font-mono text-white/90 hover:text-white transition-all cursor-pointer active:scale-95"
              title="Close (Esc)"
              aria-label="Close command palette"
            >
              <span>ESC</span>
              <X className="w-3 h-3 opacity-80" />
            </button>
          )}
        </div>

        {/* Fallback Glass List (when search query matches 0 wedges) OR Concentric GTA-5 Radial Wheel */}
        <AnimatePresence mode="wait">
          {isFallbackMode ? (
            <motion.div
              key="fallback-list"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.14 }}
              style={LOW_BLUR_GLASS_STYLE}
              className="cmd-liquid-glass w-full max-w-lg rounded-[28px] p-2.5 max-h-[380px] overflow-y-auto text-white"
            >
              {fallbackMatches.length > 0 ? (
                <div className="space-y-1 relative z-10">
                  {fallbackMatches.map((item, idx) => {
                    const Icon = item.icon;
                    const isSelected = idx === fallbackSelectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => executeAction(item.action)}
                        onMouseEnter={() => setFallbackSelectedIndex(idx)}
                        className={cn(
                          'w-full flex items-center px-4 py-3 rounded-xl text-left transition-all cursor-pointer cmd-label-shadow',
                          isSelected
                            ? 'bg-white/20 border border-white/40 text-white shadow-sm'
                            : 'hover:bg-white/10 border border-transparent text-white/85'
                        )}
                      >
                        <div className="p-2 rounded-lg bg-white/10 border border-white/20 mr-3.5 text-white">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-white truncate">{item.title}</p>
                          <p className="text-xs text-white/75 truncate">{item.desc}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-white/80 ml-2" />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-8 text-center px-4 relative z-10 cmd-label-shadow">
                  <p className="text-sm text-white/80 mb-3">
                    No direct matching commands found.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      executeAction(() =>
                        navigate(`/app/tutor?prompt=${encodeURIComponent(search.trim())}`)
                      )
                    }
                    className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-sm font-medium transition-all"
                  >
                    <Sparkles className="w-4 h-4 text-white" />
                    <span>Ask AI Tutor: &ldquo;{search.trim()}&rdquo;</span>
                    <ArrowRight className="w-3.5 h-3.5 text-white/80" />
                  </button>
                </div>
              )}
            </motion.div>
          ) : (
            /* 2. GTA-5 Concentric Radial Weapon Wheel */
            <div
              ref={wheelRef}
              onPointerMove={handleWheelPointerMove}
              onPointerLeave={handleWheelPointerLeave}
              onClick={handleWheelClick}
              style={{
                width: 'min(88vw, 540px, 60vh)',
                height: 'min(88vw, 540px, 60vh)',
                ...LOW_BLUR_GLASS_STYLE,
              }}
              role="menu"
              aria-label="StudyOS Command Wheel"
              className="cmd-liquid-glass relative rounded-full flex items-center justify-center cursor-pointer touch-none"
            >
              {/* Single 520x520 SVG for outer/inner decorative rings + 8 annular wedge sectors */}
              <svg
                viewBox={`0 0 ${WHEEL_VIEWBOX} ${WHEEL_VIEWBOX}`}
                className="relative z-10 w-full h-full overflow-visible select-none"
              >
                {/* Decorative Outer & Inner Thin Rings */}
                <circle
                  cx={WHEEL_CENTER}
                  cy={WHEEL_CENTER}
                  r={250}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.30)"
                  strokeWidth={1}
                />
                <circle
                  cx={WHEEL_CENTER}
                  cy={WHEEL_CENTER}
                  r={100}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.30)"
                  strokeWidth={1}
                />

                {dialItems.map((item, idx) => {
                  const geom = wedgeGeometries[idx];
                  const isSelected = selectedWedgeIndex === idx;
                  const isFilteredOut =
                    normalizedQuery.length > 0 && !matchingWedgeSet.has(idx);
                  const Icon = item.icon;

                  const fillColor = isSelected
                    ? isDarkTheme
                      ? 'rgba(255, 255, 255, 0.13)'
                      : 'rgba(255, 255, 255, 0.26)'
                    : isDarkTheme
                    ? 'rgba(255, 255, 255, 0.012)'
                    : 'rgba(255, 255, 255, 0.04)';

                  const strokeColor = isSelected
                    ? isDarkTheme
                      ? 'rgba(255, 255, 255, 0.72)'
                      : 'rgba(255, 255, 255, 0.95)'
                    : 'rgba(255, 255, 255, 0.28)';

                  const targetX = isSelected ? geom.ux * SELECT_OUTWARD_PX : 0;
                  const targetY = isSelected ? geom.uy * SELECT_OUTWARD_PX : 0;

                  return (
                    <motion.g
                      key={item.id}
                      role="menuitem"
                      aria-label={`${item.num} ${item.label}`}
                      animate={{
                        x: targetX,
                        y: targetY,
                        opacity: isFilteredOut ? 0.28 : 1,
                      }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0.1 }
                          : { type: 'spring', stiffness: 420, damping: 26 }
                      }
                    >
                      <path
                        d={geom.path}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 1.8 : 1.2}
                        strokeLinejoin="round"
                      />

                      {/* Number Badge at r ~ 212 */}
                      <circle
                        cx={geom.bx}
                        cy={geom.by}
                        r={10}
                        fill={
                          isSelected
                            ? 'rgba(255, 255, 255, 0.28)'
                            : 'rgba(255, 255, 255, 0.10)'
                        }
                        stroke={
                          isSelected
                            ? 'rgba(255, 255, 255, 0.85)'
                            : 'rgba(255, 255, 255, 0.35)'
                        }
                        strokeWidth={1}
                      />
                      <text
                        x={geom.bx}
                        y={geom.by}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        style={{ textShadow: '0 1px 6px rgba(0, 0, 0, 0.35)' }}
                      >
                        {item.num}
                      </text>

                      {/* Lucide Icon (~28px) at r ~ 166 + Label under it (13px semibold) */}
                      <g
                        transform={`translate(${geom.ix - 14}, ${geom.iy - 22})`}
                        className="text-white"
                        style={{ filter: 'drop-shadow(0 1px 6px rgba(0, 0, 0, 0.35))' }}
                      >
                        <Icon size={28} strokeWidth={1.8} />
                      </g>
                      <text
                        x={geom.ix}
                        y={geom.iy + 21}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="13"
                        fontWeight="600"
                        style={{ textShadow: '0 1px 6px rgba(0, 0, 0, 0.35)' }}
                      >
                        {item.label}
                      </text>
                    </motion.g>
                  );
                })}
              </svg>

              {/* Center Round Liquid Glass Button (30% of wheel width) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closePalette();
                }}
                style={{
                  width: '30%',
                  height: '30%',
                  ...LOW_BLUR_GLASS_STYLE,
                }}
                aria-label={selectedItem ? `${selectedItem.label} preview — click to exit` : 'Exit Command Wheel'}
                title="Click centre or press ESC to exit"
                className="cmd-liquid-glass absolute z-20 rounded-full flex flex-col items-center justify-center px-3 text-center text-white cursor-pointer transition-transform duration-150 hover:scale-105 active:scale-95"
              >
                {selectedItem ? (
                  <div className="relative z-10 flex flex-col items-center justify-center px-1 cmd-label-shadow">
                    <span className="text-xs sm:text-sm font-semibold leading-tight text-white">
                      {selectedItem.label}
                    </span>
                    <span className="text-[10px] sm:text-[11px] leading-snug text-white/80 mt-1 line-clamp-2">
                      {selectedItem.desc}
                    </span>
                  </div>
                ) : (
                  <div className="relative z-10 flex flex-col items-center justify-center cmd-label-shadow group">
                    <X className="w-6 h-6 sm:w-7 sm:h-7 text-white stroke-[2]" />
                    <span className="text-[10px] font-mono font-semibold tracking-widest text-white/85 mt-0.5 uppercase">
                      ESC
                    </span>
                  </div>
                )}
              </button>
            </div>
          )}
        </AnimatePresence>

        {/* 3. Liquid Glass Hint Pill */}
        <div
          style={LOW_BLUR_GLASS_STYLE}
          className="cmd-liquid-glass px-4 py-1.5 rounded-full text-center text-[11px] sm:text-xs font-medium text-white/90 cmd-label-shadow"
        >
          <span className="relative z-10">
            Press 1-8 to jump · Click centre or ESC to exit · Type to search
          </span>
        </div>

        {/* 4. Quick-Action Glass Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {extraActions.slice(0, 3).map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => executeAction(act.action)}
                style={LOW_BLUR_GLASS_STYLE}
                className="cmd-liquid-glass inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-white/95 hover:text-white cursor-pointer transition-transform active:scale-95 hover:bg-white/10 cmd-label-shadow"
              >
                <Icon className="w-3.5 h-3.5 text-white relative z-10" strokeWidth={1.9} />
                <span className="relative z-10">{act.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}

/**
 * Programmatic helper to open command palette
 */
export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent('studyos:open-command-palette'));
}

/**
 * Programmatic helper to close command palette
 */
export function closeCommandPalette() {
  window.dispatchEvent(new CustomEvent('studyos:close-command-palette'));
}
