import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useCountry } from "./titles"
import { CATEGORIES, Icon, useShopTitles, setShopFilter } from "./shop"
import "./shop.css"
import "./index.css"

/*
 * "Browse by category" tiles. A tile shows each category that has titles, with a
 * count and the first titles' names. Clicking one filters the titles grid
 * (dc-shop-titles) and scrolls to it. Categories come from each title's
 * dc_title_category__limio; the heading is a prop.
 */
const DcShopCategories = () => {
  const { offers = [] } = useCampaign() || {}
  const { heading = "Browse by category" } = useStaticProps() || {}
  const titles = useShopTitles(offers, useCountry())
  const cats = CATEGORIES.map((c) => ({ ...c, list: titles.filter((t) => t.category === c.id) })).filter((c) => c.list.length)
  if (!cats.length) return null

  return (
    <div className="dch">
      <section className="dch-section">
        {heading && <div className="dch-head"><h2>{heading}</h2></div>}
        <ul className="dch-cats">
          {cats.map((c) => (
            <li key={c.id}>
              <button type="button" className={`dch-cat dch-cat--${c.id}`} onClick={() => setShopFilter({ cat: c.id }, { scroll: true })}>
                <span className="dch-cat__icon"><Icon name={c.icon} size={22} /></span>
                <span className="dch-cat__text">
                  <b>{c.label}</b>
                  <small>{c.list.slice(0, 2).map((t) => t.name).join(", ")}{c.list.length > 2 ? ` + ${c.list.length - 2} more` : ""}</small>
                </span>
                <span className="dch-cat__n">{c.list.length}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default DcShopCategories
