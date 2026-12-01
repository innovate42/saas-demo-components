import React from "react"
import { useCompleteCheckoutSession } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Printable gift certificate for Limio's native gift purchase. Reads the
 * completed order: isGift, recipientDetails (firstName, startDate, message) and
 * redeemCode (the gift code). Sits under the stock order-confirmation on the
 * gift-complete page. Shows nothing for a non-gift order.
 */
const fmt = (iso) => {
  const d = iso ? new Date(iso) : null
  return d && !isNaN(d) ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""
}

const DcGiftCertificate = () => {
  const { skin = "dct", redeemUrl = "" } = useStaticProps() || {}
  const { useCheckoutSelector } = useCompleteCheckoutSession?.() || {}
  const order = useCheckoutSelector?.((s) => s?.order) || {}
  const item = (order?.orderItems || []).find((i) => i?.offer?.data?.attributes?.is_gift__limio) || order?.orderItems?.[0]
  const a = item?.offer?.data?.attributes || {}
  const isGift = order?.isGift || !!a.is_gift__limio
  if (!isGift) return null

  const r = order?.recipientDetails || {}
  const titleName = a.dc_title_name__limio || item?.offer?.data?.name || "your gift"
  const plan = (a.display_name__limio || "").replace(/^Gift:\s*/i, "")
  const from = order?.customerDetails?.firstName || ""

  return (
    <section className={`dcgc dcgc--${skin}`}>
      <div className="dcgc-actions">
        <h2>Your gift certificate</h2>
        <p>Print it or save it as a PDF to give on the day.</p>
        <button onClick={() => window.print()}>Print / save as PDF</button>
      </div>
      <div className="dcgc-card" id="dcgc-print">
        <div className="dcgc-ribbon" aria-hidden="true">🎁</div>
        <p className="dcgc-kicker">A gift for</p>
        <p className="dcgc-name">{r.firstName || "you"}</p>
        <div className="dcgc-body">
          {a.dc_title_image__limio && <img src={a.dc_title_image__limio} alt={titleName} />}
          <div>
            <p className="dcgc-title">{titleName}</p>
            {plan && <p className="dcgc-plan">{plan}</p>}
            {r.startDate && <p className="dcgc-start">Starts {fmt(r.startDate)}</p>}
          </div>
        </div>
        {r.message && <blockquote className="dcgc-message">“{r.message}”</blockquote>}
        {order?.redeemCode && (
          <p className="dcgc-code">Gift code <strong>{order.redeemCode}</strong>{redeemUrl ? <><br />Redeem at {redeemUrl.replace(/^https?:\/\//, "")}</> : null}</p>
        )}
        {from && <p className="dcgc-from">With love from {from}</p>}
      </div>
    </section>
  )
}

export default DcGiftCertificate
