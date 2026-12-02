import React, { useState } from "react"
import { useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, useCountry, leadOffer, attrs, priceValue, gbp, Skeleton } from "./titles"
import "./index.css"

/* Hero for the selected title: image, name, rating, tagline, gift cut-off and description, all from the catalog.
 * The price chip shows the lead offer in the visitor's country. */
const DcTitleHero = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct" } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  const country = useCountry()
  const [open, setOpen] = useState(false)
  if (title === undefined) return <Skeleton lines={5} />
  if (!title) return null

  const lead = country ? leadOffer(title.offers, country) : null
  const la = attrs(lead)
  const price = lead ? la.display_price__limio || gbp(priceValue(lead)) : ""
  const chip = lead ? (la.display_name__limio ? `${la.display_name__limio} for ${price}` : `From ${price}`) : ""

  return (
    <section className={`dcth dcth--${skin}`}>
      <div className="dcth-media">{(title.hero || title.image) && <img src={title.hero || title.image} alt={`${title.name} cover`} />}</div>
      <div className="dcth-info">
        <h1>{title.name}</h1>
        {title.rating && <div className="dcth-trust"><span aria-hidden="true">★★★★★</span> {title.rating} on Trustpilot</div>}
        {title.tagline && <p className="dcth-tagline">{title.tagline}</p>}
        {chip && <a className="dcth-chip" href="#offers">{chip} · See offers ↓</a>}
        {title.cutoff && <p className="dcth-cutoff"><span aria-hidden="true">🎁</span> {title.cutoff}</p>}
        {title.description && (
          <>
            <div className={`dcth-desc${open ? " open" : ""}`} dangerouslySetInnerHTML={{ __html: sanitiseHTML(title.description) }} />
            <button className="dcth-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? "Show less" : "Read more"}</button>
          </>
        )}
      </div>
    </section>
  )
}

export default DcTitleHero
