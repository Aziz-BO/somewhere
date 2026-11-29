import { cleanFacts, preferenceFacts, memoryFrom, replaceEntry, choiceSignal, threeMatches, mismatches, extractLocal, parseVehicleOpinions, vehicleMatchesTarget, swapCandidate, respondSwap, intakePrompt, missingTripFields, withReturnStation, SAME_STATION, PROTECTION_NAMES, matchesNamedExtra, offerMatchesMake, confirmAge, ageOn } from './context.js';
import { loadMemory, saveMemory, mediaStore, loadProfiles } from './storage.js';
import { currentUser, signIn, signOut, driverProfile, saveDriverProfile } from './auth.js';
import { readPdfEvidence } from './documents.js';

const $ = s => document.querySelector(s);
document.body.classList.toggle('phone-preview', new URLSearchParams(window.location.search).has('phone-preview'));
const escape = (v = '') => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const photo = 'https://www.sixt.com/fileadmin2/files/global/sideview/user_upload/fleet/png/752x500/vw-id7-stationwagon-grey-2025.png';
const date = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const defaults = { pickup: '', return: '', pickupDate: '', returnDate: '', pickupTime: '10:00', returnTime: '10:00', driverAge: '', passengers: 1, bags: 0, automatic: false, manual: false, electric: false, vehicleCategory: '', vehicleMake: '', childSeat: false, additionalDriver: false, crossBorder: false, snowChains: false, winterTires: false, mileage: '', protection: '' };
const initialUser = currentUser();
const storageScope = initialUser?.username || 'guest';
const memory = loadMemory(storageScope);
// A past rental route is never reused as personal context. Keep only explicit
// add-on and vehicle preferences when upgrading an existing browser profile.
const strippedTripFacts = memory.events.some(event => event.kind !== 'age' && Object.keys(cleanFacts(event.facts)).some(key => !Object.hasOwn(preferenceFacts(event.facts), key)));
// Age confirmations are deliberately saved as their own consent-style events.
// Other trip-only facts still do not become long-term context.
memory.events = memory.events.map(event => event.kind === 'age' ? event : ({ ...event, facts: preferenceFacts(event.facts) }));
if (strippedTripFacts) saveMemory(memory, storageScope);
const state = { screen: 'home', index: 0, offers: [], detail: '', ai: false, drawer: '', historyPage: 0, memoryPage: 0, bookingPage: 0, checkoutTab: 'driver', driverPage: 0, driver: {}, usingAccountDriver: true, editingDriver: false, consent: [], text: '', compose: '', attachment: null, attachmentTarget: 'hub', editId: null, location: null, branches: [], extrasPage: 0, proposals: {}, demoCustomer: 'you', user: initialUser, tripId: '', preferenceEdits: {}, requiredTripFields: [], requiredTripStep: 0, recordingTarget: 'hub', searchRetryable: false, lastSubmittedPrompt: '' };
const labels = { pickup: 'Pickup', return: 'Return', destination: 'Destination', pickupDate: 'Pickup date', returnDate: 'Return date', pickupTime: 'Pickup time', returnTime: 'Return time', driverAge: 'Driver age at pickup', passengers: 'People', bags: 'Bags', automatic: 'Automatic', electric: 'Electric only', childSeat: 'Child seat', seatType: 'Seat type', additionalDriver: 'Second driver', crossBorder: 'Cross-border', snowChains: 'Snow chains', winterTires: 'Winter tyres', manual: 'Manual transmission', vehicleCategory: 'Vehicle type', vehicleMake: 'Make', mileage: 'Mileage', protection: 'Protection' };
const extraKeys = { childSeat: 'CS', additionalDriver: 'AD', crossBorder: 'UF', snowChains: 'SC', winterTires: '' };
// The stage shows the complete known catalogue. Availability and prices come
// from GetAddOns after SIXT creates a draft for the chosen offer.
const addonCatalogue = [
  { code: 'SC', name: 'Snow chains', icon: '❄️' },
  { code: 'NG', name: 'GPS navigation', icon: '🧭' },
  { code: 'BE', name: 'Reduced excess', icon: '🛡️' },
  { code: 'TG', name: 'Tyre & glass cover', icon: '🛞' },
  { code: 'BS', name: 'Baby seat', icon: '👶' },
  { code: 'BC', name: 'Roadside assistance', icon: '🧰' },
  { code: 'LD', name: 'Collision & theft cover', icon: '🔒' },
  { code: 'BO', name: 'Booster seat', icon: '💺' },
  { code: 'C2', name: 'Terminal drop-off', icon: '🛬' },
  { code: 'AD', name: 'Additional driver', icon: '👥' },
  { code: 'CS', name: 'Child seat', icon: '🧒' },
  { code: 'FF', name: 'Refuelling service', icon: '⛽' },
  { code: 'M1', name: 'Priority service', icon: '⚡' },
  { code: 'UF', name: 'Cross-border travel', icon: '🌍' },
  { code: 'BQ', name: 'Interior damage cover', icon: '✨' },
  { code: 'SR', name: 'Ski rack', icon: '🎿' },
  { code: 'VB', name: 'Pet travel pass', icon: '🐾' },
  { code: 'BF', name: 'Zero excess', icon: '✅' },
];
const addonByCode = new Map(addonCatalogue.map(item => [item.code, item]));
const formatFact = (key, value) => key === 'extraRequests'
  ? Object.entries(value).map(([name, enabled]) => name + (enabled ? ' on' : ' off')).join(', ')
  : String(value);
const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const current = () => state.offers[state.index];
const context = () => memoryFrom(memory.events);
const savedProfileAge = () => {
  const age = Number(memory.profile?.fixedAge);
  return Number.isInteger(age) && age >= 18 && age <= 99 ? age : null;
};
const accountDriver = () => state.user && state.user.username !== 'admin' ? driverProfile(state.user.username) : null;
const accountDriverAge = pickupDate => {
  const birthdate = accountDriver()?.date_of_birth;
  const age = birthdate && pickupDate ? ageOn(birthdate, pickupDate) : null;
  return Number.isInteger(age) && age >= 18 && age <= 99 ? age : null;
};
const money = value => value?.display_amount ? new Intl.NumberFormat('en-DE', { style: 'currency', currency: value.display_amount.currency_code || 'EUR' }).format(Number(value.display_amount.value)) : escape(value || 'Included');
const imageFor = o => o?.vehicle_images_v2?.[0]?.images?.[0]?.medium_url?.startsWith('https://www.sixt.com/') ? o.vehicle_images_v2[0].images[0].medium_url : photo;
const list = (data, ...keys) => keys.map(k => data?.[k]).find(Array.isArray) || [];
const field = (label, name, value, type = 'text', extra = '') => `<label class="field">${escape(label)}<input name="${name}" type="${type}" value="${escape(value)}" ${extra}></label>`;
const icon = (name) => ({ plus: '+', close: '×', down: '⌄', back: '←', next: '→', mic: '●', image: '↥' }[name]);
const fleetBrands = [
  { name: 'BMW', icon: 'bmw' }, { name: 'Mercedes-Benz', icon: 'mercedes' },
  { name: 'Audi', icon: 'audi' }, { name: 'Volkswagen', icon: 'volkswagen' },
  { name: 'MINI', icon: 'mini' }, { name: 'Porsche', icon: 'porsche' },
  { name: 'Volvo', icon: 'volvo' },
];
function fleetLoop() {
  const brands = fleetBrands.map(({ name, icon }) => `<li class="fleet-brand"><img src="/brands/${icon}.svg" alt="${escape(name)}" loading="lazy"></li>`).join('');
  return `<div class="fleet-strip"><span class="fleet-caption">Brands across the SIXT fleet</span><div class="fleet-loop" role="group" aria-label="Brands across the SIXT fleet"><ul class="fleet-track">${brands}</ul><ul class="fleet-track" aria-hidden="true">${brands}</ul></div></div>`;
}
function persist() { if (!saveMemory(memory, storageScope)) toast('Storage is full or unavailable. This visit still works, but changes may not be remembered.'); }
function addEvent(entry) {
  const event = { id: newId(), at: now(), ...entry };
  if (Object.hasOwn(event, 'facts')) event.facts = event.kind === 'validated-preference' ? preferenceFacts(event.facts) : {};
  memory.events = replaceEntry(memory.events, event); persist();
}
function resetTrip() {
  state.searchRetryable = false; state.requiredTripFields = []; state.requiredTripStep = 0; state.lastSubmittedPrompt = '';
  state.documentSummary = null;
  state.tripId = newId(); state.firstVerifiedAge = null; state.preferenceEdits = {}; state.usingAccountDriver = true; state.driver = {}; state.trip = { ...defaults, ...(!accountDriver() && savedProfileAge() ? { driverAge: savedProfileAge() } : {}) }; state.addonCodes = []; state.addonTouched = false;
  const saved = context();
  const preferred = [...saved.vehicleOpinions.liked].reverse().concat(saved.facts.vehicleMake || [], saved.brands.preferred || [])
    .find(name => !saved.vehicleOpinions.disliked.some(avoid => vehicleMatchesTarget({ title: name }, avoid)));
  updateTrip({ ...saved.facts, vehicleMake: preferred || '' }); state.preferenceEdits = {};
}
function notePreferenceEdits(recognized, previous) {
  const edits = preferenceFacts(recognized);
  for (const [key, value] of Object.entries(edits)) {
    if (key === 'extraRequests') {
      for (const [name, enabled] of Object.entries(value)) {
        if (previous.extraRequests?.[name] !== enabled) state.preferenceEdits.extraRequests = { ...state.preferenceEdits.extraRequests, [name]: enabled };
      }
    } else if (previous[key] !== value) state.preferenceEdits[key] = value;
  }
}
function recordValidatedPreferences() {
  const facts = preferenceFacts(state.preferenceEdits);
  if (!Object.keys(facts).length) return;
  const existing = memory.events.find(event => event.kind === 'validated-preference' && event.tripId === state.tripId);
  addEvent({ id: existing?.id || newId(), at: existing?.at || now(), kind: 'validated-preference', tripId: state.tripId, facts });
}
function recordAddonDecision() {
  const selected = [...new Set(state.addonCodes)].filter(code => addonByCode.has(code));
  const notSelected = addonCatalogue.map(addon => addon.code).filter(code => !selected.includes(code));
  const existing = memory.events.find(event => event.kind === 'addon-selection' && event.tripId === state.tripId);
  addEvent({ id: existing?.id || newId(), at: existing?.at || now(), kind: 'addon-selection', tripId: state.tripId, selected, notSelected });
}
function updateTrip(facts = {}) {
  const recognized = cleanFacts(facts);
  const previous = state.trip;
  if (recognized.automatic) recognized.manual = false;
  if (recognized.manual) recognized.automatic = false;
  const extraRequests = { ...state.trip.extraRequests, ...recognized.extraRequests };
  state.trip = withReturnStation({ ...state.trip, ...recognized, extraRequests });
  notePreferenceEdits(recognized, previous);
}
const hasDriverAge = () => state.trip.driverAge != null && state.trip.driverAge !== '';
const quoteAge = () => {
  if (state.usingAccountDriver && accountDriverAge(state.trip.pickupDate)) return accountDriverAge(state.trip.pickupDate);
  if (hasDriverAge()) return state.trip.driverAge;
  const age = context().age;
  return age.min >= 18 ? age.min : age.max < 25 ? 18 : 25;
};
const minimumAge = offer => {
  const candidates = [offer?.minimum_driver_age, offer?.min_driver_age, offer?.driver_age_minimum, offer?.rental_requirements?.minimum_driver_age]
    .map(Number).filter(age => Number.isInteger(age) && age >= 18 && age <= 99);
  if (candidates.length) return candidates[0];
  // The challenge offer payload does not consistently include age rules. Keep
  // the displayed rule conservative for premium cars and lighter for standard
  // categories, then let SIXT's final driver check remain authoritative.
  const title = String(offer?.title || '').toLowerCase();
  const premium = /\b(premium|luxury|porsche|bentley|maserati|ferrari|lamborghini)\b|\bbmw\s*(?:7|x7|i7)\b|\bmercedes(?:-benz)?\s*(?:s|g|amg)\b/.test(title)
    || /PREMIUM|LUXURY/i.test(String(offer?.group_type || offer?.body_style || ''));
  return premium ? 25 : 21;
};
const availabilityKey = () => JSON.stringify(['pickup', 'return', 'pickupDate', 'returnDate', 'pickupTime', 'returnTime', 'passengers', 'bags', 'automatic', 'manual', 'electric', 'vehicleCategory', 'vehicleMake'].map(key => state.trip[key]).concat(quoteAge(), context().vehicleOpinions));
const rentalKey = () => JSON.stringify([...Object.keys(extraKeys).map(key => state.trip[key]), state.trip.seatType, state.trip.mileage, state.trip.protection,
  Object.entries(state.trip.extraRequests || {}).filter(([, enabled]) => enabled).sort(([a], [b]) => a.localeCompare(b))]);
resetTrip();

