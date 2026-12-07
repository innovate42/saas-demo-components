import * as React from "react"
import { useComponentProps, getPropsFromPackageJson, useBasket, useLimioContext } from "@limio/sdk"
import { useCheckout } from "@limio/internal-checkout-sdk"
import packageData from "./package.json"

// "You acknowledge that you will be charged …" right above the order button, so the
// customer sees what they'll pay now, what it renews at and how often, before they commit.
// Per auto-renewing item:
// - now: the checkout's line total (orderLineItem.lineItemTotal, after any promo code),
//   else price__limio × quantity;
// - for: the first term in issues where the offer's text says so ("5 issues"), else the
//   first term ("1 month");
// - then: the renewal price and period from display_description__limio ("then £14.50 every
//   5 issues …"), else the first price and the term.
// "See renewal details" at the end of the closing sentence opens a breakdown per item:
// due today, auto-renewal price, how often, first auto-renewal date, cooling-off.
// One-off (autoRenew__limio false) and gift items are left out; none renewing = nothing shown.
// In the page builder (no basket) it shows a sample line, so editors can see the DMCCA wording.

type Props = Record<string, any>

// Styles ship inline (the subcomponent build drops CSS imports), scoped under
// body.lmb .lmo with !important so the platform's !important layer does not win.
const CSS = `
body.lmb .lmo .dc-cs { display: block !important; width: 100% !important; margin: 4px 0 16px !important; font-size: 14px !important; line-height: 1.5 !important; color: inherit !important; }
body.lmb .lmo .dc-cs p { margin: 0 0 6px !important; }
body.lmb .lmo .dc-cs ul { margin: 0 0 6px !important; padding-left: 20px !important; list-style: disc !important; }
body.lmb .lmo .dc-cs li { margin: 0 0 2px !important; list-style: disc !important; }
body.lmb .lmo .dc-cs__name { font-weight: 600 !important; }
body.lmb .lmo .dc-cs__toggle { all: unset !important; cursor: pointer !important; font-weight: 600 !important; text-decoration: underline !important; text-underline-offset: 3px !important; color: inherit !important; white-space: nowrap !important; }
body.lmb .lmo .dc-cs__toggle:focus-visible { outline: 3px solid rgba(40, 51, 114, 0.35) !important; outline-offset: 2px !important; }
body.lmb .lmo .dc-cs__panel { margin: 10px 0 0 !important; padding: 12px 14px !important; border: 1px solid rgba(0, 0, 0, .12) !important; border-radius: 8px !important; display: grid !important; gap: 10px !important; }
body.lmb .lmo .dc-cs__block { margin: 0 !important; padding: 0 0 8px !important; border-bottom: 1px solid rgba(0, 0, 0, .1) !important; }
body.lmb .lmo .dc-cs__block:last-of-type { border-bottom: 0 !important; padding-bottom: 0 !important; }
body.lmb .lmo .dc-cs__row { display: flex !important; justify-content: space-between !important; gap: 12px !important; padding: 2px 0 !important; }
body.lmb .lmo .dc-cs__row dt { margin: 0 !important; font-weight: 400 !important; }
body.lmb .lmo .dc-cs__row dd { margin: 0 !important; font-weight: 600 !important; text-align: right !important; }
body.lmb .lmo .dc-cs__note { margin: 0 !important; font-size: 12.5px !important; opacity: .8 !important; }
`

const A = (item: any) => item?.offer?.data?.attributes || {}
const money = (n: number, currency = "GBP") => {
  if (!isFinite(n)) return ""
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(n)
  } catch (e) {
    return `£${Number(n).toFixed(2)}`
  }
}
const unitOf = (t: any) => String(t?.type || "").toLowerCase().replace(/s$/, "")
const span = (t: any) => {
  const n = Number(t?.length)
  const u = unitOf(t)
  return n && u ? `${n} ${u}${n === 1 ? "" : "s"}` : ""
}
const every = (t: any) => {
  const n = Number(t?.length)
  const u = unitOf(t)
  if (!n || !u) return ""
  return n === 1 ? `every ${u}` : `every ${n} ${u}s`
}
const addTerm = (from: Date, t: any) => {
  const n = Number(t?.length)
  const u = unitOf(t)
  if (!n || !u) return null
  const d = new Date(from)
  if (u === "month") d.setMonth(d.getMonth() + n)
  else if (u === "year") d.setFullYear(d.getFullYear() + n)
  else if (u === "week") d.setDate(d.getDate() + n * 7)
  else if (u === "day") d.setDate(d.getDate() + n)
  else return null
  return d
}
const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "")
const renews = (item: any) => {
  const a = A(item)
  return !!item?.offer && a.autoRenew__limio !== false && !a.is_gift__limio && !a.is_redeem_gift__limio
}

