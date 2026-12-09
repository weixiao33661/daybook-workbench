export const DEFAULT_TIMEZONE = "Asia/Shanghai";

export type ProjectStatus = "active" | "paused" | "archived";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "进行中",
  paused: "暂停",
  archived: "已归档",
};

export type Fields = {
  body: string;
  project: string;
  person: string;
  action: string;
  waiting: boolean;
  due: string;
};

export type Entry = Fields & {
  id: string;
  done: boolean;
  doneAt: number | null;
  created: number;
  updated: number;
  revision: number;
};

export type ProjectMeta = {
  name: string;
  status: ProjectStatus;
  summary: string;
  pinned: boolean;
  tone: number;
  created: number;
  updated: number;
  revision: number;
};

export type ProjectSummary = ProjectMeta & {
  totalCount: number;
  activeCount: number;
  doneCount: number;
  overdueCount: number;
  lastActivity: number;
  nextAction: string;
};

export type PersonSummary = {
  name: string;
  totalCount: number;
  activeCount: number;
  waitingCount: number;
  lastActivity: number;
};

export type WeekDayCell = {
  key: string;
  weekday: string;
  dayNum: number;
  isToday: boolean;
};

export const blankFields: Fields = {
  body: "",
  project: "",
  person: "",
  action: "",
  waiting: false,
  due: "",
};

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const WEEKDAY_SHORT = ["一", "二", "三", "四", "五", "六", "日"] as const;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getDeviceTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && isValidTimeZone(tz)) return tz;
  } catch {
    // fallback
  }
  return DEFAULT_TIMEZONE;
}

export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_RE.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

export function isValidTimeHM(value: string): boolean {
  return TIME_HM_RE.test(value);
}

export function dayKey(time: number, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(time);
}

export function formatTimeHM(time: number, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(time);
}

