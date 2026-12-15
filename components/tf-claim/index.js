import React, { useEffect, useRef } from "react"
import * as LimioSDK from "@limio/sdk"
import * as CheckoutSDK from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"

/*
 * tf-claim: links an anonymous (guest) checkout to the customer's login, with
 * nothing on screen. Same mechanism as dc-order-complete + dc-claim (DC Thomson
 * demo), minus the "Link a subscription" UI.
 *
 * mode "remember" (order-complete page, anonymous auth): reads this order's
 * subscription numbers from the guest session, saves them in localStorage and
 * adds ?claim=… to every link to the account page.
 * mode "claim" (account page, signed in): takes numbers from ?claim= and
 * localStorage, calls claimSubscriptionOwnership() for each one the customer
 * doesn't own yet, then reloads so the plan shows. The claim matches on the
 * signed-in email, so sign up with the email used at checkout.
 */

const KEY = "tf-claim"
const valid = (n) => typeof n === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(n)
const readStore = () => {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]").filter(valid) } catch (e) { return [] }
}
const writeStore = (names) => {
  try { names.length ? localStorage.setItem(KEY, JSON.stringify(names)) : localStorage.removeItem(KEY) } catch (e) {}
}

const Remember = ({ accountPath }) => {
  const { useCheckoutSelector } = CheckoutSDK.useCompleteCheckoutSession?.() || {}
  const order = useCheckoutSelector?.((s) => s?.order) || {}
  const { subscriptions = [] } = LimioSDK.useSubscriptions?.() || {}

  useEffect(() => {
    const items = (order?.orderItems || []).filter((i) => i?.offer)
    // The guest login can be reused by this browser, so keep only subscriptions
    // created around this order for one of its offers (as dc-order-complete does).
    const orderPaths = new Set(items.map((i) => i.offer.path).filter(Boolean))
    const since = order?.orderDate ? new Date(order.orderDate).getTime() - 10 * 60 * 1000 : 0
    const subs = subscriptions || []
    const fromOrder = subs.filter((x) => {
      const created = new Date(x?.created || 0).getTime()
      const paths = (x?.offers || []).map((e) => e?.data?.offer?.path).filter(Boolean)
      return (!since || created >= since) && (!orderPaths.size || paths.some((p) => orderPaths.has(p)))
    })
    const recent = subs.filter((x) => !since || new Date(x?.created || 0).getTime() >= since)
    const mine = fromOrder.length ? fromOrder : recent.length ? recent : subs
    const refs = Array.from(new Set(mine.map((x) => x?.name).filter(valid)))
    if (!refs.length) return
    writeStore(refs)

    const tag = () => {
      document.querySelectorAll("a[href]").forEach((a) => {
        try {
          const u = new URL(a.getAttribute("href"), window.location.href)
          if (u.origin !== window.location.origin || u.pathname.replace(/\/$/, "") !== accountPath.replace(/\/$/, "")) return
          u.searchParams.set("claim", refs.join(","))
          a.setAttribute("href", u.pathname + u.search + u.hash)
        } catch (e) {}
      })
    }
    tag()
    // The "Go to my account" button navigates by script, not a link: send it with the claim too.
    const onClick = (e) => {
      const el = e.target?.closest?.("button, a")
      if (!el || el.tagName === "A") return
      const label = (el.textContent || "").toLowerCase()
      if (!/account/.test(label)) return
      e.preventDefault()
      e.stopPropagation()
      window.location.href = `${accountPath}?claim=${encodeURIComponent(refs.join(","))}`
    }
    document.addEventListener("click", onClick, true)
    const mo = new MutationObserver(tag)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { document.removeEventListener("click", onClick, true); mo.disconnect() }
  }, [subscriptions, order?.orderDate, accountPath])

  return null
}

const Claim = () => {
  const user = LimioSDK.useUser?.() || {}
  const { subscriptions } = LimioSDK.useSubscriptions?.() || {}
  const signedIn = !!(user?.attributes?.email || user?.loginStatus === "logged-in" || user?.loginStatus === "LOGGED_IN")
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current || !signedIn) return
    const params = new URLSearchParams(window.location.search)
    const fromUrl = (params.get("claim") || "").split(",").map((s) => s.trim()).filter(valid)
    const names = Array.from(new Set([...fromUrl, ...readStore()]))
    if (!names.length) return
    const fn = LimioSDK.claimSubscriptionOwnership
    if (typeof fn !== "function") { console.error("tf-claim: claimSubscriptionOwnership is not in this SDK"); return }
    ran.current = true
    const owned = (n) => (subscriptions || []).some((s) => s?.name === n || s?.reference === n)
    ;(async () => {
      let linked = 0
      const left = []
      for (const n of names) {
        if (owned(n)) continue
        try { await fn(n); linked++ } catch (e) { left.push(n); console.warn("tf-claim: could not link", n, e?.message || e) }
      }
      // Keep only failures for a retry (e.g. signed in with a different email). Clear the rest.
      writeStore(left)
      if (fromUrl.length) params.delete("claim")
      const qs = params.toString()
      const clean = window.location.pathname + (qs ? `?${qs}` : "")
      if (linked) window.location.replace(clean)
      else if (fromUrl.length) window.history.replaceState(null, "", clean)
    })()
  }, [signedIn, subscriptions])

  return null
}

const TfClaim = () => {
  const p = useStaticProps() || {}
  const accountPath = p.accountPath || "/tomferry-account"
  return p.mode === "remember" ? <Remember accountPath={accountPath} /> : <Claim />
}

export default TfClaim
