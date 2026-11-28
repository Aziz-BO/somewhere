// Shared, deterministic memory. Events contain evidence, never guesses about identity or wealth.
export const FACT_KEYS = ['pickup', 'return', 'destination', 'pickupDate', 'returnDate', 'pickupTime', 'returnTime', 'passengers', 'bags', 'automatic', 'electric', 'childSeat', 'seatType', 'additionalDriver', 'crossBorder', 'snowChains'];
// A rental search needs two places and a day range. Times are intentionally
// optional in the product and default to the provider's preview time.
export const TRIP_REQUIREMENTS = ['pickup', 'return', 'pickupDate', 'returnDate'];

export function missingTripFields(trip = {}) {
  return TRIP_REQUIREMENTS.filter(key => !String(trip[key] || '').trim());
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
  if (bothLocations) locationQuestion = 'Where should we pick up and return the car';
  else if (needs('pickup')) locationQuestion = 'Where should we pick up the car';
  else if (needs('return')) locationQuestion = 'Where should we return it';
  let timingQuestion = '';
  if (allTiming) timingQuestion = 'when does the rental start and end';
  else if (needs('pickupDate')) timingQuestion = 'which day should the rental start';
  else if (needs('returnDate')) timingQuestion = 'which day should the rental end';
  const question = locationQuestion && timingQuestion ? `${locationQuestion}, and ${timingQuestion}` : locationQuestion || timingQuestion;
  const example = [
    needs('pickup') && 'pick up at [city or airport]',
    needs('return') && 'return to [city or airport]',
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
    } else if (['passengers', 'bags'].includes(key)) {
      if (Number.isInteger(Number(value)) && Number(value) >= (key === 'bags' ? 0 : 1) && Number(value) <= (key === 'bags' ? 20 : 9)) result[key] = Number(value);
    } else if (['automatic', 'electric', 'childSeat', 'additionalDriver', 'crossBorder', 'snowChains'].includes(key)) {
      if (typeof value === 'boolean') result[key] = value;
    } else if (typeof value === 'string' && value.length <= 200) result[key] = value;
  }
  return result;
}

export function memoryFrom(events, today = new Date().toISOString().slice(0, 10)) {
  const facts = {}, evidence = {}, preferences = {};
  let age = { min: 0, max: 99 };
  for (const event of events) {
    for (const [key, value] of Object.entries(cleanFacts(event.facts))) {
      facts[key] = value;
      evidence[key] = { source: event.kind, at: event.at, id: event.id };
    }
    if (event.kind === 'choice') {
      Object.assign(preferences, event.preference);
    }
    if (event.kind === 'age') {
      // Upper bounds expire the next day: the customer's birthday may be tomorrow.
      if (event.yes || event.at?.slice(0, 10) === today) age = confirmAge(age, event.threshold, event.yes);
    }
  }
  return { facts, evidence, preferences, age };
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
  return {
    category: offer.body_style || offer.group_type || 'Car',
    transmission: offer.transmission_type,
    dailyPrice: Number(offer.price_per_day?.display_amount?.value || 0),
    currency: offer.price_per_day?.display_amount?.currency_code || 'EUR',
  };
}

export function threeMatches(offers, preference = {}) {
  const unique = [...new Map(offers.map(o => [o.offer_id, o])).values()];
  if (!unique.length) return [];
  const price = o => Number(o.price_total?.display_amount?.value ?? Infinity);
  unique.sort((a, b) => price(a) - price(b));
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

// Deliberately limited offline extraction. Never claims to understand arbitrary prose.
export function extractLocal(text, today = new Date()) {
  const facts = {}, count = '(\\d+|one|two|three|four|five|six|seven|eight|nine)';
  const numbers = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  for (const [key, unit] of [['passengers', '(?:people|persons?|passengers?|friends?)'], ['bags', '(?:bags?|suitcases?)']]) {
    const matches = [...text.toLowerCase().matchAll(new RegExp(`${count}\\s+${unit}`, 'g'))];
    if (matches.length) facts[key] = Number(numbers[matches.at(-1)[1]] || matches.at(-1)[1]);
  }
  for (const [key, pattern] of [['automatic', 'automatic'], ['electric', 'electric'], ['childSeat', '(?:baby|child) seat'], ['additionalDriver', '(?:additional|second) driver'], ['snowChains', 'snow chains']]) {
    if (new RegExp(`\\b${pattern}\\b`, 'i').test(text)) facts[key] = !new RegExp(`(?:no|without|not)\\s+(?:an?\\s+)?${pattern}`, 'i').test(text);
  }
  if (/\bmanual\b/i.test(text)) facts.automatic = false;
  if (facts.childSeat && /\bbaby seat\b/i.test(text)) facts.seatType = 'baby';
  else if (facts.childSeat) facts.seatType = 'child';
  if (/\bbooster seat\b/i.test(text)) { facts.childSeat = !/\b(?:no|without) (?:a )?booster seat\b/i.test(text); if (facts.childSeat) facts.seatType = 'booster'; }
  const location = "([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]{1,100}?)";
  const route = text.match(new RegExp(`\\bfrom\\s+${location}\\s+to\\s+${location}(?=\\s*(?:,|;|\\.|$|tomorrow\\b|on\\b|return\\b))`, 'i'));
  if (route) { facts.pickup = route[1]; facts.return = route[2]; }
  const pickup = text.match(new RegExp(`(?:pickup|pick up|leaving|departing)\\s+(?:at|from|in)\\s*${location}(?=\\s*(?:,|;|\\.|$|(?:on|at)\\s+\\d|return\\b))`, 'i'));
  if (pickup) facts.pickup = pickup[1];
  const dropoff = text.match(new RegExp(`(?:return|drop(?:\\s*off)?)\\s+(?:to|at|in)\\s*${location}(?=\\s*(?:,|;|\\.|$|(?:on|at)\\s+\\d))`, 'i'));
  if (dropoff) facts.return = dropoff[1];
  const destination = !route && text.match(/\b(?:to|in)\s+(Switzerland|Austria|Zurich|Zürich|Berlin|Munich)\b/i);
  if (destination) facts.destination = destination[1];
  const dates = text.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (dates?.length) facts.pickupDate = dates[0];
  if (dates?.length > 1) facts.returnDate = dates[1];
  const relativeDate = days => {
    const value = new Date(today); value.setHours(12, 0, 0, 0); value.setDate(value.getDate() + days);
    return value.toISOString().slice(0, 10);
  };
  if (/\btomorrow\b/i.test(text)) facts.pickupDate ||= relativeDate(1);
  const returnInDays = text.match(/\breturn(?:\s+the\s+car)?\s+in\s+(\d+|one|two|three|four|five|six|seven|eight|nine)\s+days?\b/i);
  if (returnInDays) facts.returnDate = relativeDate(Number(numbers[returnInDays[1].toLowerCase()] || returnInDays[1]));
  const times = text.match(/\b(?:[01]\d|2[0-3]):[0-5]\d\b/g);
  if (times?.length) facts.pickupTime = times[0];
  if (times?.length > 1) facts.returnTime = times[1];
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
