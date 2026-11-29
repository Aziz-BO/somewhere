import { cleanFacts, offerMatchesMake } from './public/context.js';

export function validateTrip(input) {
  const trip = {
    pickup: String(input.pickup || '').trim(),
    return: String(input.return || '').trim(),
    pickupDate: input.pickupDate,
    returnDate: input.returnDate,
    pickupTime: input.pickupTime || '10:00',
    returnTime: input.returnTime || '10:00',
    passengers: Number(input.passengers || 1),
    bags: Number(input.bags || 0),
    age: Number(input.age ?? 18),
    automatic: input.automatic === true,
    manual: input.manual === true && input.automatic !== true,
    electric: input.electric === true,
    vehicleCategory: typeof input.vehicleCategory === 'string' ? input.vehicleCategory : '',
    vehicleMake: cleanFacts({ vehicleMake: input.vehicleMake }).vehicleMake || '',
  };
  if (!trip.pickup || !trip.return || trip.pickup.length > 200 || trip.return.length > 200) throw new Error('Choose pickup and return locations.');
  for (const date of [trip.pickupDate, trip.returnDate]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Choose valid trip dates.');
  }
  for (const time of [trip.pickupTime, trip.returnTime]) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Choose a valid pickup and return time.');
  if (Date.parse(`${trip.returnDate}T${trip.returnTime}`) <= Date.parse(`${trip.pickupDate}T${trip.pickupTime}`)) throw new Error('Return must be after pickup.');
  for (const [field, min, max] of [['passengers', 1, 9], ['bags', 0, 20], ['age', 18, 99]]) {
    if (!Number.isInteger(trip[field]) || trip[field] < min || trip[field] > max) throw new Error('Enter ' + field + ' between ' + min + ' and ' + max + '.');
  }
  return trip;
}

export function validateConfirmation(summary, data) {
  if (!summary || summary.missing_driver_fields?.length) throw new Error('Complete driver details and review your summary first.');
  if (data.confirmed !== true || data.price !== summary.total_price) throw new Error('Confirm the exact price shown in your summary.');
  if (!Array.isArray(data.consents)) throw new Error('Accept the required terms.');
  const terms = summary.terms || [];
  if (!terms.length) throw new Error('SIXT has not returned rental terms. Please start a new search.');
  if (!data.consents.every(id => terms.some(t => t.consent_id === id && t.confirmation !== 'none'))) throw new Error('Invalid consent selection.');
  if (!terms.filter(t => t.required || t.confirmation === 'required').every(t => data.consents.includes(t.consent_id))) throw new Error('Accept all required terms.');
  if (terms.filter(t => ['text_message_v2', 'no_text_message'].includes(t.type) && data.consents.includes(t.consent_id)).length > 1) throw new Error('Choose only one messaging preference.');
  if (summary.payment_required_at_booking && !summary.payment_method_on_profile) throw new Error('SIXT requires a payment method on a customer profile. This anonymous test flow cannot complete that rental.');
}

export function rankOffers(offers, trip) {
  return offers.filter(o => o.passengers_count >= trip.passengers && o.bags_count >= trip.bags)
    .filter(o => !trip.automatic || o.transmission_type === 'automatic')
    .filter(o => !trip.manual || o.transmission_type === 'manual')
    .filter(o => !trip.electric || o.is_electric)
    .filter(o => offerMatchesMake(o, trip.vehicleMake))
    .sort((a, b) => Number(a.price_total?.display_amount?.value ?? Infinity) - Number(b.price_total?.display_amount?.value ?? Infinity));
}

export function decodeMcp(body) {
  if (body.error) throw new Error(body.error.message || 'SIXT could not complete this step.');
  const result = body.result;
  if (!result) throw new Error('SIXT returned an empty response.');
  const content = result.structuredContent || (() => {
    const text = result.content?.find(item => item.type === 'text')?.text;
    try { return JSON.parse(text); } catch { throw new Error(text || 'SIXT returned an unreadable response.'); }
  })();
  if (result.isError || content.error) throw new Error(typeof content.error === 'string' ? content.error : content.message || JSON.stringify(content.error) || 'SIXT could not complete this step.');
  return content;
}

export function offerNotFound(error) {
  return /\bERROR_OFFER_NOT_FOUND\b/i.test(error?.message || '');
}

const sameDisplayedQuote = (original, fresh) => {
  const oldPrice = original.price_total?.display_amount;
  const newPrice = fresh.price_total?.display_amount;
  return oldPrice && newPrice && Boolean(oldPrice.currency_code) && Number.isFinite(Number(oldPrice.value))
    && Number(oldPrice.value) === Number(newPrice.value)
    && oldPrice.currency_code === newPrice.currency_code;
};

export async function createDraftWithOfferRecovery({ offer, offerMatrixId, criteria, getOffers, createBooking }) {
  try {
    return { booking: await createBooking(offerMatrixId), offerMatrixId, offer };
  } catch (error) {
    if (!offerNotFound(error)) throw error;
  }

  if (!criteria) throw new Error('Offer expired. Refresh your matches and choose again.');
  let page = await getOffers(criteria);
  const freshMatrixId = page.offer_matrix_id;
  if (!freshMatrixId) throw new Error('Offer expired. Refresh your matches and choose again.');
  let freshOffer = page.offers?.find(item => item.offer_id === offer.offer_id);
  for (let remaining = 12; !freshOffer && remaining > 0 && page.has_more && Number.isInteger(page.page); remaining--) {
    const next = await getOffers({ ...criteria, offer_matrix_id: freshMatrixId, page: page.page + 1 });
    if (next.offer_matrix_id !== freshMatrixId || next.page !== page.page + 1) break;
    freshOffer = next.offers?.find(item => item.offer_id === offer.offer_id);
    page = next;
  }
  if (!freshOffer || !sameDisplayedQuote(offer, freshOffer)) {
    throw new Error('Offer expired or its price changed. Refresh your matches and choose again.');
  }
  try {
    const booking = await createBooking(freshMatrixId);
    return { booking, offerMatrixId: freshMatrixId, offer: freshOffer };
  } catch (error) {
    if (offerNotFound(error)) throw new Error('Offer expired. Refresh your matches and choose again.');
    throw error;
  }
}
