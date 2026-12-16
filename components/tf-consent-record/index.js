import * as React from "react"
import { useComponentProps, getPropsFromPackageJson, useLimioContext } from "@limio/sdk"
import packageData from "./package.json"
import { fillConsentRecord, OrderTextField, ZuoraFields } from "./record"

// Sales rep attribution: a rep link (?rep=Paul%20Ferry, or utm_medium=rep&utm_content=Paul%20Ferry)
// is remembered on this device for 12 hours and passed to the checkout, which records it on the order.
const RepKey = "tf-sales-rep"
const repFromUrl = () => {
  if (typeof window === "undefined") return ""
  const q = new URLSearchParams(window.location.search)
  if (q.get("rep")) return q.get("rep").trim()
  if ((q.get("utm_medium") || "").toLowerCase() === "rep") return (q.get("utm_content") || "").trim()
  return ""
}
const salesRep = () => {
  try {
    const fromUrl = repFromUrl()
    if (fromUrl) {
      window.localStorage.setItem(RepKey, JSON.stringify({ name: fromUrl, at: Date.now() }))
      return fromUrl
    }
    const saved = JSON.parse(window.localStorage.getItem(RepKey) || "null")
    if (saved && saved.name && Date.now() - saved.at < 12 * 36e5) return saved.name
  } catch (e) {}
  return ""
}

// The page style covers only the terms checkbox. The subcomponent build drops CSS imports.
const styleOf = (consentField) => {
  const field = `body .lmo form [id="${consentField}-field"]`
  return `
${field} fieldset { padding: 0 !important; margin: 0 !important; }
${field} legend { padding: 0 !important; margin: 0 0 4px !important; width: 100%; font-size: 17px !important; font-weight: 600 !important; color: #000 !important; }
${field} > fieldset > div { flex-wrap: nowrap !important; align-items: flex-start !important; gap: 12px !important; padding-top: 8px !important; }
${field} input[type="checkbox"] { flex: 0 0 20px; width: 20px; height: 20px; margin-top: 2px !important; accent-color: #1773b0; border-radius: 4px; }
${field} label p { color: #333 !important; font-size: 15px !important; margin: 0 !important; }
`
}

function TfConsentRecord(reactProps) {
  const defaults = getPropsFromPackageJson(packageData)
  const hookProps = useComponentProps(defaults)
  const { consentField, summarySelector, termsVersion } = { ...defaults, ...hookProps, ...reactProps }
  const { isInPageBuilder } = useLimioContext() || {}
  const ref = React.useRef(null)

  // Remember a rep link as soon as the checkout opens, before the basket rewrites the URL.
  React.useEffect(() => { salesRep() }, [])

  React.useEffect(() => {
    // The capture phase runs before the checkout form reads its inputs.
    const onSubmit = (event) => {
      const form = ref.current?.closest("form")
      if (!form || event.target !== form) return
      try {
        const repInput = form.querySelector('input[name="customFields.salesRep"]')
        if (repInput) repInput.value = salesRep()
      } catch (error) {}
      try {
        fillConsentRecord(form, {
          consentField,
          summarySelector,
          termsVersion,
          userAgent: window.navigator.userAgent,
          now: new Date()
        })
      } catch (error) {
        // The record must never stop an order.
        console.error("tf-consent-record: the accepted terms were not recorded", error)
      }
    }
    document.addEventListener("submit", onSubmit, true)
    return () => document.removeEventListener("submit", onSubmit, true)
  }, [consentField, summarySelector, termsVersion])

  return (
    <div ref={ref} hidden={!isInPageBuilder} data-testid="tf-consent-record">
      {isInPageBuilder && <p>Records the accepted terms on the order. Shoppers do not see this block.</p>}
      <style dangerouslySetInnerHTML={{ __html: styleOf(consentField) }} />
      {[...ZuoraFields, OrderTextField].map((field) => (
        <input key={field} type="hidden" name={`customFields.${field}`} defaultValue="" />
      ))}
      <input type="hidden" name="customFields.salesRep" defaultValue="" />
    </div>
  )
}

export default TfConsentRecord
