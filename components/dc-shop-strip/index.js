import React from "react"
import { useStaticProps } from "./componentStaticProps"
import "./shop.css"
import "./index.css"

/*
 * The thin trust bar at the top of the DC Shop: rating, delivery, cancel anytime,
 * gift cut-off. Each message is a row in the "Messages" list in the page builder.
 * Stars show before the first message when "Show stars" is on. On a phone only the
 * first message shows.
 */
const DcShopStrip = () => {
  const { messages = [], showStars = true } = useStaticProps() || {}
  const items = (Array.isArray(messages) ? messages : []).map((m) => (m?.label || "").trim()).filter(Boolean)
  if (!items.length) return null
  return (
    <div className="dch">
      <div className="dch-strip">
        <ul>
          {items.map((s, i) => (
            <li key={s}>{i === 0 && showStars !== false && <span className="dch-stars" aria-hidden="true">★★★★★</span>}{s}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default DcShopStrip
