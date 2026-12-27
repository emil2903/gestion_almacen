# Manual Operativo Diario del Almacén (Inicio a Cierre del Día)

[← Volver a la portada del repositorio](../README.md)

Esta guía concentra **todos los procesos diarios y eventuales del almacén** en un solo lugar, diseñada para seguirse en orden al iniciar el turno, durante el despacho y al cierre del día.

---

## Resumen de la Jornada

| Momento | Tiempo aprox. | Objetivo principal | Herramienta |
| :--- | :--- | :--- | :--- |
| **1. Inicio del día** | 5 min | Actualizar stock desde ERP y detectar NPs críticas | ERP + Google Sheets + Telegram (`/np`) |
| **2. Ingresos nuevos** | 5–10 min | Ubicar materiales `SAP (nuevo)` antes de que se desordenen | Sheets + Telegram (`/m`, `/mlote`, `/caja`) |
| **3. Durante el turno** | Continuo | Consultar stock real + pendientes NP y registrar movimientos | Bot de Telegram |
| **4. Cierre y 5S** | 10 min | Auditar 1 cuerpo de rack y despejar pasillos/zonas de piso | Telegram (`/estante`) + Control visual |
| **5. Eventuales** | Según necesidad | Carga masiva, altas manuales y mantenimiento de hojas | Menú `📦 Almacén` + Telegram |

---

## 1. Inicio del Día — Sincronización con el ERP (5 min)

### Paso 1.1: Exportar el stock actualizado desde el ERP
1. Ingresar a **Consultas SAP → Inventario** (`ALM020`).
2. Configurar los filtros:
   * **Fecha Hasta:** fecha de hoy.
   * **Con Stock:** `SI`.
   * **Almacén:** `13 PRINC`, `14 AMPI`, `17 PROCE`, `19 RESUM`, `22 DESEC`.
   * **Grupo Artículo:** `Seleccionar todos`.
   * **Tipo:** `Resumido`.
3. Pulsar **Mostrar Reporte** y descargar como **CSV (delimitado por comas)** *(preferir CSV sobre Excel para evitar logos flotantes y celdas combinadas)*.

### Paso 1.2: Importar el CSV en `SAP_Hoy`
1. Abrir el archivo **`INVENTARIO`** en Google Sheets e ir a la pestaña **`SAP_Hoy`**.
2. Seleccionar **Archivo → Importar → Subir** y elegir el `.csv` recién descargado.
3. Configurar exactamente estas opciones antes de confirmar:
   * **Ubicación de importación:** *Reemplazar hoja actual*.
   * **Tipo de separador:** *Coma* (o *Detectar automáticamente*).
   * **Convertir texto en números, fechas y fórmulas:** **DESMARCAR** *(clave para que `118.000` no se vuelva `118000` ni se deformen códigos como `4P055`)*.

### Paso 1.3: Sincronizar la base maestra `Inventario`
1. En la barra superior de Google Sheets, hacer clic en **📦 Almacén → 🔄 Sincronizar con SAP_Hoy**.
2. Revisar el cuadro resumen de cambios (códigos nuevos, subieron, bajaron, bajas a `Sin_Stock` y recuperaciones).
3. Confirmar con **Sí**.
   * *Qué ocurre automáticamente:* el stock se actualiza por código único, los ítems en stock `0` se respaldan en **`Sin_Stock`** conservando su ubicación, y si algún ítem agotado vuelve a ingresar se restaura automáticamente como `SAP (recup.)`.

### Paso 1.4: Actualizar y revisar Notas de Pedido (`NP`)
1. Si existe un nuevo corte de pedidos del ERP, pegar o reemplazar la tabla en la hoja **`NP`** respetando el orden de columnas **`A:P`**.
2. Abrir el Bot de Telegram y enviar **`/np`**.
3. Revisar en la parte superior del listado los **códigos críticos (libre ≤ 0)** para coordinar reposición o validar despachos físicos antes de prometer stock.

---

## 2. Ingresos y Materiales Nuevos del Día (5–10 min)

1. En la pestaña **`Inventario`** de Google Sheets, filtrar la columna **`Usuario`** por `SAP (nuevo)` (o filtrar la columna **`Ubicacion`** por celdas vacías).
2. Colocar físicamente el material respetando la regla de altura de los racks:
   * **Niveles 1 y 2 (alcance de mano):** alta rotación, cajas abiertas, sacos, bidones e IBC.
   * **Niveles 3 y 4 (altura):** pallets cerrados y stock de reserva (pegar hoja A4 visible hacia el pasillo con código de 8 dígitos + nombre corto + fecha de ingreso).
3. Registrar la ubicación al instante desde el celular en Telegram (**sin espacios** en el código de ubicación):
   * **1 código:** `/m 60028209 PSJ1-I-01-2`
   * **1 código + caja/pallet:** `/m 60028209 PSJ1-I-01-2 | PALLET-PSJ1-01`
   * **Varios códigos a la misma ubicación:** `/mlote PSJ1-D-04-2 12385 10729 4P055`
   * **Agrupar varios códigos en una caja o pallet:** `/caja PALLET-PSJ1-01 12141 810 13916`

