import React, { useMemo, useState } from "react"
import { useBasket, useCampaign, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, attrs, priceValue, gbp, isAutoRenew, recommendedFirst } from "./titles"
import "./index.css"

/*
 * Region tabs + offer cards for the selected title. Everything on a card comes
 * from the offer: display_name, display_price, detailed_display_price (RRP line),
 * per_issue, offer_features (ticks), checkout_description (renewal line),
 * recommended (badge), cta_text. Region = dc_region__limio.
 */
const REGIONS = [
  { id: "uk", label: "UK" },
  { id: "eu", label: "Europe" },
  { id: "row", label: "Rest of World" },
  { id: "digital", label: "Digital" },
]
const regionOf = (o) => attrs(o).dc_region__limio || "uk"
const ticks = (s) => ((s || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<\/?li[^>]*>/gi, ""))
const plain = (s) => (s || "").replace(/<[^>]+>/g, "").trim()

const DcOfferTabs = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", action = "checkout" } = useStaticProps() || {}
  const { addOfferToBasket, initiateCheckout, navigateToCheckout, orderItems = [] } = useBasket() || {}
  const title = useSelectedTitle(offers)
  const list = title?.offers || []

  const regions = REGIONS.filter((r) => list.some((o) => regionOf(o) === r.id))
  const [region, setRegion] = useState(regions[0]?.id || "uk")
  const [payment, setPayment] = useState("auto")
  const [busy, setBusy] = useState("")
  const [added, setAdded] = useState([])

  const inRegion = useMemo(() => list.filter((o) => regionOf(o) === region), [list, region])
  const hasAuto = inRegion.some(isAutoRenew)
  const hasOneOff = inRegion.some((o) => !isAutoRenew(o))
  const mode = hasAuto && hasOneOff ? payment : hasAuto ? "auto" : "oneoff"
  const shown = inRegion.filter((o) => (mode === "auto" ? isAutoRenew(o) : !isAutoRenew(o))).sort(recommendedFirst)

  const buy = async (offer) => {
    setBusy(offer.path)
    try {
      const hasItems = (orderItems?.length || 0) + added.length > 0
      if (hasItems && addOfferToBasket) await addOfferToBasket({ offer, quantity: 1 })
      else await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
      if (action === "checkout" && navigateToCheckout) await navigateToCheckout()
      else setAdded((a) => [...a, offer.path])
    } catch (e) {
      console.error("dc-offer-tabs: could not add the offer", e)
    } finally {
      setBusy("")
    }
  }

  if (!title) return null

  return (
    <section className={`dcot dcot--${skin}`}>
      {regions.length > 1 && (
        <div className="dcot-tabs" role="tablist">
          {regions.map((r) => (
            <button key={r.id} role="tab" aria-selected={region === r.id} className={region === r.id ? "on" : ""}
              onClick={() => { setRegion(r.id); setPayment("auto") }}>
              {r.label}
            </button>
          ))}
        </div>
      )}
      {hasAuto && hasOneOff && (
        <div className="dcot-pay" role="tablist">
          <button className={mode === "auto" ? "on" : ""} onClick={() => setPayment("auto")}>Subscription</button>
          <button className={mode === "oneoff" ? "on" : ""} onClick={() => setPayment("oneoff")}>One-off payment</button>
        </div>
      )}

      <div className="dcot-cards">
        {shown.map((o) => {
          const a = attrs(o)
          const isAdded = added.includes(o.path)
          return (
            <article key={o.path} className={`dcot-card${a.recommended__limio ? " rec" : ""}`}>
              <div className="dcot-main">
                <div className="dcot-head">
                  <span className="dcot-name">{a.display_name__limio}</span>
                  {a.recommended__limio && <span className="dcot-badge">Recommended</span>}
                </div>
                <div className="dcot-price">{a.display_price__limio || gbp(priceValue(o))}</div>
                <ul className="dcot-ticks">
                  {plain(a.detailed_display_price__limio) && <li className="muted">{plain(a.detailed_display_price__limio)}</li>}
                  {a.per_issue__limio && <li className="muted">{a.per_issue__limio}</li>}
                  {ticks(a.offer_features__limio).map((t, i) => <li key={i} dangerouslySetInnerHTML={{ __html: sanitiseHTML(t) }} />)}
                </ul>
                {a.checkout_description__limio && <p className="dcot-renew">{plain(a.checkout_description__limio)}</p>}
              </div>
              <button className="dcot-cta" disabled={busy === o.path || isAdded} onClick={() => buy(o)}>
                {busy === o.path ? "…" : isAdded ? "Added ✓" : action === "basket" ? "Add to basket" : a.cta_text__limio || (isAutoRenew(o) ? "Subscribe" : "Buy now")}
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default DcOfferTabs
