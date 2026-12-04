

let apps = [];
function esc(value) { return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function historyMarkup(app) {
  if(app.history.length<2)return '';
  return `<section class="detail-section"><h2>Versiones anteriores</h2>${app.history.slice(1).map(v=>`<details class="file-info" style="margin-bottom:12px"><summary>${esc(v.version)} · ${formatSize(v.size)} · ${esc(v.date)}</summary><ul class="changes-list">${v.changes.map(c=>`<li>${esc(c)}</li>`).join('')}</ul><a class="detail-button" href="${v.download}">Descargar ${esc(v.version)}</a></details>`).join('')}</section>`;
}
async function loadCatalog() {
  const status=document.querySelector('#catalog-status'),retry=document.querySelector('#retry-catalog');retry.hidden=true;status.textContent='Cargando aplicaciones…';
  try {
    const response=window.__HERMES_CATALOG__?null:await fetch('catalog.json',{cache:'no-store'});const data=window.__HERMES_CATALOG__||await response.json();if(response&&!response.ok)throw Error(data.error);
    apps=data.apps.map(app=>({...app,dateFull:new Date(app.date+'T12:00:00Z').toLocaleDateString('es',{day:'numeric',month:'long',year:'numeric'}),dateLabel:new Date(app.date+'T12:00:00Z').toLocaleDateString('es',{day:'numeric',month:'short',year:'numeric'})}));
    for(const app of apps)iconMarkup[app.id]=app.icon?`<span class="icon" aria-hidden="true"><img src="${esc(app.icon)}" alt="" style="width:100%;height:100%;object-fit:cover"/></span>`:iconMarkup[app.id]||'<span class="icon" aria-hidden="true" style="background:#315dde;color:white;display:grid;place-items:center;font-size:30px">'+esc(app.title[0])+'</span>';
    document.querySelector('#catalogo .grid').innerHTML=apps.map(app=>`<article class="app-card" data-category="${esc(app.category)}"><div class="card-title">${iconMarkup[app.id]}<div><h3>${esc(app.title)}</h3><span class="category">${esc(app.category)}</span></div></div><p>${esc(app.description)}</p><div class="card-bottom"><span class="card-version"><span>${esc(app.version)} · ${formatSize(app.size)}</span><time datetime="${app.date}">${esc(app.dateLabel)}</time></span><button class="detail-button" data-app="${app.id}">Ver</button></div></article>`).join('');
    cards=Array.from(document.querySelectorAll('.app-card'));
    document.querySelector('#spotlights').innerHTML=apps.slice(0,2).map((app,i)=>`<article class="spotlight ${i===0?'planet':'nexo'}"><div class="spot-copy"><p class="genre">${esc(app.category)}</p><h2>${esc(app.title)}</h2><p class="spot-description">${esc(app.description)}</p><button class="spot-button" data-app="${app.id}">Ver aplicación</button></div>${app.screens[0]?`<div class="spot-phone"><img src="${esc(app.screens[0].src)}" alt=""/></div>`:`<div class="spot-icon">${iconMarkup[app.id]}</div>`}</article>`).join('');
    status.textContent=apps.length?'':'Todavía no hay aplicaciones publicadas.';route();
  } catch(error) {status.textContent='No se pudo cargar el catálogo. Comprueba tu conexión y vuelve a intentar.';retry.hidden=false;}
}
document.querySelector('#retry-catalog').addEventListener('click',loadCatalog);

const iconMarkup = {};
const storeView = document.querySelector('#store-view');
const appView = document.querySelector('#app-view');
const search = document.querySelector('#search');
const filters = Array.from(document.querySelectorAll('[data-category-filter]'));
let cards = [];
const imageViewer = document.querySelector('#image-viewer');
let category = 'Todas';
let activeApp;
let imageIndex = 0;
let viewerTrigger;
let appTrigger;
let galleryObserver;
let selectedTheme = 'light';
try { selectedTheme = localStorage.getItem('hermes-theme') === 'dark' ? 'dark' : 'light'; } catch (error) {}
function applyTheme() {
  document.documentElement.dataset.theme = selectedTheme;
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    button.textContent = selectedTheme === 'dark' ? 'Modo claro' : 'Modo oscuro';
  }
}
function normalize(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function filter() {
  const query = normalize(search.value);
  let count = 0;
  for (const card of cards) {
    const matchesText = normalize(card.textContent).includes(query);
    const matchesCategory = category === 'Todas' || category === card.dataset.category;
    card.hidden = !(matchesText && matchesCategory);
    if (!card.hidden) count++;
  }
  document.querySelector('#empty').hidden = count !== 0;
  document.querySelector('#result').textContent = count + (count === 1 ? ' app' : ' apps');
  document.querySelector('#spotlights').hidden = query.length > 0 || category !== 'Todas';
  document.querySelector('#catalog-title').textContent = category === 'Todas' ? 'Todo el catálogo' : category;
}
function formatSize(bytes) {
  return (bytes / 1000000).toLocaleString('es', {maximumFractionDigits: 2}) + ' MB';
}
function renderApp(raw) {
  const app = {...raw, title: esc(raw.title), category: esc(raw.category), author: esc(raw.author), detail: esc(raw.detail), version: esc(raw.version), android: esc(raw.android), package: esc(raw.package), changes: raw.changes.map(esc), features: raw.features.map(pair=>pair.map(esc)), screens: raw.screens.map(screen=>({...screen,title:esc(screen.title)}))};
  const hasScreens = app.screens.length > 0;
  const metadata = app.version ? `<div><dt>Versión</dt><dd>${app.version}${app.prerelease ? ' · Beta' : ''}</dd></div><div><dt>Tamaño del APK</dt><dd>${formatSize(app.size)}</dd></div>` : '';
  const versionDate = app.date ? `<div><dt>Fecha de la versión</dt><dd><time datetime="${app.date}">${app.dateFull}</time></dd></div>` : '';
  const android = app.android || 'Requisito mínimo pendiente';
  const changeList = app.changes ? `<section class="detail-section"><h2>Cambios en ${app.version}</h2><ul class="changes-list">${app.changes.map(change => `<li>${change}</li>`).join('')}</ul></section>` : '';
  const poster = hasScreens ? `<div class="product-phone"><img src="${app.screens[0].src}" alt="${app.screens[0].title} de ${app.title}"/></div>` : iconMarkup[app.id];
  const gallery = hasScreens ? `<div class="gallery-heading"><div><h2>Pantallas de la aplicación</h2><p>${esc(raw.screenNote || "Capturas de la aplicación.")}</p></div><div class="gallery-controls"><button class="gallery-button" id="gallery-previous">Anterior</button><span class="gallery-count" id="gallery-count">1 de ${app.screens.length}</span><button class="gallery-button" id="gallery-next">Siguiente</button></div></div><div class="screens-gallery" id="screens-gallery" aria-label="Capturas de ${app.title}">${app.screens.map((screen, index) => `<button class="screen-card" data-screen="${index}" aria-label="Ampliar ${screen.title}"><span class="screen-window"><img src="${screen.src}" alt="${screen.title} de ${app.title}" loading="lazy"/></span><span class="screen-caption">${screen.title}</span></button>`).join('')}</div>` : '<h2>Pantallas de la aplicación</h2><p class="detail-empty">Las capturas de esta aplicación se añadirán al preparar su publicación.</p>';
  const fingerprint = app.sha256 ? `<details class="file-info"><summary>Información del archivo</summary><p>Archivo ${app.package} · Código de versión ${app.versionCode}.</p><p>SHA-256 del APK descargable.</p><code>${app.sha256}</code><p>La huella identifica este archivo y permite comprobar que la descarga está completa.</p></details>` : '';
  appView.innerHTML = `<div class="detail-topbar"><button class="back-button" id="back-catalog">Volver al catálogo</button><button class="theme-button" data-theme-toggle>Modo oscuro</button></div><article><header class="product-hero"><div class="product-info"><div class="product-identity">${iconMarkup[app.id]}<div><h1 class="product-title" id="product-title">${app.title}</h1><p class="product-author">${app.author} · ${app.category}</p></div></div><p class="product-description">${app.detail}</p><dl class="product-meta">${metadata}${versionDate}<div><dt>Requiere</dt><dd>${android}</dd></div></dl>${app.download ? `<a class="pending-download" style="cursor:pointer;text-decoration:none" href="${app.download}">Descargar APK · ${formatSize(app.size)}</a>` : '<button class="pending-download" disabled>Publicación pendiente</button>'}<p class="download-note">${app.download ? app.android + '. Al instalar, Android puede pedir permiso a tu navegador.' : 'La descarga se habilitará al publicar el APK en GitHub Releases.'}</p><div class="security-state"><span class="security-symbol" aria-hidden="true"></span><span>Análisis del APK pendiente</span></div></div><div class="product-poster">${poster}</div></header><section class="detail-section">${gallery}</section>${changeList}${historyMarkup(raw)}<section class="detail-section"><h2>Qué puedes hacer</h2><div class="feature-grid">${app.features.map(feature => `<div class="feature-box"><h3>${feature[0]}</h3><p>${feature[1]}</p></div>`).join('')}</div></section><section class="detail-section"><h2>Análisis del APK</h2><p class="security-message">Aquí aparecerán la fecha, los resultados y el enlace al informe de VirusTotal cuando se analice esta versión.</p>${fingerprint}</section></article>`;
  applyTheme();
  document.querySelector('#back-catalog').addEventListener('click', () => { location.hash = '#catalogo'; });
  const track = document.querySelector('#screens-gallery');
  if (track) {
    const previous = document.querySelector('#gallery-previous');
    const next = document.querySelector('#gallery-next');
    function updateGallery() {
      const canScroll = track.scrollWidth > track.clientWidth + 2;
      previous.disabled = !canScroll || track.scrollLeft <= 2;
      next.disabled = !canScroll || track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      const firstCard = track.querySelector('.screen-card');
      const index = Math.min(app.screens.length - 1, Math.round(track.scrollLeft / (firstCard.offsetWidth + 18)));
      document.querySelector('#gallery-count').textContent = canScroll ? (index + 1) + ' de ' + app.screens.length : app.screens.length + ' capturas';
    }
    const scrollGallery = direction => track.scrollBy({left: direction * (track.querySelector('.screen-card').offsetWidth + 18), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    previous.addEventListener('click', () => scrollGallery(-1));
    next.addEventListener('click', () => scrollGallery(1));
    track.addEventListener('scroll', updateGallery, {passive: true});
    galleryObserver = new ResizeObserver(updateGallery);
    galleryObserver.observe(track);
    for (const button of track.querySelectorAll('[data-screen]')) {
      button.addEventListener('click', () => {
        viewerTrigger = button;
        imageIndex = Number(button.dataset.screen);
        updateImage();
        imageViewer.showModal();
      });
    }
    requestAnimationFrame(updateGallery);
  }
}
function updateImage() {
  const screen = activeApp.screens[imageIndex];
  document.querySelector('#viewer-image').src = screen.src;
  document.querySelector('#viewer-image').alt = screen.title + ' de ' + activeApp.title;
  document.querySelector('#viewer-title').textContent = screen.title;
  document.querySelector('#viewer-previous').disabled = imageIndex === 0;
  document.querySelector('#viewer-next').disabled = imageIndex === activeApp.screens.length - 1;
}
function route() {
  galleryObserver?.disconnect();
  galleryObserver = undefined;
  if (imageViewer.open) imageViewer.close();
  const id = location.hash.match(/^#\/app\/([a-z0-9-]+)$/)?.[1];
  activeApp = apps.find(app => app.id === id);
  const isProduct = Boolean(activeApp);
  if(id && !activeApp) document.querySelector('#catalog-status').textContent='Esta aplicación no está disponible. Puedes explorar el catálogo.';
  storeView.hidden = isProduct;
  appView.hidden = !isProduct;
  if (isProduct) {
    renderApp(activeApp);
    document.title = activeApp.title + ' · Hermes Store';
    appView.focus({preventScroll: true});
  } else {
    appView.replaceChildren();
    document.title = 'Hermes Store · Aplicaciones';
    filter();
    appTrigger?.focus({preventScroll: true});
  }
  window.scrollTo({top: 0, behavior: 'instant'});
}
search.addEventListener('input', filter);
for (const button of filters) {
  button.addEventListener('click', () => {
    category = button.dataset.categoryFilter;
    for (const item of filters) item.setAttribute('aria-pressed', String(item.dataset.categoryFilter === category));
    if (activeApp) location.hash = '#catalogo';
    filter();
  });
}
document.addEventListener('click', event => {
  const button=event.target.closest('[data-app]');
  if(button){appTrigger=button;location.hash='#/app/'+button.dataset.app;}
});
document.addEventListener('click', event => {
  if (!event.target.closest('[data-theme-toggle]')) return;
  selectedTheme = selectedTheme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('hermes-theme', selectedTheme); } catch (error) {}
  applyTheme();
});
document.querySelector('#viewer-close').addEventListener('click', () => imageViewer.close());
imageViewer.addEventListener('close', () => { if (viewerTrigger?.isConnected) viewerTrigger.focus(); });
document.querySelector('#viewer-previous').addEventListener('click', () => { if (imageIndex > 0) { imageIndex--; updateImage(); } });
document.querySelector('#viewer-next').addEventListener('click', () => { if (imageIndex < activeApp.screens.length - 1) { imageIndex++; updateImage(); } });

window.addEventListener('hashchange', route);
applyTheme();
loadCatalog();

