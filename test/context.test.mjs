import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryFrom, replaceEntry, confirmAge, choiceSignal, threeMatches, extractLocal, mismatches, ageOn, swapCandidate, respondSwap, cleanFacts, missingTripFields, intakePrompt } from '../public/context.js';
const at = '2026-11-28T12:00:00.000Z';
const offer = (id, seats, bags, price) => ({ offer_id: id, passengers_count: seats, bags_count: bags, body_style: 'Estate', transmission_type: 'automatic', price_total: { display_amount: { value: price } }, price_per_day: { display_amount: { value: price / 2, currency_code: 'EUR' } } });
test('editing replaces old evidence and deleted facts, without duplicating history', () => {
  const events = [{ id: 'a', kind: 'text', at, text: 'four people and a child seat', facts: { passengers: 4, childSeat: true } }];
  const edited = replaceEntry(events, { id: 'a', kind: 'text', at, text: 'two people', facts: { passengers: 2 } });
  assert.equal(edited.length, 1);
  assert.deepEqual(memoryFrom(edited).facts, { passengers: 2 });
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
test('basic extraction is explicit, respects negation and does not invent a family or dates', () => {
  assert.deepEqual(extractLocal('Three friends, two bags, leaving from Munich Airport.'), { passengers: 3, bags: 2, pickup: 'Munich Airport' });
  assert.deepEqual(extractLocal('No child seat. An automatic please.'), { automatic: true, childSeat: false });
  assert.deepEqual(extractLocal('Two people, one bag.'), { passengers: 2, bags: 1 });
  assert.deepEqual(extractLocal('A family hike in Switzerland.'), { destination: 'Switzerland' });
  assert.deepEqual(extractLocal('From Rome to Berlin tomorrow. I will return the car in two days.', new Date('2026-11-28T12:00:00Z')), { pickup: 'Rome', return: 'Berlin', pickupDate: '2026-11-29', returnDate: '2026-11-30' });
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
