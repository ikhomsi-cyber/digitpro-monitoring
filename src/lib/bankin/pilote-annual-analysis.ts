import { buildPiloteCompensations, piloteCompensationFamily, buildPiloteYear, filterPiloteExpenses, type PiloteMonth, type PiloteExpenseView } from "../pilote";

export const annualBudgetViews = [
  { key: "essential", name: "Essentiel", icon: "🏠" },
  { key: "secondary", name: "Imprévus", icon: "🛠️" },
  { key: "taxes", name: "Impôts", icon: "🏛️" },
  { key: "travel", name: "Voyages", icon: "✈️" },
  { key: "savings", name: "Épargne", icon: "💰" },
] as const satisfies readonly {key: PiloteExpenseView; name:string; icon:string}[];

const cents = (n: number) => Math.round(n * 100);
const difference = (a: number,b: number) => (cents(a)-cents(b))/100;

function summarize(period: PiloteMonth, sourceMonths: PiloteMonth[]) {
  const essential = filterPiloteExpenses(period, "essential");
  const byView = Object.fromEntries(annualBudgetViews.map(view => [view.key,filterPiloteExpenses(period,view.key).expenses])) as Record<PiloteExpenseView, number>;
  const withoutSavings = annualBudgetViews.filter(view=>view.key!=="savings").reduce((sum,view)=>sum+cents(byView[view.key]),0)/100;
  const families = buildPiloteCompensations(essential,sourceMonths);
  const essentialLines=essential.categories.flatMap(parent=>parent.children.map(sub=>({parent:parent.name,name:sub.name,expenses:sub.expenses,family:piloteCompensationFamily(parent.name,sub.name,false)})));
  return { essentialLines, income:period.income, essential:essential.expenses, essentialNet:difference(period.income,essential.expenses), withoutSavings, savings:byView.savings, byView,families };
}

/** The month aggregates have already applied the original Bankin reporting
 * exclusions and the explicit Morocco-rent rule. Never sum balances across
 * expense filters because the compensating income is shared. */
export function buildPiloteAnnualAnalysis(months: PiloteMonth[], year: string) {
  if (!/^\d{4}$/.test(year)) return null;
  const currentMonths=months.filter(m=>m.month.startsWith(year+"-")).sort((a,b)=>a.month.localeCompare(b.month));
  const currentYear=buildPiloteYear(currentMonths,year);
  if(!currentYear)return null;
  const previousYear=String(Number(year)-1);
  const covered=new Set(currentMonths.map(m=>m.month.slice(5)));
  const priorMonths=months.filter(m=>m.month.startsWith(previousYear+"-")&&covered.has(m.month.slice(5)));
  const priorYear=buildPiloteYear(priorMonths,previousYear);
  const comparable=priorYear!==undefined && priorMonths.length===currentMonths.length;
  const current=summarize(currentYear,currentMonths);
  const prior=priorYear&&comparable?summarize(priorYear,priorMonths):null;
  const viewRows=annualBudgetViews.map(view=>{
    const amount=current.byView[view.key];
    const previous=prior?.byView[view.key]??null;
    const delta=previous===null?null:difference(amount,previous);
    return {...view,amount,previous,delta,percent:previous!==null&&previous>0&&delta!==null?delta/previous*100:null};
  });
  const monthly=currentMonths.map(m=>{
    const essential=filterPiloteExpenses(m,"essential");
    return {month:m.month,income:m.income,expenses:essential.expenses,net:difference(m.income,essential.expenses)};
  });
  return {year,previousYear,monthCount:currentMonths.length,priorMonthCount:priorMonths.length,
    current,prior,viewRows,monthly,monthlyNet:current.essentialNet/currentMonths.length,
    coverage: current.essential>0?current.income/current.essential*100:null};
}
