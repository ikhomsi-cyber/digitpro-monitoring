import { blank, type Item, plan, type Plan } from "./model";
import type { GroceryOrder } from "@/lib/groceries/parser";

export function storageKey(ownerId: string) {
  return "digitpro:mon-drive:v1:" + ownerId;
}

export function readPlan(raw: string | null, fallback: Plan) {
  if (raw === null) return fallback;
  const data = plan.parse(JSON.parse(raw));
  if (!Object.keys(data.weeks).length) throw new Error("Panier illisible");
  return data;
}

export type PastOrder = {
  key: string;
  date: string;
  items: Item[];
  total: number | null;
};

// Only the selected lines enter the editable cart. Never turn a plan into an accounting entry.
export function detailedOrders(
  orders: GroceryOrder[],
  today: string,
): PastOrder[] {
  return orders
    .filter(
      (order) =>
        order.merchant.trim().toLowerCase() === "carrefour" &&
        order.items.length &&
        order.date <= today,
    )
    .map((order, n) => ({
      key: "ticket-" + n,
      date: order.date,
      total: order.totalCents,
      items: order.items.map((row, k): Item => {
        const weighted = !Number.isInteger(row.quantity);
        return {
          ...blank,
          id: "ticket-" + n + "-" + k,
          name: row.name,
          unit: weighted
            ? "Lot de " + row.quantity.toLocaleString("fr-FR") + " unités"
            : "",
          q: weighted ? 1 : row.quantity,
          price: weighted ? row.totalCents : row.unitPriceCents,
          halal:
            /halal|poulet|viande|bœuf|boeuf|dinde|steak|agneau|volaille/i.test(
              row.name,
            )
              ? "À vérifier"
              : "",
        };
      }),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
