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

// innerText leaves out the content of a closed section, and textContent joins words together.
const allTextOf = (element) => {
  const words = []
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    if (!walker.currentNode.parentElement.closest("style")) words.push(walker.currentNode.textContent)
  }
  return words.join(" ").replace(/\s+/g, " ").trim()
}

// A shopper sees only the heading of a closed section, so the record keeps the two apart.
const readSummary = (element) => {
  if (!element) return { text: "", lines: [] }
  const section = element.matches("details") ? element : element.querySelector("details")
  if (!section) return { text: textOf(element), lines: [`SHOWN: ${textOf(element)}`] }

  const heading = section.querySelector("summary")
  const body = section.cloneNode(true)
  body.querySelector("summary").remove()
  const details = allTextOf(body)
  return {
    text: `${allTextOf(heading)}. ${details}`,
    lines: [
      `SHOWN: ${allTextOf(heading)}`,
      `IN A SECTION THAT WAS ${section.open ? "OPEN" : "CLOSED"} WHEN THE SHOPPER PAID: ${details}`
    ]
  }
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

  // The summary can be in the order summary, outside the form.
  const summary = readSummary(summarySelector ? document.querySelector(summarySelector) : null)

  // Only the required boxes are terms. This leaves out, for example, "same billing address".
  const agreements = [...form.querySelectorAll('input[type="checkbox"][required]')].filter(
    (input) => !input.closest("[hidden]")
  )

  return {
    RenewalTermsAccepted__c: accepted ? "Yes" : "No",
    RenewalTermsAcceptedAt__c: accepted ? now.toISOString() : "",
    RenewalTermsSummary__c: summary.text.slice(0, MaxZuoraLength),
    RenewalTermsVersion__c: String(termsVersion || "").slice(0, MaxZuoraLength),
    CheckoutBrowser__c: String(userAgent || "").slice(0, MaxZuoraLength),
    [OrderTextField]: [...summary.lines, ...agreements.map(describeCheckbox)].join("\n")
  }
}

export const fillConsentRecord = (form, options) => {
  Object.entries(readConsentRecord(form, options)).forEach(([field, value]) => {
    const input = form.querySelector(`input[type="hidden"][name="customFields.${field}"]`)
    if (input) input.value = value
  })
}
