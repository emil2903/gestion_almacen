// ============================================================================
// SISTEMA INTEGRAL DE ALMACÉN (Google Sheets + SAP_Hoy + NP + Bot de Telegram)
// ============================================================================
// Instrucciones:
// 1. Pegar este código en Extensiones -> Apps Script de tu hoja INVENTARIO.
// 2. Completar las constantes de la Sección 1 (NUNCA subir credenciales reales a GitHub).
// 3. Ejecutar probarNP() para autorizar permisos sobre la hoja NP.
// 4. Implementar como Aplicación Web y ejecutar activarWebhook().
// ============================================================================

// =========================================================
// 1. CONFIGURACIÓN PRINCIPAL
// =========================================================
const TOKEN = 'PEGA_AQUI_TU_TOKEN_DE_BOTFATHER';
const WEB_APP_URL = 'PEGA_AQUI_LA_URL_DE_TU_WEB_APP';
// Lista de chat_id permitidos (ej. [123456789, -100987654321]).
// Usa /id en Telegram para obtenerlos. Vacío [] permite acceso a cualquiera (NO recomendado en producción).
const CHATS_AUTORIZADOS = [];
const ZONA_HORARIA = 'America/Lima';

// Columnas del CSV del ERP (reporte ALM020) en la pestaña SAP_Hoy
const COL_SAP_CODIGO = 'D';       // ItemCode1 (8 dígitos)
const COL_SAP_COD_ANT = 'E';      // SWW1 (Cod. Anterior)
const COL_SAP_DESCRIPCION = 'F';  // ItemName1
const COL_SAP_UNIDAD = 'G';       // Unidad
const COL_SAP_ALMACEN = 'J';      // WhsCode1 (13 PRINC, 14 AMPI, 17 PROCE, 19 RESUM, 22 DESEC)
const COL_SAP_STOCK = 'K';        // SALDOFINAL1 (NO usar L Textbox110)
const FILA_INICIO_SAP = 2;

// Opcional: dejar [] para sumar todos los almacenes presentes en SAP_Hoy
// o restringir por prefijo, ej. ['13', '14', '17', '19', '22']
const ALMACENES_VALIDOS = [];

// Nombres de pestañas en INVENTARIO
const HOJA_INVENTARIO = 'Inventario';
const HOJA_SAP = 'SAP_Hoy';
const HOJA_SIN_STOCK = 'Sin_Stock';
const HOJA_HISTORIAL = 'Historial';
const HOJA_CARGA = 'Carga_Ubicaciones';

// === CONFIGURACIÓN DE NP PENDIENTES (PROYECTO 2) ===
// Pega el ID de tu archivo "NP" (entre /d/ y /edit en su URL).
// Si prefieres usar una pestaña llamada "NP" dentro del mismo archivo INVENTARIO, deja ''.
const NP_SHEET_ID = 'PEGA_AQUI_EL_ID_DE_TU_HOJA_NP';
const NP_HOJA_NOMBRE = 'Pedidos_ETNA_2026-12-23 (1)'; // Si no existe ese nombre, usa automáticamente la 1ra pestaña
const COL_NP_NRO = 'A';
const COL_NP_ESTADO = 'H';
const COL_NP_CODIGO = 'I';
const COL_NP_DESC = 'J';
const COL_NP_CANT = 'M';
const COL_NP_UND = 'N';
const COL_NP_ATENDIDO = 'O';
const COL_NP_DESPACHO = 'P';

// false = formato compacto ("⏳ Pendiente NP: X UND (Aprob.: Y | Reg.: Z)")
// true  = formato detallado (añade Check DESPACHO, lista de NPs y Libre estimado)
const MOSTRAR_DETALLE_NP = false;

// =========================================================
// 2. MENÚ EN GOOGLE SHEETS
// =========================================================
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('📦 Almacén')
    .addItem('🔄 Sincronizar con SAP_Hoy', 'sincronizarDesdeSap')
    .addItem('📥 Cargar ubicaciones masivas', 'importarUbicacionesDesdeCarga')
    .addItem('🧹 Limpiar pestaña SAP_Hoy', 'limpiarSapHoy')
    .addToUi();
}

