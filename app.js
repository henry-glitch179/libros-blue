/* ============================================================
   LIBROS BLUE — app.js
   Carga datos desde libros.json y construye toda la UI.
   ============================================================ */

const state = {
  libros: [],
  renta: [],
  config: {},
  rentaActivaId: null
};

document.addEventListener('DOMContentLoaded', init);

async function init(){
  try{
    const res = await fetch('libros.json');
    if(!res.ok) throw new Error('respuesta no OK');
    const data = await res.json();
    state.libros = data.catalogo;
    state.renta = data.renta;
    state.config = data.configuracion;
  }catch(err){
    // Si fetch falla (ej. abriendo el archivo localmente con file://),
    // usamos el respaldo embebido cargado por libros.embedded.js
    if(window.LIBROS_BLUE_DATA){
      console.warn('fetch a libros.json falló, usando datos embebidos de respaldo.', err);
      state.libros = window.LIBROS_BLUE_DATA.catalogo;
      state.renta = window.LIBROS_BLUE_DATA.renta;
      state.config = window.LIBROS_BLUE_DATA.configuracion;
    }else{
      console.error('No se pudo cargar libros.json y no hay respaldo embebido.', err);
      return;
    }
  }

  buildHeroLibrary();
  renderCatalogo();
  renderRentaLista();
  renderVisitaPago();
  wireRailDrag();
  wireRailArrows();
  wireModal();
}

/* ---------------------------------------------------------
   1. HERO — archivo generativo en SVG (cajoneras + sellos)
   --------------------------------------------------------- */
function buildHeroLibrary(){
  const shelvesLeft = document.getElementById('shelvesLeft');
  const shelvesRight = document.getElementById('shelvesRight');
  const lamps = document.getElementById('lamps');
  if(!shelvesLeft || !shelvesRight) return;

  const ns = 'http://www.w3.org/2000/svg';
  // Tonos de lomo coherentes con el papel envejecido + acentos de tinta/sello
  const bookColors = ['#1f3a5f','#9c2b2b','#3d6694','#5a5142','#7a6a4a','#3d3528','#1f3a5f','#9c2b2b'];

  // Construye una "pared" de cajoneras de archivo en perspectiva.
  function buildWall(group, originX, depthDir){
    const rows = 6;
    for(let r=0; r<rows; r++){
      const t = r / (rows-1); // 0 = cerca, 1 = lejos
      const y = 900 - t*640;
      const xNear = originX;
      const xFar = 800 + depthDir * (120 + t*40);
      const rowHeight = 70 - t*40;

      // Repisa del cajón
      const shelf = document.createElementNS(ns,'rect');
      const shelfW = Math.abs(xFar - xNear);
      shelf.setAttribute('x', Math.min(xNear,xFar));
      shelf.setAttribute('y', y);
      shelf.setAttribute('width', shelfW);
      shelf.setAttribute('height', Math.max(4, 10 - t*6));
      shelf.setAttribute('fill', '#3d3528');
      shelf.setAttribute('opacity', (0.35 - t*0.18).toFixed(2));
      group.appendChild(shelf);

      // Lomos/fichas sobre la repisa
      const nBooks = Math.max(3, Math.round(10 - t*6));
      const usableW = shelfW * 0.92;
      const startX = Math.min(xNear,xFar) + shelfW*0.04;
      const bw = usableW / nBooks;
      for(let i=0;i<nBooks;i++){
        const bx = startX + i*bw;
        const bh = rowHeight * (0.7 + Math.sin(i*1.7+r)*0.12 + 0.12);
        const by = y - bh;
        const rect = document.createElementNS(ns,'rect');
        rect.setAttribute('x', bx.toFixed(1));
        rect.setAttribute('y', by.toFixed(1));
        rect.setAttribute('width', Math.max(1.5,(bw*0.78)).toFixed(1));
        rect.setAttribute('height', bh.toFixed(1));
        const color = bookColors[(i+r) % bookColors.length];
        rect.setAttribute('fill', color);
        rect.setAttribute('opacity', (0.55 - t*0.32).toFixed(2));
        rect.setAttribute('rx', '0.6');
        group.appendChild(rect);
      }
    }
  }

  buildWall(shelvesLeft, 0, -1);
  buildWall(shelvesRight, 1600, 1);

  // Sellos circulares flotantes (en vez de lámparas), como si flotaran
  // sobre el archivo, marcando el aire con tinta.
  const selloPositions = [
    {x:560, y:140, r:30}, {x:800, y:100, r:36}, {x:1040, y:150, r:26}
  ];
  selloPositions.forEach((p) => {
    const wrap = document.createElementNS(ns,'g');
    wrap.setAttribute('transform', `rotate(-10 ${p.x} ${p.y})`);

    const ring = document.createElementNS(ns,'circle');
    ring.setAttribute('cx', p.x); ring.setAttribute('cy', p.y);
    ring.setAttribute('r', p.r);
    ring.setAttribute('fill', 'none');
    ring.setAttribute('stroke', '#9c2b2b');
    ring.setAttribute('stroke-width', '1.5');
    ring.setAttribute('opacity', '0.22');
    wrap.appendChild(ring);

    const ring2 = document.createElementNS(ns,'circle');
    ring2.setAttribute('cx', p.x); ring2.setAttribute('cy', p.y);
    ring2.setAttribute('r', p.r - 6);
    ring2.setAttribute('fill', 'none');
    ring2.setAttribute('stroke', '#9c2b2b');
    ring2.setAttribute('stroke-width', '1');
    ring2.setAttribute('opacity', '0.15');
    wrap.appendChild(ring2);

    lamps.appendChild(wrap);
  });
}

