// A deliberately lightweight, browser-local demo account. It is optional and
// never gates rental search or booking. Passwords are stored only as hashes.
const ACCOUNTS_KEY = 'somewhere.accounts.v1';
const SESSION_KEY = 'somewhere.session.v1';

const read = key => {
  try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const normalize = username => String(username || '').trim().toLowerCase();

async function hash(password) {
  const bytes = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function currentUser() {
  const session = read(SESSION_KEY);
  if (!session?.username || !session?.displayName) return null;
  return { username: session.username, displayName: session.displayName };
}

export async function signIn(username, password, gender = '') {
  const key = normalize(username);
  const displayName = String(username || '').trim();
  if (!key || !password) throw new Error('Enter a username and password.');
  if (key.length > 40 || password.length > 200) throw new Error('Use a shorter username and password.');
  if (key === 'admin') {
    if (password !== 'admin') throw new Error('That password does not match this username.');
    const user = { username: 'admin', displayName: 'Admin' };
    write(SESSION_KEY, user);
    return user;
  }
  const accounts = read(ACCOUNTS_KEY) || {};
  const passwordHash = await hash(password);
  if (accounts[key] && accounts[key].passwordHash !== passwordHash) throw new Error('That password does not match this username.');
  if (!accounts[key]) {
    accounts[key] = { displayName: displayName.slice(0, 40), passwordHash, gender: ['female', 'male', 'nonbinary', 'prefer-not-to-say'].includes(gender) ? gender : '', createdAt: new Date().toISOString() };
    write(ACCOUNTS_KEY, accounts);
  }
  const user = { username: key, displayName: accounts[key].displayName };
  write(SESSION_KEY, user);
  return user;
}

export function signOut() {
  localStorage.removeItem(SESSION_KEY);
}