export function shiftDayKey(key: string, offsetDays: number): string {
  const base = Date.parse(`${key}T12:00:00Z`);
  return new Date(base + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

export function weekStartKey(fromKey: string): string {
  const date = new Date(`${fromKey}T12:00:00Z`);
  const dow = date.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  return shiftDayKey(fromKey, diff);
}

export function nextMondayKey(fromKey: string): string {
  const date = new Date(`${fromKey}T12:00:00Z`);
  const dow = date.getUTCDay();
  const add = dow === 0 ? 1 : 8 - dow;
  return shiftDayKey(fromKey, add);
}

export function monthStartKey(fromKey: string): string {
  return `${fromKey.slice(0, 7)}-01`;
}

export function getWeekDays(now: number, timeZone = DEFAULT_TIMEZONE): WeekDayCell[] {
  const today = dayKey(now, timeZone);
  const start = weekStartKey(today);
  return WEEKDAY_SHORT.map((weekday, idx) => {
    const key = shiftDayKey(start, idx);
    return {
      key,
      weekday,
      dayNum: Number(key.slice(8, 10)),
      isToday: key === today,
    };
  });
}

function getZoneParts(timestamp: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(timestamp);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = Number(part.value);
  }
  return Date.UTC(map.year, map.month - 1, map.day, map.hour === 24 ? 0 : map.hour, map.minute);
}

export function composeTimestamp(
  dateKey: string,
  timeStr: string,
  timeZone = DEFAULT_TIMEZONE,
): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = isValidTimeHM(timeStr) ? timeStr.split(":").map(Number) : [12, 0];
  const desiredUtc = Date.UTC(y, m - 1, d, hh, mm);
  let guess = desiredUtc;
  for (let i = 0; i < 3; i++) {
    const represented = getZoneParts(guess, timeZone);
    const diff = desiredUtc - represented;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

export function dayLabel(key: string, now: number, timeZone = DEFAULT_TIMEZONE): string {
  if (!key) return "未定日期";
  const today = dayKey(now, timeZone);
  if (key === today) return "今天";
  if (key === shiftDayKey(today, -1)) return "昨天";
  if (key === shiftDayKey(today, -2)) return "前天";
  if (key === shiftDayKey(today, 1)) return "明天";
  if (key === shiftDayKey(today, 2)) return "后天";
  if (key.slice(0, 4) === today.slice(0, 4)) {
    return key.slice(5).replace("-", "/");
  }
  return key.replaceAll("-", "/");
}

export function formatMastheadMeta(time: number, timeZone = DEFAULT_TIMEZONE): {
  year: string;
  month: number;
  day: number;
  weekday: string;
  greeting: string;
} {
  const key = dayKey(time, timeZone);
  const weekday = new Intl.DateTimeFormat("zh-CN", { timeZone, weekday: "long" }).format(time);
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(time);
  const hour = Number(hourStr) || 0;
  let greeting = "你好";
  if (hour >= 5 && hour < 9) greeting = "早安";
  else if (hour >= 9 && hour < 12) greeting = "上午好";
  else if (hour >= 12 && hour < 14) greeting = "午安";
  else if (hour >= 14 && hour < 18) greeting = "下午好";
  else if (hour >= 18 && hour < 22) greeting = "傍晚好";
  else greeting = "夜深了";

  return {
    year: key.slice(0, 4),
    month: Number(key.slice(5, 7)),
    day: Number(key.slice(8, 10)),
    weekday,
    greeting,
  };
}

export type QuickCaptureParsed = {
  body: string;
  project: string;
  person: string;
  action: string;
  waiting: boolean;
  due: string;
};

/**
 * Parses inline shorthand tokens inside quick capture input:
 * - `#项目名` or `＃项目名` -> project
 * - `@联系人` or `＠联系人` -> person
 * - `!跟进内容` or `！跟进内容` (at end or standalone segment) -> follow-up action
 */
export function parseQuickCaptureInput(
  raw: string,
  todayKey: string,
): QuickCaptureParsed {
  let text = raw.trim();
  let project = "";
  let person = "";
  let action = "";
  let waiting = false;
  let due = "";

  // Extract trailing `!action` or `！action` (must be preceded by start or whitespace)
  const actionMatch = text.match(/(?:^|\s)[!！]([^\n]+)$/);
  if (actionMatch && actionMatch[1].trim()) {
    action = actionMatch[1].trim();
    text = text.slice(0, actionMatch.index).trim();
  }

  // Extract `#project` or `＃project`
  const projectMatch = text.match(/(?:^|\s)[#＃]([^\s#＃@＠!！]{1,40})/);
  if (projectMatch && projectMatch[1]) {
    project = projectMatch[1].trim();
    text = `${text.slice(0, projectMatch.index)} ${text.slice((projectMatch.index ?? 0) + projectMatch[0].length)}`.trim();
  }

  // Extract `@person` or `＠person`
  const personMatch = text.match(/(?:^|\s)[@＠]([^\s#＃@＠!！]{1,30})/);
  if (personMatch && personMatch[1]) {
    person = personMatch[1].trim();
    text = `${text.slice(0, personMatch.index)} ${text.slice((personMatch.index ?? 0) + personMatch[0].length)}`.trim();
  }

  // Infer subtle waiting/due hints if action was specified
  if (action) {
    if (/^(等|待).*?(回复|确认|反馈)/.test(action)) {
      waiting = true;
    }
    if (todayKey) {
      if (/(今天|今日|下班前)/.test(action)) due = todayKey;
      else if (/(明天|明日)/.test(action)) due = shiftDayKey(todayKey, 1);
      else if (/后天/.test(action)) due = shiftDayKey(todayKey, 2);
      else if (/下周一/.test(action)) due = nextMondayKey(todayKey);
    }
  }

  // Normalize excess spaces
  const cleanBody = text.replace(/\s{2,}/g, " ").trim();
  return {
    body: cleanBody || (action ? action : raw.trim()),
    project,
    person,
    action,
    waiting,
    due,
  };
}

export type TaskUrgencyBucket = {
  key: "overdue" | "today" | "upcoming" | "nodate";
  label: string;
  items: Entry[];
};

export function groupTasksByUrgency(tasks: Entry[], todayKey: string): TaskUrgencyBucket[] {
  const overdue: Entry[] = [];
  const dueToday: Entry[] = [];
  const upcoming: Entry[] = [];
  const nodate: Entry[] = [];

  for (const row of tasks) {
    if (!row.due) nodate.push(row);
    else if (todayKey && row.due < todayKey) overdue.push(row);
    else if (todayKey && row.due === todayKey) dueToday.push(row);
    else upcoming.push(row);
  }

  const buckets: TaskUrgencyBucket[] = [];
  if (overdue.length) buckets.push({ key: "overdue", label: "已逾期", items: overdue });
  if (dueToday.length) buckets.push({ key: "today", label: "今天到期", items: dueToday });
  if (upcoming.length) buckets.push({ key: "upcoming", label: "即将到来", items: upcoming });
  if (nodate.length) buckets.push({ key: "nodate", label: "未设日期", items: nodate });
  return buckets;
}

export function extractRelatedPeople(rows: Entry[], projectName: string): string[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (r.project === projectName && r.person) {
      counts.set(r.person, (counts.get(r.person) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .map(([name]) => name);
}

export function extractRelatedProjects(rows: Entry[], personName: string): string[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (r.person === personName && r.project) {
      counts.set(r.project, (counts.get(r.project) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .map(([name]) => name);
}

export function dayGroupHeading(
  key: string,
  now: number,
  timeZone = DEFAULT_TIMEZONE,
): { primary: string; secondary: string } {
  const today = dayKey(now, timeZone);
  const noon = composeTimestamp(key, "12:00", timeZone);
  const weekday = new Intl.DateTimeFormat("zh-CN", { timeZone, weekday: "short" }).format(noon);
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  const [, mm, dd] = key.split("-").map(Number);
  const md = sameYear ? `${mm}月${dd}日` : `${key.slice(0, 4)}年${mm}月${dd}日`;

  if (key === today) return { primary: "今天", secondary: `${md} ${weekday}` };
  if (key === shiftDayKey(today, -1)) return { primary: "昨天", secondary: `${md} ${weekday}` };
  if (key === shiftDayKey(today, -2)) return { primary: "前天", secondary: `${md} ${weekday}` };
  return { primary: md, secondary: weekday };
}

export function orderEntries(a: Entry, b: Entry): number {
  return b.created - a.created || b.id.localeCompare(a.id);
}

export function mergeEntry(rows: Entry[], row: Entry): Entry[] {
  return [row, ...rows.filter((x) => x.id !== row.id)].sort(orderEntries);
}

export function toneForName(name: string): number {
  if (!name) return 0;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 4;
}

export function groupEntriesByDay(
  rows: Entry[],
  timeZone = DEFAULT_TIMEZONE,
): Array<{ day: string; items: Entry[] }> {
  const groups = new Map<string, Entry[]>();
  for (const row of rows) {
    const key = dayKey(row.created, timeZone);
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, items]) => ({ day, items: items.slice().sort(orderEntries) }));
}

export function buildProjectSummaries(
  rows: Entry[],
  metas: ProjectMeta[],
  todayKey: string,
): ProjectSummary[] {
  const map = new Map<string, ProjectMeta>();
  for (const meta of metas) {
    map.set(meta.name, meta);
  }
  for (const row of rows) {
    if (row.project && !map.has(row.project)) {
      map.set(row.project, {
        name: row.project,
        status: "active",
        summary: "",
        pinned: false,
        tone: toneForName(row.project),
        created: row.created,
        updated: row.updated,
        revision: 1,
      });
    }
  }

  const summaries: ProjectSummary[] = [];
  for (const meta of map.values()) {
    const related = rows.filter((r) => r.project === meta.name);
    const activeTasks = related
      .filter((r) => r.action && !r.done)
      .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || orderEntries(a, b));
    const doneTasks = related.filter((r) => r.action && r.done);
    const overdueCount = activeTasks.filter((r) => r.due && r.due < todayKey).length;
    const lastActivity = related.reduce((max, r) => Math.max(max, r.created), meta.updated);
    summaries.push({
      ...meta,
      totalCount: related.length,
      activeCount: activeTasks.length,
      doneCount: doneTasks.length,
      overdueCount,
      lastActivity,
      nextAction: activeTasks[0]?.action || "",
    });
  }

  const statusRank: Record<ProjectStatus, number> = { active: 0, paused: 1, archived: 2 };
  return summaries.sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      statusRank[a.status] - statusRank[b.status] ||
      b.lastActivity - a.lastActivity ||
      a.name.localeCompare(b.name, "zh-CN"),
  );
}

export function buildPersonSummaries(rows: Entry[]): PersonSummary[] {
  const map = new Map<string, PersonSummary>();
  for (const row of rows) {
    if (!row.person) continue;
    const current = map.get(row.person) ?? {
      name: row.person,
      totalCount: 0,
      activeCount: 0,
      waitingCount: 0,
      lastActivity: 0,
    };
    current.totalCount += 1;
    if (row.action && !row.done) {
      current.activeCount += 1;
      if (row.waiting) current.waitingCount += 1;
    }
    if (row.created > current.lastActivity) current.lastActivity = row.created;
    map.set(row.person, current);
  }
  return [...map.values()].sort(
    (a, b) =>
      b.activeCount - a.activeCount ||
      b.lastActivity - a.lastActivity ||
      a.name.localeCompare(b.name, "zh-CN"),
  );
}

export function createSampleData(
  now: number,
  timeZone = DEFAULT_TIMEZONE,
): { rows: Entry[]; projects: ProjectMeta[] } {
  const today = dayKey(now, timeZone);
  const yesterday = shiftDayKey(today, -1);
  const twoDaysAgo = shiftDayKey(today, -2);
  const threeDaysAgo = shiftDayKey(today, -3);
  const tenDaysAgo = shiftDayKey(today, -10);

  const t1 = composeTimestamp(today, "10:20", timeZone);
  const t2 = composeTimestamp(today, "09:15", timeZone);
  const t3 = composeTimestamp(yesterday, "15:40", timeZone);
  const t4 = composeTimestamp(twoDaysAgo, "11:05", timeZone);
  const t5 = composeTimestamp(threeDaysAgo, "16:30", timeZone);
  const t6 = composeTimestamp(tenDaysAgo, "17:50", timeZone);

  const rows: Entry[] = [
    {
      id: "sample-0",
      project: "官网改版",
      person: "王敏",
      body: "首页结构已经确认。王敏会在下班前回复新版首页文案，确认后发给设计做终稿。",
      action: "确认新版首页文案",
      waiting: true,
      due: today,
      done: false,
      doneAt: null,
      created: t1,
      updated: t1,
      revision: 1,
    },
    {
      id: "sample-1",
      project: "官网改版",
      person: "林禾",
      body: "补充了移动端首屏字号和卡片间距标注，iPhone 竖屏下按钮已满足单手触控高度。",
      action: "核对移动端首屏标注",
      waiting: false,
      due: today,
      done: true,
      doneAt: t1 - 1_800_000,
      created: t2,
      updated: t2,
      revision: 1,
    },
    {
      id: "sample-2",
      project: "用户访谈",
      person: "陈宇",
      body: "已约好三位受访者，第一轮重点了解新用户的注册体验和首次建项阻力。",
      action: "发出首轮访谈提纲",
      waiting: false,
      due: shiftDayKey(today, 1),
      done: false,
      doneAt: null,
      created: t3,
      updated: t3,
      revision: 1,
    },
    {
      id: "sample-3",
      project: "产品手册",
      person: "周宁",
      body: "梳理完客户反馈，决定在手册里补充两个常见的配置示例，减少重复答疑。",
      action: "补充配置示例",
      waiting: false,
      due: shiftDayKey(today, 2),
      done: false,
      doneAt: null,
      created: t4,
      updated: t4,
      revision: 1,
    },
    {
      id: "sample-4",
      project: "官网改版",
      person: "林禾",
      body: "首轮设计评审结束，产品页沿用现有布局，优先调整首页的信息顺序。",
      action: "",
      waiting: false,
      due: "",
      done: false,
      doneAt: null,
      created: t5,
      updated: t5,
      revision: 1,
    },
    {
      id: "sample-5",
      project: "季度复盘",
      person: "",
      body: "完成 Q3 核心指标整理与复盘纪要归档，相关改进项已拆入官网改版与用户访谈。",
      action: "",
      waiting: false,
      due: "",
      done: false,
      doneAt: null,
      created: t6,
      updated: t6,
      revision: 1,
    },
  ];

  const projects: ProjectMeta[] = [
    {
      name: "官网改版",
      status: "active",
      summary: "视觉框架已定稿，等待首页文案确认后进入开发联调。",
      pinned: true,
      tone: 0,
      created: t5,
      updated: t1,
      revision: 1,
    },
    {
      name: "用户访谈",
      status: "active",
      summary: "已预约 3 位新用户，本周完成首轮 1v1 访谈。",
      pinned: false,
      tone: 1,
      created: t3,
      updated: t3,
      revision: 1,
    },
    {
      name: "产品手册",
      status: "paused",
      summary: "待官网新版截图出来后一并更新配图与示例。",
      pinned: false,
      tone: 2,
      created: t4,
      updated: t4,
      revision: 1,
    },
    {
      name: "季度复盘",
      status: "archived",
      summary: "Q3 复盘已完成并归档。",
      pinned: false,
      tone: 3,
      created: t6,
      updated: t6,
      revision: 1,
    },
  ];

  return { rows, projects };
}