/* ---------------------------------------------------------
   2. CATÁLOGO — estante deslizable de libros
   --------------------------------------------------------- */
function renderCatalogo(){
  const rail = document.getElementById('shelfRail');
  if(!rail) return;
  rail.innerHTML = '';

  state.libros.forEach((libro, idx) => {
    const card = document.createElement('div');
    card.className = 'book';
    card.tabIndex = 0;
    card.setAttribute('role','button');
    card.setAttribute('aria-label', `Ver historia de ${libro.titulo}`);

    const fichaNum = String(idx + 1).padStart(3, '0');

    card.innerHTML = `
      <div class="book-card" style="border-left:3px solid ${libro.colorLomo};">
        <div>
          <span class="book-genero">${libro.genero}</span>
          <div class="book-ficha-num">Ficha N.º ${fichaNum}</div>
          <div class="book-titulo">${libro.titulo}</div>
          <div class="book-autor">${libro.autor}</div>
        </div>
        <div class="book-sello" style="color:${libro.colorLomo};">Blue<br>${libro.anio}</div>
      </div>
      <div class="book-caption">
        <div class="book-titulo-cap">${libro.titulo}</div>
        <div class="book-autor-cap">${libro.autor} · ${libro.anio}</div>
      </div>
    `;

    const open = () => openModal(libro);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); open(); }
    });

    rail.appendChild(card);
  });
}

function wireRailDrag(){
  const rail = document.getElementById('shelfRail');
  if(!rail) return;
  let isDown = false, startX = 0, scrollLeft = 0, moved = false;

  rail.addEventListener('mousedown', (e) => {
    isDown = true; moved = false;
    rail.classList.add('dragging');
    startX = e.pageX - rail.offsetLeft;
    scrollLeft = rail.scrollLeft;
  });
  window.addEventListener('mouseup', () => {
    isDown = false; rail.classList.remove('dragging');
  });
  window.addEventListener('mousemove', (e) => {
    if(!isDown) return;
    e.preventDefault();
    const x = e.pageX - rail.offsetLeft;
    const walk = x - startX;
    if(Math.abs(walk) > 5) moved = true;
    rail.scrollLeft = scrollLeft - walk;
  });
  // Evita que un drag se interprete como click al soltar sobre un libro
  rail.addEventListener('click', (e) => {
    if(moved){ e.stopPropagation(); e.preventDefault(); }
  }, true);

  // Touch nativo: el navegador ya maneja scroll-x, no se requiere JS extra.
}

function wireRailArrows(){
  const rail = document.getElementById('shelfRail');
  const left = document.getElementById('railLeft');
  const right = document.getElementById('railRight');
  if(!rail || !left || !right) return;
  left.addEventListener('click', () => rail.scrollBy({left:-420, behavior:'smooth'}));
  right.addEventListener('click', () => rail.scrollBy({left:420, behavior:'smooth'}));
}

/* ---------------------------------------------------------
   3. MODAL — historia completa del libro
   --------------------------------------------------------- */
function wireModal(){
  const overlay = document.getElementById('modalOverlay');
  const closeBtn = document.getElementById('modalClose');
  if(!overlay || !closeBtn) return;

  closeBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if(e.target === overlay) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape') closeModal();
  });
}

