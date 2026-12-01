import React from "react"
import { useBasket } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/* Sticky basket summary: what's in the basket, today's total, and a checkout button. */
const price = (item) => Number(item?.offer?.data?.attributes?.price__limio?.[0]?.value || 0) * (Number(item?.quantity) || 1)
const label = (item) => item?.offer?.data?.attributes?.display_name__limio || item?.offer?.data?.name || ""
const titleOf = (item) => item?.offer?.data?.attributes?.dc_title_name__limio || ""

const DcBasketBar = () => {
  const { skin = "dct", checkoutUrl = "" } = useStaticProps() || {}
  const { orderItems = [], navigateToCheckout } = useBasket() || {}
  const items = (orderItems || []).filter((i) => i?.offer)
  if (!items.length) return null

  const total = items.reduce((s, i) => s + price(i), 0)
  const go = async () => {
    if (checkoutUrl) window.location.assign(checkoutUrl)
    else if (navigateToCheckout) await navigateToCheckout()
  }

  return (
    <div className={`dcbb dcbb--${skin}`} role="region" aria-label="Basket">
      <div className="dcbb-inner">
        <div className="dcbb-items">
          <strong>{items.length} item{items.length === 1 ? "" : "s"} in your basket</strong>
          <span>{items.map((i) => [titleOf(i), label(i)].filter(Boolean).join(" · ")).join("  +  ")}</span>
        </div>
        <div className="dcbb-right">
          <span className="dcbb-total">£{total.toFixed(2)} today</span>
          <button onClick={go}>Go to checkout</button>
        </div>
      </div>
    </div>
  )
}

export default DcBasketBar
