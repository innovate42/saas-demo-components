#!/usr/bin/env node
/*
 * dc-traffic — realistic shop traffic + invoice orders for the DC Thomson Limio demo.
 *
 *   node index.mjs --dry-run --sessions 50       # plan only, no network at all
 *   node index.mjs --probe [--deep]              # load entry/checkout URLs, print status + form fields
 *   node index.mjs --live --sessions 40          # real sessions (needs --live on purpose)
 *
 * See README.md for every flag. Card payment is never touched: invoice only.
 */
import { createRequire } from "node:module"
import { readFileSync, mkdirSync, appendFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const PLAYWRIGHT_PATH = process.env.PLAYWRIGHT_PATH || "/Users/amaurydeclossetlimio/.npm/_npx/9833c18b2d85bc59/node_modules/playwright"

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2)
const flag = (name) => argv.includes(`--${name}`)
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`)
  if (i === -1) return def
  const v = argv[i + 1]
  return v === undefined || v.startsWith("--") ? def : v
}
if (flag("help") || flag("h")) {
  console.log(readFileSync(join(HERE, "README.md"), "utf8"))
  process.exit(0)
}
const ARGS = {
  dryRun: flag("dry-run"),
  probe: flag("probe"),
  deep: flag("deep"),
  live: flag("live"),
  headed: flag("headed"),
  verbose: flag("verbose"),
  screenshots: flag("screenshots"),
  sessions: Number(opt("sessions", 20)),
  concurrency: Math.max(1, Number(opt("concurrency", 3))),
  base: opt("base", ""),
  site: opt("site", "all"),
  seed: Number(opt("seed", Date.now() % 2147483647)),
  config: resolve(opt("config", join(HERE, "config.json"))),
  out: resolve(opt("out", join(HERE, "out"))),
  maxOrders: opt("max-orders", null),
}

const CFG = JSON.parse(readFileSync(ARGS.config, "utf8"))
if (ARGS.maxOrders !== null) CFG.safety.maxOrdersPerRun = Number(ARGS.maxOrders)

// --base https://host            -> every site uses that origin
// --base beano=https://a,shop=https://b
if (ARGS.base) {
  const parts = ARGS.base.split(",").map((s) => s.trim()).filter(Boolean)
  for (const p of parts) {
    const m = p.match(/^(\w+)=(.+)$/)
    if (m) {
      if (!CFG.sites[m[1]]) throw new Error(`--base: unknown site "${m[1]}"`)
      CFG.sites[m[1]].origin = m[2].replace(/\/+$/, "")
    } else {
      for (const s of Object.values(CFG.sites)) s.origin = p.replace(/\/+$/, "")
    }
  }
}
const SITES = Object.fromEntries(
  Object.entries(CFG.sites).filter(([k]) => ARGS.site === "all" || ARGS.site.split(",").includes(k)),
)
if (!Object.keys(SITES).length) throw new Error(`--site "${ARGS.site}" matches no site in config`)

// ---------------------------------------------------------------- rng
const mulberry32 = (a) => () => {
  a |= 0
  a = (a + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const mkRng = (seed) => {
  const r = mulberry32(seed)
  const api = {
    next: r,
    chance: (p) => r() < p,
    int: (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    weighted: (entries) => {
      // entries: [[key, weight], ...] or [{weight, ...}, ...]
      const list = entries.map((e) => (Array.isArray(e) ? { v: e[0], w: e[1] } : { v: e, w: e.weight ?? 1 }))
      const total = list.reduce((s, e) => s + Math.max(0, e.w), 0)
      let x = r() * total
      for (const e of list) {
        x -= Math.max(0, e.w)
        if (x <= 0) return e.v
      }
      return list[list.length - 1].v
    },
  }
  return api
}

// ---------------------------------------------------------------- people
const FIRST = {
  m: ["James", "Callum", "Euan", "Oliver", "Jack", "Harry", "Lewis", "Ewan", "Thomas", "George", "Ryan", "Daniel", "Fraser", "Alistair", "Mohammed", "Ravi", "Liam", "Noah"],
  f: ["Isla", "Emily", "Sophie", "Olivia", "Amelia", "Grace", "Freya", "Eilidh", "Ava", "Charlotte", "Hannah", "Lucy", "Morag", "Fiona", "Priya", "Aisha", "Chloe", "Ruby"],
}
const LAST = ["Smith", "Brown", "Wilson", "Campbell", "Stewart", "Thomson", "Robertson", "Anderson", "MacDonald", "Scott", "Reid", "Murray", "Taylor", "Clark", "Ross", "Young", "Mitchell", "Watson", "Patel", "Khan", "Evans", "Jones", "Hughes", "Walker", "Wright", "Green"]
const ADDR = {
  GB: [
    ["24 Albert Square", "", "Dundee", "DD1 1DD"],
    ["7 Perth Road", "Flat 2", "Dundee", "DD1 4LN"],
    ["112 Byres Road", "", "Glasgow", "G12 8TB"],
    ["9 Comely Bank Avenue", "", "Edinburgh", "EH4 1EW"],
    ["31 Union Grove", "", "Aberdeen", "AB10 6SA"],
    ["58 Wilmslow Road", "", "Manchester", "M14 5TQ"],
    ["16 Headingley Lane", "", "Leeds", "LS6 2AS"],
    ["3 Gloucester Road", "", "Bristol", "BS7 8AA"],
    ["42 Stroud Green Road", "", "London", "N4 3EF"],
    ["88 Northcote Road", "", "London", "SW11 6QN"],
    ["5 Ecclesall Road", "", "Sheffield", "S11 8HW"],
    ["21 Cathedral Road", "", "Cardiff", "CF11 9HA"],
    ["14 Unthank Road", "", "Norwich", "NR2 2PA"],
    ["67 Lisburn Road", "", "Belfast", "BT9 7AF"],
    ["10 Ditchling Road", "", "Brighton", "BN1 4SB"],
    ["2 Kingsway", "", "Kirkcaldy", "KY1 1AA"],
    ["19 High Street", "", "Inverness", "IV1 1HY"],
    ["45 Westgate Road", "", "Newcastle upon Tyne", "NE1 1SG"],
  ].map(([line1, line2, city, postcode]) => ({ country: "GB", countryName: "United Kingdom", line1, line2, city, postcode })),
  EU: [
    { country: "IE", countryName: "Ireland", line1: "12 Ranelagh Road", line2: "", city: "Dublin", postcode: "D06 F2K4" },
    { country: "IE", countryName: "Ireland", line1: "4 Grand Parade", line2: "", city: "Cork", postcode: "T12 X7P2" },
    { country: "FR", countryName: "France", line1: "8 Rue des Lilas", line2: "", city: "Lyon", postcode: "69003" },
    { country: "NL", countryName: "Netherlands", line1: "Prinsengracht 120", line2: "", city: "Amsterdam", postcode: "1015 EA" },
    { country: "DE", countryName: "Germany", line1: "Lindenstrasse 14", line2: "", city: "Berlin", postcode: "10969" },
    { country: "ES", countryName: "Spain", line1: "Calle Mayor 22", line2: "", city: "Madrid", postcode: "28013" },
  ],
  ROW: [
    { country: "NZ", countryName: "New Zealand", line1: "22 Ponsonby Road", line2: "", city: "Auckland", postcode: "1011" },
    { country: "SG", countryName: "Singapore", line1: "10 Tanjong Pagar Road", line2: "", city: "Singapore", postcode: "088443" },
    { country: "NO", countryName: "Norway", line1: "Thorvald Meyers gate 5", line2: "", city: "Oslo", postcode: "0555" },
  ],
}
const COUNTRY_ALIASES = { GB: ["United Kingdom", "UK", "Great Britain", "United Kingdom of Great Britain and Northern Ireland"] }

function makePerson(rng, zone) {
  const g = rng.chance(0.5) ? "m" : "f"
  const addr = rng.pick(ADDR[zone] || ADDR.GB)
  return {
    gender: g,
    title: rng.pick(CFG.people.titles[g]),
    firstName: rng.pick(FIRST[g]),
    lastName: rng.pick(LAST),
    phone: `07700 900${String(rng.int(0, 999)).padStart(3, "0")}`, // Ofcom drama range
    ...addr,
  }
}
const gbPerson = (rng, p) => ({ ...p, ...rng.pick(ADDR.GB) })

// ---------------------------------------------------------------- plan
const REGION_TO_ZONE = { UK: "GB", Europe: "EU", "Rest of World": "ROW" }

function planSession(n, seed) {
  const rng = mkRng(seed + n * 7919)
  const F = CFG.funnel
  const siteKey = rng.weighted(Object.entries(SITES).map(([k, s]) => [k, s.weight]))
  const site = SITES[siteKey]

  const device = rng.weighted(Object.entries(CFG.devices).map(([k, d]) => [k, d.weight]))
  const channel = rng.weighted(Object.entries(CFG.channels).map(([k, c]) => [k, c.weight]))
  const ch = CFG.channels[channel]
  const variant = rng.weighted(ch.variants)
  const utm = {}
  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
    if (variant[k]) utm[k] = Array.isArray(variant[k]) ? rng.pick(variant[k]) : variant[k]
  }

  let uaList = CFG.userAgents[device]
  let ua = rng.weighted(uaList.filter((u) => !u.inAppFor))
  if (device === "phone" && utm.utm_source === "instagram" && rng.chance(CFG.instagramInAppShare)) {
    ua = uaList.find((u) => u.inAppFor === "instagram") || ua
  }
  const [w, h] = rng.pick(ua.viewports)

  const qs = new URLSearchParams(utm).toString()
  const entry = `${site.origin}${site.entryPath}${qs ? `?${qs}` : ""}`

  // funnel intent (decided up front so dry-run shows the same shape a live run aims for)
  const mult = ch.convMultiplier ?? 1
  const pReach = Math.min(F.reachCheckoutMax ?? 0.6, F.reachCheckout * mult)
  const reachCheckout = rng.chance(pReach)
  const fill = reachCheckout && rng.chance(Math.min(0.95, F.fillDetails * Math.sqrt(mult)))
  const submit = fill && rng.chance(Math.min(0.95, F.submitOrder * Math.sqrt(mult)))
  const partialFill = reachCheckout && !fill && rng.chance(F.partialFillShareOfNonFill) // typed a bit, then left
  const bounce = !reachCheckout && rng.chance(F.bounceShareOfNonCheckout)

  let region = "UK"
  let zone = rng.weighted(Object.entries(CFG.people.countryMix))
  if (siteKey === "beano") {
    region = rng.weighted(Object.entries(CFG.beano.regionWeights))
    zone = REGION_TO_ZONE[region] || zone
  }
  const switchTab = rng.chance(F.switchRegionTab)
  const toggleOneOff = rng.chance(F.toggleOneOff)
  const payMode = toggleOneOff && rng.chance(CFG.beano.oneOffWeightWhenToggling) ? "oneoff" : "auto"
  const mixed = siteKey === "shop" && reachCheckout && rng.chance(F.mixedBasketOnShop)
  const shopAddToBasket = siteKey === "shop" && !reachCheckout && !bounce && rng.chance(F.addToBasketShareOfShopBrowsers)
  const titleMatch = rng.weighted(CFG.shop.titleWeights.map((t) => [t.match, t.weight]))

  return {
    n,
    seed: seed + n * 7919,
    siteKey,
    device,
    browser: ua.browser,
    ua: ua.ua,
    viewport: { width: w, height: h },
    scale: ua.scale || 1,
    channel,
    utm,
    referer: variant.referer || "",
    entry,
    person: makePerson(rng, zone),
    intent: { reachCheckout, fill, submit, partialFill, bounce, region, switchTab, toggleOneOff, payMode, mixed, shopAddToBasket, titleMatch },
  }
}

// ---------------------------------------------------------------- csv
const CSV_COLS = ["time", "n", "site", "device", "browser", "channel", "utm_source", "utm_campaign", "entry", "entryStatus", "intent", "reachedCheckout", "filledDetails", "submitted", "orderComplete", "variant", "basketItems", "country", "email", "finalUrl", "durationMs", "error"]
const csvCell = (v) => {
  const s = v === undefined || v === null ? "" : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""').replace(/\n/g, " ")}"` : s
}
const csvLine = (row) => CSV_COLS.map((c) => csvCell(row[c])).join(",")
const intentLabel = (i) => (i.submit ? "order" : i.fill ? "fill-abandon" : i.reachCheckout ? (i.partialFill ? "checkout-partial" : "checkout-abandon") : i.bounce ? "bounce" : "browse")

