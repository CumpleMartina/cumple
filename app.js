/* ============================================================================
   📷 CÁMARA DESECHABLE — Frontend (app.js)
   Sin frameworks. Pensado para GitHub Pages (HTTPS) + Google Apps Script.
   ============================================================================ */
'use strict';

/* ============================== CONFIGURACIÓN ============================== */

// URL de tu app web de Apps Script (la que termina en /exec).
// Si la dejas vacía, la app funciona en MODO DEMO: todo anda, pero las fotos
// no se suben a ningún lado (el contador se guarda solo en este navegador).
const URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbx1QngByeJYpY_9a948yMgwxzvOK4mXUq1VkH1GMlyw0JCwYZWDjoEa7qPK8KziNPh6GA/exec';

const MAX_FOTOS = 28;              // Fotos por persona. Debe coincidir con MAX_FOTOS de Code.gs
const MOSTRAR_FOTOS = false;       // false = experiencia desechable: no se ven las fotos
const GUARDAR_ORIGINAL = false;    // true = sube además la foto sin filtro (Nombre_01_original.jpg)

/* Portada */
const PORTADA_SALUDO = '¡Bienvenidos a nuestro cumpleaños!';
const PORTADA_NOMBRES = 'Martina y Fernanda';
// Fotos de la portada (rutas relativas a index.html). Se van turnando según la hora:
// con 5 minutos, a las 10:15 sale una, a las 10:20 la siguiente, a las 10:25 la otra…
// Todos los que entren en el mismo bloque de 5 minutos ven la misma foto.
// Una foto vertical puede llevar "encuadre" (CSS object-position) para elegir qué parte se ve.
const FOTOS_PORTADA = [
  'portada/foto-1.jpg',
  'portada/foto-2.jpg',
  'portada/foto-3.jpg',
  { src: 'portada/foto-4.jpg', encuadre: 'center 33%' },   // vertical: se ve el "24" y las caras
];
const MINUTOS_POR_FOTO = 5;

/* Foto y filtro análogo */
const LADO_MAX = 1600;             // px del lado largo de la foto guardada
const CALIDAD_JPEG = 0.85;
const PROPORCION = 3 / 2;          // 3/2 = negativo de 35 mm · null = la proporción que entregue la cámara
const PROB_LIGHT_LEAK = 0.3;       // ~30 % de las fotos con "velado" de luz
const INTENSIDAD_GRANO = 1;        // 0 = sin grano · 1 = normal · 2 = mucho
const FUERZA_VINETA = 0.42;        // 0 = sin viñeta · 0.6 = muy marcada
const ESTILO_FECHA = '7seg';       // '7seg' = dígitos LCD monoespaciados · 'mono' = texto Space Mono · '' = sin fecha
const COLOR_FECHA = '#ff8a1f';
const ESPEJAR_SELFIES = true;      // true = la selfie se guarda igual a como se ve en pantalla

/* Filtros: cada invitado elige el suyo en la cámara (botón "Filtro", abajo a la izquierda)
   y su celular lo recuerda. Para no ofrecer uno, bórralo de esta lista. */
const FILTROS = {
  desechable: { nombre: 'Desechable',  corto: 'Desechable', detalle: 'Grano, viñeta, fecha naranja y luz de rollo' },
  a6:         { nombre: 'A6 · Analog', corto: 'A6',         detalle: 'Cálido y suave, negros lavados, sin grano' },
  dorado:     { nombre: 'Dorado',      corto: 'Dorado',     detalle: 'Cálido de atardecer: piel luminosa y tonos miel' },
  instantanea:{ nombre: 'Instantánea', corto: 'Instantánea', detalle: 'Colores lavados, luces crema y sombras verdosas' },
  byn:        { nombre: 'Blanco y negro', corto: 'B/N',     detalle: 'Contraste y grano fino, de película clásica' },
  normal:     { nombre: 'Sin filtro',  corto: 'Sin filtro', detalle: 'La foto tal cual, como la cámara del celular' },
};
const FILTRO_INICIAL = 'desechable'; // con el que parte cada invitado
const OFRECER_FILTROS = true;        // false = no aparece el botón y todos usan FILTRO_INICIAL

/* Experiencia */
const TIEMPO_AVANCE_MS = 900;      // "avance del rollo": espera mínima entre una foto y otra
const SONIDO = true;               // obturador sintetizado con Web Audio
const VIBRAR = true;               // vibración corta (solo Android)
const PANTALLA_COMPLETA = true;    // intenta pantalla completa en Android al cargar el rollo
const OFRECER_ZOOM = true;         // botones 0.6 · 1 · 2 · 3 (solo los que el celular deje usar)
const OFRECER_FLASH = true;        // botón de flash: Auto / Sí / No
const UMBRAL_FLASH_AUTO = 60;      // en "Auto" el flash salta si la imagen está más oscura que esto (0-255)

/* Subida */
const MAX_REINTENTOS = 3;          // reintentos seguidos por foto antes de pausar la cola
const PAUSA_TRAS_FALLAR_MS = 20000;// después de agotar los reintentos, vuelve a probar cada 20 s
const TIMEOUT_SUBIDA_MS = 60000;
const TIMEOUT_CONSULTA_MS = 20000;

/* =========================================================================== */


const MODO_DEMO = !/^https:\/\//i.test(URL_SCRIPT.trim());

const $ = (id) => document.getElementById(id);
const el = {
  inicio: $('pantalla-inicio'),
  camara: $('pantalla-camara'),
  fin: $('pantalla-fin'),
  form: $('form-inicio'),
  nombre: $('input-nombre'),
  campoCodigo: $('campo-codigo'),
  codigo: $('input-codigo'),
  cargar: $('btn-cargar'),
  msgInicio: $('msg-inicio'),
  resumenRollo: $('resumen-rollo'),
  avisoDemo: $('aviso-demo'),
  instalar: $('instalar'),
  btnInstalar: $('btn-instalar'),
  instalarAyuda: $('instalar-ayuda'),
  portada: $('portada'),
  portadaImgs: [$('portada-img-a'), $('portada-img-b')],
  portadaFecha: $('portada-fecha'),
  saludo: $('portada-saludo'),
  nombres: $('portada-nombres'),
  visor: $('visor'),
  grano: $('grano'),
  flash: $('flash'),
  chipNombre: $('chip-nombre'),
  btnPortada: $('btn-portada'),
  btnPortadaAviso: $('btn-portada-aviso'),
  btnPortadaFin: $('btn-portada-fin'),
  estadoSubida: $('estado-subida'),
  estadoTexto: $('estado-texto'),
  contador: $('contador'),
  rueda: $('rueda'),
  quedan: $('quedan'),
  disparo: $('btn-disparo'),
  girar: $('btn-girar'),
  lentes: $('lentes'),
  midiendoLentes: $('midiendo-lentes'),
  btnFlash: $('btn-flash'),
  btnFlashTexto: $('btn-flash-texto'),
  luzPantalla: $('luz-pantalla'),
  btnFiltro: $('btn-filtro'),
  btnFiltroNombre: $('btn-filtro-nombre'),
  menuFiltros: $('menu-filtros'),
  opcionesFiltro: $('opciones-filtro'),
  miniatura: $('miniatura'),
  avisoCamara: $('aviso-camara'),
  avisoCamaraTexto: $('aviso-camara-texto'),
  reintentarCamara: $('btn-reintentar-camara'),
  finTexto: $('fin-texto'),
  finEstado: $('fin-estado'),
  galeria: $('galeria'),
  otro: $('btn-otro'),
  toast: $('toast'),
};

const estado = {
  pantalla: 'inicio',
  nombre: '',
  codigo: '',
  max: MAX_FOTOS,
  tomadas: 0,
  restantes: MAX_FOTOS,
  requiereCodigo: false,
  cargandoRollo: false,
  bloqueado: false,        // true mientras "avanza el rollo" después de un disparo
  modoCamara: 'environment',
  filtro: FILTRO_INICIAL,
  lenteId: null,           // deviceId del lente elegido (null = el que dé el celular por defecto)
  principalId: null,       // deviceId de la cámara trasera "normal" (1×)
  zoomCaps: null,          // { min, max } de zoom de la cámara trasera normal, si el celular lo permite
  lente: '1',              // etiqueta del lente/zoom elegido
  midiendo: false,         // true mientras se reconocen los lentes (solo la primera vez)
  medidoEnSesion: false,   // ya se intentó reconocer los lentes en esta visita
  principalCorregido: false, // ya se cambió del lente que abrió el navegador a la principal
  flash: 'auto',           // 'auto' | 'si' | 'no'
  torch: false,            // la cámara abierta tiene linterna controlable
  stream: null,
  tokenCamara: 0,
  camaraLista: false,
  espejo: false,
  wakeLock: null,
};

// Cola de subida (en memoria)
const cola = [];                    // { id, nombre, codigo, blob, original, intentos }
let procesando = 0;                 // fotos capturadas que todavía se están procesando
let cadenaProceso = Promise.resolve();
let subiendo = false;
let timerReintento = null;
let estadoRed = 'ok';               // 'ok' | 'subiendo' | 'reintentando' | 'offline' | 'error' | 'codigo'
let subidasOk = 0;
let timerOcultarEstado = null;
const fotosSesion = [];             // object URLs (solo si MOSTRAR_FOTOS)


/* ============================== INICIO ============================== */

function init() {
  pintarMax();

  el.saludo.textContent = PORTADA_SALUDO;
  el.nombres.textContent = PORTADA_NOMBRES;
  el.portada.setAttribute('aria-label', 'Foto de ' + PORTADA_NOMBRES);
  document.title = 'Cumpleaños ' + PORTADA_NOMBRES + ' · Cámara desechable';
  iniciarPortada();
  if (MODO_DEMO) el.avisoDemo.hidden = false;
  if (!window.isSecureContext) {
    mostrarMsgInicio('Ojo: abre esta página con https:// o la cámara no va a funcionar.');
  }

  const nombreGuardado = leerLS('camara:nombre');
  if (nombreGuardado) el.nombre.value = nombreGuardado;
  const codigoGuardado = leerLS('camara:codigo');
  if (codigoGuardado) el.codigo.value = codigoGuardado;
  pintarResumenRollo();
  prepararInstalar();
  prepararFiltros();

  // Si se recargó estando en la cámara, partimos limpios en la portada.
  if (history.state && history.state.camara) history.replaceState(null, '');

  prepararGranoVivo();
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 40px "Space Mono"').catch(() => {});
  }

  el.form.addEventListener('submit', alCargarRollo);
  el.disparo.addEventListener('click', disparar);
  el.girar.addEventListener('click', girarCamara);
  const flashGuardado = leerLS('camara:flash');
  if (['auto', 'si', 'no'].includes(flashGuardado)) estado.flash = flashGuardado;
  el.btnFlash.addEventListener('click', cambiarFlash);
  el.reintentarCamara.addEventListener('click', iniciarCamara);
  el.nombre.addEventListener('input', pintarResumenRollo);
  el.btnPortada.addEventListener('click', volverAPortada);
  el.btnPortadaAviso.addEventListener('click', volverAPortada);
  el.btnPortadaFin.addEventListener('click', volverAPortada);
  el.otro.addEventListener('click', cambiarPersona);
  // Botón/gesto "atrás" del celular dentro de la cámara → vuelve a la portada (no se sale de la página).
  window.addEventListener('popstate', () => { if (estado.pantalla !== 'inicio') irAPortada(); });
  el.estadoSubida.addEventListener('click', reintentarAhora);
  el.miniatura.addEventListener('click', () => {
    if (fotosSesion.length) window.open(fotosSesion[fotosSesion.length - 1], '_blank');
  });

  window.addEventListener('online', () => { if (estadoRed === 'offline') estadoRed = 'ok'; procesarCola(); });
  window.addEventListener('offline', () => { estadoRed = 'offline'; pintarEstadoSubida(); });
  window.addEventListener('beforeunload', avisarAntesDeSalir);
  document.addEventListener('visibilitychange', alCambiarVisibilidad);

  // Bloquear zoom accidental y scroll en la cámara (iOS ignora user-scalable=no).
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('gesturechange', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => {
    if (estado.pantalla === 'camara' && e.target.closest && !e.target.closest('.aviso-camara')) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', (e) => {
    if (estado.pantalla === 'camara') e.preventDefault();
  }, { passive: false });

  cargarConfig();
}

/* ---- Portada: una foto distinta cada MINUTOS_POR_FOTO, alineada al reloj ---- */

let fotoPortadaIdx = -1;
let imgPortadaActiva = 0;
let timerPortada = null;

function iniciarPortada() {
  if (!FOTOS_PORTADA.length) { el.portada.hidden = true; return; }
  mostrarFotoPortada();
}

function srcPortada(foto) {
  return typeof foto === 'string' ? foto : foto.src;
}

/**
 * Bloques de 5 minutos contados desde 1970: como los husos horarios se corren en
 * múltiplos de 15/30 min, los bloques calzan con la hora local (10:15, 10:20, …).
 */
function indiceFotoPortada() {
  const periodo = MINUTOS_POR_FOTO * 60000;
  return Math.floor(Date.now() / periodo) % FOTOS_PORTADA.length;
}

