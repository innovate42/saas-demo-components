// @flow
import React, { useEffect, useRef, useState } from "react"
import { useUser } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

// The answer is kept in sessionStorage under STORE_KEY, and when the customer confirms the
// cancellation (the cancel-subscription-buttons "Yes, cancel" button) it is sent to Salesforce
// Web-to-Case. Salesforce links the Case to the Contact whose email matches.
export const STORE_KEY = "tf-cancel-reason"

const read = () => {
  try { return window.sessionStorage.getItem(STORE_KEY) || "" } catch (e) { return "" }
}

const subIdFromUrl = () => {
  try { return new URLSearchParams(window.location.search).get("subId") || "" } catch (e) { return "" }
}

const TfCancelReason = () => {
  const {
    heading, intro, label, placeholder,
    webToCaseUrl, salesforceOrgId, confirmButtonText, caseSubject, caseOrigin, caseReason
  } = useStaticProps()
  const user = useUser() || {}
  const attrs = user.attributes || {}
  const [text, setText] = useState("")
  const textRef = useRef("")
  const sent = useRef(false)
  const customer = useRef({ email: attrs.email || "", name: [attrs.given_name, attrs.family_name].filter(Boolean).join(" ") })

  useEffect(() => { const v = read(); setText(v); textRef.current = v }, [])

  // The login token may not carry the name (or even the email): fill in from the customer record
  useEffect(() => {
    let cancelled = false
    fetch("/api/mma/customer", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const c = json?.data || {}
        if (cancelled) return
        const name = [c.firstName || c.first_name, c.lastName || c.last_name].filter(Boolean).join(" ")
        customer.current = { email: customer.current.email || c.email || "", name: customer.current.name || name }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  // Send the case when the customer confirms. Capture phase, so it fires before the
  // cancel component's own handler redirects away; keepalive lets it finish after that.
  useEffect(() => {
    if (!webToCaseUrl || !salesforceOrgId) return undefined
    const onClick = (e) => {
      const btn = e.target && e.target.closest && e.target.closest("button")
      if (!btn || sent.current) return
      if (btn.textContent.trim().toLowerCase() !== String(confirmButtonText || "").trim().toLowerCase()) return
      sent.current = true
      const subId = subIdFromUrl()
      const reason = textRef.current.trim()
      const body = new URLSearchParams({
        orgid: salesforceOrgId,
        email: customer.current.email,
        name: customer.current.name || customer.current.email,
        subject: caseSubject,
        description: (reason || "No reason given.") + (subId ? `\n\nLimio subscription: ${subId}` : ""),
        origin: caseOrigin || "Web"
      })
      if (caseReason) body.set("reason", caseReason)
      try {
        fetch(webToCaseUrl, { method: "POST", mode: "no-cors", keepalive: true, body })
      } catch (err) { /* never block the cancellation */ }
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [webToCaseUrl, salesforceOrgId, confirmButtonText, caseSubject, caseOrigin, caseReason])

  const onChange = (e) => {
    const v = e.target.value
    setText(v)
    textRef.current = v
    try { window.sessionStorage.setItem(STORE_KEY, v) } catch (err) { /* storage blocked: keep it in state */ }
  }

  return (
    <section className="tfcr">
      {heading ? <h2 className="tfcr__heading">{heading}</h2> : null}
      {intro ? <p className="tfcr__intro">{intro}</p> : null}
      <label className="tfcr__label" htmlFor="tfcr-reason">{label}</label>
      <textarea id="tfcr-reason" name="cancelReason" className="tfcr__input" rows={6}
        placeholder={placeholder} value={text} onChange={onChange} maxLength={2000} />
      <div className="tfcr__count">{text.length}/2000</div>
    </section>
  )
}

export default TfCancelReason