// =========================================================
// 3. SINCRONIZACIÓN DIARIA: SAP_Hoy -> Inventario
//    - Agrega códigos nuevos (stock > 0)
//    - Actualiza stock si sube o baja
//    - Borra los que quedaron sin stock y los respalda en Sin_Stock
//    - Recupera Ubicacion y Caja si un código agotado regresa
//    - Mantiene intactas Ubicacion, Caja, Actualizado y Usuario
// =========================================================
function sincronizarDesdeSap() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaInv = ss.getSheetByName(HOJA_INVENTARIO);
  const hojaSap = ss.getSheetByName(HOJA_SAP);

  if (!hojaInv) {
    ui.alert(`No existe la pestaña "${HOJA_INVENTARIO}".`);
    return;
  }
  if (!hojaSap || hojaSap.getLastRow() < FILA_INICIO_SAP) {
    ui.alert(`"${HOJA_SAP}" no tiene datos a partir de la fila ${FILA_INICIO_SAP}.`);
    return;
  }

  const idxCod = letraAIndice(COL_SAP_CODIGO);
  const idxCodAnt = letraAIndice(COL_SAP_COD_ANT);
  const idxDesc = letraAIndice(COL_SAP_DESCRIPCION);
  const idxUnidad = letraAIndice(COL_SAP_UNIDAD);
  const idxAlm = letraAIndice(COL_SAP_ALMACEN);
  const idxStock = letraAIndice(COL_SAP_STOCK);

  const minIdx = Math.min(idxCod, idxCodAnt, idxDesc, idxUnidad, idxAlm, idxStock);
  const maxIdx = Math.max(idxCod, idxCodAnt, idxDesc, idxUnidad, idxAlm, idxStock);
  const ultimaFilaSap = hojaSap.getLastRow();

  if (hojaSap.getLastColumn() <= maxIdx) {
    ui.alert(`"${HOJA_SAP}" tiene menos columnas de las esperadas (revisa COL_SAP_*).`);
    return;
  }

  // Lectura optimizada: solo rango necesario (ej. D:K)
  const numFilasSap = ultimaFilaSap - FILA_INICIO_SAP + 1;
  const numColsSap = maxIdx - minIdx + 1;
  const datosSap = hojaSap.getRange(FILA_INICIO_SAP, minIdx + 1, numFilasSap, numColsSap).getValues();

  const rCod = idxCod - minIdx;
  const rCodAnt = idxCodAnt - minIdx;
  const rDesc = idxDesc - minIdx;
  const rUnidad = idxUnidad - minIdx;
  const rAlm = idxAlm - minIdx;
  const rStock = idxStock - minIdx;

  // 1) Agrupar SAP_Hoy por código único sumando SALDOFINAL1 por almacén
  const mapaSap = new Map();
  for (let i = 0; i < datosSap.length; i++) {
    const fila = datosSap[i];
    const cod = normalizarCodigo(fila[rCod]);
    if (!cod || !/\d/.test(cod) || cod.toLowerCase().includes('total')) continue;

    const alm = String(fila[rAlm] ?? '').trim();
    if (ALMACENES_VALIDOS.length > 0) {
      const prefijo = alm.split(/\s+/)[0];
      if (!ALMACENES_VALIDOS.includes(prefijo)) continue;
    }

    const codAnt = normalizarCodigo(fila[rCodAnt]);
    const desc = String(fila[rDesc] ?? '').trim();
    const unidad = String(fila[rUnidad] ?? '').trim();
    const stock = parsearNumero(fila[rStock]);

    let reg = mapaSap.get(cod);
    if (!reg) {
      reg = { codAnt: codAnt, desc: desc, unidad: unidad, stock: 0, porAlmacen: {} };
      mapaSap.set(cod, reg);
    } else {
      if (!reg.codAnt && codAnt) reg.codAnt = codAnt;
      if (!reg.desc && desc) reg.desc = desc;
      if (!reg.unidad && unidad) reg.unidad = unidad;
    }

    reg.stock = redondear(reg.stock + stock);
    if (alm && stock !== 0) {
      reg.porAlmacen[alm] = redondear((reg.porAlmacen[alm] || 0) + stock);
    }
  }

  if (mapaSap.size === 0) {
    ui.alert('No se detectaron códigos válidos en SAP_Hoy. No se modificó Inventario.');
    return;
  }

  // 2) Cargar ubicaciones respaldadas en Sin_Stock
  const mapaGuardados = new Map();
  const hojaSinStock = ss.getSheetByName(HOJA_SIN_STOCK);
  if (hojaSinStock && hojaSinStock.getLastRow() > 1) {
    const datosGuardados = hojaSinStock.getRange(2, 1, hojaSinStock.getLastRow() - 1, 7).getValues();
    for (let i = 0; i < datosGuardados.length; i++) {
      const codG = normalizarCodigo(datosGuardados[i][0]);
      if (!codG) continue;
      const ubicG = String(datosGuardados[i][3] ?? '').trim();
      const cajaG = String(datosGuardados[i][4] ?? '').trim();
      if (ubicG || cajaG || !mapaGuardados.has(codG)) {
        mapaGuardados.set(codG, { ubic: ubicG, caja: cajaG });
      }
    }
  }

  // 3) Asegurar encabezados en Inventario (A:J) y comparar con SAP_Hoy
  const encabezadosInv = [
    'Codigo', 'Descripcion', 'Ubicacion', 'Caja', 'Actualizado',
    'Usuario', 'Stock', 'Cod_Anterior', 'Unidad', 'Stock_Almacen'
  ];
  hojaInv.getRange(1, 1, 1, 10).setValues([encabezadosInv]);

  const ultimaFilaInv = hojaInv.getLastRow();
  const datosInv = ultimaFilaInv > 1
    ? hojaInv.getRange(2, 1, ultimaFilaInv - 1, 10).getValues()
    : [];

  const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
  const nuevasFilas = [];
  const bajas = [];
  const vistos = new Set();

  let subieron = 0, bajaron = 0, inicializados = 0, eliminados = 0;
  let sinCambios = 0, agregados = 0, recuperados = 0;

  for (let i = 0; i < datosInv.length; i++) {
    const fila = datosInv[i];
    const cod = normalizarCodigo(fila[0]);
    if (!cod) continue;

    const descActual = String(fila[1] ?? '').trim();
    const ubic = String(fila[2] ?? '').trim();
    const caja = String(fila[3] ?? '').trim();
    const actualizado = fila[4] ?? '';
    const usuario = fila[5] ?? '';
    const teniaStock = fila[6] !== '' && fila[6] !== null && fila[6] !== undefined;
    const stockActual = redondear(parsearNumero(fila[6]));
    const codAntActual = normalizarCodigo(fila[7]);
    const unidadActual = String(fila[8] ?? '').trim();

    const infoSap = mapaSap.get(cod);

    if (infoSap && infoSap.stock > 0) {
      const nuevoStock = redondear(infoSap.stock);
      if (!teniaStock) inicializados++;
      else if (nuevoStock > stockActual) subieron++;
      else if (nuevoStock < stockActual) bajaron++;
      else sinCambios++;

      nuevasFilas.push([
        cod,
        descActual || infoSap.desc,
        ubic,
        caja,
        actualizado,
        usuario,
        nuevoStock,
        infoSap.codAnt || codAntActual,
        infoSap.unidad || unidadActual,
        formatearAlmacenes(infoSap.porAlmacen)
      ]);
      vistos.add(cod);
    } else {
      eliminados++;
      bajas.push([cod, descActual, stockActual, ubic, caja, fecha, codAntActual]);
    }
  }

  // 4) Agregar códigos nuevos presentes hoy con stock > 0
  for (const [cod, info] of mapaSap.entries()) {
    if (info.stock > 0 && !vistos.has(cod)) {
      const previo = mapaGuardados.get(cod);
      const ubic = previo ? previo.ubic : '';
      const caja = previo ? previo.caja : '';
      const etiqueta = (previo && (ubic || caja)) ? 'SAP (recup.)' : 'SAP (nuevo)';
      if (previo && (ubic || caja)) recuperados++;

      nuevasFilas.push([
        cod, info.desc, ubic, caja, fecha, etiqueta,
        redondear(info.stock), info.codAnt, info.unidad,
        formatearAlmacenes(info.porAlmacen)
      ]);
      agregados++;
    }
  }

  const totalCambios = agregados + subieron + bajaron + inicializados + eliminados;
  if (totalCambios === 0) {
    ui.alert('Todo ya está actualizado. No hay cambios respecto a SAP_Hoy.');
    return;
  }

  const resumen =
    `Cambios detectados respecto a SAP_Hoy:\n\n` +
    `🆕 Códigos nuevos a agregar: ${agregados}` + (recuperados > 0 ? ` (${recuperados} con ubicación recuperada)` : '') + `\n` +
    `📈 Stock subió: ${subieron}\n` +
    `📉 Stock bajó: ${bajaron}\n` +
    (inicializados > 0 ? `🔄 Stock inicializado: ${inicializados}\n` : '') +
    `🗑️ Filas a borrar (sin stock hoy): ${eliminados}\n` +
    `⏸️ Sin cambios: ${sinCambios}\n` +
    (eliminados > 0 ? `\n(Las filas borradas se respaldan en ${HOJA_SIN_STOCK} para conservar su ubicación.)` : '') +
    `\n\n¿Aplicar cambios en "${HOJA_INVENTARIO}"?`;

  if (ui.alert('Confirmar sincronización', resumen, ui.ButtonSet.YES_NO) !== ui.Button.YES) {
    ui.alert('Cancelado. No se modificó ningún dato.');
    return;
  }

  // 5) Escritura masiva (segura y preservando formato texto en códigos)
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (ultimaFilaInv > 1) {
      hojaInv.getRange(2, 1, ultimaFilaInv - 1, 10).clearContent();
    }
    if (nuevasFilas.length > 0) {
      hojaInv.getRange(2, 1, nuevasFilas.length, 1).setNumberFormat('@');
      hojaInv.getRange(2, 7, nuevasFilas.length, 1).setNumberFormat('0.####');
      hojaInv.getRange(2, 8, nuevasFilas.length, 1).setNumberFormat('@');
      hojaInv.getRange(2, 1, nuevasFilas.length, 10).setValues(nuevasFilas);
    }

    if (bajas.length > 0) {
      let dest = ss.getSheetByName(HOJA_SIN_STOCK);
      if (!dest) {
        dest = ss.insertSheet(HOJA_SIN_STOCK);
        dest.getRange(1, 1, 1, 7).setValues([[
          'Codigo', 'Descripcion', 'Ultimo_Stock', 'Ubicacion', 'Caja', 'Fecha_Baja', 'Cod_Anterior'
        ]]);
      }
      const fIni = dest.getLastRow() + 1;
      dest.getRange(fIni, 1, bajas.length, 1).setNumberFormat('@');
      dest.getRange(fIni, 7, bajas.length, 1).setNumberFormat('@');
      dest.getRange(fIni, 1, bajas.length, 7).setValues(bajas);
    }
  } finally {
    lock.releaseLock();
  }

  SpreadsheetApp.flush();
  ui.alert('✅ Listo', `Inventario actualizado.\nCódigos activos con stock > 0: ${nuevasFilas.length}`, ui.ButtonSet.OK);
}

