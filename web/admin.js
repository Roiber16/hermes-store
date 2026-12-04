const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function updateTag(){const version=$('version').value.trim();$('tag').value=version?$('app').value+'-v'+version:'';}
$('version').addEventListener('input',updateTag);$('app').addEventListener('change',updateTag);
async function copy(id){const value=$(id).value;if(!value){$('status').textContent='Completa primero '+(id==='tag'?'la versión.':'las novedades.');return;}try{await navigator.clipboard.writeText(value);$('status').textContent='Texto copiado.';}catch{$(id).focus();$(id).select();$('status').textContent='Mantén pulsado el texto seleccionado para copiarlo.';}}
$('copy-tag').onclick=()=>copy('tag');$('copy-notes').onclick=()=>copy('notes');
function link(id,url){const a=$(id);a.href=url;a.setAttribute('aria-disabled','false');a.target='_blank';a.rel='noopener noreferrer';}
document.addEventListener('click',event=>{if(event.target.closest('[aria-disabled=true]'))event.preventDefault();});
async function init(){try{
 const response=await fetch('site.json',{cache:'no-store'});if(!response.ok)throw Error();const site=await response.json();
 $('app').innerHTML=site.apps.map(app=>`<option value="${esc(app.id)}">${esc(app.title)}</option>`).join('');
 if(!site.repository||!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]+$/.test(site.repository)){$('connection').textContent='Vista de revisión. Falta conectar el repositorio de GitHub para publicar.';return;}
 const base='https://github.com/'+site.repository;
 $('connection').textContent='Repositorio '+site.repository+'. La publicación se completa en GitHub con tu cuenta.';
 link('new-release',base+'/releases/new');link('all-releases',base+'/releases');link('workflow',base+'/actions/workflows/pages.yml');link('collaborators',base+'/settings/access');
 $('apps').innerHTML=site.apps.map(app=>`<div class="version-card"><h3>${esc(app.title)}</h3><p>Versión actual ${esc(app.version)}</p><p><a target="_blank" rel="noopener noreferrer" href="${base}/edit/${encodeURIComponent(site.branch)}/catalog/apps/${encodeURIComponent(app.id)}.json">Editar ficha</a></p></div>`).join('');
}catch{$('connection').textContent='No se pudo cargar la configuración. Comprueba tu conexión y recarga la página.';}}
init();
