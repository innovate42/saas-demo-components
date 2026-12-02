import React, { useEffect, useState } from "react"
import "./skel.css"

// Shared by the DC catalog components (copied into each one, because components build independently).
// Title-level data lives on every offer of a title as custom catalog attributes:
//   dc_title__limio (slug), dc_title_name__limio, dc_title_tagline__limio, dc_title_image__limio,
//   dc_title_hero__limio, dc_title_description__limio, dc_title_reasons__limio, dc_title_order__limio
// Offer-level: dc_package__limio (print | digital | bundle; blank = print), dc_renewal__limio
// ("then £14.50 every 5 issues"), dc_offer_order__limio, allowed_countries__limio.
export const attrs = (o) => o?.data?.attributes || {}

export const titleSlug = (o) => {
  const a = attrs(o)
  if (a.dc_title__limio) return a.dc_title__limio
  const product = (o?.data?.products?.[0] || o?.data?.productBundles?.[0]?.product_path || "").replace(/^\/products\//, "")
  return product.replace(/^DC (The )?/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
}

/** [{ slug, name, tagline, image, hero, description, reasons, order, offers[] }] in catalog order. */
export const groupTitles = (offers) => {
  const map = new Map()
  ;(Array.isArray(offers) ? offers : []).forEach((o) => {
    const slug = titleSlug(o)
    if (!slug) return
    const a = attrs(o)
    const t = map.get(slug) || { slug, offers: [] }
    t.name = t.name || a.dc_title_name__limio || slug
    t.tagline = t.tagline || a.dc_title_tagline__limio || ""
    t.image = t.image || a.dc_title_image__limio || ""
    t.hero = t.hero || a.dc_title_hero__limio || ""
    t.description = t.description || a.dc_title_description__limio || ""
    t.reasons = t.reasons || a.dc_title_reasons__limio || ""
    t.reasonsHeading = t.reasonsHeading || a.dc_title_reasons_heading__limio || ""
    t.rating = t.rating || a.dc_title_rating__limio || ""
    t.cutoff = t.cutoff || a.dc_title_cutoff__limio || ""
    t.order = t.order ?? (a.dc_title_order__limio !== undefined ? Number(a.dc_title_order__limio) : undefined)
    t.offers.push(o)
    map.set(slug, t)
  })
  return [...map.values()].sort((x, y) => (x.order ?? 99) - (y.order ?? 99))
}

/** True once the page has hydrated. Anything read from the URL, cookies or storage waits for this. */
export const useMounted = () => {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}

/**
 * The title named in ?title=, else the first title on the page.
 * undefined until the page has hydrated: pages are pre-built without a query
 * string, so reading the URL during the first render would mismatch.
 */
export const useSelectedTitle = (offers) => {
  const mounted = useMounted()
  if (!mounted) return undefined
  const titles = groupTitles(offers)
  const q = new URLSearchParams(window.location.search).get("title")
  return titles.find((t) => t.slug === q) || titles[0] || null
}

/* ---------- Country ---------- */
// The Limio edge sets a limio-country cookie from the visitor's IP (the same
// geo lookup journeys use). ?country=XX or a choice in dc-country-picker
// overrides it for the visit.
const COUNTRY_KEY = "dc-country"
export const COUNTRY_EVENT = "dc-country-change"
const readCookie = (name) => {
  try {
    const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))
    return hit ? decodeURIComponent(hit.slice(name.length + 1)) : ""
  } catch (e) {
    return ""
  }
}
const store = (cc) => {
  try {
    window.localStorage.setItem(COUNTRY_KEY, cc)
  } catch (e) {
    // Storage blocked: the choice lasts for this page only.
  }
}
export const readCountry = () => {
  const fromUrl = (new URLSearchParams(window.location.search).get("country") || "").toUpperCase()
  if (/^[A-Z]{2}$/.test(fromUrl)) {
    store(fromUrl)
    return fromUrl
  }
  let saved = ""
  try {
    saved = window.localStorage.getItem(COUNTRY_KEY) || ""
  } catch (e) {
    saved = ""
  }
  return (saved || readCookie("limio-country") || "GB").toUpperCase()
}
/** The visitor's own choice wins over ?country=, so drop it from the URL. */
export const chooseCountry = (cc) => {
  store(cc)
  const u = new URL(window.location.href)
  if (u.searchParams.has("country")) {
    u.searchParams.delete("country")
    window.history.replaceState(window.history.state, "", u.toString())
  }
  window.dispatchEvent(new Event(COUNTRY_EVENT))
}
/** The visitor's country (ISO 3166 alpha-2), or undefined until the page has hydrated. */
export const useCountry = () => {
  const [country, setCountry] = useState(undefined)
  useEffect(() => {
    const sync = () => setCountry(readCountry())
    sync()
    window.addEventListener(COUNTRY_EVENT, sync)
    return () => window.removeEventListener(COUNTRY_EVENT, sync)
  }, [])
  return country
}
export const countriesOf = (o) => attrs(o).allowed_countries__limio || []
/** Offers with no country list are sold everywhere. */
export const servesCountry = (o, cc) => !countriesOf(o).length || countriesOf(o).includes(cc)
let regionNames = null
export const countryName = (cc) => {
  try {
    regionNames = regionNames || new Intl.DisplayNames(["en-GB"], { type: "region" })
    return regionNames.of(cc) || cc
  } catch (e) {
    return cc
  }
}
export const flagOf = (cc) => (/^[A-Z]{2}$/.test(cc || "") ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : "")

