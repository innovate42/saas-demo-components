import React, { Suspense } from "react"
import { useUserInvoices, ErrorBoundary } from "@limio/sdk"
import { useLimioUserCustomer } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * One job: tell a signed-in customer about actions they need to take, when they
 * land on My Account.
 * - Payment needed: any invoice with a balance (useUserInvoices, as in the
 *   stock invoices table).
 * - Email missing: the customer record has no email (useLimioUserCustomer).
 * Both hooks load asynchronously, so each alert sits in its own Suspense and
 * error boundary and simply doesn't show if its data can't be read.
 */
const money = (n, currency = "GBP") => {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(n)
  } catch (e) {
    return `£${Number(n).toFixed(2)}`
  }
}

const Alert = ({ tone, text, cta, url }) => (
  <div className={`dcaa-alert dcaa-alert--${tone}`} role="status">
    <span className="dcaa-icon" aria-hidden="true">{tone === "urgent" ? "!" : "i"}</span>
    <p>{text}</p>
    {cta && url && <a href={url}>{cta}</a>}
  </div>
)

const PaymentAlert = ({ p }) => {
  const { invoices = [] } = useUserInvoices(50, 1) || {}
  const unpaid = (invoices || []).filter((i) => Number(i?.balance) > 0)
  if (!unpaid.length) return null
  const total = unpaid.reduce((s, i) => s + Number(i.balance), 0)
  const text = p.paymentText.replace("{{amount}}", money(total, unpaid[0]?.currency || "GBP")).replace("{{count}}", String(unpaid.length))
  return <Alert tone="urgent" text={text} cta={p.paymentCta} url={p.paymentUrl} />
}

const EmailAlert = ({ p }) => {
  const { customer } = useLimioUserCustomer() || {}
  if (!customer || (customer?.data?.email || "").trim()) return null
  return <Alert tone="info" text={p.emailText} cta={p.emailCta} url={p.emailUrl} />
}

const Safe = ({ children }) => (
  <ErrorBoundary fallback={null}>
    <Suspense fallback={null}>{children}</Suspense>
  </ErrorBoundary>
)

const DcAccountAlerts = () => {
  const p = useStaticProps() || {}
  return (
    <div className="dcaa">
      {p.showPaymentAlert !== false && <Safe><PaymentAlert p={p} /></Safe>}
      {p.showEmailAlert !== false && <Safe><EmailAlert p={p} /></Safe>}
    </div>
  )
}

export default DcAccountAlerts
