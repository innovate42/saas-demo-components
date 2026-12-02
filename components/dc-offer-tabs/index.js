import React, { useEffect, useRef, useState } from "react"
import { useBasket, useCampaign, sanitiseHTML } from "@limio/sdk"
import { getCurrentBasketId } from "@limio/shop/src/shop/checkout/basket"
import { useStaticProps } from "./componentStaticProps"
import {
  useSelectedTitle, useCountry, countryName, attrs, priceValue, gbp, isAutoRenew, isGiftOffer,
  packageOf, byCatalogOrder, renewalLine, forCountry, Skeleton,
} from "./titles"
import "./index.css"

/*
 * Offer cards for the selected title, with one choice above them: how would
 * you like to buy? Subscribe, Pay once, or Give as a gift (each only when the
 * title has such offers). Subscription and one-off cards are limited to the
 * visitor's country (dc-country-picker / IP); gift cards are UK delivery.
 * Print offers are the cards; digital and print + digital offers
 * (dc_package__limio) sit in a compact "Prefer digital?" strip below them, so
 * the row stays readable. With no print offers they become the cards. Everything on a card comes from the offer:
 * display_name, display_price, dc_renewal ("then £14.50 every 5 issues"),
 * detailed_display_price (RRP / saving), per_issue, offer_features (ticks),
 * recommended (badge) and dc_offer_order (sort). ?buy=gift opens gift mode.
 */
const MODES = [
  { id: "auto", label: "Subscribe" },
  { id: "oneoff", label: "Pay once" },
  { id: "gift", label: "Give as a gift", icon: "🎁" },
]
const PACKAGE_TAG = { digital: "Digital", bundle: "Print + digital" }
const PACKAGE_ORDER = { print: 0, bundle: 1, digital: 2 }
const byPackageThenCatalog = (a, b) => (PACKAGE_ORDER[packageOf(a)] ?? 0) - (PACKAGE_ORDER[packageOf(b)] ?? 0) || byCatalogOrder(a, b)
const ticks = (s) => ((s || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<\/?li[^>]*>/gi, ""))
const plain = (s) => (s || "").replace(/<[^>]+>/g, "").trim()

