import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { groupTitles, priceValue, gbp, attrs } from "./titles"
import "./index.css"

/* One card per title on the page, linking to the shared detail page (?title=slug). */
const DcTitleGrid = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", detailUrl = "/dc-title" } = useStaticProps() || {}
  const titles = groupTitles(offers)
  if (!titles.length) return null

  return (
    <div className={`dctg dctg--${skin}`}>
      <div className="dctg-grid">
        {titles.map((t) => {
          const from = Math.min(...t.offers.map(priceValue).filter((n) => n > 0))
          const rec = t.offers.find((o) => attrs(o).recommended__limio)
          const href = `${detailUrl}${detailUrl.includes("?") ? "&" : "?"}title=${encodeURIComponent(t.slug)}`
          return (
            <a key={t.slug} className="dctg-card" href={href}>
              <div className="dctg-media">{t.image && <img src={t.image} alt={t.name} />}</div>
              <div className="dctg-body">
                <h3>{t.name}</h3>
                {t.tagline && <p>{t.tagline}</p>}
                <div className="dctg-foot">
                  <span className="dctg-from">
                    {rec ? attrs(rec).display_name__limio + " for " : "From "}
                    <b>{rec ? attrs(rec).display_price__limio || gbp(priceValue(rec)) : gbp(from)}</b>
                  </span>
                  <span className="dctg-cta">View offers</span>
                </div>
              </div>
            </a>
          )
        })}
      </div>
    </div>
  )
}

export default DcTitleGrid
