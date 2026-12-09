import * as React from "react"
import { LoadingSpinner } from "@limio/design-system"
import { Button as _Button } from "@limio/component-library"
import { useStore, useDispatch } from "@limio/shop"
import { sendOrder } from "@limio/shop/src/shop/helpers/postRequests.ts"
import { getRecaptchaToken } from "@limio/shop/src/shop/checkout/helpers"
import { getAppConfigValue } from "@limio/shop/src/shop/appConfig"
import { setOrderResults } from "@limio/shop-redux/src/shop/redux"
import { reduceOrderBody } from "./helpers.ts"
import { useLimioPageContext } from "@limio/sdk"

function SubmitButton({ buttonLabel, redirectURL }: { buttonLabel: string; redirectURL: string }): React.ReactNode {
  const store = useStore()
  const dispatch = useDispatch()
  const [submitting, setSubmitting] = React.useState(false)
  const { actions } = useLimioPageContext()

  const handleClick = async () => {
    setSubmitting(true)
    const state = store.getState()
    const order = state.order

    const recaptchaId = getAppConfigValue(["analytics", "google_recaptcha_v3"])
    const unverifiedRecaptchaToken = await getRecaptchaToken(recaptchaId)

    const orderToSend = reduceOrderBody(order)

    const orderResults = await sendOrder(
      orderToSend,
      {
        "x-limio-recaptcha": unverifiedRecaptchaToken
      },
      { action: actions.sendOrder }
    )

    dispatch(setOrderResults(orderResults))

    if (orderResults.error) {
      setSubmitting(false)
    } else if (redirectURL) {
      // Preserve current query params in the redirect
      const url = new URL(redirectURL, window.location.origin)
      // (but not the spent update basket: the billing page should load fresh)
      new URLSearchParams(window.location.search).forEach((value, key) => {
        if (key !== "basket") url.searchParams.set(key, value)
      })
      window.location.href = url.toString()
    }
  }

  return (
    <_Button onClick={handleClick} className="tw-w-full tw-my-1" variant="primary" disabled={submitting}>
      {submitting ? <LoadingSpinner /> : buttonLabel}
    </_Button>
  )
}

export default SubmitButton
