import {columns,day,iso,validDate,loadData,report,csv,tables} from './engine.mjs';
import {sampleFiles} from './sample.mjs';

const el = id => document.getElementById(id);
const tabs = {overview:'Overview',sales:'Sales',workshop:'Workshop',crm:'CRM performance',parts:'Parts profitability'};
const demo = sampleFiles();
const moneyINR = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const count = n => n.toLocaleString('en-IN');
const rupees = v => (v<0?'−':'') + '₹' + moneyINR.format(Math.abs(v)/100);
const shortMoney = v => Math.abs(v) >= 10000000 ? (v<0?'−':'')+'₹'+(Math.abs(v)/10000000).toFixed(2)+' L' : rupees(v);
const percent = n => n == null ? '—' : (n*100).toFixed(1)+'%';
const labelDate = v => new Date(v+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const esc = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const svgPath = {
  car:'M4 10l2-5h12l2 5m-16 0h16l2 3v5H2v-5l2-3M6 14h2m8 0h2M5 18v2m14-2v2',
  job:'M8 6H4v15h16V6h-4M8 3h8v5H8zM8 14l3 3 5-6',
  chart:'M3 20h18M6 15V9m6 6V4m6 11v-4',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  trend:'M3 18l6-6 4 3 8-10m-7 0h7v7'
};
const icon = key => '<span class="icon"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+svgPath[key]+'"/></svg></span>';
let db, results, tab='overview', page=0, view, filtered, chart, printMode=false;
const perPage=12;

function configure(data,isSample) {
  db=data;
  el('branch').replaceChildren(new Option('All branches',''),...db.branches.map(x=>new Option(x,x)));
  el('source').textContent=isSample?'Sample data':'Local CSV data';
  el('date').value=db.last;
  el('date').min=db.first;
  el('date').max=db.last;
  draw();
}

function cards(r) {
  const s=r.summary, d=r.days.at(-1);
  const metrics = {
    overview:[
      ['Retail deliveries',count(s.retail),d.retail+' on '+labelDate(d.date),'car'],
      ['Service revenue',shortMoney(s.service),count(s.closed)+' jobs closed','chart'],
      ['Open job cards',count(s.pending),s.aged+' open for 4+ days','clock'],
      ['Parts gross profit',shortMoney(s.profit),s.margin==null?'No positive net sales':percent(s.margin)+' gross margin','trend']
    ],
    sales:[
      ['Enquiries',count(s.enquiries),d.enquiries+' on '+labelDate(d.date),'chart'],
      ['Bookings',count(s.bookings),d.bookings+' on report day','job'],
      ['Retail deliveries',count(s.retail),d.retail+' on report day','car'],
      ['Enquiry conversion',percent(s.conversion),'New leads booked by cutoff','trend']
    ],
    workshop:[
      ['Open job cards',count(s.pending),s.carry+' open at start of month','clock'],
      ['Jobs opened',count(s.opened),d.opened+' on report day','job'],
      ['Jobs closed',count(s.closed),d.closed+' on report day','chart'],
      ['Service revenue',shortMoney(s.service),s.closed?rupees(s.service/s.closed)+' per closure':'No closed jobs','trend']
    ],
    crm:[
      ['Outbound calls',count(s.outbound),'Excludes inbound contacts','chart'],
      ['Connected calls',count(s.connected),s.rate==null?'No outbound calls':percent(s.rate)+' connected','trend'],
      ['Bookings',count(s.crmBookings),'From connected calls','job'],
      ['Credited arrivals',count(s.arrivals),count(s.otherArrivals)+' other linked visits','car']
    ],
    parts:[
      ['Net sales',shortMoney(s.net),count(s.units)+' net units','chart'],
      ['Cost of sales',shortMoney(s.cost),'After returns','job'],
      ['Gross profit',shortMoney(s.profit),rupees(d.profit)+' on report day','trend'],
      ['Gross margin',percent(s.margin),count(r.products.length)+' parts traded','chart']
    ]
  };
  el('metrics').innerHTML=metrics[tab].map(([name,val,note,key])=>
    '<article class="metric"><div class="label"><span class="k-label">'+name+'</span>'+icon(key)+'</div><b>'+esc(val)+'</b><p>'+esc(note)+'</p></article>'
  ).join('');
}

// The y-axis includes zero. Arrow keys and touch expose the values for any day.
function plot() {
  const g=el('trend');
  if (!g || !chart) return;
  const {series,rows}=chart;
  const w=Math.max(235,g.clientWidth), h=g.clientHeight||180;
  const values=rows.flatMap(r=>series.map(([k])=>r[k]));
  const low=Math.min(0,...values), high=Math.max(1,...values);
  const step=Math.max(1,Math.ceil((high-low)/4));
  const left=29, end=w-14, top=13, base=h-25;
  const x=i=>rows.length===1?(left+end)/2:left+i*(end-left)/(rows.length-1);
  const y=n=>base-(n-low)*(base-top)/(4*step);
  const grid=[];
  for(let j=0;j<5;j++) {
    const n=low+j*step;
    grid.push('<path d="M'+left+' '+y(n)+'H'+end+'" stroke="#e0e9e4" stroke-dasharray="4 3"/><text text-anchor="end" x="'+(left-8)+'" y="'+(y(n)+4)+'">'+n+'</text>');
  }
  const ticks=Math.min(rows.length,Math.floor(w/65)+1);
  for(let i=0;i<ticks;i++){
    const k=ticks===1?0:Math.round(i*(rows.length-1)/(ticks-1));
    grid.push('<text text-anchor="middle" x="'+x(k)+'" y="'+(h-5)+'">'+rows[k].date.slice(-2)+'</text>');
  }
  for(const [key,,color] of series) {
    const points=rows.map((r,i)=>x(i)+','+y(r[key])).join(' ');
    grid.push('<polyline fill="none" stroke="'+color+'" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="'+points+'"/>');
  }
  g.setAttribute('viewBox','0 0 '+w+' '+h);
  g.innerHTML=grid.join('')+'<g id="cursor"></g>';
  function mark(i) {
    chart.at=Math.min(rows.length-1,Math.max(0,i));
    const at=chart.at, row=rows[at];
    const description=[labelDate(row.date),...series.map(([key,label])=>label+' '+row[key])].join('  ·  ');
    el('readout').textContent=description;
    g.setAttribute('aria-valuetext',description);
    g.setAttribute('aria-valuenow',at+1);
    g.setAttribute('aria-valuemax',rows.length);
    el('cursor').innerHTML='<path d="M'+x(at)+' '+top+'V'+base+'" stroke="#9bb1a8" stroke-dasharray="3 3"/>'+
      series.map(([key,,color])=>'<circle cx="'+x(at)+'" cy="'+y(row[key])+'" r="4.5" stroke="white" stroke-width="2" fill="'+color+'"/>').join('');
  }
  g.onpointermove=g.onpointerdown=ev=>mark(Math.round((ev.clientX-g.getBoundingClientRect().left-left)*(rows.length-1)/(end-left)));
  g.onkeydown=ev=>{
    const dest={ArrowLeft:chart.at-1,ArrowRight:chart.at+1,Home:0,End:rows.length-1};
    if(Object.hasOwn(dest,ev.key)) {ev.preventDefault();mark(dest[ev.key]);}
  };
  mark(chart.at);
}

function bars(labels,values,colors,format=count) {
  const max=Math.max(1,...values.map(Math.abs));
  return values.map((v,i)=>'<div class="bar"><div class="flex"><span>'+esc(labels[i])+'</span><b>'+esc(format(v))+'</b></div>'+
    '<div class="line"><i style="width:'+100*Math.abs(v)/max+'%;background:'+(v<0?'#bf5321':colors[i%colors.length])+'"></i></div></div>').join('');
}
function panel(title,sub,body) {
  return '<article class="panel"><h2>'+title+'</h2><p>'+esc(sub)+'</p>'+body+'</article>';
}
function insight(message,warn=false) {
  return '<div class="insight'+(warn?' warn':'')+'">'+esc(message)+'</div>';
}
function charts(r) {
  const s=r.summary, sea='#047761', blue='#4275ac', ochre='#d88b33';
  const daily=tab==='workshop' ? [['opened','Opened',blue],['closed','Closed',sea]] :
    [['bookings','Bookings',blue],['retail','Retail',sea]];
  chart=null;
  let markup='';
  if (['overview','workshop','sales'].includes(tab)) {
    chart={series:daily,rows:r.days,at:r.days.length-1};
    markup=panel(tab==='workshop'?'Daily job cards':'Daily sales activity',
      labelDate(s.start)+' – '+labelDate(s.cutoff),
      '<div class="linekey">'+daily.map(([,label,color])=>'<span class="key"><i style="background:'+color+'"></i>'+label+'</span>').join('')+
      '</div><svg id="trend" tabindex="0" role="slider" aria-label="Daily figures" aria-valuemin="1"></svg><div id="readout"></div>');
  }
  if (tab==='overview' || tab==='workshop') {
    markup+=panel('Open job cards by age','At the end of '+labelDate(s.cutoff),
      bars(r.ages,r.age,[sea,'#57ab9d',ochre,'#b55026'])+
      (tab==='overview'?'<button class="textBtn" data-jump="workshop">View workshop queue →</button>':
      insight(r.pending.length?'Oldest open job is '+r.pending[0].age+' days old.':'No jobs remain open.',s.aged>0)));
  } else if (tab==='sales') {
    const a=r.people.slice(0,4);
    markup+=panel('Leading executives','Retail deliveries this month',
      bars(a.map(x=>x.name),a.map(x=>x.retail),[sea])+
      (a.length?'':insight('No sales activity in this period.')));
  } else if (tab==='crm') {
    const a=r.agents.filter(x=>x.arrivals>0).slice(0,5);
    markup=panel('Credited workshop visits','Up to five agents by verified arrivals',
      bars(a.map(x=>x.name),a.map(x=>x.arrivals),[sea])+(a.length?'':insight('No credited arrivals.')))+
      panel('Attribution check','Only linked job openings in this period',
      bars(['Outbound with a booking','Other linked visits'],[s.arrivals,s.otherArrivals],[sea,ochre])+
      insight('Credit requires a connected outbound call, a recorded booking and a unique job card in the same branch.'));
  } else {
    const a=r.products.slice(0,5), losses=r.products.filter(x=>x.profit<0);
    markup=panel('Profit by part','Up to five parts by gross profit',
      bars(a.map(x=>x.part),a.map(x=>x.profit),[sea],rupees)+(a.length?'':insight('No part sales.')))+
      panel('Margin review','Net sales less cost of sales',
      bars(['Net sales','Cost of sales','Gross profit'],[s.net,s.cost,s.profit],[sea,blue,sea],rupees)+
      insight(losses.length?losses.length+' part(s) show a loss. Review '+losses.at(-1).part+' first.':'No loss-making parts in this period.',!!losses.length));
  }
  el('charts').innerHTML=markup;
  plot();
}
const tag=(v,warn=false)=>'<span class="badge'+(warn?' warn':'')+'">'+esc(v)+'</span>';
const plain=x=>esc(x);
const amount=x=>esc(rupees(x));
const rateCell=x=>x===null?'—':tag(percent(x),x<0);
function tableView(r) {
  const configs = {
    overview:['Branch comparison','All figures are month to date except the open queue.',r.branches,
      [['Branch','branch',plain],['Enquiries','enquiries'],['Bookings','bookings'],['Retail','retail'],['Open jobs','pending'],['Service revenue','service',amount],['CRM arrivals','arrivals'],['Parts margin','margin',rateCell]]],
    sales:['Executive results','Conversion uses this month’s enquiries that booked by the selected date.',r.people,
      [['Executive','name',plain],['Enquiries','enquiries'],['Bookings','bookings'],['Retail','retail'],['New leads booked','converted'],['Conversion','conversion',rateCell]]],
    workshop:['Workshop queue','Oldest first, including work carried forward from earlier months.',r.pending,
      [['Job card','id',plain],['Branch','branch',plain],['Advisor','advisor',plain],['Opened','opened',x=>labelDate(x)],['Days open','age',x=>tag(x,x>=4)],['Reason on file','reason',plain]]],
    crm:['Agent performance','Other visits include inbound, online and walk-in contacts. Unlinked jobs are excluded.',r.agents,
      [['Agent','name',plain],['Outbound','outbound'],['Connected','connected'],['Contact rate','rate',rateCell],['Bookings','bookings'],['Credited visits','arrivals'],['Other visits','other']]],
    parts:['Parts ledger','Returns reduce both sales and cost. Gross margin is blank when net sales are zero or negative.',r.products,
      [['Part','part',plain],['Net units','units'],['Net sales','sales',amount],['Cost of sales','cost',amount],['Gross profit','profit',x=>x<0?tag(rupees(x),true):amount(x)],['Margin','margin',rateCell]]]
  };
  view=configs[tab];
  el('tableTitle').textContent=view[0];el('tableInfo').textContent=view[1];
  el('search').value='';
  filterRows();
}
function filterRows() {
  page=0;
  const q=el('search').value.trim().toLowerCase();
  filtered=view[2].filter(r=>!q || view[3].some(([,key])=>String(r[key]??'').toLowerCase().includes(q)));
  renderTable();
}
function renderTable() {
  const cols=view[3], totalRows=filtered.length;
  const start=printMode?0:page*perPage;
  const shown=printMode?filtered:filtered.slice(start,start+perPage);
  const heading='<thead><tr>'+cols.map(([name,,fn])=>'<th scope="col" class="'+(fn===plain?'left':'')+'">'+name+'</th>').join('')+'</tr></thead>';
  const body=shown.map(r=>'<tr>'+cols.map(([,key,fn=count])=>'<td class="'+(fn===plain?'left':'')+'">'+fn(r[key])+'</td>').join('')+'</tr>').join('');
  el('table').innerHTML=totalRows ? '<table>'+heading+'<tbody>'+body+'</tbody></table>' : '<div class="empty">No matching rows for this selection.</div>';
  el('paging').innerHTML='<span>'+(totalRows?(start+1)+'–'+(start+shown.length)+' of '+count(totalRows):'0')+' rows</span>'+
    (totalRows>perPage ? '<div><button data-page="-1" '+(!page?'disabled':'')+'>Previous</button><button data-page="1" '+(start+perPage>=totalRows?'disabled':'')+'>Next</button></div>':'');
}
function draw(){
  const date=el('date').value;
  if(!validDate(date)||date<db.first||date>db.last){
    el('date').value=results?.summary?.cutoff || db.last;
    return;
  }
  results=report(db,date,el('branch').value);
  const s=results.summary;
  el('period').textContent=s.branch+'  /  '+labelDate(s.start)+' – '+labelDate(s.cutoff);
  el('heading').textContent=tabs[tab];
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
  cards(results);charts(results);tableView(results);
}
function modal(title,body){
  el('modalTitle').textContent=title;
  el('content').innerHTML=body;
  el('modal').showModal();
}
function download(name,content){
  const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function importDialog() {
  modal('Import four CSV files',
    '<p>Choose sales.csv, jobs.csv, crm.csv and parts.csv together. Keep the sample column names, use YYYY-MM-DD dates and save as UTF-8 CSV.</p>'+
    '<p>Use anonymous IDs. Files stay in this tab and replace the current view only after all checks pass. Reload to clear them.</p>'+
    '<input aria-label="Choose four CSV files" id="files" type="file" accept=".csv" multiple><p role="alert" id="error"></p>'+
    '<h3>Sample files</h3>'+Object.keys(columns).map(k=>'<div class="download"><span>'+k+'.csv</span><button data-example="'+k+'">Download</button></div>').join('')+
    '<button class="primary" id="reset">Restore sample data</button>');
  el('reset').onclick=()=>{configure(loadData(demo),true);el('modal').close();};
  el('files').onchange=async e=>{
    const files=[...e.target.files], error=el('error');
    try{
      if(files.length!==4||files.some(f=>!Object.keys(columns).some(k=>f.name===k+'.csv'))) throw Error('Select exactly the four named files together.');
      if(files.reduce((a,f)=>a+f.size,0)>20*1024*1024) throw Error('Use a batch under 20 MB or run the local command line report.');
      const sources=await Promise.all(files.map(async f=>[f.name.slice(0,-4),await f.text()]));
      const data=loadData(Object.fromEntries(sources));
      if(!el('modal').open || !error.isConnected) return;
      configure(data,false);
      el('modal').close();
    }catch(err){error.textContent=err.message;e.target.value='';}
  };
}
function exportDialog(){
  const names={summary:'Headline figures',branches:'Branch comparison',daily:'Daily activity',sales:'Sales by executive',workshop:'Open job cards',crm:'CRM by agent',parts:'Parts ledger'};
  modal('Export reports','<p>'+esc(results.summary.branch)+' · '+labelDate(results.summary.cutoff)+'</p>'+
    '<p>CSV files open in Excel. Exports include all rows for this branch and date, regardless of the table search.</p>'+
    Object.entries(names).map(([key,label])=>'<div class="download"><span>'+label+'</span><button data-report="'+key+'">CSV ↓</button></div>').join('')+
    '<button class="primary" id="print">Print current view</button>');
  el('print').onclick=()=>{el('modal').close();window.print();};
}
function explain(){
  modal('How figures are calculated',
    '<h3>Reporting period</h3><p>The first day of the month through the selected date, inclusive. Dates refer to local business days. A dash means no valid denominator.</p>'+
    '<h3>Sales</h3><p>Each event counts on its own date. Conversion follows enquiries opened this month and booked by the cutoff. Bookings from older leads count in bookings only.</p>'+
    '<h3>Workshop</h3><p>Open jobs include carry-in. A job closed on the selected day is already closed. Revenue includes labour, parts and other charges on closed jobs. Age is elapsed calendar days. The recorded reason is the latest available.</p>'+
    '<h3>CRM</h3><p>Each arrival needs one linked job. Outbound credit requires a connected call and a booking before or on the arrival date. Calls, bookings and arrivals use their own dates.</p>'+
    '<h3>Parts</h3><p>Gross profit is signed quantity times unit selling price less signed quantity times unit cost. Returns are negative. Service and parts revenue can overlap and are never added together.</p>');
}
document.addEventListener('click',ev=>{
  const btn=ev.target.closest('button');
  if(!btn)return;
  const d=btn.dataset;
  if(d.tab || d.jump){tab=d.tab||d.jump;draw();if(d.jump)el('tabs').scrollIntoView({block:'start'});}
  else if(d.page){page+=Number(d.page);renderTable();}
  else if(d.example)download(d.example+'.csv',demo[d.example]);
  else if(d.report)download(d.report+'-'+results.summary.cutoff+'.csv',csv(tables(results)[d.report]));
});
el('branch').onchange=el('date').onchange=draw;
el('search').oninput=filterRows;
el('importBtn').onclick=importDialog;
el('exportBtn').onclick=exportDialog;
el('definitions').onclick=explain;
el('close').onclick=()=>el('modal').close();
window.addEventListener('resize',plot);
window.addEventListener('beforeprint',()=>{printMode=true;renderTable();plot();});
window.addEventListener('afterprint',()=>{printMode=false;renderTable();plot();});
configure(loadData(demo),true);
