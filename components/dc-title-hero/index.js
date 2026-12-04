import React, { useState } from "react"
import { useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, useCountry, leadOffer, attrs, priceValue, gbp, Skeleton } from "./titles"
import "./index.css"

/*
 * Hero for the selected title: image, name, rating, tagline, gift notice and description.
 * Each one is a prop in the page builder. A prop left blank falls back to the title's
 * catalog data on its offers (dc_title_*__limio), so one page can still serve every
 * title with ?title= (DC Title). Fill the props in on a single-title landing page.
 * The price chip shows the lead offer in the visitor's country; it can be switched off.
 */
const pick = (prop, fallback) => (typeof prop === "string" && prop.replace(/<[^>]+>/g, "").trim() ? prop : fallback)
const DcTitleHero = () => {
  const { offers = [] } = useCampaign() || {}
  const p = useStaticProps() || {}
  const { skin = "dct", showPriceChip = true } = p
  const title = useSelectedTitle(offers)
  const country = useCountry()
  const [open, setOpen] = useState(false)
  if (title === undefined) return <Skeleton lines={5} />
  if (!title) return null
  const name = pick(p.name, title.name)
  const image = pick(p.image, title.hero || title.image)
  const rating = pick(p.rating, title.rating)
  const tagline = pick(p.tagline, title.tagline)
  const notice = pick(p.notice, title.cutoff)
  const description = pick(p.description, title.description)

  const lead = country ? leadOffer(title.offers, country) : null
  const la = attrs(lead)
  const price = lead ? la.display_price__limio || gbp(priceValue(lead)) : ""
  const chip = showPriceChip === false ? "" : lead ? (la.display_name__limio ? `${la.display_name__limio} for ${price}` : `From ${price}`) : ""

  return (
    <section className={`dcth dcth--${skin}`}>
      <div className="dcth-media">{image && <img src={image} alt={`${name} cover`} />}</div>
      <div className="dcth-info">
        <h1>{name}</h1>
        {rating && <div className="dcth-trust"><span aria-hidden="true">★★★★★</span> {rating} on Trustpilot</div>}
        {tagline && <p className="dcth-tagline">{tagline}</p>}
        {chip && <a className="dcth-chip" href="#offers">{chip} · See offers ↓</a>}
        {notice && <p className="dcth-cutoff"><span aria-hidden="true">🎁</span> {notice}</p>}
        {description && (
          <>
            <div className={`dcth-desc${open ? " open" : ""}`} dangerouslySetInnerHTML={{ __html: sanitiseHTML(description) }} />
            <button className="dcth-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? "Show less" : "Read more"}</button>
          </>
        )}
      </div>
    </section>
  )
}

export default DcTitleHero
