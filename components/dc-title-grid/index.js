import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { groupTitles, priceValue, gbp, attrs, byCatalogOrder, saveOf, isAutoRenew } from "./titles"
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
          const own = t.offers.filter((o) => !attrs(o).is_gift__limio)
          const uk = own.filter((o) => (attrs(o).dc_region__limio || "uk") === "uk")
          const lead = [...(uk.length ? uk : own.length ? own : t.offers)].sort(byCatalogOrder)[0]
          const la = attrs(lead)
          const single = own.length === 1
          const save = saveOf(lead)
          const href = `${detailUrl}${detailUrl.includes("?") ? "&" : "?"}title=${encodeURIComponent(t.slug)}`
          const price = la.display_price__limio || gbp(priceValue(lead))
          return (
            <a key={t.slug} className="dctg-card" href={href}>
              <div className="dctg-media">
                {save && <span className="dctg-save">Save {save}</span>}
                {t.image && <img src={t.image} alt={t.name} />}
              </div>
              <div className="dctg-body">
                <h3>{t.name}</h3>
                {t.tagline && <p>{t.tagline}</p>}
                <div className="dctg-foot">
                  <span className="dctg-from">
                    {single ? "" : isAutoRenew(lead) ? `${la.display_name__limio} for ` : "From "}
                    <b>{price}</b>
                  </span>
                  <span className="dctg-cta">{single ? "View" : "View offers"}</span>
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
