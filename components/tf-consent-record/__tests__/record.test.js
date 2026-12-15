import { fillConsentRecord, readConsentRecord } from "../record"

const now = new Date("2026-12-15T10:00:00.000Z")
const options = {
  consentField: "customerDetails.renewalConsent",
  summarySelector: '[data-testid="tf-charge-summary"]',
  termsVersion: "2026-12",
  userAgent: "Mozilla/5.0 Chrome",
  now
}

const renderCheckout = () => {
  document.body.innerHTML = `
    <form name="checkout-form">
      <div data-testid="tf-charge-summary">
        <style>.x { color: red }</style>
        <p>Core</p> <dl><dt>Due today</dt> <dd>$2,128.00</dd> <dt>Then</dt> <dd>$2,128.00 every 3 months</dd></dl>
      </div>
      <input type="checkbox" id="r" name="customerDetails.renewalConsent" value="on" required />
      <label for="r"><p>I agree that my subscription renews automatically.</p></label>
      <input type="checkbox" id="t" name="customerDetails.tcs" value="on" required />
      <label for="t">I agree to the <a href="https://example.com/terms/">Terms</a></label>
      <label><input type="checkbox" name="setBillingTheSameAsDelivery" /> Same address</label>
      <div hidden><label><input type="checkbox" name="other" /> Hidden box</label></div>
      <input type="hidden" name="customFields.RenewalTermsAccepted__c" />
      <input type="hidden" name="customFields.acceptedTermsText" />
    </form>`
  return document.querySelector("form")
}

describe("readConsentRecord", () => {
  it("records what the shopper saw and ticked", () => {
    const form = renderCheckout()
    form.querySelector("#r").checked = true
    form.querySelector("#t").checked = true

    expect(readConsentRecord(form, options)).toEqual({
      RenewalTermsAccepted__c: "Yes",
      RenewalTermsAcceptedAt__c: "2026-12-15T10:00:00.000Z",
      RenewalTermsSummary__c: "Core Due today $2,128.00 Then $2,128.00 every 3 months",
      RenewalTermsVersion__c: "2026-12",
      CheckoutBrowser__c: "Mozilla/5.0 Chrome",
      acceptedTermsText: [
        "SHOWN: Core Due today $2,128.00 Then $2,128.00 every 3 months",
        "TICKED: I agree that my subscription renews automatically.",
        "TICKED: I agree to the Terms [https://example.com/terms/]"
      ].join("\n")
    })
  })

  it("does not claim consent when the box is not ticked or is missing", () => {
    const form = renderCheckout()
    const record = readConsentRecord(form, options)
    expect(record.RenewalTermsAccepted__c).toBe("No")
    expect(record.RenewalTermsAcceptedAt__c).toBe("")
    expect(record.acceptedTermsText).toContain("NOT TICKED: I agree that my subscription")

    form.querySelector("#r").remove()
    expect(readConsentRecord(form, options).RenewalTermsAccepted__c).toBe("No")
  })

  it("keeps the values sent to Zuora inside 255 characters", () => {
    const form = renderCheckout()
    form.querySelector("dd").textContent = "a".repeat(400)
    const record = readConsentRecord(form, { ...options, userAgent: "b".repeat(400) })
    expect(record.RenewalTermsSummary__c).toHaveLength(255)
    expect(record.CheckoutBrowser__c).toHaveLength(255)
    expect(record.acceptedTermsText.length).toBeGreaterThan(400)
  })

  it("works when the page has no price summary", () => {
    const form = renderCheckout()
    form.querySelector('[data-testid="tf-charge-summary"]').remove()
    const record = readConsentRecord(form, options)
    expect(record.RenewalTermsSummary__c).toBe("")
    expect(record.acceptedTermsText).not.toContain("SHOWN")
  })
})

describe("fillConsentRecord", () => {
  it("puts the record into the hidden inputs that the order reads", () => {
    const form = renderCheckout()
    form.querySelector("#r").checked = true
    fillConsentRecord(form, options)
    const data = new FormData(form)
    expect(data.get("customFields.RenewalTermsAccepted__c")).toBe("Yes")
    expect(data.get("customFields.acceptedTermsText")).toContain("TICKED: I agree that my subscription")
  })
})
