import {
  isValidDateKey,
  orderEntries,
  toneForName,
  type Entry,
  type ProjectMeta,
  type ProjectStatus,
} from "./workbench";

const DB_NAME = "xingji-daybook-v2";
const DB_VERSION = 1;
const STORE_RECORDS = "records";
const STORE_PROJECTS = "projects";
const STORE_META = "meta";
const FALLBACK_KEY = "xingji-local-fallback-v2";

export type StorageMode = "indexeddb" | "localstorage";

export type StorageHealth = {
  mode: StorageMode;
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  lastBackupAt: number | null;
};

export type WorkspaceData = {
  rows: Entry[];
  projects: ProjectMeta[];
  lastBackupAt: number | null;
  mode: StorageMode;
};

export type ParsedBackup =
  | {
      ok: true;
      records: Entry[];
      projects: ProjectMeta[];
      exportedAt: string | null;
    }
  | { ok: false; error: string };

export type ImportSummary = {
  rows: Entry[];
  projects: ProjectMeta[];
  addedRecords: number;
  updatedRecords: number;
  keptRecords: number;
  addedProjects: number;
  updatedProjects: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;
let useFallback = false;

type FallbackBlob = {
  rows: Entry[];
  projects: ProjectMeta[];
  lastBackupAt: number | null;
};

function readFallback(): FallbackBlob {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return { rows: [], projects: [], lastBackupAt: null };
    const parsed = JSON.parse(raw) as Partial<FallbackBlob>;
    return {
      rows: Array.isArray(parsed.rows) ? parsed.rows : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      lastBackupAt: typeof parsed.lastBackupAt === "number" ? parsed.lastBackupAt : null,
    };
  } catch {
    return { rows: [], projects: [], lastBackupAt: null };
  }
}

function writeFallback(data: FallbackBlob): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
  } catch {
    throw new Error("本机浏览器存储空间不足，请先导出备份并清理空间。");
  }
}

function openDb(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    useFallback = true;
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_RECORDS)) {
          const store = db.createObjectStore(STORE_RECORDS, { keyPath: "id" });
          store.createIndex("created", "created", { unique: false });
          store.createIndex("project", "project", { unique: false });
          store.createIndex("person", "person", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          const store = db.createObjectStore(STORE_PROJECTS, { keyPath: "name" });
          store.createIndex("updated", "updated", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "key" });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        useFallback = true;
        reject(req.error || new Error("Failed to open IndexedDB"));
      };
      req.onblocked = () => {
        dbPromise = null;
        reject(new Error("本机数据库被其他标签页占用，请关闭重复页面后重试。"));
      };
    } catch (err) {
      dbPromise = null;
      useFallback = true;
      reject(err);
    }
  });
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB request failed"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
  });
}

export async function ensurePersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage) return false;
  try {
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return Boolean(await navigator.storage.persist?.());
  } catch {
    return false;
  }
}

export async function getStorageHealth(): Promise<StorageHealth> {
  let persisted = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  if (typeof navigator !== "undefined" && navigator.storage) {
    try {
      persisted = Boolean(await navigator.storage.persisted?.());
      const est = await navigator.storage.estimate?.();
      if (est && typeof est.usage === "number") usageBytes = est.usage;
      if (est && typeof est.quota === "number") quotaBytes = est.quota;
    } catch {
      // ignore
    }
  }
  const snap = await loadWorkspaceLocal();
  return {
    mode: snap.mode,
    persisted,
    usageBytes,
    quotaBytes,
    lastBackupAt: snap.lastBackupAt,
  };
}

