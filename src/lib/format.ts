/** Montants de l’interface : groupement par virgule, point décimal et euro après le nombre. */
const euroDigits = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  // Évite « -0.00 € » après arrondi, sans masquer les centimes négatifs.
  signDisplay: "negative"
});

export function formatEur(value: number): string {
  return Number.isFinite(value) ? `${euroDigits.format(value)}\u00a0€` : "—";
}

export function formatSignedEur(value: number): string {
  const formatted = formatEur(value);
  return value >= 0.005 && Number.isFinite(value) ? `+${formatted}` : formatted;
}

/** Les axes restent compacts pour tenir sur mobile ; les infobulles affichent les centimes. */
const eurAxisCompact = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1
});

export function formatEurChartAxis(value: number): string {
  return Number.isFinite(value) ? eurAxisCompact.format(value) : "";
}