async function api(path, data = {}) {
  const response = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || 'Please try again.');
  return json;
}
function toast(message) {
  $('#toast').textContent = message; $('#toast').hidden = false;
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => $('#toast').hidden = true, 9500);
}
async function busy(message, fn) {
  if (state.busy) return;
  state.busy = true;
  const layer = document.createElement('div'); layer.className = 'loading'; layer.setAttribute('role', 'status');
  layer.innerHTML = `<div class="radar" aria-hidden="true"><div class="radar-sweep"></div><i class="radar-dot dot-one"></i><i class="radar-dot dot-two"></i><i class="radar-dot dot-three"></i><span class="radar-car">▰</span></div><div class="loading-copy"><p class="eyebrow">SIXT live availability</p><h2>${escape(message)}</h2><p>Finding a car that fits this trip.</p></div>`;
  (document.querySelector('dialog[open]') || document.body).append(layer); app.inert = true;
  const dialog = $('#hub'); if (dialog?.open) dialog.inert = true;
  try { return await fn(); } catch (e) {
    if (/ERROR_OFFER_NOT_FOUND|offer expired|price changed/i.test(e.message) && !missingTripFields(state.trip).length) {
      state.options = null; state.summary = null; state.availability = null;
      try {
        await search();
        toast(state.screen === 'cars' ? 'That offer is no longer available. We refreshed your cars; choose one again.' : 'Your trip details are saved. Choose a station to continue.');
      } catch {
        state.searchRetryable = true; show('home');
        toast('SIXT could not refresh that offer. Your trip details are saved; try the search again.');
      }
    } else if (/expired|choose a SIXT pickup branch first|choose a car first|review the rental options first/i.test(e.message)) {
      state.offers = []; state.location = null; state.options = null; state.summary = null; state.detail = 'trip'; show('cars');
      toast('Your quote or session expired. Update your matches to fetch fresh availability.');
    } else {
      if (state.screen === 'home' && state.searchRetryable) render();
      toast(e.message);
    }
  } finally { state.busy = false; layer.remove(); app.inert = false; if ($('#hub')) $('#hub').inert = false; }
}
function show(screen) { state.screen = screen; render(); }
function render() {
  if (state.user?.username === 'admin') state.screen = 'admin';
  document.body.classList.toggle('home-screen', state.screen === 'home');
  document.body.classList.toggle('admin-screen', state.screen === 'admin');
  const backdrop = $('.home-backdrop iframe');
  if (state.screen === 'home' && !backdrop.hasAttribute('src')) backdrop.src = backdrop.dataset.src;
  if (state.screen !== 'home' && backdrop.hasAttribute('src')) backdrop.removeAttribute('src');
  app.innerHTML = ({ home, cars, checkout, admin: adminPage })[state.screen]();
  renderAccount();
  if (state.screen === 'admin') renderAdminBrandChart();
  $('#open-hub').hidden = state.screen === 'admin';
  $('#open-hub').setAttribute('aria-label', memory.swaps.some(s => s.status === 'pending') ? 'Add to your trip. New swap notification.' : 'Add to your trip and open history');
  $('#open-hub').classList.toggle('has-notice', memory.swaps.some(s => s.status === 'pending'));
  bindSwipe();
}
function renderAccount() {
  const button = $('#account-button');
  if (!button) return;
  button.textContent = state.user ? `Hi, ${state.user.displayName}` : 'Sign in';
  button.setAttribute('aria-label', state.user ? `Account for ${state.user.displayName}` : 'Sign in or create a local profile');
}
function step(number) { return `<div class="steps" aria-label="Step ${number} of 3">${[1, 2, 3].map(n => `<i class="${n <= number ? 'active' : ''}"></i>`).join('')}</div>`; }
function home() {
  const prompt = intakePrompt(state.trip);
  const role = state.branchRole === 'return' ? 'return' : 'pickup';
  const promptAttachment = state.attachmentTarget === 'intent' ? state.attachment : null;
  const stationChoice = state.branches.length ? `<section class="station-choice" aria-labelledby="station-choice-title"><p class="eyebrow">One quick choice</p><h2 id="station-choice-title">Which SIXT station for ${role === 'pickup' ? 'pickup' : 'return'}?</h2><p>We found a few stations near ${escape(state.trip[role])}. Choose the one that works for your trip.</p><div class="branch-list">${state.branches.slice(state.branchPage * 3, state.branchPage * 3 + 3).map((b, i) => { const l = b.location || b; return `<button class="branch" data-branch="${i + state.branchPage * 3}"><strong>${escape(l.title || l.name || 'SIXT station')}</strong><small>${escape(l.formatted_address || '')}</small></button>`; }).join('')}</div>${pager('branches', state.branchPage, state.branches.length, 3)}</section>` : '';
  const voicePill = `<button type="button" class="voice-pill" data-action="record-intent" data-state="${state.recording && state.recordingTarget === 'intent' ? 'listening' : 'idle'}" aria-label="${state.recording && state.recordingTarget === 'intent' ? 'Stop voice recording' : 'Record a voice note'}"><span class="voice-pill__capsule"></span><span class="voice-pill__wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="voice-pill__time" data-voice-time>${state.recording && state.recordingTarget === 'intent' ? '0:00' : ''}</span><span class="voice-pill__glyph" aria-hidden="true"><span class="voice-pill__mic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="3" width="8" height="12" rx="4"></rect><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"></path></svg></span><span class="voice-pill__stop"></span></span></button>`;
  const attachmentReady = promptAttachment ? `<div class="intent-attachment">${promptAttachment.kind === 'voice' ? 'Voice note ready' : `${escape(promptAttachment.name)} ready`}<button type="button" class="link-button" data-action="remove-attachment">Remove</button></div>` : '';
  const heroPrompt = state.branches.length ? `Choose your ${role} station to see your cars.` : prompt.question;
  const composer = `<form id="intent-form" class="trip-composer"><label class="sr-only" for="intent">Tell us about your trip</label><textarea id="intent" name="intent" maxlength="2000" placeholder="Tell us your plans, or record a voice note.">${escape(state.text)}</textarea>${attachmentReady}<div class="intent-actions"><div class="intent-tools">${voicePill}<button type="button" class="prompt-upload" data-action="upload-intent" aria-label="Attach an image, PDF or text document">↥</button><input type="file" id="intent-attachment-input" accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" hidden></div><button class="primary" type="submit" ${state.recording && state.recordingTarget === 'intent' ? 'disabled' : ''}>Find my way <span>↗</span></button></div></form>`;
  const retryNotice = state.searchRetryable && !state.branches.length && !state.requiredTripFields.length && !missingTripFields(state.trip).length
    ? `<div class="search-retry"><span>Your pickup, return and dates are saved for this search.</span><button type="button" class="secondary" data-action="retry-trip">Try this trip again</button></div>` : '';
  return `<section class="hero"><div class="hero-copy"><h1 class="hero-title">Your trip starts here.</h1><p>${escape(heroPrompt)}</p>${composer}${retryNotice}${journeyEvidenceCard()}${inlineTripQuestions()}${stationChoice}<div class="suggestions"><button data-preset="Two people, one bag. A weekend away.">Weekend away ↗</button><button data-preset="An electric car for a city break.">Go electric ↗</button></div><p class="micro">${missingTripFields(state.trip).length ? 'Share only what is needed for this rental. Add a voice note, image or document.' : 'Ready to find your three ways to go.'}</p></div><div class="hero-art" aria-hidden="true"><img src="${photo}" alt=""></div>${fleetLoop()}</section>`;
}
function journeyEvidenceCard() {
  const summary = state.documentSummary;
  if (!summary) return '';
  const items = [['pickup', 'Pick up'], ['return', 'Drop off'], ['pickupDate', 'Travel day'], ['pickupTime', 'Departure time']]
    .filter(([key]) => summary.facts[key])
    .map(([key, label]) => `<span><small>${label}</small><strong>${escape(summary.facts[key] === SAME_STATION ? 'Same station' : summary.facts[key])}</strong></span>`).join('');
  return `<section class="journey-evidence" aria-label="Details read from your upload"><div class="journey-evidence-head"><div><p class="eyebrow">Your uploaded journey</p><strong>${escape(summary.name)}</strong></div><button type="button" class="link-button" data-action="edit-document-trip">Edit details</button></div>${items ? `<div class="journey-evidence-facts">${items}</div>` : `<p>We could not read clear trip details from this file. Add them below.</p>`}<p class="micro">${items ? 'These are suggestions from the file. We will ask for anything still missing.' : summary.read ? 'Try a clearer file, or enter the missing details below.' : 'Automatic file reading is unavailable. Add the trip details below.'}</p></section>`;
}
function tripLine() { return `${escape(state.location?.title || state.trip.pickup)} → ${escape(state.returnLocation?.title || (state.trip.return === SAME_STATION ? state.trip.pickup : state.trip.return))} · ${escape(state.trip.pickupDate?.slice(5) || '')} — ${escape(state.trip.returnDate?.slice(5) || '')}`; }
function defaultAddonsFromTrip() {
  const t = state.trip;
  const codes = [];
  if (t.childSeat) codes.push(({ baby: 'BS', booster: 'BO' })[t.seatType] || 'CS');
  if (t.additionalDriver) codes.push('AD');
  if (t.crossBorder) codes.push('UF');
  if (t.snowChains) codes.push('SC');
  for (const [name, enabled] of Object.entries(t.extraRequests || {})) {
    if (!enabled) continue;
    const match = addonCatalogue.find(addon => matchesNamedExtra(name, addon.name));
    if (match) codes.push(match.code);
  }
  return [...new Set([...context().addons.prioritized, ...codes])];
}
function selectedAddonChips() {
  const selected = state.addonCodes.map(code => addonByCode.get(code)).filter(Boolean);
  return `<div class="ride-addons" aria-label="Selected add-ons for all cars"><span class="ride-addons-label">Your add-ons <strong>${selected.length}</strong></span><div class="ride-addon-chips">${selected.length ? selected.map(addon => `<span class="ride-addon-chip"><span aria-hidden="true">${addon.icon}</span><span>${escape(addon.name)}</span><button type="button" data-addon-remove="${addon.code}" aria-label="Remove ${escape(addon.name)}">×</button></span>`).join('') : '<span class="ride-addons-empty">Drag an add-on onto the car, or tap one in the list.</span>'}</div></div>`;
}
function addonPicker() {
  return `<aside class="addon-picker" aria-labelledby="addon-picker-title"><div class="addon-picker-head"><div><p class="eyebrow">Make it yours</p><h2 id="addon-picker-title">Add to your trip</h2></div><span class="addon-count">${state.addonCodes.length} selected</span></div><p class="addon-help"><span class="addon-help-desktop">Drag onto the car or tap to add.</span><span class="addon-help-mobile">Drag an icon onto the car, or hold a row to drag.</span> Choices follow all three cars.</p><div class="addon-list" role="list" aria-label="Available add-on types">${addonCatalogue.map((addon, index) => { const selected = state.addonCodes.includes(addon.code); return `<div class="addon-list-item" role="listitem" style="--addon-delay:${Math.min(index, 8) * 38}ms" draggable="${!selected}" data-addon-drag="${addon.code}" title="${escape(addon.name)}"><span class="addon-list-icon" aria-hidden="true">${addon.icon}</span><span class="addon-list-copy"><strong>${escape(addon.name)}</strong><small>${selected ? 'Added to all cars' : 'Add to every car'}</small></span><button type="button" class="addon-list-action" data-addon-${selected ? 'remove' : 'add'}="${addon.code}" aria-label="${selected ? 'Remove' : 'Add'} ${escape(addon.name)}">${selected ? '×' : '+'}</button></div>`; }).join('')}</div><p class="addon-picker-note">Prices and availability are checked for the car you choose.</p></aside>`;
}
function cars() {
  const o = current();
  const make = state.trip.vehicleMake;
  const label = o && make && !offerMatchesMake(o, make) ? 'Alternative to ' + make : state.index === 0 ? 'Best match' : '';
  return `<section class="stage ${o && !state.detail ? 'stage-with-addons' : ''}"><div class="stage-heading"><button class="quiet" data-action="home" aria-label="Back to opening prompt">←</button><div>${step(2)}<p class="micro">${tripLine()}</p></div><span class="counter">${state.offers.length ? `${state.index + 1} / ${state.offers.length}` : '0 matches'}</span></div>${state.requoteNote ? `<div class="notice">${escape(state.requoteNote)}</div>` : ''}<article class="ride" aria-label="Car choices">${state.detail ? details() : o ? `<div class="ride-visual addon-drop-target" id="swipe-area" tabindex="0" aria-label="${escape(o.title)}. Swipe left or right, or use the arrow buttons.">${label ? `<div class="ride-label">${escape(label)}</div>` : ''}<span class="age-badge" aria-label="Minimum driver age ${minimumAge(o)}"><span>Age<br>allowed</span><strong>${minimumAge(o)}<em>+</em></strong></span><div class="car-orbit"></div><img src="${escape(imageFor(o))}" alt="${escape(o.title)}"><div class="swipe-controls"><button class="round" data-action="prev-car" aria-label="Previous car" ${state.index === 0 ? 'disabled' : ''}>←</button><div class="dots">${state.offers.map((_, i) => `<button data-car="${i}" aria-label="Show car ${i + 1}" aria-current="${i === state.index ? 'true' : 'false'}"></button>`).join('')}</div><button class="round" data-action="next-car" aria-label="Next car" ${state.index === state.offers.length - 1 ? 'disabled' : ''}>→</button></div></div>${selectedAddonChips()}<div class="ride-title"><h1>${escape(o.title)}</h1><p class="micro">Or similar · ${o.passengers_count} seats${state.trip.bags > 0 ? ` · ${o.bags_count} ${o.bags_count === 1 ? 'bag' : 'bags'}` : ''} · ${escape(o.transmission_display || o.transmission_type)}</p></div>` : `<div class="empty"><span class="large-symbol">↗</span><h1>A small change<br>of plans.</h1><p>${context().vehicleOpinions.disliked.length ? 'No cars remain after your never-show preferences. Change them in your story or adjust this trip.' : `SIXT returned no cars that match your trip at age ${quoteAge()}.`}</p><button class="secondary" data-detail="trip">Adjust the trip</button>${state.checkingReservation ? '<button class="quiet" data-action="swap-fallback">Explore a swap demo</button>' : ''}</div>`}<div class="ride-bottom">${o ? `<div class="price-line"><div><strong>${money(o.price_per_day)}</strong><span> / day</span></div><p>${money(o.price_total)} trip total<br><small>Before optional extras</small></p></div>` : ''}<button class="detail-toggle" data-action="toggle-details" aria-expanded="${Boolean(state.detail)}">${state.detail ? 'Back to car ⌃' : 'Details & preferences ⌄'}</button><button class="primary orange" data-action="choose" ${!o ? 'disabled' : ''}>${state.checkingReservation ? 'Review replacement proposal' : 'Choose this car'} <span>→</span></button></div></article>${o && !state.detail ? addonPicker() : ''}<div class="stage-note">Confirm the driver’s age after choosing a car.</div></section>`;
}
function details() {
  const tab = state.detail;
  return `<div class="details"><div class="detail-header"><h1>Make it yours.</h1><nav class="tabs" aria-label="Car details">${[['trip', 'Trip'], ['needs', 'Needs'], ['rental', 'Rental']].map(([id, name]) => `<button data-detail="${id}" aria-current="${tab === id}">${name}</button>`).join('')}</nav></div><div class="detail-body">${tab === 'trip' ? tripDetails() : tab === 'needs' ? needsDetails() : rentalDetails()}</div></div>`;
}
function tripDetails() {
  if (state.branches.length) return `<h2>Choose your ${state.branchRole === 'return' ? 'return' : 'pickup'} branch.</h2><p class="micro">A city can have several SIXT branches.</p><div class="branch-list">${state.branches.slice(state.branchPage * 3, state.branchPage * 3 + 3).map((b, i) => { const l = b.location || b; return `<button class="branch" data-branch="${i + state.branchPage * 3}"><strong>${escape(l.title || l.name || 'SIXT branch')}</strong><small>${escape(l.formatted_address || '')}</small></button>`; }).join('')}</div>${pager('branches', state.branchPage, state.branches.length, 3)}`;
  const t = state.trip;
  return `<form id="trip-form" class="compact-form">${field('Pickup branch', 'pickup', t.pickup, 'text', 'required maxlength="200"')}${field('Return branch', 'return', t.return === SAME_STATION ? 'Same station' : t.return, 'text', 'required maxlength="200"')}<div class="grid">${field('First rental day', 'pickupDate', t.pickupDate, 'date', `required min="${date(new Date())}"`)}${field('Last rental day', 'returnDate', t.returnDate, 'date', `required min="${t.pickupDate || date(new Date())}"`)}${field('Pickup time', 'pickupTime', t.pickupTime, 'time', 'required')}${field('Return time', 'returnTime', t.returnTime, 'time', 'required')}</div><p class="micro">Times are local to each station. Times left unspecified in the prompt default to 10:00.${t.destination ? ` Destination: ${escape(t.destination)}.` : ''}</p><button class="secondary full">Update my matches</button></form>`;
}
function needsDetails() {
  const t = state.trip;
  return `<form id="needs-form"><div class="grid">${field('Seats needed', 'passengers', t.passengers, 'number', 'required min="1" max="9"')}${field('Bags', 'bags', t.bags, 'number', 'required min="0" max="20"')}<label class="field">Transmission<select name="transmission"><option value="">Any</option><option value="automatic" ${t.automatic ? 'selected' : ''}>Automatic</option><option value="manual" ${t.manual ? 'selected' : ''}>Manual</option></select></label><label class="field">Vehicle type<select name="vehicleCategory"><option value="">Any</option>${[['suv', 'SUV'], ['minivan', 'Minivan'], ['estate', 'Estate'], ['convertible', 'Convertible'], ['hatchback', 'Hatchback']].map(([key, title]) => `<option value="${key}" ${t.vehicleCategory === key ? 'selected' : ''}>${title}</option>`).join('')}</select></label>${field('Make', 'vehicleMake', t.vehicleMake, 'text', 'maxlength="40" placeholder="Any make"')}</div><p class="micro">Add-ons are managed beside the car, so every option is applied consistently to all three choices.</p><button class="secondary full">Update my matches</button></form>`;
}
function rentalDetails() {
  if (!state.options || state.options.offerId !== current()?.offer_id) return `<div class="empty"><h2>Just the essentials.</h2><p>Review mileage, protection and extras for this car. Only add what you need.</p><button class="secondary" data-action="load-options" ${!current() ? 'disabled' : ''}>See this car’s rental options</button></div>`;
  const options = state.options, selected = options.packages.find(p => String(p.id) === String(options.packageId));
  const selectedExtras = options.extras.filter(extra => options.codes.includes(extra.charge_code)).map(extraLabel);
  const extras = options.extras.slice(state.extrasPage * 2, state.extrasPage * 2 + 2);
  return `<form id="options-form">${selectedExtras.length ? `<p class="micro" role="status">Selected extras: ${escape(selectedExtras.join(', '))}</p>` : ''}${options.unavailable.length ? `<p class="micro" role="status">Unavailable on this offer: ${escape(options.unavailable.join(', '))}. Choose another car to keep these requirements.</p>` : ''}<label class="field">Mileage<select name="plan">${options.plans.map(p => `<option value="${escape(p.plan_number)}" ${String(options.plan) === String(p.plan_number) ? 'selected' : ''}>${escape(p.title || p.name)} · ${escape(p.price_label || 'Included')}</option>`).join('')}</select></label><label class="field">Protection<select name="packageId">${options.packages.map(p => `<option value="${escape(p.id)}" ${String(options.packageId) === String(p.id) ? 'selected' : ''}>${escape(p.name)} · ${escape(p.price_label)}</option>`).join('')}</select></label><p class="micro" id="deductible">${escape(selected?.deductible_text || 'See final rental terms')}</p><div class="extras-compact">${extras.map(e => `<label class="extra"><input type="checkbox" name="extra" value="${escape(e.charge_code)}" ${options.codes.includes(e.charge_code) ? 'checked' : ''}><span>${escape(e.title || e.name)}<small>${escape(e.price_label)}</small></span></label>`).join('')}</div>${pager('extras', state.extrasPage, options.extras.length, 2)}<button class="secondary full">Save choices & check availability</button></form>`;
}
function checkout() {
  if (state.confirmation) return success();
  const o = state.selected || current();
  return `<section class="stage checkout-stage"><div class="stage-heading"><button class="quiet" data-action="back-cars" aria-label="Back to car">←</button><div>${step(3)}<p class="micro">One last look. Then you’re off.</p></div></div><article class="checkout-card"><div class="checkout-title"><img src="${escape(imageFor(o))}" alt=""><div><h1>${escape(o?.title || 'Your rental')}</h1><p class="micro">Or similar · SIXT test reservation</p></div></div><nav class="tabs" aria-label="Booking review"><button data-checkout="driver" aria-current="${state.checkoutTab === 'driver'}">Driver</button><button data-checkout="review" aria-current="${state.checkoutTab === 'review'}" ${!state.summary ? 'disabled' : ''}>Price & terms</button></nav><div class="checkout-body">${state.checkoutTab === 'driver' ? driverForm() : finalReview()}</div></article></section>`;
}
function driverForm() {
  const d = state.driver;
  const fixedAge = accountDriver() ? null : savedProfileAge();
  if (state.summary && accountDriver() && !state.editingDriver) {
    return `<div class="saved-driver"><p class="eyebrow">SAVED DRIVER</p><h2>${escape([d.first_name, d.last_name].filter(Boolean).join(' '))}</h2><p>${escape(d.email)} · ${escape(d.phone_number)}</p><p>${escape([d.street, d.city, d.zip_code, d.country_code].filter(Boolean).join(', '))}</p><div class="row"><button type="button" class="secondary" data-action="edit-booking-driver">Edit for this rental</button><button type="button" class="primary" data-checkout="review">Continue to price →</button></div></div>`;
  }
  return `<form id="driver-form" class="compact-form"><div class="row"><p class="micro">Use fictional details in this test.</p><button type="button" class="link-button" data-action="demo-driver">Fill demo driver</button></div><div class="grid">${state.driverPage === 0 ? `${field('First name', 'first_name', d.first_name || '', 'text', 'required autocomplete="given-name"')}${field('Last name', 'last_name', d.last_name || '', 'text', 'required autocomplete="family-name"')}${field('Email', 'email', d.email || '', 'email', 'required autocomplete="email"')}${field('Phone (+ country code)', 'phone_number', d.phone_number || '', 'tel', 'required autocomplete="tel"')}${field(fixedAge ? `Date of birth · saved age ${fixedAge}` : 'Date of birth', 'date_of_birth', d.date_of_birth || '', 'date', 'required autocomplete="bday"')}` : `${field('Street and number', 'street', d.street || '', 'text', 'autocomplete="street-address"')}${field('City', 'city', d.city || '', 'text', 'autocomplete="address-level2"')}${field('Postal code', 'zip_code', d.zip_code || '', 'text', 'autocomplete="postal-code"')}${field('Country code', 'country_code', d.country_code || 'DE', 'text', 'required maxlength="2"')}${field('Tax ID, if required', 'tax_id', d.tax_id || '')}`}</div><p class="micro">${state.driverPage === 0 ? fixedAge ? 'This profile quotes at the saved age. Change it from Profile settings only if the driver changed.' : 'SIXT needs driver details to reserve. Your birth date verifies the age used in the final quote.' : 'Driver and address details are sent to SIXT. Changes here apply only to this rental.'}</p><div class="row">${state.driverPage ? '<button type="button" class="quiet" data-action="driver-back">← Driver</button>' : ''}<button class="primary full">${state.driverPage === 0 ? 'Continue' : 'Get final price'} →</button></div></form>`;
}
function termText(text = '') {
  return escape(text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    try { const url = new URL(href.replace(/&amp;/g, '&'), 'https://www.sixt.com'); return url.protocol === 'https:' ? `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label; } catch { return label; }
  });
}
function finalReview() {
  const s = state.summary;
  const page = state.reviewPage || 0, terms = s.terms || [];
  const parts = Math.max(1, Math.ceil(terms.length / 2));
  return `<form id="confirm-form" class="final-review"><div class="final-price"><span>Final trip total</span><strong>${escape(s.total_price)}</strong><small>${escape(s.payment_plan || 'See payment terms')} · No charge in this test</small></div>${page === 0 ? `<div class="review-lines"><p><span>Pickup & return</span><strong>${escape(state.location.title)}</strong></p><p><span>Dates</span><strong>${escape(state.trip.pickupDate)} — ${escape(state.trip.returnDate)}</strong></p><p><span>Mileage</span><strong>${escape(s.mileage_plan?.label || 'See terms')}</strong></p><p><span>Protection</span><strong>${escape(s.protection?.name)}<small class="deductible-note">${escape(state.options?.packages.find(p => String(p.id) === String(state.options.packageId))?.deductible_text || '')}</small></strong></p><p><span>Extras</span><strong>${escape((s.add_ons || []).map(a => a.name || a.title).join(', ') || 'None')}</strong></p></div><button class="link-button" type="button" data-action="breakdown">Price breakdown & driver</button>` : `<div class="terms-page">${terms.slice((page - 1) * 2, page * 2).map(t => t.confirmation === 'none' ? `<p class="terms-text">${termText(t.text || t.description || t.title)}</p>` : `<label class="consent"><input type="${['text_message_v2', 'no_text_message'].includes(t.type) ? 'radio' : 'checkbox'}" name="${['text_message_v2', 'no_text_message'].includes(t.type) ? 'sms' : escape(t.consent_id)}" value="${escape(t.consent_id)}" ${state.consent.includes(t.consent_id) ? 'checked' : ''}><span>${termText(t.text || t.description || t.title)}${t.required || t.confirmation === 'required' ? ' (Required)' : ''}</span></label>`).join('')}</div>`}<div class="pager"><button type="button" data-action="review-prev" ${page === 0 ? 'disabled' : ''}>←</button><span>${page === 0 ? 'Rental overview' : `Terms ${page} / ${parts}`}</span><button type="button" data-action="review-next" ${page === parts ? 'disabled' : ''}>→</button></div>${page === parts ? `<label class="consent explicit"><input type="checkbox" id="explicit-confirm" required><span>I confirm this test reservation for <strong>${escape(s.total_price)}</strong>.</span></label><button class="primary orange full" ${!terms.length ? 'disabled' : ''}>Confirm reservation →</button>` : '<button class="primary full" type="button" data-action="review-next">Review rental terms →</button>'}</form>`;
}
function success() {
  return `<section class="stage"><article class="success"><div class="success-icon">✓</div><p class="eyebrow">SIXT test reservation confirmed</p><h1>You’re going<br>somewhere.</h1><p>${escape(state.selected.title)} or similar<br>${tripLine()}</p><p class="reference">${escape(state.confirmation.reservation_id || state.confirmation.reservation_number || state.confirmation.confirmation_number)}</p><p class="micro">${escape(state.summary.total_price)} · ${escape(state.summary.payment_plan || 'Pay at pickup')}</p><div class="suggestions"><button data-suggest="additionalDriver">Share the driving ↗</button><button data-suggest="crossBorder">Cross a border ↗</button></div><button class="primary full" data-action="open-bookings">My trips & suggestions →</button></article></section>`;
}

// The + hub owns all conversation, attachments and saved trips.
let objectUrls = [];
function clearURLs() { objectUrls.forEach(URL.revokeObjectURL); objectUrls = []; }
function pager(name, page, length, size) { const pages = Math.max(1, Math.ceil(length / size)); return `<div class="pager"><button type="button" data-page="${name}" data-delta="-1" ${page === 0 ? 'disabled' : ''} aria-label="Previous page">←</button><span>${page + 1} / ${pages}</span><button type="button" data-page="${name}" data-delta="1" ${page + 1 >= pages ? 'disabled' : ''} aria-label="Next page">→</button></div>`; }
function isRefiningRental() {
  return !state.checkingReservation && (state.screen === 'cars' || (state.screen === 'checkout' && !state.confirmation));
}

function openHub(tab = 'history') {
  state.drawer = tab; renderHub();
  if (!$('#hub').open) $('#hub').showModal();
}
function renderHub() {
  clearURLs();
  // Customer context still informs matching internally; the trip hub is kept deliberately simple.
  if (!['history', 'bookings'].includes(state.drawer)) state.drawer = 'history';
  $('#hub').innerHTML = `<div class="hub-head"><div><p class="eyebrow">Your journey, together.</p><h2>${state.drawer === 'history' ? 'Keep the story going.' : 'Your trips.'}</h2></div><button class="round" data-action="close-hub" aria-label="Close trip hub">×</button></div><nav class="tabs"><button data-hub="history" aria-current="${state.drawer === 'history'}">Story</button><button data-hub="bookings" aria-current="${state.drawer === 'bookings'}">Trips${memory.swaps.some(s => s.status === 'pending') ? ' •' : ''}</button></nav><div class="hub-body">${state.drawer === 'history' ? historyView() : bookingsView()}</div>${state.drawer === 'history' ? composer() : ''}`;
  hydrateMedia();
}
function historyView() {
  const entries = memory.events.filter(e => ['text', 'voice', 'image', 'document', 'suggestion'].includes(e.kind)).slice().reverse();
  return `<div class="history-items">${entries.length ? entries.slice(state.historyPage * 2, state.historyPage * 2 + 2).map(e => `<article class="history-entry"><div class="row"><small>${escape(new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }))} · ${escape(e.kind)}${e.edited ? ' · edited' : ''}</small><div><button class="link-button" data-edit="${e.id}" aria-label="Edit this message">Edit</button><button class="link-button" data-delete="${e.id}" aria-label="Delete this message">×</button></div></div>${e.mediaId ? e.kind === 'voice' ? `<audio controls preload="metadata" data-media="${e.mediaId}"></audio>` : e.kind === 'document' ? `<div class="document-attachment">Document attached · ${escape(e.name || 'Untitled document')}</div>` : `<img class="attachment-thumb" data-media="${e.mediaId}" alt="${escape(e.name || 'Uploaded trip image')}">` : ''}<p>${escape(e.text || (e.kind === 'document' ? 'Document attached' : 'Image attached'))}</p></article>`).join('') : '<div class="empty small"><span class="large-symbol">＋</span><h3>Every trip starts somewhere.</h3><p>Type a thought, record a voice note, or attach a trip document.</p></div>'}</div>${pager('history', state.historyPage, entries.length, 2)}`;
}
function composer() {
  const attachment = state.attachment;
  const refining = isRefiningRental() && !state.editId;
  const example = refining ? 'We need 7 seats and a booster seat.' : 'Plans changed? Tell me. Or add a screenshot…';
  return `<form id="message-form" class="hub-composer"><div class="compose-status">${state.editId ? 'Editing replaces the previous message.' : 'Saved on this device. You can edit or remove any message.'}</div>${attachment ? `<div class="attachment-ready">${attachment.kind === 'voice' ? 'Voice note ready' : escape(attachment.name)} <button type="button" class="link-button" data-action="remove-attachment">Remove</button></div>` : ''}<label class="sr-only" for="message">${refining ? 'Update your rental' : 'Add text or edit your voice transcript'}</label><textarea id="message" name="message" maxlength="2000" placeholder="${escape(example)}">${escape(state.compose)}</textarea><div class="composer-actions"><div><button type="button" class="round ${state.recording ? 'recording' : ''}" data-action="record" aria-label="${state.recording ? 'Stop voice recording' : 'Record a voice note'}">${state.recording ? '■' : '●'}</button><button type="button" class="round" data-action="upload" aria-label="Upload a trip image or document">↥</button><input type="file" id="attachment-input" accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" hidden></div><button class="primary" ${state.recording ? 'disabled' : ''}>${state.editId ? 'Save & update ↗' : refining ? 'Send' : 'Update my trip ↗'}</button></div><p class="micro">${state.recording ? 'Recording… tap ■ to stop. Maximum 60 seconds.' : 'Voice notes, images and documents stay with this trip.'}</p></form>`;
}
function vehicleOpinionRows(ctx) {
  const { liked, disliked } = ctx.vehicleOpinions;
  if (!liked.length && !disliked.length) return '';
  return `<div class="vehicle-opinion-summary"><p><strong>Prioritize</strong><span>${escape(liked.join(', ') || 'None')}</span></p><p><strong>Never show</strong><span>${escape(disliked.join(', ') || 'None')}</span></p></div>`;
}
function memoryView() {
  const ctx = context(), rows = Object.entries(ctx.facts);
  return `<p class="micro">Trip facts and choice preferences, saved on this browser. No assumptions about wealth or family.</p><div class="memory-rows">${rows.slice(state.memoryPage * 5, state.memoryPage * 5 + 5).map(([key, value]) => `<div class="memory-row"><div><strong>${escape(labels[key] || (key === 'extraRequests' ? 'Add-ons' : key))}</strong><small>${escape(ctx.evidence[key].source)} · ${escape(formatFact(key, value))}</small></div><button class="link-button" data-forget="${key}">Forget</button></div>`).join('') || '<p>No trip facts yet.</p>'}</div>${pager('memory', state.memoryPage, rows.length, 5)}${vehicleOpinionRows(ctx)}${ctx.preferences.category ? `<p class="micro">Last choice: ${escape(ctx.preferences.category)} · ${escape(ctx.preferences.transmission || '')} · ${escape(ctx.preferences.dailyPrice)} ${escape(ctx.preferences.currency)}/day. Used to rank, not exclude.</p>` : ''}<div class="row"><p class="micro">Age: ${ctx.age.min ? `${ctx.age.min}+` : 'unconfirmed'}${ctx.age.max < 99 ? `, under ${ctx.age.max + 1}` : ''}</p><button class="link-button" data-action="clear-age">Reset age answers</button></div><label class="consent"><input type="checkbox" id="remember" ${memory.remember ? 'checked' : ''}><span>Remember on this device</span></label><button class="secondary full" data-action="forget-all">Forget my story and attachments</button><p class="micro">To edit a fact, edit its message in Story or use the car’s Details.</p>`;
}
function bookingsView() {
  const bookings = memory.reservations.filter(b => b.customer === state.demoCustomer);
  const booking = bookings[state.bookingPage];
  const requests = memory.swaps.filter(s => s.to === state.demoCustomer || s.from === state.demoCustomer);
  return `<div class="row"><p class="micro">${state.demoCustomer === 'you' ? 'Your saved reservations' : 'Customer 2 · simulated inbox'}</p>${memory.reservations.some(b => b.demo) ? `<button class="link-button" data-action="switch-customer">${state.demoCustomer === 'you' ? 'View customer 2' : 'Back to you'}</button>` : ''}</div>${requests.map(r => `<div class="swap-notice"><strong>Demo swap · ${escape(r.status)}</strong><p>${escape(r.description)}</p><small>No real reservation changes. Price: ${escape(r.priceNote)}</small>${r.status === 'pending' && r.to === state.demoCustomer ? `<div class="row"><button class="secondary" data-swap-response="${r.id}" data-accept="false">Decline</button><button class="primary" data-swap-response="${r.id}" data-accept="true">Accept demo swap</button></div>` : ''}</div>`).join('')}${booking ? bookingCard(booking) : '<div class="empty small"><h3>Your next story goes here.</h3><p>Confirmed test reservations appear here, with suggestions that adapt to your plans.</p></div>'}${pager('bookings', state.bookingPage, bookings.length, 1)}${!memory.reservations.some(b => b.demo) ? '<button class="link-button full" data-action="seed-demo">Try the two-customer booking-change demo</button>' : '<p class="micro">Demo customers and fleet are local simulations. Real SIXT modifications require support.</p>'}`;
}
function bookingCard(b) {
  const reasons = mismatches(b, b.customer === 'you' ? context().facts : b.trip);
  const proposal = state.proposals[b.id] || b.savedProposal;
  return `<article class="saved-booking"><small>${b.demo ? 'SIMULATED BOOKING' : 'SIXT TEST RESERVATION'} · ${escape(b.reference)}</small><h3>${escape(b.offer.title)}</h3><p class="micro">${escape(b.trip.pickup)} · ${escape(b.trip.pickupDate)} — ${escape(b.trip.returnDate)}<br>${escape(b.price)} · ${b.offer.passengers_count} seats · ${b.offer.bags_count} bags</p>${proposal ? `<div class="notice"><strong>${escape(proposal.offer.title)} or similar</strong><p>${money(proposal.offer.price_total)} new base quote; previous rental ${escape(b.price)}. ${proposal.offer.passengers_count} seats · ${proposal.offer.bags_count} bags · ${escape(proposal.offer.transmission_display || proposal.offer.transmission_type)}. Extras and change fees need a fresh quote.</p>${state.proposals[b.id] ? `<button class="secondary full" data-approve-proposal="${b.id}">Save proposal for SIXT support</button>` : `<small>Saved ${escape(new Date(proposal.at).toLocaleDateString())}. Ask SIXT for an up-to-date final quote.</small>`}<small>Your existing booking stays in place.</small></div>` : reasons.length ? `<div class="notice"><strong>Your plans have changed.</strong><p>${escape(reasons.join(' '))}</p><button class="secondary full" data-check-booking="${b.id}">Check cars for these dates →</button></div>` : '<p class="micro">This car still fits your saved requirements.</p>'}${b.customer === 'you' ? `<div class="suggestions"><button data-booking-suggest="${b.id}" data-key="additionalDriver">Share the driving</button><button data-booking-suggest="${b.id}" data-key="childSeat">Add a child seat</button></div>` : ''}${b.demo && b.customer === 'you' && reasons.length ? `<button class="link-button" data-demo-swap="${b.id}">Simulate sold-out fleet → explore a swap</button>` : ''}${b.savedProposal ? '<p class="micro">Replacement proposal saved. Contact SIXT to request the change.</p><a href="https://www.sixt.com/help-center/sections/change-or-modify-a-booking/" target="_blank" rel="noopener noreferrer">Manage with SIXT ↗</a>' : ''}</article>`;
}
async function hydrateMedia() {
  for (const el of $('#hub').querySelectorAll('[data-media]')) {
    try {
      const blob = await getMedia(el.dataset.media);
      if (blob && el.isConnected) { const url = URL.createObjectURL(blob); objectUrls.push(url); el.src = url; }
    } catch { /* The text and extracted facts remain usable if media was cleared. */ }
  }
}
const transientMedia = new Map();
async function getMedia(id) { return transientMedia.get(id) || await mediaStore('get', storageScope, id); }
function closeHub() {
  if (state.recording) { toast('Stop the voice note before closing.'); return; }
  const hub = $('#hub'), loader = hub.querySelector('.loading');
  if (loader) document.body.append(loader);
  hub.close(); clearURLs(); state.drawer = ''; $('#open-hub').focus();
}
function modal(title, body, buttons = '<button class="primary full" data-action="close-modal">Got it</button>') {
  $('#modal').innerHTML = `<div class="modal-heading"><h2>${escape(title)}</h2><button class="round" data-action="close-modal" aria-label="Close dialog">×</button></div>${body}<div class="modal-actions">${buttons}</div>`;
  $('#modal').showModal();
}
function openAccount() {
  if (state.user?.username === 'admin') { openAdminPanel(); return; }
  if (state.user) {
    const profile = accountDriver();
    const name = profile ? [profile.first_name, profile.last_name].join(' ') : 'Not set up yet';
    modal('Your local profile', `<p>Signed in as <strong>${escape(state.user.displayName)}</strong>.</p><p class="micro">Booking driver: <strong>${escape(name)}</strong>. ${profile ? 'These details are used automatically for your next rental.' : 'Add fictional driver details once to speed up future rentals.'}</p>`, '<button class="secondary" data-action="open-settings">Driver details</button><button class="secondary" data-action="close-modal">Keep signed in</button><button class="primary" data-action="sign-out">Sign out</button>');
    return;
  }
  modal('Sign in when you want to.', `<p class="micro">New usernames create a profile on this browser. No email or verification is required, and you can keep using Somewhere as a guest.</p><form id="sign-in-form" class="compact-form"><label class="field">Username<input name="username" required maxlength="40" autocomplete="username"></label><label class="field">Password<input name="password" type="password" required maxlength="200" autocomplete="current-password"></label><label class="field">Gender <small>(optional, only for a new profile)</small><select name="gender"><option value="">Prefer not to share</option><option value="female">Female</option><option value="male">Male</option><option value="nonbinary">Non-binary</option><option value="prefer-not-to-say">Prefer not to say</option></select></label><button class="primary full">Continue →</button></form>`, '');
}
function driverFields(d = {}) {
  return `<div class="grid">${field('First name', 'first_name', d.first_name || '', 'text', 'required autocomplete="given-name"')}${field('Last name', 'last_name', d.last_name || '', 'text', 'required autocomplete="family-name"')}${field('Email', 'email', d.email || '', 'email', 'required autocomplete="email"')}${field('Phone (+ country code)', 'phone_number', d.phone_number || '', 'tel', 'required autocomplete="tel"')}${field('Date of birth', 'date_of_birth', d.date_of_birth || '', 'date', 'required autocomplete="bday"')}${field('Street and number', 'street', d.street || '', 'text', 'required autocomplete="street-address"')}${field('City', 'city', d.city || '', 'text', 'required autocomplete="address-level2"')}${field('Postal code', 'zip_code', d.zip_code || '', 'text', 'required autocomplete="postal-code"')}${field('Country code', 'country_code', d.country_code || 'DE', 'text', 'required maxlength="2"')}${field('Tax ID, if required', 'tax_id', d.tax_id || '')}</div>`;
}
function openSettings() {
  if (!state.user || state.user.username === 'admin') return;
  modal(accountDriver() ? 'Your driver details' : 'Set up your driver', `<p class="micro">Save fictional details once for this browser demo. They stay separate from your trip preferences and can be edited here.</p><form id="driver-profile-form" class="compact-form">${driverFields(accountDriver() || {})}<button class="primary full">Save driver details →</button></form>`, '');
}

function localAccounts() {
  try { return JSON.parse(localStorage.getItem('somewhere.accounts.v1')) || {}; } catch { return {}; }
}
function listNames(codes) { return (codes || []).map(code => addonByCode.get(code)?.name || code).join(', ') || 'None'; }
function openAdminPanel(selectedUser = '') {
  state.adminUser = selectedUser;
  state.screen = 'admin';
  if ($('#modal').open) $('#modal').close();
  render();
}
function adminPage() {
  return `<section class="admin-page">${adminDashboard(state.adminUser)}</section>`;
}
function brandFromReservation(reservation) {
  const title = String(reservation.offer?.title || '');
  const aliases = [
    ['Mercedes-Benz', /^(?:mercedes(?:-benz)?|mercedes benz)\b/i],
    ['BMW', /^bmw\b/i],
    ['Audi', /^audi\b/i],
    ['Volkswagen', /^(?:volkswagen|vw)\b/i],
    ['MINI', /^mini\b/i],
    ['Porsche', /^porsche\b/i],
    ['Volvo', /^volvo\b/i],
    ['Peugeot', /^peugeot\b/i],
    ['Hyundai', /^hyundai\b/i],
    ['Opel', /^opel\b/i],
    ['Tesla', /^tesla\b/i],
  ];
  return aliases.find(([, pattern]) => pattern.test(title))?.[0] || (title.split(/\s+/)[0] || 'Other');
}
function groupedBrandStats(profiles) {
  const counts = new Map();
  for (const profile of profiles) {
    for (const reservation of profile.reservations || []) {
      if (reservation.demo) continue;
      const brand = brandFromReservation(reservation);
      counts.set(brand, (counts.get(brand) || 0) + 1);
    }
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const leaders = sorted.slice(0, 4).map(([label, y]) => ({ label, y }));
  const otherCount = sorted.slice(4).reduce((total, [, count]) => total + count, 0);
  if (otherCount) leaders.push({ label: 'Other brands', y: otherCount });
  return leaders;
}
function groupedAddonStats(profiles) {
  const counts = new Map();
  let rentals = 0;
  for (const profile of profiles) {
    const selections = new Map((profile.events || [])
      .filter(event => event.kind === 'addon-selection' && event.tripId)
      .map(event => [event.tripId, event.selected || []]));
    for (const reservation of profile.reservations || []) {
      if (reservation.demo) continue;
      rentals++;
      const savedCodes = (reservation.addons || []).map(addon => typeof addon === 'string' ? addon : addon?.code);
      const codes = savedCodes.length ? savedCodes : selections.get(reservation.tripId) || [];
      for (const code of new Set(codes)) {
        if (addonByCode.has(code)) counts.set(code, (counts.get(code) || 0) + 1);
      }
    }
  }
  const ranked = [...counts.entries()].map(([code, count]) => ({ code, name: addonByCode.get(code).name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { rentals, ranked, unselected: addonCatalogue.length - ranked.length };
}
function renderAdminBrandChart() {
  const target = $('#admin-brand-chart');
  if (!target) return;
  const points = JSON.parse(target.dataset.points || '[]');
  if (!points.length) return;
  const total = points.reduce((sum, point) => sum + point.y, 0);
  const palette = ['#ff5f00', '#1f5728', '#f3b132', '#5d82b8', '#8064aa'];
  const circumference = 2 * Math.PI * 78;
  let offset = 0;
  const arcs = points.map((point, index) => {
    const portion = point.y / total;
    const dash = Math.max(portion * circumference - 4, 0);
    const rest = circumference - dash;
    const segment = `<circle class="admin-donut-segment" cx="100" cy="100" r="78" stroke="${palette[index % palette.length]}" stroke-dasharray="${dash} ${rest}" stroke-dashoffset="${-offset}"><title>${escape(point.label)}: ${point.y} rental${point.y === 1 ? '' : 's'} (${Math.round(portion * 100)}%)</title></circle>`;
    offset += portion * circumference;
    return segment;
  }).join('');
  const legend = points.map((point, index) => `<li><svg class="admin-donut-key" viewBox="0 0 12 12" aria-hidden="true"><rect width="12" height="12" rx="3" fill="${palette[index % palette.length]}"></rect></svg><span>${escape(point.label)}</span><strong>${point.y} <small>${Math.round(point.y / total * 100)}%</small></strong></li>`).join('');
  target.innerHTML = `<div class="admin-donut-wrap"><svg class="admin-donut" viewBox="0 0 200 200" role="img" aria-label="${total} confirmed rentals by brand"><defs><mask id="admin-donut-sweep" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><circle class="admin-donut-reveal" cx="100" cy="100" r="78" fill="none" stroke="white" stroke-width="30" stroke-dasharray="490 0" transform="rotate(-90 100 100)"></circle></mask></defs><circle class="admin-donut-track" cx="100" cy="100" r="78"></circle><g mask="url(#admin-donut-sweep)" transform="rotate(-90 100 100)">${arcs}</g><text x="100" y="96" class="admin-donut-total">${total}</text><text x="100" y="115" class="admin-donut-label">RENTALS</text></svg><ul class="admin-donut-legend">${legend}</ul></div>`;
}
function adminDashboard(selectedUser = '') {
  const accounts = localAccounts();
  const profiles = new Map(loadProfiles().map(profile => [profile.scope, profile.memory]));
  const users = [...new Set([...Object.keys(accounts), ...profiles.keys()])].filter(user => !['admin', 'guest'].includes(user));
  const selected = users.includes(selectedUser) ? selectedUser : users[0];
  const userRows = users.map(username => {
    const account = accounts[username] || {}, profile = profiles.get(username) || { events: [], reservations: [] };
    const ctx = memoryFrom(profile.events || []);
    const age = ctx.age.min ? `${ctx.age.min}+${ctx.age.max < 99 ? ` · under ${ctx.age.max + 1}` : ''}` : 'Not confirmed';
    const trips = (profile.reservations || []).filter(reservation => !reservation.demo).length;
    return `<tr class="${username === selected ? 'is-selected' : ''}"><td><button class="admin-user-link" data-admin-user="${escape(username)}">${escape(account.displayName || username)}</button></td><td>${escape(account.gender || 'Not shared')}</td><td>${escape(age)}</td><td>${trips}</td><td>${escape(ctx.brands.preferred || '—')}</td><td>${escape(ctx.vehicleOpinions.liked.join(', ') || '—')}</td><td>${escape(ctx.vehicleOpinions.disliked.join(', ') || '—')}</td></tr>`;
  }).join('') || '<tr><td colspan="7">No local user profiles yet.</td></tr>';
  const account = accounts[selected] || {}, profile = profiles.get(selected) || { events: [], reservations: [] }, ctx = memoryFrom(profile.events || []);
  const choices = (profile.events || []).filter(event => event.kind === 'choice').slice().reverse();
  const addonTrips = (profile.events || []).filter(event => event.kind === 'addon-selection').slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const ageEvents = (profile.events || []).filter(event => event.kind === 'age').slice().reverse();
  const confirmedTrips = (profile.reservations || []).filter(reservation => !reservation.demo).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const tripRows = confirmedTrips.map((reservation, index) => {
    const addonTrip = addonTrips.find(event => event.tripId === reservation.tripId) || addonTrips[index];
    const choice = choices.find(event => event.tripId === reservation.tripId) || choices[index];
    const ageEvent = ageEvents.find(event => event.tripId === reservation.tripId);
    const selectedAddons = addonTrip?.selected || reservation.addons?.map(addon => addon.code) || [];
    const notSelected = addonTrip?.notSelected || [];
    const notSelectedSummary = notSelected.length ? `${notSelected.length} add-ons` : 'All selected';
    return `<tr><td>${escape(new Date(reservation.at).toLocaleDateString())}</td><td>${escape(reservation.driver?.name || 'Customer')}</td><td>${escape(choice?.preference?.brand || reservation.offer?.title || 'Not recorded')}</td><td>${ageEvent ? `${ageEvent.yes ? '≥' : '<'}${ageEvent.threshold}` : reservation.driver?.ageAtPickup ? `${reservation.driver.ageAtPickup}` : 'Not confirmed'}</td><td class="admin-addon-summary">${escape(listNames(selectedAddons))}</td><td><span class="admin-unselected" title="${escape(listNames(notSelected))}">${escape(notSelectedSummary)}</span></td><td>${escape(reservation.reference || '—')}</td></tr>`;
  }).join('') || '<tr><td colspan="7">No confirmed trips for this user yet.</td></tr>';
  const detail = selected ? `<section class="admin-detail"><div class="admin-detail-head"><div><p class="eyebrow">USER TRIP HISTORY</p><h3>${escape(account.displayName || selected)}</h3></div><div><span>${escape(account.gender || 'Gender not shared')}</span><span>${ctx.age.min ? `${ctx.age.min}+` : 'Age not confirmed'}</span></div></div><div class="admin-summary"><span>${confirmedTrips.length} confirmed trips</span><span>${ctx.brands.preferred ? `${escape(ctx.brands.preferred)} preferred` : 'No brand above 70%'}</span><span>${ctx.addons.prioritized.length ? `${ctx.addons.prioritized.length} recurring add-ons` : 'No 3-trip add-on yet'}</span><span><strong>Likes</strong> ${escape(ctx.vehicleOpinions.liked.join(', ') || 'None stated')}</span><span><strong>Never show</strong> ${escape(ctx.vehicleOpinions.disliked.join(', ') || 'None stated')}</span></div><div class="admin-table-wrap"><table class="admin-trip-table"><thead><tr><th>Date</th><th>Driver</th><th>Brand / car</th><th>Age</th><th>Selected add-ons</th><th>Not selected</th><th>Reservation</th></tr></thead><tbody>${tripRows}</tbody></table></div></section>` : '';
  const brandPoints = groupedBrandStats([...profiles.values()]);
  const totalRentals = brandPoints.reduce((total, point) => total + point.y, 0);
  const brandChart = `<section class="admin-brand-chart" aria-labelledby="brand-chart-title"><div><p class="eyebrow">FLEET PERFORMANCE</p><h2 id="brand-chart-title">Most rented car brands</h2><p>Confirmed reservations across all local user profiles. The four leading brands are shown separately; all remaining brands are grouped together.</p></div>${brandPoints.length ? `<div id="admin-brand-chart" data-points="${escape(JSON.stringify(brandPoints))}" aria-label="Donut chart of ${totalRentals} confirmed rentals by brand"></div>` : '<div class="admin-chart-empty">The chart will appear after the first confirmed rental.</div>'}</section>`;
  const addonStats = groupedAddonStats([...profiles.values()]);
  const highestCount = addonStats.ranked[0]?.count || 0;
  const barColors = ['#386ec6', '#8655c8', '#3b925f', '#d5942e', '#2c99a8', '#c64c66'];
  const addonRows = addonStats.ranked.map((addon, index) => {
    const percent = Math.round(addon.count / addonStats.rentals * 100);
    const width = (addon.count / highestCount * 100).toFixed(1);
    return `<li class="admin-addon-row"><span class="admin-addon-name">${escape(addon.name)}</span><svg class="admin-addon-bar" viewBox="0 0 100 12" preserveAspectRatio="none" role="img" aria-label="${escape(addon.name)} selected on ${addon.count} of ${addonStats.rentals} confirmed trips"><rect width="100" height="12" rx="4" fill="#e9ede7"></rect><rect class="admin-addon-fill" width="${width}" height="12" rx="4" fill="${barColors[index % barColors.length]}"></rect></svg><strong>${addon.count} <small>${percent}%</small></strong></li>`;
  }).join('');
  const addonChart = `<section class="admin-addon-chart" aria-labelledby="addon-chart-title"><div><p class="eyebrow">EXTRAS PEOPLE CHOOSE</p><h2 id="addon-chart-title">Most popular add-ons</h2><p>Selected on confirmed trips across all local profiles. Percentages are the share of ${addonStats.rentals} rental${addonStats.rentals === 1 ? '' : 's'}; a trip can have several add-ons.</p></div>${addonRows ? `<ol class="admin-addon-bars">${addonRows}</ol>${addonStats.unselected ? `<p class="admin-addon-zero">${addonStats.unselected} other add-on${addonStats.unselected === 1 ? ' has' : 's have'} not been selected yet.</p>` : ''}` : '<div class="admin-chart-empty">No add-ons have been selected on confirmed trips yet.</div>'}</section>`;
  return `<div class="admin-page-head"><div><p class="eyebrow">SOMEWHERE · ADMIN</p><h1>Customer intelligence</h1><p>Local demo data from this browser. Select a user to inspect their recorded trips.</p></div><button class="secondary" data-action="sign-out">Sign out</button></div><div class="admin-table-wrap"><table class="admin-user-table"><thead><tr><th>User</th><th>Gender</th><th>Age range</th><th>Trips</th><th>Choice-based brand</th><th>Explicit likes</th><th>Never show</th></tr></thead><tbody>${userRows}</tbody></table></div>${detail}<div class="admin-analytics">${brandChart}${addonChart}</div>`;
}

function requiredTripDetails() {
  const missing = missingTripFields(state.trip);
  if (!missing.length) return false;
  state.searchRetryable = false;
  state.requiredTripFields = missing; state.requiredTripStep = 0;
  show('home');
  return true;
}
function inlineTripQuestions() {
  const fields = state.requiredTripFields;
  if (!fields.length) return '';
  const step = Math.min(state.requiredTripStep, fields.length - 1);
  const key = fields[step];
  const labels = {
    pickup: 'Where will you pick up the car?',
    return: 'Where will you return the car?',
    pickupDate: 'First rental day',
    returnDate: 'Last rental day',
  };
  const input = key === 'pickup' || key === 'return'
    ? field(labels[key], key, state.trip[key] === SAME_STATION ? '' : state.trip[key], 'text', 'required maxlength="200"')
    : field(labels[key], key, state.trip[key], 'date', `required min="${key === 'returnDate' ? state.trip.pickupDate || date(new Date()) : date(new Date())}"`);
  const actionLabel = step + 1 === fields.length ? 'See matching cars' : 'Continue';
  return `<section class="trip-questions" aria-labelledby="trip-questions-title"><div class="stepper-track" aria-label="Question ${step + 1} of ${fields.length}">${fields.map((_, index) => `<i class="${index < step ? 'complete' : index === step ? 'active' : ''}">${index + 1}</i>`).join('')}</div><div><p class="eyebrow">Trip details · ${step + 1} of ${fields.length}</p><h2 id="trip-questions-title">${escape(labels[key])}</h2><p>We only ask what is needed for this search.</p></div><form id="required-trip-form" class="required-trip-form">${input}<div class="question-actions">${step ? '<button type="button" class="secondary" data-action="trip-step-back">Back</button>' : ''}<button class="primary orange">${actionLabel} <span>→</span></button></div></form></section>`;
}

async function resolveLocation() {
  const pickupReady = state.location && state.locationQuery === state.trip.pickup;
  if (pickupReady && state.trip.return === SAME_STATION) {
    state.returnLocation = state.location;
    state.returnLocationQuery = SAME_STATION;
    return true;
  }
  const role = pickupReady ? (state.returnLocation && state.returnLocationQuery === state.trip.return ? null : 'return') : 'pickup';
  if (!role) return true;
  const query = state.trip[role];
  const data = await api('locations', { query, role });
  state.branches = data.suggestions || []; state.branchPage = 0; state.branchRole = role;
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  const exact = state.branches.filter(entry => {
    const branch = entry.location || entry;
    return branch.location_id?.startsWith('BRANCH:') && normalize(branch.title || branch.name || '') === normalize(query);
  });
  if (state.branches.length === 1 || exact.length === 1) {
    if (!await selectBranch(exact.length === 1 ? state.branches.indexOf(exact[0]) : 0, false)) return false;
    return resolveLocation();
  }
  state.offers = []; show('home');
  if (!state.branches.length) toast(`No ${role} branch found. Try a nearby airport or city.`);
  return false;
}
async function selectBranch(index, continueSearch = true) {
  const entry = state.branches[index], branch = entry?.location || entry;
  if (!branch) return false;
  const role = state.branchRole || 'pickup';
  const data = await api('location', { id: branch.location_id || branch.id, role });
  if (!data.is_branch) {
    state.branches = data.branches || data.locations || data.suggestions || []; state.branchPage = 0; state.branchRole = role;
    state.offers = []; show('home'); return false;
  }
  if (role === 'pickup') { state.location = data; state.locationQuery = state.trip.pickup; }
  else { state.returnLocation = data; state.returnLocationQuery = state.trip.return; }
  state.branches = [];
  if (continueSearch) await search();
  return true;
}
async function search() {
  if (missingTripFields(state.trip).length) {
    state.offers = []; state.location = null; state.returnLocation = null; show('home');
    return;
  }
  if (state.locationQuery !== state.trip.pickup) state.location = null;
  if (state.returnLocationQuery !== state.trip.return) state.returnLocation = null;
  const age = quoteAge();
  if (!Number.isInteger(age) || age < 18 || age > 99) throw new Error('Enter the driver’s age at pickup, between 18 and 99.');
  if (!await resolveLocation()) return;
  const opinions = context().vehicleOpinions;
  const result = await api('search', { ...state.trip, age, dislikedVehicles: opinions.disliked });
  state.availability = availabilityKey(); state.availabilityAt = Date.now();
  state.offers = threeMatches((result.offers || []).filter(offer => !opinions.disliked.some(target => vehicleMatchesTarget(offer, target))), context().preferences, state.trip.vehicleMake);
  if (!state.addonTouched) state.addonCodes = defaultAddonsFromTrip();
  state.index = 0; state.detail = ''; state.options = null; state.summary = null; state.confirmation = null; state.consent = [];
  state.detailsDirty = false; state.optionsDirty = false;
  state.searchRetryable = false;
  show('cars');
  if (state.offers.length < 3 && state.offers.length) toast(`SIXT returned ${state.offers.length} suitable ${state.offers.length === 1 ? 'option' : 'options'}. We won’t add unsuitable cars to make three.`);
}
async function interpret(text, evidence = {}) {
  const fallback = extractLocal(text);
  const opinions = parseVehicleOpinions(text);
  const resultWithOpinions = (rawFacts, method) => {
    const facts = cleanFacts(rawFacts);
    const last = opinions.at(-1);
    if (last?.liked && (!facts.vehicleMake || vehicleMatchesTarget({ title: last.target }, facts.vehicleMake))) facts.vehicleMake = last.target;
    if (last && !last.liked && facts.vehicleMake && vehicleMatchesTarget({ title: last.target }, facts.vehicleMake)) delete facts.vehicleMake;
    return { facts, opinions, method };
  };
  if (!state.ai && !evidence.image && !evidence.documentText) return resultWithOpinions(fallback, 'basic');
  try {
    const result = await api('interpret', { text, ...evidence });
    if (result.available) {
      const fromModel = cleanFacts(result.trip);
      return resultWithOpinions({ ...fromModel, ...fallback, extraRequests: { ...fromModel.extraRequests, ...fallback.extraRequests } }, 'ai');
    }
  } catch { /* Deterministic fallback remains available when the gateway fails. */ }
  return resultWithOpinions(fallback, 'basic');
}
const asDataURL = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); });
async function processMessage(text, attachment = null, editId = null, startNewTrip = false) {
  if (!text.trim() && !attachment) throw new Error('Add a message, voice note or image first.');
  if (attachment?.kind === 'voice' && !text.trim()) throw new Error('Add or edit the transcript so we can understand your voice note. The recording will stay ready.');
  const refining = !startNewTrip && isRefiningRental() && !attachment && !editId;
  const previousTrip = state.trip;
  const previousRental = rentalKey();
  const prior = editId && memory.events.find(e => e.id === editId);
  const evidence = attachment?.kind === 'image' ? { image: await asDataURL(attachment.blob) }
    : attachment?.mime === 'application/pdf' ? await readPdfEvidence(attachment.blob) : {};
  const parsed = await interpret(text, evidence);
  const entry = { id: editId || newId(), at: prior?.at || now(), edited: Boolean(prior), kind: attachment?.kind || 'text', text, facts: parsed.facts, opinions: parsed.opinions, opinionAt: now(), extraction: parsed.method, name: attachment?.name };
  if (attachment) {
    entry.mediaId = entry.id;
    if (memory.remember) {
      try { await mediaStore('put', storageScope, entry.mediaId, attachment.blob); }
      catch { transientMedia.set(entry.mediaId, attachment.blob); toast('The attachment is available this visit. Browser storage could not save it.'); }
    } else transientMedia.set(entry.mediaId, attachment.blob);
  } else if (prior?.mediaId) { await mediaStore('delete', storageScope, prior.mediaId).catch(() => {}); transientMedia.delete(prior.mediaId); }
  addEvent(entry);
  if (startNewTrip) { resetTrip(); state.lastSubmittedPrompt = text.trim(); }
  updateTrip(parsed.facts);
  if (state.trip.vehicleMake && context().vehicleOpinions.disliked.some(target => vehicleMatchesTarget({ title: state.trip.vehicleMake }, target))) {
    updateTrip({ vehicleMake: '' });
  }
  if (attachment?.kind === 'image' || attachment?.mime === 'application/pdf') {
    state.documentSummary = { name: attachment.name, facts: parsed.method === 'ai' ? parsed.facts : {}, read: parsed.method === 'ai' };
  }
  if (state.locationQuery !== state.trip.pickup) state.location = null;
  if (state.returnLocationQuery !== state.trip.return) state.returnLocation = null;
  state.branches = [];
  state.text = text; state.compose = ''; state.attachment = null; state.editId = null;
  state.checkingReservation = null; state.requoteNote = '';
  // New travel dates/locations start a new trip. Changed requirements can improve an existing one.
  const candidate = !startNewTrip && !refining && !['pickup', 'pickupDate', 'returnDate'].some(k => parsed.facts[k] !== undefined) && memory.reservations.find(b => b.customer === 'you' && b.trip.returnDate >= date(new Date()) && mismatches(b, state.trip).length);
  if (candidate) {
    state.checkingReservation = candidate.id;
    state.trip = { ...state.trip, pickup: candidate.trip.pickup, pickupDate: candidate.trip.pickupDate, returnDate: candidate.trip.returnDate, pickupTime: candidate.trip.pickupTime, returnTime: candidate.trip.returnTime };
    state.requoteNote = `Plans changed. Checking ${candidate.demo ? 'demo trip' : 'reservation'} ${candidate.reference} on its original dates. Your booking stays unchanged.`;
  }
  if ($('#hub').open) closeHub();
  if (parsed.opinions.length && !startNewTrip) {
    if (requiredTripDetails()) return;
    state.searchRetryable = true;
    await search(); return;
  }
  if (refining && state.availability === availabilityKey() && Date.now() - state.availabilityAt < 45 * 60 * 1000) {
    const editedExtra = Object.keys(parsed.facts).some(key => Object.hasOwn(extraKeys, key) || key === 'extraRequests' || key === 'seatType');
    const updated = previousRental !== rentalKey() || (editedExtra && state.options?.offerId === current()?.offer_id && Boolean(current()));
    if (updated && current()) {
      state.summary = null;
      state.detail = 'rental';
      show('cars');
      const options = state.options;
      if (options?.offerId === current().offer_id && previousTrip.mileage === state.trip.mileage && previousTrip.protection === state.trip.protection) {
        updateExtraChoices(options, parsed.facts);
      } else await prepareOptions();
      render();
    } else render();
    toast(updated ? 'Rental preferences updated.' : 'Your current car matches are up to date.');
    return;
  }
  if (requiredTripDetails()) return;
  state.searchRetryable = true;
  await search();
}
function switchCar(index) {
  if (index < 0 || index >= state.offers.length || index === state.index) return;
  state.index = index; state.detail = ''; state.summary = null; state.confirmation = null; render();
  $('#announcement').textContent = `${current().title}. ${state.index + 1} of ${state.offers.length}.`;
}
function bindSwipe() {
  const el = $('#swipe-area'); if (!el) return;
  let down;
  el.addEventListener('pointerdown', e => { if (!e.target.closest('button')) { down = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); } });
  el.addEventListener('pointerup', e => {
    if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) switchCar(state.index + (dx < 0 ? 1 : -1));
  });
  el.addEventListener('pointercancel', () => down = null);
  el.addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); switchCar(state.index + (e.key === 'ArrowRight' ? 1 : -1)); } });
}
const extraLabel = extra => extra.name || extra.title || '';
function setStageAddon(code, selected) {
  if (!addonByCode.has(code)) return;
  const stageScroll = document.querySelector('.stage-with-addons')?.scrollTop || 0;
  const listScroll = document.querySelector('.addon-list')?.scrollTop || 0;
  state.addonCodes = selected
    ? [...new Set([...state.addonCodes, code])]
    : state.addonCodes.filter(item => item !== code);
  state.addonTouched = true;
  if (state.options) syncStageAddons(state.options);
  render();
  if (document.querySelector('.stage-with-addons')) document.querySelector('.stage-with-addons').scrollTop = stageScroll;
  if (document.querySelector('.addon-list')) document.querySelector('.addon-list').scrollTop = listScroll;
  $('#announcement').textContent = `${addonByCode.get(code).name} ${selected ? 'added to' : 'removed from'} all cars.`;
}
function syncStageAddons(options) {
  const available = new Set(options.extras.map(extra => extra.charge_code));
  options.codes = [...new Set([
    ...options.codes.filter(code => !addonByCode.has(code)),
    ...state.addonCodes.filter(code => available.has(code)),
  ])];
  options.unavailable = [...(options.baseUnavailable || options.unavailablePlans),
    ...state.addonCodes.filter(code => !available.has(code)).map(code => addonByCode.get(code).name)];
}
const winterTyres = extra => /winter (?:tires|tyres|wheels)|winterreifen/i.test(extraLabel(extra));
const planLabel = plan => plan?.title || plan?.name || plan?.label || '';
const isUnlimited = plan => /unlimited|unbegrenzt/i.test(planLabel(plan));
const protectionName = value => String(value || '').trim().toLowerCase().replace(/-/g, ' ');