const lineFor = (item: any, line: any, p: Props, today: Date) => {
  const a = A(item)
  const qty = Number(item.quantity) || 1
  const charge = (a.price__limio || [])[0] || {}
  const currency = line?.currency || charge.currencyCode || "GBP"
  const lineTotal = Number(line?.lineItemTotal)
  const now = line && line.lineItemTotal != null && isFinite(lineTotal) ? lineTotal : Number(charge.value) * qty
  const text = String(a.display_description__limio || "")
  const price = Number((text.match(/[£$€]\s?([\d.,]+)/) || [])[1]?.replace(",", ""))
  const renewal = (isFinite(price) && price > 0 ? price : Number(charge.value)) * qty
  // "every 5 issues", "every month", "every 12 issues"
  const period = (text.match(/every\s+((\d+\s+)?(issues?|weeks?|months?|years?))/i) || [])[1] || ""
  const term = a.term__limio || null
  const firstTerm = a.initial_term__limio || term
  const sameTerm = !a.initial_term__limio || span(a.initial_term__limio) === span(term)
  const issues = /issue/i.test(period) && sameTerm ? period.replace(/^every\s+/i, "") : ""
  const forWhat = issues ? (/^\d/.test(issues) ? issues : `1 ${issues}`) : span(firstTerm) || "the first term"
  const thenEvery = period ? `every ${period}` : every(term)
  const title = a.dc_title_name__limio || item?.offer?.data?.products?.[0]?.replace?.(/^\/products\/(DC )?(The )?/, "") || item?.name || ""
  return {
    key: item.id || item.offer?.path,
    name: String(p.itemName || "{title} subscription").split("{title}").join(title).trim(),
    sentence: `${money(now, currency)} for ${forWhat} and then ${money(renewal, currency)} ${thenEvery}`.trim(),
    today: money(now, currency),
    renewal: money(renewal, currency),
    often: every(term),
    from: day(addTerm(today, firstTerm)),
    cooling: a.subscription_cooling_off_acquisition__limio
  }
}

// Page-builder preview only: a typical subscription line.
const SAMPLE = (p: Props, today: Date) => ({
  key: "sample",
  name: String(p.itemName || "{title} subscription").split("{title}").join("Beano"),
  sentence: "£1.00 for 5 issues and then £14.50 every 5 issues",
  today: "£1.00",
  renewal: "£14.50",
  often: "every 5 weeks",
  from: day(addTerm(today, { length: 5, type: "weeks" })),
  cooling: { period: 14, type: "days" }
})

function DcChargeSummary(reactProps: Partial<Props>): React.JSX.Element | null {
  const defaults = getPropsFromPackageJson(packageData) as Props
  const hookProps = useComponentProps<Props>(defaults)
  const p: Props = { ...defaults, ...hookProps, ...(reactProps || {}) }
  const basket: any = useBasket() || {}
  const { useCheckoutSelector }: any = useCheckout({ redirectOnFailure: false }) || {}
  const fromCheckout = useCheckoutSelector ? useCheckoutSelector((s: any) => s.order?.orderItems) : null
  const [open, setOpen] = React.useState(false)

  const items: any[] =
    (Array.isArray(fromCheckout) && fromCheckout.length && fromCheckout) ||
    (Array.isArray(basket.basketItems) && basket.basketItems.length && basket.basketItems) ||
    (Array.isArray(basket.orderItems) && basket.orderItems) ||
    []
  const lineOf = (i: any) => i.orderLineItem || (Array.isArray(fromCheckout) && fromCheckout.find((c: any) => c.id === i.id)?.orderLineItem) || null
  const today = new Date()
  const ctx: any = useLimioContext() || {}
  let lines = items.filter((i) => !i.parentId && renews(i)).map((i) => lineFor(i, lineOf(i), p, today))
  if (!lines.length && ctx.isInPageBuilder) lines = [SAMPLE(p, today)]
  if (!lines.length) return null

  const windows = lines.map((l) => l.cooling).filter((w) => w && Number(w.period) > 0).sort((x, y) => Number(x.period) - Number(y.period))
  const shortest = windows[0]
  const unit = shortest ? String(shortest.type || "days").replace(/s$/, "") : ""
  const coolingOff = shortest && p.coolingOffText ? String(p.coolingOffText).split("{{period}}").join(`${shortest.period} ${unit}${Number(shortest.period) === 1 ? "" : "s"}`) : ""

  const toggle = (
    <button type="button" className="dc-cs__toggle" aria-expanded={open} aria-controls="dc-cs-panel" onClick={() => setOpen((v) => !v)}>
      {open ? p.hideLabel : p.showLabel}
    </button>
  )
  const many = lines.length > 1

  return (
    <div className={["dc-cs", p.fieldClassName].filter(Boolean).join(" ")} data-testid="dc-charge-summary">
      <style>{CSS}</style>
      {many ? (
        <>
          <p>{p.intro}:</p>
          <ul>
            {lines.map((l) => (
              <li key={l.key}>
                <span className="dc-cs__name">{l.name}:</span> {l.sentence}.
              </li>
            ))}
          </ul>
          <p>
            {p.closingMany} {toggle}
          </p>
        </>
      ) : (
        <p>
          {p.intro} {lines[0].sentence}. {p.closingOne} {toggle}
        </p>
      )}
      {open && (
        <div id="dc-cs-panel" className="dc-cs__panel">
          {lines.map((l) => (
            <dl key={l.key} className="dc-cs__block">
              {many && <dt className="dc-cs__name">{l.name}</dt>}
              <div className="dc-cs__row"><dt>{p.todayLabel}</dt><dd>{l.today}</dd></div>
              <div className="dc-cs__row"><dt>{p.renewalLabel}</dt><dd>{l.renewal}</dd></div>
              {l.often && <div className="dc-cs__row"><dt>{p.oftenLabel}</dt><dd>{l.often}</dd></div>}
              {l.from && <div className="dc-cs__row"><dt>{p.fromLabel}</dt><dd>{l.from}</dd></div>}
            </dl>
          ))}
          {p.termsText && <p className="dc-cs__note">{p.termsText}</p>}
          {coolingOff && <p className="dc-cs__note">{coolingOff}</p>}
        </div>
      )}
    </div>
  )
}

export default DcChargeSummary
