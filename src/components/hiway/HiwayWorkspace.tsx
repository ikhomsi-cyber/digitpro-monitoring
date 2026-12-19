"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Activity, ArrowLeftRight, ArrowRight, ArrowUpRight, BadgeEuro, Banknote, BriefcaseBusiness, Building2,
  ChartColumnIncreasing, ChevronDown, CircleEllipsis, CircleHelp, ClipboardCheck,
  Eye, EyeOff, FileArchive, FileText, Gauge, House, ReceiptText, RefreshCw, ShieldCheck, Sparkles, Upload,
  Wallet, type LucideIcon
} from "lucide-react";
import { getHiwayYear, hiwayHref, HIWAY_ARCHIVE_START_YEAR, HIWAY_PORTAL_URL, type HiwaySection } from "@/lib/hiway-workspace-view";

import {
  HIWAY_SNAPSHOT_MAX_BYTES, parseHiwayWorkspacePayload, parseHiwayWorkspaceSnapshot,
  type HiwayWorkspacePayload as Snapshot, type HiwayWorkspaceSnapshot
} from "@/lib/hiway-workspace-data";

type Table = NonNullable<NonNullable<Snapshot["modules"]>["factures"]>;
type Point = NonNullable<Snapshot["timeline"]>[number];
type RecapKey = keyof NonNullable<Snapshot["recap"]>;
type Load = { year: number; revision: number; payload: Snapshot | null; failed: boolean };
type LocalSnapshot = { owner: string; snapshot: HiwayWorkspaceSnapshot };

type Destination = { key: HiwaySection; label: string; icon: LucideIcon };
const destinations: Record<HiwaySection, Destination> = {
  accueil: { key: "accueil", label: "Accueil", icon: House },
  dashboard: { key: "dashboard", label: "Dashboard", icon: ChartColumnIncreasing },
  transactions: { key: "transactions", label: "Transactions", icon: Wallet },
  virements: { key: "virements", label: "Virements", icon: ArrowLeftRight },
  cartes: { key: "cartes", label: "Cartes", icon: Wallet },
  justificatifs: { key: "justificatifs", label: "Justificatifs", icon: ReceiptText },
  factures: { key: "factures", label: "Factures", icon: FileText },
  devis: { key: "devis", label: "Devis", icon: FileText },
  clients: { key: "clients", label: "Clients", icon: Building2 },
  services: { key: "services", label: "Services", icon: BriefcaseBusiness },
  "notes-de-frais": { key: "notes-de-frais", label: "Notes de frais", icon: ReceiptText },
  "indemnites-kilometriques": { key: "indemnites-kilometriques", label: "Gestion IK", icon: Gauge },
  patrimoine: { key: "patrimoine", label: "Patrimoine", icon: Building2 },
  documents: { key: "documents", label: "Mes documents", icon: FileArchive },
  pilotage: { key: "pilotage", label: "Centre de pilotage", icon: Gauge }
};
const groupings = [
  { title: "Compte Pro", sections: ["transactions", "virements", "cartes", "justificatifs"] },
  { title: "Facturation", sections: ["factures", "devis", "clients", "services"] },
  { title: "Gestion", sections: ["notes-de-frais", "indemnites-kilometriques"] }
] as const;
const tools = ["Missions", "Changelog", "Programme ambassadeur", "Mutuelle", "Développeur"];

function euro(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 }).format(value)
    : "—";
}
function nfmt(value: number | null | undefined, percent = false) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(value) + (percent ? " %" : "");
}
function dateLabel(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(date);
}

function PortalLink({ children = "Ouvrir Hiway", className = "" }: { children?: React.ReactNode; className?: string }) {
  return <a className={className} href={HIWAY_PORTAL_URL} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={15} aria-hidden="true" /></a>;
}

