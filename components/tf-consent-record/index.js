import * as React from "react"
import { useComponentProps, getPropsFromPackageJson, useLimioContext } from "@limio/sdk"
import packageData from "./package.json"
import { fillConsentRecord, OrderTextField, ZuoraFields } from "./record"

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
      {[...ZuoraFields, OrderTextField].map((field) => (
        <input key={field} type="hidden" name={`customFields.${field}`} defaultValue="" />
      ))}
    </div>
  )
}

export default TfConsentRecord
