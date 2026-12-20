import { z } from "zod";
const cents = z.number().int().min(0).max(10000000);
const article = z.object({
  id: z.string().max(80),
  name: z.string().trim().min(1).max(300),
  unit: z.string().max(120),
  pic: z.number().int().min(-1).max(15),
  q: z.number().int().min(1).max(1000),
  price: cents,
  promo: cents,
  example: z.boolean(),
  pass: z.boolean(),
  halal: z.enum(["", "À vérifier", "Halal"]),
  missing: z.boolean(),
  done: z.boolean(),
  alt: z.string().max(120),
  cost: cents,
});
const cart = z.object({
  store: z.enum(["Sartrouville", "Montesson"]),
  budget: cents.positive(),
  day: z.number().int().min(0).max(6),
  pass: z.boolean(),
  items: z.array(article).max(500),
});
const week = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const plan = z.object({
  weeks: z.record(week, cart),
  usual: z.array(article).max(500),
  history: z
    .array(cart.extend({ date: week, key: z.string().max(80) }))
    .max(500),
});
export type Item = z.infer<typeof article>;
export type Cart = z.infer<typeof cart>;
export type Plan = z.infer<typeof plan>;
export const blank: Item = {
  id: "",
  name: "",
  unit: "",
  pic: -1,
  q: 1,
  price: 0,
  promo: 0,
  example: false,
  pass: false,
  halal: "",
  missing: false,
  done: false,
  alt: "",
  cost: 0,
};
export const empty: Cart = {
  store: "Sartrouville",
  budget: 10000,
  day: 1,
  pass: true,
  items: [],
};
export function shift(d: string, n: number) {
  let x = new Date(d + "T12:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
export function monday(d: string) {
  return shift(d, -((new Date(d + "T12:00Z").getUTCDay() + 6) % 7));
}
export function paris() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
    new Date(),
  );
}
export function initial(day: string): Plan {
  const data: [
    string,
    string,
    number,
    number,
    boolean,
    number?,
    string?,
    number?,
  ][] = [
    ["Eau de source de montagne", "Carrefour · 6 × 1,5 L", 209, 2, true],
    ["Bananes bio", "Carrefour Bio · 5 fruits", 269, 1, false, 0],
    ["Filets de poulet halal", "Barquette · 1 kg", 1249, 1, false],
    [
      "Lait demi-écrémé",
      "Carrefour · 6 × 1 L",
      629,
      2,
      true,
      0,
      "Lait demi-écrémé Simpl",
      564,
    ],
    ["Tomates en grappe", "La grappe · 1 kg", 329, 1, false],
    ["Œufs de plein air", "Carrefour · Boîte de 12", 385, 1, true],
    ["Yaourts nature", "Carrefour · 12 × 125 g", 269, 2, true, 0],
    [
      "Spaghetti",
      "Paquet · 500 g",
      169,
      2,
      false,
      0,
      "Spaghetti Carrefour",
      70,
    ],
    ["Pommes Gala", "Sachet · 1,5 kg", 379, 1, false],
    ["Carottes", "Sachet · 1 kg", 159, 1, false],
    ["Pommes de terre", "Filet · 2,5 kg", 389, 1, false],
    ["Pain de mie complet", "Carrefour · 500 g", 199, 2, true],
    ["Riz basmati", "Carrefour · 1 kg", 325, 1, true],
    ["Pavés de saumon", "4 pavés · 480 g", 1499, 1, false, 0],
    ["Courgettes", "Sachet · 1 kg", 289, 1, false],
    ["Emmental râpé", "Carrefour · 200 g", 225, 2, true],
  ];
  const items = data.map(
    (
      [name, unit, price, q, pass, promo = 0, alt = "", cost = 0],
      pic,
    ): Item => ({
      ...blank,
      name,
      unit,
      price,
      q,
      pass,
      promo,
      example: !!promo,
      alt,
      cost,
      pic,
      id: "p" + pic,
      halal: pic === 2 ? "À vérifier" : "",
      missing: pic === 14 || pic === 15,
    }),
  );
  return {
    weeks: { [day]: { ...empty, items } },
    usual: items
      .filter((i) => [0, 1, 2, 3, 5, 6, 7, 8, 11, 12, 15].includes(i.pic))
      .map(clean),
    history: [],
  };
}
export const clean = (i: Item): Item => ({
  ...i,
  done: false,
  missing: false,
  promo: 0,
  example: false,
});
export const price = (i: Item) =>
  i.promo > 0 && i.promo < i.price ? i.promo : i.price;
export const eligible = (i: Item) =>
  i.pass &&
  !i.promo &&
  !/\b(simpl|reflets de france|carrefour home|nectar of beauty|kera|nectar of bio|mandine|poss|klindo|hyba|volvic|vrac|pesée)\b/i.test(
    i.name + " " + i.unit,
  );
export const money = (n: number, short = false) =>
  (n / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: short && n % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }) + " €";
export function totals(c: Cart) {
  let gross = 0,
    total = 0,
    base = 0;
  for (const i of c.items)
    if (!i.missing) {
      gross += i.price * i.q;
      total += price(i) * i.q;
      if (eligible(i)) base += price(i) * i.q;
    }
  const gain = c.pass && c.day === 1 ? Math.round((base * 15) / 100) : 0;
  return {
    gross,
    total,
    gain,
    base,
    saving: gross - total,
    left: c.budget - total,
  };
}