function mostrarFotoPortada() {
  clearTimeout(timerPortada);
  if (!FOTOS_PORTADA.length) return;

  // La fecha de la copia es siempre la de hoy (se refresca en cada cambio de foto).
  el.portadaFecha.textContent = textoFecha(new Date());

  const idx = indiceFotoPortada();
  if (idx !== fotoPortadaIdx) {
    fotoPortadaIdx = idx;
    const actual = el.portadaImgs[imgPortadaActiva];
    const siguiente = el.portadaImgs[1 - imgPortadaActiva];
    const foto = FOTOS_PORTADA[idx];
    const url = srcPortada(foto);
    const cambiar = () => {
      siguiente.onload = null;
      siguiente.style.objectPosition = (typeof foto === 'object' && foto.encuadre) || '';
      siguiente.classList.add('visible');   // fundido entre la foto anterior y la nueva
      actual.classList.remove('visible');
      imgPortadaActiva = 1 - imgPortadaActiva;
    };
    if (siguiente.getAttribute('src') === url && siguiente.complete) {
      cambiar();
    } else {
      siguiente.onload = cambiar;
      siguiente.src = url;
    }
    // Precargamos la que viene para que el cambio sea instantáneo.
    new Image().src = srcPortada(FOTOS_PORTADA[(idx + 1) % FOTOS_PORTADA.length]);
  }

  // Programar el próximo cambio justo en el siguiente bloque (ej: 10:20:00).
  const periodo = MINUTOS_POR_FOTO * 60000;
  timerPortada = setTimeout(mostrarFotoPortada, periodo - (Date.now() % periodo) + 300);
}

/* ---- "Agregar a la pantalla de inicio": un ícono en el celular para volver sin buscar el link ---- */

let eventoInstalar = null;

function prepararInstalar() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; });
  window.addEventListener('appinstalled', () => { el.instalar.hidden = true; eventoInstalar = null; });

  const yaInstalada = window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const celular = window.matchMedia('(pointer: coarse)').matches;
  if (yaInstalada || !celular) return;

  el.instalar.hidden = false;
  el.btnInstalar.addEventListener('click', instalarApp);
}

async function instalarApp() {
  if (eventoInstalar) {            // Chrome Android: muestra su propio cuadro "Instalar"
    const e = eventoInstalar;
    eventoInstalar = null;
    try {
      e.prompt();
      const r = await e.userChoice;
      if (r && r.outcome === 'accepted') el.instalar.hidden = true;
      return;
    } catch (err) { /* seguimos con las instrucciones */ }
  }
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const enApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|Snapchat/i.test(ua);
  let texto;
  if (enApp) {
    texto = 'Primero abre esta página en Safari o Chrome (menú ⋯ → «Abrir en el navegador») y desde ahí agrégala.';
  } else if (ios) {
    texto = 'En Safari toca Compartir (el cuadrado con la flecha ↑) y elige «Agregar a inicio». ' +
      'Te queda un ícono como el de una app.';
  } else {
    texto = 'Toca el menú ⋮ de Chrome (arriba a la derecha) y elige «Agregar a la pantalla principal» ' +
      'o «Instalar app». Te queda un ícono como el de una app.';
  }
  el.instalarAyuda.textContent = texto;
  el.instalarAyuda.hidden = false;
}

/** Pregunta al backend si hay código de evento y cuál es el máximo. */
async function cargarConfig() {
  try {
    const r = await llamarApi({ accion: 'config' }, TIMEOUT_CONSULTA_MS);
    if (r && r.ok) {
      if (r.maxFotos) { estado.max = r.maxFotos; pintarMax(); }
      if (r.requiereCodigo) mostrarCampoCodigo();
    }
  } catch (e) {
    /* sin drama: si falla, lo sabremos al cargar el rollo */
  }
}

async function alCargarRollo(ev) {
  ev.preventDefault();
  if (estado.cargandoRollo) return;

  const nombre = normalizarNombre(el.nombre.value);
  const codigo = el.codigo.value.trim();

  if (!nombre) {
    mostrarMsgInicio('Escribe tu nombre para cargar el rollo.');
    el.nombre.focus();
    return;
  }
  if (estado.requiereCodigo && !codigo) {
    mostrarMsgInicio('Falta el código del evento.');
    el.codigo.focus();
    return;
  }

  // Esto tiene que pasar dentro del toque del usuario (iOS / Android lo exigen).
  desbloquearAudio();
  pedirPantallaCompleta();
  el.nombre.blur();
  el.codigo.blur();

  estado.cargandoRollo = true;
  el.cargar.disabled = true;
  el.cargar.textContent = 'Cargando rollo…';
  mostrarMsgInicio('');

  try {
    let r;
    let sinConexion = false;
    try {
      r = await llamarApi({ accion: 'contar', nombre, codigo }, TIMEOUT_CONSULTA_MS);
    } catch (err) {
      // Sin señal: si este celular ya conocía el rollo, seguimos con lo último guardado.
      const cache = leerCacheRollo(nombre);
      if (cache === null) throw err;
      sinConexion = true;
      r = { ok: true, nombre, total: cache, max: estado.max };
    }

    if (!r.ok) {
      if (r.codigoError === 'CODIGO' || r.requiereCodigo) mostrarCampoCodigo();
      salirPantallaCompleta();
      mostrarMsgInicio(r.error || 'No pudimos cargar tu rollo.');
      return;
    }

    estado.nombre = r.nombre || nombre;
    estado.codigo = codigo;
    estado.max = r.max || estado.max;
    estado.tomadas = Math.min(estado.max, r.total || 0);
    estado.restantes = Math.max(0, estado.max - estado.tomadas);

    // Si quedaron fotos de esta persona en la cola (volvió al inicio y regresó), las descontamos.
    if (!sinConexion) {
      const enCola = pendientesDe(estado.nombre);
      if (enCola) {
        estado.restantes = Math.max(0, estado.restantes - enCola);
        estado.tomadas = estado.max - estado.restantes;
      }
    }

    guardarLS('camara:nombre', estado.nombre);
    guardarLS('camara:codigo', codigo);
    guardarCacheRollo();
    pintarMax();

    if (estado.restantes <= 0) {
      terminarRollo(true);
      return;
    }
    entrarACamara(r.total > 0, sinConexion);
  } catch (err) {
    salirPantallaCompleta();
    mostrarMsgInicio('Pucha, no pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.');
  } finally {
    estado.cargandoRollo = false;
    el.cargar.disabled = false;
    pintarResumenRollo();
  }
}

function entrarACamara(volviendo, sinConexion) {
  construirRueda();
  el.chipNombre.textContent = estado.nombre;
  actualizarContador(false);
  mostrarPantalla('camara');
  ocultarAvisoCamara();
  iniciarCamara();
  setTimeout(() => prepararTablasDe(estado.filtro), 400); // tablas listas antes de la primera foto

  const primer = estado.nombre.split(' ')[0];
  if (sinConexion) {
    toast('Sin señal: usamos tu último contador guardado. Las fotos se suben cuando vuelva internet.', 5000);
  } else if (volviendo) {
    toast(`Hola de nuevo, ${primer} 👋 Te quedan ${estado.restantes} fotos.`);
  } else {
    toast(`¡Rollo cargado! Tienes ${estado.restantes} fotos. Que no se te vayan todas al tiro 😉`, 3800);
  }
}

/**
 * Volver a la portada desde la cámara o desde el final. El rollo queda guardado
 * (el nombre sigue escrito) y las fotos pendientes se siguen subiendo mientras
 * la página esté abierta. Desde la portada se vuelve a la cámara con un toque.
 */
function volverAPortada() {
  const habiaEntrada = !!(history.state && history.state.camara);
  irAPortada();
  // Sacamos del historial la entrada que agregamos al abrir la cámara
  // (el popstate que provoca no hace nada porque ya estamos en la portada).
  if (habiaEntrada) history.back();
}

function irAPortada() {
  cerrarMenuFiltros();
  detenerCamara();
  liberarWakeLock();
  salirPantallaCompleta();
  ocultarAvisoCamara();
  el.toast.classList.remove('visible');
  if (estado.nombre) el.nombre.value = estado.nombre;   // el nombre ya ordenado ("Hernán Núñez")
  mostrarMsgInicio('');
  mostrarPantalla('inicio');
  pintarEstadoSubida();
  pintarResumenRollo();
  mostrarFotoPortada();
  window.scrollTo(0, 0);
}

/** "¿Otra persona?": vuelve a la portada con el nombre en blanco (el rollo anterior queda guardado). */
function cambiarPersona() {
  volverAPortada();
  el.nombre.value = '';
  pintarResumenRollo();
}

/**
 * En la portada, si el nombre escrito es el del rollo de este celular, muestra
 * cuántas fotos quedan y el botón dice "Seguir sacando fotos".
 */
function pintarResumenRollo() {
  const nombre = normalizarNombre(el.nombre.value);
  const esMiRollo = !!nombre && nombre === leerLS('camara:nombre');
  const tomadas = esMiRollo ? leerCacheRollo(nombre) : null;

  let texto = '';
  let seguir = false;
  if (tomadas !== null) {
    const quedan = Math.max(0, estado.max - tomadas);
    texto = quedan > 0
      ? `🎞️ Te ${quedan === 1 ? 'queda 1 foto' : `quedan ${quedan} fotos`} en tu rollo.`
      : `🎞️ Ya usaste tus ${estado.max} fotos.`;
    const pendientes = pendientesDe(nombre);
    if (pendientes > 0) texto += ` Subiendo ${pendientes === 1 ? '1 foto' : `${pendientes} fotos`}…`;
    seguir = tomadas > 0 && quedan > 0;
  }

  el.resumenRollo.textContent = texto;
  el.resumenRollo.hidden = !texto;
  if (!estado.cargandoRollo) el.cargar.textContent = seguir ? 'Seguir sacando fotos 📷' : 'Cargar rollo';
}

function terminarRollo(yaEstabaLleno, motivo) {
  cerrarMenuFiltros();
  detenerCamara();
  liberarWakeLock();
  salirPantallaCompleta();

  const primer = estado.nombre.split(' ')[0];
  el.finTexto.textContent = motivo || (yaEstabaLleno
    ? `${primer}, ya usaste tus ${estado.max} fotos. Ahora toca esperar el revelado: las verás cuando se comparta el álbum.`
    : `¡Bacán, ${primer}! Sacaste tus ${estado.max} fotos. Ahora toca esperar el revelado: las verás cuando se comparta el álbum.`);

  if (MOSTRAR_FOTOS && fotosSesion.length) {
    el.galeria.innerHTML = '';
    fotosSesion.forEach((url) => {
      const img = document.createElement('img');
      img.src = url;
      img.alt = 'Foto del rollo';
      img.loading = 'lazy';
      el.galeria.appendChild(img);
    });
    el.galeria.hidden = false;
  } else {
    el.galeria.hidden = true;
  }

  mostrarPantalla('fin');
  pintarEstadoSubida();
}


/* ============================== CÁMARA ============================== */

async function iniciarCamara() {
  ocultarAvisoCamara();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    mostrarAvisoCamara(window.isSecureContext
      ? 'Este navegador no permite usar la cámara. Abre el link en Safari (iPhone) o Chrome (Android) actualizados.'
      : 'La cámara solo funciona si la página se abre con https://. Revisa el link.');
    return;
  }

  detenerCamara();
  const token = estado.tokenCamara;

  try {
    // Cámara trasera sin lente elegido: abrimos la principal (1×) que ya conocemos de antes.
    // Sin esto, algunos celulares (Samsung) abren el gran angular como si fuera la normal.
    const principalGuardada = estado.modoCamara === 'environment' ? leerLS('camara:principal') : null;
    const idPedido = estado.lenteId || principalGuardada || null;
    let stream;
    try {
      stream = await abrirStream(idPedido);
    } catch (err) {
      // Si el lente elegido (o la principal guardada) no abre, volvemos a la cámara por defecto.
      if (!idPedido || (err && err.name === 'NotAllowedError')) throw err;
      if (!estado.lenteId) guardarLS('camara:principal', '');
      estado.lenteId = null;
      estado.lente = '1';
      stream = await abrirStream(null);
    }

    // Si mientras tanto se cambió de pantalla o de cámara, descartamos este stream.
    if (token !== estado.tokenCamara || estado.pantalla !== 'camara') {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    estado.stream = stream;
    const pista = stream.getVideoTracks()[0];
    if (pista) {
      pista.addEventListener('ended', () => {
        if (token === estado.tokenCamara && estado.pantalla === 'camara' && !document.hidden) {
          estado.camaraLista = false;
          actualizarBotonDisparo();
          mostrarAvisoCamara('La cámara se detuvo (¿la abrió otra app?). Toca «Reintentar».');
        }
      });
    }

    el.visor.setAttribute('playsinline', '');
    el.visor.muted = true;
    el.visor.srcObject = stream;
    try { await el.visor.play(); } catch (e) { /* autoplay con muted debería andar igual */ }
    await esperarVideoListo();
    if (token !== estado.tokenCamara) return;

    const numCamaras = await contarCamaras();
    const ajustes = pista && pista.getSettings ? pista.getSettings() : {};
    estado.espejo = ajustes.facingMode
      ? ajustes.facingMode === 'user'
      : (estado.modoCamara === 'user' || numCamaras < 2);
    el.visor.classList.toggle('espejo', estado.espejo);
    el.girar.classList.toggle('oculto', numCamaras < 2);

    estado.camaraLista = el.visor.videoWidth > 0;
    actualizarBotonDisparo();
    pedirWakeLock();

    // Zoom y flash: Chrome entrega esas capacidades un poco después de abrir la cámara,
    // así que se arman aparte, sin hacer esperar al obturador.
    prepararLentesYFlash(pista, token).catch(() => {});
  } catch (err) {
    if (token !== estado.tokenCamara) return;
    mostrarAvisoCamara(mensajeErrorCamara(err));
  }
}

