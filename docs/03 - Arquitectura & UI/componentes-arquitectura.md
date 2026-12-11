# Arquitectura de Componentes y Layouts (Vue 3 / Nuxt 4)

Este documento es una guía técnica exhaustiva para cualquier desarrollador que se integre al proyecto **ERP Dulce Fe**. Aquí explicamos los patrones de diseño frontend adoptados, la responsabilidad de cada capa, el sistema de layouts y las convenciones de estado.

---

## 1. Capa de Cascarón Global (Layouts System)

En Nuxt 4, la carpeta `app/layouts/` define los contenedores estructurales de la aplicación, eliminando la duplicación de headers, footers y drawers en las vistas.

### `app/layouts/default.vue` (Público / Tienda)
- **Propósito:** Aloja la estructura común para los clientes de la pastelería (`/`, `/menu`, `/login`, `/checkout`, `/perfil`).
- **Elementos Integrados:**
  - **Sticky Navbar:** Logotipo de marca con espiga (`lucide:wheat`), tipografía `font-playfair`, navegación activa, botón de carrito reactivo y botón de autenticación dinámico.
  - **CartDrawer Global:** Instanciado una única vez a nivel layout, eliminando su duplicación en cada vista.
  - **Fondo Botánico:** Elementos vectoriales decorativos de hojas en segundo plano.
  - **Footer Institucional:** Mensaje gastronómico, horarios, enlaces rápidos y WhatsApp oficial.

### `app/layouts/admin.vue` (Administración / ERP)
- **Propósito:** Aloja el cascarón de alta densidad para la gestión operativa y financiera de la pastelería (`/admin`).
- **Elementos Integrados:**
  - **Header de Gestión ERP:** Branding `Dulce Fe | ERP`, badge `Costos & Vitrina`, botón "Ver Tienda", datos del admin autenticado y botón de cierre de sesión.
  - **Fondo Botánico ERP:** Vectores de fondo en segundo plano.
  - **Sidebar Drawer Móvil:** Cajón lateral deslizable con acceso a todos los tabs y KDS en celulares.

### `app/layouts/auth.vue` (Autenticación Dedicada)
- **Propósito:** Cascarón inmersivo y enfocado para Login y Registro (`/login`), libre de headers, banners o footers comerciales que distraigan de la conversión.
- **Elementos Integrados:**
  - **Atmósfera Botánica & Iluminación:** Fondo cálido marfil (`#faf7f2`) con dos fuentes difusas de luz ambiental (resplandor ámbar/miel y verde bosque).
  - **Header Flotante:** Píldora de vidrio mate (`bg-white/80 backdrop-blur-md`) con botón "Volver a la tienda" y logotipo con subtítulo artesanal.
  - **Viewport Centrado & Responsivo:** Escala fluidamente desde smartphones hasta pantallas ultrawide (2K/4K) manteniendo equilibrio óptico sin saltos de altura.

---

## 2. Patrón Orquestador (Views / Pages)

En Nuxt 4, la carpeta `app/pages/` determina el enrutamiento. Nuestro objetivo arquitectónico es que las "Pages" no contengan cascarón visual duplicado, sino que actúen como "Orquestadores" o "Controladores de Interfaz".

### `app/pages/admin/index.vue`, `app/pages/admin/pedidos.vue` y `app/pages/admin/kds.vue`
- **`app/pages/admin/index.vue`:** Panel principal de administración del sistema. Usa `layout: 'admin'` y `middleware: 'admin-only'`, renderiza el menú lateral (Sidebar) con pestaña activa sincronizada en `?tab=...`, distribuye estado entre módulos (`activeProductForRecipe`) y aplica carga condicional (`v-if`) por pestaña.
- **`app/pages/admin/pedidos.vue`:** Subruta puente de pedidos administrativos alineada con el patrón `patron-enrutamiento-panel-admin-tabs-vs-rutas.md` para accesos directos o bookmarks sin romper la navegación por pestañas.
- **`app/pages/admin/kds.vue`:** Pantalla táctil dedicada de cocina (Kitchen Display System) protegida por `middleware: 'admin-only'`, conectada a `GET /api/admin/kds/orders` con semáforos de urgencia, agregación de lotes de horneado y avance rápido de comandas.

