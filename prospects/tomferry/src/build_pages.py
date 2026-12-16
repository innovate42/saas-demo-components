"""Create / update the Tom Ferry demo pages on saas-dev (built-in Limio components only).

Usage: python3 -I build_pages.py [--dry-run] [--only <route>,...]

Instance ids are uuid5(page, slot), so re-runs keep the same ids and the page CSS
selectors stay valid. Existing pages are updated in place (catalog put), never deleted.
Checkout-form subcomponents are copied from the live ChiroTouch pages (templates/).
"""
import copy, json, os, subprocess, sys, uuid

ENV = "saas-dev"
DRY = "--dry-run" in sys.argv
ONLY = None
if "--only" in sys.argv:
    ONLY = set(sys.argv[sys.argv.index("--only") + 1].split(","))
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out", "pages")
TPL = os.path.join(HERE, "templates")
os.makedirs(OUT, exist_ok=True)
CSS = open(os.path.join(HERE, "..", "tomferry.css")).read()
AUTH = "saas-dev-shop.prod.limio.com (Anonymous Auth)"  # Sam: anonymous, no login friction (tf-auth tried 15 Dec and reverted)
URL_NAME = {"component-promo-code-redeem": "promo-code-redeem"}
NS = uuid.UUID("6f1e4a52-7c1b-4a8e-9d55-0b7a7f3e1f00")

ACCOUNT_NAV = [
    {"label": "My Plan", "href": "/tomferry-account", "button__limio_boolean": False, "login__limio_boolean": False},
    {"label": "Billing", "href": "/tomferry-billing", "button__limio_boolean": False, "login__limio_boolean": False},
    {"label": "Coaching Plans", "href": "/tomferry-plans", "button__limio_boolean": False, "login__limio_boolean": False},
]
SHOP_NAV = [
    {"label": "Member Login", "href": "/tomferry-account", "button__limio_boolean": False, "login__limio_boolean": False},
]


def sh(*args):
    cmd = ["limio", *args, "-e", ENV]
    print("$", " ".join(a if len(a) < 120 else a[:117] + "..." for a in cmd))
    if DRY:
        return ""
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-1500:], r.stderr[-1500:])
        raise SystemExit("failed")
    return r.stdout


class Page:
    def __init__(self, name, route, template="default", auth=False, label=None, title=None):
        self.name, self.route, self.template = name, route, template
        self.auth, self.label, self.title = auth, label, title or name
        self.assets, self.n = [], 0
        self.extra_css = ""
        # True = components are edited by hand in admin; a rebuild only updates styling and auth
        self.keep_live_assets = False

    def add(self, comp, position, props, slot=None, iid=None):
        self.n += 1
        iid = iid or str(uuid.uuid5(NS, f"{self.route}:{slot or self.n}:{comp}"))
        if comp.startswith("custom:"):  # our own components/<name>, built on saas-dev
            comp = comp.split(":", 1)[1]
            url, path = f"/public/{comp}", f"/custom-components-2/{comp}"
        else:
            url, path = f"/limio-components/{URL_NAME.get(comp, comp)}", f"/assets/components/{comp}"
        self.assets.append({
            "asset": {"url": url, "contentType": "text/javascript"},
            "contentType": "text/javascript", "url": url, "id": iid,
            "path": path, "props": props, "position": position, "_slot": slot,
        })
        return iid

    def nav(self, items=None, href="/tomferry-plans"):
        return self.add("nav-header", "header", {
            "logo": "", "logoText": "TOM FERRY", "logoHref": href, "fixedTop": False, "shadow": False,
            "items": SHOP_NAV if items is None else items, "showProfile": False, "showBasket": False,
        }, slot="nav")

    def footer(self):
        return self.add("footer", "footer", {
            "enableLogo": False, "logo": "",
            "copyrightText": "Tom Ferry coaching plans. Demo built on Limio.",
            "poweredByLink": "https://www.limio.com/", "privacyLink": "https://www.tomferry.com/privacy-policy/",
            "contactFields": [{"label": "Talk to us:", "value": "Schedule a free consultation",
                               "url": "https://www.tomferry.com/real-estate-coaching/"}],
            "navigation": [{"label": "Coaching Plans", "url": "/tomferry-plans"},
                           {"label": "Member Login", "url": "/tomferry-account"}],
            "navigationPosition": "bottom", "navigationAlignment": "center",
        }, slot="footer")

    def text(self, position, html, slot=None, variant="body"):
        return self.add("text", position, {"content": html, "size": "", "weight": "", "variant": variant}, slot)

    def css(self):
        out = CSS
        for role in ("hero", "toggle", "bp", "offers"):
            ids = [a["id"] for a in self.assets if a.get("_slot") == role]
            out = out.replace(f".TF-{role.upper()}", f".limio-{ids[0]}" if ids else f".tf-none-{role}")
        return out + self.extra_css

    def item(self, offers=None):
        d = {
            "name": self.name, "record_type": "page",
            "baseTemplate": f"/config/templates/pages/{self.template}",
            "path": f"/pages2/{self.name}",
            "attributes": {"meta_title__limio": self.title, "label__limio": ["tomferry"],
                           "push_to_checkout__limio": True, "allow_redirect__limio": True},
            "tags": [f"/tags/{self.route}"],
            "isAuthenticated": bool(self.auth), "pageAuthProvider": AUTH if self.auth else "",
            "offers": offers or [], "assets": [{k: v for k, v in a.items() if k != "_slot"} for a in self.assets], "pageStyle": self.css(),
        }
        if self.label:
            d["referencedLabel"] = self.label
        return d


def tpl_props(page_file, comp):
    d = json.load(open(os.path.join(TPL, page_file)))
    return copy.deepcopy([a for a in d["assets"] if a["path"].endswith("/" + comp)][0]["props"])


def refs(paths):
    out = []
    for p in paths:
        r = json.loads(subprocess.run(["limio", "catalog", "get", p.lstrip("/"), "-e", ENV],
                                      capture_output=True, text=True).stdout)
        out.append({"path": r["path"], "id": r["id"], "version": r["version"]})
    return out


OFFER_CARD_BASE = {
    "offerWidth": 3, "offerOverflowLayout": "stretch", "includedFeaturesTitle": "What's included",
    "showOfferImages": False, "cardAlignment": "vertical", "alwaysMinimise": False, "hideCardBreak": False,
    "external_pricing_link": "", "external_pricing_text": "", "maxCards": "",
    "ineligibleMessage": "You are not eligible for this offer. Please choose another plan.",
}