/* ---- Selector de filtro ---- */

function prepararFiltros() {
  const disponibles = Object.keys(FILTROS);
  const guardado = leerLS('camara:filtro');
  let inicial = FILTRO_INICIAL;
  if (OFRECER_FILTROS && guardado && FILTROS[guardado]) inicial = guardado;
  if (!FILTROS[inicial]) inicial = disponibles[0] || 'normal';
  aplicarFiltroElegido(inicial);

  if (!OFRECER_FILTROS || disponibles.length < 2) return;

  // Una opción por filtro, con una muestra: la foto de portada con la vista previa de ese filtro.
  const muestra = FOTOS_PORTADA.length ? srcPortada(FOTOS_PORTADA[0]) : '';
  disponibles.forEach((clave) => {
    const f = FILTROS[clave];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opcion-filtro';
    b.dataset.filtro = clave;
    b.setAttribute('role', 'menuitemradio');
    const img = document.createElement('span');
    img.className = 'opcion-muestra';
    img.dataset.filtro = clave;
    if (muestra) img.style.backgroundImage = `url("${muestra}")`;
    const textos = document.createElement('span');
    textos.className = 'opcion-textos';
    const nombre = document.createElement('b');
    nombre.textContent = f.nombre;
    const detalle = document.createElement('small');
    detalle.textContent = f.detalle || '';
    textos.append(nombre, detalle);
    b.append(img, textos);
    b.addEventListener('click', () => elegirFiltro(clave));
    el.opcionesFiltro.appendChild(b);
  });
  marcarOpcionFiltro();

  el.btnFiltro.hidden = false;
  el.btnFiltro.addEventListener('click', (e) => {
    e.stopPropagation();
    if (el.menuFiltros.hidden) abrirMenuFiltros(); else cerrarMenuFiltros();
  });
  // Tocar fuera del menú lo cierra.
  el.camara.addEventListener('pointerdown', (e) => {
    if (el.menuFiltros.hidden) return;
    if (!el.menuFiltros.contains(e.target) && !el.btnFiltro.contains(e.target)) cerrarMenuFiltros();
  });
}

function aplicarFiltroElegido(clave) {
  estado.filtro = clave;
  document.body.dataset.filtro = clave;        // la vista previa en vivo cambia por CSS
  el.btnFiltroNombre.textContent = FILTROS[clave] ? FILTROS[clave].corto : clave;
}

function elegirFiltro(clave) {
  if (!FILTROS[clave]) return;
  const cambio = clave !== estado.filtro;
  aplicarFiltroElegido(clave);
  guardarLS('camara:filtro', clave);
  marcarOpcionFiltro();
  cerrarMenuFiltros();
  if (cambio) {
    toast(`Filtro: ${FILTROS[clave].nombre}`, 1800);
    setTimeout(() => prepararTablasDe(clave), 300);
  }
}

function marcarOpcionFiltro() {
  el.opcionesFiltro.querySelectorAll('.opcion-filtro').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.filtro === estado.filtro));
  });
}

function abrirMenuFiltros() {
  el.toast.classList.remove('visible');   // que el aviso no tape el menú
  el.menuFiltros.hidden = false;
  el.btnFiltro.setAttribute('aria-expanded', 'true');
}

function cerrarMenuFiltros() {
  if (el.menuFiltros.hidden) return;
  el.menuFiltros.hidden = true;
  el.btnFiltro.setAttribute('aria-expanded', 'false');
}

function detenerCamara() {
  estado.tokenCamara++;
  estado.camaraLista = false;
  el.luzPantalla.classList.remove('encendida');
  if (estado.stream) {
    estado.stream.getTracks().forEach((t) => t.stop());
    estado.stream = null;
  }
  el.visor.srcObject = null;
  actualizarBotonDisparo();
}

function girarCamara() {
  if (estado.midiendo) return;
  estado.modoCamara = estado.modoCamara === 'environment' ? 'user' : 'environment';
  estado.lenteId = null;     // al volver a la trasera parte en 1×
  estado.lente = '1';
  iniciarCamara();
}

/** Abre la cámara: un lente específico (deviceId) o la trasera/frontal por defecto. */
async function abrirStream(deviceId) {
  const base = deviceId
    ? { deviceId: { exact: deviceId } }
    : { facingMode: { ideal: estado.modoCamara } };
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: Object.assign({ width: { ideal: 1920 }, height: { ideal: 1440 } }, base),
    });
  } catch (err) {
    // Algunas cámaras no aceptan la resolución pedida: probamos sin exigencias.
    if (err && (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError')) {
      return navigator.mediaDevices.getUserMedia({ audio: false, video: base });
    }
    throw err;
  }
}


/* ============================== LENTES Y ZOOM ============================== */
/*
 * Cada celular tiene lentes distintos y el navegador casi nunca dice cuál es cuál:
 *  - iPhone (Safari): las cámaras tienen nombre («Cámara trasera», «… ultra gran angular»,
 *    «… teleobjetivo»).
 *  - Android (Chrome): se llaman «camera2 0», «camera2 2»… Por convención de Android la 0 es
 *    la principal (1×); las otras pueden ser gran angular, tele, macro…
 * 1) La app abre siempre la principal como 1× (algunos Samsung abren el gran angular si no).
 * 2) La primera vez, mide cuánto "ve" cada lente extra: saca un cuadro con la principal y otro
 *    con ese lente y busca con qué zoom calzan (0.6 = ve más que la principal; 3 = ve menos).
 *    El resultado queda guardado en el celular, así que se mide una sola vez.
 * 3) Arma los botones con esos números (p. ej. 0.6 · 1× · 2 · 3), como la cámara del celular.
 *    El 2 (y el 3, si no hay tele) es zoom de la principal, si el navegador lo permite.
 */

const ES_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function leerCapacidades(pista) {
  return (pista && pista.getCapabilities) ? safe(() => pista.getCapabilities() || {}, {}) : {};
}

/**
 * Chrome en Android entrega el zoom y la linterna (torch) unos instantes después de abrir
 * la cámara: si se preguntan de inmediato, no aparecen. Pedir las capacidades de foto
 * (ImageCapture) las "despierta", y además reintentamos unas veces.
 */
async function obtenerCapacidades(pista, token) {
  let caps = leerCapacidades(pista);
  if (caps.zoom || caps.torch) return caps;
  if (typeof ImageCapture !== 'undefined') {
    try {
      await Promise.race([new ImageCapture(pista).getPhotoCapabilities(), esperar(2000)]);
    } catch (e) { /* no todos los navegadores lo tienen */ }
  }
  for (const ms of [0, 300, 600, 1000]) {
    if (ms) await esperar(ms);
    if (token !== estado.tokenCamara) return caps;
    caps = leerCapacidades(pista);
    if (caps.zoom || caps.torch) break;
  }
  return caps;
}

async function prepararLentesYFlash(pista, token) {
  const ajustes = (pista && pista.getSettings) ? pista.getSettings() : {};
  const trasera = estado.modoCamara === 'environment';
  // Selfie: el flash es la pantalla (siempre disponible) y no hay lentes.
  // Trasera: el botón de flash espera a saber si hay linterna.
  estado.torch = false;
  if (trasera) el.btnFlash.hidden = true; else pintarFlash();
  if (!trasera) pintarLentes([]);

  let traseras = [];
  let principal = null;
  if (trasera) {
    try { traseras = await listarTraseras(); } catch (e) { /* sin lista: solo zoom */ }
    if (token !== estado.tokenCamara) return;
    principal = elegirPrincipal(traseras);

    if (principal && !estado.lenteId) {
      guardarLS('camara:principal', principal.deviceId);
      // El navegador abrió otro lente (p. ej. el gran angular) como si fuera el normal: corregimos.
      if (ajustes.deviceId && ajustes.deviceId !== principal.deviceId && !estado.principalCorregido) {
        estado.principalCorregido = true;
        iniciarCamara();
        return;
      }
    }
    if (!estado.lenteId) estado.principalId = principal ? principal.deviceId : (ajustes.deviceId || null);

    // Primera vez: medir los lentes extra (queda guardado en el celular).
    if (OFRECER_ZOOM && !estado.lenteId && estado.lente === '1' && !estado.medidoEnSesion && principal) {
      const porMedir = lentesPorMedir(traseras, principal, leerLentesMedidos());
      if (porMedir.length) {
        estado.medidoEnSesion = true;
        const sigue = await medirLentes(porMedir, token);
        if (sigue) iniciarCamara();      // volvemos a la principal, ya con los botones correctos
        return;
      }
    }
  }

  const caps = await obtenerCapacidades(pista, token);
  if (token !== estado.tokenCamara) return;

  // Flash: linterna en la trasera (si este lente la tiene) o pantalla blanca en la selfie.
  estado.torch = trasera && !!caps.torch;
  pintarFlash();

  if (!OFRECER_ZOOM || !trasera) { pintarLentes([]); return; }

  if (!estado.lenteId) {
    estado.zoomCaps = (caps.zoom && caps.zoom.max > caps.zoom.min) ? { min: caps.zoom.min, max: caps.zoom.max } : null;
  }
  pintarLentes(armarOpcionesLente(traseras, estado.principalId, estado.zoomCaps, leerLentesMedidos()));

  // Si estaba elegido 2× o 3× (y se reabrió la cámara), lo volvemos a aplicar.
  const elegida = opcionesLente.find((o) => o.etiqueta === estado.lente);
  if (elegida && elegida.zoom != null && elegida.zoom !== 1) await aplicarZoom(elegida.zoom);
}

/* ---- Qué cámara es cuál ---- */

async function listarTraseras() {
  const camaras = (await navigator.mediaDevices.enumerateDevices())
    .filter((d) => d.kind === 'videoinput' && d.label);
  // Las cámaras "virtuales" del iPhone (doble/triple) cambian solas de lente: no las usamos.
  return camaras.filter((d) => /back|rear|trasera|posterior|environment/i.test(d.label) &&
    !/dual|triple|doble/i.test(d.label));
}

function numeroCamara(label) {
  const m = /camera2?\s*(\d+)/i.exec(label || '');
  return m ? parseInt(m[1], 10) : null;
}

/** La cámara trasera principal (1×): en Android la de número más bajo; en iPhone la que no es ultra/tele. */
function elegirPrincipal(traseras) {
  if (!traseras.length) return null;
  const normales = traseras.filter((d) => !/ultra|tele|macro|depth|profundidad/i.test(d.label));
  const lista = normales.length ? normales : traseras;
  const numeradas = lista.filter((d) => numeroCamara(d.label) != null);
  if (numeradas.length) {
    return numeradas.slice().sort((a, b) => numeroCamara(a.label) - numeroCamara(b.label))[0];
  }
  return lista[0];
}

function esUltraPorNombre(d) { return /ultra/i.test(d.label); }
function esTelePorNombre(d) { return /tele/i.test(d.label); }

function leerLentesMedidos() {
  try { return JSON.parse(leerLS('camara:lentes') || '{}') || {}; } catch (e) { return {}; }
}

function guardarLentesMedidos(medidos) {
  guardarLS('camara:lentes', JSON.stringify(medidos));
}

/** Lentes extra que todavía no sabemos cuánto ven (máximo 2 intentos por lente). */
function lentesPorMedir(traseras, principal, medidos) {
  return traseras.filter((d) => {
    if (d.deviceId === principal.deviceId) return false;
    if (ES_IOS && esUltraPorNombre(d)) return false;          // el iPhone ya dice que es el 0.5
    const m = medidos[d.deviceId];
    return !m || (m.r == null && (m.intentos || 0) < 2);
  });
}

/** "Cuánto zoom es" cada lente extra respecto de la principal (null = no se sabe / no sirve). */
function zoomDeLente(d, medidos) {
  if (ES_IOS && esUltraPorNombre(d)) return 0.5;
  const m = medidos[d.deviceId];
  return m && typeof m.r === 'number' ? m.r : null;
}

function etiquetaZoom(r) {
  if (r < 1) return String(Math.max(0.3, Math.round(r * 10) / 10));   // 0.5, 0.6…
  if (r < 4) return String(Math.round(r * 2) / 2);                    // 2, 2.5, 3…
  return String(Math.round(r));                                       // 5, 10…
}

