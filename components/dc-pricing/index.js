import React, { useMemo, useState } from "react"
import { useBasket, useCampaign, useLimioContext, sanitiseHTML } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * dc-pricing — DC Thomson demo.
 *   mode "product": one title (Beano) with UK / Europe / Rest of World / Digital
 *                   tabs and a "one-off payment" toggle, like shop.beano.com.
 *   mode "store":   the multi-brand DC Thomson Shop — one card per title and
 *                   annual, added to a single basket and bought in one checkout.
 * Offers carry custom attributes: dc_region__limio (uk|eu|row|digital),
 * recommended__limio, per_issue__limio.
 */

const REGIONS = [
  { id: "uk", label: "UK" },
  { id: "eu", label: "Europe" },
  { id: "row", label: "Rest of World" },
  { id: "digital", label: "Digital" },
]

const BRANDS = [
  { id: "annual", match: "DC Beano Annual", name: "Beano Annual 2027", tagline: "The perfect stocking filler" },
  { id: "beano", match: "DC Beano", name: "Beano", tagline: "The UK's funniest weekly comic, for kids aged 6–12" },
  { id: "friend", match: "DC Peoples Friend", name: "The People's Friend", tagline: "Eleven short stories every week, since 1869" },
  { id: "scots", match: "DC Scots Magazine", name: "The Scots Magazine", tagline: "The best of Scotland, every month" },
]

