import React, { useEffect, useRef } from "react"
import { useBasket } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Sticky basket summary: what's in the basket (removable), the basket's own
 * total from the SDK (formattedTotal, the figure cart-summary shows, so promo
 * codes and currency are already applied), what each subscription costs
 * afterwards (dc_renewal__limio on the offer) and a checkout button. Pads the
 * page so it never covers the content above it. Hidden while the basket is empty.
 */
const A = (item) => item?.offer?.data?.attributes || {}
const nameOf = (item) => {
  const title = A(item).dc_title_name__limio || ""
  const plan = A(item).display_name__limio || item?.offer?.data?.name || ""
  return title && !plan.toLowerCase().includes(title.toLowerCase()) && plan !== title ? `${title} · ${plan}` : plan || title
}
const renewalOf = (item) => (A(item).autoRenew__limio === false ? "" : A(item).dc_renewal__limio || "")

const DcBasketBar = () => {
  const { skin = "dct", checkoutUrl = "" } = useStaticProps() || {}
  const { orderItems = [], formattedTotal, basketLoading, navigateToCheckout, removeFromBasket } = useBasket() || {}
  const items = (orderItems || []).filter((i) => i?.offer)
  const ref = useRef(null)

  useEffect(() => {
    const h = items.length && ref.current ? ref.current.offsetHeight + 16 : 0
    document.body.style.paddingBottom = h ? `${h}px` : ""
    return () => {
      document.body.style.paddingBottom = ""
    }
  }, [items.length])

  if (!items.length) return null

  const renewals = items.map((i) => ({ name: A(i).dc_title_name__limio || nameOf(i), line: renewalOf(i) })).filter((r) => r.line)
  const go = async () => {
    if (checkoutUrl) window.location.assign(checkoutUrl)
    else if (navigateToCheckout) await navigateToCheckout()
  }

  return (
    <div ref={ref} className={`dcbb dcbb--${skin}`} role="region" aria-label="Your basket" aria-busy={!!basketLoading}>
      <div className="dcbb-inner">
        <div className="dcbb-items">
          <h2 className="dcbb-count" aria-live="polite">{items.length} item{items.length === 1 ? "" : "s"} in your basket</h2>
          <ul>
            {items.map((i, n) => (
              <li key={i.id || n}>
                {nameOf(i)}
                {removeFromBasket && i.id && (
                  <button className="dcbb-remove" aria-label={`Remove ${nameOf(i)}`} disabled={!!basketLoading} onClick={() => removeFromBasket({ id: i.id })}>×</button>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className="dcbb-right">
          <div className="dcbb-money">
            {formattedTotal ? <span className="dcbb-total">{formattedTotal} today</span> : <span className="dcbb-total dcbb-total--wait" aria-label="Updating total" />}
            {renewals.map((r) => (
              <span key={r.name} className="dcbb-then">{renewals.length > 1 ? `${r.name}: ` : ""}{r.line}</span>
            ))}
          </div>
          <button className="dcbb-go" onClick={go} disabled={!!basketLoading}>Checkout ›</button>
        </div>
      </div>
    </div>
  )
}

export default DcBasketBar
