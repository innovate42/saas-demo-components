import { createTools, describeBasket, describeOffer, registerTools, toText } from "../tools"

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
      ...overrides
    },
    getCurrentBasketId: jest.fn(() => null)
  }
  const tools = createTools(() => state)
  const run = (name, input = {}) => tools.find((tool) => tool.name === name).execute(input)
  return { state, run }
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

  it("returns the SDK's error, and the next add still works", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {})
    const { state, run } = setup()
    state.basket.initiateCheckout.mockRejectedValueOnce(new Error("Country not allowed"))
    expect((await run("add_offer_to_basket", { offer_id: "a" })).error).toContain("Country not allowed")
    expect(await run("add_offer_to_basket", { offer_id: "a" })).toHaveProperty("added")
    logged.mockRestore()
  })
})

describe("registerTools", () => {
  it("registers every tool and removes them on cleanup", () => {
    const modelContext = { registerTool: jest.fn(async () => {}) }
    const remove = registerTools(modelContext, createTools(() => ({})))
    expect(modelContext.registerTool.mock.calls.map(([tool]) => tool.name)).toEqual([
      "list_offers",
      "get_basket",
      "add_offer_to_basket"
    ])
    const { signal } = modelContext.registerTool.mock.calls[0][1]
    expect(signal.aborted).toBe(false)
    remove()
    expect(signal.aborted).toBe(true)
  })

  it("warns instead of crashing on a duplicate", async () => {
    const warned = jest.spyOn(console, "warn").mockImplementation(() => {})
    registerTools({ registerTool: async () => { throw new Error("Duplicate tool name") } }, createTools(() => ({})))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(warned).toHaveBeenCalledTimes(3)
    warned.mockRestore()
  })
})