function openModal(libro){
  const overlay = document.getElementById('modalOverlay');
  document.getElementById('modalSpine').style.background = libro.colorLomo;
  document.getElementById('modalGenero').textContent = libro.genero;
  document.getElementById('modalTitulo').textContent = libro.titulo;
  document.getElementById('modalMeta').textContent = `${libro.autor} · ${libro.anio} · ${libro.paginas} páginas`;
  document.getElementById('modalHistoria').textContent = libro.historia;
  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal(){
  const overlay = document.getElementById('modalOverlay');
  overlay.classList.remove('open');
  document.body.style.overflow = '';
}

/* ---------------------------------------------------------
   4. RENTA — lista + reseña/detalle + enlace a pago (Google Form)
   --------------------------------------------------------- */
function renderRentaLista(){
  const lista = document.getElementById('rentaLista');
  if(!lista) return;
  lista.innerHTML = '';

  state.renta.forEach(item => {
    const row = document.createElement('div');
    row.className = 'renta-item' + (item.disponible ? '' : ' disabled');
    row.tabIndex = item.disponible ? 0 : -1;
    row.dataset.id = item.id;

    row.innerHTML = `
      <div class="renta-item-info">
        <div class="ri-titulo">${item.titulo}</div>
        <div class="ri-autor">${item.autor}</div>
        ${!item.disponible ? '<span class="ri-tag">No disponible</span>' : ''}
      </div>
      <div class="renta-item-precio">
        Q${item.precioRenta}
        <small>${item.diasRenta} días</small>
      </div>
    `;

    if(item.disponible){
      const select = () => selectRenta(item.id);
      row.addEventListener('click', select);
      row.addEventListener('keydown', (e) => {
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); select(); }
      });
    }

    lista.appendChild(row);
  });
}

function selectRenta(id){
  state.rentaActivaId = id;

  // Resalta el item activo
  document.querySelectorAll('.renta-item').forEach(el => {
    el.classList.toggle('active', el.dataset.id === id);
  });

  const item = state.renta.find(r => r.id === id);
  const libro = state.libros.find(l => l.id === item.tituloId);
  const detalle = document.getElementById('rentaDetalle');
  if(!item || !libro || !detalle) return;

  const paypalUrl = buildPaypalUrl(item, libro);

  detalle.innerHTML = `
    <p class="rd-genero">${libro.genero}</p>
    <h3 class="rd-titulo">${libro.titulo}</h3>
    <p class="rd-autor">${libro.autor} · ${libro.anio} · ${libro.paginas} páginas</p>
    <p class="rd-resena">${libro.sinopsisCorta} ${libro.historia.slice(0, 220)}…</p>
    <div class="rd-footer">
      <div class="rd-precio-block">
        <span class="rd-precio">Q${item.precioRenta}</span>
        <small>Renta por ${item.diasRenta} días</small>
      </div>
      <a class="rd-cta rd-cta-paypal" href="${paypalUrl}" target="_blank" rel="noopener noreferrer">
        <span class="paypal-icon" aria-hidden="true">⟡</span> Pagar con PayPal
      </a>
    </div>
  `;
}

/* Construye la URL de PayPal.me con el monto de la renta precargado.
   IMPORTANTE: paypal.me usa el monto en la moneda configurada en la
   cuenta de PayPal del destinatario (no convierte divisas). Verifica
   que tu cuenta esté configurada en la misma moneda que tus precios
   (o ajusta los precios) antes de publicar. */
function buildPaypalUrl(item, libro){
  const usuario = state.config.paypalUsuario;
  if(!usuario) return '#';
  // Formato estándar: paypal.me/usuario/MONTO
  return `https://paypal.me/${usuario}/${item.precioRenta}`;
}

/* ---------------------------------------------------------
   5. VISITA Y PAGO — dirección, horario y marcas de pago (ficticias)
   --------------------------------------------------------- */
function renderVisitaPago(){
  const dir = state.config.direccion;
  const metodos = state.config.metodosPago || [];
  const paypalUsuario = state.config.paypalUsuario;
  const paypalGeneral = paypalUsuario ? `https://paypal.me/${paypalUsuario}` : '#';

  const direccionEl = document.getElementById('visitaDireccion');
  const notaEl = document.getElementById('visitaNota');
  const pagoGrid = document.getElementById('pagoGrid');
  const btnForm = document.getElementById('btnPagoForm');

  if(direccionEl && dir){
    direccionEl.innerHTML = `
      ${dir.calle}<br>
      ${dir.ciudad}<br>
      ${dir.horario}<br>
      ${dir.telefono}
    `;
  }
  if(notaEl && dir){
    notaEl.textContent = dir.nota || '';
  }

  if(pagoGrid){
    pagoGrid.innerHTML = metodos.map(m => `
      <div class="pago-chip">
        <span class="pago-chip-nombre">${m.nombre}</span>
        <span class="pago-chip-desc">${m.descripcion}</span>
      </div>
    `).join('');
  }

  if(btnForm){
    btnForm.setAttribute('href', paypalGeneral);
    btnForm.textContent = 'Pagar con PayPal';
  }
}
