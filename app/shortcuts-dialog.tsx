"use client";
import { useEffect, useRef } from "react";
import { Keyboard, X } from "lucide-react";

type Props = {
  onClose: () => void;
};

const SHORTCUT_GROUPS = [
  {
    title: "高效直达",
    items: [
      { keys: ["⌘ / Ctrl", "K"], desc: "打开命令面板与全局搜索" },
      { keys: ["N"], desc: "新建一条工作记录" },
      { keys: ["E"], desc: "打开日报 / 周报导出" },
      { keys: ["B"], desc: "切换 6 张北欧实景背景" },
      { keys: ["T"], desc: "切换暮色玻璃 / 晨雾玻璃模式" },
      { keys: ["?"], desc: "查看快捷键说明" },
    ],
  },
  {
    title: "视图切换",
    items: [
      { keys: ["1"], desc: "切换到「今天」工作台" },
      { keys: ["2"], desc: "切换到「项目」管理" },
      { keys: ["3"], desc: "切换到「联系人」沟通视图" },
    ],
  },
  {
    title: "输入与编辑",
    items: [
      { keys: ["⌘ / Ctrl", "↵"], desc: "在编辑弹窗中快速保存记录" },
      { keys: ["#项目", "@人", "!待办"], desc: "在速记栏自动识别项目、联系人与跟进" },
      { keys: ["ESC"], desc: "关闭当前弹窗或清空搜索" },
    ],
  },
];

export default function ShortcutsDialog({ onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog compact-dialog"
      aria-labelledby="shortcuts-heading"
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
          <h2 id="shortcuts-heading" className="inline-title">
            <Keyboard size={18} />
            快捷键与速记语法
          </h2>
          <p className="dialog-sub">桌面端全键盘直达工作流</p>
        </div>
        <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>
          <X size={20} />
        </button>
      </header>

      <div className="sheet-body">
        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.title} className="shortcut-group">
            <div className="shortcut-group-title">{group.title}</div>
            <ul className="shortcut-list">
              {group.items.map((row) => (
                <li key={row.desc}>
                  <span>{row.desc}</span>
                  <span className="shortcut-keys">
                    {row.keys.map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <footer className="sheet-foot">
        <button type="button" className="primary small-btn" onClick={onClose}>
          知道了
        </button>
      </footer>
    </dialog>
  );
}
