import React, { useMemo, useState } from "react"
import { useBasket, useCampaign, useLimioContext, sanitiseHTML } from "@limio/sdk"
import { useCheckout } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Cancel-flow save: "switch to this plan instead". The plan(s) come from the page's
 * label, so the save is chosen by the page, not by the current offer's
 * upgrade/downgrade lists. The page is reached from ab-cancel with mode "update",
 * which has already started the subscription-update basket (?basket=…), so the CTA
 * only has to add the offer and open the update checkout — the same two calls the
 * stock update-subscription-offers component makes. If the page is opened without
 * that basket, the CTA starts it from ?subId first.
 */

const PREVIEW_OFFER = {
  id: "preview",
  record_type: "offer",
  data: {
    attributes: {
      display_name__limio: "Beano eComic · 1 month",
      display_price__limio: "£5.99",
      display_description__limio: "Renews at £5.99 a month",
      offer_features__limio: "<ul><li>Every new issue the day it comes out</li><li>Read on desktop, mobile and tablet</li><li>Cancel anytime</li></ul>",
      downgrade_cta__limio: "Switch to the eComic",
    },
  },
}

const subIdFromUrl = () => {
  if (typeof window === "undefined") return ""
  return new URLSearchParams(window.location.search).get("subId") || ""
}

const DcSwitchSave = () => {
  const {
    badge = "",
    ctaLabel = "",
    note = "",
    checkoutUrl = "/dc-direct-update",
    accentColor__limio_color: accent = "#161616",
    accentInkColor__limio_color: accentInk = "#FFFFFF",
    highlightColor__limio_color: highlight = "#FFE500",
  } = useStaticProps() || {}
  const { isInPageBuilder } = useLimioContext() || {}
  const { offers = [] } = useCampaign() || {}
  const { selectOfferForSubscriptionUpdate, navigateToCheckout, initiateCheckout } = useBasket() || {}
  const { useCheckoutSelector } = useCheckout?.() || {}
  const order = useCheckoutSelector ? useCheckoutSelector((state) => state?.order) : null
  const currentOfferId = order?.forSubscriptionOffer?.offerId || ""
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")

  const shown = useMemo(() => {
    if (isInPageBuilder && !offers.length) return [PREVIEW_OFFER]
    return offers.filter((offer) => offer?.id !== currentOfferId)
  }, [offers, currentOfferId, isInPageBuilder])

  const choose = async (offer) => {
    if (busy || isInPageBuilder) return
    setBusy(offer.id)
    setError("")
    try {
      // Opened without the update basket (e.g. a direct link): start it first.
      if (order?.order_type !== "update_subscription") {
        const subId = subIdFromUrl()
        if (!subId || !initiateCheckout) throw new Error("no subscription to update")
        await initiateCheckout({ order: { order_type: "update_subscription", forSubscription: { id: subId } } })
      }
      await selectOfferForSubscriptionUpdate({ orderItemActionType: "add", offer, type: offer.record_type, quantity: 1 })
      await navigateToCheckout({
        journey: { checkout: offer?.data?.attributes?.update_configuration__limio || checkoutUrl },
      })
    } catch (e) {
      console.error("dc-switch-save: could not start the switch", e)
      setError("Sorry, we couldn't start the switch. Please try again, or use Change plan in My Account.")
      setBusy("")
    }
  }

  if (!shown.length) return null

  const styleVars = { "--dcss-accent": accent, "--dcss-accent-ink": accentInk, "--dcss-highlight": highlight }

  return (
    <section className="dcss" style={styleVars}>
      {shown.map((offer) => {
        const a = offer?.data?.attributes || {}
        const label = ctaLabel || a.downgrade_cta__limio || a.cta_text__limio || "Switch to this plan"
        return (
          <article key={offer.id} className="dcss-card">
            {badge ? <p className="dcss-badge">{badge}</p> : null}
            <h2 className="dcss-name">{a.display_name__limio || offer?.name}</h2>
            <p className="dcss-price">
              <strong>{a.display_price__limio}</strong>
              {a.display_description__limio ? <span>{a.display_description__limio}</span> : null}
            </p>
            {a.offer_features__limio ? (
              <div className="dcss-features" dangerouslySetInnerHTML={{ __html: sanitiseHTML(a.offer_features__limio) }} />
            ) : null}
            <button type="button" className="dcss-cta" onClick={() => choose(offer)} disabled={!!busy}>
              {busy === offer.id ? "One moment…" : label}
            </button>
            {note ? <p className="dcss-note">{note}</p> : null}
          </article>
        )
      })}
      {error ? <p className="dcss-error" role="alert">{error}</p> : null}
    </section>
  )
}

export default DcSwitchSave
