import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  BookOpen, 
  Calendar, 
  CheckSquare, 
  Settings, 
  ListTodo, 
  GraduationCap, 
  FileText, 
  ClipboardList, 
  X, 
  Dna, 
  HelpCircle, 
  MessageCircle, 
  Search, 
  LineChart 
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../lib/AuthContext';
import { openCommandPalette } from '../CommandPalette';
import { openMathGrapher } from '../math/InteractiveGrapher';

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', to: '/app' },
  { icon: BookOpen, label: 'Notes', to: '/app/notes' },
  { icon: Dna, label: 'Knowledge DNA', to: '/app/genome' },
  { icon: CheckSquare, label: 'Homework', to: '/app/homework' },
  { icon: Calendar, label: 'Planner', to: '/app/planner' },
  { icon: ListTodo, label: 'Routines', to: '/app/routines' },
  { icon: GraduationCap, label: 'AI Tutor', to: '/app/tutor' },
  { icon: FileText, label: 'Workspace', to: '/app/workspace' },
  { icon: ClipboardList, label: 'Exam Hub', to: '/app/exams' },
  { icon: MessageCircle, label: 'Messages', to: '/app/messages' },
];

type SidebarProps = {
  isOpen?: boolean;
  onClose?: () => void;
};

export default function Sidebar({ isOpen = false, onClose }: SidebarProps) {
  const { user } = useAuth();
  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden backdrop-blur-sm" 
          onClick={onClose}
        />
      )}
      <div className={cn(
        "w-64 md:w-60 border-r md:border-r-0 bg-card md:bg-transparent md:glass shadow-sm h-screen md:h-[calc(100vh-24px)] flex flex-col fixed left-0 top-0 md:left-3 md:top-3 md:rounded-[28px] z-50 transition-transform duration-300 ease-in-out overflow-hidden",
        isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}>
        <div className="h-14 flex items-center px-5 border-b border-border/50 md:border-white/10 relative z-10 flex-shrink-0">
          <span className="font-bold text-lg tracking-tight flex items-center space-x-2">
            <img src="/favicon.svg" alt="StudyOS" className="w-6 h-6 rounded-md object-contain shadow-sm border border-white/10" />
            <span>StudyOS</span>
          </span>
          {isOpen && onClose && (
            <button onClick={onClose} className="absolute right-4 md:hidden text-muted-foreground hover:text-foreground">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Quick Command Palette Trigger Button */}
        <div className="px-3.5 pt-2.5 pb-1 relative z-10 flex-shrink-0">
          <button
            onClick={() => {
              openCommandPalette();
              onClose?.();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-muted/40 hover:bg-muted text-xs text-muted-foreground hover:text-foreground border border-border/60 transition-all shadow-sm"
          >
            <div className="flex items-center space-x-2">
              <Search className="w-3.5 h-3.5 text-primary" />
              <span>Search or Jump...</span>
            </div>
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border text-[10px] font-mono">
              {typeof navigator !== 'undefined' && /Mac|iPhone|iPod|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl+K'}
            </kbd>
          </button>
        </div>
        
        <div className="flex-1 py-2.5 px-3 space-y-0.5 overflow-y-auto thin-scrollbar relative z-10">
          <p className="px-2.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">Main Menu</p>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/app'}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  "flex items-center space-x-3 px-2.5 py-2 rounded-lg text-sm font-medium transition-all duration-200",
                  isActive 
                    ? "bg-primary/10 text-primary shadow-[inset_2px_0_0_0_hsl(var(--primary))]" 
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                )
              }
            >
              <item.icon className={cn("w-4 h-4", "transition-colors duration-200")} />
              <span>{item.label}</span>
            </NavLink>
          ))}

          {/* Math Grapher Tool Item */}
          <button
            onClick={() => {
              openMathGrapher();
              onClose?.();
            }}
            className="w-full flex items-center space-x-3 px-2.5 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-all duration-200 text-left"
          >
            <LineChart className="w-4 h-4 text-indigo-400" />
            <span>Math Grapher</span>
            <span className="ml-auto text-[10px] px-1.5 py-0.5 bg-indigo-500/10 text-indigo-400 font-mono rounded">Mafs</span>
          </button>

          <p className="px-2.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mt-4 mb-1.5">Help & Support</p>
          <NavLink
            to="/faq"
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                "flex items-center space-x-3 px-2.5 py-2 rounded-lg text-sm font-medium transition-all duration-200",
                isActive 
                  ? "bg-primary/10 text-primary shadow-[inset_2px_0_0_0_hsl(var(--primary))]" 
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              )
            }
          >
            <MessageCircle className="w-4 h-4" />
            <span>FAQ</span>
          </NavLink>
          <NavLink
            to="/support"
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                "flex items-center space-x-3 px-2.5 py-2 rounded-lg text-sm font-medium transition-all duration-200",
                isActive 
                  ? "bg-primary/10 text-primary shadow-[inset_2px_0_0_0_hsl(var(--primary))]" 
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              )
            }
          >
            <HelpCircle className="w-4 h-4" />
            <span>Support</span>
          </NavLink>
        </div>

        <div className="p-3 border-t border-border/50 md:border-white/10 relative z-10 flex-shrink-0">
          <NavLink 
            to="/app/settings"
            onClick={onClose}
            className={({ isActive }) => cn(
              "flex items-center justify-between px-3 py-2 w-full rounded-md text-sm font-medium transition-colors",
              isActive 
                ? "bg-primary text-primary-foreground" 
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <div className="flex items-center space-x-3">
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </div>
            {user?.class_level && (
              <span className={cn(
                "text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-background/50 text-foreground/80 font-mono"
              )}>
                {user.class_level}
              </span>
            )}
          </NavLink>
        </div>
      </div>
    </>
  );
}
