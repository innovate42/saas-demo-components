import React, { useEffect, useMemo, useState } from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useSelectedTitle } from "./titles"
import "./index.css"

/*
 * "For me / As a gift" for the selected title. In gift mode it asks for the
 * recipient's first name, a message and the first issue. Upcoming issues come
 * from the catalog: dc_title_frequency__limio ("weekly" | "monthly"),
 * dc_title_next_issue__limio (ISO date) and dc_title_next_issue_number__limio.
 * The choice is kept in sessionStorage ("dc-gift") and announced with a
 * "dc-gift-change" event; dc-offer-tabs puts it on the order as customFields and
 * dc-gift-certificate prints it on the order-complete page.
 */
export const GIFT_KEY = "dc-gift"
const MAX_MESSAGE = 160

const readGift = () => {
  try { return JSON.parse(window.sessionStorage.getItem(GIFT_KEY) || "null") } catch (e) { return null }
}
const writeGift = (g) => {
  try {
    if (g) window.sessionStorage.setItem(GIFT_KEY, JSON.stringify(g))
    else window.sessionStorage.removeItem(GIFT_KEY)
  } catch (e) { /* storage blocked: the order still goes through, just without gift details */ }
  window.dispatchEvent(new CustomEvent("dc-gift-change", { detail: g }))
}

const upcomingIssues = (offer) => {
  const a = offer?.data?.attributes || {}
  const freq = a.dc_title_frequency__limio
  const first = a.dc_title_next_issue__limio ? new Date(a.dc_title_next_issue__limio) : null
  if (!freq || !first || isNaN(first)) return []
  const n0 = Number(a.dc_title_next_issue_number__limio) || null
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(first)
    if (freq === "monthly") d.setMonth(d.getMonth() + i)
    else d.setDate(d.getDate() + 7 * i)
    const date = d.toISOString().slice(0, 10)
    const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "long" })
    const christmas = d.getMonth() === 11 && d.getDate() >= 18 && d.getDate() <= 26
    return { date, number: n0 ? n0 + i : null, label: `${n0 ? `Issue ${n0 + i} · ` : ""}arrives around ${day}${christmas ? " 🎄 in time for Christmas" : ""}` }
  })
}

const DcGiftPicker = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct" } = useStaticProps() || {}
  const title = useSelectedTitle(offers)
  const issues = useMemo(() => upcomingIssues(title?.offers?.[0]), [title?.slug])

  const [gift, setGift] = useState(false)
  const [recipient, setRecipient] = useState("")
  const [message, setMessage] = useState("")
  const [start, setStart] = useState("")

  useEffect(() => {
    const g = typeof window !== "undefined" ? readGift() : null
    if (g && g.title === title?.slug) {
      setGift(true); setRecipient(g.recipientName || ""); setMessage(g.message || ""); setStart(g.startDate || "")
    }
  }, [title?.slug])

  useEffect(() => {
    if (typeof window === "undefined" || !title) return
    if (!gift) { writeGift(null); return }
    const issue = issues.find((i) => i.date === start) || issues[0]
    writeGift({ gift: true, title: title.slug, titleName: title.name, titleImage: title.image || "", recipientName: recipient.trim(), message: message.trim(),
      startDate: issue?.date || "", startIssue: issue?.number ? String(issue.number) : "" })
  }, [gift, recipient, message, start, title?.slug])

  if (!title) return null

  return (
    <section className={`dcgp dcgp--${skin}`} aria-label="Who is it for?">
      <div className="dcgp-switch" role="radiogroup" aria-label="Who is it for?">
        <button role="radio" aria-checked={!gift} className={!gift ? "on" : ""} onClick={() => setGift(false)}>For me</button>
        <button role="radio" aria-checked={gift} className={gift ? "on" : ""} onClick={() => setGift(true)}><span aria-hidden="true">🎁</span> As a gift</button>
      </div>

      {gift && (
        <div className="dcgp-form">
          <p className="dcgp-lead">We'll deliver to the person you choose at checkout. You pay, and you get a printable gift certificate to give on the day.</p>
          <div className="dcgp-grid">
            <label>
              <span>Who's it for? (first name)</span>
              <input value={recipient} maxLength={40} placeholder="e.g. Sam" onChange={(e) => setRecipient(e.target.value)} />
            </label>
            {issues.length > 0 && (
              <label>
                <span>First issue</span>
                <select value={start || issues[0].date} onChange={(e) => setStart(e.target.value)}>
                  {issues.map((i) => <option key={i.date} value={i.date}>{i.label}</option>)}
                </select>
              </label>
            )}
            <label className="wide">
              <span>Gift message (printed on the certificate)</span>
              <textarea rows={3} value={message} maxLength={MAX_MESSAGE} placeholder="Happy Christmas! Love from…" onChange={(e) => setMessage(e.target.value)} />
              <small>{MAX_MESSAGE - message.length} characters left</small>
            </label>
          </div>
        </div>
      )}
    </section>
  )
}

export default DcGiftPicker
