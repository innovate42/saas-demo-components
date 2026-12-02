import React from "react"
import { LimioProvider, ComponentContext } from "@limio/sdk"
import DcTitleGrid from "../../../components/dc-title-grid/index"
import DcTitleHero from "../../../components/dc-title-hero/index"
import DcOfferTabs from "../../../components/dc-offer-tabs/index"
import DcTitleBenefits from "../../../components/dc-title-benefits/index"
import DcBasketBar from "../../../components/dc-basket-bar/index"
import DcGiftPicker from "../../../components/dc-gift-picker/index"
import DcGiftCertificate from "../../../components/dc-gift-certificate/index"
import DcAddress from "../../../components/dc-address/index"
import DcCountryPicker from "../../../components/dc-country-picker/index"
import DcAccount from "../../../components/dc-account/index"
import DcAccountAlerts from "../../../components/dc-account-alerts/index"
import DcIssueClaim from "../../../components/dc-issue-claim/index"
import dcOffers from "../../data/dcOffers.json"

// Real DC offers exported from saas-dev (component-playground/data/dcOffers.json).
const labelled = (label) => dcOffers.filter((o) => (o.data.attributes.label__limio || []).includes(label))
const shop = (offers, basketItems = [], formattedTotal) => ({ shop: { campaign: {}, offers, addOns: [], basketItems, formattedTotal } })
// Stories set ?title= and ?country= the way a visitor's URL (or a journey) would.
const withParams = ({ title = null, country = "GB" } = {}) => {
  if (typeof window === "undefined") return
  const u = new URL(window.location.href)
  if (title) u.searchParams.set("title", title)
  else u.searchParams.delete("title")
  u.searchParams.set("country", country)
  window.history.replaceState({}, "", u.toString())
}
const withTitle = (title) => withParams({ title })
const Page = ({ value, children }) => (
  <LimioProvider value={value}>
    <div style={{ background: "#f5f5f7", minHeight: "100vh", paddingBottom: 40 }}>{children}</div>
  </LimioProvider>
)
const C = ({ props, children }) => <ComponentContext.Provider value={props}>{children}</ComponentContext.Provider>

export default { title: "DC Thomson/Shop", parameters: { layout: "fullscreen" } }

export const BeanoProductPage = {
  render: () => {
    withTitle(null)
    return (
      <Page value={shop(labelled("dcbeano"))}>
        <div style={{ background: "#fff" }}>
          <C props={{ skin: "beano" }}><DcCountryPicker /></C>
          <C props={{ skin: "beano" }}><DcTitleHero /></C>
          <C props={{ skin: "beano" }}><DcGiftPicker /></C>
          <C props={{ skin: "beano", action: "checkout" }}><DcOfferTabs /></C>
          <C props={{ skin: "beano" }}><DcTitleBenefits /></C>
        </div>
      </Page>
    )
  },
}

export const ShopGrid = {
  render: () => {
    withTitle(null)
    return (
      <Page value={shop(labelled("dctitles"))}>
        <C props={{ skin: "dct" }}><DcCountryPicker /></C>
        <h1 style={{ fontFamily: "Poppins, sans-serif", maxWidth: 1100, margin: "0 auto", padding: "8px 16px" }}>DC Thomson Shop</h1>
        <C props={{ skin: "dct", detailUrl: "/dc-title" }}><DcTitleGrid /></C>
      </Page>
    )
  },
}

const detail = (slug) => () => {
  withTitle(slug)
  const offers = labelled("dctitles")
  const basket = [
    { id: "line-1", offer: offers.find((o) => o.name === "DC Beano UK 5 Issues"), quantity: 1 },
    { id: "line-2", offer: offers.find((o) => o.name === "DC Beano Annual 2027"), quantity: 1 },
  ]
  return (
    <Page value={shop(offers, basket, "£12.99")}>
      <C props={{ skin: "dct" }}><DcCountryPicker /></C>
      <C props={{ skin: "dct" }}><DcTitleHero /></C>
      <C props={{ skin: "dct", action: "basket" }}><DcOfferTabs /></C>
      <C props={{ skin: "dct" }}><DcTitleBenefits /></C>
      <C props={{ skin: "dct", checkoutUrl: "/dc-shop-checkout" }}><DcBasketBar /></C>
    </Page>
  )
}
export const TitleDetailPeoplesFriend = { render: detail("peoples-friend") }
export const TitleDetailScots = { render: detail("scots-magazine") }
export const TitleDetailAnnual = { render: detail("beano-annual") }

// A visitor from Ireland (limio-country=IE, or ?country=IE): only the Europe offers show.
export const BeanoFromIreland = {
  render: () => {
    withParams({ country: "IE" })
    return (
      <Page value={shop(labelled("dcbeano"))}>
        <div style={{ background: "#fff" }}>
          <C props={{ skin: "beano" }}><DcCountryPicker /></C>
          <C props={{ skin: "beano" }}><DcTitleHero /></C>
          <C props={{ skin: "beano", action: "checkout" }}><DcOfferTabs /></C>
        </div>
      </Page>
    )
  },
}

