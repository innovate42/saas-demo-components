import React, { useEffect, useMemo, useRef, useState } from "react"
import { useCampaign, useBasket } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import {
  groupTitles, useCountry, chooseCountry, pageCountries, countryName, flagOf,
  forCountry, leadOffer, attrs, priceValue, gbp, saveOf, isAutoRenew, isGiftOffer, Skeleton
} from "./titles"
import "./index.css"

/*
 * The DC Thomson Shop homepage, in one component so the header's search and
 * category links drive the grid below them.
 *
 * Every title on the page's offers (label dctitles), grouped by dc_title__limio.
 * Category: dc_title_category__limio. Frequency: dc_title_frequency__limio.
 * The visitor's country (IP, ?country= or the header picker) decides which
 * titles and prices show. ?q= and ?cat= open the page already filtered.
 */

const CATEGORIES = [
  { id: "women-fiction", label: "Women & fiction", icon: "book" },
  { id: "puzzles", label: "Puzzles", icon: "puzzle" },
  { id: "kids-comics", label: "Kids & comics", icon: "star" },
  { id: "scotland-sport", label: "Scotland & sport", icon: "flag" },
  { id: "annuals-gifts", label: "Annuals & gifts", icon: "gift" },
]
const catLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || ""
const FREQUENCIES = [["weekly", "Weekly"], ["fortnightly", "Fortnightly"], ["monthly", "Monthly"]]
const SORTS = [["featured", "Featured"], ["price", "Lowest price"], ["saving", "Biggest saving"], ["name", "A to Z"]]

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
const Icon = ({ name, size = 20 }) => (
  <svg className="dch-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d={ICONS[name]} fill={name === "gift" ? "none" : "currentColor"} stroke={name === "gift" ? "currentColor" : "none"} strokeWidth="2" strokeLinejoin="round" />
  </svg>
)

const stripHtml = (s) => String(s || "").replace(/<[^>]+>/g, " ")
const savePct = (o) => Number((saveOf(o) || "0").replace("%", "")) || 0
const hrefFor = (base, slug, extra = "") => `${base}${base.includes("?") ? "&" : "?"}title=${encodeURIComponent(slug)}${extra}`

/** "£5.00 for 3 issues", or "From £5.00" when the title has several offers. */
const priceLine = (t) => {
  const la = attrs(t.lead)
  const price = la.display_price__limio || gbp(priceValue(t.lead))
  if (t.local.length > 1) return { pre: "From", price, post: "" }
  return { pre: "", price, post: isAutoRenew(t.lead) && la.display_name__limio ? `for ${la.display_name__limio}` : "" }
}

const TitleCard = ({ t, detailUrl, rank }) => {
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
        <span className="dch-card__cta" aria-hidden="true">View offers</span>
      </div>
    </a>
  )
}

