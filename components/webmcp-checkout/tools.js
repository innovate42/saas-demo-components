const IDLE_TIMEOUT_MS = 10000
const ORDER_TIMEOUT_MS = 60000
const POLL_MS = 50
const MAX_OPTIONS = 60

// Every other method needs the customer: card fields and bank mandates sit in
// the payment provider's own frame, and wallets open their own window.
const AGENT_PAYMENT_TYPES = ["invoice", "saved_payment"]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const tidy = (text) => (text || "").replace(/\s+/g, " ").trim()

const labelOf = (field) => {
  const label = field.labels?.[0]?.cloneNode(true)
  label?.querySelectorAll("select, input, textarea, button").forEach((element) => element.remove())
  return tidy(label?.textContent) || field.getAttribute("aria-label") || field.name
}

const isPayment = (field) => field.name === "paymentType"
const isSecret = (field) => field.type === "password" || /\bcc-/.test(field.autocomplete || "")
const isFillable = (field) =>
  field.name && !isPayment(field) && !isSecret(field) && !["hidden", "submit", "button", "file"].includes(field.type)

const fieldsOf = (element) => [...(element?.elements || [])].filter(isFillable)
const paymentsOf = (element) => [...(element?.elements || [])].filter(isPayment)
const isFilled = (field) => (["checkbox", "radio"].includes(field.type) ? field.checked : field.value !== "")

const describeField = (field) => ({
  name: field.name,
  label: labelOf(field),
  type: field.type === "select-one" ? "select" : field.type,
  required: field.required,
  // The value itself stays in the page: an agent has no need to read back personal details.
  filled: isFilled(field),
  ...(field.type === "radio" && { value: field.value }),
  ...(field.type === "select-one" &&
    field.options.length <= MAX_OPTIONS && {
      options: [...field.options].filter(({ value }) => value).map(({ value, text }) => ({ value, label: tidy(text) }))
    })
})

const describeProblem = (field) => ({ name: field.name, label: labelOf(field), problem: field.validationMessage || "Not valid" })

const problemsIn = (element) => {
  const invalid = [...fieldsOf(element), ...paymentsOf(element)].filter((field) => !field.validity.valid)
  // Radio buttons share a name: one problem per question.
  return invalid.filter((field, index) => invalid.findIndex(({ name }) => name === field.name) === index).map(describeProblem)
}

export const describeCheckout = ({ element, basket }) => {
  const items = (basket.orderItems || []).map((item) => ({
    name: tidy(item.offer?.data?.attributes?.display_name__limio?.replace(/<[^>]+>/g, " ")) || item.offer?.name || "",
    quantity: item.quantity ?? 1
  }))
  const problems = problemsIn(element)
  return {
    items,
    total: items.length ? basket.formattedTotal || "" : "",
    fields: fieldsOf(element).map(describeField),
    payment_methods: paymentsOf(element).map((field) => ({
      id: field.value,
      label: labelOf(field),
      selected: field.checked,
      needs_customer: !AGENT_PAYMENT_TYPES.includes(field.value)
    })),
    problems,
    complete: items.length > 0 && problems.length === 0
  }
}

// Goes through the form's own setter, so prices, tax and the order all follow.
const setField = (form, fields, value) => {
  const [field] = fields
  if (field.disabled) return "This field cannot be changed."
  if (field.type === "checkbox") {
    if (typeof value !== "boolean") return "Use true or false."
    if (field.checked !== value) field.click()
    return field.checked === value ? "" : "Could not be changed."
  }
  if (field.type === "radio") {
    const choice = fields.find((radio) => radio.value === String(value))
    if (!choice) return `Use one of: ${fields.map((radio) => radio.value).join(", ")}.`
    if (!choice.checked) choice.click()
    return ""
  }
  if (!["string", "number"].includes(typeof value)) return "Use text."
  const text = String(value)
  if (field.type === "select-one" && ![...field.options].some((option) => option.value === text)) {
    return field.options.length <= MAX_OPTIONS
      ? `Use one of: ${[...field.options].map((option) => option.value).filter(Boolean).join(", ")}.`
      : `"${text}" is not an option. Countries use two-letter ISO codes, such as GB.`
  }
  form.setFieldValue(field.name, text)
  return ""
}

