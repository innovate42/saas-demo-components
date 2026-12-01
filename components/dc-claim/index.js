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

const { useUser } = LimioSDK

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
      setResults(names.map((n) => ({ name: n, ok: false, msg: "We'll add this to your account shortly." , pending: true })))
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
          {!signedIn && <p>{p.signInText}</p>}
          {busy && <p className="dcc-busy"><span className="dcc-spin" aria-hidden="true" /> Linking…</p>}
          {results.map((r) => (
            <p key={r.name} className={r.ok ? "dcc-ok" : r.pending ? "dcc-pending" : "dcc-err"}>
              {r.ok ? "✓" : r.pending ? "…" : "✕"} {r.name} {r.ok ? "" : `: ${r.msg}`}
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
          <input id="dcc-sub" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="e.g. A-S00012345" autoComplete="off" />
          <button className="dcc-btn" type="submit" disabled={busy || !manual.trim()}>Link</button>
        </div>
      </form>
    </div>
  )
}

const COPY = {
  claimHeading: "Adding your new subscriptions to your account",
  claimedText: "Done, your subscriptions are now in your account.",
  manualLabel: "Bought as a guest? Enter the subscription number from your confirmation email",
  signInText: "Sign in with the email you used at checkout and we'll add these subscriptions to your account straight away.",
}

const DcClaim = () => {
  const { skin = "dct" } = useStaticProps() || {}
  return <ClaimMode p={{ ...COPY, skin }} />
}

export default DcClaim
