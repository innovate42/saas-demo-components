// @flow
import React, { useEffect, useState } from "react"
import { useStaticProps } from "./componentStaticProps"
import "./index.css"

// Frontend only for now. The answer is kept in sessionStorage under STORE_KEY so the
// cancel step (or a later Salesforce case hook) can pick it up as the case description.
export const STORE_KEY = "tf-cancel-reason"

const read = () => {
  try { return window.sessionStorage.getItem(STORE_KEY) || "" } catch (e) { return "" }
}

const TfCancelReason = () => {
  const { heading, intro, label, placeholder } = useStaticProps()
  const [text, setText] = useState("")

  useEffect(() => { setText(read()) }, [])

  const onChange = (e) => {
    const v = e.target.value
    setText(v)
    try { window.sessionStorage.setItem(STORE_KEY, v) } catch (err) { /* storage blocked: keep it in state */ }
    window.tfCancelReason = v
  }

  return (
    <section className="tfcr">
      {heading ? <h2 className="tfcr__heading">{heading}</h2> : null}
      {intro ? <p className="tfcr__intro">{intro}</p> : null}
      <label className="tfcr__label" htmlFor="tfcr-reason">{label}</label>
      <textarea id="tfcr-reason" name="cancelReason" className="tfcr__input" rows={6}
        placeholder={placeholder} value={text} onChange={onChange} maxLength={2000} />
      <div className="tfcr__count">{text.length}/2000</div>
    </section>
  )
}

export default TfCancelReason