function requiredExtra(key, extras, seatType) {
  if (key === 'winterTires') return extras.find(winterTyres);
  const code = key === 'childSeat' ? ({ baby: 'BS', child: 'CS', booster: 'BO' }[seatType] || 'CS') : extraKeys[key];
  return extras.find(extra => extra.charge_code === code);
}

function updateExtraChoices(options, changed) {
  const { extras } = options;
  const wanted = [];
  const editedCodes = new Set();
  for (const key of Object.keys(extraKeys)) {
    const enabled = state.trip[key];
    const selected = enabled && requiredExtra(key, extras, state.trip.seatType);
    const label = key === 'childSeat' && state.trip.seatType ? state.trip.seatType + ' seat' : labels[key];
    const edited = Object.hasOwn(changed, key) || (key === 'childSeat' && Object.hasOwn(changed, 'seatType'));
    if (edited) {
      for (const extra of extras) {
        const code = extra.charge_code;
        if (key === 'childSeat' ? ['BS', 'CS', 'BO'].includes(code) : key === 'winterTires' ? winterTyres(extra) : code === extraKeys[key]) editedCodes.add(code);
      }
    }
    if (enabled) wanted.push({ label, selected, edited });
  }
  for (const [name, enabled] of Object.entries(state.trip.extraRequests || {})) {
    const matches = extras.filter(extra => matchesNamedExtra(name, extraLabel(extra)));
    const edited = Object.hasOwn(changed.extraRequests || {}, name);
    if (edited) for (const extra of matches) editedCodes.add(extra.charge_code);
    if (enabled) wanted.push({ label: name, selected: matches.length === 1 ? matches[0] : undefined, edited });
  }
  options.codes = [...new Set([
    ...options.codes.filter(code => !editedCodes.has(code)),
    ...wanted.filter(request => request.edited && request.selected).map(request => request.selected.charge_code),
  ])];
  options.unavailable = [...options.unavailablePlans, ...wanted.filter(request => !request.selected).map(request => request.label)];
  options.preferences = rentalKey();
}

