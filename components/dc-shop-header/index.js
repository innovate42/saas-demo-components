import React, { useEffect, useRef, useState } from "react"
import { useCampaign, useBasket } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useCountry, chooseCountry, pageCountries, countryName, flagOf } from "./titles"
import { CATEGORIES, Icon, useShopTitles, useShopFilter, setShopFilter, scrollToTitles } from "./shop"
import "./shop.css"
import "./index.css"

/*
 * The DC Shop header: logo, search, deliver-to country, My Account, basket count,
 * and a row of category tabs. It stays at the top as the page scrolls.
 * Search and the category tabs drive the titles grid (dc-shop-titles) through the
 * URL (?q=, ?cat=) and the "dc-shop-filter" event. The country picker sets the
 * visitor's country for every DC component. Everything shown is a prop.
 */
const DcShopHeader = () => {
  const { offers = [] } = useCampaign() || {}
  const { orderItems = [] } = useBasket() || {}
  const p = useStaticProps() || {}
  const {
    logo = "", logoHref = "/dc-shop", searchPlaceholder = "", accountUrl = "/dc-account", accountLabel = "My Account",
    checkoutUrl = "/dc-shop-checkout", basketLabel = "Basket", showCountry = true, showCategoryTabs = true,
    allTabLabel = "All titles", giftLinkLabel = "Gift subscriptions",
  } = p
  const country = useCountry()
  const titles = useShopTitles(offers, country)
  const filter = useShopFilter()
  const [query, setQuery] = useState("")
  const typing = useRef(false)
  const rootRef = useRef(null)

  // Keep the box in step when another component changes the search (e.g. "Clear search").
  useEffect(() => { if (!typing.current) setQuery(filter.q) }, [filter.q])

  // Limio wraps every component, so stick the outermost wrapper, not just this box.
  useEffect(() => {
    let el = rootRef.current
    while (el?.parentElement && el.parentElement !== document.body && el.parentElement.children.length === 1) el = el.parentElement
    if (el) Object.assign(el.style, { position: "sticky", top: "0px", zIndex: "30" })
  }, [])

  const countries = pageCountries(offers)
  const basketCount = (orderItems || []).filter((i) => i?.offer).length
  const cats = CATEGORIES.filter((c) => titles.some((t) => t.category === c.id))
  const hasGifts = titles.some((t) => t.hasGift)
  const onType = (v) => { typing.current = true; setQuery(v); setShopFilter({ q: v }); typing.current = false }

  return (
    <div className="dch" ref={rootRef}>
      <div className="dch-top" role="banner">
        <div className="dch-bar">
          <a className="dch-logo" href={logoHref} aria-label="Home">
            {logo ? <img src={logo} alt="Home" /> : "Home"}
          </a>
          <form className="dch-search" role="search" onSubmit={(e) => { e.preventDefault(); scrollToTitles() }}>
            <Icon name="search" />
            <input
              type="search" value={query} onChange={(e) => onType(e.target.value)}
              placeholder={searchPlaceholder || `Search ${titles.length || ""} magazines, comics and puzzles`} aria-label="Search titles"
            />
          </form>
          <div className="dch-actions">
            {showCountry !== false && countries.length > 1 && (
              <div className="dch-country">
                <span className="dch-country__label">Deliver to</span>
                <span className="dch-country__row">
                  <span aria-hidden="true">{country && countries.includes(country) ? flagOf(country) : "🌍"}</span>
                  <select aria-label="Deliver to" value={country && countries.includes(country) ? country : ""} disabled={!country} onChange={(e) => chooseCountry(e.target.value)}>
                    {!(country && countries.includes(country)) && <option value="" disabled>Choose</option>}
                    {countries.map((cc) => <option key={cc} value={cc}>{countryName(cc)}</option>)}
                  </select>
                </span>
              </div>
            )}
            {accountUrl && <a className="dch-action" href={accountUrl}><Icon name="user" /><span>{accountLabel}</span></a>}
            {checkoutUrl && (
              <a className="dch-action" href={checkoutUrl}>
                <span className="dch-basket"><Icon name="basket" />{basketCount > 0 && <span className="dch-basket__n">{basketCount}</span>}</span>
                <span>{basketLabel}</span>
              </a>
            )}
          </div>
        </div>
        {showCategoryTabs !== false && cats.length > 0 && (
          <nav className="dch-nav" aria-label="Categories">
            <button type="button" className={!filter.cat ? "on" : ""} onClick={() => setShopFilter({ cat: "" }, { scroll: true })}>{allTabLabel}</button>
            {cats.map((c) => (
              <button type="button" key={c.id} className={filter.cat === c.id ? "on" : ""} onClick={() => setShopFilter({ cat: c.id }, { scroll: true })}>{c.label}</button>
            ))}
            {hasGifts && giftLinkLabel && <a href="#dch-gifts">{giftLinkLabel}</a>}
          </nav>
        )}
      </div>
    </div>
  )
}

export default DcShopHeader
