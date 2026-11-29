# SIXT Somewhere

A mobile-first HackaTUM 2026 rental prototype. Describe the trip, swipe between three live car choices, and review one final booking. The orange opening design stays; the long rental funnel is replaced by three main screens.

## Run locally

Requires Node.js 18.19 or later. No dependencies to install.

```sh
cd /mnt/c/lll/hackatum26/somewhere
node server.mjs
```

Open http://localhost:3000. If an earlier server is already running, stop it with **Ctrl+C** in its terminal and run the command again. Backend edits require a restart. `npm run dev` is equivalent when npm is available.

For a separate preview:

```sh
PORT=3001 node server.mjs
```

The server binds to all interfaces. A phone needs the computer's reachable network address, not the phone's own localhost. WSL forwarding/firewall configuration may be needed. Use HTTPS for microphone access from a phone; localhost is the browser's development exception.

## The experience

1. **An idea.** Keep the opening prompt screen. Type a trip or use the bottom-right **+** for a voice note or image.
2. **Three ways to go.** A single large car image, daily and total prices, swipe/arrow controls, and a compact Details toggle. Details replace the image and price block; Trip, Needs and Rental tabs expose editable dates, capacity, preferences, mileage, protection and extras. Choices are drawn from the returned SIXT offer page. When fewer than three fit, the app shows fewer instead of inventing inventory.
3. **One final review.** Driver information and price/terms live in the same booking screen. SIXT's stage flow uses pay on pickup; this app does not collect card details. The exact final total and an explicit confirmation are required before the reservation API runs.

The normal car/details screens fit common portrait phone viewports. Detail forms, longer legal terms and history retain overflow access for large text, unusually short displays and on-screen keyboards; content is never deliberately clipped to enforce a no-scroll claim.

## The + hub

- **Story:** timestamped text, image attachments and recorded audio. Voice playback uses the original recording. A browser speech recognizer supplies a transcript when available; otherwise the customer can type one. Editing replaces that entry and its extracted facts instead of appending a contradictory revision.
- **Trips:** saved confirmed test-reservation snapshots, optional suggestions and mismatch warnings. Changed capacity/preferences can trigger a new live availability search for the reservation's original branch and dates. A selected replacement shows the new base quote and vehicle attributes; the customer can save the proposal for SIXT support.

Context is intentionally not shown in the interface. It is scoped to the optional local username; guests have their own separate browser profile. Facts are stored in a per-user localStorage key and media in a per-user IndexedDB database. Driver email, phone, address and date of birth are not persisted in this context. Signed-in demo users can save fictional driver and address details once in a separate browser-local account profile; these prefill and verify future bookings, and can be edited in Profile settings. Guests still enter them per rental.

The context engine keeps the active rental separate from future preferences. Pickup/return stations, dates, times, passenger count, bags and exact driver age are used only for the current rental. Explicit vehicle and add-on choices—such as electric, automatic, child seat, Wi-Fi or protection—become a future default only after they are validated on two separate rentals. A car choice only softly ranks future offers; it never creates wealth, family or age claims. A direct statement such as “I don't like Fiat 500” creates an immediate model exclusion for that local user; “I like Fiat” prioritizes that make. A later statement about the same target replaces the earlier one, and both lists appear in the admin profile.

Unrequested child seats are off by default. A red × means **not requested**, not “this customer has no children.” Baby, child and booster seat preferences are distinguished when stated. Extras are one unit per selected charge code; check the actual seat suitability with the provider.

## Enable AI text and image reading

Copy [.env.example](./.env.example) to `.env.local`, set the provided `LLM_GW_API_KEY`, and restart. Keep the key local and out of Git. `LLM_MODEL` defaults to `azure/gpt-6-luna`, the SIXT gateway identifier for GPT-6 Luna. Shell settings override `.env.local`, which overrides `.env`. The chosen model must accept image input for screenshots.

The server uses the SIXT LLM gateway to extract explicit trip fields. Images are sent only when submitted in the hub. A cancellation screenshot can supply departure city, destination, date and time, followed by an editable review. The arrival city is not silently substituted as rental pickup. One-way rentals are not implemented; the return branch remains the pickup branch.

Without the key, basic matching handles explicit counts, common preferences, a limited set of pickup city names and ISO dates. It does not claim general language or document understanding. Screenshot and PDF uploads still work, but unread trip details must be entered by the customer. With the key, the app reads the first two PDF pages as an image plus text from up to three pages, proposes the ticket route and departure day, and asks for missing rental details below the prompt. Ticket arrival time is not treated as the rental return time. Voice recording does not require the gateway; automatic transcription depends on browser support and permissions and may use the browser vendor's speech service. Recording is capped at 60 seconds; images and PDFs are limited to 3 MB.

## Age quotes and eligibility

