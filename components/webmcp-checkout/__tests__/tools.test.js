import { createTools, getModelContext, registerTools } from "../tools"

const HTML = `<form name="checkout-form">
  <label for="fn">First name</label><input id="fn" name="customerDetails.firstName" required />
  <label for="em">Email</label><input id="em" name="customerDetails.email" type="email" required />
  <label for="co">Country</label><select id="co" name="deliveryDetails.country" required>
    <option value=""></option><option value="GB">United Kingdom</option><option value="IE">Ireland</option></select>
  <input name="card" autocomplete="cc-number" /><input type="hidden" name="secret" value="x" />
  <label><input type="radio" name="paymentType" value="zuora_card" required />Card</label>
  <label><input type="radio" name="paymentType" value="invoice" required />Invoice</label>
  <label><input type="checkbox" name="customerDetails.terms" required />I agree to the terms</label>
</form>`

const DETAILS = {
  "customerDetails.firstName": "Jo",
  "customerDetails.email": "jo@example.com",
  "deliveryDetails.country": "GB",
  "customerDetails.terms": true
}

// submit(state, listeners) plays the form's part after requestSubmit.
const setup = ({ submit, canPlaceOrder = true } = {}) => {
  document.body.innerHTML = HTML
  const element = document.querySelector("form")
  const listeners = { postSubmit: [], error: [] }
  const state = {
    element,
    isSubmitting: false,
    basket: { basketLoading: false, formattedTotal: "£73.50", orderItems: [{ quantity: 1, offer: { name: "25 issues" } }] },
    orderReference: () => "ORD-1",
    markAgentOrder: jest.fn(),
    form: {
      setFieldValue: jest.fn((name, value) => { element.elements[name].value = value }),
      checkValidity: () => element.checkValidity(),
      requestSubmit: jest.fn(() => submit?.(state, listeners)),
      addAsyncEventListener: (type, listener) => listeners[type].push(listener),
      removeAsyncEventListener: (type, listener) => { listeners[type] = listeners[type].filter((l) => l !== listener) }
    }
  }
  const tools = createTools(() => state, { canPlaceOrder })
  const run = (name, input, options) => tools.find((tool) => tool.name === name).execute(input, options)
  return { state, run, tools, element, listeners }
}

const ready = async (options) => {
  const checkout = setup(options)
  await checkout.run("fill_checkout_details", { fields: DETAILS })
  await checkout.run("select_payment_method", { payment_method: "invoice" })
  return checkout
}
const confirmed = { expected_total: "£73.50", customer_confirmed: true }
const succeed = async (state, listeners) => { for (const listener of listeners.postSubmit) await listener() }

describe("get_checkout", () => {
  it("describes fields, payment methods and what is missing", async () => {
    const { run } = setup()
    const checkout = await run("get_checkout")
    expect(checkout).toMatchObject({ items: [{ name: "25 issues", quantity: 1 }], total: "£73.50", complete: false })
    expect(checkout.fields.map(({ name }) => name)).toEqual(Object.keys(DETAILS))
    expect(checkout.fields[2]).toMatchObject({ label: "Country", type: "select", options: [{ value: "GB", label: "United Kingdom" }, { value: "IE", label: "Ireland" }] })
    expect(checkout.payment_methods).toEqual([
      { id: "zuora_card", label: "Card", selected: false, needs_customer: true },
      { id: "invoice", label: "Invoice", selected: false, needs_customer: false }
    ])
    expect(checkout.problems.map(({ name }) => name)).toEqual([
      "customerDetails.firstName", "customerDetails.email", "deliveryDetails.country", "customerDetails.terms", "paymentType"
    ])
  })

  it("never returns personal details, and is complete once filled", async () => {
    const { run } = await ready()
    const checkout = await run("get_checkout")
    expect(checkout).toMatchObject({ complete: true, problems: [] })
    expect(JSON.stringify(checkout)).not.toContain("jo@example.com")
  })

  it("declares every field it returns", async () => {
    const { run, tools } = setup()
    const { properties } = tools[0].outputSchema
    const checkout = await run("get_checkout")
    expect(Object.keys(properties)).toEqual(expect.arrayContaining(Object.keys(checkout)))
    checkout.fields.forEach((field) => expect(Object.keys(properties.fields.items.properties)).toEqual(expect.arrayContaining(Object.keys(field))))
  })
})

