import {mergeBankinBalancePoints,type BankinBalancePoint} from './bankin-balance-parser';
export function bankinBalanceHistory(points:BankinBalancePoint[]){
 const daily=mergeBankinBalancePoints(points.filter(point=>/\bfortuneo\b/i.test(point.account))),banks=new Map<string,BankinBalancePoint[]>();
 for(const point of daily){const bank=point.account.includes(' · ')?point.account.split(' · ')[0]:point.account;const rows=banks.get(bank)??[];rows.push(point);banks.set(bank,rows);}
 return [...banks].map(([bank,rows])=>{
  const accounts=[...new Set(rows.map(p=>p.account))];
  const rowsByDate=new Map<string,BankinBalancePoint[]>();
  for(const row of rows){
   const day=rowsByDate.get(row.date);
   if(day)day.push(row);else rowsByDate.set(row.date,[row]);
  }
  const dates=[...rowsByDate.keys()].sort();
  // A full parsed email is a snapshot: accounts may legitimately open/close over time.
  // Never mix different emails from the same day. Legacy undated batches stay conservative.
  const history=dates.flatMap(date=>{
   const day=rowsByDate.get(date)!,latest=Math.max(0,...day.map(p=>p.observedAt??0));
   const snapshot=latest?day.filter(p=>p.observedAt===latest):day;
   return latest||snapshot.length===accounts.length?[{account:bank,date,balance:Math.round(snapshot.reduce((sum,p)=>sum+p.balance,0)*100)/100}]:[];
  });
  const annual=[...new Set(history.map(p=>p.date.slice(0,4)))].sort().map(year=>{const samples=history.filter(p=>p.date.startsWith(year));const minimum=Math.min(...samples.map(p=>p.balance));return {year,minimum,zaka:Math.round(Math.max(0,minimum)*2.5)/100,observations:samples.length};});
  return {bank,accounts,history,annual};
 });
}

// Select the original account cohort before applying the displayed year range.
export function historicalFortuneoPoints(points:BankinBalancePoint[]){
 const fortuneo=points.filter(point=>/\bfortuneo\b/i.test(point.account));
 const firstDate=fortuneo.map(point=>point.date).sort()[0];
 const originalAccounts=new Set(fortuneo.filter(point=>point.date===firstDate).map(point=>point.account));
 return fortuneo.filter(point=>originalAccounts.has(point.account));
}