Each car displays a visible age badge, such as **21+** or **25+**. After the customer chooses a car, the app asks one focused question: whether the driver meets that car's minimum age. The resulting age range is saved in that browser-user profile and used to request suitable alternatives. The app does not ask for an age before the customer has chosen a car.

SIXT staging does not consistently expose a verified minimum for every offer. The prototype uses an explicit provider rule where available, otherwise a conservative 21+/25+ category rule; SIXT's final driver check remains authoritative. At checkout, a birth date that gives a different age at pickup triggers a fresh quote. SIXT’s category and licence rules apply at pickup. [SIXT rental information for Germany](https://www.sixt.com/car-rental/germany/).

## Reservation changes and swap demo

The challenge MCP supports searching and creating bookings, but has no vehicle-change endpoint, booked-fleet lookup, authenticated customer directory or swap messaging. **Saved replacement proposals do not modify or cancel an existing reservation.** Base quotes exclude optional extras and modification fees; the final replacement total requires the provider's change process. Saved reservations are local snapshots and are not automatically synchronized with later changes made elsewhere.

The Trips tab contains an explicitly labeled **two-customer demo**:

1. Seed simulated bookings: your compact car and another customer's larger estate, for matching dates and pickup branch.
2. A new five-person/four-bag requirement no longer fits the compact. Check real available cars, or explicitly simulate a sold-out fleet.
3. Propose a mutually suitable swap between opted-in demo bookings.
4. Confirm sending the demo request. Switch to **Customer 2** to accept or decline.
5. Acceptance rechecks suitability and swaps only the local simulated cars and illustrative prices. Real SIXT bookings and real people are never contacted or changed.

Current SIXT guidance says vehicle-category changes go through live chat, while many date/location/extras changes can be managed online: [official booking-change guidance](https://www.sixt.com/help-center/sections/change-or-modify-a-booking/). Age conditions vary: [official Germany rental overview](https://www.sixt.com/car-rental/germany/). These sources were checked on 28 November 2026.

## Verification

```sh
node --test
node --check server.mjs
node --check public/app.js
```

The 15 automated tests cover trip validation, capacity ranking, MCP errors, exact-price confirmation, required consents and payment guarantees; evidence replacement, age intervals/birthdays, explicit extraction, preference ranking, mismatches, mutually suitable swaps and recipient-only responses.

Live browser QA reached the final SIXT summary for Munich Airport, 5–7 December 2026, using a fictional driver. Declining 25+ and confirming 23+ changed the returned base total from 53.98 EUR to 83.97 EUR in that test. No reservation was confirmed. Changing protection also produced a live final quote with the selected package and deductible. Changing the fictional birth date forced a fresh exact-age search before booking. History persistence and editing, upload fallback, saved replacement proposals, and simulated request/acceptance were exercised. Trip, Needs and Rental panels had no page or panel overflow in measured CSS viewports of 288×640, 312×675, 360×800 and 1152×800. Browser zoom means these differ from the requested emulation sizes; a physical-phone check remains necessary. Physical microphone capture, AI gateway responses and live successful final confirmation still need their respective permissions/key/explicit test approval.

## Integration and boundaries

- Public SIXT stage MCP: `https://hackatum26-mcp-stage.goorange.sixt.com/customer/mcp`; no authentication header required by the challenge.
- Server-only draft IDs, expiring cookie sessions, same-origin checks, bounded bodies and rate limiting. MCP starts are spaced at least 1.1 seconds apart.
- Sessions and unconfirmed drafts expire or are lost on server restart. Browser refresh preserves the signed-in user's local context and confirmed snapshots, but starts a new search flow.
- Actual model, colour and road suitability are not guaranteed. Vehicle data comes from the stage feed and can contain inconsistencies.
- A required payment guarantee without a saved profile payment method blocks confirmation.
- Local prototype only. Production needs authenticated profiles, durable server storage, HTTPS, fleet/modification integrations and real notification delivery. Sites hosting was not used because the installed plugin's setup/publishing helpers are unavailable in this environment.

## Code

- [server.mjs](./server.mjs): guarded MCP operations, optional text/vision extraction, age re-quote enforcement and static server.
- [trip.mjs](./trip.mjs): trip validation, filtering, MCP decoding and final confirmation guards.
- [public/app.js](./public/app.js): the three-screen experience, per-user local profile handling, age confirmation, media capture, history and explicitly simulated swap flow.
- [public/context.js](./public/context.js): deterministic context replay, extraction, ranking, age and swap rules, shared with tests.
- [public/storage.js](./public/storage.js): per-user browser persistence and attachment storage.
- [public/style.css](./public/style.css): responsive viewport layout and accessible overflow fallbacks.
- [test/context.test.mjs](./test/context.test.mjs) and [test/trip.test.mjs](./test/trip.test.mjs): core logic and commitment boundaries.
