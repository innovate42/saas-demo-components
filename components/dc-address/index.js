import React, { useEffect, useMemo, useRef, useState } from "react"
import { useSubscriptions } from "@limio/sdk"
import { useLimioUserSubscriptionAddresses } from "@limio/internal-checkout-sdk"
import { sendOrder } from "@limio/shop/src/shop/helpers/postRequests.ts"
import { getAppConfigValue } from "@limio/shop/src/shop/appConfig.ts"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Change the delivery or billing address of the subscription in ?subId=. A new
 * delivery address can also go on every active subscription on the account.
 * Sends one change_address order ({ forSubscription: { id }, type, address })
 * per subscription; type is "delivery" or "billing".
 * Postcode lookup uses Loqate Capture (Find / Retrieve) with the shop's own
 * Loqate key (shop.loqate_key); without a key the form is plain manual entry.
 * The country list is the countries the subscription's offer delivers to
 * (allowed_countries__limio).
 */
const FIELDS = [
  ["firstName", "First name"], ["lastName", "Last name"],
  ["address1", "Address line 1"], ["address2", "Address line 2"],
  ["city", "Town/City"], ["postalCode", "Postcode"],
]
// api.pcapredict.com, not api.addressy.com: the shop's CSP (connect-src) only allows *.pcapredict.com.
const LOQATE = "https://api.pcapredict.com/Capture/Interactive"
const FALLBACK_COUNTRIES = ["GB"]
let regionNames = null
const countryName = (cc) => {
  try {
    regionNames = regionNames || new Intl.DisplayNames(["en-GB"], { type: "region" })
    return regionNames.of(cc) || cc
  } catch (e) {
    return cc
  }
}
const offerOf = (sub) => {
  const offers = sub?.offers || []
  return offers[offers.length - 1]?.data?.offer || null
}

const titleOf = (sub) => {
  const a = offerOf(sub)?.data?.attributes || {}
  return a.dc_title_name__limio ? `${a.dc_title_name__limio} · ${a.display_name__limio || ""}` : a.display_name__limio || sub?.name || "Subscription"
}

const usePostcodeLookup = (country) => {
  const key = (() => { try { return getAppConfigValue(["shop", "loqate_key"]) } catch (e) { return "" } })()
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const latest = useRef(0)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  // Only the newest request may update the list, so a slow reply never overwrites a newer one.
  const run = async (text, container) => {
    const id = ++latest.current
    setLoading(true)
    try {
      const q = new URLSearchParams({ Key: key, Text: text || "", Countries: country || "GB", Limit: "20", ...(container ? { Container: container } : {}) })
      const res = await fetch(`${LOQATE}/Find/v1.10/json3.ws?${q}`).then((r) => r.json())
      if (id === latest.current) setResults((res?.Items || []).filter((i) => !i.Error))
    } catch (e) {
      if (id === latest.current) setResults([])
    } finally {
      if (id === latest.current) setLoading(false)
    }
  }
  /** Typing waits 250 ms before searching; opening a group of addresses searches at once. */
  const find = (text, container) => {
    if (!key || (!text && !container)) return
    clearTimeout(timer.current)
    if (container) run(text, container)
    else timer.current = setTimeout(() => run(text), 250)
  }
  const retrieve = async (id) => {
    const q = new URLSearchParams({ Key: key, Id: id })
    const res = await fetch(`${LOQATE}/Retrieve/v1.2/json3.ws?${q}`).then((r) => r.json())
    return (res?.Items || [])[0] || null
  }
  return { enabled: !!key, results, loading, find, retrieve, clear: () => setResults([]) }
}

