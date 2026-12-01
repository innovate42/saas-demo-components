# DC Thomson Shop weekly analytics deck: token list

Deck (Google Slides template, not shared):
https://docs.google.com/presentation/d/1f_ME5blvvvQQDduTtFOKEGvPoHP2H7ffjCI7H5j5Jgo/edit

Copied from "Globe and Mail Weekly Analytics - 2026-11-23 - 2026-11-29". It has 21 slides; the source also had 21, not 22.
It contains 348 unique tokens. Every token is `{{UPPER_SNAKE}}`. Fill them with Slides `replaceAllText`, using the
whole token with its braces and `matchCase: true`. A token that appears on several slides (`VISITS`, `SUBS`, and others)
takes the same value everywhere, so one replaceAllText per token covers the deck.

Report week: Wed 2 - Tue 8 December 2026 (UTC days). The day-by-day slide runs Wed to Tue.

## Data sources and shared definitions

| Concept | How it is computed from Limio data |
|---|---|
| **Sale / subscription** | Order records with `order_type = new` AND `initiated_source = shop`, created in the UTC week. Other order records (admin, renewals, updates) are not sales and inflate conversion about 6x. A failed order is not a sale. A basket that failed and later processed counts once, as a sale. |
| **Visit** | CloudFront access logs for the shop host. One visit = one distinct (client IP + user agent) per UTC day. Drop `limio-edge-handler` rows and bots/probes first (about 71% of raw rows). |
| **Reached checkout / signed in / submitted payment** | The same visit key (IP+UA+day) is also seen on the checkout route, the identity-provider round trip, and the payment submit (`/api/checkout/validate` or order POST), each step requiring the one before it. |
| **Device / browser** | Parsed from the user agent: desktop / phone / tablet; browser family; in-app webviews (Facebook, Instagram...) named for the app. Orders record no device, so "subscribed that visit" joins orders to visits by IP+UA on the same day. |
| **Channel** | From the utm tags on the landing URL (utm_medium/utm_source rolled up): Email, Paid social, Onsite, Untagged. Campaign = utm_campaign (or the ad id when that is all the link carries). |
| **Payment method** | The order's payment type (`card` or `invoice`; anything else or missing = Method unknown). |
| **Failures** | Limio process events, each paired with its order: gateway or processing error, declined by bank, other. |
| **Timings** | Basket events (basket opened, checkout opened, order sent, orderComplete) plus the identity-provider round trip from access logs (15 s or more = a sign-in). |
| **Previous week** | Same calculation over Wed 25 Nov - Tue 1 Dec 2026. **4-week average** = mean of the 4 weeks before the report week. |

Formatting conventions: counts use thousands separators (`52,680`). Rates use one decimal place (`3.7%`). Changes are signed
(`+33%`, `-0.6 pts`). Times are `94 s` under 2 min, otherwise `1.6 min`. `*_DIR` tokens are `up` or `down`.

Headline tokens (`HL_*`) and sub-headline tokens (`SUB_*`) are whole sentences. Build them from the metric tokens, using
the source deck's sentence as a pattern. Examples are below.

---

## Slide 1: Title
| Token | Meaning |
|---|---|
| `WEEK_RANGE` | Report week label, e.g. `2 – 8 December 2026`. Also used on slides 8, 19 and 20. |

