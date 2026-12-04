import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useCountry } from "./titles"
import { useShopTitles, hrefFor } from "./shop"
import "./shop.css"
import "./index.css"

/*
 * The gift band: words on the left (props), and every title that has a gift offer
 * (is_gift__limio) on the right, each linking to its page in gift mode (&buy=gift).
 * Hidden when no title has a gift offer. Its id, "dch-gifts", is what the header's
 * "Gift subscriptions" link and the hero's gift button jump to.
 */
const DcShopGifts = () => {
  const { offers = [] } = useCampaign() || {}
  const {
    eyebrow = "Gift subscriptions", heading = "A gift that arrives all year",
    text = "Pay once, choose the day it starts and add a message. They get a gift code by email and you get a certificate to print.",
    detailUrl = "/dc-title", linkLabel = "Give as a gift",
  } = useStaticProps() || {}
  const gifts = useShopTitles(offers, useCountry()).filter((t) => t.hasGift)
  if (!gifts.length) return null

  return (
    <div className="dch">
      <section className="dch-gifts" id="dch-gifts">
        <div className="dch-gifts__copy">
          {eyebrow && <p className="dch-eyebrow">{eyebrow}</p>}
          {heading && <h2>{heading}</h2>}
          {text && <p>{text}</p>}
        </div>
        <ul className="dch-gifts__list">
          {gifts.map((t) => (
            <li key={t.slug}>
              <a href={hrefFor(detailUrl, t.slug, "&buy=gift")}>
                {t.image && <img src={t.image} alt="" loading="lazy" />}
                <span>{t.name}</span>
                {linkLabel && <small>{linkLabel}</small>}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default DcShopGifts
