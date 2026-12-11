import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Database,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavSection } from '../types/models';
import { BANK_LIMIT } from '../data/bankLoader';
import { isSolvedStatus } from '../utils/metrics';
import { computeActiveSeconds, formatTimerClock, toLocalDateKey } from '../utils/time';
import { Button, Progress, cn } from './ui';

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'problems', label: 'Problem Bank', icon: BookOpen },
  { id: 'topics', label: 'Topics & Patterns', icon: Layers },
  { id: 'practice', label: 'Practice', icon: Timer },
  { id: 'revision', label: 'Revision', icon: RotateCcw },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'backup', label: 'Update Progress', icon: Database },
];

const SIDEBAR_STORAGE_KEY = 'godsa_sidebar_collapsed';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeNav,
    setActiveNav,
    problems,
    progress,
    revisions,
    preferences,
    updatePreferences,
    activeSession,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  // Persist theme in localStorage for instant pre-paint script in index.html
  useEffect(() => {
    try {
      localStorage.setItem('godsa_theme', preferences.theme);
    } catch {
      // ignore storage errors
    }
  }, [preferences.theme]);

  const solvedCount = problems.filter((p) => isSolvedStatus(progress[p.id]?.status)).length;
  const todayStr = toLocalDateKey();
  const dueRevs = revisions.filter(
    (r) => !r.completedAt && r.result === 'pending' && r.dueAt <= todayStr
  ).length;

  const activeProblemTitle = activeSession
    ? problems.find((p) => p.id === activeSession.problemId)?.title ?? 'Active Session'
    : null;
  const activeSeconds = activeSession
    ? computeActiveSeconds(
        activeSession.segments,
        activeSession.status === 'running' ? nowMs : Date.now()
      )
    : 0;

  const handleNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileOpen(false);
  };

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav
      aria-label="Primary navigation"
      className={cn(
        'flex-1 py-3 space-y-0.5',
        isCollapsed ? 'px-2 overflow-visible' : 'px-2.5 overflow-y-auto'
      )}
    >
      {!isCollapsed && (
        <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
          Workspace
        </div>
      )}
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeNav === item.id;
        const revBadgeText =
          item.id === 'revision' && dueRevs > 0 ? ` (${dueRevs} due)` : '';
        const tooltipText = `${item.label}${revBadgeText}`;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNav(item.id)}
            aria-current={active ? 'page' : undefined}
            aria-label={isCollapsed ? tooltipText : undefined}
            title={isCollapsed ? tooltipText : undefined}
            className={cn(
              'group relative w-full flex items-center text-[13px] font-medium rounded-md transition-colors duration-100',
              isCollapsed ? 'justify-center h-9 px-0' : 'justify-between px-2.5 py-1.5',
              active
                ? 'bg-active text-fg font-semibold shadow-xs ring-1 ring-line'
                : 'text-fg-muted hover:bg-hover hover:text-fg'
            )}
          >
            {active ? (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-accent"
                aria-hidden="true"
              />
            ) : null}

            {isCollapsed ? (
              <>
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    active ? 'text-accent' : 'text-fg-subtle group-hover:text-fg'
                  )}
                />
                {item.id === 'revision' && dueRevs > 0 && (
                  <span
                    className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-warning"
                    aria-hidden="true"
                  />
                )}
                {item.id === 'practice' && activeSession && (
                  <span
                    className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                )}
                {/* Descriptive tooltip on hover / keyboard focus */}
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full ml-2.5 z-50 whitespace-nowrap rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg shadow-pop opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {tooltipText}
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      active ? 'text-accent' : 'text-fg-subtle group-hover:text-fg-muted'
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'revision' && dueRevs > 0 ? (
                  <span
                    className={cn(
                      'ml-1.5 px-1.5 py-0.5 rounded-sm text-[10px] font-mono font-medium leading-none tnum',
                      active
                        ? 'bg-warning-soft text-warning border border-warning-line'
                        : 'bg-surface-3 text-fg-muted'
                    )}
                  >
                    {dueRevs}
                  </span>
                ) : null}
                {item.id === 'practice' && activeSession ? (
                  <span
                    className="ml-1.5 h-1.5 w-1.5 rounded-full bg-accent"
                    title="Active timer session"
                  />
                ) : null}
              </>
            )}
          </button>
        );
      })}
    </nav>
  );

  const renderBrandHeader = (isCollapsed: boolean) =>
    isCollapsed ? (
      <div className="px-2 py-2.5 border-b border-line flex flex-col items-center gap-2">
        <div className="h-7 flex items-center justify-center" title="GoDSA">
          <img
            src="/brand/mark-light@96.png"
            alt="GoDSA"
            className="gd-brand-light h-5 w-auto object-contain"
          />
          <img
            src="/brand/mark-dark@96.png"
            alt="GoDSA"
            className="gd-brand-dark h-5 w-auto object-contain"
          />
        </div>
        <Button
          variant="ghost"
          size="xs"
          iconOnly
          icon={PanelLeftOpen}
          onClick={toggleCollapsed}
          aria-expanded={false}
          aria-label="Expand sidebar"
          title="Expand sidebar"
        />
      </div>
    ) : (
      <div className="px-3.5 py-3 border-b border-line">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center min-w-0">
            <img
              src="/brand/wordmark-light@96.png"
              alt="GoDSA"
              className="gd-brand-light h-5.5 w-auto object-contain"
            />
            <img
              src="/brand/wordmark-dark@96.png"
              alt="GoDSA"
              className="gd-brand-dark h-5.5 w-auto object-contain"
            />
          </div>
          <Button
            variant="ghost"
            size="xs"
            iconOnly
            icon={PanelLeftClose}
            onClick={toggleCollapsed}
            aria-expanded={true}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          />
        </div>
        <p className="mt-1.5 text-[11px] text-fg-subtle leading-tight">
          Solve with purpose. Prepare for placements.
        </p>
      </div>
    );

  const renderProgressFooter = (isCollapsed: boolean) =>
    isCollapsed ? (
      <div
        className="px-2 py-3 border-t border-line bg-surface-2/50 flex flex-col items-center gap-1.5"
        title={`Placement Bank: ${solvedCount} / ${BANK_LIMIT} solved`}
      >
        <span className="font-mono text-[11px] font-semibold text-fg tnum">
          {solvedCount}
        </span>
        <Progress
          value={solvedCount}
          max={BANK_LIMIT}
          tone="accent"
          size="xs"
          label="Placement bank progress"
          className="w-8"
        />
      </div>
    ) : (
      <div className="p-3.5 border-t border-line bg-surface-2/50">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-medium text-fg-muted">Placement Bank</span>
          <span className="font-mono font-semibold text-fg tnum">
            {solvedCount} <span className="text-fg-subtle font-normal">/ {BANK_LIMIT}</span>
          </span>
        </div>
        <Progress
          value={solvedCount}
          max={BANK_LIMIT}
          tone="accent"
          size="sm"
          label="Placement bank progress"
        />
      </div>
    );

  return (
    <div className="min-h-screen flex bg-canvas text-fg">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex md:flex-col md:fixed md:inset-y-0 border-r border-line bg-sidebar z-30 transition-[width] duration-200 ease-out',
          collapsed ? 'md:w-16' : 'md:w-56'
        )}
      >
        {renderBrandHeader(collapsed)}
        {renderNavLinks(collapsed)}
        {renderProgressFooter(collapsed)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="gd-fade-in fixed inset-0 bg-[#0a0f1c]/40 dark:bg-black/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="gd-slide-in relative w-64 max-w-[80vw] bg-sidebar h-full flex flex-col border-r border-line z-10 shadow-pop">
            <div className="flex items-center justify-between px-4 py-3 border-b border-line">
              <div className="flex items-center">
                <img
                  src="/brand/wordmark-light@96.png"
                  alt="GoDSA"
                  className="gd-brand-light h-5 w-auto object-contain"
                />
                <img
                  src="/brand/wordmark-dark@96.png"
                  alt="GoDSA"
                  className="gd-brand-dark h-5 w-auto object-contain"
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon={X}
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
              />
            </div>
            {renderNavLinks(false)}
            {renderProgressFooter(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={cn(
          'flex-1 flex flex-col min-w-0 transition-[padding-left] duration-200 ease-out',
          collapsed ? 'md:pl-16' : 'md:pl-56'
        )}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-12 border-b border-line bg-surface/95 backdrop-blur-xs px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              icon={Menu}
              onClick={() => setMobileOpen(true)}
              className="md:hidden"
              aria-label="Open navigation menu"
            />
            <h1 className="text-[14px] font-semibold tracking-[-0.01em] text-fg truncate">
              {NAV_ITEMS.find((n) => n.id === activeNav)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {activeSession && (
              <button
                type="button"
                onClick={() => setActiveNav('practice')}
                className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-md text-xs font-medium bg-accent-soft text-accent-fg border border-accent-line hover:border-accent transition-colors"
              >
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline max-w-[140px] truncate">
                  {activeProblemTitle}
                </span>
                <span className="font-mono font-semibold tnum">
                  {formatTimerClock(activeSeconds)}
                </span>
                <span className="text-[10px] uppercase tracking-wider opacity-80">
                  {activeSession.status === 'running' ? 'Live' : 'Paused'}
                </span>
              </button>
            )}

            <div className="hidden sm:inline-flex h-7 items-center gap-2 px-2.5 rounded-md border border-line bg-surface-2 text-xs">
              <span className="text-fg-subtle">Solved</span>
              <span className="font-mono font-semibold text-fg tnum">
                {solvedCount} <span className="text-fg-subtle font-normal">/ {BANK_LIMIT}</span>
              </span>
            </div>

            <Button
              variant="secondary"
              size="sm"
              iconOnly
              icon={preferences.theme === 'dark' ? Sun : Moon}
              onClick={() =>
                updatePreferences({
                  theme: preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
              title={preferences.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle light or dark theme"
            />
          </div>
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
