import * as React from "react"
import { useComponentProps, getPropsFromPackageJson } from "@limio/sdk"
import packageData from "./package.json"

// A row of wallet buttons at the top of the checkout's payment step. The demo
// tenant has no Apple Pay, Google Pay or PayPal Commerce gateway, so the
// buttons don't take a payment: a click shows a short, honest note under the
// row instead. Card, Direct Debit and invoice stay in the stock payment
// selector below. Every button is type="button", so it never submits the form.

type Props = {
  heading: string
  showApplePay: boolean
  showGooglePay: boolean
  showPayPal: boolean
  applePayNote: string
  googlePayNote: string
  payPalNote: string
  dividerText: string
}

// Styles ship inline (the subcomponent build drops CSS imports), scoped under
// body.lmb .lmo with !important so the platform's !important layer does not win.
const CSS = `
body.lmb .lmo .dc-xp { margin: 4px 0 18px !important; font-family: Poppins, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif !important; }
body.lmb .lmo .dc-xp__heading { margin: 0 0 10px !important; font-size: 14px !important; font-weight: 600 !important; color: #1f2937 !important; }
body.lmb .lmo .dc-xp__row { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 10px !important; }
body.lmb .lmo .dc-xp__row--2 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
body.lmb .lmo .dc-xp__row--1 { grid-template-columns: minmax(0, 1fr) !important; }
@media (max-width: 480px) {
  body.lmb .lmo .dc-xp__row { grid-template-columns: minmax(0, 1fr) !important; }
}
body.lmb .lmo .dc-xp__btn { display: inline-flex !important; align-items: center !important; justify-content: center !important; gap: 4px !important; height: 46px !important; padding: 0 14px !important; border-radius: 8px !important; border: 1px solid transparent !important; cursor: pointer !important; font-family: -apple-system, "SF Pro Text", "Segoe UI", Helvetica, Arial, sans-serif !important; font-size: 19px !important; font-weight: 500 !important; line-height: 1 !important; transition: box-shadow 0.15s ease, transform 0.05s ease !important; }
body.lmb .lmo .dc-xp__btn:hover { box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15) !important; }
body.lmb .lmo .dc-xp__btn:active { transform: translateY(1px) !important; }
body.lmb .lmo .dc-xp__btn:focus-visible { outline: 3px solid rgba(40, 51, 114, 0.35) !important; outline-offset: 2px !important; }
body.lmb .lmo .dc-xp__btn--apple { background: #000 !important; color: #fff !important; }
body.lmb .lmo .dc-xp__btn--google { background: #000 !important; color: #fff !important; }
body.lmb .lmo .dc-xp__btn--google .dc-xp__pay { margin-left: 3px !important; }
body.lmb .lmo .dc-xp__btn--paypal { background: #ffc439 !important; color: #003087 !important; }
body.lmb .lmo .dc-xp__btn.is-open { box-shadow: 0 0 0 3px rgba(40, 51, 114, 0.3) !important; }
body.lmb .lmo .dc-xp__pay { letter-spacing: -0.2px !important; }
body.lmb .lmo .dc-xp__paypal-word { font-family: Verdana, "Helvetica Neue", Arial, sans-serif !important; font-style: italic !important; font-weight: 700 !important; font-size: 19px !important; letter-spacing: -0.5px !important; }
body.lmb .lmo .dc-xp__paypal-pay { color: #003087 !important; }
body.lmb .lmo .dc-xp__paypal-pal { color: #009cde !important; }
body.lmb .lmo .dc-xp__note { margin-top: 10px !important; padding: 10px 12px !important; border-radius: 8px !important; background: #eef0f8 !important; color: #283372 !important; font-size: 13px !important; line-height: 1.45 !important; }
body.lmb .lmo .dc-xp__note[hidden] { display: none !important; }
body.lmb .lmo .dc-xp__divider { display: flex !important; align-items: center !important; gap: 12px !important; margin-top: 16px !important; color: #6b7280 !important; font-size: 13px !important; }
body.lmb .lmo .dc-xp__divider::before, body.lmb .lmo .dc-xp__divider::after { content: "" !important; flex: 1 !important; height: 1px !important; background: #e5e7eb !important; }
`

type Wallet = "apple" | "google" | "paypal"

const AppleMark = () => (
  <svg viewBox="0 0 17 20" width="17" height="20" aria-hidden="true" focusable="false">
    <path
      fill="currentColor"
      d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.6 1.3-.1 1.7-.8 3.3-.8 1.5 0 1.9.8 3.3.8 1.4 0 2.2-1.3 3-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.4-.9-2.4-4.1zM11.6 3.1c.7-.9 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z"
    />
  </svg>
)

const GoogleG = () => (
  <svg viewBox="0 0 48 48" width="19" height="19" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
    <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
  </svg>
)

const PayPalWordmark = () => (
  <span className="dc-xp__paypal-word" aria-hidden="true">
    <span className="dc-xp__paypal-pay">Pay</span>
    <span className="dc-xp__paypal-pal">Pal</span>
  </span>
)

function DcExpressPay(reactProps: Partial<Props>): React.JSX.Element | null {
  const defaults = getPropsFromPackageJson(packageData) as Props
  const hookProps = useComponentProps<Props>(defaults)
  const props: Props = { ...defaults, ...hookProps, ...(reactProps || {}) }
  const [open, setOpen] = React.useState<Wallet | null>(null)

  const wallets: { id: Wallet; show: boolean; label: string; note: string }[] = [
    { id: "apple", show: props.showApplePay !== false, label: "Apple Pay", note: props.applePayNote },
    { id: "google", show: props.showGooglePay !== false, label: "Google Pay", note: props.googlePayNote },
    { id: "paypal", show: props.showPayPal !== false, label: "PayPal", note: props.payPalNote }
  ].filter((w) => w.show)

  if (!wallets.length) return null
  const active = wallets.find((w) => w.id === open)

  return (
    <div className="dc-xp">
      <style>{CSS}</style>
      {props.heading ? <p className="dc-xp__heading">{props.heading}</p> : null}
      <div className={`dc-xp__row dc-xp__row--${wallets.length}`}>
        {wallets.map((w) => (
          <button
            key={w.id}
            type="button"
            className={`dc-xp__btn dc-xp__btn--${w.id}${open === w.id ? " is-open" : ""}`}
            aria-label={`Pay with ${w.label}`}
            aria-expanded={open === w.id}
            aria-controls="dc-xp-note"
            onClick={() => setOpen(open === w.id ? null : w.id)}
          >
            {w.id === "apple" ? (
              <>
                <AppleMark />
                <span className="dc-xp__pay">Pay</span>
              </>
            ) : null}
            {w.id === "google" ? (
              <>
                <GoogleG />
                <span className="dc-xp__pay">Pay</span>
              </>
            ) : null}
            {w.id === "paypal" ? <PayPalWordmark /> : null}
          </button>
        ))}
      </div>
      <div id="dc-xp-note" className="dc-xp__note" role="status" aria-live="polite" hidden={!active}>
        {active ? (
          <>
            <strong>{active.label}</strong> {active.note}
          </>
        ) : null}
      </div>
      {props.dividerText ? (
        <div className="dc-xp__divider">
          <span>{props.dividerText}</span>
        </div>
      ) : null}
    </div>
  )
}

export default DcExpressPay
