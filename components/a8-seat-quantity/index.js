import React, { useEffect, useRef, useState } from "react"
import { useBasket, useSubscriptions } from "@limio/sdk"
import { useCheckout } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

const stripHtml = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()

const money = (amount, currency) => {
    if (amount == null || isNaN(Number(amount))) return ""
    try {
        return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(Number(amount))
    } catch {
        return `${currency || ""} ${Number(amount).toFixed(2)}`
    }
}

// An update_subscription basket holds the plan being updated (type "subscription_offer",
// action "update"), any newly added offer, and the offer being removed. Only show what the
// customer ends up with (as the stock update cart does).
const visibleItems = (orderItems = []) => [
    ...orderItems.filter((i) => i.orderItemActionType === "update" && i.type === "subscription_offer"),
    ...orderItems.filter((i) => i.orderItemActionType !== "remove" && i.type === "offer"),
]

const norm = (p = "") => decodeURIComponent(String(p)).replace(/\+/g, " ").trim().toLowerCase()

// Active, non-discount subscription offer (same rule as tf-portal-home / tf-change-plan)
const currentSubOffer = (sub, wantedId) => {
    const offers = sub?.offers || []
    const byId = wantedId && offers.find((o) => o?.id === wantedId)
    if (byId) return byId
    const now = Date.now()
    return offers
        .filter((o) => !o?.data?.end || new Date(o.data.end).getTime() >= now)
        .filter((o) => !o?.data?.start || new Date(o.data.start).getTime() <= now)
        .sort((a, b) => new Date(a?.data?.start) - new Date(b?.data?.start))
        .find((o) => o?.data?.record_subtype !== "discount")
}

// Signed-in pages on this tenant are built without their offers, so load the full catalog
// offer objects from a public page that carries them (as tf-change-plan does).
const loadOffersFrom = async (route) => {
    try {
        const path = "/" + String(route || "").replace(/^\/+|\/+$/g, "") + "/"
        const html = await (await fetch(path, { credentials: "same-origin" })).text()
        const m = html.match(/\/__v\/[^"'\s]+?\/(?=static\/|page-data\/)/)
        const res = await fetch((m ? m[0] : "/") + "page-data" + path + "page-data.json", { credentials: "same-origin" })
        if (!res.ok) return []
        const json = await res.json()
        return json?.result?.pageContext?.offers || []
    } catch (e) {
        console.warn("a8-seat-quantity: could not load offers from", route, e)
        return []
    }
}

function SeatRow({ item, labels, startQuantity, onSetQuantity, display = {} }) {
    const { updateItemQuantity, basketLoading } = useBasket() || {}
    const offer = item.offer || {}
    const attrs = offer.data?.attributes || display.attributes || {}
    const opts = attrs.default_quantity_options__limio || {}
    const min = Number(opts.minimum_quantity) || 1
    const max = Number(opts.maximum_quantity) || 100
    const step = Number(opts.increment) || 1

    const quantity = Number(item.quantity) || 1
    const [draft, setDraft] = useState(String(quantity))
    const timer = useRef(null)
    useEffect(() => setDraft(String(quantity)), [quantity])

    const commit = (n) => {
        const next = Math.min(max, Math.max(min, Math.round(Number(n) || min)))
        setDraft(String(next))
        if (next === quantity) return
        if (onSetQuantity) onSetQuantity(next)
        else if (updateItemQuantity) updateItemQuantity(item.id, next)
    }
    const onType = (v) => {
        setDraft(v.replace(/[^0-9]/g, ""))
        clearTimeout(timer.current)
        timer.current = setTimeout(() => commit(v), 700)
    }

    const name = display.name || stripHtml(attrs.cross_sell_display_name__limio) || offer.name || stripHtml(attrs.display_name__limio)
    const description = display.description || stripHtml(attrs.checkout_description__limio || attrs.display_description__limio)
    const changed = startQuantity != null && quantity !== startQuantity
    const delta = changed ? quantity - startQuantity : 0

    return (
        <div className="a8sq__row" data-testid="cart-item">
            <div className="a8sq__info">
                <div className="a8sq__name">{name}</div>
                {description ? <div className="a8sq__desc">{description}</div> : null}
            </div>
            <div className="a8sq__controls">
                <div className="a8sq__seats">
                    <span className="a8sq__label">{labels.seatsLabel}</span>
                    <div className={`a8sq__stepper${basketLoading ? " is-busy" : ""}`}>
                        <button type="button" aria-label="Remove a seat" disabled={basketLoading || quantity <= min} onClick={() => commit(quantity - step)}>−</button>
                        <input
                            type="text" inputMode="numeric" aria-label={labels.seatsLabel} value={draft}
                            onChange={(e) => onType(e.target.value)}
                            onBlur={() => { clearTimeout(timer.current); commit(draft) }}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer.current); commit(draft) } }}
                            disabled={basketLoading}
                        />
                        <button type="button" aria-label="Add a seat" disabled={basketLoading || quantity >= max} onClick={() => commit(quantity + step)}>+</button>
                    </div>
                    {startQuantity != null ? (
                        <span className={`a8sq__hint${changed ? " is-changed" : ""}`}>
                            {changed ? `${delta > 0 ? "+" : "−"}${Math.abs(delta)} from ${startQuantity}` : labels.currentLabel.replace("{n}", startQuantity)}
                        </span>
                    ) : null}
                </div>
            </div>
        </div>
    )
}

