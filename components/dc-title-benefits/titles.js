// Shared by the DC catalog components (copied into each one — components build independently).
// Title-level data lives on every offer of a title as custom catalog attributes:
//   dc_title__limio (slug), dc_title_name__limio, dc_title_tagline__limio, dc_title_image__limio,
//   dc_title_hero__limio, dc_title_description__limio, dc_title_reasons__limio, dc_title_order__limio
export const attrs = (o) => o?.data?.attributes || {}

export const titleSlug = (o) => {
  const a = attrs(o)
  if (a.dc_title__limio) return a.dc_title__limio
  const product = (o?.data?.products?.[0] || o?.data?.productBundles?.[0]?.product_path || "").replace(/^\/products\//, "")
  return product.replace(/^DC (The )?/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
}

/** [{ slug, name, tagline, image, hero, description, reasons, order, offers[] }] in catalog order. */
export const groupTitles = (offers) => {
  const map = new Map()
  ;(Array.isArray(offers) ? offers : []).forEach((o) => {
    const slug = titleSlug(o)
    if (!slug) return
    const a = attrs(o)
    const t = map.get(slug) || { slug, offers: [] }
    t.name = t.name || a.dc_title_name__limio || slug
    t.tagline = t.tagline || a.dc_title_tagline__limio || ""
    t.image = t.image || a.dc_title_image__limio || ""
    t.hero = t.hero || a.dc_title_hero__limio || ""
    t.description = t.description || a.dc_title_description__limio || ""
    t.reasons = t.reasons || a.dc_title_reasons__limio || ""
    t.reasonsHeading = t.reasonsHeading || a.dc_title_reasons_heading__limio || ""
    t.rating = t.rating || a.dc_title_rating__limio || ""
    t.cutoff = t.cutoff || a.dc_title_cutoff__limio || ""
    t.order = t.order ?? (a.dc_title_order__limio !== undefined ? Number(a.dc_title_order__limio) : undefined)
    t.offers.push(o)
    map.set(slug, t)
  })
  return [...map.values()].sort((x, y) => (x.order ?? 99) - (y.order ?? 99))
}

/** The title named in ?title=, else the first title on the page. */
export const useSelectedTitle = (offers) => {
  const titles = groupTitles(offers)
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("title") : null
  return titles.find((t) => t.slug === q) || titles[0] || null
}

export const priceValue = (o) => Number(attrs(o).price__limio?.[0]?.value || 0)
export const gbp = (n) => `£${Number(n).toFixed(2)}`
export const isAutoRenew = (o) => attrs(o).autoRenew__limio !== false
export const offerOrder = (o) => {
  const n = Number(attrs(o).dc_offer_order__limio)
  return Number.isFinite(n) ? n : 50
}
/** Recommended first, then the catalog's dc_offer_order__limio. */
export const byCatalogOrder = (a, b) => Number(!!attrs(b).recommended__limio) - Number(!!attrs(a).recommended__limio) || offerOrder(a) - offerOrder(b)
/** The renewal amount line, e.g. "Auto-renews at £14.50 every 5 issues. Cancel anytime." */
export const renewalOf = (o) => (attrs(o).checkout_description__limio || "").replace(/<[^>]+>/g, "").trim()
/** "Save 94%" pulled out of the RRP line, if any. */
export const saveOf = (o) => ((attrs(o).detailed_display_price__limio || "").match(/save\s+(\d+%)/i) || [])[1] || ""
export const recommendedFirst = (a, b) => Number(!!attrs(b).recommended__limio) - Number(!!attrs(a).recommended__limio)
