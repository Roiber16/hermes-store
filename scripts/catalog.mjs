import {createHash} from 'node:crypto';
import {readAPK} from './apk.js';
import {acceptScan, pendingScan} from './security.mjs';
export const repositoryPattern=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9_.-]+$/;
export const appPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function assetURL(value,repository){
  const url=new URL(value);const prefix='/'+repository+'/releases/download/';
  if(url.origin!=='https://github.com'||!url.pathname.startsWith(prefix)||url.username||url.password||url.search||url.hash)throw Error('Enlace de descarga ajeno al repositorio.');
  return url.href;
}
export function localImage(value){
  if(typeof value!=='string'||!/^assets\/[A-Za-z0-9._/-]+\.(?:png|jpe?g|webp)$/.test(value)||value.split('/').includes('..'))throw Error('Ruta de imagen no válida.');
  return value;
}
export function validateApp(app){
  if(!appPattern.test(app.id)||typeof app.title!=='string'||!app.title.trim()||app.title.length>80)throw Error('Ficha de aplicación no válida.');
  if(!['Música','Herramientas','Juegos','Educación'].includes(app.category))throw Error('Categoría no válida.');
  if(!Array.isArray(app.features)||!Array.isArray(app.screens)||app.screens.length>8)throw Error('Funciones o capturas no válidas.');
  localImage(app.icon);for(const screen of app.screens){localImage(screen.src);if(typeof screen.title!=='string')throw Error('Captura sin título.');}
  if(app.video){if(!/^assets\/[A-Za-z0-9._/-]+\.mp4$/.test(app.video.src)||app.video.src.split('/').includes('..')||!Number.isSafeInteger(app.video.size)||app.video.size<=0||app.video.size>25000000)throw Error('Vídeo no válido.');localImage(app.video.poster);}
  for(const key of ['author','description','detail'])if(typeof app[key]!=='string'||!app[key].trim())throw Error('Falta '+key+' en '+app.id);
  return app;
}
export function releaseChanges(body){
  return String(body||'').split(/\r?\n/).map(line=>line.trim()).filter(line=>line&&!/^#{1,6}\s/.test(line)).map(line=>line.replace(/^[-*+]\s+|^\d+[.)]\s+/,'')) .slice(0,30).map(line=>line.slice(0,600));
}
export async function collectCatalog({repository,definitions,releases,readAsset,scanAsset,cache={}}){
  if(!repositoryPattern.test(repository))throw Error('Falta un repositorio GitHub válido.');
  const apps=[];
  for(const definition of definitions){
    const app=validateApp(definition),versions=[],codes=new Set();
    for(const release of releases){
      if(release.draft||!release.published_at||!String(release.tag_name).startsWith(app.id+'-v'))continue;
      const files=(release.assets||[]).filter(file=>file.name?.toLowerCase().endsWith('.apk'));
      if(files.length!==1)throw Error('La versión '+release.tag_name+' necesita exactamente un APK.');
      const file=files[0],download=assetURL(file.browser_download_url,repository);
      if(!Number.isSafeInteger(file.size)||file.size<22||file.size>150000000)throw Error('Tamaño de APK no permitido en '+release.tag_name);
      const cacheKey=[file.id,file.size,file.updated_at,file.digest||''].join(':');
      let verified=cache[cacheKey];
      let bytes;
      if(!verified || scanAsset) {
        bytes=await readAsset(file,download);
        if(bytes.length!==file.size)throw Error('La descarga del APK está incompleta.');
      }
      if(!verified){
        const sha256=createHash('sha256').update(bytes).digest('hex');
        if(file.digest&&file.digest!=='sha256:'+sha256)throw Error('La huella del APK no coincide con GitHub.');
        verified={...readAPK(bytes),sha256,size:bytes.length};cache[cacheKey]=verified;
      }
      if(release.tag_name!==app.id+'-v'+verified.version)throw Error('La etiqueta '+release.tag_name+' no coincide con la versión interna '+verified.version);
      if(app.androidPackage&&verified.package!==app.androidPackage)throw Error('El paquete del APK no corresponde a '+app.title);
      if(codes.has(verified.versionCode))throw Error('Hay dos publicaciones con el mismo código de versión en '+app.id);codes.add(verified.versionCode);
      // Scan results are never cached as permanent proof of safety. Recheck each build.
      if(bytes && createHash('sha256').update(bytes).digest('hex')!==verified.sha256)throw Error('El APK ha cambiado desde la comprobación de sus metadatos.');
      const security=scanAsset ? acceptScan(await scanAsset(bytes),verified) : {...pendingScan};
      const date=app.versionDates?.[verified.version]||String(release.published_at).slice(0,10);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error('Fecha de versión no válida.');
      versions.push({...verified,date,security,changes:releaseChanges(release.body),download:security.status==='no_detections'?download:null,releaseURL:new URL('https://github.com/'+repository+'/releases/tag/'+encodeURIComponent(release.tag_name)).href,prerelease:!!release.prerelease});
    }
    versions.sort((a,b)=>b.versionCode-a.versionCode);
    if(!versions.length)continue;
    const latest=versions.find(version=>!version.prerelease)||versions[0];
    const history=[latest,...versions.filter(v=>v!==latest)];
    const {androidPackage,versionDates,...publicInfo}=app;
    apps.push({...publicInfo,...latest,history});
  }
  return {apps};
}
