import React, { Suspense, useEffect, useState } from "react"
import { useUser, useSubscriptions, useBasket, formatCurrency, sanitiseHTML, ErrorBoundary } from "@limio/sdk"
import { useAuthModeFetch } from "@limio/shop/src/components/helpers.tsx"
import { sendOrder } from "@limio/shop/src/shop/helpers/postRequests.ts"
import { useStaticProps } from "./componentStaticProps"
import { launchPriceFor, periodOf, fillLaunchNote } from "./launchPrice"
import { useChatIntro } from "./chatIntro"
import "./index.css"

// Tom Ferry account home: lifted from stripe-components portal-home 1.16.1 (stripe-demo),
// without the CRN, member-card download, membership holders and benefits.

// Set from the dateLocale prop on render (one portal-home per page)
let DATE_LOCALE = "en-US"

const formatDate = (d) => {
  if (!d) return ""
  try { return new Date(d).toLocaleDateString(DATE_LOCALE, { month: "long", day: "numeric", year: "numeric" }) }
  catch { return d }
}

const formatAmount = (amount, currency) => {
  if (amount == null) return ""
  try { return formatCurrency(amount, currency || "USD") }
  catch { return `$${Number(amount).toFixed(2)}` }
}

// Mirrors SDK getCurrentOffer + checkActiveOffers: the active, non-discount offer.
// (getCurrentOffer/getNextSchedule are not exported from @limio/sdk root, so we
//  apply the same logic inline against the real UserSubscription shape.)
const getCurrentOffer = (sub) => {
  const now = Date.now()
  const activeOffers = (sub?.offers || [])
    .filter((o) => !o?.data?.end || new Date(o.data.end).getTime() >= now)
    .filter((o) => !o?.data?.start || new Date(o.data.start).getTime() <= now)
    .sort((a, b) => new Date(a?.data?.start) - new Date(b?.data?.start))
  const current = activeOffers.find((o) => o?.data?.record_subtype !== "discount")
  return current?.data?.offer || sub?.data?.offer
}

// Mirrors SDK getNextSchedule: earliest active schedule with a future date.
const getNextSchedule = (sub) => {
  const now = Date.now()
  return (sub?.schedule || [])
    .filter((s) => ["active", "pending", "pending-external"].includes(s?.status))
    .filter((s) => s?.data?.date && new Date(s.data.date).getTime() > now)
    .sort((a, b) => new Date(a.data.date) - new Date(b.data.date))[0]
}

const Icon = ({ name }) => {
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.75", strokeLinecap: "round", strokeLinejoin: "round" }
  switch (name) {
    case "card":
      return <svg {...common}><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>
    case "plan":
      return <svg {...common}><path d="M4 7h16M4 12h10M4 17h16"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/></svg>
    case "pause":
      return <svg {...common}><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
    case "cancel":
      return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg>
    case "receipt":
      return <svg {...common}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>
    case "address":
      return <svg {...common}><path d="M12 21s-7-6-7-12a7 7 0 0 1 14 0c0 6-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>
    default:
      return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
  }
}

const statusLabel = (status) => {
  if (!status) return "Active"
  const s = String(status).toLowerCase()
  if (s.includes("active")) return "Active"
  if (s.includes("trial")) return "In trial"
  if (s.includes("pause")) return "Paused"
  if (s.includes("cancel")) return "Cancelled"
  return status
}

// Price of the current offer, used to list the main membership ahead of small add-ons
const offerValue = (sub) => {
  const price = getCurrentOffer(sub)?.data?.attributes?.price__limio?.[0]
  return Number(price?.value) || 0
}

// Tom Ferry: a cancellation request sent from tf-cancel-reason (saved in this browser).
// Shown on active subscriptions for 30 days; gone once the subscription is cancelled.
const readCancelRequest = (ids) => {
  try {
    const r = JSON.parse(localStorage.getItem("tf-cancel-request") || "null")
    if (!r || !r.at || Date.now() - new Date(r.at).getTime() > 30 * 864e5) return null
    // Not matched on subscription id: the cancel journey can pass a different id (or none),
    // and the demo account has one active plan. Shown on every active plan instead.
    return r
  } catch (e) {
    return null
  }
}

