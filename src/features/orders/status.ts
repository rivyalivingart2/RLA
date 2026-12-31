import type { OrderStatus } from "@/db/schema";

/** How each order status is named and coloured in Studio. */
export const orderStatusDisplay: Record<OrderStatus, { label: string; tone: "info" | "warning" | "success" | "error" | "neutral" }> = {
  new: { label: "New", tone: "info" },
  confirmed: { label: "Confirmed", tone: "warning" },
  making: { label: "Making", tone: "warning" },
  shipped: { label: "Shipped", tone: "success" },
  delivered: { label: "Delivered", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "error" },
};