---

## 3. Atención de Pedidos y Movimientos Durante el Turno

### Antes de confirmar o entregar un material
1. Enviar el **código de 8 dígitos** (`60028209`), el **código anterior / `SWW1`** (`32069`, `4P055`) o los **últimos dígitos** (`719`) al Bot de Telegram.
2. Verificar en la respuesta:
   * **`Ubicación`** y **`Caja`** exacta donde ir a recogerlo.
   * **`Stock`** del sistema y desglose por **`Almacén`**.
   * **`⏳ Pendiente NP`** (Aprobadas y Registradas) para evitar despachar material que ya está comprometido en otro pedido.

### Al mover material o pallets físicamente
* Registrar el cambio **en el momento** usando `/m`, `/mlote` o `/mcaja` (si se traslada una caja o pallet entero con montacargas, `/mcaja PALLET-PSJ1-01 PSJ2-I-02-3` actualiza todos sus códigos en un solo mensaje).
* Cada cambio queda grabado automáticamente con fecha y usuario en la pestaña **`Historial`**.

### Al descargar una NP en el ERP
* Cambiar su **Estado** (col. `H`) a `ATENDIDO` o marcar la casilla **`Atendido = TRUE`** (col. `O`) en la hoja **`NP`**. El bot dejará de contarla como pendiente de inmediato, sin necesidad de volver a sincronizar `INVENTARIO`.

---

## 4. Rutina 5S y Cierre del Turno (10 min)

1. **Conteo cíclico exprés (1 cuerpo por día — 5 min):**
   * Elegir un tramo de rack del día (ej. `PSJ1-I-01-1` y `PSJ1-I-01-2`).
   * Enviar `/estante PSJ1-I-01-1` en Telegram.
   * Comprobar visualmente que las cajas/pallets presentes coincidan con la lista y registrar cualquier bulto "huérfano" sin ubicación.
2. **Despeje de pasillos (3 zonas encintadas en el piso):**
   * Verificar que las zonas de **Ingresos por ubicar**, **NPs listas para despacho** y **Devoluciones / Cuarentena** estén ordenadas y que **no quede ningún bulto apoyado frente a los racks** ni obstruyendo salidas de emergencia o extintores.
3. **Control de pedidos estancados (revisión semanal con `/np`):**
   * Las NPs preparadas que superen **48–72 horas** sin ser retiradas por el área solicitante deben regresar a su rack para liberar espacio y evitar pérdidas.

---

## 5. Procesos Eventuales (Cuando se Requieran)

### Carga masiva de ubicaciones (desde listados Excel)
1. Abrir Google Sheets → **📦 Almacén → 📥 Cargar ubicaciones masivas** *(crea la pestaña `Carga_Ubicaciones` si no existe)*.
2. Pegar la lista desde la fila 2: `A = Codigo` (formato **Texto sin formato `@`**), `B = Ubicacion` (sin espacios), `C = Caja` (opcional).
3. Volver a ejecutar **📦 Almacén → 📥 Cargar ubicaciones masivas** y confirmar.
   * *Seguridad:* solo rellena celdas vacías (nunca pisa ubicaciones ya actualizadas por Telegram) y respalda en `Sin_Stock` los códigos que hoy están en stock `0`.

### Otros comandos útiles
* **Alta manual de un ítem nuevo:** `/nuevo 60099999 PSJ1-I-02-1 Descripción | CAJA-1`
* **Ver contenido de una caja o pallet:** `/vercaja PALLET-PSJ1-01`
* **Ver ID del chat/grupo (para seguridad):** `/id`
* **Limpiar `SAP_Hoy`:** menú **📦 Almacén → 🧹 Limpiar pestaña SAP_Hoy**

### Mantenimiento periódico de Google Sheets
* Si la pestaña **`NP`** supera ~5,000 filas históricas, mover los meses cerrados (`ATENDIDO` / `ANULADO`) a una hoja de archivo para mantener las consultas del bot por debajo de 1 segundo.
* No borrar ni renombrar la fila 1 de encabezados en `Inventario`, `Sin_Stock` ni `Historial`.

---

## 6. Chuleta Rápida para Fijar en el Grupo de Telegram

Copia y fija este mensaje en tu grupo de almacén:

```text
📦 COMANDOS RÁPIDOS — BOT DE ALMACÉN
• Buscar material: escribe el código (ej. 60028209, 4P055 o 719)
• Mover 1 ítem: /m CODIGO UBICACION
• Mover con caja/pallet: /m CODIGO UBICACION | CAJA
• Mover varios juntos: /mlote UBICACION COD1 COD2 COD3
• Agrupar en caja/pallet: /caja NOMBRE_CAJA COD1 COD2
• Mover caja/pallet entero: /mcaja NOMBRE_CAJA NUEVA_UBICACION
• Ver qué hay en un estante: /estante UBICACION
• Ver qué hay en una caja: /vercaja NOMBRE_CAJA
• Ver NPs pendientes críticos: /np
• Regla: escribir ubicaciones SIN ESPACIOS (ej. PSJ1-I-01-2, 19-E-2-3)
```
