import React, { useEffect, useMemo, useState } from "react"
import { useSubscriptions } from "@limio/sdk"
import { sendOrder } from "@limio/shop/src/shop/helpers/postRequests.ts"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * One job: report a missing or damaged issue for the subscription in ?subId=.
 * - Recent issues are worked out from the title's next issue
 *   (dc_title_next_issue__limio, dc_title_next_issue_number__limio) and
 *   frequency (dc_title_frequency__limio: weekly | monthly).
 * - The remedies on offer come from the subscription's offer,
 *   dc_claim_remedies__limio (["replace", "extend"]), so they can differ per title and
 *   delivery territory (e.g. replacement in the UK, extension abroad).
 * - Submits a data_capture order that the back office (or Advantage) picks up.
 */
const REMEDIES = {
  replace: { label: "Send me a replacement copy", hint: "Posted within 5 working days." },
  extend: { label: "Add an issue to the end of my subscription", hint: "Your subscription runs one issue longer." },
}
const PROBLEMS = [
  { id: "missing", label: "It didn't arrive" },
  { id: "damaged", label: "It arrived damaged" },
]

const offerOf = (sub) => {
  const entries = (sub?.offers || []).filter((e) => e?.data?.record_subtype !== "discount")
  return entries[entries.length - 1]?.data?.offer || null
}
const fmtDay = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })

/**
 * The issues already sent. The catalog date can be any issue, so first move it to the
 * next issue on or after today (as dc-account does), then count back by frequency.
 */
export const recentIssues = (attrs, count, today = new Date()) => {
  let next = attrs.dc_title_next_issue__limio ? new Date(attrs.dc_title_next_issue__limio) : null
  if (!next || isNaN(next)) return []
  const monthly = attrs.dc_title_frequency__limio === "monthly"
  const step = (d, n) => {
    const x = new Date(d)
    if (monthly) x.setMonth(x.getMonth() + n)
    else x.setDate(x.getDate() + 7 * n)
    return x
  }
  let number = Number(attrs.dc_title_next_issue_number__limio) || null
  while (next < today) { next = step(next, 1); if (number) number += 1 }
  while (step(next, -1) >= today) { next = step(next, -1); if (number) number -= 1 }
  const out = []
  for (let i = 1; out.length < count && i <= count + 8; i++) {
    const d = step(next, -i)
    if (d > today) continue
    const id = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    out.push({ id, date: d, number: number ? number - i : null })
  }
  return out
}
const issueName = (issue) => (issue.number ? `issue ${issue.number} (${fmtDay(issue.date)})` : `the ${fmtDay(issue.date)} issue`)