OFFERS_BASE = {
    "primaryColor__limio_color": "#F36F21", "offerWidth": 2, "shadow": True, "border": False,
    "roundCorners": True, "layout": "center", "offerOverflowLayout": "stretch", "showAllImages": False,
    # Sam: tier badge image from the offer attachments, full width at the top of each card
    "imageShape": "full-width", "imagePosition": "top",
    "showLearnMore": False, "mobileSwipe": True, "mobileArrows": True, "mobileArrowsColor": "#141C29",
    "ineligibleMessage": "You are not eligible for this offer. Please choose another plan.",
}

pages = []

# 1. Landing: Monthly + Annual pages joined by a two-link switch ------------
# The built-in "offers" component's grouped mode (splitByGroups) is broken on this tenant
# (reads group.offer instead of group.offers -> "No offers to display"), so the
# monthly/annual toggle is two pages, one label each.
HERO = ("<h1>Tom Ferry Coaching Plans &amp; Pricing</h1>"
        "<p>Curious about Tom Ferry coaching pricing? This breakdown makes it simple. Compare plans and choose "
        "the level of support that matches your production and growth goals.</p>")
for name, route, label, term, iid in [
        ("Tom Ferry Plans", "tomferry-plans", "tomferrymonthly", "Monthly", "9fffed93-7176-46e3-a462-f0f2d5d60bae"),
        ("Tom Ferry Plans Annual", "tomferry-plans-annual", "tomferryannual", "Annual", None)]:
    p = Page(name, route, label=label, title="Tom Ferry Coaching Plans & Pricing")
    p.nav()
    p.text("body", HERO, slot="hero")
    m = '<a href="/tomferry-plans/">Billed Monthly</a>'
    a = '<a href="/tomferry-plans-annual/">Billed Annually <em>Save 7%</em></a>'
    if term == "Monthly":
        m = "<strong>Billed Monthly</strong>"
    else:
        a = "<strong>Billed Annually <em>Save 7%</em></strong>"
    p.text("body", f"<p>{m}{a}</p>", slot="toggle")
    p.add("offers", "body", {**OFFERS_BASE, "splitByGroups": False}, slot="offers", iid=iid)
    p.text("body", "<h3>Add a Business Partner</h3><p>Stay in lock step with your Business Partner by "
           "participating in coaching sessions together. Available on Core ($250/mo) and Elite ($450/mo), "
           "added at checkout.</p>", slot="bp")
    p.footer()
    pages.append((p, [f"/offers2/Tom Ferry {t} {term}" for t in ("Core", "Elite", "Team")]))

# 2. Event landing pages (one per discounted Core offer) --------------------
EVENTS = [
    ("Tom Ferry Event Core 50 Off", "tomferry-core-50off", "tomferry50off", "Tom Ferry Core 50pct Off First Month",
     "50% off your first month of Core coaching",
     "Pay $374.50 today for your first month, then $749/month. Define your lead pillars and become the go-to agent in your market."),
    ("Tom Ferry Event Core Free Month", "tomferry-core-free-month", "tomferryfreemonth", "Tom Ferry Core First Month Free",
     "Your first month of Core coaching, free",
     "Pay $0 today. Your first month is on us, then $749/month."),
    ("Tom Ferry Event Core 25 Off", "tomferry-core-25off", "tomferry25off", "Tom Ferry Core 25pct Off 3 Months",
     "25% off your first 3 months of Core coaching",
     "$561.75/month for your first 3 months, then $749/month."),
]
for name, route, label, offer, h1, sub in EVENTS:
    p = Page(name, route, label=label, title=h1)
    p.nav()
    p.text("body", f"<h1>{h1}</h1><p>{sub}</p>", slot="hero")
    p.add("offers", "body", {**OFFERS_BASE, "splitByGroups": False, "offerOverflowLayout": "center"}, slot="offers")
    p.text("body", "<p>Event offer for new Core clients. Add a Business Partner ($250/mo) at checkout.</p>", slot="bp")
    p.footer()
    pages.append((p, [f"/offers2/{offer}"]))

# 2b. Event landing page: custom tf-event-plans picker over the 12 `tomferryevent` offers
EVENT_OFFERS = [f"/offers2/Tom Ferry Event {t} {c}" for t in ("Core", "Elite", "Team")
                for c in ((["Monthly"] if t == "Team" else ["Monthly Intro"]) + ["Quarterly", "Semi Annual", "Annual"])]
# Sam, 15 Dec: tomferry.com homepage replica (custom TF-HOME) as the demo's "their site" backdrop.
# Member Login is the only live link (loginUrl). Own minimal CSS: the shared tomferry.css would restyle it.
p = Page("Tom Ferry Site", "tf-site", title="Tom Ferry | The #1 Ranked Real Estate Coach")
p.add("custom:TF-HOME", "body", {"loginUrl": "/tomferry-account"}, slot="site")
p.css = lambda: "body { margin: 0 !important; }\n#limio-chat { display: none !important; }\n"
pages.append((p, []))

p = Page("Tom Ferry Event Plans", "tomferry-event", label="tomferryevent", title="Tom Ferry Coaching | Event offer")
p.add("custom:tf-event-plans", "body", {
    "brandTop": "Tom Ferry", "brandBottom": "Coaching", "navLabel": "Training", "navUrl": "/tomferry-plans/",
    "tierOrder": "Core,Elite,Team Growth", "detailsLabel": "View full plan details →", "detailsUrl": "/tomferry-plans/",
    "otherOptionsLabel": "Other {tier} Payment Options", "ctaLabel": "Continue with {tier}",
    "checkoutUrl": "/tomferry-checkout", "accentColor__limio_color": "#F36F21", "linkColor__limio_color": "#2563C9",
    "salesRep": "Sam Donoghue",  # every order from this page is credited to Sam on the Salesforce Opp
}, slot="picker")
p.extra_css = "\nbody, body .lmo, body #limio-view-layout { background: #000 !important; }\n"
pages.append((p, EVENT_OFFERS))

# 3. Cart -------------------------------------------------------------------
p = Page("Tom Ferry Cart", "tomferry-cart", template="6040", title="Your cart")
p.nav()
p.text("left-nav", "<h2>Your cart</h2>", slot="h")
p.add("separator", "left-nav", {}, slot="sep")
p.add("cart-items", "left-nav", {
    "showIcons": True, "displayUpsellOffers": False, "emptyUrl": "/tomferry-plans", "emptyCta": "See coaching plans",
    "cartItemName": "{{data.attributes.display_name__limio}} Coaching",
    "addOnItemName": "{{data.attributes.display_name__limio}}",
    "offerInformation": "{{data.attributes.checkout_description__limio}}",
    "addOnInformation": "<p>{{data.attributes.display_external_price}}</p>"}, slot="items")
