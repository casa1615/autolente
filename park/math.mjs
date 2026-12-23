// Prices are kept in integer cents throughout the parking report.
export function interval(values){
 const valid=values.filter(Number.isFinite);
 return valid.length?[Math.min(...valid),Math.max(...valid)]:null;
}
export function quote(rows,prices){
 const values=rows.map(r=>r.code&&prices[r.code+'_'+r.year]?.[0]).filter(v=>Number.isFinite(v)&&v>0);
 return {range:interval(values.map(n=>Math.round(n*100))),partial:values.length>0&&values.length<rows.length};
}
export function summarize(items){
 const cars=[...new Map(items.map(r=>[r.id,r])).values()];
 const priced=cars.filter(x=>x.range);
 const kinds={};
 for(const x of cars)kinds[x.kind]=(kinds[x.kind]||0)+1;
 function extreme(upper){
  if(priced.length<2)return [];
  const winners=priced.filter(a=>priced.every(b=>a===b||(upper?a.range[0]>b.range[1]:a.range[1]<b.range[0])||
   (a.range[0]===a.range[1]&&b.range[0]===b.range[1]&&a.range[0]===b.range[0])));
  return winners;
 }
 return {count:cars.length,priced:priced.length,missing:cars.length-priced.length,kinds,
  sum:priced.length?[0,1].map(j=>priced.reduce((acc,r)=>acc+r.range[j],0)):null,
  high:extreme(true),low:extreme(false),partial:priced.filter(x=>x.partial).length};
}
export function parsePrice(value){
 const raw=String(value??'').trim();
 if(!/^\d{1,6}([.,]\d{1,5})?$/.test(raw))return null;
 return Number(raw.replace(',','.'));
}
export function efficiency(v,fuel,route){
 if(fuel==='E')return v.kind==='EV'&&v.energy>0?v.energy/3.6:null;
 const rate=(fuel==='A'?v.ethanol:v.liquid)?.[route];
 return rate>0?1/rate:null;
}
export function running(rows,fuel,route,price,customKwh){
 const rates=rows.map(v=>fuel==='E'&&['PHEV','EV'].includes(v.kind)&&customKwh>0?customKwh/100:efficiency(v,fuel,route));
 const usable=rates.filter(n=>Number.isFinite(n)&&n>0);
 return {partial:usable.length<rates.length,consumption:interval(usable.map(n=>fuel==='E'?n*100:1/n)),
 cost:Number.isFinite(price)&&price>=0?interval(usable.map(n=>n*price)):null,
 autonomy:interval(rows.map(v=>fuel==='E'?v.electric:v.kind!=='PHEV'&&v.tank&&efficiency(v,fuel,route)?Math.round(v.tank/efficiency(v,fuel,route)+1e-8):null))};
}
