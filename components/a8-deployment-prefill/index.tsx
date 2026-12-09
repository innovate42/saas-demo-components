import * as React from "react"
import { useComponentProps, getPropsFromPackageJson, useLimioContext } from "@limio/sdk"
import packageData from "./package.json"

// Copies the buyer's contact details and the billing address into the Deployment
// Contact fields of the stock checkout form, the way a user would type them
// (native value setter + input/change events, same as dc-checkout-country), so the
// form's own state and its submit both see the values. While a box is ticked the
// copy re-runs on an interval, so later edits (or a prefill that lands late, e.g.
// from Salesforce) still flow through; the target fields are hidden by page CSS.
// The boxes MUST carry a name: the checkout's form reader collects unnamed inputs
// under an empty key ("": false), and an order body with that key 500s.

type Props = {
  sameContactLabel: string
  sameAddressLabel: string
  defaultSameContact: boolean
  defaultSameAddress: boolean
}

const FORM = "form[name='checkout-form']"

const CONTACT_PAIRS: Array<[string, string]> = [
  ["customerDetails.firstName", "customerDetails.deploymentFirstName"],
  ["customerDetails.lastName", "customerDetails.deploymentLastName"],
  ["customerDetails.email", "customerDetails.deploymentEmail"],
]
// country first: the state field's options/type depend on it
const ADDRESS_FIELDS = ["country", "address1", "address2", "city", "postalCode", "state"]

function setValue(el: HTMLInputElement | HTMLSelectElement, value: string): boolean {
  if (el.value === value) return true
  if (el instanceof HTMLSelectElement && !Array.from(el.options).some((o) => o.value === value)) return false
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set
  if (setter) setter.call(el, value)
  else el.value = value
  el.dispatchEvent(new Event("input", { bubbles: true }))
  el.dispatchEvent(new Event("change", { bubbles: true }))
  return true
}

function copy(form: HTMLFormElement, from: string, to: string) {
  const src = form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name='${from}']`)
  const dst = form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name='${to}']`)
  if (src && dst && src.value) setValue(dst, src.value)
}

function sync(form: HTMLFormElement | null, contact: boolean, address: boolean) {
  if (!form) return
  if (contact) CONTACT_PAIRS.forEach(([a, b]) => copy(form, a, b))
  if (address) ADDRESS_FIELDS.forEach((f) => copy(form, `billingDetails.${f}`, `deliveryDetails.${f}`))
}

function A8DeploymentPrefill(reactProps: Partial<Props>): React.JSX.Element {
  const defaults = getPropsFromPackageJson(packageData) as Props
  const hookProps = useComponentProps<Props>(defaults)
  const props: Props = { ...defaults, ...hookProps, ...(reactProps || {}) }
  const ctx = useLimioContext() as { isInPageBuilder?: boolean } | undefined
  const ref = React.useRef<HTMLDivElement | null>(null)
  const [sameContact, setSameContact] = React.useState(props.defaultSameContact !== false)
  const [sameAddress, setSameAddress] = React.useState(props.defaultSameAddress !== false)

  React.useEffect(() => {
    const formOf = () => (ref.current?.closest(FORM) as HTMLFormElement | null) || document.querySelector<HTMLFormElement>(FORM)
    const flag = () => {
      const form = formOf()
      if (!form) return
      if (sameContact) form.setAttribute("data-a8-same-contact", "")
      else form.removeAttribute("data-a8-same-contact")
      if (sameAddress) form.setAttribute("data-a8-same-address", "")
      else form.removeAttribute("data-a8-same-address")
    }
    flag()
    if (ctx?.isInPageBuilder) return undefined
    const run = () => {
      flag()
      sync(formOf(), sameContact, sameAddress)
    }
    run()
    const timer = window.setInterval(run, 400)
    // once more as the order is submitted, before the form reads its values
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest?.("button[type='submit']")) run()
    }
    document.addEventListener("submit", run, true)
    document.addEventListener("click", onClick, true)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("submit", run, true)
      document.removeEventListener("click", onClick, true)
    }
  }, [sameContact, sameAddress, ctx?.isInPageBuilder])

  return (
    <div ref={ref} className="a8dp col-12">
      <label className="a8dp__opt">
        <input type="checkbox" name="customerDetails.deploymentSameAsBuyer" value="yes" checked={sameContact} onChange={(e) => setSameContact(e.target.checked)} />
        <span>{props.sameContactLabel}</span>
      </label>
      <label className="a8dp__opt">
        <input type="checkbox" name="customerDetails.deploymentSameAddress" value="yes" checked={sameAddress} onChange={(e) => setSameAddress(e.target.checked)} />
        <span>{props.sameAddressLabel}</span>
      </label>
    </div>
  )
}

export default A8DeploymentPrefill
