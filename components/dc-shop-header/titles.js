import React, { useEffect, useState } from "react"
import "./skel.css"

// Shared by the DC catalog components (copied into each one, because components build independently).
// Title-level data lives on every offer of a title as custom catalog attributes:
//   dc_title__limio (slug), dc_title_name__limio, dc_title_tagline__limio, dc_title_image__limio,
//   dc_title_hero__limio, dc_title_description__limio, dc_title_reasons__limio
// Offer-level, standard Limio fields: group__limio (print | digital | bundle; blank = print),
// display_description__limio (the renewal line, "then £14.50 every 5 issues"), allowed_countries__limio.
// The old dc_package__limio / dc_renewal__limio are still read as a fallback.
// Order comes from the page: titles and offers keep the order of the page's offers
// (drag them in Page Settings). There are no sort-order fields on the offers.
export const attrs = (o) => o?.data?.attributes || {}

export const titleSlug = (o) => {
  const a = attrs(o)
  if (a.dc_title__limio) return a.dc_title__limio
  const product = (o?.data?.products?.[0] || o?.data?.productBundles?.[0]?.product_path || "").replace(/^\/products\//, "")
  return product.replace(/^DC (The )?/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
}

/** [{ slug, name, tagline, image, hero, description, reasons, order, offers[] }] in page order: a title's
 * position is where its first offer sits in the page's offer list; order is that position (0, 1, 2…). */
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
    t.order = t.order ?? map.size
    t.offers.push(o)
    map.set(slug, t)
  })
  return [...map.values()]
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
const PACKAGES = ["print", "digital", "bundle"]
export const packageOf = (o) => (PACKAGES.includes(attrs(o).group__limio) ? attrs(o).group__limio : attrs(o).dc_package__limio || "print")
export const priceValue = (o) => Number(attrs(o).price__limio?.[0]?.value || 0)
export const gbp = (n) => `£${Number(n).toFixed(2)}`
export const isAutoRenew = (o) => attrs(o).autoRenew__limio !== false
/** Recommended first; otherwise the page's offer order is kept (Array.sort is stable). */
export const byCatalogOrder = (a, b) => Number(!!attrs(b).recommended__limio) - Number(!!attrs(a).recommended__limio)
/** What it costs afterwards, from the offer: "then £14.50 every 5 issues" / "Renews at £73.50 every 25 issues". */
export const renewalLine = (o) => (isAutoRenew(o) ? attrs(o).display_description__limio || attrs(o).dc_renewal__limio || "" : "")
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
