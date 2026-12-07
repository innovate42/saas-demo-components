import { useEffect } from "react"
import { useUser, useLimioContext } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"

/*
 * Starts the conversation in the stock in-page chat panel (.lmo-agent-panel) for the
 * customer: fills the composer with the first message — the signed-in email filled
 * in — and clicks Send. The panel is a React-controlled textarea in the light DOM,
 * so the value goes in through the native setter plus an input event, as in
 * ot-onboarding-chat (which does the same for the floating widget's shadow root).
 * Sent once per visit: a reload of the same URL doesn't send it again.
 */

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const waitFor = async (check, timeoutMs, stepMs = 150) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const found = check()
    if (found) return found
    await wait(stepMs)
  }
  return null
}

const sentKey = () => `dc-chat-autostart:${window.location.pathname}${window.location.search}`

const alreadySent = () => {
  try { return window.sessionStorage.getItem(sentKey()) === "1" } catch (e) { return false }
}

const markSent = () => {
  try { window.sessionStorage.setItem(sentKey(), "1") } catch (e) { /* private mode: send anyway */ }
}

const sendToPanel = async (text) => {
  const textarea = await waitFor(() => document.querySelector(".lmo-agent-panel textarea"), 20000)
  if (!textarea) return false
  // Wait for the greeting so the message lands after it, in an idle panel.
  await waitFor(() => !textarea.disabled, 10000)
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set
  if (setter) setter.call(textarea, text)
  else textarea.value = text
  textarea.dispatchEvent(new Event("input", { bubbles: true }))
  const send = await waitFor(() => {
    const panel = textarea.closest(".lmo-agent-panel")
    const button = panel && panel.querySelector('button[aria-label="Send"]')
    return button && !button.disabled ? button : null
  }, 5000, 100)
  if (!send) return false
  send.click()
  return true
}

const DcChatAutostart = () => {
  const {
    messageTemplate = "I've been having issues with my subscription. My email is {email}",
    noEmailMessage = "I've been having issues with my subscription.",
    delayMs = "600",
  } = useStaticProps() || {}
  const { isInPageBuilder } = useLimioContext() || {}
  const user = useUser() || {}
  const email = user?.attributes?.email || ""
  const loaded = user?.loaded !== false

  useEffect(() => {
    if (typeof window === "undefined" || isInPageBuilder || !loaded) return undefined
    const text = email ? messageTemplate.replace(/\{email\}/g, email) : noEmailMessage
    if (!text || alreadySent()) return undefined

    let cancelled = false
    const start = async () => {
      await wait(Number(delayMs) || 0)
      if (cancelled || alreadySent()) return
      if (await sendToPanel(text)) markSent()
    }
    start()
    return () => { cancelled = true }
  }, [email, loaded, messageTemplate, noEmailMessage, delayMs, isInPageBuilder])

  return null
}

export default DcChatAutostart