export async function loadWorkspaceLocal(): Promise<WorkspaceData> {
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_RECORDS, STORE_PROJECTS, STORE_META], "readonly");
      const [rows, projects, metaRow] = await Promise.all([
        reqToPromise(tx.objectStore(STORE_RECORDS).getAll() as IDBRequest<Entry[]>),
        reqToPromise(tx.objectStore(STORE_PROJECTS).getAll() as IDBRequest<ProjectMeta[]>),
        reqToPromise(
          tx.objectStore(STORE_META).get("lastBackupAt") as IDBRequest<
            { key: string; value: number } | undefined
          >,
        ),
      ]);
      return {
        rows: rows.slice().sort(orderEntries),
        projects,
        lastBackupAt: typeof metaRow?.value === "number" ? metaRow.value : null,
        mode: "indexeddb",
      };
    } catch {
      useFallback = true;
    }
  }
  const fb = readFallback();
  return {
    rows: fb.rows.slice().sort(orderEntries),
    projects: fb.projects,
    lastBackupAt: fb.lastBackupAt,
    mode: "localstorage",
  };
}

export async function saveRecordLocal(
  entry: Entry,
): Promise<{ row: Entry; project: ProjectMeta | null }> {
  void ensurePersistentStorage();
  const now = Date.now();
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_RECORDS, STORE_PROJECTS], "readwrite");
      tx.objectStore(STORE_RECORDS).put(entry);

      let projectMeta: ProjectMeta | null = null;
      if (entry.project) {
        const projStore = tx.objectStore(STORE_PROJECTS);
        const existing = (await reqToPromise(
          projStore.get(entry.project) as IDBRequest<ProjectMeta | undefined>,
        )) as ProjectMeta | undefined;
        projectMeta = existing
          ? { ...existing, updated: Math.max(existing.updated, now) }
          : {
              name: entry.project,
              status: "active",
              summary: "",
              pinned: false,
              tone: toneForName(entry.project),
              created: now,
              updated: now,
              revision: 1,
            };
        projStore.put(projectMeta);
      }

      await txDone(tx);
      return { row: entry, project: projectMeta };
    } catch {
      useFallback = true;
    }
  }

  const fb = readFallback();
  const rows = [entry, ...fb.rows.filter((r) => r.id !== entry.id)].sort(orderEntries);
  let projects = fb.projects;
  let projectMeta: ProjectMeta | null = null;
  if (entry.project) {
    const existing = projects.find((p) => p.name === entry.project);
    projectMeta = existing
      ? { ...existing, updated: Math.max(existing.updated, now) }
      : {
          name: entry.project,
          status: "active",
          summary: "",
          pinned: false,
          tone: toneForName(entry.project),
          created: now,
          updated: now,
          revision: 1,
        };
    projects = [projectMeta, ...projects.filter((p) => p.name !== entry.project)];
  }
  writeFallback({ ...fb, rows, projects });
  return { row: entry, project: projectMeta };
}

export async function deleteRecordLocal(id: string): Promise<void> {
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_RECORDS], "readwrite");
      tx.objectStore(STORE_RECORDS).delete(id);
      await txDone(tx);
      return;
    } catch {
      useFallback = true;
    }
  }
  const fb = readFallback();
  writeFallback({ ...fb, rows: fb.rows.filter((r) => r.id !== id) });
}

export async function saveProjectLocal(meta: ProjectMeta): Promise<ProjectMeta> {
  void ensurePersistentStorage();
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_PROJECTS], "readwrite");
      tx.objectStore(STORE_PROJECTS).put(meta);
      await txDone(tx);
      return meta;
    } catch {
      useFallback = true;
    }
  }
  const fb = readFallback();
  writeFallback({
    ...fb,
    projects: [meta, ...fb.projects.filter((p) => p.name !== meta.name)],
  });
  return meta;
}

