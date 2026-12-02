import React, { Suspense, useMemo, useState } from "react"
import { useBasket, useSubscriptions, useUser } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * dc-account — DC Thomson cross-brand My Account.
 * Lists every subscription on the signed-in account, grouped by title, with the
 * renewal date and amount up front (DMCCA: clear renewal info, easy cancel) and
 * one-click actions into the stock self-service pages (?subId=…).
 * useSubscriptions() suspends while it loads, so the list sits in its own
 * Suspense boundary with grey placeholder rows. "Renew" on a one-off
 * subscription and "Resubscribe" on a cancelled one go back to that title's
 * page in the shop (renewUrl, {title} = the title slug): buying again is a new
 * order, not a change to the old subscription.
 */


const fmtDay = (v) => {
  if (!v) return ""
  const d = new Date(v)
  return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
}
const fmtMoney = (amount, currency = "GBP") => {
  const n = Number(amount)
  if (!isFinite(n)) return ""
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: currency || "GBP" }).format(n)
  } catch (e) {
    return `£${n.toFixed(2)}`
  }
}

const currentOffer = (sub) => {
  const entries = sub?.offers || []
  const now = Date.now()
  const live = entries.filter((e) => {
    const d = e?.data || {}
    if (d.record_subtype === "discount") return false
    if (d.start && new Date(d.start).getTime() > now) return false
    if (d.end && new Date(d.end).getTime() < now) return false
    return true
  })
  return (live[live.length - 1] || entries[entries.length - 1])?.data?.offer || null
}
const nextPayment = (sub) =>
  (sub?.schedule || [])
    .filter((s) => s?.status !== "cancelled" && s?.data?.date && new Date(s.data.date).getTime() >= Date.now())
    .sort((a, b) => new Date(a.data.date) - new Date(b.data.date))[0]?.data || null

/** Future payments, soonest first (the RFI asks for more than just the next one). */
const upcomingPayments = (sub, count = 6) =>
  (sub?.schedule || [])
    .filter((s) => s?.status !== "cancelled" && s?.data?.date && new Date(s.data.date).getTime() >= Date.now())
    .sort((a, b) => new Date(a.data.date) - new Date(b.data.date))
    .slice(0, count)
    .map((s) => s.data)

/** Last issue sent and next issue due, from the title's next issue date and frequency (print only). */
const issueDates = (a) => {
  if (!a.dc_title_next_issue__limio || a.dc_package__limio === "digital") return null
  let next = new Date(a.dc_title_next_issue__limio)
  if (isNaN(next)) return null
  const monthly = a.dc_title_frequency__limio === "monthly"
  const step = (d, n) => {
    const x = new Date(d)
    if (monthly) x.setMonth(x.getMonth() + n)
    else x.setDate(x.getDate() + 7 * n)
    return x
  }
  const today = new Date()
  let number = Number(a.dc_title_next_issue_number__limio) || null
  // The catalog date can be any issue: move it to the first issue on or after today.
  while (next < today) {
    next = step(next, 1)
    if (number) number += 1
  }
  while (step(next, -1) >= today) {
    next = step(next, -1)
    if (number) number -= 1
  }
  let last = step(next, -1)
  let lastNumber = number ? number - 1 : null
  while (last > today) {
    last = step(last, -1)
    if (lastNumber) lastNumber -= 1
  }
  return { next, nextNumber: number, last, lastNumber }
}

const brandOf = (offer) => {
  const a = offer?.data?.attributes || {}
  return { id: a.dc_title__limio || "", name: a.dc_title_name__limio || a.display_name__limio || "Subscription", image: a.dc_title_image__limio || "" }
}

const withSub = (url, id) => (url || "#") + ((url || "").includes("?") ? "&" : "?") + "subId=" + encodeURIComponent(id)

const titleUrl = (template, slug) => (template || "").replace("{title}", encodeURIComponent(slug || ""))

