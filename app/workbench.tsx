"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, CalendarDays, Check, CheckCheck, CircleCheck, ClipboardList, Folder, FolderOpen, LockKeyhole, MessageSquareText, NotebookPen, Pencil, Plus, Search, Users, X } from "lucide-react";
import { dayKey, dayLabel, samples, uniqueNames, type Entry, type Fields } from "../lib/workbench";
import Editor, { type Draft } from "./editor";

type Tab = "今天" | "项目" | "联系人" | "全部记录";
const tabs = [{ label: "今天", Icon: CalendarDays }, { label: "项目", Icon: FolderOpen }, { label: "联系人", Icon: Users }] as const;
const order = (a: Entry, b: Entry) => b.created - a.created || b.id.localeCompare(a.id);
function merge(rows: Entry[], row: Entry) { return [row, ...rows.filter(x => x.id !== row.id)].sort(order); }
async function api(method: "GET"): Promise<{ rows: Entry[] }>;
async function api(method: "POST" | "PATCH", data: unknown): Promise<{ row: Entry }>;
async function api(method: string, data?: unknown) {
  const response = await fetch("/api/records", { method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: data ? JSON.stringify(data) : undefined });
  const result = await response.json().catch(() => null) as { error?: string; rows?: Entry[]; row?: Entry } | null;
  if (!response.ok || !result || (method === "GET" ? !Array.isArray(result.rows) : !result.row)) {
    throw new Error(result?.error || "连接失败，请稍后重试。");
  }
  return result;
}
function timeLabel(time: number, now: number) {
  return dayLabel(dayKey(time), now) + " " + new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai", hourCycle: "h23" }).format(time);
}
function Empty({ children }: { children: React.ReactNode }) { return <p className="empty">{children}</p>; }
function SectionHeading({ icon: Icon, label, count }: {icon: typeof Folder; label: string; count?: number}) {
  return <div className="panel-title"><Icon size={19}/><h2>{label}</h2>{typeof count === "number" && <span className="count">{count}</span>}</div>;
}

