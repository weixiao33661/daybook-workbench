"use client";
import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  X,
} from "lucide-react";
import { exportFilename } from "../lib/markdown";
import {
  ensurePersistentStorage,
  getStorageHealth,
  parseBackupJson,
  serializeBackup,
  type StorageHealth,
  type StorageMode,
} from "../lib/storage";
import { dayKey, dayLabel, type Entry, type ProjectMeta } from "../lib/workbench";

type Props = {
  localRows: Entry[];
  localProjects: ProjectMeta[];
  storageMode: StorageMode;
  lastBackupAt: number | null;
  demo: boolean;
  now: number;
  timeZone: string;
  onClose: () => void;
  onToggleDemo: (next: boolean) => void;
  onImport: (params: {
    records: Entry[];
    projects: ProjectMeta[];
    mode: "merge" | "replace";
  }) => Promise<void>;
  onBackupExported: () => void;
  onClearAll: () => Promise<void>;
  onNotify: (msg: string) => void;
};

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "本机存储";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function downloadJson(content: string, filename: string) {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function BackupDialog({
  localRows,
  localProjects,
  storageMode,
  lastBackupAt,
  demo,
  now,
  timeZone,
  onClose,
  onToggleDemo,
  onImport,
  onBackupExported,
  onClearAll,
  onNotify,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [health, setHealth] = useState<StorageHealth | null>(null);
  const [swReady, setSwReady] = useState(false);
  const [parsed, setParsed] = useState<{
    filename: string;
    records: Entry[];
    projects: ProjectMeta[];
    exportedAt: string | null;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    let active = true;
    void getStorageHealth().then((info) => {
      if (active) setHealth(info);
    });
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration().then((reg) => {
        if (active && reg?.active) setSwReady(true);
      });
    }
    return () => {
      active = false;
      node?.close();
    };
  }, []);

  async function handleRequestPersist() {
    const granted = await ensurePersistentStorage();
    const info = await getStorageHealth();
    setHealth(info);
    onNotify(
      granted
        ? "已开启浏览器防清理持久化保护"
        : "浏览器暂未授予持久化标记，建议定期导出 JSON 备份",
    );
  }

  function handleExportJson() {
    const filename = exportFilename({ range: "all", format: "json", now, timeZone });
    const content = serializeBackup({
      rows: localRows,
      projects: localProjects,
      timeZone,
      now,
    });
    downloadJson(content, filename);
    onBackupExported();
    onNotify(`已导出备份 ${filename}`);
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      const text = await file.text();
      const result = parseBackupJson(text);
      if (!result.ok) {
        setParsed(null);
        setError(result.error);
        return;
      }
      setParsed({
        filename: file.name,
        records: result.records,
        projects: result.projects,
        exportedAt: result.exportedAt,
      });
    } catch {
      setError("读取备份文件失败，请重试。");
    }
  }

  async function handleApplyImport(mode: "merge" | "replace") {
    if (!parsed || importing) return;
    setImporting(true);
    setError("");
    try {
      await onImport({ records: parsed.records, projects: parsed.projects, mode });
      setParsed(null);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "导入失败，请检查文件。");
      setImporting(false);
    }
  }

  const backupLabel = lastBackupAt
    ? dayLabel(dayKey(lastBackupAt, timeZone), now, timeZone)
    : "尚未备份";

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog compact-dialog"
      aria-labelledby="backup-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!importing) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !importing) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <header className="dialog-head sheet-head">
        <div>
          <h2 id="backup-heading">本机数据与换机</h2>
          <p className="dialog-sub">数据仅保存在当前设备，不上传任何服务器</p>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="关闭"
          disabled={importing}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>

      <div className="sheet-body">
        <div className="vault-grid">
          <div className="vault-stat">
            <strong>{localRows.length}</strong>
            <small>本机记录</small>
          </div>
          <div className="vault-stat">
            <strong>{localProjects.length}</strong>
            <small>项目数</small>
          </div>
          <div className="vault-stat">
            <strong>{formatBytes(health?.usageBytes ?? null)}</strong>
            <small>{storageMode === "indexeddb" ? "IndexedDB" : "LocalStorage"}</small>
          </div>
        </div>

        <div className="vault-badges">
          <span className="vault-badge ok">
            <HardDrive size={13} />
            {storageMode === "indexeddb" ? "IndexedDB 本机库" : "浏览器降级存储"}
          </span>
          {health?.persisted ? (
            <span className="vault-badge ok">
              <ShieldCheck size={13} />
              防清理保护已开启
            </span>
          ) : (
            <button type="button" className="vault-badge" onClick={() => void handleRequestPersist()}>
              <ShieldCheck size={13} />
              申请防清理保护
            </button>
          )}
          <span className={`vault-badge${swReady ? " ok" : ""}`}>
            <Wifi size={13} />
            {swReady ? "离线 PWA 已就绪" : "在线模式"}
          </span>
          <span className="vault-badge">
            <CheckCircle2 size={13} />
            上次备份：{backupLabel}
          </span>
        </div>

        <div className="vault-section">
          <div className="vault-section-title">导出备份 / 换机迁移</div>
          <p className="vault-hint">
            将当前设备的全部记录与项目导出为 JSON 文件；在另一台手机或平板导入时可选择「智能合并」，轻松实现双端互传。
          </p>
          <div className="import-actions">
            <button type="button" className="primary small-btn" onClick={handleExportJson}>
              <Download size={15} />
              导出 JSON 备份
            </button>
            <button
              type="button"
              className="secondary small-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} />
              选择备份文件导入
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="file-input-hidden"
              onChange={(e) => void handleFileSelect(e)}
            />
          </div>

          {parsed && (
            <div className="import-preview" role="status">
              <div>
                <strong>已解析：{parsed.filename}</strong>
                <div>
                  包含 {parsed.records.length} 条记录、{parsed.projects.length} 个项目
                  {parsed.exportedAt ? `（备份于 ${parsed.exportedAt.slice(0, 10)}）` : ""}
                </div>
              </div>
              <div className="import-actions">
                <button
                  type="button"
                  className="primary small-btn"
                  disabled={importing}
                  onClick={() => void handleApplyImport("merge")}
                >
                  {importing ? "处理中…" : "智能合并（推荐）"}
                </button>
                <button
                  type="button"
                  className="secondary small-btn"
                  disabled={importing}
                  onClick={() => void handleApplyImport("replace")}
                >
                  完全覆盖还原
                </button>
                <button
                  type="button"
                  className="secondary small-btn"
                  disabled={importing}
                  onClick={() => setParsed(null)}
                >
                  取消
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="vault-section">
          <div className="vault-section-title">体验模式</div>
          <div className="import-actions">
            <button
              type="button"
              className="secondary small-btn"
              onClick={() => onToggleDemo(!demo)}
            >
              <Sparkles size={15} />
              {demo ? "返回本机工作台" : "切换到示例工作台"}
            </button>
          </div>
        </div>

        {localRows.length > 0 || localProjects.length > 0 ? (
          <div className="danger-zone">
            {confirmClear ? (
              <>
                <span className="error">将永久删除当前设备上的全部记录，确认继续？</span>
                <div className="delete-confirm">
                  <button
                    type="button"
                    className="danger-btn small-btn"
                    onClick={async () => {
                      await onClearAll();
                      setConfirmClear(false);
                    }}
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    className="secondary small-btn"
                    onClick={() => setConfirmClear(false)}
                  >
                    取消
                  </button>
                </div>
              </>
            ) : (
              <>
                <small>清空当前设备数据前，建议先导出一次 JSON 备份。</small>
                <button
                  type="button"
                  className="ghost-danger small-btn"
                  onClick={() => setConfirmClear(true)}
                >
                  <Trash2 size={14} />
                  清空本机数据
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>

      <footer className="sheet-foot">
        <button type="button" className="secondary" onClick={onClose} disabled={importing}>
          完成
        </button>
      </footer>
    </dialog>
  );
}