## Slide 2: The week
| Token | Meaning / computation |
|---|---|
| `HL_THE_WEEK` | Headline. Pattern: "`{SUBS}` new subscriptions from `{VISITS}` visits: `{CONV_RATE}`, `{CONV_RATE_DIR}` from `{PREV_CONV_RATE}`" |
| `SUB_THE_WEEK` | Sub-headline. Pattern: "Subscriptions rose X% on Y% more visits, and Z% over the 4-week average of N." |
| `VISITS` / `PREV_VISITS` | Distinct IP+UA per UTC day, summed over the week (this week / previous week) |
| `SUBS` / `PREV_SUBS` | Count of sales (new + shop orders) |
| `CONV_RATE` / `PREV_CONV_RATE` | SUBS / VISITS |
| `CHECKOUT_REACH_RATE` | Visits that reached checkout / VISITS (also slide 7) |
| `VISITS_VS_PREV`, `VISITS_VS_AVG4` | % change in visits against the previous week and the 4-week average |
| `SUBS_VS_PREV`, `SUBS_VS_AVG4` | % change in subscriptions against the same |
| `CONV_RATE_VS_PREV`, `CONV_RATE_VS_AVG4` | Point change in conversion rate |
| `CHECKOUT_REACH_VS_PREV`, `CHECKOUT_REACH_VS_AVG4` | Point change in checkout-reach rate |
| `PREV_WEEK_RANGE_UPPER` | Previous week label in capitals, e.g. `25 NOVEMBER – 1 DECEMBER 2026` |
| `CONV_RATE_DIR`, `CONV_RATE_DELTA_PTS` | up/down; absolute point change |
| `VISITS_DIR`, `VISITS_DELTA_PCT` | up/down; absolute % change |
| `SUBS_DIR`, `SUBS_DELTA_PCT` | up/down; absolute % change |
| `SIGNIN_LOSS_RATE` / `PREV_SIGNIN_LOSS_RATE` | Checkouts lost at sign-in / checkouts (also slide 7) |
| `SIGNIN_LOSS_DIR`, `SIGNIN_LOSS_DELTA_PTS` | up/down; point change |
| `PAYMENT_LOSS_RATE` / `PREV_PAYMENT_LOSS_RATE` | Signed-in visits that never submitted payment / signed in (also slide 7) |
| `PAYMENT_LOSS_DIR`, `PAYMENT_LOSS_DELTA_PTS` | up/down; point change |
| `AVG4_RANGE` | 4-week window label, e.g. `4 November – 1 December` (also slides 4 and 17) |

## Slide 4: Day by day
Day prefixes: `WED THU FRI SAT SUN MON TUE` (in slide order).
| Token | Meaning / computation |
|---|---|
| `HL_DAY_BY_DAY` | Pattern: "`{best day}` sold most: N subscriptions from M visits" |
| `SUB_DAY_BY_DAY` | Pattern: which days beat the same day last week, and the best-converting day |
| `<DAY>_LABEL` | e.g. `Wed 2`, `Thu 3` ... `Tue 8` |
| `<DAY>_SUBS` | Sales on that UTC day (orange bar label) |
| `<DAY>_PREV_SUBS` | Sales on the same weekday of the previous week (grey bar label) |
| `<DAY>_CONV_RATE` | `<DAY>_SUBS` / `<DAY>_VISITS` |
| `<DAY>_VISITS` | Visits on that UTC day |