async function prepareOptions() {
  const offer = current(), preferences = rentalKey();
  if (state.options?.offerId === offer.offer_id && state.options.preferences === preferences) {
    syncStageAddons(state.options); return;
  }
  const unavailable = [];
  const draft = await api('draft', { offerId: offer.offer_id });
  const plans = list(draft.mileage, 'plans', 'mileage_plans');
  const requestedPlan = state.trip.mileage && plans.find(plan => isUnlimited(plan) === (state.trip.mileage === 'unlimited'));
  if (state.trip.mileage && !requestedPlan) unavailable.push(state.trip.mileage + ' mileage');
  const plan = requestedPlan || plans.find(p => p.is_selected) || plans[0];
  const protection = await api('mileage', { plan: plan?.plan_number });
  const packages = protection.packages || [];
  const requestedProtection = PROTECTION_NAMES[state.trip.protection];
  const requestedPackage = requestedProtection && packages.find(item => protectionName(item.name) === requestedProtection);
  if (requestedProtection && !requestedPackage) unavailable.push(requestedProtection);
  const selected = requestedPackage || packages.find(p => Number(p.price) === 0 && /no extra protection/i.test(p.name));
  if (!selected) throw new Error('SIXT did not return a default protection option. Try another car.');
  const extraData = await api('protection', { packageId: selected.id });
  const extras = list(extraData, 'addons', 'add_ons');
  state.options = { offerId: offer.offer_id, plans, plan: plan?.plan_number, initialPlan: plan?.plan_number, packages, packageId: selected.id, initialPackageId: selected.id, extras, codes: [], unavailablePlans: unavailable };
  updateExtraChoices(state.options, state.trip);
  state.options.baseUnavailable = [...state.options.unavailable];
  syncStageAddons(state.options);
  state.optionsDirty = false;
  state.extrasPage = 0;
}
async function chooseCar() {
  if (!current()) return;
  if (state.availability !== availabilityKey()) return busy('Refreshing your matches', search);
  if (state.checkingReservation) {
    state.proposals[state.checkingReservation] = { offer: current(), at: now() };
    openHub('bookings'); return;
  }
  if (state.usingAccountDriver && accountDriver()) {
    const providerMinimum = [current().minimum_driver_age, current().min_driver_age, current().driver_age_minimum, current().rental_requirements?.minimum_driver_age]
      .map(Number).find(age => Number.isInteger(age) && age >= 18 && age <= 99);
    if (providerMinimum && quoteAge() < providerMinimum) { toast(`This car needs a driver aged ${providerMinimum} or over at pickup.`); return; }
    state.confirmedAgeOfferId = current().offer_id;
  }
  if (state.confirmedAgeOfferId !== current().offer_id) { openAgeConfirmation(current()); return; }
  await busy('Preparing your rental', async () => {
    await prepareOptions();
    if (state.optionsDirty) await applyOptions();
    if (state.options.unavailable.length) {
      state.detail = 'rental'; render();
      throw new Error('Unavailable on this offer: ' + state.options.unavailable.join(', ') + '. Update your preferences or try another car.');
    }
    await api('extras', { codes: state.options.codes });
    state.selected = current();
    addEvent({ kind: 'choice', tripId: state.tripId, preference: choiceSignal(current()) });
    state.summary = null; state.checkoutTab = 'driver'; state.driverPage = 0; state.editingDriver = false;
    state.driver = state.usingAccountDriver && accountDriver() ? { ...accountDriver() } : state.driver;
    show('checkout');
    if (state.usingAccountDriver && accountDriver()) {
      try { await configureDriverForBooking(); }
      catch (error) {
        if (/ERROR_OFFER_NOT_FOUND|offer expired|price changed|session expired|choose a SIXT pickup branch first/i.test(error.message)) throw error;
        state.editingDriver = true; render(); toast(error.message);
      }
    }
  });
}
function openAgeConfirmation(offer) {
  const threshold = minimumAge(offer);
  state.ageOfferId = offer.offer_id;
  state.selectedAgeOfferTitle = offer.title;
  modal(`One quick confirmation: ${threshold}+`, `<p><strong>${escape(offer.title)}</strong> is available for drivers aged ${threshold} and over.</p><p>Will the driver be ${threshold} or older at pickup?</p><div class="modal-actions"><button type="button" class="secondary" data-age-answer="no" data-age-threshold="${threshold}">No, under ${threshold}</button><button type="button" class="primary orange" data-age-answer="yes" data-age-threshold="${threshold}">Yes, ${threshold}+</button></div><p class="micro">We save only this age range in this browser profile. SIXT verifies the exact age from the driver’s date of birth before reservation.</p>`, '');
}
async function submitAgeConfirmation(answer, threshold) {
  const offerId = state.ageOfferId;
  const yes = answer === 'yes';
  if (!['yes', 'no'].includes(answer)) throw new Error('Please confirm the driver’s age range.');
  // A newer explicit answer wins over an inconsistent old one. This avoids
  // trapping the customer in a modal after an earlier accidental response.
  try { confirmAge(context().age, threshold, yes); }
  catch {
    memory.events = memory.events.filter(event => event.kind !== 'age');
    persist();
  }
  addEvent({ kind: 'age', tripId: state.tripId, threshold, yes });
  state.confirmedAgeOfferId = yes ? offerId : '';
  $('#modal').close();
  if (state.availability !== availabilityKey()) {
    state.requoteNote = yes
      ? `Showing offers for a driver aged ${threshold} or over.`
      : `Showing offers that also suit a driver under ${threshold}.`;
    await busy('Checking offers for the driver', search);
    if (!yes) { toast(`That car needs ${threshold}+. Choose a car that matches the driver’s age range.`); return; }
    let index = state.offers.findIndex(offer => offer.offer_id === offerId);
    if (index < 0) index = state.offers.findIndex(offer => offer.title === state.selectedAgeOfferTitle);
    if (index < 0) { toast('That car is not available for this age range. Choose one of these matches.'); return; }
    state.index = index;
    state.confirmedAgeOfferId = state.offers[index].offer_id;
  }
  if (!yes) { toast(`That car needs ${threshold}+. Choose a car that matches the driver’s age range.`); return; }
  await chooseCar();
}
function openAgeForm(continueBooking = false) {
  state.continueAfterAge = continueBooking;
  modal('Driver age at pickup', `<p>SIXT uses the driver’s age to return offers and prices for the trip.</p><form id="quote-age-form" class="required-trip-form">${field('Age in years', 'driverAge', state.trip.driverAge ?? '', 'number', 'required min="18" max="99"')}<button class="primary orange full">Update quote</button></form>`, '');
}

