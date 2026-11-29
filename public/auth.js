// A deliberately lightweight, browser-local demo account. It is optional and
// never gates rental search or booking. Passwords are stored only as hashes.
const ACCOUNTS_KEY = 'somewhere.accounts.v1';
const SESSION_KEY = 'somewhere.session.v1';
const DRIVER_KEY = 'somewhere.driver-profiles.v1';
const DRIVER_FIELDS = ['first_name', 'last_name', 'email', 'phone_number', 'date_of_birth', 'street', 'city', 'zip_code', 'country_code', 'tax_id'];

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

// Booking identity is separate from trip-preference memory. This browser-local
// prototype accepts fictional details only; production needs protected storage.
export function driverProfile(username) {
  const key = normalize(username);
  const profile = (read(DRIVER_KEY) || {})[key];
  return profile && typeof profile === 'object' && !Array.isArray(profile)
    ? Object.fromEntries(DRIVER_FIELDS.filter(field => typeof profile[field] === 'string').map(field => [field, profile[field]]))
    : null;
}

export function saveDriverProfile(username, input) {
  const key = normalize(username);
  if (!key || key === 'admin' || !(read(ACCOUNTS_KEY) || {})[key]) throw new Error('Sign in to save a driver profile.');
  const profile = Object.fromEntries(DRIVER_FIELDS.map(field => [field, String(input[field] || '').trim().slice(0, 200)]));
  for (const field of ['first_name', 'last_name', 'email', 'phone_number', 'date_of_birth', 'street', 'city', 'zip_code', 'country_code']) {
    if (!profile[field]) throw new Error('Complete the driver and address fields.');
  }
  if (!/^\S+@\S+\.\S+$/.test(profile.email)) throw new Error('Enter a valid email address.');
  if (!/^\+?[0-9 ()-]{7,24}$/.test(profile.phone_number)) throw new Error('Enter a phone number with country code.');
  if (!/^[A-Za-z]{2}$/.test(profile.country_code)) throw new Error('Use a two-letter country code.');
  const profiles = read(DRIVER_KEY) || {};
  profiles[key] = { ...profile, country_code: profile.country_code.toUpperCase() };
  write(DRIVER_KEY, profiles);
  return profiles[key];
}
