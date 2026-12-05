import React, { useEffect, useState } from "react"
import { useBasket, useCampaign } from "@limio/sdk"
import { getCurrentBasketId } from "@limio/shop/src/shop/checkout/basket"
import { useStaticProps } from "./componentStaticProps"
import {
  useSelectedTitle, useCountry, attrs, priceValue, gbp, isAutoRenew, isGiftOffer,
  packageOf, renewalLine, forCountry,
} from "./titles"
import "./index.css"

/*
 * A compact strip of offers for the selected title: one row each, with name,
 * price, renewal line and a button. Use it under dc-offer-tabs for digital
 * ("Prefer digital?"), or on its own anywhere on a landing page.
 *
 * Configure it in the page builder:
 * - "Offers to show": digital (digital and print + digital, from
 *   the offer's Group, group__limio), print, or every offer.
 * - "Buy mode": follow the tab chosen on the offer cards (dc-offer-tabs
 *   announces it with the "dc-buy-mode" window event), or always show
 *   subscriptions, or always one-off purchases.
 * - Heading and button action.
 *
 * Rows keep the page's offer order: drag offers in Page Settings to reorder.
 * Rows are limited to the visitor's country. Gift offers are never listed
 * here. With nothing to show, the strip renders nothing.
 */
const BUY_MODE_EVENT = "dc-buy-mode"
const isPrint = (o) => !["digital", "bundle"].includes(packageOf(o))
const PACKAGE_FILTERS = { digital: (o) => !isPrint(o), print: isPrint, all: () => true }
const plain = (s) => (s || "").replace(/<[^>]+>/g, "").trim()

// The tab open on the offer cards, if there are any on the page.
const useBuyMode = () => {
  const [mode, setMode] = useState(undefined)
  useEffect(() => {
    setMode(window.__dcBuyMode || "auto")
    const on = (e) => setMode(e.detail)
    window.addEventListener(BUY_MODE_EVENT, on)
    return () => window.removeEventListener(BUY_MODE_EVENT, on)
  }, [])
  return mode
}

const DcOfferStrip = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", heading = "Prefer digital?", packages = "digital", buyMode = "follow", action = "checkout" } = useStaticProps() || {}
  const { addOfferToBasket, initiateCheckout, navigateToCheckout, orderItems = [], basketLoading } = useBasket() || {}
  const title = useSelectedTitle(offers)
  const country = useCountry()
  const followed = useBuyMode()
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")

  if (!title || country === undefined || followed === undefined) return null

  const mode = buyMode === "follow" ? followed : buyMode
  // A gift tab on the cards has no strip: gift offers are not listed here.
  if (mode === "gift") return null
  const keep = PACKAGE_FILTERS[packages] || PACKAGE_FILTERS.digital
  const rows = forCountry(title.offers, country)
    .filter(keep)
    .filter((o) => !isGiftOffer(o) && (mode === "oneoff" ? !isAutoRenew(o) : isAutoRenew(o)))
  if (!rows.length) return null

  const inBasket = new Set((orderItems || []).map((i) => i?.offer?.path).filter(Boolean))
  const basketHasGift = (orderItems || []).some((i) => isGiftOffer(i?.offer))

  const buy = async (offer) => {
    if (basketLoading) return
    setBusy(offer.path)
    setError("")
    try {
      // Never add a paid subscription to a gift basket: start a new one.
      const hasBasket = !!(orderItems?.length || getCurrentBasketId?.())
      // "Go straight to checkout" buys just this offer: always a fresh basket, so a basket left
      // from an earlier, already-placed order can't block it. "Add to basket" adds to the
      // current basket, and falls back to a fresh one if that basket can no longer be changed.
      const fresh = () => initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
      if (action !== "checkout" && hasBasket && !basketHasGift && addOfferToBasket) {
        try {
          await addOfferToBasket({ offer, quantity: 1 })
        } catch (err) {
          console.warn("could not add to the current basket, starting a new one", err)
          await fresh()
        }
      } else await fresh()
      if (action === "checkout" && navigateToCheckout) await navigateToCheckout()
    } catch (e) {
      console.error("dc-offer-strip: could not add the offer", e)
      setError("Sorry, we couldn't add that just now. Please try again.")
    } finally {
      setBusy("")
    }
  }

  const label = (o, added) => action === "basket" && added ? "In your basket ✓"
    : action === "basket" ? "Add to basket"
    : attrs(o).cta_text__limio || (isAutoRenew(o) ? "Subscribe" : "Buy now")

  return (
    <section className={`dcos dcos--${skin}`} aria-label={heading || `${title.name} offers`}>
      <div className="dcos-box">
        {heading && <h3 className="dcos-h">{heading}</h3>}
        {error && <p className="dcos-error" role="alert">{error}</p>}
        <ul className="dcos-list">
          {rows.map((o) => {
            const a = attrs(o)
            const added = inBasket.has(o.path)
            const then = renewalLine(o)
            const name = plain(a.display_name__limio).replace(/^NEW\s*·\s*/i, "")
            return (
              <li key={o.path} className="dcos-row">
                <span className="dcos-name">{name}</span>
                <span className="dcos-price">
                  <strong>{a.display_price__limio || gbp(priceValue(o))}</strong>
                  {then && <span className="dcos-then"> {then}</span>}
                </span>
                <button className="dcos-cta" disabled={!!basketLoading || busy === o.path || (action === "basket" && added)}
                  onClick={() => buy(o)} aria-busy={busy === o.path} aria-label={`${label(o, added)}: ${title.name}, ${name}`}>
                  {busy === o.path ? <span className="dcos-spin" role="img" aria-label="Adding" /> : label(o, added)}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export default DcOfferStrip
