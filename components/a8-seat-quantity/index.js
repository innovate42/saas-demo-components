import React, { useEffect, useRef, useState } from "react"
import { useBasket } from "@limio/sdk"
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

function SeatRow({ item, labels, startQuantity }) {
    const { updateItemQuantity, basketLoading } = useBasket() || {}
    const offer = item.offer || {}
    const attrs = offer.data?.attributes || {}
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
        if (next !== quantity && updateItemQuantity) updateItemQuantity(item.id, next)
    }
    const onType = (v) => {
        setDraft(v.replace(/[^0-9]/g, ""))
        clearTimeout(timer.current)
        timer.current = setTimeout(() => commit(v), 700)
    }

    const name = stripHtml(attrs.cross_sell_display_name__limio) || offer.name || stripHtml(attrs.display_name__limio)
    const description = stripHtml(attrs.checkout_description__limio || attrs.display_description__limio)
    const li = item.orderLineItem || {}
    const unit = li.unitPriceTotal ?? item.price?.unit_amount
    const total = li.lineItemTotal ?? item.price?.amount
    const currency = li.currency || item.price?.currency
    const changed = startQuantity != null && quantity !== startQuantity
    const delta = changed ? quantity - startQuantity : 0

    return (
        <div className="a8sq__row" data-testid="cart-item">
            <div className="a8sq__info">
                <div className="a8sq__name">{name}</div>
                {description ? <div className="a8sq__desc">{description}</div> : null}
                {unit != null ? <div className="a8sq__unit">{money(unit, currency)} {labels.perSeatLabel}</div> : null}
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
                <div className="a8sq__total">{money(total, currency)}</div>
            </div>
        </div>
    )
}

function A8SeatQuantity() {
    const labels = useStaticProps()
    const { useCheckoutSelector } = useCheckout()
    const orderItems = useCheckoutSelector((state) => state?.order?.orderItems) || []
    const items = visibleItems(orderItems)

    // remember each line's seat count from when the page opened, to show the change
    const start = useRef({})
    items.forEach((i) => { if (start.current[i.id] == null && i.quantity != null) start.current[i.id] = Number(i.quantity) })

    if (!items.length) return <div className="a8sq a8sq--empty">{labels.emptyText}</div>
    return (
        <div className="a8sq">
            {items.map((i) => <SeatRow key={i.id} item={i} labels={labels} startQuantity={start.current[i.id]} />)}
        </div>
    )
}

export default A8SeatQuantity
