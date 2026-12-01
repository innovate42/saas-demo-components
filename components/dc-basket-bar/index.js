import React, { useEffect, useRef } from "react"
import { useBasket } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Sticky basket summary: what's in the basket (removable), today's total, what
 * recurs afterwards, and a checkout button. Pads the page so it never covers
 * the content above it. Hidden while the basket is empty.
 */
const A = (item) => item?.offer?.data?.attributes || {}
const price = (item) => Number(A(item).price__limio?.[0]?.value || 0) * (Number(item?.quantity) || 1)
const nameOf = (item) => {
  const title = A(item).dc_title_name__limio || ""
  const plan = A(item).display_name__limio || item?.offer?.data?.name || ""
  return title && !plan.toLowerCase().includes(title.toLowerCase()) && plan !== title ? `${title} · ${plan}` : plan || title
}
const thenOf = (item) => {
  if (A(item).autoRenew__limio === false) return ""
  const m = (A(item).checkout_description__limio || "").replace(/<[^>]+>/g, "").match(/£\s?[\d.,]+\s+(every|a)\s+[^.]+/i)
  return m ? m[0] : ""
}

const DcBasketBar = () => {
  const { skin = "dct", checkoutUrl = "" } = useStaticProps() || {}
  const { orderItems = [], navigateToCheckout, removeFromBasket } = useBasket() || {}
  const items = (orderItems || []).filter((i) => i?.offer)
  const ref = useRef(null)

  useEffect(() => {
    if (typeof document === "undefined") return undefined
    const h = items.length && ref.current ? ref.current.offsetHeight + 16 : 0
    document.body.style.paddingBottom = h ? `${h}px` : ""
    return () => { document.body.style.paddingBottom = "" }
  }, [items.length])

  if (!items.length) return null

  const total = items.reduce((s, i) => s + price(i), 0)
  const recurring = items.map((i) => ({ i, then: thenOf(i) })).filter((x) => x.then)
  const go = async () => {
    if (checkoutUrl) window.location.assign(checkoutUrl)
    else if (navigateToCheckout) await navigateToCheckout()
  }

  return (
    <div ref={ref} className={`dcbb dcbb--${skin}`} role="region" aria-label="Your basket">
      <div className="dcbb-inner">
        <div className="dcbb-items">
          <strong>{items.length} item{items.length === 1 ? "" : "s"} in your basket</strong>
          <ul>
            {items.map((i, n) => (
              <li key={i.id || n}>
                {nameOf(i)}
                {removeFromBasket && i.id && (
                  <button className="dcbb-remove" aria-label={`Remove ${nameOf(i)}`} onClick={() => removeFromBasket({ id: i.id })}>×</button>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className="dcbb-right">
          <div className="dcbb-money">
            <span className="dcbb-total">£{total.toFixed(2)} today</span>
            {recurring.length > 0 && <span className="dcbb-then">then {recurring.map((x) => x.then).join(" + ")}</span>}
          </div>
          <button className="dcbb-go" onClick={go}>Checkout ›</button>
        </div>
      </div>
    </div>
  )
}

export default DcBasketBar
