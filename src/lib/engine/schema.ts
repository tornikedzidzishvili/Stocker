import { z } from "zod";

/** Wire-shape validation for `PlaceOrderInput`. Business rules live in `validate.ts`. */
export const placeOrderSchema = z
  .object({
    symbol: z.string().trim().min(1).max(20),
    side: z.enum(["buy", "sell"]),
    type: z.enum(["market", "limit", "stop", "stop_limit"]),
    quantity: z.number().positive().optional(),
    notional: z.number().positive().optional(),
    limitPrice: z.number().positive().optional(),
    stopPrice: z.number().positive().optional(),
    timeInForce: z.enum(["day", "gtc"]).optional(),
    note: z.string().max(2000).optional(),
  })
  .refine((v) => v.quantity != null || v.notional != null, {
    message: "Provide a quantity or a dollar amount",
  });