function baseRow(plan) {
  return {
    time: new Date().toISOString(),
    n: plan.n,
    site: plan.siteKey,
    device: plan.device,
    browser: plan.browser,
    channel: plan.channel,
    utm_source: plan.utm.utm_source || "",
    utm_campaign: plan.utm.utm_campaign || "",
    entry: plan.entry,
    entryStatus: "",
    intent: intentLabel(plan.intent),
    reachedCheckout: false,
    filledDetails: false,
    submitted: false,
    orderComplete: false,
    variant: "",
    basketItems: 0,
    country: plan.person.country,
    email: "",
    finalUrl: "",
    durationMs: 0,
    error: "",
  }
}

// ---------------------------------------------------------------- dry run
function dryRun() {
  const plans = Array.from({ length: ARGS.sessions }, (_, i) => planSession(i + 1, ARGS.seed))
  console.log(`# dry-run: ${plans.length} sessions, seed ${ARGS.seed}, concurrency ${ARGS.concurrency} (no network requests made)`)
  console.log(CSV_COLS.join(","))
  for (const p of plans) {
    const row = baseRow(p)
    row.reachedCheckout = p.intent.reachCheckout
    row.filledDetails = p.intent.fill
    row.submitted = p.intent.submit
    row.basketItems = p.intent.mixed ? `up to ${CFG.shop.mixedBasketMaxItems}` : p.intent.reachCheckout ? 1 : 0
    row.error = `(plan) region=${p.intent.region} tab=${p.intent.switchTab} oneoff=${p.intent.toggleOneOff} title=${p.siteKey === "shop" ? p.intent.titleMatch : "-"} mixed=${p.intent.mixed}`
    console.log(csvLine(row))
  }
  summarise(plans.map((p) => ({ ...baseRow(p), reachedCheckout: p.intent.reachCheckout, filledDetails: p.intent.fill, submitted: p.intent.submit, orderComplete: p.intent.submit })), "planned")
  const orders = plans.filter((p) => p.intent.submit).length
  if (orders > CFG.safety.maxOrdersPerRun) console.log(`\n! ${orders} planned orders exceed safety.maxOrdersPerRun=${CFG.safety.maxOrdersPerRun}; a live run stops submitting after the cap.`)
}

