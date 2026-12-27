# Seguridad, Mantenimiento y Depuración de Datos

[← Volver a la portada del repositorio](../README.md)

## 1. Checklist de Seguridad (Prioritario)

* [ ] **Revocar token expuesto en Telegram:** si el token HTTP API del bot apareció en alguna captura o chat, ingresar a `@BotFather` → `/mybots` → elegir bot → **API Token → Revoke current token**, actualizar `TOKEN` en `Code.gs`, publicar **Nueva versión** (en *Gestionar implementaciones*) y ejecutar `activarWebhook()`.
* [ ] **Activar `CHATS_AUTORIZADOS`:** nunca dejar `const CHATS_AUTORIZADOS = [];` en producción. Enviar `/id` en tu chat privado y en el grupo de almacén, pegar ambos IDs en el arreglo y publicar una nueva versión.
* [ ] **Repositorio Privado en GitHub:** al subir este proyecto a GitHub, selecciona visibilidad **Private (Privado)** y verifica que `.gitignore` excluya archivos `.env`, `.csv` y `.xlsx` con inventarios reales.
* [ ] **No compartir capturas con líneas sensibles:** ocultar siempre `TOKEN`, `WEB_APP_URL`, `NP_SHEET_ID` y cualquier IP/credencial del ERP interno.

---

## 2. Protección de Google Sheets

* **Bloquear pestañas de auditoría:** aplicar **Datos → Proteger hojas e intervalos** sobre `Historial`, `Sin_Stock` y la fila 1 de encabezados de `Inventario` para evitar borrados accidentales.
* **Preservar formato texto (`@`):** las columnas `A` (`Codigo`) y `H` (`Cod_Anterior`) de `Inventario` deben mantenerse como texto sin formato.
* **Rendimiento de `NP`:** cuando la hoja `NP` supere ~5,000 filas históricas, archivar meses cerrados en otra pestaña para mantener respuestas del bot por debajo de 1 segundo.

---

## 3. Depuración Pendiente en Datos Actuales

* **Corregir código con doble ubicación pegada:** revisar `60000012` (`UNION UNIVERSAL GALVANIZADO 1 1/2'' NPT`), que figura como `19-B-2-219-A-3-4` → separar con barra: `19-B-2-2/19-A-3-4`.
* **Validar discrepancia física:** confirmar en almacén si `60028209` (cartuchos 3M) está en `19-E-2-3` (registrado en Telegram) o `19-D-2-4` (lista histórica).
* **Unificar nomenclatura sin espacios:** reemplazar `RACKS PSJ1` / `RACK PSJ1`, `RACKS TUBOS` / `RACK TUBOS`, `REJA AZUL` y `COST. BUNKER` por códigos con guiones compatibles con `/estante` y `/mlote`.
* **Revisar anomalías en `NP`:** depurar filas en estado `RECHAZADO` o `ATENDIDO` que aún tienen marcada la casilla `DESPACHO = TRUE`.