const attrs = (o) => o?.data?.attributes || {}
const nameOf = (o) => (o?.path || o?.name || "").replace(/^\/offers2\//, "")
const brandOf = (o) => BRANDS.find((b) => nameOf(o).startsWith(b.match)) || BRANDS[1]
const isAuto = (o) => attrs(o).autoRenew__limio !== false
const priceValue = (o) => Number(attrs(o).price__limio?.[0]?.value || 0)
const html = (s) => ({ __html: sanitiseHTML(s || "") })
const listItems = (s) =>
  ((s || "").match(/<li[\s\S]*?<\/li>/gi) || []).map((li) => li.replace(/<\/?li[^>]*>/gi, ""))
const gbp = (n) => `£${Number(n).toFixed(2)}`

const OfferCard = ({ offer, onBuy, busy, compact }) => {
  const a = attrs(offer)
  return (
    <div className={`dcp-card${a.recommended__limio ? " dcp-card--rec" : ""}`}>
      <div className="dcp-card__main">
        <div className="dcp-card__title">
          <span>{a.display_name__limio}</span>
          {a.recommended__limio && <span className="dcp-badge">Recommended</span>}
        </div>
        <div className="dcp-card__price">{a.display_price__limio || gbp(priceValue(offer))}</div>
        {!compact && (
          <ul className="dcp-ticks">
            {a.detailed_display_price__limio && <li className="dcp-ticks__muted">{a.detailed_display_price__limio.replace(/<[^>]+>/g, "")}</li>}
            {a.per_issue__limio && <li className="dcp-ticks__muted">{a.per_issue__limio}</li>}
            {listItems(a.offer_features__limio).map((f, i) => (
              <li key={i} dangerouslySetInnerHTML={html(f)} />
            ))}
            {a.checkout_description__limio && <li className="dcp-ticks__renew">{a.checkout_description__limio}</li>}
          </ul>
        )}
      </div>
      <button className="dcp-cta" disabled={busy} onClick={() => onBuy(offer)}>
        {busy ? "…" : a.cta_text__limio || (isAuto(offer) ? "Subscribe" : "Buy Now")}
      </button>
    </div>
  )
}

const DcPricing = () => {
  const { offers = [] } = useCampaign() || {}
  const basket = useBasket() || {}
  const { isInPageBuilder } = useLimioContext() || {}
  const p = useStaticProps() || {}
  const {
    mode = "product", skin = "beano", title, intro, giftNote, coverImage, trustLine,
    oneOffToggleText, reasonsHeading, reasons = [], nextIssueNote, digitalUpsell,
    storeHeading, storeIntro, checkoutUrl, checkoutCta,
  } = p
  const { addOfferToBasket, initiateCheckout, navigateToCheckout, orderItems = [] } = basket

  const [region, setRegion] = useState("uk")
  const [showOneOff, setShowOneOff] = useState(false)
  const [busyPath, setBusyPath] = useState("")
  const [added, setAdded] = useState([])

  const list = Array.isArray(offers) ? offers : []

  const goCheckout = async () => {
    if (checkoutUrl) window.location.assign(checkoutUrl)
    else if (navigateToCheckout) await navigateToCheckout()
  }

  const addToBasket = async (offer) => {
    const hasItems = (orderItems?.length || 0) + added.length > 0
    if (hasItems && addOfferToBasket) await addOfferToBasket({ offer, quantity: 1 })
    else await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
  }

  const buyNow = async (offer) => {
    setBusyPath(offer.path)
    try {
      // Keep anything already added (e.g. the Annual); otherwise start a fresh basket.
      if (added.length && addOfferToBasket) await addOfferToBasket({ offer, quantity: 1 })
      else await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
      await goCheckout()
    } catch (e) {
      console.error("dc-pricing: checkout failed", e)
    } finally {
      setBusyPath("")
    }
  }

  const addOnly = async (offer) => {
    setBusyPath(offer.path)
    try {
      await addToBasket(offer)
      setAdded((prev) => [...prev, offer])
    } catch (e) {
      console.error("dc-pricing: add to basket failed", e)
    } finally {
      setBusyPath("")
    }
  }

  /* ---------------- product mode ---------------- */
  const regional = useMemo(() => list.filter((o) => (attrs(o).dc_region__limio || "uk") === region && brandOf(o).id !== "annual"), [list, region])
  const auto = regional.filter(isAuto).sort((a, b) => Number(!!attrs(b).recommended__limio) - Number(!!attrs(a).recommended__limio))
  const oneOff = regional.filter((o) => !isAuto(o))
  const annual = list.find((o) => brandOf(o).id === "annual")

  /* ---------------- store mode ---------------- */
  const byBrand = useMemo(() => {
    const m = {}
    list.forEach((o) => {
      const b = brandOf(o).id
      ;(m[b] = m[b] || []).push(o)
    })
    Object.values(m).forEach((arr) => arr.sort((a, b) => Number(!!attrs(b).recommended__limio) - Number(!!attrs(a).recommended__limio)))
    return m
  }, [list])

  if (!list.length && !isInPageBuilder) return null

  if (mode === "store") {
    const total = added.reduce((s, o) => s + priceValue(o), 0)
    return (
      <div className={`dcp dcp--${skin}`}>
        <div className="dcp-store__head">
          <h1>{storeHeading}</h1>
          <p>{storeIntro}</p>
        </div>
        <div className="dcp-store__grid">
          {BRANDS.filter((b) => byBrand[b.id]?.length).map((b) => (
            <section key={b.id} className={`dcp-brand dcp-brand--${b.id}`}>
              <header className="dcp-brand__head">
                <h2>{b.name}</h2>
                <p>{b.tagline}</p>
              </header>
              {byBrand[b.id].map((o) => (
                <OfferCard key={o.path} offer={o} compact onBuy={addOnly} busy={busyPath === o.path} />
              ))}
            </section>
          ))}
        </div>
        <div className={`dcp-basketbar${added.length ? " dcp-basketbar--on" : ""}`}>
          <div>
            <strong>{added.length} item{added.length === 1 ? "" : "s"} in your basket</strong>
            <span>{added.map((o) => `${brandOf(o).name} · ${attrs(o).display_name__limio}`).join("  +  ")}</span>
          </div>
          <div className="dcp-basketbar__right">
            <span className="dcp-basketbar__total">{gbp(total)} today</span>
            <button className="dcp-cta" onClick={goCheckout} disabled={!added.length}>{checkoutCta}</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`dcp dcp--${skin}`}>
      <div className="dcp-product">
        <div className="dcp-product__media">
          {coverImage && <img src={coverImage} alt={title} />}
        </div>
        <div className="dcp-product__info">
          <h1>{title}</h1>
          {trustLine && <div className="dcp-trust"><span className="dcp-stars">★★★★★</span> {trustLine}</div>}
          <div className="dcp-intro" dangerouslySetInnerHTML={html(intro)} />
          {giftNote && <div className="dcp-gift" dangerouslySetInnerHTML={html(giftNote)} />}

          <div className="dcp-tabs" role="tablist">
            {REGIONS.map((r) => (
              <button key={r.id} role="tab" aria-selected={region === r.id}
                className={`dcp-tab${region === r.id ? " dcp-tab--on" : ""}`}
                onClick={() => { setRegion(r.id); setShowOneOff(false) }}>
                {r.label}
              </button>
            ))}
          </div>

          {region === "digital" && digitalUpsell && <p className="dcp-note">{digitalUpsell}</p>}
          <div className="dcp-cards">
            {(region === "uk" ? auto : regional).map((o) => (
              <OfferCard key={o.path} offer={o} onBuy={buyNow} busy={busyPath === o.path} />
            ))}
          </div>

          {region === "uk" && oneOff.length > 0 && (
            <>
              <button className="dcp-oneoff" onClick={() => setShowOneOff((v) => !v)}>
                {oneOffToggleText} <span>{showOneOff ? "▲" : "▼"}</span>
              </button>
              {showOneOff && (
                <div className="dcp-cards">
                  {oneOff.map((o) => (
                    <OfferCard key={o.path} offer={o} onBuy={buyNow} busy={busyPath === o.path} />
                  ))}
                </div>
              )}
            </>
          )}

          {annual && region === "uk" && (
            <div className="dcp-annual">
              <div>
                <strong>Add the Beano Annual 2027</strong>
                <span>{gbp(priceValue(annual))} · ships with your first issue</span>
              </div>
              <button className="dcp-cta dcp-cta--ghost" onClick={() => addOnly(annual)} disabled={busyPath === annual.path || added.includes(annual)}>
                {added.includes(annual) ? "Added ✓" : "Add"}
              </button>
            </div>
          )}
        </div>
      </div>

      {reasons.length > 0 && (
        <section className="dcp-reasons">
          <h2>{reasonsHeading}</h2>
          <ul>
            {reasons.map((r, i) => <li key={r?.id || i}>{typeof r === "string" ? r : r?.label}</li>)}
          </ul>
          {nextIssueNote && <p className="dcp-next">{nextIssueNote}</p>}
        </section>
      )}
    </div>
  )
}

export default DcPricing
