import React, { useEffect, useMemo, useRef, useState } from "react"
import { useBasket, useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, attrs, priceValue, gbp, isAutoRenew, byCatalogOrder, renewalOf } from "./titles"
import "./index.css"

/*
 * Region tabs + offer cards for the selected title. Everything on a card comes
 * from the offer: display_name, display_price, the renewal line
 * (checkout_description, shown right under the price), detailed_display_price
 * (RRP / saving), per_issue, offer_features (ticks), recommended (badge) and
 * dc_offer_order (sort). Region = dc_region__limio.
 */
const REGIONS = [
  { id: "uk", label: "UK", flag: "🇬🇧" },
  { id: "eu", label: "Europe", flag: "🇪🇺" },
  { id: "row", label: "Rest of world", flag: "🌍" },
  { id: "digital", label: "Digital", flag: "📱" },
]
/** Gift mode set by dc-gift-picker (sessionStorage "dc-gift"). */
const readGift = () => {
  try { return JSON.parse(window.sessionStorage.getItem("dc-gift") || "null") } catch (e) { return null }
}
const isGiftOffer = (o) => !!attrs(o).is_gift__limio
const regionOf = (o) => attrs(o).dc_region__limio || "uk"
const ticks = (s) => ((s || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<\/?li[^>]*>/gi, ""))
const plain = (s) => (s || "").replace(/<[^>]+>/g, "").trim()
/** "Auto-renews at £14.50 every 5 issues. Cancel anytime." -> "then £14.50 every 5 issues" for trials. */
const thenLine = (o) => {
  const r = renewalOf(o)
  const m = r.match(/£\s?[\d.,]+\s+every\s+[^.]+/i)
  if (!m) return r
  const amount = Number((m[0].match(/[\d.,]+/) || ["0"])[0].replace(",", ""))
  return Math.abs(amount - priceValue(o)) < 0.005 ? `Renews at ${m[0]}` : `then ${m[0]}`
}

const DcOfferTabs = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", action = "checkout", giftCheckoutUrl = "" } = useStaticProps() || {}
  const { addOfferToBasket, initiateCheckout, navigateToCheckout, orderItems = [] } = useBasket() || {}
  const title = useSelectedTitle(offers)
  const allOffers = title?.offers || []
  const tabRefs = useRef([])

  const [gift, setGift] = useState(null)
  const list = allOffers.filter((o) => (gift ? isGiftOffer(o) : !isGiftOffer(o)))
  const regions = REGIONS.filter((r) => list.some((o) => regionOf(o) === r.id))
  const [region, setRegion] = useState(regions[0]?.id || "uk")
  const [payment, setPayment] = useState("auto")
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    if (typeof window === "undefined") return undefined
    const sync = () => {
      const g = readGift()
      const mine = g?.gift && g.title === title?.slug ? g : null
      setGift(mine)
      if (mine) setRegion("uk")
    }
    sync()
    window.addEventListener("dc-gift-change", sync)
    return () => window.removeEventListener("dc-gift-change", sync)
  }, [title?.slug])

  const inBasket = new Set((orderItems || []).map((i) => i?.offer?.path).filter(Boolean))
  const inRegion = useMemo(() => list.filter((o) => regionOf(o) === region), [list, region])
  const hasAuto = inRegion.some(isAutoRenew)
  const hasOneOff = inRegion.some((o) => !isAutoRenew(o))
  const mode = hasAuto && hasOneOff ? payment : hasAuto ? "auto" : "oneoff"
  const shown = inRegion.filter((o) => (mode === "auto" ? isAutoRenew(o) : !isAutoRenew(o))).sort(byCatalogOrder)

  const buy = async (offer) => {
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
      if ((orderItems?.length || 0) > 0 && addOfferToBasket) await addOfferToBasket({ offer, quantity: 1 })
      else await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
      if (action === "checkout" && navigateToCheckout) await navigateToCheckout()
    } catch (e) {
      console.error("dc-offer-tabs: could not add the offer", e)
      setError("Sorry, we couldn't add that just now. Please try again.")
    } finally {
      setBusy("")
    }
  }

  const onTabKey = (e, i) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return
    const next = (i + (e.key === "ArrowRight" ? 1 : -1) + regions.length) % regions.length
    setRegion(regions[next].id)
    setPayment("auto")
    tabRefs.current[next]?.focus()
  }

  if (!title) return null

  return (
    <section id="offers" className={`dcot dcot--${skin}`} aria-label={`${title.name} offers`}>
      {regions.length > 1 && (
        <div className="dcot-tabs" role="tablist" aria-label="Where should we deliver?">
          {regions.map((r, i) => (
            <button key={r.id} ref={(el) => (tabRefs.current[i] = el)} role="tab" id={`dcot-tab-${r.id}`}
              aria-selected={region === r.id} aria-controls="dcot-panel" tabIndex={region === r.id ? 0 : -1}
              className={region === r.id ? "on" : ""} onKeyDown={(e) => onTabKey(e, i)}
              onClick={() => { setRegion(r.id); setPayment("auto") }}>
              <span className="dcot-flag" aria-hidden="true">{r.flag}</span>{r.label}
            </button>
          ))}
        </div>
      )}

      <div id="dcot-panel" role="tabpanel" aria-labelledby={`dcot-tab-${region}`}>
        {hasAuto && hasOneOff && (
          <div className="dcot-pay" role="radiogroup" aria-label="How would you like to pay?">
            <button role="radio" aria-checked={mode === "auto"} className={mode === "auto" ? "on" : ""} onClick={() => setPayment("auto")}>Subscription</button>
            <button role="radio" aria-checked={mode === "oneoff"} className={mode === "oneoff" ? "on" : ""} onClick={() => setPayment("oneoff")}>One-off payment</button>
          </div>
        )}

        {error && <p className="dcot-error" role="alert">{error}</p>}

        <div className={`dcot-cards dcot-cards--n${Math.min(shown.length, 4)}`}>
          {shown.map((o) => {
            const a = attrs(o)
            const added = inBasket.has(o.path)
            const rrp = plain(a.detailed_display_price__limio)
            return (
              <article key={o.path} className={`dcot-card${a.recommended__limio ? " rec" : ""}`}>
                <div className="dcot-main">
                  <div className="dcot-head">
                    <span className="dcot-name">{a.display_name__limio}</span>
                    {a.recommended__limio && <span className="dcot-badge">Recommended</span>}
                  </div>
                  <div className="dcot-price">{a.display_price__limio || gbp(priceValue(o))}</div>
                  {renewalOf(o) && <p className="dcot-then">{thenLine(o)}</p>}
                  <ul className="dcot-ticks">
                    {rrp && <li className="muted">{rrp}</li>}
                    {a.per_issue__limio && <li className="muted">{a.per_issue__limio}</li>}
                    {ticks(a.offer_features__limio).map((t, i) => <li key={i} dangerouslySetInnerHTML={{ __html: sanitiseHTML(t) }} />)}
                  </ul>
                </div>
                <button className="dcot-cta" disabled={busy === o.path || (action === "basket" && added && !isGiftOffer(o))} onClick={() => buy(o)} aria-busy={busy === o.path}>
                  {busy === o.path ? <span className="dcot-spin" aria-label="Adding" /> : isGiftOffer(o) ? a.cta_text__limio || "Give this gift" : action === "basket" && added ? "In your basket ✓" : action === "basket" ? "Add to basket" : a.cta_text__limio || (isAutoRenew(o) ? "Subscribe" : "Buy now")}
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
