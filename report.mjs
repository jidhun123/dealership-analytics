// Example: node report.mjs --input private --date 2026-12-24 --out reports/dec24
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {parseArgs} from 'node:util';
import {columns,csv,loadData,report,tables} from './src/engine.mjs';
import {sampleFiles} from './src/sample.mjs';

async function run() {
  const {values:v} = parseArgs({options:{
    input:{type:'string'},date:{type:'string'},branch:{type:'string'},
    out:{type:'string'},demo:{type:'boolean'},help:{type:'boolean'}
  }});
  if (v.help) {
    console.log('node report.mjs (--demo | --input DIRECTORY) --out NEW_DIRECTORY [--date YYYY-MM-DD] [--branch NAME]');
    return;
  }
  if (!v.out || Boolean(v.demo)===Boolean(v.input)) throw Error('Choose --demo or --input and specify --out. See --help.');
  const files = v.demo ? sampleFiles() : {};
  if (v.input) for (const k of Object.keys(columns)) files[k] = await readFile(join(v.input,k+'.csv'),'utf8');
  const db = loadData(files);
  const result = report(db,v.date || db.last,v.branch);
  const output = tables(result);
  // A new folder avoids overwriting input data and older snapshots.
  await mkdir(dirname(v.out),{recursive:true});
  await mkdir(v.out);
  for (const [key,rows] of Object.entries(output)) {
    await writeFile(join(v.out,key+'.csv'),csv(rows),{flag:'wx'});
  }
  if (v.demo) {
    await mkdir(join(v.out,'example-input'));
    for (const [k,content] of Object.entries(files)) await writeFile(join(v.out,'example-input',k+'.csv'),content);
  }
  console.log([result.summary.branch,result.summary.cutoff,'7 reports saved in '+v.out].join(' | '));
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
