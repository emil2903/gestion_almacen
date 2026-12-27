# Proyecto 1: Base de Inventario en Google Sheets, Sincronización SAP y Bot de Telegram

[← Volver a la portada del repositorio](../README.md) · [🚀 Ver Manual de Inicio del Día](../docs/manual-inicio-del-dia.md)

Este proyecto centraliza el inventario diario del ERP en una hoja de cálculo de Google Sheets y expone consultas y actualizaciones de ubicación en tiempo real a través de un Bot de Telegram, sin costo de servidores ni licencias.

---

## 1. Estructura de Google Sheets (`INVENTARIO`)

El libro maestro trabaja con **7 pestañas**:

| Pestaña | Columnas principales | Función |
| :--- | :--- | :--- |
| **`Inventario`** | `A:Codigo`, `B:Descripcion`, `C:Ubicacion`, `D:Caja`, `E:Actualizado`, `F:Usuario`, `G:Stock`, `H:Cod_Anterior`, `I:Unidad`, `J:Stock_Almacen` | Base principal consultada y editada por el bot. Las columnas `A` y `H` deben mantenerse en formato **Texto sin formato (`@`)** para no perder ceros a la izquierda ni deformar códigos alfanuméricos (`4P055`). |
| **`SAP_Hoy`** | Exportación CSV original del reporte `ALM020` (`D:ItemCode1`, `E:SWW1`, `F:ItemName1`, `G:Unidad`, `J:WhsCode1`, `K:SALDOFINAL1`) | Zona de aterrizaje diaria. **Importante:** no usar la columna `L` (`Textbox110`) porque duplica totales. |
| **`Sin_Stock`** | `Codigo`, `Descripcion`, `Ultimo_Stock`, `Ubicacion`, `Caja`, `Fecha_Baja`, `Cod_Anterior` | Respaldo automático de ítems que quedan en stock `0`. Si el material reingresa días después, el script recupera automáticamente su última `Ubicacion` y `Caja`. |
| **`Historial`** | `Fecha`, `Usuario`, `Codigo`, `Anterior`, `Nueva`, `Caja` | Auditoría automática de cada cambio realizado desde Telegram. |
| **`Carga_Ubicaciones`** | `A:Codigo`, `B:Ubicacion`, `C:Caja` (opcional) | Pestaña puente para importar ubicaciones masivas sin alterar el orden de `Inventario` ni sobrescribir ubicaciones ya registradas. |
| **`Vista_Sincronizada`** | `QUERY` + `ARRAYFORMULA` en vivo | Previsualización automática sin código de los códigos únicos con stock > 0, su estado (`NUEVO`, `SUBIÓ`, `BAJÓ`, `IGUAL`) y su ubicación actual o recuperada. |
| **`Resumen`** | Indicadores KPI + Guía rápida | Panel de control con conteos de filas cargadas, códigos activos, ubicados, pendientes y stock total. |

---

## 2. Flujo Diario de Sincronización con SAP (1 minuto)

> Para ver el paso a paso integrado con toda la rutina de inicio a cierre del turno, consulta [`docs/manual-inicio-del-dia.md`](../docs/manual-inicio-del-dia.md).

1. **Exportar desde el ERP:** **Consultas SAP → Inventario** (`ALM020`), fecha de hoy, `Con Stock = SI`, almacenes `13, 14, 17, 19, 22`, `Grupo Articulo = Seleccionar todos`, `Tipo = Resumido` → descargar como **CSV (delimitado por comas)**.
2. **Importar en `SAP_Hoy`:** **Archivo → Importar → Subir → Reemplazar hoja actual**, separador **Coma**, **desmarcar** *Convertir texto en números, fechas y fórmulas*.
3. **Sincronizar:** pulsar **📦 Almacén → 🔄 Sincronizar con SAP_Hoy** y confirmar con **Sí**.

**Qué garantiza el algoritmo:**
* Suma el stock por código único a través de todos los almacenes configurados y genera el desglose en `Stock_Almacen` (ej. `13 PRINC: 61 | 19 RESUM: 2`).
* **Nunca borra ni desordena** las columnas `Ubicacion`, `Caja`, `Actualizado` ni `Usuario` de ítems que siguen con stock.
* Si un ítem se agota, lo mueve a `Sin_Stock` conservando su ubicación; si regresa luego, lo restaura automáticamente etiquetado como `SAP (recup.)`.
* Protege la escritura simultánea con `LockService` para no chocar con el bot de Telegram.

---

## 3. Carga Masiva de Ubicaciones Iniciales

