import { expect, describe, it } from "vitest";
import {
  initial,
  totals,
  clean,
  shift,
  monday,
  eligible,
} from "@/components/dashboard/drive/model";
import {
  storageKey,
  detailedOrders,
  readPlan,
} from "@/components/dashboard/drive/digitpro";
import { withPrices, matchPrice } from "@/components/dashboard/drive/releve";
import { existsSync } from "node:fs";
import photos from "@/components/dashboard/drive/photos.json";
const start = "2026-12-21";
const seed = initial(start);
const cart = seed.weeks[start],
  items = cart.items;
describe("Mon Drive", () => {
  it("keeps weeks, missing products and PASS separate", () => {
    const water = items[0],
      one = { ...cart, items: [water] };
    expect(totals(one).total).toBe(2 * water.price);
    expect(totals({ ...one, day: 0 }).gain).toBe(0);
    expect(totals({ ...one, pass: false }).total).toBe(totals(one).total);
    expect(totals({ ...one, items: [{ ...water, missing: true }] }).total).toBe(
      0,
    );
    expect(eligible({ ...water, name: "Test Simpl" })).toBe(false);
    expect(eligible({ ...water, promo: 50 })).toBe(false);
    expect(clean({ ...water, promo: 50, done: true }).promo).toBe(0);
    expect(monday(shift(start, 6))).toBe(start);
  });
  it("applies only the matching store and package, leaving unavailable quotes, user promos and changed names intact", () => {
    const sar = withPrices(cart, items, "Sartrouville");
    expect(sar.items[0].price).toBe(174);
    expect(withPrices(cart, items, "Montesson").items[0].price).toBe(
      items[0].price,
    );
    expect(
      matchPrice({ ...items[0], unit: "50 cl" }, cart.store, items),
    ).toBeUndefined();
    expect(
      matchPrice({ ...items[0], name: "Test" }, cart.store, items),
    ).toBeUndefined();
    expect(
      withPrices({ ...cart, items: [{ ...items[0], promo: 30 }] }, items)
        .items[0].price,
    ).toBe(items[0].price);
    expect(totals(sar).left + totals(sar).total).toBe(10000);
  });
  it("reads only detailed Carrefour orders and preserves weighted totals", () => {
    const order = {
      merchant: "Carrefour",
      date: start,
      orderRef: "sample",
      totalCents: 160,
      items: [
        {
          name: "Produit test",
          quantity: 0.8,
          productKey: "test",
          totalCents: 160,
          unitPriceCents: 200,
        },
      ],
    };
    const out = detailedOrders(
      [order, { ...order, merchant: "Other" }, { ...order, items: [] }],
      start,
    );
    expect(out).toHaveLength(1);
    expect(out[0].items[0]).toMatchObject({ q: 1, price: 160, pass: false });
  });
  it("isolates browser accounts and detects malformed plans", () => {
    expect(storageKey("a")).not.toBe(storageKey("b"));
    expect(readPlan(JSON.stringify(seed), seed)).toEqual(seed);
    expect(() => readPlan("{}", seed)).toThrow();
  });
  it("bundles public product photos matching their official product pages", () => {
    for (const item of photos) {
      expect(item.url.endsWith(item.ean)).toBe(true);
      expect(existsSync("public" + item.img)).toBe(true);
    }
  });
});

import { reviewedPrices } from "@/components/dashboard/drive/releve";
it("reviews only exact product codes at the current Drive, without adding lines", () => {
  const line = "Sartrouville;" + photos[0].ean + ";2,83";
  expect(reviewedPrices(cart, items, line)?.items[0].price).toBe(283);
  expect(
    reviewedPrices(cart, items, line.replace("Sartrouville", "Montesson")),
  ).toBeNull();
  expect(reviewedPrices(cart, items, line + "\n" + line)).toBeNull();
  expect(
    reviewedPrices(cart, items, "Sartrouville;0000000000000;5")?.changes,
  ).toHaveLength(0);
  expect(reviewedPrices(cart, items, "<script>")).toBeNull();
});
