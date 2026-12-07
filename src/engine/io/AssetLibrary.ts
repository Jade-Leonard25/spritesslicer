export type AssetKind =
  | "image"
  | "slice"
  | "sprite"
  | "tileset"
  | "map"
  | "background"
  | "scene"
  | "animation"
  | "script"
  | "other";

export interface AssetMetadata {
  id: string;
  projectId: string;
  name: string;
  kind: AssetKind;
  mimeType: string;
  size: number;
  createdAt: number;
  details: Record<string, string | number | boolean | null>;
}

export interface ProjectAsset extends AssetMetadata {
  blob: Blob;
}

export interface NewProjectAsset {
  blob: Blob;
  name: string;
  kind: AssetKind;
  projectId?: string;
  id?: string;
  details?: Record<string, string | number | boolean | null>;
}

const DATABASE_NAME = "frameslice-project-assets";
const DATABASE_VERSION = 1;
const STORE_NAME = "assets";
const DEFAULT_PROJECT_ID = "default";
const INDEX_KEY = "frameslice.assetLibrary.index";
const CHANGE_EVENT = "frameslice:assets-changed";

let databasePromise: Promise<IDBDatabase> | null = null;
let channel: BroadcastChannel | null = null;

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `asset-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function inferMimeType(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase();
  const mimeTypes: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp",
    svg: "image/svg+xml",
    json: "application/json",
    js: "text/javascript",
    mjs: "text/javascript",
    slcmap: "application/json",
  };
  return mimeTypes[extension ?? ""] ?? "application/octet-stream";
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is unavailable in this browser."));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("projectId", "projectId", { unique: false });
        store.createIndex("kind", "kind", { unique: false });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };
      resolve(database);
    };
    request.onerror = () => {
      databasePromise = null;
      reject(request.error ?? new Error("Could not open the project asset database."));
    };
    request.onblocked = () => {
      databasePromise = null;
      reject(new Error("The project asset database is blocked by another open tab."));
    };
  });
  return databasePromise;
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Asset transaction was aborted."));
    transaction.onerror = () => reject(transaction.error ?? new Error("Asset transaction failed."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function metadataOf(asset: ProjectAsset): AssetMetadata {
  const { blob: _blob, ...metadata } = asset;
  return metadata;
}

function publishChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }
  if (typeof BroadcastChannel !== "undefined") {
    channel ??= new BroadcastChannel(CHANGE_EVENT);
    channel.postMessage({ changedAt: Date.now() });
  }
}

async function updateMetadataIndex(projectId: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readonly");
  const request = transaction.objectStore(STORE_NAME).index("projectId").getAll(projectId);
  const [records] = await Promise.all([
    requestResult(request) as Promise<ProjectAsset[]>,
    transactionDone(transaction),
  ]);

  try {
    localStorage.setItem(
      INDEX_KEY,
      JSON.stringify(records.map(metadataOf).slice(0, 1000)),
    );
  } catch (error) {
    console.warn("Could not cache the asset metadata index:", error);
  }
}

export function getDefaultProjectId(): string {
  try {
    const email =
      localStorage.getItem("frameslice.dashboard.email") ??
      JSON.parse(localStorage.getItem("frameslice.session") || "null")?.email;
    if (typeof email === "string" && email.trim()) {
      let hash = 2166136261;
      for (const character of email.trim().toLowerCase()) {
        hash ^= character.charCodeAt(0);
        hash = Math.imul(hash, 16777619);
      }
      return `account-${(hash >>> 0).toString(36)}`;
    }
  } catch {
    return DEFAULT_PROJECT_ID;
  }
  return DEFAULT_PROJECT_ID;
}

export async function saveProjectAsset(input: NewProjectAsset): Promise<AssetMetadata> {
  if (!(input.blob instanceof Blob)) {
    throw new TypeError("Project assets must be provided as a Blob or File.");
  }
  if (!input.name.trim()) throw new Error("Project assets need a file name.");
  if (input.blob.size > 64 * 1024 * 1024) {
    throw new Error("Project assets must be smaller than 64 MB.");
  }

  const projectId = input.projectId ?? getDefaultProjectId();
  const mimeType = input.blob.type || inferMimeType(input.name);
  const blob = input.blob.type ? input.blob : input.blob.slice(0, input.blob.size, mimeType);
  const asset: ProjectAsset = {
    id: input.id ?? createId(),
    projectId,
    name: input.name.trim(),
    kind: input.kind,
    mimeType,
    size: blob.size,
    createdAt: Date.now(),
    details: input.details ?? {},
    blob,
  };
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  transaction.objectStore(STORE_NAME).put(asset);
  await transactionDone(transaction);
  await updateMetadataIndex(projectId);
  publishChange();
  return metadataOf(asset);
}

export async function listProjectAssets(
  projectId = getDefaultProjectId(),
): Promise<AssetMetadata[]> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readonly");
  const request = transaction.objectStore(STORE_NAME).index("projectId").getAll(projectId);
  const [assets] = await Promise.all([
    requestResult(request) as Promise<ProjectAsset[]>,
    transactionDone(transaction),
  ]);
  return assets.map(metadataOf).sort((a, b) => b.createdAt - a.createdAt);
}

export async function getProjectAsset(id: string): Promise<ProjectAsset | null> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readonly");
  const request = transaction.objectStore(STORE_NAME).get(id);
  const [result] = await Promise.all([
    requestResult(request) as Promise<ProjectAsset | undefined>,
    transactionDone(transaction),
  ]);
  const asset = result ?? null;
  return asset;
}

export async function deleteProjectAsset(id: string): Promise<void> {
  const asset = await getProjectAsset(id);
  if (!asset) return;
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  transaction.objectStore(STORE_NAME).delete(id);
  await transactionDone(transaction);
  await updateMetadataIndex(asset.projectId);
  publishChange();
}

export function subscribeToAssetChanges(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onWindowChange = (): void => listener();
  const onStorageChange = (event: StorageEvent): void => {
    if (event.key === INDEX_KEY) listener();
  };
  window.addEventListener(CHANGE_EVENT, onWindowChange);
  window.addEventListener("storage", onStorageChange);
  if (typeof BroadcastChannel !== "undefined") {
    channel ??= new BroadcastChannel(CHANGE_EVENT);
    channel.addEventListener("message", onWindowChange);
  }
  return () => {
    window.removeEventListener(CHANGE_EVENT, onWindowChange);
    window.removeEventListener("storage", onStorageChange);
    channel?.removeEventListener("message", onWindowChange);
  };
}

export async function getPersistentStorageStatus(): Promise<boolean | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.persisted) return null;
  return navigator.storage.persisted();
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return null;
  return navigator.storage.persist();
}
