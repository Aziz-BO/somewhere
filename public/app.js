const $ = (selector) => document.querySelector(selector);
const app = $('#app');
const escape = (value = '') => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (value) => typeof value === 'object' && value ? value.display_amount ? new Intl.NumberFormat('en-DE', { style: 'currency', currency: value.display_amount.currency_code || 'EUR' }).format(value.display_amount.value) : escape(value.formatted || value.amount || JSON.stringify(value)) : escape(value || 'Included');
const dateString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const pickup = new Date(); pickup.setDate(pickup.getDate() + ((6 - pickup.getDay() + 7) % 7 || 7));
const dropoff = new Date(pickup); dropoff.setDate(dropoff.getDate() + 2);
const state = { screen: 'home', ai: false, text: '', trip: { pickup: 'Munich Airport', pickupDate: dateString(pickup), returnDate: dateString(dropoff), pickupTime: '10:00', returnTime: '10:00', passengers: 3, bags: 2, age: 25, automatic: false, electric: false }, location: null };
const micIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" stroke="currentColor" stroke-width="1.7"/><path d="M6 11v1a6 6 0 0 0 12 0v-1M12 18v3M9 21h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const carImage = 'https://www.sixt.com/fileadmin2/files/global/sideview/user_upload/fleet/png/752x500/vw-id7-stationwagon-grey-2025.png';
const presets = {
  mountains: { text: 'Three friends. Two bags. A weekend in the mountains, leaving from Munich.', passengers: 3, bags: 2 },
  family: { text: 'A family weekend away from Munich. Four people, three bags, and an automatic please.', passengers: 4, bags: 3, automatic: true },
  electric: { text: 'An electric escape from Munich for two. One bag, no rush.', passengers: 2, bags: 1, electric: true },
};