const DcHome = () => {
  const { offers = [] } = useCampaign() || {}
  const { orderItems = [] } = useBasket() || {}
  const props = useStaticProps() || {}
  const {
    logo, heroEyebrow, heroHeading, heroText, strip = "",
    detailUrl = "/dc-title", checkoutUrl = "/dc-shop-checkout", accountUrl = "/dc-account",
  } = props
  const pageSize = Math.max(4, Number(props.pageSize) || 8)
  const country = useCountry()

  const [query, setQuery] = useState("")
  const [cat, setCat] = useState("")
  const [freq, setFreq] = useState("")
  const [sort, setSort] = useState("featured")
  const [shown, setShown] = useState(pageSize)
  const browseRef = useRef(null)
  const searchRef = useRef(null)

  // ?q= and ?cat= after hydration: the page is pre-built without a query string.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    if (p.get("q")) setQuery(p.get("q"))
    if (CATEGORIES.some((c) => c.id === p.get("cat"))) setCat(p.get("cat"))
  }, [])
  // Keep the URL shareable as filters change.
  useEffect(() => {
    if (country === undefined) return
    const u = new URL(window.location.href)
    query ? u.searchParams.set("q", query) : u.searchParams.delete("q")
    cat ? u.searchParams.set("cat", cat) : u.searchParams.delete("cat")
    window.history.replaceState(window.history.state, "", u.toString())
  }, [query, cat, country])
  useEffect(() => setShown(pageSize), [query, cat, freq, sort, country, pageSize])

  const allTitles = useMemo(() => groupTitles(offers).map((t) => {
    const a = attrs(t.offers[0])
    return { ...t, category: a.dc_title_category__limio || "", frequency: a.dc_title_frequency__limio || "", hasGift: t.offers.some(isGiftOffer) }
  }), [offers])

  // Before hydration the country is unknown: show every title, prices from the home market.
  const titles = useMemo(() => allTitles
    .map((t) => ({ ...t, local: forCountry(t.offers, country || "GB") }))
    .filter((t) => t.local.length)
    .map((t) => ({ ...t, lead: leadOffer(t.offers, country || "GB") })), [allTitles, country])

  const countries = pageCountries(offers)
  const basketCount = (orderItems || []).filter((i) => i?.offer).length
  const catCounts = Object.fromEntries(CATEGORIES.map((c) => [c.id, titles.filter((t) => t.category === c.id)]))
  const freqsPresent = FREQUENCIES.filter(([id]) => titles.some((t) => t.frequency === id))

  const q = query.trim().toLowerCase()
  const results = titles
    .filter((t) => !cat || t.category === cat)
    .filter((t) => !freq || t.frequency === freq)
    .filter((t) => !q || [t.name, t.tagline, catLabel(t.category), stripHtml(t.description)].join(" ").toLowerCase().includes(q))
    .sort((a, b) => {
      if (sort === "price") return priceValue(a.lead) - priceValue(b.lead)
      if (sort === "saving") return savePct(b.lead) - savePct(a.lead)
      if (sort === "name") return a.name.localeCompare(b.name)
      return (a.order ?? 99) - (b.order ?? 99)
    })
  const filtered = !!(q || cat || freq)
  const popular = titles.filter((t) => t.category !== "annuals-gifts").slice(0, 6)
  const heroCovers = titles.filter((t) => t.image && t.category !== "annuals-gifts").slice(0, 5)
  const gifts = titles.filter((t) => t.hasGift)
  const fromPrice = titles.length ? Math.min(...titles.map((t) => priceValue(t.lead)).filter((n) => n > 0)) : 0

  const goBrowse = () => browseRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  const pickCat = (id) => { setCat(id); setFreq(""); goBrowse() }
  const clearAll = () => { setQuery(""); setCat(""); setFreq(""); setSort("featured") }

  return (
    <div className="dch">
      {/* ---------- Header ---------- */}
      <div className="dch-top" role="banner">
        <div className="dch-strip">
          <ul>
            {strip.split("|").map((s) => s.trim()).filter(Boolean).map((s, i) => (
              <li key={s}>{i === 0 && <span className="dch-stars" aria-hidden="true">★★★★★</span>}{s}</li>
            ))}
          </ul>
        </div>
        <div className="dch-bar">
          <a className="dch-logo" href="/dc-shop" aria-label="DC Thomson Shop home">
            {logo ? <img src={logo} alt="DC Thomson Shop" /> : "DC Thomson Shop"}
          </a>
          <form className="dch-search" role="search" onSubmit={(e) => { e.preventDefault(); goBrowse() }}>
            <Icon name="search" />
            <input
              ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${titles.length || ""} magazines, comics and puzzles`} aria-label="Search titles"
            />
          </form>
          <div className="dch-actions">
            {countries.length > 1 && (
              <div className="dch-country">
                <span className="dch-country__label">Deliver to</span>
                <span className="dch-country__row">
                  <span aria-hidden="true">{country && countries.includes(country) ? flagOf(country) : "🌍"}</span>
                  <select aria-label="Deliver to" value={country && countries.includes(country) ? country : ""} disabled={!country} onChange={(e) => chooseCountry(e.target.value)}>
                    {!(country && countries.includes(country)) && <option value="" disabled>Choose</option>}
                    {countries.map((cc) => <option key={cc} value={cc}>{countryName(cc)}</option>)}
                  </select>
                </span>
              </div>
            )}
            <a className="dch-action" href={accountUrl}><Icon name="user" /><span>My Account</span></a>
            <a className="dch-action" href={checkoutUrl}>
              <span className="dch-basket"><Icon name="basket" />{basketCount > 0 && <span className="dch-basket__n">{basketCount}</span>}</span>
              <span>Basket</span>
            </a>
          </div>
        </div>
        <nav className="dch-nav" aria-label="Categories">
          <button type="button" className={!cat ? "on" : ""} onClick={() => pickCat("")}>All titles</button>
          {CATEGORIES.filter((c) => catCounts[c.id]?.length).map((c) => (
            <button type="button" key={c.id} className={cat === c.id ? "on" : ""} onClick={() => pickCat(c.id)}>{c.label}</button>
          ))}
          {gifts.length > 0 && <a href="#dch-gifts">Gift subscriptions</a>}
        </nav>
      </div>

      {/* ---------- Hero ---------- */}
      <section className="dch-hero">
        <div className="dch-hero__copy">
          {heroEyebrow && <p className="dch-eyebrow">{heroEyebrow}</p>}
          <h1>{heroHeading}</h1>
          {heroText && <p className="dch-hero__text">{heroText}</p>}
          <div className="dch-hero__ctas">
            <button type="button" className="dch-pill dch-pill--yellow" onClick={goBrowse}>Browse all {titles.length} titles</button>
            {gifts.length > 0 && <a className="dch-pill dch-pill--ghost" href="#dch-gifts">Give a gift</a>}
          </div>
          <ul className="dch-hero__facts">
            <li><b>{titles.length}</b> titles</li>
            {fromPrice > 0 && <li>From <b>{gbp(fromPrice)}</b></li>}
            <li><b>One</b> basket, one checkout</li>
          </ul>
        </div>
        <div className="dch-fan" aria-hidden="true">
          {heroCovers.map((t, i) => (
            <img key={t.slug} src={t.image} alt="" style={{ "--i": i, "--n": heroCovers.length }} />
          ))}
        </div>
      </section>

      {/* ---------- Categories ---------- */}
      <section className="dch-section">
        <div className="dch-head"><h2>Browse by category</h2></div>
        <ul className="dch-cats">
          {CATEGORIES.filter((c) => catCounts[c.id]?.length).map((c) => {
            const list = catCounts[c.id]
            return (
              <li key={c.id}>
                <button type="button" className={`dch-cat dch-cat--${c.id}`} onClick={() => pickCat(c.id)}>
                  <span className="dch-cat__icon"><Icon name={c.icon} size={22} /></span>
                  <span className="dch-cat__text">
                    <b>{c.label}</b>
                    <small>{list.slice(0, 2).map((t) => t.name).join(", ")}{list.length > 2 ? ` + ${list.length - 2} more` : ""}</small>
                  </span>
                  <span className="dch-cat__n">{list.length}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      {/* ---------- Most popular ---------- */}
      {!filtered && popular.length > 2 && (
        <section className="dch-section">
          <div className="dch-head">
            <h2>Most popular</h2>
            <button type="button" className="dch-link" onClick={goBrowse}>View all</button>
          </div>
          <ul className="dch-rail">
            {popular.map((t, i) => <li key={t.slug}><TitleCard t={t} detailUrl={detailUrl} rank={i + 1} /></li>)}
          </ul>
        </section>
      )}

      {/* ---------- All titles ---------- */}
      <section className="dch-section dch-browse" ref={browseRef} id="dch-all">
        <div className="dch-head">
          <h2>{cat ? catLabel(cat) : "All titles"}</h2>
          <p className="dch-count" aria-live="polite">{country === undefined ? "" : `${results.length} ${results.length === 1 ? "title" : "titles"}${country && country !== "GB" ? ` delivering to ${countryName(country)}` : ""}`}</p>
        </div>
        <div className="dch-tools">
          <div className="dch-chips" role="group" aria-label="Category">
            <button type="button" aria-pressed={!cat} className={!cat ? "on" : ""} onClick={() => setCat("")}>All</button>
            {CATEGORIES.filter((c) => catCounts[c.id]?.length).map((c) => (
              <button type="button" key={c.id} aria-pressed={cat === c.id} className={cat === c.id ? "on" : ""} onClick={() => setCat(cat === c.id ? "" : c.id)}>
                {c.label} <span>{catCounts[c.id].length}</span>
              </button>
            ))}
          </div>
          <div className="dch-tools__right">
            {freqsPresent.length > 1 && (
              <div className="dch-seg" role="group" aria-label="How often">
                <button type="button" aria-pressed={!freq} className={!freq ? "on" : ""} onClick={() => setFreq("")}>Any</button>
                {freqsPresent.map(([id, label]) => (
                  <button type="button" key={id} aria-pressed={freq === id} className={freq === id ? "on" : ""} onClick={() => setFreq(freq === id ? "" : id)}>{label}</button>
                ))}
              </div>
            )}
            <div className="dch-sort">
              <span>Sort</span>
              <select aria-label="Sort titles" value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </div>
          </div>
        </div>
        {q && <p className="dch-searching">Results for <b>“{query.trim()}”</b> <button type="button" className="dch-link" onClick={() => setQuery("")}>Clear search</button></p>}

        {country === undefined ? (
          <Skeleton lines={4} className="dc-skel--cards" />
        ) : results.length ? (
          <>
            <ul className="dch-grid">
              {results.slice(0, shown).map((t) => <li key={t.slug}><TitleCard t={t} detailUrl={detailUrl} /></li>)}
            </ul>
            {results.length > shown && (
              <div className="dch-more">
                <p>Showing {shown} of {results.length}</p>
                <div className="dch-progress" aria-hidden="true"><span style={{ width: `${(shown / results.length) * 100}%` }} /></div>
                <button type="button" className="dch-pill dch-pill--navy" onClick={() => setShown((n) => n + pageSize)}>
                  Load more titles
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="dch-empty" role="status">
            <p><b>No titles match.</b> Try another word or category{country !== "GB" ? `, or note that some titles deliver to the UK only` : ""}.</p>
            <button type="button" className="dch-pill dch-pill--navy" onClick={clearAll}>Show all titles</button>
          </div>
        )}
      </section>

      {/* ---------- Gifts ---------- */}
      {gifts.length > 0 && (
        <section className="dch-gifts" id="dch-gifts">
          <div className="dch-gifts__copy">
            <p className="dch-eyebrow">Gift subscriptions</p>
            <h2>A gift that arrives all year</h2>
            <p>Pay once, choose the day it starts and add a message. They get a gift code by email and you get a certificate to print.</p>
          </div>
          <ul className="dch-gifts__list">
            {gifts.map((t) => (
              <li key={t.slug}>
                <a href={hrefFor(detailUrl, t.slug, "&buy=gift")}>
                  {t.image && <img src={t.image} alt="" loading="lazy" />}
                  <span>{t.name}</span>
                  <small>Give as a gift</small>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="dch-promise" aria-label="Why subscribe with us">
        <ul>
          <li><b>Free UK delivery</b><span>On every print subscription</span></li>
          <li><b>Early access</b><span>Before it reaches the shops</span></li>
          <li><b>Cancel anytime</b><span>Manage it all in My Account</span></li>
          <li><b>One checkout</b><span>Mix titles, pay once</span></li>
        </ul>
      </section>
    </div>
  )
}

export default DcHome
