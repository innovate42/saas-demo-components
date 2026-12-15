// Tom Ferry change plan: the subscription's switch options (the current offer's upgrade
// and downgrade offers), split by a toggle into "Upgrade tier" (another tier) and
// "Change billing frequency" (same tier, other cadence). Choosing one adds it to the
// update_subscription basket and goes to the update-details review page, the same
// as the built-in update-subscription-offers.
import React, { useMemo, useState, useEffect } from "react"
import { useBasket, useCampaign, useLimioContext, useSubscriptions, sanitiseHTML } from "@limio/sdk"
import { useCheckout } from "@limio/internal-checkout-sdk"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

const subIdFromUrl = () => {
  if (typeof window === "undefined") return ""
  return new URLSearchParams(window.location.search).get("subId") || ""
}

// Active, non-discount offer on the subscription (same logic as tf-portal-home)
const getCurrentOffer = (sub) => {
  const now = Date.now()
  const active = (sub?.offers || [])
    .filter((o) => !o?.data?.end || new Date(o.data.end).getTime() >= now)
    .filter((o) => !o?.data?.start || new Date(o.data.start).getTime() <= now)
    .sort((a, b) => new Date(a?.data?.start) - new Date(b?.data?.start))
  const current = active.find((o) => o?.data?.record_subtype !== "discount")
  return current?.data?.offer || sub?.data?.offer
}

const norm = (p = "") => decodeURIComponent(String(p)).replace(/\+/g, " ").trim().toLowerCase()
const attrs = (o) => o?.data?.attributes || {}
const tierOf = (o) => String(attrs(o).display_name__limio || "").trim()
const imageOf = (o) =>
  (o?.data?.attachments || o?.attachments || []).find((x) => String(x?.type || "").startsWith("image") && x?.url)
const Html = ({ html, className }) =>
  <div className={className} dangerouslySetInnerHTML={{ __html: html ? sanitiseHTML(html) : "" }} />