function A8SeatQuantity() {
    const labels = useStaticProps()
    const summaryMode = labels.mode === "summary"
    const { useCheckoutSelector } = useCheckout()
    const order = useCheckoutSelector((state) => state?.order) || {}
    const items = visibleItems(order.orderItems || [])
    const { selectOfferForSubscriptionUpdate, basketLoading } = useBasket() || {}
    const { subscriptions = [] } = useSubscriptions?.() || {}
    const [catalog, setCatalog] = useState([])
    const [error, setError] = useState("")

    useEffect(() => { loadOffersFrom(labels.offersRoute || "/a8-landing").then(setCatalog) }, [labels.offersRoute])

    // The plan as it is today, from the subscription this update basket is for. A fresh
    // update basket has no lines (orderItems: []) until a change is added to it.
    const sub = (subscriptions || []).find((s) => s?.id === order?.forSubscription?.id || s?.name === order?.forSubscription?.name)
    const subOffer = currentSubOffer(sub, order?.forSubscriptionOffer?.offerId)
    const currentOffer = subOffer?.data?.offer || sub?.data?.offer
    const startQty = Number(subOffer?.data?.quantity ?? subOffer?.quantity ?? sub?.data?.quantity ?? 1) || 1
    const catalogOffer = (catalog || []).find((o) => norm(o?.path) === norm(currentOffer?.path)) || currentOffer

    // starting seats per plan, so the hint survives the swap from "current plan" to the new basket line
    const start = useRef({})
    if (currentOffer?.path && start.current[norm(currentOffer.path)] == null) start.current[norm(currentOffer.path)] = startQty
    const startFor = (i) => start.current[norm(i?.offer?.path)] ?? (i?.quantity != null ? Number(i.quantity) : null)

    // First change: add the same plan at the new seat count. Limio pairs it with removing the
    // current plan line, and from then on the basket line is edited directly.
    // First change: put the seat change in the (empty) update basket. Limio's own update cart
    // shows lines of type "subscription_offer" with action "update", so try that shape first,
    // then the catalog offer, then "add the same plan". Later changes edit the line directly.
    const addSeats = async (n) => {
        if (!selectOfferForSubscriptionUpdate || !currentOffer) return
        setError("")
        const subOfferId = order?.forSubscriptionOffer?.offerId || subOffer?.id
        // page-data offers carry id + version but no record_type; order handling expects "offer"
        const catOffer = catalogOffer ? { ...catalogOffer, record_type: catalogOffer.record_type || "offer" } : catalogOffer
        const attempts = [
            // offer must be the CATALOG offer (id + version): /api/order rejects a line whose offer is
            // the subscription_offer record, even though the basket accepts it.
            catOffer?.id && catOffer?.version
                ? { label: "update subscription_offer (catalog offer)", item: { id: subOfferId, type: "subscription_offer", orderItemActionType: "update", offer: catOffer, quantity: n } }
                : null,
            { label: "update subscription_offer (sub offer)", item: { id: subOfferId, type: "subscription_offer", orderItemActionType: "update", offer: subOffer, quantity: n } },
            { label: "add same offer", item: { orderItemActionType: "add", offer: catOffer, type: "offer", quantity: n } },
        ]
        for (const a of attempts.filter(Boolean)) {
            try {
                await selectOfferForSubscriptionUpdate(a.item)
                console.info("a8-seat-quantity: seat change accepted as", a.label)
                return
            } catch (e) {
                console.warn("a8-seat-quantity: refused as", a.label, e?.message || e)
            }
        }
        setError("Sorry, we couldn't update your seats. Please try again.")
    }

    const catAttrs = catalogOffer?.data?.attributes || currentOffer?.data?.attributes || {}
    const display = {
        attributes: catAttrs,
        name: stripHtml(catAttrs.cross_sell_display_name__limio) || catalogOffer?.name || currentOffer?.name,
        description: stripHtml(catAttrs.checkout_description__limio || catAttrs.display_description__limio),
    }
    // the subscription_offer "update" line is the existing plan: its starting seats are the subscription's
    const startOf = (i) => (i?.type === "subscription_offer" ? startQty : startFor(i))

    if (summaryMode) {
        const line = items[0]
        if (!line || !currentOffer) return null
        const newQty = Number(line.quantity) || startQty
        const delta = newQty - startQty
        const t = order?.total || {}
        const amount = [t.orderTotal, t.amount, t.orderSubtotal, t.amountBeforeDiscount].map(Number).find((v) => v && !isNaN(v)) ?? 0
        return (
            <div className="a8sq-sum">
                <div className="a8sq-sum__main">
                    <div className="a8sq-sum__name">{display.name}</div>
                    <div className="a8sq-sum__detail">
                        {startQty} → {newQty} seats{delta ? ` (${delta > 0 ? "+" : "−"}${Math.abs(delta)})` : ""} · {labels.proratedLabel}
                    </div>
                </div>
                <div className="a8sq-sum__amount">{money(amount, t.currency)}</div>
            </div>
        )
    }

    if (items.length) {
        return (
            <div className="a8sq">
                {items.map((i) => <SeatRow key={i.id} item={i} labels={labels} startQuantity={startOf(i)} display={display} />)}
                {error ? <div className="a8sq__error">{error}</div> : null}
            </div>
        )
    }

    if (summaryMode) return null

    if (currentOffer) {
        const pending = { id: "current", quantity: startQty, offer: catalogOffer, orderLineItem: {} }
        return (
            <div className="a8sq">
                <SeatRow item={pending} labels={labels} startQuantity={startQty} onSetQuantity={addSeats} display={display} />
                {error ? <div className="a8sq__error">{error}</div> : null}
            </div>
        )
    }

    return <div className="a8sq a8sq--empty">{(subscriptions || []).length || order?.forSubscription ? labels.loadingText : labels.emptyText}</div>
}

export default A8SeatQuantity
