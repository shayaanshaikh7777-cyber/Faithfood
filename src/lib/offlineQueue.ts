import { OfflineQueueItem } from '@/types/faithfood';

const QUEUE_KEY = 'ffi_offline_outbox_v2';
const DB_NAME = 'FaithFoodOfflineDB';
const STORE_NAME = 'faith_food_outbox';

export function generateDeterministicUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ffi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getQueuePriority(type: OfflineQueueItem['type']): 1 | 2 | 3 {
  if (type === 'alert') return 1;
  if (type === 'inventory') return 2;
  return 3;
}

export function sortQueueByPriority(items: OfflineQueueItem[]): OfflineQueueItem[] {
  return [...items].sort((a, b) => {
    const pa = getQueuePriority(a.type);
    const pb = getQueuePriority(b.type);
    if (pa !== pb) return pa - pb;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  if (typeof window === 'undefined') return [];
  try {
    const db = await openDB();
    if (db) {
      const items = await new Promise<OfflineQueueItem[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
        req.onerror = () => resolve([]);
      });
      return sortQueueByPriority(items);
    }
  } catch {
    // Fallback to localStorage
  }
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? sortQueueByPriority(JSON.parse(raw) as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineItem(
  item: Omit<OfflineQueueItem, 'id' | 'createdAt' | 'retries'> & { id?: string }
): Promise<OfflineQueueItem> {
  const fullItem: OfflineQueueItem = {
    ...item,
    id: item.id || generateDeterministicUuid(),
    createdAt: new Date().toISOString(),
    retries: 0,
  };

  if (typeof window === 'undefined') return fullItem;

  try {
    const db = await openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(fullItem);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      return fullItem;
    }
  } catch {
    // Fallback to localStorage
  }

  const existing = await getOfflineQueue();
  const deduped = existing.filter((x) => x.id !== fullItem.id);
  deduped.push(fullItem);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(deduped));
  return fullItem;
}

export async function removeOfflineItem(id: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (raw) {
      const next = (JSON.parse(raw) as OfflineQueueItem[]).filter((x) => x.id !== id);
      localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore
  }
}

export async function clearOfflineQueue(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  } catch {
    // ignore
  }
  localStorage.removeItem(QUEUE_KEY);
}
