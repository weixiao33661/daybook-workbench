import {
  DEFAULT_TIMEZONE,
  PROJECT_STATUS_LABELS,
  dayKey,
  formatTimeHM,
  groupEntriesByDay,
  monthStartKey,
  orderEntries,
  shiftDayKey,
  weekStartKey,
  type Entry,
  type ProjectMeta,
} from "./workbench";

export type ExportRange = "today" | "week" | "last7" | "month" | "date" | "all";
export type ExportGroupBy = "project" | "day";
export type ExportStyle = "markdown" | "chat";

export type ExportOptions = {
  rows: Entry[];
  projects: ProjectMeta[];
  range: ExportRange;
  date?: string;
  project?: string;
  groupBy: ExportGroupBy;
  style?: ExportStyle;
  includeFollowUps?: boolean;
  now: number;
  timeZone?: string;
};

export type ReportStats = {
  entryCount: number;
  projectCount: number;
  pendingCount: number;
  completedCount: number;
};

export function getReportStats(options: ExportOptions): ReportStats {
  const tz = options.timeZone || DEFAULT_TIMEZONE;
  const { start, end } = resolveRangeBounds(options.range, options.now, tz, options.date);
  const filtered = filterEntriesForRange(
    options.rows,
    options.range,
    options.now,
    tz,
    options.date,
    options.project,
  );
  const projectNames = [...new Set(filtered.map((r) => r.project).filter(Boolean))];
  const completedCount = options.rows.filter((row) => {
    if (options.project && row.project !== options.project) return false;
    if (!row.action || !row.done) return false;
    if (!start && !end) return true;
    const refDay = dayKey(row.doneAt ?? row.updated ?? row.created, tz);
    return (!start || refDay >= start) && (!end || refDay <= end);
  }).length;
  const pendingCount = options.rows.filter((row) => {
    if (options.project && row.project !== options.project) return false;
    return Boolean(row.action && !row.done);
  }).length;

  return {
    entryCount: filtered.length,
    projectCount: projectNames.length,
    pendingCount,
    completedCount,
  };
}

export function resolveRangeBounds(
  range: ExportRange,
  now: number,
  timeZone = DEFAULT_TIMEZONE,
  date?: string,
): { start: string | null; end: string | null; label: string } {
  const today = dayKey(now, timeZone);
  switch (range) {
    case "today":
      return { start: today, end: today, label: `日报 · ${today}` };
    case "date": {
      const target = date || today;
      return { start: target, end: target, label: `记录 · ${target}` };
    }
    case "week": {
      const start = weekStartKey(today);
      return { start, end: today, label: `周报 · ${start} ~ ${today}` };
    }
    case "last7": {
      const start = shiftDayKey(today, -6);
      return { start, end: today, label: `近 7 天进展 · ${start} ~ ${today}` };
    }
    case "month": {
      const start = monthStartKey(today);
      return { start, end: today, label: `月报 · ${today.slice(0, 7)}` };
    }
    case "all":
      return { start: null, end: null, label: "全部工作记录" };
  }
}

export function filterEntriesForRange(
  rows: Entry[],
  range: ExportRange,
  now: number,
  timeZone = DEFAULT_TIMEZONE,
  date?: string,
  project?: string,
): Entry[] {
  const { start, end } = resolveRangeBounds(range, now, timeZone, date);
  return rows
    .filter((row) => {
      if (project && row.project !== project) return false;
      if (!start && !end) return true;
      const key = dayKey(row.created, timeZone);
      if (start && key < start) return false;
      if (end && key > end) return false;
      return true;
    })
    .slice()
    .sort(orderEntries);
}

function indentMultiline(text: string): string {
  const lines = text.split(/\r?\n/);
  if (lines.length <= 1) return text;
  return [lines[0], ...lines.slice(1).map((line) => (line ? `  ${line}` : ""))].join("\n");
}

function formatBullet(row: Entry, timeZone: string, showProject: boolean, showDate: boolean): string {
  const dateStr = showDate ? `${dayKey(row.created, timeZone)} ` : "";
  const timeStr = formatTimeHM(row.created, timeZone);
  const tags: string[] = [];
  if (showProject && row.project) tags.push(`[${row.project}]`);
  if (row.person) tags.push(`@${row.person}`);
  const prefix = tags.length ? `**${tags.join(" ")}** ` : "";
  let line = `- \`${dateStr}${timeStr}\` ${prefix}${indentMultiline(row.body)}`;
  if (row.action) {
    const owner = row.waiting ? `等${row.person || "对方"}回复` : "我来处理";
    const due = row.due ? ` · 截止 ${row.due}` : "";
    line += `\n  - ${row.done ? "[x] 已完成" : "[ ] 下一步"}：${row.action}（${owner}${due}）`;
  }
  return line;
}

