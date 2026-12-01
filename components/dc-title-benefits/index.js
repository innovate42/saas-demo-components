import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle } from "./titles"
import "./index.css"

/* "Top reasons to subscribe" for the selected title, from dc_title_reasons__limio (an HTML <ul>). */
const DcTitleBenefits = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct" } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  const items = ((title?.reasons || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<[^>]+>/g, "").trim()).filter(Boolean)
  if (!items.length) return null

  return (
    <section className={`dctb dctb--${skin}`}>
      <h2>Top reasons to subscribe to {title.name}</h2>
      <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </section>
  )
}

export default DcTitleBenefits