1. Ir a **📦 Almacén → 📥 Cargar ubicaciones masivas** (crea la pestaña `Carga_Ubicaciones` si no existe).
2. Pegar `Codigo` (col. A en texto sin formato), `Ubicacion` (col. B, sin espacios) y `Caja` (col. C opcional).
3. Volver a ejecutar **📥 Cargar ubicaciones masivas** y confirmar.
4. Solo completa celdas vacías (nunca pisa cambios hechos desde Telegram) y respalda en `Sin_Stock` los códigos que hoy tienen stock `0`.

---

## 4. Comandos del Bot de Telegram

El bot acepta códigos de **8 dígitos** (`60028209`), **códigos anteriores / `SWW1`** (`32069`, `4P055`) y **sufijos numéricos** (`719` → `60000719`, sin confundir con `60001719`). En grupos, los códigos cortos solo disparan respuesta si existen en la hoja.

| Acción | Comando / Ejemplo | Descripción |
| :--- | :--- | :--- |
| **Consultar ítem** | `60028209` / `4P055` / `719` / `/b 719` | Devuelve código, descripción, ubicación, caja, stock en sistema, pendientes en NP, desglose por almacén y último cambio. |
| **Mover 1 ítem** | `/m 60028209 19-E-2-3` | Actualiza ubicación y registra auditoría en `Historial`. (Alias: `/mover`, `/u`). |
| **Mover + asignar caja** | `/m 60028209 19-E-2-3 \| CAJA-EPP-1` | Actualiza ubicación y etiqueta de caja/pallet en un solo paso. |
| **Mover varios códigos** | `/mlote PSJ1-D-04-2 12385 10729 4P055` | Reubica una lista completa de códigos a la misma ubicación. |
| **Agrupar en caja/pallet** | `/caja PALLET-PSJ1-01 12141 810 13916` | Asigna un mismo contenedor o pallet a varios ítems. |
| **Mover caja completa** | `/mcaja PALLET-PSJ1-01 PSJ2-I-02-3` | Cambia de ubicación todos los códigos dentro de una caja/pallet a la vez. |
| **Auditar estante** | `/estante PSJ1-D-04-2` | Lista todos los ítems registrados en esa ubicación agrupados por caja. |
| **Auditar caja** | `/vercaja PALLET-PSJ1-01` | Lista el contenido de una caja o pallet. |
| **Registrar ítem nuevo** | `/nuevo 60099999 19-F-1-5 Botin T.8 \| CAJA-1` | Da de alta un código manualmente desde Telegram. |
| **Resumen NP pendientes** | `/np` | Muestra códigos con Notas de Pedido pendientes, priorizando los críticos (`libre ≤ 0`). |
| **Obtener ID del chat** | `/id` | Devuelve el `chat_id` para configurarlo en `CHATS_AUTORIZADOS`. |
| **Ayuda** | `/ayuda` o `/start` | Muestra la guía rápida de comandos. |

### Uso con códigos de barras (costo $0)
* **Desde celular:** instalar un teclado con escáner integrado (p. ej. *Barcode Keyboard* en Android) para escribir `/m 60028209 ` y escanear directamente la etiqueta de la estantería o tótem.
* **Desde PC:** usar cualquier lector USB/Bluetooth con Telegram Web abierto.

---

## 5. Despliegue de Apps Script paso a paso

1. En Google Sheets (`INVENTARIO`), abrir **Extensiones → Apps Script**.
2. Pegar el contenido completo de [`apps-script/Code.gs`](apps-script/Code.gs).
3. En la sección `1. CONFIGURACIÓN PRINCIPAL`, reemplazar:
   * `TOKEN`: token obtenido en `@BotFather` (`/newbot`).
   * `NP_SHEET_ID`: ID de la hoja `NP` (entre `/d/` y `/edit`), o `''` si la pestaña `NP` está dentro de `INVENTARIO`.
   * `CHATS_AUTORIZADOS`: lista de IDs permitidos (obtener con `/id`).
4. Guardar (`Ctrl + S`) y ejecutar **`probarNP`** para aceptar permisos de Google Drive/Sheets.
5. Ir a **Implementar → Nueva implementación → Aplicación web**:
   * **Ejecutar como:** `Yo`
   * **Quién tiene acceso:** `Cualquier usuario`
6. Copiar la URL generada, pegarla en `WEB_APP_URL`, guardar y actualizar la implementación existente (**Implementar → Gestionar implementaciones → Editar → Nueva versión**).
7. Seleccionar la función **`activarWebhook`** y pulsar **Ejecutar** (confirmar `"ok": true` en el registro).
8. *(Solo si se usará en grupo)* En `@BotFather`: `/mybots` → elegir bot → **Bot Settings → Group Privacy → Turn off**.

---

## 6. Automatización Opcional con Python + Playwright

Si en el futuro deseas automatizar incluso la descarga diaria desde el ERP interno sin intervención manual, revisa la carpeta [`automatizacion-opcional-python/`](automatizacion-opcional-python/), que incluye la plantilla con Playwright y Programador de Tareas de Windows.
