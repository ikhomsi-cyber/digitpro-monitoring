"use client";
import {useEffect,useId,useState} from 'react';
import {House, Wallet, Receipt, Scale} from 'lucide-react';
import {useOptionalDashboardSection} from './DashboardSectionContext';
import {useDashboardDisplayFormat} from './DashboardDisplayFormatContext';
import {bankinBalanceHistory} from '@/lib/gmail/bankin-balance-history';
import type {BankinBalancePoint} from '@/lib/gmail/bankin-balance-parser';
import {residenceGoal} from '@/lib/residence-goal';
import type {ResidenceFunding} from '@/lib/residence-funding';
type Savings={fortuneo:number|null;per:number|null;date:string|null};
const houseOutline = "M29 67 100 15 171 67V125a8 8 0 0 1-8 8H37a8 8 0 0 1-8-8Z";

type FundingBand={label:string;amount:number|null;color:string;conditional?:boolean};
const bandHeight=(amount:number,target:number)=>118*Math.min(100,Math.max(0,amount/target*100))/100;

function HouseProgress({bands,target}:{bands:FundingBand[];target:number}){
 const id=useId();
 let cumulative=0;
 const levels=bands.map(band=>{
  const bottom=133-bandHeight(cumulative,target);
  cumulative+=band.amount??0;
  const top=133-bandHeight(cumulative,target);
  return {...band,top,height:bottom-top};
 });

 return (
  <svg viewBox="0 0 200 150" aria-hidden="true" className="w-[42%] max-w-44 shrink-0">
   <defs>
    <clipPath id={`${id}-house`}><path d={houseOutline}/></clipPath>
    <linearGradient id={`${id}-fill`} x2="0%" y2="100%">
     <stop stopColor="#6ee7b7"/>
     <stop offset="1" stopColor="#059669"/>
    </linearGradient>
    <pattern id={`${id}-conditions`} patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
     <path d="M0 0v7" stroke="#fff" strokeWidth="2" opacity=".55"/>
    </pattern>
   </defs>
   <path d="M16 141h168" className="stroke-emerald-500/30" strokeWidth="2" strokeLinecap="round"/>
   <path d={houseOutline} className="fill-emerald-500/10"/>
   <g clipPath={`url(#${id}-house)`}>
    {levels.map((band,index)=>band.height>0&&<g key={band.label}>
     <rect x="28" y={band.top} width="144" height={band.height} fill={index===0?`url(#${id}-fill)`:band.color}/>
     {band.conditional&&<rect x="28" y={band.top} width="144" height={band.height} fill={`url(#${id}-conditions)`}/>}
     <path d={`M28 ${band.top}h144`} stroke="white" opacity=".65" strokeWidth="1.2"/>
    </g>)}
    <path d="M84 133v-26a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v26M47 76h24v22H47zm82 0h24v22h-24zM59 76v22m82-22v22"
     fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"
     className="text-emerald-900/70 dark:text-emerald-100/65"/>
   </g>
   <path d={houseOutline} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"
    className="text-emerald-700 dark:text-emerald-300"/>
   <path d="M18 74 100 14l82 60" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
    className="text-emerald-700 dark:text-emerald-300"/>
  </svg>
 );
}

