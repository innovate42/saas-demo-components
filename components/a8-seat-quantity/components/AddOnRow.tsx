import React from "react"
import type { OrderItem } from "@limio/types"
import { useBasket, captureException } from "@limio/sdk"
import { ProductInfo, LineItemInfo, Text } from "@limio/component-library"
import { parseString, encodeDates } from "@limio/shop/src/helpers/string.ts"
import { useComponentStaticProps } from "../componentStaticProps"
import { useToaster } from "@limio/ui-toaster"
import { formatCurrencyForCurrentLocale } from "@limio/shop/src/format"
import { QuantityControl } from "@limio/cart/QuantityControl"


type AddOnRowProps = {
  orderItem: OrderItem
}

function AddOnRow({ orderItem }: AddOnRowProps): React.JSX.Element {
  const { addOnInformation } = useComponentStaticProps()
  const { toaster } = useToaster()

  const { offer: addOnOffer, id, orderLineItem, quantity } = orderItem
  const { removeFromBasket, updateItemQuantity, basketLoading } = useBasket()

  const displayName = addOnOffer.data.attributes.display_name__limio

  const onQuantityChange = async (quantity: number) => {
    await updateItemQuantity(id, quantity)
  }

  const onRemove = async () => {
    try {
      await removeFromBasket({ id })
    } catch (err) {
      captureException(err)
      toaster.error("Failed to remove the add-on from your cart. Please try again.")
    }
  }

  return (
    <div className="tw-flex tw-flex-col tw-gap-y-4" data-testid="cart-item">
      <div className="tw-flex tw-gap-4 tw-w-full tw-flex-col sm:tw-flex-row">
        <div className="tw-flex tw-gap-x-4 ">
          <div className="tw-flex tw-flex-col tw-gap-y-1">
            <Text size="medium" weight="emphasised" className="tw-text-text-primary" data-testid="item-description">
              {displayName}
            </Text>
            {addOnInformation && <Text className="tw-text-text-tertiary" content={parseString(addOnInformation, addOnOffer, encodeDates)} />}
          </div>
          <div className="tw-block tw-ml-auto sm:tw-hidden">
            <ProductInfo.RemoveButton label={displayName} onRemove={onRemove} loading={basketLoading} />
          </div>
        </div>
        <div className="tw-ml-auto tw-flex tw-gap-x-8 tw-items-center tw-justify-between sm:tw-items-start sm:tw-w-auto sm:tw-justify-normal ">
          <QuantityControl offer={addOnOffer} quantity={quantity} onChange={onQuantityChange} data-testid="item-quantity" disabled={basketLoading} />

          <LineItemInfo.PriceBlock>
            <Text size="large" weight="emphasised" className="tw-text-text-primary" data-testid="item-price">
              {formatCurrencyForCurrentLocale(orderLineItem.lineItemTotal, orderLineItem.currency)}
            </Text>
          </LineItemInfo.PriceBlock>
          <div className="tw-hidden sm:tw-block">
            <ProductInfo.RemoveButton label={displayName} onRemove={onRemove} loading={basketLoading} />
          </div>
        </div>
      </div>
    </div>
  )
}

export default AddOnRow
