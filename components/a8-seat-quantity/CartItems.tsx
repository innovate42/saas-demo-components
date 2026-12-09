import * as React from "react"
import { useCheckout } from "@limio/internal-checkout-sdk"
import { Banner, Separator } from "@limio/component-library"

import OfferRow from "./components/OfferRow"
import AddOnRow from "./components/AddOnRow"

function CartItems(): React.JSX.Element | null {
  const { useCheckoutSelector } = useCheckout()
  const orderItems = useCheckoutSelector((state) => state.order.orderItems)

  // The orderItems array for update subscription contains both:
  //  - the offer being added
  //  - the offer being removed (required as part of subscription change logic)
  //
  // Product decision (LI-9810): The Cart should only display items the user
  // is actively purchasing, not items being removed. For that reason, we
  // explicitly hide the "remove offer" item from the UI.
  // We also want to Offer to display first, then any Add-Ons.
  const updatedOfferItems = orderItems.filter((item) => item.orderItemActionType === "update" && item.type === "subscription_offer")
  const addedOfferItem = orderItems.find((item) => item.orderItemActionType !== "remove" && item.type === "offer")
  const addedAddOnOrderItems = orderItems.filter((item) => item.orderItemActionType !== "remove" && item.type == "add_on")

  return (
    <div>
      <Separator className="tw-my-8" />
      <div className="tw-flex tw-flex-col tw-gap-8">
          {updatedOfferItems.map((addOnOrderItem) => (
              <OfferRow key={addOnOrderItem.id} orderItem={addOnOrderItem} />
          ))}
          {addedOfferItem && <OfferRow orderItem={addedOfferItem} />}
          {addedAddOnOrderItems.map((addOnOrderItem) => (
              <AddOnRow key={addOnOrderItem.id} orderItem={addOnOrderItem} />
          ))}
      </div>
      <Separator className="tw-my-8" />
    </div>
  )
}

CartItems.Skeleton = (): React.JSX.Element => (
  <div className="tw-flex tw-flex-col">
    <Separator className="tw-my-8" />
    <OfferRow.Skeleton />
    <Separator className="tw-my-8" />
  </div>
)

CartItems.Error = (): React.JSX.Element => (
  <div className="tw-flex tw-justify-center tw-w-full">
    <Banner variant="error" className="tw-text-text-secondary tw-py-4">
      Something went wrong while loading your cart items. Please try again later.
    </Banner>
  </div>
)

export default CartItems
