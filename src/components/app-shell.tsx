"use client";

// Persistent course shell: left curriculum sidebar on desktop, drawer on
// mobile, breadcrumb top bar, and a prev/next footer in curriculum order.
// Information architecture inspired by course sites like Hello Interview;
// implementation and styling are original to this site's dark theme.
//
// Progress shown here is read-only and real: XP / study days /
// completed lessons come from the system-design quiz's existing
// localStorage record, and the "done" badge from the problem library's
// existing done-map. Nothing is faked or written from the shell.

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Braces,
  ChevronDown,
  ChevronRight,
  Database,
  Flame,
  GraduationCap,
  Images,
  ListTree,
  Network,
  Scale,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Smartphone,
  Terminal,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useDoneProblems } from "@/lib/progress";
import { getProgressSyncServerSnapshot, getProgressSyncStatus, saveProgressValue, startProgressSync, subscribeProgressSync } from "@/lib/progress-store";
import { ApiScenarioNav } from "@/components/api-scenario-nav";
import {
  NAV_GROUPS,
  activeNavId,
  breadcrumbsFor,
  normalizePath,
  prevNextFor,
  type NavItem,
} from "@/lib/nav";
import {
  parseSidebarCollapsed,
  serializeSidebarCollapsed,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from "@/lib/sidebar-pref";
import { cn } from "@/lib/utils";

const subscribeToStaticLocation = () => () => {};
const getIsLivePublicOrigin = () =>
  typeof window !== "undefined" && window.location.origin === "https://minhphan156.github.io";
const getIsLivePublicOriginServerSnapshot = () => false;

const GROUP_ICONS: Record<string, LucideIcon> = {
  coding: Braces,
  "system-design": Network,
};

const ITEM_ICONS: Record<string, LucideIcon> = {
  problems: BookOpen,
  quiz: GraduationCap,
  "api-design": Braces,
  "data-modeling": Database,
  "db-indexing": ListTree,
  "db-indexing-simulator": Zap,
  sharding: Scale,
  "sharding-simulator": Network,
  caching: Zap,
  "caching-simulator": Smartphone,
  "api-simulator": Smartphone,
  infographics: Images,
};

// ── Quiz progress (read-only) ─────────────────────────────────────────────
// Same record the quiz writes: storageKey in src/lib/networking-study/
// lessons.ts. The key string is duplicated here on purpose — importing it
// would pull the whole lesson dataset into every page's bundle. Keep the
// two in sync if the quiz ever versions its storage.
const QUIZ_STORAGE_KEY = "coding-interview-visualized:networking-study:v1";
/** Fired by the quiz after it saves, so the top bar updates in-tab. */
export const QUIZ_PROGRESS_EVENT = "civ:quiz-progress";

type QuizProgress = { xp: number; studyDays: number; lessonsDone: number };

let quizState: QuizProgress | null = null;
const quizListeners = new Set<() => void>();

function readQuizProgress(): QuizProgress {
  try {
    const raw = window.localStorage.getItem(QUIZ_STORAGE_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== "object") return { xp: 0, studyDays: 0, lessonsDone: 0 };
    const p = value as { xp?: unknown; studyDays?: unknown; completed?: unknown };
    return {
      xp: typeof p.xp === "number" ? p.xp : 0,
      // Total distinct days studied (studyDays.length) — labelled honestly
      // as "study days", not a consecutive-day streak.
      studyDays: Array.isArray(p.studyDays) ? p.studyDays.length : 0,
      lessonsDone:
        p.completed && typeof p.completed === "object" ? Object.keys(p.completed).length : 0,
    };
  } catch {
    return { xp: 0, studyDays: 0, lessonsDone: 0 };
  }
}

function refreshQuizProgress() {
  const next = readQuizProgress();
  if (
    quizState &&
    quizState.xp === next.xp &&
    quizState.studyDays === next.studyDays &&
    quizState.lessonsDone === next.lessonsDone
  ) {
    return;
  }
  quizState = next;
  quizListeners.forEach((l) => l());
}

function subscribeQuiz(onChange: () => void) {
  quizListeners.add(onChange);
  if (quizState === null) refreshQuizProgress();
  const onStorage = (e: StorageEvent) => {
    if (e.key === QUIZ_STORAGE_KEY) refreshQuizProgress();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(QUIZ_PROGRESS_EVENT, refreshQuizProgress);
  window.addEventListener("focus", refreshQuizProgress);
  return () => {
    quizListeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(QUIZ_PROGRESS_EVENT, refreshQuizProgress);
    window.removeEventListener("focus", refreshQuizProgress);
  };
}

/** Null during server rendering / before first read. */
function useQuizProgress(): QuizProgress | null {
  return useSyncExternalStore(subscribeQuiz, () => quizState, () => null);
}

// ── In-page table of contents (registered by a page, shown in sidebar) ───
export type PageTocItem = { id: string; number: string; title: string };
export type PageToc = {
  items: PageTocItem[];
  activeId: string | null;
  onJump: (id: string) => void;
  kind?: "api-scenarios";
};

const TocContext = createContext<{
  setToc: (toc: PageToc | null) => void;
  setImmersive: (immersive: boolean) => void;
}>({ setToc: () => {}, setImmersive: () => {} });

/**
 * A page (currently API Design) registers its "On this page" list so the
 * sidebar can render it as a sub-list under the active item. Cleared on
 * unmount, so other pages never show a stale TOC.
 */
export function useRegisterPageToc(toc: PageToc | null) {
  const { setToc } = useContext(TocContext);
  useEffect(() => {
    setToc(toc);
    return () => setToc(null);
  }, [toc, setToc]);
}

/**
 * A full-viewport session (quiz lesson/review) registers immersive mode:
 * the shell drops the prev/next footer and the page's vertical padding
 * (see [data-immersive] in globals.css) so the session canvas fits the
 * viewport exactly instead of peeking the footer mid-lesson.
 */
export function useRegisterImmersive(immersive: boolean) {
  const { setImmersive } = useContext(TocContext);
  useEffect(() => {
    setImmersive(immersive);
    return () => setImmersive(false);
  }, [immersive, setImmersive]);
}

// ── Sidebar ───────────────────────────────────────────────────────────────
const GROUPS_STORAGE_KEY = "coding-interview-visualized:nav-groups:v1";

function SidebarNav({
  pathname,
  toc,
  onNavigate,
  idPrefix,
  collapsed,
  onToggleGroup,
}: {
  pathname: string;
  toc: PageToc | null;
  onNavigate?: () => void;
  /** Per-instance prefix so desktop aside + drawer never share DOM ids. */
  idPrefix: string;
  /** Lifted to AppShell so both instances always agree. */
  collapsed: Record<string, boolean>;
  onToggleGroup: (groupId: string) => void;
}) {
  const activeId = activeNavId(pathname);
  const done = useDoneProblems();
  const quiz = useQuizProgress();

  function badgeFor(item: NavItem): string | null {
    if (item.id === "problems") {
      const count = Object.keys(done).length;
      return count > 0 ? `${count} done` : null;
    }
    if (item.id === "quiz" && quiz && quiz.lessonsDone > 0) {
      return `${quiz.lessonsDone} lesson${quiz.lessonsDone === 1 ? "" : "s"} done`;
    }
    return null;
  }

  return (
    <nav
      aria-label="Curriculum"
      className="flex-1 overflow-y-auto px-3 py-4"
      style={{ scrollbarWidth: "thin", scrollbarColor: "#3f3f46 transparent" }}
    >
      {NAV_GROUPS.map((group) => {
        const isCollapsed = !!collapsed[group.id];
        const containsActive = group.items.some((item) => item.id === activeId);
        return (
          <div key={group.id} className="mb-5 last:mb-0">
            <button
              type="button"
              aria-expanded={!isCollapsed}
              aria-controls={`${idPrefix}-nav-group-${group.id}`}
              onClick={() => onToggleGroup(group.id)}
              className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 text-left focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              <span
                className={cn(
                  "font-mono text-xs font-semibold tracking-[0.18em] uppercase",
                  containsActive ? "text-violet-300" : "text-muted-foreground",
                )}
              >
                {group.label}
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  isCollapsed && "-rotate-90",
                )}
              />
            </button>
            {!isCollapsed && (
              <ul id={`${idPrefix}-nav-group-${group.id}`} className="mt-1 space-y-1">
                {group.items.map((item) => {
                  const active = item.id === activeId;
                  const Icon = ITEM_ICONS[item.id] ?? BookOpen;
                  const badge = badgeFor(item);
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex min-h-11 items-start gap-2.5 rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-violet-400",
                          active
                            ? "bg-violet-500/15 text-violet-50"
                            : "text-zinc-300 hover:bg-white/5 hover:text-white",
                        )}
                      >
                        {active && (
                          <span
                            aria-hidden
                            className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-violet-400"
                          />
                        )}
                        <Icon
                          aria-hidden
                          className={cn(
                            "mt-0.5 size-[18px] shrink-0",
                            active ? "text-violet-300" : "text-zinc-500",
                          )}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className={cn("text-[15px] leading-snug", active && "font-semibold")}>
                              {item.label}
                            </span>
                            {badge && (
                              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-px text-xs font-medium whitespace-nowrap text-emerald-300">
                                {badge}
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">
                            {item.blurb}
                          </span>
                        </span>
                      </Link>

                      {/* "On this page" sub-list for the active page */}
                      {active && toc?.kind === "api-scenarios" && (
                        <ApiScenarioNav
                          items={toc.items}
                          activeId={toc.activeId}
                          onSelect={(id) => {
                            toc.onJump(id);
                            onNavigate?.();
                          }}
                        />
                      )}
                      {active && toc && !toc.kind && toc.items.length > 0 && (
                        <div className="mt-1 ml-[30px] border-l border-white/10 pl-2">
                          <p className="px-2 pt-1 pb-1.5 font-mono text-xs font-semibold tracking-[0.18em] text-zinc-400 uppercase">
                            On this page
                          </p>
                          <ul className="space-y-0.5 pb-1">
                            {toc.items.map((entry) => {
                              const entryActive = entry.id === toc.activeId;
                              return (
                                <li key={entry.id}>
                                  <button
                                    type="button"
                                    aria-current={entryActive ? "location" : undefined}
                                    onClick={() => {
                                      toc.onJump(entry.id);
                                      onNavigate?.();
                                    }}
                                    className={cn(
                                      "flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13.5px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-violet-400",
                                      entryActive
                                        ? "bg-violet-500/15 font-semibold text-violet-100"
                                        : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100",
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        "shrink-0 font-mono text-xs",
                                        entryActive ? "text-violet-300" : "text-zinc-400",
                                      )}
                                    >
                                      {entry.number}
                                    </span>
                                    <span className="min-w-0">{entry.title}</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function SidebarBrand({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  return (
    <Link
      href="/"
      onClick={onNavigate}
      aria-label="Coding Interview Visualized — home"
      className={cn(
        "flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-violet-400",
        compact ? "size-11 justify-center" : "min-h-11 gap-3 px-2",
      )}
    >
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-lg shadow-violet-950/50"
      >
        <Terminal className="size-5" />
      </span>
      {!compact && (
        <span className="min-w-0">
          <span className="block text-[15px] leading-tight font-semibold tracking-tight text-white">
            Coding Interview Visualized
          </span>
          <span className="block text-[12.5px] leading-tight text-zinc-400">
            Coding + system design, step by step
          </span>
        </span>
      )}
    </Link>
  );
}

function SidebarCollapseToggle({
  collapsed,
  onToggle,
  controlsId,
}: {
  collapsed: boolean;
  onToggle: () => void;
  controlsId: string;
}) {
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-expanded={!collapsed}
      aria-controls={controlsId}
      onClick={onToggle}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400"
    >
      <Icon aria-hidden className="size-[18px] shrink-0" />
    </button>
  );
}

function SidebarRail({
  pathname,
  onOpenGroup,
}: {
  pathname: string;
  onOpenGroup: (groupId: string) => void;
}) {
  const activeId = activeNavId(pathname);
  return (
    <nav aria-label="Curriculum" className="flex flex-col items-center gap-1 px-1 py-2">
      {NAV_GROUPS.map((group) => {
        const containsActive = group.items.some((item) => item.id === activeId);
        const Icon = GROUP_ICONS[group.id] ?? BookOpen;
        return (
          <button
            key={group.id}
            type="button"
            aria-label={group.label}
            title={group.label}
            onClick={() => onOpenGroup(group.id)}
            className={cn(
              "flex size-11 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-violet-400",
              containsActive
                ? "bg-violet-500/15 text-violet-300"
                : "text-zinc-400 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon aria-hidden className="size-5" />
          </button>
        );
      })}
    </nav>
  );
}

function SidebarProgress() {
  const quiz = useQuizProgress();
  const done = useDoneProblems();
  const syncStatus = useSyncExternalStore(
    subscribeProgressSync,
    getProgressSyncStatus,
    getProgressSyncServerSnapshot,
  );
  const isLivePublicOrigin = useSyncExternalStore(
    subscribeToStaticLocation,
    getIsLivePublicOrigin,
    getIsLivePublicOriginServerSnapshot,
  );
  const doneCount = Object.keys(done).length;
  // XP / study days live in the top bar only (one place on desktop);
  // the sidebar footer keeps the lesson/problem counts. The fixed
  // min-height reserves the space before the client read lands, so
  // the sidebar doesn't jump when progress appears.
  return (
    <div className="min-h-[70px] border-t border-white/10 px-4 py-3.5">
      <p className="font-mono text-xs font-semibold tracking-[0.18em] text-zinc-400 uppercase">
        Your progress
      </p>
      {quiz ? (
        <p className="mt-1.5 text-[13px] text-zinc-400">
          {quiz.lessonsDone} quiz lesson{quiz.lessonsDone === 1 ? "" : "s"} · {doneCount} problem
          {doneCount === 1 ? "" : "s"} done
        </p>
      ) : (
        <p aria-hidden className="mt-1.5 text-[13px] text-transparent select-none">
          0 quiz lessons · 0 problems done
        </p>
      )}
      <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-400" role="status">
        <span className={cn("size-1.5 rounded-full", syncStatus === "connected" ? "bg-emerald-400" : syncStatus === "checking" ? "bg-amber-300" : "bg-zinc-500")} />
        {syncStatus === "connected" ? "Local backend connected" : syncStatus === "checking" ? "Checking local backend…" : "Browser only"}
      </p>
      {syncStatus === "browser-only" && isLivePublicOrigin && (
        <p className="mt-1 pl-3.5 text-[11px] leading-4 text-zinc-500">
          If the backend is running on this computer, allow Apps on device for this site in Chrome site settings.
        </p>
      )}
    </div>
  );
}

// ── Prev / next footer ────────────────────────────────────────────────────
function PrevNextFooter({ pathname }: { pathname: string }) {
  const { prev, next } = prevNextFor(pathname);
  // Match the page column above it: API notes are a 760px column,
  // quiz max-w-5xl, home/infographics max-w-6xl.
  const path = normalizePath(pathname);
  const columnClass =
    path === "/system-design/api-design" ||
    path === "/system-design/data-modeling" ||
    path === "/system-design/db-indexing" ||
    path === "/system-design/sharding" ||
    path === "/system-design/caching"
      ? "max-w-[760px] px-4"
      : path === "/system-design"
        ? "max-w-5xl px-4 sm:px-6"
        : "max-w-6xl px-4 sm:px-6";
  if (!prev && !next) return null;
  const groupLabel = (item: NavItem) =>
    NAV_GROUPS.find((g) => g.items.some((i) => i.id === item.id))?.label ?? "";
  return (
    <footer className="border-t border-white/10">
      <nav
        aria-label="Previous and next in the curriculum"
        className={cn("mx-auto grid w-full gap-3 py-6 sm:grid-cols-2", columnClass)}
      >
        {prev ? (
          <Link
            href={prev.href}
            className="group flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors hover:border-violet-400/40 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-400"
          >
            <ArrowLeft aria-hidden className="size-5 shrink-0 text-zinc-500 group-hover:text-violet-300" />
            <span className="min-w-0">
              <span className="block text-[12px] font-medium tracking-wide text-zinc-400 uppercase">
                Previous · {groupLabel(prev)}
              </span>
              <span className="block truncate text-[15px] font-semibold text-zinc-100">
                {prev.label}
              </span>
            </span>
          </Link>
        ) : (
          <span aria-hidden className="hidden sm:block" />
        )}
        {next && (
          <Link
            href={next.href}
            className="group flex min-h-11 items-center justify-end gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-right transition-colors hover:border-violet-400/40 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-400"
          >
            <span className="min-w-0">
              <span className="block text-[12px] font-medium tracking-wide text-zinc-400 uppercase">
                Next · {groupLabel(next)}
              </span>
              <span className="block truncate text-[15px] font-semibold text-zinc-100">
                {next.label}
              </span>
            </span>
            <ArrowRight aria-hidden className="size-5 shrink-0 text-zinc-500 group-hover:text-violet-300" />
          </Link>
        )}
      </nav>
    </footer>
  );
}

// ── Shell ─────────────────────────────────────────────────────────────────
export function AppShell({
  children,
  concepts,
}: {
  children: React.ReactNode;
  concepts: { slug: string; title: string; kind: "problem" }[];
}) {
  const pathname = usePathname() ?? "/";
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Desktop rail. First render stays expanded so SSR and hydration match;
  // the stored value applies after mount.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toc, setTocState] = useState<PageToc | null>(null);
  const [immersive, setImmersiveState] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // Group the user manually collapsed while on its own page; cleared on
  // navigation so auto-expand (below) wins again on the next visit.
  const [manualCollapse, setManualCollapse] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const quiz = useQuizProgress();

  useEffect(() => {
    void startProgressSync(concepts);
  }, [concepts]);

  const setToc = useCallback((next: PageToc | null) => setTocState(next), []);
  const setImmersive = useCallback((next: boolean) => setImmersiveState(next), []);

  // Every explicit close path (Escape, backdrop, close button, item tap)
  // returns focus to the hamburger that opened the drawer.
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    hamburgerRef.current?.focus();
  }, []);

  const persistCollapsed = useCallback((next: Record<string, boolean>) => {
    try {
      saveProgressValue(GROUPS_STORAGE_KEY, next);
    } catch {
      // Non-fatal: collapse state lasts for this page view only.
    }
  }, []);

  // A persisted collapse never hides the active page: the group holding
  // the current route renders expanded unless the user collapsed it by
  // hand during this visit. Stored state is untouched, so the group
  // returns to its persisted state on other pages.
  const activeId = activeNavId(pathname);
  const isApiSimulator = activeId === "api-simulator";
  const activeGroupId =
    NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeId))?.id ?? null;
  const displayCollapsed = useMemo(
    () =>
      activeGroupId && collapsed[activeGroupId] && manualCollapse !== activeGroupId
        ? { ...collapsed, [activeGroupId]: false }
        : collapsed,
    [activeGroupId, collapsed, manualCollapse],
  );

  const toggleGroup = useCallback(
    (groupId: string) => {
      const next = { ...collapsed, [groupId]: !displayCollapsed[groupId] };
      setCollapsed(next);
      persistCollapsed(next);
      if (groupId === activeGroupId) {
        setManualCollapse(next[groupId] ? groupId : null);
      }
    },
    [collapsed, displayCollapsed, activeGroupId, persistCollapsed],
  );

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        saveProgressValue(SIDEBAR_COLLAPSED_STORAGE_KEY, serializeSidebarCollapsed(next));
      } catch {
        // Non-fatal: the choice lasts for this page view only.
      }
      return next;
    });
  }, []);

  // Rail icon: open the panel and make sure that group's list is expanded.
  const openGroupFromRail = useCallback(
    (groupId: string) => {
      setSidebarCollapsed(false);
      try {
        saveProgressValue(SIDEBAR_COLLAPSED_STORAGE_KEY, serializeSidebarCollapsed(false));
      } catch {
        // Non-fatal: the choice lasts for this page view only.
      }
      const next = { ...collapsed, [groupId]: false };
      setCollapsed(next);
      persistCollapsed(next);
      if (groupId === activeGroupId) setManualCollapse(null);
    },
    [collapsed, activeGroupId, persistCollapsed],
  );

  // Restore collapsed groups after mount (server render starts expanded).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(GROUPS_STORAGE_KEY);
      if (!raw) return;
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const stored = Object.fromEntries(
          Object.entries(value).filter(([, v]) => typeof v === "boolean"),
        ) as Record<string, boolean>;
        queueMicrotask(() => setCollapsed(stored));
      }
    } catch {
      // Storage unavailable: groups just stay expanded.
    }
  }, []);

  // Restore the desktop rail after mount (server render starts expanded).
  useEffect(() => {
    try {
      const stored = parseSidebarCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY));
      if (stored) queueMicrotask(() => setSidebarCollapsed(true));
    } catch {
      // Storage unavailable: sidebar stays expanded.
    }
  }, []);

  // Close the drawer whenever the route changes (item tap, back button…).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setDrawerOpen(false);
    setManualCollapse(null);
  }

  // Drawer: Escape closes, Tab is trapped inside the dialog, body
  // scroll locks — and rotating/resizing across the lg breakpoint
  // closes it, so desktop never inherits a scroll lock with no
  // visible drawer or hamburger to release it.
  useEffect(() => {
    if (!drawerOpen) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    if (desktop.matches) {
      queueMicrotask(() => setDrawerOpen(false));
      return;
    }
    const onBreakpoint = (e: MediaQueryListEvent) => {
      if (e.matches) setDrawerOpen(false);
    };
    desktop.addEventListener("change", onBreakpoint);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeDrawer();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    return () => {
      desktop.removeEventListener("change", onBreakpoint);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = priorOverflow;
    };
  }, [drawerOpen, closeDrawer]);

  const crumbs = breadcrumbsFor(pathname);
  const studyPath = normalizePath(pathname);
  const showToc = isApiSimulator
    ? toc?.kind === "api-scenarios" ? toc : null
    : toc && !toc.kind && (
      studyPath === "/system-design/api-design" ||
      studyPath === "/system-design/data-modeling" ||
      studyPath === "/system-design/db-indexing" ||
      studyPath === "/system-design/sharding" ||
      studyPath === "/system-design/caching"
    ) ? toc : null;

  return (
    <TocContext.Provider value={{ setToc, setImmersive }}>
      <div className="flex min-h-dvh w-full" data-api-simulator={isApiSimulator || undefined}>
        {/* Desktop sidebar. Collapse toggle lives here only — the mobile drawer stays full. */}
        <aside
          className={cn(
            "sticky top-0 hidden h-dvh min-w-0 shrink-0 flex-col overflow-hidden border-r border-white/10 bg-zinc-950/70 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex",
            sidebarCollapsed ? "w-16" : "w-[272px]",
          )}
        >
          <div
            className={cn(
              "flex pt-4 pb-2",
              sidebarCollapsed ? "flex-col items-center gap-1 px-1" : "items-start gap-1 px-3",
            )}
          >
            {sidebarCollapsed ? (
              <SidebarBrand compact />
            ) : (
              <div className="min-w-0 flex-1">
                <SidebarBrand />
              </div>
            )}
            <SidebarCollapseToggle
              collapsed={sidebarCollapsed}
              controlsId="desktop-curriculum"
              onToggle={toggleSidebar}
            />
          </div>
          <div
            id="desktop-curriculum"
            className={cn("min-h-0 flex-1", sidebarCollapsed ? "overflow-y-auto" : "flex flex-col")}
          >
            {sidebarCollapsed ? (
              <SidebarRail pathname={pathname} onOpenGroup={openGroupFromRail} />
            ) : (
              <>
                <SidebarNav pathname={pathname} toc={showToc} idPrefix="desktop" collapsed={displayCollapsed} onToggleGroup={toggleGroup} />
                <SidebarProgress />
              </>
            )}
          </div>
        </aside>

        {/* Mobile drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              aria-hidden
              onClick={closeDrawer}
              className="absolute inset-0 h-full w-full cursor-default bg-black/70 backdrop-blur-[2px]"
            />
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Site navigation"
              className="animate-in slide-in-from-left absolute top-0 bottom-0 left-0 flex w-[min(320px,88vw)] flex-col border-r border-white/10 bg-zinc-950 shadow-2xl duration-200"
            >
              <div className="flex items-center justify-between gap-2 px-3 pt-4 pb-2">
                <SidebarBrand onNavigate={closeDrawer} />
                <button
                  ref={closeButtonRef}
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={closeDrawer}
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-violet-400"
                >
                  <X aria-hidden className="size-5" />
                </button>
              </div>
              <SidebarNav pathname={pathname} toc={isApiSimulator ? showToc : null} onNavigate={closeDrawer} idPrefix="drawer" collapsed={displayCollapsed} onToggleGroup={toggleGroup} />
              <SidebarProgress />
            </div>
          </div>
        )}

        {/* Content column */}
        <div className="flex min-w-0 flex-1 flex-col" data-api-workspace-column>
          <header className="sticky top-0 z-40 border-b border-white/10 bg-background/85 backdrop-blur">
            {/* 55px + 1px border = 3.5rem, matching the calc(100dvh-3.5rem)
                full-height pages below (no permanent 1px scroll). */}
            <div className="flex h-[55px] items-center gap-1 px-2 sm:px-4">
              <button
                ref={hamburgerRef}
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-violet-400 lg:hidden"
              >
                <Menu aria-hidden className="size-5" />
              </button>

              <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
                <ol className="flex min-w-0 items-center gap-0.5 text-sm whitespace-nowrap sm:gap-1">
                  {crumbs.map((crumb, i) => {
                    const isLast = i === crumbs.length - 1;
                    return (
                      <li
                        key={`${crumb.label}-${i}`}
                        // Middle crumbs hide on phones so Home + current
                        // page + XP chips fit without truncation.
                        className={cn(
                          "min-w-0 items-center gap-0.5 sm:gap-1",
                          i > 0 && !isLast ? "hidden sm:flex" : "flex",
                        )}
                      >
                        {i > 0 && (
                          <ChevronRight aria-hidden className="size-3.5 shrink-0 text-zinc-600" />
                        )}
                        {crumb.href && !isLast ? (
                          <Link
                            href={crumb.href}
                            className="flex min-h-11 items-center rounded-md px-1.5 text-zinc-400 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400"
                          >
                            {crumb.label}
                          </Link>
                        ) : (
                          <span
                            aria-current="page"
                            className="truncate px-1.5 font-semibold text-zinc-100"
                          >
                            {crumb.label}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </nav>

              {quiz ? (
                <div role="status" className="shrink-0 text-[13px] font-semibold sm:text-sm">
                  <span className="sr-only">
                    {quiz.xp} XP, {quiz.studyDays} study {quiz.studyDays === 1 ? "day" : "days"}
                  </span>
                  <span aria-hidden className="flex items-center gap-2 sm:gap-3">
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Zap className="size-4" />
                      {quiz.xp}
                      <span className="hidden sm:inline">XP</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-orange-300">
                      <Flame className="size-4" />
                      {quiz.studyDays}
                      <span className="hidden sm:inline">
                        study {quiz.studyDays === 1 ? "day" : "days"}
                      </span>
                    </span>
                  </span>
                </div>
              ) : (
                // Reserve the chips' space before the client read lands
                // so the breadcrumb doesn't jump when progress appears.
                <div
                  aria-hidden
                  className="invisible shrink-0 text-[13px] font-semibold select-none sm:text-sm"
                >
                  <span className="flex items-center gap-2 sm:gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="size-4" />0<span className="hidden sm:inline">XP</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Flame className="size-4" />0
                      <span className="hidden sm:inline">study days</span>
                    </span>
                  </span>
                </div>
              )}
            </div>
          </header>

          <div data-immersive={immersive || undefined} data-api-workspace-content className="min-w-0 flex-1">
            {children}
          </div>

          {!immersive && (isApiSimulator ? (
            <div className="api-curriculum-footer"><PrevNextFooter pathname={pathname} /></div>
          ) : <PrevNextFooter pathname={pathname} />)}
        </div>
      </div>
    </TocContext.Provider>
  );
}