async function submitAge(rawAge) {
  const age = Number(rawAge);
  if (!Number.isInteger(age) || age < 18 || age > 99) { toast('Enter an age between 18 and 99.'); return; }
  const continueBooking = state.continueAfterAge;
  updateTrip({ driverAge: age });
  $('#modal').close();
  if (state.availability !== availabilityKey() || Date.now() - state.availabilityAt >= 45 * 60 * 1000) {
    state.requoteNote = 'Showing offers requested for a driver aged ' + age + ' at pickup.';
    await busy('Checking offers for your age', search);
  } else if (continueBooking && current()) await chooseCar();
  else render();
}
function captureOptions() {
  const form = $('#options-form'); if (!form || !state.options) return;
  const values = new FormData(form), visible = state.options.extras.slice(state.extrasPage * 2, state.extrasPage * 2 + 2).map(e => e.charge_code);
  state.options.codes = [...state.options.codes.filter(c => !visible.includes(c)), ...values.getAll('extra')];
  state.addonCodes = [...new Set([...state.addonCodes.filter(code => !visible.includes(code)), ...state.options.codes.filter(code => visible.includes(code) && addonByCode.has(code))])];
  state.addonTouched = true;
  state.options.plan = values.get('plan'); state.options.packageId = values.get('packageId');
}
async function applyOptions() {
  captureOptions(); const o = state.options;
  syncStageAddons(o);
  if (o.unavailable.length) {
    render();
    throw new Error(`This car cannot provide: ${o.unavailable.join(', ')}. Choose another car to keep these requirements.`);
  }
  const chosen = o.packages.find(p => String(p.id) === String(o.packageId));
  const protections = await api('mileage', { plan: o.plan });
  if (!protections.packages?.some(p => String(p.id) === String(chosen.id))) throw new Error('Protection options changed. Please choose your car again.');
  const extraData = await api('protection', { packageId: chosen.id });
  o.packages = protections.packages; o.packageId = chosen.id; o.extras = list(extraData, 'addons', 'add_ons');
  syncStageAddons(o);
  if (o.unavailable.length) throw new Error(`This car cannot provide: ${o.unavailable.join(', ')}. Choose another car to keep these requirements.`);
  await api('extras', { codes: o.codes });
  o.unavailable = []; o.unavailablePlans = [];
  state.optionsDirty = false;
  const facts = Object.fromEntries(Object.entries(extraKeys).map(([key, code]) => [key, key === 'winterTires' ? o.extras.some(extra => winterTyres(extra) && o.codes.includes(extra.charge_code)) : o.codes.includes(code) || (key === 'childSeat' && o.codes.some(c => ['BS', 'BO'].includes(c)))]));
  if (facts.childSeat) facts.seatType = o.codes.includes('BS') ? 'baby' : o.codes.includes('BO') ? 'booster' : 'child';
  facts.extraRequests = Object.fromEntries(Object.keys(state.trip.extraRequests || {}).map(name => [name, o.extras.some(extra => o.codes.includes(extra.charge_code) && matchesNamedExtra(name, extraLabel(extra)))]));
  const plan = o.plans.find(item => String(item.plan_number) === String(o.plan));
  if (plan) facts.mileage = isUnlimited(plan) ? 'unlimited' : 'limited';
  facts.protection = Object.keys(PROTECTION_NAMES).find(key => PROTECTION_NAMES[key] === protectionName(chosen.name)) || '';
  // Provider defaults are not customer preferences. Keep only an explicit
  // change, or a preference that was already stated for this rental.
  if (state.preferenceEdits.mileage === undefined && String(o.plan) === String(o.initialPlan)) delete facts.mileage;
  if (state.preferenceEdits.protection === undefined && String(o.packageId) === String(o.initialPackageId)) delete facts.protection;
  addEvent({ kind: 'manual', facts }); updateTrip(facts); o.preferences = rentalKey();
  state.summary = null; render(); toast('Rental options saved. The final price will include these choices.');
}
async function configureDriverForBooking() {
  const result = await api('driver', state.driver);
  if (result.requoteAge !== undefined) {
    state.firstVerifiedAge = result.requoteAge;
    updateTrip({ driverAge: result.requoteAge });
    state.requoteNote = `We verified age ${result.requoteAge} for this trip. These are fresh quotes for that exact age; choose your car once more to continue.`;
    await search();
    return;
  }
  const missing = result.summary?.missing_driver_fields || result.driver?.missing_driver_fields || [];
  if (missing.length) throw new Error(`SIXT still needs: ${missing.join(', ')}.`);
  state.summary = result.summary; state.consent = []; state.reviewPage = 0; state.checkoutTab = 'review'; render();
}
async function submitDriver(form) {
  Object.assign(state.driver, Object.fromEntries(new FormData(form)));
  if (state.driverPage === 0) { state.driverPage = 1; render(); return; }
  await busy('Checking the final price', configureDriverForBooking);
}
async function confirmReservation() {
  if (!$('#explicit-confirm')?.checked) return;
  await busy('Confirming with SIXT', async () => {
    const result = await api('confirm', { confirmed: true, price: state.summary.total_price, consents: state.consent });
    state.confirmation = result;
    const reference = result.reservation_id || result.reservation_number || result.confirmation_number;
    // Only a completed reservation becomes durable customer context. This
    // keeps abandoned car choices from affecting future recommendations.
    recordValidatedPreferences();
    recordAddonDecision();
    if (!accountDriver() && !savedProfileAge() && state.firstVerifiedAge) {
      memory.profile = { ...memory.profile, fixedAge: state.firstVerifiedAge, fixedAt: now() };
    }
    const addons = state.addonCodes.map(code => addonByCode.get(code)).filter(Boolean).map(addon => ({ code: addon.code, name: addon.name }));
    const driverName = [state.driver.first_name, state.driver.last_name].filter(Boolean).join(' ');
    if (!memory.reservations.some(b => b.reference === reference)) memory.reservations.unshift({
      id: newId(), tripId: state.tripId, reference, customer: 'you', offer: state.selected,
      trip: { ...state.trip }, addons, price: state.summary.total_price, at: now(), demo: false,
      driver: { name: driverName || 'Customer', ageAtPickup: quoteAge() || null },
    });
    state.bookingPage = 0;
    persist(); render();
    modal('Reservation confirmed', `<p><strong>${escape(state.selected.title)}</strong> is saved in your trips.</p><p class="micro">Your confirmed add-ons, car choice and age range now improve future matches for this profile.</p>`, '<button class="secondary" data-action="close-modal">Stay here</button><button class="primary" data-action="view-confirmed-trip">View my trip →</button>');
  });
}

