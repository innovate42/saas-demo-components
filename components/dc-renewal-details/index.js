import React, { useState } from "react"
import { useBasket } from "@limio/sdk"
import { useCheckout } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * "Renewal details" for the checkout sidebar, under Total to pay (DMCCA: show the
 * renewal price, how often and from when, before the customer commits).
 * A link opens a panel with one block per auto-renewing item in the basket:
 * - Due today: the checkout's line total for the item (orderLineItem.lineItemTotal,
 *   so a promo code is taken off); falls back to price__limio times quantity.
 * - Then: the renewal price, from the amount in the offer's display_description__limio
 *   ("then £14.50 every 5 issues …"); falls back to the first charge.
 * - How often: the offer's term__limio ("every 5 weeks").
 * - First renewal: today plus the offer's initial_term__limio (else term__limio).
 * One-off and gift items don't renew, so they're left out. With no auto-renewing
 * items, nothing shows. All wording is set on the page.
 * Cooling-off: the line uses the offer's standard cooling-off window
 * (subscription_cooling_off_acquisition__limio, e.g. 14 days); {{period}} in the
 * text fills in "14 days". With no window on any item, the line is hidden.
 */
const A = (item) => item?.offer?.data?.attributes || {}
const DAYS = { day: 1, week: 7, month: 0, year: 0 }

const money = (n, currency = "GBP") => {
  if (!isFinite(n)) return ""
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(n)
  } catch (e) {
    return `£${Number(n).toFixed(2)}`
  }
}
const unitOf = (t) => String(t?.type || "").toLowerCase().replace(/s$/, "")
const every = (t) => {
  const n = Number(t?.length)
  const u = unitOf(t)
  if (!n || !u) return ""
  return n === 1 ? `every ${u}` : `every ${n} ${u}s`
}
const addTerm = (from, t) => {
  const n = Number(t?.length)
  const u = unitOf(t)
  if (!n || !u) return null
  const d = new Date(from)
  if (u === "month") d.setMonth(d.getMonth() + n)
  else if (u === "year") d.setFullYear(d.getFullYear() + n)
  else if (DAYS[u]) d.setDate(d.getDate() + n * DAYS[u])
  else return null
  return d
}
const day = (d) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "")

const renews = (item) => {
  const a = A(item)
  return !!item?.offer && a.autoRenew__limio !== false && !a.is_gift__limio
}

const blockFor = (item, today, line) => {
  const a = A(item)
  const qty = Number(item.quantity) || 1
  const charge = (a.price__limio || [])[0] || {}
  const currency = line?.currency || charge.currencyCode || "GBP"
  const lineTotal = Number(line?.lineItemTotal)
  const first = line && line.lineItemTotal != null && isFinite(lineTotal) ? lineTotal : Number(charge.value) * qty
  const parsed = Number((String(a.display_description__limio || a.dc_renewal__limio || "").match(/[£$€]\s?([\d.,]+)/) || [])[1]?.replace(",", ""))
  const renewal = (isFinite(parsed) && parsed > 0 ? parsed : Number(charge.value)) * qty
  const term = a.term__limio || null
  const firstTerm = a.initial_term__limio || term
  const title = a.dc_title_name__limio || item?.offer?.data?.products?.[0]?.replace?.(/^\/products\/(DC )?(The )?/, "") || ""
  return {
    key: item.id || item.offer?.path,
    name: [title, a.display_name__limio].filter(Boolean).join(" – "),
    today: money(first, currency),
    renewal: money(renewal, currency),
    often: every(term),
    from: day(addTerm(today, firstTerm)),
  }
}

const DcRenewalDetails = () => {
  const p = useStaticProps() || {}
  const basket = useBasket() || {}
  const { useCheckoutSelector } = useCheckout({ redirectOnFailure: false }) || {}
  const fromCheckout = useCheckoutSelector ? useCheckoutSelector((s) => s.order?.orderItems) : null
  const [open, setOpen] = useState(p.startOpen === true)

  const items =
    (Array.isArray(basket.basketItems) && basket.basketItems.length && basket.basketItems) ||
    (Array.isArray(fromCheckout) && fromCheckout.length && fromCheckout) ||
    (Array.isArray(basket.orderItems) && basket.orderItems) ||
    []
  const renewing = items.filter((i) => !i.parentId && renews(i))
  // The checkout's priced lines (with any promo code applied), matched by item id.
  const lineOf = (i) => (i.orderLineItem || (Array.isArray(fromCheckout) && fromCheckout.find((c) => c.id === i.id)?.orderLineItem)) || null
  const blocks = renewing.map((i) => blockFor(i, new Date(), lineOf(i)))
  if (!blocks.length) return null
  // Shortest cooling-off window across the items, e.g. { period: 14, type: "days" } → "14 days".
  const windows = renewing.map((i) => A(i).subscription_cooling_off_acquisition__limio).filter((w) => w && Number(w.period) > 0)
  const shortest = windows.sort((x, y) => Number(x.period) - Number(y.period))[0]
  const unit = shortest ? String(shortest.type || "days").replace(/s$/, "") : ""
  const coolingOff = shortest && p.coolingOffText ? p.coolingOffText.split("{{period}}").join(`${shortest.period} ${unit}${Number(shortest.period) === 1 ? "" : "s"}`) : ""

  return (
    <div className="dcrd">
      <button type="button" className="dcrd-toggle" aria-expanded={open} aria-controls="dcrd-panel" onClick={() => setOpen((v) => !v)}>
        {open ? p.hideLabel || "Hide renewal details" : p.showLabel || "See renewal details"}
      </button>
      {open && (
        <div id="dcrd-panel" className="dcrd-panel">
          {blocks.map((b) => (
            <dl key={b.key} className="dcrd-block">
              {blocks.length > 1 && b.name && <dt className="dcrd-name">{b.name}</dt>}
              <div className="dcrd-row"><dt>{p.todayLabel || "Due today"}</dt><dd>{b.today}</dd></div>
              <div className="dcrd-row"><dt>{p.renewalLabel || "Auto-renewal price"}</dt><dd>{b.renewal}</dd></div>
              {b.often && <div className="dcrd-row"><dt>{p.oftenLabel || "Charged"}</dt><dd>{b.often}</dd></div>}
              {b.from && <div className="dcrd-row"><dt>{p.fromLabel || "First auto-renewal date"}</dt><dd>{b.from}</dd></div>}
            </dl>
          ))}
          {p.termsText && <p className="dcrd-note">{p.termsText}</p>}
          {coolingOff && <p className="dcrd-note">{coolingOff}</p>}
        </div>
      )}
    </div>
  )
}

export default DcRenewalDetails
