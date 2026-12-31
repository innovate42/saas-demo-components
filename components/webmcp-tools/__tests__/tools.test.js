jest.mock(
  "@limio/sdk",
  () => ({
    formatDisplayPrice: (text, [{ value }]) => (text || "").replace("{{currencySymbol}}", "£").replace("{{amount}}", value)
  }),
  { virtual: true }
)

import { createTools, describeBasket, describeOffer, getModelContext, registerTools, toText } from "../tools"

const offer = (id, name) => ({
  id,
  data: {
    attributes: {
      display_name__limio: name,
      display_price__limio: "<p>12 weeks for <s>£50.00</s> £20.00</p>",
      offer_features__limio: "<ul><li>Print &amp; digital</li><li>App</li></ul>",
      price__limio: [
        { value: "20.00", currencyCode: "GBP", type: "recurring", repeat_interval: 12, repeat_interval_type: "weeks" }
      ]
    }
  }
})

const setup = (overrides = {}) => {
  const state = {
    offers: [offer("a", "Digital"), offer("b", "Print")],
    basket: {
      orderItems: [],
      basketLoading: false,
      initiateCheckout: jest.fn(async () => ({})),
      addOfferToBasket: jest.fn(async () => {}),
      navigateToCheckout: jest.fn(async () => {}),
      ...overrides
    },
    getCurrentBasketId: jest.fn(() => null),
    loadBasket: jest.fn(async () => {})
  }
  const tools = createTools(() => state)
  const run = (name, input = {}, options) => tools.find((tool) => tool.name === name).execute(input, options)
  return { state, run, tools }
}

describe("descriptions", () => {
  it("labels struck-through prices and decodes rich text", () => {
    expect(toText("<p>12 weeks for <s>£50.00</s> £20.00</p>")).toBe("12 weeks for (was £50.00) £20.00")
    expect(toText("<ul><li>Print &amp; digital</li><li>App</li></ul>")).toBe("Print & digital App")
    expect(toText(undefined)).toBe("")
  })

  it("describes an offer with its display price and charges", () => {
    expect(describeOffer(offer("a", "Digital"))).toMatchObject({
      offer_id: "a",
      name: "Digital",
      price: "12 weeks for (was £50.00) £20.00",
      charges: [{ amount: 20, currency: "GBP", type: "recurring", every: "12 weeks" }]
    })
  })

  it("falls back to data.price and the catalog name", () => {
    const bare = { id: "c", name: "Bare", data: { price: [{ value: 5, currencyCode: "USD", type: "one_off" }] } }
    expect(describeOffer(bare)).toMatchObject({ name: "Bare", charges: [{ amount: 5, currency: "USD", type: "one_off" }] })
  })

  it("fills in price templates", () => {
    const templated = offer("a", "Digital")
    templated.data.attributes.display_price__limio = "<p>{{currencySymbol}}{{amount}} a month</p>"
    expect(describeOffer(templated).price).toBe("£20.00 a month")
  })

  it("passes on where and how the offer is sold", () => {
    const restricted = offer("a", "Digital")
    Object.assign(restricted.data.attributes, {
      allowed_countries__limio: ["GB", "IE"],
      autoRenew__limio: false,
      is_gift__limio: true,
      ai_description__limio: "<p>Best for new readers</p>"
    })
    expect(describeOffer(restricted)).toMatchObject({
      countries: ["GB", "IE"],
      auto_renews: false,
      is_gift: true,
      ai_description: "Best for new readers"
    })
    expect(describeOffer(offer("a", "Digital"))).toMatchObject({ countries: [], is_gift: false })
    expect(describeOffer(offer("a", "Digital"))).not.toHaveProperty("auto_renews")
  })

  it("leaves out an amount that is not a number", () => {
    const external = { id: "c", name: "External", data: { price: [{ currencyCode: "USD", type: "recurring" }] } }
    expect(describeOffer(external).charges[0].amount).toBeUndefined()
  })

  it("describes a basket, and an empty one has no total", () => {
    const orderItems = [{ id: "i1", quantity: 2, offer: offer("a", "Digital"), price: { amount: 40, currency: "GBP" } }]
    expect(describeBasket({ orderItems, formattedTotal: "£40.00" })).toMatchObject({
      items: [{ item_id: "i1", offer_id: "a", name: "Digital", quantity: 2, amount: 40, currency: "GBP" }],
      total: "£40.00"
    })
    expect(describeBasket({ orderItems: [], formattedTotal: "£0.00" })).toEqual({ items: [], total: "" })
  })
})

