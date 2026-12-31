import React, { useContext, useEffect, useRef } from "react"
import { getPropsFromPackageJson, useBasket, useComponentProps, useLimioContext } from "@limio/sdk"
import { FormContext } from "@limio/form-context"
import { useStore } from "@limio/shop"
import packageData from "./package.json"
import { createTools, registerTools } from "./tools"

const defaults = getPropsFromPackageJson(packageData)

const WebMcpCheckout = (subcomponentProps) => {
  const { enabled, allowPlaceOrder } = { ...defaults, ...useComponentProps(defaults), ...subcomponentProps }
  const { isInPageBuilder } = useLimioContext() || {}
  const basket = useBasket() || {}
  const store = useStore()
  const { form, isSubmitting } = useContext(FormContext) || {}
  const marker = useRef(null)

  const state = useRef()
  useEffect(() => {
    state.current = {
      form,
      isSubmitting,
      basket,
      element: marker.current?.closest("form"),
      orderReference: () => store.getState().order?.order_reference
    }
  })

  const active = enabled !== false && !isInPageBuilder && Boolean(form)
  const canPlaceOrder = allowPlaceOrder === true
  useEffect(() => {
    // Only browsers with WebMCP have document.modelContext.
    if (!active || !document.modelContext?.registerTool) return undefined
    return registerTools(document.modelContext, createTools(() => state.current, { canPlaceOrder }))
  }, [active, canPlaceOrder])

  // Visitors see nothing. Page Builder needs something to click on.
  return isInPageBuilder ? <p>AI agent checkout tools (WebMCP): not visible on the live page</p> : <span ref={marker} hidden />
}

export default WebMcpCheckout