### `app/pages/faq.vue` y `app/components/ui/FaqAccordion.vue`
- Página pública de Preguntas Frecuentes sobre pedidos anticipados, conservación artesanal, modalidades de entrega (delivery y punto de encuentro) y pagos Yape/Plin, renderizada mediante el componente atómico accesible `FaqAccordion.vue`.

---

## 3. Componentes de Módulo (Smart Components / Tabs)

Los componentes que viven en `app/components/admin/` son "Componentes Inteligentes" (Smart Components). Poseen su propio estado local (`ref`, `reactive`), hacen llamadas asíncronas a la base de datos (Supabase a través de Nitro) y manejan su propio ciclo de vida y manejo de errores.

### `AdminDashboardTab.vue` (Centro de Comando & Métricas)
- **Responsabilidad**: Vista ejecutiva de KPIs operativos (valor de inventario, productos terminados, insumos registrados y stock crítico).
- **Ingeniería Móvil Responsiva**:
  - Carrusel horizontal continuo en `< sm` con auto-rotación cada 4s y 4 puntos indicadores interactivos.
  - Implementación con `container.scrollTo()` para eliminar completamente los tirones verticales de pantalla.
  - Pausa inteligente por visibilidad mediante `isElementInViewport()`.
  - Control segmentado (switch de pestañas) para alternar entre "Productos por agotarse" e "Insumos bajos", reduciendo la altura vertical en un 50%.
  - Paginación dinámica de 5 en 5 en ambas listas operativas para evitar scroll infinito.

### `AdminOrdersTab.vue` (Tablero Kanban & Gestión de Pedidos)
- **Responsabilidad**: Gestión del ciclo de vida de órdenes en tiempo real con columnas kanban y vista tabular.
- **Acciones Operativas**: Transiciones de estado (`pending` -> `processing` -> `ready` -> `completed` / `cancelled`), quiebre atómico de insumos, verificación de pagos en 1-click y apertura de modales de detalle.

### `AdminProductsTab.vue` y `ProductModal.vue` (Vitrina Comercial)
- **Responsabilidad**: CRUD completo de productos finales que se venden al público (ej. "Torta de Chocolate", "Mini Alfajores Clásicos").
- **Flujo de Datos**: Se conecta a la API `/api/products` para listar, crear, editar y eliminar, y a `/api/products/upload` para cargar fotos al bucket público `product_images` en Supabase Storage.
- **Variantes de Presentación**: `ProductModal.vue` permite vincular un producto como variante de un producto padre (`parent_product_id`) y definir su etiqueta corta (`variant_label`, ej. `Caja x25`, `Caja x50`, `Caja x100`), preservando cada `product_id` independiente para recetas, empaques, kárdex y KDS.
- **Interacción con otros módulos**: Emite eventos (`@view-recipe`) hacia el Orquestador (`index.vue`) cuando un administrador desea configurar el escandallo de un producto.

### `AdminMaterialsTab.vue` (Almacén de Insumos)
- **Responsabilidad**: Gestión del inventario de materia prima (harina, huevos, azúcar, etc).
- **Búsqueda & Filtro**: Barra de búsqueda integrada en header con contador reactivo y estado vacío con botón de reinicio.
- **Regla de Negocio Crítica**: Obliga al usuario a definir una **Unidad de Medida** (kg, g, L, ml, und) que será la unidad base para las recetas. Calcula automáticamente el precio base (precio / cantidad) para que el resto del sistema no tenga que hacer esa matemática.

### `AdminRecipesTab.vue` (Escandallos y Rentabilidad)
- **Responsabilidad**: Es el módulo financiero y el corazón matemático del ERP.
- **Funcionamiento Interno**:
  1. Recibe un producto mediante la propiedad `v-model` (el producto activo).
  2. Consulta la tabla cruzada `recipe_items` haciendo un JOIN (`raw_materials (name, unit, purchase_price...)`) para armar la receta.
  3. Tiene estados reactivos para los "Costos Fijos" (Empaque, Luz, Mano de obra).
  4. Recalcula en tiempo real el "Margen Bruto" usando propiedades computadas (`computed`) cada vez que el precio de un insumo o un costo fijo cambia.
