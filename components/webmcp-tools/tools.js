const IDLE_TIMEOUT_MS = 10000
const POLL_MS = 50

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

const describeCharge = (charge) => ({
  amount: Number(charge.value),
  currency: charge.currencyCode,
  type: charge.type,
  ...(charge.repeat_interval && {
    every: `${charge.repeat_interval} ${charge.repeat_interval_type}`
  })
})

const offerName = (offer) => toText(offer?.data?.attributes?.display_name__limio) || offer?.name || ""

export const describeOffer = (offer) => {
  const attributes = offer.data?.attributes || {}
  const charges = attributes.price__limio?.length ? attributes.price__limio : offer.data?.price || []
  return {
    offer_id: offer.id,
    name: offerName(offer),
    price: toText(attributes.display_price__limio),
    price_details: toText(attributes.detailed_display_price__limio),
    charges: charges.map(describeCharge),
    description: toText(attributes.display_description__limio),
    features: toText(attributes.offer_features__limio),
    group: attributes.group__limio || ""
  }
}

export const describeBasket = ({ orderItems, formattedTotal }) => {
  const items = (orderItems || []).map((item) => ({
    item_id: item.id,
    offer_id: item.offer?.id,
    name: offerName(item.offer) || item.name || "",
    quantity: item.quantity ?? 1,
    price: toText(item.price?.summary?.headline),
    amount: item.price?.amount,
    currency: item.price?.currency
  }))
  return { items, total: items.length ? formattedTotal || "" : "" }
}

// getState returns the latest { offers, basket, getCurrentBasketId }. Tools stay
// registered across renders, so they must not capture one render's values.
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

  const addOffer = async (offerId) => {
    const offer = getState().offers.find(({ id }) => id === offerId)
    if (!offer) {
      return { error: `No offer with offer_id "${offerId}" on this page. Call list_offers for the valid ids.` }
    }
    if (!(await waitUntilIdle())) {
      return { error: "The basket is still busy. Call get_basket, then try again." }
    }

    const { basket, getCurrentBasketId } = getState()
    try {
      if (basket.orderItems?.length || getCurrentBasketId()) {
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
      next: "Call get_basket for the updated basket. The customer completes the checkout themselves."
    }
  }

  return [
    {
      name: "list_offers",
      title: "List offers",
      description:
        "List the offers for sale on this page, with names, prices and the offer_id that add_offer_to_basket needs.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => ({ offers: getState().offers.map(describeOffer) })
    },
    {
      name: "get_basket",
      title: "Get basket",
      description: "Read the customer's current basket: items, quantities, prices and total.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => {
        if (!(await waitUntilIdle())) return { error: "The basket is still loading. Try again." }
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
      execute: (input) => {
        const result = queue.then(() => addOffer(input?.offer_id))
        queue = result.catch(() => {})
        return result
      }
    }
  ]
}

// Returns a function that removes the tools again.
export const registerTools = (modelContext, tools) => {
  const controller = new AbortController()
  tools.forEach(async (tool) => {
    try {
      await modelContext.registerTool(tool, { signal: controller.signal })
    } catch (error) {
      if (!controller.signal.aborted) {
        console.warn(`WebMCP tools: could not register ${tool.name}. Is the component on the page twice?`, error)
      }
    }
  })
  return () => controller.abort()
}
