// @flow
/*
 * Tells the site chat who is signed in, for a member agent that can look the fan up.
 * The chat embed has no API for passing context yet, so the first time the member opens
 * the chat we post a short intro for them through the widget's own composer.
 */
import { useEffect } from "react"

const SENT_KEY = "lmo_chat_intro"
// The chat resumes a conversation for 24 hours, so send the intro once a day per email
const RESEND_AFTER_MS = 24 * 60 * 60 * 1000

function alreadySent(email) {
  try {
    const sent = JSON.parse(window.localStorage.getItem(SENT_KEY) || "{}")
    return sent.email === email && Date.now() - sent.at < RESEND_AFTER_MS
  } catch {
    return false
  }
}

function markSent(email) {
  try {
    window.localStorage.setItem(SENT_KEY, JSON.stringify({ email, at: Date.now() }))
  } catch {}
}

// The composer lives in #limio-chat's open shadow root; set the value the way React
// expects, then press its send button
function deliver(text) {
  const root = document.getElementById("limio-chat")?.shadowRoot
  const textarea = root?.querySelector('div[role="dialog"] textarea')
  const send = textarea?.parentElement?.querySelector("button")
  if (!textarea || !send) return false
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set
  if (!setValue) return false
  setValue.call(textarea, text)
  textarea.dispatchEvent(new Event("input", { bubbles: true }))
  setTimeout(() => send.click(), 50)
  return true
}

export function useChatIntro({ enabled, email, message }) {
  useEffect(() => {
    if (!enabled || !email || !message || typeof window === "undefined") return undefined
    const text = message.replace("{email}", email)
    let timer = null
    let off = null
    let tries = 0
    const onOpen = () => {
      if (alreadySent(email)) return
      // Give the panel a moment to mount before typing into it
      setTimeout(() => {
        if (!alreadySent(email) && deliver(text)) markSent(email)
      }, 400)
    }
    // The widget loads after the page, so wait for window.LimioChat (up to 10 seconds)
    const attach = () => {
      const chat = window.LimioChat
      if (chat && typeof chat.on === "function") {
        off = chat.on("open", onOpen)
        return
      }
      tries += 1
      if (tries < 40) timer = setTimeout(attach, 250)
    }
    attach()
    return () => {
      clearTimeout(timer)
      if (typeof off === "function") off()
    }
  }, [enabled, email, message])
}