// =========================================================
// 3B. CARGA MASIVA DE UBICACIONES DESDE Carga_Ubicaciones
// =========================================================
function importarUbicacionesDesdeCarga() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let hojaCarga = ss.getSheetByName(HOJA_CARGA);
  if (!hojaCarga) {
    hojaCarga = ss.insertSheet(HOJA_CARGA);
    hojaCarga.getRange('A:A').setNumberFormat('@');
    hojaCarga.getRange(1, 1, 1, 3).setValues([['Codigo', 'Ubicacion', 'Caja']]);
    ui.alert(
      `Se creó la pestaña "${HOJA_CARGA}".\n\n` +
      `Pega tu lista desde la fila 2 (A=Codigo, B=Ubicacion, C=Caja opcional) ` +
      `y vuelve a ejecutar esta opción.`
    );
    return;
  }

  const lastRowCarga = hojaCarga.getLastRow();
  const lastColCarga = hojaCarga.getLastColumn();
  if (lastRowCarga < 2 || lastColCarga < 2) {
    ui.alert(`"${HOJA_CARGA}" necesita al menos A=Codigo y B=Ubicacion con datos desde la fila 2.`);
    return;
  }

  const hojaInv = ss.getSheetByName(HOJA_INVENTARIO);
  if (!hojaInv || hojaInv.getLastRow() < 2) {
    ui.alert(`"${HOJA_INVENTARIO}" está vacía. Primero ejecuta "Sincronizar con SAP_Hoy".`);
    return;
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const colsALeer = Math.min(3, lastColCarga);
    const datosCarga = hojaCarga.getRange(2, 1, lastRowCarga - 1, colsALeer).getValues();
    const lastRowInv = hojaInv.getLastRow();
    const datosInv = hojaInv.getRange(1, 1, lastRowInv, 10).getValues();

    let hojaSin = ss.getSheetByName(HOJA_SIN_STOCK);
    const codigosSinStock = new Set();
    if (hojaSin && hojaSin.getLastRow() > 1) {
      const colASin = hojaSin.getRange(2, 1, hojaSin.getLastRow() - 1, 1).getValues();
      colASin.forEach(r => {
        const c = normalizarCodigo(r[0]).toUpperCase();
        if (c) codigosSinStock.add(c);
      });
    }

    const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
    const nuevasSinStock = [];
    let actualizados = 0, yaTenian = 0, ambiguos = 0, sinStockGuardados = 0, yaEnSinStock = 0;

    for (let r = 0; r < datosCarga.length; r++) {
      const cod = normalizarCodigo(datosCarga[r][0]).toUpperCase();
      const ubicRaw = String(datosCarga[r][1] ?? '').trim().toUpperCase();
      const caja = colsALeer >= 3 ? String(datosCarga[r][2] ?? '').trim().toUpperCase() : '';
      const ubic = (ubicRaw === '#N/D' || ubicRaw === '#N/A') ? '' : ubicRaw;
      if (!cod || (!ubic && !caja)) continue;

      const indices = buscarIndicesPorCodigo(datosInv, cod);
      if (indices.length === 0) {
        if (!codigosSinStock.has(cod)) {
          nuevasSinStock.push([cod, '', 0, ubic, caja, fecha, cod.length === 8 ? '' : cod]);
          codigosSinStock.add(cod);
          sinStockGuardados++;
        } else {
          yaEnSinStock++;
        }
        continue;
      }

      const unicos = [...new Set(indices.map(i => normalizarCodigo(datosInv[i][0])))];
      if (unicos.length > 1) { ambiguos++; continue; }

      const i = indices[0];
      let cambio = false;
      if (ubic && !String(datosInv[i][2] ?? '').trim()) { datosInv[i][2] = ubic; cambio = true; }
      if (caja && !String(datosInv[i][3] ?? '').trim()) { datosInv[i][3] = caja; cambio = true; }

      if (cambio) {
        datosInv[i][4] = fecha;
        datosInv[i][5] = 'Carga masiva';
        actualizados++;
      } else {
        yaTenian++;
      }
    }

    if (actualizados + sinStockGuardados === 0) {
      ui.alert(
        `No hay ubicaciones nuevas por cargar.\n` +
        `• Ya tenían ubicación: ${yaTenian}\n` +
        `• Ya estaban en ${HOJA_SIN_STOCK}: ${yaEnSinStock}\n` +
        `• Ambiguos (usa 8 dígitos): ${ambiguos}`
      );
      return;
    }

    const resumen =
      `Resumen de "${HOJA_CARGA}":\n\n` +
      `✅ A cargar en ${HOJA_INVENTARIO}: ${actualizados}\n` +
      `⏭️ Omitidos (ya tenían ubicación/caja): ${yaTenian}\n` +
      `📦 A respaldar en ${HOJA_SIN_STOCK} (sin stock hoy): ${sinStockGuardados}\n` +
      (yaEnSinStock > 0 ? `ℹ️ Ya en ${HOJA_SIN_STOCK}: ${yaEnSinStock}\n` : '') +
      (ambiguos > 0 ? `⚠️ Ambiguos (revisar con 8 dígitos): ${ambiguos}\n` : '') +
      `\n¿Aplicar cambios?`;

    if (ui.alert('Confirmar carga masiva', resumen, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

    const bloqueCF = datosInv.slice(1).map(row => [row[2], row[3], row[4], row[5]]);
    hojaInv.getRange(2, 3, bloqueCF.length, 4).setValues(bloqueCF);

    if (nuevasSinStock.length > 0) {
      if (!hojaSin) {
        hojaSin = ss.insertSheet(HOJA_SIN_STOCK);
        hojaSin.getRange(1, 1, 1, 7).setValues([[
          'Codigo', 'Descripcion', 'Ultimo_Stock', 'Ubicacion', 'Caja', 'Fecha_Baja', 'Cod_Anterior'
        ]]);
      }
      const fIni = hojaSin.getLastRow() + 1;
      hojaSin.getRange(fIni, 1, nuevasSinStock.length, 1).setNumberFormat('@');
      hojaSin.getRange(fIni, 7, nuevasSinStock.length, 1).setNumberFormat('@');
      hojaSin.getRange(fIni, 1, nuevasSinStock.length, 7).setValues(nuevasSinStock);
    }

    SpreadsheetApp.flush();
    ui.alert('✅ Listo', `Cargadas en ${HOJA_INVENTARIO}: ${actualizados}\nRespaldadas en ${HOJA_SIN_STOCK}: ${sinStockGuardados}`, ui.ButtonSet.OK);
  } finally {
    lock.releaseLock();
  }
}

function limpiarSapHoy() {
  const ui = SpreadsheetApp.getUi();
  const hojaSap = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_SAP);
  if (!hojaSap) return;
  if (ui.alert('Limpiar SAP_Hoy', '¿Vaciar todo el contenido de SAP_Hoy?', ui.ButtonSet.YES_NO) === ui.Button.YES) {
    hojaSap.clearContents();
  }
}

