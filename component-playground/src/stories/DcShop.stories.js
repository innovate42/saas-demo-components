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
import dcOffers from "../../data/dcOffers.json"

// Real DC offers exported from saas-dev (component-playground/data/dcOffers.json).
const labelled = (label) => dcOffers.filter((o) => (o.data.attributes.label__limio || []).includes(label))
const shop = (offers, basketItems = []) => ({ shop: { campaign: {}, offers, addOns: [], basketItems } })
const withTitle = (slug) => {
  if (typeof window === "undefined") return
  const u = new URL(window.location.href)
  if (slug) u.searchParams.set("title", slug)
  else u.searchParams.delete("title")
  window.history.replaceState({}, "", u.toString())
}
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
        <h1 style={{ fontFamily: "Poppins, sans-serif", maxWidth: 1100, margin: "0 auto", padding: "24px 16px 8px" }}>DC Thomson Shop</h1>
        <C props={{ skin: "dct", detailUrl: "/dc-title" }}><DcTitleGrid /></C>
      </Page>
    )
  },
}

const detail = (slug) => () => {
  withTitle(slug)
  const offers = labelled("dctitles")
  const basket = [
    { offer: offers.find((o) => o.name === "DC Beano UK 5 Issues"), quantity: 1 },
    { offer: offers.find((o) => o.name === "DC Beano Annual 2027"), quantity: 1 },
  ]
  return (
    <Page value={shop(offers, basket)}>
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

// Gift mode pre-selected (as if the shopper chose "As a gift").
export const BeanoGiftMode = {
  render: () => {
    withTitle(null)
    try {
      window.sessionStorage.setItem("dc-gift", JSON.stringify({ gift: true, title: "beano", titleName: "Beano", titleImage: "https://cms.dcthomsonshop.co.uk/wp-content/uploads/2026/06/Beano-Comic-Subscription-cat-JUNE.png", recipientName: "Sam", message: "Happy Christmas Sam! Lots of laughs all year. Love, Auntie Jo", startDate: "2026-12-23", startIssue: "4368" }))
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

const subsFor = (names) => names.map((n, i) => {
  const o = dcOffers.find((x) => x.name === n)
  return { id: `sub-demo-${i}`, name: `A-S0000${i + 1}`, status: "active", offers: [{ data: { offer: o } }], schedule: [] }
})
export const ChangeAddress = {
  render: () => {
    const u = new URL(window.location.href); u.searchParams.set("subId", "sub-demo-0"); window.history.replaceState({}, "", u.toString())
    const value = { ...shop([]), subscriptions: subsFor(["DC Beano UK 5 Issues", "DC Peoples Friend UK 5 Issues", "DC Scots Magazine UK 3 Issues"]) }
    return <Page value={value}><div style={{ background: "#fff" }}><C props={{ skin: "dct", returnUrl: "/dc-account" }}><DcAddress /></C></div></Page>
  },
}
