"use client";
import { useEffect, useState } from "react";
import { detailedOrders, type PastOrder } from "./digitpro";
import { money, type Item } from "./model";
import { Pic } from "./product-photo";

export function OrderList({
  today,
  add,
}: {
  today: string;
  add: (items: Item[]) => void;
}) {
  const [orders, setOrders] = useState<PastOrder[] | null>(null);
  const [error, setError] = useState("");
  const [limit, more] = useState(5);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          "/api/gmail/groceries?view=products&period=all",
          { cache: "no-store", signal: controller.signal },
        );
        if (response.status === 401 || response.status === 403) {
          setError(
            "Accès refusé. Reconnecte-toi à DigitPro pour consulter tes achats.",
          );
          return;
        }
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!controller.signal.aborted)
          setOrders(detailedOrders(result.orders, today));
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Historique DigitPro indisponible. Tes listes locales restent accessibles.",
          );
      }
    }
    void load();
    return () => controller.abort();
  }, [today]);
  return (
    <section className="imports">
      <h3>Commandes Carrefour de DigitPro</h3>
      {error ? (
        <p role="alert">{error}</p>
      ) : !orders ? (
        <p role="status">Recherche dans les achats importés…</p>
      ) : !orders.length ? (
        <p>
          Aucun ticket Carrefour détaillé. Utilise la synchronisation Gmail dans
          Mes dépenses pour importer tes commandes.
        </p>
      ) : (
        <>
          <p>
            Choisis les articles à reprendre aux prix du ticket, hors remises à
            venir. Les articles déjà présents restent inchangés.
          </p>
          {orders.slice(0, limit).map((o) => (
            <Ticket key={o.key} order={o} add={add} />
          ))}
          {orders.length > limit && (
            <button className="blue" onClick={() => more(limit + 10)}>
              Voir plus de commandes
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Ticket({
  order,
  add,
}: {
  order: PastOrder;
  add: (items: Item[]) => void;
}) {
  const [open, toggle] = useState(false);
  const [skip, omit] = useState<string[]>([]);
  const selected = order.items.filter((x) => !skip.includes(x.id));
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        {order.date.split("-").reverse().join("/")} · {order.items.length}{" "}
        articles{order.total !== null ? " · " + money(order.total) : ""}
      </summary>
      {open && (
        <>
          {order.items.map((i) => (
            <label key={i.id} className="check">
              <input
                type="checkbox"
                checked={!skip.includes(i.id)}
                onChange={(e) =>
                  omit(
                    e.target.checked
                      ? skip.filter((id) => id !== i.id)
                      : [...skip, i.id],
                  )
                }
              />
              <Pic i={i} />
              <span>
                {i.q} × {i.name} {i.unit}
              </span>
              <b>{money(i.q * i.price)}</b>
            </label>
          ))}
          <button
            className="secondary"
            disabled={!selected.length}
            onClick={() =>
              add(selected.map((i) => ({ ...i, id: crypto.randomUUID() })))
            }
          >
            Ajouter au panier ({selected.length})
          </button>
        </>
      )}
    </details>
  );
}
