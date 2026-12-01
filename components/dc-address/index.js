import React, { useEffect, useMemo, useState } from "react"
import { useSubscriptions } from "@limio/sdk"
import { useLimioUserSubscriptionAddresses } from "@limio/internal-checkout-sdk"
import { sendOrder } from "@limio/shop/src/shop/helpers/postRequests.ts"
import { getAppConfigValue } from "@limio/shop/src/shop/appConfig.ts"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Change the delivery address of the subscription in ?subId=, or of every
 * active subscription on the account. Sends one change_address order
 * ({ subscriptionId, type: "delivery", address }) per subscription.
 * Postcode lookup uses Loqate Capture (Find / Retrieve) with the shop's own
 * Loqate key (shop.loqate_key); without a key the form is plain manual entry.
 */
const FIELDS = [
  ["firstName", "First name"], ["lastName", "Last name"],
  ["address1", "Address line 1"], ["address2", "Address line 2"],
  ["city", "Town/City"], ["postalCode", "Postcode"],
]
const LOQATE = "https://api.addressy.com/Capture/Interactive"

const titleOf = (sub) => {
  const offers = sub?.offers || []
  const o = offers[offers.length - 1]?.data?.offer
  const a = o?.data?.attributes || {}
  return a.dc_title_name__limio ? `${a.dc_title_name__limio} · ${a.display_name__limio || ""}` : a.display_name__limio || sub?.name || "Subscription"
}

const usePostcodeLookup = (country) => {
  const key = (() => { try { return getAppConfigValue(["shop", "loqate_key"]) } catch (e) { return "" } })()
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const find = async (text, container) => {
    if (!key || (!text && !container)) return
    setLoading(true)
    try {
      const q = new URLSearchParams({ Key: key, Text: text || "", Countries: country || "GB", Limit: "20", ...(container ? { Container: container } : {}) })
      const res = await fetch(`${LOQATE}/Find/v1.10/json3.ws?${q}`).then((r) => r.json())
      setResults((res?.Items || []).filter((i) => !i.Error))
    } catch (e) {
      setResults([])
    } finally {
      setLoading(false)
    }
  }
  const retrieve = async (id) => {
    const q = new URLSearchParams({ Key: key, Id: id })
    const res = await fetch(`${LOQATE}/Retrieve/v1.2/json3.ws?${q}`).then((r) => r.json())
    return (res?.Items || [])[0] || null
  }
  return { enabled: !!key, results, loading, find, retrieve, clear: () => setResults([]) }
}

const DcAddress = () => {
  const { skin = "dct", returnUrl = "/dc-account" } = useStaticProps() || {}
  const subId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("subId") : null
  const { addresses = [] } = useLimioUserSubscriptionAddresses?.(subId) || {}
  const { subscriptions = [] } = useSubscriptions() || {}
  const current = (addresses || []).find((a) => (a?.type || a?.data?.type) === "delivery") || addresses?.[0]
  const cur = current?.data || current || {}
  const active = useMemo(() => (subscriptions || []).filter((s) => s?.status === "active"), [subscriptions])

  const [form, setForm] = useState({ country: "GB" })
  const [allSubs, setAllSubs] = useState(false)
  const [state, setState] = useState("idle")
  const [done, setDone] = useState([])
  const [postcode, setPostcode] = useState("")
  const lookup = usePostcodeLookup(form.country)

  useEffect(() => {
    if (cur && Object.keys(cur).length && !form.address1) {
      setForm((f) => ({ ...f, firstName: cur.firstName || "", lastName: cur.lastName || "", address1: cur.address1 || "", address2: cur.address2 || "",
        city: cur.city || "", postalCode: cur.postalCode || cur.postcode || "", country: cur.country || "GB" }))
    }
  }, [cur?.firstName, cur?.address1])
  const countryChanged = cur?.country && form.country && cur.country !== form.country

  const pick = async (item) => {
    if (item.Type !== "Address") { lookup.find("", item.Id); return }
    const a = await lookup.retrieve(item.Id)
    lookup.clear()
    if (a) setForm((f) => ({ ...f, address1: a.Line1 || "", address2: [a.Line2, a.Line3].filter(Boolean).join(", "), city: a.City || "", postalCode: a.PostalCode || "", country: a.CountryIso2 || f.country }))
  }

  const submit = async (e) => {
    e.preventDefault()
    setState("busy")
    const targets = allSubs ? active.map((s) => s.id) : [subId]
    const ok = []
    try {
      for (const id of targets.filter(Boolean)) {
        await sendOrder({ order_type: "change_address", subscriptionId: id, type: "delivery", address: { ...form, attributes: {} } })
        ok.push(id)
      }
      setDone(ok)
      setState("done")
    } catch (err) {
      console.error("dc-address: change_address failed", err)
      setDone(ok)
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
          <p>Thanks, your new address is saved for {done.length > 1 ? `all ${done.length} subscriptions` : "this subscription"}. Your next available issue, usually within 7 to 10 days, will go to the new address. Issues already in the post will arrive at the old one.</p>
          <a href={returnUrl}>Back to My Account</a>
        </div>
      ) : (
        <form onSubmit={submit}>
          {lookup.enabled && (
            <div className="dcad-lookup">
              <label htmlFor="dcad-pc">Find your address</label>
              <div className="dcad-lookup__row">
                <input id="dcad-pc" value={postcode} placeholder="Start typing a postcode or street" autoComplete="off"
                  onChange={(e) => { setPostcode(e.target.value); if (e.target.value.trim().length >= 3) lookup.find(e.target.value.trim()) }} />
                {lookup.loading && <span className="dcad-spin" aria-label="Searching" />}
              </div>
              {lookup.results.length > 0 && (
                <ul className="dcad-results" role="listbox">
                  {lookup.results.map((r) => (
                    <li key={r.Id}><button type="button" onClick={() => pick(r)}>{r.Text} <span>{r.Description}</span></button></li>
                  ))}
                </ul>
              )}
              <p className="dcad-hint">Or fill in the address below.</p>
            </div>
          )}
          <div className="dcad-grid">
            {FIELDS.map(([k, label]) => (
              <label key={k} className={k.startsWith("address") ? "wide" : ""}>
                <span>{label}</span>
                <input value={form[k] || ""} required={k !== "address2"} autoComplete={k === "postalCode" ? "postal-code" : undefined} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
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
          {active.length > 1 && (
            <label className="dcad-all">
              <input type="checkbox" checked={allSubs} onChange={(e) => setAllSubs(e.target.checked)} />
              <span>Use this address for all my subscriptions ({active.length})
                <small>{active.map(titleOf).join(" · ")}</small>
              </span>
            </label>
          )}
          {countryChanged && <p className="dcad-warn">Moving abroad changes your delivery region, and the price may change at your next renewal. We'll confirm by email.</p>}
          {state === "error" && <p className="dcad-err" role="alert">Sorry, we couldn't save {done.length ? "every subscription" : "that"}. Please try again.</p>}
          <div className="dcad-actions">
            <a className="dcad-back" href={returnUrl}>Back without saving</a>
            <button type="submit" disabled={state === "busy"}>{state === "busy" ? "Saving…" : allSubs ? `Save for all ${active.length}` : "Save new address"}</button>
          </div>
        </form>
      )}
    </div>
  )
}

export default DcAddress
