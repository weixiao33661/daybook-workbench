export type Fields = {
  body: string; project: string; person: string;
  action: string; waiting: boolean; due: string;
};
export type Entry = Fields & { id: string; done: boolean; created: number; revision: number };
export const blank: Fields = { body: "", project: "", person: "", action: "", waiting: false, due: "" };
export function dayKey(time: number) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(time);
}
export function dayLabel(key: string, now: number) {
  if (!key) return "未定日期";
  if (key === dayKey(now)) return "今天";
  if (key === dayKey(now - 86400000)) return "昨天";
  if (key === dayKey(now + 86400000)) return "明天";
  return key.slice(5).replace("-", "/");
}
export function samples(now: number): Entry[] {
  const today = dayKey(now);
  const morning = new Date(today + "T10:20:00+08:00").getTime();
  const rows = [
    ["官网改版", "王敏", "首页结构已经确认。王敏会在下班前回复新版首页文案，确认后发给设计。", "确认新版首页文案", "wait", today],
    ["用户访谈", "陈宇", "已约好三位受访者，第一轮重点了解新用户的注册体验。", "发出首轮访谈提纲", "", dayKey(now + 86400000)],
    ["产品手册", "周宁", "梳理完客户反馈，决定在手册里补充两个常见的配置示例。", "补充配置示例", "", dayKey(now + 2 * 86400000)],
    ["官网改版", "林禾", "首轮设计评审结束，产品页沿用现有布局，优先调整首页的信息顺序。", "", "", ""],
  ];
  return rows.map(([project, person, body, action, owner, due], index) => ({
    project, person, body, action, waiting: owner === "wait", due,
    id: "sample-" + index, done: false, revision: 1,
    created: morning - [0, 70440000, 160200000, 249000000][index],
  }));
}
export function uniqueNames(rows: Entry[], field: "project" | "person") {
  return [...new Set(rows.map(row => row[field]).filter(Boolean))];
}