// Signed-in pages on this tenant are built without their offers, so offer details are
// loaded from public pages that carry them (the published page data, same origin).
const loadOffersFrom = async (routes) => {
  const out = []
  for (const route of routes) {
    try {
      const path = "/" + route.replace(/^\/+|\/+$/g, "") + "/"
      const html = await (await fetch(path, { credentials: "same-origin" })).text()
      const m = html.match(/\/__v\/[^"'\s]+?\/(?=static\/|page-data\/)/)
      const prefix = m ? m[0] : "/"
      const res = await fetch(prefix + "page-data" + path + "page-data.json", { credentials: "same-origin" })
      if (!res.ok) continue
      const json = await res.json()
      out.push(...(json?.result?.pageContext?.offers || []))
    } catch (e) {
      console.warn("tf-change-plan: could not load offers from", route, e)
    }
  }
  return out
}

const PREVIEW = {
  id: "preview",
  data: { attributes: { display_name__limio: "Elite", display_price__limio: "<p>Monthly $1,299 /mo</p>", offer_features__limio: "<p>48 Annual Coaching Sessions</p>" } },
}

const TfChangePlan = () => {
  const {
    heading, subheading, tierLabel, frequencyLabel, currentLabel, ctaLabel, emptyTier, emptyFrequency, checkoutUrl, accountUrl,
    mode, tierOrder, downgradeHeading, downgradeSubheading, emptyDowngrade, offerSourcePages,
  } = useStaticProps()
  // "downgrade" (prop or ?view=downgrade): only lower tiers, no toggle. Used from the cancel survey.
  const downgrade = mode === "downgrade" || (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "downgrade")
  const ranks = String(tierOrder || "Core,Elite,Team").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
  const rankOf = (o) => {
    const n = tierOf(o).toLowerCase()
    const i = ranks.findIndex((t) => n === t || n.startsWith(t + " ") || n.startsWith(t))
    return i < 0 ? 99 : i
  }
  const { isInPageBuilder } = useLimioContext() || {}
  const { offers: pageOffers = [] } = useCampaign() || {}
  const [extraOffers, setExtraOffers] = useState([])
  useEffect(() => {
    if (isInPageBuilder || typeof window === "undefined") return
    const routes = String(offerSourcePages || "").split(",").map((r) => r.trim()).filter(Boolean)
    if (!routes.length) return
    let cancelled = false
    loadOffersFrom(routes).then((xs) => { if (!cancelled) setExtraOffers(xs) })
    return () => { cancelled = true }
  }, [offerSourcePages, isInPageBuilder])
  const offers = useMemo(() => {
    const seen = new Set()
    return [...pageOffers, ...extraOffers].filter((o) => o?.id && !seen.has(o.id) && seen.add(o.id))
  }, [pageOffers, extraOffers])
  const { subscriptions = [] } = useSubscriptions() || {}
  const { selectOfferForSubscriptionUpdate, navigateToCheckout, initiateCheckout } = useBasket() || {}
  const { useCheckoutSelector } = useCheckout?.() || {}
  const order = useCheckoutSelector ? useCheckoutSelector((state) => state?.order) : null

  const subId = subIdFromUrl() || order?.forSubscription?.id || ""
  const sub = useMemo(() => {
    const live = subscriptions.filter((s) => String(s?.status || "").toLowerCase() === "active")
    return subscriptions.find((s) => s.id === subId) || live[0] || subscriptions[0]
  }, [subscriptions, subId])
  const current = getCurrentOffer(sub)

  const { tierOptions, freqOptions } = useMemo(() => {
    if (isInPageBuilder && !current) return { tierOptions: [PREVIEW], freqOptions: [] }
    const byPath = new Map(offers.map((o) => [norm(o?.data?.path || o?.path), o]))
    const byId = new Map(offers.map((o) => [o.id, o]))
    // Switch lists come from the offer as published on this page (so catalog edits apply to
    // existing subscribers); the copy saved on the subscription at purchase is the fallback.
    const switchRefs = (o) => [...(attrs(o).upgrade_offers__limio || []), ...(attrs(o).downgrade_offers__limio || [])]
    const live = byPath.get(norm(current?.data?.path || current?.path)) || byId.get(current?.id)
    const refs = switchRefs(live).length ? switchRefs(live) : switchRefs(current)
    const seen = new Set()
    const list = refs
      .map((r) => byPath.get(norm(r?.path)) || byId.get(r?.id))
      .filter((o) => o && !seen.has(o.id) && seen.add(o.id))
    const mine = tierOf(current).toLowerCase()
    if (downgrade) {
      // Lower tiers on the subscription's switch lists, else every lower-tier plan on the page
      const lower = (xs) => xs.filter((o) => rankOf(o) < rankOf(current))
      const listed = lower(list)
      const fallback = lower(offers).filter((o) => !/event/i.test(o?.data?.name || o?.name || ""))
      return { tierOptions: listed.length ? listed : fallback, freqOptions: [] }
    }
    return {
      tierOptions: list.filter((o) => tierOf(o).toLowerCase() !== mine),
      freqOptions: list.filter((o) => tierOf(o).toLowerCase() === mine),
    }
  }, [current, offers, isInPageBuilder, downgrade])

  const [tab, setTab] = useState("")
  useEffect(() => {
    if (!tab && (tierOptions.length || freqOptions.length)) setTab(tierOptions.length ? "tier" : "frequency")
  }, [tierOptions.length, freqOptions.length, tab])
  const active = tab || "tier"
  const shown = active === "tier" ? tierOptions : freqOptions

  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const choose = async (offer) => {
    if (busy || isInPageBuilder) return
    setBusy(offer.id)
    setError("")
    try {
      if (order?.order_type !== "update_subscription" || order?.forSubscription?.id !== sub?.id) {
        if (!sub?.id || !initiateCheckout) throw new Error("no subscription to update")
        await initiateCheckout({ order: { order_type: "update_subscription", forSubscription: { id: sub.id } } })
      }
      await selectOfferForSubscriptionUpdate({ orderItemActionType: "add", offer, type: offer.record_type || "offer", quantity: 1 })
      await navigateToCheckout({ journey: { checkout: attrs(offer).update_configuration__limio || checkoutUrl } })
    } catch (e) {
      console.error("tf-change-plan: could not start the change", e)
      setError("Sorry, we couldn't start that change. Please try again.")
      setBusy("")
    }
  }

  const currentImage = imageOf(current)

  return (
    <section className="tfcp">
      <header className="tfcp__head">
        <h1 className="tfcp__title">{downgrade ? downgradeHeading : heading}</h1>
        {(downgrade ? downgradeSubheading : subheading) ? <p className="tfcp__sub">{downgrade ? downgradeSubheading : subheading}</p> : null}
        {downgrade ? null : <div className="tfcp__toggle" role="tablist">
          {[["tier", tierLabel], ["frequency", frequencyLabel]].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={active === id}
              className={`tfcp__tab${active === id ? " is-active" : ""}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>}
      </header>

      <div className="tfcp__body">
        <aside className="tfcp__current">
          <div className="tfcp__current-label">{currentLabel}</div>
          {current ? (
            <div className="tfcp__slot">
              {currentImage ? <img className="tfcp__current-img" src={currentImage.url} alt={tierOf(current)} />
                : <div className="tfcp__current-name">{tierOf(current)}</div>}
            </div>
          ) : <p className="tfcp__muted">We couldn't find an active coaching plan.</p>}
          <Html className="tfcp__current-price" html={attrs(current).display_price__limio} />
          <Html className="tfcp__current-detail" html={attrs(current).detailed_display_price__limio} />
          <div className="tfcp__slot tfcp__slot--cta">
            {accountUrl ? <a className="tfcp__back" href={accountUrl}>← Back to my account</a> : null}
          </div>
          <Html className="tfcp__current-features" html={attrs(current).offer_features__limio} />
        </aside>

        <div className="tfcp__options">
          {shown.length ? (
            <div className="tfcp__grid">
              {shown.map((o) => {
                const img = imageOf(o)
                return (
                  <article key={o.id} className="tfcp__card">
                    <div className="tfcp__card-label">{downgrade || active !== "tier" ? "Switch to" : "Upgrade to"}</div>
                    <div className="tfcp__slot">
                      {img ? <img className="tfcp__card-img" src={img.url} alt={tierOf(o)} /> : <h3 className="tfcp__card-name">{tierOf(o)}</h3>}
                    </div>
                    <Html className="tfcp__card-price" html={attrs(o).display_price__limio} />
                    <Html className="tfcp__card-detail" html={attrs(o).detailed_display_price__limio} />
                    <div className="tfcp__slot tfcp__slot--cta">
                      <button type="button" className="tfcp__cta" disabled={!!busy} onClick={() => choose(o)}>
                        {busy === o.id ? "One moment…" : ctaLabel}
                      </button>
                    </div>
                    <Html className="tfcp__card-features" html={attrs(o).offer_features__limio} />
                  </article>
                )
              })}
            </div>
          ) : (
            <p className="tfcp__empty">{downgrade ? emptyDowngrade : active === "tier" ? emptyTier : emptyFrequency}</p>
          )}
          {error ? <p className="tfcp__error" role="alert">{error}</p> : null}
        </div>
      </div>
    </section>
  )
}

export default TfChangePlan