const AddressForm = ({ subId, skin, returnUrl }) => {
  const { addresses = [] } = useLimioUserSubscriptionAddresses?.(subId) || {}
  const { subscriptions = [] } = useSubscriptions() || {}
  const [kind, setKind] = useState("delivery")
  const typeOf = (a) => a?.type || a?.data?.type
  const current = (addresses || []).find((a) => typeOf(a) === kind) || (kind === "delivery" ? addresses?.[0] : null)
  const cur = current?.data || current || {}
  const active = useMemo(() => (subscriptions || []).filter((s) => s?.status === "active"), [subscriptions])
  const thisSub = (subscriptions || []).find((s) => s?.id === subId)
  const countries = offerOf(thisSub)?.data?.attributes?.allowed_countries__limio || FALLBACK_COUNTRIES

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
  }, [kind, cur?.firstName, cur?.address1])
  const countryChanged = kind === "delivery" && cur?.country && form.country && cur.country !== form.country
  const chooseKind = (k) => {
    setKind(k)
    setAllSubs(false)
    setForm({ country: form.country || "GB" })
  }

  const pick = async (item) => {
    if (item.Type !== "Address") { lookup.find("", item.Id); return }
    const a = await lookup.retrieve(item.Id)
    lookup.clear()
    if (a) setForm((f) => ({ ...f, address1: a.Line1 || "", address2: [a.Line2, a.Line3].filter(Boolean).join(", "), city: a.City || "", postalCode: a.PostalCode || "", country: a.CountryIso2 || f.country }))
  }

  const submit = async (e) => {
    e.preventDefault()
    setState("busy")
    const targets = allSubs && kind === "delivery" ? active.map((s) => s.id) : [subId]
    const ok = []
    try {
      for (const id of targets.filter(Boolean)) {
        await sendOrder({ order_type: "change_address", forSubscription: { id }, type: kind, address: { ...form, attributes: {} } })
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

  return (
    <div className={`dcad dcad--${skin}`}>
      <h1>Change your address</h1>
      {state !== "done" && (
        <div className="dcad-kind" role="radiogroup" aria-label="Which address?">
          {[["delivery", "Delivery address"], ["billing", "Billing address"]].map(([k, label]) => (
            <label key={k} className={kind === k ? "on" : ""}>
              <input type="radio" name="dcad-kind" value={k} checked={kind === k} onChange={() => chooseKind(k)} />
              {label}
            </label>
          ))}
        </div>
      )}
      {cur?.address1 && state !== "done" && (
        <p className="dcad-current">{kind === "delivery" ? "Currently delivered to" : "Current billing address"}: <strong>{[cur.address1, cur.address2, cur.city, cur.postalCode].filter(Boolean).join(", ")}</strong></p>
      )}
      {state === "done" ? (
        <div className="dcad-done">
          {/* What was just sent: the saved address takes a few seconds to come back from the billing system. */}
          <p className="dcad-current">{kind === "delivery" ? "New delivery address" : "New billing address"}: <strong>{[form.address1, form.address2, form.city, form.postalCode].filter(Boolean).join(", ")}</strong></p>
          {kind === "billing" ? (
            <p>Thanks, your billing address is updated. Your next bill and receipt will show it.</p>
          ) : (
            <p>Thanks, your new address is saved for {done.length > 1 ? `all ${done.length} subscriptions` : "this subscription"}. Your next available issue, usually within 7 to 10 days, will go to the new address. Issues already in the post will arrive at the old one.</p>
          )}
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
                {lookup.loading && <span className="dcad-spin" role="img" aria-label="Searching" />}
              </div>
              <p className="dcad-sr" aria-live="polite">{lookup.results.length ? `${lookup.results.length} addresses found` : ""}</p>
              {lookup.results.length > 0 && (
                <ul className="dcad-results" aria-label="Matching addresses">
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
              <select autoComplete="country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
                {[...new Set([...countries, form.country].filter(Boolean))].map((cc) => <option key={cc} value={cc}>{countryName(cc)}</option>)}
              </select>
            </label>
          </div>
          {kind === "delivery" && active.length > 1 && (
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

const DcAddress = () => {
  const { skin = "dct", returnUrl = "/dc-account" } = useStaticProps() || {}
  // undefined until hydration: the page is pre-built without a query string.
  const [subId, setSubId] = useState(undefined)
  useEffect(() => setSubId(new URLSearchParams(window.location.search).get("subId")), [])

  if (subId === undefined) {
    return (
      <div className={`dcad dcad--${skin}`} role="status" aria-label="Loading">
        <span className="dcad-skel dcad-skel--h" /><span className="dcad-skel" /><span className="dcad-skel" /><span className="dcad-skel dcad-skel--short" />
      </div>
    )
  }
  if (!subId) return <div className={`dcad dcad--${skin}`}><p>Choose a subscription from <a href={returnUrl}>My Account</a> first.</p></div>
  return <AddressForm subId={subId} skin={skin} returnUrl={returnUrl} />
}

export default DcAddress
