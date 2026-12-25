// Calendar dates stay in ISO form. Money is parsed to integer paise exactly once.
export const columns = {
  sales: 'lead_id,branch,enquired_on,executive,model,booked_on,retail_on',
  jobs: 'job_id,branch,opened_on,closed_on,advisor,reason,labour,parts,other',
  crm: 'call_id,branch,agent,called_on,source,connected,booked_on,job_id',
  parts: 'line_id,branch,sold_on,part,quantity,unit_price,unit_cost'
};
const keys = Object.keys(columns);
const amountKeys = new Set(['labour','parts','other','unit_price','unit_cost']);
const optional = new Set(['booked_on','closed_on','retail_on','reason']);
export const day = s => Date.parse(s + 'T00:00:00Z') / 86400000;
export const iso = d => new Date(d * 86400000).toISOString().slice(0, 10);
export const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(day(s)) && iso(day(s)) === s;
const ratio = (n,d) => d > 0 ? n / d : null;
const total = (rows, f) => rows.reduce((a,r) => a + f(r), 0);

function check(condition,message) {
  if (!condition) throw new Error(message);
}

// Quoted commas, escaped quotes, optional BOM, CRLF and embedded newlines.
export function parseCSV(text) {
  text = text.replace(/^\uFEFF/,'');
  const rows = [];
  let row = [], field = '', quoted = false, afterQuote = false;
  const push = () => { row.push(field.trim()); field = ''; afterQuote = false; };
  for (let i = 0; i <= text.length; i++) {
    const c = i === text.length ? '\n' : text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; afterQuote = true; }
    } else if (c === ',' || c === '\r' || c === '\n') {
      push();
      if (c !== ',') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (c === '\r' && text[i+1] === '\n') i++;
      }
    } else if (c === '"' && field === '' && !afterQuote) quoted = true;
    else {
      check(!afterQuote && c !== '"','Malformed CSV quotation near record ' + (rows.length + 1));
      field += c;
    }
  }
  check(!quoted,'Unclosed CSV quotation');
  return rows;
}

export function csv(rows) {
  function field(v) {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"','""') + '"';
  }
  return '\uFEFF' + rows.map(row => row.map(field).join(',')).join('\r\n') + '\r\n';
}

function money(value, label) {
  check(/^\d{1,9}(\.\d{1,2})?$/.test(value),label + ' needs nonnegative rupees with up to two decimals');
  const [whole, fraction=''] = value.split('.');
  return Number(whole)*100 + Number(fraction.padEnd(2,'0'));
}

function readFile(name, raw) {
  const [header,...records] = parseCSV(raw);
  const fields = columns[name].split(',');
  check(header && fields.length === header.length && fields.every(f => header.includes(f)),
    name + '.csv needs exactly these columns in any order — ' + columns[name]);
  const seen = new Set();
  return records.map((record, idx) => {
    const loc = name + '.csv record ' + (idx+2) + ' — ';
    check(record.length === fields.length,loc + 'wrong column count');
    const r = {};
    for (const f of fields) {
      const v = record[header.indexOf(f)];
      const canSkip = optional.has(f) || (name === 'crm' && f === 'job_id');
      check(v || canSkip,loc + f + ' is blank');
      check(v.length <= 150 && !/[\u0000-\u001F\u007F]/.test(v),loc + 'invalid text in ' + f);
      if (v && f.endsWith('_on')) check(validDate(v),loc + f + ' must be YYYY-MM-DD');
      r[f] = amountKeys.has(f) ? money(v,loc + f) : v;
    }
    const id = r[fields[0]];
    check(!seen.has(id),loc + 'duplicate ' + fields[0] + ' ' + id);
    seen.add(id);
    if (name === 'sales') {
      check(!r.booked_on || r.booked_on >= r.enquired_on,loc + 'booking precedes enquiry');
      check(!r.retail_on || (r.booked_on && r.retail_on >= r.booked_on),loc + 'retail needs an earlier or same-day booking');
    } else if (name === 'jobs') {
      check(!r.closed_on || r.closed_on >= r.opened_on,loc + 'closure precedes opening');
      check(r.closed_on || !(r.labour+r.parts+r.other),loc + 'unclosed job must have zero billed revenue');
    } else if (name === 'crm') {
      check(['outbound','incoming','walk-in','online'].includes(r.source),loc + 'unknown source');
      check(['yes','no'].includes(r.connected),loc + 'connected must be yes or no');
      check(!r.booked_on || r.booked_on >= r.called_on,loc + 'booking precedes contact');
    } else {
      check(/^-?\d{1,4}$/.test(r.quantity) && +r.quantity !== 0,loc + 'quantity must be a nonzero integer, maximum 9999 in magnitude');
      r.quantity = Number(r.quantity);
    }
    return r;
  });
}