- **Capacidad de Exportación**: Contiene la lógica del lado del cliente para construir URLs dinámicas y descargar reportes vía ExcelJS apuntando a `/api/recipes/export`.

### `AdminBatchRecipesTab.vue` (Tandas Maestras & Rendimientos)
- **Responsabilidad**: Gestión de recetas base en lotes (batch recipes), rendimientos en piezas físicas (yields), costos indirectos (CIF) y descargo rápido de mermas de producción.
- **Interacción**: Integra `BatchRecipeModal.vue`, `YieldModal.vue` y `WasteDeclarationModal.vue`, coordinando quiebres en kárdex y desacoplamiento de empaque comercial.

### `AdminAuditTab.vue` (Auditoría, Kárdex & Trazabilidad)
- **Responsabilidad**: Centro de trazabilidad y vigilancia operativa. Integra 4 subvistas especializadas mediante navegación reactiva:
  1. `AuditKardexView.vue`: Movimientos físicos y contables de insumos con exportador Excel (.xlsx).
  2. `AuditEventsView.vue`: Bitácora inmutable de eventos administrativos con inspección de payloads.
  3. `AuditWasteView.vue`: Control histórico de mermas y desperdicios físicos en taller.
  4. `AuditFinancialView.vue`: Auditoría de órdenes con desglose de COGS, CIF, mano de obra y márgenes de ganancia.

---

## 4. Componentes Atómicos UI (`app/components/ui/`)

Estos componentes son agnósticos a la lógica de negocio. Son piezas de Lego reutilizables que garantizan la consistencia visual del *Design System* a lo largo de toda la aplicación. Nunca deben hacer fetchings a la API.

### `CustomDatePicker.vue` (`app/components/ui/CustomDatePicker.vue`)
- Selector de fecha emergente con calendario interactivo, bloqueo de fechas pasadas y formateo instantáneo `DD/MM/AAAA`.

### `CustomTimePicker.vue` (`app/components/ui/CustomTimePicker.vue`)
- Selector de hora emergente con columnas para horas y minutos (intervalos de 15 min), con toggle `AM / PM`.

### `CustomSelect.vue` (`app/components/ui/CustomSelect.vue`)
- Dropdown select totalmente personalizado con soporte para cierre al hacer clic afuera, tipado estricto (0 `any`) y animaciones elásticas suaves.

### `AnimatedGrid.vue` (`app/components/ui/AnimatedGrid.vue`)
- **Propósito:** Cuadrícula de elementos genéricos con animación FLIP de alto rendimiento (60fps en GPU), cero parpadeos y deslizamiento suave en tiempo real al filtrar, reordenar o buscar.
- **Características Clave:**
  1. **Cero Parpadeo:** Elementos que dejan de cumplir el filtro se ocultan de inmediato de forma invisible (`visibility: hidden; opacity: 0; position: absolute`), liberando la celda del grid al instante.
  2. **FLIP Orgánico:** Las tarjetas restantes se deslizan con `transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)` hacia sus nuevas coordenadas sin esperas ni saltos bruscos.
  3. **Aislación de Micro-interacciones:** Envoltorio neutro `.animated-grid-item` que previene colisiones entre el `style="transform: ..."` de Vue FLIP y el `hover:-translate-y-1.5` de las tarjetas hijas.
  4. **Accesibilidad Integrada:** Respeta automáticamente `prefers-reduced-motion: reduce`.

---

## 5. Módulo de Catálogo & Checkout (`app/components/catalog/` y `app/components/checkout/`)

### `app/pages/menu.vue` y `useCatalog.ts`
- Orquesta la vitrina editorial del catálogo con búsqueda reactiva, filtros combinables por categoría, rango de porciones y presupuesto, y agrupación automática de variantes de presentación (`groupCatalogProducts` y `groupedProductSections`).
- Agrupa presentaciones mediante `parent_product_id` (o patrón de nombre en fallback) y ordena variantes por precio ascendente sin duplicar tarjetas en el menú.

### `CatalogHeader.vue` y `CatalogSearchFilter.vue`
- Cabecera editorial de la carta y barra de búsqueda de vitrina con debounce y píldoras de categorías dinámicas leídas desde Supabase. Contenedor con `hide-scrollbar` y desplazamiento táctil horizontal suave.