describe("add_offer_to_basket", () => {
  it("starts a basket when there is none", async () => {
    const { state, run } = setup()
    expect(await run("add_offer_to_basket", { offer_id: "a" })).toMatchObject({ added: { offer_id: "a", quantity: 1 } })
    expect(state.basket.initiateCheckout).toHaveBeenCalledWith({
      order: { orderItems: [{ offer: state.offers[0], quantity: 1 }] }
    })
    expect(state.basket.addOfferToBasket).not.toHaveBeenCalled()
  })

  it("adds to the existing basket", async () => {
    const { state, run } = setup()
    state.getCurrentBasketId.mockReturnValue("basket-1")
    await run("add_offer_to_basket", { offer_id: "b" })
    expect(state.basket.addOfferToBasket).toHaveBeenCalledWith({ offer: state.offers[1], quantity: 1 })
    expect(state.basket.initiateCheckout).not.toHaveBeenCalled()
  })

  it("puts two simultaneous adds in one basket", async () => {
    const { state, run } = setup()
    state.basket.initiateCheckout.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      state.getCurrentBasketId.mockReturnValue("basket-1")
    })
    await Promise.all([run("add_offer_to_basket", { offer_id: "a" }), run("add_offer_to_basket", { offer_id: "b" })])
    expect(state.basket.initiateCheckout).toHaveBeenCalledTimes(1)
    expect(state.basket.addOfferToBasket).toHaveBeenCalledTimes(1)
  })

  it("waits for a basket operation the customer started", async () => {
    const { state, run } = setup({ basketLoading: true })
    const result = run("add_offer_to_basket", { offer_id: "a" })
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(state.basket.initiateCheckout).not.toHaveBeenCalled()
    state.basket.basketLoading = false
    expect(await result).toHaveProperty("added")
  })

  it.each([["nope"], [undefined]])("returns a readable error for offer_id %s", async (offer_id) => {
    const { state, run } = setup()
    expect((await run("add_offer_to_basket", { offer_id })).error).toMatch(/No offer with offer_id.*list_offers/)
    expect(state.basket.initiateCheckout).not.toHaveBeenCalled()
  })

  it.each([
    ["a gift to a basket with a subscription", "gift", "a"],
    ["a subscription to a basket with a gift", "a", "gift"]
  ])("does not add %s", async (_, adding, existing) => {
    const { state, run } = setup()
    const gift = offer("gift", "Gift")
    gift.data.attributes.is_gift__limio = true
    state.offers.push(gift)
    state.basket.orderItems = [{ id: "i1", offer: state.offers.find(({ id }) => id === existing) }]
    expect((await run("add_offer_to_basket", { offer_id: adding })).error).toMatch(/gift needs an order of its own/)
    expect(state.basket.addOfferToBasket).not.toHaveBeenCalled()
  })

  it("adds nothing when cancelled while waiting, and the next add still works", async () => {
    const { state, run } = setup({ basketLoading: true })
    const controller = new AbortController()
    const result = run("add_offer_to_basket", { offer_id: "a" }, { signal: controller.signal })
    controller.abort()
    state.basket.basketLoading = false
    expect(await result).toEqual({ error: "Cancelled. Nothing was added." })
    expect(state.basket.initiateCheckout).not.toHaveBeenCalled()
    expect(await run("add_offer_to_basket", { offer_id: "a" })).toHaveProperty("added")
  })

  it("adds nothing when the cancel arrives just after the call", async () => {
    const { state, run } = setup()
    const controller = new AbortController()
    const result = run("add_offer_to_basket", { offer_id: "a" }, { signal: controller.signal })
    setTimeout(() => controller.abort(), 1)
    expect(await result).toEqual({ error: "Cancelled. Nothing was added." })
    expect(state.basket.initiateCheckout).not.toHaveBeenCalled()
  })

  it("returns the SDK's error, and the next add still works", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {})
    const { state, run } = setup()
    state.basket.initiateCheckout.mockRejectedValueOnce(new Error("Country not allowed"))
    expect((await run("add_offer_to_basket", { offer_id: "a" })).error).toContain("Country not allowed")
    expect(await run("add_offer_to_basket", { offer_id: "a" })).toHaveProperty("added")
    logged.mockRestore()
  })
})

