import React, { useEffect, useState } from "react"
import { useLimioUserSubscriptionAddresses } from "@limio/internal-checkout-sdk"
import { sendOrder } from "@limio/shop/src/shop/helpers/postRequests.ts"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Change the delivery address of the subscription in ?subId=. Sends a
 * change_address order ({ subscriptionId, type: "delivery", address }), which the
 * billing plugin applies to the subscription's delivery contact.
 */
const FIELDS = [
  ["firstName", "First name"], ["lastName", "Last name"],
  ["address1", "Address line 1"], ["address2", "Address line 2"],
  ["city", "Town/City"], ["postalCode", "Postcode"],
]

const DcAddress = () => {
  const { skin = "dct", returnUrl = "/dc-account" } = useStaticProps() || {}
  const subId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("subId") : null
  const { addresses = [] } = useLimioUserSubscriptionAddresses?.(subId) || {}
  const current = (addresses || []).find((a) => (a?.type || a?.data?.type) === "delivery") || addresses?.[0]
  const cur = current?.data || current || {}

  const [form, setForm] = useState({ country: "GB" })
  const [state, setState] = useState("idle")
  useEffect(() => {
    if (cur && Object.keys(cur).length && !form.address1) {
      setForm((f) => ({ ...f, firstName: cur.firstName || "", lastName: cur.lastName || "", address1: cur.address1 || "", address2: cur.address2 || "", city: cur.city || "", postalCode: cur.postalCode || cur.postcode || "", country: cur.country || "GB" }))
    }
  }, [cur?.firstName, cur?.address1])
  const countryChanged = cur?.country && form.country && cur.country !== form.country

  const submit = async (e) => {
    e.preventDefault()
    setState("busy")
    try {
      await sendOrder({ order_type: "change_address", subscriptionId: subId, type: "delivery", address: { ...form, attributes: {} } })
      setState("done")
    } catch (err) {
      console.error("dc-address: change_address failed", err)
      setState("error")
    }
  }

  if (!subId) return <div className={`dcad dcad--${skin}`}><p>Choose a subscription from <a href={returnUrl}>My Account</a> first.</p></div>

  return (
    <div className={`dcad dcad--${skin}`}>
      <h1>Change delivery address</h1>
      {cur?.address1 && (
        <p className="dcad-current">Currently delivered to: <strong>{[cur.address1, cur.address2, cur.city, cur.postalCode].filter(Boolean).join(", ")}</strong></p>
      )}
      {state === "done" ? (
        <div className="dcad-done">
          <p>Thanks, your new address is saved. Your next available issue, usually within 7 to 10 days, will go to the new address. Issues already in the post will arrive at the old one.</p>
          <a href={returnUrl}>Back to My Account</a>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="dcad-grid">
            {FIELDS.map(([k, label]) => (
              <label key={k} className={k.startsWith("address") ? "wide" : ""}>
                <span>{label}</span>
                <input value={form[k] || ""} required={k !== "address2"} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              </label>
            ))}
            <label>
              <span>Country</span>
              <select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
                <option value="GB">United Kingdom</option><option value="IE">Ireland</option><option value="FR">France</option>
                <option value="DE">Germany</option><option value="US">United States</option><option value="CA">Canada</option><option value="AU">Australia</option>
              </select>
            </label>
          </div>
          {countryChanged && <p className="dcad-warn">Moving abroad changes your delivery region, and the price may change at your next renewal. We'll confirm by email.</p>}
          {state === "error" && <p className="dcad-err" role="alert">Sorry, we couldn't save that. Please try again.</p>}
          <div className="dcad-actions">
            <a className="dcad-back" href={returnUrl}>Back without saving</a>
            <button type="submit" disabled={state === "busy"}>{state === "busy" ? "Saving…" : "Save new address"}</button>
          </div>
        </form>
      )}
    </div>
  )
}

export default DcAddress
