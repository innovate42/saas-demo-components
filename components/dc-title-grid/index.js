import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { groupTitles, useCountry, forCountry, leadOffer, countryName, priceValue, gbp, attrs, saveOf, isAutoRenew, Skeleton } from "./titles"
import "./index.css"

/*
 * One card per title the visitor's country can buy, linking to the shared
 * detail page (?title=slug). The card's price is the title's lead offer in
 * that country, print first.
 */
const DcTitleGrid = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", detailUrl = "/dc-title" } = useStaticProps() || {}
  const country = useCountry()
  if (country === undefined) return <Skeleton lines={4} className="dc-skel--cards" />

  const titles = groupTitles(offers)
    .map((t) => ({ ...t, local: forCountry(t.offers, country) }))
    .filter((t) => t.local.length)
  if (!titles.length) {
    return <p className={`dctg-empty dctg--${skin}`} role="status">We don't deliver to {countryName(country)} yet. Choose another country above.</p>
  }

  return (
    <div className={`dctg dctg--${skin}`}>
      <ul className="dctg-grid">
        {titles.map((t) => {
          const lead = leadOffer(t.offers, country)
          const la = attrs(lead)
          const single = t.local.length === 1
          const save = saveOf(lead)
          const href = `${detailUrl}${detailUrl.includes("?") ? "&" : "?"}title=${encodeURIComponent(t.slug)}`
          const price = la.display_price__limio || gbp(priceValue(lead))
          return (
            <li key={t.slug}>
              <a className="dctg-card" href={href}>
                <div className="dctg-media">
                  {save && <span className="dctg-save">Save {save}</span>}
                  {t.image && <img src={t.image} alt="" />}
                </div>
                <div className="dctg-body">
                  <h3>{t.name}</h3>
                  {t.tagline && <p>{t.tagline}</p>}
                  <div className="dctg-foot">
                    <span className="dctg-from">
                      {single ? "" : isAutoRenew(lead) && la.display_name__limio ? `${la.display_name__limio} for ` : "From "}
                      <b>{price}</b>
                    </span>
                    <span className="dctg-cta" aria-hidden="true">{single ? "View" : "View offers"}</span>
                  </div>
                </div>
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default DcTitleGrid
