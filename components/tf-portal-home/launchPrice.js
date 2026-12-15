// The launch price a subscriber is on, from what the SDK already returns for the subscription:
// the next scheduled payment (billing's own amount, e.g. £4.99 with the launch coupon) against
// the plan's price. Only for subscriptions that started on a launch offer (promo_code__c on any
// of their offers: the coupon stays on the subscription after a plan change, so an upgrade is
// discounted too), and not while a plan change waits for the next renewal (then the next
// payment is the new plan's price, not a discount). The full price starts the launch period
// (promo_period__c, e.g. "6 months") after the subscription started. Null when there's no
// launch price or it has ended.

const UNITS = { day: "day", days: "day", week: "week", weeks: "week", month: "month", months: "month", year: "year", years: "year" }

const addPeriod = (date, n, unit) => {
  const d = new Date(date)
  if (unit === "year") d.setFullYear(d.getFullYear() + n)
  else if (unit === "week") d.setDate(d.getDate() + 7 * n)
  else if (unit === "day") d.setDate(d.getDate() + n)
  else d.setMonth(d.getMonth() + n)
  return d
}

// Mirrors SDK getNextSchedule: earliest active schedule with a future date
export const nextScheduleOf = (sub) => {
  const now = Date.now()
  return (sub?.schedule || [])
    .filter((s) => ["active", "pending", "pending-external"].includes(s?.status))
    .filter((s) => s?.data?.date && new Date(s.data.date).getTime() > now)
    .sort((a, b) => new Date(a.data.date) - new Date(b.data.date))[0]
}

export const launchPriceFor = (sub, offer) => {
  const full = Number(offer?.data?.attributes?.price__limio?.[0]?.value)
  const price = Number(nextScheduleOf(sub)?.data?.amount)
  if (!full || !price || !(price < full)) return null

  const now = Date.now()
  const offers = sub?.offers || []
  const pendingChange = offers.some((o) => o?.data?.record_subtype !== "discount" && o?.data?.start && new Date(o.data.start).getTime() > now)
  if (pendingChange) return null

  const launchOffer = [offer, ...offers.map((o) => o?.data?.offer)].find((o) => o?.data?.attributes?.promo_code__c)
  if (!launchOffer) return null

  const m = /(\d+)\s*([a-z]+)/i.exec(launchOffer.data.attributes.promo_period__c || "")
  const unit = m && UNITS[m[2].toLowerCase()]
  const start = sub?.data?.startDate || sub?.startDate
  const fullFrom = unit && start ? addPeriod(start, Number(m[1]), unit) : null
  if (fullFrom && fullFrom.getTime() <= now) return null
  return { price, full, fullFrom }
}

// "/ month" from the plan's recurring charge
export const periodOf = (offer) => {
  const charges = offer?.data?.attributes?.price__limio || []
  const charge = charges.find((c) => c.type === "recurring") || charges[0]
  const unit = UNITS[charge?.repeat_interval_type]
  if (!unit) return ""
  const n = Number(charge.repeat_interval) || 1
  return n === 1 ? `/ ${unit}` : `/ ${n} ${unit}s`
}

// Fills {price}, {full} and {date}; without a date, the note stops before " from {date}"
export const fillLaunchNote = (template, launch, fmtAmount, fmtDate) => {
  let t = String(template || "")
  if (!launch.fullFrom) t = t.replace(/\s*from \{date\}/, "").replace("{date}", "")
  return t
    .replace("{price}", fmtAmount(launch.price))
    .replace("{full}", fmtAmount(launch.full))
    .replace("{date}", fmtDate(launch.fullFrom))
}
