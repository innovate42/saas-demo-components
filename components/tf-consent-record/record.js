// Zuora text fields hold up to 255 characters. The full text stays on the Limio order.
const MaxZuoraLength = 255

export const ZuoraFields = [
  "RenewalTermsAccepted__c",
  "RenewalTermsAcceptedAt__c",
  "RenewalTermsSummary__c",
  "RenewalTermsVersion__c",
  "CheckoutBrowser__c"
]

// Limio does not send a key without __c to Zuora.
export const OrderTextField = "acceptedTermsText"

const textOf = (element) => {
  // innerText leaves out text that CSS hides. jsdom does not have it.
  let text = element.innerText
  if (text === undefined) {
    const copy = element.cloneNode(true)
    copy.querySelectorAll("style").forEach((style) => style.remove())
    text = copy.textContent
  }
  return text.replace(/\s+/g, " ").trim()
}

const describeCheckbox = (input) => {
  const labels = [...(input.labels || [])]
  const text = labels.map(textOf).join(" ").trim()
  const links = labels.flatMap((label) => [...label.querySelectorAll("a[href]")].map((link) => link.href))
  return `${input.checked ? "TICKED" : "NOT TICKED"}: ${text}${links.length ? ` [${links.join(", ")}]` : ""}`
}

export const readConsentRecord = (form, { consentField, summarySelector, termsVersion, userAgent, now }) => {
  const consentBox = form.querySelector(`input[type="checkbox"][name="${consentField}"]`)
  const accepted = Boolean(consentBox?.checked)

  const summaryElement = summarySelector ? form.querySelector(summarySelector) : null
  const summary = summaryElement ? textOf(summaryElement) : ""

  // Only the required boxes are terms. This leaves out, for example, "same billing address".
  const agreements = [...form.querySelectorAll('input[type="checkbox"][required]')].filter(
    (input) => !input.closest("[hidden]")
  )

  return {
    RenewalTermsAccepted__c: accepted ? "Yes" : "No",
    RenewalTermsAcceptedAt__c: accepted ? now.toISOString() : "",
    RenewalTermsSummary__c: summary.slice(0, MaxZuoraLength),
    RenewalTermsVersion__c: String(termsVersion || "").slice(0, MaxZuoraLength),
    CheckoutBrowser__c: String(userAgent || "").slice(0, MaxZuoraLength),
    [OrderTextField]: [...(summary ? [`SHOWN: ${summary}`] : []), ...agreements.map(describeCheckbox)].join("\n")
  }
}

export const fillConsentRecord = (form, options) => {
  Object.entries(readConsentRecord(form, options)).forEach(([field, value]) => {
    const input = form.querySelector(`input[type="hidden"][name="customFields.${field}"]`)
    if (input) input.value = value
  })
}
