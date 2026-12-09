"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  AlignJustify,
  Archive,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Copy,
  Download,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Keyboard,
  LayoutList,
  MessageSquareText,
  Moon,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import type { ExportRange } from "../lib/markdown";
import {
  DEFAULT_ROTATE_INTERVAL,
  DEFAULT_SCENE_ID,
  getRotateOption,
  isValidRotateInterval,
  nextSceneAfter,
  NORDIC_SCENES,
  resolveSceneById,
  sceneForDay,
  sceneImageUrl,
  type SceneRotateInterval,
} from "../lib/scenes";
import {
  clearAllLocalData,
  deleteProjectLocal,
  deleteRecordLocal,
  importBackupLocal,
  loadWorkspaceLocal,
  renameProjectLocal,
  saveProjectLocal,
  saveRecordLocal,
  setLastBackupTimestamp,
  type StorageMode,
} from "../lib/storage";
import {
  DEFAULT_TIMEZONE,
  PROJECT_STATUS_LABELS,
  buildPersonSummaries,
  buildProjectSummaries,
  createSampleData,
  dayGroupHeading,
  dayKey,
  dayLabel,
  extractRelatedPeople,
  extractRelatedProjects,
  formatMastheadMeta,
  formatTimeHM,
  getDeviceTimeZone,
  getWeekDays,
  groupEntriesByDay,
  groupTasksByUrgency,
  mergeEntry,
  monthStartKey,
  nextMondayKey,
  orderEntries,
  shiftDayKey,
  toneForName,
  type Entry,
  type Fields,
  type ProjectMeta,
  type ProjectStatus,
} from "../lib/workbench";
import BackupDialog from "./backup-dialog";
import CommandPalette, { HighlightMatch } from "./command-palette";
import Editor, { hasSavedNewDraft, type Draft } from "./editor";
import ExportDialog from "./export-dialog";
import { NewProjectDialog, RenameProjectDialog } from "./project-dialogs";
import QuickCapture from "./quick-capture";
import ScenePicker from "./scene-picker";
import ShortcutsDialog from "./shortcuts-dialog";

type Tab = "今天" | "项目" | "联系人";
type MobileTodayPane = "timeline" | "tasks" | "projects";
type DateFilter = "today" | "last7" | "month" | "all" | "date";
type ProjectFilter = "active" | "paused" | "archived" | "all";
type TaskOwnerFilter = "all" | "self" | "wait";
type TimelineDensity = "comfortable" | "compact";
type ToastState = { message: string; undoLabel?: string; onUndo?: () => void };

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
const ICON_SRC = `${BASE_PATH}/favicon.svg?v=2`;

const NAV_TABS = [
  { label: "今天", Icon: CalendarDays },
  { label: "项目", Icon: FolderOpen },
  { label: "联系人", Icon: Users },
] as const;

const DATE_FILTERS: Array<{ value: DateFilter; label: string }> = [
  { value: "today", label: "今天" },
  { value: "last7", label: "近7天" },
  { value: "month", label: "本月" },
  { value: "all", label: "全部" },
  { value: "date", label: "按日" },
];

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOfflineSnapshot() {
  return !navigator.onLine;
}

function getServerOfflineSnapshot() {
  return false;
}

function mergeProjectMeta(list: ProjectMeta[], meta: ProjectMeta | null): ProjectMeta[] {
  if (!meta) return list;
  return [meta, ...list.filter((p) => p.name !== meta.name)];
}

async function copyPlainText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="empty">{children}</p>;
}

function SectionHeading({
  icon: Icon,
  label,
  count,
  badge,
}: {
  icon: typeof Folder;
  label: string;
  count?: number;
  badge?: string;
}) {
  return (
    <div className="panel-title">
      <Icon size={17} />
      <h2>{label}</h2>
      {typeof count === "number" && <span className="count">{count}</span>}
      {badge && <span className="urgent-pill">{badge}</span>}
    </div>
  );
}

