import {readFile,mkdir,cp,rm,readdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {collectCatalog,repositoryPattern} from './catalog.mjs';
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
  catalog=await collectCatalog({repository,definitions,releases,cache,readAsset:async(file,url)=>{
    // Public download URLs need no token. Never forward a repository token to asset hosts.
    const response=await fetch(url,{signal:AbortSignal.timeout(180000)});
    if(!response.ok)throw Error('No se pudo descargar '+file.name+' ('+response.status+').');
    const reader=response.body.getReader(),chunks=[];let total=0;
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>150000000){await reader.cancel();throw Error('APK demasiado grande.');}chunks.push(value);}
    return Buffer.concat(chunks,total);
  }});
  await mkdir(path.join(root,'.cache'),{recursive:true});await writeFile(path.join(root,'.cache/apk-metadata.json'),JSON.stringify(cache));
}
await writeFile(path.join(target,'catalog.json'),JSON.stringify(catalog));
const site={repository,branch:config.branch||'main',preview,apps:catalog.apps.map(app=>({id:app.id,title:app.title,version:app.version}))};
await writeFile(path.join(target,'site.json'),JSON.stringify(site));
await writeFile(path.join(target,'.nojekyll'),'');
if(preview){
  let html=await readFile(path.join(target,'index.html'),'utf8');
  let script=await readFile(path.join(target,'app.js'),'utf8');
  // One portable preview file, with local assets embedded; it cannot publish or download APKs.
  const images=new Map();
  for(const app of catalog.apps)for(const value of [app.icon,...app.screens.map(s=>s.src)]){
    if(images.has(value))continue;const bytes=await readFile(path.join(target,value));const type=value.endsWith('.png')?'image/png':value.endsWith('.webp')?'image/webp':'image/jpeg';images.set(value,'data:'+type+';base64,'+bytes.toString('base64'));
  }
  const inline=structuredClone(catalog);for(const app of inline.apps){app.icon=images.get(app.icon);for(const screen of app.screens)screen.src=images.get(screen.src);}
  const dataScript='window.__HERMES_CATALOG__='+JSON.stringify(inline).replaceAll('<','\\u003c')+';';
  html=html.replaceAll('href="admin.html"','href="#equipo"');
  html=html.replace('<script src="app.js" defer></script>','<script>'+dataScript+'\n'+script.replaceAll('</script','<\\/script')+'</script>');
  await writeFile(path.join(root,'Hermes-Store-Vista-Previa.html'),html);
}
console.log('Tienda preparada con '+catalog.apps.length+' aplicación(es). '+(preview?'Modo de revisión.':'Catálogo procedente de GitHub Releases.'));