### `CatalogProductCard.vue`
- Tarjeta de postre con selector interactivo de presentaciones/variantes (`Caja x25`, `Caja x50`, `Caja x100`), actualización dinámica de precio en moneda peruana e indicador visual de stock disponible, botón táctil de agregar a carrito y apertura del modal de detalle.

### `ProductDetailModal.vue`
- Modal de detalle ampliado del producto con fotografía 4:3, notas de autor, conservación (`shelf_life`), selector de presentación/variante con cambio de precio en vivo, control de cantidad y acción directa al carrito.

### `CheckoutCustomerForm.vue`
- Formulario de datos de cliente con validación estricta de teléfono celular Perú (9 dígitos, prefijo `+51` con bandera SVG oficial y contador `x/9`).

### `CheckoutPaymentSection.vue`
- Selector de método de pago (Yape, Plin, Efectivo) con logotipos oficiales integrados y cargador seguro de comprobantes (voucher) con validación de imagen.

---

## 6. Módulo de Perfil de Usuario (`app/components/profile/`)

### `ProfileHeader.vue`
- Cabecera de perfil con bienvenida personalizada, avatar generado, badge de rol y saldo de puntos de fidelidad Dulce Fe.

### `ProfileUserCard.vue`
- Formulario reactivo para actualización de datos personales (nombre, teléfono y cambio de contraseña) con validaciones instantáneas.

### `ProfileAddressModal.vue`
- Modal para gestión de libreta de direcciones con selección de distrito de Lima y casilla de dirección predeterminada.

### `CustomerOrderDetailsModal.vue`
- Ficha detallada de pedido para clientes con desglose de ítems, estado del comprobante de pago, dirección de despacho y total liquidado.

---

## 7. Sistema de Modales y Portales (`z-[9999]`)

Todos los modales de la plataforma (`ProductModal`, `MaterialModal`, `OrderDetailsModal`, `NewOrderModal`, `ProfileAddressModal`, `CustomerOrderDetailsModal`) respetan las siguientes normas arquitectónicas:
1. **Elevación Universal:** `z-[9999]` estricto para garantizar que ningún elemento flotante o barra sticky se superponga sobre ellos.
2. **Teleport Controlado:** Envueltos en `<ClientOnly>` y teleportados a `#admin-modal-portal` o `body` para prevenir desajustes de hidratación SSR.
3. **Ergonomía Móvil:** Contenedor interno con `max-h-[85vh]` y scroll interno suave (`custom-scrollbar`) para evitar que el modal desborde la pantalla al desplegarse teclados virtuales en smartphones.

---

## 8. Módulo de Seguimiento de Pedidos (`app/pages/pedido/[token].vue`)

Permite a los clientes (tanto autenticados como invitados) monitorear en tiempo real el ciclo de preparación y despacho de su pedido mediante un token criptográfico HMAC-SHA256 seguro.

### Componentes y Flujo Operativo:
1. **Acceso Bidireccional desde Mis Pedidos:**
   - En `ProfileOrdersHistory.vue`, cada orden en curso cuenta con el botón primario `"Ver cómo va mi pedido"` enlazado a `/pedido/[tracking_token]`.
   - Las órdenes anteriores disponen del enlace secundario `"Ver seguimiento / detalle"`.
   - La vista de seguimiento incluye el botón `"← Volver a Mis Pedidos"` para navegación fluida.
2. **Timeline Adaptativo (Dual Display):**
   - **Móvil (`< sm`):** Stepper vertical continuo con conectores dinámicos, nodos de 38px con iconos representativos y badge animado `"En curso"`.
   - **Desktop (`sm:`):** Stepper horizontal de 4 columnas conectado por una barra de progreso que avanza porcentualmente según el estado del pedido.
3. **Contextualización WhatsApp vs Compra Directa:**
   - Si la orden fue registrada para coordinar por WhatsApp y está en estado `pending`, el paso 1 muestra `"Solicitud Recibida"` en lugar de `"Pedido Registrado"` para evitar asumir falsamente que el pedido ya fue confirmado antes de coordinar en el chat.
   - La tarjeta de soporte inferior adapta su copy a `"¿Aún no coordinas los detalles de tu pedido?"` con botón de acción directa a WhatsApp prellenado con la referencia `#short_id`.