const ClaimForm = ({ subId, p }) => {
  const { subscriptions = [] } = useSubscriptions() || {}
  const sub = (subscriptions || []).find((s) => s?.id === subId)
  const a = offerOf(sub)?.data?.attributes || {}
  // A multi-select in the DC offer template (an array); older offers hold "replace,extend".
  const raw = a.dc_claim_remedies__limio
  const remedies = (Array.isArray(raw) ? raw : String(raw || "").split(",")).map((r) => String(r).trim()).filter((r) => REMEDIES[r])
  const issues = useMemo(() => recentIssues(a, Number(p.issuesShown) || 4), [a.dc_title_next_issue__limio, a.dc_title_next_issue_number__limio, a.dc_title_frequency__limio, p.issuesShown])
  const [issue, setIssue] = useState("")
  const [problem, setProblem] = useState("missing")
  const [remedy, setRemedy] = useState("")
  const [notes, setNotes] = useState("")
  const [state, setState] = useState("idle")
  const chosenRemedy = remedy || remedies[0] || ""
  const chosenIssue = issues.find((i) => i.id === issue) || issues[0]
  const title = a.dc_title_name__limio || a.display_name__limio || "your subscription"

  if (!sub) return <p className="dcic-note">We couldn't find that subscription. <a href={p.returnUrl}>Back to My Account</a></p>
  if (!remedies.length) return <p className="dcic-note">{p.noRemedyText} <a href={p.returnUrl}>Back to My Account</a></p>

  const submit = async (e) => {
    e.preventDefault()
    if (!chosenIssue) return
    setState("busy")
    try {
      await sendOrder({
        order_type: "data_capture",
        forSubscription: { id: sub.id },
        data: {
          type: "issue_claim",
          subscription: sub.name,
          title,
          issueDate: chosenIssue.id,
          issueNumber: chosenIssue.number,
          problem,
          remedy: chosenRemedy,
          notes: notes.trim(),
        },
      })
      setState("done")
    } catch (err) {
      console.error("dc-issue-claim: could not send the claim", err)
      setState("error")
    }
  }

  if (state === "done") {
    const text = (chosenRemedy === "replace" ? p.replaceText : p.extendText).replace("{{issue}}", issueName(chosenIssue))
    return (
      <div className="dcic-done" role="status">
        <h2>Thanks, that's sorted</h2>
        <p>{text}</p>
        <p className="dcic-small">Your reference: {sub.name}-{chosenIssue.id}</p>
        <a href={p.returnUrl}>Back to My Account</a>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="dcic-form">
      <div className="dcic-sub">
        {a.dc_title_image__limio && <img src={a.dc_title_image__limio} alt="" />}
        <div><b>{title}</b><span>{a.display_name__limio} · Subscription {sub.name}</span></div>
      </div>

      <fieldset>
        <legend>Which issue?</legend>
        {issues.length ? issues.map((i, n) => (
          <label key={i.id} className="dcic-opt">
            <input type="radio" name="dcic-issue" value={i.id} checked={(issue || issues[0].id) === i.id} onChange={() => setIssue(i.id)} />
            <span>{i.number ? `Issue ${i.number}` : fmtDay(i.date)}{i.number ? <small>{fmtDay(i.date)}</small> : null}{n === 0 && <small>Latest</small>}</span>
          </label>
        )) : <p className="dcic-note">We couldn't list recent issues for this title.</p>}
      </fieldset>

      <fieldset>
        <legend>What happened?</legend>
        {PROBLEMS.map((x) => (
          <label key={x.id} className="dcic-opt">
            <input type="radio" name="dcic-problem" value={x.id} checked={problem === x.id} onChange={() => setProblem(x.id)} />
            <span>{x.label}</span>
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>How would you like us to put it right?</legend>
        {remedies.map((r) => (
          <label key={r} className="dcic-opt">
            <input type="radio" name="dcic-remedy" value={r} checked={chosenRemedy === r} onChange={() => setRemedy(r)} />
            <span>{REMEDIES[r].label}<small>{REMEDIES[r].hint}</small></span>
          </label>
        ))}
      </fieldset>

      <label className="dcic-notes">
        <span>Anything else we should know? <small>(optional)</small></span>
        <textarea rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>

      {state === "error" && <p className="dcic-err" role="alert">Sorry, we couldn't send that just now. Please try again.</p>}
      <div className="dcic-actions">
        <a href={p.returnUrl}>Back without reporting</a>
        <button type="submit" disabled={state === "busy" || !chosenIssue}>{state === "busy" ? "Sending…" : "Report the problem"}</button>
      </div>
    </form>
  )
}

const DcIssueClaim = () => {
  const p = useStaticProps() || {}
  const { skin = "dct", heading = "Report a missing or damaged issue" } = p
  // undefined until hydration: the page is pre-built without a query string.
  const [subId, setSubId] = useState(undefined)
  useEffect(() => setSubId(new URLSearchParams(window.location.search).get("subId")), [])

  return (
    <section className={`dcic dcic--${skin}`}>
      <h1>{heading}</h1>
      {subId === undefined ? (
        <div role="status" aria-label="Loading"><span className="dcic-skel dcic-skel--h" /><span className="dcic-skel" /><span className="dcic-skel" /></div>
      ) : !subId ? (
        <p className="dcic-note">Choose a subscription from <a href={p.returnUrl || "/dc-account"}>My Account</a> first.</p>
      ) : (
        <ClaimForm subId={subId} p={{ returnUrl: "/dc-account", issuesShown: 4, ...p }} />
      )}
    </section>
  )
}

export default DcIssueClaim
