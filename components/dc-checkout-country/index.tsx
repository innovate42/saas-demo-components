import * as React from "react"
import { useComponentProps, getPropsFromPackageJson, useLimioContext } from "@limio/sdk"
import packageData from "./package.json"

// Pre-selects the checkout's country fields from the shopper's country
// (dc-country-picker's choice in localStorage, else the limio-country cookie
// the Limio edge sets from the IP). The delivery country otherwise starts
// blank: the address lookup only starts once a country is set, and the postal
// code label reads "Zip". The billing country is only changed while it still
// holds the form's default (or is empty), never after the shopper picked one.
//
// It also keeps the free-text state empty outside the US and Canada. The
// address lookup fills it with the county ("Surrey"), the page hides that
// field, and Salesforce rejects a county as BillingStateCode. US and CA use the
// state dropdown and are left alone.

type Props = { fallbackCountry: string }

const FORM = "form[name='checkout-form']"

function readCookie(name: string): string {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : ""
}

function shopperCountry(): string {
  let saved = ""
  try {
    saved = window.localStorage.getItem("dc-country") || ""
  } catch (e) {
    saved = ""
  }
  return (saved || readCookie("limio-country") || "").toUpperCase()
}

// Sets a select the way a user would, so the form's own state picks it up.
function choose(select: HTMLSelectElement, value: string): boolean {
  if (!Array.from(select.options).some((o) => o.value === value)) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set
  if (setter) setter.call(select, value)
  else select.value = value
  select.dispatchEvent(new Event("input", { bubbles: true }))
  select.dispatchEvent(new Event("change", { bubbles: true }))
  return true
}

const STATE_COUNTRIES = ["US", "CA"]

function clearInput(input: HTMLInputElement) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
  if (setter) setter.call(input, "")
  else input.value = ""
  input.dispatchEvent(new Event("input", { bubbles: true }))
  input.dispatchEvent(new Event("change", { bubbles: true }))
}

// Empties a free-text state whose group's country has no states.
function clearStrayStates(form: HTMLFormElement | null) {
  if (!form) return
  form.querySelectorAll<HTMLInputElement>("input[name$='.state']").forEach((input) => {
    const group = input.name.slice(0, -".state".length)
    const country = form.querySelector<HTMLSelectElement>(`select[name='${group}.country']`)?.value || ""
    if (input.value && !STATE_COUNTRIES.includes(country.toUpperCase())) clearInput(input)
  })
}

function DcCheckoutCountry(reactProps: Partial<Props>): React.JSX.Element | null {
  const defaults = getPropsFromPackageJson(packageData) as Props
  const hookProps = useComponentProps<Props>(defaults)
  const props: Props = { ...defaults, ...hookProps, ...(reactProps || {}) }
  const ctx = useLimioContext() as { isInPageBuilder?: boolean } | undefined
  const ref = React.useRef<HTMLSpanElement | null>(null)

  React.useEffect(() => {
    if (ctx?.isInPageBuilder) return undefined
    const wanted = shopperCountry()
    const fallback = (props.fallbackCountry || "GB").toUpperCase()
    let tries = 0
    let billingDefault: string | null = null
    // The form renders its fields asynchronously: try for a few seconds.
    const timer = window.setInterval(() => {
      tries += 1
      const form = (ref.current?.closest(FORM) as HTMLFormElement | null) || document.querySelector<HTMLFormElement>(FORM)
      const delivery = form?.querySelector<HTMLSelectElement>("select[name='deliveryDetails.country']")
      const billing = form?.querySelector<HTMLSelectElement>("select[name='billingDetails.country']")
      if (billing && billingDefault === null) billingDefault = billing.value
      let done = true
      if (delivery && !delivery.value) {
        done = choose(delivery, wanted) || choose(delivery, fallback)
      }
      if (billing && wanted && billing.value === billingDefault && billing.value !== wanted) {
        choose(billing, wanted)
      }
      if ((delivery || billing) && done) window.clearInterval(timer)
      if (tries > 20) window.clearInterval(timer)
    }, 300)
    return () => window.clearInterval(timer)
  }, [ctx?.isInPageBuilder, props.fallbackCountry])

  React.useEffect(() => {
    if (ctx?.isInPageBuilder) return undefined
    const formOf = () => (ref.current?.closest(FORM) as HTMLFormElement | null) || document.querySelector<HTMLFormElement>(FORM)
    const timer = window.setInterval(() => clearStrayStates(formOf()), 400)
    // And once more as the order is submitted, before the form reads its values.
    const onSubmit = () => clearStrayStates(formOf())
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest?.("button[type='submit']")) onSubmit()
    }
    document.addEventListener("submit", onSubmit, true)
    document.addEventListener("click", onClick, true)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("submit", onSubmit, true)
      document.removeEventListener("click", onClick, true)
    }
  }, [ctx?.isInPageBuilder])

  return <span ref={ref} hidden />
}

export default DcCheckoutCountry