function armarOpcionesLente(traseras, principalId, z, medidos) {
  if (!principalId) return [];
  const extras = traseras.filter((d) => d.deviceId !== principalId)
    .map((d) => ({ d, r: zoomDeLente(d, medidos) }));
  const opciones = [];

  // Gran angular: el lente que más ve (o el zoom bajo 1× de la principal, si el navegador lo deja).
  const anchos = extras.filter((x) => x.r != null && x.r < 0.92).sort((a, b) => a.r - b.r);
  if (anchos.length) {
    opciones.push({ etiqueta: etiquetaZoom(anchos[0].r), valor: anchos[0].r, deviceId: anchos[0].d.deviceId, zoom: null });
  } else if (z && z.min < 0.95) {
    opciones.push({ etiqueta: etiquetaZoom(z.min), valor: z.min, deviceId: principalId, zoom: z.min });
  }

  opciones.push({ etiqueta: '1', valor: 1, deviceId: principalId, zoom: z ? 1 : null });

  // Teleobjetivos medidos (uno por número).
  const teles = [];
  extras.filter((x) => x.r != null && x.r >= 1.6).sort((a, b) => a.r - b.r).forEach((x) => {
    const etiqueta = etiquetaZoom(x.r);
    if (!teles.some((t) => t.etiqueta === etiqueta)) teles.push({ etiqueta, valor: x.r, deviceId: x.d.deviceId, zoom: null });
  });

  // Zoom de la principal: 2 (si no hay un tele de ~2) y 3 (si no hay ningún tele).
  if (z && z.max >= 2 && !teles.some((t) => Math.abs(t.valor - 2) < 0.3)) {
    opciones.push({ etiqueta: '2', valor: 2, deviceId: principalId, zoom: 2 });
  }
  opciones.push(...teles);
  if (!teles.length && z && z.max >= 3) {
    opciones.push({ etiqueta: '3', valor: 3, deviceId: principalId, zoom: 3 });
  }
  // iPhone con tele que no se pudo medir y sin zoom: lo ofrecemos con su nombre.
  const teleSinMedir = extras.find((x) => x.r == null && esTelePorNombre(x.d));
  if (!teles.length && teleSinMedir && !(z && z.max >= 2)) {
    opciones.push({ etiqueta: 'Tele', valor: 50, deviceId: teleSinMedir.d.deviceId, zoom: null });
  }
  return opciones.sort((a, b) => a.valor - b.valor);
}

/* ---- Medir los lentes (solo la primera vez) ---- */

/**
 * Saca un cuadro con la principal y otro con cada lente extra, y calcula cuánto zoom es
 * cada uno. Mientras tanto muestra un aviso. Devuelve false si el usuario salió de la cámara.
 */
async function medirLentes(lentes, token) {
  estado.midiendo = true;
  el.midiendoLentes.hidden = false;
  actualizarBotonDisparo();
  const medidos = leerLentesMedidos();
  try {
    await esperar(600);                    // que la principal ajuste luz y enfoque
    if (token !== estado.tokenCamara || !el.visor.videoWidth) return false;
    const base = cuadroDeVideo(el.visor);

    // Soltamos la principal: la mayoría de los celulares no abre dos cámaras a la vez.
    estado.camaraLista = false;
    if (estado.stream) { estado.stream.getTracks().forEach((t) => t.stop()); estado.stream = null; }
    el.visor.srcObject = null;

    for (const d of lentes) {
      if (token !== estado.tokenCamara) break;
      let r = null;
      try {
        const cuadro = await cuadroDeCamara(d.deviceId, token);
        if (cuadro) r = await estimarZoom(base, cuadro);
      } catch (e) { r = null; }
      if (token !== estado.tokenCamara) break;
      const previo = medidos[d.deviceId] || {};
      medidos[d.deviceId] = { r, intentos: (previo.intentos || 0) + 1 };
    }
    guardarLentesMedidos(medidos);
  } finally {
    estado.midiendo = false;
    el.midiendoLentes.hidden = true;
    actualizarBotonDisparo();
  }
  return token === estado.tokenCamara && estado.pantalla === 'camara';
}

function cuadroDeVideo(video) {
  const w = video.videoWidth;
  const h = video.videoHeight;
  const k = Math.min(1, 1280 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return c;
}

/** Abre un lente un momento, espera que ajuste la luz, saca un cuadro y lo cierra. */
async function cuadroDeCamara(deviceId, token) {
  const video = document.createElement('video');
  video.muted = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  el.camara.appendChild(video);
  let stream = null;
  try {
    const pedido = navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 960 } },
    });
    stream = await Promise.race([pedido, esperar(6000).then(() => null)]);
    if (!stream) {   // tardó demasiado: si llega después, la cerramos
      pedido.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {});
      return null;
    }
    if (token !== estado.tokenCamara) return null;
    video.srcObject = stream;
    try { await video.play(); } catch (e) { /* muted: debería andar igual */ }
    const inicio = Date.now();
    while (!(video.videoWidth > 0 && video.readyState >= 2) && Date.now() - inicio < 4000) await esperar(50);
    if (!video.videoWidth) return null;
    await esperar(900);                    // exposición y enfoque de este lente
    if (token !== estado.tokenCamara) return null;
    return cuadroDeVideo(video);
  } finally {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    video.remove();
  }
}

/*
 * ¿Con qué zoom calza el cuadro de otro lente con el de la principal?
 * Para cada zoom candidato (0.35× … 12×) se recorta el centro del cuadro que ve más,
 * se achican ambos a 64 px y se comparan sus bordes (gradientes), permitiendo un pequeño
 * corrimiento (los lentes están separados y la mano se mueve). Gana el zoom que más se parece.
 * Devuelve el zoom (p. ej. 0.6 o 3) o null si no se pudo saber con seguridad.
 */
const LADO_COMPARACION = 64;
const CORRIMIENTO_MAX = 5;

async function estimarZoom(base, otro) {
  // Mismo formato: si uno es más alargado (16:9 vs 4:3), recortamos el lado corto del otro.
  const cajaA = { x: 0, y: 0, w: 1, h: 1 };
  const cajaB = { x: 0, y: 0, w: 1, h: 1 };
  const eA = Math.max(base.width, base.height) / Math.min(base.width, base.height);
  const eB = Math.max(otro.width, otro.height) / Math.min(otro.width, otro.height);
  if (Math.abs(eA / eB - 1) > 0.02) {
    const [lienzo, caja, e1, e2] = eA < eB ? [base, cajaA, eA, eB] : [otro, cajaB, eB, eA];
    const f = e1 / e2;
    if (lienzo.width >= lienzo.height) { caja.h = f; caja.y = (1 - f) / 2; } else { caja.w = f; caja.x = (1 - f) / 2; }
  }
  const apaisado = base.width * cajaA.w >= base.height * cajaA.h;
  const proporcion = Math.max(eA, eB);
  const w = apaisado ? LADO_COMPARACION : Math.round(LADO_COMPARACION / proporcion);
  const h = apaisado ? Math.round(LADO_COMPARACION / proporcion) : LADO_COMPARACION;

  const pirA = piramide(base);
  const pirB = piramide(otro);
  const lienzo = document.createElement('canvas');
  lienzo.width = w;
  lienzo.height = h;

  const muestra = (pir, caja, escala) => {
    const cw = caja.w * escala;
    const ch = caja.h * escala;
    return gradientes(muestraGris(pir, caja.x + (caja.w - cw) / 2, caja.y + (caja.h - ch) / 2, cw, ch, w, h, lienzo), w, h);
  };
  const gA = muestra(pirA, cajaA, 1);
  const gB = muestra(pirB, cajaB, 1);

  // Si la imagen no tiene detalles (pared lisa, oscuridad), no se puede medir.
  if (energia(gA) < 1.5 || energia(gB) < 1.5) return null;

  const probar = (r) => {
    // r < 1: el otro lente ve más → recortamos su centro. r > 1: ve menos → recortamos la principal.
    const a = r > 1 ? muestra(pirA, cajaA, 1 / r) : gA;
    const b = r < 1 ? muestra(pirB, cajaB, r) : gB;
    return mejorCorrimiento(a, b, w, h);
  };

  const puntajes = [];
  let mejor = { r: 1, p: -1 };
  let n = 0;
  for (let r = 0.35; r <= 12; r *= 1.04) {
    const p = probar(r);
    puntajes.push(p);
    if (p > mejor.p) mejor = { r, p };
    if (++n % 8 === 0) await esperar(0);   // que la pantalla no se congele
  }
  // Afinamos alrededor del mejor.
  for (let k = -4; k <= 4; k++) {
    const r = mejor.r * Math.pow(1.01, k);
    const p = probar(r);
    if (p > mejor.p) mejor = { r, p };
  }

  puntajes.sort((x, y) => x - y);
  const mediana = puntajes[Math.floor(puntajes.length / 2)];
  const seguro = mejor.p >= 0.35 && mejor.p >= mediana * 1.8 + 0.05;
  if (!seguro) return null;
  // Entre 0.92× y 1.6×: mismo encuadre que la principal (macro, profundidad…): no sirve como botón.
  if (mejor.r >= 0.92 && mejor.r < 1.6) return 1;
  return Math.round(mejor.r * 100) / 100;
}

/** Versiones achicadas a la mitad, para recortar sin "serruchos". */
function piramide(canvas) {
  const niveles = [canvas];
  let c = canvas;
  while (Math.max(c.width, c.height) / 2 >= LADO_COMPARACION) {
    const n = document.createElement('canvas');
    n.width = Math.max(1, Math.round(c.width / 2));
    n.height = Math.max(1, Math.round(c.height / 2));
    const ctx = n.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(c, 0, 0, n.width, n.height);
    niveles.push(n);
    c = n;
  }
  return niveles;
}

/** Recorta (x, y, w, h en fracciones del cuadro) y lo devuelve en gris, de w×h píxeles. */
function muestraGris(pir, fx, fy, fw, fh, w, h, lienzo) {
  let nivel = pir[0];
  for (const n of pir) { if (fw * n.width >= w) nivel = n; else break; }
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(nivel, fx * nivel.width, fy * nivel.height, fw * nivel.width, fh * nivel.height, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  return g;
}

function gradientes(g, w, h) {
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      gx[i] = g[i + 1] - g[i - 1];
      gy[i] = g[i + w] - g[i - w];
    }
  }
  return { gx, gy };
}

function energia(G) {
  let s = 0;
  for (let i = 0; i < G.gx.length; i++) s += G.gx[i] * G.gx[i] + G.gy[i] * G.gy[i];
  return Math.sqrt(s / G.gx.length);
}

/** Parecido (correlación de bordes, -1 a 1) con el mejor corrimiento de ±5 px. */
function mejorCorrimiento(A, B, w, h) {
  const m = CORRIMIENTO_MAX + 1;
  let mejor = -1;
  for (let dy = -CORRIMIENTO_MAX; dy <= CORRIMIENTO_MAX; dy++) {
    for (let dx = -CORRIMIENTO_MAX; dx <= CORRIMIENTO_MAX; dx++) {
      let ab = 0, aa = 0, bb = 0;
      for (let y = m; y < h - m; y++) {
        let ia = y * w + m;
        let ib = (y + dy) * w + m + dx;
        for (let x = m; x < w - m; x++, ia++, ib++) {
          const ax = A.gx[ia], ay = A.gy[ia], bx = B.gx[ib], by = B.gy[ib];
          ab += ax * bx + ay * by;
          aa += ax * ax + ay * ay;
          bb += bx * bx + by * by;
        }
      }
      const p = aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
      if (p > mejor) mejor = p;
    }
  }
  return mejor;
}

let opcionesLente = [];

function pintarLentes(opciones) {
  opcionesLente = opciones;
  el.lentes.innerHTML = '';
  if (opciones.length < 2) { el.lentes.hidden = true; return; }
  if (!opciones.some((o) => o.etiqueta === estado.lente)) estado.lente = '1';
  opciones.forEach((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lente';
    b.setAttribute('role', 'radio');
    const elegido = o.etiqueta === estado.lente;
    b.setAttribute('aria-checked', String(elegido));
    b.setAttribute('aria-label', o.etiqueta === 'Tele' ? 'Teleobjetivo' : `Zoom ${o.etiqueta}×`);
    b.textContent = o.etiqueta === 'Tele' ? 'Tele' : (elegido ? `${o.etiqueta}×` : o.etiqueta);
    b.addEventListener('click', () => elegirLente(o));
    el.lentes.appendChild(b);
  });
  el.lentes.hidden = false;
}

async function elegirLente(o) {
  if (!estado.camaraLista || estado.bloqueado || estado.midiendo) return;
  cerrarMenuFiltros();
  const actual = estado.lenteId || estado.principalId;
  const mismoLente = !o.deviceId || o.deviceId === actual;
  estado.lente = o.etiqueta;

  if (mismoLente) {
    if (o.zoom != null) await aplicarZoom(o.zoom);
    pintarLentes(opcionesLente);
    return;
  }
  // Cambiar de lente físico: hay que reabrir la cámara con ese lente (el zoom se aplica al abrir).
  estado.lenteId = o.deviceId === estado.principalId ? null : o.deviceId;
  pintarLentes(opcionesLente);
  iniciarCamara();
}

