const KEY_PREFIX = 'somewhere.memory.v3';
const LEGACY_KEY = 'somewhere.memory.v2';
const GUEST_SCOPE = 'guest';

// Usernames may contain spaces or punctuation. Encoding makes the scope stable
// and avoids two distinct usernames accidentally sharing one browser profile.
const scopeName = scope => encodeURIComponent(String(scope || GUEST_SCOPE).toLowerCase());
const memoryKey = scope => `${KEY_PREFIX}.${scopeName(scope)}`;
const rememberKey = scope => `${memoryKey(scope)}.remember`;

export function loadMemory(scope = GUEST_SCOPE) {
  const key = memoryKey(scope);
  let remember = true;
  try {
    remember = localStorage.getItem(rememberKey(scope)) !== 'false';
    const data = JSON.parse(localStorage.getItem(key));
    if (remember && data?.version === 3 && Array.isArray(data.events) && Array.isArray(data.reservations) && Array.isArray(data.swaps)) return data;

    // Preserve the current anonymous browser demo when upgrading, but never
    // assign old shared data to a newly signed-in user.
    if (scopeName(scope) === GUEST_SCOPE && !localStorage.getItem(key)) {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY));
      if (remember && legacy?.version === 2 && Array.isArray(legacy.events) && Array.isArray(legacy.reservations) && Array.isArray(legacy.swaps)) {
        const migrated = { ...legacy, version: 3, remember };
        localStorage.setItem(key, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch { /* Private browsing or a corrupt previous draft. */ }
  return { version: 3, remember, events: [], reservations: [], swaps: [] };
}

export function saveMemory(data, scope = GUEST_SCOPE) {
  const key = memoryKey(scope);
  try {
    localStorage.setItem(rememberKey(scope), String(data.remember));
    if (data.remember) localStorage.setItem(key, JSON.stringify({ ...data, version: 3 }));
    else localStorage.removeItem(key);
    return true;
  } catch { return false; }
}

// Demo-only local admin reporting. This can read profiles created in this same
// browser and origin; it cannot see other devices or real customer accounts.
export function loadProfiles() {
  const scopes = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(`${KEY_PREFIX}.`) || key.endsWith('.remember')) continue;
      scopes.push(decodeURIComponent(key.slice(`${KEY_PREFIX}.`.length)));
    }
  } catch { /* Storage may be unavailable. */ }
  return [...new Set(scopes)].map(scope => ({ scope, memory: loadMemory(scope) }));
}

const databases = new Map();
async function database(scope) {
  const name = `somewhere.attachments.v3.${scopeName(scope)}`;
  if (!databases.has(name)) {
    databases.set(name, new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('media');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  }
  return databases.get(name);
}

export async function mediaStore(action, scope, id, blob) {
  const databaseInstance = await database(scope);
  return new Promise((resolve, reject) => {
    const tx = databaseInstance.transaction('media', action === 'get' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('media');
    const req = action === 'put' ? store.put(blob, id) : action === 'delete' ? store.delete(id) : action === 'clear' ? store.clear() : store.get(id);
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