const text = { type: "string" }
const flag = { type: "boolean" }
const listOf = (properties) => ({ type: "array", items: { type: "object", properties } })
const problemsSchema = listOf({ name: text, label: text, problem: text })
const checkoutSchema = {
  type: "object",
  properties: {
    items: listOf({ name: text, quantity: { type: "number" } }),
    total: text,
    fields: listOf({
      name: text,
      label: text,
      type: text,
      required: flag,
      filled: flag,
      value: text,
      options: listOf({ value: text, label: text })
    }),
    payment_methods: listOf({ id: text, label: text, selected: flag, needs_customer: flag }),
    problems: problemsSchema,
    complete: flag,
    error: { type: "string", description: "Set instead of the rest when the checkout could not be read." }
  }
}

// getState returns the latest { form, isSubmitting, basket, element,
// orderReference, markAgentOrder }. Tools stay registered across renders, so they must not
// capture one render's values.
//
// Expected failures are returned as { error }, not thrown: the browser replaces
// a thrown message with "Tool execution failed", which an agent cannot act on.
export const createTools = (getState, { canPlaceOrder = false } = {}) => {
  let queue = Promise.resolve()
  // Set once an order may exist, so a retry can never place a second one.
  let orderSent = false

  const isBusy = () => getState().basket.basketLoading || getState().isSubmitting
  const waitUntilIdle = async () => {
    const deadline = Date.now() + IDLE_TIMEOUT_MS
    while (isBusy()) {
      if (Date.now() > deadline) return false
      await sleep(POLL_MS)
    }
    return true
  }

  // One change at a time, each on a settled checkout.
  const change = (action) => (input, { signal } = {}) => {
    const result = queue.then(async () => {
      if (!(await waitUntilIdle())) return { error: "The checkout is still busy. Call get_checkout, then try again." }
      // The browser delivers a cancel just after the call starts.
      await sleep(POLL_MS)
      if (signal?.aborted) return { error: "Cancelled. Nothing was changed." }
      return action(input || {})
    })
    queue = result.catch(() => {})
    return result
  }

  // Lets the form re-render: a country can add a state field, for example.
  const settle = async () => {
    await sleep(POLL_MS * 2)
    await waitUntilIdle()
    return { problems: problemsIn(getState().element) }
  }

  const fill = async ({ fields }) => {
    const entries = Object.entries(fields || {})
    if (!entries.length) return { error: "Pass fields as { name: value }. Call get_checkout for the names." }
    // Country first: it decides which other address fields exist.
    entries.sort(([a], [b]) => b.endsWith(".country") - a.endsWith(".country"))
    const rejected = []
    for (const [name, value] of entries) {
      const { form, element } = getState()
      const matches = fieldsOf(element).filter((field) => field.name === name)
      const problem = matches.length ? setField(form, matches, value) : "No such field. Call get_checkout for the names."
      if (problem) rejected.push({ name, problem })
      else if (name.endsWith(".country")) await settle()
    }
    const filled = entries.length - rejected.length
    if (filled) getState().markAgentOrder()
    return { filled, rejected, ...(await settle()) }
  }

  const selectPayment = async ({ payment_method: id }) => {
    const methods = paymentsOf(getState().element)
    const method = methods.find(({ value }) => value === id)
    if (!method) return { error: `No payment method "${id}". Use one of: ${methods.map(({ value }) => value).join(", ") || "none available"}.` }
    if (!method.checked) method.click()
    getState().markAgentOrder()
    const { problems } = await settle()
    return {
      selected: id,
      problems,
      next: AGENT_PAYMENT_TYPES.includes(id)
        ? "No payment details are needed."
        : "The customer must enter their payment details and place the order on the page themselves."
    }
  }

  const placeOrder = async ({ expected_total: expected, customer_confirmed: confirmed }) => {
    if (orderSent) return { error: "An order was already sent from this page. Do not try again: ask the customer to check the page." }
    const { form, element, basket } = getState()
    if (confirmed !== true) return { error: "Not placed. Show the customer the items, total, payment method and terms, and get a clear yes first." }
    const { complete, items, total, problems } = describeCheckout({ element, basket })
    if (!items.length) return { error: "Not placed. The basket is empty." }
    if (tidy(expected) !== tidy(total)) {
      return { error: `Not placed. The total is ${total}, not ${expected || "given"}. Confirm the new total with the customer.` }
    }
    const method = paymentsOf(element).find(({ checked }) => checked)
    if (method && !AGENT_PAYMENT_TYPES.includes(method.value)) {
      return { error: `Not placed. ${labelOf(method)} needs the customer to enter their payment details and place the order themselves.` }
    }
    if (!complete || !form.checkValidity()) return { error: "Not placed. Some details are missing or wrong.", problems }

    let outcome
    const onPlaced = async () => {
      outcome = { placed: true, order_reference: getState().orderReference() || "", total }
      // The page moves on after this. Give the agent time to receive the answer.
      await sleep(POLL_MS * 10)
    }
    const onFailed = async () => {
      outcome = { failed: true }
    }
    form.addAsyncEventListener("postSubmit", onPlaced)
    form.addAsyncEventListener("error", onFailed)
    orderSent = true
    getState().markAgentOrder()
    try {
      form.requestSubmit()
      const deadline = Date.now() + ORDER_TIMEOUT_MS
      let started = false
      let idle = 0
      while (!outcome && Date.now() < deadline) {
        await sleep(POLL_MS)
        if (getState().isSubmitting) {
          started = true
          idle = 0
        } else {
          idle += 1
          // A payment step can stop the submit without an error.
          if (idle > (started ? 5 : 40)) break
        }
      }
      if (outcome?.placed) return outcome
      if (outcome?.failed || !getState().isSubmitting) {
        orderSent = false
        // Let the page show its error. Alerts inside the form are payment notes, not the error.
        await sleep(POLL_MS * 2)
        const { element: current } = getState()
        const alerts = [...(current?.parentElement?.querySelectorAll("[role=alert]") || [])]
        const message = tidy(alerts.find((alert) => !current.contains(alert))?.textContent)
        return { error: `The order was not accepted. ${message || "Ask the customer to look at the message on the page."}` }
      }
      return { error: "No answer yet, and the order may have been placed. Do not try again: ask the customer to check the page." }
    } finally {
      form.removeAsyncEventListener("postSubmit", onPlaced)
      form.removeAsyncEventListener("error", onFailed)
    }
  }

  const tools = [
    {
      name: "get_checkout",
      title: "Get checkout",
      description:
        "Read this checkout: items, total, the fields to fill in, the payment methods, and what is still missing. Says whether a field is filled, never its value.",
      inputSchema: { type: "object", properties: {} },
      outputSchema: checkoutSchema,
      annotations: { readOnlyHint: true },
      execute: async () => {
        if (!(await waitUntilIdle())) return { error: "The checkout is still loading. Try again." }
        return describeCheckout(getState())
      }
    },
    {
      name: "fill_checkout_details",
      title: "Fill in checkout details",
      description:
        "Fill in the customer's details with what they told you. Never guess or invent a value. Tick terms or marketing boxes only after the customer has seen the wording and agreed. This does not place the order.",
      inputSchema: {
        type: "object",
        properties: {
          fields: {
            type: "object",
            description: 'Values by field name from get_checkout, such as { "customerDetails.firstName": "Jo" }. Use true or false for a checkbox.',
            additionalProperties: { type: ["string", "boolean"] }
          }
        },
        required: ["fields"]
      },
      annotations: { readOnlyHint: false },
      execute: change(fill)
    },
    {
      name: "select_payment_method",
      title: "Select payment method",
      description:
        "Choose how the customer pays. Methods with needs_customer true must be completed by the customer on the page. Never ask for card or bank details. This does not take a payment.",
      inputSchema: {
        type: "object",
        properties: { payment_method: { type: "string", description: "A payment method id from get_checkout." } },
        required: ["payment_method"]
      },
      annotations: { readOnlyHint: false },
      execute: change(selectPayment)
    }
  ]

  if (canPlaceOrder) {
    tools.push({
      name: "place_order",
      title: "Place order",
      description:
        "Place the order. This is a real purchase. First show the customer the items, total, payment method and terms, and get a clear yes. Works only when get_checkout says complete and the payment method does not need the customer.",
      inputSchema: {
        type: "object",
        properties: {
          expected_total: { type: "string", description: "The total the customer agreed to, exactly as get_checkout returned it." },
          customer_confirmed: { type: "boolean", description: "True only if the customer said yes to this order in this conversation." }
        },
        required: ["expected_total", "customer_confirmed"]
      },
      annotations: { readOnlyHint: false, consequentialHint: true },
      execute: change(placeOrder)
    })
  }
  return tools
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

// All or nothing, so an agent never sees half a checkout. Returns a function
// that removes the tools again.
export const registerTools = (modelContext, tools) => {
  const controller = new AbortController()
  const { signal } = controller
  Promise.all(tools.map(async (tool) => modelContext.registerTool(tool, { signal }))).catch((error) => {
    if (signal.aborted) return
    controller.abort()
    console.warn("WebMCP checkout: registration failed, so no tools were added. Is the component in the form twice?", error)
  })
  return () => controller.abort()
}
