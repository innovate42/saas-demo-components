import * as React from "react"
import { useComponentProps, getPropsFromPackageJson, useBasket, useLimioContext } from "@limio/sdk"
import { useCheckout } from "@limio/internal-checkout-sdk"
import packageData from "./package.json"
import { describeCharges } from "./charges"

type Props = Record<string, any>

// The subcomponent build drops CSS imports, so the styles ship inline.
const CSS = `
body.lmb .lmo .tf-cs { width: 100% !important; margin: 16px 0 0 !important; padding: 12px 0 0 !important; border-top: 1px solid #dedede !important; color: #000 !important; font-size: 14px !important; }
body.lmb .lmo .tf-cs__heading { display: flex !important; align-items: baseline !important; gap: 6px 16px !important; flex-wrap: wrap !important; cursor: pointer !important; list-style: none !important; font-weight: 600 !important; }
body.lmb .lmo .tf-cs__heading::-webkit-details-marker { display: none !important; }
body.lmb .lmo .tf-cs__title::after { content: "" !important; display: inline-block !important; width: 6px !important; height: 6px !important; margin: 0 0 3px 8px !important; border-right: 2px solid #707070 !important; border-bottom: 2px solid #707070 !important; transform: rotate(45deg) !important; }
body.lmb .lmo .tf-cs[open] .tf-cs__title::after { margin-bottom: 0 !important; transform: rotate(-135deg) !important; }
body.lmb .lmo .tf-cs__price { margin-left: auto !important; text-align: right !important; }
body.lmb .lmo .tf-cs__body { padding: 12px 0 0 !important; }
body.lmb .lmo .tf-cs__name { margin: 0 0 4px !important; font-size: 14px !important; font-weight: 600 !important; }
body.lmb .lmo .tf-cs dl { margin: 0 0 10px !important; }
body.lmb .lmo .tf-cs__row { display: flex !important; justify-content: space-between !important; gap: 16px !important; padding: 2px 0 !important; font-size: 14px !important; }
body.lmb .lmo .tf-cs__row dt { margin: 0 !important; font-weight: 400 !important; color: #707070 !important; }
body.lmb .lmo .tf-cs__row dd { margin: 0 !important; font-weight: 400 !important; text-align: right !important; }
body.lmb .lmo .tf-cs__closing { margin: 0 !important; font-size: 13px !important; color: #707070 !important; }
`

const SampleItem = {
  id: "sample",
  name: "Core",
  quantity: 1,
  offer: {
    data: {
      attributes: {
        price__limio: [
          { type: "recurring", value: "374.50", currencyCode: "USD", repeat_interval: 1, repeat_interval_type: "month", repeat_count: 1 },
          { type: "recurring", value: "749.00", currencyCode: "USD", repeat_interval: 1, repeat_interval_type: "month", repeat_count: 0 }
        ]
      }
    }
  }
}

function TfChargeSummary(reactProps: Partial<Props>): React.JSX.Element | null {
  const defaults = getPropsFromPackageJson(packageData) as Props
  const hookProps = useComponentProps<Props>(defaults)
  const props: Props = { ...defaults, ...hookProps, ...reactProps }
  const basket: any = useBasket() || {}
  const { isInPageBuilder }: any = useLimioContext() || {}
  const { useCheckoutSelector }: any = useCheckout({ redirectOnFailure: false }) || {}
  const checkoutItems = useCheckoutSelector ? useCheckoutSelector((s: any) => s.order?.orderItems) : null

  const items: any[] = checkoutItems?.length ? checkoutItems : basket.basketItems || basket.orderItems || []
  const shown = items.length || !isInPageBuilder ? items : [SampleItem]
  const today = new Date()
  const charges = shown.map((item) => describeCharges(item, today)).filter((charge) => charge !== null)
  if (!charges.length) return null

  return (
    <details className={["tf-cs", props.fieldClassName].filter(Boolean).join(" ")} data-testid="tf-charge-summary">
      <summary className="tf-cs__heading">
        <span className="tf-cs__title">{props.title}</span>
        {/* The recurring price stays visible when the section is closed. */}
        <span className="tf-cs__price">{charges.map((charge) => charge.then).join(" + ")}</span>
      </summary>
      <style>{CSS}</style>
      <div className="tf-cs__body">
      {charges.map((charge) => (
        <React.Fragment key={charge.key}>
          <p className="tf-cs__name">{charge.name}</p>
          <dl>
            <div className="tf-cs__row">
              <dt>{props.todayLabel}</dt>
              <dd>{charge.today}</dd>
            </div>
            <div className="tf-cs__row">
              <dt>{props.thenLabel}</dt>
              <dd>{charge.then}</dd>
            </div>
            <div className="tf-cs__row">
              <dt>{props.nextLabel}</dt>
              <dd>{charge.next.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</dd>
            </div>
          </dl>
        </React.Fragment>
      ))}
      <p className="tf-cs__closing">{props.closing}</p>
      </div>
    </details>
  )
}

export default TfChargeSummary