async function editMessage(id) {
  const entry = memory.events.find(e => e.id === id); if (!entry) return;
  state.editId = id; state.compose = entry.text || ''; state.attachment = null;
  if (entry.mediaId) {
    const blob = await getMedia(entry.mediaId).catch(() => null);
    if (blob) state.attachment = { blob, kind: entry.kind, name: entry.name, mime: blob.type || (/\.pdf$/i.test(entry.name || '') ? 'application/pdf' : '') };
  }
  renderHub(); $('#message').focus();
}
async function checkBooking(id) {
  const booking = memory.reservations.find(b => b.id === id); if (!booking) return;
  state.checkingReservation = id; state.requoteNote = `Checking ${booking.reference} on its original dates. Your existing booking stays in place.`;
  state.trip = { ...booking.trip, ...context().facts, pickup: booking.trip.pickup, pickupDate: booking.trip.pickupDate, returnDate: booking.trip.returnDate, pickupTime: booking.trip.pickupTime, returnTime: booking.trip.returnTime };
  closeHub(); await busy('Checking available replacement cars', search);
}
function seedDemo() {
  const base = { ...defaults, pickup: 'Demo pickup', return: 'Demo return', pickupDate: date(new Date(Date.now() + 7 * 86400000)), returnDate: date(new Date(Date.now() + 9 * 86400000)), pickupTime: '10:00', returnTime: '10:00', passengers: 2, bags: 1 };
  const small = { offer_id: 'demo-compact', title: 'City compact', body_style: 'Compact', passengers_count: 4, bags_count: 2, transmission_type: 'automatic', price_total: { display_amount: { value: 80, currency_code: 'EUR' } } };
  const large = { ...small, offer_id: 'demo-estate', title: 'Roomy estate', body_style: 'Estate', passengers_count: 5, bags_count: 6, price_total: { display_amount: { value: 120, currency_code: 'EUR' } } };
  memory.reservations.push({ id: newId(), customer: 'you', reference: 'DEMO-A', trip: base, offer: small, price: '80.00 EUR', demo: true, optIn: true }, { id: newId(), customer: 'customer-2', reference: 'DEMO-B', trip: { ...base, passengers: 1, bags: 1 }, offer: large, price: '120.00 EUR', demo: true, optIn: true });
  addEvent({ kind: 'text', text: 'Plans changed: five people, four bags.', facts: { passengers: 5, bags: 4 } });
  state.trip = { ...base, passengers: 5, bags: 4 }; state.demoCustomer = 'you'; state.bookingPage = memory.reservations.filter(b => b.customer === 'you').length - 1; renderHub();
}
function proposeSwap(id) {
  const booking = memory.reservations.find(b => b.id === id);
  if (!booking?.demo) { modal('Swaps need an opted-in fleet.', '<p>SIXT’s challenge API cannot list other customers’ reservations or send swap requests. Try the two-customer demo in Trips to explore this flow.</p>'); return; }
  const candidate = swapCandidate(booking, state.trip, memory.reservations.filter(b => b.demo));
  if (!candidate) { modal('No suitable swap found.', '<p>No opted-in demo booking fits both customers’ capacity, dates, location and preferences. Keep your reservation or update your request.</p>'); return; }
  if (memory.swaps.some(s => s.bookingId === id && s.status === 'pending')) { toast('You already have a pending demo swap request. View Customer 2’s inbox.'); return; }
  state.swapDraft = { id: newId(), from: booking.customer, to: candidate.customer, bookingId: id, otherBookingId: candidate.id, needs: { ...state.trip }, status: 'pending', at: now(), description: `${booking.offer.title} ↔ ${candidate.offer.title}. Same pickup branch and dates.`, priceNote: `${booking.price} ↔ ${candidate.price} illustrative totals; not a SIXT quote.` };
  modal('Ask for a swap?', `<p><strong>Simulation · no real customer contacted.</strong></p><p>${escape(state.swapDraft.description)}</p><p>Both customers must agree. The other customer can decline.</p><p class="micro">${escape(state.swapDraft.priceNote)}</p>`, '<button class="secondary" data-action="close-modal">Keep prompting</button><button class="primary" data-action="send-swap">Send demo request</button>');
}
function answerSwap(id, accept) {
  const index = memory.swaps.findIndex(s => s.id === id);
  const request = respondSwap(memory.swaps[index], state.demoCustomer, accept);
  if (accept) {
    const a = memory.reservations.find(b => b.id === request.bookingId), b = memory.reservations.find(b => b.id === request.otherBookingId);
    if (!a?.demo || !b?.demo) throw new Error('Only simulated reservations can be swapped here.');
    if (!swapCandidate(a, state.trip, [b])) throw new Error('The plans changed after this proposal. Start a fresh swap request.');
    [a.offer, b.offer] = [b.offer, a.offer]; [a.price, b.price] = [b.price, a.price];
    a.trip = { ...a.trip, ...cleanFacts(request.needs), pickup: a.trip.pickup, pickupDate: a.trip.pickupDate, returnDate: a.trip.returnDate };
    request.description = 'Both demo customers agreed. The simulated cars and illustrative totals have been exchanged.';
  }
  memory.swaps[index] = request; persist(); renderHub(); render();
}

