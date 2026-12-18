import type { Draft } from "./kitchen-store";

export type DeviceDraft = { owner: string; editorId?: string; draft: Draft; files: Record<string, File>; publishVersion?: number };

const changed = "heshel:device-drafts";
let opening: Promise<IDBDatabase> | undefined;

function openDrafts() {
  if (!opening) opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("heshel-post-drafts", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("drafts", { keyPath: ["owner", "draft.id"] });
      store.createIndex("owner", "owner");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

export function subscribeToDeviceDrafts(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener("focus", listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("focus", listener);
  };
}

export async function listDeviceDrafts(owner: string) {
  const db = await openDrafts();
  return new Promise<DeviceDraft[]>((resolve, reject) => {
    const request = db.transaction("drafts").objectStore("drafts").index("owner").getAll(owner);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function changeDraft(owner: string, id: string, change: (current: DeviceDraft | undefined) => DeviceDraft | undefined) {
  const db = await openDrafts();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("drafts", "readwrite");
    const store = tx.objectStore("drafts");
    const key = [owner, id];
    const get = store.get(key);
    get.onsuccess = () => {
      const current = get.result as DeviceDraft | undefined;
      const next = change(current);
      if (next === current) return;
      if (next) store.put(next);
      else store.delete(key);
    };
    tx.oncomplete = () => {
      window.dispatchEvent(new Event(changed));
      resolve();
    };
    tx.onabort = () => reject(tx.error);
  });
}

export function saveDeviceDraft(record: DeviceDraft) {
  return changeDraft(record.owner, record.draft.id, (current) =>
    current && current.draft.updatedAt > record.draft.updatedAt ? current : record,
  );
}

export function reconcileDeviceDraft(record: DeviceDraft, version: number, finished: boolean) {
  return changeDraft(record.owner, record.draft.id, (current) => {
    if (!current || record.editorId !== current.editorId) return current;
    if (finished && current.draft.updatedAt === record.draft.updatedAt) return undefined;
    if ((current.draft.version ?? 0) >= version) return current;
    return { ...current, draft: { ...current.draft, version } };
  });
}

export function removeDeviceDraft(owner: string, id: string) {
  return changeDraft(owner, id, () => undefined);
}

export function discardDeviceDraft(record: DeviceDraft) {
  return changeDraft(record.owner, record.draft.id, (current) =>
    current?.draft.updatedAt === record.draft.updatedAt ? undefined : current,
  );
}
