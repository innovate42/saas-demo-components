type Any = Record<string, any>

const unitOf = (type: unknown) =>
  String(type || "")
    .toLowerCase()
    .replace(/s$/, "")

const span = (n: number, unit: string) => (n === 1 ? unit : `${n} ${unit}s`)

const money = (n: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n)

export const addInterval = (from: Date, n: number, unit: string) => {
  const d = new Date(from)
  if (unit === "day") d.setDate(d.getDate() + n)
  else if (unit === "week") d.setDate(d.getDate() + n * 7)
  else {
    const dayOfMonth = d.getDate()
    d.setDate(1)
    d.setMonth(d.getMonth() + (unit === "year" ? n * 12 : n))
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    d.setDate(Math.min(dayOfMonth, lastDay))
  }
  return d
}

export const describeCharges = (item: Any, today: Date) => {
  const attributes = item?.offer?.data?.attributes || {}
  const [first, second] = (attributes.price__limio || []).filter((s: Any) => s.type === "recurring")
  if (!first || attributes.autoRenew__limio === false) return null

  const currency = first.currencyCode || "USD"
  const quantity = Number(item.quantity) || 1
  const priceOf = (s: Any) => money(Number(s.value) * quantity, currency)
  const everyOf = (s: Any) => `every ${span(Number(s.repeat_interval) || 1, unitOf(s.repeat_interval_type))}`
  const interval = Number(first.repeat_interval) || 1
  const unit = unitOf(first.repeat_interval_type)
  const count = Number(first.repeat_count) || 0
  const lineTotal = item.orderLineItem?.lineItemTotal

  const ongoing = second || first
  const remainingIntro =
    second && count > 1 ? `${priceOf(first)} ${everyOf(first)} for the first ${span(count * interval, unit)}, then ` : ""

  return {
    key: item.id,
    name: item.name || "",
    today: lineTotal == null ? priceOf(first) : money(Number(lineTotal), currency),
    then: `${remainingIntro}${priceOf(ongoing)} ${everyOf(ongoing)}`,
    next: addInterval(today, interval, unit)
  }
}