describe("a basket saved from an earlier page", () => {
  const withSaved = (saved) => {
    const checkout = setup()
    checkout.state.getCurrentBasketId.mockReturnValue("basket-1")
    checkout.state.loadBasket.mockImplementation(async () => { checkout.state.basket.orderItems = [{ id: "i1", offer: saved }] })
    return checkout
  }

  it("is loaded by get_basket, once", async () => {
    const { state, run } = withSaved(offer("a", "Digital"))
    expect((await run("get_basket")).items).toHaveLength(1)
    await run("get_basket")
    expect(state.loadBasket).toHaveBeenCalledTimes(1)
  })

  it("counts for the gift rule", async () => {
    const gift = offer("gift", "Gift")
    gift.data.attributes.is_gift__limio = true
    const { state, run } = withSaved(offer("a", "Digital"))
    state.offers.push(gift)
    expect((await run("add_offer_to_basket", { offer_id: "gift" })).error).toMatch(/gift needs an order of its own/)
  })

  it("is not reported as empty when it cannot be read", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {})
    const { state, run } = withSaved()
    state.loadBasket.mockRejectedValue(new Error("500"))
    expect((await run("get_basket")).error).toMatch(/could not be read/)
    logged.mockRestore()
  })
})

describe("go_to_checkout", () => {
  it("answers first, then opens checkout", async () => {
    const { state, run } = setup({ orderItems: [{ id: "i1", offer: offer("a", "Digital") }] })
    expect(await run("go_to_checkout")).toMatchObject({ opening: "checkout" })
    expect(state.basket.navigateToCheckout).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(state.basket.navigateToCheckout).toHaveBeenCalledTimes(1)
  })

  it("stays put with an empty basket", async () => {
    const { run } = setup()
    expect((await run("go_to_checkout")).error).toMatch(/basket is empty/)
  })
})

describe("getModelContext", () => {
  const tokens = () => [...document.head.querySelectorAll('meta[http-equiv="origin-trial"]')].map(({ content }) => content)
  afterEach(() => {
    delete document.modelContext
    document.head.innerHTML = ""
  })

  it("adds the trial token once, and nothing without one", () => {
    expect(getModelContext("")).toBeUndefined()
    expect(tokens()).toEqual([])
    getModelContext(" abc ")
    getModelContext("abc")
    expect(tokens()).toEqual(["abc"])
  })

  it("leaves a browser that already has WebMCP alone", () => {
    document.modelContext = { registerTool: () => {} }
    expect(getModelContext("abc")).toBe(document.modelContext)
    expect(tokens()).toEqual([])
  })
})

describe("registerTools", () => {
  it("registers every tool and removes them on cleanup", () => {
    const modelContext = { registerTool: jest.fn(async () => {}) }
    const remove = registerTools(modelContext, createTools(() => ({})))
    expect(modelContext.registerTool.mock.calls.map(([tool]) => tool.name)).toEqual([
      "list_offers",
      "get_basket",
      "add_offer_to_basket",
      "go_to_checkout"
    ])
    const { signal } = modelContext.registerTool.mock.calls[0][1]
    expect(signal.aborted).toBe(false)
    remove()
    expect(signal.aborted).toBe(true)
  })

  it("removes every tool and warns once when one cannot be registered", async () => {
    const warned = jest.spyOn(console, "warn").mockImplementation(() => {})
    const registerTool = jest.fn(async ({ name }) => {
      if (name === "get_basket") throw new Error("Duplicate tool name")
    })
    registerTools({ registerTool }, createTools(() => ({})))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(registerTool.mock.calls[0][1].signal.aborted).toBe(true)
    expect(warned).toHaveBeenCalledTimes(1)
    warned.mockRestore()
  })
})

describe("output schemas", () => {
  it("declare every field the read tools return", async () => {
    const { state, run, tools } = setup()
    const schema = (name) => tools.find((tool) => tool.name === name).outputSchema.properties
    state.offers[0].data.attributes.autoRenew__limio = true
    const [described] = (await run("list_offers")).offers
    expect(Object.keys(schema("list_offers").offers.items.properties)).toEqual(expect.arrayContaining(Object.keys(described)))
    state.basket.orderItems = [{ id: "i1", offer: state.offers[0], price: { amount: 20, currency: "GBP" } }]
    const basket = await run("get_basket")
    expect(Object.keys(schema("get_basket"))).toEqual(expect.arrayContaining(Object.keys(basket)))
    expect(Object.keys(schema("get_basket").items.items.properties)).toEqual(expect.arrayContaining(Object.keys(basket.items[0])))
  })
})
