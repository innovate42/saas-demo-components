import React, { useContext, useEffect, useRef } from "react"
import { getPropsFromPackageJson, useBasket, useComponentProps, useLimioContext } from "@limio/sdk"
import { FormContext } from "@limio/form-context"
import { useStore } from "@limio/shop"
import { setOrderPathStateAction, updateTrackingAction } from "@limio/shop-redux/src/shop/redux"
import packageData from "./package.json"
import { createTools, getModelContext, registerTools } from "./tools"

const defaults = getPropsFromPackageJson(packageData)

const WebMcpCheckout = (subcomponentProps) => {
  const { enabled, allowPlaceOrder, originTrialToken } = { ...defaults, ...useComponentProps(defaults), ...subcomponentProps }
  const { isInPageBuilder } = useLimioContext() || {}
  const basket = useBasket() || {}
  const store = useStore()
  const { form, isSubmitting } = useContext(FormContext) || {}
  const marker = useRef(null)
  const agentHelped = useRef(false)

  const state = useRef()
  useEffect(() => {
    state.current = {
      form,
      isSubmitting,
      basket,
      element: marker.current?.closest("form"),
      orderReference: () => store.getState().order?.order_reference,
      markAgentOrder: () => { agentHelped.current = true }
    }
  })

  // Same marks as an order from Limio's own chat agent. Set when the order is
  // sent, because a basket change can replace the order. Also covers a customer
  // who pays by card after an agent filled in the form.
  useEffect(() => {
    if (!form) return undefined
    const markOrder = async () => {
      if (!agentHelped.current) return
      store.dispatch(setOrderPathStateAction({ path: "initiated_source", value: "agent" }))
      // Keep the campaign that brought the customer here, if there is one.
      if (!store.getState().order?.tracking?.utm_source) {
        store.dispatch(updateTrackingAction({ utm_source: "webmcp", utm_medium: "agent" }))
      }
    }
    form.addAsyncEventListener("submit", markOrder)
    return () => form.removeAsyncEventListener("submit", markOrder)
  }, [form, store])

  const active = enabled !== false && !isInPageBuilder && Boolean(form)
  const canPlaceOrder = allowPlaceOrder === true
  useEffect(() => {
    const modelContext = active && getModelContext(originTrialToken)
    if (!modelContext) return undefined
    return registerTools(modelContext, createTools(() => state.current, { canPlaceOrder }))
  }, [active, canPlaceOrder, originTrialToken])

  // Visitors see nothing. Page Builder needs something to click on.
  return isInPageBuilder ? <p>AI agent checkout tools (WebMCP): not visible on the live page</p> : <span ref={marker} hidden />
}

export default WebMcpCheckout