p.add("cross-sell", "left-nav", {"heading": "Add your Business Partner", "addButtonLabel": "Add", "showPrice": True}, slot="xs")
p.text("right-nav", "<h2>Order summary</h2>", slot="sum")
p.add("billing-details", "right-nav", {"title": "Due today and ongoing", "maxScheduleLength": 2,
                                       "firstPaymentLabel": "Due today", "recurringPaymentLabel": "Then"}, slot="bill")
p.add("component-promo-code-redeem", "right-nav", {}, slot="promo")
p.add("cart-summary", "right-nav", {"totalLabel": "Due today"}, slot="cs")
p.add("initiate-checkout-button", "right-nav", {"buttonLabel": "Continue to checkout",
                                                "checkoutURL": "/tomferry-checkout"}, slot="go")
pages.append((p, []))

# 4. Checkout ---------------------------------------------------------------
CHECKOUT_CSS = """
/* Checkout styled after store.tomferry.com's checkout: system font, tall soft inputs,
   sentence-case headings, blue full-width "Pay now", grey order summary. */
body .lmo, body .lmo button, body .lmo input, body .lmo select, body .lmo label, body .lmo p, body .lmo span, body .lmo legend {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
}
body #nav-header-limio .navbar-logo-text { font-family: 'Barlow Condensed', sans-serif !important; }
body .lmo form h2, body [class*="tw-px-8"] h2 {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
  text-transform: none !important; letter-spacing: 0 !important; font-size: 21px !important; font-weight: 600 !important;
  color: #000 !important; line-height: 1.3 !important; }
/* columns */
body [class*="tw-px-8"]:first-child { background: #fff !important; padding: 40px 32px 56px !important; }
body [class*="tw-px-8"]:last-child { background: #f5f5f5 !important; border-left: 1px solid #e1e1e1; padding: 40px 32px 56px !important; }
@media (min-width: 1024px) {
  body [class*="tw-px-8"]:first-child > * { max-width: 560px; margin-left: auto !important; margin-right: auto !important; width: 100%; }
  body [class*="tw-px-8"]:last-child > * { max-width: 440px; width: 100%; }
}
@media (max-width: 1023px) {
  body [class*="tw-px-8"]:last-child { order: -1; border-left: 0; border-bottom: 1px solid #e1e1e1; padding: 20px 20px 24px !important; }
  body [class*="tw-px-8"]:first-child { padding: 28px 20px 48px !important; }
}
/* Contact heading above the email field */
body .lmo form.row::before { content: "Contact"; display: block; width: 100%; padding: 0 15px; margin: 0 0 4px;
  font-size: 21px; font-weight: 600; color: #000; }
body .lmo form .form-group { padding-top: 14px !important; margin-bottom: 0 !important; }
/* labels above, quiet */
body .lmo form label, body .lmo form legend { color: #707070 !important; font-size: 14px !important; font-weight: 400 !important; margin-bottom: 6px !important; }
body .lmo form .requiredField, body .lmo form .optionalField { display: none !important; }
/* inputs: tall, soft corners, light border */
body .lmo form input:not([type="radio"]):not([type="checkbox"]), body .lmo form select, body .lmo form textarea {
  height: 52px !important; padding: 0 14px !important; font-size: 16px !important; color: #000 !important;
  border: 1px solid #dedede !important; border-radius: 6px !important; background: #fff !important; box-shadow: none !important; width: 100%; }
body .lmo form input:focus, body .lmo form select:focus { border-color: #1773b0 !important; box-shadow: 0 0 0 1px #1773b0 !important; outline: none !important; }
body .lmo form h2 { padding-top: 28px !important; margin-bottom: 0 !important; }
/* payment section heading + reassurance line */
body .lmo form .payment-group { padding-top: 28px !important; }
body .lmo form .payment-group::before { content: "Payment"; display: block; font-size: 21px; font-weight: 600; color: #000; }
body .lmo form .payment-group::after { content: "All transactions are secure and encrypted."; display: block; font-size: 14px; color: #707070; margin-top: 4px; }
body .lmo form .payment-group fieldset { order: 1; }
body .lmo form .payment-group label { border: 1px solid #dedede !important; border-radius: 6px !important; padding: 14px 16px !important; background: #fff !important; }
body .lmo form .payment-group label:has(input:checked) { border-color: #1773b0 !important; background: #f0f5fa !important; }
/* terms */
body .lmo form [id="customerDetails.tcs-field"] legend { font-size: 17px !important; font-weight: 600 !important; color: #000 !important; }
body .lmo form [id="customerDetails.tcs-field"] input[type="checkbox"] { width: 20px; height: 20px; accent-color: #1773b0; border-radius: 4px; }
body .lmo form [id="customerDetails.tcs-field"] label p { color: #333 !important; font-size: 15px !important; margin: 0 !important; }
/* Pay now */
body .lmo form button[type="submit"], body .lmo form > button {
  width: 100% !important; height: 56px !important; margin: 28px 15px 0 !important; border-radius: 6px !important;
  background: #1773b0 !important; border: 0 !important; color: #fff !important; font-size: 19px !important; font-weight: 600 !important;
  text-transform: none !important; letter-spacing: 0 !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important; }
body .lmo form button[type="submit"]:hover, body .lmo form > button:hover { background: #135d8f !important; }
/* order summary */
body [class*="tw-px-8"]:last-child h2 { font-size: 19px !important; margin-bottom: 16px !important; }
body [class*="tw-px-8"]:last-child h3 { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
  text-transform: none !important; letter-spacing: 0 !important; color: #000 !important; }
body [class*="tw-px-8"]:last-child input { height: 44px !important; border: 1px solid #dedede !important; border-radius: 6px !important; background: #fff !important; }
body [class*="tw-px-8"]:last-child button { border-radius: 6px !important; text-transform: none !important; letter-spacing: 0 !important; font-size: 15px !important; }
body .tf-renew { font-size: 14px !important; line-height: 1.5 !important; color: #333 !important; margin: 20px 0 0 !important; }
body .tf-renew strong { color: #000; }
/* fixes after the first live look */
body .lmo form .select-group select, body .lmo form .select-group label select { height: 52px !important; min-height: 52px !important; padding: 0 14px !important; font-size: 16px !important; border-radius: 6px !important; border: 1px solid #dedede !important; }
body .lmo form .select-group label { width: 100%; }
body .lmo form .payment-group { display: flex !important; flex-direction: column; }
body .lmo form .payment-group::before { order: 0; }
body .lmo form .payment-group::after { order: 1; margin: 4px 0 4px !important; }
body .lmo form .payment-group fieldset { order: 2; flex-direction: column !important; flex-wrap: nowrap !important; gap: 10px !important; }
body .lmo form .payment-group fieldset label { width: 100% !important; display: flex !important; align-items: center; gap: 12px; min-height: 56px; margin: 0 !important; }
body .lmo form [id="customerDetails.tcs-field"] fieldset { padding: 0 !important; margin: 0 !important; }
body .lmo form [id="customerDetails.tcs-field"] legend { padding: 0 !important; margin: 0 0 4px !important; width: 100%; }
body .lmo form [id="customerDetails.tcs-field"] > fieldset > div { flex-wrap: nowrap !important; align-items: flex-start !important; gap: 12px !important; padding-top: 8px !important; }
body .lmo form [id="customerDetails.tcs-field"] input[type="checkbox"] { flex: 0 0 20px; margin-top: 2px !important; }
body .lmo form button[type="submit"], body .lmo form > button { width: calc(100% - 30px) !important; }
body .lmo form .payment-group::after { content: none !important; display: none !important; }
body .lmo form .payment-group fieldset::before { content: "All transactions are secure and encrypted."; display: block; width: 100%; font-size: 14px; color: #707070; margin: -6px 0 4px; }
/* Limio sets min-height:400px inline on the Zuora card box; the iframe is ~225px, so drop it */
body .lmo #zuora_payment { min-height: 0 !important; }
"""

