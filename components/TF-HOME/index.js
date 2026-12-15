/*
 * TF-HOME — static replica of the tomferry.com homepage.
 *
 * Everything on this page is presentational by design: the ONLY interactive element is the
 * "Member Login" link in the header, whose destination is set via the `loginUrl` prop. Every
 * other nav item, CTA and card link renders as an <a> with no href (or a disabled button), so
 * nothing else can be clicked through during a demo.
 *
 * data.js holds the rendered page and only the CSS rules it uses, captured from the live site;
 * images and fonts are hot-linked from tomferry.com.
 */
import React, { useMemo } from "react"
import { useStaticProps } from "./componentStaticProps"
import { HTML, CSS } from "./data"
import "./index.css"

const escapeAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

const TfHome = () => {
    const props = useStaticProps() || {}
    const { loginUrl = "/tomferry-account" } = props
    const html = useMemo(() => HTML.replace("__TF_LOGIN__", escapeAttr(loginUrl || "/tomferry-account")), [loginUrl])
    return (
        <div className="tf-home">
            <style dangerouslySetInnerHTML={{ __html: CSS }} />
            <div dangerouslySetInnerHTML={{ __html: html }} />
        </div>
    )
}

export default TfHome
