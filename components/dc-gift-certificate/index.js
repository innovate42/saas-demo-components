import React, { useEffect, useState } from "react"
import { useCompleteCheckoutSession } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Order-complete gift certificate. Reads the gift details from the order's
 * customFields (dc_gift_*), falling back to the "dc-gift" session copy written
 * by dc-gift-picker, and renders a printable certificate. Shows nothing for a
 * non-gift order.
 */
const fromSession = () => {
  try { return JSON.parse(window.sessionStorage.getItem("dc-gift") || "null") } catch (e) { return null }
}
const fmt = (iso) => {
  const d = iso ? new Date(iso) : null
  return d && !isNaN(d) ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""
}

const DcGiftCertificate = () => {
  const { skin = "dct" } = useStaticProps() || {}
  const { useCheckoutSelector } = useCompleteCheckoutSession?.() || {}
  const order = useCheckoutSelector?.((s) => s?.order) || {}
  const [session, setSession] = useState(null)
  useEffect(() => { setSession(fromSession()) }, [])

  const cf = order?.customFields || {}
  const g = cf.dc_gift === "true"
    ? { titleImage: session?.titleImage, titleName: cf.dc_gift_title, recipientName: cf.dc_gift_recipient, message: cf.dc_gift_message, startDate: cf.dc_gift_start_date, startIssue: cf.dc_gift_start_issue }
    : session?.gift ? session : null
  if (!g) return null

  const item = (order?.orderItems || []).find((i) => (i?.offer?.data?.attributes?.dc_title_name__limio || "") === g.titleName)
  const a = item?.offer?.data?.attributes || {}
  const cover = a.dc_title_image__limio || g.titleImage || ""
  const plan = a.display_name__limio || ""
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
        <p className="dcgc-name">{g.recipientName || "you"}</p>
        <div className="dcgc-body">
          {cover && <img src={cover} alt={g.titleName} />}
          <div>
            <p className="dcgc-title">{g.titleName}</p>
            {plan && <p className="dcgc-plan">{plan}</p>}
            {(g.startIssue || g.startDate) && (
              <p className="dcgc-start">First issue {g.startIssue ? `#${g.startIssue} ` : ""}{g.startDate ? `arrives around ${fmt(g.startDate)}` : ""}</p>
            )}
          </div>
        </div>
        {g.message && <blockquote className="dcgc-message">“{g.message}”</blockquote>}
        {from && <p className="dcgc-from">With love from {from}</p>}
      </div>
    </section>
  )
}

export default DcGiftCertificate