function summarise(rows, label = "actual") {
  const groups = (key) => {
    const m = {}
    for (const r of rows) {
      const g = (m[r[key]] ||= { visits: 0, checkout: 0, filled: 0, submitted: 0, complete: 0 })
      g.visits++
      if (r.reachedCheckout) g.checkout++
      if (r.filledDetails) g.filled++
      if (r.submitted) g.submitted++
      if (r.orderComplete) g.complete++
    }
    return m
  }
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "-")
  const table = (title, m) => {
    console.log(`\n${title}`)
    console.log("  " + ["", "visits", "checkout", "filled", "submitted", "complete", "conv"].map((s, i) => (i ? s.padStart(10) : s.padEnd(14))).join(""))
    for (const [k, g] of Object.entries(m).sort()) {
      console.log("  " + [k.padEnd(14), g.visits, g.checkout, g.filled, g.submitted, g.complete, pct(g.complete, g.visits)].map((v, i) => (i ? String(v).padStart(10) : v)).join(""))
    }
  }
  console.log(`\n== ${label} summary (${rows.length} sessions) ==`)
  table("by site", groups("site"))
  table("by channel", groups("channel"))
  table("by device", groups("device"))
  const errs = rows.filter((r) => r.error && !String(r.error).startsWith("(plan)"))
  if (errs.length) {
    console.log(`\nerrors (${errs.length}):`)
    const byMsg = {}
    for (const r of errs) byMsg[r.error] = (byMsg[r.error] || 0) + 1
    for (const [m, c] of Object.entries(byMsg).sort((a, b) => b[1] - a[1])) console.log(`  ${c} x ${m}`)
  }
}