let recorder, speech, recordStream, recordTimer, voiceTimer;
function renderRecordingTarget() { if (state.recordingTarget === 'intent') render(); else renderHub(); }
function updateVoiceTime() {
  const label = document.querySelector('[data-voice-time]');
  if (!label || !state.recordStartedAt) return;
  const seconds = Math.floor((Date.now() - state.recordStartedAt) / 1000);
  label.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
async function recordVoice(target = 'hub') {
  if (state.recording) { recorder.stop(); speech?.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Recording needs HTTPS or localhost and a supported browser. You can still type your message.');
  recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const chunks = [];
  try { recorder = new MediaRecorder(recordStream); } catch (e) { recordStream.getTracks().forEach(t => t.stop()); throw e; }
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    clearTimeout(recordTimer); clearInterval(voiceTimer); recordStream.getTracks().forEach(t => t.stop()); speech?.stop();
    state.attachment = { kind: 'voice', blob: new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }), name: 'Voice note' };
    state.attachmentTarget = target; state.recording = false; renderRecordingTarget();
    const text = target === 'intent' ? state.text : state.compose;
    if (!text.trim()) toast('Voice note saved. Add a short trip description if your browser did not produce a transcript.');
  };
  recorder.onerror = () => { recordStream.getTracks().forEach(t => t.stop()); clearTimeout(recordTimer); clearInterval(voiceTimer); state.recording = false; speech?.stop(); renderRecordingTarget(); toast('Recording failed. Please try again or type.'); };
  recorder.start(); state.recording = true; state.recordingTarget = target; state.recordStartedAt = Date.now(); renderRecordingTarget(); voiceTimer = setInterval(updateVoiceTime, 250);
  recordTimer = setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, 60000);
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Speech) {
    speech = new Speech(); speech.lang = 'en-US'; speech.continuous = true; speech.interimResults = false;
    speech.onresult = e => {
      let text = ''; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += `${e.results[i][0].transcript} `;
      const key = target === 'intent' ? 'text' : 'compose';
      state[key] = `${state[key]} ${text}`.trim();
      const input = $(target === 'intent' ? '#intent' : '#message'); if (input) input.value = state[key];
    };
    speech.onerror = () => {}; try { speech.start(); } catch { /* Recorded audio still works without speech recognition. */ }
  }
}

const actions = {
  home: () => { state.checkingReservation = null; state.requoteNote = ''; show('home'); },
  account: openAccount,
  'open-settings': openSettings,
  'sign-out': () => { signOut(); window.location.reload(); },
  'open-hub': () => openHub(), 'open-bookings': () => openHub('bookings'), 'close-hub': closeHub,
  'view-confirmed-trip': () => { $('#modal').close(); openHub('bookings'); },
  'close-modal': () => $('#modal').close(),
  'prev-car': () => switchCar(state.index - 1), 'next-car': () => switchCar(state.index + 1),
  'trip-step-back': () => { state.requiredTripStep = Math.max(0, state.requiredTripStep - 1); show('home'); },
  'edit-document-trip': () => { state.requiredTripFields = ['pickup', 'return', 'pickupDate', 'returnDate']; state.requiredTripStep = 0; show('home'); },
  'retry-trip': () => busy('Retrying your car search', search),
  'toggle-details': () => { state.detail = state.detail ? '' : 'trip'; render(); },
  'age-info': () => openAgeForm(),
  choose: chooseCar,
  'load-options': () => busy('Loading mileage, protection and extras', async () => { await prepareOptions(); render(); }),
  'back-cars': () => { state.detail = ''; show('cars'); },
  'driver-back': () => { Object.assign(state.driver, Object.fromEntries(new FormData($('#driver-form')))); state.driverPage = 0; render(); },
  'edit-booking-driver': () => { state.editingDriver = true; state.usingAccountDriver = false; state.driverPage = 0; const age = accountDriverAge(state.trip.pickupDate); if (age) updateTrip({ driverAge: age }); state.summary = null; render(); },
  'demo-driver': () => {
    const y = Number(state.trip.pickupDate.slice(0, 4)) - quoteAge();
    Object.assign(state.driver, { first_name: 'Alex', last_name: 'Demo', email: 'alex.demo@example.com', phone_number: '+4915112345678', date_of_birth: `${y}-01-01`, street: 'Teststrasse 1', city: 'Munich', zip_code: '80331', country_code: 'DE' }); render();
  },
  'review-next': () => { state.reviewPage = Math.min((state.reviewPage || 0) + 1, Math.max(1, Math.ceil(state.summary.terms.length / 2))); render(); },
  'review-prev': () => { state.reviewPage = Math.max(0, (state.reviewPage || 0) - 1); render(); },
  breakdown: () => modal('Every part of your rental.', `<p>${escape(state.summary.driver?.first_name)} ${escape(state.summary.driver?.last_name)} · ${escape(state.summary.driver?.email)}</p><div class="breakdown">${(state.summary.price_breakdown || []).map(g => (g.lines || []).map(l => `<p><span>${escape(l.description)}</span><strong>${escape(l.amount)} ${escape(l.currency)}</strong></p>`).join('')).join('')}</div>`),
  record: () => recordVoice('hub'),
  'record-intent': () => recordVoice('intent'),
  upload: () => $('#attachment-input').click(),
  'upload-intent': () => $('#intent-attachment-input').click(),
  'remove-attachment': () => { const target = state.attachmentTarget; state.attachment = null; target === 'intent' ? render() : renderHub(); },
  'clear-age': () => {
    memory.events = memory.events.filter(e => e.kind !== 'age').map(e => {
      const facts = { ...e.facts }; delete facts.driverAge; return { ...e, facts };
    });
    updateTrip({ driverAge: '' }); state.offers = []; state.availability = null; state.summary = null;
    persist(); show('home'); renderHub();
  },
  'forget-all': () => modal('Forget this device’s story?', '<p>This deletes your local messages, attachments, preferences and saved reservation references. Existing SIXT reservations are not cancelled.</p>', '<button class="secondary" data-action="close-modal">Keep my story</button><button class="primary" data-action="confirm-forget">Forget everything</button>'),
  'confirm-forget': async () => {
    memory.events = []; memory.reservations = []; memory.swaps = []; persist();
    transientMedia.clear(); await mediaStore('clear', storageScope).catch(() => {});
    state.attachment = null; state.editId = null; state.compose = ''; state.text = ''; state.confirmation = null; state.proposals = {}; state.historyPage = 0; state.memoryPage = 0; state.bookingPage = 0;
    state.driver = {}; state.options = null; state.summary = null; resetTrip();
    $('#modal').close(); closeHub(); show('home'); toast('Your story and saved media have been removed from this device.');
  },
  'seed-demo': seedDemo,
  'switch-customer': () => { state.demoCustomer = state.demoCustomer === 'you' ? 'customer-2' : 'you'; state.bookingPage = 0; renderHub(); },
  'send-swap': () => { memory.swaps.push(state.swapDraft); state.swapDraft = null; persist(); $('#modal').close(); renderHub(); render(); toast('Demo request sent. Open Customer 2 to accept or decline.'); },
  'swap-fallback': () => proposeSwap(state.checkingReservation),
};