export function loadData(files) {
  const db = {};
  for (const name of keys) {
    check(typeof files[name] === 'string','Missing ' + name + '.csv');
    db[name] = readFile(name, files[name]);
  }
  const jobs = new Map(db.jobs.map(r => [r.job_id,r]));
  const claimed = new Set();
  for (const r of db.crm) {
    if (!r.job_id) continue;
    const job = jobs.get(r.job_id);
    const msg = 'CRM ' + r.call_id + ' — ';
    check(job && job.branch === r.branch,msg + 'job missing or branch mismatch');
    check(!claimed.has(r.job_id),msg + 'job already linked to another contact');
    check(job.opened_on >= (r.booked_on || r.called_on),msg + 'arrival precedes booking or contact');
    r.arrived_on = job.opened_on;
    claimed.add(r.job_id);
  }
  // Bound the sum of absolute values so any filtered subtotal remains exact.
  let exposure = 0;
  for (const r of db.parts) exposure += Math.abs(r.quantity)*(r.unit_price+r.unit_cost);
  for (const r of db.jobs) exposure += r.labour+r.parts+r.other;
  check(Number.isSafeInteger(exposure) && exposure < 1e15,'Batch value too large for reliable paise totals. Split into smaller batches.');
  const outlets = new Set();
  let first = '', last = '';
  for (const table of Object.values(db)) for (const row of table) {
    outlets.add(row.branch);
    for (const [k,v] of Object.entries(row)) if (v && k.endsWith('_on')) {
      if (!first || v < first) first = v;
      if (v > last) last = v;
    }
  }
  check(first,'The four files contain no records');
  db.branches = [...outlets].sort();
  // Avoid scanning every record again for each branch on the overview.
  db.byBranch = new Map(db.branches.map(b=>[b,{sales:[],jobs:[],crm:[],parts:[]}]));
  for (const name of keys) for (const row of db[name]) db.byBranch.get(row.branch)[name].push(row);
  db.first = first;
  db.last = last;
  return db;
}

