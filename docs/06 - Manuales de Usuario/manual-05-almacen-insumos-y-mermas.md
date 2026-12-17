# Manual 05: Almacén de Insumos, Alertas & Descargo de Mermas

> **Objetivo:** Aprender a registrar compras al por mayor, vigilar las alertas de stock crítico y asentar pérdidas o mermas accidentales sin desfasar el inventario real.

---

## 1. El Almacén de Materias Primas (`AdminMaterialsTab.vue`)

En repostería tú compras por volumen (sacos, cajas, baldes, galones), pero cocinas en gramos y mililitros.

Ruta de acceso: `/admin` > pestaña **"Almacén"**.

### ¿Cómo registrar un insumo nuevo o una compra?
1. Haz clic en **"Nuevo Insumo"** (o en editar sobre uno existente).
2. Ingresa los datos de tu compra:
   * **Nombre:** Ej. *Harina Pastelera Especial*.
   * **Cantidad del paquete:** `50`
   * **Unidad de compra:** `kg`
   * **Precio pagado:** `S/ 120.00`
3. **Magia automática del sistema:**  
   El sistema calcula automáticamente:
   $$\text{Costo por Gramo} = \frac{\text{S/\ 120.00}}{50,000\text{ gramos}} = \mathbf{S/\ 0.0024\text{ por gramo}}$$
   Cuando uses 250 gramos de harina en un queque, el sistema sabrá con exactitud matemática que te costó exactamente **S/ 0.60**.

---

## 2. Alertas de Stock Mínimo y Saldo Negativo (ERP Opción 2)

Cada insumo muestra su estado de existencias en tiempo real:
* **Verde:** Tienes stock suficiente para operar varios días.
* **Amarillo:** El ingrediente está cerca del límite. Es hora de programar compra.
* **Rojo (`Pendiente de compra` / Saldo negativo):** Cuando pasas un pedido a preparación sin haber registrado todavía la compra del insumo, el sistema **no bloquea la cocina** (modo flexible por defecto): descuenta los gramos usados y deja el saldo en negativo (ej. `-500 g`), mostrando una alerta visual en el Dashboard y en Almacén para indicarte exactamente cuánto debes reponer.

> **Modo Estricto (Opcional):** Si en el futuro prefieres que el sistema impida pasar un pedido a preparación cuando falten insumos, puedes activar *"Bloqueo estricto por stock al pasar a preparación"* en `/admin` > **Configuración** > **Operaciones**.

### ¿Cómo registrar una reposición con el botón `+ Compra`?
1. En `/admin` > **Almacén**, haz clic en **`+ Compra`** en la fila del insumo comprado.
2. Ingresa la **cantidad comprada** en su unidad base (`g`, `ml` o `und`) y, si el precio del paquete cambió, actualiza el **precio de compra**.
3. El modal te mostrará la **vista previa del nuevo saldo** antes de guardar. Por ejemplo, si tenías `-500 g` y compras `1000 g`, el nuevo saldo queda automáticamente en `+500 g`.
4. Al confirmar, se suma el stock sin sobrescribir el historial y queda asentado en el **Kárdex** (`inventory_movements`).

---

## 3. ¿Qué hacer si un postre o lote se estropea? (Descargo Rápido de Mermas)

En cualquier taller pastelero ocurren imprevistos: un bizcocho se quema en el horno, se rompe una tartaleta al desmoldar o se vence un insumo refrigerado.

**Error común:** No registrarlo y dejar que el inventario virtual diga que hay harina o postres cuando en realidad ya no existen.

### La Solución: Botón "Descargo Rápido" (`Quick Deduction`)
1. En `/admin` > pestaña **"Tandas"** o **"Almacén"**.
2. Haz clic en el botón con ícono de advertencia **"Descargo Rápido / Merma"**.
3. Selecciona qué se dañó:
   * *Opción 1: Merma de Insumo directo* (ej. Se derramó 1 litro de leche).
   * *Opción 2: Merma de Tanda / Porciones* (ej. Se quemó 1 molde de queque).
4. Elige el motivo del descarte: *Quemado*, *Vencimiento*, *Accidente en manipulación* o *Muestra de cata*.
5. Presiona **"Confirmar Descargo"**.

**¿Qué pasa luego?**  
* El inventario se ajusta de inmediato restando los insumos perdidos.
* Queda registrado en el historial de costos como pérdida operativa sin ensuciar tus reportes de ventas reales.
