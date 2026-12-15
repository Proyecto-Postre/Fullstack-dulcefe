# Manual 07: Configuración de Tienda y Reglas Operativas — Dulce Fe ERP

Esta guía explica de forma directa y sencilla qué hace cada opción de la pantalla **Configuración** (`/admin?tab=configuracion`) y cómo usarla en el día a día sin necesidad de tocar código.

---

## Cómo entrar y cómo guardar cambios

1. Ingresa al panel administrativo (`/admin`) y abre el módulo **Configuración** (en el menú lateral en PC, o en el menú hamburguesa en celular).
2. En **PC** verás las 4 secciones a la izquierda; en **celular** verás una grilla limpia de 4 botones arriba (`Tienda`, `Entregas`, `Pagos`, `Operación`).
3. Cuando modifiques cualquier dato, aparecerá automáticamente una barra oscura fija en la parte inferior con **Descartar** (vuelve a los valores anteriores) y **Guardar** (aplica los cambios al instante en toda la tienda web y en las validaciones del servidor).
4. Todos los cambios quedan registrados automáticamente en el módulo de **Auditorías** (`settings.update`).

---

## Sección 1: Tienda y Límites

Controla si la tienda recibe pedidos, los avisos públicos, los canales de contacto y los topes de compra.

### Estado Operativo y Anuncios
- **Recibir pedidos en tienda web:** Switch principal de apertura. Si lo apagas, nadie podrá agregar productos ni finalizar compras en la web (ideal para feriados, mantenimiento o cuando la agenda está llena).
- **Mensaje cuando la tienda está pausada:** Texto que verán los clientes en la franja superior y en el checkout mientras la tienda esté cerrada (ej. *"Cerramos pedidos por feriado, volvemos el lunes"*).
- **Mostrar banner superior de anuncio:** Enciende una barra visible arriba de toda la tienda para comunicar campañas, promociones o avisos especiales (ej. *"Pedidos abiertos para Día de la Madre"*). Solo aparece si la tienda está abierta.

### Contacto, Redes Sociales y Textos Base
- **Número oficial de WhatsApp:** Celular peruano de atención (el prefijo `+51` es fijo; solo escribes los 9 dígitos). Actualiza automáticamente el botón de WhatsApp del pie de página y del menú móvil.
- **Conservación por defecto:** Texto de respaldo que se muestra en el detalle del producto cuando un postre no tiene un tiempo de conservación propio cargado (por defecto `3-4 días`).
- **Saludo predeterminado de WhatsApp (Footer):** Mensaje prellenado que le aparece al cliente cuando toca el botón de WhatsApp en la web.
- **Instagram / TikTok / Facebook URL:** Si pegas el enlace de tus redes, aparecerán sus íconos en el pie de página. Si los dejas vacíos, no se muestran.

### Límites Comerciales del Carrito
- **Monto mínimo de pedido (S/):** Impide finalizar compras por debajo de ese monto (coloca `0` si no quieres mínimo). Útil para evitar pedidos muy pequeños que no cubren la logística.
- **Máx. unidades por producto:** Cantidad máxima que un cliente puede elegir de un mismo producto en la web (`1` a `50`). Si alguien necesita más, el sistema le indica coordinar por WhatsApp.
- **Máx. productos distintos (líneas):** Número máximo de ítems diferentes en un solo pedido web (`1` a `30`).

---

## Sección 2: Entregas y Horarios

Define cómo pueden pedir los clientes, cuánto cuesta el envío y qué días u horas están habilitados.

### Modalidades de Pedido y Tarifa de Envío
- **Envío a domicilio / Punto de encuentro / Pedido por WhatsApp:** Switches individuales para prender o apagar cada modalidad en el checkout. Si apagas una (por ejemplo, si un día no hay motorizado), desaparece del checkout y el sistema selecciona automáticamente otra opción activa. Siempre debe quedar al menos una encendida.
- **Exigir teléfono obligatorio en modo WhatsApp Chat:** Si lo activas, el cliente deberá dejar su celular peruano de 9 dígitos incluso cuando elija coordinar por WhatsApp.
- **Política de envío (Delivery):**
  - *A coordinar (S/ 0 en web):* No suma envío al total; se coordina aparte.
  - *Tarifa plana fija (S/):* Suma un costo fijo de envío a todos los pedidos con delivery a domicilio.
  - *Tarifa fija + Gratis desde monto:* Cobra la tarifa fija, pero pasa a **Gratis** automáticamente cuando el pedido alcanza o supera el monto configurado.
  *(Nota: Punto de encuentro y WhatsApp Chat no suman costo de envío web).*
- **Puntos de encuentro sugeridos / permitidos:** Puedes agregar lugares frecuentes (estaciones, centros comerciales, etc.) que aparecerán como botones rápidos en el checkout. Si desactivas **"Permitir escribir otro punto libre"**, el cliente solo podrá elegir de tu lista aprobada.
- **Aviso de reparto a domicilio / Aviso de punto de encuentro:** Textos informativos que se muestran al cliente dentro del formulario de entrega.

