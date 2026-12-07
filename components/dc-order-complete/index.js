import React from "react"
import { useSubscriptions } from "@limio/sdk"
import { useCompleteCheckoutSession } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Order-complete page for a DC Thomson purchase, after stripe-demo's
 * order-confirmation: a centred welcome hero, the order as one card (each
 * title with cover, plan, price and renewal; delivery address; reference,
 * date and total), then onboarding: what happens next as numbered steps
 * (props, with {title}, {firstName}, {firstIssue} and {firstIssueOn} filled in) and the two
 * CTAs. The first issue date rolls dc_title_next_issue__limio forward by the
 * title's frequency to the first issue on or after today. Gift orders are
 * left to dc-gift-certificate.
 * Account linking (as dc-account-cta did): links to My Account carry
 * ?claim=<subscription numbers>, so dc-claim adds the guest order to the
 * account once the customer signs in or creates a password.
 */
const attrs = (item) => item?.offer?.data?.attributes || {}
const longDate = (d) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
const gbp = (n) => (Number.isFinite(n) ? `£${n.toFixed(2)}` : "")
const fill = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "")

export const firstIssue = (a, today = new Date()) => {
  const d = a.dc_title_next_issue__limio ? new Date(a.dc_title_next_issue__limio) : null
  if (!d || isNaN(d)) return null
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  for (let i = 0; d < start && i < 120; i++) {
    if (a.dc_title_frequency__limio === "monthly") d.setMonth(d.getMonth() + 1)
    else d.setDate(d.getDate() + 7)
  }
  return d
}

const priceOf = (item) => {
  const d = item?.offer?.data || {}
  const p = (d.attributes?.price__limio || d.price__limio || [])[0]?.value
  return Number(p) * (item?.quantity || 1)
}
// order.total is { amount, currency, totalDiscount } on a completed checkout.
const amountOf = (v) => Number(v && typeof v === "object" ? v.amount : v)

const validRef = (n) => typeof n === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(n)
const withClaim = (href, refs) => {
  if (!href || !refs.length) return href
  try {
    const u = new URL(href, window.location.href)
    u.searchParams.set("claim", refs.join(","))
    return u.toString()
  } catch (e) {
    return href
  }
}