// =========================================================
// 4. WEBHOOK Y BOT DE TELEGRAM
// =========================================================
function doGet() {
  return ContentService.createTextOutput('OK - Bot de Almacén activo');
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) return;
    const data = JSON.parse(e.postData.contents);
    const msg = data.message;
    if (!msg || !msg.text) return;

    const chatId = msg.chat.id;
    const esPrivado = msg.chat.type === 'private';
    const usuario = msg.from.first_name || msg.from.username || 'Usuario';
    const texto = msg.text.trim();

    if (CHATS_AUTORIZADOS.length > 0 && !CHATS_AUTORIZADOS.includes(chatId)) {
      enviarMensaje(chatId, `⛔ Sin acceso. Tu ID de chat es: <code>${chatId}</code>`);
      return;
    }

    if (texto === '/id') {
      enviarMensaje(chatId, `🆔 ID de este chat: <code>${chatId}</code>`);
      return;
    }

    // 1) Búsqueda directa: 8 dígitos siempre responde
    if (/^\d{8}$/.test(texto)) {
      buscarCodigo(chatId, texto, true);
      return;
    }
    // Código corto (3-7 dígitos) o alfanumérico con dígito (ej. SWW1: 4P055)
    if (/^(?=.*\d)[A-Za-z0-9\-]{3,10}$/.test(texto)) {
      buscarCodigo(chatId, texto, esPrivado);
      return;
    }

    // Búsqueda explícita: /b 4P055 o /b 719
    const matchBuscar = texto.match(/^\/b\s+([A-Za-z0-9\-]+)$/i);
    if (matchBuscar) {
      buscarCodigo(chatId, matchBuscar[1], true);
      return;
    }

    // 2) Mover 1 ítem: /m 60028209 PSJ1-I-01-2 | CAJA-1
    const matchMover = texto.match(/^\/(?:mover|m|u)\s+([A-Za-z0-9\-]+)\s+([^\s|]+)(?:\s*\|\s*(.+))?$/i);
    if (matchMover) {
      const caja = matchMover[3] ? matchMover[3].trim().toUpperCase() : null;
      actualizarUbicacion(chatId, matchMover[1], matchMover[2].toUpperCase(), caja, usuario);
      return;
    }

    // 3) Mover varios códigos juntos: /mlote PSJ1-D-04-2 12385 10729 4P055
    const matchLote = texto.match(/^\/mlote\s+([^\s|]+)\s+(.+)$/i);
    if (matchLote) {
      moverLote(chatId, matchLote[1].toUpperCase(), matchLote[2], usuario);
      return;
    }

    // 4) Asignar caja/pallet a varios códigos: /caja PALLET-PSJ1-01 12141 810 13916
    const matchAsignarCaja = texto.match(/^\/caja\s+([^\s|]+)\s+(.+)$/i);
    if (matchAsignarCaja) {
      asignarCaja(chatId, matchAsignarCaja[1].toUpperCase(), matchAsignarCaja[2], usuario);
      return;
    }

    // 5) Mover caja/pallet completa: /mcaja PALLET-PSJ1-01 PSJ2-I-02-3
    const matchMoverCaja = texto.match(/^\/mcaja\s+([^\s|]+)\s+([^\s|]+)$/i);
    if (matchMoverCaja) {
      moverCajaCompleta(chatId, matchMoverCaja[1].toUpperCase(), matchMoverCaja[2].toUpperCase(), usuario);
      return;
    }

    // 6) Consultar contenido de estantería o caja
    const matchEstante = texto.match(/^\/estante\s+([^\s|]+)$/i);
    if (matchEstante) {
      buscarPorColumna(chatId, 2, matchEstante[1].toUpperCase(), 'Ubicación');
      return;
    }
    const matchVerCaja = texto.match(/^\/vercaja\s+([^\s|]+)$/i);
    if (matchVerCaja) {
      buscarPorColumna(chatId, 3, matchVerCaja[1].toUpperCase(), 'Caja');
      return;
    }

    // 7) Registrar ítem nuevo: /nuevo 60099999 19-F-1-5 Botin T.8 | CAJA-1
    const matchNuevo = texto.match(/^\/nuevo\s+([A-Za-z0-9\-]+)\s+([^\s|]+)\s+([^|]+)(?:\|\s*(.+))?$/i);
    if (matchNuevo) {
      const caja = matchNuevo[4] ? matchNuevo[4].trim().toUpperCase() : '';
      agregarCodigo(chatId, matchNuevo[1].toUpperCase(), matchNuevo[2].toUpperCase(), matchNuevo[3].trim(), caja, usuario);
      return;
    }

    // 8) Ver resumen de NPs pendientes por sistema: /np
    if (texto === '/np') {
      enviarResumenNP(chatId);
      return;
    }

    if (texto === '/start' || texto === '/ayuda') {
      enviarMensaje(
        chatId,
        '📦 <b>Bot de Ubicaciones — Almacén</b>\n\n' +
        '• <b>Buscar ítem:</b> envía código de 8 dígitos (<code>60028209</code>), código anterior (<code>32069</code>, <code>4P055</code>), dígitos finales (<code>719</code>) o <code>/b código</code>\n' +
        '• <b>Mover 1 ítem:</b> <code>/m 60028209 PSJ1-I-01-2</code>\n' +
        '  <i>Con caja/pallet:</i> <code>/m 60028209 PSJ1-I-01-2 | CAJA-1</code>\n' +
        '• <b>Mover lote:</b> <code>/mlote PSJ1-D-04-2 12385 10729 4P055</code>\n' +
        '• <b>Agrupar en caja:</b> <code>/caja CAJA-SELLOS-1 12141 810 13916</code>\n' +
        '• <b>Mover caja completa:</b> <code>/mcaja CAJA-SELLOS-1 19-F-2-4</code>\n' +
        '• <b>Ver estante / caja:</b> <code>/estante PSJ1-D-04-2</code> | <code>/vercaja CAJA-SELLOS-1</code>\n' +
        '• <b>Ver NPs pendientes:</b> <code>/np</code>\n' +
        '• <b>Registrar nuevo:</b> <code>/nuevo 60099999 19-F-1-5 Descripción | CAJA-1</code>'
      );
    }
  } catch (err) {
    Logger.log(err);
  }
}

