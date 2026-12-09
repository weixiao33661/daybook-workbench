"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  CircleCheck,
  Download,
  Folder,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Keyboard,
  MessageSquareText,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import {
  dayKey,
  dayLabel,
  formatTimeHM,
  type Entry,
  type PersonSummary,
  type ProjectSummary,
} from "../lib/workbench";

type PaletteItem =
  | {
      id: string;
      group: "actions";
      label: string;
      hint?: string;
      shortcut?: string;
      icon: "plus" | "folder-plus" | "export" | "backup" | "theme" | "demo" | "shortcuts" | "search-all" | "tab-today" | "scene" | "scene-rotate";
      run: () => void;
    }
  | {
      id: string;
      group: "projects";
      project: ProjectSummary;
      run: () => void;
    }
  | {
      id: string;
      group: "people";
      person: PersonSummary;
      run: () => void;
    }
  | {
      id: string;
      group: "entries";
      entry: Entry;
      run: () => void;
    };

type Props = {
  rows: Entry[];
  projects: ProjectSummary[];
  people: PersonSummary[];
  dark: boolean;
  demo: boolean;
  now: number;
  timeZone: string;
  initialQuery?: string;
  onClose: () => void;
  onCompose: () => void;
  onNewProject: () => void;
  onSelectProject: (name: string) => void;
  onSelectPerson: (name: string) => void;
  onOpenEntry: (entry: Entry) => void;
  onOpenExport: (range: "today" | "week") => void;
  onOpenBackup: () => void;
  onOpenScenes: () => void;
  sceneAutoRotate: boolean;
  sceneRotateLabel: string;
  onToggleSceneRotate: () => void;
  onToggleTheme: () => void;
  onToggleDemo: () => void;
  onOpenShortcuts: () => void;
  onSearchInPage: (query: string) => void;
};

