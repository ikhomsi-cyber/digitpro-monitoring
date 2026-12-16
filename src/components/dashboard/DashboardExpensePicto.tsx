import Image from "next/image";
import { clsx } from "clsx";

/** Pictogramme par catégorie de dépense (macro bucket ou Bankin). */
function expenseCategoryPicto(label: string): string {
  const n = label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (n.includes("kilomet") || /\bik\b/.test(n)) return "🚗";
  if (n.includes("repas d'affaire") || n.includes("repas d affaire")) return "🍽️";
  if (n.includes("repas dirigeant") || n.includes("repas du dirigeant")) return "🥗";
  if (n.includes("mutuelle") || n.includes("prevoyance")) return "🏥";
  if (n.includes("compta") || n.includes("admin")) return "📊";
  if (n.includes("mobile") || n.includes("internet") || n.includes("telecom")) return "📱";
  if (n.includes("icloud") || n.includes("logiciel") || n.includes("saas")) return "☁️";
  if (n.includes("qonto") || n.includes("bancaire")) return "💳";
  if (n.includes("assurance")) return "🛡️";
  if (n.includes("materiel") || n.includes("matériel")) return "💻";
  if (n.includes("bnc")) return "💼";
  if (n.includes("tva") || n.includes("impot") || n.includes("impôt")) return "🧾";
  if (n.includes("urssaf") || n.includes("retraite")) return "🏛️";
  if (n.includes("ndf") || n.includes("note de frais")) return "🧾";
  if (n.includes("cesu")) return "👶";
  if (n.includes("loyer") || n.includes("logement") || n.includes("habitat")) return "🏠";
  if (n.includes("restaurant") || n.includes("aliment") || n.includes("courses")) return "🛒";
  if (n.includes("transport") || n.includes("essence") || n.includes("uber")) return "🚕";
  if (n.includes("shopping") || n.includes("vetement")) return "🛍️";
  if (n.includes("loisir") || n.includes("divertissement")) return "🎮";
  if (n.includes("voyage") || n.includes("vacance")) return "✈️";
  return "📦";
}

/** Pastille d’origine du bloc Dépenses de l’accueil, partagée avec les charges IS. */
export function DashboardExpensePicto({ category, selected = false }: { category: string; selected?: boolean }) {
  return (
    <span
      className={clsx(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full border text-lg transition duration-200 group-hover:scale-105",
        selected
          ? "border-rose-400 bg-rose-100 dark:border-rose-300 dark:bg-rose-300/20"
          : "border-ink-200/45 bg-ink-50/80 group-hover:border-rose-200/60 dark:border-white/[0.1] dark:bg-white/[0.06] dark:group-hover:border-rose-200/25"
      )}
      data-expense-picto={category}
      aria-hidden="true"
    >
      {/\bhiway\b/i.test(category)
        ? <Image src="/brands/hiway.png" alt="" width={24} height={24} className="rounded-full" unoptimized />
        : expenseCategoryPicto(category)}
    </span>
  );
}