// Prioridad: 1) Codigo exacto (col A) -> 2) Cod_Anterior exacto (col H) -> 3) Sufijo de 8 dígitos
function buscarIndicesPorCodigo(datos, consulta) {
  const cQ = String(consulta).trim().toUpperCase();
  const exactos = [];
  const porCodAnt = [];
  const porSufijo = [];
  const esSoloDigitos = /^\d+$/.test(cQ);
  const numQ = esSoloDigitos ? Number(cQ) : NaN;

  for (let i = 1; i < datos.length; i++) {
    const cH = normalizarCodigo(datos[i][0]).toUpperCase();
    const cAnt = normalizarCodigo(datos[i][7]).toUpperCase();
    if (!cH) continue;

    if (cH === cQ) {
      exactos.push(i);
    } else if (cAnt && cAnt === cQ) {
      porCodAnt.push(i);
    } else if (esSoloDigitos && cQ.length <= 5 && cH.length === 8 && /^\d+$/.test(cH) && Number(cH.slice(3)) === numQ) {
      porSufijo.push(i);
    }
  }

  if (exactos.length > 0) return exactos;
  if (porCodAnt.length > 0) return porCodAnt;
  return porSufijo;
}

function buscarCodigo(chatId, consulta, responderSiNoExiste) {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_INVENTARIO);
  const lastRow = hoja.getLastRow();
  const resNP = leerPendientesNP();

  if (lastRow < 2) {
    if (responderSiNoExiste) enviarMensaje(chatId, '📭 La pestaña <b>Inventario</b> todavía está vacía.');
    return;
  }

  const datos = hoja.getRange(1, 1, lastRow, 10).getValues();
  const indices = buscarIndicesPorCodigo(datos, consulta);

  if (indices.length === 0) {
    if (responderSiNoExiste) {
      const clave = normalizarCodigo(consulta).toUpperCase();
      const npSolo = resNP.mapa ? resNP.mapa.get(clave) : null;
      if (npSolo) {
        enviarMensaje(
          chatId,
          `⚠️ Código <code>${escaparHtml(clave)}</code> sin stock actual en <b>Inventario</b>\n` +
          `📝 <b>Ítem:</b> ${escaparHtml(npSolo.desc || 'Sin descripción')}\n` +
          formatearBloqueNP(npSolo, 0)
        );
        return;
      }
      const tip = String(consulta).includes('-')
        ? `\nSi buscas una estantería usa: <code>/estante ${escaparHtml(consulta.toUpperCase())}</code>`
        : `\nPara crearlo: <code>/nuevo ${escaparHtml(consulta)} UBICACION Descripción</code>`;
      enviarMensaje(chatId, `❌ Código <code>${escaparHtml(consulta)}</code> no encontrado (sin stock o no existe).` + tip);
    }
    return;
  }

  const bloques = indices.slice(0, 10).map(i => {
    const codReal = normalizarCodigo(datos[i][0]).toUpperCase();
    const codAntTxt = datos[i][7] ? ` (Ant.: <code>${escaparHtml(datos[i][7])}</code>)` : '';
    const cajaTxt = datos[i][3] ? `\n📦 <b>Caja:</b> <code>${escaparHtml(datos[i][3])}</code>` : '';
    const unidad = datos[i][8] ? ` ${escaparHtml(datos[i][8])}` : '';
    const tieneStock = datos[i][6] !== '' && datos[i][6] !== null && datos[i][6] !== undefined;
    const stockNum = parsearNumero(datos[i][6]);
    const stockTxt = tieneStock ? `\n📊 <b>Stock:</b> ${escaparHtml(datos[i][6])}${unidad}` : '';
    const almTxt = datos[i][9] ? `\n🏬 <b>Almacén:</b> ${escaparHtml(datos[i][9])}` : '';

    let npTxt = '';
    if (resNP.error) {
      npTxt = `\n<i>(⚠️ No se pudo leer NP: ${escaparHtml(resNP.error)})</i>`;
    } else if (resNP.mapa && resNP.mapa.has(codReal)) {
      npTxt = '\n' + formatearBloqueNP(resNP.mapa.get(codReal), tieneStock ? stockNum : null);
    }

    return (
      `🔖 <b>Código:</b> <code>${escaparHtml(datos[i][0])}</code>${codAntTxt}\n` +
      `📝 <b>Ítem:</b> ${escaparHtml(datos[i][1] || 'Sin descripción')}\n` +
      `📍 <b>Ubicación:</b> <b>${escaparHtml(datos[i][2] || 'Sin asignar')}</b>` +
      cajaTxt + stockTxt + npTxt + almTxt +
      `\n🕒 <b>Últ. cambio:</b> ${escaparHtml(formatearFecha(datos[i][4]))} (${escaparHtml(datos[i][5] || '-')})`
    );
  });

  if (indices.length > 10) {
    bloques.push(`<i>…y ${indices.length - 10} coincidencia(s) más. Escribe el código de 8 dígitos.</i>`);
  }
  enviarMensaje(chatId, bloques.join('\n\n'));
}

function actualizarUbicacion(chatId, consulta, nuevaUbicacion, nuevaCaja, usuario) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    enviarMensaje(chatId, '⏳ Hay otra actualización en curso, intenta en unos segundos.');
    return;
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(HOJA_INVENTARIO);
    if (hoja.getLastRow() < 2) {
      enviarMensaje(chatId, '📭 Inventario vacío.');
      return;
    }

    const datos = hoja.getRange(1, 1, hoja.getLastRow(), 10).getValues();
    const indices = buscarIndicesPorCodigo(datos, consulta);

    if (indices.length === 0) {
      enviarMensaje(chatId, `❌ Código <code>${escaparHtml(consulta)}</code> no encontrado en Inventario.`);
      return;
    }

    const unicos = [...new Set(indices.map(i => normalizarCodigo(datos[i][0])))];
    if (unicos.length > 1) {
      enviarMensaje(
        chatId,
        `⚠️ <code>${escaparHtml(consulta)}</code> coincide con varios códigos:\n` +
        unicos.map(c => `• <code>${escaparHtml(c)}</code>`).join('\n') +
        `\n\nEnvía <code>/m</code> con el código de 8 dígitos exacto.`
      );
      return;
    }

    const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
    const i = indices[0];
    const codigoReal = normalizarCodigo(datos[i][0]);
    const anterior = String(datos[i][2] || 'Sin asignar');
    const cajaFinal = nuevaCaja !== null ? nuevaCaja : String(datos[i][3] || '');

    hoja.getRange(i + 1, 3, 1, 4).setValues([[nuevaUbicacion, cajaFinal, fecha, usuario]]);
    registrarHistorialBatch(ss, [[fecha, usuario, codigoReal, anterior, nuevaUbicacion, cajaFinal]]);

    const infoCaja = cajaFinal ? `\n📦 Caja: <code>${escaparHtml(cajaFinal)}</code>` : '';
    enviarMensaje(
      chatId,
      `✅ <b>Ubicación actualizada</b>\n` +
      `🔖 <code>${escaparHtml(codigoReal)}</code> — ${escaparHtml(datos[i][1])}\n` +
      `🔄 <s>${escaparHtml(anterior)}</s> → <b>${escaparHtml(nuevaUbicacion)}</b>` +
      infoCaja + `\n👤 ${escaparHtml(usuario)}`
    );
  } finally {
    lock.releaseLock();
  }
}