async function api(path, body) {
  const response = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
  return result;
}
function toast(message) { $('#toast').textContent = message; $('#toast').hidden = false; clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => $('#toast').hidden = true, 10000); }
async function busy(title, task) {
  if ($('.loading')) return;
  const overlay = document.createElement('div'); overlay.className = 'loading'; overlay.setAttribute('role', 'status');
  overlay.innerHTML = `<div class="spinner"></div><h2>${escape(title)}</h2><p>Checking with SIXT. This can take a few seconds.</p>`;
  document.body.append(overlay); app.inert = true;
  try { await task(); } catch (error) { toast(error.message); } finally { overlay.remove(); app.inert = false; }
}
function show(screen) { state.screen = screen; render(); window.scrollTo({ top: 0, behavior: 'instant' }); const title = app.querySelector('h1'); if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); } }
function progress(step) { return `<div class="progress" aria-label="Step ${step} of 4">${[1,2,3,4].map(n => `<i class="${n <= step ? 'done' : ''}"></i>`).join('')}</div>`; }
function page(title, subtitle, step = 1, back = 'home') { return `<section class="page"><button class="back" data-screen="${back}">Back</button>${progress(step)}<h1 class="page-title">${title}</h1><p class="muted">${subtitle}</p>`; }
function field(label, name, type = 'text', value = '', extra = '') { return `<label class="form-field">${label}<input name="${name}" type="${type}" value="${escape(value)}" ${extra}></label>`; }
function termText(text = '') {
  return escape(text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label, href) => {
    try {
      const url = new URL(href.replace(/&amp;/g, '&'), 'https://www.sixt.com');
      if (url.protocol !== 'https:') return label;
      return `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    } catch { return label; }
  });
}
function summaryDetails(s) {
  const driver = s.driver || {};
  const extras = s.add_ons || [];
  return `<div class="summary-row"><span>Mileage</span><strong>${escape(s.mileage_plan?.label || 'See rental terms')}</strong></div><div class="summary-row"><span>Protection</span><strong>${escape(s.protection?.name || 'See rental terms')}</strong></div><div class="summary-row"><span>Extras</span><strong>${extras.length ? extras.map(x => escape(x.name || x.title)).join(', ') : 'None selected'}</strong></div><details><summary>Driver details</summary><p>${escape(driver.first_name)} ${escape(driver.last_name)}<br>${escape(driver.email)}<br>${escape(driver.phone_number)}<br>${escape(driver.date_of_birth)}<br>${escape(driver.address)}</p></details><details><summary>Price breakdown</summary>${(s.price_breakdown || []).map(group => (group.lines || []).map(line => `<div class="summary-row"><span>${escape(line.description)}</span><strong>${money({display_amount:{value:line.amount,currency_code:line.currency}})}</strong></div>`).join('')).join('')}</details>`;
}
function imageFor(offer) { const src = offer.vehicle_images_v2?.[0]?.images?.[0]?.medium_url; return src?.startsWith('https://www.sixt.com/') ? src : carImage; }
function optionsIn(data, keys) { for (const key of keys) if (Array.isArray(data?.[key])) return data[key]; return []; }

function render() {
  const screens = { home, trip, offers, mileage, protection, extras, driver, summary, success };
  app.innerHTML = screens[state.screen]();
  bind();
}
function home() {
  return `<section class="hero"><div class="hero-copy"><div class="eyebrow">Less rental. More living.</div><h1>Go live<br>a little.</h1><p>The plans are yours.<br>Finding the right car is on us.</p><form id="intent-form" class="trip-composer"><label class="sr-only" for="intent">Tell us about your trip</label><textarea id="intent" placeholder="Three friends, a weekend in the mountains, two bags…" maxlength="1500">${escape(state.text)}</textarea><div class="composer-bottom"><button type="button" class="voice" id="voice" aria-label="Dictate your trip">${micIcon}</button><button class="primary" type="submit">Find my way</button></div></form><div class="suggestions" aria-label="Try a trip idea"><button data-preset="mountains">Mountain weekend</button><button data-preset="family">Family escape</button><button data-preset="electric">Go electric</button></div><p class="voice-note">${state.ai ? 'Describe your trip. Review every detail before booking.' : 'Start with a trip idea. Your dates and preferences stay editable.'}</p></div><div class="hero-art" aria-hidden="true"><div class="sun"></div><div class="mountain back"></div><div class="mountain"></div><div class="road"></div><img src="${carImage}" alt=""><div class="art-caption">A little further.<br>A lot more possibility.</div></div></section><section class="intro-note"><p><strong>Your trip, understood.</strong>Space for your people. Room for your plans.</p><p><strong>You’re always in control.</strong>Clear options. A final price to review. Pay at pickup.</p></section>`;
}
function trip() {
  const t = state.trip;
  return `${page('A few details.<br>A better getaway.', 'Check the essentials. We’ll find cars that fit your trip.')}${state.text ? `<div class="info">“${escape(state.text)}”</div>` : ''}${state.interpretNote ? `<p class="micro">${escape(state.interpretNote)}</p>` : ''}<div class="card"><label class="form-field" for="location-query">Where are you picking up?</label><div class="search-row"><input id="location-query" value="${escape(t.pickup)}" placeholder="City, airport or station" autocomplete="off"><button class="secondary" id="find-locations">Find</button></div><div id="locations" class="location-list">${state.location ? `<div class="selected-location"><strong>${escape(state.location.title)}</strong><div class="micro">${escape(state.location.formatted_address)}</div></div>` : '<p class="micro">Search and select your pickup branch. Return is at the same branch for this prototype.</p>'}</div></div><form id="trip-form"><div class="card"><div class="form-grid">${field('Pickup date', 'pickupDate', 'date', t.pickupDate, `required min="${dateString(new Date())}"`)}${field('Return date', 'returnDate', 'date', t.returnDate, 'required')}${field('Pickup time', 'pickupTime', 'time', t.pickupTime, 'required')}${field('Return time', 'returnTime', 'time', t.returnTime, 'required')}${field('People', 'passengers', 'number', t.passengers, 'required min="1" max="9" inputmode="numeric"')}${field('Bags', 'bags', 'number', t.bags, 'required min="0" max="20" inputmode="numeric"')}${field('Driver age', 'age', 'number', t.age, 'required min="18" max="99" inputmode="numeric"')}</div><label class="check"><input type="checkbox" name="automatic" ${t.automatic ? 'checked' : ''}>Automatic transmission</label><label class="check"><input type="checkbox" name="electric" ${t.electric ? 'checked' : ''}>Electric cars only</label></div><div class="action-row"><p class="micro">Prices come directly from SIXT’s test system.</p><button class="primary orange">Show my matches</button></div></form></section>`;
}
function offers() {
  const list = state.search.offers;
  const t = state.trip;
  const first = list[0];
  return `<section class="page wide"><button class="back" data-screen="trip">Edit trip</button>${progress(2)}<div class="step-label">Made for your plans</div><h1 class="page-title">${first ? 'Your getaway starts here.' : 'Let’s adjust the plan.'}</h1><div class="trip-strip"><span>${escape(state.location.title)}</span><span>${escape(t.pickupDate)} to ${escape(t.returnDate)}</span><span>${t.passengers} people · ${t.bags} bags</span></div>${!first ? '<div class="card no-results"><h2>No matching cars this time.</h2><p>Try different dates, fewer bags or another branch.</p><button class="primary" data-screen="trip">Adjust my trip</button></div>' : `<div class="offer-layout"><article class="offer-card"><div class="offer-visual"><span class="badge">YOUR BEST-VALUE MATCH</span><img src="${escape(imageFor(first))}" alt="${escape(first.title)}"></div><div class="offer-details"><h2>${escape(first.title)}</h2><p class="micro">${escape(first.subtitle)} · Specific model not guaranteed</p><div class="specs"><span>${first.passengers_count} seats</span><span>${first.bags_count} bags</span><span>${escape(first.transmission_display)}</span>${first.is_electric ? '<span>Electric</span>' : ''}</div><div class="reason">Room for ${t.passengers === 1 ? 'you' : `all ${t.passengers} of you`} and ${t.bags} ${t.bags === 1 ? 'bag' : 'bags'}. The lowest-priced option in your returned matches${t.automatic ? ', with the automatic you asked for' : ''}.</div><div class="price-row"><div class="price">${money(first.price_total)} <small>trip total</small></div><span class="micro">${money(first.price_per_day)} / day</span></div><button class="primary" data-offer="${escape(first.offer_id)}">Make this my ride</button><p class="micro">Protection and extras reviewed next. Final total before confirmation.</p></div></article><aside class="alternatives"><h3>A little more choice</h3>${list.slice(1, 3).map(o => `<article class="alternative"><div><h3>${escape(o.title)}</h3><p class="muted">${o.passengers_count} seats · ${o.bags_count} bags</p><p>${money(o.price_total)} total</p><p class="micro">${escape(o.transmission_display)}${o.is_electric ? ' · Electric' : ''}</p></div><img src="${escape(imageFor(o))}" alt="${escape(o.title)}"><button class="secondary" data-offer="${escape(o.offer_id)}">Choose this car</button></article>`).join('')}<p class="micro">Showing ${Math.min(3, list.length)} of ${list.length} returned matches. All vehicles are “or similar.”</p></aside></div>`}</section>`;
}
function essentialsChoice() {
  const plan = state.booking?.mileage_plans?.find(p => p.is_selected);
  const protection = state.booking?.packages?.find(p => p.price === 0 && /no extra protection/i.test(p.name));
  return plan && protection ? { plan, protection } : null;
}
function mileage() {
  const essentials = essentialsChoice();
  const quick = essentials ? '<div class="card essentials"><div class="eyebrow">Keep it simple</div><h3>The essentials, ready to go.</h3><p>' + escape(essentials.plan.title) + ' · ' + escape(essentials.plan.description) + '</p><p><strong>' + escape(essentials.protection.name) + '</strong><br>' + escape(essentials.protection.deductible_text) + '</p><p>No optional extras. Review the final price before confirming.</p><div class="price-row"><strong class="price">' + escape(state.booking.total_price) + '</strong><span class="micro">current trip total</span></div><button class="primary full-width" id="keep-essentials">Keep these options</button></div><h3>Or make it yours</h3>' : '';
  const plans = optionsIn(state.mileage, ['plans', 'mileage_plans', 'options']);
  return `${page('Make it your trip.', 'Keep the essentials or tailor the details.', 3, 'offers')}${quick}<form id="mileage-form"><div class="card">${state.mileage.auto_selected ? '<h3>Your mileage is already included.</h3><p>SIXT selected the only available mileage plan for this car.</p>' : ''}${plans.map((p, i) => `<label class="option"><input type="radio" name="plan" value="${escape(p.plan_number)}" ${i === 0 ? 'checked' : ''} required><span class="option-body"><strong>${escape(p.title || p.name || 'Mileage plan')}</strong><p>${escape(p.description || '')}</p></span><span class="option-price">${escape(p.price_label || 'Included')}</span></label>`).join('')}</div><button class="primary orange full-width" ${!state.mileage.auto_selected && !plans.length ? 'disabled' : ''}>Continue to protection</button></form></section>`;
}
function protection() {
  const packages = optionsIn(state.protection, ['packages', 'protection_packages', 'options']);
  return `${page('Peace of mind.<br>Your choice.', 'Compare protection and the amount you may be responsible for.', 3, 'mileage')}<form id="protection-form"><div class="card">${packages.map((p, i) => `<label class="option"><input type="radio" name="package" value="${escape(p.id)}" ${i === 0 ? 'checked' : ''} required><span class="option-body"><strong>${escape(p.name)}</strong><p>${escape((p.features || []).join(' · '))}</p><p><strong>${escape(p.deductible_text || '')}</strong></p></span><span class="option-price">${escape(p.price_label || 'See final total')}</span></label>`).join('')}</div><button class="primary orange full-width" ${!packages.length ? 'disabled' : ''}>Continue with my choice</button></form></section>`;
}
function extras() {
  const list = optionsIn(state.extras, ['addons', 'add_ons']);
  const relevant = /family/i.test(state.text) ? ['CS','BS','BO','AD'] : /mountain/i.test(state.text) ? ['AD','SR','SC','UF'] : ['AD','NG','UF'];
  const sorted = [...list].sort((a,b) => Number(relevant.includes(b.charge_code)) - Number(relevant.includes(a.charge_code)));
  const option = p => `<label class="option"><input type="checkbox" name="extra" value="${escape(p.charge_code)}"><span class="option-body"><strong>${escape(p.name || p.title)}</strong><p>${escape(p.price_label)}</p></span></label>`;
  return `${page('The little things,<br>covered.', 'Only add what you need. Every extra is optional.', 3, 'protection')}<form id="extras-form"><div class="card"><h3>Worth a look for your trip</h3>${sorted.slice(0,4).map(option).join('')}<details><summary>See all other extras</summary>${sorted.slice(4).map(option).join('')}</details></div><button class="primary orange full-width">Continue to driver details</button></form></section>`;
}
function driver() {
  return `${page('Who’s taking the wheel?', 'These details are sent to SIXT to prepare your rental.', 3, 'extras')}<div class="test-banner">Test environment. Use made-up details. No payment is taken.</div><form id="driver-form"><div class="card"><button class="text-button" id="fill-test" type="button">Fill fictional demo driver</button><div class="form-grid">${field('First name', 'first_name', 'text', '', 'required autocomplete="given-name"')}${field('Last name', 'last_name', 'text', '', 'required autocomplete="family-name"')}${field('Email', 'email', 'email', '', 'required autocomplete="email"')}${field('Phone with country code', 'phone_number', 'tel', '', 'required autocomplete="tel" placeholder="+49…"')}${field('Date of birth', 'date_of_birth', 'date', '', 'required autocomplete="bday"')}${field('Street and number', 'street', 'text', '', 'autocomplete="street-address"')}${field('City', 'city', 'text', '', 'autocomplete="address-level2"')}${field('Postal code', 'zip_code', 'text', '', 'autocomplete="postal-code"')}${field('Country code', 'country_code', 'text', 'DE', 'maxlength="2" autocomplete="country"')}${field('Tax ID (only if required)', 'tax_id')}</div></div><div class="info">We’ll show the final price and rental terms next. Nothing is reserved until you confirm.</div><button class="primary orange full-width">Review my rental</button></form></section>`;
}
function summary() {
  const s = state.summary;
  const terms = optionsIn(s, ['terms', 'consents']);
  return `${page('One last look.<br>Then you’re off.', 'Review your price, driver details and rental terms.', 4, 'driver')}<div class="test-banner">This confirms a SIXT test reservation. Nothing is charged; the payment plan is pay at pickup.</div><div class="card"><h3>${escape(state.selected.title)}</h3><p class="micro">Or similar</p><div class="summary-row"><span>Pickup & return</span><strong>${escape(state.location.title)}</strong></div><div class="summary-row"><span>Pickup</span><strong>${escape(state.trip.pickupDate)} · ${escape(state.trip.pickupTime)}</strong></div><div class="summary-row"><span>Return</span><strong>${escape(state.trip.returnDate)} · ${escape(state.trip.returnTime)}</strong></div><div class="summary-row"><span>Driver</span><strong>${escape(s.driver?.first_name)} ${escape(s.driver?.last_name)}</strong></div><div class="summary-total"><span>Final rental total</span><span class="price">${escape(s.total_price)}</span></div><p class="micro">Pay at pickup · Final amount returned by SIXT</p>${summaryDetails(s)}</div><form id="confirm-form"><div class="card"><h3>The rental terms</h3>${terms.map((term, index) => term.confirmation === 'none' ? `<p class="terms-text">${termText(term.text || term.description || term.title)}</p>` : `<label class="check"><input type="${['text_message_v2', 'no_text_message'].includes(term.type) ? 'radio' : 'checkbox'}" name="${['text_message_v2', 'no_text_message'].includes(term.type) ? 'sms' : `consent-${index}`}" value="${escape(term.consent_id)}" ${term.confirmation === 'required' || term.required ? 'required' : ''}><span class="terms-text">${termText(term.text || term.description || term.title || term.type)}</span></label>`).join('')}${!terms.length ? '<p class="info warning">No rental terms were returned. Confirmation is unavailable. Please start a new search.</p>' : ''}</div><label class="check"><input type="checkbox" id="explicit-confirm" required><span>I have reviewed the complete rental details and agree to confirm this test reservation for <strong>${escape(s.total_price)}</strong>.</span></label><button class="primary orange full-width" ${!terms.length || s.missing_driver_fields?.length ? 'disabled' : ''}>Confirm test reservation</button></form></section>`;
}
function success() {
  const c = state.confirmation;
  return `${page('Your next story<br>has a start.', 'Your SIXT test reservation was confirmed.', 4, 'home')}<div class="card"><div class="success-mark" aria-hidden="true">✓</div><h3>${escape(state.selected.title)}</h3><p>${escape(state.location.title)}<br>${escape(state.trip.pickupDate)} to ${escape(state.trip.returnDate)}</p><div class="reference">${escape(c.reservation_id || c.reservation_number || c.confirmation_number || 'Confirmed')}</div><p class="micro">Keep your reservation number and fictional driver details. The challenge asks teams to cancel test reservations when finished.</p><p class="micro">${escape(c.message || "Pay at pickup. This is a test reservation.")}</p></div><button class="secondary full-width" data-screen="home">Plan another escape</button></section>`;
}

function bind() {
  if (state.screen === 'driver' && state.driver) for (const [key, value] of Object.entries(state.driver)) { const input = app.querySelector('[name="' + key + '"]'); if (input) input.value = value; }
  app.querySelectorAll('[data-screen]').forEach(button => button.onclick = () => show(button.dataset.screen));
  app.querySelectorAll('[data-preset]').forEach(button => button.onclick = () => {
    const preset = presets[button.dataset.preset]; state.text = preset.text;
    Object.assign(state.trip, { automatic: false, electric: false }, preset);
    $('#intent').value = state.text; $('#intent').focus();
  });
  $('#intent-form')?.addEventListener('submit', event => {
    event.preventDefault(); state.text = $('#intent').value.trim();
    busy('Making sense of your plans', async () => {
      if (state.text && state.ai) {
        const result = await api('interpret', { text: state.text });
        if (result.available) { Object.assign(state.trip, result.trip); state.interpretNote = 'Trip details suggested by AI. Check every field before searching.'; }
        else state.interpretNote = result.reason || 'The trip assistant is unavailable. Enter your details below.';
      } else state.interpretNote = 'AI interpretation is not configured yet. These are editable demo defaults; check them against your plans.';
      show('trip');
    });
  });
  $('#voice')?.addEventListener('click', dictate);
  $('#find-locations')?.addEventListener('click', () => busy('Finding your starting point', async () => {
    state.trip.pickup = $('#location-query').value.trim();
    state.location = null;
    const result = await api('locations', { query: state.trip.pickup });
    renderLocations(result.suggestions || []);
  }));
  $('#location-query')?.addEventListener('input', () => { state.location = null; $('#locations').innerHTML = '<p class="micro">Search again to select a branch for this location.</p>'; });
  $('#trip-form')?.addEventListener('submit', event => {
    event.preventDefault();
    if (!state.location) { toast('Find and select your SIXT pickup branch first.'); $('#find-locations').focus(); return; }
    const form = new FormData(event.target);
    Object.assign(state.trip, Object.fromEntries(form), { automatic: form.has('automatic'), electric: form.has('electric'), pickup: state.location.title });
    busy('Finding the cars that fit', async () => { state.search = await api('search', state.trip); show('offers'); });
  });
  app.querySelectorAll('[data-offer]').forEach(button => button.onclick = () => busy('Getting your rental options', async () => {
    state.selected = state.search.offers.find(o => o.offer_id === button.dataset.offer);
    const result = await api('draft', { offerId: button.dataset.offer }); state.booking = result.booking; state.mileage = result.mileage;
    show('mileage');
  }));
  $('#keep-essentials')?.addEventListener('click', () => busy('Preparing your essentials', async () => {
    const choice = essentialsChoice();
    state.protection = await api('mileage', { plan: choice.plan.plan_number });
    if (!state.protection.packages?.some(p => p.id === choice.protection.id && p.price === 0)) { show('protection'); toast('The protection options changed. Please review them.'); return; }
    state.extras = await api('protection', { packageId: choice.protection.id });
    await api('extras', { codes: [] });
    show('driver');
  }));
  $('#mileage-form')?.addEventListener('submit', event => {
    event.preventDefault(); const plan = new FormData(event.target).get('plan');
    busy('Checking your protection options', async () => { state.protection = await api('mileage', { plan }); show('protection'); });
  });
  $('#protection-form')?.addEventListener('submit', event => {
    event.preventDefault(); const packageId = new FormData(event.target).get('package');
    busy('Updating your rental', async () => { state.extras = await api('protection', { packageId }); show('extras'); });
  });
  $('#extras-form')?.addEventListener('submit', event => {
    event.preventDefault(); const codes = new FormData(event.target).getAll('extra');
    busy('Updating your extras', async () => { await api('extras', { codes }); show('driver'); });
  });
  $('#fill-test')?.addEventListener('click', () => {
    const values = { first_name: 'Alex', last_name: 'Demo', email: 'alex.demo@example.com', phone_number: '+4915112345678', date_of_birth: '1995-06-15', street: 'Teststrasse 1', city: 'Munich', zip_code: '80331', country_code: 'DE' };
    for (const [key, value] of Object.entries(values)) $(`[name="${key}"]`).value = value;
  });
  $('#driver-form')?.addEventListener('submit', event => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.target)); state.driver = data;
    busy('Preparing your final summary', async () => {
      const result = await api('driver', data);
      if (result.driver.missing_driver_fields?.length || result.summary?.missing_driver_fields?.length) { toast(`Please complete: ${(result.driver.missing_driver_fields || result.summary.missing_driver_fields).join(', ')}`); return; }
      state.summary = result.summary; show('summary');
    });
  });
  $('#confirm-form')?.addEventListener('submit', event => {
    event.preventDefault(); if (!$('#explicit-confirm').checked) return;
    const consents = Array.from(new FormData(event.target).values());
    busy('Confirming your test reservation', async () => { state.confirmation = await api('confirm', { confirmed: true, price: state.summary.total_price, consents }); show('success'); });
  });
}

function renderLocations(suggestions) {
  const container = $('#locations');
  container.innerHTML = suggestions.length ? suggestions.map((entry, index) => {
    const location = entry.location || entry;
    return `<button class="location-option" data-location-index="${index}"><strong>${escape(location.title || location.name)}</strong><span>${escape(location.formatted_address || location.type || 'Select location')}</span></button>`;
  }).join('') : '<p class="micro">No branches found. Try an airport or a nearby city.</p>';
  container.querySelectorAll('[data-location-index]').forEach(button => button.onclick = () => busy('Checking the branch', async () => {
    const entry = suggestions[Number(button.dataset.locationIndex)]; const location = entry.location || entry;
    const result = await api('location', { id: location.location_id || location.id });
    if (result.is_branch) {
      state.location = result;
      container.innerHTML = `<div class="selected-location"><strong>${escape(result.title)}</strong><div class="micro">${escape(result.formatted_address)}</div></div>`;
    } else renderLocations(result.branches || result.locations || result.suggestions || []);
  }));
}
function dictate() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { toast('Voice input is not supported in this browser. Use your keyboard’s microphone or type your trip.'); $('#intent').focus(); return; }
  const recognition = new Speech(); recognition.lang = 'en-US'; recognition.interimResults = false;
  const button = $('#voice'); button.textContent = '●'; button.disabled = true;
  recognition.onresult = event => { $('#intent').value = event.results[0][0].transcript; state.text = $('#intent').value; };
  recognition.onerror = () => toast('Could not hear you. You can type your trip or use your keyboard’s microphone.');
  recognition.onend = () => { button.innerHTML = micIcon; button.disabled = false; };
  try { recognition.start(); } catch { button.disabled = false; button.innerHTML = micIcon; toast('Voice input is unavailable. Please type your trip.'); }
}
fetch('/api/health').then(r => r.json()).then(data => { state.ai = data.ai; if (state.screen === 'home') render(); }).catch(() => toast('Cannot reach the app server. Please refresh.'));
render();