function Navigation({ section, year }: { section: HiwaySection; year: number }) {
  const makeLink = (key: HiwaySection, label = destinations[key].label) => {
    const Icon = destinations[key].icon;
    return <Link key={key} href={hiwayHref(key, year)} prefetch={false} aria-current={section === key ? "page" : undefined} onClick={event => {
      event.currentTarget.closest("details")?.removeAttribute("open");
    }}><Icon size={17} aria-hidden="true" /><span>{label}</span></Link>;
  };
  return <>
    <nav className="hwx-nav-desktop" aria-label="Navigation Hiway">
      {makeLink("accueil")}
      {makeLink("dashboard")}
      {groupings.map(group => <details key={group.title} className="hwx-menu" data-current={group.sections.some(key => key === section)}>
        <summary>{group.title}<ChevronDown size={14} aria-hidden="true" /></summary>
        <div className="hwx-menu-panel">{group.sections.map(key => makeLink(key))}</div>
      </details>)}
      {makeLink("patrimoine")}
      {makeLink("documents")}
      {makeLink("pilotage")}
      <details className="hwx-menu">
        <summary>Outils<ChevronDown size={14} aria-hidden="true" /></summary>
        <div className="hwx-menu-panel">{tools.map(label => <PortalLink key={label}>{label}</PortalLink>)}</div>
      </details>
      <PortalLink className="hwx-help" ><CircleHelp size={17} aria-hidden="true" />Aide &amp; contact</PortalLink>
    </nav>
    <nav className="hwx-nav-mobile" aria-label="Navigation Hiway">
      {makeLink("accueil")}
      {makeLink("dashboard", "Analyse")}
      {makeLink("transactions", "Compte")}
      {makeLink("factures")}
      <details className="hwx-menu" data-current={!["accueil", "dashboard", "transactions", "factures"].includes(section)}>
        <summary><CircleEllipsis size={21} aria-hidden="true" /><span>Plus</span></summary>
        <div className="hwx-menu-panel">
          {groupings.map(group => <div key={group.title}>
            <strong>{group.title}</strong>
            {group.sections.filter(key => key !== "transactions" && key !== "factures").map(key => makeLink(key))}
          </div>)}
          <div><strong>Autres espaces</strong>{makeLink("patrimoine")}{makeLink("documents")}{makeLink("pilotage")}<PortalLink>Aide et outils</PortalLink></div>
        </div>
      </details>
    </nav>
  </>;
}

const CHART_MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
type ChartKey = Exclude<keyof Point, "month">;
function Chart({ name, timeline, value, type = "bars" }: {
  name: string; timeline?: Point[]; value: ChartKey; type?: "line" | "bars";
}) {
  const byMonth = new Map((timeline ?? []).map(point => [Number(point.month.slice(5, 7)), point[value]]));
  const numbers = CHART_MONTHS.map((_, index) => {
    const raw = byMonth.get(index + 1);
    return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
  });
  const values = numbers.filter((item): item is number => item != null);
  if (!values.length) return <p className="hwx-chart-empty">Historique non disponible.</p>;
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const scale = (high - low) || 1;
  const zero = 92 - ((0 - low) / scale) * 86;
  let last: number | null = null;
  const path = numbers.reduce((out, amount, index) => {
    if (amount === null) { last = null; return out; }
    const x = 14 + index * 24;
    const y = 92 - ((amount - low) / scale) * 86;
    const point = `${out}${last === null ? "M" : "L"} ${x} ${y} `;
    last = index;
    return point;
  }, "");

  return <figure className="hwx-chart">
    <svg viewBox="0 0 292 100" role="img" aria-label={name} preserveAspectRatio="none">
      <path d="M0 26H292M0 50H292M0 74H292" fill="none" stroke="var(--hwx-line)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      {type === "line" ? <>
        <path d={path} fill="none" stroke="var(--hwx-violet)" strokeWidth="2.3" vectorEffect="non-scaling-stroke" />
        {numbers.map((amount, index) => amount === null ? null : <circle key={index} cx={14 + index * 24} cy={92 - ((amount - low) / scale) * 86} r="2.3" fill="var(--hwx-violet-strong)" />)}
      </> : numbers.map((amount, index) => {
        if (amount === null) return null;
        const y = 92 - ((amount - low) / scale) * 86;
        return <rect key={index} x={7 + index * 24} y={Math.min(y, zero)} width="14" height={Math.max(1.5, Math.abs(zero-y))} rx="3.5" fill="var(--hwx-violet)" />;
      })}
    </svg>
    <figcaption className="hwx-chart-months" aria-hidden="true">{CHART_MONTHS.map((month, index) => <span key={index}>{month}</span>)}</figcaption>
    <details className="hwx-chart-details">
      <summary>Voir les valeurs mensuelles</summary>
      <dl>{numbers.map((amount, index) => <div key={index}><dt>{new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, index, 1)))}</dt><dd>{euro(amount)}</dd></div>)}</dl>
    </details>
  </figure>;
}