function moverLote(chatId, nuevaUbicacion, textoCodigos, usuario) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    enviarMensaje(chatId, '⏳ Hay otra actualización en curso, intenta en unos segundos.');
    return;
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(HOJA_INVENTARIO);
    if (hoja.getLastRow() < 2) {
      enviarMensaje(chatId, '📭 Inventario vacío.');
      return;
    }

    const datos = hoja.getRange(1, 1, hoja.getLastRow(), 10).getValues();
    const lista = [...new Set(textoCodigos.split(/[\s,;]+/).filter(c => /^(?=.*\d)[A-Za-z0-9\-]{3,10}$/.test(c)))];
    if (lista.length === 0) {
      enviarMensaje(chatId, '⚠️ No detecté códigos válidos. Ej.: <code>/mlote PSJ1-D-04-2 12385 10729 4P055</code>');
      return;
    }

    const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
    const movidos = [], noEncontrados = [], ambiguos = [], histRows = [];

    lista.forEach(cod => {
      const indices = buscarIndicesPorCodigo(datos, cod);
      if (indices.length === 0) { noEncontrados.push(cod); return; }
      const unicos = [...new Set(indices.map(i => normalizarCodigo(datos[i][0])))];
      if (unicos.length > 1) { ambiguos.push(cod); return; }

      const i = indices[0];
      const codigoReal = normalizarCodigo(datos[i][0]);
      const anterior = String(datos[i][2] || 'Sin asignar');
      const cajaActual = String(datos[i][3] || '');
      hoja.getRange(i + 1, 3, 1, 4).setValues([[nuevaUbicacion, cajaActual, fecha, usuario]]);
      histRows.push([fecha, usuario, codigoReal, anterior, nuevaUbicacion, cajaActual]);
      movidos.push(codigoReal);
    });

    if (histRows.length > 0) registrarHistorialBatch(ss, histRows);

    const partes = [`📦 <b>Movimiento en lote → ${escaparHtml(nuevaUbicacion)}</b>`];
    if (movidos.length > 0) partes.push(`✅ Actualizados (${movidos.length}): <code>${movidos.join(', ')}</code>`);
    if (noEncontrados.length > 0) partes.push(`❌ No encontrados: <code>${noEncontrados.join(', ')}</code>`);
    if (ambiguos.length > 0) partes.push(`⚠️ Ambiguos (usa 8 dígitos): <code>${ambiguos.join(', ')}</code>`);
    enviarMensaje(chatId, partes.join('\n'));
  } finally {
    lock.releaseLock();
  }
}

function asignarCaja(chatId, nombreCaja, textoCodigos, usuario) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    enviarMensaje(chatId, '⏳ Hay otra actualización en curso, intenta en unos segundos.');
    return;
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(HOJA_INVENTARIO);
    if (hoja.getLastRow() < 2) {
      enviarMensaje(chatId, '📭 Inventario vacío.');
      return;
    }

    const datos = hoja.getRange(1, 1, hoja.getLastRow(), 10).getValues();
    const lista = [...new Set(textoCodigos.split(/[\s,;]+/).filter(c => /^(?=.*\d)[A-Za-z0-9\-]{3,10}$/.test(c)))];
    if (lista.length === 0) {
      enviarMensaje(chatId, '⚠️ Indica códigos válidos. Ej.: <code>/caja CAJA-SELLOS-1 12141 810 13916</code>');
      return;
    }

    const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
    const ok = [], fail = [];

    lista.forEach(cod => {
      const indices = buscarIndicesPorCodigo(datos, cod);
      const unicos = [...new Set(indices.map(i => normalizarCodigo(datos[i][0])))];
      if (indices.length === 0 || unicos.length > 1) { fail.push(cod); return; }

      const i = indices[0];
      hoja.getRange(i + 1, 4, 1, 3).setValues([[nombreCaja, fecha, usuario]]);
      ok.push(normalizarCodigo(datos[i][0]));
    });

    const msg = [`📦 <b>Caja asignada: <code>${escaparHtml(nombreCaja)}</code></b>`];
    if (ok.length > 0) msg.push(`✅ Asignados (${ok.length}): <code>${ok.join(', ')}</code>`);
    if (fail.length > 0) msg.push(`⚠️ Revisar (no hallados o ambiguos): <code>${fail.join(', ')}</code>`);
    enviarMensaje(chatId, msg.join('\n'));
  } finally {
    lock.releaseLock();
  }
}

function moverCajaCompleta(chatId, nombreCaja, nuevaUbicacion, usuario) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    enviarMensaje(chatId, '⏳ Hay otra actualización en curso, intenta en unos segundos.');
    return;
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(HOJA_INVENTARIO);
    if (hoja.getLastRow() < 2) {
      enviarMensaje(chatId, '📭 Inventario vacío.');
      return;
    }

    const datos = hoja.getRange(1, 1, hoja.getLastRow(), 10).getValues();
    const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
    const histRows = [];

    for (let i = 1; i < datos.length; i++) {
      if (String(datos[i][3]).trim().toUpperCase() === nombreCaja) {
        const codigoReal = normalizarCodigo(datos[i][0]);
        const anterior = String(datos[i][2] || 'Sin asignar');
        hoja.getRange(i + 1, 3, 1, 4).setValues([[nuevaUbicacion, nombreCaja, fecha, usuario]]);
        histRows.push([fecha, usuario, codigoReal, anterior, nuevaUbicacion, nombreCaja]);
      }
    }

    if (histRows.length === 0) {
      enviarMensaje(chatId, `📭 No hay ítems registrados en la caja <code>${escaparHtml(nombreCaja)}</code>.`);
      return;
    }
    registrarHistorialBatch(ss, histRows);
    enviarMensaje(
      chatId,
      `✅ <b>Caja <code>${escaparHtml(nombreCaja)}</code> movida</b>\n` +
      `📍 Nueva ubicación: <b>${escaparHtml(nuevaUbicacion)}</b>\n` +
      `📦 Ítems actualizados: <b>${histRows.length}</b>\n👤 ${escaparHtml(usuario)}`
    );
  } finally {
    lock.releaseLock();
  }
}

