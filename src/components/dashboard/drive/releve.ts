import { type Cart, type Item } from "./model";
import references from "./photos.json";
import snapshot from "./prices.json";

export const observed = snapshot.date.split("-").reverse().join("/");
export const minimum = snapshot.minimum;
export function storePrice(
  store: Cart["store"],
  ean: string,
): number | undefined {
  const prices: Record<string, number> = snapshot.prices[store];
  return Object.hasOwn(prices, ean) ? prices[ean] : undefined;
}
// Never match an arbitrary purchase by a similar name. Only the original pack
// and reference are comparable. Manually entered amounts need explicit opt-in.
export function matchPrice(
  item: Item,
  store: Cart["store"],
  templates: Item[],
) {
  const ref = templateRef(item, templates);
  if (!ref) return;
  return storePrice(store, ref.ean);
}
export function templateRef(item: Item, templates: Item[]) {
  const template = templates.find(
    (i) => i.id === item.id && i.name === item.name && i.unit === item.unit,
  );
  if (!template) return;
  return references[template.pic];
}
export function withPrices(
  cart: Cart,
  templates: Item[],
  store = cart.store,
): Cart {
  return {
    ...cart,
    store,
    items: cart.items.map((i) => {
      const value = matchPrice(i, store, templates);
      if (!value || i.promo || i.missing) return i;
      return { ...i, price: value };
    }),
  };
}

// A quote copied from another application is data, never a command. An
// unmatched pack, store or GTIN cannot alter a user's list or a marked deal.
export function reviewedPrices(cart: Cart, templates: Item[], text: string) {
  const quotes = new Map<string, number>();
  for (const line of text.trim().split(/\r?\n/)) {
    if (!line.trim()) continue;
    const fields = line.trim().split(/\s*;\s*/);
    if (
      fields.length !== 3 ||
      fields[0] !== cart.store ||
      !/^\d{13}$/.test(fields[1]) ||
      !/^\d{1,4}([.,]\d{1,2})?$/.test(fields[2]) ||
      quotes.has(fields[1])
    )
      return null;
    const amount = Math.round(Number(fields[2].replace(",", ".")) * 100);
    if (amount <= 0) return null;
    quotes.set(fields[1], amount);
  }
  const changes: { name: string; amount: number }[] = [];
  const items = cart.items.map((i) => {
    if (i.promo || i.missing) return i;
    const ref = templateRef(i, templates);
    if (!ref) return i;
    const amount = quotes.get(ref.ean);
    if (!amount || i.price === amount) return i;
    changes.push({ name: i.name, amount });
    return { ...i, price: amount };
  });
  return { items, changes };
}