document.addEventListener('click', async event => {
  if (Date.now() < (state.suppressAddonClickUntil || 0)) {
    event.preventDefault(); return;
  }
  const addonRow = event.target.closest('.addon-list-item');
  if (addonRow && !event.target.closest('button') && !state.busy) {
    const code = addonRow.dataset.addonDrag;
    setStageAddon(code, !state.addonCodes.includes(code));
    return;
  }
  const button = event.target.closest('button'); if (!button || button.disabled || state.busy) return;
  const d = button.dataset;
  try {
    if (state.detailsDirty && (d.detail || ['toggle-details', 'choose'].includes(d.action))) {
      const form = $('#trip-form') || $('#needs-form');
      if (form) { form.requestSubmit(); return; }
    }
    if (d.action && actions[d.action]) await actions[d.action]();
    else if (d.ageAnswer) {
      event.preventDefault();
      await submitAgeConfirmation(d.ageAnswer, Number(d.ageThreshold));
    }
    else if (d.adminUser && state.user?.username === 'admin') openAdminPanel(d.adminUser);
    else if (d.addonAdd) setStageAddon(d.addonAdd, true);
    else if (d.addonRemove) setStageAddon(d.addonRemove, false);
    else if (d.preset) { state.text = d.preset; render(); $('#intent').focus(); }
    else if (d.car !== undefined) switchCar(Number(d.car));
    else if (d.detail) { captureOptions(); state.detail = d.detail; render(); }
    else if (d.hub) { if (state.recording) { toast('Stop recording before switching tabs.'); return; } state.drawer = d.hub; renderHub(); }
    else if (d.checkout) { if ($('#driver-form')) Object.assign(state.driver, Object.fromEntries(new FormData($('#driver-form')))); state.checkoutTab = d.checkout; render(); }
    else if (d.branch !== undefined) await busy('Checking the pickup branch', () => selectBranch(Number(d.branch)));
    else if (d.edit) await editMessage(d.edit);
    else if (d.delete) {
      const e = memory.events.find(e => e.id === d.delete);
      memory.events = memory.events.filter(e => e.id !== d.delete);
      if (e?.mediaId) { await mediaStore('delete', storageScope, e.mediaId).catch(() => {}); transientMedia.delete(e.mediaId); }
      persist(); state.historyPage = 0; renderHub(); state.offers = []; show('home');
    } else if (d.forget) {
      memory.events = memory.events.map(e => { const facts = { ...e.facts }; delete facts[d.forget]; return { ...e, facts }; });
      persist(); state.memoryPage = 0; renderHub(); state.offers = []; show('home');
    } else if (d.page) {
      captureOptions();
      const key = { history: 'historyPage', memory: 'memoryPage', bookings: 'bookingPage', branches: 'branchPage', extras: 'extrasPage' }[d.page];
      if (key) state[key] += Number(d.delta);
      if (['branches', 'extras'].includes(d.page)) render(); else renderHub();
    } else if (d.checkBooking) await checkBooking(d.checkBooking);
    else if (d.suggest || d.bookingSuggest) {
      const key = d.suggest || d.key;
      addEvent({ kind: 'suggestion', text: key === 'childSeat' ? 'Add a child seat.' : key === 'crossBorder' ? 'I want to drive across a border.' : 'I want to share the driving.', facts: { [key]: true } });
      updateTrip({ [key]: true }); openHub('bookings'); toast('Preference saved. Review availability and the new total before any booking change.');
    } else if (d.approveProposal) {
      const b = memory.reservations.find(b => b.id === d.approveProposal);
      b.savedProposal = state.proposals[b.id]; delete state.proposals[b.id]; persist(); renderHub();
      toast('Proposal saved. SIXT support must apply the change; your reservation has not been modified.');
    } else if (d.demoSwap) proposeSwap(d.demoSwap);
    else if (d.swapResponse) answerSwap(d.swapResponse, d.accept === 'true');
  } catch (e) { toast(e.message); }
});

document.addEventListener('dragstart', event => {
  const item = event.target.closest('[data-addon-drag]');
  if (!item || !addonByCode.has(item.dataset.addonDrag)) return;
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData('text/plain', item.dataset.addonDrag);
});
document.addEventListener('dragover', event => {
  const target = event.target.closest('.addon-drop-target');
  if (!target) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  target.classList.add('is-drop-target');
});
document.addEventListener('dragleave', event => {
  const target = event.target.closest('.addon-drop-target');
  if (target && !target.contains(event.relatedTarget)) target.classList.remove('is-drop-target');
});
document.addEventListener('drop', event => {
  const target = event.target.closest('.addon-drop-target');
  if (!target) return;
  event.preventDefault();
  target.classList.remove('is-drop-target');
  setStageAddon(event.dataTransfer.getData('text/plain'), true);
});
document.addEventListener('dragend', () => document.querySelector('.addon-drop-target')?.classList.remove('is-drop-target'));

// Mobile browsers do not reliably dispatch HTML drag events. A touch drag
// starts from the icon immediately, or from the rest of a row after a hold.
let addonTouch = null;
function addonTouchPoint(touches, identifier) {
  return [...touches].find(touch => touch.identifier === identifier);
}
function updateAddonTouch(touch) {
  if (!addonTouch?.ghost) return;
  addonTouch.x = touch.clientX; addonTouch.y = touch.clientY;
  addonTouch.moved ||= Math.hypot(touch.clientX - addonTouch.startX, touch.clientY - addonTouch.startY) > 8;
  addonTouch.ghost.style.transform = `translate3d(${touch.clientX + 12}px, ${touch.clientY - 54}px, 0)`;
  const stage = document.querySelector('.stage-with-addons');
  if (stage) {
    const bounds = stage.getBoundingClientRect();
    if (touch.clientY < bounds.top + 90) stage.scrollTop -= 20;
    else if (touch.clientY > bounds.bottom - 70) stage.scrollTop += 20;
  }
  const target = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('.addon-drop-target');
  document.querySelector('.addon-drop-target')?.classList.toggle('is-drop-target', Boolean(target));
}
function startAddonTouch() {
  if (!addonTouch || addonTouch.ghost) return;
  const addon = addonByCode.get(addonTouch.code);
  if (!addon) return;
  const ghost = document.createElement('div');
  ghost.className = 'addon-touch-ghost';
  ghost.innerHTML = `<span aria-hidden="true">${addon.icon}</span>${escape(addon.name)}`;
  document.body.append(ghost);
  addonTouch.ghost = ghost;
  document.body.classList.add('addon-touch-dragging');
  updateAddonTouch({ clientX: addonTouch.x, clientY: addonTouch.y });
}
function endAddonTouch(touch, cancelled = false) {
  if (!addonTouch) return;
  clearTimeout(addonTouch.timer);
  const active = Boolean(addonTouch.ghost);
  if (active && touch) updateAddonTouch(touch);
  const target = active && !cancelled && addonTouch.moved
    ? document.elementFromPoint(addonTouch.x, addonTouch.y)?.closest('.addon-drop-target') : null;
  const code = addonTouch.code;
  addonTouch.ghost?.remove();
  document.body.classList.remove('addon-touch-dragging');
  document.querySelector('.addon-drop-target')?.classList.remove('is-drop-target');
  if (active && addonTouch.moved) state.suppressAddonClickUntil = Date.now() + 450;
  addonTouch = null;
  if (target) setStageAddon(code, true);
}
document.addEventListener('touchstart', event => {
  if (event.touches.length !== 1 || state.busy) return;
  const row = event.target.closest('.addon-list-item');
  if (!row || event.target.closest('button')) return;
  const code = row.dataset.addonDrag;
  if (!addonByCode.has(code) || state.addonCodes.includes(code)) return;
  const touch = event.touches[0];
  addonTouch = { code, identifier: touch.identifier, startX: touch.clientX, startY: touch.clientY, x: touch.clientX, y: touch.clientY, moved: false, ghost: null, timer: null };
  if (event.target.closest('.addon-list-icon')) startAddonTouch();
  else addonTouch.timer = setTimeout(startAddonTouch, 220);
}, { passive: true });
document.addEventListener('touchmove', event => {
  if (!addonTouch) return;
  const touch = addonTouchPoint(event.touches, addonTouch.identifier);
  if (!touch) return;
  if (!addonTouch.ghost) {
    if (Math.hypot(touch.clientX - addonTouch.startX, touch.clientY - addonTouch.startY) > 8) {
      clearTimeout(addonTouch.timer); addonTouch = null;
    }
    return;
  }
  event.preventDefault();
  updateAddonTouch(touch);
}, { passive: false });
document.addEventListener('touchend', event => {
  const touch = addonTouch && addonTouchPoint(event.changedTouches, addonTouch.identifier);
  if (touch) endAddonTouch(touch);
});
document.addEventListener('touchcancel', () => endAddonTouch(null, true));

document.addEventListener('submit', async event => {
  const form = event.target; event.preventDefault();
  if (state.busy) return;
  const data = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'sign-in-form') {
      await signIn(data.username, data.password, data.gender);
      window.location.reload();
    }
    else if (form.id === 'driver-profile-form') {
      const age = ageOn(data.date_of_birth, date(new Date()));
      if (age < 18 || age > 99) throw new Error('Enter a driver birth date giving an age between 18 and 99.');
      saveDriverProfile(state.user?.username, data);
      state.usingAccountDriver = true;
      state.offers = []; state.availability = null; state.options = null; state.summary = null;
      $('#modal').close(); show('home');
      toast('Driver details saved. Future rentals will use them automatically.');
    }
    else if (form.id === 'intent-form') {
      const unchangedPrompt = data.intent.trim() === state.lastSubmittedPrompt;
      await busy('Finding your three ways to go', () => state.searchRetryable && unchangedPrompt && !missingTripFields(state.trip).length
        ? search() : processMessage(data.intent, state.attachmentTarget === 'intent' ? state.attachment : null, null, true));
    }
    else if (form.id === 'message-form') await busy('Updating your trip', () => processMessage(data.message, state.attachment, state.editId));
    else if (form.id === 'required-trip-form') {
      const facts = cleanFacts(data);
      updateTrip(facts);
      if (state.documentSummary) state.documentSummary.facts = { ...state.documentSummary.facts, ...facts };
      if (state.requiredTripStep + 1 < state.requiredTripFields.length) {
        state.requiredTripStep += 1; show('home'); return;
      }
      if (state.trip.returnDate <= state.trip.pickupDate) throw new Error('Choose a last rental day after the first rental day.');
      addEvent({ kind: 'manual', facts: cleanFacts(state.trip) }); state.requiredTripFields = []; state.requiredTripStep = 0; state.requoteNote = ''; state.searchRetryable = true;
      await busy('Finding your three ways to go', search);
    } else if (form.id === 'trip-form' || form.id === 'needs-form') {
      const facts = cleanFacts(form.id === 'needs-form' ? { ...data, automatic: data.transmission === 'automatic', manual: data.transmission === 'manual' } : data);
      addEvent({ kind: 'manual', facts }); updateTrip(facts); state.requoteNote = ''; await busy('Updating your matches', search);
    } else if (form.id === 'options-form') await busy('Applying your rental options', applyOptions);
    else if (form.id === 'age-confirm-form') await submitAgeConfirmation(data.answer, Number(data.threshold));
    else if (form.id === 'quote-age-form') await submitAge(data.driverAge);
    else if (form.id === 'driver-form') await submitDriver(form);
    else if (form.id === 'confirm-form') await confirmReservation();
  } catch (e) { toast(e.message); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'intent') state.text = e.target.value;
  if (e.target.id === 'message') state.compose = e.target.value;
  if (e.target.closest('#trip-form, #needs-form')) state.detailsDirty = true;
  if (e.target.closest('#driver-form')) {
    state.driver[e.target.name] = e.target.value;
    state.summary = null;
    const tab = document.querySelector('[data-checkout="review"]'); if (tab) tab.disabled = true;
  }
});
document.addEventListener('change', async event => {
  const el = event.target;
  try {
    if (el.id === 'attachment-input' || el.id === 'intent-attachment-input') {
      const file = el.files[0]; if (!file) return;
      const mime = /\.pdf$/i.test(file.name) && (!file.type || file.type === 'application/octet-stream') ? 'application/pdf' : file.type;
      if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain'].includes(mime) || file.size > 3 * 1024 * 1024) throw new Error('Choose a PNG, JPG, WebP, PDF or text file under 3 MB.');
      const target = el.id === 'intent-attachment-input' ? 'intent' : 'hub';
      state.attachment = { kind: mime.startsWith('image/') ? 'image' : 'document', blob: file, name: file.name, mime };
      state.attachmentTarget = target;
      if (file.type === 'text/plain') {
        const content = (await file.text()).slice(0, 2000);
        if (target === 'intent') state.text = content; else state.compose = content;
      }
      target === 'intent' ? render() : renderHub();
    } else if (el.id === 'remember') {
      memory.remember = el.checked;
      if (!memory.remember) {
        for (const entry of memory.events.filter(e => e.mediaId)) { const blob = await getMedia(entry.mediaId).catch(() => null); if (blob) transientMedia.set(entry.mediaId, blob); }
        await mediaStore('clear', storageScope).catch(() => {});
      } else for (const [id, blob] of transientMedia) await mediaStore('put', storageScope, id, blob).catch(() => {});
      persist(); toast(memory.remember ? 'This story will be remembered on this device.' : 'Saved storage cleared. This story is now for this visit only.');
    } else if (el.closest('#confirm-form') && el.id !== 'explicit-confirm') {
      if (el.name === 'sms') {
        const ids = state.summary.terms.filter(t => ['text_message_v2', 'no_text_message'].includes(t.type)).map(t => t.consent_id);
        state.consent = state.consent.filter(id => !ids.includes(id));
      }
      state.consent = state.consent.filter(id => id !== el.value);
      if (el.checked) state.consent.push(el.value);
    } else if (el.closest('#options-form')) {
      state.optionsDirty = true;
      captureOptions(); const p = state.options.packages.find(p => String(p.id) === String(state.options.packageId));
      $('#deductible').textContent = p?.deductible_text || 'See final rental terms';
    }
  } catch (e) { toast(e.message); }
});
$('#hub').addEventListener('cancel', event => { if (state.recording) { event.preventDefault(); toast('Stop recording first.'); } });
$('#hub').addEventListener('close', () => { state.drawer = ''; clearURLs(); });
window.addEventListener('pagehide', () => { recordStream?.getTracks().forEach(t => t.stop()); speech?.stop(); clearTimeout(recordTimer); });
fetch('/api/health').then(r => r.json()).then(d => { state.ai = d.ai; }).catch(() => toast('Cannot reach the app server. Please refresh.'));
render();
if (initialUser && initialUser.username !== 'admin' && !accountDriver()) openSettings();