export default function Workbench({ signedIn, initialTime }: { signedIn: boolean; initialTime: number }) {
  const [tab, setTab] = useState<Tab>("今天");
  const [demo, setDemo] = useState(true);
  const [sampleRows, setSampleRows] = useState(() => samples(initialTime));
  const [personal, setPersonal] = useState<Entry[]>([]);
  const [ready, setReady] = useState(!signedIn);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("待跟进");
  const [selection, setSelection] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(initialTime);
  const generation = useRef(0);
  const chosen = useRef(false);
  const rows = demo ? sampleRows : personal;
  const demoKey = "xingji-sample-" + dayKey(initialTime);

  async function refresh() {
    if (!signedIn) return;
    const request = ++generation.current;
    try {
      const data = await api("GET");
      if (request !== generation.current) return;
      setPersonal(data.rows);
      if (!chosen.current) {
        let preference: string | null = null;
        try { preference = localStorage.getItem("xingji-mode"); } catch {}
        setDemo(preference === "demo" || (preference !== "personal" && !data.rows.length));
        chosen.current = true;
      }
      setReady(true); setError("");
    } catch (e) { if (request === generation.current) setError(e instanceof Error ? e.message : "读取失败。"); }
  }
  useEffect(() => {
    try { const persisted = sessionStorage.getItem(demoKey); if (persisted) setSampleRows(JSON.parse(persisted)); } catch {}
    void refresh();
    const onFocus = () => { if (!document.hidden) { setNow(Date.now()); void refresh(); } };
    document.addEventListener("visibilitychange", onFocus); window.addEventListener("focus", onFocus);
    const timer = window.setInterval(onFocus, 60000);
    return () => { generation.current++; document.removeEventListener("visibilitychange", onFocus); window.removeEventListener("focus", onFocus); window.clearInterval(timer); };
  }, [signedIn, demoKey]);
  useEffect(() => { if (notice) { const t = setTimeout(() => setNotice(""), 2800); return () => clearTimeout(t); } }, [notice]);

  function nav(next: Tab, name = "") { setTab(next); setSelection(name); setQuery(""); }
  function changeMode() {
    const next = !demo;
    chosen.current = true; setDemo(next); setDraft(null); setNotice(""); setFilter("待跟进"); nav("今天");
    try { localStorage.setItem("xingji-mode", next ? "demo" : "personal"); } catch {}
    if (!next) void refresh();
  }
  function previewUpdate(row: Entry) {
    setSampleRows(prev => {
      const next = merge(prev, row);
      try { sessionStorage.setItem(demoKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }
  const projects = uniqueNames(rows, "project"), people = uniqueNames(rows, "person");
  const field = tab === "联系人" ? "person" : "project";
  const names = field === "project" ? projects : people;
  const selected = names.includes(selection) ? selection : names[0] || "";
  const scoped = rows.filter(row => row[field] === selected);
  const active = rows.filter(row => row.action && !row.done);
  const completed = rows.filter(row => row.action && row.done);
  const tasks = (filter === "已完成" ? completed : active).slice().sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || order(a,b));
  const searching = Boolean(query.trim());
  const matches = rows.filter(row => [row.body, row.project, row.person, row.action].some(value => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
  function compose(record?: Entry) {
    setDraft({ id: record?.id || crypto.randomUUID(), record,
      initialProject: tab === "项目" && !searching ? selected : "", initialPerson: tab === "联系人" && !searching ? selected : "" });
  }
  async function save(d: Draft, values: Fields) {
    if (demo) {
      previewUpdate({ ...values, id: d.id, created: d.record?.created ?? Date.now(), revision: (d.record?.revision || 0) + 1, done: Boolean(values.action && d.record?.done) });
    } else {
      const result = d.record ? await api("PATCH", { change: "edit", id: d.id, revision: d.record.revision, fields: values }) : await api("POST", { id: d.id, fields: values });
      generation.current++;
      setPersonal(prev => merge(prev, result.row));
      void refresh();
    }
    if (!searching && tab !== "今天") setSelection(values[field]);
    setNotice(demo ? "示例记录已保存到本机" : "记录已保存");
  }
  async function toggle(row: Entry) {
    if (busy) return;
    setBusy(true);
    try {
      if (demo) previewUpdate({ ...row, done: !row.done, revision: row.revision + 1 });
      else {
        const result = await api("PATCH", { change: "done", id: row.id, revision: row.revision, done: !row.done });
        generation.current++; setPersonal(prev => merge(prev, result.row)); void refresh();
      }
      setNotice(row.done ? "已恢复跟进" : "已完成跟进");
    } catch (e) { setError(e instanceof Error ? e.message : "更新失败。"); } finally { setBusy(false); }
  }
  function taskList(items: Entry[]) {
    return items.length ? <ul className="tasks">{items.map(row => <li key={row.id}>
      <button className={"check-target" + (row.done ? " checked" : "")} aria-label={(row.done ? "恢复跟进 " : "完成跟进 ") + row.action} aria-pressed={row.done} disabled={busy} onClick={() => toggle(row)}><span>{row.done && <Check size={14}/>}</span></button>
      <div className="task-copy"><button className={row.done ? "task-text done" : "task-text"} onClick={() => compose(row)}>{row.action}</button><small>{[row.project, row.waiting ? "等" + (row.person || "对方") + "回复" : "我来处理"].filter(Boolean).join(" · ")}</small></div>
      <span className={"due" + (row.due && row.due <= dayKey(now) && !row.done ? " urgent" : "")}>{row.due && row.due < dayKey(now) && !row.done ? "逾期 " : ""}{dayLabel(row.due, now)}</span>
    </li>)}</ul> : <Empty>{filter === "已完成" ? "还没有已完成的跟进。" : "目前没有待跟进的事项。"}</Empty>;
  }
  function timeline(items: Entry[]) {
    return items.length ? <ul className="timeline">{items.map(row => <li key={row.id}>
      <span className={"avatar tone-" + ((row.person || row.project || "记").charCodeAt(0) % 3)}>{(row.person || row.project || "记").slice(0, 1)}</span>
      <div className="entry-copy"><div className="entry-meta"><b>{row.person || "个人记录"}</b>{row.project && <button className="project-tag" onClick={() => nav("项目", row.project)}>{row.project}</button>}<time>{timeLabel(row.created, now)}</time></div><p>{row.body}</p>
        {row.action && <small className="entry-action"><CircleCheck size={13}/>{row.done ? "已完成" : "下一步"} · {row.action}</small>}</div>
      <button className="icon-button edit" aria-label={"编辑记录 " + row.body.slice(0, 12)} onClick={() => compose(row)}><Pencil size={15}/></button>
    </li>)}</ul> : <Empty>从「记一笔」写下第一条记录。</Empty>;
  }
  const activeTabTitle = searching ? "搜索记录" : tab === "今天" ? "今日工作台" : tab === "项目" ? "项目进展" : tab;
  return <div className="shell">
    <aside className="rail"><div className="brand"><img src="/favicon.svg" alt="" width="40" height="40"/><span>行记<small>个人工作台</small></span></div>
      <div className="rail-label">工作空间</div>
      <nav aria-label="主要导航">{tabs.map(({ label, Icon }) => <button key={label} aria-current={tab === label && !searching ? "page" : undefined} onClick={() => nav(label)}><Icon size={19}/>{label}</button>)}</nav>
      {projects.length > 0 && <div className="rail-projects"><div className="rail-label">近期项目</div>{projects.slice(0, 5).map(p => <button key={p} onClick={() => nav("项目", p)}><i/>{p}</button>)}</div>}
      <div className="rail-foot"><LockKeyhole size={15}/>私人空间</div>
    </aside>
    <main><header className="topbar"><div className="crumb"><BookOpen size={16}/>工作空间<span>/</span><b>{searching ? "搜索" : tab}</b></div>
      <div className="scope"><span className={demo ? "mode" : "mode mine"}>{demo ? "示例工作台" : "我的工作台"}</span>{!signedIn ? <a href="/signin-with-chatgpt?return_to=%2F" target="_top" onClick={() => { try { localStorage.setItem("xingji-mode", "personal"); } catch {} }}>进入我的工作台</a> : <button onClick={changeMode}>{demo ? "进入我的工作台" : "查看示例"}</button>}</div></header>
      <div className="page"><div className="page-heading"><div><div className="dateline"><CalendarDays size={15}/>{new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Shanghai" }).format(now)}</div><h1>{activeTabTitle}</h1></div>
        <button className="primary desktop-add" onClick={() => compose()}><Plus size={19}/>记一笔</button></div>
        <div className="searchbox"><Search size={17}/><input aria-label="搜索工作台" placeholder="搜索记录、项目或联系人" value={query} onChange={e => setQuery(e.target.value)}/>{query && <button className="icon-button" aria-label="清除搜索" onClick={() => setQuery("")}><X size={16}/></button>}</div>
        {error && <div className="error-bar" role="alert">{error}<button onClick={() => refresh()}>重新读取</button></div>}
        {!ready && !demo ? <Empty>正在读取个人记录…</Empty> : searching ? <section className="panel"><SectionHeading icon={Search} label="搜索结果" count={matches.length}/>{matches.length ? timeline(matches) : <Empty>没有找到匹配的记录。</Empty>}</section> :
        tab === "今天" ? <>
          <div className="today-grid"><section className="panel"><div className="panel-head"><SectionHeading icon={ClipboardList} label="跟进事项" count={tasks.length}/><div className="segments">{["待跟进", "已完成"].map(s => <button key={s} aria-pressed={s === filter} onClick={() => setFilter(s)}>{s}</button>)}</div></div>{taskList(tasks)}</section>
            <section className="panel projects-panel"><SectionHeading icon={Folder} label="近期项目"/>{projects.length ? <ul>{projects.slice(0,3).map((p,i) => { const next = active.find(row => row.project === p); return <li key={p}><button onClick={() => nav("项目", p)}><span className={"folder tone-" + i}><Folder size={19}/></span><span><strong>{p}</strong><small>{next ? next.action : "已记录项目进展"}</small></span></button></li>; })}</ul> : <Empty>在记录里填写项目名称，即可建立项目时间线。</Empty>}</section></div>
          <section className="panel"><SectionHeading icon={MessageSquareText} label="最近记录" count={rows.length}/>{timeline(rows.slice(0, 10))}{rows.length > 10 && <button className="text-button" onClick={() => nav("全部记录")}>查看全部记录</button>}</section>
        </> : tab === "项目" || tab === "联系人" ? <div className="browse"><section className="panel list-panel"><SectionHeading icon={field === "project" ? Folder : Users} label={field === "project" ? "项目列表" : "联系人列表"} count={names.length}/>
          {names.length ? names.map(n => <button className="entity" key={n} aria-pressed={selected === n} onClick={() => setSelection(n)}>{n}</button>) : <Empty>在记录里填写{tab}名称即可关联。</Empty>}</section>
          <section className="panel detail-panel">{selected ? <><div className="detail-header"><span className="folder tone-0">{field === "project" ? <FolderOpen size={23}/> : <Users size={23}/>}</span><h2>{selected}</h2></div>
            {scoped.some(r => r.action && !r.done) && <div className="detail-tasks"><h3>待跟进</h3>{taskList(scoped.filter(r => r.action && !r.done))}</div>}
            <h3>{field === "project" ? "项目时间线" : "沟通记录"}</h3>{timeline(scoped)}</> : <Empty>添加记录后，可以在这里回顾沟通和进展。</Empty>}</section></div> : <section className="panel"><SectionHeading icon={NotebookPen} label="全部记录" count={rows.length}/>{timeline(rows)}</section>}
      </div>
    </main>
    <nav className="mobile-nav" aria-label="移动导航">{tabs.map(({label, Icon}) => <button key={label} aria-current={tab === label && !searching ? "page" : undefined} onClick={() => nav(label)}><Icon size={20}/>{label}</button>)}<button className="mobile-add" onClick={() => compose()}><Plus size={21}/>记一笔</button></nav>
    {notice && <div className="toast" role="status"><CheckCheck size={16}/>{notice}</div>}
    {draft && <Editor key={draft.id} draft={draft} projects={projects} people={people} demo={demo} onClose={() => setDraft(null)} onSave={save}/>}
  </div>;
}
