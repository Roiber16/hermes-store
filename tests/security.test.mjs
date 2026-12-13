import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseEngine, classifyScan, scanAPK, acceptScan, securityReportHTML} from '../scripts/security.mjs';
import {collectCatalog} from '../scripts/catalog.mjs';

const now=new Date('2026-12-04T12:00:00Z');
const engine='ClamAV 1.4.3/28888/Fri Dec 4 10:00:00 2026';
const cleanOutput=file=>file+': OK\nScanned files: 5\nInfected files: 0\n';
test('outdated or missing signatures cannot produce a successful report',()=>{
  assert.equal(parseEngine(engine,now).signatureVersion,'28888');
  for(const value of ['ClamAV 1.4.3',engine.replace('Dec 4','Nov 4'),engine.replace('2026','2028')])assert.throws(()=>parseEngine(value,now));
});
test('scanner errors, partial scans, limits, skipped files and detections block approval',()=>{
  const file='/tmp/application.apk';
  assert.equal(classifyScan({code:0,stdout:cleanOutput(file)},file).status,'no_detections');
  for(const result of [{code:0,stdout:cleanOutput(file),stderr:'LibClamAV Warning: Bytecode BC.Legacy.Exploit.Andr-2 exceeded time limit'}, {code:2,stdout:cleanOutput(file)},{code:null,stdout:cleanOutput(file),failed:true},{code:0,stdout:'Scanned files: 0\nInfected files: 0'},{code:0,stdout:cleanOutput(file)+'WARNING: skipped encrypted member'},{code:1,stdout:file+': Heuristics.Limits.Exceeded.MaxScanSize FOUND'}])assert.equal(classifyScan(result,file).status,'error');
  assert.equal(classifyScan({code:1,stdout:file+': Eicar-Test-Signature FOUND'},file).status,'detections');
});
test('an APK is scanned as data and its report is bound to its exact bytes',async()=>{
  const bytes=Buffer.from('test data');
  const calls=[];
  const report=await scanAPK(bytes,{now,run:async(command,args)=>{
    calls.push([command,args]);
    return args[0]==='--version'?{code:0,stdout:engine}:{code:0,stdout:cleanOutput(args.at(-1))};
  }});
  assert.equal(report.status,'no_detections');
  assert.equal(calls.length,2);assert.equal(calls[1][0],'clamscan');
  assert(calls[1][1].includes('--alert-exceeds-max=yes'));
  assert(calls[1][1].includes('--bytecode-timeout=60000'));
  assert(calls[1][1].includes('--max-scantime=240000'));
  assert.equal(report.size,bytes.length);assert.equal(report.scannedAt,now.toISOString());
  assert(!report.log.includes('/tmp/'));
  assert(acceptScan(report,report).reportURL.endsWith(report.sha256+'.html'));
  assert.throws(()=>acceptScan(report,{...report,sha256:'a'.repeat(64)}));
  assert.throws(()=>acceptScan({...report,detections:['unexpected']},report));
  const unavailable=await scanAPK(bytes,{now,run:async()=>({code:null,failed:true})});
  assert.equal(unavailable.status,'error');
});
test('new scans also run when metadata is cached; only reviewed files receive download links',async()=>{
  const bytes=await readFile(new URL('./fixtures/metadata-only.apk',import.meta.url));
  const sha256=createHash('sha256').update(bytes).digest('hex');
  const app=JSON.parse(await readFile(new URL('../catalog/apps/planet.json',import.meta.url),'utf8'));
  const repository='Roiber16/hermes-store';
  const releases=[{tag_name:'planet-v0.37.27',published_at:now.toISOString(),body:'Test',assets:[{id:1,name:'Planet.apk',size:bytes.length,updated_at:now.toISOString(),digest:'sha256:'+sha256,browser_download_url:'https://github.com/'+repository+'/releases/download/planet-v0.37.27/Planet.apk'}]}];
  let scans=0,reads=0;const cache={};
  const base={repository,definitions:[app],releases,cache,readAsset:async()=>{reads++;return bytes;}};
  const report={schemaVersion:1,engine:'ClamAV',engineVersion:'1.4.3',signatureVersion:'28888',signatureDate:now.toISOString(),scannedAt:now.toISOString(),size:bytes.length,sha256,detections:[],status:'no_detections'};
  const approved=await collectCatalog({...base,scanAsset:async()=>{scans++;return report;}});
  assert(approved.apps[0].download);
  const blocked=await collectCatalog({...base,scanAsset:async()=>{scans++;return {...report,status:'detections',detections:['Test']};}});
  assert.equal(blocked.apps[0].download,null);assert.equal(blocked.apps[0].history[0].download,null);
  assert.equal(scans,2);assert.equal(reads,2);
  assert.equal((await collectCatalog(base)).apps[0].download,null);
});
test('public reports escape scanner output and do not claim that files are guaranteed safe',()=>{
  const html=securityReportHTML({status:'detections',reason:'<script>alert(1)</script>',log:'<img src=x onerror=alert(1)>',sha256:'a'.repeat(64),size:1});
  assert(!html.includes('<script>'));assert(!html.includes('<img'));assert(html.includes('&lt;script&gt;'));
  assert(html.includes('No garantiza la ausencia'));
});