const isActiveLike = (sub) => !String(sub?.status || "active").toLowerCase().includes("cancel")

// First image attached to the offer (Offer > Attachments), same as the offer cards use
const offerImage = (offer) =>
  (offer?.data?.attachments || []).find((a) => String(a?.type || "").startsWith("image") && a?.url)

// Remember the member's latest auto-renew choice in this browser, so the card shows it
// after a reload. The choice itself is recorded in Limio as a data_capture order.
const AR_KEY = (subId) => `sdph-autorenew-${subId}`
const readChoice = (subId) => {
  try {
    const v = window.localStorage.getItem(AR_KEY(subId))
    return v === "on" ? true : v === "off" ? false : null
  } catch (e) {
    return null
  }
}
const saveChoice = (subId, on) => {
  try {
    window.localStorage.setItem(AR_KEY(subId), on ? "on" : "off")
  } catch (e) {}
}

const AutoRenew = ({ sub, on, setOn, planName, dateText, email, labels, lockOn, offLink }) => {
  const subId = sub?.id
  // Once on, the switch is locked: turning auto-renew off goes through its own flow (offLink)
  const locked = lockOn && on
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const toggle = async () => {
    if (saving || locked) return
    const next = !on
    setSaving(true)
    setError("")
    try {
      const result = await sendOrder({
        order_type: "data_capture",
        subscriptionId: subId,
        external_id: subId,
        data: {
          type: "auto_renew_change",
          autoRenew: next,
          subscriptionId: subId,
          subscriptionReference: sub?.reference || sub?.name,
          plan: planName,
          email
        }
      })
      if (result?.error) throw new Error(result.error)
      setOn(next)
      saveChoice(subId, next)
    } catch (e) {
      setError(labels.error)
    } finally {
      setSaving(false)
    }
  }

  const text = (on ? labels.onText : labels.offText).replace("{date}", dateText || "")
  return (
    <div className={`sdph__autorenew${on ? " sdph__autorenew--on" : " sdph__autorenew--off"}${locked ? " sdph__autorenew--locked" : ""}`}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={labels.label}
        className="sdph__switch"
        onClick={toggle}
        disabled={saving || locked}
        aria-disabled={locked || undefined}
      >
        <span className="sdph__switch-knob" />
      </button>
      <div className="sdph__autorenew-body">
        <div className="sdph__autorenew-label">
          {labels.label}: <strong>{saving ? "Saving…" : on ? "On" : "Off"}</strong>
        </div>
        {dateText && <div className="sdph__autorenew-text">{text}</div>}
        {locked && offLink?.href && (
          <a className="sdph__autorenew-off-link" href={offLink.href}>{offLink.label}</a>
        )}
        {error && <div className="sdph__autorenew-error" role="alert">{error}</div>}
      </div>
    </div>
  )
}

// Add-ons (e.g. a home shirt) bought with a subscription. useSubscriptions drops them,
// so fetch them from the subscription's related records, as loss-benefit-cancel does.
const addOnAttrs = (a) => a?.data?.offer?.data?.attributes || a?.data?.add_on?.data?.attributes || {}
// The fee flag isn't always copied onto the stored add-on, so look anywhere in the record, then fall back to the name
const isFeeAddOn = (a) => {
  try {
    if (/"is_transaction_fee"\s*:\s*"?true"?/.test(JSON.stringify(a))) return true
  } catch (e) {}
  const attrs = addOnAttrs(a)
  const name = String(attrs.display_name__limio || a?.data?.add_on?.name || a?.data?.name || a?.name || "")
  return /transaction fee/i.test(name)
}
const activeAddOns = (items) => {
  const now = Date.now()
  return (Array.isArray(items) ? items : []).filter((a) => {
    if (!["active", "pending", "pending-external"].includes(a?.status)) return false
    // Transaction fees are add-ons too, but not something to show the fan here
    if (isFeeAddOn(a)) return false
    if (a?.data?.start && new Date(a.data.start).getTime() > now) return false
    if (a?.data?.end && new Date(a.data.end).getTime() < now) return false
    return true
  })
}