export const ShopGridFromUSA = {
  render: () => {
    withParams({ country: "US" })
    return (
      <Page value={shop(labelled("dctitles"))}>
        <C props={{ skin: "dct" }}><DcCountryPicker /></C>
        <C props={{ skin: "dct", detailUrl: "/dc-title" }}><DcTitleGrid /></C>
      </Page>
    )
  },
}

// Gift mode pre-selected (as if the shopper chose "As a gift").
export const BeanoGiftMode = {
  render: () => {
    withTitle(null)
    try {
      window.sessionStorage.setItem("dc-gift", JSON.stringify({ gift: true, title: "beano" }))
    } catch (e) {}
    return (
      <Page value={shop(labelled("dcbeano"))}>
        <div style={{ background: "#fff" }}>
          <C props={{ skin: "beano" }}><DcGiftPicker /></C>
          <C props={{ skin: "beano", action: "checkout" }}><DcOfferTabs /></C>
        </div>
      </Page>
    )
  },
}

export const GiftCertificate = {
  render: () => {
    try {
      window.sessionStorage.setItem("dc-gift", JSON.stringify({ gift: true, title: "beano", titleName: "Beano", titleImage: "https://cms.dcthomsonshop.co.uk/wp-content/uploads/2026/06/Beano-Comic-Subscription-cat-JUNE.png", recipientName: "Sam", message: "Happy Christmas Sam! Lots of laughs all year. Love, Auntie Jo", startDate: "2026-12-23", startIssue: "4368" }))
    } catch (e) {}
    return <Page value={shop(labelled("dcbeano"))}><C props={{ skin: "beano" }}><DcGiftCertificate /></C></Page>
  },
}

// Future payments every `weeks` weeks from the first date.
const scheduleOf = (amount, first, weeks, count = 6) =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(first)
    d.setDate(d.getDate() + 7 * weeks * i)
    return { status: "pending", data: { date: d.toISOString(), amount, currency: "GBP" } }
  })
const subsFor = (names, schedules = []) => names.map((n, i) => {
  const o = dcOffers.find((x) => x.name === n)
  return { id: `sub-demo-${i}`, name: `A-S0000${i + 1}`, status: "active", created: `2026-11-0${i + 1}`, offers: [{ data: { offer: o } }], schedule: schedules[i] || [] }
})
const setSubId = (id) => {
  const u = new URL(window.location.href)
  if (id) u.searchParams.set("subId", id)
  else u.searchParams.delete("subId")
  window.history.replaceState({}, "", u.toString())
}
export const ChangeAddress = {
  render: () => {
    setSubId("sub-demo-0")
    const value = { ...shop([]), subscriptions: subsFor(["DC Beano UK 5 Issues", "DC Peoples Friend UK 5 Issues", "DC Scots Magazine UK 3 Issues"]) }
    return <Page value={value}><div style={{ background: "#fff" }}><C props={{ skin: "dct", returnUrl: "/dc-account" }}><DcAddress /></C></div></Page>
  },
}

// My Account with a bill to pay and no email on file: both alerts show. Beano runs
// on the 5-issue trial, so the upcoming payments list and the issue dates appear.
export const MyAccount = {
  render: () => {
    setSubId(null)
    window.__dcStoryNoEmail = true
    const soon = new Date(Date.now() + 9 * 86400000).toISOString()
    const value = {
      ...shop([]),
      invoices: [{ id: "inv-1", balance: 14.5, amount: 14.5, currency: "GBP" }],
      subscriptions: subsFor(
        ["DC Beano UK 5 Issues", "DC Peoples Friend UK 50 Issues", "DC Scots Magazine UK 12 Issues One-Off"].filter((n) => dcOffers.some((o) => o.name === n)),
        [scheduleOf("14.50", soon, 5), scheduleOf("108.50", "2027-10-01", 50, 1), []]
      ),
    }
    return (
      <Page value={value}>
        <div style={{ background: "#fff", paddingTop: 16 }}>
          <C props={{}}><DcAccountAlerts /></C>
          <C props={{}}><DcAccount /></C>
        </div>
      </Page>
    )
  },
}

export const IssueClaim = {
  render: () => {
    setSubId("sub-demo-0")
    const value = { ...shop([]), subscriptions: subsFor(["DC Beano UK 5 Issues"]) }
    return <Page value={value}><div style={{ background: "#fff" }}><C props={{ skin: "dct" }}><DcIssueClaim /></C></div></Page>
  },
}

export const IssueClaimAbroad = {
  render: () => {
    setSubId("sub-demo-0")
    const value = { ...shop([]), subscriptions: subsFor(["DC Scots Magazine EU 3 Issues"]) }
    return <Page value={value}><div style={{ background: "#fff" }}><C props={{ skin: "dct" }}><DcIssueClaim /></C></div></Page>
  },
}
