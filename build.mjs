// Inline the local modules to make a single file that works from file:// on a phone or PC.
import {readFile,writeFile} from 'node:fs/promises';
const read = name => readFile(new URL('./src/'+name,import.meta.url),'utf8');
const [html,css,...parts] = await Promise.all(
  ['page.html','styles.css','engine.mjs','sample.mjs','interface.mjs'].map(read));
const bundle = parts.map(s=>s.replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n\n');
if (/<\/script/i.test(bundle) || /^(import|export) /m.test(bundle)) throw Error('Unsupported module syntax');
const license = await readFile(new URL('LICENSE',import.meta.url),'utf8');
const output = html.replace('<html lang="en">','<html lang="en">\n<!--\n'+license+'-->').replace('/* STYLES */',()=>css)
  .replace('/* CODE */',()=>"'use strict';\n"+bundle);
await writeFile(new URL('Dealership-Analytics.html',import.meta.url),output);