// ---------------------------------------------------------------- browser helpers
let playwright
async function loadPlaywright() {
  if (playwright) return playwright
  const require = createRequire(import.meta.url)
  playwright = require(PLAYWRIGHT_PATH)
  return playwright
}

// The cached Playwright may expect a newer browser build than the one in ~/Library/Caches/ms-playwright.
// Fall back to the newest installed headless shell (or full chromium when --headed) instead of installing.
async function launchBrowser(pw) {
  const opts = { headless: !ARGS.headed }
  if (process.env.CHROMIUM_PATH) return pw.chromium.launch({ ...opts, executablePath: process.env.CHROMIUM_PATH })
  try {
    return await pw.chromium.launch(opts)
  } catch (e) {
    if (!/Executable doesn't exist/i.test(String(e?.message))) throw e
    const { readdirSync, existsSync } = await import("node:fs")
    const { homedir } = await import("node:os")
    const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), "Library/Caches/ms-playwright")
    const want = ARGS.headed ? /^chromium-(\d+)$/ : /^chromium_headless_shell-(\d+)$/
    const dirs = readdirSync(cache).filter((d) => want.test(d)).sort((a, b) => Number(b.match(want)[1]) - Number(a.match(want)[1]))
    const rel = ARGS.headed
      ? ["chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing", "chrome-mac/Chromium.app/Contents/MacOS/Chromium", "chrome-linux/chrome"]
      : ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-headless-shell-mac-x64/chrome-headless-shell", "chrome-headless-shell-linux64/chrome-headless-shell"]
    for (const d of dirs) for (const r of rel) {
      const exe = join(cache, d, r)
      if (existsSync(exe)) {
        if (ARGS.verbose) console.log(`# using cached browser ${exe}`)
        return pw.chromium.launch({ ...opts, executablePath: exe })
      }
    }
    throw e
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const think = (rng, scale = 1) => sleep(Math.round(rng.int(CFG.timing.thinkMinMs, CFG.timing.thinkMaxMs) * scale))
const short = (rng) => sleep(rng.int(120, 600))
const reOf = (s) => new RegExp(s, "i")
const errMsg = (e) => String(e?.message || e).split("\n")[0].slice(0, 180)

async function newContext(browser, plan) {
  const isMobile = plan.device !== "desktop"
  const ctx = await browser.newContext({
    userAgent: plan.ua,
    viewport: plan.viewport,
    deviceScaleFactor: plan.scale,
    isMobile,
    hasTouch: isMobile,
    locale: plan.person.country === "GB" ? "en-GB" : "en-GB",
    timezoneId: { GB: "Europe/London", IE: "Europe/Dublin", FR: "Europe/Paris", NL: "Europe/Amsterdam", DE: "Europe/Berlin", ES: "Europe/Madrid", NZ: "Pacific/Auckland", SG: "Asia/Singapore", NO: "Europe/Oslo" }[plan.person.country] || "Europe/London",
  })
  // keep the Loqate address-autocomplete popup out of the way on every page
  const css = CFG.selectors.loqateHideCss
  await ctx.addInitScript((css) => {
    const add = () => {
      if (document.getElementById("__dct_hide")) return
      const s = document.createElement("style")
      s.id = "__dct_hide"
      s.textContent = css
      ;(document.head || document.documentElement).appendChild(s)
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add)
    else add()
  }, css)
  ctx.setDefaultTimeout(CFG.timing.navTimeoutMs)
  ctx.setDefaultNavigationTimeout(CFG.timing.navTimeoutMs)
  return ctx
}

async function scrollAbout(page, rng, times = 2) {
  for (let i = 0; i < times; i++) {
    await page.mouse.wheel(0, rng.int(200, 700)).catch(() => {})
    await short(rng)
  }
}

async function visibleCount(loc) {
  const n = await loc.count()
  let v = 0
  for (let i = 0; i < n; i++) if (await loc.nth(i).isVisible().catch(() => false)) v++
  return v
}

async function clickTab(page, label) {
  const tabs = page.locator(CFG.selectors.regionTab)
  const t = tabs.filter({ hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i") }).first()
  if (await t.count()) {
    await t.click()
    return true
  }
  return false
}

async function pickCardAndClick(page, rng) {
  const cards = page.locator(CFG.selectors.offerCard)
  await cards.first().waitFor({ state: "visible" })
  const n = await cards.count()
  const rec = []
  for (let i = 0; i < n; i++) if (/\brec\b/.test((await cards.nth(i).getAttribute("class")) || "")) rec.push(i)
  const idx = rec.length && rng.chance(0.5) ? rng.pick(rec) : rng.int(0, n - 1)
  const card = cards.nth(idx)
  await card.scrollIntoViewIfNeeded().catch(() => {})
  await short(rng)
  const cta = card.locator(CFG.selectors.offerCta)
  await cta.waitFor({ state: "visible" })
  const label = ((await cta.textContent()) || "").trim()
  await cta.click()
  return { idx, label }
}

// ---------------------------------------------------------------- site flows
async function browseOfferTabs(page, plan, rng) {
  const I = plan.intent
  const tabs = page.locator(CFG.selectors.regionTab)
  const tabCount = await tabs.count()
  if (tabCount > 1) {
    if (I.switchTab) {
      // wander to another tab first
      const other = rng.int(0, tabCount - 1)
      await tabs.nth(other).click().catch(() => {})
      await think(rng, 0.5)
    }
    if (I.switchTab || I.region !== "UK") await clickTab(page, I.region).catch(() => {})
  }
  if (I.toggleOneOff) {
    const oneOff = page.locator(CFG.selectors.payToggle).filter({ hasText: /one-?off/i }).first()
    if (await oneOff.count()) {
      await oneOff.click().catch(() => {})
      await think(rng, 0.4)
      if (I.payMode === "auto") await page.locator(CFG.selectors.payToggle).filter({ hasText: /subscription/i }).first().click().catch(() => {})
    }
  }
}

async function beanoFlow(page, plan, rng, row) {
  const I = plan.intent
  await page.locator(CFG.selectors.offerCard).first().waitFor({ state: "visible" })
  await scrollAbout(page, rng, 1)
  await think(rng)
  if (I.bounce) return false
  await browseOfferTabs(page, plan, rng)
  await scrollAbout(page, rng, 2)
  await think(rng)
  if (!I.reachCheckout) return false
  await pickCardAndClick(page, rng)
  row.basketItems = 1
  await page.waitForURL(reOf(SITES.beano.checkoutPathRe))
  return true
}

async function openTitle(page, rng, match) {
  const cards = page.locator(CFG.selectors.titleCard)
  await cards.first().waitFor({ state: "visible" })
  const n = await cards.count()
  const hrefs = []
  for (let i = 0; i < n; i++) hrefs.push((await cards.nth(i).getAttribute("href")) || "")
  const known = CFG.shop.titleWeights.map((t) => t.match).filter((m) => m !== "*")
  let candidates
  if (match === "*") candidates = hrefs.map((h, i) => i).filter((i) => !known.some((k) => hrefs[i].toLowerCase().includes(k)))
  else candidates = hrefs.map((h, i) => i).filter((i) => hrefs[i].toLowerCase().includes(match.toLowerCase()))
  if (!candidates.length) candidates = hrefs.map((h, i) => i)
  const idx = rng.pick(candidates)
  await cards.nth(idx).scrollIntoViewIfNeeded().catch(() => {})
  await short(rng)
  await cards.nth(idx).click()
  await page.waitForURL(/dc-title/i)
  await page.locator(CFG.selectors.offerCard).first().waitFor({ state: "visible" })
  return hrefs[idx]
}

async function addToBasket(page, rng) {
  const before = await page.locator(CFG.selectors.basketBarButton).count()
  await pickCardAndClick(page, rng)
  // the bar appears (or its item count changes) once the basket call returns
  await page.locator(CFG.selectors.basketBarButton).first().waitFor({ state: "visible", timeout: 30000 })
  if (before) await sleep(1500)
}

async function shopFlow(page, plan, rng, row) {
  const I = plan.intent
  const site = SITES.shop
  await page.locator(CFG.selectors.titleCard).first().waitFor({ state: "visible" })
  await scrollAbout(page, rng, 2)
  await think(rng)
  if (I.bounce) return false

  await openTitle(page, rng, I.titleMatch)
  await scrollAbout(page, rng, 1)
  await think(rng)
  if (I.switchTab || I.toggleOneOff) await browseOfferTabs(page, { ...plan, intent: { ...I, region: "UK" } }, rng)

  if (!I.reachCheckout) {
    if (I.shopAddToBasket) {
      await addToBasket(page, rng)
      row.basketItems = 1
      await think(rng)
    }
    return false
  }

  await addToBasket(page, rng)
  row.basketItems = 1
  await think(rng, 0.6)

  if (I.mixed) {
    const titles = CFG.shop.mixedBasketTitles.filter((t) => t !== I.titleMatch)
    for (const t of titles) {
      if (row.basketItems >= CFG.shop.mixedBasketMaxItems) break
      await page.goto(`${site.origin}${site.entryPath}`, { waitUntil: "domcontentloaded" })
      await think(rng, 0.5)
      await openTitle(page, rng, t)
      await think(rng, 0.5)
      await addToBasket(page, rng)
      row.basketItems++
    }
  }

  await page.locator(CFG.selectors.basketBarButton).filter({ hasText: /checkout/i }).first().click()
  await page.waitForURL(reOf(site.checkoutPathRe))
  return true
}

// ---------------------------------------------------------------- checkout
let fieldsLogged = false

async function scanControls(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("input, select, textarea")].map((el, i) => {
      el.setAttribute("data-dct-idx", String(i))
      const r = el.getBoundingClientRect()
      const lab = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest("label")
      return {
        idx: i,
        tag: el.tagName.toLowerCase(),
        type: (el.getAttribute("type") || "").toLowerCase(),
        name: el.getAttribute("name") || "",
        id: el.id || "",
        autocomplete: el.getAttribute("autocomplete") || "",
        label: (lab?.textContent || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().slice(0, 60),
        value: el.type === "checkbox" || el.type === "radio" ? (el.checked ? "checked" : "") : el.value || "",
        radioValue: el.type === "radio" ? el.value : undefined,
        required: el.required || el.getAttribute("aria-required") === "true",
        visible: !!(r.width || r.height) && getComputedStyle(el).visibility !== "hidden",
        disabled: el.disabled,
        options: el.tagName === "SELECT" ? [...el.options].slice(0, 12).map((o) => `${o.value}|${o.text.trim()}`) : undefined,
      }
    }),
  )
}

function logFields(controls, url, tag = "") {
  const named = controls.filter((c) => c.name || c.id)
  const lines = named.map((c) => `  ${c.tag}${c.type ? `[${c.type}]` : ""}  name=${c.name || "-"}  id=${c.id || "-"}${c.radioValue !== undefined ? `  value=${c.radioValue}` : ""}${c.required ? "  (required)" : ""}${c.visible ? "" : "  (hidden)"}${c.label ? `  "${c.label}"` : ""}${c.options ? `  options: ${c.options.join(" ; ")}` : ""}`)
  console.log(`\n# checkout form fields ${tag}@ ${url}\n${lines.join("\n") || "  (no named inputs found)"}`)
  try {
    mkdirSync(ARGS.out, { recursive: true })
    writeFileSync(join(ARGS.out, `fields-${Date.now()}.json`), JSON.stringify({ url, controls }, null, 2))
  } catch {}
}

const parseCand = (c) => {
  const m = typeof c === "string" && c.match(/^\/(.+)\/([gimsuy]*)$/)
  return m ? new RegExp(m[1], m[2]) : c
}

function matchControls(controls, logical) {
  const skip = reOf(CFG.checkout.skipFieldsRe)
  const usable = controls.filter((c) => c.visible && !c.disabled && !["hidden", "radio", "checkbox", "submit", "button", "file"].includes(c.type) && !skip.test(c.name || c.id || ""))
  const cands = (CFG.checkout.fields[logical] || []).map(parseCand)
  const hits = new Map()
  for (const cand of cands) {
    for (const c of usable) {
      const ok = typeof cand === "string" ? c.name === cand : cand.test(c.name) || cand.test(c.id) || (c.autocomplete && cand.test(c.autocomplete))
      if (ok) hits.set(c.idx, c)
    }
  }
  return [...hits.values()]
}

async function setSelect(loc, wanted) {
  // wanted: array of strings to match against option value or text
  const opts = await loc.evaluate((el) => [...el.options].map((o) => ({ v: o.value, t: o.text.trim() })))
  const lw = wanted.map((w) => w.toLowerCase())
  const hit = opts.find((o) => lw.includes(o.v.toLowerCase()) || lw.includes(o.t.toLowerCase()))
  if (!hit) return false
  await loc.selectOption(hit.v)
  return true
}

async function typeInto(page, loc, value, rng, { dismiss = false } = {}) {
  await loc.scrollIntoViewIfNeeded().catch(() => {})
  await loc.click().catch(() => {})
  await loc.fill("")
  await loc.pressSequentially(value, { delay: rng.int(25, 90) })
  if (dismiss) {
    await sleep(400)
    await page.keyboard.press("Escape").catch(() => {})
  }
  await loc.blur?.().catch(() => {})
  await short(rng)
}

const ctl = (page, c) => page.locator(`[data-dct-idx="${c.idx}"]`).first()

async function fillDetails(page, plan, rng, row, { partial = false, onlyEmpty = false } = {}) {
  const p = plan.person
  const filled = []
  const fillText = async (logical, value, opts) => {
    if (!value) return
    const controls = await scanControls(page)
    for (const c of matchControls(controls, logical)) {
      if (onlyEmpty && c.value) continue
      if (c.tag === "select") continue
      await typeInto(page, ctl(page, c), value, rng, opts)
      filled.push(logical)
    }
  }

  // email (unique per order)
  if (!row.email) row.email = `${CFG.safety.emailPrefix}${Date.now()}${plan.n}@${CFG.safety.emailDomain}`
  await fillText("email", row.email)

  // title select
  for (const c of matchControls(await scanControls(page), "title")) {
    if (c.tag !== "select" || (onlyEmpty && c.value)) continue
    const loc = ctl(page, c)
    if (!(await setSelect(loc, [p.title, `${p.title}.`]))) {
      const first = await loc.evaluate((el) => [...el.options].find((o) => o.value)?.value)
      if (first) await loc.selectOption(first)
    }
    filled.push("title")
    await short(rng)
  }
  await fillText("firstName", p.firstName)
  await fillText("lastName", p.lastName)
  if (partial) return filled

  // country before the address: switching country can re-render the address block
  for (const c of matchControls(await scanControls(page), "country")) {
    if (onlyEmpty && c.value) continue
    const loc = ctl(page, c)
    if (c.tag === "select") {
      let ok = await setSelect(loc, [p.country, p.countryName, ...(COUNTRY_ALIASES[p.country] || [])])
      if (!ok && p.country !== "GB") {
        Object.assign(p, gbPerson(rng, p)) // country not offered: fall back to a UK address
        row.country = "GB"
        ok = await setSelect(loc, ["GB", ...COUNTRY_ALIASES.GB])
      }
      if (!ok) throw new Error(`country select has neither ${plan.person.country} nor GB`)
    } else {
      await typeInto(page, loc, p.countryName, rng)
      await page.keyboard.press("Enter").catch(() => {})
    }
    filled.push("country")
    await sleep(600)
  }

  await fillText("line1", p.line1, { dismiss: true }) // Loqate pops up here: dismiss
  await fillText("line2", p.line2)
  await fillText("city", p.city)
  await fillText("postcode", p.postcode, { dismiss: true })
  await fillText("phone", p.phone)
  await page.keyboard.press("Escape").catch(() => {})
  return filled
}

async function nativeCheck(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel)
    if (!el) return "missing"
    if (!el.checked) el.click() // native click: React's onChange only fires this way
    return el.checked ? "checked" : "unchecked"
  }, selector)
}

