import type { UpdateSubscriptionBasketItem } from "@limio/types"
import * as React from "react"
import { Text, Skeleton, ProductInfo, LineItemInfo } from "@limio/component-library"
import { parseString, encodeDates } from "@limio/shop/src/helpers/string.ts"
import { useComponentStaticProps } from "../componentStaticProps"
import { formatCurrencyForCurrentLocale } from "@limio/shop/src/format"
import { useBasket } from "@limio/sdk"
import { QuantityControl } from "@limio/cart/QuantityControl"

type OfferRowProps = {
  orderItem: UpdateSubscriptionBasketItem
}

function OfferRow({ orderItem }: OfferRowProps): React.JSX.Element {
  const { offerInformation } = useComponentStaticProps()
  const { updateItemQuantity, basketLoading } = useBasket()

  const { offer, quantity = 1, id, orderLineItem } = orderItem

  const onQuantityChange = async (quantity: number) => {
    await updateItemQuantity(id, Number(quantity))
  }

  return (
    <div className="tw-flex tw-flex-col tw-gap-y-4" data-testid="cart-item">
      <div className="tw-flex tw-gap-4 tw-w-full tw-flex-col sm:tw-flex-row">
        <div className="tw-flex tw-gap-x-4 ">
          <div className="tw-flex tw-flex-col tw-gap-y-1" data-testid="item-description">
            <ProductInfo.Description offer={offer} />
            {offerInformation && <Text className="tw-text-text-tertiary" content={parseString(offerInformation, orderItem.offer, encodeDates)} />}
          </div>
        </div>
        <div
          className="tw-ml-auto tw-flex tw-gap-x-8 tw-items-center tw-justify-between sm:tw-items-start sm:tw-w-auto sm:tw-justify-normal"
          data-testid="item-price"
        >
          <QuantityControl offer={offer} quantity={quantity} onChange={onQuantityChange} data-testid="item-quantity" disabled={basketLoading} />

          <LineItemInfo.PriceBlock>
            <Text size="large" weight="emphasised" className="tw-text-text-primary" data-testid="item-price">
              {formatCurrencyForCurrentLocale(orderLineItem.lineItemTotal, orderLineItem.currency)}
            </Text>
          </LineItemInfo.PriceBlock>
        </div>
      </div>
    </div>
  )
}

OfferRow.Skeleton = (): React.JSX.Element => (
  <div className="tw-flex tw-flex-col tw-gap-y-8">
    <div className="tw-flex tw-gap-4 tw-w-full tw-flex-col sm:tw-flex-row">
      <div className="tw-flex tw-gap-x-4">
        <div className="tw-flex tw-flex-col tw-gap-y-1">
          <Skeleton className="tw-w-32 tw-h-4" />
          <Skeleton className="tw-w-20 tw-h-3" />
        </div>
      </div>
      <div className="tw-ml-auto tw-flex tw-gap-x-8 tw-items-center tw-justify-between sm:tw-items-start sm:tw-w-auto sm:tw-justify-normal">
        <div className="tw-flex tw-flex-col tw-items-end tw-gap-y-1">
          <Skeleton className="tw-w-12 tw-h-8" />
        </div>
      </div>
    </div>
  </div>
)

export default OfferRow
