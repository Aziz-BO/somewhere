# SIXT Somewhere

A mobile-first HackaTUM 2026 prototype: describe a trip, review its essentials, compare a small set of suitable cars, and configure a SIXT test rental.

## Run

Requires Node.js 18.19 or later. No package installation is needed.

From the repository root:

```sh
node server.mjs
```

Open http://localhost:3000. The server binds to all interfaces for local device testing, but WSL/firewall routing may require configuration. A localhost URL on another phone does not point to this computer. Use HTTPS hosting for a reliable shared phone demo and microphone support.

## Enable natural-language interpretation

Copy [.env.example](./.env.example) to `.env` in this directory. Set `LLM_GW_API_KEY` locally to the key provided by SIXT. Restart the server. Do not commit or paste the key into chat.

The key stays on the server. The app calls the challenge gateway using `claude-haiku-5.5` by default; `LLM_MODEL` can override it. Extracted fields are shown for review before searching. If no key is present, the app explicitly uses editable presets and does not claim AI interpretation. The LLM path is implemented but was not live-tested without a key.

## What works

- Responsive interface with trip presets, large controls and browser speech input where supported.
- Live SIXT location discovery, branch selection and filtered car search.
- Deterministic capacity checks and price ranking of the returned offers, with one highlighted result and two alternatives. Ranking is not presented as an LLM decision.
- Draft rental creation, mileage selection, protection with deductibles, optional extras, fictional driver autofill, final summary and terms.
- A short path lets the user explicitly keep the included mileage, no-extra-protection option and no optional extras together. The deductible and current price are visible before choosing this path.
- Confirmation endpoint requires an explicit confirmation, the exact reviewed price, valid consents and complete driver details.
- Server-only booking IDs, short-lived in-memory sessions, same-origin checks, bounded request bodies and per-session request throttling.

The endpoint is the public SIXT stage MCP at `https://hackatum26-mcp-stage.goorange.sixt.com/customer/mcp`. No authentication header is required. Requests use JSON-RPC `tools/call`; current stage responses are JSON.

## Verification

```sh
node --test test/trip.test.mjs
node --check server.mjs
node --check public/app.js
```

Live browser QA on 28 November 2026 reached the final summary for Munich Airport, 5–7 December, with a fictional driver. Search, draft, mileage, protection, extras submission and driver configuration succeeded. A request without explicit confirmation was rejected with HTTP 400. Responsive layout checks found no horizontal overflow at narrow mobile and desktop widths. Browser zoom affected measured CSS viewport widths, so physical-device testing remains necessary.

No reservation was confirmed during development. The final confirmation response and post-booking screen remain unverified against a live successful reservation. Browser microphone permission and the LLM gateway also remain unverified.

## Boundaries of this version

- Same-branch returns only. An airport is prefilled as an editable demo default, not inferred from the user's location.
- Selection is from the returned offer page, not a claim of best value across the entire fleet.
- Vehicle attributes are supplied by the stage API and can contain anomalies. No independent EV range, road suitability or winter-equipment guarantee is made.
- Optional extras currently support one unit of each selected item.
- Drafts expire; restarting the server clears sessions. Refreshing the browser resets the UI. For an expired draft, start a new search.
- No accounts, persistent personal profiles, payments, cancellation UI or production hosting yet. If a stage branch requires a saved payment guarantee, confirmation is blocked.
- MCP calls are spaced at least 1.1 seconds apart across the local process. There is no shared fleet cache or distributed rate limiter. Keep the prototype to a small hackathon audience.
- Do not expose this development server as a production service. Shared hosting needs HTTPS, secure cookies, durable session storage, global throttling, request logging without personal data, and deployment-specific security review.
- Sites publication was not performed because the installed skill's publishing/setup helpers are missing in this environment. No Site registration or publication was attempted.

## Code map

- [server.mjs](./server.mjs): HTTP server, session state, LLM extraction and constrained MCP actions.
- [trip.mjs](./trip.mjs): trip validation, offer ranking, MCP decoding and confirmation guards.
- [public/app.js](./public/app.js): mobile interface and interaction state.
- [public/style.css](./public/style.css): responsive visual system.
- [test/trip.test.mjs](./test/trip.test.mjs): input, ranking and confirmation boundary checks.

## Three-person sprint

| Owner | Responsibility | Concrete completion check |
| --- | --- | --- |
| Product / UX | Test on real phones, reduce typing and shorten the options flow | Three people can reach the review screen without explanation; record completion time and hesitation points |
| AI / integration | Configure the gateway, test varied trip language, add one-way trips and expiry recovery | A fixed set of 15 trip requests produces correct editable fields; missing details are not invented |
| Demo / quality | Challenge alignment, deployment, test reservations/cancellation and pitch | Rehearsed three-minute phone demo, backup recording, working shared HTTPS link and no abandoned test reservations |

## Demo narrative

1. Start with the human problem: “I know the trip I want. I do not know which rental product I need.”
2. On a phone, describe three friends leaving Munich for a weekend with two bags. Use voice only after testing microphone support on that device.
3. Review the extracted essentials, select the actual branch and show a live SIXT match. Explain the capacity and price rationale.
4. Show transparent mileage and protection choices, then the final total and terms. Demonstrate that nothing is confirmed automatically.
5. End with the product direction: the rental adapts to the trip, while the customer keeps control of the commitment.

For first-place competitiveness, the next iteration should reduce the number of separate option screens and prove the AI understanding with real examples. This prototype establishes the live rental foundation; a winning result still depends on a distinct experience, user evidence and delivery. The challenge deck lists creativity, technical complexity, execution, AI nativeness, design/UX and presentation, but marks the criteria as carried over from 2025 and awaiting confirmation. Check that with the SIXT mentors.
