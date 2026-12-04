import React from "react"
import { useStaticProps } from "./componentStaticProps"
import "./shop.css"
import "./index.css"

/*
 * A row of short promises (Free UK delivery, Early access…). Each one is a row in
 * the "Promises" list in the page builder: a bold line and a smaller line under it.
 */
const DcShopPromise = () => {
  const { items = [], label = "Why subscribe with us" } = useStaticProps() || {}
  const rows = (Array.isArray(items) ? items : []).filter((r) => (r?.label || "").trim())
  if (!rows.length) return null
  return (
    <div className="dch">
      <section className="dch-promise" aria-label={label}>
        <ul>
          {rows.map((r, i) => <li key={r.id || i}><b>{r.label}</b>{r.text && <span>{r.text}</span>}</li>)}
        </ul>
      </section>
    </div>
  )
}

export default DcShopPromise
