"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { PROJECT_STATUS_LABELS, type ProjectStatus } from "../lib/workbench";

export function NewProjectDialog({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (input: { name: string; summary: string; status: ProjectStatus; pinned: boolean }) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("请填写项目名称。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onCreate({ name: trimmed, summary: summary.trim(), status, pinned });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "创建项目失败。");
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog compact-dialog"
      aria-labelledby="new-proj-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !saving) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <form className="sheet-form" onSubmit={handleSubmit}>
        <header className="dialog-head sheet-head">
          <div>
            <h2 id="new-proj-heading">新建项目</h2>
            <p className="dialog-sub">设定初始状态与阶段目标</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭" disabled={saving} onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="sheet-body">
          <label>
            项目名称
            <input
              autoFocus
              required
              maxLength={100}
              placeholder="例如：官网改版、Q4 客户迁移"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            一句话现状 / 阶段目标（可选）
            <input
              maxLength={300}
              placeholder="例如：已完成需求评审，本周进入开发"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </label>
          <div className="field-pair">
            <label>
              初始状态
              <select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {PROJECT_STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
            <div className="control-stack">
              <span className="field-caption">重点置顶</span>
              <label className="inline-check box-check">
                <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
                <span>在首页与列表置顶</span>
              </label>
            </div>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="sheet-foot">
          <button type="button" className="secondary" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "创建中…" : "创建项目"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

export function RenameProjectDialog({
  currentName,
  existingNames,
  recordCount,
  onClose,
  onRename,
}: {
  currentName: string;
  existingNames: string[];
  recordCount: number;
  onClose: () => void;
  onRename: (newName: string, merge: boolean) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [nextName, setNextName] = useState(currentName);
  const [merge, setMerge] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const trimmed = nextName.trim();
  const willCollide = Boolean(trimmed && trimmed !== currentName && existingNames.includes(trimmed));

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!trimmed) {
      setError("请输入新项目名称。");
      return;
    }
    if (trimmed === currentName) {
      onClose();
      return;
    }
    if (willCollide && !merge) {
      setError(`项目「${trimmed}」已存在，请勾选下方合并选项或换一个名称。`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onRename(trimmed, willCollide && merge);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "重命名失败。");
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog compact-dialog"
      aria-labelledby="rename-proj-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !saving) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <form className="sheet-form" onSubmit={handleSubmit}>
        <header className="dialog-head sheet-head">
          <div>
            <h2 id="rename-proj-heading">重命名项目</h2>
            <p className="dialog-sub">将同步更新关联的 {recordCount} 条记录</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭" disabled={saving} onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="sheet-body">
          <label>
            新项目名称
            <input
              autoFocus
              required
              maxLength={100}
              value={nextName}
              onChange={(e) => {
                setNextName(e.target.value);
                setError("");
              }}
            />
          </label>
          {willCollide && (
            <label className="inline-check warn-check">
              <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
              <span>
                「{trimmed}」已存在：把「{currentName}」下的 {recordCount} 条记录合并进去
              </span>
            </label>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="sheet-foot">
          <button type="button" className="secondary" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "保存中…" : willCollide && merge ? "确认合并" : "确认重命名"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