// "£0.00" says nothing to the fan (e.g. a shirt included with the membership): don't show it
const isZeroPrice = (html) => {
  const text = String(html || "").replace(/<[^>]*>/g, "").trim()
  return !!text && /^[^0-9]*0+(\.0+)?$/.test(text.replace(/,/g, ""))
}

// One line of an address, from a Limio address record or the fan's profile claims
const formatAddress = (a = {}) => {
  const postcode = a.postalCode || a.postal_code || a.postcode || a.address?.postal_code || a["address.postal_code"] || ""
  return [a.address1, a.address2, a.city, postcode].map((v) => String(v || "").trim()).filter(Boolean).join(", ")
}

// The stored add-on usually only keeps a name and a price summary. Our sized add-ons put the size
// in their detailed display price, which lands in price.summary.subline, so read it from there when
// the size attribute isn't on the record (and only if it looks like a size)
const SIZE_TOKEN = /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)$/i
const addOnSize = (a, attr) => {
  const fromAttr = String(addOnAttrs(a)[attr || "size"] || "").trim()
  if (fromAttr) return fromAttr
  const sub = String(a?.data?.price?.summary?.subline || "").replace(/<[^>]*>/g, "").trim()
  return SIZE_TOKEN.test(sub) ? sub.toUpperCase() : ""
}

const RefLine = ({ label, value }) => (value ? <div className="sdph__sub-ref sdph__addon-ref">{label}: <code>{value}</code></div> : null)

// Delivery address for a physical add-on: the subscription's own address record, else the profile
const SubscriptionAddress = ({ subId, label, fallback }) => {
  const { data } = useAuthModeFetch(`/api/mma/subscriptions/${subId}/related/address`, { suspense: true })
  const record = (Array.isArray(data?.items) ? data.items : []).find((a) => a?.status !== "cancelled" && a?.data)
  return <RefLine label={label} value={formatAddress(record?.data) || fallback} />
}

// If the address can't be fetched, fall back to the profile address rather than hiding the add-on
const DeliveryRef = ({ subId, label, fallback }) => (
  <ErrorBoundary fallback={<RefLine label={label} value={fallback} />}>
    <Suspense fallback={<RefLine label={label} value={fallback} />}>
      <SubscriptionAddress subId={subId} label={label} fallback={fallback} />
    </Suspense>
  </ErrorBoundary>
)