describe("fill_checkout_details", () => {
  it("reports what it rejected and fills in the rest", async () => {
    const { run, state } = setup()
    const result = await run("fill_checkout_details", {
      fields: { "customerDetails.firstName": "Jo", "deliveryDetails.country": "United Kingdom", "customerDetails.terms": "yes", card: "4242", nope: "x" }
    })
    expect(result.filled).toBe(1)
    expect(result.rejected.map(({ name }) => name).sort()).toEqual(["card", "customerDetails.terms", "deliveryDetails.country", "nope"])
    expect(state.form.setFieldValue).toHaveBeenCalledTimes(1)
  })

  it("reports a value the form does not accept", async () => {
    const { run } = setup()
    const { problems } = await run("fill_checkout_details", { fields: { "customerDetails.email": "not an email" } })
    expect(problems.map(({ name }) => name)).toContain("customerDetails.email")
  })

  it("changes nothing when cancelled", async () => {
    const { run, state } = setup()
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 1)
    expect(await run("fill_checkout_details", { fields: DETAILS }, { signal: controller.signal })).toEqual({ error: "Cancelled. Nothing was changed." })
    expect(state.form.setFieldValue).not.toHaveBeenCalled()
  })
})

describe("select_payment_method", () => {
  it("hands card entry to the customer", async () => {
    const { run } = setup()
    expect((await run("select_payment_method", { payment_method: "zuora_card" })).next).toMatch(/customer must enter/)
    expect((await run("select_payment_method", { payment_method: "gold" })).error).toMatch(/zuora_card, invoice/)
  })
})

describe("place_order", () => {
  it("is only offered when switched on", () => {
    expect(setup({ canPlaceOrder: false }).tools.map(({ name }) => name)).not.toContain("place_order")
    expect(setup().tools.find(({ name }) => name === "place_order").annotations.consequentialHint).toBe(true)
  })

  it.each([
    ["without the customer's yes", { expected_total: "£73.50" }, /clear yes/],
    ["when the total changed", { expected_total: "£1.00", customer_confirmed: true }, /total is £73.50/]
  ])("refuses %s", async (_, input, message) => {
    const { run, state } = await ready()
    expect((await run("place_order", input)).error).toMatch(message)
    expect(state.form.requestSubmit).not.toHaveBeenCalled()
  })

  it("refuses card payments and incomplete details", async () => {
    const { run, state } = await ready()
    await run("select_payment_method", { payment_method: "zuora_card" })
    expect((await run("place_order", confirmed)).error).toMatch(/Card needs the customer/)
    await run("select_payment_method", { payment_method: "invoice" })
    await run("fill_checkout_details", { fields: { "customerDetails.terms": false } })
    expect(await run("place_order", confirmed)).toMatchObject({ problems: [{ name: "customerDetails.terms" }] })
    expect(state.form.requestSubmit).not.toHaveBeenCalled()
  })

  it("returns the order reference, and never sends a second order", async () => {
    const { run, state, listeners } = await ready({ submit: succeed })
    const [first, second] = await Promise.all([run("place_order", confirmed), run("place_order", confirmed)])
    expect(first).toEqual({ placed: true, order_reference: "ORD-1", total: "£73.50" })
    expect(second.error).toMatch(/already sent/)
    expect(state.form.requestSubmit).toHaveBeenCalledTimes(1)
    expect(listeners).toEqual({ postSubmit: [], error: [] })
  })

  it("reports a refused order and allows another try", async () => {
    const { run, state, element } = await ready({ submit: (_, listeners) => listeners.error.forEach((listener) => listener()) })
    element.insertAdjacentHTML("afterbegin", '<p role="alert">You will pay by invoice.</p>')
    element.insertAdjacentHTML("afterend", '<p role="alert">Please try again later.</p>')
    expect((await run("place_order", confirmed)).error).toBe("The order was not accepted. Please try again later.")
    await run("place_order", confirmed)
    expect(state.form.requestSubmit).toHaveBeenCalledTimes(2)
  })

  it("notices when a payment step stops the submit silently", async () => {
    const { run } = await ready({
      submit: (state) => {
        state.isSubmitting = true
        setTimeout(() => { state.isSubmitting = false }, 100)
      }
    })
    expect((await run("place_order", confirmed)).error).toMatch(/not accepted/)
  })
})

describe("agent orders", () => {
  it("marks the order only once an agent has changed something", async () => {
    const { run, state } = setup()
    await run("get_checkout")
    await run("fill_checkout_details", { fields: { nope: "x" } })
    await run("select_payment_method", { payment_method: "gold" })
    await run("place_order", {})
    expect(state.markAgentOrder).not.toHaveBeenCalled()
    await run("fill_checkout_details", { fields: { "customerDetails.firstName": "Jo" } })
    expect(state.markAgentOrder).toHaveBeenCalledTimes(1)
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
  it("removes every tool and warns once when one cannot be registered", async () => {
    const warned = jest.spyOn(console, "warn").mockImplementation(() => {})
    const registerTool = jest.fn(async ({ name }) => { if (name === "get_checkout") throw new Error("Duplicate") })
    registerTools({ registerTool }, setup().tools)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(registerTool.mock.calls[0][1].signal.aborted).toBe(true)
    expect(warned).toHaveBeenCalledTimes(1)
    warned.mockRestore()
  })
})
