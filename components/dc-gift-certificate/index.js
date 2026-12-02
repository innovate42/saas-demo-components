import React, { useEffect, useState } from "react"
import { useCompleteCheckoutSession } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * The gift-complete page for Limio's native gift purchase, in the style of the
 * stripe-demo club gift pages: a thank-you hero, the gift as a card (cover,
 * plan, message, send date, gift code with Copy), what happens next, a Print
 * button (prints only the card) and a "treat yourself" offer, a purchase link
 * with a promo code. Reads the completed order: isGift, recipientDetails,
 * redeemCode, order_reference, customerDetails. Shows nothing for a non-gift order.
 */
const fmt = (iso) => {
  const d = iso ? new Date(iso) : null
  return d && !isNaN(d) ? d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : ""
}

// Print only the certificate. Component CSS is auto-scoped to the component, so a
// rule on body can't live in index.css: add it as a plain style tag instead.
const PRINT_CSS = "@media print { body * { visibility: hidden !important; } #dcgc-print, #dcgc-print * { visibility: visible !important; } #dcgc-print { position: fixed; inset: 40px; box-shadow: none; } }"
const usePrintOnlyCertificate = () => {
  useEffect(() => {
    const el = document.createElement("style")
    el.setAttribute("data-dcgc-print", "")
    el.textContent = PRINT_CSS
    document.head.appendChild(el)
    return () => el.remove()
  }, [])
}

const DcGiftCertificate = () => {
  const p = useStaticProps() || {}
  const { skin = "dct", redeemUrl = "", treatHeading = "", treatText = "", treatCta = "", treatUrl = "" } = p
  const { useCheckoutSelector } = useCompleteCheckoutSession?.() || {}
  const order = useCheckoutSelector?.((s) => s?.order) || {}
  const [copied, setCopied] = useState(false)
  usePrintOnlyCertificate()
  const item = (order?.orderItems || []).find((i) => i?.offer?.data?.attributes?.is_gift__limio) || order?.orderItems?.[0]
  const a = item?.offer?.data?.attributes || {}
  if (!(order?.isGift || a.is_gift__limio)) return null

  const r = order?.recipientDetails || {}
  const name = r.firstName || "them"
  const titleName = a.dc_title_name__limio || item?.offer?.data?.name || "your gift"
  const plan = (a.display_name__limio || "").replace(/^Gift:\s*/i, "")
  const from = order?.customerDetails?.firstName || ""
  const when = fmt(r.startDate)
  const redeemHost = redeemUrl.replace(/^https?:\/\//, "")

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.redeemCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      setCopied(false)
    }
  }

  return (
    <section className={`dcgc dcgc--${skin}`}>
      <header className="dcgc-hero">
        <span className="dcgc-hero__icon" aria-hidden="true">🎁</span>
        <h1>Thanks{from ? `, ${from}` : ""}! You've made {name}'s day.</h1>
        <p>
          {when ? <>We'll email {name} their gift code on <b>{when}</b>, with your message.</> : <>We'll email {name} their gift code with your message.</>}
          {order?.order_reference ? <span className="dcgc-ref"> Order {order.order_reference}</span> : null}
        </p>
      </header>

      <div className="dcgc-layout">
        <div className="dcgc-main">
          <div className="dcgc-card" id="dcgc-print">
            <div className="dcgc-card__top">
              {a.dc_title_image__limio && <img src={a.dc_title_image__limio} alt="" />}
              <div>
                <p className="dcgc-kicker">A gift for {r.firstName || "you"}</p>
                <p className="dcgc-title">{titleName}</p>
                {plan && <p className="dcgc-plan">{plan}, delivered to their door</p>}
                {when && <p className="dcgc-start">Starts {when}</p>}
              </div>
            </div>
            {r.message && <blockquote className="dcgc-message">“{r.message}”{from && <cite>{from}</cite>}</blockquote>}
            {order?.redeemCode && (
              <div className="dcgc-code">
                <span>Gift code</span>
                <strong>{order.redeemCode}</strong>
                {redeemHost && <small>Redeem at {redeemHost}</small>}
              </div>
            )}
          </div>

          <div className="dcgc-actions">
            {order?.redeemCode && (
              <button type="button" onClick={copy} aria-live="polite">{copied ? "Copied ✓" : "Copy gift code"}</button>
            )}
            <button type="button" className="dcgc-secondary" onClick={() => window.print()}>Print certificate</button>
          </div>

          <ol className="dcgc-next" aria-label="What happens next">
            <li><b>{when || "On the day"}</b><span>{name} gets an email with the gift code and your message.</span></li>
            <li><b>They redeem it</b><span>In a couple of clicks{redeemHost ? ` at ${redeemHost}` : ""}, with their delivery address.</span></li>
            <li><b>The fun arrives</b><span>Issues land through their letterbox. No renewal, nothing to cancel.</span></li>
          </ol>
        </div>

        {treatHeading && treatUrl && (
          <aside className="dcgc-treat">
            <p className="dcgc-treat__h">{treatHeading}</p>
            {treatText && <p>{treatText}</p>}
            <a href={treatUrl}>{treatCta || "Treat yourself"}</a>
          </aside>
        )}
      </div>
    </section>
  )
}

export default DcGiftCertificate