async function aplicarZoom(z) {
  const pista = estado.stream && estado.stream.getVideoTracks()[0];
  if (!pista || !pista.applyConstraints) return false;
  try {
    await pista.applyConstraints({ advanced: [{ zoom: z }] });
    return true;
  } catch (e) {
    return false;
  }
}


/* ============================== FLASH ============================== */
/*
 * Cámara trasera: se prende la linterna un instante y se saca la foto con esa luz
 * (Chrome Android; en iPhone solo si Safari lo permite). Ojo: en muchos celulares solo la
 * cámara principal (1×) tiene linterna; con el 0.6 o el tele puede no haber.
 * Selfie: la pantalla se pone blanca un instante para iluminar la cara.
 * "Auto": mide qué tan oscura está la imagen y decide.
 */

const TEXTO_FLASH = { auto: 'Auto', si: 'Sí', no: 'No' };

function flashDisponible() {
  return estado.modoCamara === 'user' || estado.torch;
}

function pintarFlash() {
  if (!OFRECER_FLASH) { el.btnFlash.hidden = true; return; }
  el.btnFlash.hidden = false;
  const disponible = flashDisponible();
  el.btnFlash.dataset.modo = disponible ? estado.flash : 'no';
  el.btnFlash.classList.toggle('sin-flash', !disponible);
  el.btnFlashTexto.textContent = disponible ? TEXTO_FLASH[estado.flash] : 'No';
  el.btnFlash.setAttribute('aria-label', disponible
    ? `Flash: ${estado.flash === 'auto' ? 'automático' : (estado.flash === 'si' ? 'encendido' : 'apagado')}`
    : 'Flash no disponible en este celular');
}

function cambiarFlash() {
  if (!flashDisponible()) {
    toast(estado.lenteId
      ? 'Con este lente el celular no deja usar el flash. Vuelve a 1× para usarlo.'
      : (ES_IOS
        ? 'Safari no deja usar el flash de la cámara trasera. Con la selfie sí: la pantalla hace de flash.'
        : 'Este celular no deja usar el flash desde la página. Con la selfie sí: la pantalla hace de flash.'), 4200);
    return;
  }
  estado.flash = estado.flash === 'auto' ? 'si' : (estado.flash === 'si' ? 'no' : 'auto');
  guardarLS('camara:flash', estado.flash);
  pintarFlash();
  toast(estado.flash === 'auto' ? '⚡ Flash automático (solo si está oscuro)'
    : (estado.flash === 'si' ? '⚡ Flash encendido' : 'Flash apagado'), 1800);
}

/** ¿Usamos flash en esta foto? Devuelve 'linterna', 'pantalla' o null. */
function flashParaEstaFoto() {
  if (!OFRECER_FLASH || estado.flash === 'no' || !flashDisponible()) return null;
  if (estado.flash === 'auto' && luzDeLaImagen() >= UMBRAL_FLASH_AUTO) return null;
  return estado.modoCamara === 'user' ? 'pantalla' : 'linterna';
}

/** Luminancia promedio (0-255) de la imagen de la cámara, medida en chico. */
let lienzoLuz = null;
function luzDeLaImagen() {
  try {
    if (!lienzoLuz) { lienzoLuz = document.createElement('canvas'); lienzoLuz.width = 32; lienzoLuz.height = 24; }
    const ctx = lienzoLuz.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(el.visor, 0, 0, 32, 24);
    const d = ctx.getImageData(0, 0, 32, 24).data;
    let suma = 0;
    for (let i = 0; i < d.length; i += 4) suma += (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    return suma / (d.length / 4);
  } catch (e) {
    return 255; // si no se puede medir, no forzamos flash
  }
}

async function encenderFlash(tipo) {
  if (tipo === 'pantalla') {
    el.luzPantalla.classList.add('encendida');
    await esperar(320);               // que la cámara frontal ajuste la exposición con la luz
    return;
  }
  const pista = estado.stream && estado.stream.getVideoTracks()[0];
  if (!pista) return;
  try {
    await pista.applyConstraints({ advanced: [{ torch: true }] });
    await esperar(600);               // la cámara tarda un poco en ajustar la exposición a la luz
  } catch (e) { /* si falla, la foto sale sin flash */ }
}

function apagarFlash(tipo) {
  if (tipo === 'pantalla') {
    el.luzPantalla.classList.remove('encendida');
    return;
  }
  const pista = estado.stream && estado.stream.getVideoTracks()[0];
  if (!pista || pista.readyState !== 'live') return;
  pista.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
}

function safe(fn, porDefecto) {
  try { return fn(); } catch (e) { return porDefecto; }
}

function esperarVideoListo() {
  return new Promise((resolve) => {
    if (el.visor.readyState >= 2 && el.visor.videoWidth) { resolve(); return; }
    const listo = () => { el.visor.removeEventListener('loadeddata', listo); resolve(); };
    el.visor.addEventListener('loadeddata', listo);
    setTimeout(listo, 5000);
  });
}

async function contarCamaras() {
  try {
    const dispositivos = await navigator.mediaDevices.enumerateDevices();
    return dispositivos.filter((d) => d.kind === 'videoinput').length;
  } catch (e) {
    return 2;
  }
}

function mensajeErrorCamara(err) {
  const nombre = (err && err.name) || '';
  const enApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|Snapchat/i.test(navigator.userAgent);
  const tipApp = enApp ? ' Si abriste el link desde Instagram, Facebook u otra app, ábrelo en Safari o Chrome.' : '';

  if (nombre === 'NotAllowedError' || nombre === 'PermissionDeniedError' || nombre === 'SecurityError') {
    return 'No tenemos permiso para usar la cámara. ' +
      'En iPhone: toca «aA» en la barra de Safari → Configuración del sitio web → Cámara → Permitir. ' +
      'En Android: toca el ícono junto a la dirección → Permisos → Cámara → Permitir. ' +
      'Después toca «Reintentar». ' +
      'Si Android dice que «el sitio no puede solicitar permiso», cierra las burbujas de chat ' +
      '(Messenger, WhatsApp) o apps que estén encima de la pantalla y vuelve a intentarlo.' + tipApp;
  }
  if (nombre === 'NotFoundError' || nombre === 'DevicesNotFoundError' || nombre === 'OverconstrainedError') {
    return 'No encontramos ninguna cámara en este dispositivo.' + tipApp;
  }
  if (nombre === 'NotReadableError' || nombre === 'TrackStartError' || nombre === 'AbortError') {
    return 'La cámara está ocupada por otra app (¿una videollamada?). Ciérrala y toca «Reintentar».';
  }
  return 'No pudimos abrir la cámara' + (nombre ? ` (${nombre})` : '') + '.' + tipApp;
}

function mostrarAvisoCamara(texto) {
  el.avisoCamaraTexto.textContent = texto;
  el.avisoCamara.hidden = false;
  el.toast.classList.remove('visible');
  actualizarBotonDisparo();
}

function ocultarAvisoCamara() {
  el.avisoCamara.hidden = true;
}

function actualizarBotonDisparo() {
  el.disparo.disabled = !(estado.camaraLista && estado.restantes > 0 && !estado.bloqueado && !estado.midiendo && estado.pantalla === 'camara');
}

async function pedirWakeLock() {
  try {
    if ('wakeLock' in navigator && !estado.wakeLock && !document.hidden) {
      estado.wakeLock = await navigator.wakeLock.request('screen');
      estado.wakeLock.addEventListener('release', () => { estado.wakeLock = null; });
    }
  } catch (e) { /* no es grave */ }
}

function liberarWakeLock() {
  try { if (estado.wakeLock) estado.wakeLock.release(); } catch (e) { /* */ }
  estado.wakeLock = null;
}

function alCambiarVisibilidad() {
  if (document.hidden) {
    // Al salir de la app soltamos la cámara (iOS la corta igual) y la retomamos al volver.
    if (estado.pantalla === 'camara') detenerCamara();
  } else {
    if (estado.pantalla === 'camara' && estado.restantes > 0) iniciarCamara();
    mostrarFotoPortada(); // el celular pudo congelar los timers mientras estaba en segundo plano
    procesarCola();
  }
}


/* ============================== DISPARO ============================== */

async function disparar() {
  if (estado.bloqueado || estado.midiendo || !estado.camaraLista || estado.restantes <= 0 || estado.pantalla !== 'camara') return;
  cerrarMenuFiltros();

  // Flash: se prende la luz, la cámara se ajusta un instante y recién ahí capturamos.
  const flash = flashParaEstaFoto();
  if (flash) {
    estado.bloqueado = true;
    actualizarBotonDisparo();
    desbloquearAudio();
    await encenderFlash(flash);
    if (!estado.camaraLista || estado.pantalla !== 'camara') {
      apagarFlash(flash);
      estado.bloqueado = false;
      actualizarBotonDisparo();
      return;
    }
  }

  // Capturamos el cuadro EXACTO del momento del toque (o del flash), antes de cualquier otra cosa.
  let lienzo;
  try {
    lienzo = capturarFrame();
  } catch (e) {
    if (flash) apagarFlash(flash);
    estado.bloqueado = false;
    actualizarBotonDisparo();
    toast('No pudimos capturar la foto. Inténtalo de nuevo.');
    return;
  }
  if (flash) apagarFlash(flash);

  estado.bloqueado = true;
  actualizarBotonDisparo();
  estado.tomadas++;
  estado.restantes--;
  guardarCacheRollo();

  efectosDisparo();
  setTimeout(() => actualizarContador(true), 120); // la rueda gira justo después del flash

  const item = {
    id: nuevoId(),
    nombre: estado.nombre,
    codigo: estado.codigo,
    filtro: estado.filtro,   // el filtro elegido al momento de disparar
    blob: null,
    original: null,
    intentos: 0,
  };

  procesando++;
  pintarEstadoSubida();
  cadenaProceso = cadenaProceso
    .then(() => procesarFoto(lienzo, item))
    .then(() => {
      cola.push(item);
      procesarCola();
    })
    .catch((err) => {
      console.error(err);
      devolverDisparo(item.nombre);
      toast('Ups, esa foto no se pudo procesar. Te devolvimos el disparo.');
    })
    .finally(() => {
      procesando--;
      pintarEstadoSubida();
    });

  // "Avance del rollo": no se puede disparar de nuevo hasta que termine.
  setTimeout(() => {
    estado.bloqueado = false;
    if (estado.restantes <= 0 && estado.pantalla === 'camara') {
      setTimeout(() => { if (estado.pantalla === 'camara') terminarRollo(false); }, 350);
    }
    actualizarBotonDisparo();
  }, TIEMPO_AVANCE_MS);
}

function efectosDisparo() {
  el.flash.classList.remove('activo');
  void el.flash.offsetWidth; // reinicia la animación
  el.flash.classList.add('activo');
  if (SONIDO) sonidoObturador();
  if (VIBRAR && navigator.vibrate) {
    try { navigator.vibrate(35); } catch (e) { /* */ }
  }
}

function devolverDisparo(nombre) {
  if (nombre !== estado.nombre || estado.pantalla !== 'camara') return;
  estado.tomadas = Math.max(0, estado.tomadas - 1);
  estado.restantes = Math.min(estado.max, estado.restantes + 1);
  guardarCacheRollo();
  actualizarContador(true);
  actualizarBotonDisparo();
}


/* ============================== CONTADOR ============================== */

function construirRueda() {
  const digitos = Math.max(2, String(estado.max).length);
  const frag = document.createDocumentFragment();
  for (let i = 0; i <= estado.max; i++) {
    const s = document.createElement('span');
    s.textContent = String(i).padStart(digitos, '0');
    frag.appendChild(s);
  }
  el.rueda.innerHTML = '';
  el.rueda.appendChild(frag);
}

function actualizarContador(animar) {
  const n = Math.max(0, Math.min(estado.max, estado.tomadas));
  if (!animar) el.rueda.classList.add('sin-transicion');
  el.rueda.style.setProperty('--n', n);
  if (!animar) {
    void el.rueda.offsetHeight;
    el.rueda.classList.remove('sin-transicion');
  } else {
    el.rueda.classList.remove('girando');
    void el.rueda.offsetWidth;
    el.rueda.classList.add('girando');
  }
  el.quedan.textContent = estado.restantes;
  el.contador.setAttribute('aria-label', `Foto ${n} de ${estado.max}. Quedan ${estado.restantes}.`);
}

function pintarMax() {
  document.querySelectorAll('.js-max').forEach((n) => { n.textContent = estado.max; });
}


/* ============================== SONIDO (Web Audio) ============================== */

let audioCtx = null;
let bufferRuido = null;

/** Se llama dentro de un toque: crea/reanuda el AudioContext (requisito de iOS). */
function desbloquearAudio() {
  if (!SONIDO) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) {
      audioCtx = new AC();
      const largo = Math.floor(audioCtx.sampleRate * 0.15);
      bufferRuido = audioCtx.createBuffer(1, largo, audioCtx.sampleRate);
      const canal = bufferRuido.getChannelData(0);
      for (let i = 0; i < largo; i++) canal[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    // Un sonido silencioso dentro del gesto termina de "despertar" el audio en iOS.
    const s = audioCtx.createBufferSource();
    s.buffer = audioCtx.createBuffer(1, 1, 22050);
    s.connect(audioCtx.destination);
    s.start(0);
  } catch (e) { /* sin sonido, no pasa nada */ }
}

/** Clic de ruido filtrado: la base del sonido mecánico. */
function clic(t, volumen, frecuencia, duracion, q) {
  const fuente = audioCtx.createBufferSource();
  fuente.buffer = bufferRuido;
  const filtro = audioCtx.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.value = frecuencia;
  filtro.Q.value = q;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volumen, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
  fuente.connect(filtro);
  filtro.connect(g);
  g.connect(audioCtx.destination);
  fuente.start(t, Math.random() * 0.08);
  fuente.stop(t + duracion + 0.02);
}

/** Golpe grave corto: el "cuerpo" plástico de la cámara. */
function golpe(t, volumen, frecuencia, duracion) {
  const osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frecuencia, t);
  osc.frequency.exponentialRampToValueAtTime(frecuencia * 0.5, t + duracion);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(volumen, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + duracion + 0.02);
}

