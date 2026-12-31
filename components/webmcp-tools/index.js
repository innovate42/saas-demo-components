import React, { useEffect, useRef } from "react"
import { useBasket, useCampaign, useLimioContext } from "@limio/sdk"
import { getCurrentBasketId } from "@limio/shop/src/shop/checkout/basket"
import { useStaticProps } from "./componentStaticProps"
import { createTools, registerTools } from "./tools"

const WebMcpTools = () => {
  const { offers } = useCampaign() || {}
  const basket = useBasket() || {}
  const { isInPageBuilder } = useLimioContext() || {}
  const { enabled } = useStaticProps()

  const state = useRef()
  useEffect(() => {
    state.current = { offers: offers || [], basket, getCurrentBasketId }
  })

  const active = enabled !== false && !isInPageBuilder
  useEffect(() => {
    // Only browsers with WebMCP have document.modelContext.
    if (!active || !document.modelContext?.registerTool) return undefined
    return registerTools(document.modelContext, createTools(() => state.current))
  }, [active])

  // Visitors see nothing. Page Builder needs something to click on.
  return isInPageBuilder ? <p>AI agent tools (WebMCP): not visible on the live page</p> : null
}

export default WebMcpTools
