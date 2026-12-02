import React from "react"
import { useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, isAutoRenew, Skeleton } from "./titles"
import "./index.css"

/*
 * The selected title's reasons list, from dc_title_reasons__limio (an HTML <ul>).
 * Heading from dc_title_reasons_heading__limio; otherwise "Top reasons to subscribe"
 * for subscriptions and "Why you'll love it" for one-off products like an annual.
 */
const DcTitleBenefits = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct" } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  if (title === undefined) return <Skeleton lines={4} />
  const items = ((title?.reasons || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<\/?li[^>]*>/gi, "").trim()).filter(Boolean)
  if (!items.length) return null
  const subscribable = title.offers.some(isAutoRenew)
  const heading = title.reasonsHeading || (subscribable ? `Top reasons to subscribe to ${title.name}` : `Why you'll love the ${title.name}`)

  return (
    <section className={`dctb dctb--${skin}`}>
      <h2>{heading}</h2>
      <ul>{items.map((t, i) => <li key={i} dangerouslySetInnerHTML={{ __html: sanitiseHTML(t) }} />)}</ul>
    </section>
  )
}

export default DcTitleBenefits