let ordersReserved = 0

async function checkoutFlow(page, plan, rng, row, site) {
  const I = plan.intent
  row.reachedCheckout = true
  const url = page.url()
  row.variant = (site.variants || []).find((v) => reOf(v.re).test(url))?.label || ""

  await page.locator("form input").first().waitFor({ state: "visible" })
  await sleep(1500) // let the checkout finish hydrating (payment block mounts late)
  if (!fieldsLogged) {
    fieldsLogged = true
    logFields(await scanControls(page), url, "(first checkout reached) ")
  }
  await think(rng, 0.6)
  if (!I.fill && !I.partialFill) return

  await fillDetails(page, plan, rng, row, { partial: !I.fill })
  row.filledDetails = !!I.fill
  if (!I.submit) {
    await think(rng)
    return
  }

  if (ordersReserved >= CFG.safety.maxOrdersPerRun) {
    row.error = `order cap ${CFG.safety.maxOrdersPerRun} reached; left without submitting`
    return
  }
  ordersReserved++

  await think(rng, 0.5)
  const inv = await nativeCheck(page, CFG.checkout.invoiceRadio)
  if (inv !== "checked") throw new Error(`invoice radio ${inv}; not submitting (card payment is out of scope)`)
  await sleep(1500)
  // the invoice block can mount extra (billing) fields: fill whatever is still empty
  await fillDetails(page, plan, rng, row, { onlyEmpty: true })
  const terms = await nativeCheck(page, CFG.checkout.termsCheckbox)
  if (terms === "unchecked") throw new Error("terms checkbox did not tick")
  await short(rng)

  const submits = page.locator(CFG.checkout.submit)
  const n = await submits.count()
  let btn = null
  for (let i = n - 1; i >= 0; i--) if (await submits.nth(i).isVisible().catch(() => false)) { btn = submits.nth(i); break }
  if (!btn) throw new Error("no visible submit button")
  await btn.scrollIntoViewIfNeeded().catch(() => {})
  await btn.click()
  row.submitted = true

  try {
    await page.waitForURL(reOf(site.completePathRe), { timeout: CFG.checkout.completeTimeoutMs })
    row.orderComplete = true
  } catch {
    const errs = await page.locator(CFG.checkout.errorText).allTextContents().catch(() => [])
    const msg = errs.map((s) => s.trim()).filter((s) => s && s.length < 160).slice(0, 3).join(" | ")
    throw new Error(`no completion page after submit${msg ? `: ${msg}` : ""}`)
  }
}

