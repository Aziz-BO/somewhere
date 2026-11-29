import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryFrom, replaceEntry, confirmAge, choiceSignal, threeMatches, extractLocal, parseVehicleOpinions, vehicleMatchesTarget, mismatches, ageOn, swapCandidate, respondSwap, cleanFacts, missingTripFields, intakePrompt, withReturnStation } from '../public/context.js';
const at = '2026-11-28T12:00:00.000Z';
const offer = (id, seats, bags, price) => ({ offer_id: id, passengers_count: seats, bags_count: bags, body_style: 'Estate', transmission_type: 'automatic', price_total: { display_amount: { value: price } }, price_per_day: { display_amount: { value: price / 2, currency_code: 'EUR' } } });
test('only repeated validated preferences enter future context', () => {
  const events = [{ id: 'a', kind: 'text', at, text: 'four people and a child seat', facts: { passengers: 4, childSeat: true } }];
  const edited = replaceEntry(events, { id: 'a', kind: 'text', at, text: 'two people', facts: { passengers: 2 } });
  assert.equal(edited.length, 1);
  assert.deepEqual(memoryFrom(events).facts, {});
  assert.deepEqual(memoryFrom(edited).facts, {});
  const validated = [
    { id: 'v1', kind: 'validated-preference', tripId: 'trip-1', at, facts: { childSeat: true, pickup: 'Munich Airport' } },
    { id: 'v2', kind: 'validated-preference', tripId: 'trip-2', at, facts: { childSeat: true } },
  ];
  assert.deepEqual(memoryFrom(validated).facts, { childSeat: true });
  assert.deepEqual(memoryFrom([]).facts, {});
});
test('choice signals never establish wealth, family or age', () => {
  const ctx = memoryFrom([{ kind: 'choice', preference: choiceSignal(offer('luxury', 7, 6, 600)) }]);
  assert.deepEqual(ctx.facts, {});
  assert.deepEqual(ctx.age, { min: 0, max: 99 });
  assert.equal(ctx.preferences.dailyPrice, 300);
  assert.equal('wealth' in ctx.preferences, false);
  assert.deepEqual(cleanFacts({ wealthy: true, family: true, age: 25, childSeat: false }), { childSeat: false });
});
test('three consecutive add-on choices become a future priority and a 70% brand share wins ranking', () => {
  const events = [
    { kind: 'addon-selection', tripId: '1', at: '2026-11-01', selected: ['NG', 'AD'], notSelected: ['SC'] },
    { kind: 'addon-selection', tripId: '2', at: '2026-11-02', selected: ['NG'], notSelected: ['AD', 'SC'] },
    { kind: 'addon-selection', tripId: '3', at: '2026-11-03', selected: ['NG', 'SC'], notSelected: ['AD'] },
    { kind: 'choice', preference: { brand: 'BMW' } },
    { kind: 'choice', preference: { brand: 'BMW' } },
    { kind: 'choice', preference: { brand: 'BMW' } },
    { kind: 'choice', preference: { brand: 'Audi' } },
  ];
  const ctx = memoryFrom(events);
  assert.deepEqual(ctx.addons.prioritized, ['NG']);
  assert.equal(ctx.brands.preferred, 'BMW');
  assert.equal(ctx.brands.counts.BMW, 3);
});
test('age confirmations intersect; impossible answers fail; upper bounds expire at a birthday boundary', () => {
  const under25 = confirmAge({ min: 0, max: 99 }, 25, false);
  assert.deepEqual(confirmAge(under25, 23, true), { min: 23, max: 24 });
  assert.throws(() => confirmAge({ min: 25, max: 99 }, 23, false), /conflicts/);
  assert.throws(() => confirmAge({ min: 0, max: 99 }, 17, true), /Invalid/);
  const events = [{ kind: 'age', threshold: 25, yes: false, at }, { kind: 'age', threshold: 23, yes: true, at }];
  assert.deepEqual(memoryFrom(events, '2026-11-28').age, { min: 23, max: 24 });
  assert.deepEqual(memoryFrom(events, '2026-11-29').age, { min: 23, max: 99 });
});
test('exact age is calculated on pickup date, including birthday and invalid dates', () => {
  assert.equal(ageOn('2001-12-06', '2026-12-05'), 24);
  assert.equal(ageOn('2001-12-05', '2026-12-05'), 25);
  assert.throws(() => ageOn('2001-02-30', '2026-12-05'), /valid/);
});
test('three suggestions are distinct and use a choice preference without inventing available cars', () => {
  const cars = [offer('a', 5, 2, 80), offer('b', 5, 3, 100), offer('c', 5, 6, 120), offer('d', 5, 3, 150)];
  assert.deepEqual(threeMatches(cars, { dailyPrice: 75 }).map(o => o.offer_id), ['a', 'd', 'c']);
  assert.equal(threeMatches([cars[0], cars[0]]).length, 1);
  assert.deepEqual(threeMatches([]), []);
});
test('BMW trims share a card and distinct alternatives fill remaining positions', () => {
  const car = (id, title, body, price) => ({ ...offer(id, 7, 4, price), title, body_style: body });
  const cars = [
    car('bmw-expensive', 'BMW X7', 'SUV', 518),
    car('bmw-performance', 'BMW X7 M60', 'SUV', 1492),
    car('bmw-best', 'BMW X7', 'SUV', 360),
    car('van', 'Peugeot Rifter', 'Van', 234),
    car('other-suv', 'Volvo XC90', 'SUV', 410),
  ];
  assert.deepEqual(threeMatches(cars, {}, 'BMW').map(o => o.offer_id), ['bmw-best', 'other-suv', 'van']);
  assert.deepEqual(threeMatches(cars.slice(0, 3), {}, 'BMW').map(o => o.offer_id), ['bmw-best']);
  assert.equal(threeMatches(cars, {}, 'Porsche')[0].offer_id, 'van');
});
test('basic extraction is explicit, respects negation and does not invent a family or dates', () => {
  assert.deepEqual(extractLocal('Three friends, two bags, leaving from Munich Airport.'), { passengers: 3, bags: 2, pickup: 'Munich Airport' });
  assert.deepEqual(extractLocal('No child seat. An automatic please.'), { automatic: true, childSeat: false });
  assert.deepEqual(extractLocal('Two people, one bag.'), { passengers: 2, bags: 1 });
  assert.deepEqual(extractLocal('A family hike in Switzerland.'), { destination: 'Switzerland' });
  assert.deepEqual(extractLocal('From Rome to Berlin tomorrow. I will return the car in two days.', new Date('2026-11-28T12:00:00Z')), { pickup: 'Rome', return: 'Berlin', pickupDate: '2026-11-29', returnDate: '2026-11-30' });
});
test('Düsseldorf prompt yields Berlin-local dates and times and defaults to the pickup station', () => {
  const saturday = new Date('2026-11-28T21:00:00+01:00');
  const prompt = 'I would like to rent an SUV from Düsseldorf Airport next monday on 8 am. I will return it by Thursday 2pm. We might need more than 5 seats. And it should have winter wheels.';
  const rental = withReturnStation(extractLocal(prompt, saturday));
  assert.deepEqual(rental, { pickup: 'Düsseldorf Airport', return: '@pickup', pickupDate: '2026-11-30', returnDate: '2026-12-03', pickupTime: '08:00', returnTime: '14:00', passengers: 6, winterTires: true, vehicleCategory: 'suv' });
  assert.deepEqual(missingTripFields(rental), []);
});
test('Berlin to Munich prompt needs only the return day, then keeps the completed route', () => {
  const prompt = extractLocal('from berlin to munich tomorrow.', new Date('2026-11-29T12:00:00+01:00'));
  assert.deepEqual(missingTripFields(prompt), ['returnDate']);
  const completed = withReturnStation({ ...prompt, ...cleanFacts({ returnDate: '2026-12-02' }) });
  assert.deepEqual(missingTripFields(completed), []);
  assert.equal(completed.pickup, 'berlin');
  assert.equal(completed.return, 'munich');
});
test('prompts extract seating counts and booking preferences from ordinary wording', () => {
  assert.deepEqual(extractLocal('I want 7 seats.'), { passengers: 7 });
  assert.deepEqual(extractLocal('A seven-seater with two big suitcases.'), { passengers: 7, bags: 2 });
  assert.deepEqual(extractLocal('Room for six and a booster seat.'), { passengers: 6, childSeat: true, seatType: 'booster' });
  assert.deepEqual(extractLocal('Manual minivan with unlimited mileage and smart protection.'), { manual: true, automatic: false, vehicleCategory: 'minivan', mileage: 'unlimited', protection: 'smart' });
  assert.deepEqual(extractLocal('Remove the child seat. We won’t need a second driver. No snow chains.'), { childSeat: false, additionalDriver: false, snowChains: false });
});
test('family and weather context automatically select the relevant add-ons', () => {
  assert.deepEqual(extractLocal('We have a baby with us.'), { childSeat: true, seatType: 'baby' });
  assert.deepEqual(extractLocal('It will be snowing during our mountain trip.'), { snowChains: true });
});
test('named add-on prompts update one option while keeping the others', () => {
  const additions = extractLocal('Activate GPS and add roadside assistance.');
  const removal = extractLocal('Turn off GPS.');
  assert.deepEqual(additions.extraRequests, { gps: true, 'roadside assistance': true });
  assert.deepEqual(removal.extraRequests, { gps: false });
  const events = [
    { id: 'a', kind: 'validated-preference', tripId: 'trip-a', facts: additions, at },
    { id: 'b', kind: 'validated-preference', tripId: 'trip-b', facts: additions, at },
    { id: 'c', kind: 'validated-preference', tripId: 'trip-c', facts: removal, at },
  ];
  assert.deepEqual(memoryFrom(events).facts.extraRequests, { gps: true, 'roadside assistance': true });
});
test('wifi is retained as an explicit add-on preference while routes and dates are not', () => {
  const events = [
    { id: 'w1', kind: 'validated-preference', tripId: 'trip-1', at, facts: { pickup: 'Munich Airport', pickupDate: '2026-12-05', returnDate: '2026-12-07', extraRequests: { wifi: true } } },
    { id: 'w2', kind: 'validated-preference', tripId: 'trip-2', at, facts: { extraRequests: { wifi: true } } },
  ];
  assert.deepEqual(memoryFrom(events).facts, { extraRequests: { wifi: true } });
  assert.deepEqual(extractLocal('Please add Wi-Fi.'), { extraRequests: { wifi: true } });
});
test('a make request is extracted and can be cleared explicitly', () => {
  assert.deepEqual(extractLocal('I want a bmw with seven seats.'), { passengers: 7, vehicleMake: 'BMW' });
  assert.deepEqual(extractLocal('Any make is fine.'), { vehicleMake: '' });
  assert.deepEqual(extractLocal('A minivan is fine.'), { vehicleCategory: 'minivan' });
  assert.deepEqual(extractLocal('I’d prefer a Škoda.'), { vehicleMake: 'Škoda' });
  assert.deepEqual(extractLocal('Pick up at BMW Welt.').vehicleMake, undefined);
});
test('explicit vehicle opinions persist immediately and a later correction wins', () => {
  assert.deepEqual(parseVehicleOpinions("I don't like Fiat 500, but I love BMW X5."), [
    { target: 'Fiat 500', liked: false }, { target: 'BMW X5', liked: true },
  ]);
  assert.deepEqual(parseVehicleOpinions("I don't like a car like Fiat 500."), [{ target: 'Fiat 500', liked: false }]);
  assert.deepEqual(parseVehicleOpinions('I want a BMW for this trip.'), []);
  assert.deepEqual(parseVehicleOpinions('I like BMW more than Fiat.'), [{ target: 'BMW', liked: true }]);
  assert.deepEqual(extractLocal("Never show me a Fiat 500 again."), {});
  const events = [
    { id: 'a', kind: 'text', at: '2026-11-28T10:00:00Z', opinions: parseVehicleOpinions("I don't like Fiat 500.") },
    { id: 'b', kind: 'text', at: '2026-11-29T10:00:00Z', opinions: parseVehicleOpinions('I like BMW.') },
  ];
  assert.deepEqual(memoryFrom(events).vehicleOpinions, { liked: ['BMW'], disliked: ['Fiat 500'] });
  assert.equal(vehicleMatchesTarget({ title: 'Fiat 500 Hybrid or similar' }, 'Fiat 500'), true);
  assert.equal(vehicleMatchesTarget({ title: 'Fiat Panda or similar' }, 'Fiat 500'), false);
  assert.equal(vehicleMatchesTarget({ title: 'Fiat Panda or similar' }, 'Fiat'), true);
  const offers = [
    { ...offer('fiat-500', 4, 2, 40), title: 'Fiat 500' },
    { ...offer('fiat-panda', 4, 2, 70), title: 'Fiat Panda' },
    { ...offer('bmw-1', 4, 2, 55), title: 'BMW 1 Series' },
  ];
  const allowed = offers.filter(car => !vehicleMatchesTarget(car, 'Fiat 500'));
  assert.equal(threeMatches(allowed, {}, 'Fiat')[0].offer_id, 'fiat-panda');
  events.push({ id: 'c', kind: 'text', at: '2026-11-29T11:00:00Z', opinions: parseVehicleOpinions('I like Fiat 500 now.') });
  assert.deepEqual(memoryFrom(events).vehicleOpinions, { liked: ['BMW', 'Fiat 500'], disliked: [] });
});
test('exact driver ages are extracted separately from capacity and age-band questions', () => {
  assert.deepEqual(extractLocal('I’m 21. We need 7 seats.'), { driverAge: 21, passengers: 7 });
  assert.deepEqual(extractLocal('I’ll be 19 at pickup.'), { driverAge: 19 });
  assert.deepEqual(extractLocal('The driver is 18 years old.'), { driverAge: 18 });
  assert.deepEqual(extractLocal('We have a 22-year-old driver.'), { driverAge: 22 });
  assert.equal(extractLocal('I am 25+').driverAge, undefined);
  assert.equal(extractLocal('My daughter is 12 years old.').driverAge, undefined);
  assert.equal(extractLocal('Do I have to be 25 to rent this?').driverAge, undefined);
});
test('mixed dates and times preserve an explicit one-way station or ask when it is unnamed', () => {
  const saturday = new Date('2026-11-28T21:00:00+01:00');
  const oneWay = withReturnStation(extractLocal('Pick up at Düsseldorf Airport on 30.11.2026 at 08:00 and drop it off at Cologne Bonn Airport on 3 December at 2 pm.', saturday));
  assert.deepEqual(oneWay, { pickup: 'Düsseldorf Airport', return: 'Cologne Bonn Airport', pickupDate: '2026-11-30', returnDate: '2026-12-03', pickupTime: '08:00', returnTime: '14:00' });
  const unnamed = withReturnStation(extractLocal('Pick up at Düsseldorf Airport next Monday and return it elsewhere on Thursday.', saturday));
  assert.deepEqual(missingTripFields(unnamed), ['return']);
});
test('relative dates use the calendar day in Germany after local midnight', () => {
  const mondayInGermany = new Date('2026-11-29T23:30:00Z');
  const rental = extractLocal('Pick up at Munich Airport today and return tomorrow.', mondayInGermany);
  assert.equal(rental.pickupDate, '2026-11-30');
  assert.equal(rental.returnDate, '2026-12-01');
});
test('intake only asks for missing quote essentials and changes the muted example', () => {
  const empty = intakePrompt({});
  assert.deepEqual(missingTripFields({}), ['pickup', 'return', 'pickupDate', 'returnDate']);
  assert.match(empty.question, /pick up and return/i);
  assert.match(empty.example, /city or airport/i);
  const returnOnly = intakePrompt({ pickup: 'Berlin Airport', pickupDate: '2026-12-05', returnDate: '2026-12-07' });
  assert.deepEqual(returnOnly.missing, ['return']);
  assert.match(returnOnly.question, /return it/i);
  assert.doesNotMatch(returnOnly.example, /rental day/i);
});
test('reservation mismatch checks capacity and requested extras', () => {
  const r = { offer: offer('a', 4, 2, 80), trip: { childSeat: false } };
  assert.equal(mismatches(r, { passengers: 5, bags: 3, childSeat: true }).length, 3);
  assert.deepEqual(mismatches(r, { passengers: 4, bags: 2, childSeat: false }), []);
});
test('swap matching requires mutual suitability, opt-in, exact dates and location', () => {
  const trip = { pickup: 'Munich Airport', pickupDate: '2026-12-05', returnDate: '2026-12-07', passengers: 2, bags: 1 };
  const a = { customer: 'a', offer: offer('a', 4, 2, 80), trip };
  const b = { customer: 'b', offer: offer('b', 5, 6, 120), trip, optIn: true };
  assert.equal(swapCandidate(a, { passengers: 5, bags: 4 }, [b]), b);
  assert.equal(swapCandidate(a, { passengers: 5 }, [{ ...b, optIn: false }]), undefined);
  assert.equal(swapCandidate(a, { passengers: 5 }, [{ ...b, trip: { ...trip, passengers: 5 } }]), undefined);
  assert.equal(swapCandidate(a, { passengers: 5 }, [{ ...b, trip: { ...trip, pickupDate: '2026-12-06' } }]), undefined);
});
test('only recipient can accept or decline a pending swap; duplicate responses fail', () => {
  const r = { from: 'a', to: 'b', status: 'pending' };
  assert.throws(() => respondSwap(r, 'a', true), /receiving/);
  assert.equal(respondSwap(r, 'b', false).status, 'declined');
  const accepted = respondSwap(r, 'b', true);
  assert.equal(accepted.status, 'accepted');
  assert.throws(() => respondSwap(accepted, 'b', false), /pending/);
});
test('turning memory off clears the story and preserves the opt-out across visits', async () => {
  const storage = new Map(), previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
  try {
    const { loadMemory, saveMemory } = await import('../public/storage.js');
    const data = loadMemory(); data.events.push({ id: 'private-story', kind: 'text', text: 'Hello' });
    assert.equal(saveMemory(data), true);
    assert.equal(loadMemory().events.length, 1);
    data.remember = false; saveMemory(data);
    assert.equal(loadMemory().remember, false);
    assert.deepEqual(loadMemory().events, []);
    assert.equal([...storage.values()].some(v => v.includes('private-story')), false);
  } finally { if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous; }
});
test('saved context is isolated between browser-local user profiles', async () => {
  const storage = new Map(), previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
  try {
    const { loadMemory, saveMemory } = await import('../public/storage.js');
    const aziz = loadMemory('aziz');
    aziz.events.push({ id: 'aziz-preference', kind: 'validated-preference', facts: { electric: true } });
    saveMemory(aziz, 'aziz');
    assert.equal(loadMemory('aziz').events.length, 1);
    assert.deepEqual(loadMemory('another-user').events, []);
    assert.deepEqual(loadMemory('guest').events, []);
  } finally { if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous; }
});
