import React, { useState } from "react"
import { useBasket, useCampaign, sanitiseHTML } from "@limio/sdk"
import { getCurrentBasketId } from "@limio/shop/src/shop/checkout/basket"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, useCountry, groupTitles, titleSlug, attrs, priceValue, gbp, isGiftOffer, servesCountry, leadOffer, Skeleton } from "./titles"
import "./index.css"

/*
 * "Pairs well with" row for the selected title (?title=), for the bottom of a
 * title page, above dc-basket-bar.
 *
 * What it shows comes from the offers, in Limio's own Cross-sell section:
 * - "Cross-sell offers" (cross_sell_offers__limio) on any offer of the title.
 *   Pick the exact offers to suggest, e.g. Puzzler → Puzzler Collection UK 3
 *   Issues and Killer Sudoku UK 3 Issues. Every offer of the title counts, in
 *   order, so it can live on just the title's main offer.
 * - "Cross-sell display name" / "Cross-sell display description" on the
 *   suggested offer replace its name and the title's tagline on the card.
 * The suggested offers must be on the page (DC Title loads every title with
 * the dctitles label).
 *
 * Page builder props: heading ({title} = the title's name), number of cards,
 * whether to fill empty slots with titles from the same category
 * (dc_title_category__limio, each shown with its lead offer), and whether the
 * card has an Add to basket button.
 *
 * Never shown: the current title, offers not sold in the visitor's country,
 * gift offers, titles already in the basket. Nothing left = no block.
 */
const plain = (s) => (s || "").replace(/<[^>]+>/g, "").trim()
const crossSellPaths = (offers) =>
  (offers || []).flatMap((o) => (attrs(o).cross_sell_offers__limio?.items || []).map((i) => i?.path).filter(Boolean))

const DcTitleCrossSell = () => {
  const { offers = [] } = useCampaign() || {}
  const {
    heading = "Pairs well with {title}", count = 3, fallback = "category", quickAdd = true,
    skin = "dct", detailUrl = "",
  } = useStaticProps() || {}
  const { addOfferToBasket, initiateCheckout, orderItems = [], basketLoading } = useBasket() || {}
  const title = useSelectedTitle(offers)
  const country = useCountry()
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")

  if (title === undefined || country === undefined) return <Skeleton lines={2} className="dc-skel--cards" />
  if (!title) return null

  const titles = groupTitles(offers)
  const byPath = new Map(offers.map((o) => [o.path, o]))
  const basketItems = (orderItems || []).map((i) => i?.offer).filter(Boolean)
  const basketTitles = new Set(basketItems.map(titleSlug))
  const basketHasGift = basketItems.some(isGiftOffer)
  const max = Math.max(1, Number(count) || 3)

  // 1. The title's own cross-sell offers, 2. same-category titles (lead offer), until `max`.
  const picks = []
  const seen = new Set([title.slug, ...basketTitles])
  const take = (o) => {
    const slug = o && titleSlug(o)
    if (!o || seen.has(slug) || isGiftOffer(o) || !servesCountry(o, country)) return
    seen.add(slug)
    picks.push(o)
  }
  crossSellPaths(title.offers).forEach((p) => picks.length < max && take(byPath.get(p)))
  if (fallback === "category") {
    const cat = attrs(title.offers[0]).dc_title_category__limio
    titles
      .filter((t) => cat && attrs(t.offers[0]).dc_title_category__limio === cat)
      .forEach((t) => picks.length < max && take(leadOffer(t.offers, country)))
  }
  if (!picks.length) return null

  const base = detailUrl || window.location.pathname
  const hrefFor = (slug) => `${base}${base.includes("?") ? "&" : "?"}title=${encodeURIComponent(slug)}`
  const titleOf = (o) => titles.find((t) => t.slug === titleSlug(o)) || {}

  const add = async (offer) => {
    if (basketLoading) return
    setBusy(offer.path)
    setError("")
    try {
      // Same rule as dc-offer-tabs: add to the session basket, but never into a gift basket.
      const hasBasket = !!(orderItems?.length || getCurrentBasketId?.())
      if (hasBasket && !basketHasGift && addOfferToBasket) await addOfferToBasket({ offer, quantity: 1 })
      else await initiateCheckout({ order: { orderItems: [{ offer, quantity: 1 }] } })
    } catch (e) {
      console.error("dc-title-cross-sell: could not add the offer", e)
      setError("Sorry, we couldn't add that just now. Please try again.")
    } finally {
      setBusy("")
    }
  }

  const h = (heading || "").replace(/\{title\}/g, title.name)
  return (
    <section className={`dcxs dcxs--${skin}`} aria-label={h || `More like ${title.name}`}>
      {h && <h2 className="dcxs-heading">{h}</h2>}
      {error && <p className="dcxs-error" role="alert">{error}</p>}
      <div className={`dcxs-cards dcxs-cards--n${Math.min(picks.length, 4)}`}>
        {picks.map((o) => {
          const a = attrs(o)
          const t = titleOf(o)
          const name = plain(a.cross_sell_display_name__limio) || t.name || a.display_name__limio
          const blurb = a.cross_sell_display_description__limio || t.tagline || ""
          const plan = plain(a.display_name__limio)
          const price = a.display_price__limio || gbp(priceValue(o))
          const href = hrefFor(titleSlug(o))
          return (
            <article key={o.path} className="dcxs-card">
              <a className="dcxs-cover" href={href} tabIndex={-1} aria-hidden="true">
                {t.image ? <img src={t.image} alt="" loading="lazy" /> : <span className="dcxs-cover-ph" />}
              </a>
              <div className="dcxs-body">
                <h3 className="dcxs-name"><a href={href}>{name}</a></h3>
                {blurb && <p className="dcxs-blurb" dangerouslySetInnerHTML={{ __html: sanitiseHTML(blurb) }} />}
                <p className="dcxs-price"><strong>{price}</strong>{plan && plan !== name && <span> · {plan}</span>}</p>
                {quickAdd !== false ? (
                  <button className="dcxs-cta" disabled={!!basketLoading || busy === o.path} aria-busy={busy === o.path} onClick={() => add(o)}>
                    {busy === o.path ? <span className="dcxs-spin" role="img" aria-label="Adding" /> : "Add to basket"}
                  </button>
                ) : (
                  <a className="dcxs-cta dcxs-cta--ghost" href={href}>View {t.name || "title"}</a>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default DcTitleCrossSell
