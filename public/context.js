// Shared, deterministic memory. Events contain evidence, never guesses about identity or wealth.
export const FACT_KEYS = ['pickup', 'return', 'destination', 'pickupDate', 'returnDate', 'pickupTime', 'returnTime', 'driverAge', 'passengers', 'bags', 'automatic', 'manual', 'electric', 'vehicleCategory', 'vehicleMake', 'childSeat', 'seatType', 'additionalDriver', 'crossBorder', 'snowChains', 'winterTires', 'mileage', 'protection', 'extraRequests'];
// Rental route, dates, capacity and age belong to one active rental only. These
// are the explicit preferences that may carry into a later rental.
export const PREFERENCE_FACT_KEYS = ['automatic', 'manual', 'electric', 'vehicleCategory', 'vehicleMake', 'childSeat', 'seatType', 'additionalDriver', 'crossBorder', 'snowChains', 'winterTires', 'mileage', 'protection', 'extraRequests'];
const MAKE_LABELS = ['BMW', 'Audi', 'Volkswagen', 'VW', 'Mercedes-Benz', 'Mercedes', 'Peugeot', 'Skoda', 'Škoda', 'Citroën', 'Citroen', 'Renault', 'Fiat', 'Opel', 'Ford', 'Hyundai', 'Kia', 'Toyota', 'Nissan', 'Mazda', 'Volvo', 'Tesla', 'Porsche', 'Cupra', 'Land Rover', 'Range Rover', 'Jaguar', 'Jeep', 'MG', 'Dacia', 'Honda', 'Suzuki'];
const makeToken = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const MAKE_ALIASES = { vw: 'volkswagen', mercedes: 'mercedes benz', 'range rover': 'land rover' };
const makeKey = value => {
  const token = makeToken(value);
  return Object.hasOwn(MAKE_ALIASES, token) ? MAKE_ALIASES[token] : token;
};
const makePattern = MAKE_LABELS.slice().sort((a, b) => b.length - a.length)
  .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const opinionCue = /\b(?:don['’]?t|do not|never)\s+(?:really\s+)?(?:like|love|prefer|show(?:\s+me)?|suggest|recommend|offer)|\b(?:hate|dislike|avoid)\b|\b(?:like|love|prefer|favour|favor)\b/gi;
const negativeCue = /^(?:don['’]?t|do not|never|hate|dislike|avoid)/i;
const modelWords = new Set(['panda', 'golf', 'polo', 'corsa', 'clio', 'captur', 'yaris', 'corolla', 'focus', 'fiesta', 'cooper', 'civic', 'mustang']);

// Only explicit opinions about a named make or model become durable rules.
export function parseVehicleOpinions(text = '') {
  const opinions = [];
  const mentions = new RegExp(`(?<![\\p{L}\\p{N}])(?:${makePattern})(?![\\p{L}\\p{N}])`, 'giu');
  for (const match of String(text).matchAll(mentions)) {
    const before = text.slice(Math.max(0, match.index - 100), match.index).split(/[.!?;\n]/).at(-1);
    const cues = [...before.matchAll(opinionCue)].filter(cue =>
      !(cue[0].toLowerCase() === 'like' && /\b(?:brand|car|model|vehicle|one)\s+$/i.test(before.slice(0, cue.index))));
    const cue = cues.at(-1);
    if (!cue || before.length - cue.index - cue[0].length > 36) continue;
    const between = before.slice(cue.index + cue[0].length);
    if (new RegExp(`(?<![\\p{L}\\p{N}])(?:${makePattern})(?![\\p{L}\\p{N}])`, 'iu').test(between)) continue;
    const brand = MAKE_LABELS.find(name => makeKey(name) === makeKey(match[0])) || match[0];
    const next = text.slice(match.index + match[0].length).match(/^\s+([\p{L}\p{N}-]+)(?:\s+(\d+[\p{L}\p{N}-]*))?/u);
    const token = next?.[1] || '';
    const model = /\d/u.test(token) || /^[A-Z][a-z]/u.test(token) || modelWords.has(token.toLowerCase())
      ? token.toLowerCase() === 'model' && next?.[2] ? `Model ${next[2]}` : token : '';
    const target = `${brand}${model ? ` ${model}` : ''}`;
    opinions.push({ target, liked: !negativeCue.test(cue[0]) });
  }
  return opinions;
}

export function vehicleMatchesTarget(offer, target) {
  return offerMatchesMake(offer, target);
}
export function offerMatchesMake(offer, make) {
  if (!make) return true;
  const key = makeKey(make);
  const title = makeToken(offer.title);
  return Boolean(key && [key, ...Object.keys(MAKE_ALIASES).filter(alias => MAKE_ALIASES[alias] === key)]
    .some(alias => title === alias || title.startsWith(alias + ' ')));
}
export function vehicleFamily(offer) {
  const title = makeToken(offer.title).replace(/\bor similar$/, '').trim();
  const bmw = title.match(/^bmw ((?:ix|[xiz])\d+|[1-8])(?:\d{2})?\b/);
  if (bmw) return 'bmw ' + bmw[1];
  return title.replace(/(?:\s+(?:m sport|sport line|xdrive|quattro|4matic|awd|hybrid))+$/, '') || offer.offer_id;
}
export const VEHICLE_CATEGORIES = {
  suv: ['SUV', 'SMALL_SUV', 'MIDSIZE_SUV', 'SPECIAL_SUV', 'PREMIUM_SUV', 'FULL_SIZE_SUV', 'LUXURY_SUV', 'LARGE_FULL_SIZE_SUV', 'FULL_SIZE_LUXURY_SUV', 'LARGE_LUXURY_SUV'],
  minivan: ['MINI_VAN', 'VAN'],
  estate: ['STATION_WAGON', 'SMALL_ESTATE', 'MIDSIZE_ESTATE', 'FULL_SIZE_ESTATE', 'PREMIUM_ESTATE', 'LUXURY_ESTATE'],
  convertible: ['CONVERTIBLE', 'SPECIAL_CONVERTIBLE', 'SMALL_CONVERTIBLE', 'MIDSIZE_CONVERTIBLE', 'LUXURY_CONVERTIBLE', 'ULTRA_LUXURY_CONVERTIBLE'],
  hatchback: ['HATCHBACK'],
};
export const PROTECTION_NAMES = { none: 'no extra protection', basic: 'basic protection', smart: 'smart protection', 'all-inclusive': 'all inclusive protection' };
export const EXTRA_ALIASES = {
  wifi: /\b(?:wi-?fi|wireless internet|internet access)\b/i,
  gps: /\b(?:gps|sat[ -]?nav|navigation)\b/i,
  'roadside assistance': /\b(?:roadside (?:assistance|help|protection)|roadside)\b/i,
  'ski rack': /\bski (?:rack|carrier)\b/i,
  'pet travel pass': /\b(?:pet travel pass|pet pass)\b/i,
  'priority service': /\b(?:priority service|priority pickup)\b/i,
  'refueling service': /\brefuelling service\b|\brefueling service\b/i,
  'terminal drop-off service': /\bterminal drop[- ]off(?: service)?\b/i,
};
export const extraName = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function matchesNamedExtra(request, label) {
  const alias = EXTRA_ALIASES[request];
  return Object.hasOwn(EXTRA_ALIASES, request) ? alias.test(label) : extraName(request) === extraName(label);
}
// A rental search needs two places and a day range. Times are intentionally
// optional in the product and default to the provider's preview time.
export const TRIP_REQUIREMENTS = ['pickup', 'return', 'pickupDate', 'returnDate'];
export const SAME_STATION = '@pickup';
// A blank return means round trip. An explicitly different, unnamed station still needs a choice.
const DIFFERENT_STATION = '@different';

export function withReturnStation(trip) {
  return trip.pickup && !trip.return ? { ...trip, return: SAME_STATION } : trip;
}

export function missingTripFields(trip = {}) {
  return TRIP_REQUIREMENTS.filter(key => !String(trip[key] || '').trim() || (key === 'return' && trip.return === DIFFERENT_STATION));
}

// The next prompt is limited to details needed to produce a real rental quote.
// Its muted example changes with the remaining gap, rather than interrogating the customer.
export function intakePrompt(trip = {}) {
  const missing = missingTripFields(trip);
  if (!missing.length) return { missing, question: 'Ready for another trip?', example: 'Add anything that helps us find the right car.' };
  const needs = key => missing.includes(key);
  const bothLocations = needs('pickup') && needs('return');
  const allTiming = ['pickupDate', 'returnDate'].every(needs);
  let locationQuestion = '';
  if (bothLocations) locationQuestion = 'Where should we pick up and return the car (if returning elsewhere)';
  else if (needs('pickup')) locationQuestion = 'Where should we pick up the car';
  else if (needs('return')) locationQuestion = 'Where should we return it';
  let timingQuestion = '';
  if (allTiming) timingQuestion = 'when does the rental start and end';
  else if (needs('pickupDate')) timingQuestion = 'which day should the rental start';
  else if (needs('returnDate')) timingQuestion = 'which day should the rental end';
  const question = locationQuestion && timingQuestion ? `${locationQuestion}, and ${timingQuestion}` : locationQuestion || timingQuestion;
  const example = [
    needs('pickup') && 'pick up at [city or airport]',
    needs('return') && 'return to [a different city or airport, if needed]',
    needs('pickupDate') && 'start on YYYY-MM-DD',
    needs('returnDate') && 'end on YYYY-MM-DD',
  ].filter(Boolean).join('; ');
  return { missing, question: `${question}?`, example: example ? `For example: ${example}.` : 'Add anything that helps us find the right car.' };
}
export function cleanFacts(input = {}) {
  const result = {};
  for (const key of FACT_KEYS) {
    const value = input[key];
    if (value === undefined) continue;
    if (key === 'seatType') {
      if (['baby', 'child', 'booster'].includes(value)) result[key] = value;
    } else if (key === 'driverAge') {
      if (value === '') result[key] = '';
      else if ((typeof value === 'number' || (typeof value === 'string' && /^\d{1,3}$/.test(value.trim())))
        && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 999) result[key] = Number(value);
    } else if (['passengers', 'bags'].includes(key)) {
      if (Number.isInteger(Number(value)) && Number(value) >= (key === 'bags' ? 0 : 1) && Number(value) <= 999) result[key] = Number(value);
    } else if (['automatic', 'manual', 'electric', 'childSeat', 'additionalDriver', 'crossBorder', 'snowChains', 'winterTires'].includes(key)) {
      if (typeof value === 'boolean') result[key] = value;
    } else if (key === 'vehicleCategory') {
      if (typeof value === 'string' && (value === '' || Object.hasOwn(VEHICLE_CATEGORIES, value))) result[key] = value;
    } else if (key === 'vehicleMake') {
      if (typeof value === 'string' && /^[\p{L}\p{N} .'-]{0,40}$/u.test(value.trim())) result[key] = value.trim();
    } else if (key === 'mileage') {
      if (['', 'limited', 'unlimited'].includes(value)) result[key] = value;
    } else if (key === 'protection') {
      if (typeof value === 'string' && (value === '' || Object.hasOwn(PROTECTION_NAMES, value))) result[key] = value;
    } else if (key === 'extraRequests') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const entries = Object.entries(value).filter(([name, enabled]) => typeof enabled === 'boolean' && extraName(name).length >= 3 && name.length <= 80).slice(0, 16);
      if (entries.length) result[key] = Object.fromEntries(entries.map(([name, enabled]) => {
        const canonical = Object.keys(EXTRA_ALIASES).find(label => matchesNamedExtra(label, name));
        return [canonical || extraName(name), enabled];
      }));
    } else if (key === 'pickupDate' || key === 'returnDate') {
      if (validDate(value)) result[key] = value;
    } else if (key === 'pickupTime' || key === 'returnTime') {
      if (typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) result[key] = value;
    } else if (typeof value === 'string' && value.length <= 200) {
      const text = value.trim();
      result[key] = key === 'return' && /^(?:the )?same (?:station|place|airport|branch|location)$/i.test(text) ? SAME_STATION : text;
    }
  }
  return result;
}

export function preferenceFacts(input = {}) {
  const facts = cleanFacts(input);
  return Object.fromEntries(Object.entries(facts).filter(([key]) => PREFERENCE_FACT_KEYS.includes(key)));
}

export function memoryFrom(events, today = new Date().toISOString().slice(0, 10)) {
  const facts = {}, evidence = {}, preferences = {};
  let age = { min: 0, max: 99 };
  const addonTrips = new Map(), brandCounts = new Map();
  const vehicleOpinions = new Map();
  // A preference becomes a future default only after the customer validates it
  // on two distinct rentals. One validated rental is useful evidence, but not
  // enough to silently constrain the next search.
  const validatedTrips = new Map();
  for (const event of events) {
    if (event.kind === 'validated-preference') validatedTrips.set(event.tripId || event.id, event);
    if (event.kind === 'choice') {
      Object.assign(preferences, event.preference);
      if (event.preference?.brand) brandCounts.set(event.preference.brand, (brandCounts.get(event.preference.brand) || 0) + 1);
    }
    if (event.kind === 'addon-selection' && event.tripId) addonTrips.set(event.tripId, event);
    if (event.kind === 'age') {
      // Upper bounds expire the next day: the customer's birthday may be tomorrow.
      if (event.yes || event.at?.slice(0, 10) === today) age = confirmAge(age, event.threshold, event.yes);
    }
  }
  for (const event of [...events].sort((a, b) => String(a.opinionAt || a.at).localeCompare(String(b.opinionAt || b.at)))) {
    for (const opinion of event.opinions || []) {
      if (typeof opinion.target !== 'string' || opinion.target.length > 60 || typeof opinion.liked !== 'boolean') continue;
      const target = opinion.target.trim();
      if (!MAKE_LABELS.some(name => makeKey(target) === makeKey(name) || makeKey(target).startsWith(makeKey(name) + ' '))) continue;
      vehicleOpinions.delete(makeKey(target));
      vehicleOpinions.set(makeKey(target), { target, liked: opinion.liked });
    }
  }
  const samples = new Map();
  const addSample = (key, value, event) => {
    const encoded = JSON.stringify(value);
    if (!samples.has(key)) samples.set(key, new Map());
    const values = samples.get(key);
    const sample = values.get(encoded) || { count: 0, value, event };
    sample.count += 1; sample.event = event;
    values.set(encoded, sample);
  };
  for (const event of validatedTrips.values()) {
    for (const [key, value] of Object.entries(preferenceFacts(event.facts))) {
      if (key === 'extraRequests') {
        for (const [name, enabled] of Object.entries(value)) addSample(`extraRequests.${name}`, enabled, event);
      } else addSample(key, value, event);
    }
  }
  for (const [key, values] of samples) {
    const confirmed = [...values.values()].filter(sample => sample.count >= 2).at(-1);
    if (!confirmed) continue;
    if (key.startsWith('extraRequests.')) {
      const name = key.slice('extraRequests.'.length);
      facts.extraRequests = { ...facts.extraRequests, [name]: confirmed.value };
      evidence[`extraRequests.${name}`] = { source: 'validated-preference', at: confirmed.event.at, id: confirmed.event.id };
    } else {
      facts[key] = confirmed.value;
      evidence[key] = { source: 'validated-preference', at: confirmed.event.at, id: confirmed.event.id };
    }
  }
  const recentAddonTrips = [...addonTrips.values()].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 3);
  const prioritizedAddons = recentAddonTrips.length === 3
    ? recentAddonTrips.map(event => new Set(event.selected || [])).reduce((shared, selected) => new Set([...shared].filter(code => selected.has(code))))
    : new Set();
  const totalBrandChoices = [...brandCounts.values()].reduce((sum, count) => sum + count, 0);
  const [leadingBrand, leadingCount = 0] = [...brandCounts.entries()].sort((a, b) => b[1] - a[1])[0] || [];
  const preferredBrand = leadingBrand && leadingCount / totalBrandChoices > 0.7 ? leadingBrand : '';
  return {
    facts, evidence, preferences, age,
    addons: { trips: recentAddonTrips, prioritized: [...prioritizedAddons] },
    brands: { counts: Object.fromEntries(brandCounts), total: totalBrandChoices, preferred: preferredBrand },
    vehicleOpinions: {
      liked: [...vehicleOpinions.values()].filter(opinion => opinion.liked).map(opinion => opinion.target),
      disliked: [...vehicleOpinions.values()].filter(opinion => !opinion.liked).map(opinion => opinion.target),
    },
  };
}

export function confirmAge(bounds, threshold, yes) {
  if (!Number.isInteger(threshold) || threshold < 18 || threshold > 99 || typeof yes !== 'boolean') throw new Error('Invalid age confirmation.');
  const next = yes ? { min: Math.max(bounds.min, threshold), max: bounds.max } : { min: bounds.min, max: Math.min(bounds.max, threshold - 1) };
  if (next.min > next.max) throw new Error('That conflicts with an earlier age answer. Clear the saved age answers to correct them.');
  return next;
}

export function replaceEntry(events, entry) {
  const index = events.findIndex(e => e.id === entry.id);
  if (index < 0) return [...events, entry];
  // Replace in place: edits do not leave old extracted facts or transcripts behind.
  return events.map((e, i) => i === index ? entry : e);
}

export function choiceSignal(offer) {
  const brand = ['BMW', 'Mercedes-Benz', 'Audi', 'Volkswagen', 'MINI', 'Porsche', 'Volvo'].find(name => new RegExp(`^${name.replace('-', '\\-')}\\b`, 'i').test(String(offer.title || '')));
  return {
    category: offer.body_style || offer.group_type || 'Car',
    transmission: offer.transmission_type,
    dailyPrice: Number(offer.price_per_day?.display_amount?.value || 0),
    currency: offer.price_per_day?.display_amount?.currency_code || 'EUR',
    ...(brand ? { brand } : {}),
  };
}

export function threeMatches(offers, preference = {}, make = '') {
  const price = o => Number(o.price_total?.display_amount?.value ?? Infinity);
  const ranked = [...offers].sort((a, b) => price(a) - price(b));
  const families = new Set();
  const unique = ranked.filter(offer => {
    const family = vehicleFamily(offer);
    if (families.has(family)) return false;
    families.add(family);
    return true;
  });
  if (!unique.length) return [];
  if (make) {
    const preferred = threeMatches(unique.filter(o => offerMatchesMake(o, make)), preference);
    if (preferred.length === 3) return preferred;
    const alternatives = unique.filter(o => !offerMatchesMake(o, make));
    const first = preferred[0];
    const close = first?.body_style ? alternatives.filter(o => o.body_style === first.body_style) : [];
    return [...preferred, ...close, ...alternatives.filter(o => !close.includes(o))].slice(0, 3);
  }
  const selected = [unique[0]];
  const score = o => (o.body_style === preference.category ? 4 : 0) + (o.transmission_type === preference.transmission ? 2 : 0) - (preference.dailyPrice ? Math.abs(Number(o.price_per_day?.display_amount?.value || 0) - preference.dailyPrice) / Math.max(1, preference.dailyPrice) : 0);
  const remaining = () => unique.filter(o => !selected.includes(o));
  if (remaining().length) selected.push(remaining().sort((a, b) => score(b) - score(a) || price(a) - price(b))[0]);
  if (remaining().length) selected.push(remaining().sort((a, b) => (b.bags_count - a.bags_count) || price(a) - price(b))[0]);
  return selected;
}

export function mismatches(reservation, facts) {
  const car = reservation.offer, old = reservation.trip, reasons = [];
  if (facts.passengers > car.passengers_count) reasons.push(`You now need ${facts.passengers} seats; this car has ${car.passengers_count}.`);
  if (facts.bags > car.bags_count) reasons.push(`You now have ${facts.bags} bags; this car fits ${car.bags_count}.`);
  if (facts.automatic && car.transmission_type !== 'automatic') reasons.push('You now want an automatic.');
  if (facts.electric && !car.is_electric) reasons.push('You now want an electric car.');
  for (const key of ['childSeat', 'additionalDriver', 'crossBorder', 'snowChains']) if (facts[key] !== undefined && Boolean(facts[key]) !== Boolean(old[key])) reasons.push(`${{ childSeat: 'Child seat', additionalDriver: 'Additional driver', crossBorder: 'Cross-border', snowChains: 'Snow chains' }[key]} preference changed.`);
  return reasons;
}

const weekdays = ['sunday|sonntag', 'monday|montag', 'tuesday|dienstag', 'wednesday|mittwoch', 'thursday|donnerstag', 'friday|freitag', 'saturday|samstag'];
const months = 'january february march april may june july august september october november december'.split(' ');
const weekdayPattern = weekdays.join('|');
const monthPattern = months.join('|');
const dayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
export const rentalDate = day => dayFormatter.format(day);

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function addDays(isoDate, days) {
  const date = new Date(isoDate + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function calendarDate(phrase, today, anchor) {
  const value = phrase.toLowerCase();
  if (/^\d{4}-/.test(value)) return value;
  if (/^(?:today|heute)$/.test(value)) return today;
  if (/^(?:tomorrow|morgen)$/.test(value)) return addDays(today, 1);
  const weekday = weekdays.findIndex(names => names.split('|').includes(value.replace(/^(?:next|nächsten?) /, '')));
  if (weekday >= 0) {
    const first = value.includes(' ') ? today : anchor;
    const days = (weekday - new Date(first + 'T12:00:00Z').getUTCDay() + 7) % 7;
    return addDays(first, days || (value.includes(' ') ? 7 : 0));
  }
  const parts = value.replace(/(\d)(?:st|nd|rd|th)\b/g, '$1').split(/[.\/,\s]+/).filter(Boolean);
  const wordMonth = parts.findIndex(part => months.includes(part));
  const [day, month, year] = wordMonth >= 0
    ? [parts[1 - wordMonth], months.indexOf(parts[wordMonth]) + 1, parts[2]]
    : value.includes('/') && Number(parts[1]) > 12 ? [parts[1], parts[0], parts[2]] : parts;
  // Slash dates with two possible month values need clarification.
  if (wordMonth < 0 && value.includes('/') && Number(day) <= 12 && Number(month) <= 12 && Number(day) !== Number(month)) return '';
  const prefix = String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  const yyyy = Number(year) || Number(anchor.slice(0, 4));
  const full = String(yyyy) + '-' + prefix;
  return year || full >= anchor ? full : String(yyyy + 1) + '-' + prefix;
}

const stationName = "([\\p{L}\\p{N}][\\p{L}\\p{N} .’'()-]{1,100}?)";
const stationEnd = '(?=\\s*(?:[,;.!?]|$|\\d{1,4}[-./:]\\d|\\b(?:' + weekdayPattern +
  '|next|tomorrow|today|morgen|heute|on|at|by|and|then|return|drop|from|until|through)\\b))';

function extractLocations(text, facts) {
  const route = text.match(new RegExp('(?:^\\s*from|\\b(?:rent(?:al|ing)?|car)\\b[^.!?;]{0,45}\\bfrom)\\s+' + stationName + '\\s+to\\s+' + stationName + stationEnd, 'iu'));
  const pickup = text.match(new RegExp('\\b(?:pick(?:ing)?[ -]?up|leaving|departing)(?: (?:it|a car|the car))?\\s+(?:at|from|in)\\s+' + stationName + stationEnd, 'iu'))
    || text.match(new RegExp('\\brent(?:ing)?\\s+(?:an?\\s+)?(?:[\\w-]+\\s+){0,3}(?:from|at|in)\\s+' + stationName + stationEnd, 'iu'));
  const dropoff = text.match(new RegExp('\\b(?:return(?:ing)?|drop(?: it| the car)?[ -]?off|(?:bring it )?back)(?: (?:it|the car))?\\s+(?:to|at|in)\\s+' + stationName + stationEnd, 'iu'));
  if (route) { facts.pickup = route[1]; facts.return = route[2]; }
  else if (pickup) facts.pickup = pickup[1];
  if (dropoff && !/\b(?:days?|hours?|weeks?)$/i.test(dropoff[1]) && !/^\d|^(?:today|tomorrow|next)\b/i.test(dropoff[1])) facts.return = dropoff[1];
  if (/^\s*(?:return|drop off)?\s*(?:to )?(?:the )?same (?:station|place|airport|branch|location)[.!]?\s*$/i.test(text)
      || /\b(?:return(?: it| the car)? (?:to |at )?|back (?:to |at )?)(?:the )?same (?:station|place|airport|branch|location)\b/i.test(text)) facts.return = SAME_STATION;
  if (/\b(?:return(?: it| the car)?|drop it off) (?:somewhere else|elsewhere|(?:at|in|to) (?:a )?different (?:station|branch|location|city|airport))\b/i.test(text)) facts.return = DIFFERENT_STATION;
  const destination = !route && text.match(/\b(?:to|in)\s+(Switzerland|Austria|Zurich|Zürich|Berlin|Munich)\b/i);
  if (destination && !facts.return?.startsWith(destination[1]) && !facts.pickup?.startsWith(destination[1])) facts.destination = destination[1];
}

function extractSchedule(text, now, facts) {
  const today = rentalDate(now);
  const datePattern = new RegExp('\\b(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[./]\\d{1,2}(?:[./]\\d{4})?(?![./]\\d)|today|tomorrow|heute|morgen|(?:next |nächsten? )?(?:' + weekdayPattern +
    ')|(?:' + monthPattern + ') \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{1,2}(?:st|nd|rd|th)? (?:' + monthPattern + ')(?: \\d{4})?)\\b', 'gi');
  const timePattern = /\b(?:(?:[01]?\d|2[0-3]):[0-5]\d(?:\s*[ap]m)?|(?:1[0-2]|[1-9])\s*[ap]m|(?:[01]?\d|2[0-3])\s+Uhr)\b/gi;
  for (const [suffix, matches] of [['Date', text.matchAll(datePattern)], ['Time', text.matchAll(timePattern)]]) {
    let end = 0;
    for (const match of matches) {
      const prefix = text.slice(end, match.index);
      const role = /\b(?:return|drop(?: it| the car)?[ -]?off|bring it back|back|until|through|end|bis)\b/i.test(prefix) || facts['pickup' + suffix] ? 'return' : 'pickup';
      if (suffix === 'Date') {
        const result = calendarDate(match[0], today, role === 'return' ? facts.pickupDate || today : today);
        if (validDate(result)) facts[role + suffix] = result;
      } else {
        const [, hour, minute = '00', part] = match[0].match(/(\d{1,2})(?::(\d{2}))?\s*([ap]m)?/i);
        const value = part ? Number(hour) % 12 + (part.toLowerCase() === 'pm' ? 12 : 0) : Number(hour);
        facts[role + suffix] = String(value).padStart(2, '0') + ':' + minute;
      }
      end = match.index + match[0].length;
    }
  }
}

// Deliberately limited offline extraction. Never claims to understand arbitrary prose.
export function extractLocal(text, today = new Date()) {
  text = text.replace(/’/g, "'");
  const facts = {}, count = '(\\d+|one|two|three|four|five|six|seven|eight|nine)';
  const age = text.match(/\b(?:(?:the )?driver(?:'s)? age\s*(?:is|:|=)?\s*|driver is (?:aged )?|i am |i'm |i will be |i'll be )(\d{1,3})(?![\d:+/-]|\.\d|\s+(?:of us|people|passengers|seats|bags|days|hours)\b)/i)
    || text.match(/^\s*(\d{1,3})\s+years?\s+old[.!]?\s*$|\b(\d{1,3})-year-old (?:driver|renter)\b/i);
  if (age && !/\b(?:at least|over|under)\s*$/i.test(text.slice(0, age.index))) facts.driverAge = Number(age[1] || age[2]);
  const numbers = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  const readCount = value => Number(numbers[value.toLowerCase()] || value);
  for (const [key, unit] of [['passengers', '(?:people|persons?|passengers?|friends?|seats?|seaters?)'], ['bags', '(?:(?:large|big|small|checked|carry-on) )?(?:bags?|suitcases?)']]) {
    const match = [...text.matchAll(new RegExp('\\b' + count + '(?:\\s+|-)' + unit + '\\b', 'gi'))].at(-1);
    if (!match) continue;
    const prefix = text.slice(0, match.index);
    const moreThan = /\b(?:more than|over)\s*$/i.test(prefix);
    const plusDriver = key === 'passengers' && /friends?$/i.test(match[0]) && /\b(?:me and|with)\s*$/i.test(prefix);
    facts[key] = readCount(match[1]) + Number(moreThan || plusDriver);
  }
  const room = text.match(new RegExp('\\b(?:room|space|seats) for\\s+' + count + '\\b', 'i'));
  if (room && facts.passengers === undefined) facts.passengers = readCount(room[1]);
  const group = text.match(new RegExp("\\b(?:we(?: are|'re)|(?:party|group|family) of)\\s+" + count + '\\b', 'i'));
  if (group && facts.passengers === undefined) facts.passengers = readCount(group[1]);
  const negated = prefix => /\b(?:no|without|not|remove|skip|turn off|disable|deactivate|don't (?:need|want)|won't need)\s+(?:(?:an?|the|any)\s+)?$/i.test(prefix);
  for (const [key, pattern] of [
    ['electric', 'electric'],
    // A family context is enough to include the right seat. Customers should
    // not have to know the product name before we add it to the car choices.
    ['childSeat', '(?:baby|infant|toddler|child(?:ren)?|kid(?:s)?|booster)(?: seats?)?'],
    ['additionalDriver', '(?:additional|second|extra) driver'],
    ['crossBorder', 'cross[- ]border(?: driving)?'],
    // Snowy or icy plans imply chains just as explicitly as naming the add-on.
    ['snowChains', '(?:snow chains|snow(?:ing|y)?|icy|ice)'],
    ['winterTires', 'winter (?:tires|tyres|wheels)'],
  ]) {
    const match = [...text.matchAll(new RegExp('\\b(?:' + pattern + ')\\b', 'gi'))].at(-1);
    if (!match) continue;
    facts[key] = !negated(text.slice(0, match.index));
    if (key === 'childSeat' && facts[key]) {
      facts.seatType = /baby|infant|toddler/i.test(match[0]) ? 'baby' : /booster/i.test(match[0]) ? 'booster' : 'child';
    }
  }
  const transmission = [...text.matchAll(/\b(automatic|manual)\b/gi)].at(-1);
  if (transmission) {
    const type = transmission[1].toLowerCase();
    facts[type] = !negated(text.slice(0, transmission.index));
    if (facts[type] && type === 'manual') facts.automatic = false;
  } else if (/\bany transmission\b/i.test(text)) { facts.automatic = false; facts.manual = false; }
  const category = [...text.matchAll(/\b(suv|minivan|people carrier|estate|station wagon|convertible|hatchback)\b/gi)].at(-1);
  if (category) {
    const word = category[1].toLowerCase();
    facts.vehicleCategory = negated(text.slice(0, category.index)) ? '' : ({ 'station wagon': 'estate', 'people carrier': 'minivan' }[word] || word);
  } else if (/\b(?:any car type|any category)\b/i.test(text)) facts.vehicleCategory = '';
  const make = [...text.matchAll(new RegExp('(?<![\\p{L}\\p{N}])(?:' + MAKE_LABELS.join('|') + '|MINI(?![ -]?van))(?![\\p{L}\\p{N}])', 'giu'))].at(-1);
  const lastOpinion = parseVehicleOpinions(text).at(-1);
  if (/\b(?:any (?:make|brand)|no (?:make|brand) preference|(?:other|different) (?:makes|brands))\b/i.test(text)) facts.vehicleMake = '';
  else if (make && !(lastOpinion && !lastOpinion.liked && makeKey(lastOpinion.target).startsWith(makeKey(make[0])))
    && !negated(text.slice(0, make.index)) && !/\b(?:at|near|from|outside)\s*$/i.test(text.slice(0, make.index))) {
    facts.vehicleMake = MAKE_LABELS.find(label => label.toLowerCase() === make[0].toLowerCase()) || 'MINI';
  }
  const mileage = text.match(/\b(unlimited|limited|included) (?:mileage|kilomet(?:er|re)s|miles|km)\b/i);
  if (mileage) facts.mileage = /^unlimited$/i.test(mileage[1]) && !negated(text.slice(0, mileage.index)) ? 'unlimited' : 'limited';
  const protection = text.match(/\b(no(?: extra)?|basic|smart|all[- ]inclusive|full)\s+(?:protection|coverage|insurance)\b/i);
  if (protection) facts.protection = /^no/i.test(protection[1]) ? 'none' : /^(?:all|full)/i.test(protection[1]) ? 'all-inclusive' : protection[1].toLowerCase();
  const extraRequests = {};
  for (const [name, pattern] of Object.entries(EXTRA_ALIASES)) {
    const match = [...text.matchAll(new RegExp(pattern.source, 'gi'))].at(-1);
    if (match) extraRequests[name] = !negated(text.slice(0, match.index));
  }
  if (Object.keys(extraRequests).length) facts.extraRequests = extraRequests;
  extractLocations(text, facts);
  extractSchedule(text, today, facts);
  const relativeDate = days => addDays(rentalDate(today), days);
  const returnInDays = text.match(/\breturn(?:\s+the\s+car)?\s+in\s+(\d+|one|two|three|four|five|six|seven|eight|nine)\s+days?\b/i);
  if (returnInDays) facts.returnDate = relativeDate(Number(numbers[returnInDays[1].toLowerCase()] || returnInDays[1]));
  return cleanFacts(facts);
}

export function ageOn(birthdate, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdate || '') || !Number.isFinite(Date.parse(birthdate)) || new Date(birthdate).toISOString().slice(0, 10) !== birthdate) throw new Error('Enter a valid date of birth.');
  const [by, bm, bd] = birthdate.split('-').map(Number), [y, m, d] = date.split('-').map(Number);
  return y - by - Number(m < bm || (m === bm && d < bd));
}

export function swapCandidate(reservation, needs, candidates) {
  return candidates.find(c => c.optIn && c.customer !== reservation.customer && c.trip.pickup === reservation.trip.pickup && c.trip.pickupDate === reservation.trip.pickupDate && c.trip.returnDate === reservation.trip.returnDate && !mismatches(c, needs).length && !mismatches({ offer: reservation.offer, trip: reservation.trip }, c.trip).length);
}
export function respondSwap(request, customer, accept) {
  if (request.status !== 'pending' || request.to !== customer) throw new Error('Only the receiving customer can answer a pending request.');
  return { ...request, status: accept ? 'accepted' : 'declined', answeredAt: new Date().toISOString() };
}