export function buildMarkdownReport(options: ExportOptions): string {
  if (options.style === "chat") {
    return buildChatReport(options);
  }
  const tz = options.timeZone || DEFAULT_TIMEZONE;
  const includeFollowUps = options.includeFollowUps ?? true;
  const { start, end, label } = resolveRangeBounds(options.range, options.now, tz, options.date);
  const filtered = filterEntriesForRange(
    options.rows,
    options.range,
    options.now,
    tz,
    options.date,
    options.project,
  );
  const today = dayKey(options.now, tz);
  const metaMap = new Map(options.projects.map((p) => [p.name, p]));

  const title = options.project
    ? `# 项目进展 · ${options.project}${options.range === "all" ? "" : `（${label}）`}`
    : `# 行记${label}`;

  const projectNames = [...new Set(filtered.map((r) => r.project).filter(Boolean))];
  const completedInScope = options.rows.filter((row) => {
    if (options.project && row.project !== options.project) return false;
    if (!row.action || !row.done) return false;
    if (!start && !end) return true;
    const refDay = dayKey(row.doneAt ?? row.updated ?? row.created, tz);
    return (!start || refDay >= start) && (!end || refDay <= end);
  });
  const pendingInScope = options.rows
    .filter((row) => {
      if (options.project && row.project !== options.project) return false;
      return Boolean(row.action && !row.done);
    })
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || orderEntries(a, b));

  const lines: string[] = [
    title,
    "",
    `> 共 ${filtered.length} 条记录 · 涉及 ${projectNames.length} 个项目 · 待跟进 ${pendingInScope.length} 项 · 本期完成 ${completedInScope.length} 项`,
    "",
  ];

  if (options.project) {
    const meta = metaMap.get(options.project);
    if (meta) {
      lines.push(`- **状态**：${PROJECT_STATUS_LABELS[meta.status]}${meta.pinned ? " · 置顶" : ""}`);
      if (meta.summary) lines.push(`- **当前现状**：${meta.summary}`);
      lines.push("");
    }
  }

  if (filtered.length === 0) {
    lines.push("该时间范围内暂无工作记录。", "");
  } else if (options.groupBy === "project" && !options.project) {
    const buckets = new Map<string, Entry[]>();
    for (const row of filtered) {
      const key = row.project || "未归类 / 个人记录";
      const list = buckets.get(key);
      if (list) list.push(row);
      else buckets.set(key, [row]);
    }
    const orderedKeys = [...buckets.keys()].sort((a, b) => {
      if (a === "未归类 / 个人记录") return 1;
      if (b === "未归类 / 个人记录") return -1;
      const ma = metaMap.get(a);
      const mb = metaMap.get(b);
      return Number(mb?.pinned ?? false) - Number(ma?.pinned ?? false) || a.localeCompare(b, "zh-CN");
    });

    for (const key of orderedKeys) {
      const meta = metaMap.get(key);
      const statusSuffix = meta && meta.status !== "active" ? `（${PROJECT_STATUS_LABELS[meta.status]}）` : "";
      lines.push(`## ${key}${statusSuffix}`);
      if (meta?.summary) lines.push(`> ${meta.summary}`);
      lines.push("");
      const items = buckets.get(key) || [];
      for (const row of items) {
        lines.push(formatBullet(row, tz, false, options.range !== "today" && options.range !== "date"));
      }
      lines.push("");
    }
  } else {
    const dayGroups = groupEntriesByDay(filtered, tz);
    for (const group of dayGroups) {
      lines.push(`## ${group.day}`);
      lines.push("");
      for (const row of group.items) {
        lines.push(formatBullet(row, tz, !options.project, false));
      }
      lines.push("");
    }
  }

  if (includeFollowUps && pendingInScope.length > 0) {
    lines.push("## 待跟进事项", "");
    for (const row of pendingInScope) {
      const overdue = row.due && row.due < today ? "【逾期】" : "";
      const due = row.due ? `（${row.due}）` : "";
      const proj = row.project && !options.project ? ` · ${row.project}` : "";
      const owner = row.waiting ? ` · 等${row.person || "对方"}回复` : " · 我来处理";
      lines.push(`- [ ] ${overdue}${row.action}${due}${proj}${owner}`);
    }
    lines.push("");
  }

  if (includeFollowUps && completedInScope.length > 0) {
    lines.push("## 本期已完成跟进", "");
    for (const row of completedInScope) {
      const proj = row.project && !options.project ? ` · ${row.project}` : "";
      lines.push(`- [x] ${row.action}${proj}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function buildChatReport(options: ExportOptions): string {
  const tz = options.timeZone || DEFAULT_TIMEZONE;
  const includeFollowUps = options.includeFollowUps ?? true;
  const { start, end, label } = resolveRangeBounds(options.range, options.now, tz, options.date);
  const filtered = filterEntriesForRange(
    options.rows,
    options.range,
    options.now,
    tz,
    options.date,
    options.project,
  );
  const today = dayKey(options.now, tz);
  const metaMap = new Map(options.projects.map((p) => [p.name, p]));

  const title = options.project
    ? `【${options.project}】${options.range === "all" ? "全部进展" : label}`
    : `【行记 · ${label}】`;

  const completedInScope = options.rows.filter((row) => {
    if (options.project && row.project !== options.project) return false;
    if (!row.action || !row.done) return false;
    if (!start && !end) return true;
    const refDay = dayKey(row.doneAt ?? row.updated ?? row.created, tz);
    return (!start || refDay >= start) && (!end || refDay <= end);
  });
  const pendingInScope = options.rows
    .filter((row) => {
      if (options.project && row.project !== options.project) return false;
      return Boolean(row.action && !row.done);
    })
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || orderEntries(a, b));

  const lines: string[] = [title, ""];

  if (filtered.length === 0) {
    lines.push("本时间段暂无工作记录。", "");
  } else if (options.groupBy === "project" && !options.project) {
    const buckets = new Map<string, Entry[]>();
    for (const row of filtered) {
      const key = row.project || "其他事项";
      const list = buckets.get(key);
      if (list) list.push(row);
      else buckets.set(key, [row]);
    }
    const orderedKeys = [...buckets.keys()].sort((a, b) => {
      if (a === "其他事项") return 1;
      if (b === "其他事项") return -1;
      const ma = metaMap.get(a);
      const mb = metaMap.get(b);
      return Number(mb?.pinned ?? false) - Number(ma?.pinned ?? false) || a.localeCompare(b, "zh-CN");
    });

    for (const key of orderedKeys) {
      lines.push(`▸ ${key}`);
      const items = buckets.get(key) || [];
      items.forEach((row, idx) => {
        const who = row.person ? `（@${row.person}）` : "";
        lines.push(`  ${idx + 1}. ${row.body}${who}`);
        if (row.action) {
          const mark = row.done ? "✓ 已完成" : "→ 下一步";
          const due = row.due && !row.done ? `（${row.due}）` : "";
          lines.push(`     ${mark}：${row.action}${due}`);
        }
      });
      lines.push("");
    }
  } else {
    const dayGroups = groupEntriesByDay(filtered, tz);
    for (const group of dayGroups) {
      lines.push(`▸ ${group.day}`);
      group.items.forEach((row, idx) => {
        const proj = !options.project && row.project ? `[${row.project}] ` : "";
        const who = row.person ? `（@${row.person}）` : "";
        lines.push(`  ${idx + 1}. ${proj}${row.body}${who}`);
        if (row.action) {
          const mark = row.done ? "✓ 已完成" : "→ 下一步";
          const due = row.due && !row.done ? `（${row.due}）` : "";
          lines.push(`     ${mark}：${row.action}${due}`);
        }
      });
      lines.push("");
    }
  }

  if (includeFollowUps && pendingInScope.length > 0) {
    lines.push("▸ 待跟进");
    pendingInScope.forEach((row, idx) => {
      const overdue = row.due && row.due < today ? "[逾期] " : "";
      const due = row.due ? `（${row.due}）` : "";
      const proj = row.project && !options.project ? `[${row.project}] ` : "";
      const owner = row.waiting ? ` · 等${row.person || "对方"}回复` : "";
      lines.push(`  ${idx + 1}. ${overdue}${proj}${row.action}${due}${owner}`);
    });
    lines.push("");
  }

  if (includeFollowUps && completedInScope.length > 0) {
    lines.push(`▸ 本期已完成跟进（${completedInScope.length} 项）`);
    for (const row of completedInScope) {
      const proj = row.project && !options.project ? `[${row.project}] ` : "";
      lines.push(`  ✓ ${proj}${row.action}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function exportFilename(params: {
  range: ExportRange;
  date?: string;
  project?: string;
  format: "markdown" | "json";
  now: number;
  timeZone?: string;
}): string {
  const tz = params.timeZone || DEFAULT_TIMEZONE;
  const today = dayKey(params.now, tz);
  if (params.format === "json") return `xingji-backup-${today}.json`;
  const safeProject = params.project
    ? `-${params.project.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 32)}`
    : "";
  const suffix = params.range === "date" ? params.date || today : `${params.range}-${today}`;
  return `xingji${safeProject}-${suffix}.md`;
}
