// @flow
import React, { useEffect, useRef, useState } from "react"
import { useUser } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

// Tom Ferry cancel request. Nothing is cancelled in Limio: submitting creates a Salesforce Case
// through Web-to-Case (the reason is the Case Description) and a support rep cancels from there.
// Salesforce links the Case to the Contact whose email matches.
export const STORE_KEY = "tf-cancel-reason"

const read = () => {
  try { return window.sessionStorage.getItem(STORE_KEY) || "" } catch (e) { return "" }
}
const save = (v) => {
  try { window.sessionStorage.setItem(STORE_KEY, v) } catch (e) { /* storage blocked */ }
}
const subIdFromUrl = () => {
  try { return new URLSearchParams(window.location.search).get("subId") || "" } catch (e) { return "" }
}

// The login token may not carry the email or name: the customer record has both
const loadCustomer = () =>
  fetch("/api/mma/customer", { credentials: "include" })
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      const c = json?.data || {}
      return {
        email: c.email || c.data?.email || "",
        name: [c.firstName || c.first_name, c.lastName || c.last_name].filter(Boolean).join(" ")
      }
    })
    .catch(() => ({ email: "", name: "" }))

const TfCancelReason = () => {
  const {
    heading, intro, label, placeholder, submitLabel, keepLabel, keepUrl,
    successHeading, successMessage, backLabel, backUrl,
    webToCaseUrl, salesforceOrgId, caseSubject, caseOrigin, caseReason
  } = useStaticProps()
  const user = useUser() || {}
  const attrs = user.attributes || {}
  const [text, setText] = useState("")
  const [state, setState] = useState("idle") // idle | sending | sent | error
  const customer = useRef(null)

  useEffect(() => {
    setText(read())
    loadCustomer().then((c) => { customer.current = c })
  }, [])

  const onChange = (e) => {
    setText(e.target.value)
    save(e.target.value)
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (state === "sending" || !text.trim()) return
    setState("sending")
    const c = customer.current || (await loadCustomer())
    const email = attrs.email || c.email
    const name = [attrs.given_name, attrs.family_name].filter(Boolean).join(" ") || c.name || email
    const subId = subIdFromUrl()
    const body = new URLSearchParams({
      orgid: salesforceOrgId,
      email,
      name,
      subject: caseSubject,
      description: text.trim() + (subId ? `\n\nLimio subscription: ${subId}` : ""),
      origin: caseOrigin || "Web"
    })
    if (caseReason) body.set("reason", caseReason)
    try {
      // Web-to-Case sends no CORS headers, so the response is opaque: reaching it is success
      await fetch(webToCaseUrl, { method: "POST", mode: "no-cors", keepalive: true, body })
      // Remembered in this browser so the account page (tf-portal-home) can show "request submitted"
      try { localStorage.setItem("tf-cancel-request", JSON.stringify({ subId, at: new Date().toISOString() })) } catch (e2) {}
      save("")
      setState("sent")
    } catch (err) {
      setState("error")
    }
  }

  if (state === "sent") {
    return (
      <section className="tfcr tfcr--sent" aria-live="polite">
        <div className="tfcr__tick" aria-hidden="true">✓</div>
        <h2 className="tfcr__heading">{successHeading}</h2>
        <p className="tfcr__intro">{successMessage}</p>
        {backUrl ? <a className="tfcr__btn tfcr__btn--primary" href={backUrl}>{backLabel}</a> : null}
      </section>
    )
  }

  return (
    <form className="tfcr" onSubmit={onSubmit} noValidate>
      {heading ? <h2 className="tfcr__heading">{heading}</h2> : null}
      {intro ? <p className="tfcr__intro">{intro}</p> : null}
      <label className="tfcr__label" htmlFor="tfcr-reason">{label}</label>
      <textarea id="tfcr-reason" name="cancelReason" className="tfcr__input" rows={6}
        placeholder={placeholder} value={text} onChange={onChange} maxLength={2000} />
      <div className="tfcr__count">{text.length}/2000</div>
      {state === "error" ? <p className="tfcr__error" role="alert">Something went wrong sending your request. Please try again.</p> : null}
      <div className="tfcr__actions">
        <button type="submit" className="tfcr__btn tfcr__btn--primary" disabled={!text.trim() || state === "sending"}>
          {state === "sending" ? "Sending…" : submitLabel}
        </button>
        {keepUrl ? <a className="tfcr__btn tfcr__btn--secondary" href={keepUrl}>{keepLabel}</a> : null}
      </div>
    </form>
  )
}

export default TfCancelReason
