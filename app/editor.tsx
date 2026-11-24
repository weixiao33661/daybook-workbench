"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { blank, type Entry, type Fields } from "../lib/workbench";

export type Draft = { id: string; record?: Entry; initialProject: string; initialPerson: string };
type Props = {
  draft: Draft; projects: string[]; people: string[]; demo: boolean;
  onClose: () => void; onSave: (draft: Draft, values: Fields) => Promise<void>;
};
export default function Editor({ draft, projects, people, demo, onClose, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState<Fields>(() => draft.record ? {
    body: draft.record.body, person: draft.record.person, project: draft.record.project,
    action: draft.record.action, due: draft.record.due, waiting: draft.record.waiting,
  } : { ...blank, project: draft.initialProject, person: draft.initialPerson });
  const [follow, setFollow] = useState(Boolean(fields.action));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { const node = dialog.current; node?.showModal(); return () => node?.close(); }, []);
  const put = (key: keyof Fields, value: string | boolean) => setFields(prev => ({ ...prev, [key]: value }));
  return <dialog ref={dialog} aria-labelledby="editor-heading" onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (saving) return;
      const body = fields.body.trim(), action = follow ? fields.action.trim() : "";
      if (!body || (follow && !action)) { setError("请填写记录内容和已展开的下一步。"); return; }
      setSaving(true); setError("");
      try {
        await onSave(draft, { body, action, person: fields.person.trim(), project: fields.project.trim(),
          waiting: Boolean(action && fields.waiting), due: action ? fields.due : "" });
        onClose();
      } catch (e) { setError(e instanceof Error ? e.message : "保存失败，请重试。"); setSaving(false); }
    }}>
      <header className="dialog-head"><div><small>{demo ? "示例工作台 · 本机" : "个人工作台"}</small><h2 id="editor-heading">{draft.record ? "编辑记录" : "记一笔"}</h2></div>
        <button type="button" className="icon-button" aria-label="关闭编辑框" disabled={saving} onClick={onClose}><X size={20}/></button></header>
      <label>记录内容<textarea name="body" autoFocus required maxLength={12000} value={fields.body} onChange={e => put("body", e.target.value)} placeholder="刚才聊了什么？记下进展、结论或一个想法。" rows={4}/></label>
      <div className="field-pair"><label>项目<input value={fields.project} onChange={e => put("project", e.target.value)} list="suggest-projects" maxLength={100} placeholder="输入或选择项目"/></label>
        <label>联系人<input value={fields.person} onChange={e => put("person", e.target.value)} list="suggest-people" maxLength={100} placeholder="输入或选择姓名"/></label></div>
      <datalist id="suggest-projects">{projects.map(x => <option key={x} value={x}/>)}</datalist>
      <datalist id="suggest-people">{people.map(x => <option key={x} value={x}/>)}</datalist>
      <button className="follow-toggle" type="button" aria-expanded={follow} onClick={() => setFollow(!follow)}><ChevronDown size={16} className={follow ? "turned" : ""}/>{follow ? "下一步" : "添加下一步"}</button>
      {follow && <div className="follow-fields"><label>跟进事项<input required value={fields.action} onChange={e => put("action", e.target.value)} maxLength={500} placeholder="接下来要做什么？"/></label>
        <div className="field-pair"><label>跟进日期<input aria-label="跟进日期" type="date" value={fields.due} onChange={e => put("due", e.target.value)}/></label>
        <label>由谁推进<select value={fields.waiting ? "wait" : "self"} onChange={e => put("waiting", e.target.value === "wait")}><option value="self">我来处理</option><option value="wait">等对方回复</option></select></label></div></div>}
      {error && <p className="error" role="alert">{error}</p>}
      <footer><button type="button" className="secondary" onClick={onClose} disabled={saving}>取消</button><button type="submit" className="primary" disabled={saving}>{saving ? "保存中…" : "保存记录"}</button></footer>
    </form>
  </dialog>;
}
