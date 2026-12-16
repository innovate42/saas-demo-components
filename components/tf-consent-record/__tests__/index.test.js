import * as React from "react"
import { createRoot } from "react-dom/client"
import TfConsentRecord from "../index"

jest.mock(
  "@limio/sdk",
  () => ({
    useComponentProps: (props) => props,
    getPropsFromPackageJson: (data) => Object.fromEntries(data.limioProps.map((prop) => [prop.id, prop.default])),
    useLimioContext: () => ({ isInPageBuilder: false })
  }),
  { virtual: true }
)

global.IS_REACT_ACT_ENVIRONMENT = true

describe("TfConsentRecord", () => {
  it("fills the record before the checkout form reads its values", () => {
    const submitted = jest.fn()
    const container = document.createElement("div")
    document.body.append(container)

    // The Limio checkout form also reads FormData in its submit handler.
    const onSubmit = (event) => {
      event.preventDefault()
      submitted(Object.fromEntries(new FormData(event.currentTarget)))
    }
    React.act(() => {
      createRoot(container).render(
        <form name="checkout-form" onSubmit={onSubmit}>
          <label>
            <input type="checkbox" name="customerDetails.renewalConsent" required /> I agree to the renewal
          </label>
          <TfConsentRecord />
        </form>
      )
    })

    React.act(() => container.querySelector("input[type=checkbox]").click())
    React.act(() => {
      container.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    })

    expect(submitted).toHaveBeenCalledWith(
      expect.objectContaining({
        "customFields.RenewalTermsAccepted__c": "Yes",
        "customFields.RenewalTermsAcceptedAt__c": expect.stringMatching(/^\d{4}-/),
        "customFields.RenewalTermsVersion__c": "1",
        "customFields.acceptedTermsText": "TICKED: I agree to the renewal"
      })
    )
    expect(container.querySelector('[data-testid="tf-consent-record"]').hidden).toBe(true)
  })
})

describe("sales rep", () => {
  beforeEach(() => window.localStorage.clear())

  const submitAt = (url) => {
    window.history.pushState({}, "", url)
    const submitted = jest.fn()
    const container = document.createElement("div")
    document.body.append(container)
    const onSubmit = (event) => {
      event.preventDefault()
      submitted(Object.fromEntries(new FormData(event.currentTarget)))
    }
    React.act(() => {
      createRoot(container).render(
        <form name="checkout-form" onSubmit={onSubmit}>
          <TfConsentRecord />
        </form>
      )
    })
    React.act(() => {
      container.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    })
    return submitted.mock.calls[0][0]["customFields.salesRep"]
  }

  it("records the rep from a rep link on the checkout", () => {
    expect(submitAt("/tomferry-checkout/?purchase=x&rep=Paul%20Ferry")).toBe("Paul Ferry")
  })

  it("records a UTM rep link", () => {
    expect(submitAt("/tomferry-checkout/?utm_medium=rep&utm_content=Paul%20Ferry")).toBe("Paul Ferry")
  })

  it("uses the rep remembered from the event page when the URL has none", () => {
    window.localStorage.setItem("tf-sales-rep", JSON.stringify({ name: "Paul Ferry", at: Date.now() }))
    expect(submitAt("/tomferry-checkout/?basket=abc")).toBe("Paul Ferry")
  })

  it("leaves it empty without a rep link, or after 12 hours", () => {
    expect(submitAt("/tomferry-checkout/?basket=abc")).toBe("")
    window.localStorage.setItem("tf-sales-rep", JSON.stringify({ name: "Paul Ferry", at: Date.now() - 13 * 36e5 }))
    expect(submitAt("/tomferry-checkout/?basket=abc")).toBe("")
  })
})