const AccountSkeleton = () => (
  <div className="dca-list" role="status" aria-label="Loading your subscriptions">
    {[0, 1].map((i) => (
      <div key={i} className="dca-card dca-card--skel" aria-hidden="true">
        <div className="dca-brand"><span className="dca-skel dca-skel--img" /></div>
        <div className="dca-body">
          <span className="dca-skel dca-skel--h" />
          <span className="dca-skel" />
          <span className="dca-skel dca-skel--short" />
        </div>
      </div>
    ))}
  </div>
)

const AccountBody = ({ p }) => {
  const { subscriptions = [] } = useSubscriptions() || {}
  const { initiateCheckout, basketLoading } = useBasket() || {}
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const remind = Number(p.reminderDays || 14)

  const rows = useMemo(
    () =>
      (Array.isArray(subscriptions) ? subscriptions : [])
        .map((s) => {
          const offer = currentOffer(s)
          const a = offer?.data?.attributes || {}
          const pay = nextPayment(s)
          return {
            id: s.id,
            ref: s.reference || s.name || s.id,
            status: s.status || "active",
            brand: brandOf(offer),
            plan: a.display_name__limio || offer?.data?.name || "Subscription",
            payments: upcomingPayments(s),
            issues: issueDates(a),
            claimable: Array.isArray(a.dc_claim_remedies__limio) ? a.dc_claim_remedies__limio.length > 0 : !!a.dc_claim_remedies__limio,
            auto: a.autoRenew__limio !== false,
            nextDate: pay?.date,
            nextAmount: pay ? fmtMoney(pay.amount, pay.currency) : "",
            created: s.created,
            endDate: s.end || s.data?.end || s.termEndDate || (s.schedule || []).map((x) => x?.data?.date).filter(Boolean).sort().pop(),
          }
        })
        .sort((x, y) => new Date(y.created || 0) - new Date(x.created || 0)),
    [subscriptions]
  )

  const startChange = async (row) => {
    setBusy(row.id)
    try {
      setError("")
      const basket = await initiateCheckout({ order: { order_type: "update_subscription", forSubscription: { id: row.id } } })
      const checkoutId = basket?.order?.checkoutId
      window.location.href = withSub(p.changeUrl, row.id) + (checkoutId ? `&basket=${encodeURIComponent(checkoutId)}` : "")
    } catch (e) {
      console.error("dc-account: could not start the plan change", e)
      setError("Sorry, we couldn't open the plan change just now. Please try again.")
    } finally {
      setBusy("")
    }
  }

  const active = rows.filter((r) => r.status !== "cancelled")
  const titles = new Set(active.map((r) => r.brand.id || r.brand.name)).size

  return (
    <>
        <div className="dca-summary">
          <span><b>{active.length}</b> active subscription{active.length === 1 ? "" : "s"}</span>
          <span><b>{titles}</b> title{titles === 1 ? "" : "s"}</span>
          {p.detailsUrl ? <a href={p.detailsUrl}>My details</a> : null}
          <a href={p.shopUrl}>Add another title →</a>
        </div>

      {error && <p className="dca-error" role="alert">{error}</p>}
      {!rows.length && <p className="dca-empty">{p.emptyText}</p>}

      <div className="dca-list">
        {rows.map((r) => {
          const days = r.nextDate ? Math.ceil((new Date(r.nextDate) - Date.now()) / 86400000) : null
          const soon = days !== null && days <= remind && r.auto && r.status !== "cancelled"
          return (
            <article key={r.id} className={`dca-card${r.status === "cancelled" ? " dca-card--off" : ""}`}>
              <div className="dca-brand">{r.brand.image ? <img src={r.brand.image} alt="" /> : null}<span>{r.brand.name}</span></div>
              <div className="dca-body">
                <div className="dca-row">
                  <div>
                    <h2>{r.plan}</h2>
                    <p className="dca-ref">Subscription {r.ref} · <span className={`dca-status dca-status--${r.status}`}>{r.status}</span></p>
                  </div>
                  {r.nextDate && r.status !== "cancelled" && (
                    <div className="dca-next">
                      <span>{r.auto ? "Next payment" : "Ends"}</span>
                      <b>{r.auto && r.nextAmount ? `${r.nextAmount} · ` : ""}{fmtDay(r.nextDate)}</b>
                    </div>
                  )}
                </div>
                {r.issues && r.status !== "cancelled" && (
                  <p className="dca-issues">
                    <span>Next issue: <b>{r.issues.nextNumber ? `No. ${r.issues.nextNumber}, ` : ""}{fmtDay(r.issues.next)}</b></span>
                    <span>Last issue sent: {r.issues.lastNumber ? `No. ${r.issues.lastNumber}, ` : ""}{fmtDay(r.issues.last)}</span>
                  </p>
                )}
                {r.auto && r.status !== "cancelled" && r.payments.length > 1 && (
                  <details className="dca-payments">
                    <summary>Upcoming payments</summary>
                    <ul>
                      {r.payments.map((x, i) => (
                        <li key={i}><span>{fmtDay(x.date)}</span><b>{fmtMoney(x.amount, x.currency)}</b></li>
                      ))}
                    </ul>
                  </details>
                )}
                {soon && (
                  <p className="dca-remind">
                    Renewal reminder: this renews in {days} day{days === 1 ? "" : "s"}. You can change or cancel it below at any time before then.
                  </p>
                )}
                {r.status === "cancelled" && (
                  <div className="dca-ended">
                    {r.endDate ? <span>Cancelled. You'll keep receiving issues until {fmtDay(r.endDate)}.</span> : <span>Cancelled.</span>}
                    <a href={r.brand.id ? titleUrl(p.renewUrl, r.brand.id) : p.shopUrl}>Resubscribe<span className="dca-sr"> to {r.brand.name}</span></a>
                  </div>
                )}
                {r.status !== "cancelled" && (
                  <div className="dca-actions">
                    {p.addressUrl ? <a href={withSub(p.addressUrl, r.id)}>Change address<span className="dca-sr"> for {r.brand.name}</span></a> : null}
                    <a href={withSub(p.paymentUrl, r.id)}>Payment method<span className="dca-sr"> for {r.brand.name}</span></a>
                    {r.auto ? (
                      <button onClick={() => startChange(r)} disabled={busy === r.id || !!basketLoading} aria-busy={busy === r.id}>
                        {busy === r.id ? "Opening…" : "Change plan"}<span className="dca-sr"> for {r.brand.name}</span>
                      </button>
                    ) : (
                      <a href={r.brand.id ? titleUrl(p.renewUrl, r.brand.id) : p.shopUrl}>Renew<span className="dca-sr"> {r.brand.name}</span></a>
                    )}
                    {r.claimable && p.claimUrl ? <a href={withSub(p.claimUrl, r.id)}>Missing or damaged issue<span className="dca-sr"> of {r.brand.name}</span></a> : null}
                    {r.auto && <a className="dca-cancel" href={withSub(p.cancelUrl, r.id)}>Cancel<span className="dca-sr"> {r.brand.name}</span></a>}
                  </div>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

const DcAccount = () => {
  const p = {
    heading: "My DC Thomson account",
    intro: "Every subscription, every title, one login.",
    emptyText: "No subscriptions on this account yet. Bought as a guest? Enter the subscription number from your confirmation email in the box on this page.",
    ...(useStaticProps() || {}),
  }
  const { attributes = {} } = useUser() || {}
  const first = attributes.given_name || attributes.firstName || ""
  return (
    <section className="dca">
      <header className="dca-head">
        <h1>{first ? `Hi ${first}, ` : ""}{p.heading}</h1>
        <p>{p.intro}</p>
      </header>
      <Suspense fallback={<AccountSkeleton />}>
        <AccountBody p={p} />
      </Suspense>
    </section>
  )
}

export default DcAccount