export function calculate(db, cutoff, branch='') {
  check(validDate(cutoff),'Choose a valid report date');
  check(!branch || db.byBranch.has(branch),'Unknown branch');
  const start = cutoff.slice(0,8)+'01';
  const within = s => !!s && s >= start && s <= cutoff;
  const {sales,jobs,crm:calls,parts:ledger} = branch ? db.byBranch.get(branch) : db;
  const lines = ledger.filter(r => within(r.sold_on));
  const leads = sales.filter(r => within(r.enquired_on));
  const booked = sales.filter(r => within(r.booked_on));
  const retail = sales.filter(r => within(r.retail_on));
  const closed = jobs.filter(r => within(r.closed_on));
  const opened = jobs.filter(r => within(r.opened_on));
  const pending = jobs.filter(r => r.opened_on <= cutoff && (!r.closed_on || r.closed_on > cutoff))
    .map(r => ({id:r.job_id,branch:r.branch,advisor:r.advisor,opened:r.opened_on,
      age:day(cutoff)-day(r.opened_on),reason:r.reason || 'Unspecified'}))
    .sort((a,b) => b.age-a.age || a.id.localeCompare(b.id));
  const age = [0,0,0,0];
  for (const p of pending) age[p.age < 2 ? 0 : p.age < 4 ? 1 : p.age < 8 ? 2 : 3]++;
  const ages = ['0–1 days','2–3 days','4–7 days','8+ days'];
  function grouped(rows,key,init) {
    const index = new Map();
    for (const r of rows) if (!index.has(r[key])) index.set(r[key],init(r[key]));
    return index;
  }
  const exec = grouped([...leads,...booked,...retail],'executive',
    name => ({name,enquiries:0,bookings:0,retail:0,converted:0}));
  for (const r of leads) {
    const e = exec.get(r.executive);
    e.enquiries++;
    if (within(r.booked_on)) e.converted++;
  }
  for (const r of booked) exec.get(r.executive).bookings++;
  for (const r of retail) exec.get(r.executive).retail++;
  const people = [...exec.values()].map(e => ({...e,conversion:ratio(e.converted,e.enquiries)}))
    .sort((a,b)=>b.retail-a.retail);
  const staff = grouped(calls.filter(r => within(r.called_on) || within(r.booked_on) || within(r.arrived_on)), 'agent',
    name => ({name,outbound:0,connected:0,bookings:0,arrivals:0,other:0}));
  const outbound = r => r.source === 'outbound';
  const reached = r => outbound(r) && r.connected === 'yes';
  // Count events on their own dates. A single arrival is credited at most once.
  for (const r of calls) {
    const a = staff.get(r.agent);
    if (within(r.called_on) && outbound(r)) { a.outbound++; if (reached(r)) a.connected++; }
    if (within(r.booked_on) && reached(r)) a.bookings++;
    if (within(r.arrived_on)) {
      if (reached(r) && r.booked_on) a.arrivals++;
      else a.other++;
    }
  }
  const agents = [...staff.values()].map(a => ({...a,rate:ratio(a.connected,a.outbound)}))
    .sort((a,b)=>b.arrivals-a.arrivals);
  const parts = grouped(lines,'part',part => ({part,units:0,sales:0,cost:0}));
  for (const r of lines) {
    const p = parts.get(r.part);
    p.units += r.quantity;
    p.sales += r.quantity*r.unit_price;
    p.cost += r.quantity*r.unit_cost;
  }
  const products = [...parts.values()].map(p => ({...p,profit:p.sales-p.cost,margin:ratio(p.sales-p.cost,p.sales)}))
    .sort((a,b)=>b.profit-a.profit);
  const days = Array.from({length:Number(cutoff.slice(-2))},(_,i)=>({
    date:iso(day(start)+i),enquiries:0,bookings:0,retail:0,opened:0,closed:0,service:0,profit:0
  }));
  const on = s => days[Number(s.slice(-2))-1];
  for (const r of leads) on(r.enquired_on).enquiries++;
  for (const r of booked) on(r.booked_on).bookings++;
  for (const r of retail) on(r.retail_on).retail++;
  for (const r of opened) on(r.opened_on).opened++;
  for (const r of closed) {
    const d = on(r.closed_on);
    d.closed++;
    d.service += r.labour+r.parts+r.other;
  }
  for (const r of lines) on(r.sold_on).profit += (r.unit_price-r.unit_cost)*r.quantity;
  const net = total(products,r=>r.sales), cost = total(products,r=>r.cost);
  const dialled = total(agents,a=>a.outbound), reachedCount = total(agents,a=>a.connected);
  const labour = total(closed,r=>r.labour), spares = total(closed,r=>r.parts), other = total(closed,r=>r.other);
  const summary = {
    branch:branch || 'All branches',start,cutoff,
    enquiries:leads.length,bookings:booked.length,retail:retail.length,
    conversion:ratio(total(people,e=>e.converted),leads.length),
    opened:opened.length,closed:closed.length,pending:pending.length,aged:age[2]+age[3],
    carry:pending.length-opened.length+closed.length,labour,spares,other,service:labour+spares+other,
    outbound:dialled,connected:reachedCount,rate:ratio(reachedCount,dialled),
    crmBookings:total(agents,a=>a.bookings),arrivals:total(agents,a=>a.arrivals),otherArrivals:total(agents,a=>a.other),
    units:total(products,r=>r.units),net,cost,profit:net-cost,margin:ratio(net-cost,net)
  };
  return {summary,days,age,ages,people,pending,agents,products};
}

export function report(db,date,branch='') {
  const result = calculate(db,date,branch);
  result.branches = branch ? [result.summary] : db.branches.map(b=>calculate(db,date,b).summary);
  return result;
}

// Use numbers for money and rates in Excel. Missing denominators stay blank.
export function tables(result) {
  const {summary:s,branches,days,people,pending,agents,products} = result;
  const funds = new Set(['labour','spares','other','service','net','cost','profit','sales']);
  const pct = new Set(['conversion','margin','rate']);
  const one = (rows, fields, amounts=funds) => {
    const names = fields.split(' ');
    const label = name => name.replace(/[A-Z]/g,x=>'_'+x.toLowerCase()) +
      (amounts.has(name) ? '_inr' : pct.has(name) ? '_pct' : '');
    return [names.map(label),...rows.map(row=>names.map(key=>{
      const v=row[key];
      if (v == null) return '';
      if (amounts.has(key)) return v/100;
      if (pct.has(key)) return Number((v*100).toFixed(2));
      return v;
    }))];
  };
  return {
    summary:one([s],Object.keys(s).join(' ')),
    branches:one(branches,Object.keys(s).join(' ')),
    daily:one(days,'date enquiries bookings retail opened closed service profit'),
    sales:one(people,'name enquiries bookings retail converted conversion'),
    workshop:one(pending,'id branch advisor opened age reason'),
    crm:one(agents,'name outbound connected rate bookings arrivals other',new Set()),
    parts:one(products,'part units sales cost profit margin')
  };
}