function sonidoObturador() {
  if (!audioCtx || !bufferRuido) desbloquearAudio();
  if (!audioCtx || !bufferRuido) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime + 0.01;
    // "ka-chik": se abre y se cierra el obturador
    clic(t, 0.9, 3800, 0.03, 0.7);
    golpe(t, 0.35, 190, 0.06);
    clic(t + 0.075, 0.55, 2500, 0.04, 0.9);
    golpe(t + 0.075, 0.2, 140, 0.05);
    // "trrrr": la rueda de avance del rollo (sincronizada con la animación del contador)
    for (let i = 0; i < 8; i++) {
      clic(t + 0.2 + i * 0.05 + Math.random() * 0.008, 0.16, 1900 + Math.random() * 900, 0.014, 2);
    }
  } catch (e) { /* */ }
}


/* ============================== CAPTURA Y FILTRO ============================== */

/** Copia el cuadro actual del video a un canvas (recortado a PROPORCION y ≤ LADO_MAX). */
function capturarFrame() {
  const vw = el.visor.videoWidth;
  const vh = el.visor.videoHeight;
  if (!vw || !vh) throw new Error('El video aún no está listo');

  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (PROPORCION) {
    const objetivo = vw >= vh ? PROPORCION : 1 / PROPORCION;
    if (vw / vh > objetivo) {
      sw = Math.round(vh * objetivo);
      sx = Math.round((vw - sw) / 2);
    } else {
      sh = Math.round(vw / objetivo);
      sy = Math.round((vh - sh) / 2);
    }
  }

  const escala = Math.min(1, LADO_MAX / Math.max(sw, sh));
  const W = Math.round(sw * escala);
  const H = Math.round(sh * escala);

  const lienzo = document.createElement('canvas');
  lienzo.width = W;
  lienzo.height = H;
  const ctx = lienzo.getContext('2d');
  if (estado.espejo && ESPEJAR_SELFIES) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(el.visor, sx, sy, sw, sh, 0, 0, W, H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return lienzo;
}

/** Aplica el look análogo y deja el JPEG listo en item.blob. */
async function procesarFoto(lienzo, item) {
  await siguienteCuadro(); // deja que el flash y la rueda partan antes del cálculo pesado

  const W = lienzo.width;
  const H = lienzo.height;
  const ctx = lienzo.getContext('2d');

  const filtro = item.filtro || FILTRO_INICIAL;
  if (GUARDAR_ORIGINAL && filtro !== 'normal') item.original = await canvasABlob(lienzo, CALIDAD_JPEG);

  if (filtro === 'desechable') {
    aplicarFiltro(ctx, W, H);
    if (Math.random() < PROB_LIGHT_LEAK) dibujarLightLeak(ctx, W, H);
    if (ESTILO_FECHA) estamparFecha(ctx, W, H, new Date());
  } else if (filtro === 'a6') {
    aplicarFiltroA6(ctx, W, H);
  } else if (RECETAS[filtro]) {
    aplicarReceta(ctx, W, H, filtro);
  }
  // 'normal': la foto queda tal cual (solo recortada a la proporción y achicada).

  item.blob = await canvasABlob(lienzo, CALIDAD_JPEG);

  // Liberar memoria del canvas cuanto antes (Safari es mañoso con esto).
  lienzo.width = 0;
  lienzo.height = 0;

  if (MOSTRAR_FOTOS) {
    const url = URL.createObjectURL(item.blob);
    fotosSesion.push(url);
    el.miniatura.style.backgroundImage = `url("${url}")`;
    el.miniatura.hidden = false;
  }
}

let tablasFiltro = null;

function suave(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Precalcula todo lo que se puede precalcular (una sola vez):
 *  - curva de tono (negros levantados + luces comprimidas)
 *  - split toning por luminancia (luces cálidas, sombras verde/azul)
 *  - amplitud del grano por luminancia (más visible en medios tonos)
 *  - viñeta por distancia al centro
 *  - un mosaico de grano "con cuerpo" (ruido suavizado) de 512×512
 */
function prepararFiltro() {
  if (tablasFiltro) return tablasFiltro;

  const curva = new Uint8Array(256);
  const tonoR = new Int8Array(256);
  const tonoG = new Int8Array(256);
  const tonoB = new Int8Array(256);
  const ampGrano = new Uint8Array(256);
  const negro = 20 / 255; // el negro nunca baja de ~20

  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let x = Math.pow(t, 0.97);                          // medios apenas más claros
    x = x + (x * x * (3 - 2 * x) - x) * 0.22;           // S suave: algo de contraste en medios
    if (x > 0.72) {                                     // hombro: luces comprimidas
      const u = (x - 0.72) / 0.28;
      x = 0.72 + 0.28 * u * (1 - 0.28 * u);
    }
    curva[v] = Math.round(255 * (negro + (1 - negro) * x));

    const luces = suave(0.5, 1, t);
    const sombras = 1 - suave(0, 0.45, t);
    const medios = 1 - Math.abs(2 * t - 1);
    tonoR[v] = Math.round(14 * luces + 4 * medios - 2 * sombras);   // luces → naranjo/amarillo
    tonoG[v] = Math.round(6 * luces + 1 * medios + 3 * sombras);    // sombras → verde
    tonoB[v] = Math.round(-12 * luces - 4 * medios + 7 * sombras);  // sombras → azul

    const campana = Math.exp(-Math.pow((v - 128) / 72, 2));
    ampGrano[v] = Math.min(255, Math.round((4 + 14 * campana) * INTENSIDAD_GRANO));
  }

  // Viñeta: índice 0 = centro, 1023 = esquina. Valor en base 256 (256 = sin oscurecer).
  const vineta = new Uint16Array(1024);
  for (let i = 0; i < 1024; i++) {
    const k = Math.pow(suave(0.18, 1, i / 1023), 1.25);
    vineta[i] = Math.round(256 * (1 - FUERZA_VINETA * k));
  }

  // Mosaico de grano: ruido blanco suavizado 3×3 → granos de ~2 px, más "película".
  const N = 512;
  const crudo = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) crudo[i] = Math.random() * 2 - 1;
  const grano = new Int8Array(N * N);
  const escala = (0.5 * 127) / (0.577 / 3) / 9; // desviación final ≈ 0.5 (en ±127)
  for (let y = 0; y < N; y++) {
    const f0 = ((y - 1) & 511) * N, f1 = y * N, f2 = ((y + 1) & 511) * N;
    for (let x = 0; x < N; x++) {
      const x0 = (x - 1) & 511, x2 = (x + 1) & 511;
      const suma = crudo[f0 + x0] + crudo[f0 + x] + crudo[f0 + x2]
                 + crudo[f1 + x0] + crudo[f1 + x] + crudo[f1 + x2]
                 + crudo[f2 + x0] + crudo[f2 + x] + crudo[f2 + x2];
      const v = Math.round(suma * escala);
      grano[f1 + x] = v > 127 ? 127 : (v < -127 ? -127 : v);
    }
  }

  tablasFiltro = { curva, tonoR, tonoG, tonoB, ampGrano, vineta, grano };
  return tablasFiltro;
}

/**
 * El filtro en UN solo recorrido de píxeles (rápido en celulares de gama media):
 *   desaturar 15 % → viñeta (como exposición) → curva de tono → split toning → grano
 * Uint8ClampedArray recorta solo a 0..255, así que no hace falta Math.min/max.
 */
function aplicarFiltro(ctx, W, H) {
  const { curva, tonoR, tonoG, tonoB, ampGrano, vineta, grano } = prepararFiltro();
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;

  const cx = (W - 1) / 2 || 1;
  const cy = (H - 1) / 2 || 1;
  const colV = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const nx = (x - cx) / cx;
    colV[x] = nx * nx * 511.5;
  }

  const ox = (Math.random() * 512) | 0;
  const oy = (Math.random() * 512) | 0;
  let s = ((Math.random() * 0x7fffffff) | 0) || 1; // semilla xorshift32

  let i = 0;
  for (let y = 0; y < H; y++) {
    const ny = (y - cy) / cy;
    const filaV = ny * ny * 511.5;
    const filaG = ((y + oy) & 511) << 9;

    for (let x = 0; x < W; x++, i += 4) {
      const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
      const l = (r0 * 77 + g0 * 150 + b0 * 29) >> 8;        // luminancia
      const vf = vineta[(colV[x] + filaV) | 0];              // 0..256

      // desaturación 15 % (218/256 ≈ 0.85) + viñeta
      const r1 = ((l + (((r0 - l) * 218) >> 8)) * vf) >> 8;
      const g1 = ((l + (((g0 - l) * 218) >> 8)) * vf) >> 8;
      const b1 = ((l + (((b0 - l) * 218) >> 8)) * vf) >> 8;

      const lc = curva[(l * vf) >> 8];                       // luminancia final (para tono y grano)

      // grano: mosaico suavizado + ruido fino, con un toque de color
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      const a = ampGrano[lc];
      const n = ((grano[filaG | ((x + ox) & 511)] + ((s & 127) - 64)) * a) >> 7;
      const c = ((((s >>> 8) & 15) - 8) * a) >> 5;

      d[i]     = curva[r1] + tonoR[lc] + n + c;
      d[i + 1] = curva[g1] + tonoG[lc] + n;
      d[i + 2] = curva[b1] + tonoB[lc] + n - c;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* ---- Filtro A6 · Analog: look de película suave, inspirado en los presets "analog" ----
   Negros lavados (no bajan de ~30) y blancos que no llegan a 255, contraste bajo,
   medios un poco más luminosos, colores apagados (los verdes aún más), luces
   cálidas color durazno y sombras con un toque rosado. Sin grano, viñeta ni fecha. */

let tablasA6 = null;

function prepararA6() {
  if (tablasA6) return tablasA6;
  const curva = new Uint8Array(256);
  const tonoR = new Int8Array(256);
  const tonoG = new Int8Array(256);
  const tonoB = new Int8Array(256);
  const negro = 30 / 255;
  const blanco = 244 / 255;

  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let x = Math.pow(t, 0.92);                          // medios más luminosos
    x = x + (x * x * (3 - 2 * x) - x) * 0.12;           // un poquito de cuerpo en los medios
    curva[v] = Math.round(255 * (negro + (blanco - negro) * x));

    const luces = suave(0.55, 1, t);
    const sombras = 1 - suave(0, 0.4, t);
    const medios = 1 - Math.abs(2 * t - 1);
    tonoR[v] = Math.round(9 * luces + 5 * medios + 4 * sombras);    // calidez general
    tonoG[v] = Math.round(3 * luces + 1 * medios - 3 * sombras);    // sombras hacia el rosado
    tonoB[v] = Math.round(-10 * luces - 4 * medios + 5 * sombras);  // luces durazno, sombras lila
  }
  tablasA6 = { curva, tonoR, tonoG, tonoB };
  return tablasA6;
}

function aplicarFiltroA6(ctx, W, H) {
  const { curva, tonoR, tonoG, tonoB } = prepararA6();
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
    const l = (r0 * 77 + g0 * 150 + b0 * 29) >> 8;
    const sat = (g0 > r0 && g0 > b0) ? 160 : 200;            // 63 % en verdes, 78 % en el resto
    const lc = curva[l];
    d[i]     = curva[l + (((r0 - l) * sat) >> 8)] + tonoR[lc];
    d[i + 1] = curva[l + (((g0 - l) * sat) >> 8)] + tonoG[lc];
    d[i + 2] = curva[l + (((b0 - l) * sat) >> 8)] + tonoB[lc];
  }
  ctx.putImageData(img, 0, 0);
}

/* ---- Dorado, Instantánea y Blanco y negro ----
   Mismo método que A6, descrito como "receta": curva de tono (negro, blanco, gamma, contraste),
   saturación (los tonos cálidos y fríos por separado), tono de color por luces/medios/sombras
   ([rojo, verde, azul] que se suma) y, si se quiere, viñeta y grano. Todo en un solo recorrido. */

