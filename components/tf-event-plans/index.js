import React, { useState } from "react"
import { useCampaign, useBasket, sanitiseHTML, useLimioContext } from "@limio/sdk"
import { getCurrentBasketId } from "@limio/shop/src/shop/checkout/basket"
import { useStaticProps } from "./componentStaticProps"
import qrcode from "qrcode-generator"
import "./index.css"

// Offers on the page are grouped into one card per tier (display_name__limio).
// Within a tier, the shortest term is the featured option; the rest sit under a
// collapsible "Other <tier> Payment Options" list. Copy comes from the offers:
//   display_description__limio   subtitle next to the tier tile
//   offer_features__limio        grey feature box (taken from the featured offer)
//   display_price__limio         option headline ("Quarterly $2,128 /qtr")
//   detailed_display_price__limio note under it (orange on the featured option, pill on the others)

const stripTags = (html = "") => String(html).replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").trim()

const termMonths = (offer) => {
  const t = offer?.data?.attributes?.term__limio || {}
  const n = Number(t.length) || 1
  const type = String(t.type || "months").toLowerCase()
  if (type.startsWith("year")) return n * 12
  if (type.startsWith("week")) return n / 4
  if (type.startsWith("day")) return n / 30
  return n
}

// Sales rep attribution: the rep (from ?rep=Paul%20Ferry, utm_medium=rep&utm_content=..., or the
// page's "Sales rep" setting) is added to the checkout link and handed to the checkout, which
// records it on the order.
const RepKey = "tf-sales-rep"
const repFromUrl = () => {
  if (typeof window === "undefined") return ""
  const q = new URLSearchParams(window.location.search)
  if (q.get("rep")) return q.get("rep").trim()
  if ((q.get("utm_medium") || "").toLowerCase() === "rep") return (q.get("utm_content") || "").trim()
  return ""
}
// The rep always comes from the page the customer is on: a rep link (?rep=) or the page's own
// "Sales rep" setting. Each event page overwrites what the checkout will read, and a page with
// no rep clears it, so an earlier rep page never carries over.
const salesRep = (pageRep = "") => {
  const rep = repFromUrl() || String(pageRep || "").trim()
  try {
    if (rep) window.localStorage.setItem(RepKey, JSON.stringify({ name: rep, at: Date.now() }))
    else window.localStorage.removeItem(RepKey)
  } catch (e) {}
  return rep
}
const withRep = (url, rep) => (url && rep ? `${url}${url.includes("?") ? "&" : "?"}rep=${encodeURIComponent(rep)}` : url)

const fill = (template = "", tier = "") => template.replace(/\{tier\}/g, tier)

// Same link as the CTA: the checkout's ?purchase= starts a fresh basket with just this offer
const purchaseUrl = (checkoutUrl, offer, pageRep) => {
  if (!offer?.path || !checkoutUrl) return ""
  const base = checkoutUrl.replace(/\/$/, "")
  const origin = typeof window !== "undefined" ? window.location.origin : ""
  return withRep(`${/^https?:/.test(base) ? "" : origin}${base}/?purchase=${encodeURIComponent(offer.path)}`, salesRep(pageRep))
}

// QR as an SVG path (error correction M, 4-module quiet zone) so it stays sharp at any size
const QrCode = ({ value, label }) => {
  if (!value) return null
  const qr = qrcode(0, "M")
  qr.addData(value)
  qr.make()
  const n = qr.getModuleCount()
  const q = 4
  let d = ""
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`
  return (
    <svg className="tfep-qr-svg" viewBox={`0 0 ${n + q * 2} ${n + q * 2}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={d} fill="#141C29" />
    </svg>
  )
}

// First image in the offer's attachments (Offer > Attachments), as the built-in offer cards use
const offerImage = (offer) =>
  (offer?.data?.attachments || offer?.attachments || []).find((x) => String(x?.type || "").startsWith("image") && x?.url)

function Html({ html, className, style }) {
  if (!html) return null
  return <div className={className} style={style} dangerouslySetInnerHTML={{ __html: sanitiseHTML(html) }} />
}

function groupByTier(offers, tierOrder) {
  const groups = {}
  offers.forEach((offer) => {
    const name = stripTags(offer?.data?.attributes?.display_name__limio) || "Plan"
    ;(groups[name] = groups[name] || []).push(offer)
  })
  const order = String(tierOrder || "").split(",").map((s) => s.trim()).filter(Boolean)
  const names = Object.keys(groups).sort((a, b) => {
    const ia = order.indexOf(a) === -1 ? 99 : order.indexOf(a)
    const ib = order.indexOf(b) === -1 ? 99 : order.indexOf(b)
    return ia - ib
  })
  return names.map((name) => ({
    name,
    offers: groups[name].slice().sort((a, b) => termMonths(a) - termMonths(b)),
  }))
}

function OptionRow({ offer, featured, selected, onSelect, accent, link }) {
  const a = offer?.data?.attributes || {}
  const id = offer?.id || offer?.path
  return (
    <label className={`tfep-option${featured ? " tfep-option--featured" : ""}${selected ? " is-selected" : ""}`}>
      <input
        type="radio"
        name={`tfep-${stripTags(a.display_name__limio)}`}
        value={id}
        checked={selected}
        onChange={onSelect}
        className="tfep-radio-input"
      />
      <span className="tfep-radio" style={selected ? { borderColor: link, boxShadow: `inset 0 0 0 4px #fff, inset 0 0 0 10px ${link}` } : undefined} />
      <span className="tfep-option-text">
        <Html html={a.display_price__limio} className="tfep-option-price" />
        {a.detailed_display_price__limio && stripTags(a.detailed_display_price__limio) ? (
          featured ? (
            <Html html={a.detailed_display_price__limio} className="tfep-option-note" style={{ color: accent }} />
          ) : (
            <Html html={a.detailed_display_price__limio} className="tfep-option-pill" />
          )
        ) : null}
      </span>
    </label>
  )
}