// ---------------------------------------------------------------- live run
async function runSession(browser, plan, csvPath) {
  const rng = mkRng(plan.seed ^ 0x9e3779b9)
  const row = baseRow(plan)
  const t0 = Date.now()
  const site = SITES[plan.siteKey]
  let ctx
  let page
  try {
    ctx = await newContext(browser, plan)
    page = await ctx.newPage()
    const resp = await page.goto(plan.entry, { waitUntil: "domcontentloaded", referer: plan.referer || undefined })
    row.entryStatus = resp?.status() ?? ""
    if (resp && resp.status() >= 400) throw new Error(`entry returned HTTP ${resp.status()}`)
    const reached = plan.siteKey === "beano" ? await beanoFlow(page, plan, rng, row) : await shopFlow(page, plan, rng, row)
    if (reached) await checkoutFlow(page, plan, rng, row, site)
  } catch (e) {
    row.error = errMsg(e)
    if (ARGS.screenshots && page) {
      try {
        mkdirSync(join(ARGS.out, "shots"), { recursive: true })
        await page.screenshot({ path: join(ARGS.out, "shots", `s${plan.n}-${Date.now()}.png`), fullPage: true })
      } catch {}
    }
  } finally {
    row.finalUrl = page ? page.url() : ""
    row.durationMs = Date.now() - t0
    row.time = new Date(t0).toISOString()
    await ctx?.close().catch(() => {})
  }
  appendFileSync(csvPath, csvLine(row) + "\n")
  const status = row.orderComplete ? "ORDER" : row.submitted ? "submitted" : row.filledDetails ? "filled" : row.reachedCheckout ? "checkout" : "visit"
  console.log(`[${String(plan.n).padStart(3)}] ${plan.siteKey.padEnd(5)} ${plan.device.padEnd(7)} ${plan.channel.padEnd(11)} ${status.padEnd(9)} ${row.variant ? `var=${row.variant} ` : ""}${row.error ? `ERR ${row.error}` : ""}`)
  return row
}

