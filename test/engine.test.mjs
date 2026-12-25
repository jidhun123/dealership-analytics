import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {csv,parseCSV,loadData,validDate,report,columns,tables} from '../src/engine.mjs';
import {sampleFiles} from '../src/sample.mjs';

const input = (overrides={}) => Object.fromEntries(Object.entries(columns).map(
  ([k,headers])=>[k, headers+'\n'+(overrides[k]||'')]));
const run = (data={},date='2026-12-04',branch='') => report(loadData(input(data)),date,branch);
const job = 'J1,North,2026-11-29,2026-12-05,A,Parts,70.25,12.10,0';
const call = 'C1,North,B,2026-11-24,outbound,yes,2026-11-26,J1';

test('CSV quoting, CRLF and a UTF-8 BOM round trip',()=>{
  const data=[['a, b','"quote"','new\nline',''],['0','₹','ആ','á']];
  assert.deepEqual(parseCSV(csv(data)),data);
  assert.throws(()=>parseCSV('a,"open'),/Unclosed/);
  assert.throws(()=>parseCSV('1,"no"oops'),/Malformed/);
});
test('Excel formula-like labels are text, signed numbers remain signed',()=>{
  assert.deepEqual(parseCSV(csv([['=1+2','@X','+1','-1',-1]]))[0],
    ["'=1+2","'@X","'+1","'-1",'-1']);
});
test('leap day and nonexistent dates',()=>{
  assert.ok(validDate('2024-02-29'));
  assert.ok(!validDate('2026-02-29'));
  assert.throws(()=>run({jobs:job.replace('11-29','11-31')}),/YYYY/);
});
test('reject missing files, duplicate rows and invalid order of events',()=>{
  assert.throws(()=>loadData({}),/Missing/);
  assert.throws(()=>run({jobs:job+'\n'+job}),/duplicate/);
  assert.throws(()=>run({sales:'A,North,2026-12-02,E,M,,2026-12-04'}),/retail needs/);
  assert.throws(()=>run({jobs:job.replace('2026-12-05','2025-12-05')}),/closure precedes/);
  assert.throws(()=>run({jobs:job.replace('2026-12-05','')}),/unclosed/);
});
test('count events once and do not split older bookings into the new lead cohort',()=>{
  const r=run({sales:['E1,N,2026-11-26,One,M,2026-12-01,2026-12-03',
    'E2,N,2026-12-02,One,M,2026-12-04,2026-12-05',
    'E3,N,2026-12-02,Two,M,2026-12-05,'].join('\n')});
  assert.equal(r.summary.enquiries,2);
  assert.equal(r.summary.bookings,2);
  assert.equal(r.summary.retail,1);
  assert.equal(r.summary.conversion,.5);
  assert.equal(r.days.at(-1).bookings,1);
});
test('open at cutoff, carried over, billed exactly on closing day',()=>{
  const early=run({jobs:job}),late=run({jobs:job},'2026-12-05');
  assert.deepEqual(early.age,[0,0,1,0]);
  assert.equal(early.summary.carry,1);
  assert.equal(early.summary.service,0);
  assert.equal(late.summary.service,8235);
  assert.equal(late.summary.closed,1);
  assert.equal(late.pending.length,0);
  assert.equal(late.summary.carry,1);
});
test('age bands include both boundaries and omit future openings',()=>{
  const jobs=['2026-12-04','2026-12-03','2026-12-02','2026-12-01','2026-11-30',
    '2026-11-27','2026-11-26','2026-12-05'].map((d,i)=>[i,'N',d,'','A','',0,0,0].join(',')).join('\n');
  const r=run({jobs});
  assert.deepEqual(r.age,[2,2,2,1]);
  assert.equal(r.pending[0].age,8);
  assert.equal(r.summary.aged,3);
});
test('a prior-period booking earns credit on arrival date only',()=>{
  const r=run({jobs:job.replace('11-29','12-02'),crm:call});
  assert.equal(r.summary.arrivals,1);
  assert.equal(r.summary.crmBookings,0);
  assert.equal(r.summary.outbound,0);
  assert.equal(r.summary.rate,null);
});
test('walk-in, incoming, online, failed and unbooked calls never earn credit',()=>{
  for(const v of ['walk-in','incoming','online','outbound,failed','unbooked']) {
    let crm=call.replace('outbound',v);
    if(v==='outbound,failed') crm=call.replace('yes','no');
    if(v==='unbooked') crm=call.replace('2026-11-26','');
    const r=run({jobs:job.replace('11-29','12-01'),crm});
    assert.equal(r.summary.arrivals,0);
    assert.equal(r.summary.otherArrivals,1);
  }
});
test('one job cannot be claimed twice, by the wrong branch or before booking',()=>{
  assert.throws(()=>run({jobs:job,crm:call+'\n'+call.replace('C1','C2')}),/already linked/);
  assert.throws(()=>run({jobs:job,crm:call.replace('North','East')}),/mismatch/);
  assert.throws(()=>run({jobs:job,crm:call.replace('11-26','12-01')}),/arrival precedes/);
});
test('negative quantities reverse net sales and cost, with integer paise',()=>{
  const parts='1,N,2026-12-01,Plug,3,99.90,75.15\n2,N,2026-12-02,Plug,-1,99.90,75.15';
  const r=run({parts});
  assert.equal(r.summary.profit,4950);
  assert.equal(r.summary.net,19980);
  assert.equal(r.summary.units,2);
  assert.equal(tables(r).parts[1][4],49.5);
  assert.equal(run({parts:parts.replace(',-1,',',-3,')}).summary.margin,null);
  assert.throws(()=>run({parts:parts.replace('75.15','-4')}),/nonnegative/);
  assert.throws(()=>run({parts:parts.replace(',3,',',0,')}),/nonzero/);
});
test('unknown branches and dates do not silently return a different snapshot',()=>{
  assert.throws(()=>run({jobs:job},'2026-12-01','East'),/branch/);
  assert.throws(()=>run({jobs:job},'yesterday'),/date/);
});
test('example reconciles across dates, daily rows, branches and ledger totals',()=>{
  const db=loadData(sampleFiles());
  for (const date of ['2026-10-01','2026-10-31','2026-11-04','2026-12-24']) {
    const r=report(db,date), s=r.summary;
    for(const k of ['retail','enquiries','bookings','service','profit','closed','opened']) {
      assert.equal(s[k],r.days.reduce((n,d)=>n+d[k],0));
      assert.equal(s[k],r.branches.reduce((n,b)=>n+b[k],0));
    }
    assert.equal(s.carry+s.opened-s.closed,s.pending);
    assert.equal(s.service,s.labour+s.spares+s.other);
    assert.equal(s.arrivals+s.otherArrivals,s.opened);
    assert.equal(s.profit,s.net-s.cost);
    assert.equal(s.pending,r.age.reduce((a,b)=>a+b));
    assert.deepEqual(report(db,date,'Hill Road').summary,r.branches.find(b=>b.branch==='Hill Road'));
  }
});
test('standalone dashboard contains no scripts or styles loaded from a server',()=>{
  const html=readFileSync(new URL('../Dealership-Analytics.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/<script[^>]+src=|<link.*stylesheet|\bfetch\(|XMLHttpRequest/i);
  assert.match(html,/default-src 'none'/);
});
