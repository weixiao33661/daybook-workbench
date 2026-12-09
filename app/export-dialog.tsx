"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, FileJson, X } from "lucide-react";
import {
  buildMarkdownReport,
  exportFilename,
  getReportStats,
  type ExportGroupBy,
  type ExportRange,
  type ExportStyle,
} from "../lib/markdown";
import { serializeBackup } from "../lib/storage";
import { dayKey, type Entry, type ProjectMeta } from "../lib/workbench";

type Props = {
  rows: Entry[];
  projects: ProjectMeta[];
  initialRange?: ExportRange;
  initialDate?: string;
  initialProject?: string;
  demo: boolean;
  now: number;
  timeZone: string;
  onClose: () => void;
  onNotify: (message: string) => void;
  onJsonExported?: () => void;
};

const RANGE_OPTIONS: Array<{ value: ExportRange; label: string }> = [
  { value: "today", label: "今日日报" },
  { value: "week", label: "本周周报" },
  { value: "last7", label: "近 7 天" },
  { value: "month", label: "本月" },
  { value: "date", label: "指定日期" },
  { value: "all", label: "全部" },
];

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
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

function downloadBlob(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ExportDialog({
  rows,
  projects,
  initialRange = "today",
  initialDate,
  initialProject = "",
  demo,
  now,
  timeZone,
  onClose,
  onNotify,
  onJsonExported,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [range, setRange] = useState<ExportRange>(initialRange);
  const [date, setDate] = useState(() => initialDate || dayKey(now, timeZone));
  const [project, setProject] = useState(initialProject);
  const [groupBy, setGroupBy] = useState<ExportGroupBy>(initialProject ? "day" : "project");
  const [style, setStyle] = useState<ExportStyle>("markdown");
  const [includeFollowUps, setIncludeFollowUps] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const projectNames = useMemo(() => {
    const set = new Set<string>();
    for (const p of projects) set.add(p.name);
    for (const r of rows) if (r.project) set.add(r.project);
    return [...set].sort((a, b) => a.localeCompare(b, "zh-CN"));
  }, [projects, rows]);

  const reportOptions = useMemo(
    () => ({
      rows,
      projects,
      range,
      date: range === "date" ? date : undefined,
      project: project || undefined,
      groupBy: project ? ("day" as const) : groupBy,
      style,
      includeFollowUps,
      now,
      timeZone,
    }),
    [rows, projects, range, date, project, groupBy, style, includeFollowUps, now, timeZone],
  );

  const stats = useMemo(() => getReportStats(reportOptions), [reportOptions]);

  const markdown = useMemo(() => buildMarkdownReport(reportOptions), [reportOptions]);

  async function handleCopy() {
    const ok = await copyText(markdown);
    if (ok) {
      setCopied(true);
      onNotify(style === "chat" ? "群聊日报已复制到剪贴板" : "Markdown 已复制到剪贴板");
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onNotify("复制失败，请手动选中预览内容复制");
    }
  }

  function handleDownloadMd() {
    const filename = exportFilename({
      range,
      date: range === "date" ? date : undefined,
      project: project || undefined,
      format: "markdown",
      now,
      timeZone,
    });
    downloadBlob(markdown, "text/markdown;charset=utf-8", filename);
    onNotify(`已导出 ${filename}`);
  }

  function handleDownloadJson() {
    const filename = exportFilename({ range: "all", format: "json", now, timeZone });
    const payload = serializeBackup({ rows, projects, timeZone, now });
    downloadBlob(payload, "application/json;charset=utf-8", filename);
    onJsonExported?.();
    onNotify(`已导出 ${filename}`);
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog export-dialog"
      aria-labelledby="export-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <header className="dialog-head sheet-head">
        <div>
          <h2 id="export-heading">复盘与导出</h2>
          <p className="dialog-sub">
            {demo ? "示例数据导出" : "离线生成日报、周报与 JSON 备份"}
          </p>
        </div>
        <button type="button" className="icon-button" aria-label="关闭导出框" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      <div className="sheet-body export-body">
        <div className="export-summary-strip" aria-label="本期概览">
          <div className="export-stat">
            <strong>{stats.entryCount}</strong>
            <small>条进展</small>
          </div>
          <div className="export-stat">
            <strong>{stats.projectCount}</strong>
            <small>个项目</small>
          </div>
          <div className="export-stat is-done">
            <strong>{stats.completedCount}</strong>
            <small>已完成</small>
          </div>
          <div className="export-stat">
            <strong>{stats.pendingCount}</strong>
            <small>待跟进</small>
          </div>
        </div>

        <div className="export-control">
          <span className="field-caption">时间范围</span>
          <div className="chip-row">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className="chip"
                aria-pressed={range === opt.value}
                onClick={() => setRange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {range === "date" && (
            <input
              type="date"
              aria-label="选择导出日期"
              className="compact-input"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          )}
        </div>

        <div className="field-pair">
          <label>
            项目范围
            <select value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">全部项目</option>
              {projectNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="control-stack">
            <span className="field-caption">汇总方式</span>
            <div className="segments full-segments">
              <button
                type="button"
                disabled={Boolean(project)}
                aria-pressed={!project && groupBy === "project"}
                onClick={() => setGroupBy("project")}
              >
                按项目
              </button>
              <button
                type="button"
                aria-pressed={Boolean(project) || groupBy === "day"}
                onClick={() => setGroupBy("day")}
              >
                按日期
              </button>
            </div>
          </div>
        </div>

        <div className="control-stack">
          <span className="field-caption">输出风格</span>
          <div className="segments full-segments">
            <button
              type="button"
              aria-pressed={style === "markdown"}
              onClick={() => setStyle("markdown")}
            >
              标准 Markdown
            </button>
            <button
              type="button"
              aria-pressed={style === "chat"}
              onClick={() => setStyle("chat")}
            >
              群聊纯文本（微信/飞书）
            </button>
          </div>
        </div>

        <label className="inline-check">
          <input
            type="checkbox"
            checked={includeFollowUps}
            onChange={(e) => setIncludeFollowUps(e.target.checked)}
          />
          <span>末尾附带「待跟进事项」和「本期已完成跟进」</span>
        </label>

        <div className="export-preview-wrap">
          <div className="preview-meta">
            <span>{style === "chat" ? "群聊纯文本预览" : "Markdown 预览"}</span>
            <small>{markdown.length} 字符</small>
          </div>
          <pre className="export-preview">{markdown}</pre>
        </div>
      </div>
      <footer className="sheet-foot export-foot">
        <button type="button" className="secondary" onClick={handleDownloadJson}>
          <FileJson size={16} />
          JSON 备份
        </button>
        <div className="foot-actions">
          <button type="button" className="secondary" onClick={handleDownloadMd}>
            <Download size={16} />
            下载 .md
          </button>
          <button type="button" className="primary" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "已复制" : style === "chat" ? "复制群聊版" : "复制 Markdown"}
          </button>
        </div>
      </footer>
    </dialog>
  );
}