p = Page("Tom Ferry Checkout", "tomferry-checkout", template="6040", auth=True, title="Checkout")
# Sam edits this form by hand (T&Cs, consent record, tf-charge-summary; Brokerage removed 16 Dec).
# Rebuilds must never replace its components: only the CSS below is pushed.
p.keep_live_assets = True
p.nav()
form = tpl_props("ChiroTouch_Checkout.json", "form")
form["orderCompleteURL"] = "/tomferry-complete"
# Sam (15 Dec): match store.tomferry.com's checkout: contact (email) first, no asterisks,
# store wording on the address fields, "Pay now".
form.update({"requiredLabel": "", "optionalLabel": "", "submitLabel": "Pay now"})
ORDER = {"LimioEmailField": 0, "LimioFirstNameField": 1, "LimioLastNameField": 2}
for s in form["subcomponentMetadata"]:
    s["id"] = str(uuid.uuid5(NS, "tomferry-checkout:" + s["id"]))
    cp = s["componentProps"]
    if s["component"] == "LimioEmailField":
        cp.update({"label": "Email", "col": 12})
    if s["component"] in ("LimioFirstNameField", "LimioLastNameField"):
        cp["col"] = 6
    if cp.get("name") == "customerDetails.company":
        cp.update({"label": "Brokerage", "col": 12})
    if s["component"] == "AddressFields":
        cp.update({"heading": "Billing address", "countryFieldOnTopOfAddress": True, "countryLabel": "Country/Region",
                   "address1Label": "Address", "address2Label": "Apartment, suite, etc. (optional)",
                   "cityLabel": "City", "stateLabel": "State", "postalCodeLabel": "ZIP code",
                   "address1Column": 12, "address2Column": 12, "cityColumn": 12, "stateColumn": 6,
                   "postalCodeColumn": 6, "countryColumn": 12,
                   "invalidStateMessage": "State is required", "invalidPostalCodeMessage": "ZIP code is required"})
    if cp.get("name") == "customerDetails.tcs":
        cp["label"] = "Tom Ferry Terms"
        cp["checkboxOptions"][0]["value"] = "<p>I have read and agree to the Terms and Conditions of Tom Ferry Coaching</p>"
# email first, like the store's Contact section
form["subcomponentMetadata"].sort(key=lambda s: ORDER.get(s["component"], 3))
p.add("form", "left-nav", form, slot="form")
p.text("right-nav", "<h2>Your cart</h2>", slot="h")
p.add("cart-items", "right-nav", {"readOnly": False, "showIcons": True,
                                  "cartItemName": "{{data.attributes.display_name__limio}} Coaching",
                                  "addOnItemName": "{{data.attributes.display_name__limio}}",
                                  "offerInformation": "{{data.attributes.checkout_description__limio}}",
                                  "addOnInformation": "<p>{{data.attributes.display_external_price}}</p>"}, slot="items")
p.add("cross-sell", "right-nav", {"heading": "Add your Business Partner", "addButtonLabel": "Add",
                                  "showPrice": True}, slot="xs")
p.add("billing-details", "right-nav", {"title": "Due today and ongoing", "maxScheduleLength": 2,
                                       "firstPaymentLabel": "Due today", "recurringPaymentLabel": "Then"}, slot="bill")
p.add("component-promo-code-redeem", "right-nav", {}, slot="promo")
p.add("cart-summary", "right-nav", {"totalLabel": "Total"}, slot="cs")
p.text("right-nav", "<p class=\"tf-renew\">Your cart contains an automatically renewing subscription. By clicking \"Pay now,\" "
       "<strong>you expressly and affirmatively agree that you will be automatically charged the recurring amount(s) shown "
       "in your cart (plus taxes) until the subscription ends or you cancel. You may cancel anytime from your account.</strong></p>",
       slot="renew")
p.extra_css = CHECKOUT_CSS
pages.append((p, []))

