import React, { useEffect, useRef, useState } from "react"
import * as LimioSDK from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * dc-claim — on the signed-in account page. Claims every subscription number in
 * ?claim=A-S…,A-S… with claimSubscriptionOwnership(), then reloads without the
 * parameter. Also offers a box to link a number by hand. The claim matches on the
 * signed-in email and fails with a 404 for every reason, so errors stay generic.
 */

const { useUser, useSubscriptions } = LimioSDK

const ClaimMode = ({ p }) => {
  const user = useUser?.() || {}
  const { subscriptions = [] } = useSubscriptions?.() || {}
  // A claim on a subscription this account already owns also 404s (e.g. the
  // claim link opened a second time): report that as linked, not as a failure.
  const owned = (n) => (subscriptions || []).some((s) => s?.name === n || s?.reference === n)
  const signedIn = !!(user?.attributes?.email || user?.loginStatus === "logged-in" || user?.loginStatus === "LOGGED_IN")
  const [results, setResults] = useState([])
  const [manual, setManual] = useState("")
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [hasClaimParam, setHasClaimParam] = useState(false)
  const ran = useRef(false)

  // Read the URL after hydration: the page is pre-built without a query string.
  useEffect(() => {
    setHasClaimParam(!!new URLSearchParams(window.location.search).get("claim"))
  }, [])

  const claim = async (names) => {
    const fn = LimioSDK.claimSubscriptionOwnership
    if (typeof fn !== "function") {
      console.error("dc-claim: claimSubscriptionOwnership is not available in this SDK version")
      setResults(names.map((n) => ({ name: n, ok: false, msg: p.errorText })))
      return false
    }
    setBusy(true)
    const out = []
    for (const n of names) {
      try {
        await fn(n)
        out.push({ name: n, ok: true })
      } catch (e) {
        if (owned(n)) out.push({ name: n, ok: true, already: true })
        else out.push({ name: n, ok: false, msg: p.errorText })
      }
    }
    setResults(out)
    setBusy(false)
    return out.some((r) => r.ok)
  }

  useEffect(() => {
    if (ran.current || !signedIn) return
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

  return (
    <div className={`dcc dcc--${p.skin}`}>
      {(hasClaimParam || results.length > 0) && (
        <div className="dcc-box dcc-box--status" aria-live="polite">
          <h2>{p.claimHeading}</h2>
          {!signedIn && <p>{p.signInText}</p>}
          {busy && <p className="dcc-busy" role="status"><span className="dcc-spin" aria-hidden="true" /> Linking…</p>}
          {results.map((r) => (
            <p key={r.name} className={r.ok ? "dcc-ok" : "dcc-err"}>
              <span aria-hidden="true">{r.ok ? "✓" : "✕"} </span>
              {r.name}{r.already ? " is already in your account" : r.ok ? " added" : `: ${r.msg}`}
            </p>
          ))}
          {results.length > 0 && results.every((r) => r.ok) && <p>{p.claimedText}</p>}
        </div>
      )}
      {!open && !(hasClaimParam || results.length > 0) ? (
        <p className="dcc-prompt">
          {p.manualLabel.split("?")[0]}?{" "}
          <button type="button" className="dcc-link" onClick={() => setOpen(true)} aria-expanded="false" aria-controls="dcc-form">
            Link a subscription
          </button>
        </p>
      ) : (
      <form
        id="dcc-form"
        className="dcc-manual"
        onSubmit={(e) => {
          e.preventDefault()
          const n = manual.trim()
          if (n) claim([n]).then((ok) => ok && setTimeout(() => window.location.reload(), 1500))
        }}
      >
        <label htmlFor="dcc-sub">{p.manualLabel}</label>
        <div className="dcc-manual__row">
          <input id="dcc-sub" autoFocus={open} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="e.g. A-S00012345" autoComplete="off" />
          <button className="dcc-btn" type="submit" disabled={busy || !manual.trim()}>Link</button>
        </div>
      </form>
      )}
    </div>
  )
}

const DcClaim = () => {
  const p = useStaticProps() || {}
  return <ClaimMode p={{ skin: "dct", ...p }} />
}

export default DcClaim
