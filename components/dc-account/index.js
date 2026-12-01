import React, { useMemo, useState } from "react"
import { useBasket, useSubscriptions, useUser } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * dc-account — DC Thomson cross-brand My Account.
 * Lists every subscription on the signed-in account, grouped by title, with the
 * renewal date and amount up front (DMCCA: clear renewal info, easy cancel) and
 * one-click actions into the stock self-service pages (?subId=…).
 */

const BRANDS = [
  { id: "annual", match: "DC Beano Annual", name: "Beano Annual", color: "#ac1d35", ink: "#fff" },
  { id: "beano", match: "DC Beano", name: "Beano", color: "#fee330", ink: "#000" },
  { id: "friend", match: "DC Peoples Friend", name: "The People's Friend", color: "#9b1450", ink: "#fff" },
  { id: "scots", match: "DC Scots Magazine", name: "The Scots Magazine", color: "#283372", ink: "#fff" },
]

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

const brandOf = (offer) => {
  const n = (offer?.path || offer?.name || offer?.data?.name || "").replace(/^\/offers2\//, "")
  return BRANDS.find((b) => n.startsWith(b.match)) || { id: "other", name: "Subscription", color: "#1f2937", ink: "#fff" }
}

const withSub = (url, id) => (url || "#") + ((url || "").includes("?") ? "&" : "?") + "subId=" + encodeURIComponent(id)

const DcAccount = () => {
  const p = { heading: "My DC Thomson account", intro: "Every subscription, every title, one login.", emptyText: "No subscriptions yet. Bought as a guest? Use the box above to link it.", ...(useStaticProps() || {}) }
  const { attributes = {} } = useUser() || {}
  const { subscriptions = [] } = useSubscriptions() || {}
  const { initiateCheckout } = useBasket() || {}
  const [busy, setBusy] = useState("")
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
            renew: a.checkout_description__limio || "",
            auto: a.autoRenew__limio !== false,
            nextDate: pay?.date,
            nextAmount: pay ? fmtMoney(pay.amount, pay.currency) : "",
            created: s.created,
          }
        })
        .sort((x, y) => new Date(y.created || 0) - new Date(x.created || 0)),
    [subscriptions]
  )

  const startChange = async (row) => {
    setBusy(row.id)
    try {
      const basket = await initiateCheckout({ order: { order_type: "update_subscription", forSubscription: { id: row.id } } })
      const checkoutId = basket?.order?.checkoutId
      window.location.href = withSub(p.changeUrl, row.id) + (checkoutId ? `&basket=${encodeURIComponent(checkoutId)}` : "")
    } catch (e) {
      window.location.href = withSub(p.changeUrl, row.id)
    } finally {
      setBusy("")
    }
  }

  const first = attributes.given_name || attributes.firstName || ""
  const active = rows.filter((r) => r.status !== "cancelled")

  return (
    <section className="dca">
      <header className="dca-head">
        <h1>{first ? `Hi ${first}, ` : ""}{p.heading}</h1>
        <p>{p.intro}</p>
        <div className="dca-summary">
          <span><b>{active.length}</b> active subscription{active.length === 1 ? "" : "s"}</span>
          <span><b>{new Set(active.map((r) => r.brand.id)).size}</b> title{new Set(active.map((r) => r.brand.id)).size === 1 ? "" : "s"}</span>
          <a href={p.shopUrl}>Add another title →</a>
        </div>
      </header>

      {!rows.length && <p className="dca-empty">{p.emptyText}</p>}

      <div className="dca-list">
        {rows.map((r) => {
          const days = r.nextDate ? Math.ceil((new Date(r.nextDate) - Date.now()) / 86400000) : null
          const soon = days !== null && days <= remind && r.auto && r.status !== "cancelled"
          return (
            <article key={r.id} className={`dca-card${r.status === "cancelled" ? " dca-card--off" : ""}`}>
              <div className="dca-brand" style={{ background: r.brand.color, color: r.brand.ink }}>{r.brand.name}</div>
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
                {soon && (
                  <p className="dca-remind">
                    Renewal reminder: this renews in {days} day{days === 1 ? "" : "s"}. You can change or cancel it below at any time before then.
                  </p>
                )}
                {r.status !== "cancelled" && (
                  <div className="dca-actions">
                    {p.addressUrl ? <a href={withSub(p.addressUrl, r.id)}>Change address</a> : null}
                    <a href={withSub(p.paymentUrl, r.id)}>Payment method</a>
                    <button onClick={() => startChange(r)} disabled={busy === r.id}>{busy === r.id ? "…" : "Change or renew"}</button>
                    <a className="dca-cancel" href={withSub(p.cancelUrl, r.id)}>Cancel</a>
                  </div>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default DcAccount
