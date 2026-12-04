import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {collectCatalog,assetURL,localImage} from '../scripts/catalog.mjs';
import {readAPK} from '../scripts/apk.js';
const bytes=await readFile(process.env.PLANET_APK_PATH||new URL('./fixtures/metadata-only.apk',import.meta.url));
const sha256=createHash('sha256').update(bytes).digest('hex');
const definition=JSON.parse(await readFile(new URL('../catalog/apps/planet.json',import.meta.url),'utf8'));
const repository='roi-example/hermes-store';
function release(extra={}){return {tag_name:'planet-v0.37.27',draft:false,prerelease:false,published_at:'2026-12-03T18:00:00Z',body:'- Mejor reproducción\n- Letras corregidas',assets:[{id:1,name:'Planet.apk',size:bytes.length,updated_at:'2026-12-03T18:00:00Z',digest:'sha256:'+sha256,browser_download_url:'https://github.com/'+repository+'/releases/download/planet-v0.37.27/Planet.apk'}],...extra};}
const collect=(releases,extra={})=>collectCatalog({repository,definitions:[definition],releases,readAsset:async()=>bytes,...extra});
test('catalog derives real APK metadata, date and digest and hides drafts',async()=>{
 const {apps}=await collect([release(),release({tag_name:'planet-v0.37.28',draft:true})]);
 assert.equal(apps.length,1);const app=apps[0];assert.equal(app.version,'0.37.27');assert.equal(app.versionCode,88);assert.equal(app.size,bytes.length);assert.equal(app.sha256,sha256);assert.equal(app.package,'cu.roi.surco');assert.equal(app.android,'Android 8 o posterior');assert.equal(app.date,'2026-12-02');assert.deepEqual(app.changes,['Mejor reproducción','Letras corregidas']);assert.equal(app.history.length,1);assert(!('androidPackage' in app));
});
test('tag, package, digest, incomplete APK and ambiguous assets are rejected',async()=>{
 await assert.rejects(collect([release({tag_name:'planet-v9.0'})]),/no coincide/);
 await assert.rejects(collect([release()],{definitions:[{...definition,androidPackage:'other.package'}]}),/paquete/);
 const wrong=release();wrong.assets[0].digest='sha256:'+'0'.repeat(64);await assert.rejects(collect([wrong]),/huella/);
 await assert.rejects(collect([release()],{readAsset:async()=>bytes.subarray(0,100)}),/incompleta/);
 const two=release();two.assets.push({...two.assets[0],name:'second.apk'});await assert.rejects(collect([two]),/exactamente un APK/);
 await assert.rejects(collect([release(),release()]),/mismo código/);
});
test('public URLs and local assets cannot escape the website or repository',()=>{
 assert.throws(()=>assetURL('https://attacker.example/file.apk',repository));assert.throws(()=>assetURL('javascript:alert(1)',repository));assert.throws(()=>assetURL('https://github.com/other/repo/releases/download/tag/file.apk',repository));assert.throws(()=>localImage('assets/../private.png'));assert.throws(()=>localImage('https://attacker.example/photo.png'));assert.equal(localImage('assets/planet-icon.png'),'assets/planet-icon.png');
});
test('stable release stays current when a newer beta is published; cached files are not downloaded again',async()=>{
 const older=release({tag_name:'planet-v0.37.26'});older.assets[0].id=2;
 const beta=release({tag_name:'planet-v0.37.28',prerelease:true});beta.assets[0].id=3;
 const cache={};
 for(const [r,version,versionCode] of [[older,'0.37.26',87],[beta,'0.37.28',89]]){const f=r.assets[0];cache[[f.id,f.size,f.updated_at,f.digest].join(':')]={...readAPK(bytes),version,versionCode,sha256,size:bytes.length};}
 let downloads=0;const result=await collect([beta,older,release()],{cache,readAsset:async()=>{downloads++;return bytes;}});
 assert.equal(downloads,1);assert.equal(result.apps[0].version,'0.37.27');assert.deepEqual(result.apps[0].history.map(v=>v.version),['0.37.27','0.37.28','0.37.26']);
});
test('preview builds a site with relative paths and no previous hosting dependencies',async()=>{
 const root=path.resolve(new URL('..',import.meta.url).pathname);const folder=await mkdtemp(path.join(tmpdir(),'hermes-preview-test-'));
 try{
  for(const name of ['web','catalog','scripts','hermes.config.json','package.json'])await cp(path.join(root,name),path.join(folder,name),{recursive:true});
  const result=spawnSync(process.execPath,['scripts/build.mjs','--preview'],{cwd:folder,encoding:'utf8'});assert.equal(result.status,0,result.stderr);
  const html=await readFile(path.join(folder,'dist/index.html'),'utf8'),js=await readFile(path.join(folder,'dist/app.js'),'utf8'),offline=await readFile(path.join(folder,'Hermes-Store-Vista-Previa.html'),'utf8');
  assert.match(html,/src="app.js"/);assert.match(js,/catalog.json/);assert(!/chatgpt|\/api\/catalog|signin-with-chatgpt/i.test(html+js));assert.match(offline,/window.__HERMES_CATALOG__/);assert.match(offline,/data:image\/webp;base64/);
  const catalog=JSON.parse(await readFile(path.join(folder,'dist/catalog.json'),'utf8'));assert.equal(catalog.apps[0].download,null);
 }finally{await rm(folder,{recursive:true,force:true});}
});
