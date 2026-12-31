import { formatDisplayPrice } from "@limio/sdk"

const IDLE_TIMEOUT_MS = 10000
const POLL_MS = 50
const LEAVE_DELAY_MS = 300

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Catalog copy is rich text. Struck-through prices are labelled, so an agent
// cannot read "£50.00 £20.00" and quote the old price.
export const toText = (html) => {
  if (!html) return ""
  const marked = String(html)
    .replace(/<(s|del|strike)\b[^>]*>(.*?)<\/\1>/gis, "(was $2)")
    .replace(/<br\s*\/?>|<\/(p|li|div|h[1-6])>/gi, " $&")
  const doc = new DOMParser().parseFromString(marked, "text/html")
  return doc.body.textContent.replace(/\s+/g, " ").trim()
}

// Output schemas promise a number, and NaN would reach the agent as null.
const toAmount = (value) => (value == null || value === "" || Number.isNaN(Number(value)) ? undefined : Number(value))

const describeCharge = (charge) => ({
  amount: toAmount(charge.value),
  currency: charge.currencyCode,
  type: charge.type,
  ...(charge.repeat_interval && {
    every: `${charge.repeat_interval} ${charge.repeat_interval_type}`
  })
})

const offerName = (offer) => toText(offer?.data?.attributes?.display_name__limio) || offer?.name || ""

const isGift = (offer) => Boolean(offer?.data?.attributes?.is_gift__limio)

export const describeOffer = (offer) => {
  const attributes = offer.data?.attributes || {}
  const charges = attributes.price__limio?.length ? attributes.price__limio : offer.data?.price || []
  // Display prices can be templates such as "{{currencySymbol}}{{amount}} a month".
  const priceText = (text) => toText(charges.length ? formatDisplayPrice(text, charges) : text)
  return {
    offer_id: offer.id,
    name: offerName(offer),
    price: priceText(attributes.display_price__limio),
    price_details: priceText(attributes.detailed_display_price__limio),
    charges: charges.map(describeCharge),
    description: toText(attributes.display_description__limio),
    features: toText(attributes.offer_features__limio),
    ai_description: toText(attributes.ai_description__limio),
    group: attributes.group__limio || "",
    countries: attributes.allowed_countries__limio || [],
    is_gift: isGift(offer),
    ...(typeof attributes.autoRenew__limio === "boolean" && { auto_renews: attributes.autoRenew__limio })
  }
}

export const describeBasket = ({ orderItems, formattedTotal }) => {
  const items = (orderItems || []).map((item) => ({
    item_id: item.id,
    offer_id: item.offer?.id,
    name: offerName(item.offer) || item.name || "",
    quantity: item.quantity ?? 1,
    price: toText(item.price?.summary?.headline),
    amount: toAmount(item.price?.amount),
    currency: item.price?.currency
  }))
  return { items, total: items.length ? formattedTotal || "" : "" }
}

const text = { type: "string" }
const chargeSchema = {
  type: "object",
  properties: { amount: { type: "number" }, currency: text, type: text, every: text }
}
const offersSchema = {
  type: "object",
  properties: {
    offers: {
      type: "array",
      items: {
        type: "object",
        properties: {
          offer_id: text,
          name: text,
          price: text,
          price_details: text,
          charges: { type: "array", items: chargeSchema },
          description: text,
          features: text,
          ai_description: { type: "string", description: "The seller's guidance for AI agents. Prefer it over description." },
          group: text,
          countries: {
            type: "array",
            items: text,
            description: "ISO codes of the countries this offer is sold in. Empty means no restriction."
          },
          is_gift: { type: "boolean", description: "Bought for someone else, in an order of its own." },
          auto_renews: { type: "boolean" }
        },
        required: ["offer_id", "name"]
      }
    }
  },
  required: ["offers"]
}
const basketSchema = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          item_id: text,
          offer_id: text,
          name: text,
          quantity: { type: "number" },
          price: text,
          amount: { type: "number" },
          currency: text
        }
      }
    },
    total: text,
    error: { type: "string", description: "Set instead of items and total when the basket could not be read." }
  }
}