export default function Workbench() {
  const [hydrated, setHydrated] = useState(false);
  const [timeZone, setTimeZone] = useState(DEFAULT_TIMEZONE);
  const [now, setNow] = useState(0);
  const [dark, setDark] = useState(true);
  const [sceneId, setSceneId] = useState(DEFAULT_SCENE_ID);
  const [prevSceneId, setPrevSceneId] = useState<string | null>(null);
  const [sceneAutoRotate, setSceneAutoRotate] = useState(false);
  const [sceneRotateInterval, setSceneRotateInterval] =
    useState<SceneRotateInterval>(DEFAULT_ROTATE_INTERVAL);
  const [sceneCycleSeed, setSceneCycleSeed] = useState(0);
  const [density, setDensity] = useState<TimelineDensity>("comfortable");

  const sceneIdRef = useRef(DEFAULT_SCENE_ID);
  const prevSceneTimerRef = useRef<number | null>(null);

  const [demo, setDemo] = useState(false);
  const [storageMode, setStorageMode] = useState<StorageMode>("indexeddb");
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [localRows, setLocalRows] = useState<Entry[]>([]);
  const [localProjects, setLocalProjects] = useState<ProjectMeta[]>([]);
  const [sampleState, setSampleState] = useState<{ rows: Entry[]; projects: ProjectMeta[] }>({
    rows: [],
    projects: [],
  });

  const [tab, setTab] = useState<Tab>("今天");
  const [mobileTodayPane, setMobileTodayPane] = useState<MobileTodayPane>("timeline");
  const [query, setQuery] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [scenePickerOpen, setScenePickerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [taskFilter, setTaskFilter] = useState<"待跟进" | "已完成">("待跟进");
  const [taskOwnerFilter, setTaskOwnerFilter] = useState<TaskOwnerFilter>("all");
  const [rescheduleTaskId, setRescheduleTaskId] = useState<string | null>(null);

  const [dateFilter, setDateFilter] = useState<DateFilter>("last7");
  const [timelineProjectFilter, setTimelineProjectFilter] = useState("");
  const [pickedDate, setPickedDate] = useState("");

  const [projectFilter, setProjectFilter] = useState<ProjectFilter>("active");
  const [projectSearch, setProjectSearch] = useState("");
  const [selection, setSelection] = useState("");
  const [showDoneFor, setShowDoneFor] = useState<string | null>(null);
  const [editingSummaryFor, setEditingSummaryFor] = useState<string | null>(null);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [confirmDeleteFor, setConfirmDeleteFor] = useState<string | null>(null);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [hasNewDraft, setHasNewDraft] = useState(false);
  const [exportConfig, setExportConfig] = useState<{
    range: ExportRange;
    date?: string;
    project?: string;
  } | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [renameProjectName, setRenameProjectName] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [error, setError] = useState("");

  const offline = useSyncExternalStore(subscribeOnline, getOfflineSnapshot, getServerOfflineSnapshot);
  const tasksSectionRef = useRef<HTMLElement>(null);
  const timelineSectionRef = useRef<HTMLElement>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string, undo?: { label: string; onUndo: () => void }) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, undoLabel: undo?.label, onUndo: undo?.onUndo });
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, undo ? 6000 : 2800);
  }, []);

  const syncDraftIndicator = useCallback(() => {
    setHasNewDraft(hasSavedNewDraft());
  }, []);

  const toggleTheme = useCallback(() => {
    setDark((prev) => {
      const nextDark = !prev;
      document.documentElement.setAttribute("data-theme", nextDark ? "dark" : "light");
      try {
        localStorage.setItem("xingji-theme", nextDark ? "dark" : "light");
      } catch {
        // ignore
      }
      return nextDark;
    });
  }, []);

  const transitionToScene = useCallback((nextId: string, persist = true) => {
    const currentId = sceneIdRef.current;
    if (currentId !== nextId) {
      setPrevSceneId(currentId);
      if (prevSceneTimerRef.current) window.clearTimeout(prevSceneTimerRef.current);
      prevSceneTimerRef.current = window.setTimeout(() => {
        setPrevSceneId(null);
        prevSceneTimerRef.current = null;
      }, 960);
    }
    sceneIdRef.current = nextId;
    setSceneId(nextId);
    if (persist) {
      try {
        localStorage.setItem("xingji-scene", nextId);
      } catch {
        // ignore
      }
    }
  }, []);

  const handleSelectScene = useCallback(
    (nextId: string) => {
      transitionToScene(nextId, true);
      setSceneCycleSeed((n) => n + 1);
      const picked = NORDIC_SCENES.find((s) => s.id === nextId);
      if (picked) {
        showToast(
          sceneAutoRotate
            ? `背景已切换为「${picked.name}」（定时轮换继续运行）`
            : `背景已切换为「${picked.name}」`,
        );
      }
    },
    [sceneAutoRotate, showToast, transitionToScene],
  );

  const handleToggleAutoRotate = useCallback(
    (forced?: boolean) => {
      setSceneAutoRotate((prev) => {
        const next = typeof forced === "boolean" ? forced : !prev;
        try {
          localStorage.setItem("xingji-scene-rotate", next ? "on" : "off");
        } catch {
          // ignore
        }
        const opt = getRotateOption(sceneRotateInterval);
        showToast(
          next
            ? `已开启背景定时轮换（${opt.label}）`
            : "已关闭背景定时轮换，固定当前画面",
        );
        return next;
      });
      setSceneCycleSeed((n) => n + 1);
    },
    [sceneRotateInterval, showToast],
  );

  const handleChangeRotateInterval = useCallback(
    (nextInterval: SceneRotateInterval) => {
      setSceneRotateInterval(nextInterval);
      try {
        localStorage.setItem("xingji-scene-interval", nextInterval);
      } catch {
        // ignore
      }
      setSceneCycleSeed((n) => n + 1);
      const opt = getRotateOption(nextInterval);
      showToast(`轮换频率已设为${opt.label}`);
    },
    [showToast],
  );

  const handleNextScene = useCallback(() => {
    const next = nextSceneAfter(sceneIdRef.current);
    transitionToScene(next.id, true);
    setSceneCycleSeed((n) => n + 1);
    showToast(`已切换下一幅北欧实景「${next.name}」`);
  }, [showToast, transitionToScene]);

  function toggleDensity() {
    setDensity((prev) => {
      const next: TimelineDensity = prev === "comfortable" ? "compact" : "comfortable";
      try {
        localStorage.setItem("xingji-density", next);
      } catch {
        // ignore
      }
      return next;
    });
  }

  // Hydrate client clock, device timezone, theme, scene, density, and IndexedDB records once on mount
  useEffect(() => {
    let cancelled = false;
    const tz = getDeviceTimeZone();
    const currentNow = Date.now();
    const todayStr = dayKey(currentNow, tz);
    const demoKey = `xingji-demo-v3-${todayStr}`;

    async function init() {
      const workspace = await loadWorkspaceLocal();
      if (cancelled) return;

      let loadedDemo = createSampleData(currentNow, tz);
      try {
        const savedDemo = sessionStorage.getItem(demoKey);
        if (savedDemo) {
          const parsed = JSON.parse(savedDemo) as { rows?: Entry[]; projects?: ProjectMeta[] };
          if (Array.isArray(parsed.rows) && Array.isArray(parsed.projects)) {
            loadedDemo = { rows: parsed.rows, projects: parsed.projects };
          }
        }
      } catch {
        // ignore
      }

      let savedDensity: TimelineDensity = "comfortable";
      let savedScene = DEFAULT_SCENE_ID;
      let savedAutoRotate = false;
      let savedRotateInterval: SceneRotateInterval = DEFAULT_ROTATE_INTERVAL;
      try {
        if (localStorage.getItem("xingji-density") === "compact") savedDensity = "compact";
        const sc = localStorage.getItem("xingji-scene");
        const rot = localStorage.getItem("xingji-scene-rotate");
        const iv = localStorage.getItem("xingji-scene-interval");
        if (isValidRotateInterval(iv)) savedRotateInterval = iv;
        if (rot === "on") savedAutoRotate = true;
        else if (rot === "off") savedAutoRotate = false;

        if (sc === "auto") {
          // Seamless migration from earlier daily-auto mode
          savedAutoRotate = rot !== "off";
          if (!iv) savedRotateInterval = "daily";
          savedScene = sceneForDay(todayStr).id;
        } else if (sc && NORDIC_SCENES.some((s) => s.id === sc)) {
          savedScene = sc;
        }
        if (savedAutoRotate && savedRotateInterval === "daily") {
          savedScene = sceneForDay(todayStr).id;
        }
      } catch {
        // ignore
      }

      const isDark = document.documentElement.getAttribute("data-theme") !== "light";
      sceneIdRef.current = savedScene;
      setTimeZone(tz);
      setNow(currentNow);
      setPickedDate(todayStr);
      setDark(isDark);
      setSceneId(savedScene);
      setSceneAutoRotate(savedAutoRotate);
      setSceneRotateInterval(savedRotateInterval);
      setDensity(savedDensity);
      setLocalRows(workspace.rows);
      setLocalProjects(workspace.projects);
      setLastBackupAt(workspace.lastBackupAt);
      setStorageMode(workspace.mode);
      setSampleState(loadedDemo);
      setHasNewDraft(hasSavedNewDraft());
      setHydrated(true);
    }

    void init();

    const onClockTick = () => {
      if (!document.hidden) setNow(Date.now());
    };
    const timer = window.setInterval(onClockTick, 60_000);
    document.addEventListener("visibilitychange", onClockTick);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onClockTick);
    };
  }, []);

  const anyDialogOpen = Boolean(
    draft ||
      exportConfig ||
      backupOpen ||
      newProjectOpen ||
      renameProjectName ||
      paletteOpen ||
      scenePickerOpen ||
      shortcutsOpen,
  );

  // Global keyboard shortcuts: Cmd/Ctrl+K palette, N compose, 1/2/3 tabs, E export, B scenes, T theme, ? help
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || anyDialogOpen) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "n") {
        event.preventDefault();
        setDraft({
          id: crypto.randomUUID(),
          initialProject: "",
          initialPerson: "",
        });
      } else if (key === "1") {
        event.preventDefault();
        setTab("今天");
        setQuery("");
      } else if (key === "2") {
        event.preventDefault();
        setTab("项目");
        setQuery("");
      } else if (key === "3") {
        event.preventDefault();
        setTab("联系人");
        setQuery("");
      } else if (key === "b") {
        event.preventDefault();
        setScenePickerOpen(true);
      } else if (key === "t") {
        event.preventDefault();
        toggleTheme();
      } else if (key === "e") {
        event.preventDefault();
        setExportConfig({ range: "today" });
      } else if (event.key === "?" || (event.shiftKey && event.key === "/")) {
        event.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [anyDialogOpen, toggleTheme]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      if (prevSceneTimerRef.current) window.clearTimeout(prevSceneTimerRef.current);
    };
  }, []);

  const activeNow = now || 0;
  const today = hydrated ? dayKey(activeNow, timeZone) : "";
  const activeScene = useMemo(() => resolveSceneById(sceneId, today), [sceneId, today]);
  const prevScene = useMemo(
    () => (prevSceneId ? NORDIC_SCENES.find((s) => s.id === prevSceneId) || null : null),
    [prevSceneId],
  );
  const rotateOption = useMemo(
    () => getRotateOption(sceneRotateInterval),
    [sceneRotateInterval],
  );

  // Preload the next scene in sequence while timed auto-rotation is enabled
  useEffect(() => {
    if (!hydrated || !sceneAutoRotate) return;
    const upcoming = nextSceneAfter(sceneId);
    const img = new window.Image();
    img.src = sceneImageUrl(upcoming);
  }, [hydrated, sceneAutoRotate, sceneId]);

  // Timed auto-rotation engine (automatically pauses while tab is hidden)
  useEffect(() => {
    if (!hydrated || !sceneAutoRotate) return;

    if (rotateOption.ms === null) {
      const dailyTarget = sceneForDay(today);
      if (today && dailyTarget.id !== sceneIdRef.current) {
        const t = window.setTimeout(() => transitionToScene(dailyTarget.id, true), 0);
        return () => window.clearTimeout(t);
      }
      return;
    }

    let timerId: number | null = null;
    const intervalMs = rotateOption.ms;
    const startTimer = () => {
      if (timerId !== null) window.clearInterval(timerId);
      if (document.hidden) return;
      timerId = window.setInterval(() => {
        if (document.hidden) return;
        const next = nextSceneAfter(sceneIdRef.current);
        transitionToScene(next.id, true);
      }, intervalMs);
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (timerId !== null) {
          window.clearInterval(timerId);
          timerId = null;
        }
      } else {
        startTimer();
      }
    };

    startTimer();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timerId !== null) window.clearInterval(timerId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hydrated, sceneAutoRotate, rotateOption.ms, sceneCycleSeed, today, transitionToScene]);
  const demoStorageKey = today ? `xingji-demo-v3-${today}` : "";

  const updateDemo = useCallback(
    (
      updater: (prev: { rows: Entry[]; projects: ProjectMeta[] }) => {
        rows: Entry[];
        projects: ProjectMeta[];
      },
    ) => {
      setSampleState((prev) => {
        const next = updater(prev);
        if (demoStorageKey) {
          try {
            sessionStorage.setItem(demoStorageKey, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [demoStorageKey],
  );

  const rows = demo ? sampleState.rows : localRows;
  const projectMetas = demo ? sampleState.projects : localProjects;

  const allProjects = useMemo(
    () => (today ? buildProjectSummaries(rows, projectMetas, today) : []),
    [rows, projectMetas, today],
  );
  const projectToneMap = useMemo(
    () => new Map(allProjects.map((p) => [p.name, p.tone])),
    [allProjects],
  );
  const allPeople = useMemo(() => buildPersonSummaries(rows), [rows]);

  const projectStatusCounts = useMemo(() => {
    const counts = { active: 0, paused: 0, archived: 0, all: allProjects.length };
    for (const p of allProjects) counts[p.status] += 1;
    return counts;
  }, [allProjects]);

  const visibleProjects = useMemo(() => {
    const byStatus =
      projectFilter === "all"
        ? allProjects
        : allProjects.filter((p) => p.status === projectFilter);
    const pq = projectSearch.trim().toLocaleLowerCase();
    if (!pq) return byStatus;
    return byStatus.filter(
      (p) =>
        p.name.toLocaleLowerCase().includes(pq) || p.summary.toLocaleLowerCase().includes(pq),
    );
  }, [allProjects, projectFilter, projectSearch]);

  const focusProjects = useMemo(
    () =>
      allProjects
        .filter((p) => p.status === "active" || (p.pinned && p.status !== "archived"))
        .slice(0, 5),
    [allProjects],
  );

  const railProjects = useMemo(
    () => allProjects.filter((p) => p.status !== "archived").slice(0, 6),
    [allProjects],
  );

  const selectedProject = useMemo(() => {
    if (visibleProjects.some((p) => p.name === selection)) {
      return visibleProjects.find((p) => p.name === selection) || null;
    }
    return visibleProjects[0] || null;
  }, [visibleProjects, selection]);

  const selectedPerson = useMemo(() => {
    if (allPeople.some((p) => p.name === selection)) {
      return allPeople.find((p) => p.name === selection) || null;
    }
    return allPeople[0] || null;
  }, [allPeople, selection]);

  const editingSummary = Boolean(selectedProject && editingSummaryFor === selectedProject.name);
  const confirmDeleteProject = Boolean(selectedProject && confirmDeleteFor === selectedProject.name);
  const showProjectDone = Boolean(selectedProject && showDoneFor === selectedProject.name);

  // Weekly 7-day calendar cells & entry counts
  const weekDays = useMemo(
    () => (hydrated ? getWeekDays(activeNow, timeZone) : []),
    [hydrated, activeNow, timeZone],
  );

  const dayCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!hydrated) return map;
    for (const r of rows) {
      const k = dayKey(r.created, timeZone);
      map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [rows, hydrated, timeZone]);

  const weekTotal = useMemo(
    () => weekDays.reduce((sum, cell) => sum + (dayCounts.get(cell.key) || 0), 0),
    [weekDays, dayCounts],
  );

  const todayCount = today ? dayCounts.get(today) || 0 : 0;

  const activeTasks = useMemo(
    () =>
      rows
        .filter((r) => r.action && !r.done)
        .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || orderEntries(a, b)),
    [rows],
  );
  const completedTasks = useMemo(
    () =>
      rows
        .filter((r) => r.action && r.done)
        .sort((a, b) => (b.doneAt ?? b.updated) - (a.doneAt ?? a.updated) || orderEntries(a, b)),
    [rows],
  );
  const doneTodayCount = useMemo(
    () =>
      today
        ? completedTasks.filter((r) => dayKey(r.doneAt ?? r.updated, timeZone) === today).length
        : 0,
    [completedTasks, today, timeZone],
  );
  const overdueTaskCount = useMemo(
    () => (today ? activeTasks.filter((r) => r.due && r.due < today).length : 0),
    [activeTasks, today],
  );
  const urgentTaskCount = useMemo(
    () => (today ? activeTasks.filter((r) => r.due && r.due <= today).length : 0),
    [activeTasks, today],
  );
  const displayedTasks = useMemo(() => {
    const base = taskFilter === "已完成" ? completedTasks : activeTasks;
    if (taskFilter === "已完成" || taskOwnerFilter === "all") return base;
    return base.filter((r) => (taskOwnerFilter === "wait" ? r.waiting : !r.waiting));
  }, [taskFilter, taskOwnerFilter, activeTasks, completedTasks]);

  const filteredTodayRows = useMemo(() => {
    if (!today) return [];
    const startLast7 = shiftDayKey(today, -6);
    const startMonth = monthStartKey(today);
    return rows.filter((row) => {
      if (timelineProjectFilter && row.project !== timelineProjectFilter) return false;
      const k = dayKey(row.created, timeZone);
      if (dateFilter === "today") return k === today;
      if (dateFilter === "last7") return k >= startLast7 && k <= today;
      if (dateFilter === "month") return k >= startMonth && k <= today;
      if (dateFilter === "date") return k === pickedDate;
      return true;
    });
  }, [rows, dateFilter, pickedDate, today, timeZone, timelineProjectFilter]);

  const searching = Boolean(query.trim());
  const searchMatches = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return [];
    const matchedProjNames = new Set(
      allProjects.filter((p) => p.summary.toLocaleLowerCase().includes(q)).map((p) => p.name),
    );
    return rows.filter(
      (r) =>
        [r.body, r.project, r.person, r.action].some((v) => v.toLocaleLowerCase().includes(q)) ||
        (r.project && matchedProjNames.has(r.project)),
    );
  }, [query, rows, allProjects]);

  const matchedProjectsForSearch = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return [];
    return allProjects.filter(
      (p) => p.name.toLocaleLowerCase().includes(q) || p.summary.toLocaleLowerCase().includes(q),
    );
  }, [query, allProjects]);

  const matchedPeopleForSearch = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return [];
    return allPeople.filter((p) => p.name.toLocaleLowerCase().includes(q));
  }, [query, allPeople]);

  function navigate(nextTab: Tab, targetName = "") {
    setTab(nextTab);
    setQuery("");
    if (nextTab === "项目" && targetName) {
      const target = allProjects.find((p) => p.name === targetName);
      if (target && projectFilter !== "all" && target.status !== projectFilter) {
        setProjectFilter(target.status);
      }
      setProjectSearch("");
    }
    setSelection(targetName);
  }

  function handleSelectWeekDay(day: string) {
    setTab("今天");
    setMobileTodayPane("timeline");
    setQuery("");
    if (dateFilter === "date" && pickedDate === day) {
      setDateFilter("last7");
      return;
    }
    setPickedDate(day);
    setDateFilter("date");
  }

  function compose(options?: {
    record?: Entry;
    dateKey?: string;
    project?: string;
    person?: string;
    body?: string;
    expandFollow?: boolean;
  }) {
    const record = options?.record;
    setDraft({
      id: record?.id || crypto.randomUUID(),
      record,
      initialBody: options?.body,
      initialProject:
        options?.project ??
        (tab === "项目" && !searching && selectedProject ? selectedProject.name : ""),
      initialPerson:
        options?.person ??
        (tab === "联系人" && !searching && selectedPerson ? selectedPerson.name : ""),
      initialDateKey:
        options?.dateKey ??
        (tab === "今天" && !searching && dateFilter === "date" ? pickedDate : undefined),
      initialExpandFollow: options?.expandFollow,
    });
  }

  function ensureDemoProject(list: ProjectMeta[], name: string, ts: number): ProjectMeta[] {
    if (!name) return list;
    const exists = list.find((p) => p.name === name);
    if (exists) {
      return list.map((p) => (p.name === name ? { ...p, updated: Math.max(p.updated, ts) } : p));
    }
    return [
      {
        name,
        status: "active",
        summary: "",
        pinned: false,
        tone: toneForName(name),
        created: ts,
        updated: ts,
        revision: 1,
      },
      ...list,
    ];
  }

  async function saveRecord(d: Draft, values: Fields, created: number) {
    const ts = Date.now();
    const keepDone = Boolean(values.action && d.record?.done);
    const nextRow: Entry = {
      ...values,
      id: d.id,
      created,
      updated: ts,
      done: keepDone,
      doneAt: keepDone ? (d.record?.doneAt ?? ts) : null,
      revision: (d.record?.revision || 0) + 1,
    };

    if (demo) {
      updateDemo((prev) => ({
        rows: mergeEntry(prev.rows, nextRow),
        projects: ensureDemoProject(prev.projects, values.project, ts),
      }));
    } else {
      const saved = await saveRecordLocal(nextRow);
      setLocalRows((prev) => mergeEntry(prev, saved.row));
      if (saved.project) setLocalProjects((prev) => mergeProjectMeta(prev, saved.project));
    }

    if (!searching && tab === "项目" && values.project) {
      setSelection(values.project);
    } else if (!searching && tab === "联系人" && values.person) {
      setSelection(values.person);
    }
    setNow(ts);
    syncDraftIndicator();
    showToast(demo ? "已保存到示例工作台" : d.record ? "记录已更新" : "已保存到本机");
  }

  async function handleQuickCaptureSubmit(values: Fields, customDateKey?: string) {
    const ts = Date.now();
    const targetDay = customDateKey || (tab === "今天" && dateFilter === "date" ? pickedDate : "");
    const targetCreated =
      targetDay && targetDay !== today ? Date.parse(`${targetDay}T04:00:00Z`) : ts;
    const entry: Entry = {
      id: crypto.randomUUID(),
      ...values,
      done: false,
      doneAt: null,
      created: Number.isFinite(targetCreated) ? targetCreated : ts,
      updated: ts,
      revision: 1,
    };
    try {
      if (demo) {
        updateDemo((prev) => ({
          rows: mergeEntry(prev.rows, entry),
          projects: ensureDemoProject(prev.projects, values.project, ts),
        }));
      } else {
        const saved = await saveRecordLocal(entry);
        setLocalRows((prev) => mergeEntry(prev, saved.row));
        if (saved.project) setLocalProjects((prev) => mergeProjectMeta(prev, saved.project));
      }
      setNow(ts);
      const hintParts = [values.project && `#${values.project}`, values.action && "含跟进"].filter(
        Boolean,
      );
      showToast(
        `${demo ? "已记入示例" : "已记下"}${hintParts.length ? `（${hintParts.join(" / ")}）` : ""}`,
        {
          label: "编辑详情",
          onUndo: () => compose({ record: entry }),
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败。");
    }
  }

  async function patchTaskInline(
    row: Entry,
    patch: Partial<Pick<Entry, "due" | "waiting">>,
    notice: string,
  ) {
    const ts = Date.now();
    const updatedRow: Entry = {
      ...row,
      ...patch,
      updated: ts,
      revision: row.revision + 1,
    };
    try {
      if (demo) {
        updateDemo((prev) => ({ ...prev, rows: mergeEntry(prev.rows, updatedRow) }));
      } else {
        const saved = await saveRecordLocal(updatedRow);
        setLocalRows((prev) => mergeEntry(prev, saved.row));
      }
      setRescheduleTaskId(null);
      showToast(notice);
    } catch (e) {
      setError(e instanceof Error ? e.message : "更新失败。");
    }
  }

  async function restoreDeletedRecord(entry: Entry) {
    const ts = Date.now();
    if (demo) {
      updateDemo((prev) => ({
        rows: mergeEntry(prev.rows, entry),
        projects: ensureDemoProject(prev.projects, entry.project, ts),
      }));
    } else {
      const saved = await saveRecordLocal(entry);
      setLocalRows((prev) => mergeEntry(prev, saved.row));
      if (saved.project) setLocalProjects((prev) => mergeProjectMeta(prev, saved.project));
    }
    showToast("已恢复记录");
  }

  async function removeRecord(entry: Entry) {
    if (demo) {
      updateDemo((prev) => ({
        ...prev,
        rows: prev.rows.filter((r) => r.id !== entry.id),
      }));
    } else {
      await deleteRecordLocal(entry.id);
      setLocalRows((prev) => prev.filter((r) => r.id !== entry.id));
    }
    syncDraftIndicator();
    showToast("已删除记录", {
      label: "撤销",
      onUndo: () => {
        void restoreDeletedRecord(entry);
      },
    });
  }

  const toggleDone = useCallback(
    async function toggleDoneImpl(row: Entry, allowUndo = true) {
      if (!row.action) return;
      const nextDone = !row.done;
      const ts = Date.now();
      const updatedRow: Entry = {
        ...row,
        done: nextDone,
        doneAt: nextDone ? ts : null,
        updated: ts,
        revision: row.revision + 1,
      };
      try {
        if (demo) {
          updateDemo((prev) => ({
            ...prev,
            rows: mergeEntry(prev.rows, updatedRow),
          }));
        } else {
          const saved = await saveRecordLocal(updatedRow);
          setLocalRows((prev) => mergeEntry(prev, saved.row));
        }
        setRescheduleTaskId(null);
        showToast(
          nextDone ? "已完成跟进" : "已恢复跟进",
          allowUndo
            ? {
                label: "撤销",
                onUndo: () => {
                  void toggleDoneImpl(updatedRow, false);
                },
              }
            : undefined,
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : "更新失败。");
      }
    },
    [demo, showToast, updateDemo],
  );

  async function handleCreateProject(input: {
    name: string;
    summary: string;
    status: ProjectStatus;
    pinned: boolean;
  }) {
    if (allProjects.some((p) => p.name === input.name)) {
      throw new Error(`项目「${input.name}」已存在。`);
    }
    const ts = Date.now();
    const created: ProjectMeta = {
      name: input.name,
      summary: input.summary,
      status: input.status,
      pinned: input.pinned,
      tone: toneForName(input.name),
      created: ts,
      updated: ts,
      revision: 1,
    };
    if (demo) {
      updateDemo((prev) => ({ ...prev, projects: [created, ...prev.projects] }));
    } else {
      await saveProjectLocal(created);
      setLocalProjects((prev) => mergeProjectMeta(prev, created));
    }
    setProjectFilter(input.status);
    setSelection(input.name);
    setTab("项目");
    showToast(`已创建项目「${input.name}」`);
  }

  async function handleUpdateProject(
    meta: ProjectMeta,
    patch: { status?: ProjectStatus; summary?: string; pinned?: boolean },
    noticeText: string,
  ) {
    const ts = Date.now();
    const next: ProjectMeta = {
      ...meta,
      status: patch.status ?? meta.status,
      summary: patch.summary !== undefined ? patch.summary : meta.summary,
      pinned: patch.pinned !== undefined ? patch.pinned : meta.pinned,
      updated: ts,
      revision: meta.revision + 1,
    };
    try {
      if (demo) {
        updateDemo((prev) => ({ ...prev, projects: mergeProjectMeta(prev.projects, next) }));
      } else {
        await saveProjectLocal(next);
        setLocalProjects((prev) => mergeProjectMeta(prev, next));
      }
      if (patch.status && projectFilter !== "all") {
        setProjectFilter(patch.status);
        setSelection(meta.name);
      }
      showToast(noticeText);
    } catch (e) {
      setError(e instanceof Error ? e.message : "项目更新失败。");
    }
  }

  async function handleRenameProject(oldMeta: ProjectMeta, newName: string, merge: boolean) {
    const ts = Date.now();
    if (demo) {
      const target = sampleState.projects.find((p) => p.name === newName);
      if (target && !merge) {
        throw new Error(`项目「${newName}」已存在。`);
      }
      updateDemo((prev) => {
        const nextRows = prev.rows.map((r) =>
          r.project === oldMeta.name
            ? { ...r, project: newName, updated: ts, revision: r.revision + 1 }
            : r,
        );
        const nextProjects = target
          ? prev.projects
              .filter((p) => p.name !== oldMeta.name)
              .map((p) =>
                p.name === newName
                  ? {
                      ...p,
                      summary: p.summary || oldMeta.summary,
                      pinned: p.pinned || oldMeta.pinned,
                      updated: ts,
                      revision: p.revision + 1,
                    }
                  : p,
              )
          : prev.projects.map((p) =>
              p.name === oldMeta.name
                ? { ...p, name: newName, updated: ts, revision: p.revision + 1 }
                : p,
            );
        return { rows: nextRows, projects: nextProjects };
      });
    } else {
      const res = await renameProjectLocal(oldMeta.name, newName, merge);
      setLocalRows(res.rows);
      setLocalProjects(res.projects);
    }
    setSelection(newName);
    showToast(merge ? `已合并到「${newName}」` : `已重命名为「${newName}」`);
  }

  async function handleDeleteProject(meta: ProjectMeta, unlinkRecords: boolean) {
    try {
      if (demo) {
        updateDemo((prev) => ({
          rows: unlinkRecords
            ? prev.rows.map((r) => (r.project === meta.name ? { ...r, project: "" } : r))
            : prev.rows,
          projects: prev.projects.filter((p) => p.name !== meta.name),
        }));
      } else {
        const res = await deleteProjectLocal(meta.name, unlinkRecords);
        setLocalRows(res.rows);
        setLocalProjects(res.projects);
      }
      setConfirmDeleteFor(null);
      setSelection("");
      showToast(`已删除项目「${meta.name}」`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "删除项目失败。");
    }
  }

  async function handleImportBackup(params: {
    records: Entry[];
    projects: ProjectMeta[];
    mode: "merge" | "replace";
  }) {
    const result = await importBackupLocal(params);
    setLocalRows(result.rows);
    setLocalProjects(result.projects);
    setDemo(false);
    setSelection("");
    const msg =
      params.mode === "replace"
        ? `已还原 ${result.rows.length} 条记录与 ${result.projects.length} 个项目`
        : `合并完成：新增 ${result.addedRecords} 条，更新 ${result.updatedRecords} 条`;
    showToast(msg);
  }

  async function handleRecordBackupDone() {
    const ts = Date.now();
    await setLastBackupTimestamp(ts);
    setLastBackupAt(ts);
  }

  async function handleClearLocalData() {
    await clearAllLocalData();
    setLocalRows([]);
    setLocalProjects([]);
    setSelection("");
    showToast("已清空本机全部记录");
  }

  function renderWeekWidget() {
    if (!weekDays.length) return null;
    return (
      <section className="glass-panel week-panel" aria-label="本周记录日历">
        <div className="panel-head">
          <SectionHeading icon={CalendarDays} label="本周记录" count={weekTotal} />
          {dateFilter === "date" && (
            <button
              type="button"
              className="subtle-link"
              onClick={() => setDateFilter("last7")}
            >
              返回近7天
            </button>
          )}
        </div>
        <div className="week-grid">
          {weekDays.map((cell) => {
            const count = dayCounts.get(cell.key) || 0;
            const selected =
              tab === "今天" && !searching && dateFilter === "date" && pickedDate === cell.key;
            return (
              <button
                key={cell.key}
                type="button"
                className={`week-cell${cell.isToday ? " is-today" : ""}${selected ? " is-selected" : ""}${count > 0 ? " has-entry" : ""}`}
                title={`${cell.key}（${count} 条记录）`}
                aria-pressed={selected}
                onClick={() => handleSelectWeekDay(cell.key)}
              >
                <em>{cell.weekday}</em>
                <strong>{cell.dayNum}</strong>
                <span className="week-bar" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  function renderSceneStripPanel() {
    return (
      <section className="glass-panel scene-strip-panel" aria-label="切换北欧背景">
        <div className="panel-head">
          <SectionHeading icon={ImageIcon} label="北欧实景" />
          <button
            type="button"
            role="switch"
            aria-checked={sceneAutoRotate}
            className={`scene-inline-switch${sceneAutoRotate ? " is-on" : ""}`}
            onClick={() => handleToggleAutoRotate()}
            title={
              sceneAutoRotate
                ? `定时轮换已开启（${rotateOption.label}），点击关闭`
                : "开启 6 张北欧实景定时自动轮换"
            }
          >
            <span>定时轮换</span>
            <span className="mini-switch-track" aria-hidden="true">
              <span className="mini-switch-knob" />
            </span>
          </button>
        </div>
        <div className="scene-mini-grid">
          {NORDIC_SCENES.map((scene) => {
            const isActive = activeScene.id === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                className={`scene-mini-thumb${isActive ? " is-active" : ""}`}
                title={`切换为「${scene.name}」`}
                aria-label={`切换背景为 ${scene.name}`}
                aria-pressed={isActive}
                onClick={() => handleSelectScene(scene.id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sceneImageUrl(scene)}
                  alt=""
                  width={120}
                  height={76}
                  style={{ objectPosition: scene.objectPosition }}
                  decoding="async"
                />
                <span>{scene.name}</span>
              </button>
            );
          })}
        </div>
        <div className="scene-strip-foot">
          <button
            type="button"
            className="subtle-link"
            onClick={() => setScenePickerOpen(true)}
          >
            {sceneAutoRotate ? `${rotateOption.label} · 调整频率` : `${activeScene.name} · 更多设置`}
          </button>
          <button
            type="button"
            className="subtle-link scene-next-btn"
            onClick={handleNextScene}
            title="立即切换下一幅北欧风景"
          >
            <SkipForward size={13} />
            换一张
          </button>
        </div>
      </section>
    );
  }

  function renderTaskRow(row: Entry, hideProject: boolean) {
    const isOverdue = Boolean(row.due && row.due < today && !row.done);
    const isTodayDue = Boolean(row.due && row.due === today && !row.done);
    const isRescheduling = rescheduleTaskId === row.id && !row.done;
    const tomorrow = today ? shiftDayKey(today, 1) : "";
    const nextMon = today ? nextMondayKey(today) : "";

    return (
      <li key={row.id} className={isRescheduling ? "is-rescheduling" : ""}>
        <div className="task-row-main">
          <button
            type="button"
            className={`check-target${row.done ? " checked" : ""}`}
            aria-label={`${row.done ? "恢复跟进 " : "完成跟进 "}${row.action}`}
            aria-pressed={row.done}
            onClick={() => void toggleDone(row)}
          >
            <span>{row.done && <Check size={13} />}</span>
          </button>
          <div className="task-copy">
            <button
              type="button"
              className={row.done ? "task-text done" : "task-text"}
              onClick={() => compose({ record: row })}
            >
              {row.action}
            </button>
            <div className="task-submeta">
              {!hideProject && row.project && (
                <button
                  type="button"
                  className="task-inline-proj"
                  onClick={() => navigate("项目", row.project)}
                >
                  <i
                    className={`dot-tone-${projectToneMap.get(row.project) ?? toneForName(row.project)}`}
                  />
                  {row.project}
                </button>
              )}
              {!row.done ? (
                <button
                  type="button"
                  className={`task-owner-toggle${row.waiting ? " is-wait" : ""}`}
                  title="点击切换「我来处理 / 等对方回复」"
                  onClick={() =>
                    void patchTaskInline(
                      row,
                      { waiting: !row.waiting },
                      !row.waiting
                        ? `已改为「等${row.person || "对方"}回复」`
                        : "已改为「我来处理」",
                    )
                  }
                >
                  {row.waiting ? `等${row.person || "对方"}回复` : "我来处理"}
                </button>
              ) : (
                <small>{row.waiting ? `等${row.person || "对方"}回复` : "我来处理"}</small>
              )}
            </div>
          </div>
          {!row.done ? (
            <button
              type="button"
              className={`due due-btn${isOverdue ? " overdue" : isTodayDue ? " urgent" : ""}`}
              title="点击快速调整跟进日期"
              aria-expanded={isRescheduling}
              onClick={() => setRescheduleTaskId((id) => (id === row.id ? null : row.id))}
            >
              {isOverdue ? "逾期 " : ""}
              {dayLabel(row.due, activeNow, timeZone)}
            </button>
          ) : (
            <span className="due">{dayLabel(row.due, activeNow, timeZone)}</span>
          )}
        </div>

        {isRescheduling && (
          <div className="task-reschedule-bar" role="group" aria-label="快捷顺延日期">
            <CalendarClock size={13} />
            <span>改期：</span>
            {[
              { key: today, label: "今天" },
              { key: tomorrow, label: "明天" },
              { key: nextMon, label: "下周一" },
              { key: "", label: "清日期" },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                className={`mini-action-chip${row.due === opt.key ? " is-current" : ""}`}
                onClick={() =>
                  void patchTaskInline(
                    row,
                    { due: opt.key },
                    opt.key ? `已调整到「${opt.label}」` : "已清除跟进日期",
                  )
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </li>
    );
  }

  function renderTaskList(items: Entry[], emptyText: string, hideProject = false, grouped = false) {
    if (!items.length) return <Empty>{emptyText}</Empty>;
    if (grouped && taskFilter === "待跟进") {
      const buckets = groupTasksByUrgency(items, today);
      const showHeaders = buckets.length > 1 || buckets[0]?.key === "overdue";
      if (showHeaders) {
        return (
          <div className="task-buckets">
            {buckets.map((bucket) => (
              <div key={bucket.key} className="task-bucket">
                <div className={`task-bucket-head is-${bucket.key}`}>
                  <span className="task-bucket-dot" aria-hidden="true" />
                  <span>{bucket.label}</span>
                  <em>{bucket.items.length}</em>
                </div>
                <ul className="tasks">{bucket.items.map((row) => renderTaskRow(row, hideProject))}</ul>
              </div>
            ))}
          </div>
        );
      }
    }
    return <ul className="tasks">{items.map((row) => renderTaskRow(row, hideProject))}</ul>;
  }

  function renderGroupedTimeline(
    items: Entry[],
    options?: {
      emptyText?: string;
      hideProject?: boolean;
      allowAddOnDay?: boolean;
      projectForAdd?: string;
      personForAdd?: string;
      welcomeWhenGlobalEmpty?: boolean;
      highlightQuery?: string;
    },
  ) {
    if (!items.length) {
      if (options?.welcomeWhenGlobalEmpty && rows.length === 0 && !demo) {
        return (
          <div className="welcome-empty">
            <h3>记录保存在你自己的设备上</h3>
            <p>
              免登录打开即用，离线也能随时记录。在上方速记栏输入 <code>#项目</code>{" "}
              <code>@联系人</code> <code>!待办</code> 即可一条成型，换机时一键备份即可。
            </p>
            <div className="welcome-actions">
              <button type="button" className="primary" onClick={() => compose()}>
                <Plus size={17} />
                记下第一笔
              </button>
              <button type="button" className="secondary" onClick={() => setBackupOpen(true)}>
                <Upload size={16} />
                从备份恢复
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDemo(true);
                  showToast("已切换到示例工作台，不会影响本机数据");
                }}
              >
                <Sparkles size={16} />
                先看示例
              </button>
            </div>
          </div>
        );
      }
      return <Empty>{options?.emptyText || "从「记一笔」写下第一条工作进展。"}</Empty>;
    }

    const groups = groupEntriesByDay(items, timeZone);
    const hl = options?.highlightQuery || "";

    return (
      <div className={`day-groups${density === "compact" ? " is-compact" : ""}`}>
        {groups.map((group) => {
          const heading = dayGroupHeading(group.day, activeNow, timeZone);
          return (
            <div key={group.day} className="day-group">
              <div className="day-divider">
                <div className="day-divider-label">
                  <strong>{heading.primary}</strong>
                  <span>{heading.secondary}</span>
                  <small className="count">{group.items.length}</small>
                </div>
                {options?.allowAddOnDay && (
                  <button
                    type="button"
                    className="day-add-btn"
                    onClick={() =>
                      compose({
                        dateKey: group.day,
                        project: options.projectForAdd,
                        person: options.personForAdd,
                      })
                    }
                  >
                    <Plus size={14} />
                    {group.day === today ? "记一条" : "补记"}
                  </button>
                )}
              </div>
              <ul className="timeline">
                {group.items.map((row) => {
                  const avatarSeed = row.person || row.project || "记";
                  const pTone = row.project
                    ? (projectToneMap.get(row.project) ?? toneForName(row.project))
                    : 0;
                  return (
                    <li key={row.id}>
                      <div className="timeline-node">
                        <span className={`avatar tone-${toneForName(avatarSeed)}`}>
                          {avatarSeed.slice(0, 1)}
                        </span>
                      </div>
                      <div className="entry-copy">
                        <div className="entry-meta">
                          {row.person ? (
                            <button
                              type="button"
                              className="person-link"
                              onClick={() => navigate("联系人", row.person)}
                            >
                              <HighlightMatch text={row.person} query={hl} />
                            </button>
                          ) : (
                            <b>个人记录</b>
                          )}
                          {row.project && !options?.hideProject && (
                            <button
                              type="button"
                              className={`project-tag tone-${pTone}`}
                              onClick={() => navigate("项目", row.project)}
                            >
                              <HighlightMatch text={row.project} query={hl} />
                            </button>
                          )}
                          <time>{formatTimeHM(row.created, timeZone)}</time>
                        </div>
                        <p className="entry-body">
                          <HighlightMatch text={row.body} query={hl} />
                        </p>
                        {row.action && (
                          <button
                            type="button"
                            className={`entry-action${row.done ? " is-done" : ""}`}
                            onClick={() => void toggleDone(row)}
                            title={row.done ? "点击恢复跟进" : "点击标记完成"}
                          >
                            <CircleCheck size={14} />
                            <span className="entry-action-tag">
                              {row.done ? "已完成" : "下一步"}
                            </span>
                            <span>
                              <HighlightMatch text={row.action} query={hl} />
                              {row.due && !row.done
                                ? `（${dayLabel(row.due, activeNow, timeZone)}）`
                                : ""}
                            </span>
                          </button>
                        )}
                      </div>
                      <div className="entry-hover-actions">
                        {!row.action && (
                          <button
                            type="button"
                            className="icon-button entry-quick-btn"
                            title="补充下一步跟进"
                            aria-label="补充下一步跟进"
                            onClick={() => compose({ record: row, expandFollow: true })}
                          >
                            <CircleCheck size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-button entry-quick-btn hide-sm"
                          title="复制记录内容"
                          aria-label="复制记录内容"
                          onClick={async () => {
                            const ok = await copyPlainText(row.body);
                            showToast(ok ? "已复制记录内容" : "复制失败");
                          }}
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-button edit"
                          title="编辑记录"
                          aria-label={`编辑记录 ${row.body.slice(0, 12)}`}
                          onClick={() => compose({ record: row })}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    );
  }

  const masthead = hydrated
    ? formatMastheadMeta(activeNow, timeZone)
    : { year: "", month: 0, day: 0, weekday: "", greeting: "" };

  const currentExportDefaultRange: ExportRange =
    dateFilter === "today"
      ? "today"
      : dateFilter === "date"
        ? "date"
        : dateFilter === "month"
          ? "month"
          : dateFilter === "all"
            ? "all"
            : "week";

  const selectedProjectRows = selectedProject
    ? rows.filter((r) => r.project === selectedProject.name)
    : [];
  const selectedProjectActiveTasks = selectedProjectRows
    .filter((r) => r.action && !r.done)
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || orderEntries(a, b));
  const selectedProjectDoneTasks = selectedProjectRows
    .filter((r) => r.action && r.done)
    .sort((a, b) => (b.doneAt ?? b.updated) - (a.doneAt ?? a.updated));
  const selectedProjectPeople = selectedProject
    ? extractRelatedPeople(rows, selectedProject.name)
    : [];
  const selectedProjectTaskTotal = selectedProject
    ? selectedProject.activeCount + selectedProject.doneCount
    : 0;
  const selectedProjectProgressPct =
    selectedProject && selectedProjectTaskTotal > 0
      ? Math.round((selectedProject.doneCount / selectedProjectTaskTotal) * 100)
      : 0;

  const selectedPersonRows = selectedPerson
    ? rows.filter((r) => r.person === selectedPerson.name)
    : [];
  const selectedPersonActiveTasks = selectedPersonRows
    .filter((r) => r.action && !r.done)
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || orderEntries(a, b));
  const selectedPersonProjects = selectedPerson
    ? extractRelatedProjects(rows, selectedPerson.name)
    : [];

  const renameTarget = renameProjectName
    ? allProjects.find((p) => p.name === renameProjectName) || null
    : null;

  const totalFocusTasks = activeTasks.length + doneTodayCount;

  return (
    <div className="app-root">
      {/* Full-bleed living Nordic landscape backdrop with smooth two-layer crossfade */}
      <div className="scene-stage" aria-hidden="true">
        {prevScene && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={sceneImageUrl(prevScene)}
            alt=""
            className="scene-photo-prev"
            style={{ objectPosition: prevScene.objectPosition }}
          />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={activeScene.id}
          src={sceneImageUrl(activeScene)}
          alt=""
          className="scene-photo"
          style={{ objectPosition: activeScene.objectPosition }}
          fetchPriority="high"
        />
        <div className="scene-veil" />
      </div>

      {/* Floating Glass Top Navigation */}
      <header className="top-nav">
        <div className="top-nav-inner">
          <div className="nav-left">
            <button
              type="button"
              className="brand-link"
              aria-label="行记首页"
              onClick={() => navigate("今天")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ICON_SRC} alt="" width={28} height={28} />
              <span className="brand-word">行记</span>
            </button>
            {(demo || offline) && (
              <span className={`mode-chip${demo ? " is-demo" : ""}`}>
                {offline ? "离线" : "示例"}
              </span>
            )}

            <nav className="nav-tabs desktop-only-flex" aria-label="主要导航">
              {NAV_TABS.map(({ label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  aria-current={tab === label && !searching ? "page" : undefined}
                  onClick={() => navigate(label)}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                  {label === "今天" && activeTasks.length > 0 && (
                    <em className={`nav-count${overdueTaskCount > 0 ? " is-urgent" : ""}`}>
                      {activeTasks.length}
                    </em>
                  )}
                  {label === "项目" && projectStatusCounts.active > 0 && (
                    <em className="nav-count">{projectStatusCounts.active}</em>
                  )}
                </button>
              ))}
            </nav>
          </div>

          <div className="nav-right">
            <button
              type="button"
              className={`scene-trigger${sceneAutoRotate ? " is-rotating" : ""}`}
              title={
                sceneAutoRotate
                  ? `北欧实景 · 定时轮换已开启（${rotateOption.label}）(B)`
                  : "切换 6 张北欧实景背景 (B)"
              }
              aria-label="切换北欧实景背景"
              onClick={() => setScenePickerOpen(true)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sceneImageUrl(activeScene)}
                alt=""
                width={24}
                height={16}
                style={{ objectPosition: activeScene.objectPosition }}
              />
              <span className="hide-sm">{activeScene.name}</span>
              {sceneAutoRotate && <span className="scene-live-dot" aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="nav-search-btn hide-sm"
              aria-label="打开命令面板与搜索"
              onClick={() => setPaletteOpen(true)}
            >
              <Search size={14} />
              <span>搜索</span>
              <kbd>⌘K</kbd>
            </button>

            <button
              type="button"
              className="icon-button mobile-only-grid"
              aria-label="搜索与命令面板"
              onClick={() => setPaletteOpen(true)}
            >
              <Search size={18} />
            </button>

            <button
              type="button"
              className="icon-button"
              title="复盘与导出日报 (E)"
              aria-label="复盘与导出日报"
              onClick={() =>
                setExportConfig({
                  range: currentExportDefaultRange,
                  date: dateFilter === "date" ? pickedDate : undefined,
                  project: tab === "项目" && selectedProject ? selectedProject.name : undefined,
                })
              }
            >
              <Download size={17} />
            </button>

            <button
              type="button"
              className="icon-button"
              title="本机数据与备份换机"
              aria-label="本机数据与备份换机"
              onClick={() => setBackupOpen(true)}
            >
              <HardDrive size={17} />
            </button>

            <button
              type="button"
              className="icon-button"
              title={dark ? "切换浅色晨雾玻璃 (T)" : "切换深色暮色玻璃 (T)"}
              aria-label={dark ? "切换浅色晨雾玻璃" : "切换深色暮色玻璃"}
              onClick={toggleTheme}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <button
              type="button"
              className="primary nav-compose-btn desktop-only-flex"
              onClick={() => compose()}
            >
              <Plus size={16} />
              <span>记一笔</span>
              {hasNewDraft && (
                <span className="draft-indicator" title="有未保存草稿" aria-label="有未保存草稿">
                  草稿
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="stage-shell">
        <div className="page">
          {demo && (
            <div className="demo-strip" role="status">
              <span>当前在「示例工作台」中体验，修改不会写入你的本机记录。</span>
              <button
                type="button"
                onClick={() => {
                  setDemo(false);
                  setSelection("");
                  showToast("已返回本机工作台");
                }}
              >
                返回本机工作台
              </button>
            </div>
          )}

          {error && (
            <div className="error-bar" role="alert">
              <span>{error}</span>
              <button type="button" aria-label="关闭提示" onClick={() => setError("")}>
                <X size={15} />
              </button>
            </div>
          )}

          {!hydrated ? (
            <section className="glass-panel">
              <Empty>正在读取本机记录…</Empty>
            </section>
          ) : searching ? (
            <>
              <div className="scenic-page-head">
                <div>
                  <h1>搜索「{query}」</h1>
                  <p className="scenic-sub">按项目、联系人与全部时间线检索</p>
                </div>
                <div className="heading-actions">
                  <button
                    type="button"
                    className="secondary small-btn"
                    onClick={() => setPaletteOpen(true)}
                  >
                    <Search size={14} />
                    重新搜索
                  </button>
                  <button
                    type="button"
                    className="secondary small-btn"
                    onClick={() => setQuery("")}
                  >
                    返回工作台
                  </button>
                </div>
              </div>

              {(matchedProjectsForSearch.length > 0 || matchedPeopleForSearch.length > 0) && (
                <section className="glass-panel search-entities-panel">
                  {matchedProjectsForSearch.length > 0 && (
                    <div className="search-entity-group">
                      <span className="field-caption">匹配项目</span>
                      <div className="chip-row">
                        {matchedProjectsForSearch.map((p) => (
                          <button
                            key={p.name}
                            type="button"
                            className="chip small-chip"
                            onClick={() => navigate("项目", p.name)}
                          >
                            <i className={`dot-tone-${p.tone}`} />
                            <HighlightMatch text={p.name} query={query} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {matchedPeopleForSearch.length > 0 && (
                    <div className="search-entity-group">
                      <span className="field-caption">匹配联系人</span>
                      <div className="chip-row">
                        {matchedPeopleForSearch.map((p) => (
                          <button
                            key={p.name}
                            type="button"
                            className="chip small-chip"
                            onClick={() => navigate("联系人", p.name)}
                          >
                            <Users size={12} />
                            <HighlightMatch text={p.name} query={query} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              <section className="glass-panel">
                <SectionHeading icon={Search} label="匹配记录" count={searchMatches.length} />
                {renderGroupedTimeline(searchMatches, {
                  emptyText: "没有找到匹配的记录。",
                  highlightQuery: query,
                })}
              </section>
            </>
          ) : tab === "今天" ? (
            <>
              {/* Hallmark Dusk Open-Sky Hero Stage: Left Scenic Type + Capture | Right Floating Smoked Glass Tasks */}
              <section className="hero-stage" aria-label="今日概览">
                <div className="hero-copy">
                  <div className="hero-date-block">
                    <h1 className="hero-date">
                      <span className="num">{masthead.month}</span>
                      <span className="unit">月</span>
                      <span className="num">{masthead.day}</span>
                      <span className="unit">日</span>
                    </h1>
                    <div className="hero-meta-line">
                      <span>{masthead.greeting}</span>
                      <span className="meta-sep" aria-hidden="true" />
                      <span>
                        {masthead.year} 年 {masthead.weekday}
                      </span>
                      {offline && (
                        <span className="offline-pill">
                          <WifiOff size={12} /> 离线可用
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Ruled Tally (Hallmark Dusk pattern: figures in one clean ruled row, never boxed stat tiles) */}
                  <div className="hero-tally" role="group" aria-label="今日核心指标">
                    <button
                      type="button"
                      className={`tally-item${dateFilter === "today" ? " is-active" : ""}`}
                      onClick={() => {
                        setDateFilter("today");
                        setTimelineProjectFilter("");
                        setMobileTodayPane("timeline");
                        timelineSectionRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        });
                      }}
                    >
                      <strong>{todayCount}</strong>
                      <span>今日记录</span>
                    </button>
                    <button
                      type="button"
                      className={`tally-item${overdueTaskCount > 0 ? " is-alert" : ""}`}
                      onClick={() => {
                        setTaskFilter("待跟进");
                        setMobileTodayPane("tasks");
                        tasksSectionRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        });
                      }}
                    >
                      <strong>
                        {activeTasks.length}
                        {overdueTaskCount > 0 && (
                          <em className="tally-overdue">逾期 {overdueTaskCount}</em>
                        )}
                      </strong>
                      <span>待跟进</span>
                    </button>
                    <button
                      type="button"
                      className="tally-item"
                      onClick={() => navigate("项目")}
                    >
                      <strong>{projectStatusCounts.active}</strong>
                      <span>进行中项目</span>
                    </button>
                    {totalFocusTasks > 0 && (
                      <div className="tally-item is-static">
                        <strong>
                          {doneTodayCount}/{totalFocusTasks}
                        </strong>
                        <span>今日推进</span>
                      </div>
                    )}
                  </div>

                  <div className="hero-capture-wrap">
                    <QuickCapture
                      projects={allProjects}
                      people={allPeople.map((p) => p.name)}
                      today={today}
                      onSubmit={(values) => handleQuickCaptureSubmit(values)}
                      onExpandEditor={({ body, project, person }) =>
                        compose({ body, project, person })
                      }
                    />
                  </div>
                </div>

                {/* Desktop Right Floating Smoked-Glass Follow-ups Card (exact Hallmark Dusk hero anchor) */}
                <section
                  ref={tasksSectionRef}
                  className="glass-panel hero-tasks-card desktop-only-block"
                  aria-label="跟进事项"
                >
                  <div className="panel-head">
                    <SectionHeading
                      icon={ClipboardList}
                      label="跟进事项"
                      count={displayedTasks.length}
                      badge={
                        taskFilter === "待跟进" && overdueTaskCount > 0
                          ? `逾期 ${overdueTaskCount}`
                          : undefined
                      }
                    />
                    <div className="segments">
                      {(["待跟进", "已完成"] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          aria-pressed={s === taskFilter}
                          onClick={() => setTaskFilter(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  {taskFilter === "待跟进" && activeTasks.length > 0 && (
                    <div className="task-subfilter" role="group" aria-label="按责任人筛选">
                      {(
                        [
                          ["all", "全部"],
                          ["self", "我来处理"],
                          ["wait", "等对方回复"],
                        ] as const
                      ).map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          className="chip small-chip"
                          aria-pressed={taskOwnerFilter === k}
                          onClick={() => setTaskOwnerFilter(k)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="hero-tasks-scroll">
                    {renderTaskList(
                      displayedTasks,
                      taskFilter === "已完成"
                        ? "还没有已完成的跟进。"
                        : taskOwnerFilter !== "all"
                          ? "该分类下暂无待跟进事项。"
                          : "目前没有待跟进的事项，此刻很从容。",
                      false,
                      true,
                    )}
                  </div>
                </section>
              </section>

              {/* Mobile-only Today Pane Switcher */}
              <div className="mobile-today-tabs" role="tablist" aria-label="今日视图切换">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTodayPane === "timeline"}
                  onClick={() => setMobileTodayPane("timeline")}
                >
                  <span>工作进展</span>
                  <em>{filteredTodayRows.length}</em>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTodayPane === "tasks"}
                  onClick={() => setMobileTodayPane("tasks")}
                >
                  <span>跟进事项</span>
                  <em className={overdueTaskCount > 0 ? "is-urgent" : ""}>{activeTasks.length}</em>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTodayPane === "projects"}
                  onClick={() => setMobileTodayPane("projects")}
                >
                  <span>重点项目</span>
                  <em>{focusProjects.length}</em>
                </button>
              </div>

              {mobileTodayPane === "timeline" && urgentTaskCount > 0 && (
                <button
                  type="button"
                  className={`mobile-urgent-banner${overdueTaskCount > 0 ? " is-overdue" : ""}`}
                  onClick={() => {
                    setTaskFilter("待跟进");
                    setMobileTodayPane("tasks");
                  }}
                >
                  <AlertCircle size={15} />
                  <span>
                    {overdueTaskCount > 0
                      ? `有 ${overdueTaskCount} 项已逾期，共 ${urgentTaskCount} 项需优先跟进`
                      : `今天有 ${urgentTaskCount} 项待跟进事项`}
                  </span>
                  <ChevronRight size={15} />
                </button>
              )}

              {/* Mobile-only Follow-ups Pane */}
              {mobileTodayPane === "tasks" && (
                <section className="glass-panel mobile-only-block">
                  <div className="panel-head">
                    <SectionHeading
                      icon={ClipboardList}
                      label="跟进事项"
                      count={displayedTasks.length}
                      badge={
                        taskFilter === "待跟进" && overdueTaskCount > 0
                          ? `逾期 ${overdueTaskCount}`
                          : undefined
                      }
                    />
                    <div className="segments">
                      {(["待跟进", "已完成"] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          aria-pressed={s === taskFilter}
                          onClick={() => setTaskFilter(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  {taskFilter === "待跟进" && activeTasks.length > 0 && (
                    <div className="task-subfilter" role="group" aria-label="按责任人筛选">
                      {(
                        [
                          ["all", "全部"],
                          ["self", "我来处理"],
                          ["wait", "等对方回复"],
                        ] as const
                      ).map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          className="chip small-chip"
                          aria-pressed={taskOwnerFilter === k}
                          onClick={() => setTaskOwnerFilter(k)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  {renderTaskList(
                    displayedTasks,
                    taskFilter === "已完成"
                      ? "还没有已完成的跟进。"
                      : taskOwnerFilter !== "all"
                        ? "该分类下暂无待跟进事项。"
                        : "目前没有待跟进的事项，此刻很从容。",
                    false,
                    true,
                  )}
                </section>
              )}

              {/* Lower Smoked-Glass Workspace Deck */}
              <div className={`workspace-deck mobile-pane-${mobileTodayPane}`}>
                <section ref={timelineSectionRef} className="glass-panel today-timeline-panel">
                  <div className="panel-head">
                    <SectionHeading
                      icon={MessageSquareText}
                      label="工作进展"
                      count={filteredTodayRows.length}
                    />
                    <div className="records-toolbar">
                      <div className="segments" role="group" aria-label="按时间筛选记录">
                        {DATE_FILTERS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={dateFilter === opt.value}
                            onClick={() => setDateFilter(opt.value)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="icon-button density-btn hide-sm"
                        title={density === "compact" ? "切换为舒适视图" : "切换为紧凑视图"}
                        aria-label={density === "compact" ? "切换为舒适视图" : "切换为紧凑视图"}
                        onClick={toggleDensity}
                      >
                        {density === "compact" ? (
                          <LayoutList size={15} />
                        ) : (
                          <AlignJustify size={15} />
                        )}
                      </button>
                    </div>
                  </div>

                  {railProjects.length > 0 && rows.length > 0 && (
                    <div
                      className="timeline-project-bar chip-row scroll-chips"
                      role="group"
                      aria-label="按项目筛选进展"
                    >
                      <button
                        type="button"
                        className="chip small-chip"
                        aria-pressed={timelineProjectFilter === ""}
                        onClick={() => setTimelineProjectFilter("")}
                      >
                        全部项目
                      </button>
                      {railProjects.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          className="chip small-chip"
                          aria-pressed={timelineProjectFilter === p.name}
                          onClick={() =>
                            setTimelineProjectFilter((cur) => (cur === p.name ? "" : p.name))
                          }
                        >
                          <i className={`dot-tone-${p.tone}`} />
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}

                  {dateFilter === "date" && (
                    <div className="date-stepper">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="前一天"
                        onClick={() => setPickedDate((d) => shiftDayKey(d, -1))}
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <input
                        type="date"
                        aria-label="选择查看日期"
                        value={pickedDate}
                        onChange={(e) => e.target.value && setPickedDate(e.target.value)}
                      />
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="后一天"
                        onClick={() => setPickedDate((d) => shiftDayKey(d, 1))}
                      >
                        <ChevronRight size={18} />
                      </button>
                      {pickedDate !== today && (
                        <button
                          type="button"
                          className="chip small-chip"
                          onClick={() => setPickedDate(today)}
                        >
                          回今天
                        </button>
                      )}
                      <button
                        type="button"
                        className="chip-action"
                        onClick={() => compose({ dateKey: pickedDate })}
                      >
                        <Plus size={14} />
                        补记这天
                      </button>
                    </div>
                  )}

                  {renderGroupedTimeline(filteredTodayRows, {
                    allowAddOnDay: true,
                    projectForAdd: timelineProjectFilter || undefined,
                    welcomeWhenGlobalEmpty: !timelineProjectFilter,
                    emptyText: timelineProjectFilter
                      ? `项目「${timelineProjectFilter}」在当前时间范围内暂无记录。`
                      : dateFilter === "today"
                        ? "今天还没有写进展，可在上方速记栏直接回车记下第一条。"
                        : dateFilter === "date"
                          ? `${pickedDate} 暂无记录，可以点上方「补记这天」补录。`
                          : "当前时间范围内暂无记录，可以切换到「全部」查看历史。",
                  })}
                </section>

                <div className="deck-side">
                  <section className="glass-panel projects-panel today-projects-panel">
                    <div className="panel-head">
                      <SectionHeading icon={Folder} label="重点项目" count={focusProjects.length} />
                      <button
                        type="button"
                        className="subtle-link"
                        onClick={() => navigate("项目")}
                      >
                        全部项目
                      </button>
                    </div>
                    {focusProjects.length ? (
                      <ul>
                        {focusProjects.map((p) => (
                          <li key={p.name}>
                            <button type="button" onClick={() => navigate("项目", p.name)}>
                              <span className={`folder tone-${p.tone}`}>
                                <Folder size={17} />
                              </span>
                              <span className="proj-card-copy">
                                <span className="proj-card-head">
                                  <strong>{p.name}</strong>
                                  {p.pinned && (
                                    <Pin size={12} className="pin-icon" aria-label="置顶" />
                                  )}
                                  {p.status === "paused" && (
                                    <span className="status-tag paused">暂停</span>
                                  )}
                                </span>
                                <small>
                                  {p.nextAction || p.summary || `共 ${p.totalCount} 条记录`}
                                </small>
                              </span>
                              <span className="proj-card-meta">
                                {p.activeCount > 0 && (
                                  <span
                                    className={`task-count-pill${p.overdueCount > 0 ? " overdue" : ""}`}
                                  >
                                    {p.activeCount} 待办
                                  </span>
                                )}
                                <small>
                                  {dayLabel(dayKey(p.lastActivity, timeZone), activeNow, timeZone)}
                                </small>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <Empty>在速记栏写 #项目名，或在「项目」页新建第一个项目。</Empty>
                    )}
                  </section>

                  {renderWeekWidget()}
                  {renderSceneStripPanel()}
                </div>
              </div>
            </>
          ) : tab === "项目" ? (
            <>
              <div className="scenic-page-head">
                <div>
                  <h1>项目进展</h1>
                  <p className="scenic-sub">
                    进行中 {projectStatusCounts.active} 个，共 {projectStatusCounts.all} 个项目
                  </p>
                </div>
                <div className="heading-actions desktop-only-flex">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setNewProjectOpen(true)}
                  >
                    <FolderPlus size={16} />
                    新建项目
                  </button>
                  <button type="button" className="primary" onClick={() => compose()}>
                    <Plus size={17} />
                    记一笔
                  </button>
                </div>
              </div>

              <div className="browse">
                <section className="glass-panel list-panel">
                  <div className="panel-head">
                    <SectionHeading icon={Folder} label="项目列表" count={visibleProjects.length} />
                    <button
                      type="button"
                      className="icon-button mobile-only-grid"
                      aria-label="新建项目"
                      onClick={() => setNewProjectOpen(true)}
                    >
                      <FolderPlus size={18} />
                    </button>
                  </div>

                  {allProjects.length >= 5 && (
                    <div className="list-search-box">
                      <Search size={14} />
                      <input
                        type="text"
                        aria-label="筛选项目"
                        placeholder="筛选项目名称…"
                        value={projectSearch}
                        onChange={(e) => setProjectSearch(e.target.value)}
                      />
                      {projectSearch && (
                        <button
                          type="button"
                          aria-label="清空项目筛选"
                          onClick={() => setProjectSearch("")}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  )}

                  <div className="filter-pills" role="group" aria-label="按项目状态筛选">
                    {(
                      [
                        ["active", "进行中"],
                        ["paused", "暂停"],
                        ["archived", "归档"],
                        ["all", "全部"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className="chip small-chip"
                        aria-pressed={projectFilter === key}
                        onClick={() => setProjectFilter(key)}
                      >
                        {label}
                        <span>{projectStatusCounts[key]}</span>
                      </button>
                    ))}
                  </div>

                  {visibleProjects.length ? (
                    <div className="entity-list">
                      {visibleProjects.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          className="entity"
                          aria-pressed={selectedProject?.name === p.name}
                          onClick={() => setSelection(p.name)}
                        >
                          <span className="entity-main">
                            <i className={`dot-tone-${p.tone}`} />
                            <span className="entity-name">{p.name}</span>
                            {p.pinned && <Pin size={12} className="pin-icon" aria-label="已置顶" />}
                          </span>
                          <span className="entity-badges">
                            {p.activeCount > 0 && (
                              <span className={`mini-pill${p.overdueCount > 0 ? " overdue" : ""}`}>
                                {p.activeCount}
                              </span>
                            )}
                            {projectFilter === "all" && p.status !== "active" && (
                              <span
                                className={`status-dot ${p.status}`}
                                title={PROJECT_STATUS_LABELS[p.status]}
                              />
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <Empty>
                      {projectSearch
                        ? "没有匹配的项目。"
                        : projectFilter === "archived"
                          ? "还没有已归档的项目。"
                          : projectFilter === "paused"
                            ? "当前没有暂停中的项目。"
                            : "还没有进行中的项目，点「新建项目」或在记录里填写项目名。"}
                    </Empty>
                  )}
                </section>

                <section className="glass-panel detail-panel">
                  {selectedProject ? (
                    <>
                      <div className="detail-top">
                        <div className="detail-header">
                          <span className={`folder tone-${selectedProject.tone}`}>
                            {selectedProject.status === "archived" ? (
                              <Archive size={20} />
                            ) : (
                              <FolderOpen size={20} />
                            )}
                          </span>
                          <div className="detail-title-wrap">
                            <div className="detail-title-row">
                              <h2>{selectedProject.name}</h2>
                              {selectedProject.pinned && <span className="pin-pill">置顶</span>}
                            </div>
                            <div className="detail-stats">
                              <span>待跟进 {selectedProject.activeCount}</span>
                              {selectedProject.overdueCount > 0 && (
                                <span className="stat-overdue">
                                  逾期 {selectedProject.overdueCount}
                                </span>
                              )}
                              <span>已完成 {selectedProject.doneCount}</span>
                              <span>记录 {selectedProject.totalCount}</span>
                              <span>
                                更新于{" "}
                                {dayLabel(
                                  dayKey(selectedProject.lastActivity, timeZone),
                                  activeNow,
                                  timeZone,
                                )}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="detail-actions">
                          <select
                            aria-label="项目状态"
                            className={`status-select ${selectedProject.status}`}
                            value={selectedProject.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as ProjectStatus;
                              void handleUpdateProject(
                                selectedProject,
                                { status: nextStatus },
                                `状态已改为「${PROJECT_STATUS_LABELS[nextStatus]}」`,
                              );
                            }}
                          >
                            <option value="active">进行中</option>
                            <option value="paused">暂停</option>
                            <option value="archived">已归档</option>
                          </select>
                          <button
                            type="button"
                            className={`chip-action${selectedProject.pinned ? " active" : ""}`}
                            aria-pressed={selectedProject.pinned}
                            onClick={() =>
                              void handleUpdateProject(
                                selectedProject,
                                { pinned: !selectedProject.pinned },
                                selectedProject.pinned ? "已取消置顶" : "已置顶到首页",
                              )
                            }
                          >
                            <Pin size={14} />
                            <span>{selectedProject.pinned ? "已置顶" : "置顶"}</span>
                          </button>
                          <button
                            type="button"
                            className="chip-action"
                            onClick={() => setRenameProjectName(selectedProject.name)}
                          >
                            <Pencil size={14} />
                            <span>重命名</span>
                          </button>
                          <button
                            type="button"
                            className="chip-action"
                            onClick={() =>
                              setExportConfig({ range: "all", project: selectedProject.name })
                            }
                          >
                            <Download size={14} />
                            <span>导出</span>
                          </button>
                          <button
                            type="button"
                            className="icon-button danger-icon"
                            aria-label="删除项目"
                            title="删除项目"
                            onClick={() =>
                              setConfirmDeleteFor((v) =>
                                v === selectedProject.name ? null : selectedProject.name,
                              )
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {selectedProjectTaskTotal > 0 && (
                        <div className="project-progress-bar-wrap">
                          <div className="project-progress-meta">
                            <span>跟进完成进度</span>
                            <strong>
                              {selectedProject.doneCount} / {selectedProjectTaskTotal}（
                              {selectedProjectProgressPct}%）
                            </strong>
                          </div>
                          <div
                            className="project-progress-track"
                            role="progressbar"
                            aria-valuenow={selectedProjectProgressPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className="project-progress-fill"
                              style={{ transform: `scaleX(${selectedProjectProgressPct / 100})` }}
                            />
                          </div>
                        </div>
                      )}

                      {confirmDeleteProject && (
                        <div className="confirm-banner" role="alert">
                          <span>
                            {selectedProject.totalCount > 0
                              ? `该项目有 ${selectedProject.totalCount} 条记录。删除后记录会保留但解除项目关联（推荐优先改为「已归档」）。`
                              : `确定删除空项目「${selectedProject.name}」吗？`}
                          </span>
                          <div className="confirm-banner-actions">
                            <button
                              type="button"
                              className="secondary small-btn"
                              onClick={() => setConfirmDeleteFor(null)}
                            >
                              取消
                            </button>
                            {selectedProject.totalCount > 0 &&
                              selectedProject.status !== "archived" && (
                                <button
                                  type="button"
                                  className="secondary small-btn"
                                  onClick={() => {
                                    setConfirmDeleteFor(null);
                                    void handleUpdateProject(
                                      selectedProject,
                                      { status: "archived" },
                                      "已归档项目",
                                    );
                                  }}
                                >
                                  改为归档
                                </button>
                              )}
                            <button
                              type="button"
                              className="danger-btn small-btn"
                              onClick={() =>
                                void handleDeleteProject(
                                  selectedProject,
                                  selectedProject.totalCount > 0,
                                )
                              }
                            >
                              确认删除
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="summary-bar">
                        {editingSummary ? (
                          <form
                            className="summary-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              setEditingSummaryFor(null);
                              const next = summaryDraft.trim();
                              if (next !== selectedProject.summary) {
                                void handleUpdateProject(
                                  selectedProject,
                                  { summary: next },
                                  "项目现状已更新",
                                );
                              }
                            }}
                          >
                            <input
                              autoFocus
                              maxLength={300}
                              placeholder="写一句当前阶段或关键结论…"
                              value={summaryDraft}
                              onChange={(e) => setSummaryDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") setEditingSummaryFor(null);
                              }}
                            />
                            <button type="submit" className="primary small-btn">
                              保存
                            </button>
                            <button
                              type="button"
                              className="secondary small-btn"
                              onClick={() => setEditingSummaryFor(null)}
                            >
                              取消
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            className={`summary-display${selectedProject.summary ? "" : " is-placeholder"}`}
                            onClick={() => {
                              setSummaryDraft(selectedProject.summary);
                              setEditingSummaryFor(selectedProject.name);
                            }}
                          >
                            <span>
                              {selectedProject.summary || "点击添加一句话现状 / 阶段目标…"}
                            </span>
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>

                      {selectedProjectPeople.length > 0 && (
                        <div className="related-links-row">
                          <span className="related-label">参与联系人</span>
                          <div className="chip-row scroll-chips">
                            {selectedProjectPeople.map((personName) => (
                              <button
                                key={personName}
                                type="button"
                                className="chip small-chip"
                                onClick={() => navigate("联系人", personName)}
                              >
                                <span
                                  className={`micro-avatar tone-${toneForName(personName)}`}
                                >
                                  {personName.slice(0, 1)}
                                </span>
                                {personName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="detail-inline-capture">
                        <QuickCapture
                          compact
                          projects={allProjects}
                          people={allPeople.map((p) => p.name)}
                          today={today}
                          lockedProject={selectedProject.name}
                          placeholder={`在「${selectedProject.name}」下快速记一条（@联系人 !待办）…`}
                          onSubmit={(values) => handleQuickCaptureSubmit(values)}
                          onExpandEditor={({ body, person }) =>
                            compose({ body, project: selectedProject.name, person })
                          }
                        />
                      </div>

                      {selectedProjectActiveTasks.length > 0 && (
                        <div className="detail-tasks">
                          <h3>待跟进（{selectedProjectActiveTasks.length}）</h3>
                          {renderTaskList(selectedProjectActiveTasks, "", true)}
                        </div>
                      )}

                      {selectedProjectDoneTasks.length > 0 && (
                        <div className="detail-done-wrap">
                          <button
                            type="button"
                            className="follow-toggle compact-toggle"
                            aria-expanded={showProjectDone}
                            onClick={() =>
                              setShowDoneFor((v) =>
                                v === selectedProject.name ? null : selectedProject.name,
                              )
                            }
                          >
                            <ChevronDown size={15} className={showProjectDone ? "turned" : ""} />
                            已完成跟进（{selectedProjectDoneTasks.length}）
                          </button>
                          {showProjectDone && renderTaskList(selectedProjectDoneTasks, "", true)}
                        </div>
                      )}

                      <h3 className="timeline-heading">项目时间线</h3>
                      {renderGroupedTimeline(selectedProjectRows, {
                        hideProject: true,
                        allowAddOnDay: true,
                        projectForAdd: selectedProject.name,
                        emptyText: `「${selectedProject.name}」还没有进展记录，可在上方速记栏直接写下第一条。`,
                      })}
                    </>
                  ) : (
                    <Empty>选择或新建一个项目后，可以在这里跟踪状态、待办和时间线。</Empty>
                  )}
                </section>
              </div>
            </>
          ) : (
            <>
              <div className="scenic-page-head">
                <div>
                  <h1>联系人</h1>
                  <p className="scenic-sub">按人聚合沟通记录与待回复事项</p>
                </div>
                <div className="heading-actions desktop-only-flex">
                  <button type="button" className="primary" onClick={() => compose()}>
                    <Plus size={17} />
                    记一笔
                  </button>
                </div>
              </div>

              <div className="browse">
                <section className="glass-panel list-panel">
                  <SectionHeading icon={Users} label="联系人列表" count={allPeople.length} />
                  {allPeople.length ? (
                    <div className="entity-list">
                      {allPeople.map((person) => (
                        <button
                          key={person.name}
                          type="button"
                          className="entity"
                          aria-pressed={selectedPerson?.name === person.name}
                          onClick={() => setSelection(person.name)}
                        >
                          <span className="entity-main">
                            <span className={`mini-avatar tone-${toneForName(person.name)}`}>
                              {person.name.slice(0, 1)}
                            </span>
                            <span className="entity-name">{person.name}</span>
                          </span>
                          <span className="entity-badges">
                            {person.waitingCount > 0 && (
                              <span className="mini-pill wait-pill" title="等对方回复">
                                等{person.waitingCount}
                              </span>
                            )}
                            {person.activeCount > 0 && person.waitingCount === 0 && (
                              <span className="mini-pill">{person.activeCount}</span>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <Empty>在记录里填写联系人姓名（或输入 @姓名）即可自动聚合沟通记录。</Empty>
                  )}
                </section>

                <section className="glass-panel detail-panel">
                  {selectedPerson ? (
                    <>
                      <div className="detail-top">
                        <div className="detail-header">
                          <span className={`folder tone-${toneForName(selectedPerson.name)}`}>
                            <Users size={20} />
                          </span>
                          <div className="detail-title-wrap">
                            <h2>{selectedPerson.name}</h2>
                            <div className="detail-stats">
                              <span>待跟进 {selectedPerson.activeCount}</span>
                              {selectedPerson.waitingCount > 0 && (
                                <span className="stat-overdue">
                                  等对方回复 {selectedPerson.waitingCount}
                                </span>
                              )}
                              <span>沟通 {selectedPerson.totalCount} 次</span>
                              <span>
                                最近{" "}
                                {dayLabel(
                                  dayKey(selectedPerson.lastActivity, timeZone),
                                  activeNow,
                                  timeZone,
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="detail-actions">
                          <button
                            type="button"
                            className="chip-action"
                            onClick={() => compose({ person: selectedPerson.name })}
                          >
                            <Plus size={14} />
                            <span>完整记录</span>
                          </button>
                        </div>
                      </div>

                      {selectedPersonProjects.length > 0 && (
                        <div className="related-links-row">
                          <span className="related-label">协作项目</span>
                          <div className="chip-row scroll-chips">
                            {selectedPersonProjects.map((projName) => (
                              <button
                                key={projName}
                                type="button"
                                className="chip small-chip"
                                onClick={() => navigate("项目", projName)}
                              >
                                <i
                                  className={`dot-tone-${projectToneMap.get(projName) ?? toneForName(projName)}`}
                                />
                                {projName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="detail-inline-capture">
                        <QuickCapture
                          compact
                          projects={allProjects}
                          people={allPeople.map((p) => p.name)}
                          today={today}
                          lockedPerson={selectedPerson.name}
                          placeholder={`记下与「${selectedPerson.name}」的新沟通（#项目 !待办）…`}
                          onSubmit={(values) => handleQuickCaptureSubmit(values)}
                          onExpandEditor={({ body, project }) =>
                            compose({ body, project, person: selectedPerson.name })
                          }
                        />
                      </div>

                      {selectedPersonActiveTasks.length > 0 && (
                        <div className="detail-tasks">
                          <h3>待跟进（{selectedPersonActiveTasks.length}）</h3>
                          {renderTaskList(selectedPersonActiveTasks, "")}
                        </div>
                      )}

                      <h3 className="timeline-heading">沟通记录</h3>
                      {renderGroupedTimeline(selectedPersonRows, {
                        allowAddOnDay: true,
                        personForAdd: selectedPerson.name,
                      })}
                    </>
                  ) : (
                    <Empty>添加包含联系人的记录后，可以在这里按人回顾沟通与待回复事项。</Empty>
                  )}
                </section>
              </div>
            </>
          )}

          {/* Quiet Scenic Photo Credit & Utility Footer */}
          <footer className="stage-footer" data-credits="true">
            <div className="footer-credit">
              <span>
                实景：{activeScene.name}（{activeScene.location}） 摄影：{activeScene.photographer}{" "}
                / Pexels
              </span>
            </div>
            <div className="footer-actions">
              <button type="button" onClick={() => setScenePickerOpen(true)}>
                <ImageIcon size={13} />
                切换实景
              </button>
              <button type="button" onClick={() => setBackupOpen(true)}>
                <HardDrive size={13} />
                本机数据（{localRows.length}）
              </button>
              <button type="button" className="hide-sm" onClick={() => setShortcutsOpen(true)}>
                <Keyboard size={13} />
                快捷键
              </button>
            </div>
          </footer>
        </div>
      </main>

      {/* Mobile Floating Glass Navigation Dock */}
      <nav className="mobile-nav" aria-label="移动导航">
        {NAV_TABS.map(({ label, Icon }) => (
          <button
            key={label}
            type="button"
            aria-current={tab === label && !searching ? "page" : undefined}
            onClick={() => navigate(label)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
        <button type="button" className="mobile-add" onClick={() => compose()}>
          <Plus size={19} />
          <span>记一笔</span>
        </button>
      </nav>

      {toast && (
        <div className="toast" role="status">
          <CheckCheck size={16} />
          <span>{toast.message}</span>
          {toast.onUndo && toast.undoLabel && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                const fn = toast.onUndo;
                setToast(null);
                fn?.();
              }}
            >
              <RotateCcw size={13} />
              {toast.undoLabel}
            </button>
          )}
        </div>
      )}

      {paletteOpen && hydrated && (
        <CommandPalette
          rows={rows}
          projects={allProjects}
          people={allPeople}
          dark={dark}
          demo={demo}
          now={activeNow}
          timeZone={timeZone}
          initialQuery={query}
          onClose={() => setPaletteOpen(false)}
          onCompose={() => compose()}
          onNewProject={() => setNewProjectOpen(true)}
          onSelectProject={(name) => navigate("项目", name)}
          onSelectPerson={(name) => navigate("联系人", name)}
          onOpenEntry={(entry) => compose({ record: entry })}
          onOpenExport={(range) => setExportConfig({ range })}
          onOpenBackup={() => setBackupOpen(true)}
          onOpenScenes={() => setScenePickerOpen(true)}
          sceneAutoRotate={sceneAutoRotate}
          sceneRotateLabel={rotateOption.label}
          onToggleSceneRotate={() => handleToggleAutoRotate()}
          onToggleTheme={toggleTheme}
          onToggleDemo={() => {
            const next = !demo;
            setDemo(next);
            setSelection("");
            showToast(next ? "已切换到示例工作台" : "已返回本机工作台");
          }}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onSearchInPage={(term) => setQuery(term)}
        />
      )}

      {scenePickerOpen && hydrated && (
        <ScenePicker
          activeScene={activeScene}
          autoRotate={sceneAutoRotate}
          rotateInterval={sceneRotateInterval}
          onSelect={handleSelectScene}
          onToggleAutoRotate={handleToggleAutoRotate}
          onChangeInterval={handleChangeRotateInterval}
          onNextScene={handleNextScene}
          onClose={() => setScenePickerOpen(false)}
        />
      )}

      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}

      {draft && hydrated && (
        <Editor
          key={draft.id}
          draft={draft}
          projects={allProjects}
          people={allPeople.map((p) => p.name)}
          demo={demo}
          now={activeNow}
          timeZone={timeZone}
          onClose={() => {
            setDraft(null);
            syncDraftIndicator();
          }}
          onSave={saveRecord}
          onDelete={removeRecord}
          onDraftChange={syncDraftIndicator}
        />
      )}

      {exportConfig && hydrated && (
        <ExportDialog
          rows={rows}
          projects={projectMetas}
          initialRange={exportConfig.range}
          initialDate={exportConfig.date}
          initialProject={exportConfig.project}
          demo={demo}
          now={activeNow}
          timeZone={timeZone}
          onClose={() => setExportConfig(null)}
          onNotify={(msg) => showToast(msg)}
          onJsonExported={() => {
            if (!demo) void handleRecordBackupDone();
          }}
        />
      )}

      {backupOpen && hydrated && (
        <BackupDialog
          localRows={localRows}
          localProjects={localProjects}
          storageMode={storageMode}
          lastBackupAt={lastBackupAt}
          demo={demo}
          now={activeNow}
          timeZone={timeZone}
          onClose={() => setBackupOpen(false)}
          onToggleDemo={(next) => {
            setDemo(next);
            setSelection("");
            setBackupOpen(false);
            showToast(next ? "已切换到示例工作台" : "已返回本机工作台");
          }}
          onImport={handleImportBackup}
          onBackupExported={() => void handleRecordBackupDone()}
          onClearAll={handleClearLocalData}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {newProjectOpen && (
        <NewProjectDialog
          onClose={() => setNewProjectOpen(false)}
          onCreate={handleCreateProject}
        />
      )}

      {renameTarget && (
        <RenameProjectDialog
          currentName={renameTarget.name}
          existingNames={allProjects.map((p) => p.name)}
          recordCount={renameTarget.totalCount}
          onClose={() => setRenameProjectName(null)}
          onRename={(newName, merge) => handleRenameProject(renameTarget, newName, merge)}
        />
      )}
    </div>
  );
}
