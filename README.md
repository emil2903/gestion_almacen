# Sistema de Gestión de Almacén (Inventario + Bot de Telegram + Control de NP + Codificación de Racks)

> **Navegación rápida:**  
> 🚀 **[Manual de Inicio del Día y Todos los Procesos](docs/manual-inicio-del-dia.md)** ·
> 📦 **[Proyecto 1: Inventario & Bot de Telegram](proyecto-1-inventario-bot-telegram/README.md)** ·
> 📋 **[Proyecto 2: Control de NP & Mejoras](proyecto-2-control-np-y-mejoras-almacen/README.md)** ·
> 🏷️ **[Codificación de Racks (4 Pasillos)](proyecto-2-control-np-y-mejoras-almacen/docs/codificacion-racks-pasillos.md)** ·
> 🔒 **[Seguridad y Buenas Prácticas](docs/seguridad-y-buenas-practicas.md)**

---

Repositorio técnico y operativo completo que consolida los dos proyectos desarrollados para modernizar el control de almacén a **costo cero** (sin servidores ni licencias adicionales), integrando **Google Sheets**, **Google Apps Script**, **Telegram** y un estándar físico de **codificación de racks y rutina 5S**.

---

## Arquitectura General

```text
  [ ERP / SAP Interno ]
       │
       ├── 1) Exportación diaria CSV (Reporte ALM020)
       │        │
       │        ▼
       │   Google Sheets: INVENTARIO (Pestaña SAP_Hoy)
       │        │  └── Menú "📦 Almacén > Sincronizar con SAP_Hoy"
       │        ▼
       │   Pestaña Inventario (Stock + Ubicación + Caja) ◄──► Sin_Stock (Respaldo)
       │        │                                        ◄──► Historial (Auditoría)
       │        │
       ├── 2) Registro de Pedidos (Hoja NP / Pedidos)
       │        │  └── Filtro en vivo: APROBADO / REGISTRADO (Atendido = FALSE)
       │        ▼
       └────► [ Google Apps Script (Code.gs) ] ◄──► [ Bot de Telegram ]
                                                          │
                                         Operarios en pasillos / racks con
                                         etiquetas de código de barras
```

---

## Qué incluye este repositorio

| Sección / Módulo | Acceso directo | Contenido principal |
| :--- | :--- | :--- |
| **🚀 Manual de Inicio del Día** | [`docs/manual-inicio-del-dia.md`](docs/manual-inicio-del-dia.md) | **Guía operativa paso a paso** desde el inicio hasta el cierre del turno: sincronización diaria con ERP, revisión de NPs críticas, ingresos nuevos, atención en ventanilla, rutina 5S y referencia rápida de comandos. |
| **📦 Proyecto 1: Inventario & Bot** | [`proyecto-1-inventario-bot-telegram/README.md`](proyecto-1-inventario-bot-telegram/README.md) | Estructura de las 7 pestañas en Google Sheets, sincronización diaria `SAP_Hoy`, carga masiva de ubicaciones, Bot de Telegram, código unificado `Code.gs` y plantilla opcional en Python + Playwright. |
| **📋 Proyecto 2: Control de NP & Mejoras** | [`proyecto-2-control-np-y-mejoras-almacen/README.md`](proyecto-2-control-np-y-mejoras-almacen/README.md) | Cruce en tiempo real con Notas de Pedido (`NP`) pendientes, análisis de códigos críticos y 5 mejoras estratégicas sobre el ERP y la operación del almacén. |
| **🏷️ Codificación de Racks Gigantes** | [`proyecto-2-control-np-y-mejoras-almacen/docs/codificacion-racks-pasillos.md`](proyecto-2-control-np-y-mejoras-almacen/docs/codificacion-racks-pasillos.md) | Estándar `PSJ#-LADO-CUERPO-NIVEL` para los 4 pasillos (8 caras), rotulación física con tótems a 1.50 m, zonas encintadas en piso, plan 5S y plantilla CSV. |
| **🔒 Seguridad y Depuración** | [`docs/seguridad-y-buenas-practicas.md`](docs/seguridad-y-buenas-practicas.md) | Checklist para revocar tokens, configurar `CHATS_AUTORIZADOS`, proteger pestañas en Sheets y depurar inconsistencias actuales. |

