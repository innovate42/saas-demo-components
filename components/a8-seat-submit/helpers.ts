import type { Order as ReduxOrderType } from "@limio/shop-redux/src/shop/redux";
import type {
  Order,
  UpdateSubscriptionOrder,
  UpdateSubscriptionOrderItem,
  OrderItem,
} from "@limio/types";

function reduceUpdateSubscription(
  order: ReduxOrderType,
): UpdateSubscriptionOrder {
  const keysToKeepForUpdateSubscription: (keyof UpdateSubscriptionOrder)[] = [
    "tracking",
    "forSubscription",
    "order_type",
    "orderItems",
    "payment",
    "mode",
    "checkoutId",
    "__spec_version",
    "process_immediately",
    "external_id",
    "source",
  ];

  const reducedOrder = {} as UpdateSubscriptionOrder;

  keysToKeepForUpdateSubscription.forEach((key) => {
    if (order[key]) {
      // @ts-ignore - even though we are using the types as the keys the compiler struggles here.
      reducedOrder[key] = order[key];
    }
  });

  reducedOrder.orderItems = order.orderItems.map((item: OrderItem) => {
    const { crossSell, ...rest } = item;

    const reducedItem: UpdateSubscriptionOrderItem = {
      ...rest,
      effective_date: item.effective_date as string,
      offer: {
        id: item.offer.id,
        version: item.offer.version,
        record_type: item.offer.record_type,
      },
    };

    return reducedItem;
  });

  return reducedOrder;
}

export function reduceOrderBody(order: ReduxOrderType): Order {
  switch (order.order_type) {
    case "update_subscription":
      return reduceUpdateSubscription(order);
    default:
      return order;
  }
}
