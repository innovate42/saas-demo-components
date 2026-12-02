import React, { useEffect, useRef, useState } from "react"
import { useBasket, useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import {
  useSelectedTitle, useCountry, countryName, attrs, priceValue, gbp, isAutoRenew, isGiftOffer,
  packageOf, byCatalogOrder, renewalLine, forCountry, Skeleton,
} from "./titles"
import "./index.css"

/*
 * Offer cards for the selected title, limited to the visitor's country
 * (dc-country-picker / IP). Tabs split print, print + digital and digital
 * (dc_package__limio) when a country has more than one. Everything on a card
 * comes from the offer: display_name, display_price, dc_renewal ("then £14.50
 * every 5 issues"), detailed_display_price (RRP / saving), per_issue,
 * offer_features (ticks), recommended (badge) and dc_offer_order (sort).
 * In gift mode (dc-gift-picker) it shows the title's gift offers instead.
 */
const PACKAGES = [
  { id: "print", label: "Print" },
  { id: "bundle", label: "Print + digital" },
  { id: "digital", label: "Digital" },
]
const readGift = () => {
  try {
    return JSON.parse(window.sessionStorage.getItem("dc-gift") || "null")
  } catch (e) {
    return null
  }
}
const ticks = (s) => ((s || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<\/?li[^>]*>/gi, ""))
const plain = (s) => (s || "").replace(/<[^>]+>/g, "").trim()
/** Arrow keys move between the buttons of a tab list or radio group. */
const arrowTo = (e, i, count, go) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!step) return
  e.preventDefault()
  go((i + step + count) % count)
}

