# Guía de Codificación Física para Racks Gigantes y Control 5S

[← Volver al Proyecto 2](../README.md) · [🚀 Ver Manual de Inicio del Día](../../docs/manual-inicio-del-dia.md)

## 1. Diagnóstico del Desorden en Pasillos

Mientras las estanterías medianas ya tienen coordenadas exactas de 4 niveles (ej. `19-E-2-3`), los racks gigantes de pasillo estaban cargados como zonas genéricas con espacios y variantes singular/plural:
* `RACKS PSJ1` / `RACK PSJ1`: 160 códigos
* `RACKS TUBOS` / `RACK TUBOS`: 54 códigos
* `RACKS PSJ2`: 42 códigos
* `RACKS PSJ4` / `RACK PSJ4`: 11 códigos (`RACKS PSJ3`: 2)
* Zonas abiertas: `REJA AZUL` (13), `BUNKER` (8), `COST. BUNKER` (1)

Sin coordenada exacta por cuerpo y nivel, cada bulto se deposita en cualquier hueco libre y los comandos `/estante` y `/mlote` del bot fallan al contener espacios.

---

## 2. Estándar de Codificación (100 % compatible con Telegram)

Formato de 4 bloques **sin espacios**:

```text
PSJ# - LADO - CUERPO - NIVEL
Ejemplo: PSJ1-I-01-1  |  PSJ2-D-05-4
```

| Bloque | Valores | Regla física |
| :--- | :--- | :--- |
| **Pasillo (`PSJ#`)** | `PSJ1`, `PSJ2`, `PSJ3`, `PSJ4` | Identifica cada uno de los 4 pasillos con entrada por rejas azules. |
| **Lado (`LADO`)** | `I` (Izquierdo), `D` (Derecho) | Mirando siempre **desde la reja azul hacia la pared del fondo**. |
| **Cuerpo (`CUERPO`)** | `01`, `02`, `03`… | Tramo entre dos parantes azules (capacidad: 2 pallets por nivel), numerado con 2 dígitos desde la reja hacia el fondo. |
| **Nivel (`NIVEL`)** | `1`, `2`, `3`, `4` | De abajo hacia arriba: `1` = piso, `2` = 1.ª viga naranja, `3` = 2.ª viga, `4` = 3.ª viga. |

> **Opcional por pallet individual:** si en un cuerpo necesitas distinguir ambos pallets, agrega `A` (cerca de la reja) o `B` (hacia el fondo) al final: `PSJ2-D-03-2A` / `PSJ2-D-03-2B`.
>
> **Nota sobre letras existentes en parantes (`P`, `S`, `T`, `C`):** usar `1, 2, 3, 4` es más recomendable porque Google Sheets ordena correctamente de abajo hacia arriba (`1 → 2 → 3 → 4`), mientras que `P, S, T, C` se desordena alfabéticamente (`C, P, S, T`).

---

## 3. Mapa de las 8 Caras de Rack

| Pasillo | Lado | Prefijo | Niveles físicos | Rango por cuerpo `XX` |
| :--- | :--- | :--- | :--- | :--- |
| **Pasillo 1** | Izquierdo *(pared)* | `PSJ1-I` | **3 niveles** | `PSJ1-I-XX-1` a `PSJ1-I-XX-3` |
| **Pasillo 1** | Derecho | `PSJ1-D` | **4 niveles** | `PSJ1-D-XX-1` a `PSJ1-D-XX-4` |
| **Pasillo 2** | Izquierdo | `PSJ2-I` | **4 niveles** | `PSJ2-I-XX-1` a `PSJ2-I-XX-4` |
| **Pasillo 2** | Derecho | `PSJ2-D` | **4 niveles** | `PSJ2-D-XX-1` a `PSJ2-D-XX-4` |
| **Pasillo 3** | Izquierdo | `PSJ3-I` | **4 niveles** | `PSJ3-I-XX-1` a `PSJ3-I-XX-4` |
| **Pasillo 3** | Derecho | `PSJ3-D` | **4 niveles** | `PSJ3-D-XX-1` a `PSJ3-D-XX-4` |
| **Pasillo 4** | Izquierdo | `PSJ4-I` | **4 niveles** | `PSJ4-I-XX-1` a `PSJ4-I-XX-4` |
| **Pasillo 4** | Derecho *(pared)* | `PSJ4-D` | **3 niveles** | `PSJ4-D-XX-1` a `PSJ4-D-XX-3` |

*Zonas complementarias sugeridas sin espacios:* `TUBOS-01-1`, `REJA-AZUL`, `BUNKER`, `COST-BUNKER`.

---

## 4. Rotulación Física de Bajo Costo

1. **Letrero en cada reja azul:** mica A4 en la entrada con `PASILLO 1 (PSJ1)` y flechas `← IZQ (I)` / `(D) DER →`.
2. **Tótem vertical en parante (a 1.50 m del suelo):** una tira vertical en el parante izquierdo de cada cuerpo con todos los códigos de barras de esa columna para escanear desde el piso sin escaleras:
   * **Nivel 4 (Azul/Rojo):** `PSJ2-I-01-4` ↑↑↑
   * **Nivel 3 (Naranja):** `PSJ2-I-01-3` ↑↑
   * **Nivel 2 (Amarillo):** `PSJ2-I-01-2` ↑
   * **Nivel 1 (Verde):** `PSJ2-I-01-1` ↓
3. **Número de cuerpo visible a distancia:** rótulo grande (`01`, `02`, `03`…) centrado en la primera viga naranja de cada tramo.
4. **Tapar etiquetas antiguas:** cubrir rótulos viejos en vigas superiores para evitar escaneos erróneos.
5. **Separación Picking vs. Reserva:**
   * **Niveles 1 y 2:** cajas abiertas, sacos, bidones, IBC y alta rotación.
   * **Niveles 3 y 4:** pallets cerrados / reserva, identificados con hoja A4 mirando al pasillo (código de 8 dígitos + nombre corto + fecha de ingreso).
6. **3 zonas encintadas en el piso (cinta amarilla/negra):**
   * *Ingresos por ubicar*
   * *NPs listas para despacho*
   * *Devoluciones / Cuarentena*
   *(Regla: nada queda apoyado en el pasillo al cierre del turno).*

---

## 5. Plan de Implementación en 3 Semanas

1. **Semana 1 — Foco crítico (`PSJ1`):** rotular Pasillo 1 (160 códigos), encintar las 3 zonas de piso y normalizar espacios en zonas abiertas.
2. **Semana 2 — Barrido móvil con Telegram:** mapear `PSJ1`, `PSJ2` y `TUBOS` con `/mlote` y asignar pallets con `/caja`. Ubicar las 56 baterías (`100...`) y códigos `600...` frecuentes.
3. **Semana 3 — Rutina 5S (10 min/día):**
   * 5 min al sincronizar: ubicar códigos `SAP (nuevo)` el mismo día.
   * 5 min de conteo cíclico exprés: auditar 1 cuerpo diario con `/estante PSJ1-I-01-1`.
   * Revisión semanal de `/np` para liberar pedidos no retirados (> 48–72 h).
