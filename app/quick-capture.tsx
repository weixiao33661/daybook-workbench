"use client";
import { useMemo, useRef, useState } from "react";
import {
  Calendar,
  CircleCheck,
  Folder,
  PenLine,
  SendHorizontal,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import {
  nextMondayKey,
  parseQuickCaptureInput,
  shiftDayKey,
  type Fields,
  type ProjectSummary,
} from "../lib/workbench";

type Props = {
  projects: ProjectSummary[];
  people: string[];
  today: string;
  placeholder?: string;
  lockedProject?: string;
  lockedPerson?: string;
  compact?: boolean;
  onSubmit: (values: Fields) => Promise<void>;
  onExpandEditor: (initial: {
    body: string;
    project?: string;
    person?: string;
  }) => void;
};

export default function QuickCapture({
  projects,
  people,
  today,
  placeholder = "记一句进展，支持 #项目 @人 !待办…",
  lockedProject = "",
  lockedPerson = "",
  compact = false,
  onSubmit,
  onExpandEditor,
}: Props) {
  const [text, setText] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [pickedProject, setPickedProject] = useState("");
  const [pickedPerson, setPickedPerson] = useState("");
  const [showFollow, setShowFollow] = useState(false);
  const [actionText, setActionText] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [due, setDue] = useState("");
  const [activeTray, setActiveTray] = useState<"none" | "project" | "person">("none");
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseQuickCaptureInput(text, today), [text, today]);

  const effectiveProject = lockedProject || pickedProject || parsed.project;
  const effectivePerson = lockedPerson || pickedPerson || parsed.person;
  const effectiveAction = (showFollow ? actionText.trim() : "") || parsed.action;
  const effectiveWaiting = showFollow ? waiting : parsed.waiting;
  const effectiveDue = (showFollow ? due : "") || parsed.due;

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== "archived").slice(0, 7),
    [projects],
  );
  const recentPeople = useMemo(() => people.slice(0, 7), [people]);

  const hasDetectedTokens = Boolean(
    (!lockedProject && parsed.project) ||
      (!lockedPerson && parsed.person) ||
      parsed.action,
  );
  const hasStructuredSelection = Boolean(
    pickedProject || pickedPerson || showFollow || hasDetectedTokens,
  );

  const tomorrow = today ? shiftDayKey(today, 1) : "";
  const nextMon = today ? nextMondayKey(today) : "";

  async function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    const raw = text.trim();
    if (!raw && !effectiveAction) return;

    setSubmitting(true);
    try {
      await onSubmit({
        body: raw ? parsed.body : effectiveAction,
        project: effectiveProject,
        person: effectivePerson,
        action: effectiveAction,
        waiting: Boolean(effectiveAction && effectiveWaiting),
        due: effectiveAction ? effectiveDue : "",
      });
      setText("");
      setPickedProject("");
      setPickedPerson("");
      setShowFollow(false);
      setActionText("");
      setWaiting(false);
      setDue("");
      setActiveTray("none");
      setExpanded(false);
    } finally {
      setSubmitting(false);
    }
  }

  function handleExpandToFullEditor() {
    const bodyOut = text.trim() ? parsed.body : "";
    const projOut = effectiveProject || undefined;
    const personOut = effectivePerson || undefined;
    setText("");
    setPickedProject("");
    setPickedPerson("");
    setShowFollow(false);
    setActionText("");
    setDue("");
    setActiveTray("none");
    setExpanded(false);
    onExpandEditor({ body: bodyOut, project: projOut, person: personOut });
  }

  return (
    <form
      className={`quick-capture-card${expanded || hasStructuredSelection ? " is-expanded" : ""}${compact ? " is-compact" : ""}`}
      onSubmit={(e) => void handleFormSubmit(e)}
    >
      <div className="quick-capture-row">
        <PenLine size={17} className="quick-capture-lead" />
        <input
          ref={inputRef}
          aria-label="快速记一句"
          placeholder={placeholder}
          maxLength={12000}
          value={text}
          onFocus={() => setExpanded(true)}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !text && !hasStructuredSelection) {
              setExpanded(false);
              setActiveTray("none");
              inputRef.current?.blur();
            }
          }}
        />
        <div className="quick-capture-actions">
          <button
            type="button"
            className="icon-button"
            title="展开完整编辑窗"
            aria-label="展开完整编辑"
            onClick={handleExpandToFullEditor}
          >
            <SlidersHorizontal size={16} />
          </button>
          {(text.trim() || effectiveAction) && (
            <button type="submit" className="primary small-btn" disabled={submitting}>
              <SendHorizontal size={14} />
              {submitting ? "保存中" : "记下"}
            </button>
          )}
        </div>
      </div>

      {(expanded || hasStructuredSelection) && (
        <div className="quick-capture-meta">
          <div className="quick-meta-bar">
            {!lockedProject && (
              <button
                type="button"
                className={`quick-pill${effectiveProject ? " is-filled" : ""}${activeTray === "project" ? " is-open" : ""}`}
                onClick={() => setActiveTray((t) => (t === "project" ? "none" : "project"))}
              >
                <Folder size={13} />
                <span>{effectiveProject || "项目"}</span>
                {pickedProject && (
                  <span
                    className="quick-pill-x"
                    role="button"
                    tabIndex={-1}
                    aria-label="清除所选项目"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPickedProject("");
                    }}
                  >
                    <X size={11} />
                  </span>
                )}
              </button>
            )}

            {!lockedPerson && (
              <button
                type="button"
                className={`quick-pill${effectivePerson ? " is-filled" : ""}${activeTray === "person" ? " is-open" : ""}`}
                onClick={() => setActiveTray((t) => (t === "person" ? "none" : "person"))}
              >
                <User size={13} />
                <span>{effectivePerson || "联系人"}</span>
                {pickedPerson && (
                  <span
                    className="quick-pill-x"
                    role="button"
                    tabIndex={-1}
                    aria-label="清除所选联系人"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPickedPerson("");
                    }}
                  >
                    <X size={11} />
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              className={`quick-pill${showFollow || parsed.action ? " is-filled" : ""}`}
              onClick={() => {
                setShowFollow((v) => !v);
                setActiveTray("none");
              }}
            >
              <CircleCheck size={13} />
              <span>
                {parsed.action && !showFollow
                  ? `待办: ${parsed.action.slice(0, 12)}${parsed.action.length > 12 ? "…" : ""}`
                  : showFollow
                    ? "跟进待办"
                    : "+ 加跟进"}
              </span>
            </button>

            {!hasStructuredSelection && !text && (
              <span className="quick-syntax-hint hide-sm">
                小技巧：输入 <code>#项目</code> <code>@人</code> <code>!待办</code> 自动识别
              </span>
            )}

            {!text && !hasStructuredSelection && (
              <button
                type="button"
                className="quick-collapse-btn"
                onClick={() => {
                  setExpanded(false);
                  setActiveTray("none");
                }}
              >
                收起
              </button>
            )}
          </div>

          {activeTray === "project" && !lockedProject && (
            <div className="quick-tray chip-row scroll-chips" role="group" aria-label="快捷选择项目">
              {activeProjects.length ? (
                activeProjects.map((p) => {
                  const active = pickedProject === p.name;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      className="chip small-chip"
                      aria-pressed={active}
                      onClick={() => {
                        setPickedProject(active ? "" : p.name);
                        setActiveTray("none");
                        inputRef.current?.focus();
                      }}
                    >
                      <i className={`dot-tone-${p.tone}`} />
                      {p.name}
                    </button>
                  );
                })
              ) : (
                <small className="quick-tray-empty">暂无项目，可在输入框写 #新项目名 自动新建</small>
              )}
            </div>
          )}

          {activeTray === "person" && !lockedPerson && (
            <div className="quick-tray chip-row scroll-chips" role="group" aria-label="快捷选择联系人">
              {recentPeople.length ? (
                recentPeople.map((name) => {
                  const active = pickedPerson === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      className="chip small-chip"
                      aria-pressed={active}
                      onClick={() => {
                        setPickedPerson(active ? "" : name);
                        setActiveTray("none");
                        inputRef.current?.focus();
                      }}
                    >
                      {name}
                    </button>
                  );
                })
              ) : (
                <small className="quick-tray-empty">暂无历史联系人，可直接在输入框写 @姓名</small>
              )}
            </div>
          )}

          {showFollow && (
            <div className="quick-follow-box">
              <input
                type="text"
                className="quick-follow-input"
                aria-label="下一步跟进内容"
                placeholder="下一步要跟进什么？（回车连同进展一起保存）"
                maxLength={500}
                value={actionText}
                onChange={(e) => setActionText(e.target.value)}
              />
              <div className="quick-follow-controls">
                <div className="chip-row scroll-chips">
                  {[
                    { key: today, label: "今天" },
                    { key: tomorrow, label: "明天" },
                    { key: nextMon, label: "下周一" },
                    { key: "", label: "不设日期" },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      className="chip small-chip"
                      aria-pressed={due === opt.key}
                      onClick={() => setDue(opt.key)}
                    >
                      <Calendar size={11} />
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`chip small-chip${waiting ? " is-wait-chip" : ""}`}
                  aria-pressed={waiting}
                  onClick={() => setWaiting((w) => !w)}
                >
                  {waiting ? `等${effectivePerson || "对方"}回复` : "我来处理"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
