import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readAPK} from './apk.js';
import {repositoryPattern,appPattern} from './catalog.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),opts={};for(let i=0;i<args.length;i+=2){if(!args[i]?.startsWith('--')||!args[i+1])throw Error('Usa --repo propietario/repositorio --app identificador --apk ruta --notes ruta');opts[args[i].slice(2)]=args[i+1];}
const repo=opts.repo||JSON.parse(await readFile(path.join(root,'hermes.config.json'),'utf8')).repository;
if(!repositoryPattern.test(repo||'')||!appPattern.test(opts.app||'')||!opts.apk||!opts.notes)throw Error('Faltan el repositorio, la aplicación, el APK o las notas.');
const bytes=await readFile(opts.apk);const apk=readAPK(bytes);const tag=opts.app+'-v'+apk.version;
if(!/^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,79}$/.test(tag))throw Error('La versión no permite crear una etiqueta segura.');
const definition=JSON.parse(await readFile(path.join(root,'catalog/apps/'+opts.app+'.json'),'utf8'));
if(definition.androidPackage&&definition.androidPackage!==apk.package)throw Error('El APK pertenece a otra aplicación.');
const notes=await readFile(opts.notes,'utf8');if(!notes.trim())throw Error('Añade las novedades de esta versión.');
function gh(args,allowFailure=false){const result=spawnSync('gh',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});if(result.error)throw result.error;if(result.status!==0&&!allowFailure)throw Error(result.stderr.trim()||'GitHub rechazó la operación.');return result;}
// Check the authenticated account and destination before creating anything.
gh(['api','user','--jq','.login']);gh(['repo','view',repo,'--json','nameWithOwner']);
const existing=gh(['release','view',tag,'--repo',repo,'--json','isDraft,assets,tagName'],true);
if(existing.status===0){const release=JSON.parse(existing.stdout);if(!release.isDraft)throw Error('La versión ya está publicada. No se sobrescribió ningún archivo.');if(release.assets.length)throw Error('Existe un borrador con archivos. Revísalo en GitHub antes de continuar.');}
const temporary=await mkdtemp(path.join(tmpdir(),'hermes-release-'));
try{
 const notesFile=path.join(temporary,'notas.txt');await writeFile(notesFile,notes);
 const apkFile=path.join(temporary,opts.app+'-'+apk.version.replace(/[^a-zA-Z0-9._-]/g,'-')+'.apk');await writeFile(apkFile,bytes);
 if(existing.status!==0)gh(['release','create',tag,'--repo',repo,'--draft','--title',definition.title+' '+apk.version,'--notes-file',notesFile,'--target','main']);
 if(existing.status===0)gh(['release','edit',tag,'--repo',repo,'--title',definition.title+' '+apk.version,'--notes-file',notesFile]);
 gh(['release','upload',tag,apkFile,'--repo',repo]);
 gh(['release','edit',tag,'--repo',repo,'--draft=false']);
 const result=gh(['release','view',tag,'--repo',repo,'--json','url']);console.log(result.stdout.trim());
}catch(error){console.error('No se terminó la publicación. Revisa el borrador de '+tag+' en GitHub.');throw error;}
finally{await rm(temporary,{recursive:true,force:true});}