---

## Estado Actual del Proyecto (Línea Base)

* **Catálogo activo sincronizado:** 1,766 códigos únicos con stock > 0 (procesados desde 35,915 filas del reporte CSV `ALM020` del ERP).
* **Cobertura de ubicaciones:** 1,311 códigos con ubicación cargada (~74.2 %) y 455 pendientes de mapear (principalmente 56 baterías prefijo `100...` y 392 ítems prefijo `600...`), más 59 ubicaciones respaldadas en `Sin_Stock`.
* **Notas de Pedido (NP) pendientes:** 61 líneas activas (47 NPs únicas / 51 códigos únicos) en estados `APROBADO` o `REGISTRADO`, incluyendo alertas automáticas sobre 6 códigos críticos con stock libre estimado ≤ 0.
* **Racks gigantes:** Codificación alfanumérica definida (`PSJ#-LADO-CUERPO-NIVEL`) para 4 pasillos / 8 caras (3 niveles en `PSJ1-I` y `PSJ4-D`; 4 niveles en las otras 6 caras).

---

## Estructura del Repositorio

```text
almacen-sistema-gestion/
├── README.md
├── .gitignore
├── docs/
│   ├── manual-inicio-del-dia.md
│   └── seguridad-y-buenas-practicas.md
├── proyecto-1-inventario-bot-telegram/
│   ├── README.md
│   ├── apps-script/
│   │   └── Code.gs
│   └── automatizacion-opcional-python/
│       ├── .env.example
│       ├── actualizar_sap.py
│       └── requirements.txt
└── proyecto-2-control-np-y-mejoras-almacen/
    ├── README.md
    ├── docs/
    │   └── codificacion-racks-pasillos.md
    └── templates/
        └── plantilla_codificacion_racks.csv
```

---

## Puesta en Marcha desde Cero (Resumen)

1. **Preparar Google Sheets (`INVENTARIO`):** crear/mantener las 7 pestañas (`Inventario`, `SAP_Hoy`, `Sin_Stock`, `Historial`, `Carga_Ubicaciones`, `Vista_Sincronizada` y `Resumen`).
2. **Instalar Apps Script:** copiar el archivo [`proyecto-1-inventario-bot-telegram/apps-script/Code.gs`](proyecto-1-inventario-bot-telegram/apps-script/Code.gs) en **Extensiones → Apps Script** dentro de la hoja `INVENTARIO`.
3. **Configurar credenciales:** completar `TOKEN`, `WEB_APP_URL`, `CHATS_AUTORIZADOS` y `NP_SHEET_ID` en la sección 1 del script.
4. **Autorizar permisos:** ejecutar `probarNP` y `sincronizarDesdeSap` desde el editor para otorgar permisos de Google Drive/Sheets.
5. **Publicar Web App y activar Webhook:** desplegar como Aplicación Web (*Ejecutar como: Yo* / *Acceso: Cualquier usuario*), copiar la URL en `WEB_APP_URL`, publicar nueva versión y ejecutar `activarWebhook`.
6. **Seguir la rutina diaria:** abrir el **[Manual de Inicio del Día](docs/manual-inicio-del-dia.md)** para operar cada jornada en orden.

---

## Hoja de Ruta Sugerida (Próximos Pasos)

1. **Seguridad inmediata:** revocar tokens que hayan quedado expuestos en capturas y poblar `CHATS_AUTORIZADOS`.
2. **Rotulación de racks gigantes:** iniciar por el Pasillo 1 (`PSJ1-I` y `PSJ1-D`), que concentra 160 códigos sin coordenada exacta.
3. **Limpieza de ubicaciones:** estandarizar zonas con espacios (`RACKS PSJ1` → `PSJ1-...`, `RACKS TUBOS` → `TUBOS-...`, `REJA AZUL` → `REJA-AZUL`) y corregir códigos concatenados (`60000012`).
4. **Rutina 5S diaria (10 min):** ubicar `SAP (nuevo)` al sincronizar y auditar 1 cuerpo de rack al día usando `/estante`.
5. **Evolución del Bot:** agregar comando `/sinubicar`, columna `Reserva` para stock en niveles altos (3 y 4) y alertas de NPs vencidas (> 48–72 h sin retiro).