## Slide 5: What they bought
Read from each sale's offer (offer name/attributes: title, issues, audience). "Was" = share in the previous week.
| Token family | Meaning / computation |
|---|---|
| `HL_WHAT_THEY_BOUGHT`, `SUB_WHAT_THEY_BOUGHT` | e.g. "Beano 5 issues £1 trial made N of the M subscriptions" |
| `PREV_WEEK_RANGE` | Previous week label, e.g. `25 November – 1 December 2026` (also slide 18) |
| `OFFER_<X>_SUBS` / `_SHARE` / `_PREV_SHARE` | Sales for that offer; share of SUBS; last week's share. X = `BEANO_TRIAL` (Beano 5 issues £1 trial), `BEANO_50` (Beano 50 issues), `PF_TRIAL` (People's Friend 5 issues £1), `SCOTS_3` (Scots Magazine 3 issues £10), `BEANO_ANNUAL` (Beano Annual 2027) |
| `TERM_<X>_SUBS` / `_SHARE` / `_PREV_SHARE` | By number of issues on the offer. X = `5_ISSUES`, `25_ISSUES`, `50_ISSUES`, `3_6_12_ISSUES` (Scots/PF 3, 6 or 12-issue terms combined), `ONE_OFF` (Annual, no term) |
| `AUD_<X>_SUBS` / `_SHARE` / `_PREV_SHARE` | By audience. X = `KIDS` (Beano), `GIFT` (gift offers / gift flag on order), `ADULT` (People's Friend, Scots Magazine), `OVERSEAS` (delivery country not GB) |

## Slide 7: The funnel
| Token | Meaning / computation |
|---|---|
| `HL_FUNNEL`, `SUB_FUNNEL` | Pattern: "Sign-in lost X% of checkouts...; payment lost Y%..." / "Of N checkouts, A signed in..., B submitted payment and C subscribed that visit." |
| `VISITS`, `CHECKOUT_REACH_RATE` | As on slide 2 |
| `CHECKOUTS` | Visits that reached checkout |
| `SIGNED_IN`, `SIGNIN_RATE_OF_VISITS` | Visits that signed in or registered (after reaching checkout); / VISITS |
| `PAYMENT_SUBMITTED`, `PAYMENT_SUBMIT_RATE_OF_VISITS` | Visits that submitted payment details; / VISITS |
| `SAME_VISIT_SUBS`, `SAME_VISIT_CONV_RATE` | Visits with a sale the same UTC day (IP+UA join); / VISITS |
| `SIGNIN_LOSS_RATE`, `SIGNIN_LOST` | CHECKOUTS - SIGNED_IN; as a share of CHECKOUTS |
| `PAYMENT_LOSS_RATE`, `PAYMENT_LOST` | SIGNED_IN - PAYMENT_SUBMITTED; as a share of SIGNED_IN |
| `POST_PAYMENT_LOSS_RATE`, `POST_PAYMENT_LOST` | PAYMENT_SUBMITTED - SAME_VISIT_SUBS; as a share of PAYMENT_SUBMITTED |
| `AB_A_CHECKOUTS`, `AB_A_ORDERS`, `AB_A_CONV_RATE` | **Placeholder.** Checkout A/B test, variant A: checkouts served, sales, orders/checkouts |
| `AB_B_CHECKOUTS`, `AB_B_ORDERS`, `AB_B_CONV_RATE` | Same for variant B (variant from the page/variant id on the checkout route or basket) |

## Slide 8: Device and browser
| Token | Meaning / computation |
|---|---|
| `HL_DEVICE`, `SUB_DEVICE` | Pattern: "X% of visits were on a computer; A% of them subscribed, B% on a phone" |
| `<DEV>_VISITS` | DEV = `DESKTOP`, `PHONE`, `TABLET`, from the UA |
| `<DEV>_CHECKOUT_RATE` | Reached checkout / visits |
| `<DEV>_SIGNIN_RATE` | Signed in / reached checkout |
| `<DEV>_PAYMENT_RATE` | Submitted payment / signed in |
| `<DEV>_PAYMENT_TO_ORDER_RATE` | Subscribed that visit / submitted payment |
| `<DEV>_CONV_RATE` | Subscribed that visit / visits |
| `BROWSER_MIN_VISITS` | Minimum visits for a device·browser row to be listed |
| `BROWSER<n>_LABEL` (n=1..6) | e.g. `Phone · Safari`, ranked by visits |
| `BROWSER<n>_CONV_RATE`, `_SUBS`, `_VISITS` | Same-visit sales / visits for that device·browser |

## Slide 10: Channels
| Token | Meaning / computation |
|---|---|
| `HL_CHANNELS`, `SUB_CHANNELS` | e.g. "Email gave N subscriptions from M visits (X%)" |
| `CH_<C>_VISITS`, `CH_<C>_SUBS`, `CH_<C>_CONV_RATE` | C = `UNTAGGED`, `ONSITE`, `PAID_SOCIAL`, `EMAIL`. Visits by landing utm; sales attributed to the visit's channel (same IP+UA+day); subs/visits |

## Slide 11: Paid social
| Token | Meaning / computation |
|---|---|
| `HL_PAID_SOCIAL`, `SUB_PAID_SOCIAL` | e.g. "Paid social sent N visits and gave M subscriptions: X%" |
| `CH_PAID_SOCIAL_VISITS/_SUBS/_CONV_RATE` | As slide 10 |
| `LINK_MIN_VISITS` | Minimum visits for a link to be ranked (e.g. 100); also slide 12 |
| `PAID_TOP<n>_*` (n=1..5) | Highest-converting paid-social links: `_CAMPAIGN` (utm_campaign / ad id), `_VISITS`, `_SUBS`, `_CONV_RATE` |
| `PAID_LOW<n>_*` (n=1..5) | Lowest-converting, same fields |

## Slide 12: Owned media (onsite and email)
| Token | Meaning / computation |
|---|---|
| `HL_OWNED`, `SUB_OWNED` | e.g. "Owned links gave N subscriptions from M visits: X%" |
| `OWNED_VISITS`, `OWNED_SUBS`, `OWNED_CONV_RATE` | Onsite + Email combined |
| `OWNED_TOP1_*`, `OWNED_TOP2_*`, `OWNED_LOW1_*` | `_CAMPAIGN`, `_CHANNEL` (Onsite/Email), `_VISITS`, `_SUBS`, `_CONV_RATE` |

## Slide 14: Failed orders
| Token | Meaning / computation |
|---|---|
| `HL_FAILED`, `SUB_FAILED` | e.g. "N of M shop orders failed: X%" / causes and the worst day |
| `FAILED_ORDERS` | Process-event failures on shop orders in the week (also slide 15) |
| `FAILED_BASKETS` | Distinct baskets among them |
| `FAILED_RECOVERED_BASKETS` | Of those baskets, how many later produced a processed sale |
| `FAILED_VS_PREV_NOTE` | e.g. "Up from 41 the week before." or "No earlier week on file." |
| `FAIL_GATEWAY`, `FAIL_DECLINED`, `FAIL_OTHER` | Failures by classified cause |

## Slide 15: Payments (Card and Invoice only)
| Token | Meaning / computation |
|---|---|
| `HL_PAYMENTS`, `SUB_PAYMENTS` | e.g. "Card paid for X% of subscriptions, invoice Y%" |
| `SUBS` | As slide 2 |
| `PAY_CARD_SUBS`, `PAY_CARD_SHARE`, `PAY_CARD_SHARE_ROUNDED` | Sales with payment type card; share (1 dp); whole-percent label for the bar |
| `PAY_INVOICE_SUBS`, `PAY_INVOICE_SHARE`, `PAY_INVOICE_SHARE_ROUNDED` | Same for invoice |
| `PAY_UNKNOWN_SUBS`, `PAY_UNKNOWN_SHARE` | No payment method on record |
| `FAILED_ORDERS`, `SHOP_ORDERS_ATTEMPTED` | Failures / (sales + failures) |
| `FAIL_TOP_CAUSE`, `FAIL_TOP_CAUSE_COUNT` | Largest failure cause and its count |

## Slide 17: Time to order
| Token | Meaning / computation |
|---|---|
| `HL_TIME_TO_ORDER`, `SUB_TIME_TO_ORDER` | e.g. "Half of the buyers ordered within N s of reaching the checkout" |
| `TIMED_ORDERS` | Sales with both a checkout-open and an orderComplete event (also slide 19) |
| `TTO_P50`, `TTO_P75`, `TTO_P90` | Percentiles of checkout opening (once signed in) to orderComplete |
| `TTO_P<nn>_PREV`, `_VS_PREV` | Previous week value; % change (a plus is slower) |
| `TTO_P<nn>_AVG4`, `_VS_AVG4` | 4-week average value; % change (use `–` when not available) |
| `TTO_BUCKET_LT_1M` ... `TTO_BUCKET_GT_60M` | Share of timed orders in each band: <1, 1–2, 2–5, 5–10, 10–30, 30–60, >60 min |

## Slide 18: Sign-in
| Token | Meaning / computation |
|---|---|
| `HL_SIGNIN`, `SUB_SIGNIN` | e.g. "X% of buyers had to sign in or register; half of them ordered within N s" |
| `SIGNIN_REQUIRED_SHARE`, `SIGNIN_REQUIRED_SHARE_CHANGE` | Buyers with an identity-provider round trip / timed buyers; e.g. "up 2.1 points" |
| `SIGNIN_P50`, `SIGNIN_P50_CHANGE` | Median sign-in duration; e.g. "up 9%" |
| `SIGNIN_TTO_P50`, `SIGNIN_TTO_P50_CHANGE` | Median basket-open to order, for buyers who signed in |
| `SIGNIN_BUYERS`, `NOSIGNIN_BUYERS` | Counts of the two groups |
| `SIGNIN_BAR_SIGNIN_AVG`, `SIGNIN_BAR_REST_AVG`, `SIGNIN_BAR_TOTAL_AVG` | Bar labels (averages over the quickest 9 in 10): sign-in, rest of purchase, total |
| `NOSIGNIN_BAR_REST_AVG`, `NOSIGNIN_BAR_TOTAL_AVG` | Same for already-signed-in buyers |
| `SIGNIN_BEFORE_BASKET`, `SIGNIN_AFTER_BASKET` | Sign-ins before / after the basket opened |

## Slide 19: Where the time goes (Card and Invoice)
| Token | Meaning / computation |
|---|---|
| `HL_TIME_SPLIT`, `SUB_TIME_SPLIT` | e.g. "Card buyers spend N s in the checkout, invoice buyers M s" |
| `CARD_BUYERS`, `CARD_TTO_P50` | Timed card buyers; median basket-open to order |
| `CARD_STEP_SIGNIN`, `CARD_STEP_CHECKOUT`, `CARD_TOTAL_AVG` | Average sign-in; average in-checkout time to order sent; total (quickest 9 in 10) |
| `INVOICE_*` | Same for invoice buyers |

## Slide 20: Benchmark
| Token | Meaning / computation |
|---|---|
| `HL_BENCHMARK`, `SUB_BENCHMARK` | e.g. "Buyers who sign in take N s, M s of it signing in" |
| `BENCH_MIN_CARD_BUYERS` | Minimum card buyers for a checkout to appear in the By-card list |
| `BENCH_ALL_DCT`, `BENCH_CARD_DCT` | DC Thomson Shop median basket-open to orderComplete (all buyers / card buyers) |
| `BENCH_ALL_PEER_*`, `BENCH_CARD_PEER_*` | The same median for other anonymised Limio tenants (NEWS_EU_A, NEWS_EU_C, SW_NA_A, SW_NA_B, SW_NA_C), from their basket events |

Slides 3, 6, 9, 13, 16 (section dividers) and 21 (Thanks) have no tokens. The "Website / Tel / Email" footer on slide 1 is unchanged.

## Things the text tokens do not drive (fix by hand or by script after filling)
- Bar lengths and heights are fixed shapes left from the Globe week: the day-by-day columns (slide 4), the offer/term/audience
  bars (5), the funnel bars (7), the browser bars (8), the channel bars (10), the link-rate bars (11, 12), the cause bars (14),
  the payment split bar (15), the time-band bars (17) and the timing bars (18-20). Resize them with `updatePageElementTransform` once the numbers are known.
- Long tokens overflow their boxes while the deck is in template state. Real values are short and fit the original layout.
- Benchmark peer labels (slide 20) still describe other tenants' payment methods (for example "Card, PayPal"). That is correct: they are other Limio customers, not DC Thomson.