# 5. Order complete ----------------------------------------------------------
COMPLETE_CSS = """
body .limio-body-6040 h2, body [class*="tw-px-8"] .limio-component h2 { margin: 0 0 12px !important; }
body [class*="tw-px-8"] { gap: 0 !important; }
body [class*="tw-px-8"]:first-child > .limio-component:first-child h2::before {
  content: "\\2713"; display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; margin-bottom: 20px;
  border-radius: 50%; background: rgba(243, 111, 33, .12); color: #F36F21; font-size: 24px; font-family: 'Barlow', sans-serif; }
body [class*="tw-px-8"]:first-child > .limio-component:first-child h2 { font-size: 40px !important; line-height: 1.05 !important; }
body [class*="tw-px-8"]:first-child > .limio-component:first-child p { font-size: 18px !important; line-height: 1.55 !important; color: #5b6372 !important; margin: 0 0 32px !important; }
body .order-details-container { background: #fff !important; border: 1px solid #e3e6eb !important; border-radius: 12px !important;
  padding: 28px !important; margin: 0 0 24px !important; box-shadow: 0 6px 20px rgba(20, 28, 41, .05); }
body .order-details-header { align-items: center !important; justify-content: space-between !important; padding-bottom: 20px !important;
  margin-bottom: 24px !important; border-bottom: 1px solid #e3e6eb !important; }
body .order-details-header .order-details, body .order-details-header .order-details * { font-family: 'Barlow Condensed', sans-serif !important;
  font-size: 20px !important; font-weight: 700 !important; text-transform: uppercase; letter-spacing: .03em; color: #141C29 !important; margin: 0 !important; padding: 0 !important; }
body .order-details-header button { background: transparent !important; border: 1px solid #e3e6eb !important; color: #141C29 !important;
  font-family: 'Barlow', sans-serif !important; font-size: 14px !important; font-weight: 600 !important; text-transform: none !important; letter-spacing: 0 !important; padding: 8px 14px !important; }
body .order-details-header button:hover { border-color: #F36F21 !important; color: #F36F21 !important; background: transparent !important; }
body .order-details-container .tw-gap-6 { gap: 20px !important; }
body .order-details-container .tw-gap-6 > div > *:first-child { font-size: 12px !important; font-weight: 700 !important; letter-spacing: .1em !important;
  text-transform: uppercase !important; color: #5b6372 !important; margin: 0 0 6px !important; }
body .order-details-container .tw-gap-6 > div > *:not(:first-child), body .order-details-container .tw-gap-6 > div p { font-size: 16px !important; line-height: 1.5 !important; color: #212121 !important; margin: 0 !important; }
body [class*="tw-px-8"]:first-child > .limio-component:last-child button { width: auto !important; min-width: 240px; padding: 14px 32px !important; }
body [class*="tw-px-8"]:last-child > .limio-component:first-child h2 { margin-bottom: 24px !important; }
body [class*="tw-px-8"]:last-child .tw-gap-y-4 { row-gap: 20px !important; }
"""

p = Page("Tom Ferry Complete", "tomferry-complete", template="6040", auth=True, title="Welcome to Tom Ferry Coaching")
p.nav(ACCOUNT_NAV, "/tomferry-account")
p.text("left-nav", "<h2>You're in. Welcome to Tom Ferry Coaching.</h2><p>Your coach will reach out to book "
       "your first session. A confirmation email is on its way.</p>", slot="h")
p.add("order-complete-details", "left-nav", {"headingLabel": "", "downloadInvoiceButtonLabel": "Download receipt"}, slot="ocd")
p.add("button", "left-nav", {"buttonLabel": "Go to my account", "redirectURL": "/tomferry-account"}, slot="btn")
# Remembers this order's subscription number(s) and adds ?claim= to account links (tf-claim, invisible)
p.add("custom:tf-claim", "left-nav", {"mode": "remember", "accountPath": "/tomferry-account"}, slot="claim")
p.text("right-nav", "<h2>Order summary</h2>", slot="sum")
p.add("cart-items", "right-nav", {"readOnly": True, "showIcons": True,
                                  "cartItemName": "{{data.attributes.display_name__limio}} Coaching",
                                  "addOnItemName": "{{data.attributes.display_name__limio}}",
                                  "offerInformation": "{{data.attributes.checkout_description__limio}}"}, slot="items")
p.add("cart-summary", "right-nav", {}, slot="cs")
# Sam (15 Dec): tidier complete page: consistent left edge, spacing rhythm, details in a card
p.extra_css = COMPLETE_CSS
pages.append((p, []))

# 6. Self-serve: subscription -----------------------------------------------
p = Page("Tom Ferry Account", "tomferry-account", auth=True, title="My coaching plan")
p.nav(ACCOUNT_NAV, "/tomferry-account")
# Sam: lifted stripe-demo portal-home (as tf-portal-home, no CRN) instead of the subscriptions table.
# Its defaults carry the three actions: change billing frequency, manage payments, cancel.
# Props as set by hand in admin (snapshotted 15 Dec into tf_portal_home_props.json so a rebuild keeps them)
p.add("custom:tf-portal-home", "body", json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "tf_portal_home_props.json"))), slot="home")
# Invisible guest-to-account linking: claims the subscription tf-claim remembered on the complete page
p.add("custom:tf-claim", "body", {"mode": "claim", "accountPath": "/tomferry-account"}, slot="claim")
p.footer()
pages.append((p, []))

p = Page("Tom Ferry Change Plan", "tomferry-change-plan", auth=True, title="Change plan")
p.nav(ACCOUNT_NAV, "/tomferry-account")
# Sam: custom component = update-subscription-offers + an "Upgrade tier / Change billing frequency" toggle.
# Every Tom Ferry offer is on the page so any upgrade/downgrade target can be shown.
p.add("custom:tf-change-plan", "body", {}, slot="cp")
pages.append((p, [f"/offers2/Tom Ferry {t} {c}" for t in ("Core", "Elite", "Team") for c in ("Monthly", "Annual")] + EVENT_OFFERS))

