import React from "react"
import { useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, isAutoRenew, Skeleton } from "./titles"
import "./index.css"

/*
 * The selected title's reasons list. Set the heading and the reasons as props in the
 * page builder. Left blank, they fall back to the title's catalog data on its offers
 * (dc_title_reasons__limio, an HTML <ul>, and dc_title_reasons_heading__limio), so one
 * page can still serve every title with ?title= (DC Title). With no heading anywhere:
 * "Top reasons to subscribe to …" for subscriptions, "Why you'll love the …" otherwise.
 */
const DcTitleBenefits = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", heading: headingProp = "", reasons = [] } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  if (title === undefined) return <Skeleton lines={4} />
  const fromProps = (Array.isArray(reasons) ? reasons : []).map((r) => (r?.label || "").trim()).filter(Boolean)
  const items = fromProps.length ? fromProps : ((title?.reasons || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<\/?li[^>]*>/gi, "").trim()).filter(Boolean)
  if (!title || !items.length) return null
  const subscribable = title.offers.some(isAutoRenew)
  const heading = headingProp.trim() || title.reasonsHeading || (subscribable ? `Top reasons to subscribe to ${title.name}` : `Why you'll love the ${title.name}`)

  return (
    <section className={`dctb dctb--${skin}`}>
      <h2>{heading}</h2>
      <ul>{items.map((t, i) => <li key={i} dangerouslySetInnerHTML={{ __html: sanitiseHTML(t) }} />)}</ul>
    </section>
  )
}

export default DcTitleBenefits
