import React, { useEffect, useMemo, useState } from "react"
import { groupTitles, forCountry, leadOffer, attrs, priceValue, gbp, saveOf, isAutoRenew, isGiftOffer } from "./titles"

/*
 * Shared by the DC Shop components (copied into each one, because components build
 * independently). The shop page is made of small components (strip, header, hero,
 * categories, popular, titles, gifts, promise) that talk to each other through:
 * - the URL: ?q= (search) and ?cat= (category), so a filtered page can be shared;
 * - a window event, "dc-shop-filter", sent whenever search or category changes;
 * - the element id "dch-all" on the titles grid, which the others scroll to;
 * - the element id "dch-gifts" on the gift band, which the header and hero link to.
 * Any of them can be left off the page, and the rest still work.
 *
 * Title data comes from the page's offers, grouped by dc_title__limio (see titles.js).
 * Category: dc_title_category__limio. Frequency: dc_title_frequency__limio.
 */

export const CATEGORIES = [
  { id: "women-fiction", label: "Women & fiction", icon: "book" },
  { id: "puzzles", label: "Puzzles", icon: "puzzle" },
  { id: "kids-comics", label: "Kids & comics", icon: "star" },
  { id: "scotland-sport", label: "Scotland & sport", icon: "flag" },
  { id: "annuals-gifts", label: "Annuals & gifts", icon: "gift" },
]
export const catLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || ""

const ICONS = {
  book: "M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2V5Zm16 0a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2V5Z",
  puzzle: "M10 3a2 2 0 0 1 4 0v1h4a1 1 0 0 1 1 1v4h1a2 2 0 0 1 0 4h-1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 0 0-4 0v1H6a1 1 0 0 1-1-1v-4H4a2 2 0 0 1 0-4h1V5a1 1 0 0 1 1-1h4V3Z",
  star: "m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z",
  flag: "M5 21V4h11l-1.5 4L16 12H7v9H5Z",
  gift: "M4 11h16v10H4V11Zm-1-4h18v4H3V7Zm9 0v14M12 7c-1.5-3-5-3-5-1s3 1 5 1Zm0 0c1.5-3 5-3 5-1s-3 1-5 1Z",
  search: "M10.5 3a7.5 7.5 0 0 1 5.9 12.1l4.3 4.3-1.4 1.4-4.3-4.3A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z",
  basket: "M7 8V7a5 5 0 0 1 10 0v1h3l-1.5 12h-13L4 8h3Zm2 0h6V7a3 3 0 0 0-6 0v1Z",
  user: "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9c0-4 3.6-7 8-7s8 3 8 7H4Z",
}
export const Icon = ({ name, size = 20 }) => (
  <svg className="dch-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d={ICONS[name]} fill={name === "gift" ? "none" : "currentColor"} stroke={name === "gift" ? "currentColor" : "none"} strokeWidth="2" strokeLinejoin="round" />
  </svg>
)

export const stripHtml = (s) => String(s || "").replace(/<[^>]+>/g, " ")
export const savePct = (o) => Number((saveOf(o) || "0").replace("%", "")) || 0
export const hrefFor = (base, slug, extra = "") => `${base}${base.includes("?") ? "&" : "?"}title=${encodeURIComponent(slug)}${extra}`

/** Every title on the page's offers that delivers to the country, with its lead offer. */
export const useShopTitles = (offers, country) => {
  const all = useMemo(() => groupTitles(offers).map((t) => {
    const a = attrs(t.offers[0])
    return { ...t, category: a.dc_title_category__limio || "", frequency: a.dc_title_frequency__limio || "", hasGift: t.offers.some(isGiftOffer) }
  }), [offers])
  // Before hydration the country is unknown: show every title, prices from the home market.
  return useMemo(() => all
    .map((t) => ({ ...t, local: forCountry(t.offers, country || "GB") }))
    .filter((t) => t.local.length)
    .map((t) => ({ ...t, lead: leadOffer(t.offers, country || "GB") })), [all, country])
}

/** "£5.00 for 3 issues", or "From £5.00" when the title has several offers. */
const priceLine = (t) => {
  const la = attrs(t.lead)
  const price = la.display_price__limio || gbp(priceValue(t.lead))
  if (t.local.length > 1) return { pre: "From", price, post: "" }
  return { pre: "", price, post: isAutoRenew(t.lead) && la.display_name__limio ? `for ${la.display_name__limio}` : "" }
}

export const TitleCard = ({ t, detailUrl, rank, ctaLabel = "View offers" }) => {
  const p = priceLine(t)
  const save = saveOf(t.lead)
  return (
    <a className="dch-card" href={hrefFor(detailUrl, t.slug)}>
      <div className="dch-cover">
        {save && <span className="dch-save">Save {save}</span>}
        {rank ? <span className="dch-rank" aria-label={`Number ${rank}`}>{rank}</span> : null}
        {t.image ? <img src={t.image} alt="" loading="lazy" /> : <span className="dch-cover__ph">{t.name}</span>}
      </div>
      <div className="dch-card__body">
        {t.category && <span className="dch-card__cat">{catLabel(t.category)}</span>}
        <h3>{t.name}</h3>
        {t.tagline && <p className="dch-card__tag">{t.tagline}</p>}
        <p className="dch-card__price">
          {p.pre && <span>{p.pre} </span>}<b>{p.price}</b>{p.post && <span> {p.post}</span>}
        </p>
        {ctaLabel && <span className="dch-card__cta" aria-hidden="true">{ctaLabel}</span>}
      </div>
    </a>
  )
}

/* ---------- Search and category, shared across the page ---------- */
export const FILTER_EVENT = "dc-shop-filter"
const readUrl = () => {
  const p = new URLSearchParams(window.location.search)
  const cat = p.get("cat") || ""
  return { q: p.get("q") || "", cat: CATEGORIES.some((c) => c.id === cat) ? cat : "" }
}
const current = () => window.__dcShopFilter || readUrl()

/** The grid of all titles (dc-shop-titles), if it is on the page. */
export const scrollToTitles = () => document.getElementById("dch-all")?.scrollIntoView({ behavior: "smooth", block: "start" })

/** Change the search or category for every DC Shop component on the page, and keep the URL shareable. */
export const setShopFilter = (patch, { scroll = false } = {}) => {
  const next = { ...current(), ...patch }
  window.__dcShopFilter = next
  const u = new URL(window.location.href)
  next.q ? u.searchParams.set("q", next.q) : u.searchParams.delete("q")
  next.cat ? u.searchParams.set("cat", next.cat) : u.searchParams.delete("cat")
  window.history.replaceState(window.history.state, "", u.toString())
  window.dispatchEvent(new CustomEvent(FILTER_EVENT, { detail: next }))
  if (scroll) scrollToTitles()
}

/** { q, cat } for this page. Read after hydration: the page is pre-built without a query string. */
export const useShopFilter = () => {
  const [filter, setFilter] = useState({ q: "", cat: "" })
  useEffect(() => {
    setFilter(current())
    const on = (e) => setFilter(e.detail)
    window.addEventListener(FILTER_EVENT, on)
    return () => window.removeEventListener(FILTER_EVENT, on)
  }, [])
  return filter
}

/** Split "a|b|c" or a list prop of { label } into clean strings. */
export const lines = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x?.label)) : String(v || "").split("|"))
  .map((s) => (s || "").trim()).filter(Boolean)