# Sam (15 Dec): cancel survey first, then each reason has its own outcome:
#   too expensive -> save offer, don't need it all -> lower tiers, unhappy / other -> what you'll lose.
SURVEY_CSS = """
body .contentWrapper { display: block !important; }
body main.container { max-width: 720px !important; padding: 64px 24px 80px !important; font-family: 'Barlow', sans-serif !important; }
body main.container .heading { font-family: 'Barlow Condensed', sans-serif !important; font-size: 56px !important; font-weight: 800 !important;
  text-transform: uppercase; color: #141C29 !important; line-height: 1 !important; margin: 0 0 16px !important;
  padding-bottom: 14px; border-bottom: 4px solid #F36F21; display: inline-block; }
body main.container .paragraph { font-size: 18px !important; color: #5b6372 !important; font-weight: 400 !important; margin: 0 0 40px !important; }
body main.container .reasonListHeading { font-family: 'Barlow Condensed', sans-serif !important; font-size: 28px !important; font-weight: 700 !important;
  text-transform: uppercase; color: #141C29 !important; margin: 0 0 20px !important; }
body main.container .reasonListItem { display: flex !important; align-items: center; gap: 16px; background: #fff; border: 1px solid #e3e6eb;
  border-radius: 8px; padding: 0 22px !important; margin: 0 0 12px !important; min-height: 64px; cursor: pointer; transition: border-color .15s ease, box-shadow .15s ease; }
body main.container .reasonListItem:hover { border-color: #F36F21; }
body main.container .reasonListItem:has(input:checked) { border-color: #F36F21; box-shadow: 0 0 0 3px rgba(243,111,33,.15); }
body main.container .radioButton { width: 22px !important; height: 22px !important; accent-color: #F36F21; flex: 0 0 auto; margin: 0 !important; }
body main.container .reasonListItemLabel { flex: 1; font-size: 17px !important; font-weight: 600 !important; color: #141C29 !important; padding: 20px 0 !important; margin: 0 !important; cursor: pointer; }
body main.container .textbox { width: 100%; border: 1px solid #e3e6eb; border-radius: 8px; padding: 12px 14px; font-size: 16px; }
body main.container .divider { border: 0 !important; border-top: 1px solid #e3e6eb !important; margin: 32px 0 !important; }
body main.container .list { display: flex !important; flex-wrap: wrap; gap: 16px; padding: 0 !important; margin: 0 !important; }
body main.container .listItem { margin: 0 !important; }
body main.container .listItem:last-child { order: -1; }
body main.container .listItem button { min-width: 240px; padding: 16px 28px !important; border-radius: 4px !important; font-family: 'Barlow Condensed', sans-serif !important;
  font-size: 18px !important; font-weight: 700 !important; letter-spacing: .06em; text-transform: uppercase; height: auto !important; }
body main.container .listItem:last-child button { background: #F36F21 !important; border: 2px solid #F36F21 !important; color: #fff !important; }
body main.container .listItem:last-child button:hover { background: #d95c12 !important; border-color: #d95c12 !important; }
body main.container .listItem:first-child button { background: #fff !important; border: 2px solid #c5cad3 !important; color: #5b6372 !important; }
body main.container .listItem:first-child button:hover:not(:disabled) { border-color: #141C29 !important; color: #141C29 !important; }
body main.container .listItem:first-child button:disabled { opacity: .55; }
"""

p = Page("Tom Ferry Cancel", "tomferry-cancel", auth=True, title="Before you go")
p.nav(ACCOUNT_NAV, "/tomferry-account")
p.add("custom:cancel-survey-radio-button-create-basket", "body", {
    "title": "Before you go",
    "subtitle": "Tell us why you're thinking of leaving, and we'll see what we can do.",
    "reasonsHeading": "Why do you want to cancel your coaching?",
    "reasons": [
        {"label": "It's too expensive right now", "value": "Too expensive", "url": "/tomferry-cancel-save", "createBasket__limio_boolean": False},
        {"label": "I don't need everything in my plan", "value": "Don't need all the features", "url": "/tomferry-downgrade", "createBasket__limio_boolean": True},
        {"label": "I'm not happy with my coaching experience", "value": "Not happy with the experience", "url": "/tomferry-cancel-confirm", "createBasket__limio_boolean": False},
    ],
    "otherReasonLabel": "Other", "otherReasonValue": "Other", "otherReasonUrl": "/tomferry-cancel-confirm",
    "showOtherReason": True, "captureOtherReasonText": True, "otherReasonCaptureTextLabel": "Tell us a bit more (optional)",
    "showImage": False, "imageUrl": "",
    "cancelButtonText": "Continue to cancel", "keepSubscriptionButtonText": "Keep my coaching", "keepSubscriptionUrl": "/tomferry-account",
}, slot="survey")
p.extra_css = SURVEY_CSS
pages.append((p, []))

p = Page("Tom Ferry Cancel Save", "tomferry-cancel-save", auth=True, label="tomferrysave", title="An offer to stay")
p.nav(ACCOUNT_NAV, "/tomferry-account")
p.add("cancel-save-offer", "body", {
    "heading": "Stay with Tom Ferry Coaching for less",
    "subheading__limio_richtext": "<p>We'd hate to see your momentum stop. Here's 25% off your next 3 months.</p>",
    "detailedSubheading": "Your coach, Revii and every session stay exactly as they are.",
    "discountDetails": "Get {{discountRate}} off for the next {{discountPeriod}}.",
    "imagePosition": "top", "offerLineText": "Your offer", "confirmOfferButtonLabel": "Claim 25% off",
    "processChangeSub": "onPageWithModal",
    "confirmHeading": "Claim 25% off your next 3 months?",
    "confirmSubheading": "<p>The discount starts on your next billing date. Nothing else about your plan changes.</p>",
    "confirmationOk": "Yes, claim my discount", "confirmationCancel": "Go back",
    "redirectUrl": "/tomferry-account", "showPaymentMethod": False,
    "showAdditionalButtons": True,
    "additionalButtons": [{"label": "No thanks, continue to cancel", "url": "/tomferry-cancel-confirm"}, {"label": "Back to my account", "url": "/tomferry-account"}],
}, slot="save")
pages.append((p, ["/offers2/Tom Ferry Cancel Save"]))

p = Page("Tom Ferry Downgrade", "tomferry-downgrade", auth=True, title="Find a plan that fits")
p.nav(ACCOUNT_NAV, "/tomferry-account")
p.add("custom:tf-change-plan", "body", {"mode": "downgrade"}, slot="cp")
pages.append((p, [f"/offers2/Tom Ferry {t} {c}" for t in ("Core", "Elite", "Team") for c in ("Monthly", "Annual")] + EVENT_OFFERS))