function useResidenceFunding(demoMode:boolean,revision:number){
 const [projection,setProjection]=useState<ResidenceFunding|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  if(demoMode){
   setProjection({asOf:'2026-11-01',cashEur:85000,csgReserveEur:65000,vatReserveEur:5000,outstandingHtEur:20000,outstandingVatEur:4000,outstandingTtcEur:24000,outstandingCount:2,
    transferableNowEur:15000,transferableAfterInvoicesEur:35000,extraAfterInvoicesEur:20000,potentialReleaseEur:12000,extraAfterRecourseEur:12000,transferableWithRecourseEur:47000,
    recourseYears:[2023,2024,2025].map(year=>({year,csg97Eur:8000,csg172Eur:12000,differenceEur:4000}))});
   setLoading(false);setError('');return;
  }
  const controller=new AbortController();setProjection(null);setLoading(true);setError('');
  void fetch('/api/dashboard/invest/residence-funding',{cache:'no-store',signal:controller.signal})
   .then(async response=>{if(!response.ok)throw new Error(response.status===401||response.status===403?'Connexion requise pour consulter la projection.':'Projection DigitPro indisponible.');return response.json() as Promise<ResidenceFunding|null>;})
   .then(value=>{if(!controller.signal.aborted)setProjection(value);})
   .catch(err=>{if(!controller.signal.aborted)setError(err instanceof Error?err.message:'Projection DigitPro indisponible.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[demoMode,revision]);
 return {projection,loading,error};
}

function ResidenceFundingPanel({projection,loading,error,savings}:{projection:ResidenceFunding|null;loading:boolean;error:string;savings:number|null}){
 const fmt=useDashboardDisplayFormat();
 const amount=(value:number|null)=>value===null?'—':fmt.euro(value);
 const total=(addition:number|null)=>savings===null||addition===null?null:Math.round((savings+addition)*100)/100;
 const section='rounded-2xl border border-ink-200/50 bg-ink-50/50 p-3.5 dark:border-white/10 dark:bg-white/[.035]';
 return <section className="mt-5 border-t border-ink-200/40 pt-5 dark:border-white/10" aria-label="Apport potentiel depuis DigitPro">
  <h4 className="text-sm font-semibold">Apport complémentaire · DigitPro</h4>
  <p className="mt-1 text-[11px] leading-relaxed text-ink-500 dark:text-white/50">Scénarios distincts de l’épargne déjà constituée. Aucun versement anticipé.</p>
  {loading?<p role="status" className="mt-3 text-xs text-ink-500">Calcul des provisions et factures restant à encaisser…</p>:error||!projection?<p role="status" className="mt-3 text-xs text-amber-600 dark:text-amber-300">{error||'Données de trésorerie ou de facturation incomplètes ; projection non calculée.'}</p>:<>
   <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
    <div className={section}><Wallet size={16} aria-hidden="true" className="text-emerald-600 dark:text-emerald-300"/><p className="mt-2 text-[10px] font-medium uppercase tracking-wide text-ink-500 dark:text-white/55">Aujourd’hui</p><p className="mt-1 text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300" data-private>{amount(projection.transferableNowEur)}</p><p className="mt-1 text-[11px] text-ink-500 dark:text-white/50">Disponible théorique après provisions</p></div>
    <div className={section}><Receipt size={16} aria-hidden="true" className="text-sky-600 dark:text-sky-300"/><p className="mt-2 text-[10px] font-medium uppercase tracking-wide text-ink-500 dark:text-white/55">Après encaissement</p><p className="mt-1 text-lg font-semibold tabular-nums text-sky-700 dark:text-sky-300" data-private>{amount(projection.transferableAfterInvoicesEur)}</p><p className="mt-1 text-[11px] text-ink-500 dark:text-white/50" data-private>+ {amount(projection.extraAfterInvoicesEur)} par rapport à aujourd’hui</p><p className="mt-1 text-[10px] text-ink-500 dark:text-white/45">{projection.outstandingCount} facture(s) non soldée(s) · <span data-private>{amount(projection.outstandingHtEur)} HT</span></p></div>
    <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[.06] p-3.5 dark:border-amber-300/20"><Scale size={16} aria-hidden="true" className="text-amber-600 dark:text-amber-300"/><p className="mt-2 text-[10px] font-medium uppercase tracking-wide text-amber-700 dark:text-amber-300">Si le procès est gagné</p><p className="mt-1 text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-300" data-private>{amount(projection.transferableWithRecourseEur)}</p><p className="mt-1 text-[11px] text-ink-500 dark:text-white/50" data-private>{projection.extraAfterRecourseEur===null?'Historique du recours incomplet':`+ ${amount(projection.extraAfterRecourseEur)} conditionnels après encaissements`}</p><p className="mt-1 text-[10px] text-ink-500 dark:text-white/45">Recours CSG 2023–2025 uniquement</p></div>
   </div>
   <div className="mt-4 rounded-2xl bg-emerald-500/[.06] p-3.5 dark:bg-emerald-500/[.08]">
    <p className="text-xs font-semibold">Projection du capital RP</p>
    <dl className="mt-3 space-y-2.5 text-xs tabular-nums">
     {([{label:'Épargne + versement possible aujourd’hui',value:total(projection.transferableNowEur)},{label:'Après encaissement des factures',value:total(projection.transferableAfterInvoicesEur)},{label:'Après encaissement + gain du procès',value:total(projection.transferableWithRecourseEur)}]).map(item=><div key={item.label} className="flex items-start justify-between gap-3"><dt className="text-ink-600 dark:text-white/65">{item.label}</dt><dd className="text-right font-semibold" data-private>{amount(item.value)}</dd></div>)}
    </dl>
    <p className="mt-3 text-[10px] leading-relaxed text-ink-500 dark:text-white/50">Sommes cumulatives, non à additionner entre elles. Inclut l’indicateur Fortuneo + versements PER nets ci-dessus. Le PER n’est pas assimilé à du cash disponible ; les conditions de déblocage et la fiscalité sont à vérifier.</p>
   </div>
   <details className="mt-3 text-xs"><summary className="min-h-9 cursor-pointer py-2 font-medium">Détail des provisions et du calcul</summary>
    <dl className="space-y-2 text-[11px] tabular-nums">
     {([{label:'Solde Qonto connu',value:projection.cashEur},{label:'Provision CSG 17,2 % (factures émises incluses)',value:projection.csgReserveEur},{label:'TVA déjà à provisionner',value:projection.vatReserveEur},{label:'Factures non encaissées TTC',value:projection.outstandingTtcEur},{label:'TVA à isoler à leur encaissement',value:projection.outstandingVatEur},{label:'Reste HT à encaisser',value:projection.outstandingHtEur},{label:'Provision libérable si recours gagné',value:projection.potentialReleaseEur}]).map(item=><div className="flex justify-between gap-3" key={item.label}><dt className="text-ink-500 dark:text-white/55">{item.label}</dt><dd className="shrink-0 font-medium" data-private>{amount(item.value)}</dd></div>)}
    </dl>
    {projection.outstandingInvoices?.length ? <ul className="mt-3 space-y-2 border-t border-ink-200/40 pt-3 text-[11px] dark:border-white/10" aria-label="Factures émises à encaisser">{projection.outstandingInvoices.map((invoice,index)=><li className="flex justify-between gap-3" key={`${invoice.reference??invoice.date}-${index}`}><span>{invoice.reference??'Facture'} · {invoice.date.split('-').reverse().join('/')}</span><strong data-private>{amount(invoice.amountHt)} HT</strong></li>)}</ul> : null}
    {projection.recourseYears.length>0&&<div className="mt-3 overflow-x-auto"><table className="w-full text-left text-[11px] tabular-nums"><thead className="text-ink-500 dark:text-white/50"><tr><th>Année</th><th className="text-right">9,7 %</th><th className="text-right">17,2 %</th><th className="text-right">Écart</th></tr></thead><tbody className="divide-y divide-ink-200/40 dark:divide-white/10">{projection.recourseYears.map(row=><tr key={row.year}><th className="py-2 font-medium">{row.year}</th><td className="text-right">{amount(row.csg97Eur)}</td><td className="text-right">{amount(row.csg172Eur)}</td><td className="text-right">{amount(row.differenceEur)}</td></tr>)}</tbody></table></div>}
    <p className="mt-3 text-[10px] leading-relaxed text-ink-500 dark:text-white/50">Calcul à partir du solde Qonto connu, des provisions du suivi fiscal et des factures Hiway depuis 2023 rapprochées des encaissements (périmètre de la provision 17,2 %, hors historique 2022). La CSG des factures émises est déjà incluse ; seule leur TVA est isolée lors du règlement. Le gain du recours n’est pas acquis. Les autres échéances, réserves de fonctionnement, l’IR, l’IS éventuel et les conditions juridiques de versement restent à valider avant tout transfert. Données au {projection.asOf.split('-').reverse().join('/')}.</p>
   </details>
  </>}
 </section>;
}

export function ResidenceSection({demoMode=false,revision=0}:{demoMode?:boolean;revision?:number}){
 const investLoader=useOptionalDashboardSection()?.investReport;
 const fmt=useDashboardDisplayFormat(),[data,setData]=useState<Savings>({fortuneo:null,per:null,date:null}),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  if(demoMode){setData({fortuneo:65000,per:60000,date:'2026-11-01'});setLoading(false);return;}
  const controller=new AbortController();setLoading(true);setError('');
  const read=async(url:string)=>{const response=await fetch(url,{cache:'no-store',signal:controller.signal});if(!response.ok)throw new Error(response.status===401||response.status===403?'Connexion requise pour consulter votre épargne.':'Épargne indisponible. Réessayez plus tard.');return response.json();};
  void Promise.all([read('/api/gmail/bankin/balances?account=primary'),investLoader?investLoader.load(revision>0):read('/api/dashboard/invest')]).then(([balances,invest])=>{
   if(controller.signal.aborted)return;
   const banks=bankinBalanceHistory((balances.points??[]) as BankinBalancePoint[]),latest=banks.flatMap(bank=>bank.history).sort((a,b)=>b.date.localeCompare(a.date))[0];
   const fortuneo=latest?Math.round(banks.reduce((sum,bank)=>sum+(bank.history.find(point=>point.date===latest.date)?.balance??0),0)*100)/100:null;
   setData({fortuneo,per:invest.per?.netContributions??null,date:latest?.date??null});
  }).catch(error=>{if(!controller.signal.aborted){setData({fortuneo:null,per:null,date:null});setError(error instanceof Error?error.message:'Épargne indisponible.');}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[demoMode,revision,investLoader]);
 const funding=useResidenceFunding(demoMode,revision);
 const goal=residenceGoal(data.fortuneo,data.per);
 const percentFormat=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1});
 const pct=goal.percent===null?null:percentFormat.format(goal.percent);
 const projection=funding.projection;
 const bands:FundingBand[]=[
  {label:'Épargne constituée (Fortuneo + PER)',amount:goal.total,color:'#059669'},
  {label:'DigitPro · versement possible aujourd’hui',amount:projection?.transferableNowEur??null,color:'#14b8a6'},
  {label:'Factures à encaisser · non reçues',amount:projection?.extraAfterInvoicesEur??null,color:'#38bdf8',conditional:true},
  {label:'Recours fiscal · si gagné',amount:projection?.extraAfterRecourseEur??null,color:'#f59e0b',conditional:true},
 ];
 const afterInvoices=goal.total!==null&&projection?goal.total+projection.transferableAfterInvoicesEur:null;
 const afterRecourse=goal.total!==null&&projection?.transferableWithRecourseEur!=null?goal.total+projection.transferableWithRecourseEur:null;
 const projectedTotal=afterRecourse??afterInvoices;
 const projectedPercent=projectedTotal===null?null:percentFormat.format(projectedTotal/goal.target*100);
 const panel='rounded-3xl border border-ink-200/50 bg-white/40 p-5 dark:border-white/10 dark:bg-white/[.025]';
 return <article className={panel} aria-label="Résidence principale · objectif RP">
  <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"><House size={19} strokeWidth={1.6}/></span><div><h3 className="text-sm font-semibold">Résidence principale</h3><p className="mt-0.5 text-[10px] text-ink-500 dark:text-white/50">Road to la RP</p></div><span className="ml-auto text-[10px] text-ink-400">Objectif {fmt.euro(goal.target)}</span></div>
  {error?<p role="alert" className="mt-4 text-xs text-amber-600 dark:text-amber-300">{error}</p>:null}
  {loading?<div role="status" aria-label="Chargement de l’épargne RP" className="mt-6 space-y-5 motion-safe:animate-pulse"><div className="h-9 w-36 rounded-lg bg-ink-200/60 dark:bg-white/10"/><div className="h-10 rounded-lg bg-ink-200/60 dark:bg-white/10"/><div className="h-2 rounded-full bg-ink-200/60 dark:bg-white/10"/></div>:<>
   <div className="mt-5 flex items-center justify-between gap-3 sm:gap-6">
    <div className="min-w-0">
     <p className="text-[10px] uppercase tracking-wider text-ink-500 dark:text-white/50">Épargne constituée</p>
     <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-300 sm:text-3xl">{goal.total===null?'—':fmt.euro(goal.total)}</p>
     {pct !== null && (
      <p className="mt-2 text-xs text-ink-500 dark:text-white/60">
       <strong className="font-semibold tabular-nums text-ink-900 dark:text-white">{fmt.dummy ? '•• %' : `${pct} %`}</strong> de l’objectif
      </p>
     )}
    </div>
    {!fmt.dummy && goal.percent !== null && <HouseProgress bands={bands} target={goal.target}/>}
   </div>
   {goal.total!==null&&<div className="mt-4 rounded-2xl border border-ink-200/50 bg-ink-50/50 p-3.5 dark:border-white/10 dark:bg-white/[.035]">
    <p className="text-[11px] font-semibold">Composition de la maison · acquis et potentiel</p>
    <div className="mt-3 space-y-2.5 text-[11px]">
     {bands.map(band=><div key={band.label} className="flex items-start gap-2">
      <span aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 rounded-sm" style={{backgroundColor:band.color,backgroundImage:band.conditional?'repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(255,255,255,.55) 3px, rgba(255,255,255,.55) 4px)':undefined}}/>
      <span className="min-w-0 flex-1 text-ink-600 dark:text-white/70">{band.label}</span>
      <span className="shrink-0 font-semibold tabular-nums" data-private>{band.amount===null?'—':fmt.euro(band.amount)}</span>
     </div>)}
    </div>
    {projectedTotal!==null&&<div className="mt-3 border-t border-ink-200/40 pt-3 dark:border-white/10">
     <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">{afterRecourse!==null?'Potentiel avec factures + recours gagné':'Potentiel après encaissements'}</p>
     <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <strong className="text-xl tabular-nums text-amber-700 dark:text-amber-300" data-private>{fmt.euro(projectedTotal)}</strong>
      <span className="text-xs font-medium text-ink-500 dark:text-white/60">{fmt.dummy?'•• %':projectedPercent+' %'} de l’objectif</span>
     </p>
     <p className="mt-1 text-[10px] text-ink-500 dark:text-white/50">Les zones hachurées sont des montants non acquis. Les versements de DigitPro restent théoriques.</p>
    </div>}
    {funding.loading&&<p role="status" className="mt-2 text-[10px] text-ink-500 dark:text-white/45">Calcul des montants complémentaires…</p>}
   </div>}
   <div className="mt-5 grid grid-cols-3 gap-3 border-y border-ink-200/40 py-4 dark:border-white/10">{[{label:'Fortuneo',value:data.fortuneo},{label:'PER',value:data.per},{label:'Reste à constituer',value:goal.remaining}].map(item=><div key={item.label}><p className="text-[10px] text-ink-500 dark:text-white/50">{item.label}</p><p className="mt-1 text-sm font-semibold tabular-nums">{item.value===null?'—':fmt.euro(item.value)}</p></div>)}</div>
   <p className="mt-2 text-[10px] text-ink-400">Fortuneo + versements PER nets · objectif {fmt.euro(goal.target)}{data.date?` · solde au ${data.date.split('-').reverse().join('/')}`:''}</p>
   <ResidenceFundingPanel {...funding} savings={goal.total}/>
   {goal.total===null&&!error?<p className="mt-3 text-xs text-ink-400">Complétez l’historique Fortuneo et PER pour calculer la progression.</p>:null}
  </>}
 </article>;
}
