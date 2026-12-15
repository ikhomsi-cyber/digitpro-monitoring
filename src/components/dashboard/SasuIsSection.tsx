"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, CalendarCheck, ChevronDown, Landmark, ListChecks, ReceiptText } from "lucide-react";
import { useBillableActivity } from "./BillableActivityContext";
import { useDashboardDummyData, useDashboardDisplayFormat } from "./DashboardDisplayFormatContext";
import { MonitoringNavLink } from "./DashboardFloatingDock";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import { COMPTA_ADMIN_BUCKET_LABEL } from "@/lib/expense-category-map";
import { DashboardExpensePicto } from "./DashboardExpensePicto";
import { estimateSasuIsHistory, type HistoricalAmount, type HistoricalKey } from "@/lib/sasu-is-history";
import { isPowensComingStoredLabel, summarizeNdfDigitProForMonth } from "@/lib/ndf-digitpro";
import { computeIsPlan, defaultIsSettings, isoDateParis, parseIsSettings, type IsSettings, type MoneyKey } from "@/lib/sasu-is-plan";

const labels: Record<MoneyKey, [string, string]> = {
  hiway: ["Abonnement Hiway", "€/mois, sur 12 mois"],
  bulletin: ["Bulletin Hiway", "€/mois, sur 12 mois"],
  brut: ["Salaire brut annuel", "Montant à confirmer pour viser 4 trimestres"],
  patronales: ["Cotisations patronales annuelles", "Hors part salariale, déjà comprise dans le brut"],
  ancv: ["ANCV / chèques-vacances", "Enveloppe annuelle, si applicable"],
  cesu: ["CESU préfinancé", "Enveloppe annuelle, si applicable"],
  loyer: ["Loyer versé au dirigeant", "€/mois, à partir de janvier 2027"],
  autres: ["Autres charges fixes", "€/an : CFE, assurance, banque, logiciels…"],
  ndf: ["Enveloppe NDF annuelle", "Total TTC prévu, y compris les frais déjà relevés"],
  ik: ["Enveloppe IK annuelle", "Total prévu, y compris les trajets déjà comptés"],
  reintegrations: ["Réintégrations fiscales", "Charges non déductibles et autres réintégrations, à confirmer"]
};

const fmtDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const labelDate = (iso: string) => fmtDate.format(new Date(iso + "T12:00:00Z"));

function Step({ index, title, icon, children }: { index: string; title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="dp-panel min-w-0 space-y-4 p-4 sm:p-5" aria-labelledby={`is-step-${index}`}>
    <div className="flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--dp-accent-soft)] text-[var(--dp-accent)]">{icon}</span>
      <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--dp-muted)]">Étape {index}</p>
      <h2 className="dp-panel-title" id={`is-step-${index}`}>{title}</h2></div>
    </div>
    {children}
  </section>;
}

const fixedKeys = ["hiway", "bulletin", "brut", "patronales", "ancv", "cesu", "loyer", "autres"] as const;
const fixedGlyphs: Record<typeof fixedKeys[number], string> = {
  hiway: COMPTA_ADMIN_BUCKET_LABEL, bulletin: COMPTA_ADMIN_BUCKET_LABEL, brut: "BNC", patronales: "Urssaf",
  ancv: "ANCV", cesu: "CESU", loyer: "Loyer", autres: "Autres"
};
const historicalKeys = ["ndf", "ik", "ancv", "cesu"] as const;
const isHistoricalKey = (key: MoneyKey): key is HistoricalKey => historicalKeys.some(k => k === key);

function Lines({ rows }: { rows: Array<[string, string, string?]> }) {
  return <dl className="divide-y divide-[var(--dp-line)] text-sm">
    {rows.map(([key, value, category]) => (
      <div key={key} className="flex min-h-11 items-center justify-between gap-2 py-2">
        <dt className="flex min-w-0 items-center gap-2 text-[var(--dp-muted)]">
          {category && <DashboardExpensePicto category={category} />}
          <span>{key}</span>
        </dt><dd className="shrink-0 text-right font-semibold tabular-nums">{value}</dd>
      </div>
    ))}
  </dl>;
}

