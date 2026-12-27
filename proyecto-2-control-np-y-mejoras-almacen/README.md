# Proyecto 2: Control de Notas de Pedido (NP) Pendientes y Mejoras Estratégicas de Almacén

[← Volver a la portada del repositorio](../README.md) · [🚀 Ver Manual de Inicio del Día](../docs/manual-inicio-del-dia.md)

Este proyecto conecta el registro de Notas de Pedido (`NP`) con el Bot de Telegram del Proyecto 1 para eliminar el punto ciego entre el **stock teórico en sistema** y el **material ya comprometido o entregado físicamente** que aún no se descuenta en el ERP. Además, consolida el plan de mejoras operativas y físicas para el almacén.

---

## 1. Problema que resuelve

En la operación diaria existen pedidos en estado **`REGISTRADO`** o **`APROBADO`** (con stock parcial) que todavía no han sido atendidos en el ERP, por lo que el stock en sistema no ha bajado aunque parte del material ya fue reservado o entregado físicamente (`DESPACHO = TRUE`).

Al cruzar la hoja `NP` en vivo desde `Code.gs`:
* Al consultar cualquier código en Telegram, el bot muestra el stock del sistema **junto con la cantidad pendiente en NP** (desglosada en `Aprob.` y `Reg.`).
* El comando `/np` prioriza automáticamente los **códigos críticos** cuyo stock libre estimado es `≤ 0`.

---

## 2. Reglas de Negocio sobre la Hoja `NP`

Mapeo de columnas esperado (`A:P`):
* `A`: Número de NP (`Nro`)
* `H`: `Estado`
* `I`: Código de artículo (`Cod Arti`, 8 dígitos)
* `J`: Descripción
* `M`: `Cantidad`
* `N`: Unidad (`Und.`)
* `O`: `Atendido` (casilla booleana)
* `P`: `DESPACHO` (casilla booleana)

### Filtro exacto aplicado en `leerPendientesNP()`

| Estado (Columna H) | ¿Se suma en Pendiente NP? | Criterio |
| :--- | :--- | :--- |
| **`APROBADO - STOCK PARCIAL`** (o `APROBADO`) | **Sí** | Suma en `Aprob.` (excluye `NO APROBADO` / `DESAPROBADO`). |
| **`REGISTRADO - STOCK PARCIAL`** (o `REGISTRADO`) | **Sí** | Suma en `Reg.`. |
| `ATENDIDO` | **No** | Ya descontado en el sistema. |
| `ANULADO` / `RECHAZADO` | **No** | Pedido cancelado. |
| Cualquier fila con `Atendido = TRUE` (col. O) | **No** | Deja de sumarse al instante. |
| Filas con `DESPACHO = TRUE` (col. P) | **Sí** *(si sigue Aprob./Reg.)* | Sigue sumando porque aún no se ha descontado en SAP. |

---

## 3. Diagnóstico Inicial Detectado en Datos Reales

* **Total de pedidos activos analizados:** 379 filas (61 filas pendientes repartidas en 47 NPs únicas y 51 códigos únicos).
* **6 códigos críticos detectados (`Stock - Pendiente ≤ 0`):** `60029223` (libre `-1`), `60002717` (`0`), `60001393` (`0`), `60001848` (`0`), `60021109` (`0`) y `60024578` (`0`).
* **Ejemplo validado (`60028209`):** 91 UND en sistema (`19-E-2-3`) con 5 UND pendientes en 4 NPs (2 aprobadas, 3 registradas) → **86 UND libres estimadas**.
* **Anomalías administrativas detectadas:** pedidos marcados como `RECHAZADO` o `ATENDIDO` que mantenían `DESPACHO = TRUE` (el bot ya los excluye automáticamente).
* **Regla operativa recomendada:** fijar un plazo máximo de **48–72 horas** para que las áreas retiren las NPs preparadas; si vencen, el material regresa al rack para evitar congestión en pasillos.

---

## 4. Plan de Mejoras Estructurales (ERP + Almacén)

1. **Picking y despacho móvil en línea:** reemplazar gradualmente el doble registro en hojas externas por lectura de códigos de barras/QR vinculada al despacho.
2. **Punto de reorden (MRP / Stock mínimo):** configurar stock mínimo y de seguridad para ítems que caen recurrentemente en `APROBADO - STOCK PARCIAL` (repuestos críticos de Mantenimiento y Reciclado).
3. **Consolidación tipo Kanban / Kits de EPP:** agrupar consumibles de altísima rotación (filtros 3M, guantes, GLP, combustible) en dotaciones programadas por turno/cuadrilla para reducir la carga en ventanilla.
4. **Clasificación ABC y *Slotting*:** acercar ítems de alta rotación a los niveles bajos (`1` y `2`) y cerca de ventanilla; enviar baja rotación y bultos cerrados a niveles altos (`3` y `4`).
5. **Depuración del Maestro de Materiales y OT obligatoria:** corregir descripciones con caracteres rotos y exigir Orden de Trabajo (OT) en pedidos de Mantenimiento para mejorar el control por Centro de Costo.

---

## 5. Codificación Física de Racks Gigantes y 5S

Ver el documento detallado en [`docs/codificacion-racks-pasillos.md`](docs/codificacion-racks-pasillos.md) y la plantilla lista para extender en [`templates/plantilla_codificacion_racks.csv`](templates/plantilla_codificacion_racks.csv).