export async function renameProjectLocal(
  oldName: string,
  newName: string,
  merge: boolean,
): Promise<{ rows: Entry[]; projects: ProjectMeta[]; target: ProjectMeta }> {
  const now = Date.now();
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_RECORDS, STORE_PROJECTS], "readwrite");
      const recStore = tx.objectStore(STORE_RECORDS);
      const projStore = tx.objectStore(STORE_PROJECTS);

      const [allRows, allProjects] = await Promise.all([
        reqToPromise(recStore.getAll() as IDBRequest<Entry[]>),
        reqToPromise(projStore.getAll() as IDBRequest<ProjectMeta[]>),
      ]);

      const source = allProjects.find((p) => p.name === oldName);
      const existingTarget = allProjects.find((p) => p.name === newName);
      if (existingTarget && !merge) {
        tx.abort();
        throw new Error(`项目「${newName}」已存在，请勾选合并或换个名称。`);
      }

      const nextRows = allRows.map((row) => {
        if (row.project !== oldName) return row;
        const updated: Entry = { ...row, project: newName, updated: now, revision: row.revision + 1 };
        recStore.put(updated);
        return updated;
      });

      const target: ProjectMeta = existingTarget
        ? {
            ...existingTarget,
            summary: existingTarget.summary || source?.summary || "",
            pinned: existingTarget.pinned || Boolean(source?.pinned),
            updated: now,
            revision: existingTarget.revision + 1,
          }
        : {
            name: newName,
            status: source?.status ?? "active",
            summary: source?.summary ?? "",
            pinned: source?.pinned ?? false,
            tone: source?.tone ?? toneForName(newName),
            created: source?.created ?? now,
            updated: now,
            revision: (source?.revision ?? 0) + 1,
          };

      projStore.delete(oldName);
      projStore.put(target);
      await txDone(tx);

      const nextProjects = [
        target,
        ...allProjects.filter((p) => p.name !== oldName && p.name !== newName),
      ];
      return { rows: nextRows.sort(orderEntries), projects: nextProjects, target };
    } catch (err) {
      if (err instanceof Error && err.message.includes("已存在")) throw err;
      useFallback = true;
    }
  }

  const fb = readFallback();
  const source = fb.projects.find((p) => p.name === oldName);
  const existingTarget = fb.projects.find((p) => p.name === newName);
  if (existingTarget && !merge) {
    throw new Error(`项目「${newName}」已存在，请勾选合并或换个名称。`);
  }
  const nextRows = fb.rows
    .map((r) =>
      r.project === oldName ? { ...r, project: newName, updated: now, revision: r.revision + 1 } : r,
    )
    .sort(orderEntries);
  const target: ProjectMeta = existingTarget
    ? {
        ...existingTarget,
        summary: existingTarget.summary || source?.summary || "",
        pinned: existingTarget.pinned || Boolean(source?.pinned),
        updated: now,
        revision: existingTarget.revision + 1,
      }
    : {
        name: newName,
        status: source?.status ?? "active",
        summary: source?.summary ?? "",
        pinned: source?.pinned ?? false,
        tone: source?.tone ?? toneForName(newName),
        created: source?.created ?? now,
        updated: now,
        revision: (source?.revision ?? 0) + 1,
      };
  const nextProjects = [
    target,
    ...fb.projects.filter((p) => p.name !== oldName && p.name !== newName),
  ];
  writeFallback({ ...fb, rows: nextRows, projects: nextProjects });
  return { rows: nextRows, projects: nextProjects, target };
}

export async function deleteProjectLocal(
  name: string,
  unlinkRecords: boolean,
): Promise<{ rows: Entry[]; projects: ProjectMeta[] }> {
  const now = Date.now();
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_RECORDS, STORE_PROJECTS], "readwrite");
      const recStore = tx.objectStore(STORE_RECORDS);
      const projStore = tx.objectStore(STORE_PROJECTS);

      const [allRows, allProjects] = await Promise.all([
        reqToPromise(recStore.getAll() as IDBRequest<Entry[]>),
        reqToPromise(projStore.getAll() as IDBRequest<ProjectMeta[]>),
      ]);

      const nextRows = unlinkRecords
        ? allRows.map((row) => {
            if (row.project !== name) return row;
            const updated: Entry = { ...row, project: "", updated: now, revision: row.revision + 1 };
            recStore.put(updated);
            return updated;
          })
        : allRows;

      projStore.delete(name);
      await txDone(tx);
      return {
        rows: nextRows.sort(orderEntries),
        projects: allProjects.filter((p) => p.name !== name),
      };
    } catch {
      useFallback = true;
    }
  }

  const fb = readFallback();
  const nextRows = unlinkRecords
    ? fb.rows.map((r) =>
        r.project === name ? { ...r, project: "", updated: now, revision: r.revision + 1 } : r,
      )
    : fb.rows;
  const nextProjects = fb.projects.filter((p) => p.name !== name);
  writeFallback({ ...fb, rows: nextRows, projects: nextProjects });
  return { rows: nextRows.sort(orderEntries), projects: nextProjects };
}

