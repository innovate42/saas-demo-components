import React from "react"
import { useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle } from "./titles"
import "./index.css"

/* Hero for the selected title: image, name, tagline, description — all from the catalog. */
const DcTitleHero = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct" } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  if (!title) return null

  return (
    <section className={`dcth dcth--${skin}`}>
      <div className="dcth-media">{(title.hero || title.image) && <img src={title.hero || title.image} alt={title.name} />}</div>
      <div className="dcth-info">
        <h1>{title.name}</h1>
        <div className="dcth-trust"><span>★★★★★</span> Rated Excellent on Trustpilot</div>
        {title.tagline && <p className="dcth-tagline">{title.tagline}</p>}
        {title.description && <div className="dcth-desc" dangerouslySetInnerHTML={{ __html: sanitiseHTML(title.description) }} />}
      </div>
    </section>
  )
}

export default DcTitleHero
