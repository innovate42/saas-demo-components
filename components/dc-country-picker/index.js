import React from "react"
import { useCampaign } from "@limio/sdk"
import { useStaticProps } from "./componentStaticProps"
import { useCountry, chooseCountry, pageCountries, countryName, flagOf } from "./titles"
import "./index.css"

/*
 * One job: say which country the visitor is shopping from and let them change it.
 * The default is their IP country (limio-country cookie, set by the Limio edge),
 * and the list holds only the countries the page's offers deliver to, from
 * allowed_countries__limio. dc-title-grid, dc-title-hero and dc-offer-tabs
 * then show only that country's offers.
 */
const DcCountryPicker = () => {
  const { offers = [] } = useCampaign() || {}
  const { skin = "dct", label = "Delivering to" } = useStaticProps() || {}
  const country = useCountry()
  const countries = pageCountries(offers)
  if (countries.length < 2) return null

  const known = country && countries.includes(country)
  return (
    <div className={`dccp dccp--${skin}`}>
      <label className="dccp-field">
        <span className="dccp-label">{label}</span>
        <span className="dccp-flag" aria-hidden="true">{known ? flagOf(country) : "🌍"}</span>
        <select value={known ? country : ""} disabled={!country} onChange={(e) => chooseCountry(e.target.value)}>
          {!known && <option value="" disabled>{country ? `${countryName(country)}: choose a country` : "Finding your country…"}</option>}
          {countries.map((cc) => (
            <option key={cc} value={cc}>{countryName(cc)}</option>
          ))}
        </select>
      </label>
    </div>
  )
}

export default DcCountryPicker