function TierCard({ tier, props, onContinue, busy }) {
  const { detailsLabel, detailsUrl, otherOptionsLabel, ctaLabel, checkoutUrl, showQr, qrLabel, qrHint } = props
  const accent = props.accentColor__limio_color || "#F36F21"
  const link = props.linkColor__limio_color || "#2563C9"
  const [featured, ...others] = tier.offers
  const [selectedId, setSelectedId] = useState(featured?.id || featured?.path)
  const [open, setOpen] = useState(true)
  const fa = featured?.data?.attributes || {}
  const selected = tier.offers.find((o) => (o.id || o.path) === selectedId) || featured
  const words = tier.name.toUpperCase().split(" ")
  // The QR follows the selected option, so scanning buys exactly what the button would
  const qrHref = purchaseUrl(checkoutUrl, selected, props.salesRep)
  const image = tier.offers.map(offerImage).find(Boolean)

  return (
    <article className="tfep-card">
      <header className="tfep-card-head">
        {image ? (
          <img className="tfep-tile tfep-tile--image" src={image.url} alt={tier.name} />
        ) : (
          <div className={`tfep-tile${words.length > 1 ? " tfep-tile--stack" : ""}`}>
            {words.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
        )}
        <div className="tfep-card-title">
          <h2>{tier.name}</h2>
          <Html html={fa.display_description__limio} className="tfep-card-sub" />
        </div>
      </header>

      <div className="tfep-box">
        <Html html={fa.offer_features__limio} className="tfep-box-text" />
        {detailsUrl ? (
          <a className="tfep-link" href={detailsUrl} style={{ color: link }}>
            {detailsLabel}
          </a>
        ) : null}
      </div>

      {featured ? (
        <OptionRow
          offer={featured}
          featured
          selected={selected === featured}
          onSelect={() => setSelectedId(featured.id || featured.path)}
          accent={accent}
          link={link}
        />
      ) : null}

      {others.length ? (
        <>
          <button type="button" className="tfep-toggle" style={{ color: link }} onClick={() => setOpen(!open)} aria-expanded={open}>
            {fill(otherOptionsLabel, tier.name)} <span className="tfep-caret">{open ? "▲" : "▼"}</span>
          </button>
          {open ? (
            <div className="tfep-others">
              {others.map((o) => (
                <OptionRow
                  key={o.id || o.path}
                  offer={o}
                  selected={selected === o}
                  onSelect={() => setSelectedId(o.id || o.path)}
                  accent={accent}
                  link={link}
                />
              ))}
            </div>
          ) : null}
        </>
      ) : null}

      <button
        type="button"
        className="tfep-cta"
        style={{ background: accent, borderColor: accent }}
        disabled={busy}
        onClick={() => onContinue(selected)}
      >
        {busy ? "One moment…" : fill(ctaLabel, tier.name)}
      </button>

      {showQr && qrHref ? (
        <div className="tfep-qr">
          <QrCode value={qrHref} label={`${fill(qrLabel, tier.name)}: ${tier.name}`} />
          <div className="tfep-qr-text">
            <strong>{fill(qrLabel, tier.name)}</strong>
            <span>{fill(qrHint, tier.name)}</span>
          </div>
        </div>
      ) : null}
    </article>
  )
}

export default function TfEventPlans() {
  const props = useStaticProps()
  const { brandTop, brandBottom, navLabel, navUrl, tierOrder, checkoutUrl, salesRep: salesRepProp } = props
  const { isInPageBuilder } = useLimioContext() || {}
  const { offers = [] } = useCampaign() || {}
  const { initiateCheckout, addOfferToBasket, navigateToCheckout, pageOptions } = useBasket() || {}
  const [busy, setBusy] = useState(null)
  const tiers = groupByTier(offers, tierOrder)
  // Remember a rep link as soon as the page opens.
  React.useEffect(() => { if (!isInPageBuilder) salesRep(salesRepProp) }, [salesRepProp, isInPageBuilder])

  async function onContinue(offer) {
    if (!offer || isInPageBuilder) return
    setBusy(offer.id || offer.path)
    try {
      // A fresh basket per click: the checkout's ?purchase= link starts a new basket with just this offer.
      if (offer.path && checkoutUrl) {
        const base = checkoutUrl.replace(/\/$/, "")
        window.location.href = withRep(`${base}/?purchase=${encodeURIComponent(offer.path)}`, salesRep(salesRepProp))
        return
      }
      if (!getCurrentBasketId()) {
        await initiateCheckout({ order: { orderItems: [{ offer }] } })
      } else {
        await addOfferToBasket({ offer })
      }
      if (pageOptions?.pushToCheckout) await navigateToCheckout()
    } catch (e) {
      console.error("tf-event-plans: could not start checkout", e)
      setBusy(null)
    }
  }

  return (
    <section className="tfep">
      <div className="tfep-inner">
        <div className="tfep-top">
          <div className="tfep-brand">
            <span className="tfep-brand-top">{brandTop}</span>
            <span className="tfep-brand-bottom">{brandBottom}</span>
          </div>
          {navLabel ? (
            <a className="tfep-nav" href={navUrl || "#"}>
              {navLabel}
            </a>
          ) : null}
        </div>
        {tiers.length ? (
          <div className="tfep-grid">
            {tiers.map((tier) => (
              <TierCard key={tier.name} tier={tier} props={props} onContinue={onContinue} busy={!!busy} />
            ))}
          </div>
        ) : (
          <p className="tfep-empty">No plans to show. Add offers to this page's label.</p>
        )}
      </div>
    </section>
  )
}