async function live() {
  if (!ARGS.live) {
    console.error("Refusing to generate real traffic without --live. Use --dry-run to preview the plan or --probe to check the pages.")
    process.exit(2)
  }
  const pw = await loadPlaywright()
  mkdirSync(ARGS.out, { recursive: true })
  const csvPath = join(ARGS.out, `run-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`)
  writeFileSync(csvPath, CSV_COLS.join(",") + "\n")
  const plans = Array.from({ length: ARGS.sessions }, (_, i) => planSession(i + 1, ARGS.seed))
  console.log(`# live run: ${plans.length} sessions, concurrency ${ARGS.concurrency}, seed ${ARGS.seed}, max orders ${CFG.safety.maxOrdersPerRun}`)
  console.log(`# sites: ${Object.entries(SITES).map(([k, s]) => `${k}=${s.origin}${s.entryPath}`).join("  ")}`)
  console.log(`# csv: ${csvPath}`)

  const browser = await launchBrowser(pw)
  const rows = []
  let next = 0
  const worker = async (w) => {
    await sleep(Math.round(Math.random() * Math.min(CFG.timing.startJitterMaxMs, 4000 * w)))
    while (next < plans.length) {
      const plan = plans[next++]
      rows.push(await runSession(browser, plan, csvPath))
      await sleep(Math.round(Math.random() * CFG.timing.startJitterMaxMs))
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(ARGS.concurrency, plans.length) }, (_, w) => worker(w)))
  } finally {
    await browser.close().catch(() => {})
  }
  summarise(rows)
  console.log(`\ncsv: ${csvPath}`)
}