const RECETAS = {
  // Cálido de atardecer: todo tira a miel/dorado, la piel se ve luminosa, los azules se apagan.
  dorado: {
    negro: 12, blanco: 250, gamma: 0.93, contraste: 0.18,
    sat: 1.14, satFrias: 0.78,
    luces: [20, 9, -24], medios: [14, 4, -18], sombras: [9, 1, -8],
    vineta: 0.2,
  },
  // Foto instantánea de los 70: contraste bajo, negros lavados verdosos y luces color crema.
  instantanea: {
    negro: 40, blanco: 236, gamma: 0.9, contraste: 0.06,
    sat: 0.8, satFrias: 0.74,
    luces: [11, 8, -14], medios: [3, 3, -3], sombras: [-7, 6, 9],
    vineta: 0.16,
  },
  // Blanco y negro de película: más peso al rojo (favorece la piel), contraste y grano fino.
  byn: {
    byn: true,
    negro: 10, blanco: 250, gamma: 1.0, contraste: 0.38,
    luces: [3, 2, 0], medios: [2, 1, -1], sombras: [0, 0, 1],   // apenas tibio, como papel fotográfico
    grano: 0.65, vineta: 0.26,
  },
};

const tablasRecetas = {};

function prepararReceta(clave) {
  if (tablasRecetas[clave]) return tablasRecetas[clave];
  const rc = RECETAS[clave];
  const curva = new Uint8Array(256);
  const tonoR = new Int8Array(256);
  const tonoG = new Int8Array(256);
  const tonoB = new Int8Array(256);
  const negro = rc.negro / 255;
  const blanco = rc.blanco / 255;
  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let x = Math.pow(t, rc.gamma);
    x = x + (x * x * (3 - 2 * x) - x) * rc.contraste;           // curva en S (contraste en medios)
    curva[v] = Math.round(255 * (negro + (blanco - negro) * x));

    const luces = suave(0.55, 1, t);
    const sombras = 1 - suave(0, 0.42, t);
    const medios = 1 - Math.abs(2 * t - 1);
    tonoR[v] = Math.round(rc.luces[0] * luces + rc.medios[0] * medios + rc.sombras[0] * sombras);
    tonoG[v] = Math.round(rc.luces[1] * luces + rc.medios[1] * medios + rc.sombras[1] * sombras);
    tonoB[v] = Math.round(rc.luces[2] * luces + rc.medios[2] * medios + rc.sombras[2] * sombras);
  }
  let vineta = null;
  if (rc.vineta) {
    vineta = new Uint16Array(1024);                              // 0 = centro, 1023 = esquina
    for (let i = 0; i < 1024; i++) {
      const k = Math.pow(suave(0.2, 1, i / 1023), 1.3);
      vineta[i] = Math.round(256 * (1 - rc.vineta * k));
    }
  }
  let grano = null;
  let ampGrano = null;
  if (rc.grano) {
    const base = prepararFiltro();                               // mismo grano "de película" del Desechable
    grano = base.grano;
    ampGrano = new Uint8Array(256);
    for (let v = 0; v < 256; v++) ampGrano[v] = Math.round(base.ampGrano[v] * rc.grano);
  }
  tablasRecetas[clave] = {
    curva, tonoR, tonoG, tonoB, vineta, grano, ampGrano, byn: !!rc.byn,
    sat: Math.round(256 * (rc.sat || 1)), satFrias: Math.round(256 * (rc.satFrias || rc.sat || 1)),
  };
  return tablasRecetas[clave];
}

