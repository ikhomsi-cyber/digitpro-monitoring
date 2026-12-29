"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, CalendarCheck, ChevronDown, Landmark, ListChecks, ReceiptText } from "lucide-react";
import { useBillableActivity } from "./BillableActivityContext";
import { useDashboardDummyData, useDashboardDisplayFormat } from "./DashboardDisplayFormatContext";
import { MonitoringNavLink } from "./DashboardFloatingDock";
import type { DashboardTx } from "@/lib/dashboard-metrics";
import { DashboardExpensePicto } from "./DashboardExpensePicto";
import { estimateSasuIsHistory, type HistoricalAmount, type HistoricalKey } from "@/lib/sasu-is-history";
import { isPowensComingStoredLabel, summarizeNdfDigitProForMonth } from "@/lib/ndf-digitpro";
import { reserveForecast, isReceiptsHt, computeIsPlan, defaultIsSettings, fixedBreakdownLabels, isoDateParis, parseBudgetImport, parseBudgetTracking, parseIsSettings, type FixedBreakdown, type IsBudgetGroup, type IsBudgetTracking, type IsSettings, type MoneyKey } from "@/lib/sasu-is-plan";

const labels: Record<MoneyKey, [string, string]> = {
  hiway: ["Abonnement Hiway", "€/mois, sur 12 mois"],
  bulletin: ["Bulletin Hiway", "€/mois, sur 12 mois"],
  brut: ["Salaire brut annuel", "Montant à confirmer pour viser 4 trimestres"],
  patronales: ["Cotisations patronales annuelles", "Inclut la mutuelle lorsqu’elle figure sur le bulletin. N’ajoute pas Wemind une deuxième fois."],
  ancv: ["ANCV / chèques-vacances", "Enveloppe annuelle, si applicable"],
  cesu: ["CESU préfinancé", "Enveloppe annuelle, si applicable"],
  loyer: ["Loyer versé au dirigeant", "€/mois, à partir de janvier 2027"],
  autres: ["Autres charges fixes", "€/an : CFE, banque, télécom, logiciels, formalités et éventuel complément Hiway"],
  ndf: ["Enveloppe NDF annuelle", "Total TTC prévu, y compris les frais déjà relevés"],
  ik: ["Enveloppe IK annuelle", "Total prévu, y compris les trajets déjà comptés"],
  marge: ["Achats ponctuels et imprévus", "Réserve de trésorerie, non déduite automatiquement du bénéfice fiscal"],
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
  hiway: "Hiway", bulletin: "Hiway", brut: "BNC", patronales: "Urssaf",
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

export function SasuIsSection({ transactions, ownerId, demoMode, loadError, hiwayIk, compact = false }: {
  compact?: boolean;
  transactions: DashboardTx[]; ownerId?: string; demoMode: boolean; loadError?: string | null; hiwayIk?: HistoricalAmount;
}) {
  const activity = useBillableActivity();
  const masked = useDashboardDummyData();
  const fmt = useDashboardDisplayFormat();
  const key = `digitpro:sasu-is:2027:v1:${demoMode ? "demo" : (ownerId ?? "local")}`;
  const [settings, setSettings] = useState<IsSettings>({ ...defaultIsSettings });
  const trackingKey = key + ":budget-tracking";
  const [tracking, setTracking] = useState<IsBudgetTracking>({});
  const [breakdown, setBreakdown] = useState<FixedBreakdown>({});
  const [importText, setImportText] = useState("");
  const [importStatus, setImportStatus] = useState("");
  const breakdownKey = key + ":fixed-breakdown";
  const [settingsReady, setSettingsReady] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [includePlanned, setIncludePlanned] = useState(false);
  const [today, setToday] = useState(() => isoDateParis(new Date()));
  const [showAllDays, setShowAllDays] = useState(false);

  useEffect(() => {
    try {
      const current = window.localStorage.getItem(key);
      const savedTracking = window.localStorage.getItem(trackingKey);
      setTracking(savedTracking ? parseBudgetTracking(JSON.parse(savedTracking)) : {});
      const saved = current ? JSON.parse(current) : null;
      const savedBreakdown = window.localStorage.getItem(breakdownKey);
      setBreakdown(savedBreakdown ? (parseBudgetImport({ settings: { autres: 0 }, fixedBreakdown: JSON.parse(savedBreakdown) })?.fixedBreakdown ?? {}) : {});
      setSettings(saved ? parseIsSettings(saved) : { ...defaultIsSettings });
    } catch { setSaveError(true); }
    setSettingsReady(true);
  }, [key, trackingKey, breakdownKey]);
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

  const updateTracking = (group: IsBudgetGroup, patch: Partial<{ spent: number; closed: boolean }>) => {
    const next = { ...tracking, [group]: { spent: 0, closed: false, ...tracking[group], ...patch } };
    setTracking(next);
    try { window.localStorage.setItem(trackingKey, JSON.stringify(next)); setSaveError(false); }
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
  const advantages = Math.round(((effective.ancv ?? 0) + (effective.cesu ?? 0)) * 100) / 100;
  const targets = { essentiels: Math.max(0, plan.fixed - advantages), frais: plan.expenses, avantages: advantages, marge: effective.marge ?? 0 };
  const received = useMemo(() => isReceiptsHt(transactions, today), [transactions, today]);
  const funding = includePlanned ? plan.revenue : received;
  const tracked = reserveForecast(funding, targets, masked || demoMode ? {} : tracking, plan.tax);
  const essential = tracked.groups[0];
  const targetNames: Record<IsBudgetGroup, string> = { essentiels: "Fonctionnement et paie", frais: "IK et notes de frais", avantages: "ANCV et CESU", marge: "Achats ponctuels et imprévus" };
  const rows = [...plan.days].reverse();
  const summary = (
    <header className="dp-panel space-y-5 overflow-hidden p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--dp-accent)]">DigitPro Consulting · Exercice 2027</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">IS & réserves</h2>
          <p className="mt-2 max-w-xl text-sm text-[var(--dp-muted)]">{today < "2027-01-01" ? "Préparation du passage à l’IS au 1er janvier 2027." : "Exercice du 1er janvier au 31 décembre 2027."} Les jours travaillés servent à estimer le bénéfice annuel.</p>
        </div>
        <MonitoringNavLink href={compact ? "/dashboard?section=sasu-is" : "/dashboard?section=activite"} className="inline-flex items-center gap-2 rounded-xl border border-[var(--dp-line)] px-3 py-2 text-sm font-semibold">{compact ? "Gérer les réserves" : "Ouvrir Activité"} <ArrowUpRight size={15} aria-hidden /></MonitoringNavLink>
      </div>
      <div className="dp-switch" role="group" aria-label="Source de financement">
        <button type="button" aria-pressed={!includePlanned} onClick={() => setIncludePlanned(false)}>Encaissé</button>
        <button type="button" aria-pressed={includePlanned} onClick={() => setIncludePlanned(true)}>Projection</button>
      </div>
      <div className="dp-priority" data-private aria-live="polite">
        <div>
          <p>01 · Réserve essentielle</p>
          <h3>Fonctionnement et paie</h3>
          <strong>{settingsReady && !loadError ? euro(essential.balance) : "—"}</strong>
          <p>{includePlanned ? "Solde projeté" : "Solde estimé après dépenses saisies"}</p>
        </div>
        {!masked && !loadError && settingsReady && essential.target > 0 && <div className="dp-ring" style={{ backgroundImage: `conic-gradient(var(--dp-on-feature-accent) ${pct(essential.funded, essential.target)}%, #ffffff20 0)` }}>
          <span>{Math.floor(pct(essential.funded, essential.target))} %<small>financé</small></span>
        </div>}
      </div>
      {!loadError && settingsReady && !masked && <p className="text-sm" data-private>
        {tracked.priority ? <>Prochaine priorité · <b>{targetNames[tracked.priority.key]}</b> · {euro(tracked.priority.toFund)} à financer</> : "Enveloppes financées selon le budget saisi."}
      </p>}
      <div className="dp-is-stats" data-private>
        <div><p>{includePlanned ? "CA projeté HT" : "CA encaissé HT"}</p><strong>{loadError ? "—" : euro(funding)}</strong></div>
        <div><p>IS estimé{resultIsTentative ? " · provisoire" : ""}</p><strong>{activity.hydrated && settingsReady ? euro(plan.tax) : "…"}</strong></div>
        <div><p>À provisionner</p><strong>{loadError ? "—" : euro(tracked.remaining)}</strong></div>
      </div>
      <p className="text-sm" data-private><span data-testid="sasu-is-ca">{activity.hydrated ? euro(plan.revenue) : "…"}</span> HT générés sur {fmt.days(plan.workedDays)} j {includePlanned ? "prévus inclus" : "travaillés"}.</p>
      <p className="text-xs leading-relaxed text-[var(--dp-muted)]">{includePlanned ? "Simulation si toutes les journées cochées sont encaissées, jours futurs inclus." : "Recettes pro classées en chiffre d’affaires, nettes des remboursements, par date bancaire en 2027. TVA supposée de 20 %."} Après dépenses saisies et provision d’IS, les fonds vont d’abord aux essentiels, puis aux frais, aux avantages et aux imprévus.</p>
      {loadError && <p role="status" className="text-sm text-[var(--dp-muted)]">Historique des transactions incomplet. Vérifie les NDF avant d’utiliser l’estimation.</p>}
      {resultIsTentative && <p role="status" className="rounded-xl border border-[var(--dp-line)] px-3 py-2 text-sm">{missing ? `${fmt.int(missing)} hypothèse(s) à renseigner : les champs vides ne sont pas inclus.` : "Estimation à vérifier."}</p>}
    </header>
  );
  if (compact) return summary;
  return <div className="space-y-4 text-[var(--dp-ink)]">
    {summary}

    {!masked && !loadError && settingsReady && <section className="dp-panel space-y-4 p-4 sm:p-5" data-private aria-labelledby="annual-reserve">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h2 id="annual-reserve" className="dp-panel-title">Répartition des réserves</h2>
          <p className="mt-1 text-xs text-[var(--dp-muted)]">IS provisionné <strong>{euro(tracked.provision)}</strong> · Reste fiscal {euro(tracked.taxGap)} · Non affecté {euro(tracked.unallocated)}</p></div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {tracked.groups.map((group, index) => {
          const title = targetNames[group.key];
          const fill = pct(group.balance, group.target);
          return <section key={group.key} className="min-w-0 space-y-3 rounded-xl border border-[var(--dp-line)] p-3" aria-labelledby={`is-budget-${group.key}`}>
            <div className="flex items-start gap-2">
              <DashboardExpensePicto category={["Loyer", "IK", "CESU", "Autres"][index]!} />
              <div><h3 id={`is-budget-${group.key}`} className="font-semibold">{index + 1}. {title}</h3>
                <p className="text-xs text-[var(--dp-muted)]">Budget initial : {euro(group.planned)}{group.closed ? " · Clôturé" : ""}</p></div>
            </div>
            <p className="text-lg font-semibold tabular-nums">{euro(group.balance)} <span className="text-xs font-normal text-[var(--dp-muted)]">en réserve</span></p>
            <div role="progressbar" aria-label={`Réserve disponible : ${title}`} aria-valuenow={Math.round(fill)} aria-valuetext={`${euro(group.balance)} en réserve`} className="h-2 overflow-hidden rounded-full bg-[var(--dp-accent-soft)]"><div className="h-full rounded-full bg-[var(--dp-accent)]" style={{ width: `${fill}%` }} /></div>
            <p className="text-xs text-[var(--dp-muted)]">{euro(group.funded)} affectés · {euro(group.toFund)} à financer{group.overrun ? ` · Dépassement : ${euro(group.overrun)}` : ""}</p>
            {!group.closed && plan.nextRate > 0 && <p className="text-xs text-[var(--dp-muted)]">Palier cumulé : {fmt.int(Math.ceil(group.cumulative / plan.nextRate))} j à {euro(plan.nextRate)} HT/j</p>}
            {!demoMode && <fieldset disabled={!settingsReady} className="space-y-2">
              <label className="grid gap-1 text-xs font-medium">Dépenses cumulées pour {title.toLowerCase()}
                <input className="w-full rounded-lg border border-[var(--dp-line)] bg-[var(--dp-surface)] px-2 py-1.5 text-base" type="number" min={0} max={10_000_000} step="0.01" inputMode="decimal" value={tracking[group.key]?.spent || ""} placeholder="0 €"
                  onChange={event => {
                    const el = event.currentTarget;
                    if (!el.validity.badInput && (el.value === "" || (Number.isFinite(el.valueAsNumber) && el.valueAsNumber >= 0 && el.valueAsNumber <= 10_000_000))) updateTracking(group.key, { spent: el.value === "" ? 0 : el.valueAsNumber });
                  }} />
              </label>
              <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="accent-[var(--dp-accent)]" checked={group.closed} onChange={event => updateTracking(group.key, { closed: event.target.checked })} />
                Clôturer {title.toLowerCase()} et libérer le solde non dépensé
              </label>
            </fieldset>}
          </section>;
        })}
      </div>
      {saveError && <p role="alert" className="text-sm">Impossible d’enregistrer sur cet appareil.</p>}
      <p className="text-xs text-[var(--dp-muted)]">La jauge montre l’argent affecté moins tes dépenses saisies. Clôturer ramène la réserve à zéro et réaffecte le solde non dépensé ; décoche pour rouvrir. Aucun paiement, aucune écriture comptable. Saisie enregistrée sur ce navigateur.</p>
      <p className="text-xs text-[var(--dp-muted)]">Les dettes antérieures restent à vérifier séparément. La marge de trésorerie n’est pas une charge fiscale déductible.</p>
    </section>}

    <div className="grid gap-4 xl:grid-cols-3">
      <Step index="01" title="Détail du fonctionnement et de la paie" icon={<Landmark size={20} />}>
        <Lines rows={plan.fixedItems.map((item, index) => {
          const key = fixedKeys[index]!;
          return [item.label, effective[key] === null ? "À renseigner" : euro(item.amount), fixedGlyphs[key]] as [string, string, string];
        }).filter(([label]) => label !== "ANCV" && label !== "CESU")} />
        <p className="text-xs text-[var(--dp-muted)]">Objectif 4 trimestres : le brut et les cotisations patronales 2027 restent à confirmer avec Hiway.</p>
        {!masked && Object.keys(breakdown).length > 0 && <details className="text-xs text-[var(--dp-muted)]"><summary className="cursor-pointer">Détail de l’enveloppe des autres charges</summary>
          <Lines rows={Object.entries(breakdown).map(([key, amount]) => [fixedBreakdownLabels[key as keyof typeof fixedBreakdownLabels], euro(amount), key === "hiwayExtra" ? "Hiway" : undefined])} />
          <p>Hypothèses de départ. Le complément Hiway est une marge sur le forfait existant, pas un deuxième abonnement.</p></details>}
      </Step>
      <Step index="02" title="Notes de frais et IK" icon={<ReceiptText size={20} />}>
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

      </Step>
      <Step index="03" title="Ce que dégage l’activité" icon={<ListChecks size={20} />}>
        <p className="text-xl font-semibold tabular-nums" data-testid="sasu-is-net">{fmt.signedEuro(plan.afterIs)} <span className="text-sm font-normal text-[var(--dp-muted)]">après IS estimé</span></p>
        <Lines rows={[["Solde après les provisions", fmt.signedEuro(plan.surplus)], ["Réintégrations", euro(effective.reintegrations ?? 0)], ["Bénéfice imposable estimé", euro(plan.taxable)], ["IS simulé", euro(plan.tax)], ["Net dividendes illustratif", resultIsTentative ? "À confirmer" : euro(plan.netIllustrative)]]} />
        <p className="text-xs leading-relaxed text-[var(--dp-muted)]">Projection annuelle à confirmer pour 2027. Les enveloppes supposent des charges engagées et déductibles, hors TVA récupérable à réintégrer si nécessaire. Le net dividendes applique un PFU indicatif de 31,4 %, avant réserve légale et sous réserve de bénéfice distribuable, d’approbation des comptes et de trésorerie. Aucun virement n’est déclenché.</p>
      </Step>
    </div>

    <details className="dp-panel group p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold"><span>Hypothèses 2027</span><ChevronDown size={18} className="transition group-open:rotate-180" aria-hidden /></summary>
      <p className="mt-2 text-sm text-[var(--dp-muted)]">Les montants saisis sont gardés sur ce navigateur. Efface un champ pour revenir au préremplissage si disponible. Saisis 0 si un poste ne s’applique pas.</p>
      {saveError && <p role="alert" className="mt-2 text-sm">Impossible d’enregistrer sur cet appareil.</p>}
      {!masked && !demoMode && <details className="mt-3 rounded-xl border border-[var(--dp-line)] px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">Importer un budget sur ce navigateur</summary>
        <p className="mt-2 text-xs text-[var(--dp-muted)]">Les valeurs importées remplacent les hypothèses correspondantes. Le suivi des dépenses et des coches est conservé. Rien n’est envoyé au serveur.</p>
        <label className="mt-2 grid gap-1 text-xs">Code de budget JSON
          <textarea className="rounded-lg border border-[var(--dp-line)] bg-[var(--dp-surface)] p-2 text-base" rows={3} value={importText} maxLength={8192} onChange={event => setImportText(event.target.value)} />
        </label>
        <button type="button" disabled={!settingsReady || !importText.trim()} className="mt-2 rounded-lg border border-[var(--dp-line)] px-3 py-2 text-sm disabled:opacity-50" onClick={() => {
          try {
            const budget = parseBudgetImport(JSON.parse(importText));
            if (!budget) { setImportStatus("Code de budget non reconnu."); return; }
            const next = { ...settings, ...budget.settings };
            window.localStorage.setItem(key, JSON.stringify(next));
            window.localStorage.setItem(breakdownKey, JSON.stringify(budget.fixedBreakdown));
            setSettings(next);
            setBreakdown(budget.fixedBreakdown);
            setImportText("");
            setImportStatus("Budget importé dans ce navigateur.");
            setSaveError(false);
          } catch { setImportStatus("Impossible d’enregistrer le budget : vérifie le code ou le stockage du navigateur."); }
        }}>Appliquer ce budget</button>
        {importStatus && <p role="status" className="mt-2 text-xs">{importStatus}</p>}
      </details>}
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
          <span>Appliquer le taux réduit d’IS (15 % jusqu’à 42 500 €) puis 25 % au-delà. Je confirme un CA HT ≤ 10 M€, un capital entièrement libéré et détenu à au moins 75 % par des personnes physiques ou via des sociétés éligibles. Sinon, 25 % dès le premier euro.<br /><a className="underline" href="https://entreprendre.service-public.gouv.fr/vosdroits/F23575">Conditions officielles</a></span>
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
            <th scope="row" className="py-2 pr-2 font-medium">{labelDate(day.date)}{day.fraction === 0.5 ? " · ½ j" : ""}{day.planned ? " · prévu" : ""}</th><td className="text-right">{euro(day.rate)}</td><td className="text-right">{euro(day.revenue)}</td><td className="text-right font-semibold">{fmt.signedEuro(day.afterIs)}</td>
          </tr>)}</tbody>
        </table></div>
        {rows.length > 10 && <button type="button" className="rounded-xl border border-[var(--dp-line)] px-3 py-2 text-sm font-semibold" onClick={() => setShowAllDays(!showAllDays)}>{showAllDays ? "Afficher les 10 derniers jours" : "Voir tous les jours"}</button>}
      </>}
    </section>
  </div>;
}