function buscarPorColumna(chatId, colIndex, valor, etiqueta) {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_INVENTARIO);
  if (hoja.getLastRow() < 2) {
    enviarMensaje(chatId, '📭 Inventario vacío.');
    return;
  }

  const datos = hoja.getRange(1, 1, hoja.getLastRow(), 10).getValues();
  const grupos = {};
  let total = 0;

  for (let i = 1; i < datos.length; i++) {
    if (String(datos[i][colIndex]).trim().toUpperCase() === valor) {
      const claveGrupo = colIndex === 2
        ? (String(datos[i][3]).trim() || 'Sueltos / Sin caja')
        : (String(datos[i][2]).trim() || 'Sin ubicación');
      if (!grupos[claveGrupo]) grupos[claveGrupo] = [];
      const stockInfo = datos[i][6] !== '' ? ` [${datos[i][6]}]` : '';
      grupos[claveGrupo].push(`• <code>${escaparHtml(datos[i][0])}</code>${stockInfo} — ${escaparHtml(datos[i][1] || '-')}`);
      total++;
    }
  }

  if (total === 0) {
    enviarMensaje(chatId, `📭 No hay ítems en ${etiqueta} <b>${escaparHtml(valor)}</b>.`);
    return;
  }

  let salida = `📍 <b>${etiqueta}: ${escaparHtml(valor)}</b> (${total})\n`;
  for (const [grupo, items] of Object.entries(grupos)) {
    salida += (colIndex === 2 ? `\n<b>📦 ` : `\n<b>📍 `) + `${escaparHtml(grupo)}</b>\n` + items.join('\n') + '\n';
  }
  enviarMensaje(chatId, salida);
}

function agregarCodigo(chatId, codigo, ubicacion, descripcion, caja, usuario) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    enviarMensaje(chatId, '⏳ Hay otra actualización en curso, intenta en unos segundos.');
    return;
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName(HOJA_INVENTARIO);
    const lastRow = hoja.getLastRow();
    const datos = lastRow > 1 ? hoja.getRange(2, 1, lastRow - 1, 3).getValues() : [];

    for (let i = 0; i < datos.length; i++) {
      if (normalizarCodigo(datos[i][0]).toUpperCase() === codigo) {
        enviarMensaje(chatId, `⚠️ <code>${escaparHtml(codigo)}</code> ya existe en <b>${escaparHtml(datos[i][2] || 'Sin asignar')}</b>. Usa <code>/m ${escaparHtml(codigo)} ${escaparHtml(ubicacion)}</code>.`);
        return;
      }
    }

    const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
    const filaNueva = lastRow + 1;
    hoja.getRange(filaNueva, 1).setNumberFormat('@');
    hoja.getRange(filaNueva, 8).setNumberFormat('@');
    hoja.getRange(filaNueva, 1, 1, 10).setValues([[codigo, descripcion, ubicacion, caja, fecha, usuario, '', '', '', '']]);
    registrarHistorialBatch(ss, [[fecha, usuario, codigo, 'NUEVO', ubicacion, caja]]);

    const cajaTxt = caja ? `\n📦 Caja: <code>${escaparHtml(caja)}</code>` : '';
    enviarMensaje(chatId, `✅ <b>Ítem registrado</b>\n🔖 <code>${escaparHtml(codigo)}</code> — ${escaparHtml(descripcion)}\n📍 Ubicación: <b>${escaparHtml(ubicacion)}</b>` + cajaTxt);
  } finally {
    lock.releaseLock();
  }
}

// =========================================================
// 5. UTILIDADES Y CONFIGURACIÓN DEL WEBHOOK
// =========================================================
function registrarHistorialBatch(ss, rows) {
  const hist = ss.getSheetByName(HOJA_HISTORIAL);
  if (!hist || rows.length === 0) return;
  const fIni = hist.getLastRow() + 1;
  hist.getRange(fIni, 3, rows.length, 1).setNumberFormat('@');
  hist.getRange(fIni, 1, rows.length, 6).setValues(rows);
}

function formatearAlmacenes(porAlmacen) {
  return Object.keys(porAlmacen)
    .sort()
    .filter(k => porAlmacen[k] !== 0)
    .map(k => `${k}: ${porAlmacen[k]}`)
    .join(' | ');
}

function letraAIndice(letra) {
  const s = String(letra).trim().toUpperCase();
  let idx = 0;
  for (let i = 0; i < s.length; i++) idx = idx * 26 + (s.charCodeAt(i) - 64);
  return idx - 1;
}

function normalizarCodigo(val) {
  if (val === null || val === undefined) return '';
  let s = String(val).trim();
  if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
  return s;
}

function parsearNumero(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  let s = String(val || '').trim().replace(/\s+/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.')
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    const partes = s.split(',');
    s = (partes.length === 2 && partes[1].length <= 2) ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function redondear(n) {
  return Math.round(n * 10000) / 10000;
}

function escaparHtml(texto) {
  return String(texto || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function enviarMensaje(chatId, texto) {
  const maxLen = 3900;
  for (let pos = 0; pos < texto.length; pos += maxLen) {
    UrlFetchApp.fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: chatId,
        text: texto.slice(pos, pos + maxLen),
        parse_mode: 'HTML'
      }),
      muteHttpExceptions: true
    });
  }
}

function activarWebhook() {
  const res = UrlFetchApp.fetch(
    `https://api.telegram.org/bot${TOKEN}/setWebhook?url=${encodeURIComponent(WEB_APP_URL)}`
  );
  Logger.log(res.getContentText());
}

