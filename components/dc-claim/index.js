import React, { useEffect, useRef, useState } from "react"
import * as LimioSDK from "@limio/sdk"
import { useCompleteCheckoutSession } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * dc-claim — guest checkout → account, for the DC Thomson demo.
 *   mode "cta":   on the order-complete page (anonymous auth). Reads the guest's
 *                 subscription numbers and links to the account page with
 *                 ?claim=A-S…,A-S… so nothing has to be typed.
 *   mode "claim": on the signed-in account page. Calls
 *                 claimSubscriptionOwnership() for each number in ?claim, then
 *                 reloads without the parameter so the subscriptions list shows them.
 * The claim matches on the signed-in email (case-insensitive) and fails with a
 * 404 for every reason, so the error copy stays generic.
 */

const { useSubscriptions, useUser } = LimioSDK

const subNamesOf = (subs) =>
  (Array.isArray(subs) ? subs : [])
    .map((s) => s?.name || s?.reference)
    .filter((n) => typeof n === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(n))

const CtaMode = ({ p }) => {
  const { useCheckoutSelector } = useCompleteCheckoutSession?.() || {}
  const order = useCheckoutSelector?.((s) => s?.order) || {}
  const { subscriptions = [] } = useSubscriptions?.() || {}
  const names = subNamesOf(subscriptions)
  const fromOrder = order?.sub_reference || order?.subscriptionReference
  const all = Array.from(new Set([...(fromOrder ? [fromOrder] : []), ...names]))

  const url = new URL(p.accountUrl || "/dc-account", typeof window !== "undefined" ? window.location.href : "https://x")
  if (all.length) url.searchParams.set("claim", all.join(","))

  return (
    <div className={`dcc dcc--${p.skin}`}>
      <div className="dcc-box">
        <h2>{p.ctaHeading}</h2>
        <p>{p.ctaText}</p>
        {all.length > 0 && <p className="dcc-refs">Your subscription{all.length > 1 ? "s" : ""}: <strong>{all.join(", ")}</strong></p>}
        <a className="dcc-btn" href={url.toString()}>{p.ctaButton}</a>
      </div>
    </div>
  )
}

const ClaimMode = ({ p }) => {
  const user = useUser?.() || {}
  const signedIn = !!(user?.attributes?.email || user?.loginStatus === "logged-in" || user?.loginStatus === "LOGGED_IN")
  const [results, setResults] = useState([])
  const [manual, setManual] = useState("")
  const [busy, setBusy] = useState(false)
  const ran = useRef(false)

  const claim = async (names) => {
    const fn = LimioSDK.claimSubscriptionOwnership
    if (typeof fn !== "function") {
      setResults(names.map((n) => ({ name: n, ok: false, msg: "Claiming isn't available on this release yet." })))
      return false
    }
    setBusy(true)
    const out = []
    for (const n of names) {
      try {
        await fn(n)
        out.push({ name: n, ok: true })
      } catch (e) {
        out.push({ name: n, ok: false, msg: "We couldn't link this one. Check it was bought with the same email, or contact us." })
      }
    }
    setResults(out)
    setBusy(false)
    return out.some((r) => r.ok)
  }

  useEffect(() => {
    if (ran.current || !signedIn || typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const names = (params.get("claim") || "").split(",").map((s) => s.trim()).filter(Boolean)
    if (!names.length) return
    ran.current = true
    claim(names).then((anyOk) => {
      if (anyOk) {
        params.delete("claim")
        const qs = params.toString()
        setTimeout(() => window.location.replace(window.location.pathname + (qs ? `?${qs}` : "")), 1800)
      }
    })
  }, [signedIn])

  const hasClaimParam = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("claim")

  return (
    <div className={`dcc dcc--${p.skin}`}>
      {(hasClaimParam || results.length > 0) && (
        <div className="dcc-box dcc-box--status">
          <h2>{p.claimHeading}</h2>
          {busy && <p>Linking…</p>}
          {results.map((r) => (
            <p key={r.name} className={r.ok ? "dcc-ok" : "dcc-err"}>
              {r.ok ? "✓" : "✕"} {r.name} {r.ok ? "" : `— ${r.msg}`}
            </p>
          ))}
          {results.length > 0 && results.every((r) => r.ok) && <p>{p.claimedText}</p>}
        </div>
      )}
      <form
        className="dcc-manual"
        onSubmit={(e) => {
          e.preventDefault()
          const n = manual.trim()
          if (n) claim([n]).then((ok) => ok && setTimeout(() => window.location.reload(), 1500))
        }}
      >
        <label htmlFor="dcc-sub">{p.manualLabel}</label>
        <div className="dcc-manual__row">
          <input id="dcc-sub" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="A-S00012345" />
          <button className="dcc-btn" type="submit" disabled={busy || !manual.trim()}>Link</button>
        </div>
      </form>
    </div>
  )
}

const DcClaim = () => {
  const p = useStaticProps() || {}
  return p.mode === "claim" ? <ClaimMode p={p} /> : <CtaMode p={p} />
}

export default DcClaim
