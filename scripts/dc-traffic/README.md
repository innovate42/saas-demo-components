# dc-traffic

Generates realistic visits, funnel drop-off and invoice orders on the DC Thomson demo shops, so the Limio analytics deck has visits, devices, channels, A/B checkout split and orders to show.

- **Beano shop**: `https://saas-dev-shop.prod.limio.com/dc-beano` (region tabs, Subscription/One-off toggle, `article.dcot-card` > `button.dcot-cta`). The CTA creates the basket and goes to checkout (`/dc-checkout` splits to `/dc-beano-checkout` (A) or `/dc-beano-checkout-b` (B)).
- **DC Thomson Shop**: `https://saas-dev-demo-shop.prod.limio.com/dc-shop` (title grid `a.dctg-card` to `/dc-title?title=<slug>`, "Add to basket", sticky `.dcbb` "Go to checkout" to `/dc-shop-checkout`).

Every session gets a fresh browser context (no shared cookies), so each one counts as a separate visit. Payment is **invoice only**: the script never touches card fields, and if the invoice radio is missing it leaves without submitting.

## Requirements

Node 18 or later. Playwright is loaded from the npx cache (`/Users/amaurydeclossetlimio/.npm/_npx/9833c18b2d85bc59/node_modules/playwright`). Override it with `PLAYWRIGHT_PATH=...`. If that Playwright expects a newer browser build than the one installed, the script falls back to the newest `chromium_headless_shell-*` in `~/Library/Caches/ms-playwright`. Set `CHROMIUM_PATH=...` to force a binary. You don't need to install anything.

## Run

```bash
cd scripts/dc-traffic

# 1. Preview the plan. No network requests at all.
node index.mjs --dry-run --sessions 200 --seed 42

# 2. Check the pages are live. Prints status codes, what the page renders, and the checkout field names if a form shows.
node index.mjs --probe
node index.mjs --probe --deep     # also clicks through to checkout (creates a basket, never an order) to list the real field names

# 3. Generate traffic. Real orders are created on saas-dev.
node index.mjs --live --sessions 60 --concurrency 3
```

A run without `--live`, `--dry-run` or `--probe` refuses to start (exit 2).

## Flags

| flag | default | meaning |
|---|---|---|
| `--dry-run` | | Print the planned sessions as CSV, plus a planned funnel summary. Makes no network requests. |
| `--probe` | | Load each entry and checkout URL (plain GET plus headless browser), print status, tabs, cards and CTA labels, and the form fields if a form renders. |
| `--deep` | | With `--probe`: add one offer to the basket and open checkout, to list the real form fields. |
| `--live` | | Required for a real run. |
| `--sessions N` | 20 | Number of sessions. |
| `--concurrency C` | 3 | Parallel browser contexts. |
| `--base URL` | | Override the origin for every site, or per site: `--base beano=https://x,shop=https://y`. |
| `--site beano\|shop` | all | Run one site only. |
| `--seed N` | time-based | Makes the plan reproducible. The same seed gives the same sessions. |
| `--max-orders N` | `safety.maxOrdersPerRun` (40) | Hard cap on submitted orders per run. Sessions past the cap leave at the submit step. |
| `--headed` | | Show the browser. |
| `--screenshots` | | Save a full-page PNG to `out/shots/` when a session errors. |
| `--config path` | `./config.json` | Use another config file. |
| `--out dir` | `./out` | Where the CSV and field dumps go. |
| `--verbose` | | Extra logging. |

## Output

- `out/run-<timestamp>.csv`: one line per session, with these columns: `time, n, site, device, browser, channel, utm_source, utm_campaign, entry, entryStatus, intent, reachedCheckout, filledDetails, submitted, orderComplete, variant (A/B from the checkout URL), basketItems, country, email, finalUrl, durationMs, error`.
- `out/fields-<timestamp>.json`: the checkout form's controls (name, id, type, label, select options). This is written the first time a run reaches checkout. The same list is printed to the console so you can adjust `checkout.fields`.
- A summary at the end, by site, channel and device.

## What a session does

1. **Device**: desktop 50% / phone 45% / tablet 5%. Each device has a matching UA, viewport, touch and DPR: Chrome, Safari, Edge or Firefox on desktop; iPhone Safari, Android Chrome or Instagram in-app on phone (the in-app UA is only used with `utm_source=instagram`).
2. **Channel**: email (`newsletter / email / newsletter_2026-12-0x`), paid_social (`facebook|instagram / paid_social`, with an l.facebook.com or l.instagram.com referer), onsite (`beano.com / banner`, beano.com referer), or untagged (no UTM). Each channel has a `convMultiplier`: paid social converts worst, email and onsite best.
3. **Funnel** (decided up front, so `--dry-run` shows the shape a live run aims for):
   - Reach checkout: `reachCheckout` × channel multiplier (base 27%).
   - Fill details: about 70% of those.
   - Submit: about 55% of those.
   - Non-checkout sessions either bounce after the first view (45%) or browse: switch tabs, toggle One-off, open a title, and on the shop sometimes add to the basket and leave.
   - About half of checkout visitors who don't fill in their details type their email and name, then leave.
4. **Beano**: the visitor picks a region tab (UK/Europe/RoW/Digital), and their address follows the region (EU or RoW addresses for those tabs). They sometimes toggle One-off, then pick a card (the Recommended one half the time).
5. **Shop**: the visitor picks a title by weight (`shop.titleWeights`, matched against the card href). Mixed baskets (30% of checkout sessions) also add Beano, People's Friend and the Annual, then use "Go to checkout".
6. **Checkout**: fill email (`dc.demo+<ms><n>@example.com`), title (select), first and last name, country (before the address, because the address block can re-render), address line 1 (Loqate is hidden with CSS and dismissed with Escape), line 2, city, postcode and phone. If a country isn't offered, the visitor falls back to a UK address. State, county and region fields are never filled: free-text Bundesland breaks the Salesforce sync. Then a native `.click()` on `input[type=radio][value="invoice"]` and on `input[name="customerDetails.terms"]`, a second fill pass for any fields the invoice block revealed, submit, and a wait for `-complete`.

Think times are random, 1 to 8 seconds, and workers start with jitter.

## Tuning

Edit `config.json`. All weights are relative. The fields most likely to need changing once the pages are live:

- `checkout.fields`: candidate control names per logical field. A plain string is an exact `name`. `"/regex/i"` is tested against name, id and autocomplete. Every visible match is filled, so delivery and billing blocks both get filled.
- `checkout.invoiceRadio`, `checkout.termsCheckbox`, `checkout.submit`.
- `sites.*.variants`: how the A/B variant is read from the checkout URL.
- `shop.titleWeights` and `shop.mixedBasketTitles`: substrings of the `?title=` slug.
- `funnel.*` and `channels.*.convMultiplier`: the conversion shape.

## Caveats

- Orders land on the saas-dev tenant (Zuora and Salesforce sync). Use `--max-orders` and start small: `--live --sessions 5 --concurrency 1 --headed`.
- Headless traffic all comes from one IP. Device, channel and UTM analytics come from the UA and URL, so they look right, but IP-based geo does not.
- Limio's "Checkout Conversion Rate" report needs the checkout's own validate call to fire. Visits that never reach checkout won't show there, and that is expected.
