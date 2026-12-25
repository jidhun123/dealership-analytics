import {columns, csv, day, iso} from './engine.mjs';

// Deterministic, fictional data. No addresses, phone numbers or customer identities.
export function sampleFiles() {
  let seed = 2917;
  const rand = n => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return Math.floor(n*(seed/4294967296));
  };
  const pick = a => a[rand(a.length)];
  const start = day('2026-10-01'), end = day('2026-12-24');
  const visible = d => d<=end ? iso(d) : '';
  const data = Object.fromEntries(Object.entries(columns).map(([k,v])=>[k,[v.split(',')]]));
  const models = ['Commuter 110','City 125','Tourer 350','Sport 160'];
  const items = [['Air filter',410],['Brake pads',640],['Chain set',1720],['Oil filter',155],
    ['Clutch cable',260],['Mirror',360],['Spark plug',175],['Drive belt',985]];
  const shops = ['Riverside','Hill Road','East Gate','Harbour'];
  const reasons = ['Awaiting parts','Repair in progress','Approval due','Quality check'];
  for (const [b,branch] of shops.entries()) {
    const who = role => role+' '+(b*3+1+rand(3));
    for (let t = start; t <= end; t++) {
      const date = iso(t), quiet = new Date(date).getUTCDay() === 0;
      const count = quiet ? 3 : 9 + rand(11) - b;
      for (let i=0; i<count; i++) {
        const book = rand(100)<(38-b*3) ? t+rand(6) : Infinity;
        const retail = rand(100)<74 ? book+rand(9) : Infinity;
        data.sales.push(['E'+data.sales.length,branch,date,who('Executive'),pick(models),visible(book),visible(retail)]);
      }
      const jobs = quiet ? 2 : 6+rand(9)-b;
      for (let i=0; i<jobs; i++) {
        const id = 'J'+data.jobs.length;
        const wait = rand(100);
        const close = visible(t+(wait<67 ? 0 : wait<89 ? 1+rand(2) : 3+rand(9)));
        data.jobs.push([id,branch,date,close,who('Advisor'),pick(reasons),
          close ? 200+rand(950) : 0,close ? 180+rand(1800) : 0,close ? 20+rand(140) : 0]);
        const src = pick(['outbound','outbound','outbound','incoming','online','walk-in']);
        const book = src==='walk-in' ? t : Math.max(start,t-rand(5));
        const call = src==='outbound' ? Math.max(start,book-rand(3)) : book;
        data.crm.push(['C'+data.crm.length,branch,src==='outbound' ? who('Agent') : 'Front desk',
          iso(call),src,src==='walk-in' ? 'no' : 'yes',src==='walk-in' ? '' : iso(book),id]);
        if (rand(100)<76) {
          const ok = rand(100)<59;
          data.crm.push(['C'+data.crm.length,branch,who('Agent'),date,'outbound',
            ok?'yes':'no',ok && rand(100)<35 ? date : '','']);
        }
        const [part,price] = pick(items);
        const cost = Math.round(price*(part==='Mirror' ? 1.03 : 0.62+rand(24)/100));
        data.parts.push(['P'+data.parts.length,branch,date,part,rand(40) ? 1+rand(2) : -1,price,cost]);
      }
    }
  }
  return Object.fromEntries(Object.entries(data).map(([k,v])=>[k,csv(v)]));
}