export async function setLastBackupTimestamp(ts: number): Promise<void> {
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_META], "readwrite");
      tx.objectStore(STORE_META).put({ key: "lastBackupAt", value: ts });
      await txDone(tx);
      return;
    } catch {
      useFallback = true;
    }
  }
  const fb = readFallback();
  writeFallback({ ...fb, lastBackupAt: ts });
}

export async function clearAllLocalData(): Promise<void> {
  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_RECORDS, STORE_PROJECTS], "readwrite");
      tx.objectStore(STORE_RECORDS).clear();
      tx.objectStore(STORE_PROJECTS).clear();
      await txDone(tx);
      return;
    } catch {
      useFallback = true;
    }
  }
  const fb = readFallback();
  writeFallback({ ...fb, rows: [], projects: [] });
}

export function serializeBackup(params: {
  rows: Entry[];
  projects: ProjectMeta[];
  timeZone: string;
  now: number;
}): string {
  return JSON.stringify(
    {
      app: "xingji-daybook",
      version: 2,
      exportedAt: new Date(params.now).toISOString(),
      timeZone: params.timeZone,
      projects: params.projects,
      records: params.rows,
    },
    null,
    2,
  );
}

function clampString(val: unknown, max: number): string {
  return typeof val === "string" ? val.trim().slice(0, max) : "";
}

function safeTimestamp(val: unknown, fallback: number): number {
  if (typeof val === "number" && Number.isFinite(val) && val > 946_684_800_000 && val < 4_102_444_800_000) {
    return Math.floor(val);
  }
  return fallback;
}

function normalizeStatus(val: unknown): ProjectStatus {
  if (val === "paused" || val === "archived") return val;
  return "active";
}

export function parseBackupJson(rawText: string): ParsedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "文件不是有效的 JSON 格式。" };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "备份数据结构无效。" };
  }

  const obj = parsed as Record<string, unknown>;
  const rawRecords = Array.isArray(obj.records)
    ? obj.records
    : Array.isArray(obj.rows)
      ? obj.rows
      : Array.isArray(obj.entries)
        ? obj.entries
        : null;

  if (!rawRecords) {
    return { ok: false, error: "未在备份文件中找到 records 记录数组。" };
  }

  const now = Date.now();
  const seenIds = new Set<string>();
  const records: Entry[] = [];

  for (const item of rawRecords) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const body = clampString(rec.body, 12000);
    if (!body) continue;

    let id = clampString(rec.id, 128);
    if (!id || seenIds.has(id)) {
      id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `imp-${now}-${records.length}`;
    }
    seenIds.add(id);

    const action = clampString(rec.action, 500);
    const rawDue = clampString(rec.due, 20);
    const due = action && isValidDateKey(rawDue) ? rawDue : "";
    const waiting = Boolean(action && rec.waiting);
    const done = Boolean(action && rec.done);
    const created = safeTimestamp(rec.created, now);
    const updated = safeTimestamp(rec.updated, created);
    const doneAt = done
      ? typeof rec.doneAt === "number"
        ? safeTimestamp(rec.doneAt, updated)
        : updated
      : null;
    const revision =
      typeof rec.revision === "number" && Number.isInteger(rec.revision) && rec.revision > 0
        ? rec.revision
        : 1;

    records.push({
      id,
      body,
      project: clampString(rec.project, 100),
      person: clampString(rec.person, 100),
      action,
      waiting,
      due,
      done,
      doneAt,
      created,
      updated,
      revision,
    });
  }

  const rawProjects = Array.isArray(obj.projects) ? obj.projects : [];
  const projMap = new Map<string, ProjectMeta>();
  for (const item of rawProjects) {
    if (!item || typeof item !== "object") continue;
    const proj = item as Record<string, unknown>;
    const name = clampString(proj.name, 100);
    if (!name) continue;
    const created = safeTimestamp(proj.created, now);
    const updated = safeTimestamp(proj.updated, created);
    const revision =
      typeof proj.revision === "number" && Number.isInteger(proj.revision) && proj.revision > 0
        ? proj.revision
        : 1;
    const tone =
      typeof proj.tone === "number" && Number.isInteger(proj.tone)
        ? ((proj.tone % 4) + 4) % 4
        : toneForName(name);

    projMap.set(name, {
      name,
      status: normalizeStatus(proj.status),
      summary: clampString(proj.summary, 300),
      pinned: Boolean(proj.pinned),
      tone,
      created,
      updated,
      revision,
    });
  }

  // Ensure every project referenced by imported records exists in projects list
  for (const rec of records) {
    if (rec.project && !projMap.has(rec.project)) {
      projMap.set(rec.project, {
        name: rec.project,
        status: "active",
        summary: "",
        pinned: false,
        tone: toneForName(rec.project),
        created: rec.created,
        updated: rec.updated,
        revision: 1,
      });
    }
  }

  const exportedAt = typeof obj.exportedAt === "string" ? obj.exportedAt : null;
  return {
    ok: true,
    records: records.sort(orderEntries),
    projects: [...projMap.values()],
    exportedAt,
  };
}

