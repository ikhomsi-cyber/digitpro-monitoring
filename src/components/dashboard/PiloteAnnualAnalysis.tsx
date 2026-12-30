"use client";

import { useMemo } from "react";
import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, ChevronDown, ShieldCheck } from "lucide-react";
import { buildPiloteAnnualAnalysis } from "@/lib/bankin/pilote-annual-analysis";
import type { PiloteReimbursementAudit } from "@/lib/bankin/pilote-reimbursement-audit";
import type { PiloteMonth } from "@/lib/pilote";
import { useDashboardDisplayFormat } from "./DashboardDisplayFormatContext";

const familyIcons = { rent:"🏠",transport:"🚗",ndf:"🧾",food:"🍽️",other:"💳" };
const monthName=(month:string)=>new Intl.DateTimeFormat("fr-FR",{month:"short",timeZone:"UTC"}).format(new Date(month+"-01T12:00:00Z"));

export function PiloteAnnualAnalysis({months,year,expanded,reimbursementAudit}:{months:PiloteMonth[];year:string;expanded:boolean;reimbursementAudit:PiloteReimbursementAudit|null}) {
  const fmt=useDashboardDisplayFormat();
  const analysis=useMemo(()=>buildPiloteAnnualAnalysis(months,year),[months,year]);
  if(!analysis)return null;
  if(fmt.dummy)return <section className="dp-panel"><h2 className="dp-panel-title">Analyse annuelle</h2><p className="text-sm text-[var(--dp-muted)]">Masquée pour préserver la confidentialité des données.</p></section>;
  const {current,prior,previousYear,monthCount,viewRows,monthlyNet,coverage}=analysis;
  const yearAudit=reimbursementAudit?.filter(m=>m.month.startsWith(year+"-"))??[];
  const correctedCount=yearAudit.reduce((n,m)=>n+m.correctedIkCount+m.correctedNdfCount,0);
  const correctedAmount=yearAudit.reduce((n,m)=>n+Math.round(m.correctedIkEur*100)+Math.round(m.correctedNdfEur*100),0)/100;
  const ambiguous=yearAudit.reduce((n,m)=>n+m.ambiguousGroups,0);
  const correctedDebits=yearAudit.reduce((n,m)=>n+(m.correctedExpenseCount??0),0);
  const correctedDebitAmount=yearAudit.reduce((n,m)=>n+Math.round((m.correctedExpenseEur??0)*100),0)/100;
  const ambiguousDebits=yearAudit.reduce((n,m)=>n+(m.ambiguousExpenseGroups??0),0);
  const money=fmt.euroExact;
  const signed=fmt.signedEuro;
  const netTone=(value:number)=>value>=0?"text-emerald-700 dark:text-emerald-300":"text-rose-700 dark:text-rose-300";
  const deltaTone=(value:number)=>value>0?"text-rose-700 dark:text-rose-300":value<0?"text-emerald-700 dark:text-emerald-300":"text-[var(--dp-muted)]";
  return <section className="dp-panel space-y-4" aria-labelledby="annual-budget-analysis-heading" data-private>
    <div className="flex items-start gap-3">
      <span className="dp-quick-icon"><ChartNoAxesCombined size={22} aria-hidden="true"/></span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--dp-accent)]">Pilotage annuel · {year}</p>
        <h2 id="annual-budget-analysis-heading" className="text-xl font-semibold tracking-tight">Ton budget, en clair</h2>
        <p className="text-xs text-[var(--dp-muted)]">{monthCount} mois importés{prior? ` · comparatif ${previousYear}, mêmes mois`:" · pas de période précédente comparable"}. Le dernier mois peut être incomplet.</p>
      </div>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl bg-[var(--dp-accent-soft)] p-3 min-w-0">
        <p className="text-xs font-medium text-[var(--dp-muted)]">{current.essentialNet<0?"Reste essentiel à charge":"Excédent essentiel"}</p>
        <p className={`mt-1 text-2xl font-semibold tabular-nums tracking-tight break-words ${netTone(current.essentialNet)}`}>{money(Math.abs(current.essentialNet))}</p>
        <p className="mt-1 text-xs text-[var(--dp-muted)]">{money(Math.abs(monthlyNet))}/mois importé</p>
      </div>
      <div className="rounded-xl border border-[var(--dp-line)] p-3 min-w-0">
        <p className="text-xs font-medium text-[var(--dp-muted)]">Rentrées compensatoires</p>
        <p className="mt-1 text-xl font-semibold tabular-nums break-words">{money(current.income)}</p>
        {coverage!==null&&<p className="mt-1 text-xs text-[var(--dp-muted)]">{fmt.percent0to100(Math.min(coverage,100))} % des essentiels couverts{coverage>100?" (excédent)":""}</p>}
      </div>
      <div className="rounded-xl border border-[var(--dp-line)] p-3 min-w-0">
        <p className="text-xs font-medium text-[var(--dp-muted)]">Dépenses hors épargne</p>
        <p className="mt-1 text-xl font-semibold tabular-nums break-words">{money(current.withoutSavings)}</p>
        {prior&&<p className={`mt-1 text-xs font-medium ${deltaTone(current.withoutSavings-prior.withoutSavings)}`}>{signed(current.withoutSavings-prior.withoutSavings)} vs {previousYear}</p>}
      </div>
    </div>
    <p className="text-xs text-[var(--dp-muted)]">Rentrées = loyers, remboursements et contributions retenus par le Budget, pas l’ensemble des revenus. L’épargne n’est pas assimilée à la consommation.</p>
    {reimbursementAudit!==null&&<div className="rounded-xl border border-[var(--dp-line)] p-3">
      <div className="flex gap-2 items-start"><ShieldCheck size={19} className="shrink-0 text-[var(--dp-accent)]" aria-hidden="true"/><div className="min-w-0">
        <h3 className="text-sm font-semibold">Contrôle des remboursements</h3>
        <p className="mt-1 text-xs text-[var(--dp-muted)]">{correctedCount>0?<>{fmt.int(correctedCount)} doubles crédits confirmés écartés du bilan · {money(correctedAmount)}. Les lignes originales restent conservées.</>:"Aucun double crédit confirmé à écarter sur cette année."}</p>
        <p className={`mt-1 text-xs ${ambiguous?"text-amber-700 dark:text-amber-300":"text-[var(--dp-muted)]"}`}>{ambiguous>0?`${fmt.int(ambiguous)} rapprochement(s) de libellés à vérifier, non déduits automatiquement.`:"Aucun rapprochement ambigu de libellés IK/NDF détecté."}</p>
        <p className="mt-1 text-xs text-[var(--dp-muted)]">{correctedDebits? `${fmt.int(correctedDebits)} doubles débits rapprochés des exports Bankin · ${money(correctedDebitAmount)} écartés du bilan.`:"Aucun double débit vérifié à écarter."}</p>
        {ambiguousDebits>0&&<p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{fmt.int(ambiguousDebits)} rapprochement(s) de dépenses incertain(s) : conservés dans le bilan.</p>}
        <p className="mt-1 text-[11px] text-[var(--dp-muted)]">Contrôle Bankin et corrections confirmées ; ne vaut pas rapprochement direct avec Qonto.</p>
      </div></div>
      {correctedCount>0&&<dl className="mt-3 divide-y divide-[var(--dp-line)]">
        {yearAudit.filter(m=>m.correctedIkCount+m.correctedNdfCount>0).map(m=><div key={m.month} className="flex flex-wrap justify-between gap-1 py-2 text-xs"><dt className="capitalize text-[var(--dp-muted)]">{monthName(m.month)}</dt><dd className="font-medium tabular-nums">IK {money(m.correctedIkEur)} · NDF {money(m.correctedNdfEur)}</dd></div>)}
      </dl>}
    </div>}
    <details open={expanded} className="group rounded-xl border border-[var(--dp-line)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 font-semibold text-sm"><span>🚗 Transport courant et courses</span><ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true"/></summary>
      <div className="px-3 pb-3 space-y-3">
        {current.families.filter(f=>f.id==="transport"||f.id==="food").map(f=><div key={f.id}>
          <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-semibold">{familyIcons[f.id]} {f.name}</span><span className="font-semibold tabular-nums">{money(f.expenses)}</span></div>
          <p className="text-xs text-[var(--dp-muted)]">{f.source} · {money(f.income)} reçus · {signed(f.balance)} de solde</p>
          <dl className="mt-1 divide-y divide-[var(--dp-line)]">
            {current.essentialLines.filter(line=>line.family===f.id).map(line=><div key={line.parent+"|"+line.name} className="flex justify-between gap-3 py-1.5 text-xs"><dt>{line.name}</dt><dd className="shrink-0 tabular-nums font-medium">{money(line.expenses)}</dd></div>)}
          </dl>
        </div>)}
        <p className="text-xs text-[var(--dp-muted)]">Les billets d’avion et le transport en vacances sont dans Voyages ; les avances carrosserie et les restaurants personnels sont isolés des dépenses courantes.</p>
      </div>
    </details>
    <details open={expanded} className="group rounded-xl border border-[var(--dp-line)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 font-semibold text-sm"><span>Comparer les dépenses par poste</span><ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true"/></summary>
      <div className="px-3 pb-3 space-y-2">
        {viewRows.map(row=><div key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-[var(--dp-line)] py-2.5">
          <div className="flex min-w-0 items-center gap-2"><span className="text-lg" aria-hidden="true">{row.icon}</span><div className="min-w-0"><p className="text-sm font-semibold">{row.name}</p>{row.previous!==null&&<p className="text-xs text-[var(--dp-muted)]">{previousYear} · {money(row.previous)}</p>}</div></div>
          <div className="text-right min-w-0"><p className="text-sm font-semibold tabular-nums break-words">{money(row.amount)}</p>
            {row.delta!==null&&<p className={`flex flex-wrap items-center justify-end gap-1 text-xs tabular-nums ${row.key==="savings"?"text-[var(--dp-muted)]":deltaTone(row.delta)}`}>{row.delta>0?<ArrowUpRight size={13} aria-hidden="true"/>:row.delta<0?<ArrowDownRight size={13} aria-hidden="true"/>:null}{signed(row.delta)}{row.percent!==null&&<span>({row.percent>0?"+":""}{row.percent.toLocaleString("fr-FR",{maximumFractionDigits:1})} %)</span>}</p>}
          </div>
        </div>)}
      </div>
    </details>
    <details open={expanded} className="group rounded-xl border border-[var(--dp-line)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 font-semibold text-sm"><span>Essentiels : couvert ou à charge ?</span><ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true"/></summary>
      <div className="px-3 pb-3 divide-y divide-[var(--dp-line)]">
        {current.families.map(f=><div key={f.id} className="py-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center"><div><p className="text-sm font-semibold">{familyIcons[f.id]} {f.name}</p><p className="mt-1 text-xs text-[var(--dp-muted)]">Reçu {money(f.income)} · Dépensé {money(f.expenses)}</p></div><div className="text-right"><p className={`text-sm font-semibold tabular-nums ${netTone(f.balance)}`}>{signed(f.balance)}</p><p className="text-[10px] text-[var(--dp-muted)]">{f.balance>=0?"Excédent":"À charge"}</p></div></div>)}
      </div>
    </details>
    <details className="group rounded-xl border border-[var(--dp-line)]">
      <summary className="flex min-h-12 cursor-pointer list-none justify-between items-center gap-3 px-3 py-2 text-sm font-semibold"><span>Reste à charge mois par mois</span><ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true"/></summary>
      <div className="px-3 pb-3 divide-y divide-[var(--dp-line)]">
        {analysis.monthly.map(m=><div key={m.month} className="py-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-3"><div><p className="text-sm font-semibold capitalize">{monthName(m.month)}</p><p className="text-xs text-[var(--dp-muted)]">Reçu {money(m.income)} · Dépensé {money(m.expenses)}</p></div><p className={`text-sm font-semibold tabular-nums ${netTone(m.net)}`}>{signed(m.net)}</p></div>)}
      </div>
    </details>
  </section>;
}
