// Text recognised from photos is only a proposal. Never auto-submit a plate.
export function clean(s){
 return String(s??'').trim().toUpperCase().replace(/[\s-]/g,'');
}
export const valid=s=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(s);
export function propose(raw){
 const value=clean(raw).replace(/[^A-Z0-9]/g,'');
 if(value.length!==7)return '';
 const letters={'0':'O','1':'I','2':'Z','5':'S','8':'B','6':'G'};
 const digits={O:'0',Q:'0',D:'0',I:'1',L:'1',Z:'2',S:'5',B:'8',G:'6'};
 const out=[...value].map((c,i)=>i===4?c:i<3?letters[c]||c:digits[c]||c).join('');
 return valid(out)?out:'';
}
const trim=v=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,128):'';
export function year(v){
 const s=String(v??'').trim();
 return /^(19|20)\d\d$/.test(s)&&Number(s)<=new Date().getFullYear()+2?Number(s):null;
}