const AddOnList = ({ subId, heading, tag, details }) => {
  const { data } = useAuthModeFetch(`/api/mma/subscriptions/${subId}/related/subscription_add_on`, { suspense: true })
  const items = activeAddOns(data?.items)
  if (!items.length) return null
  return (
    <div className="sdph__addons">
      {heading && <div className="sdph__addons-heading">{heading}</div>}
      <ul className="sdph__addons-list">
        {items.map((a, i) => {
          const attrs = addOnAttrs(a)
          const name = attrs.display_name__limio || a?.data?.add_on?.name || a?.data?.name || a?.name || ""
          const price = isZeroPrice(attrs.display_price__limio) ? "" : attrs.display_price__limio || ""
          // A sized add-on (e.g. a shirt) is a physical item: show its size and where it's going
          const size = details ? addOnSize(a, details.sizeAttribute) : ""
          return (
            <li key={a?.id || i} className={`sdph__addon${size ? " sdph__addon--detailed" : ""}`}>
              <div className="sdph__addon-row">
                <span className="sdph__addon-name">{name}</span>
                {price && <span className="sdph__addon-price" dangerouslySetInnerHTML={{ __html: sanitiseHTML(price) }} />}
                {tag && <span className="sdph__addon-tag">{tag}</span>}
              </div>
              {size && (
                <div className="sdph__addon-refs">
                  <RefLine label={details.sizeLabel} value={size} />
                  {details.deliveryLabel && <DeliveryRef subId={subId} label={details.deliveryLabel} fallback={details.profileAddress} />}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// Which action list a card uses: free memberships (when that list is set), memberships,
// donations, or the fallback list
const actionsFor = (offerType, lists, isFree) =>
  isFree && lists.free?.length ? lists.free
    : offerType === "standard" ? lists.standard : offerType === "donation" ? lists.donation : lists.other

// Drop actions the customer doesn't need, e.g. "Add a donation" when they already donate
const visibleActions = (list, ownedTypes) =>
  (Array.isArray(list) ? list : []).filter((a) => {
    const hideIf = String(a?.hideIfOwned || "").trim().toLowerCase()
    return !hideIf || !ownedTypes.has(hideIf)
  })

// Text from the "replace the next payment line" list for this offer type, if any
const paymentTextFor = (rules, offerType) => {
  const type = String(offerType || "").trim().toLowerCase()
  const rule = (Array.isArray(rules) ? rules : []).find(
    (r) => r && String(r.offerType || "").trim().toLowerCase() === type && String(r.text || "").trim()
  )
  return rule ? rule.text : ""
}

// The plan card price with a launch offer: the price paid now (the next scheduled payment),
// the plan's price struck through, and when the full price starts
const LaunchPlanPrice = ({ launch, offer, currency, note }) => {
  const period = periodOf(offer)
  return (
    <>
      <div className="sdph__plan-card-price sdph__plan-card-price--launch">
        <s className="sdph__plan-card-was">{formatAmount(launch.full, currency)}</s>
        <span className="sdph__plan-card-now">{formatAmount(launch.price, currency)}</span>
        {period && <span className="sdph__plan-card-period"> {period}</span>}
      </div>
      {note && (
        <div className="sdph__plan-card-launch">
          {fillLaunchNote(note, launch, (a) => formatAmount(a, currency), formatDate)}
        </div>
      )}
    </>
  )
}

const SubscriptionBlock = ({ cancelRequestHeading, cancelRequestText, sub, actionLists, ownedTypes, headingText, showOfferImage, autoRenew, paymentTextByOfferType, addOns, launchNote, actionsInside, compactTypes }) => {
  const subId = sub?.id
  const subReference = sub?.reference || sub?.name

  // Current offer (plan name + price) — read from the active non-discount offer.
  const offer = getCurrentOffer(sub)
  const offerAttrs = offer?.data?.attributes || {}
  const planName = offerAttrs.display_name__limio || offer?.name || "Your plan"
  const displayPrice = offerAttrs.display_price__limio
  const offerType = String(offerAttrs.offer_type__limio || "").toLowerCase()
  // Compact cards (e.g. a donation): one column, no image or plan card
  const compact = !!offerType && (compactTypes || []).includes(offerType)
  const image = showOfferImage && !compact ? offerImage(offer) : null
  // A free membership: a standard offer priced at 0 (e.g. a free tier that can upgrade)
  const isFree = offerType === "standard" && Number(offerAttrs.price__limio?.[0]?.value) === 0
  const customPaymentText = (isFree && paymentTextFor(paymentTextByOfferType, "free")) || paymentTextFor(paymentTextByOfferType, offerType)
  const actions = visibleActions(actionsFor(offerType, actionLists, isFree), ownedTypes)
  const [autoRenewOn, setAutoRenewOn] = useState(() => {
    const saved = typeof window !== "undefined" ? readChoice(sub?.id) : null
    return saved ?? offerAttrs.autoRenew__limio !== false
  })

  // Next payment — from the next active schedule.
  const subStatus = statusLabel(sub?.status)
  const [cancelRequest, setCancelRequest] = useState(null)
  useEffect(() => {
    setCancelRequest(isActiveLike(sub) ? readCancelRequest([sub?.id, sub?.name, subId, subReference]) : null)
  }, [sub?.id, sub?.status])
  const nextSchedule = getNextSchedule(sub)
  const nextPaymentDate = nextSchedule?.data?.date
  const nextPaymentAmount = nextSchedule?.data?.amount
  const currency = sub?.data?.price?.currency || sub?.currency || "USD"
  const launch = launchNote ? launchPriceFor(sub, offer) : null
  const plainPrice = displayPrice ? (
    <div className="sdph__plan-card-price" dangerouslySetInnerHTML={{ __html: sanitiseHTML(displayPrice) }} />
  ) : null

  // Append the subscription id so self-service flows (cancel, manage plan, payment)
  // know which subscription to act on. Downstream pages read ?subId= (sub.id).
  // Purchase links (?purchase=) are new orders, not actions on this subscription: a subId
  // there stops checkout prefilling the member's details, so leave them untouched.
  const withSubId = (href) => {
    if (!href || !subId || /[?&]purchase=/.test(href)) return href
    const sep = href.includes("?") ? "&" : "?"
    return `${href}${sep}subId=${encodeURIComponent(subId)}`
  }

  // Actions flagged "start a plan change" (e.g. an upgrade) need an update_subscription
  // basket for this subscription first, the same as the cancel survey's "create basket"
  // reasons: the switch page (update-subscription-offers) reads it from ?basket=.
  const { initiateCheckout } = useBasket() || {}
  const [startingChange, setStartingChange] = useState(false)
  const startPlanChange = async (e, a) => {
    if (!a.createBasket__limio_boolean || !subId || !initiateCheckout) return
    e.preventDefault()
    if (startingChange) return
    setStartingChange(true)
    try {
      const basket = await initiateCheckout({
        order: { order_type: "update_subscription", forSubscription: { id: subId } }
      })
      const url = new URL(withSubId(a.href), window.location.origin)
      url.searchParams.set("basket", basket.order.checkoutId)
      window.location.assign(url.toString())
    } catch (err) {
      console.error("portal-home: couldn't start the plan change", err)
      setStartingChange(false)
    }
  }

  // One action card; the same markup below the card or inside it
  const renderAction = (a) => (
    <a key={a.id || a.label} href={withSubId(a.href) || "#"} className="sdph__action"
      onClick={(e) => startPlanChange(e, a)} aria-busy={a.createBasket__limio_boolean && startingChange ? "true" : undefined}>
      <span className={`sdph__action-icon sdph__action-icon--${a.icon || "default"}`}>
        <Icon name={a.icon} />
      </span>
      <span className="sdph__action-body">
        <span className="sdph__action-label">{a.label}</span>
        {a.description && <span className="sdph__action-desc">{a.description}</span>}
      </span>
      <svg className="sdph__action-chev" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M5 3l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </a>
  )

  return (
    <div className={`sdph__sub-group${compact ? " sdph__sub-group--compact" : ""}`} data-sub-id={subId} data-offer-type={offerType || undefined}>
      {cancelRequest && (
        <div className="sdph__cancel-req" role="status">
          <span className="sdph__cancel-req-icon" aria-hidden="true">✓</span>
          <div>
            <strong>{cancelRequestHeading}</strong>
            {cancelRequestText ? <p>{cancelRequestText.replace("{date}", formatDate(cancelRequest.at))}</p> : null}
          </div>
        </div>
      )}
      <article className={`sdph__sub${compact ? " sdph__sub--compact" : ""}`}>
        <div className="sdph__sub-left">
          <div className="sdph__sub-status">
            <span className={`sdph__status-dot sdph__status-dot--${subStatus.toLowerCase().replace(/\s+/g, "-")}`} />
            {subStatus}
          </div>
          <div className="sdph__sub-name">{planName}</div>
          {/* With auto-renew off there is no next payment, the switch shows the end date */}
          {nextPaymentDate && !(autoRenew && !autoRenewOn) && (
            <div className="sdph__sub-meta">
              {customPaymentText ? (
                customPaymentText
                  .replace("{amount}", formatAmount(nextPaymentAmount, currency))
                  .replace("{date}", formatDate(nextPaymentDate))
                  .replace("{plan}", planName)
              ) : (
                <>Next payment of <strong>{formatAmount(nextPaymentAmount, currency)}</strong> on <strong>{formatDate(nextPaymentDate)}</strong></>
              )}
            </div>
          )}
          {autoRenew && subId && isActiveLike(sub) && (
            <AutoRenew
              sub={sub}
              on={autoRenewOn}
              setOn={setAutoRenewOn}
              planName={planName}
              dateText={formatDate(nextPaymentDate)}
              email={autoRenew.email}
              labels={autoRenew.labels}
              lockOn={autoRenew.lockOn}
              offLink={autoRenew.offUrl ? { href: withSubId(autoRenew.offUrl), label: autoRenew.offLabel } : null}
            />
          )}
          {subReference && (
            <div className="sdph__sub-ref">Subscription ID: <code>{subReference}</code></div>
          )}
          {/* Tom Ferry: the plan's benefits from the offer, under the subscription ID */}
          {offerAttrs.offer_features__limio && (
            <div className="sdph__sub-features" dangerouslySetInnerHTML={{ __html: sanitiseHTML(offerAttrs.offer_features__limio) }} />
          )}
          {actionsInside && actions.length > 0 && (
            <div className="sdph__actions sdph__actions--inside" aria-label={headingText.replace("{plan}", planName)}>
              <div className="sdph__actions-grid">{actions.map(renderAction)}</div>
            </div>
          )}
        </div>
        {!compact && (
        <div className="sdph__sub-right">
          {/* Tom Ferry: the offer's badge image tops the plan card, the price stays underneath */}
          <div className={`sdph__plan-card${image ? " sdph__plan-card--image" : ""}`}>
            <div className="sdph__plan-card-label">Current plan</div>
            {image ? (
              <img className="sdph__plan-card-img" src={image.url} alt={planName} />
            ) : (
              <div className="sdph__plan-card-value">{planName}</div>
            )}
            {launch ? (
              <LaunchPlanPrice launch={launch} offer={offer} currency={currency} note={launchNote} />
            ) : plainPrice}
          </div>
        </div>
        )}
      </article>

      {/* Its own boundary: if the add-on fetch fails, the rest of the card still renders */}
      {addOns && subId && (
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <AddOnList subId={subId} heading={addOns.heading.replace("{plan}", planName)} tag={addOns.tag} details={addOns.details} />
          </Suspense>
        </ErrorBoundary>
      )}

      {!actionsInside && actions.length > 0 && (
        <div className="sdph__actions">
          <h2 className="sdph__actions-heading">{headingText.replace("{plan}", planName)}</h2>
          <div className="sdph__actions-grid">
            {actions.map(renderAction)}
          </div>
        </div>
      )}
    </div>
  )
}

const TfPortalHome = () => {
  const props = useStaticProps() || {}
  const {
    brand = "tomferry",
    greetingPrefix,
    signedOutCta,
    signedOutHref,
    actions = [],
    actionsStandard = [],
    actionsDonation = [],
    actionsFree = [],
    showAllSubscriptions = true,
    paymentTextByOfferType = [{ offerType: "standard", text: "Your membership will renew next season" }],
    showOfferImage = true,
    showAutoRenew = true,
    showAddOns = true,
    addOnsHeading = "Added to your {plan}",
    addOnTag = "Add-on",
    showAddOnDetails = true,
    actionsPlacement = "below",
    compactOfferTypes = "",
    addOnSizeLabel = "Size",
    addOnSizeAttribute = "size",
    addOnDeliveryLabel = "Delivery address",
    autoRenewLabel = "Auto-renew",
    autoRenewOnText = "Renews automatically on {date}",
    autoRenewOffText = "Ends on {date}. Switch auto-renew back on any time before then.",
    autoRenewErrorText = "We couldn't update auto-renew. Please try again.",
    autoRenewLockOn = true,
    autoRenewOffUrl = "",
    autoRenewOffLabel = "Turn off auto-renew",
    manageHeading = "Manage your subscription",
    cancelRequestHeading = "Your cancellation request has been submitted",
    cancelRequestText = "We received it on {date}. Your coaching team will be in touch within one business day to finish your cancellation. Your coaching carries on as normal until then.",
    manageHeadingMulti = "Manage {plan}",
    dateLocale = "en-US",
    launchPriceNote = "",
    chatSignedInIntro = false,
    chatSignedInMessage = "Hi, I'm signed in as {email}.",
    singleColumn = false,
  } = props
  DATE_LOCALE = dateLocale || "en-US"

  const user = useUser() || {}
  const { subscriptions = [] } = useSubscriptions() || {}
  const attrs = user.attributes || {}
  const loggedIn = user.loginStatus === "logged-in" || !!attrs.email

  // Every subscription the customer owns: active ones first, then the highest-priced
  // plan first, so a membership lists ahead of a small add-on like a donation.
  const ordered = [...subscriptions].sort(
    (a, b) => (isActiveLike(b) - isActiveLike(a)) || (offerValue(b) - offerValue(a))
  )
  const shown = showAllSubscriptions ? ordered : ordered.slice(0, 1)

  // Offer types the customer already holds (active only), for each action's "hide if owned"
  const ownedTypes = new Set(
    subscriptions
      .filter(isActiveLike)
      .map((s) => String(getCurrentOffer(s)?.data?.attributes?.offer_type__limio || "").toLowerCase())
      .filter(Boolean)
  )
  const actionLists = { standard: actionsStandard, donation: actionsDonation, free: actionsFree, other: actions }
  const multi = shown.length > 1

  // The first name given at checkout lives on the customer record; the login token
  // usually only has an email, so its local part is the last resort
  const claimFirstName = attrs.given_name || attrs.firstName || ""
  const emailName = attrs.email?.split("@")[0] || ""
  const firstName = claimFirstName

  // Anonymous Auth sessions carry no name or email claims: fall back to the customer record
  const [customerFirstName, setCustomerFirstName] = useState("")
  const [customerEmail, setCustomerEmail] = useState("")
  const needsEmail = chatSignedInIntro && !attrs.email
  useEffect(() => {
    if (!loggedIn || (firstName && !needsEmail)) return undefined
    let cancelled = false
    fetch("/api/mma/customer", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return
        const c = json?.data || {}
        setCustomerFirstName(c.firstName || c.first_name || c.data?.firstName || c.data?.first_name || c.billing_details?.first_name || "")
        setCustomerEmail(json?.data?.email || "")
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [loggedIn, firstName, needsEmail])

  useChatIntro({ enabled: loggedIn && chatSignedInIntro, email: attrs.email || customerEmail, message: chatSignedInMessage })

  return (
    <section className={`sdph sdph--${brand}${multi ? " sdph--multi" : ""}${singleColumn ? " sdph--single" : ""}`} data-brand={brand}>
      <header className="sdph__header">
        {loggedIn ? (
          <>
            <div className="sdph__eyebrow">{greetingPrefix}</div>
            <h1 className="sdph__heading">{firstName || customerFirstName || emailName || "there"}.</h1>
          </>
        ) : (
          <>
            <div className="sdph__eyebrow">Your account</div>
            <h1 className="sdph__heading">Sign in to get started.</h1>
            {signedOutCta && (
              <a className="sdph__cta sdph__cta--primary" href={signedOutHref || "#"}>{signedOutCta}</a>
            )}
          </>
        )}
      </header>

      {loggedIn && shown.map((sub, i) => (
        <SubscriptionBlock
          cancelRequestHeading={cancelRequestHeading}
          cancelRequestText={cancelRequestText}
          key={sub?.id || i}
          sub={sub}
          actionLists={actionLists}
          ownedTypes={ownedTypes}
          headingText={multi ? manageHeadingMulti : manageHeading}
          showOfferImage={showOfferImage}
          paymentTextByOfferType={paymentTextByOfferType}
          addOns={showAddOns ? {
            heading: addOnsHeading || "",
            tag: addOnTag || "",
            details: showAddOnDetails ? {
              sizeLabel: addOnSizeLabel || "Size",
              sizeAttribute: addOnSizeAttribute || "size",
              deliveryLabel: addOnDeliveryLabel || "",
              profileAddress: formatAddress(attrs)
            } : null
          } : null}
          launchNote={launchPriceNote}
          actionsInside={actionsPlacement === "inside"}
          compactTypes={String(compactOfferTypes || "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)}
          autoRenew={showAutoRenew ? {
            email: attrs.email,
            lockOn: autoRenewLockOn,
            offUrl: autoRenewOffUrl,
            offLabel: autoRenewOffLabel,
            labels: { label: autoRenewLabel, onText: autoRenewOnText, offText: autoRenewOffText, error: autoRenewErrorText }
          } : null}
        />
      ))}

      {loggedIn && !shown.length && (
        <div className="sdph__empty">
          <div className="sdph__empty-title">No active subscription</div>
          <div className="sdph__empty-desc">When you subscribe, you'll see plan details here.</div>
        </div>
      )}
    </section>
  )
}

export default TfPortalHome
