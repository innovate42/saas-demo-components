import React, { useEffect, useRef } from "react"
import { useBasket, useCampaign, useLimioContext } from "@limio/sdk"
import { useStore } from "@limio/shop"
import { setBasketAction } from "@limio/shop-redux/src/shop/redux"
import { getCurrentBasketId } from "@limio/shop/src/shop/checkout/basket"
import { getFrontendBasketStateRequest } from "@limio/shop/src/shop/helpers/postRequests.ts"
import { useStaticProps } from "./componentStaticProps"
import { createTools, registerTools } from "./tools"

const WebMcpTools = () => {
  const { offers } = useCampaign() || {}
  const basket = useBasket() || {}
  const { isInPageBuilder } = useLimioContext() || {}
  const { enabled } = useStaticProps()
  const store = useStore()

  // Only checkout pages load the saved basket. Elsewhere the page knows its id
  // but shows it as empty until something is added.
  const loadBasket = async () => {
    const saved = await getFrontendBasketStateRequest(getCurrentBasketId())
    if (!saved?.completed) store.dispatch(setBasketAction(saved))
  }

  const state = useRef()
  useEffect(() => {
    state.current = { offers: offers || [], basket, getCurrentBasketId, loadBasket }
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