// getState returns the latest { offers, basket, getCurrentBasketId, loadBasket }.
// Tools stay registered across renders, so they must not capture one render's values.
//
// Expected failures are returned as { error }, not thrown: the browser replaces
// a thrown message with "Tool execution failed", which an agent cannot act on.
export const createTools = (getState) => {
  let queue = Promise.resolve()

  // The SDK throws when two basket operations overlap.
  const waitUntilIdle = async () => {
    const deadline = Date.now() + IDLE_TIMEOUT_MS
    while (getState().basket.basketLoading) {
      if (Date.now() > deadline) return false
      await sleep(POLL_MS)
    }
    return true
  }

  // Fills in the basket saved from an earlier page or visit.
  const loadSavedBasket = async () => {
    const { basket, getCurrentBasketId, loadBasket } = getState()
    if (basket.orderItems?.length || !getCurrentBasketId()) return
    await loadBasket()
    await sleep(POLL_MS)
  }

  const goToCheckout = async (signal) => {
    if (!(await waitUntilIdle())) return { error: "The basket is still busy. Try again." }
    await loadSavedBasket()
    // The browser delivers a cancel just after the call starts.
    await sleep(POLL_MS)
    if (signal?.aborted) return { error: "Cancelled. Still on this page." }
    const { basket } = getState()
    if (!basket.orderItems?.length) return { error: "The basket is empty. Add an offer first." }
    // Leaves after the answer has gone out: the page cannot reply once it is gone.
    setTimeout(() => {
      Promise.resolve(basket.navigateToCheckout()).catch((error) => console.error("WebMCP tools: could not open checkout", error))
    }, LEAVE_DELAY_MS)
    return { opening: "checkout", next: "Wait for the checkout page to load, then list its tools again. If it has none, the customer completes it themselves." }
  }

  const addOffer = async (offerId, signal) => {
    const offer = getState().offers.find(({ id }) => id === offerId)
    if (!offer) {
      return { error: `No offer with offer_id "${offerId}" on this page. Call list_offers for the valid ids.` }
    }
    if (!(await waitUntilIdle())) {
      return { error: "The basket is still busy. Call get_basket, then try again." }
    }

    try {
      await loadSavedBasket()
    } catch (error) {
      // The basket may be gone. The SDK handles that when the add is refused.
      console.warn("WebMCP tools: could not load the saved basket", error)
    }
    // The browser delivers a cancel just after the call starts.
    await sleep(POLL_MS)

    const { basket, getCurrentBasketId } = getState()
    const items = basket.orderItems || []
    if (items.length && (isGift(offer) || items.some((item) => isGift(item.offer)))) {
      return { error: "Not added. A gift needs an order of its own, so it cannot share a basket with other offers. Ask the customer to check out or empty the basket first." }
    }
    // Last point where cancelling is safe: past here the request is on its way.
    if (signal?.aborted) return { error: "Cancelled. Nothing was added." }
    try {
      if (items.length || getCurrentBasketId()) {
        await basket.addOfferToBasket({ offer, quantity: 1 })
      } else {
        await basket.initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
      }
    } catch (error) {
      console.error("WebMCP tools: add to basket failed", error)
      return { error: `The offer may not have been added: ${error?.message || "unknown error"}. Call get_basket to check.` }
    }
    // Let React commit the new basket, so a get_basket straight after sees it.
    await sleep(POLL_MS)
    await waitUntilIdle()
    return {
      added: { offer_id: offer.id, name: offerName(offer), quantity: 1 },
      next: "Call get_basket for the updated basket, or go_to_checkout when the customer is ready."
    }
  }

  return [
    {
      name: "list_offers",
      title: "List offers",
      description:
        "List the offers for sale on this page, with names, prices and the offer_id that add_offer_to_basket needs. Only suggest offers sold in the customer's country: ask for it if you do not know it.",
      inputSchema: { type: "object", properties: {} },
      outputSchema: offersSchema,
      annotations: { readOnlyHint: true },
      execute: async () => ({ offers: getState().offers.map(describeOffer) })
    },
    {
      name: "get_basket",
      title: "Get basket",
      description: "Read the customer's current basket: items, quantities, prices and total.",
      inputSchema: { type: "object", properties: {} },
      outputSchema: basketSchema,
      annotations: { readOnlyHint: true },
      execute: async () => {
        if (!(await waitUntilIdle())) return { error: "The basket is still loading. Try again." }
        try {
          await loadSavedBasket()
        } catch (error) {
          console.error("WebMCP tools: could not load the saved basket", error)
          return { error: "The customer has a saved basket, but it could not be read. Try again." }
        }
        return describeBasket(getState().basket)
      }
    },
    {
      name: "add_offer_to_basket",
      title: "Add offer to basket",
      description:
        "Add one unit of an offer to the customer's basket. Each call adds another unit. This does not place an order or take a payment.",
      inputSchema: {
        type: "object",
        properties: {
          offer_id: { type: "string", description: "The offer_id of an offer returned by list_offers." }
        },
        required: ["offer_id"]
      },
      annotations: { readOnlyHint: false },
      execute: (input, { signal } = {}) => {
        const result = queue.then(() => addOffer(input?.offer_id, signal))
        queue = result.catch(() => {})
        return result
      }
    },
    {
      name: "go_to_checkout",
      title: "Go to checkout",
      description: "Leave this page and open the checkout with the current basket. Ask the customer first. This does not place an order.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: false },
      execute: (input, { signal } = {}) => {
        const result = queue.then(() =>
          goToCheckout(signal).catch((error) => ({ error: `Checkout could not be opened: ${error?.message || "unknown error"}` }))
        )
        queue = result
        return result
      }
    }
  ]
}

// WebMCP is a Chrome origin trial: without the visitor's own flag, Chrome only
// offers it on sites with a trial token. Chrome reads the token as soon as it
// is in the head (it ignores one in the body).
export const getModelContext = (originTrialToken) => {
  const token = (originTrialToken || "").trim()
  if (!document.modelContext && token && !document.head.querySelector('meta[data-webmcp="token"]')) {
    const meta = document.createElement("meta")
    meta.httpEquiv = "origin-trial"
    meta.content = token
    meta.dataset.webmcp = "token"
    document.head.append(meta)
  }
  return document.modelContext?.registerTool ? document.modelContext : undefined
}

// All or nothing: an agent that can add to the basket but not read it is worse
// than no tools. Returns a function that removes the tools again.
export const registerTools = (modelContext, tools) => {
  const controller = new AbortController()
  const { signal } = controller
  Promise.all(tools.map(async (tool) => modelContext.registerTool(tool, { signal }))).catch((error) => {
    if (signal.aborted) return
    controller.abort()
    console.warn("WebMCP tools: registration failed, so no tools were added. Is the component on the page twice?", error)
  })
  return () => controller.abort()
}