function verWebhook() {
  const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${TOKEN}/getWebhookInfo`);
  Logger.log(res.getContentText());
}

// =========================================================
// 6. LECTURA DE NP PENDIENTES (REGISTRADO / APROBADO)
// =========================================================
function obtenerHojaNP() {
  const id = String(NP_SHEET_ID || '').trim();
  if (id && id !== 'PEGA_AQUI_EL_ID_DE_TU_HOJA_NP') {
    const ssNP = SpreadsheetApp.openById(id);
    return ssNP.getSheetByName(NP_HOJA_NOMBRE) || ssNP.getSheets()[0];
  }
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName('NP');
}

function leerPendientesNP() {
  try {
    const hoja = obtenerHojaNP();
    if (!hoja) return { mapa: null, error: 'Configura NP_SHEET_ID o crea la pestaña NP' };
    const lastRow = hoja.getLastRow();
    const mapa = new Map();
    if (lastRow < 2) return { mapa: mapa, error: null };

    const iNro = letraAIndice(COL_NP_NRO);
    const iEst = letraAIndice(COL_NP_ESTADO);
    const iCod = letraAIndice(COL_NP_CODIGO);
    const iDesc = letraAIndice(COL_NP_DESC);
    const iCant = letraAIndice(COL_NP_CANT);
    const iUnd = letraAIndice(COL_NP_UND);
    const iAten = letraAIndice(COL_NP_ATENDIDO);
    const iDesp = letraAIndice(COL_NP_DESPACHO);
    const maxCol = Math.max(iNro, iEst, iCod, iDesc, iCant, iUnd, iAten, iDesp) + 1;

    if (hoja.getLastColumn() < maxCol) {
      return { mapa: null, error: 'La hoja NP tiene menos columnas de las esperadas (A:P)' };
    }

    const datos = hoja.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (let r = 0; r < datos.length; r++) {
      const fila = datos[r];
      const cod = normalizarCodigo(fila[iCod]).toUpperCase();
      if (!cod) continue;

      // Si marcan Atendido = TRUE, deja de contarse como pendiente
      if (esVerdadero(fila[iAten])) continue;

      const estado = String(fila[iEst] ?? '').trim().toUpperCase();
      // Excluye estados negativos como NO APROBADO o DESAPROBADO
      const esAprob = estado.includes('APROBADO') && !estado.includes('NO APROBADO') && !estado.includes('DESAPROBADO');
      const esReg = estado.includes('REGISTRADO');
      if (!esAprob && !esReg) continue;

      const cant = redondear(parsearNumero(fila[iCant]));
      if (cant <= 0) continue;

      const despachado = esVerdadero(fila[iDesp]);
      const nro = normalizarCodigo(fila[iNro]);
      const und = String(fila[iUnd] ?? '').trim();
      const desc = String(fila[iDesc] ?? '').trim();

      let reg = mapa.get(cod);
      if (!reg) {
        reg = {
          desc: desc,
          unidad: und,
          total: 0,
          aprobado: 0,
          registrado: 0,
          despTrue: 0,
          despFalse: 0,
          items: []
        };
        mapa.set(cod, reg);
      } else {
        if (!reg.desc && desc) reg.desc = desc;
        if (!reg.unidad && und) reg.unidad = und;
      }

      reg.total = redondear(reg.total + cant);
      if (esAprob) reg.aprobado = redondear(reg.aprobado + cant);
      if (esReg) reg.registrado = redondear(reg.registrado + cant);
      if (despachado) reg.despTrue = redondear(reg.despTrue + cant);
      else reg.despFalse = redondear(reg.despFalse + cant);

      reg.items.push({
        nro: nro || 'S/N',
        cant: cant,
        tipo: esAprob ? 'Aprob.' : 'Reg.',
        despachado: despachado
      });
    }

    return { mapa: mapa, error: null };
  } catch (err) {
    Logger.log('Error leyendo NP: ' + err);
    return { mapa: null, error: 'Sin permiso o ID inválido (ejecuta probarNP)' };
  }
}

function formatearBloqueNP(info, stockNum) {
  const und = info.unidad ? ` ${escaparHtml(info.unidad)}` : '';
  const lineaBase = `⏳ <b>Pendiente NP:</b> ${info.total}${und} (Aprob.: ${info.aprobado} | Reg.: ${info.registrado})`;

  if (!MOSTRAR_DETALLE_NP) {
    return lineaBase;
  }

  const detalle = info.items.slice(0, 6).map(it =>
    `${escaparHtml(it.nro)} (${it.cant} ${it.tipo}${it.despachado ? ' · ✓Desp' : ''})`
  ).join(', ');
  const extra = info.items.length > 6 ? ` <i>+${info.items.length - 6} más</i>` : '';

  let lineaLibre = '';
  if (stockNum !== null) {
    const libre = redondear(stockNum - info.total);
    const alerta = libre <= 0 ? ' ⚠️' : '';
    lineaLibre = `\n🧮 <b>Libre estimado:</b> ${libre}${und}${alerta}`;
  }

  return (
    lineaBase +
    `\n   • Check DESPACHO: ${info.despTrue} marcado / ${info.despFalse} sin marcar` +
    `\n   • NPs: ${detalle}${extra}` +
    lineaLibre
  );
}

function enviarResumenNP(chatId) {
  const resNP = leerPendientesNP();
  if (resNP.error) {
    enviarMensaje(chatId, `⚠️ No se pudo leer la hoja NP: ${escaparHtml(resNP.error)}`);
    return;
  }
  if (!resNP.mapa || resNP.mapa.size === 0) {
    enviarMensaje(chatId, '✅ No hay ítems pendientes (REGISTRADO / APROBADO) en la hoja NP.');
    return;
  }

  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_INVENTARIO);
  const stockMap = new Map();
  if (hoja && hoja.getLastRow() > 1) {
    const inv = hoja.getRange(2, 1, hoja.getLastRow() - 1, 7).getValues();
    inv.forEach(r => {
      const c = normalizarCodigo(r[0]).toUpperCase();
      if (c) stockMap.set(c, parsearNumero(r[6]));
    });
  }

  const filas = [];
  for (const [cod, info] of resNP.mapa.entries()) {
    const stock = stockMap.has(cod) ? stockMap.get(cod) : 0;
    const libre = redondear(stock - info.total);
    filas.push({ cod: cod, info: info, stock: stock, libre: libre });
  }

  filas.sort((a, b) => {
    const critA = a.libre <= 0 ? 0 : 1;
    const critB = b.libre <= 0 ? 0 : 1;
    if (critA !== critB) return critA - critB;
    return b.info.items.length - a.info.items.length || b.info.total - a.info.total;
  });

  const criticos = filas.filter(f => f.libre <= 0).length;
  const lineas = filas.slice(0, 25).map(f => {
    const und = f.info.unidad ? ` ${escaparHtml(f.info.unidad)}` : '';
    const icon = f.libre <= 0 ? '⚠️' : '•';
    return `${icon} <code>${escaparHtml(f.cod)}</code> — Sist: ${f.stock} | Pend: <b>${f.info.total}</b>${und} | Libre: <b>${f.libre}</b> (${f.info.items.length} NP)`;
  });
  if (filas.length > 25) lineas.push(`<i>…y ${filas.length - 25} código(s) más.</i>`);

  enviarMensaje(
    chatId,
    `📋 <b>Resumen NP pendientes</b>\n` +
    `Códigos: <b>${filas.length}</b> | Críticos (libre ≤ 0): <b>${criticos}</b>\n\n` +
    lineas.join('\n')
  );
}

function esVerdadero(val) {
  if (val === true) return true;
  const s = String(val ?? '').trim().toUpperCase();
  return s === 'TRUE' || s === 'SI' || s === 'SÍ' || s === 'VERDADERO';
}

function formatearFecha(val) {
  if (!val) return '-';
  if (val instanceof Date && !isNaN(val)) {
    return Utilities.formatDate(val, ZONA_HORARIA, 'dd/MM/yyyy HH:mm');
  }
  return String(val).trim() || '-';
}

// Ejecutar manualmente 1 vez desde el editor para otorgar permisos sobre la hoja NP
function probarNP() {
  const res = leerPendientesNP();
  if (res.error) {
    Logger.log('ERROR: ' + res.error);
    return;
  }
  Logger.log('Códigos pendientes detectados: ' + res.mapa.size);
  Logger.log('Ejemplo 60028209: ' + JSON.stringify(res.mapa.get('60028209') || null));
}