export function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q || !text) return <>{text}</>;
  const lower = text.toLocaleLowerCase();
  const target = q.toLocaleLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let idx = lower.indexOf(target, cursor);
  let key = 0;
  while (idx !== -1 && key < 12) {
    if (idx > cursor) parts.push(text.slice(cursor, idx));
    parts.push(
      <mark key={key++} className="search-hit">
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    cursor = idx + q.length;
    idx = lower.indexOf(target, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

const GROUP_LABELS: Record<PaletteItem["group"], string> = {
  actions: "快捷命令",
  projects: "项目",
  people: "联系人",
  entries: "工作记录",
};

export default function CommandPalette({
  rows,
  projects,
  people,
  dark,
  demo,
  now,
  timeZone,
  initialQuery = "",
  onClose,
  onCompose,
  onNewProject,
  onSelectProject,
  onSelectPerson,
  onOpenEntry,
  onOpenExport,
  onOpenBackup,
  onOpenScenes,
  sceneAutoRotate,
  sceneRotateLabel,
  onToggleSceneRotate,
  onToggleTheme,
  onToggleDemo,
  onOpenShortcuts,
  onSearchInPage,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => node?.close();
  }, []);

  const q = query.trim().toLocaleLowerCase();

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];

    const allActions: Array<Extract<PaletteItem, { group: "actions" }> & { keywords: string }> = [
      {
        id: "act-compose",
        group: "actions",
        label: "记一笔新进展",
        hint: "打开完整记录编辑器",
        shortcut: "N",
        icon: "plus",
        keywords: "记一笔 新建 记录 写 进展 compose new log",
        run: () => {
          onClose();
          onCompose();
        },
      },
      {
        id: "act-new-project",
        group: "actions",
        label: "新建项目",
        hint: "创建并置顶或配置项目状态",
        icon: "folder-plus",
        keywords: "新建项目 创建 项目 project create",
        run: () => {
          onClose();
          onNewProject();
        },
      },
      {
        id: "act-export-today",
        group: "actions",
        label: "导出今日日报",
        hint: "生成 Markdown 或群聊纯文本版",
        shortcut: "E",
        icon: "export",
        keywords: "导出 日报 收官 markdown 群聊 export today daily",
        run: () => {
          onClose();
          onOpenExport("today");
        },
      },
      {
        id: "act-export-week",
        group: "actions",
        label: "导出本周周报",
        hint: "按项目汇总本周工作进展与跟进",
        icon: "export",
        keywords: "导出 周报 weekly report",
        run: () => {
          onClose();
          onOpenExport("week");
        },
      },
      {
        id: "act-scene",
        group: "actions",
        label: "切换北欧实景背景",
        hint: "从 6 张北欧峡湾与极地风光中挑选或设置轮换频率",
        shortcut: "B",
        icon: "scene",
        keywords: "背景 实景 风景 北欧 壁纸 scene wallpaper background",
        run: () => {
          onClose();
          onOpenScenes();
        },
      },
      {
        id: "act-scene-rotate",
        group: "actions",
        label: sceneAutoRotate ? "关闭背景定时轮换" : "开启背景定时轮换",
        hint: sceneAutoRotate
          ? `当前为${sceneRotateLabel}自动切换，点击暂停并固定当前画面`
          : `开启后按${sceneRotateLabel}平滑轮换 6 张北欧实景`,
        icon: "scene-rotate",
        keywords: "轮换 定时 自动 切换 背景 开关 rotate timer slideshow auto",
        run: () => {
          onToggleSceneRotate();
          onClose();
        },
      },
      {
        id: "act-theme",
        group: "actions",
        label: dark ? "切换为浅色晨雾玻璃" : "切换为深色暮色玻璃",
        hint: "在北欧晨雾与暮色烟熏玻璃间切换",
        shortcut: "T",
        icon: "theme",
        keywords: "主题 深色 浅色 暮色 晨雾 玻璃 theme dark light",
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: "act-backup",
        group: "actions",
        label: "本机数据与换机备份",
        hint: "导出 JSON 备份或跨设备智能合并",
        icon: "backup",
        keywords: "备份 换机 导入 导出 json 存储 backup",
        run: () => {
          onClose();
          onOpenBackup();
        },
      },
      {
        id: "act-demo",
        group: "actions",
        label: demo ? "返回本机工作台" : "切换到示例工作台体验",
        hint: demo ? "切回你的本机真实数据" : "使用示例数据预览全部功能",
        icon: "demo",
        keywords: "示例 演示 本机 demo sample",
        run: () => {
          onClose();
          onToggleDemo();
        },
      },
      {
        id: "act-shortcuts",
        group: "actions",
        label: "查看键盘快捷键",
        hint: "桌面端全键盘高效操作指南",
        shortcut: "?",
        icon: "shortcuts",
        keywords: "快捷键 键盘 帮助 shortcuts help keyboard",
        run: () => {
          onClose();
          onOpenShortcuts();
        },
      },
    ];

    if (!q) {
      for (const act of allActions.slice(0, 6)) {
        out.push(act);
      }
      for (const p of projects.filter((x) => x.status !== "archived").slice(0, 4)) {
        out.push({
          id: `proj-${p.name}`,
          group: "projects",
          project: p,
          run: () => {
            onClose();
            onSelectProject(p.name);
          },
        });
      }
      for (const entry of rows.slice(0, 4)) {
        out.push({
          id: `entry-${entry.id}`,
          group: "entries",
          entry,
          run: () => {
            onClose();
            onOpenEntry(entry);
          },
        });
      }
      return out;
    }

    const matchedProjects = projects
      .filter(
        (p) =>
          p.name.toLocaleLowerCase().includes(q) || p.summary.toLocaleLowerCase().includes(q),
      )
      .slice(0, 5);

    const matchedPeople = people
      .filter((p) => p.name.toLocaleLowerCase().includes(q))
      .slice(0, 5);

    const matchedEntries = rows.filter((r) =>
      [r.body, r.project, r.person, r.action].some((v) => v.toLocaleLowerCase().includes(q)),
    );

    const matchedActions = allActions.filter(
      (a) =>
        a.label.toLocaleLowerCase().includes(q) ||
        (a.hint && a.hint.toLocaleLowerCase().includes(q)) ||
        a.keywords.toLocaleLowerCase().includes(q),
    );

    for (const p of matchedProjects) {
      out.push({
        id: `proj-${p.name}`,
        group: "projects",
        project: p,
        run: () => {
          onClose();
          onSelectProject(p.name);
        },
      });
    }
    for (const person of matchedPeople) {
      out.push({
        id: `person-${person.name}`,
        group: "people",
        person,
        run: () => {
          onClose();
          onSelectPerson(person.name);
        },
      });
    }
    for (const entry of matchedEntries.slice(0, 8)) {
      out.push({
        id: `entry-${entry.id}`,
        group: "entries",
        entry,
        run: () => {
          onClose();
          onOpenEntry(entry);
        },
      });
    }
    if (matchedEntries.length > 0) {
      out.push({
        id: "act-search-all",
        group: "actions",
        label: `在页面中查看全部 ${matchedEntries.length} 条匹配记录`,
        hint: `关键词「${query.trim()}」`,
        icon: "search-all",
        run: () => {
          const term = query.trim();
          onClose();
          onSearchInPage(term);
        },
      });
    }
    for (const act of matchedActions) {
      out.push(act);
    }

    return out;
  }, [
    q,
    query,
    rows,
    projects,
    people,
    dark,
    demo,
    onClose,
    onCompose,
    onNewProject,
    onSelectProject,
    onSelectPerson,
    onOpenEntry,
    onOpenExport,
    onOpenBackup,
    onOpenScenes,
    sceneAutoRotate,
    sceneRotateLabel,
    onToggleSceneRotate,
    onToggleTheme,
    onToggleDemo,
    onOpenShortcuts,
    onSearchInPage,
  ]);

  const safeIndex = items.length ? Math.min(activeIndex, items.length - 1) : 0;

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [safeIndex]);

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (event.key === "Enter" && items[safeIndex]) {
      event.preventDefault();
      items[safeIndex].run();
    }
  }

  function renderActionIcon(icon: Extract<PaletteItem, { group: "actions" }>["icon"]) {
    switch (icon) {
      case "plus":
        return <Plus size={16} />;
      case "folder-plus":
        return <FolderPlus size={16} />;
      case "export":
        return <Download size={16} />;
      case "backup":
        return <HardDrive size={16} />;
      case "theme":
        return dark ? <Sun size={16} /> : <Moon size={16} />;
      case "demo":
        return <Sparkles size={16} />;
      case "shortcuts":
        return <Keyboard size={16} />;
      case "search-all":
        return <ArrowRight size={16} />;
      case "tab-today":
        return <CalendarDays size={16} />;
      case "scene":
        return <ImageIcon size={16} />;
      case "scene-rotate":
        return <RefreshCw size={16} />;
    }
  }

  // Group items preserving order
  const sections = useMemo(() => {
    const out: Array<{ group: PaletteItem["group"]; entries: Array<{ item: PaletteItem; index: number }> }> = [];
    items.forEach((item, index) => {
      const last = out[out.length - 1];
      if (last && last.group === item.group) {
        last.entries.push({ item, index });
      } else {
        out.push({ group: item.group, entries: [{ item, index }] });
      }
    });
    return out;
  }, [items]);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog palette-dialog"
      aria-label="命令面板与全局搜索"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <div className="palette-input-row" onKeyDown={handleKeyDown}>
        <Search size={18} className="palette-search-icon" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-palette-list"
          aria-label="搜索记录、项目、联系人或命令"
          placeholder="搜索记录、项目、联系人，或输入命令（如 导出、主题）…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
        />
        {query && (
          <button
            type="button"
            className="icon-button"
            aria-label="清空输入"
            onClick={() => {
              setQuery("");
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
          >
            <X size={16} />
          </button>
        )}
        <kbd className="palette-esc hide-sm">ESC</kbd>
      </div>

      <div
        id="command-palette-list"
        ref={listRef}
        className="palette-list"
        role="listbox"
        aria-label="搜索与命令结果"
      >
        {sections.length === 0 ? (
          <div className="palette-empty">
            <p>没有找到与「{query.trim()}」匹配的项目、联系人或记录。</p>
            <button
              type="button"
              className="chip small-chip"
              onClick={() => {
                onClose();
                onCompose();
              }}
            >
              <Plus size={14} />
              新建一条记录
            </button>
          </div>
        ) : (
          sections.map((section) => (
            <div key={section.group} className="palette-section">
              <div className="palette-section-title">{GROUP_LABELS[section.group]}</div>
              {section.entries.map(({ item, index }) => {
                const selected = index === safeIndex;
                if (item.group === "actions") {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`palette-item${selected ? " is-active" : ""}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={item.run}
                    >
                      <span className="palette-item-icon">{renderActionIcon(item.icon)}</span>
                      <span className="palette-item-copy">
                        <strong>
                          <HighlightMatch text={item.label} query={query} />
                        </strong>
                        {item.hint && <small>{item.hint}</small>}
                      </span>
                      {item.shortcut && <kbd className="palette-kbd hide-sm">{item.shortcut}</kbd>}
                    </button>
                  );
                }

                if (item.group === "projects") {
                  const p = item.project;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`palette-item${selected ? " is-active" : ""}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={item.run}
                    >
                      <span className={`palette-item-icon tone-${p.tone}`}>
                        <Folder size={15} />
                      </span>
                      <span className="palette-item-copy">
                        <strong>
                          <HighlightMatch text={p.name} query={query} />
                        </strong>
                        {p.summary && (
                          <small>
                            <HighlightMatch text={p.summary} query={query} />
                          </small>
                        )}
                      </span>
                      <span className="palette-meta">
                        {p.activeCount > 0 ? `${p.activeCount} 待办` : `${p.totalCount} 条`}
                      </span>
                    </button>
                  );
                }

                if (item.group === "people") {
                  const person = item.person;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`palette-item${selected ? " is-active" : ""}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={item.run}
                    >
                      <span className="palette-item-icon">
                        <Users size={15} />
                      </span>
                      <span className="palette-item-copy">
                        <strong>
                          <HighlightMatch text={person.name} query={query} />
                        </strong>
                        <small>沟通 {person.totalCount} 次</small>
                      </span>
                      {person.waitingCount > 0 && (
                        <span className="mini-pill wait-pill">等回复 {person.waitingCount}</span>
                      )}
                    </button>
                  );
                }

                const e = item.entry;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`palette-item${selected ? " is-active" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={item.run}
                  >
                    <span className="palette-item-icon">
                      {e.action && !e.done ? <CircleCheck size={15} /> : <MessageSquareText size={15} />}
                    </span>
                    <span className="palette-item-copy">
                      <strong className="palette-entry-body">
                        <HighlightMatch text={e.body} query={query} />
                      </strong>
                      <small>
                        {[
                          e.project,
                          e.person,
                          e.action ? `${e.done ? "已完成" : "待跟进"}: ${e.action}` : "",
                        ]
                          .filter(Boolean)
                          .join(" / ") || "个人记录"}
                      </small>
                    </span>
                    <span className="palette-meta">
                      {dayLabel(dayKey(e.created, timeZone), now, timeZone)}{" "}
                      {formatTimeHM(e.created, timeZone)}
                    </span>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>

      <footer className="palette-foot hide-sm">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> 选择
        </span>
        <span>
          <kbd>↵</kbd> 打开 / 执行
        </span>
        <span>
          <kbd>ESC</kbd> 关闭
        </span>
      </footer>
    </dialog>
  );
}
