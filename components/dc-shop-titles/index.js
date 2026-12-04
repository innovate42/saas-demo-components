import React, { useEffect, useState } from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useCountry, countryName, priceValue, Skeleton } from "./titles"
import { CATEGORIES, catLabel, stripHtml, savePct, useShopTitles, useShopFilter, setShopFilter, TitleCard } from "./shop"
import "./shop.css"
import "./index.css"

/*
 * Every title on the page, with category chips, a how-often filter, sort, and
 * "Load more". Search and category are shared with the header and category tiles
 * (?q=, ?cat=, "dc-shop-filter"), so they all stay in step. Titles come from the
 * page's offers; only those delivering to the visitor's country show.
 * Heading, page size, card link and which tools show are props.
 */
const FREQUENCIES = [["weekly", "Weekly"], ["fortnightly", "Fortnightly"], ["monthly", "Monthly"]]
const SORTS = [["featured", "Featured"], ["price", "Lowest price"], ["saving", "Biggest saving"], ["name", "A to Z"]]

const DcShopTitles = () => {
  const { offers = [] } = useCampaign() || {}
  const p = useStaticProps() || {}
  const { heading = "All titles", detailUrl = "/dc-title", showCategoryChips = true, showFrequency = true, showSort = true, cardCta = "View offers" } = p
  const pageSize = Math.max(4, Number(p.pageSize) || 8)
  const country = useCountry()
  const titles = useShopTitles(offers, country)
  const { q: query, cat } = useShopFilter()
  const [freq, setFreq] = useState("")
  const [sort, setSort] = useState("featured")
  const [shown, setShown] = useState(pageSize)
  useEffect(() => setShown(pageSize), [query, cat, freq, sort, country, pageSize])

  const catCounts = Object.fromEntries(CATEGORIES.map((c) => [c.id, titles.filter((t) => t.category === c.id).length]))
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
  const clearAll = () => { setShopFilter({ q: "", cat: "" }); setFreq(""); setSort("featured") }
  const showTools = showCategoryChips !== false || (showFrequency !== false && freqsPresent.length > 1) || showSort !== false

  return (
    <div className="dch">
      <section className="dch-section dch-browse" id="dch-all">
        <div className="dch-head">
          <h2>{cat ? catLabel(cat) : heading}</h2>
          <p className="dch-count" aria-live="polite">{country === undefined ? "" : `${results.length} ${results.length === 1 ? "title" : "titles"}${country && country !== "GB" ? ` delivering to ${countryName(country)}` : ""}`}</p>
        </div>
        {showTools && (
          <div className="dch-tools">
            {showCategoryChips !== false && (
              <div className="dch-chips" role="group" aria-label="Category">
                <button type="button" aria-pressed={!cat} className={!cat ? "on" : ""} onClick={() => setShopFilter({ cat: "" })}>All</button>
                {CATEGORIES.filter((c) => catCounts[c.id]).map((c) => (
                  <button type="button" key={c.id} aria-pressed={cat === c.id} className={cat === c.id ? "on" : ""} onClick={() => setShopFilter({ cat: cat === c.id ? "" : c.id })}>
                    {c.label} <span>{catCounts[c.id]}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="dch-tools__right">
              {showFrequency !== false && freqsPresent.length > 1 && (
                <div className="dch-seg" role="group" aria-label="How often">
                  <button type="button" aria-pressed={!freq} className={!freq ? "on" : ""} onClick={() => setFreq("")}>Any</button>
                  {freqsPresent.map(([id, label]) => (
                    <button type="button" key={id} aria-pressed={freq === id} className={freq === id ? "on" : ""} onClick={() => setFreq(freq === id ? "" : id)}>{label}</button>
                  ))}
                </div>
              )}
              {showSort !== false && (
                <div className="dch-sort">
                  <span>Sort</span>
                  <select aria-label="Sort titles" value={sort} onChange={(e) => setSort(e.target.value)}>
                    {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </div>
              )}
            </div>
          </div>
        )}
        {q && <p className="dch-searching">Results for <b>“{query.trim()}”</b> <button type="button" className="dch-link" onClick={() => setShopFilter({ q: "" })}>Clear search</button></p>}

        {country === undefined ? (
          <Skeleton lines={4} className="dc-skel--cards" />
        ) : results.length ? (
          <>
            <ul className="dch-grid">
              {results.slice(0, shown).map((t) => <li key={t.slug}><TitleCard t={t} detailUrl={detailUrl} ctaLabel={cardCta} /></li>)}
            </ul>
            {results.length > shown && (
              <div className="dch-more">
                <p>Showing {shown} of {results.length}</p>
                <div className="dch-progress" aria-hidden="true"><span style={{ width: `${(shown / results.length) * 100}%` }} /></div>
                <button type="button" className="dch-pill dch-pill--navy" onClick={() => setShown((n) => n + pageSize)}>Load more titles</button>
              </div>
            )}
          </>
        ) : (
          <div className="dch-empty" role="status">
            <p><b>No titles match.</b> Try another word or category{country !== "GB" ? ", or note that some titles deliver to the UK only" : ""}.</p>
            <button type="button" className="dch-pill dch-pill--navy" onClick={clearAll}>Show all titles</button>
          </div>
        )}
      </section>
    </div>
  )
}

export default DcShopTitles
