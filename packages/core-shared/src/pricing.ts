export const ORDER_TAX_RATE = 0.0825;
export const PROMO_CODE_FORGE10 = "FORGE10";
export const PROMO_DISCOUNT_RATE = 0.1;
export const NEXTDAY_SHIPPING_COST = 19.99;

export interface OrderTotals {
  subtotal: number;
  discount: number;
  shippingCost: number;
  estimatedTax: number;
  grandTotal: number;
}

export function calculateOrderTotals(
  subtotal: number,
  options: {
    shippingMethod: "express" | "nextday";
    promoApplied?: boolean;
  }
): OrderTotals {
  const safeSubtotal = Number(Math.max(0, subtotal).toFixed(2));
  const discount = options.promoApplied
    ? Number((safeSubtotal * PROMO_DISCOUNT_RATE).toFixed(2))
    : 0;
  const shippingCost =
    options.shippingMethod === "nextday" ? NEXTDAY_SHIPPING_COST : 0;
  const taxable = Math.max(0, safeSubtotal - discount);
  const estimatedTax = Number((taxable * ORDER_TAX_RATE).toFixed(2));
  const grandTotal = Number(
    (taxable + shippingCost + estimatedTax).toFixed(2)
  );

  return {
    subtotal: safeSubtotal,
    discount,
    shippingCost,
    estimatedTax,
    grandTotal,
  };
}