/* ---------- Offers ---------- */
export const isGiftOffer = (o) => !!attrs(o).is_gift__limio
export const packageOf = (o) => attrs(o).dc_package__limio || "print"
export const priceValue = (o) => Number(attrs(o).price__limio?.[0]?.value || 0)
export const gbp = (n) => `£${Number(n).toFixed(2)}`
export const isAutoRenew = (o) => attrs(o).autoRenew__limio !== false
export const offerOrder = (o) => {
  const n = Number(attrs(o).dc_offer_order__limio)
  return Number.isFinite(n) ? n : 50
}
/** Recommended first, then the catalog's dc_offer_order__limio. */
export const byCatalogOrder = (a, b) => Number(!!attrs(b).recommended__limio) - Number(!!attrs(a).recommended__limio) || offerOrder(a) - offerOrder(b)
/** What it costs afterwards, from the offer: "then £14.50 every 5 issues" / "Renews at £73.50 every 25 issues". */
export const renewalLine = (o) => (isAutoRenew(o) ? attrs(o).dc_renewal__limio || "" : "")
/** "Save 94%" from the RRP line, if any. */
export const saveOf = (o) => ((attrs(o).detailed_display_price__limio || "").match(/save\s+(\d+%)/i) || [])[1] || ""
/** The offers a visitor in `country` can buy (gift offers excluded). */
export const forCountry = (offers, country) => (offers || []).filter((o) => !isGiftOffer(o) && servesCountry(o, country))
/** The offer to headline for a title in a country: print first, then catalog order. */
export const leadOffer = (offers, country) => {
  const local = forCountry(offers, country)
  const print = local.filter((o) => packageOf(o) === "print")
  return [...(print.length ? print : local)].sort(byCatalogOrder)[0] || null
}
/** Every country the page's offers deliver to, home market first, then A–Z. */
export const pageCountries = (offers, home = "GB") => {
  const all = new Set()
  ;(offers || []).filter((o) => !isGiftOffer(o)).forEach((o) => countriesOf(o).forEach((c) => all.add(c)))
  return [...all].sort((a, b) => (a === home ? -1 : b === home ? 1 : countryName(a).localeCompare(countryName(b))))
}

/** Grey placeholder bars while data the page can't pre-render is loading. */
export const Skeleton = ({ lines = 3, className = "" }) => (
  <div className={`dc-skel ${className}`} role="status" aria-label="Loading">
    {Array.from({ length: lines }).map((_, i) => <span key={i} />)}
  </div>
)