const metrics: { title: string; key: RecapKey; icon: LucideIcon; format?: "count" | "rate"; series?: ChartKey; seriesType?: "line" | "bars"; lines?: { label: string; key: RecapKey; format?: "count" | "rate" }[] }[] = [
  { title: "Solde bancaire", key: "cashEur", icon: Wallet, series:"cashEur", seriesType:"line" },
  { title: "CA HT", key: "revenueHtEur", icon: ChartColumnIncreasing, series:"revenueEur", lines: [{label:"Évolution annuelle", key:"yearOnYearRevenuePct", format:"rate"},{label:"Projection de CA", key:"projectedRevenueHtEur"},{label:"CA du mois", key:"currentMonthRevenueHtEur"}] },
  { title: "Rémunération versée", key: "remunerationEur", icon: Banknote, series:"remunerationEur", lines:[{label:"Rémunération disponible", key:"availableRemunerationEur"}] },
  { title: "Encaissements", key: "collectionRatePct", icon: BadgeEuro, format:"rate", lines:[{label:"Factures ouvertes", key:"invoicesOpenCount", format:"count"},{label:"Factures échues",key:"overdueInvoicesCount",format:"count"},{label:"Montant encaissé",key:"collectionReceivedEur"}] },
  { title: "Sécurisation de trésorerie", key: "securityRatePct", icon: ShieldCheck, format:"rate", lines:[{label:"Montant sécurisé",key:"securedEur"},{label:"Obligations",key:"obligationsEur"}] },
  { title: "Reste à dépenser", key: "remainingSpendEur", icon: Gauge, lines:[{label:"Réserve de fonctionnement",key:"operatingReserveEur"}] },
  { title: "Dépenses pro", key: "expensesEur", icon: ReceiptText, series:"expensesEur" },
  { title: "Comptabilité", key: "categorizedCount", icon: ClipboardCheck, format:"count", lines:[{label:"Catégorisées par IA", key:"categorizedAiCount", format:"count"},{label:"Catégorisées manuellement", key:"categorizedManualCount", format:"count"}] },
  { title: "Impôt sur le revenu", key: "incomeTaxEur", icon: FileText, series:"incomeTaxEur", seriesType:"line" }
];

function Breakdown({ title, items }: { title: string; items?: { label: string; amountEur: number; group?: string }[] }) {
  if (!items?.length) return null;
  const max = Math.max(1, ...items.map(item => Math.abs(item.amountEur)));
  return <section className="hwx-breakdown" aria-label={title}>
    <h4>{title}</h4>
    <ul>{items.slice(0, 10).map((item, index) => <li key={index}><div><span>{item.label}{item.group ? <small>{item.group}</small> : null}</span><b>{euro(item.amountEur)}</b></div><div className="hwx-breakdown-track" aria-hidden="true"><span style={{ width: `${Math.abs(item.amountEur) / max * 100}%` }} /></div></li>)}</ul>
  </section>;
}

function DashboardCards({ data, compact }: { data: Snapshot | null; compact: boolean }) {
  return <div className="hwx-metric-grid">
    {(compact ? metrics.slice(0, 4) : metrics).map(({ title, key, icon: Icon, format, series, seriesType, lines }) => {
      const current = data?.recap?.[key];
      const shown = format === "rate" ? nfmt(current, true) : format === "count" ? nfmt(current) : euro(current);
      const providedLines = lines?.filter(line => data?.recap?.[line.key] != null);
      return <article key={key} className="hwx-metric">
        <div className="hwx-metric-title"><span><Icon size={17} aria-hidden="true" /></span><h3>{title}</h3></div>
        <p className="hwx-metric-value">{shown}</p>
        {series ? <Chart name={`${title}, évolution mensuelle`} timeline={data?.timeline} value={series} type={seriesType} /> : null}
        {key === "securityRatePct" && current != null ? <div className="hwx-secure-meter" aria-hidden="true" style={{ background: `conic-gradient(var(--hwx-violet) ${Math.max(0, Math.min(100, current))}%, var(--hwx-line) 0)` }}><span><ShieldCheck size={23} /></span></div> : null}
        {key === "expensesEur" ? <Breakdown title="Catégories de dépenses" items={data?.expenseBreakdown} /> : null}
        {key === "remainingSpendEur" ? <Breakdown title="Réserves" items={data?.reserveBreakdown} /> : null}
        {key === "incomeTaxEur" && data?.timeline?.some(point => point.estimatedTaxEur != null) ? <Chart name="Impôt estimé, évolution mensuelle" timeline={data.timeline} value="estimatedTaxEur" type="line" /> : null}
        {providedLines?.length ? <dl className="hwx-metric-details">{providedLines.map(item => <div key={item.key}><dt>{item.label}</dt><dd>{item.format ? nfmt(data?.recap?.[item.key], item.format === "rate") : euro(data?.recap?.[item.key])}</dd></div>)}</dl> : null}
      </article>;
    })}
  </div>;
}

