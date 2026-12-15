import * as React from "react"
import { useComponentProps, getPropsFromPackageJson, useLimioContext } from "@limio/sdk"
import packageData from "./package.json"
import { fillConsentRecord, OrderTextField, ZuoraFields } from "./record"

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

  React.useEffect(() => {
    // The capture phase runs before the checkout form reads its inputs.
    const onSubmit = (event) => {
      const form = ref.current?.closest("form")
      if (!form || event.target !== form) return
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
    </div>
  )
}

export default TfConsentRecord
