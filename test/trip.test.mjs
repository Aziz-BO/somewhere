import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTrip, rankOffers, decodeMcp, validateConfirmation, createDraftWithOfferRecovery } from '../trip.mjs';

const trip = { pickup: 'Munich Airport', return: 'Munich Airport', pickupDate: '2026-12-05', returnDate: '2026-12-07', passengers: 3, bags: 2, age: 25 };
test('trip validation rejects impossible dates, reversed dates and invalid capacity', () => {
  assert.throws(() => validateTrip({ ...trip, return: '' }), /pickup and return/);
  assert.throws(() => validateTrip({ ...trip, pickupDate: '2026-02-30' }), /valid trip dates/);
  assert.throws(() => validateTrip({ ...trip, returnDate: '2026-12-04' }), /after pickup/);
  assert.throws(() => validateTrip({ ...trip, passengers: -1 }), /passengers/);
  assert.throws(() => validateTrip({ ...trip, age: 'hello' }), /age/);
  assert.equal(validateTrip(trip).pickupTime, '10:00');
});
test('recommendation excludes vehicles that cannot fit the group or bags', () => {
  const offer = (id, people, bags, price, transmission = 'automatic') => ({ offer_id: id, passengers_count: people, bags_count: bags, transmission_type: transmission, price_total: { display_amount: { value: price } } });
  const offers = [offer('too-small', 2, 2, 10), offer('no-space', 5, 1, 15), offer('expensive', 5, 3, 90), offer('match', 5, 2, 55), offer('manual', 5, 2, 40, 'manual')];
  assert.deepEqual(rankOffers(offers, { ...trip, automatic: true }).map(o => o.offer_id), ['match', 'expensive']);
  assert.deepEqual(rankOffers([...offers, offer('seven-seater', 7, 3, 120)], { ...trip, passengers: 7 }).map(o => o.offer_id), ['seven-seater']);
  assert.deepEqual(rankOffers(offers, { ...trip, manual: true }).map(o => o.offer_id), ['manual']);
});
test('a requested make filters the examples before ranking, without substituting other cars', () => {
  const item = (title, price) => ({ title, passengers_count: 5, bags_count: 2, price_total: { display_amount: { value: price } } });
  const offers = [item('Peugeot 308', 30), item('BMW 520', 60), item('VW Golf', 40), item('Audi A3', 50)];
  assert.deepEqual(rankOffers(offers, { ...trip, vehicleMake: 'bmw' }).map(o => o.title), ['BMW 520']);
  assert.deepEqual(rankOffers(offers, { ...trip, vehicleMake: 'Volkswagen' }).map(o => o.title), ['VW Golf']);
  assert.deepEqual(rankOffers(offers, { ...trip, vehicleMake: 'Porsche' }), []);
  assert.deepEqual(rankOffers(offers, { ...trip, vehicleMake: '' }).map(o => o.title), ['Peugeot 308', 'VW Golf', 'Audi A3', 'BMW 520']);
});
test('MCP structured and text payloads decode; application errors never look successful', () => {
  assert.deepEqual(decodeMcp({ result: { structuredContent: { offers: [] } } }), { offers: [] });
  assert.deepEqual(decodeMcp({ result: { content: [{ type: 'text', text: '{"offers":[]}' }] } }), { offers: [] });
  assert.throws(() => decodeMcp({ error: { message: 'Expired offer' } }), /Expired offer/);
  assert.throws(() => decodeMcp({ result: { isError: true, content: [{ type: 'text', text: 'Unavailable' }] } }), /Unavailable/);
});
const summary = { total_price: '53.98 EUR', missing_driver_fields: [], terms: [
  { consent_id: 'terms', required: true },
  { consent_id: 'sms', type: 'text_message_v2' },
  { consent_id: 'no-sms', type: 'no_text_message' },
  { consent_id: 'statement', confirmation: 'none' },
] };
const confirm = { confirmed: true, price: '53.98 EUR', consents: ['terms', 'no-sms'] };
test('confirmation requires explicit intent, exact reviewed price and required consents', () => {
  assert.doesNotThrow(() => validateConfirmation(summary, confirm));
  assert.throws(() => validateConfirmation(summary, { ...confirm, confirmed: false }), /exact price/);
  assert.throws(() => validateConfirmation(summary, { ...confirm, price: '50 EUR' }), /exact price/);
  assert.throws(() => validateConfirmation(summary, { ...confirm, consents: [] }), /required terms/);
  assert.throws(() => validateConfirmation(summary, { ...confirm, consents: ['terms', 'sms', 'no-sms'] }), /one messaging/);
  assert.throws(() => validateConfirmation(summary, { ...confirm, consents: ['terms', 'invented'] }), /Invalid consent/);
  assert.throws(() => validateConfirmation({ ...summary, missing_driver_fields: ['email'] }, confirm), /driver details/);
});
test('unsupported payment guarantees block confirmation', () => {
  assert.throws(() => validateConfirmation({ ...summary, payment_required_at_booking: true, payment_method_on_profile: false }, confirm), /payment method/);
});

test('a stale SIXT offer retries once using a fresh matrix without changing the displayed price', async () => {
  const offer = { offer_id: 'car-1', price_total: { display_amount: { value: '53.98', currency_code: 'EUR' } } };
  const matrices = [], pages = [];
  const result = await createDraftWithOfferRecovery({
    offer, offerMatrixId: 'old-matrix', criteria: { pickup_date: '2026-12-05' },
    getOffers: async args => {
      pages.push(args);
      return args.page === 2
        ? { offer_matrix_id: 'fresh-matrix', page: 2, offers: [offer], has_more: false }
        : { offer_matrix_id: 'fresh-matrix', page: 1, offers: [], has_more: true };
    },
    createBooking: async matrix => {
      matrices.push(matrix);
      if (matrix === 'old-matrix') throw new Error('booking service: ERROR_OFFER_NOT_FOUND');
      return { booking_id: 'draft-1' };
    },
  });
  assert.deepEqual(matrices, ['old-matrix', 'fresh-matrix']);
  assert.deepEqual(pages[1], { pickup_date: '2026-12-05', offer_matrix_id: 'fresh-matrix', page: 2 });
  assert.equal(result.booking.booking_id, 'draft-1');
});

test('a changed price is never booked silently after an offer expires', async () => {
  const offer = { offer_id: 'car-1', price_total: { display_amount: { value: '53.98', currency_code: 'EUR' } } };
  let createCalls = 0;
  await assert.rejects(createDraftWithOfferRecovery({
    offer, offerMatrixId: 'old-matrix', criteria: {},
    getOffers: async () => ({ offer_matrix_id: 'fresh-matrix', offers: [{ ...offer, price_total: { display_amount: { value: '63.98', currency_code: 'EUR' } } }] }),
    createBooking: async () => { createCalls++; throw new Error('ERROR_OFFER_NOT_FOUND'); },
  }), /price changed/);
  assert.equal(createCalls, 1);
});

test('a second offer-not-found response stops after one refresh', async () => {
  const offer = { offer_id: 'car-1', price_total: { display_amount: { value: '53.98', currency_code: 'EUR' } } };
  let createCalls = 0;
  await assert.rejects(createDraftWithOfferRecovery({
    offer, offerMatrixId: 'old-matrix', criteria: {},
    getOffers: async () => ({ offer_matrix_id: 'fresh-matrix', offers: [offer] }),
    createBooking: async () => { createCalls++; throw new Error('ERROR_OFFER_NOT_FOUND'); },
  }), /Offer expired/);
  assert.equal(createCalls, 2);
});
