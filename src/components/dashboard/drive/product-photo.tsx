import { carrefourProductImage } from "@/lib/groceries/carrefour-product-images";
import { ShoppingBag, ExternalLink } from "lucide-react";
import catalog from "./photos.json";
import type { Item } from "./model";
type Product = Pick<Item, "name" | "unit">;
const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
const byName = new Map<string, (typeof catalog)[number]>();
for (const product of catalog) {
  for (const name of [
    product.name,
    product.ean,
    product.label,
    ...product.aliases,
  ])
    byName.set(normal(name), product);
}
export function photo(i: Product) {
  const n = normal(i.name),
    unit = normal(i.unit);
  if (n === "spaghetti" && unit.includes("carrefour")) return catalog[19];
  if (n === "lait demi-ecreme" && unit.includes("simpl")) return catalog[18];
  if (n === "eau de source de montagne" && unit.includes("volvic"))
    return catalog[16];
  const match = byName.get(n);
  if (match) return match;
  const result = carrefourProductImage(i.name);
  if (result)
    return {
      name: i.name,
      label: i.name,
      url: result.sourceUrl,
      img: result.localImageUrl || result.imageUrl,
      ean: "",
      aliases: [],
      source: result.imageUrl,
    };
}
export function hint(i: Product) {
  const ref = photo(i);
  if (ref === catalog[1] && !/5\s*(fruits|bananes)/i.test(i.unit))
    return "Photo de 5 fruits";
  if (ref === catalog[13] && !/480\s*g/i.test(i.unit)) return "Photo de 480 g";
  return "";
}
export function Pic({ i }: { i: Product }) {
  const ref = photo(i);
  return ref ? (
    <img
      referrerPolicy="no-referrer"
      className="thumb"
      src={ref.img}
      alt=""
      title={ref.label}
      width="200"
      height="200"
    />
  ) : (
    <span className="thumb generic">
      <ShoppingBag size={25} />
    </span>
  );
}
export function ProductView({ i }: { i: Product }) {
  const ref = photo(i);
  if (!ref) return null;
  return (
    <div className="original">
      <img
        referrerPolicy="no-referrer"
        width="200"
        height="200"
        src={ref.img}
        alt={ref.label}
      />
      <h3>{ref.label}</h3>
      {hint(i) && (
        <p>
          Le format de la photo peut différer de celui du panier (
          {i.unit || "format non précisé"}).
        </p>
      )}
      <a className="secondary" target="_blank" rel="noreferrer" href={ref.url}>
        Fiche Carrefour <ExternalLink size={16} />
      </a>
    </div>
  );
}