CANCEL_CONFIRM_CSS = """
/* Cancel confirm: the "what you'll lose" card matches the tf-cancel-reason form card */
body .lbc-container { background: transparent !important; padding: 0 !important; display: block !important; min-height: 0 !important;
  font-family: "Barlow", "Helvetica Neue", Arial, sans-serif !important; }
body .lbc-card { display: flex; flex-direction: column; align-items: stretch; max-width: none !important; width: 100%;
  background: #fff !important; border: 1px solid #E3E6EB !important; border-top: 4px solid #F36F21 !important; border-radius: 12px !important;
  box-shadow: none !important; padding: 28px !important; text-align: left !important; margin: 0 0 24px; }
body .lbc-card .lbc-heading { order: 1; font-family: "Barlow Condensed", sans-serif !important; text-transform: uppercase; font-weight: 800 !important;
  font-size: 30px !important; line-height: 1.05 !important; color: #141C29 !important; margin: 0 0 8px !important; text-align: left !important; }
body .lbc-card .lbc-subheading { order: 2; font-size: 16px !important; color: #5B6372 !important; margin: 0 0 20px !important; text-align: left !important; }
body .lbc-card .lbc-plan-badge { order: 3; align-self: flex-start; background: #fff !important; border: 1px solid #E3E6EB !important;
  border-radius: 6px !important; padding: 8px 14px !important; margin: 0 0 16px !important; }
body .lbc-card .lbc-plan-name { font-size: 15px !important; font-weight: 600 !important; color: #141C29 !important; }
body .lbc-card .lbc-plan-price, body .lbc-card .lbc-plan-price p { font-size: 15px !important; color: #5B6372 !important; }
body .lbc-card .lbc-features { order: 4; border-radius: 6px !important; padding: 18px 20px !important; }
body .lbc-card .lbc-features, body .lbc-card .lbc-features p, body .lbc-card .lbc-features li { font-family: "Barlow", sans-serif !important; font-size: 15px !important; }
body .lbc-card .lbc-features p { margin: 0 0 6px !important; color: #3f4757 !important; line-height: 1.5; }
body .lbc-card .lbc-features p:first-child, body .lbc-card .lbc-features strong { color: #141C29 !important; font-weight: 600 !important; }
body .lbc-card .lbc-addons-section { order: 5; text-align: left !important; }
body .lbc-card .lbc-addons-heading { font-family: "Barlow Condensed", sans-serif !important; text-transform: uppercase; font-weight: 800 !important;
  font-size: 22px !important; color: #141C29 !important; text-align: left !important; }
body .lbc-card .lbc-addons-description { text-align: left !important; color: #5B6372 !important; }
/* Both columns start their cards at the same height */
body .tfcr, body .lbc-card { margin-top: 0 !important; }
"""

# Sam (15 Dec): nothing is cancelled here. The form creates a Salesforce Case (Web-to-Case, reason =
# Description) and a support rep cancels from LFS in the demo. Losses on the right.
p = Page("Tom Ferry Cancel Confirm", "tomferry-cancel-confirm", template="6040", auth=True, title="Cancel coaching")
p.nav(ACCOUNT_NAV, "/tomferry-account")
p.add("custom:tf-cancel-reason", "left-nav", {
    "heading": "Help us do better",
    "intro": "Tell us why and your coaching team will be in touch to finish your cancellation.",
    "label": "Tell us more about why you're cancelling", "placeholder": "What could we have done differently?",
    "submitLabel": "Request cancellation", "keepLabel": "Keep my coaching", "keepUrl": "/tomferry-account",
    "successHeading": "We've got your request",
    "successMessage": "Your coaching team will be in touch within one business day to finish your cancellation. "
                      "Your coaching carries on as normal until then.",
    "backLabel": "Back to my account", "backUrl": "/tomferry-account",
    "webToCaseUrl": "https://saasdemo3-dev-ed.develop.my.salesforce.com/servlet/servlet.WebToCase?encoding=UTF-8",
    "salesforceOrgId": "00DQH000002gPQf", "caseSubject": "Coaching cancellation request", "caseOrigin": "Web", "caseReason": "",
}, slot="reason")
p.add("custom:loss-benefit-cancel", "right-nav", {
    "heading": "Before you go: here's what you'll lose",
    "subheading": "If you cancel, your coaching ends at the close of your current term.",
    "primaryColor": "#141C29", "showPlanName": True, "showPrice": True,
    "addOnsHeading": "You'll also lose", "addOnDescription": "Your Business Partner's access ends too:",
}, slot="loss")
p.extra_css = CANCEL_CONFIRM_CSS
pages.append((p, []))

p = Page("Tom Ferry Update Details", "tomferry-update-details", template="6040", auth=True, title="Review your changes")
p.nav(ACCOUNT_NAV, "/tomferry-account")
p.text("left-nav", "<h2>Your new plan</h2>", slot="h")
p.add("update-cart-items", "left-nav", {"offerInformation": "{{data.attributes.checkout_description__limio}}",
                                        "addOnInformation": "<p>{{data.attributes.display_external_price}}</p>"}, slot="uci")
p.add("compatible-add-ons", "left-nav", {"heading": "Add your Business Partner", "buttonLabel": "Add",
                                         "noAddOnsAvailableText": "No add-ons available for this plan"}, slot="cao")
p.text("right-nav", "<h2>Your changes</h2>", slot="h2")
p.add("separator", "right-nav", {}, slot="sep")
p.add("change-summary", "right-nav", {}, slot="chg")
p.add("cart-summary", "right-nav", {}, slot="cs")
p.add("billing-details", "right-nav", {"title": "Billing schedule", "maxScheduleLength": 2}, slot="bill")
p.add("self-service-form", "right-nav", {"redirectUrl": "/tomferry-account", "submitLabel": "Confirm changes",
                                         "subcomponentMetadata": []}, slot="ssf")
pages.append((p, []))

# 7. Self-serve: finance ----------------------------------------------------
BILLING_CSS = """
/* Billing: left-aligned section headers, plain-text subheadings, invoice table that never clips */
body [class*="tw-px-8"] { min-width: 0; }
body [class*="tw-px-8"] .limio-component h2 { text-align: left !important; font-size: 34px !important; margin: 0 0 6px !important; }
body [class*="tw-px-8"] .limio-component h3 { text-align: left !important; font-family: 'Barlow', sans-serif !important;
  text-transform: none !important; letter-spacing: 0 !important; font-weight: 400 !important; font-size: 17px !important;
  line-height: 1.45 !important; color: #5b6372 !important; margin: 0 0 24px !important; }
body [class*="tw-px-8"] > .limio-component > div { text-align: left; }
body [class*="tw-px-8"] .tw-max-w-4xl { max-width: none !important; width: 100% !important; padding: 0 !important; overflow-x: auto; }
body [class*="tw-px-8"] table { width: 100% !important; border-collapse: collapse; background: #fff; border: 1px solid #e3e6eb; border-radius: 8px; }
body [class*="tw-px-8"] .Headings { display: block !important; padding: 0 !important; margin: 0 0 8px !important; }
body [class*="tw-px-8"] .HeadingsWrapper { max-width: none !important; width: 100% !important; margin: 0 !important; padding: 0 !important; }
body [class*="tw-px-8"] table { table-layout: auto; }
body .lmo [class*="tw-px-8"] table th.tw-px-4, body .lmo [class*="tw-px-8"] table td.tw-px-4,
body .lmo [class*="tw-px-8"] table th, body .lmo [class*="tw-px-8"] table td { padding-left: 8px !important; padding-right: 8px !important; }
body [class*="tw-px-8"] table th { font-size: 12px !important; line-height: 1.3 !important; text-transform: uppercase; letter-spacing: .03em;
  color: #5b6372 !important; font-weight: 600 !important; padding: 10px 10px !important; background: #f7f8fa; text-align: left; }
body [class*="tw-px-8"] table td { padding: 12px 10px !important; font-size: 14px; border-top: 1px solid #eef0f3; }/* Payment methods: one card per row, full column width (Sam, 15 Dec). Scoped to the component
   with no table, so the invoices column is untouched. */
body [class*="tw-px-8"] .limio-component:not(:has(table)):not(:has(h2)) { width: 100% !important; max-width: 100% !important; }
body [class*="tw-px-8"] .limio-component:not(:has(table)) [class*="tw-grid-cols"],
body [class*="tw-px-8"] .limio-component:not(:has(table)) [class*="grid-cols"] {
  display: grid !important; grid-template-columns: minmax(0, 1fr) !important; gap: 16px !important;
  width: 100% !important; max-width: 100% !important; margin-left: 0 !important; margin-right: 0 !important; }
body [class*="tw-px-8"] .limio-component:not(:has(table)) [class*="tw-flex-wrap"]:has(> :nth-child(2)) {
  flex-direction: column !important; flex-wrap: nowrap !important; gap: 16px !important; width: 100% !important; margin: 0 !important; }
body [class*="tw-px-8"] .limio-component:not(:has(table)) [class*="grid-cols"] > *,
body [class*="tw-px-8"] .limio-component:not(:has(table)) [class*="tw-flex-wrap"]:has(> :nth-child(2)) > * {
  width: 100% !important; max-width: 100% !important; min-width: 0 !important; flex: 0 0 auto !important; margin-left: 0 !important; margin-right: 0 !important; box-sizing: border-box; }
"""

