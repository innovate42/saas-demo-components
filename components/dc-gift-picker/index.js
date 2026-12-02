import React, { useEffect, useRef, useState } from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle, isGiftOffer } from "./titles"
import "./index.css"

/*
 * "For me / As a gift" switch for the selected title. Gifting is Limio's native
 * gift flow: gift offers (is_gift__limio + is_redeem_gift__limio) go to the
 * gift checkout, which asks for the recipient (recipientDetails.*: name, email,
 * send date, message); the recipient gets a gift code to redeem. This switch
 * only tells dc-offer-tabs which offers to show, via sessionStorage "dc-gift"
 * and a "dc-gift-change" event. It renders nothing when the title has no gift offers.
 */
const DcGiftPicker = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct" } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  const [gift, setGift] = useState(false)
  const refs = useRef([])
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

  const options = [{ value: false, label: "For me" }, { value: true, label: "As a gift", icon: "🎁" }]
  const onKey = (e, i) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (i + step + options.length) % options.length
    choose(options[next].value)
    refs.current[next]?.focus()
  }

  return (
    <section className={`dcgp dcgp--${skin}`}>
      <div className="dcgp-switch" role="radiogroup" aria-label="Who is it for?">
        {options.map((o, i) => (
          <button key={o.label} ref={(el) => (refs.current[i] = el)} role="radio" aria-checked={gift === o.value}
            tabIndex={gift === o.value ? 0 : -1} className={gift === o.value ? "on" : ""}
            onKeyDown={(e) => onKey(e, i)} onClick={() => choose(o.value)}>
            {o.icon && <span aria-hidden="true">{o.icon} </span>}{o.label}
          </button>
        ))}
      </div>
      {gift && (
        <p className="dcgp-lead" aria-live="polite">
          At checkout you'll add their name and email, the day we should send it and your message. They get a gift code to redeem,
          and you get a printable certificate to give on the day.
        </p>
      )}
    </section>
  )
}

export default DcGiftPicker
