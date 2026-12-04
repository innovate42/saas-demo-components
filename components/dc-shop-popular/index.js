import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useCountry } from "./titles"
import { useShopTitles, useShopFilter, scrollToTitles, TitleCard } from "./shop"
import "./shop.css"
import "./index.css"

/*
 * "Most popular": a numbered rail of title cards, in the titles' catalog order
 * (dc_title_order__limio). Titles in the "Annuals & gifts" category are left out.
 * It hides while the visitor is searching or filtering, so the grid gets the room.
 * Heading, number of cards and the card link are props.
 */
const DcShopPopular = () => {
  const { offers = [] } = useCampaign() || {}
  const { heading = "Most popular", count = "6", detailUrl = "/dc-title", viewAllLabel = "View all", hideWhileFiltering = true } = useStaticProps() || {}
  const titles = useShopTitles(offers, useCountry())
  const filter = useShopFilter()
  const popular = titles.filter((t) => t.category !== "annuals-gifts").slice(0, Math.max(1, Number(count) || 6))
  if (popular.length < 3 || (hideWhileFiltering !== false && (filter.q || filter.cat))) return null

  return (
    <div className="dch">
      <section className="dch-section">
        <div className="dch-head">
          {heading && <h2>{heading}</h2>}
          {viewAllLabel && <button type="button" className="dch-link" onClick={scrollToTitles}>{viewAllLabel}</button>}
        </div>
        <ul className="dch-rail">
          {popular.map((t, i) => <li key={t.slug}><TitleCard t={t} detailUrl={detailUrl} rank={i + 1} /></li>)}
        </ul>
      </section>
    </div>
  )
}

export default DcShopPopular