p = Page("Tom Ferry Billing", "tomferry-billing", template="6040", auth=True, title="Billing")
p.nav(ACCOUNT_NAV, "/tomferry-account")
# Two columns (Sam, 15 Dec): invoices left (the wide column, so the table fits), payment methods right
p.add("headings", "left-nav", {"heading": "Invoices", "subheading": "Download or pay your coaching invoices.",
                               "headingColor__limio_color": "#141C29", "subheadingColor__limio_color": "#5b6372"}, slot="h2")
p.add("invoices-table", "left-nav", {"allowPay": True, "allowDownload": True, "changePayURL": "/tomferry-billing",
                                     "noDefaultButtonURL": "/tomferry-billing"}, slot="inv")
p.add("headings", "right-nav", {"heading": "Payment methods", "subheading": "Manage the cards and bank accounts on file.",
                                "headingColor__limio_color": "#141C29", "subheadingColor__limio_color": "#5b6372"}, slot="h1")
p.add("saved-payment-methods", "right-nav", {"addPaymentMethodUrl": "/tomferry-add-payment"}, slot="spm")
p.extra_css = BILLING_CSS
pages.append((p, []))

p = Page("Tom Ferry Add Payment Method", "tomferry-add-payment", template="6040", auth=True, title="Add a payment method")
p.nav(ACCOUNT_NAV, "/tomferry-account")
p.text("left-nav", "<h2>Add a payment method</h2>", slot="h")
p.add("separator", "left-nav", {}, slot="sep")
ssf = tpl_props("ChiroTouch_Add_Payment_Method.json", "self-service-form")
ssf["redirectUrl"] = "/tomferry-billing"
for s in ssf["subcomponentMetadata"]:
    s["id"] = str(uuid.uuid5(NS, "tomferry-add-payment:" + s["id"]))
p.add("self-service-form", "left-nav", ssf, slot="ssf")
p.text("right-nav", "<h3>Keep your billing details up to date</h3><p>Payments are processed securely. "
       "You can change or remove a saved payment method at any time.</p>", slot="side")
pages.append((p, []))

# 8. Add-ons publishing page (puts the add-ons in the shop index) -----------
p = Page("Tom Ferry Addons To Publish", "tomferry-addons-to-publish", label="tomferryaddons", title="Tom Ferry add-ons")
p.nav()
p.text("body", "<p>Internal: publishes the Tom Ferry Business Partner add-ons.</p>", slot="t")
pages.append((p, ["/add_ons/Tom Ferry Business Partner " + n for n in
                  ("Core Monthly", "Elite Monthly")]))


def main():
    def exists(path):
        return subprocess.run(["limio", "catalog", "get", path, "-e", ENV], capture_output=True).returncode == 0
    for page, offer_paths in pages:
        if ONLY and page.route not in ONLY:
            continue
        if not exists(f"tags/{page.route}"):
            tfn = os.path.join(OUT, f"tag_{page.route}.json")
            json.dump({"name": page.route, "baseTemplate": "/config/templates/tags/default", "record_type": "tag"},
                      open(tfn, "w"))
            sh("catalog", "create", f"tags/{page.route}", "--data", f"@{tfn}")
        item = page.item(refs(offer_paths) if not DRY else [])
        fn = os.path.join(OUT, page.route + ".json")
        json.dump(item, open(fn, "w"), indent=1)
        if exists(f"pages2/{page.name}"):
            # Keep the auth set by hand in admin (Sam put post-purchase pages on tf-auth, 15 Dec)
            live = json.loads(subprocess.run(["limio", "catalog", "get", f"pages2/{page.name}", "--nocache", "-e", ENV],
                                             capture_output=True, text=True).stdout or "{}")
            live = live.get("data", live)
            if live.get("pageAuthProvider") is not None:
                item["pageAuthProvider"] = live["pageAuthProvider"]
                item["isAuthenticated"] = bool(live.get("isAuthenticated"))
            afn = fn.replace(".json", ".assets.json")
            ofn = fn.replace(".json", ".offers.json")
            cfn = fn.replace(".json", ".css")
            json.dump(item["assets"], open(afn, "w"))
            json.dump(item["offers"], open(ofn, "w"))
            open(cfn, "w").write(item["pageStyle"])
            comp_sets = [] if page.keep_live_assets else ["--set", f"data.assets=@{afn}", "--set", f"data.offers=@{ofn}"]
            sh("catalog", "put", f"pages2/{page.name}", *comp_sets, "--set", f"data.pageStyle=@{cfn}",
               "--set", f"data.isAuthenticated={json.dumps(item['isAuthenticated'])}",
               "--set", f"data.pageAuthProvider={json.dumps(item['pageAuthProvider'])}",
               "--set", f"data.baseTemplate={json.dumps(item['baseTemplate'])}",
               *(["--set", f"data.referencedLabel={json.dumps(page.label)}"] if page.label else []))
        else:
            sh("catalog", "create", f"pages2/{page.name}", "--data", f"@{fn}")


if __name__ == "__main__":
    main()