const DcOfferTabs = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", action = "checkout", giftCheckoutUrl = "" } = useStaticProps() || {}
  const { addOfferToBasket, initiateCheckout, navigateToCheckout, orderItems = [], basketLoading } = useBasket() || {}
  const title = useSelectedTitle(offers)
  const country = useCountry()
  const [mode, setMode] = useState("auto")
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const modeRefs = useRef([])

  // A link can open straight in gift mode: ?buy=gift
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("buy") === "gift") setMode("gift")
  }, [])

  if (title === undefined || country === undefined) return <Skeleton lines={3} className="dc-skel--cards" />
  if (!title) return null

  const local = forCountry(title.offers, country)
  const gifts = title.offers.filter(isGiftOffer)
  const byMode = {
    auto: local.filter(isAutoRenew),
    oneoff: local.filter((o) => !isAutoRenew(o)),
    gift: gifts,
  }
  const modes = MODES.filter((m) => byMode[m.id].length)
  const active = modes.some((m) => m.id === mode) ? mode : modes[0]?.id
  const all = [...(byMode[active] || [])].sort(byPackageThenCatalog)
  const isPrint = (o) => !PACKAGE_TAG[packageOf(o)]
  const main = all.some(isPrint) ? all.filter(isPrint) : all
  const extras = all.filter((o) => !main.includes(o))
  const inBasket = new Set((orderItems || []).map((i) => i?.offer?.path).filter(Boolean))
  const basketHasGift = (orderItems || []).some((i) => isGiftOffer(i?.offer))

  const choose = (i) => {
    setMode(modes[i].id)
    modeRefs.current[i]?.focus()
  }
  const onKey = (e, i) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    choose((i + step + modes.length) % modes.length)
  }

  const buy = async (offer) => {
    if (basketLoading) return
    setBusy(offer.path)
    setError("")
    try {
      if (isGiftOffer(offer)) {
        // A gift is its own order: fresh basket, straight to the gift checkout.
        await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
        if (giftCheckoutUrl) window.location.assign(giftCheckoutUrl)
        else if (navigateToCheckout) await navigateToCheckout()
        return
      }
      // Never add a paid subscription to a gift basket: start a new one.
      // Add to the session basket when there is one (useBasket alone may not have loaded it).
      const hasBasket = !!(orderItems?.length || getCurrentBasketId?.())
      if (hasBasket && !basketHasGift && addOfferToBasket) await addOfferToBasket({ offer, quantity: 1 })
      else await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
      if (action === "checkout" && navigateToCheckout) await navigateToCheckout()
    } catch (e) {
      console.error("dc-offer-tabs: could not add the offer", e)
      setError("Sorry, we couldn't add that just now. Please try again.")
    } finally {
      setBusy("")
    }
  }

  const ctaLabel = (o, added) => isGiftOffer(o) ? attrs(o).cta_text__limio || "Give this gift"
    : action === "basket" && added ? "In your basket ✓"
    : action === "basket" ? "Add to basket"
    : attrs(o).cta_text__limio || (isAutoRenew(o) ? "Subscribe" : "Buy now")
  const ctaBody = (o, added) => busy === o.path ? <span className="dcot-spin" role="img" aria-label="Adding" /> : ctaLabel(o, added)
  const ctaDisabled = (o, added) => !!basketLoading || busy === o.path || (action === "basket" && added)

  return (
    <section id="offers" className={`dcot dcot--${skin}`} aria-label={`${title.name} offers`}>
      {modes.length > 1 && (
        <div className="dcot-modes" role="radiogroup" aria-label="How would you like to buy?">
          {modes.map((m, i) => (
            <button key={m.id} ref={(el) => (modeRefs.current[i] = el)} role="radio" aria-checked={active === m.id}
              tabIndex={active === m.id ? 0 : -1} className={active === m.id ? "on" : ""}
              onKeyDown={(e) => onKey(e, i)} onClick={() => choose(i)}>
              {m.icon && <span aria-hidden="true">{m.icon} </span>}{m.label}
            </button>
          ))}
        </div>
      )}

      {active === "gift" && (
        <p className="dcot-note" aria-live="polite">
          They get a gift code by email on the day you choose, with your message, delivered to a UK address. You get a certificate to print.
        </p>
      )}
      {!modes.length && (
        <p className="dcot-note" role="status">
          We don't deliver {title.name} to {countryName(country)} yet. Choose another country above.
        </p>
      )}

      {error && <p className="dcot-error" role="alert">{error}</p>}

      <div className={`dcot-cards dcot-cards--n${Math.min(main.length, 4)}`}>
        {main.map((o) => {
          const a = attrs(o)
          const added = inBasket.has(o.path) && !isGiftOffer(o)
          const rrp = plain(a.detailed_display_price__limio)
          const then = renewalLine(o)
          const tag = PACKAGE_TAG[packageOf(o)]
          return (
            <article key={o.path} className={`dcot-card${a.recommended__limio ? " rec" : ""}`} aria-label={`${title.name}, ${a.display_name__limio}`}>
              <div className="dcot-main">
                <div className="dcot-head">
                  <h3 className="dcot-name">{a.display_name__limio}</h3>
                  {a.recommended__limio && <span className="dcot-badge">Recommended</span>}
                  {tag && <span className="dcot-tag">{tag}</span>}
                </div>
                <p className="dcot-price">{a.display_price__limio || gbp(priceValue(o))}</p>
                {then && <p className="dcot-then">{then}</p>}
                <ul className="dcot-ticks">
                  {rrp && <li className="muted">{rrp}</li>}
                  {a.per_issue__limio && <li className="muted">{a.per_issue__limio}</li>}
                  {ticks(a.offer_features__limio).map((t, i) => <li key={i} dangerouslySetInnerHTML={{ __html: sanitiseHTML(t) }} />)}
                </ul>
              </div>
              <button className="dcot-cta" disabled={ctaDisabled(o, added)} onClick={() => buy(o)} aria-busy={busy === o.path}>
                {ctaBody(o, added)}
              </button>
            </article>
          )
        })}
      </div>

      {extras.length > 0 && (
        <div className="dcot-extras" role="group" aria-labelledby="dcot-extras-h">
          <h3 id="dcot-extras-h" className="dcot-extras-h">Prefer digital?</h3>
          <ul className="dcot-extras-list">
            {extras.map((o) => {
              const a = attrs(o)
              const added = inBasket.has(o.path)
              const then = renewalLine(o)
              return (
                <li key={o.path} className="dcot-extra">
                  <span className="dcot-extra-name">{plain(a.display_name__limio).replace(/^NEW\s*·\s*/i, "")}</span>
                  <span className="dcot-extra-price">
                    <strong>{a.display_price__limio || gbp(priceValue(o))}</strong>
                    {then && <span className="dcot-extra-then"> {then}</span>}
                  </span>
                  <button className="dcot-cta dcot-cta--sm" disabled={ctaDisabled(o, added)} onClick={() => buy(o)}
                    aria-busy={busy === o.path} aria-label={`${ctaLabel(o, added)}: ${title.name}, ${plain(a.display_name__limio)}`}>
                    {ctaBody(o, added)}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}

export default DcOfferTabs
