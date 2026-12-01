import React, { useEffect, useState } from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle } from "./titles"
import "./index.css"

/*
 * "For me / As a gift" switch for the selected title. Gifting is Limio's native
 * gift flow: gift offers (is_gift__limio + is_redeem_gift__limio) go to the
 * gift checkout, which asks for the recipient (recipientDetails.*: name, email,
 * send date, message); the recipient gets a gift code to redeem. This switch
 * only tells dc-offer-tabs which offers to show, via sessionStorage "dc-gift"
 * and a "dc-gift-change" event. It renders nothing when the title has no gift offers.
 */
const isGiftOffer = (o) => !!o?.data?.attributes?.is_gift__limio

const DcGiftPicker = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct" } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  const [gift, setGift] = useState(false)
  const hasGifts = (title?.offers || []).some(isGiftOffer)

  useEffect(() => {
    try {
      const g = JSON.parse(window.sessionStorage.getItem("dc-gift") || "null")
      if (g?.gift && g.title === title?.slug) setGift(true)
    } catch (e) { /* storage blocked */ }
  }, [title?.slug])

  const choose = (value) => {
    setGift(value)
    const g = value ? { gift: true, title: title?.slug } : null
    try {
      if (g) window.sessionStorage.setItem("dc-gift", JSON.stringify(g))
      else window.sessionStorage.removeItem("dc-gift")
    } catch (e) { /* storage blocked */ }
    window.dispatchEvent(new CustomEvent("dc-gift-change", { detail: g }))
  }

  if (!title || !hasGifts) return null

  return (
    <section className={`dcgp dcgp--${skin}`} aria-label="Who is it for?">
      <div className="dcgp-switch" role="radiogroup" aria-label="Who is it for?">
        <button role="radio" aria-checked={!gift} className={!gift ? "on" : ""} onClick={() => choose(false)}>For me</button>
        <button role="radio" aria-checked={gift} className={gift ? "on" : ""} onClick={() => choose(true)}><span aria-hidden="true">🎁</span> As a gift</button>
      </div>
      {gift && (
        <p className="dcgp-lead">
          At checkout you'll add their name and email, the day we should send it and your message. They get a gift code to redeem,
          and you get a printable certificate to give on the day.
        </p>
      )}
    </section>
  )
}

export default DcGiftPicker
