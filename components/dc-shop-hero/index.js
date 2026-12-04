import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useCountry, priceValue, gbp } from "./titles"
import { useShopTitles, scrollToTitles } from "./shop"
import "./shop.css"
import "./index.css"

/*
 * The DC Shop hero: eyebrow, heading, text, two buttons, a row of facts and a fan of
 * covers. The words are props. The title count, the "From" price and the covers come
 * from the page's offers (titles in the "Annuals & gifts" category are left out of the
 * fan). The first button scrolls to the titles grid; the second goes to the gift band.
 */
const DcShopHero = () => {
  const { offers = [] } = useCampaign() || {}
  const {
    eyebrow = "", heading = "", text = "", primaryCta = "Browse all {n} titles", giftCta = "Give a gift",
    showFacts = true, lastFact = "One basket, one checkout", coverCount = "5",
  } = useStaticProps() || {}
  const country = useCountry()
  const titles = useShopTitles(offers, country)
  const n = titles.length
  const covers = titles.filter((t) => t.image && t.category !== "annuals-gifts").slice(0, Math.max(1, Number(coverCount) || 5))
  const prices = titles.map((t) => priceValue(t.lead)).filter((x) => x > 0)
  const fromPrice = prices.length ? Math.min(...prices) : 0
  const hasGifts = titles.some((t) => t.hasGift)

  return (
    <div className="dch">
      <section className="dch-hero">
        <div className="dch-hero__copy">
          {eyebrow && <p className="dch-eyebrow">{eyebrow}</p>}
          {heading && <h1>{heading}</h1>}
          {text && <p className="dch-hero__text">{text}</p>}
          <div className="dch-hero__ctas">
            {primaryCta && <button type="button" className="dch-pill dch-pill--yellow" onClick={scrollToTitles}>{primaryCta.replace("{n}", n)}</button>}
            {hasGifts && giftCta && <a className="dch-pill dch-pill--ghost" href="#dch-gifts">{giftCta}</a>}
          </div>
          {showFacts !== false && (
            <ul className="dch-hero__facts">
              <li><b>{n}</b> titles</li>
              {fromPrice > 0 && <li>From <b>{gbp(fromPrice)}</b></li>}
              {lastFact && <li>{lastFact}</li>}
            </ul>
          )}
        </div>
        <div className="dch-fan" aria-hidden="true">
          {covers.map((t, i) => <img key={t.slug} src={t.image} alt="" style={{ "--i": i, "--n": covers.length }} />)}
        </div>
      </section>
    </div>
  )
}

export default DcShopHero