4. **Detalle Enriquecido con Imágenes y Montos:**
   - Muestra miniaturas oficiales de los postres ordenados, precio unitario, desglose por línea, dirección o modalidad de entrega y total financiero en soles.

---

## 9. Componentes Base de Interfaz: El Estándar `CustomSelect.vue`

Para mantener la coherencia cromática y tipográfica con la identidad botánica de Dulce Fe y evitar inconsistencias entre sistemas operativos, **está estrictamente prohibido usar `<select>` nativo de HTML**.

### `app/components/ui/CustomSelect.vue` (y su alias `app/components/CustomSelect.vue`)
- **Propósito:** Reemplazo integral y estandarizado para todos los desplegables de selección del ERP y la tienda pública.
- **Props Soportadas:**
  - `options: SelectOption[]` — Array de `{ label: string, value: unknown, sublabel?: string, disabled?: boolean }`.
  - `modelValue: unknown` — Valor enlazado bidireccionalmente vía `v-model`.
  - `placeholder?: string` — Texto de apoyo cuando no hay selección (por defecto: `"Seleccionar..."`).
  - `size?: 'sm' | 'md'` — Tamaño compacto (`sm`, h-9 con texto xs) para formularios densos de taller o estándar (`md`, h-11 con texto sm).
  - `bgClass?: string` — Fondo dinámico adaptado al contexto (por defecto: `bg-surface` o `bg-white`).
  - `buttonClass?: string` — Clases de utilidad Tailwind adicionales para el botón principal.
  - `disabled?: boolean` — Deshabilita el control con opacidad al 50% y cursor no permitido.
- **Detalles de Implementación:**
  - Flecha vectorizada de Lucide (`lucide:chevron-down`) centrada matemáticamente con `absolute top-1/2 -translate-y-1/2 right-3 sm:right-4` que rota 180° fluidamente (`transition-transform duration-300`) al abrirse.
  - Cierre automático al hacer clic fuera mediante un overlay fixed transparente (`z-40`).
  - Menú flotante con desenfoque de fondo (`backdrop-blur-md`), borde botánico (`border-brand-primary/20`), scrollbar estilizada verde oliva (`#4A5D23`) e ícono de confirmación `lucide:check` en la opción actualmente seleccionada.

---

## 10. Modales de Taller y Escandallo por Tandas (Fase 7)

### `BatchRecipeModal.vue` (Gestión de Recetas Maestras / Masas Base)
- **Responsabilidad:** Permite al administrador crear o modificar tandas maestras de pastelería, registrando los insumos del almacén, costos indirectos de fabricación (CIF: mano de obra y servicios/gas) y múltiples rendimientos/cortes de porcionamiento.
- **Single-Screen Fit:** Cabecera fija con resumen dinámico, cuerpo scrollable con `max-h-[92vh] flex flex-col` y footer de acciones fijo.
- **Fila Táctil de Insumos:** En pantallas móviles (`< sm`), cada fila de insumo se divide en una línea completa para el `CustomSelect` y una sub-línea inferior para cantidad, unidad, subtotal y botón de eliminación.

### `ProductBatchMappingModal.vue` (Composición Comercial de Productos)
- **Responsabilidad:** Conecta un producto del catálogo comercial con su porción de masa base (tanda maestra + formato de corte + piezas) y sus empaques directos de presentación (caja, bolsa, cinta, etiqueta).
- **KPI Financiero en Vivo:** Calcula en tiempo real el costo de masa, costo de empaques, costo total unitario y margen comercial porcentual/monetario.
- **Controles Estandarizados:** 100% migrado a `CustomSelect` para tanda, corte y empaques.

### `QuickPieceDeductionModal.vue` (Descargo Rápido de Piezas Sueltas)
- **Responsabilidad:** Permite al pastelero registrar la producción física de piezas sueltas (ej: "12 piezas de Torta Selva Negra Mediana") y descontar automáticamente la fracción proporcional exacta de insumos del almacén sin fórmulas manuales.
- **Resumen Instantáneo:** Muestra el porcentaje de tanda consumido, el costo total del descargo y el desglose de insumos antes de confirmar la transacción atómica en Supabase.