const DcOrderComplete = () => {
  const p = useStaticProps() || {}
  const { skin = "dct", eyebrow, heading, subheading, steps = [], primaryCta, primaryHref, secondaryCta, secondaryHref, accountNote } = p
  const { useCheckoutSelector } = useCompleteCheckoutSession?.() || {}
  const order = useCheckoutSelector?.((s) => s?.order) || {}
  // claimSubscriptionOwnership() takes the billing system's subscription number.
  const { subscriptions = [] } = useSubscriptions?.() || {}
  const items = (order?.orderItems || []).filter((i) => i?.offer)
  // Only this order's subscriptions. A guest login is reused by the same browser, so it can
  // own subscriptions from earlier orders: keep those created around this order whose offer
  // is one of its items. Without order details, fall back to every subscription.
  const orderPaths = new Set(items.map((i) => i.offer.path).filter(Boolean))
  const since = order?.orderDate ? new Date(order.orderDate).getTime() - 10 * 60 * 1000 : 0
  const fromThisOrder = (subscriptions || []).filter((x) => {
    const created = new Date(x?.created || 0).getTime()
    const paths = (x?.offers || []).map((e) => e?.data?.offer?.path).filter(Boolean)
    return (!since || created >= since) && (!orderPaths.size || paths.some((pth) => orderPaths.has(pth)))
  })
  const recent = (subscriptions || []).filter((x) => !since || new Date(x?.created || 0).getTime() >= since)
  const mine = fromThisOrder.length ? fromThisOrder : recent.length ? recent : subscriptions || []
  const refs = Array.from(new Set(mine.map((x) => x?.name).filter(validRef)))
  // A redeemed gift: someone else paid, and it doesn't renew. The redeem order can still carry
  // the gift flag and the gift offer, so the page can force this mode (redeemMode prop).
  const redeemed = p.redeemMode === true || !!order?.isRedeem || items.some((i) => attrs(i).is_redeem_gift__limio)
  // The buyer's gift confirmation has its own page; skip gift purchases, never a redeem.
  if (!redeemed && (order?.isGift || items.some((i) => attrs(i).is_gift__limio))) return null

  const first = items[0] ? attrs(items[0]) : {}
  const titleName = first.dc_title_name__limio || items[0]?.offer?.data?.name?.replace(/^DC\s+/, "") || "your subscription"
  const issue = items.map((i) => firstIssue(attrs(i))).filter(Boolean).sort((a, b) => a - b)[0]
  const firstName = order?.customerDetails?.firstName || ""
  // The issue the customer picked at checkout (form field customerDetails.firstIssue,
  // e.g. "Issue 4368, Christmas gift, dispatched 29 December") wins over the catalog date.
  const chosen = String(order?.customerDetails?.firstIssue || "").trim()
  const vars = chosen
    ? { title: titleName, firstName, firstIssue: chosen, firstIssueOn: `with ${chosen.charAt(0).toLowerCase()}${chosen.slice(1)}` }
    : { title: titleName, firstName, firstIssue: issue ? longDate(issue) : "Your first issue", firstIssueOn: issue ? `on ${longDate(issue)}` : "soon" }
  const addr = order?.deliveryDetails || order?.billingDetails || {}
  const addrLine = [addr.address1 || addr.line1, addr.city, addr.postalCode || addr.postcode].filter(Boolean).join(", ")
  const total = amountOf(order?.total) || items.reduce((s, i) => s + (priceOf(i) || 0), 0)
  const saved = amountOf(order?.total?.totalDiscount)
  const promo = order?.orderDiscount?.name || order?.promoCode || ""
  const when = order?.created ? new Date(order.created) : new Date()
  const giftLabel = p.redeemPaidLabel || "Gift, already paid"

  return (
    <section className={`dcoc dcoc--${skin}`}>
      <header className="dcoc-hero">
        <span className="dcoc-tick" aria-hidden="true">✓</span>
        {eyebrow && <p className="dcoc-eyebrow">{fill(eyebrow, vars)}</p>}
        <h1>{fill(heading, vars).replace(/,\s*!/, "!").replace(/,\s*\./, ".")}</h1>
        {subheading && <p className="dcoc-sub">{fill(subheading, vars)}</p>}
      </header>

      <div className="dcoc-card">
        <dl className="dcoc-meta">
          {order?.order_reference && <div><dt>Order</dt><dd>{order.order_reference}</dd></div>}
          <div><dt>Date</dt><dd>{when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</dd></div>
          {redeemed ? <div><dt>Paid</dt><dd>{giftLabel}</dd></div> : total > 0 && <div><dt>Paid today</dt><dd>{gbp(total)}</dd></div>}
        </dl>
        <ul className="dcoc-items">
          {items.map((i, n) => {
            const a = attrs(i)
            return (
              <li key={n}>
                {a.dc_title_image__limio && <img src={a.dc_title_image__limio} alt="" />}
                <div className="dcoc-item-body">
                  <p className="dcoc-item-title">{a.dc_title_name__limio || i.offer.data?.name}</p>
                  <p className="dcoc-item-plan">{a.display_name__limio}</p>
                  {!redeemed && (a.display_description__limio || a.dc_renewal__limio) && <p className="dcoc-item-then">{a.display_description__limio || a.dc_renewal__limio}</p>}
                </div>
                <p className="dcoc-item-price">{redeemed ? "Gift" : a.display_price__limio || gbp(priceOf(i))}</p>
              </li>
            )
          })}
        </ul>
        {promo && saved > 0 && <p className="dcoc-promo"><span>{promo}</span> You saved {gbp(saved)} today</p>}
        {refs.length > 0 && <p className="dcoc-subs"><span>Subscription{refs.length > 1 ? "s" : ""}</span> {refs.join(", ")}</p>}
        {addrLine && <p className="dcoc-addr"><span>Delivering to</span> {addrLine}</p>}
      </div>

      {steps.length > 0 && (
        <div className="dcoc-next">
          <h2>What happens next</h2>
          <ol>
            {steps.map((s, n) => (
              <li key={s.id || n}>
                <b>{fill(s.title, vars)}</b>
                <span>{fill(s.text, vars)}</span>
                {s.linkLabel && s.linkHref && <a href={s.linkHref === primaryHref ? withClaim(s.linkHref, refs) : s.linkHref}>{s.linkLabel}</a>}
              </li>
            ))}
          </ol>
        </div>
      )}

      {(primaryCta || secondaryCta) && (
        <div className="dcoc-ctas">
          {accountNote && order?.customerDetails?.email && (
            <p className="dcoc-account-note">{fill(accountNote, { ...vars, email: order.customerDetails.email })}</p>
          )}
          {primaryCta && primaryHref && <a className="dcoc-btn" href={withClaim(primaryHref, refs)}>{primaryCta}</a>}
          {secondaryCta && secondaryHref && <a className="dcoc-btn dcoc-btn--ghost" href={secondaryHref}>{secondaryCta}</a>}
        </div>
      )}
    </section>
  )
}

export default DcOrderComplete
