import {readFile,mkdir,cp,rm,readdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {collectCatalog,repositoryPattern} from './catalog.mjs';
import {scanAPK, securityReportHTML} from './security.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=async name=>JSON.parse(await readFile(path.join(root,name),'utf8'));
const config=await read('hermes.config.json');
const preview=process.argv.includes('--preview');
const repository=process.env.GITHUB_REPOSITORY||config.repository||null;
if(repository&&!repositoryPattern.test(repository))throw Error('Repositorio GitHub no válido.');
if(!repository&&!preview)throw Error('Configura repository o GITHUB_REPOSITORY antes de publicar. Usa --preview para revisar localmente.');
const target=path.join(root,'dist');await rm(target,{recursive:true,force:true});await mkdir(target,{recursive:true});await cp(path.join(root,'web'),target,{recursive:true});
let catalog;
if(preview){catalog=await read('catalog/preview.json');}
else{
  const token=process.env.GITHUB_TOKEN;
  async function githubJSON(endpoint){
    const response=await fetch('https://api.github.com/repos/'+repository+endpoint,{headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(token?{Authorization:'Bearer '+token}:{})},signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw Error('GitHub devolvió '+response.status+' al consultar las versiones.');return response.json();
  }
  const releases=[];
  for(let page=1;page<=20;page++){const batch=await githubJSON('/releases?per_page=100&page='+page);releases.push(...batch);if(batch.length<100)break;if(page===20)throw Error('Hay más de 2000 publicaciones. Ajusta la paginación.');}
  const definitions=await Promise.all((await readdir(path.join(root,'catalog/apps'))).filter(name=>name.endsWith('.json')).map(name=>read('catalog/apps/'+name)));
  let cache={};try{cache=await read('.cache/apk-metadata.json');}catch{}
  catalog=await collectCatalog({repository,definitions,releases,cache,scanAsset:scanAPK,readAsset:async(file,url)=>{
    // Public download URLs need no token. Never forward a repository token to asset hosts.
    const response=await fetch(url,{signal:AbortSignal.timeout(180000)});
    if(!response.ok)throw Error('No se pudo descargar '+file.name+' ('+response.status+').');
    const reader=response.body.getReader(),chunks=[];let total=0;
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>150000000){await reader.cancel();throw Error('APK demasiado grande.');}chunks.push(value);}
    return Buffer.concat(chunks,total);
  }});
  await mkdir(path.join(root,'.cache'),{recursive:true});await writeFile(path.join(root,'.cache/apk-metadata.json'),JSON.stringify(cache));
}
await mkdir(path.join(target,'reports'),{recursive:true});
for(const app of catalog.apps)for(const version of app.history || []){
  const report=version.security;
  if(!report?.reportURL)continue;
  await writeFile(path.join(target,report.reportJSON),JSON.stringify(report,null,2));
  await writeFile(path.join(target,report.reportURL),securityReportHTML(report));
  delete report.log;
}
await writeFile(path.join(target,'catalog.json'),JSON.stringify(catalog));
const site={repository,branch:config.branch||'main',preview,apps:catalog.apps.map(app=>({id:app.id,title:app.title,version:app.version}))};
await writeFile(path.join(target,'site.json'),JSON.stringify(site));
await writeFile(path.join(target,'.nojekyll'),'');
if(preview){
  let html=await readFile(path.join(target,'index.html'),'utf8');
  let script=await readFile(path.join(target,'app.js'),'utf8');
  // Portable review copy. The APK is still withheld until a real scan exists.
  const embedded={};
  for(const app of catalog.apps)for(const value of [app.icon,...app.screens.map(s=>s.src),app.video?.poster,app.video?.src].filter(Boolean)){
    if(embedded[value])continue;
    const bytes=await readFile(path.join(target,value));
    const type=value.endsWith('.png')?'image/png':value.endsWith('.webp')?'image/webp':value.endsWith('.mp4')?'video/mp4':'image/jpeg';
    embedded[value]='data:'+type+';base64,'+bytes.toString('base64');
  }
  const dataScript='window.__HERMES_CATALOG__='+JSON.stringify(catalog).replaceAll('<','\\u003c')+';window.__HERMES_MEDIA__='+JSON.stringify(embedded)+';';
  const css=await readFile(path.join(target,'store.css'),'utf8');
  html=html.replace('<link rel="stylesheet" href="store.css">','<style>'+css+'</style>');
  html=html.replaceAll('href="admin.html"','href="#novedades"');
  html=html.replace('href="assets/planet-icon.png"','href="'+embedded['assets/planet-icon.png']+'"');
  html=html.replace('<script src="app.js" defer></script>','');
  html=html.replace('</body>',()=>'<script>'+dataScript+'\n'+script.replaceAll('</script','<\\/script')+'</script></body>');
  await writeFile(path.join(root,'Hermes-Store-Vista-Previa.html'),html);
}
console.log('Tienda preparada con '+catalog.apps.length+' aplicación(es). '+(preview?'Modo de revisión.':'Catálogo procedente de GitHub Releases.'));