// ---------------------------------------------------------------- probe
async function probe() {
  const pw = await loadPlaywright()
  console.log(`# probe (${ARGS.deep ? "deep: will create a basket, never an order" : "shallow: GET only, no basket"})`)
  for (const [key, site] of Object.entries(SITES)) {
    const urls = [site.entryPath, ...(site.probeCheckoutPaths || [])].map((p) => `${site.origin}${p}`)
    console.log(`\n## ${key}`)
    for (const u of urls) {
      try {
        const r = await fetch(u, { redirect: "manual" })
        const loc = r.headers.get("location")
        console.log(`  ${r.status}  ${u}${loc ? `  -> ${loc}` : ""}`)
      } catch (e) {
        console.log(`  ERR  ${u}  ${errMsg(e)}`)
      }
    }
  }

  const browser = await launchBrowser(pw)
  try {
    for (const [key, site] of Object.entries(SITES)) {
      const plan = { device: "desktop", ua: CFG.userAgents.desktop[0].ua, viewport: { width: 1440, height: 900 }, scale: 1, person: { country: "GB" } }
      const ctx = await newContext(browser, plan)
      ctx.setDefaultTimeout(15000)
      const page = await ctx.newPage()
      try {
        const entry = `${site.origin}${site.entryPath}`
        const resp = await page.goto(entry, { waitUntil: "domcontentloaded" })
        await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
        const S = CFG.selectors
        const counts = {
          status: resp?.status(),
          title: await page.title(),
          regionTabs: await page.locator(S.regionTab).allTextContents().then((a) => a.map((s) => s.trim())).catch(() => []),
          payToggle: await page.locator(S.payToggle).allTextContents().then((a) => a.map((s) => s.trim())).catch(() => []),
          offerCards: await visibleCount(page.locator(S.offerCard)),
          ctas: await page.locator(S.offerCta).allTextContents().then((a) => [...new Set(a.map((s) => s.trim()))]).catch(() => []),
          titleCards: await page.locator(S.titleCard).evaluateAll((els) => els.map((e) => e.getAttribute("href"))).catch(() => []),
        }
        console.log(`\n## ${key} entry (browser) ${entry}\n${JSON.stringify(counts, null, 2)}`)

        for (const p of site.probeCheckoutPaths || []) {
          const u = `${site.origin}${p}`
          const r = await page.goto(u, { waitUntil: "domcontentloaded" }).catch((e) => ({ status: () => errMsg(e) }))
          await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
          const hasForm = await page.locator("form input").first().isVisible().catch(() => false)
          console.log(`\n## ${key} checkout ${u} -> ${r?.status?.()} final=${page.url()} form=${hasForm ? "yes" : "no (empty basket?)"}`)
          if (hasForm) logFields(await scanControls(page), page.url(), "(direct, no basket) ")
        }

        if (ARGS.deep) {
          const rng = mkRng(ARGS.seed)
          await page.goto(entry, { waitUntil: "domcontentloaded" })
          if (key === "shop") {
            await openTitle(page, rng, "beano")
            await addToBasket(page, rng)
            await page.locator(S.basketBarButton).filter({ hasText: /checkout/i }).first().click()
          } else {
            await pickCardAndClick(page, rng)
          }
          await page.waitForURL(reOf(site.checkoutPathRe), { timeout: 30000 })
          await page.locator("form input").first().waitFor({ state: "visible", timeout: 30000 })
          await sleep(2000)
          console.log(`\n## ${key} deep: reached ${page.url()}`)
          logFields(await scanControls(page), page.url(), "(deep, with basket) ")
        }
      } catch (e) {
        console.log(`\n## ${key} browser probe failed: ${errMsg(e)} (at ${page.url()})`)
      } finally {
        await ctx.close().catch(() => {})
      }
    }
  } finally {
    await browser.close().catch(() => {})
  }
}

// ---------------------------------------------------------------- main
const main = ARGS.dryRun ? async () => dryRun() : ARGS.probe ? probe : live
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
