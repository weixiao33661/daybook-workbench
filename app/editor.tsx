"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronDown, Clock, Pin, RotateCcw, Trash2, X } from "lucide-react";
import {
  blankFields,
  composeTimestamp,
  dayKey,
  formatTimeHM,
  isValidDateKey,
  isValidTimeHM,
  nextMondayKey,
  shiftDayKey,
  type Entry,
  type Fields,
  type ProjectSummary,
} from "../lib/workbench";

export type Draft = {
  id: string;
  record?: Entry;
  initialBody?: string;
  initialProject: string;
  initialPerson: string;
  initialDateKey?: string;
  initialExpandFollow?: boolean;
};

type SavedDraft = {
  fields: Fields;
  follow: boolean;
  recordDate: string;
  recordTime: string;
  touchedTime: boolean;
  savedAt: number;
};

const NEW_DRAFT_KEY = "xingji-draft-new";
const editDraftKey = (id: string) => `xingji-draft-edit-${id}`;

function readSavedDraft(key: string): SavedDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    if (!parsed || !parsed.fields || typeof parsed.fields.body !== "string") return null;
    return {
      fields: {
        body: parsed.fields.body || "",
        project: parsed.fields.project || "",
        person: parsed.fields.person || "",
        action: parsed.fields.action || "",
        waiting: Boolean(parsed.fields.waiting),
        due: typeof parsed.fields.due === "string" ? parsed.fields.due : "",
      },
      follow: Boolean(parsed.follow),
      recordDate: typeof parsed.recordDate === "string" ? parsed.recordDate : "",
      recordTime: typeof parsed.recordTime === "string" ? parsed.recordTime : "",
      touchedTime: Boolean(parsed.touchedTime),
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function hasSavedNewDraft(): boolean {
  const saved = readSavedDraft(NEW_DRAFT_KEY);
  return Boolean(saved && (saved.fields.body.trim() || saved.fields.action.trim()));
}

function clearSavedDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

type Props = {
  draft: Draft;
  projects: ProjectSummary[];
  people: string[];
  demo: boolean;
  now: number;
  timeZone: string;
  onClose: () => void;
  onSave: (draft: Draft, values: Fields, created: number) => Promise<void>;
  onDelete?: (entry: Entry) => Promise<void>;
  onDraftChange?: () => void;
};

function buildBaseState(draft: Draft, now: number, timeZone: string) {
  const today = dayKey(now, timeZone);
  const nowTime = formatTimeHM(now, timeZone);
  if (draft.record) {
    return {
      fields: {
        body: draft.record.body,
        person: draft.record.person,
        project: draft.record.project,
        action: draft.record.action,
        due: draft.record.due,
        waiting: draft.record.waiting,
      },
      follow: Boolean(draft.record.action || draft.initialExpandFollow),
      recordDate: dayKey(draft.record.created, timeZone),
      recordTime: formatTimeHM(draft.record.created, timeZone),
      touchedTime: false,
    };
  }
  const hasExplicitDate = Boolean(draft.initialDateKey && isValidDateKey(draft.initialDateKey));
  return {
    fields: {
      ...blankFields,
      body: draft.initialBody || "",
      project: draft.initialProject,
      person: draft.initialPerson,
    },
    follow: Boolean(draft.initialExpandFollow),
    recordDate: hasExplicitDate ? draft.initialDateKey! : today,
    recordTime: nowTime,
    touchedTime: Boolean(hasExplicitDate && draft.initialDateKey !== today),
  };
}

function statesDiffer(
  a: { fields: Fields; recordDate: string; recordTime: string },
  b: { fields: Fields; recordDate: string; recordTime: string },
) {
  return (
    a.fields.body !== b.fields.body ||
    a.fields.project !== b.fields.project ||
    a.fields.person !== b.fields.person ||
    a.fields.action !== b.fields.action ||
    a.fields.due !== b.fields.due ||
    a.fields.waiting !== b.fields.waiting ||
    a.recordDate !== b.recordDate ||
    a.recordTime !== b.recordTime
  );
}

export default function Editor({
  draft,
  projects,
  people,
  demo,
  now,
  timeZone,
  onClose,
  onSave,
  onDelete,
  onDraftChange,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const storageKey = draft.record ? editDraftKey(draft.record.id) : NEW_DRAFT_KEY;
  const today = dayKey(now, timeZone);
  const yesterday = shiftDayKey(today, -1);
  const twoDaysAgo = shiftDayKey(today, -2);
  const tomorrow = shiftDayKey(today, 1);
  const dayAfterTomorrow = shiftDayKey(today, 2);
  const nextMonday = nextMondayKey(today);

  const [base] = useState(() => buildBaseState(draft, now, timeZone));

  const [initial] = useState(() => {
    const saved = readSavedDraft(storageKey);
    if (!saved) return { ...base, restored: false };
    const hasMeaningfulContent = Boolean(saved.fields.body.trim() || saved.fields.action.trim());
    if (draft.record) {
      const differs = statesDiffer(saved, base);
      if (differs) {
        return {
          fields: saved.fields,
          follow: saved.follow,
          recordDate: isValidDateKey(saved.recordDate) ? saved.recordDate : base.recordDate,
          recordTime: isValidTimeHM(saved.recordTime) ? saved.recordTime : base.recordTime,
          touchedTime: saved.touchedTime,
          restored: true,
        };
      }
      return { ...base, restored: false };
    }
    if (hasMeaningfulContent && !draft.initialBody?.trim()) {
      return {
        fields: saved.fields,
        follow: saved.follow,
        recordDate: isValidDateKey(saved.recordDate) ? saved.recordDate : base.recordDate,
        recordTime: isValidTimeHM(saved.recordTime) ? saved.recordTime : base.recordTime,
        touchedTime: saved.touchedTime,
        restored: true,
      };
    }
    return { ...base, restored: false };
  });

  const [fields, setFields] = useState<Fields>(initial.fields);
  const [follow, setFollow] = useState(initial.follow);
  const [recordDate, setRecordDate] = useState(initial.recordDate);
  const [recordTime, setRecordTime] = useState(initial.recordTime);
  const [touchedTime, setTouchedTime] = useState(initial.touchedTime);
  const [showCustomTime, setShowCustomTime] = useState(
    () => Boolean(draft.record) || initial.recordDate !== today,
  );
  const [restored, setRestored] = useState(initial.restored);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const finishedRef = useRef(false);

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();

    // Adapt bottom sheet height dynamically when iOS/Android soft keyboard opens or viewport resizes
    const vv = window.visualViewport;
    const syncViewport = () => {
      if (!node) return;
      const visibleHeight = vv ? Math.min(window.innerHeight, vv.height) : window.innerHeight;
      if (visibleHeight > 0) {
        node.style.setProperty("--vv-height", `${Math.floor(visibleHeight)}px`);
      }
    };
    syncViewport();
    window.addEventListener("resize", syncViewport);
    vv?.addEventListener("resize", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      vv?.removeEventListener("resize", syncViewport);
      node?.close();
    };
  }, []);

  // Auto-save unsaved draft to localStorage so switching apps on mobile never loses text
  useEffect(() => {
    if (finishedRef.current) return;
    const isDirty = draft.record
      ? statesDiffer({ fields, recordDate, recordTime }, base)
      : Boolean(fields.body.trim() || fields.action.trim());

    if (isDirty) {
      try {
        const payload: SavedDraft = {
          fields,
          follow,
          recordDate,
          recordTime,
          touchedTime,
          savedAt: Date.now(),
        };
        localStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {
        // ignore storage quota errors
      }
    } else {
      clearSavedDraft(storageKey);
    }
    onDraftChange?.();
  }, [fields, follow, recordDate, recordTime, touchedTime, storageKey, draft.record, base, onDraftChange]);

  const put = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    if (error) setError("");
  };

  function discardDraft() {
    clearSavedDraft(storageKey);
    setFields(base.fields);
    setFollow(base.follow);
    setRecordDate(base.recordDate);
    setRecordTime(base.recordTime);
    setTouchedTime(base.touchedTime);
    setRestored(false);
    setError("");
    onDraftChange?.();
  }

  const projectQuery = fields.project.trim().toLocaleLowerCase();
  const projectSuggestions = useMemo(() => {
    const list = projectQuery
      ? projects.filter((p) => p.name.toLocaleLowerCase().includes(projectQuery))
      : projects.filter((p) => p.status !== "archived");
    return list.slice(0, 10);
  }, [projects, projectQuery]);

  const isNewProject = Boolean(
    fields.project.trim() && !projects.some((p) => p.name === fields.project.trim()),
  );

  const personQuery = fields.person.trim().toLocaleLowerCase();
  const personSuggestions = useMemo(() => {
    const list = personQuery
      ? people.filter((name) => name.toLocaleLowerCase().includes(personQuery))
      : people;
    return list.slice(0, 10);
  }, [people, personQuery]);

  const busy = saving || deleting;

  async function submitForm() {
    if (busy) return;
    const body = fields.body.trim();
    const action = follow ? fields.action.trim() : "";
    if (!body) {
      setError("请填写记录内容。");
      return;
    }
    if (follow && !action) {
      setError("已展开「下一步」，请填写跟进事项或先收起。");
      return;
    }
    if (!isValidDateKey(recordDate)) {
      setError("记录日期格式无效。");
      return;
    }

    let createdTs: number;
    if (draft.record && !touchedTime) {
      createdTs = draft.record.created;
    } else if (!draft.record && !touchedTime && recordDate === today) {
      createdTs = Date.now();
    } else {
      createdTs = composeTimestamp(recordDate, recordTime, timeZone);
    }

    setSaving(true);
    setError("");
    try {
      await onSave(
        draft,
        {
          body,
          action,
          person: fields.person.trim(),
          project: fields.project.trim(),
          waiting: Boolean(action && fields.waiting),
          due: action ? fields.due : "",
        },
        createdTs,
      );
      finishedRef.current = true;
      clearSavedDraft(storageKey);
      onDraftChange?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，草稿已保留在本地。");
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!draft.record || !onDelete || busy) return;
    setDeleting(true);
    setError("");
    try {
      await onDelete(draft.record);
      finishedRef.current = true;
      clearSavedDraft(storageKey);
      onDraftChange?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "删除失败，请重试。");
      setDeleting(false);
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void submitForm();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog editor-dialog"
      aria-labelledby="editor-heading"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !busy) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <form
        className="sheet-form"
        onKeyDown={handleKeyDown}
        onSubmit={(event) => {
          event.preventDefault();
          void submitForm();
        }}
      >
        <header className="dialog-head sheet-head">
          <div>
            <h2 id="editor-heading">{draft.record ? "编辑记录" : "记一笔"}</h2>
            <p className="dialog-sub">
              {demo ? "示例工作台体验数据" : "存当前设备，自动暂存草稿"}
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="关闭编辑框"
            disabled={busy}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className="sheet-body">
          {restored && (
            <div className="draft-banner" role="status">
              <span>已恢复上次未保存的草稿</span>
              <button type="button" onClick={discardDraft}>
                <RotateCcw size={13} />
                清空恢复
              </button>
            </div>
          )}

          <label>
            记录内容
            <textarea
              name="body"
              autoFocus
              required
              maxLength={12000}
              value={fields.body}
              onChange={(e) => put("body", e.target.value)}
              placeholder="刚才推进了什么？记下沟通结论、进展或一个想法。"
              rows={4}
            />
          </label>

          <div className="picker-block">
            <label>
              <span className="label-row">
                <span>项目</span>
                {isNewProject && (
                  <small className="new-tag-hint">+ 将新建项目「{fields.project.trim()}」</small>
                )}
              </span>
              <div className="clearable-input">
                <input
                  value={fields.project}
                  onChange={(e) => put("project", e.target.value)}
                  maxLength={100}
                  placeholder="输入项目名，或直接点选下方标签"
                />
                {fields.project && (
                  <button
                    type="button"
                    className="input-clear"
                    aria-label="清空项目"
                    onClick={() => put("project", "")}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </label>
            {projectSuggestions.length > 0 && (
              <div className="chip-row scroll-chips" aria-label="快捷选择项目">
                {projectSuggestions.map((p) => {
                  const active = fields.project.trim() === p.name;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      className="chip"
                      aria-pressed={active}
                      onClick={() => put("project", active ? "" : p.name)}
                    >
                      <i className={`dot-tone-${p.tone}`} />
                      <span>{p.name}</span>
                      {p.pinned && <Pin size={11} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="picker-block">
            <label>
              联系人
              <div className="clearable-input">
                <input
                  value={fields.person}
                  onChange={(e) => put("person", e.target.value)}
                  maxLength={100}
                  placeholder="相关同事/客户，留空为个人记录"
                />
                {fields.person && (
                  <button
                    type="button"
                    className="input-clear"
                    aria-label="清空联系人"
                    onClick={() => put("person", "")}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </label>
            {personSuggestions.length > 0 && (
              <div className="chip-row scroll-chips" aria-label="快捷选择联系人">
                {personSuggestions.map((name) => {
                  const active = fields.person.trim() === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      className="chip"
                      aria-pressed={active}
                      onClick={() => put("person", active ? "" : name)}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="picker-block">
            <div className="label-row">
              <span className="field-caption inline-caption">
                <Calendar size={14} />
                记录日期
              </span>
              <button
                type="button"
                className="subtle-link"
                onClick={() => setShowCustomTime((v) => !v)}
              >
                <Clock size={13} />
                {showCustomTime ? "收起具体时间" : `${recordDate} ${recordTime}`}
              </button>
            </div>
            <div className="chip-row">
              {[
                { key: today, label: "今天" },
                { key: yesterday, label: "昨天" },
                { key: twoDaysAgo, label: "前天" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="chip small-chip"
                  aria-pressed={recordDate === item.key}
                  onClick={() => {
                    setRecordDate(item.key);
                    setTouchedTime(true);
                  }}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                className="chip small-chip"
                aria-pressed={
                  recordDate !== today && recordDate !== yesterday && recordDate !== twoDaysAgo
                }
                onClick={() => setShowCustomTime(true)}
              >
                其他日期…
              </button>
            </div>
            {showCustomTime && (
              <div className="field-pair compact-pair">
                <label>
                  <small>日期</small>
                  <input
                    type="date"
                    aria-label="记录日期"
                    value={recordDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setRecordDate(e.target.value);
                        setTouchedTime(true);
                      }
                    }}
                  />
                </label>
                <label>
                  <small>时间</small>
                  <input
                    type="time"
                    aria-label="记录时间"
                    value={recordTime}
                    onChange={(e) => {
                      if (e.target.value) {
                        setRecordTime(e.target.value);
                        setTouchedTime(true);
                      }
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          <div className="follow-section">
            <button
              className="follow-toggle"
              type="button"
              aria-expanded={follow}
              onClick={() => setFollow((prev) => !prev)}
            >
              <ChevronDown size={16} className={follow ? "turned" : ""} />
              {follow ? "下一步跟进" : "添加下一步跟进"}
            </button>

            {follow && (
              <div className="follow-fields">
                <label>
                  跟进事项
                  <input
                    required
                    value={fields.action}
                    onChange={(e) => put("action", e.target.value)}
                    maxLength={500}
                    placeholder="接下来要做什么？"
                  />
                </label>

                <div className="picker-block">
                  <span className="field-caption">跟进日期</span>
                  <div className="chip-row scroll-chips">
                    {[
                      { key: today, label: "今天" },
                      { key: tomorrow, label: "明天" },
                      { key: dayAfterTomorrow, label: "后天" },
                      { key: nextMonday, label: "下周一" },
                      { key: "", label: "不设日期" },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        className="chip small-chip"
                        aria-pressed={fields.due === opt.key}
                        onClick={() => put("due", opt.key)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <input
                    aria-label="自定义跟进日期"
                    type="date"
                    value={fields.due}
                    onChange={(e) => put("due", e.target.value)}
                  />
                </div>

                <div className="control-stack">
                  <span className="field-caption">由谁推进</span>
                  <div className="segments full-segments" role="group" aria-label="由谁推进">
                    <button
                      type="button"
                      aria-pressed={!fields.waiting}
                      onClick={() => put("waiting", false)}
                    >
                      我来处理
                    </button>
                    <button
                      type="button"
                      aria-pressed={fields.waiting}
                      onClick={() => put("waiting", true)}
                    >
                      等{fields.person.trim() || "对方"}回复
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="sheet-foot editor-foot">
          {draft.record && onDelete ? (
            confirmDelete ? (
              <div className="delete-confirm">
                <button
                  type="button"
                  className="danger-btn"
                  disabled={busy}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? "删除中…" : "确认删除"}
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="ghost-danger"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={16} />
                <span>删除</span>
              </button>
            )
          ) : (
            <span className="kbd-hint hide-sm">Ctrl / ⌘ + Enter 快速保存</span>
          )}

          {!confirmDelete && (
            <div className="foot-actions">
              <button type="button" className="secondary" onClick={onClose} disabled={busy}>
                取消
              </button>
              <button type="submit" className="primary" disabled={busy}>
                {saving ? "保存中…" : "保存记录"}
              </button>
            </div>
          )}
        </footer>
      </form>
    </dialog>
  );
}
