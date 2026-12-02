import React from "react"
import { useSubscriptions } from "@limio/sdk"
import { useCompleteCheckoutSession } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

/*
 * Order-complete card: "Set up your account". Reads the guest's subscription
 * numbers (checkout session + the anonymous session's subscriptions) and links to
 * the account page with ?claim=A-S…,A-S…, where dc-claim claims them after sign-in.
 */
const valid = (n) => typeof n === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(n)

const DcAccountCta = () => {
  const { skin = "dct", accountUrl = "/dc-account" } = useStaticProps() || {}
  const { useCheckoutSelector } = useCompleteCheckoutSession?.() || {}
  const order = useCheckoutSelector?.((s) => s?.order) || {}
  const { subscriptions = [] } = useSubscriptions?.() || {}
  const email = order?.customerDetails?.email || ""

  // claimSubscriptionOwnership() takes the subscription name (the billing
  // system's number, e.g. A-S00012345), not Limio's internal reference.
  const refs = Array.from(new Set((subscriptions || []).map((s) => s?.name).filter(valid)))

  let href = accountUrl
  try {
    const u = new URL(accountUrl, typeof window !== "undefined" ? window.location.href : "https://localhost")
    if (refs.length) u.searchParams.set("claim", refs.join(","))
    href = u.toString()
  } catch (e) {
    href = accountUrl
  }

  return (
    <div className={`dcac dcac--${skin}`}>
      <h2>Manage everything in one place</h2>
      <p>One DC Thomson account to change your address, update your card, renew or cancel any subscription, across every title.</p>
      {refs.length > 0 && <p className="dcac-refs">Your subscription{refs.length > 1 ? "s" : ""}: <strong>{refs.join(", ")}</strong></p>}
      <a href={href}>Set up your account</a>
      {email && <p className="dcac-how">Create a password for <strong>{email}</strong>, it takes a minute.</p>}
    </div>
  )
}

export default DcAccountCta