export function SasuIsSection({ transactions, ownerId, demoMode, loadError, hiwayIk }: {
  transactions: DashboardTx[]; ownerId?: string; demoMode: boolean; loadError?: string | null; hiwayIk?: HistoricalAmount;
}) {
  const activity = useBillableActivity();
  const masked = useDashboardDummyData();
  const fmt = useDashboardDisplayFormat();
  const key = `digitpro:sasu-is:2027:v1:${demoMode ? "demo" : (ownerId ?? "local")}`;
  const [settings, setSettings] = useState<IsSettings>({ ...defaultIsSettings });
  const [settingsReady, setSettingsReady] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [includePlanned, setIncludePlanned] = useState(false);
  const [today, setToday] = useState(() => isoDateParis(new Date()));
  const [showAllDays, setShowAllDays] = useState(false);

  useEffect(() => {
    try {
      const current = window.localStorage.getItem(key);
      setSettings(current ? parseIsSettings(JSON.parse(current)) : { ...defaultIsSettings });
    } catch { setSaveError(true); }
    setSettingsReady(true);
  }, [key]);
  useEffect(() => {
    const refresh = () => setToday(isoDateParis(new Date()));
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const updateSettings = (patch: Partial<IsSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    try { window.localStorage.setItem(key, JSON.stringify(next)); setSaveError(false); }
    catch { setSaveError(true); }
  };

  const ndfRecorded = useMemo(() => {
    const rows = transactions.filter(tx => tx.date.startsWith("2027-") && tx.date.slice(0, 10) <= today
      && tx.scope === "personal" && !isPowensComingStoredLabel(tx.label));
    return [...new Set(rows.map(tx => tx.date.slice(0, 7)))].reduce((sum, month) =>
      sum + summarizeNdfDigitProForMonth(rows, month).totalEur, 0);
  }, [transactions, today]);
  const history = useMemo(() => {
    if (demoMode || masked) return {};
    return { ...(loadError ? {} : estimateSasuIsHistory(transactions, today)), ...(hiwayIk ? { ik: hiwayIk } : {}) };
  }, [demoMode, masked, loadError, transactions, today, hiwayIk]);
  const effective = useMemo(() => {
    const values = { ...settings };
    for (const field of historicalKeys) {
      if (settings[field] === null && history[field]) values[field] = history[field].annual;
    }
    return values;
  }, [history, settings]);
  const plan = useMemo(() => computeIsPlan({
    dates: activity.sortedIsos, commuteDates: activity.commuteDays,
    extraKmByMonth: activity.mileageExtraKmByMonth, ndfRecorded, ratePeriods: activity.billableRatePeriods,
    fallbackTjm: activity.tjmHt, today, includePlanned, settings: effective
  }), [activity.sortedIsos, activity.commuteDays, activity.mileageExtraKmByMonth, ndfRecorded,
    activity.billableRatePeriods, activity.tjmHt, today, includePlanned, effective]);

  const euro = fmt.euro;
  const pct = (amount: number, total: number) => total > 0 ? Math.min(100, 100 * amount / total) : 0;
  const missing = plan.incomplete.length;
  const resultIsTentative = missing > 0 || Boolean(loadError);
  const payrollPending = settings.brut === null || settings.patronales === null;
  const rows = [...plan.days].reverse();
  return <div className="space-y-4 text-[var(--dp-ink)]">
    <header className="dp-panel space-y-5 overflow-hidden p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--dp-accent)]">DigitPro Consulting · Exercice 2027</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">De l’activité au résultat</h2>
          <p className="mt-2 max-w-xl text-sm text-[var(--dp-muted)]">Tes jours cochés alimentent d’abord les charges de l’année, puis les frais. Le solde est une estimation, pas un montant à virer.</p>
        </div>
        <MonitoringNavLink href="/dashboard?section=activite" className="inline-flex items-center gap-2 rounded-xl border border-[var(--dp-line)] px-3 py-2 text-sm font-semibold">Ouvrir Activité <ArrowUpRight size={15} aria-hidden /></MonitoringNavLink>
      </div>
      <div className="grid gap-3 rounded-2xl bg-[var(--dp-accent-soft)] p-4 sm:grid-cols-3">
        <div><p className="text-xs font-semibold">CA HT généré estimé</p><p className="mt-1 text-2xl font-semibold tabular-nums" data-testid="sasu-is-ca">{activity.hydrated ? euro(plan.revenue) : "…"}</p></div>
        <div><p className="text-xs font-semibold">{includePlanned ? "Jours cochés, prévus inclus" : "Jours travaillés cochés"}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{activity.hydrated ? fmt.int(plan.days.length) : "…"}</p></div>
        <div><p className="text-xs font-semibold">Reste à couvrir{resultIsTentative ? " · provisoire" : ""}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{euro(plan.remaining)}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--dp-accent)]" checked={includePlanned} onChange={e => setIncludePlanned(e.target.checked)} /> Inclure les jours futurs cochés</label>
        {plan.extraDays !== null && plan.remaining > 0 ? <p className="text-xs text-[var(--dp-muted)]">Encore ≈ {fmt.int(plan.extraDays)} j à {euro(plan.nextRate)} HT/j</p> : null}
      </div>
      {includePlanned && <p className="text-xs text-[var(--dp-muted)]">Mode scénario : les jours futurs ne sont ni travaillés ni encaissés.</p>}
      {loadError && <p role="status" className="text-sm text-[var(--dp-muted)]">Historique des transactions incomplet. Vérifie les NDF avant d’utiliser l’estimation.</p>}
      {resultIsTentative && <p role="status" className="rounded-xl border border-[var(--dp-line)] px-3 py-2 text-sm">{missing ? `${fmt.int(missing)} hypothèse(s) à renseigner : les champs vides ne sont pas inclus.` : "Estimation à vérifier."}</p>}
    </header>

    <div className="grid gap-4 xl:grid-cols-3">
      <Step index="01" title="Charges fixes annuelles" icon={<Landmark size={20} />}>
        <p className="text-xl font-semibold tabular-nums">{euro(plan.fixedCovered)} <span className="text-sm font-normal text-[var(--dp-muted)]">/ {euro(plan.fixed)}</span></p>
        <div role="progressbar" aria-label="Couverture des charges fixes" aria-valuenow={fmt.percent0to100(pct(plan.fixedCovered, plan.fixed))} className="h-2 overflow-hidden rounded-full bg-[var(--dp-accent-soft)]"><div className="h-full rounded-full bg-[var(--dp-accent)]" style={{ width: `${fmt.percent0to100(pct(plan.fixedCovered, plan.fixed))}%` }} /></div>
        <Lines rows={plan.fixedItems.map((item, index) => {
          const key = fixedKeys[index]!;
          return [item.label, effective[key] === null ? "À renseigner" : euro(item.amount), fixedGlyphs[key]];
        })} />
        {payrollPending && <p className="text-xs text-[var(--dp-muted)]">Objectif 4 trimestres : Hiway indique un ordre de grandeur, mais le brut et les cotisations patronales 2027 restent à confirmer.</p>}
        {plan.fixedCoverageDate && !masked && <p className="text-xs">Seuil des charges fixes saisies : {labelDate(plan.fixedCoverageDate)}.</p>}
      </Step>
      <Step index="02" title="Notes de frais et IK" icon={<ReceiptText size={20} />}>
        <p className="text-xl font-semibold tabular-nums">{euro(plan.expenseCovered)} <span className="text-sm font-normal text-[var(--dp-muted)]">/ {euro(plan.expenses)}</span></p>
        <div role="progressbar" aria-label="Couverture des frais" aria-valuenow={fmt.percent0to100(pct(plan.expenseCovered, plan.expenses))} className="h-2 overflow-hidden rounded-full bg-[var(--dp-accent-soft)]"><div className="h-full rounded-full bg-[var(--dp-accent)]" style={{ width: `${fmt.percent0to100(pct(plan.expenseCovered, plan.expenses))}%` }} /></div>
        <Lines rows={[["Provision NDF", euro(plan.ndf), "NDF"], ["Dont NDF perso taguées (TTC)", euro(plan.observedNdf)], ["Provision IK", euro(plan.ik), "IK"], ["Dont trajets Activité estimés", euro(plan.observedIk)]]} />
        {(["ndf", "ik"] as const).some(k => history[k]) ? (
          <div className="space-y-1 rounded-xl bg-[var(--dp-accent-soft)] p-3 text-xs leading-relaxed" aria-label="Sources du préremplissage">
            <p className="font-semibold">Historique du préremplissage</p>
            {(["ndf", "ik"] as const).map(k => {
              const estimate = history[k];
              return estimate ? <p key={k}>{k.toUpperCase()} · {estimate.source ?? "Qonto pro"} : {euro(estimate.monthly)}/mois · {fmt.int(estimate.months)} mois observés ({estimate.years.join(" et ")})</p> : null;
            })}
            <p className="text-[var(--dp-muted)]">Les mois ouverts ou sans historique suffisant sont exclus. Les IK Hiway retiennent uniquement les récapitulatifs marqués remboursés, sans ajouter les virements Qonto.</p>
          </div>
        ) : !demoMode && !loadError ? (
          <p className="text-xs text-[var(--dp-muted)]">Pas assez de remboursements Qonto identifiables pour proposer une moyenne fiable.</p>
        ) : null}
        <p className="text-xs leading-relaxed text-[var(--dp-muted)]">Montant retenu = le plus élevé entre l’enveloppe annuelle et les frais relevés. Un remboursement bancaire ne compte pas une deuxième fois. Les IK reprennent le barème de l’app à confirmer pour 2027.</p>
        {plan.coverageDate && !masked && <p className="text-xs">Seuil de toutes les charges saisies : {labelDate(plan.coverageDate)}.</p>}
      </Step>
      <Step index="03" title="Ce que dégage l’activité" icon={<ListChecks size={20} />}>
        <p className="text-xl font-semibold tabular-nums" data-testid="sasu-is-net">{fmt.signedEuro(plan.afterIs)} <span className="text-sm font-normal text-[var(--dp-muted)]">après IS estimé</span></p>
        <Lines rows={[["Solde après les provisions", fmt.signedEuro(plan.surplus)], ["IS simulé", euro(plan.tax)], ["Net dividendes illustratif", resultIsTentative ? "À confirmer" : euro(plan.netIllustrative)]]} />
        <p className="text-xs leading-relaxed text-[var(--dp-muted)]">Simulation avec les charges de l’année, pas un résultat comptable arrêté. Le net dividendes applique un PFU indicatif de 31,4 %, avant réserve légale et sous réserve de bénéfice distribuable, d’approbation des comptes et de trésorerie. Aucun virement n’est déclenché.</p>
      </Step>
    </div>

    <details className="dp-panel group p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold"><span>Hypothèses 2027</span><ChevronDown size={18} className="transition group-open:rotate-180" aria-hidden /></summary>
      <p className="mt-2 text-sm text-[var(--dp-muted)]">Les montants saisis sont gardés sur ce navigateur. Pour les postes avec historique, efface le champ pour revenir à la suggestion. Saisis 0 si un poste ne s’applique pas.</p>
      {saveError && <p role="alert" className="mt-2 text-sm">Impossible d’enregistrer sur cet appareil.</p>}
      {masked ? <p className="mt-3 text-sm">La saisie est masquée en mode données fictives.</p> : <fieldset disabled={!settingsReady} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">Montants à provisionner</legend>
        {Object.entries(labels).map(([field, [label, help]]) => {
          const k = field as MoneyKey;
          const suggested = isHistoricalKey(k) ? history[k] : undefined;
          return <label key={k} className="grid min-w-0 gap-1 text-sm font-medium">
            {label}<input type="number" min={0} max={10_000_000} step="0.01" inputMode="decimal" value={settings[k] ?? ""} placeholder={suggested ? String(suggested.annual) : "À renseigner"}
              className="min-w-0 rounded-xl border border-[var(--dp-line)] bg-[var(--dp-surface)] p-2 text-base tabular-nums"
              onChange={e => { if (!e.currentTarget.validity.badInput) {
                const number = e.currentTarget.valueAsNumber;
                if (!e.currentTarget.value) updateSettings({ [k]: null });
                else if (Number.isFinite(number) && number >= 0 && number <= 10_000_000) updateSettings({ [k]: number });
              } }} />
            <span className="text-xs font-normal text-[var(--dp-muted)]">{help}</span>
            {suggested && <span className="text-xs font-normal text-[var(--dp-accent)]">
              {settings[k] === null ? "Prérempli d’après" : "Suggestion"} {suggested.source ?? "Qonto pro"} : {euro(suggested.annual)}/an · {fmt.int(suggested.months)} mois observés ({suggested.years.join(" et ")})
            </span>}
          </label>;
        })}
        <label className="flex items-start gap-2 text-sm sm:col-span-2"><input className="mt-1 size-4 accent-[var(--dp-accent)]" type="checkbox" checked={settings.reducedIs} onChange={e => updateSettings({ reducedIs: e.target.checked })} />
          <span>Appliquer le taux réduit d’IS (15 % jusqu’à 42 500 €) si les conditions sont remplies. Sinon, 25 %.<br /><a className="underline" href="https://entreprendre.service-public.gouv.fr/vosdroits/F23575">Conditions officielles</a></span>
        </label>
      </fieldset>}
    </details>

    <section className="dp-panel space-y-3 p-4 sm:p-5" aria-labelledby="is-history">
      <h2 id="is-history" className="dp-panel-title flex items-center gap-2"><CalendarCheck size={18} aria-hidden /> Suivi jour par jour</h2>
      <p className="text-xs text-[var(--dp-muted)]">Cumul des jours cochés, recalculé avec les hypothèses annuelles actuelles. Le CA généré n’est pas le CA encaissé.</p>
      {masked ? <p className="text-sm">Historique masqué.</p> : !activity.hydrated ? <p role="status">Chargement des jours cochés…</p> : !rows.length ? <p className="text-sm">Aucun jour 2027 à afficher. Coche des jours dans Activité ou active le scénario pour voir ceux déjà planifiés.</p> : <>
        <div className="overflow-x-auto"><table className="w-full min-w-[380px] text-left text-sm tabular-nums">
          <thead className="text-xs text-[var(--dp-muted)]"><tr><th scope="col" className="py-2">Jour</th><th scope="col" className="text-right">CA du jour</th><th scope="col" className="text-right">CA cumulé</th><th scope="col" className="text-right">Après IS estimé</th></tr></thead>
          <tbody>{(showAllDays ? rows : rows.slice(0, 10)).map(day => <tr key={day.date} className="border-t border-[var(--dp-line)]">
            <th scope="row" className="py-2 pr-2 font-medium">{labelDate(day.date)}{day.planned ? " · prévu" : ""}</th><td className="text-right">{euro(day.rate)}</td><td className="text-right">{euro(day.revenue)}</td><td className="text-right font-semibold">{fmt.signedEuro(day.afterIs)}</td>
          </tr>)}</tbody>
        </table></div>
        {rows.length > 10 && <button type="button" className="rounded-xl border border-[var(--dp-line)] px-3 py-2 text-sm font-semibold" onClick={() => setShowAllDays(!showAllDays)}>{showAllDays ? "Afficher les 10 derniers jours" : "Voir tous les jours"}</button>}
      </>}
    </section>
  </div>;
}