function ModuleTable({ data, title }: { data?: Table; title: string }) {
  const [offset, setOffset] = useState(0);
  const perPage = 30;
  if (!data) return <div className="hwx-blank-pane"><FileArchive size={26} aria-hidden="true" /><h3>Aucun relevé disponible</h3><p>Ce module n’a pas encore de données rattachées à l’espace DigitPro. Utilisez le portail Hiway pour consulter l’original ou agir.</p><PortalLink className="hwx-primary" /></div>;
  if (!data.rows.length) return <div className="hwx-blank-pane"><FileArchive size={26} aria-hidden="true" /><h3>Aucune ligne dans le relevé</h3><p>Le relevé reçu ne contient pas de ligne pour ce module et cet exercice.</p></div>;
  const safeOffset = Math.min(offset, Math.floor((data.rows.length - 1) / perPage) * perPage);
  const end = Math.min(safeOffset + perPage, data.rows.length);
  const fmtNumber = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
  return <>
    {data.coverage ? <p className="hwx-coverage">{data.coverage}</p> : null}
    <div className="hwx-table-wrap" tabIndex={0} role="region" aria-label={`Tableau — ${title}`}>
      <table className="hwx-table">
        <caption className="sr-only">{title}</caption>
        <thead><tr>{data.columns.map(column => <th scope="col" key={column.key}>{column.label}</th>)}</tr></thead>
        <tbody>{data.rows.slice(safeOffset, end).map((row, index) => <tr key={safeOffset + index}>{data.columns.map(c => <td key={c.key}>{typeof row[c.key] === "number" ? fmtNumber.format(row[c.key] as number) : row[c.key] || "—"}</td>)}</tr>)}</tbody>
      </table>
    </div>
    {data.rows.length > perPage ? <div className="hwx-pagination">
      <span role="status">{safeOffset + 1}–{end} sur {data.rows.length}</span>
      <button type="button" className="hwx-import-button" disabled={safeOffset <= 0} onClick={() => setOffset(safeOffset - perPage)}>Précédent</button>
      <button type="button" className="hwx-import-button" disabled={end >= data.rows.length} onClick={() => setOffset(safeOffset + perPage)}>Suivant</button>
    </div> : null}
  </>;
}