const DcOfferTabs = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", action = "checkout", giftCheckoutUrl = "" } = useStaticProps() || {}
  const { addOfferToBasket, initiateCheckout, navigateToCheckout, orderItems = [], basketLoading } = useBasket() || {}
  const title = useSelectedTitle(offers)
  const country = useCountry()
  const [gift, setGift] = useState(false)
  const [pkg, setPkg] = useState("print")
  const [payment, setPayment] = useState("auto")
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const tabRefs = useRef([])
  const payRefs = useRef([])

  useEffect(() => {
    if (!title) return undefined
    const sync = () => {
      const g = readGift()
      setGift(!!(g?.gift && g.title === title.slug))
    }
    sync()
    window.addEventListener("dc-gift-change", sync)
    return () => window.removeEventListener("dc-gift-change", sync)
  }, [title?.slug])

  // A new country starts again on the first format, as a subscription.
  useEffect(() => {
    setPkg("print")
    setPayment("auto")
  }, [country])

  if (title === undefined || country === undefined) return <Skeleton lines={3} className="dc-skel--cards" />
  if (!title) return null

  const list = gift ? title.offers.filter(isGiftOffer) : forCountry(title.offers, country)
  const packages = gift ? [] : PACKAGES.filter((p) => list.some((o) => packageOf(o) === p.id))
  const activePkg = packages.some((p) => p.id === pkg) ? pkg : packages[0]?.id
  const inPkg = gift ? list : list.filter((o) => packageOf(o) === activePkg)
  const hasAuto = inPkg.some(isAutoRenew)
  const hasOneOff = inPkg.some((o) => !isAutoRenew(o))
  const mode = hasAuto && hasOneOff ? payment : hasAuto ? "auto" : "oneoff"
  const shown = inPkg.filter((o) => (mode === "auto" ? isAutoRenew(o) : !isAutoRenew(o))).sort(byCatalogOrder)
  const inBasket = new Set((orderItems || []).map((i) => i?.offer?.path).filter(Boolean))
  const basketHasGift = (orderItems || []).some((i) => isGiftOffer(i?.offer))
  const payModes = [{ id: "auto", label: "Subscription" }, { id: "oneoff", label: "One-off payment" }]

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
      if (orderItems?.length && !basketHasGift && addOfferToBasket) await addOfferToBasket({ offer, quantity: 1 })
      else await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
      if (action === "checkout" && navigateToCheckout) await navigateToCheckout()
    } catch (e) {
      console.error("dc-offer-tabs: could not add the offer", e)
      setError("Sorry, we couldn't add that just now. Please try again.")
    } finally {
      setBusy("")
    }
  }

  const choosePkg = (i) => {
    setPkg(packages[i].id)
    setPayment("auto")
    tabRefs.current[i]?.focus()
  }
  const choosePay = (i) => {
    setPayment(payModes[i].id)
    payRefs.current[i]?.focus()
  }

  return (
    <section id="offers" className={`dcot dcot--${skin}`} aria-label={`${title.name} offers`}>
      {gift && <p className="dcot-note">Gift subscriptions are delivered to an address in the UK.</p>}

      {!gift && !list.length && (
        <p className="dcot-note" role="status">
          We don't deliver {title.name} to {countryName(country)} yet. Choose another country above.
        </p>
      )}

      {packages.length > 1 && (
        <div className="dcot-tabs" role="tablist" aria-label="Choose a format">
          {packages.map((p, i) => (
            <button key={p.id} ref={(el) => (tabRefs.current[i] = el)} role="tab" id={`dcot-tab-${p.id}`}
              aria-selected={activePkg === p.id} aria-controls="dcot-panel" tabIndex={activePkg === p.id ? 0 : -1}
              className={activePkg === p.id ? "on" : ""} onKeyDown={(e) => arrowTo(e, i, packages.length, choosePkg)}
              onClick={() => choosePkg(i)}>
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div id="dcot-panel" role={packages.length > 1 ? "tabpanel" : undefined} aria-labelledby={packages.length > 1 ? `dcot-tab-${activePkg}` : undefined}>
        {hasAuto && hasOneOff && (
          <div className="dcot-pay" role="radiogroup" aria-label="How would you like to pay?">
            {payModes.map((m, i) => (
              <button key={m.id} ref={(el) => (payRefs.current[i] = el)} role="radio" aria-checked={mode === m.id}
                tabIndex={mode === m.id ? 0 : -1} className={mode === m.id ? "on" : ""}
                onKeyDown={(e) => arrowTo(e, i, payModes.length, choosePay)} onClick={() => choosePay(i)}>
                {m.label}
              </button>
            ))}
          </div>
        )}

        {error && <p className="dcot-error" role="alert">{error}</p>}

        <div className={`dcot-cards dcot-cards--n${Math.min(shown.length, 4)}`}>
          {shown.map((o) => {
            const a = attrs(o)
            const added = inBasket.has(o.path) && !isGiftOffer(o)
            const rrp = plain(a.detailed_display_price__limio)
            const then = renewalLine(o)
            const label = isGiftOffer(o) ? a.cta_text__limio || "Give this gift"
              : action === "basket" && added ? "In your basket ✓"
              : action === "basket" ? "Add to basket"
              : a.cta_text__limio || (isAutoRenew(o) ? "Subscribe" : "Buy now")
            return (
              <article key={o.path} className={`dcot-card${a.recommended__limio ? " rec" : ""}`} aria-label={`${title.name}, ${a.display_name__limio}`}>
                <div className="dcot-main">
                  <div className="dcot-head">
                    <h3 className="dcot-name">{a.display_name__limio}</h3>
                    {a.recommended__limio && <span className="dcot-badge">Recommended</span>}
                  </div>
                  <p className="dcot-price">{a.display_price__limio || gbp(priceValue(o))}</p>
                  {then && <p className="dcot-then">{then}</p>}
                  <ul className="dcot-ticks">
                    {rrp && <li className="muted">{rrp}</li>}
                    {a.per_issue__limio && <li className="muted">{a.per_issue__limio}</li>}
                    {ticks(a.offer_features__limio).map((t, i) => <li key={i} dangerouslySetInnerHTML={{ __html: sanitiseHTML(t) }} />)}
                  </ul>
                </div>
                <button className="dcot-cta" disabled={!!basketLoading || busy === o.path || (action === "basket" && added)}
                  onClick={() => buy(o)} aria-busy={busy === o.path}>
                  {busy === o.path ? <span className="dcot-spin" role="img" aria-label="Adding" /> : label}
                </button>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export default DcOfferTabs
