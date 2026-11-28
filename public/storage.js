const KEY = 'somewhere.memory.v2';
export function loadMemory() {
  let remember = true;
  try {
    remember = localStorage.getItem(`${KEY}.remember`) !== 'false';
    const data = JSON.parse(localStorage.getItem(KEY));
    if (remember && data?.version === 2 && Array.isArray(data.events) && Array.isArray(data.reservations) && Array.isArray(data.swaps)) return data;
  } catch { /* Private browsing or a corrupt previous draft. */ }
  return { version: 2, remember, events: [], reservations: [], swaps: [] };
}
export function saveMemory(data) {
  try {
    localStorage.setItem(`${KEY}.remember`, String(data.remember));
    if (data.remember) localStorage.setItem(KEY, JSON.stringify(data));
    else localStorage.removeItem(KEY);
    return true;
  } catch { return false; }
}
let db;
async function database() {
  if (!db) db = new Promise((resolve, reject) => {
    const req = indexedDB.open('somewhere.attachments.v2', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('media');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return db;
}
export async function mediaStore(action, id, blob) {
  const databaseInstance = await database();
  return new Promise((resolve, reject) => {
    const tx = databaseInstance.transaction('media', action === 'get' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('media');
    const req = action === 'put' ? store.put(blob, id) : action === 'delete' ? store.delete(id) : action === 'clear' ? store.clear() : store.get(id);
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