### Calendario, Anticipación y Franjas Horarias
- **Hora de corte:** Hora límite del día (formato 24h, ej. `16:30`).
- **Días antes corte / Días después corte:** Cuántos días mínimos de anticipación exige el calendario si el cliente compra antes o después de la hora de corte (ej. `2` días antes de las 4:30 PM y `3` días después).
- **Cupo máx./día:** Límite máximo de pedidos que puede recibir el taller para una misma fecha de entrega (`0` = ilimitado). Cuando una fecha llega al tope, el servidor bloquea nuevos pedidos para ese día y pide elegir otra fecha.
- **Permitir "Horario especial / entrega anticipada":** Controla si el cliente puede marcar la casilla de urgencia para saltarse los días mínimos de anticipación. Apágalo en campañas fuertes cuando la cocina no pueda aceptar pedidos urgentes.
- **Franjas horarias (`Mañana`, `Noche`, `Especial / En el día`):**
  - Puedes activar o desactivar cada franja.
  - Editar su etiqueta visible.
  - Elegir la hora exacta de **Inicio** y **Fin** en `Mañana` y `Noche` (con selectores de hora reales para evitar errores de formato).
- **Días de la semana bloqueados:** Toca los días (ej. `Dom`) en los que el taller no hace entregas; quedarán deshabilitados en el calendario del cliente.
- **Fechas específicas cerradas (feriados):** Agrega fechas puntuales (Navidad, Año Nuevo, vacaciones) para bloquearlas en el calendario y en el servidor.

---

## Sección 3: Pagos y Cuentas

Controla qué medios de pago se aceptan, sus restricciones y los datos oficiales de cobro.

### Métodos de Pago y Reglas de Cobro
- **Efectivo / Yape / Plin / Tarjeta (Link):** Prende o apaga cada método de pago en el checkout (siempre debe quedar al menos uno activo). Si activas **Tarjeta / Link**, podrás escribir las instrucciones que verá el cliente.
- **Tope máx. Efectivo (S/):** Monto máximo permitido para pagar contra entrega (`0` = sin límite). Por ejemplo, si pones `80`, los pedidos mayores a `S/ 80.00` ocultarán Efectivo y pedirán pago digital (Yape/Plin) para proteger tu inversión de insumos.
- **Voucher obligatorio:** Si está activo, el cliente no podrá confirmar un pedido por Yape o Plin sin haber subido primero la captura del comprobante.
- **N° operación obligatorio:** Si está activo, exige que el cliente escriba el código o número de operación de su transferencia antes de confirmar.

### Cuentas Yape y Plin
- **Número y Titular:** Datos oficiales que ve el cliente al elegir Yape o Plin (el celular acepta solo 9 dígitos peruanos).
- **Código QR y Vista Previa:**
  - Toca la miniatura del QR para abrirlo en grande y verificar exactamente qué código está cargado.
  - Usa **Cambiar QR Yape / Plin** para subir una nueva imagen (PNG, JPG o WebP hasta 2 MB) y luego presiona **Guardar Cambios**.

---

## Sección 4: Operación y Costeo

Ajustes internos del ERP que solo afectan al equipo de producción, costos y notificaciones (ninguno de estos datos internos es visible para el público).

### Inventario y Costeo (Escandallo)
- **Modo estricto de stock de insumos en catálogo:** Si lo activas, cualquier producto cuya receta tenga `0` unidades producibles por falta de insumos en almacén pasará automáticamente a **No disponible** en la tienda web. Si lo dejas apagado, el catálogo opera 100% bajo pedido (a 48h).
- **Alerta "Por agotarse" (`<= u.`):** Define desde cuántas unidades producibles el Dashboard y la Vitrina muestran la alerta ámbar de insumos bajos (por defecto `2`).
- **Margen sugerido (%) y Costos CIF base (Empaque, Servicios/Horno, Mano de obra):** Valores base que utiliza el módulo de Escandallo para calcular precios sugeridos y prellenar costos indirectos.

### Cocina (KDS), Fidelización y Alertas
- **KDS Urgente (min) / KDS Atención (min) / Hora límite KDS:** Controlan cuándo una comanda en la pantalla de cocina cambia a color ámbar (**Atención**) o rojo (**Urgente**), y qué hora límite se asume si el pedido no especificó hora exacta. *(Atención siempre debe ser mayor que Urgente).*
- **Programa de Puntos Dulce Fe activo y Puntos por cada S/ 1.00:** Permite pausar temporalmente la acumulación de puntos o activar campañas especiales (por ejemplo, `2` puntos por cada Sol en fechas festivas). Se refleja en el cálculo al completar órdenes y en el perfil del cliente.
- **Enviar correos de nuevos pedidos (Resend):** Activa o silencia el correo automático al administrador cada vez que entra un pedido.
- **Despachar webhooks hacia n8n:** Activa o pausa el envío de eventos hacia tus automatizaciones externas (útil durante pruebas).
- **Correo destino para alertas de pedidos:** Permite cambiar el correo que recibe los avisos de pedidos sin tocar variables de entorno. Si lo dejas vacío, usa el correo configurado por defecto en el servidor.

---

## Casos Prácticos Rápidos

1. **Llegaste al tope de pedidos por una campaña (ej. Día de la Madre):**
   - Ve a **Tienda** -> apaga **Recibir pedidos en tienda web** -> escribe la fecha de reapertura en el mensaje -> **Guardar**.
2. **Quieres evitar pedidos falsos o sin adelanto en pedidos grandes:**
   - Ve a **Pagos** -> coloca `80` en **Tope máx. Efectivo** y enciende **Voucher obligatorio** -> **Guardar**.
3. **Un fin de semana no tendrás motorizado pero sí entregas en punto de encuentro:**
   - Ve a **Entregas** -> apaga **Envío a domicilio** y deja encendido **Punto de encuentro** -> **Guardar**.
4. **Cambiaste de cuenta o QR de Yape:**
   - Ve a **Pagos** -> actualiza número/titular -> sube el nuevo QR -> tócalo para comprobarlo en grande -> **Guardar**.