function aplicarReceta(ctx, W, H, clave) {
  const { curva, tonoR, tonoG, tonoB, vineta, grano, ampGrano, byn, sat, satFrias } = prepararReceta(clave);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;

  const cx = (W - 1) / 2 || 1;
  const cy = (H - 1) / 2 || 1;
  const colV = new Float32Array(W);
  for (let x = 0; x < W; x++) { const nx = (x - cx) / cx; colV[x] = nx * nx * 511.5; }
  const ox = (Math.random() * 512) | 0;
  const oy = (Math.random() * 512) | 0;

  let i = 0;
  for (let y = 0; y < H; y++) {
    const ny = (y - cy) / cy;
    const filaV = ny * ny * 511.5;
    const filaG = ((y + oy) & 511) << 9;
    for (let x = 0; x < W; x++, i += 4) {
      const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
      const vf = vineta ? vineta[(colV[x] + filaV) | 0] : 256;
      const n = grano ? (grano[filaG | ((x + ox) & 511)] * ampGrano[(r0 * 77 + g0 * 150 + b0 * 29) >> 8]) >> 7 : 0;

      if (byn) {
        const lb = (((r0 * 102 + g0 * 115 + b0 * 39) >> 8) * vf) >> 8;   // 40 % rojo · 45 % verde · 15 % azul
        const v = curva[lb];
        d[i] = v + tonoR[v] + n;
        d[i + 1] = v + tonoG[v] + n;
        d[i + 2] = v + tonoB[v] + n;
        continue;
      }

      const l = (r0 * 77 + g0 * 150 + b0 * 29) >> 8;
      const s = (b0 > r0 || (g0 > r0 && g0 > b0)) ? satFrias : sat;    // azules y verdes = fríos
      let r1 = l + (((r0 - l) * s) >> 8);
      let g1 = l + (((g0 - l) * s) >> 8);
      let b1 = l + (((b0 - l) * s) >> 8);
      r1 = r1 < 0 ? 0 : (r1 > 255 ? 255 : r1);
      g1 = g1 < 0 ? 0 : (g1 > 255 ? 255 : g1);
      b1 = b1 < 0 ? 0 : (b1 > 255 ? 255 : b1);
      const lc = curva[(l * vf) >> 8];
      d[i]     = curva[(r1 * vf) >> 8] + tonoR[lc] + n;
      d[i + 1] = curva[(g1 * vf) >> 8] + tonoG[lc] + n;
      d[i + 2] = curva[(b1 * vf) >> 8] + tonoB[lc] + n;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Deja listas las tablas del filtro elegido (para que la primera foto no se demore). */
function prepararTablasDe(filtro) {
  if (filtro === 'desechable') prepararFiltro();
  else if (filtro === 'a6') prepararA6();
  else if (RECETAS[filtro]) prepararReceta(filtro);
}

/** Mancha de luz rojiza/naranja en un borde al azar (blend "screen"). */
function dibujarLightLeak(ctx, W, H) {
  const largo = Math.max(W, H);
  const borde = Math.floor(Math.random() * 4); // 0 izq · 1 der · 2 arriba · 3 abajo
  const pos = 0.15 + Math.random() * 0.7;
  let x, y, sx, sy;
  if (borde < 2) {
    x = borde === 0 ? -W * 0.04 : W * 1.04;
    y = H * pos;
    sx = 0.55; sy = 1.35;
  } else {
    x = W * pos;
    y = borde === 2 ? -H * 0.04 : H * 1.04;
    sx = 1.35; sy = 0.55;
  }
  const r = largo * (0.28 + Math.random() * 0.22);
  const fuerza = 0.55 + Math.random() * 0.45;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(x, y);
  ctx.scale(sx, sy);

  let g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(255, 96, 40, ${0.95 * fuerza})`);
  g.addColorStop(0.35, `rgba(255, 120, 45, ${0.55 * fuerza})`);
  g.addColorStop(0.7, `rgba(255, 165, 80, ${0.16 * fuerza})`);
  g.addColorStop(1, 'rgba(255, 170, 90, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);

  // núcleo más rojo y caliente
  const r2 = r * 0.45;
  g = ctx.createRadialGradient(0, 0, 0, 0, 0, r2);
  g.addColorStop(0, `rgba(255, 50, 20, ${0.7 * fuerza})`);
  g.addColorStop(1, 'rgba(255, 50, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-r2, -r2, 2 * r2, 2 * r2);
  ctx.restore();
}

/* ---- Fecha estampada estilo cámara de los 90: '26 12 09 ---- */

const SEGMENTOS = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg',
  5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
};

/** "'26 12 09" (año, mes, día), como las compactas de los 90. */
function textoFecha(fecha) {
  const yy = String(fecha.getFullYear()).slice(-2);
  return `'${yy} ${pad2(fecha.getMonth() + 1)} ${pad2(fecha.getDate())}`;
}

function estamparFecha(ctx, W, H, fecha) {
  const texto = textoFecha(fecha);

  const corto = Math.min(W, H);
  const alto = Math.max(12, Math.round(corto * 0.045));
  const derecha = W - Math.round(corto * 0.06);
  const base = H - Math.round(corto * 0.05);

  ctx.save();
  if (ESTILO_FECHA === 'mono') {
    ctx.font = `700 ${Math.round(alto * 1.2)}px "Space Mono", ui-monospace, monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    pintarConBrillo(ctx, alto, () => ctx.fillText(texto, derecha, base));
  } else {
    // dígitos de 7 segmentos levemente inclinados, como los LED de las compactas
    ctx.translate(0, base);
    ctx.transform(1, 0, -0.1, 1, 0, 0);
    ctx.translate(0, -base);
    ctx.beginPath();
    trazar7seg(ctx, texto, derecha, base, alto);
    pintarConBrillo(ctx, alto, () => ctx.fill());
  }
  ctx.restore();
}

/** Dos pasadas: halo difuso (screen) + trazo naranjo con glow leve. */
function pintarConBrillo(ctx, alto, pintar) {
  ctx.globalCompositeOperation = 'screen';
  ctx.shadowColor = 'rgba(255, 110, 20, 0.95)';
  ctx.shadowBlur = alto * 0.7;
  ctx.fillStyle = 'rgba(255, 138, 31, 0.55)';
  pintar();
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = alto * 0.18;
  ctx.globalAlpha = 0.93;
  ctx.fillStyle = COLOR_FECHA;
  pintar();
  ctx.globalAlpha = 1;
}

function trazar7seg(ctx, texto, derecha, base, alto) {
  const ancho = alto * 0.52;
  const grosor = alto * 0.15;
  const separacion = alto * 0.2;
  const espacio = alto * 0.38;
  const apostrofe = alto * 0.26;
  const ancho1 = (ch) => (ch === ' ' ? espacio : ch === "'" ? apostrofe : ancho);

  let total = -separacion;
  for (const ch of texto) total += ancho1(ch) + separacion;

  let x = derecha - total;
  const y = base - alto;
  const hueco = grosor * 0.18;

  for (const ch of texto) {
    if (ch === "'") {
      segmentoV(ctx, x + apostrofe / 2, y, y + alto * 0.32, grosor * 0.9);
    } else if (ch !== ' ') {
      const L = x + grosor / 2, R = x + ancho - grosor / 2;
      const T = y + grosor / 2, M = y + alto / 2, B = y + alto - grosor / 2;
      for (const seg of SEGMENTOS[ch] || '') {
        if (seg === 'a') segmentoH(ctx, L + hueco, R - hueco, T, grosor);
        if (seg === 'g') segmentoH(ctx, L + hueco, R - hueco, M, grosor);
        if (seg === 'd') segmentoH(ctx, L + hueco, R - hueco, B, grosor);
        if (seg === 'f') segmentoV(ctx, L, T + hueco, M - hueco, grosor);
        if (seg === 'b') segmentoV(ctx, R, T + hueco, M - hueco, grosor);
        if (seg === 'e') segmentoV(ctx, L, M + hueco, B - hueco, grosor);
        if (seg === 'c') segmentoV(ctx, R, M + hueco, B - hueco, grosor);
      }
    }
    x += ancho1(ch) + separacion;
  }
}

function segmentoH(ctx, x1, x2, y, t) {
  const h = t / 2;
  ctx.moveTo(x1, y);
  ctx.lineTo(x1 + h, y - h);
  ctx.lineTo(x2 - h, y - h);
  ctx.lineTo(x2, y);
  ctx.lineTo(x2 - h, y + h);
  ctx.lineTo(x1 + h, y + h);
  ctx.closePath();
}

function segmentoV(ctx, x, y1, y2, t) {
  const h = t / 2;
  ctx.moveTo(x, y1);
  ctx.lineTo(x + h, y1 + h);
  ctx.lineTo(x + h, y2 - h);
  ctx.lineTo(x, y2);
  ctx.lineTo(x - h, y2 - h);
  ctx.lineTo(x - h, y1 + h);
  ctx.closePath();
}

/** Grano de la vista previa: un mosaico de ruido de 128×128 generado una vez. */
function prepararGranoVivo() {
  try {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    el.grano.style.backgroundImage = `url(${c.toDataURL('image/png')})`;
  } catch (e) { /* sin grano en vivo */ }
}


/* ============================== COLA DE SUBIDA ============================== */

async function procesarCola() {
  if (subiendo) return;
  if (timerReintento) { clearTimeout(timerReintento); timerReintento = null; }
  subiendo = true;

  try {
    while (cola.length) {
      if (navigator.onLine === false) {
        // Sin señal: esperamos el evento 'online' (y por si acaso, reintentamos igual más tarde).
        estadoRed = 'offline';
        timerReintento = setTimeout(procesarCola, PAUSA_TRAS_FALLAR_MS);
        break;
      }
      if (estadoRed === 'codigo') break; // espera a que la persona toque "reintentar"

      const item = cola[0];
      if (estadoRed !== 'reintentando') estadoRed = 'subiendo';
      pintarEstadoSubida();

      let r;
      try {
        r = await subirItem(item);
      } catch (err) {
        r = { ok: false, codigoError: 'RED', error: err.message };
      }

      if (r && r.ok) {
        cola.shift();
        liberarItem(item);
        subidasOk++;
        estadoRed = 'ok';
        sincronizarRestantes(r);
        continue;
      }

      const codigo = r && r.codigoError;

      if (codigo === 'LIMITE') {
        descartarRolloLleno(item.nombre);
        continue;
      }
      if (codigo === 'IMAGEN' || codigo === 'NOMBRE' || codigo === 'PETICION') {
        // Error definitivo para ESTA foto: reintentar no sirve.
        cola.shift();
        liberarItem(item);
        devolverDisparo(item.nombre);
        toast('Una foto no se pudo guardar: ' + (r.error || 'error desconocido'));
        continue;
      }
      if (codigo === 'CODIGO') {
        estadoRed = 'codigo';
        toast((r.error || 'Código incorrecto.') + ' Toca el aviso de arriba para reintentar.', 5000);
        break;
      }

      // RED, OCUPADO, INTERNO, CONFIG…: reintentos con espera creciente (1,5 s · 3 s · 6 s).
      item.intentos++;
      if (item.intentos <= MAX_REINTENTOS) {
        estadoRed = 'reintentando';
        pintarEstadoSubida();
        await esperar(1500 * Math.pow(2, item.intentos - 1));
        continue;
      }

      // Se agotaron los reintentos: la foto se queda en la cola y probamos más tarde.
      item.intentos = 0;
      estadoRed = navigator.onLine === false ? 'offline' : 'error';
      timerReintento = setTimeout(procesarCola, PAUSA_TRAS_FALLAR_MS);
      break;
    }
  } finally {
    subiendo = false;
    if (!cola.length && estadoRed !== 'codigo') estadoRed = 'ok';
    pintarEstadoSubida();
  }
}

async function subirItem(item) {
  const datos = {
    accion: 'subir',
    nombre: item.nombre,
    codigo: item.codigo,
    id: item.id,
    imagenBase64: await blobABase64(item.blob),
  };
  if (item.original) datos.originalBase64 = await blobABase64(item.original);
  return llamarApi(datos, TIMEOUT_SUBIDA_MS);
}

function liberarItem(item) {
  // Si no mostramos fotos, soltamos los blobs para no llenar la memoria.
  if (!MOSTRAR_FOTOS) item.blob = null;
  item.original = null;
}

function reintentarAhora() {
  if (!cola.length) return;
  if (estadoRed === 'codigo' || estadoRed === 'error' || estadoRed === 'offline') estadoRed = 'ok';
  cola.forEach((it) => { it.intentos = 0; });
  procesarCola();
}

/** El servidor dijo que el rollo de esta persona está lleno: se descartan sus pendientes. */
function descartarRolloLleno(nombre) {
  let descartadas = 0;
  for (let i = cola.length - 1; i >= 0; i--) {
    if (cola[i].nombre === nombre) {
      liberarItem(cola[i]);
      cola.splice(i, 1);
      descartadas++;
    }
  }
  if (nombre === estado.nombre) {
    estado.restantes = 0;
    estado.tomadas = estado.max;
    guardarCacheRollo();
    actualizarContador(true);
    actualizarBotonDisparo();
    if (estado.pantalla === 'camara') {
      terminarRollo(false, `Tu rollo ya estaba completo en el álbum (¿lo usaste en otro celular?). ` +
        `${descartadas === 1 ? 'La última foto no se guardó' : `Las últimas ${descartadas} fotos no se guardaron`}.`);
    }
  }
}

/**
 * Ajusta el contador con lo que dice el servidor (fuente de verdad), descontando
 * lo que todavía está en cola. Solo lo baja, nunca lo sube.
 */
function sincronizarRestantes(r) {
  if (!r || r.nombre !== estado.nombre || typeof r.restantes !== 'number') return;
  const calculado = Math.max(0, r.restantes - pendientesDe(estado.nombre));
  if (calculado < estado.restantes) {
    estado.restantes = calculado;
    estado.tomadas = estado.max - calculado;
    guardarCacheRollo();
    actualizarContador(true);
    actualizarBotonDisparo();
    if (calculado === 0 && estado.pantalla === 'camara' && !estado.bloqueado) terminarRollo(false);
  }
}

function pendientesDe(nombre) {
  let n = 0;
  for (const it of cola) if (it.nombre === nombre) n++;
  if (nombre === estado.nombre) n += procesando;
  return n;
}

function pintarEstadoSubida() {
  const pendientes = cola.length + procesando;
  let texto = '';
  let tipo = 'subiendo';

  if (estadoRed === 'codigo') {
    texto = `Código inválido · pendientes: ${pendientes} · toca para reintentar`;
    tipo = 'error';
  } else if (pendientes === 0) {
    texto = subidasOk ? 'Todo arriba ✓' : '';
    tipo = 'ok';
  } else if (estadoRed === 'offline') {
    texto = `Sin señal · pendientes: ${pendientes}`;
    tipo = 'error';
  } else if (estadoRed === 'error') {
    texto = `Pendientes: ${pendientes} · toca para reintentar`;
    tipo = 'error';
  } else if (estadoRed === 'reintentando') {
    texto = `Reintentando… pendientes: ${pendientes}`;
  } else {
    texto = pendientes === 1 ? 'Subiendo…' : `Subiendo… pendientes: ${pendientes}`;
  }

  // Indicador discreto en la cámara
  clearTimeout(timerOcultarEstado);
  if (texto) {
    el.estadoTexto.textContent = texto;
    el.estadoSubida.dataset.tipo = tipo;
    el.estadoSubida.hidden = false;
    if (pendientes === 0) timerOcultarEstado = setTimeout(() => { el.estadoSubida.hidden = true; }, 2500);
  } else {
    el.estadoSubida.hidden = true;
  }

  // Estado en la pantalla final
  el.finEstado.classList.remove('ok', 'error');
  if (pendientes > 0) {
    const fotos = pendientes === 1 ? '1 foto' : `${pendientes} fotos`;
    let extra = 'No cierres esta página hasta que termine.';
    if (estadoRed === 'offline') extra = 'Estás sin señal: se van a subir solas cuando vuelva internet. No cierres esta página.';
    else if (estadoRed === 'error' || estadoRed === 'codigo') extra = 'Hubo un problema, reintentaremos en unos segundos. No cierres esta página.';
    el.finEstado.textContent = `⏳ Revelando… faltan ${fotos} por subir. ${extra}`;
    if (estadoRed === 'offline' || estadoRed === 'error' || estadoRed === 'codigo') el.finEstado.classList.add('error');
  } else if (subidasOk > 0) {
    el.finEstado.textContent = MODO_DEMO
      ? '✓ Listo (modo demo: las fotos no se subieron a ningún lado).'
      : '✓ Todas tus fotos ya están en el álbum. Puedes cerrar esta página.';
    el.finEstado.classList.add('ok');
  } else {
    el.finEstado.textContent = '';
  }

  if (estado.pantalla === 'inicio') pintarResumenRollo();
}

function avisarAntesDeSalir(e) {
  if (cola.length || procesando) {
    e.preventDefault();
    e.returnValue = 'Todavía hay fotos subiéndose. Si sales ahora se pueden perder.';
    return e.returnValue;
  }
  return undefined;
}


/* ============================== API ============================== */

class ErrorRed extends Error {}

/**
 * POST a Apps Script con Content-Type text/plain → es una "petición simple"
 * y el navegador no hace preflight CORS (Apps Script no responde OPTIONS).
 */
async function llamarApi(datos, timeoutMs) {
  if (MODO_DEMO) return apiDemo(datos);

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(URL_SCRIPT.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(datos),
      redirect: 'follow',
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!resp.ok) throw new ErrorRed('HTTP ' + resp.status);
    const texto = await resp.text();
    try {
      return JSON.parse(texto);
    } catch (e) {
      throw new ErrorRed('El servidor no respondió JSON (¿la app web está publicada con acceso "Cualquier persona"?)');
    }
  } catch (err) {
    if (err instanceof ErrorRed) throw err;
    throw new ErrorRed(err && err.name === 'AbortError' ? 'El servidor se demoró demasiado' : 'Sin conexión con el servidor');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Backend falso para probar sin Apps Script (URL_SCRIPT vacía). */
async function apiDemo(datos) {
  await esperar(250 + Math.random() * 450);
  if (navigator.onLine === false) throw new ErrorRed('Sin conexión');

  if (datos.accion === 'config') return { ok: true, maxFotos: MAX_FOTOS, requiereCodigo: false };

  const nombre = normalizarNombre(datos.nombre);
  if (!nombre) return { ok: false, codigoError: 'NOMBRE', error: 'Escribe tu nombre para cargar el rollo.' };
  const clave = 'camara:demo:' + nombre;
  let total = parseInt(leerLS(clave) || '0', 10) || 0;

  if (datos.accion === 'contar') {
    return { ok: true, nombre, total, restantes: Math.max(0, MAX_FOTOS - total), max: MAX_FOTOS };
  }
  if (datos.accion === 'subir') {
    if (total >= MAX_FOTOS) {
      return { ok: false, codigoError: 'LIMITE', error: 'Se acabó tu rollo.', nombre, restantes: 0 };
    }
    total++;
    guardarLS(clave, String(total));
    return { ok: true, nombre, numero: total, total, restantes: MAX_FOTOS - total };
  }
  return { ok: false, codigoError: 'PETICION', error: 'Acción desconocida' };
}


/* ============================== UTILIDADES ============================== */

/** Misma normalización que Code.gs: "  maría   JOSÉ " → "María José". */
function normalizarNombre(texto) {
  let s = String(texto || '').normalize('NFC');
  s = s.replace(/[’‘`´]/g, "'");
  s = s.replace(/[^\p{L}\p{M}\p{N} '.\-]/gu, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/^[\s'.\-]+|[\s'.\-]+$/g, '');
  s = s.toLowerCase().replace(/(^|[\s'.\-])(\p{L})/gu, (m, sep, letra) => sep + letra.toUpperCase());
  s = Array.from(s).slice(0, 40).join('').trim();
  return /\p{L}/u.test(s) ? s : '';
}

function mostrarPantalla(nombre) {
  // Al salir de la portada agregamos una entrada al historial: así el "atrás"
  // del celular vuelve a la portada en vez de cerrar la página.
  if (nombre !== 'inicio' && !(history.state && history.state.camara)) {
    try { history.pushState({ camara: true }, ''); } catch (e) { /* */ }
  }
  estado.pantalla = nombre;
  document.body.dataset.pantalla = nombre;
  el.inicio.classList.toggle('activa', nombre === 'inicio');
  el.camara.classList.toggle('activa', nombre === 'camara');
  el.fin.classList.toggle('activa', nombre === 'fin');
  actualizarBotonDisparo();
}

function mostrarCampoCodigo() {
  estado.requiereCodigo = true;
  el.campoCodigo.hidden = false;
}

function mostrarMsgInicio(texto) {
  el.msgInicio.textContent = texto;
}

let timerToast = null;
function toast(texto, ms = 3200) {
  el.toast.textContent = texto;
  el.toast.classList.add('visible');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => el.toast.classList.remove('visible'), ms);
}

function pedirPantallaCompleta() {
  if (!PANTALLA_COMPLETA) return;
  try {
    if (!window.matchMedia('(pointer: coarse)').matches) return; // solo en pantallas táctiles
    const raiz = document.documentElement;
    const pedir = raiz.requestFullscreen || raiz.webkitRequestFullscreen;
    if (!pedir || document.fullscreenElement || document.webkitFullscreenElement) return;
    const p = pedir.call(raiz, { navigationUI: 'hide' });
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* el iPhone no lo permite: no pasa nada */ }
}

function salirPantallaCompleta() {
  try {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
  } catch (e) { /* */ }
}

function canvasABlob(lienzo, calidad) {
  return new Promise((resolve, reject) => {
    lienzo.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar el JPEG'))), 'image/jpeg', calidad);
  });
}

function blobABase64(blob) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result).split(',')[1] || '');
    lector.onerror = () => reject(lector.error);
    lector.readAsDataURL(blob);
  });
}

function siguienteCuadro() {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 30)));
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nuevoId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function leerLS(clave) {
  try { return localStorage.getItem(clave); } catch (e) { return null; }
}

function guardarLS(clave, valor) {
  try { localStorage.setItem(clave, valor); } catch (e) { /* modo privado, etc. */ }
}

function claveCache(nombre) {
  return 'camara:tomadas:' + nombre;
}

function guardarCacheRollo() {
  if (estado.nombre) guardarLS(claveCache(estado.nombre), String(estado.tomadas));
}

function leerCacheRollo(nombre) {
  const v = leerLS(claveCache(normalizarNombre(nombre)));
  return v === null ? null : (parseInt(v, 10) || 0);
}


init();