export async function importBackupLocal(params: {
  records: Entry[];
  projects: ProjectMeta[];
  mode: "merge" | "replace";
}): Promise<ImportSummary> {
  void ensurePersistentStorage();
  const current = await loadWorkspaceLocal();

  let finalRows: Entry[];
  let finalProjects: ProjectMeta[];
  let addedRecords = 0;
  let updatedRecords = 0;
  let keptRecords = 0;
  let addedProjects = 0;
  let updatedProjects = 0;

  if (params.mode === "replace") {
    finalRows = params.records.slice().sort(orderEntries);
    finalProjects = params.projects.slice();
    addedRecords = finalRows.length;
    addedProjects = finalProjects.length;
  } else {
    const rowMap = new Map(current.rows.map((r) => [r.id, r]));
    for (const incoming of params.records) {
      const existing = rowMap.get(incoming.id);
      if (!existing) {
        rowMap.set(incoming.id, incoming);
        addedRecords += 1;
      } else if (
        incoming.updated > existing.updated ||
        (incoming.updated === existing.updated && incoming.revision > existing.revision)
      ) {
        rowMap.set(incoming.id, incoming);
        updatedRecords += 1;
      } else {
        keptRecords += 1;
      }
    }
    finalRows = [...rowMap.values()].sort(orderEntries);

    const projMap = new Map(current.projects.map((p) => [p.name, p]));
    for (const incoming of params.projects) {
      const existing = projMap.get(incoming.name);
      if (!existing) {
        projMap.set(incoming.name, incoming);
        addedProjects += 1;
      } else if (
        incoming.updated > existing.updated ||
        (incoming.updated === existing.updated && incoming.revision > existing.revision)
      ) {
        projMap.set(incoming.name, {
          ...incoming,
          summary: incoming.summary || existing.summary,
          pinned: incoming.pinned || existing.pinned,
        });
        updatedProjects += 1;
      }
    }
    finalProjects = [...projMap.values()];
  }

  if (!useFallback) {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_RECORDS, STORE_PROJECTS], "readwrite");
      const recStore = tx.objectStore(STORE_RECORDS);
      const projStore = tx.objectStore(STORE_PROJECTS);
      if (params.mode === "replace") {
        recStore.clear();
        projStore.clear();
      }
      for (const r of finalRows) recStore.put(r);
      for (const p of finalProjects) projStore.put(p);
      await txDone(tx);
      return {
        rows: finalRows,
        projects: finalProjects,
        addedRecords,
        updatedRecords,
        keptRecords,
        addedProjects,
        updatedProjects,
      };
    } catch {
      useFallback = true;
    }
  }

  const fb = readFallback();
  writeFallback({ ...fb, rows: finalRows, projects: finalProjects });
  return {
    rows: finalRows,
    projects: finalProjects,
    addedRecords,
    updatedRecords,
    keptRecords,
    addedProjects,
    updatedProjects,
  };
}
