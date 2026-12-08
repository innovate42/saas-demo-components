import React, { useEffect } from "react"
import { useCompleteCheckoutSession } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

const COUNTRY_NAMES = { US: "United States", GB: "United Kingdom", CA: "Canada", AU: "Australia", DE: "Germany", FR: "France", IE: "Ireland", NL: "Netherlands" }

const formatAddress = (a = {}) => {
    const region = [a.state, a.postalCode].filter(Boolean).join(" ")
    const cityLine = [a.city, region].filter(Boolean).join(", ")
    return [a.address1, a.address2, cityLine, COUNTRY_NAMES[a.country] || a.country].filter(Boolean)
}

// The OOTB order-complete-details lists the delivery address as "Shipping address".
// On this page that address is the deployment address, which this card shows in context,
// so hide that block rather than show it twice under a misleading label.
const useHideShippingAddress = (enabled, ready) => {
    useEffect(() => {
        if (!enabled || !ready || typeof document === "undefined") return
        const hide = () => {
            document.querySelectorAll(".lmo *").forEach((el) => {
                if (el.children.length === 0 && /^\s*shipping address\s*$/i.test(el.textContent || "")) {
                    const block = el.parentElement
                    if (block && !block.closest(".a8dc")) block.style.display = "none"
                }
            })
        }
        hide()
        const obs = new MutationObserver(hide)
        obs.observe(document.body, { childList: true, subtree: true })
        const stop = setTimeout(() => obs.disconnect(), 10000)
        return () => { obs.disconnect(); clearTimeout(stop) }
    }, [enabled, ready])
}

const Row = ({ label, children }) => (
    <div className="a8dc__row">
        <dt className="a8dc__label">{label}</dt>
        <dd className="a8dc__value">{children}</dd>
    </div>
)

function A8DeploymentContact() {
    const props = useStaticProps()
    const { heading, subheading, nameLabel, emailLabel, phoneLabel, addressLabel, poLabel, showPo, hideShippingAddress, componentId } = props

    const { useCheckoutSelector } = useCompleteCheckoutSession?.() || {}
    const order = useCheckoutSelector?.((s) => s?.order) || {}
    const cd = order.customerDetails || {}
    const delivery = order.deliveryDetails || {}

    const name = [cd.deploymentFirstName, cd.deploymentLastName].filter(Boolean).join(" ")
    const address = formatAddress(delivery)
    const hasData = Boolean(name || cd.deploymentEmail || cd.deploymentPhone || address.length)

    useHideShippingAddress(hideShippingAddress !== false, hasData)

    if (!hasData) return null

    return (
        <section className="a8dc" id={componentId} aria-labelledby={`${componentId}-heading`}>
            <div className="a8dc__head">
                <span className="a8dc__icon" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" /></svg>
                </span>
                <div>
                    <h3 className="a8dc__heading" id={`${componentId}-heading`}>{heading}</h3>
                    {subheading ? <p className="a8dc__sub">{subheading}</p> : null}
                </div>
            </div>
            <dl className="a8dc__grid">
                {name ? <Row label={nameLabel}>{name}</Row> : null}
                {cd.deploymentEmail ? <Row label={emailLabel}><a href={`mailto:${cd.deploymentEmail}`}>{cd.deploymentEmail}</a></Row> : null}
                {cd.deploymentPhone ? <Row label={phoneLabel}><a href={`tel:${cd.deploymentPhone}`}>{cd.deploymentPhone}</a></Row> : null}
                {address.length ? <Row label={addressLabel}>{address.map((l, i) => <span key={i} className="a8dc__line">{l}</span>)}</Row> : null}
                {showPo !== false && cd.poNumber ? <Row label={poLabel}>{cd.poNumber}</Row> : null}
            </dl>
        </section>
    )
}

export default A8DeploymentContact
