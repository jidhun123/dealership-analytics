import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parseCSV} from '../src/engine.mjs';

const run = promisify(execFile);
const cli = fileURLToPath(new URL('../report.mjs',import.meta.url));
const reports = ['branches.csv','crm.csv','daily.csv','parts.csv','sales.csv','summary.csv','workshop.csv'];
const invoke = args => run(process.execPath,[cli,...args]);

async function readReports(directory) {
  return Promise.all(reports.map(file=>readFile(join(directory,file),'utf8')));
}

test('CLI exports and re-imports the synthetic example without changing results',async t=>{
  const root=await mkdtemp(join(tmpdir(),'dealership-cli-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const demo=join(root,'demo'), replay=join(root,'replay');
  const options=['--date','2026-12-24','--branch','Hill Road'];
  const {stdout}=await invoke(['--demo','--out',demo,...options]);
  assert.match(stdout,/Hill Road \| 2026-12-24 \| 7 reports saved/);
  assert.deepEqual((await readdir(demo)).sort(),[...reports,'example-input'].sort());
  assert.deepEqual((await readdir(join(demo,'example-input'))).sort(),['crm.csv','jobs.csv','parts.csv','sales.csv']);

  // Verify that CLI arguments actually affect the results, beyond exit status.
  const [header,...rows]=parseCSV(await readFile(join(demo,'summary.csv'),'utf8'));
  assert.equal(rows.length,1);
  const summary=Object.fromEntries(header.map((key,i)=>[key,rows[0][i]]));
  assert.equal(summary.branch,'Hill Road');
  assert.equal(summary.cutoff,'2026-12-24');
  assert.equal(summary.pending,'9');
  assert.equal(summary.aged,'2');
  assert.equal(summary.arrivals,'99');
  assert.equal(summary.other_arrivals,'83');
  assert.equal(summary.profit_inr,'37269');

  await invoke(['--input',join(demo,'example-input'),'--out',replay,...options]);
  assert.deepEqual((await readdir(replay)).sort(),reports);
  assert.deepEqual(await readReports(replay),await readReports(demo));
});

test('CLI rejects invalid options and never overwrites an earlier snapshot',async t=>{
  const root=await mkdtemp(join(tmpdir(),'dealership-cli-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const output=join(root,'earlier'), invalid=join(root,'invalid');
  await invoke(['--demo','--out',output]);
  const before=await readReports(output);

  await assert.rejects(invoke(['--demo','--out',output]),e=>{
    assert.equal(e.code,1);
    assert.match(e.stderr,/EEXIST/);
    return true;
  });
  assert.deepEqual(await readReports(output),before);

  await assert.rejects(invoke(['--demo','--out',invalid,'--branch','Unknown']),e=>{
    assert.equal(e.code,1);
    assert.match(e.stderr,/branch/i);
    return true;
  });
  await assert.rejects(stat(invalid),{code:'ENOENT'});
  await assert.rejects(invoke(['--demo','--input',root,'--out',invalid]),e=>{
    assert.equal(e.code,1);
    assert.match(e.stderr,/Choose --demo or --input/);
    return true;
  });
  await assert.rejects(stat(invalid),{code:'ENOENT'});
});

test('CLI identifies a malformed input file before creating output directories',async t=>{
  const root=await mkdtemp(join(tmpdir(),'dealership-cli-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const demo=join(root,'demo'), input=join(demo,'example-input');
  const parent=join(root,'reports');
  await invoke(['--demo','--out',demo]);
  await writeFile(join(input,'parts.csv'),'unexpected_column\n42\n');
  await assert.rejects(invoke(['--input',input,'--out',join(parent,'snapshot')]),e=>{
    assert.equal(e.code,1);
    assert.match(e.stderr,/parts\.csv needs exactly these columns/);
    assert.equal(e.stdout,'');
    return true;
  });
  await assert.rejects(stat(parent),{code:'ENOENT'});
});