export function HiwayWorkspace({ section, year, latestYear, demoMode, localPreview, masked }: {
  section: HiwaySection; year: number; latestYear: number; demoMode: boolean; localPreview: boolean; masked: boolean;
}) {
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Load | null>(null);
  const [hideAmount, setHideAmount] = useState(false);
  const [localSnapshot, setLocalSnapshot] = useState<LocalSnapshot | null>(null);
  const [importNotice, setImportNotice] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const active = result?.year === year && result.revision === revision ? result : null;
  const viewerKey = localPreview ? "browser-local-preview" : active?.payload?.viewerKey;
  const matchingSnapshot = viewerKey && localSnapshot?.owner === viewerKey ? localSnapshot.snapshot : null;
  const localYear = matchingSnapshot?.years.find(row => row.year === year);
  const source = localYear ?? (active?.payload?.status === "ready" ? active.payload : null);
  const data = (demoMode && !localPreview) || masked || hideAmount ? null : source;
  const loading = !active && !demoMode && !masked;
  const current = destinations[section];

  useEffect(() => {
    if (demoMode || masked) return;
    const controller = new AbortController();
    const update = (payload: Snapshot | null, failed = false) => {
      if (!controller.signal.aborted) setResult({ year, revision, payload, failed });
    };
    void fetch(`/api/hiway-workspace?year=${year}`, { credentials:"same-origin", cache:"no-store", signal:controller.signal })
      .then(async response => {
        if (!response.ok) return update(null, true);
        const snapshot = parseHiwayWorkspacePayload(await response.json());
        if (!snapshot?.viewerKey || (snapshot.year != null && snapshot.year !== year)) return update(null, true);
        update(snapshot);
      })
      .catch(() => update(null, true));
    return () => controller.abort();
  }, [demoMode, masked, revision, year]);

  async function importSnapshot(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !viewerKey || (demoMode && !localPreview) || masked) return;
    if (!/\.json$/i.test(file.name) || file.size > HIWAY_SNAPSHOT_MAX_BYTES) {
      setImportNotice("Sélectionnez un relevé Hiway .json de 2 Mo maximum.");
      return;
    }
    try {
      const fileSnapshot = parseHiwayWorkspaceSnapshot(JSON.parse(await file.text()));
      if (!fileSnapshot) throw new Error("invalid");
      setLocalSnapshot({ owner: viewerKey, snapshot: fileSnapshot });
      const years = fileSnapshot.years.map(row => row.year).join(", ");
      setImportNotice(`Relevé ouvert pour ${years}. Il n’est ni envoyé ni enregistré par DigitPro.`);
      if (!fileSnapshot.years.some(row => row.year === year)) {
        const firstYear = fileSnapshot.years.find(row => row.year >= HIWAY_ARCHIVE_START_YEAR && row.year <= latestYear);
        if (firstYear) router.push(hiwayHref(section, firstYear.year));
      }
    } catch {
      setImportNotice("Ce fichier n’est pas un relevé Hiway compatible.");
    }
  }

  return <div className="hwx-workspace">
    <a className="hwx-skip" href="#hiway-main">Aller au contenu</a>
    <header className="hwx-header">
      <div className="hwx-header-main">
        <Link prefetch={false} href={hiwayHref("accueil", year)} className="hwx-brand"><span className="hwx-wordmark" aria-hidden="true">h.</span><span><strong>Espace Hiway</strong><small>Dans DigitPro</small></span></Link>
        <div className="hwx-head-actions">
          <div className="hwx-menu-wrap">
            <Link href="/espaces" prefetch={false} className="hwx-switch" title="Changer d’espace"><ArrowLeftRight size={17} aria-hidden="true" /><span>Changer d’espace</span></Link>
            <Link href="/dashboard" prefetch={false} className="hwx-back">DigitPro <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
        </div>
      </div>
      <Navigation section={section} year={year} />
    </header>
    <main id="hiway-main" className="hwx-main">
      <aside className="hwx-recap" aria-label="Récapitulatif Hiway">
        <div className="hwx-recap-heading"><span className="hwx-assistant-icon"><Sparkles size={20} aria-hidden="true" /></span><p><strong>Agent Hiway</strong><small>Récapitulatif des données disponibles</small></p></div>
        <h2>À suivre</h2>
        {loading ? <p className="hwx-muted" role="status">Chargement du relevé…</p> : null}
        {!loading && hideAmount ? <p className="hwx-muted">Données masquées dans cet espace.</p> : null}
        {!loading && !data && !hideAmount ? <p className="hwx-muted">{masked ? "Affichage confidentiel : données masquées." : demoMode ? "Recette isolée : aucun relevé n’est encore ouvert." : active?.failed ? "Le relevé n’a pas pu être chargé." : "Aucun relevé Hiway n’est disponible pour cet exercice."}</p> : null}
        {data ? <dl className="hwx-recap-stats"><div><dt>Factures ouvertes</dt><dd>{nfmt(data.recap?.invoicesOpenCount)}</dd></div><div><dt>Actions à effectuer</dt><dd>{nfmt(data.recap?.tasksOpenCount)}</dd></div></dl> : null}
        {data?.tasks?.length ? <ul className="hwx-task-list">{data.tasks.map(task => <li key={task.id}><strong>{task.title}</strong>{task.detail ? <p>{task.detail}</p> : null}{dateLabel(task.dueDate) ? <small>{dateLabel(task.dueDate)}</small> : null}</li>)}</ul> : null}
        <div className="hwx-recap-foot"><PortalLink className="hwx-text-link">Échanger avec l’agent sur Hiway</PortalLink><small>Le portail reste la référence pour les démarches et mises à jour.</small></div>
      </aside>

      <section className="hwx-pane" aria-labelledby="hiway-view" aria-busy={loading}>
        <div className="hwx-pane-head">
          <div><p className="hwx-kicker">{section === "accueil" ? "ESPACE PROFESSIONNEL" : "HIWAY"}</p><h1 id="hiway-view">{current.label}</h1></div>
          <div className="hwx-pane-controls">
            <label className="hwx-year">Exercice<select aria-label="Exercice" value={year} onChange={event => router.push(hiwayHref(section, getHiwayYear(event.target.value)))}>{Array.from({ length: Math.max(1, latestYear - HIWAY_ARCHIVE_START_YEAR + 1) }, (_, index) => latestYear - index).map(item => <option key={item} value={item}>{item}</option>)}</select></label>
            {!demoMode && !masked ? <button className="hwx-icon-btn" type="button" aria-label="Recharger le relevé" title="Recharger le relevé" disabled={loading} onClick={() => setRevision(value => value + 1)}><RefreshCw size={17} aria-hidden="true" /></button> : null}
            {source && !masked && (!demoMode || localPreview) ? <button className="hwx-icon-btn" type="button" aria-label="Masquer les données" title={hideAmount ? "Afficher les données" : "Masquer les données"} aria-pressed={hideAmount} onClick={() => setHideAmount(value => !value)}>{hideAmount ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button> : null}
          </div>
        </div>
        <div className="hwx-data-status">
          <span><span aria-hidden="true" />{data ? (data.source === "hiway-email-cache" ? "E-mails Hiway importés · non vérifiés auprès du portail" : "Relevé Hiway · lecture seule") : masked || hideAmount ? "Données masquées" : demoMode ? "Recette · aucune banque connectée" : loading ? "Chargement du relevé" : "Données non disponibles"}</span>
          {data && dateLabel(data.updatedAt) ? <span>Capturé le {dateLabel(data.updatedAt)}</span> : null}
        </div>
        {data?.coverage ? <p className="hwx-coverage">{data.coverage}</p> : null}
        <div className="hwx-import">
          <div><strong>Relevé Hiway</strong><small>Consultation locale. Le fichier disparaît en quittant l’espace ou en rechargeant la page.</small></div>
          {viewerKey && (!demoMode || localPreview) && !masked ? <div className="hwx-import-actions">
            <input ref={inputRef} type="file" accept=".json,application/json" hidden onChange={event => void importSnapshot(event)} />
            <button type="button" className="hwx-import-button" onClick={() => inputRef.current?.click()}><Upload size={15} aria-hidden="true" /> Ouvrir un relevé</button>
            {matchingSnapshot ? <button type="button" className="hwx-import-button" onClick={() => {setLocalSnapshot(null); setImportNotice("Relevé retiré de cette session.");}}>Retirer le relevé</button> : null}
          </div> : <span className="hwx-muted">{demoMode ? "Connexion requise pour importer" : masked ? "Affichage confidentiel actif" : "Vérification de la session requise"}</span>}
          {importNotice ? <p className="hwx-import-notice" role="status">{importNotice}</p> : null}
        </div>
        {section === "accueil" || section === "dashboard" ? <>
          {section === "accueil" ? <div className="hwx-intro-panel"><div><p className="hwx-kicker">VOTRE COMPTABILITÉ</p><h2>Tout est au même endroit.</h2><p>Consultez les indicateurs, factures et documents disponibles sans quitter DigitPro.</p></div><Link prefetch={false} href={hiwayHref("dashboard", year)} className="hwx-primary">Voir le dashboard <ArrowRight size={16} aria-hidden="true" /></Link></div> : null}
          <DashboardCards data={data} compact={section === "accueil"} />
        </> : <ModuleTable key={`${section}-${year}`} data={data?.modules?.[section]} title={current.label} />}
        <footer className="hwx-pane-foot"><PortalLink className="hwx-text-link">Ouvrir le portail Hiway</PortalLink></footer>
      </section>
    </main>
  </div>;
}
