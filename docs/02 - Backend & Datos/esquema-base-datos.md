---
tipo: db-architecture
modulo: database-core
motor: PostgreSQL (Supabase)
estado: implementado-enterprise
relacionado:
  - "[[plan-maestro]]"
  - "[[formulas-costeo]]"
  - "[[api-endpoints]]"
  - "[[sql/README]]"
  - "[[fase-6-producto-kds-informe-ejecucion]]"
  - "[[refinamiento-ui-auth-checkout-kds-informe]]"
ultima_actualizacion: 2026-12-15
---

# 🗄️ Esquema de Base de Datos — Dulce Fe ERP & E-Commerce

Este documento define la **arquitectura relacional oficial y completa** de la base de datos de Dulce Fe en PostgreSQL / Supabase, asegurando total coherencia entre la capa de datos, los tipos de TypeScript (`app/types/database.types.ts`) y las políticas de seguridad Row Level Security (RLS).

---

## 📊 Diagrama Entidad-Relación Oficial (ERD)

```mermaid
erDiagram
    CATEGORIES ||--o{ PRODUCTS : "clasifica"
    PROFILES ||--o{ ORDERS : "realiza"
    PROFILES ||--o{ ADDRESSES : "registra"
    ORDERS ||--|{ ORDER_ITEMS : "contiene"
    ORDERS ||--o{ INVENTORY_MOVEMENTS : "descuenta/revierte"
    PRODUCTS ||--o{ ORDER_ITEMS : "se vende en"
    PRODUCTS ||--|{ RECIPE_ITEMS : "requiere escandallo"
    RAW_MATERIALS ||--|{ RECIPE_ITEMS : "se usa como insumo"
    RAW_MATERIALS ||--o{ INVENTORY_MOVEMENTS : "registra kardex"

    CATEGORIES {
        string id PK "slug unico (ej. tortas-clasicas)"
        string name "Tortas Clasicas, Postres Individuales"
        string icon "lucide icon identifier"
        int sort_order "Orden de presentacion en vitrina"
        boolean is_active "Visibilidad en catalogo"
        timestamp created_at
    }

    PROFILES {
        uuid id PK "auth.users.id"
        string email
        string full_name
        boolean is_admin "Control de acceso a /admin"
        string role "admin | customer | kitchen"
        string phone "Celular 9 digitos Peru"
        int points "Puntos de fidelidad Dulce Fe"
        timestamp created_at
    }

    ADDRESSES {
        uuid id PK
        uuid profile_id FK
        string address_line "Direccion exacta"
        string reference "Referencia de entrega"
        string district "Distrito de Lima"
        boolean is_default "Direccion predeterminada"
        timestamp created_at
    }

    PRODUCTS {
        bigint id PK
        string category_id FK "Nullable: Enlace a categories"
        bigint parent_product_id FK "Nullable: Producto padre para agrupar variantes"
        string variant_label "Etiqueta de presentacion (ej. Caja x25, Caja x50)"
        string name "Nombre del postre/torta"
        decimal price "Precio de venta al publico (S/)"
        string image_url "Bucket storage product_images"
        text description "Notas de autor e ingredientes finos"
        string shelf_life "Recomendacion de conservacion artesanal"
        int portions "Porciones sugeridas por presentacion"
        boolean is_featured "Exhibicion en Vitrina de Portada"
        boolean is_available "Disponibilidad comercial temporal (a pedido)"
        boolean is_visible "Visibilidad publica en catalogo"
        timestamp created_at
    }

    RAW_MATERIALS {
        bigint id PK
        string name "Harina pastelera, Mantequilla, etc."
        string unit "kg | gr | lt | ml | und"
        decimal purchase_price "Precio de compra del empaque (S/)"
        decimal purchase_quantity "Cantidad comprada en unidad base"
        decimal stock "Inventario disponible en almacen"
        timestamp created_at
    }

    RECIPE_ITEMS {
        bigint id PK
        bigint product_id FK
        bigint raw_material_id FK
        decimal quantity_used "Cantidad requerida por unidad"
        timestamp created_at
    }

    ORDERS {
        uuid id PK "Identificador unico de orden"
        uuid profile_id FK "Nullable: Permite Guest Checkout"
        string customer_name "Nombre del cliente"
        string customer_phone "WhatsApp 9 digitos Peru"
        string address "Direccion o Recojo en Tienda"
        decimal total_amount "Total liquidado en S/"
        string status "pending | processing | ready | completed | cancelled"
        string payment_method "cash | yape | plin | card"
        string payment_status "pending | verified | rejected"
        string payment_receipt_url "Comprobante en storage"
        string tracking_token "Token criptografico HMAC Ley 29733"
        jsonb cost_snapshot "Snapshot inmutable de escandallo"
        int total_cost_cents "COGS en centimos"
        int gross_margin_cents "Margen bruto en centimos"
        text cancellation_reason "Motivo si fue cancelada"
        date delivery_date "Fecha de entrega"
        string delivery_time "Rango horario"
        text notes "Dedicatoria o notas"
        timestamp created_at
    }

    ORDER_ITEMS {
        bigint id PK
        uuid order_id FK
        bigint product_id FK
        int quantity "Unidades vendidas"
        decimal price_at_time "Precio historico congelado"
        timestamp created_at
    }

    INVENTORY_MOVEMENTS {
        uuid id PK
        bigint raw_material_id FK
        uuid order_id FK
        string type "order_consumption | manual_adjustment | cancellation_reversal | waste_declaration"
        decimal quantity_delta "Variacion de stock"
        decimal stock_before "Saldo previo"
        decimal stock_after "Saldo resultante"
        string reason "Explicacion de merma o ajuste"
        timestamp created_at
    }
```

---

## 🏛️ Catálogo de Tablas y Diccionario de Datos

### 1. Núcleo de Costeo & Escandallo (ERP)

Estas tablas alimentan las fórmulas matemáticas detalladas en [[formulas-costeo]].

#### `raw_materials` (Almacén de Materias Primas)
Almacena insumos comprados al por mayor con su respectivo costo de adquisición y unidad de medida.
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY`, PK)
* **`name`** (`VARCHAR(150)`, NOT NULL): Nombre del ingrediente (ej. *Harina sin preparar*, *Cobertura Bitter 70%*).
* **`unit`** (`VARCHAR(20)`, NOT NULL): Unidad de medida (`kg`, `gr`, `lt`, `ml`, `und`).
* **`purchase_price`** (`NUMERIC(10, 2)`, NOT NULL): Precio pagado por el volumen total en Soles (S/).
* **`purchase_quantity`** (`NUMERIC(10, 4)`, NOT NULL): Cantidad contenida en la presentación comprada.
* **`stock`** (`NUMERIC(10, 4)`, DEFAULT 0): Balance actual disponible en almacén.
* **`costo_unitario_calculado`** (Fórmula en runtime):
  $$\text{Costo Unitario} = \frac{\text{purchase\_price}}{\text{purchase\_quantity}}$$

#### `recipe_items` (Ficha Técnica / Escandallo)
Relaciona cada producto con los gramos o mililitros exactos que consume de cada materia prima.
* **`id`** (`BIGINT`, PK)
* **`product_id`** (`BIGINT REFERENCES products(id) ON DELETE CASCADE`, FK)
* **`raw_material_id`** (`BIGINT REFERENCES raw_materials(id) ON DELETE RESTRICT`, FK)
* **`quantity_used`** (`NUMERIC(10, 4)`, NOT NULL): Cantidad del insumo utilizada para producir una unidad del postre.

---

### 2. Catálogo Comercial (Storefront)

#### `categories` (Categorías Dinámicas de Catálogo)
Permite categorizar la vitrina desde base de datos según [[refinamiento-ui-auth-checkout-kds-informe]].
* **`id`** (`TEXT`, PK): Slug único (ej. `tortas-clasicas`, `postres-individuales`).
* **`name`** (`TEXT`, NOT NULL): Nombre visible en vitrina.
* **`icon`** (`TEXT`, DEFAULT `'lucide:sparkles'`, NOT NULL): Identificador de icono Lucide.
* **`sort_order`** (`INT`, DEFAULT 0, NOT NULL): Orden de presentación en el filtro.
* **`is_active`** (`BOOLEAN`, DEFAULT true, NOT NULL): Control de publicación.
* **`created_at`** (`TIMESTAMPTZ`, DEFAULT now())

#### `products` (Catálogo de Postres y Tortas)
* **`id`** (`BIGINT`, PK)
* **`category_id`** (`TEXT REFERENCES categories(id) ON DELETE SET NULL`, NULLABLE): Categoría asociada.
* **`name`** (`VARCHAR(200)`, NOT NULL): Título comercial (ej. *Torta Tres Leches Clásica*).
* **`price`** (`NUMERIC(10, 2)`, NOT NULL): Precio final de venta al cliente en Soles (S/).
* **`stock`** (`INT`, DEFAULT 0): Stock físico disponible para entrega inmediata.
* **`image_url`** (`TEXT`): Enlace público de la imagen alojada en el bucket `product_images` (carpeta `catalog/` para fotos oficiales del catálogo) de Supabase Storage.
* **`description`** (`TEXT`, NULLABLE): Notas de autor, descripción sensorial e insumos seleccionados (máx 400 caracteres recomendados).
* **`shelf_life`** (`TEXT DEFAULT '3-4 días'`): Recomendación de consumo óptimo visible para el cliente (ej. *3-4 días, 1-2 días en frío*).
* **`portions`** (`INT`, NULLABLE): Cantidad aproximada de porciones sugeridas que rinde el postre (ej. 1, 6, 8, 10, 12, 16).
* **`parent_product_id`** (`BIGINT REFERENCES products(id) ON DELETE SET NULL`, NULLABLE): Enlace autorreferencial al producto padre para agrupar presentaciones (ej. `Caja x25`, `Caja x50`, `Caja x100`) en una sola tarjeta de catálogo manteniendo cada `product_id` independiente para recetas, empaques, kárdex y KDS. Indexado mediante `idx_products_parent_product_id`.
* **`variant_label`** (`VARCHAR(80)`, NULLABLE): Etiqueta corta visible en el selector de presentaciones del menú y modal de detalle (ej. `Caja x25`, `Caja x50`, `Caja x100`).
* **`is_featured`** (`BOOLEAN DEFAULT false`, NOT NULL): Flag para exhibición prioritaria en la sección de Vitrina Destacada de la portada.
* **`created_at`** (`TIMESTAMPTZ`, DEFAULT now())

---

### 3. Clientes, Direcciones & Autenticación

#### `profiles` (Perfiles y Fidelización)
Mantiene los datos extendidos de los usuarios conectados con `auth.users` de Supabase.
* **`id`** (`UUID REFERENCES auth.users(id) ON DELETE CASCADE`, PK)
* **`email`** (`VARCHAR(255)`)
* **`full_name`** (`VARCHAR(200)`)
* **`is_admin`** (`BOOLEAN DEFAULT false`): Flag determinante para el acceso a `/admin` validado por la función `is_admin()`.
* **`role`** (`VARCHAR(50) DEFAULT 'customer'`): Roles: `admin`, `customer`, `kitchen`.
* **`phone`** (`VARCHAR(30)`): Teléfono móvil (9 dígitos Perú).
* **`points`** (`INT DEFAULT 0`): Puntos de fidelidad acumulados por compras.
* **`created_at`** (`TIMESTAMPTZ`, DEFAULT now())

#### `addresses` (Libreta de Direcciones de Cliente)
* **`id`** (`UUID DEFAULT gen_random_uuid()`, PK)
* **`profile_id`** (`UUID REFERENCES profiles(id) ON DELETE CASCADE`, FK)
* **`address_line`** (`TEXT`, NOT NULL): Dirección y número.
* **`reference`** (`TEXT`): Referencia para el repartidor.
* **`district`** (`VARCHAR(100)`, NOT NULL): Distrito de Lima metropolitana.
* **`is_default`** (`BOOLEAN DEFAULT false`): Marca si es la dirección predeterminada.
* **`created_at`** (`TIMESTAMPTZ`, DEFAULT now())

---

### 4. Ventas, Pedidos & Pagos (E-Commerce)

#### `orders` (Cabecera de Órdenes)
Soporta tanto **Guest Checkout (Clientes Invitados)** como **Clientes Registrados** ([[ADR-002-guest-checkout-auth-hibrida]]).
* **`id`** (`UUID DEFAULT gen_random_uuid()`, PK)
* **`profile_id`** (`UUID REFERENCES profiles(id) ON DELETE SET NULL`, NULLABLE): `NULL` si fue compra como invitado.
* **`customer_name`** (`TEXT`, NOT NULL)
* **`customer_phone`** (`TEXT`, NOT NULL): WhatsApp para notificaciones automáticas vía n8n.
* **`address`** (`TEXT`): Dirección de entrega o "Recojo en Tienda".
* **`total_amount`** (`NUMERIC(12, 2)`, NOT NULL): Monto total liquidado.
* **`status`** (`VARCHAR(50)`, DEFAULT `'pending'`): Estados canónicos:
  * `pending`: Registrado, esperando pago o confirmación.
  * `processing`: En cocina / producción (mise en place).
  * `ready`: Empacado y listo para despacho.
  * `completed`: Entregado al cliente con éxito.
  * `cancelled`: Cancelado con reversión atómica de stock o registro de merma.
* **`payment_method`** (`VARCHAR(20) DEFAULT 'cash'`): `cash`, `yape`, `plin`, `card`.
* **`payment_status`** (`VARCHAR(20) DEFAULT 'pending'`): `pending`, `verified`, `rejected`.
* **`payment_reference`** (`VARCHAR(100)`): Código de operación o referencia bancaria.
* **`payment_receipt_url`** (`TEXT`): URL pública del comprobante en bucket `payment-receipts`.
* **`payment_verified_at`** (`TIMESTAMPTZ`): Fecha y hora de validación en 1-click.
* **`payment_verified_by`** (`UUID REFERENCES profiles(id)`): Administrador que verificó el pago.
* **`tracking_token`** (`VARCHAR(64) UNIQUE`): Token HMAC-SHA256 para consulta pública sin login ([[ADR-002-guest-order-tracking]]).
* **`cost_snapshot`** (`JSONB`): Snapshot inmutable del escandallo y COGS congelado ([[ADR-008-recipe-versioning]]).
* **`total_cost_cents`** (`INTEGER`): Costo total de bienes vendidos (COGS) en céntimos.
* **`gross_margin_cents`** (`INTEGER`): Margen bruto en céntimos (`total_amount_cents - total_cost_cents`).
* **`cancellation_reason`** (`TEXT`): Motivo registrado en cancelaciones.
* **`inventory_processed`** (`BOOLEAN DEFAULT false`): Marca si los insumos fueron descontados en cocina.
* **`points_awarded`** (`BOOLEAN DEFAULT false`): Marca si los puntos de fidelidad fueron acreditados.
* **`delivery_mode`** (`VARCHAR(30) DEFAULT 'delivery'`): Modalidad de entrega: `delivery` (a domicilio) o `meeting_point` (punto de encuentro acordado).
* **`delivery_slot`** (`VARCHAR(30)`): Franja horaria seleccionada: `morning` (8:00 - 10:00 AM), `night` (7:00 - 10:00 PM), `special` (en el día / previa coordinación).
* **`meeting_point_details`** (`TEXT`): Lugar o parroquia acordada con el cliente para entregas sin costo de delivery.
* **`delivery_date`** (`DATE`): Fecha programada de entrega.
* **`delivery_time`** (`VARCHAR(50)`): Rango horario o descripción amigable (ej. *08:00 - 10:00*, *19:00 - 22:00*, *Por coordinar*).
* **`notes`** (`TEXT`): Dedicatoria o instrucciones especiales.
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

#### `order_items` (Detalle de Productos Comprados)
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY`, PK)
* **`order_id`** (`UUID REFERENCES orders(id) ON DELETE CASCADE`, FK)
* **`product_id`** (`BIGINT REFERENCES products(id) ON DELETE RESTRICT`, FK)
* **`quantity`** (`INT NOT NULL CHECK (quantity > 0)`)
* **`price_at_time`** (`NUMERIC(12, 2) NOT NULL CHECK (price_at_time >= 0)`): Precio unitario congelado.
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

---

### 5. Kardex, Idempotencia & Auditoría Interna

#### `inventory_movements` (Libro Contable de Movimientos de Insumos)
* **`id`** (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
* **`raw_material_id`** (`BIGINT REFERENCES raw_materials(id) ON DELETE RESTRICT`, FK)
* **`order_id`** (`UUID REFERENCES orders(id) ON DELETE SET NULL`, FK, NULLABLE)
* **`type`** (`TEXT NOT NULL CHECK (type IN ('order_consumption', 'manual_adjustment', 'cancellation_reversal', 'waste_declaration'))`)
* **`quantity_delta`** (`NUMERIC(14, 4) NOT NULL`): Variación neta (negativa para consumo, positiva para reposición).
* **`stock_before`** (`NUMERIC(14, 4) NOT NULL`): Saldo anterior al movimiento.
* **`stock_after`** (`NUMERIC(14, 4) NOT NULL`): Saldo resultante.
* **`reason`** (`TEXT`): Motivo descriptivo (ej. cancelación de pedido, ajuste por inventario físico, merma por rotura).
* **`actor_id`** (`UUID`): Usuario o administrador responsable.
* **`request_id`** (`TEXT`): ID de correlación HTTP.
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

#### `checkout_idempotency_keys` (Protección contra Doble Cobro - TTL 24h)
* **`operation`** (`TEXT`), **`principal_scope`** (`TEXT`), **`key`** (`TEXT`) (PK Compuesta)
* **`request_hash`** (`TEXT NOT NULL`): Hash SHA-256 del cuerpo de la petición.
* **`order_id`** (`UUID REFERENCES orders(id) ON DELETE CASCADE`)
* **`lifecycle`** (`TEXT CHECK (lifecycle IN ('processing', 'completed'))`)
* **`status_code`** (`INT DEFAULT 201`)
* **`response_payload`** (`JSONB`)
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`), **`expires_at`** (`TIMESTAMPTZ NOT NULL`)

#### `audit_events` (Bitácora Inmutable de Operaciones Críticas sin PII)
* **`id`** (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
* **`actor_id`** (`UUID`): ID del usuario que ejecutó la acción.
* **`action`** (`TEXT NOT NULL`): Acciones registradas (`checkout.create`, `order.create_admin`, `order.status`, `product.write`, `material.write`, `recipe.write`, `upload.write`, `stock.adjust`, `payment.verify`, `payment.verified`, `payment.rejected`).
* **`entity`** (`TEXT NOT NULL`), **`entity_id`** (`TEXT`), **`result`** (`TEXT CHECK (result IN ('ok', 'error'))`)
* **`request_id`** (`TEXT`), **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

---

### 6. Motor de Tandas Maestras, Rendimientos & Porcionamiento (Fase 7 / ADR-008)

#### `base_recipes` (Recetas Maestras de Producción en Bloque / Taller)
Representa la preparación completa de una masa, relleno o bizcocho en taller.
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY`)
* **`name`** (`TEXT NOT NULL`): Nombre de la tanda (ej. "Tanda Masa Alfajores Clásicos").
* **`description`** (`TEXT`): Instrucciones técnicas de horneado o notas culinarias.
* **`cif_percentage`** (`NUMERIC(5, 2) DEFAULT 0.00`): Costo Indirecto de Fabricación (gas, luz, agua).
* **`labor_cost`** (`NUMERIC(10, 2) DEFAULT 0.00`): Mano de obra asignada por tanda.
* **`profit_margin`** (`NUMERIC(5, 2) DEFAULT 0.00`): Margen objetivo esperado.
* **`created_at`**, **`updated_at`** (`TIMESTAMPTZ DEFAULT now()`)

#### `base_recipe_items` (Insumos Culinarios de la Tanda Maestra)
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY`)
* **`base_recipe_id`** (`BIGINT REFERENCES base_recipes(id) ON DELETE CASCADE`, FK)
* **`raw_material_id`** (`BIGINT REFERENCES raw_materials(id) ON DELETE RESTRICT`, FK)
* **`quantity`** (`NUMERIC(10, 4) NOT NULL CHECK (quantity > 0)`): Gramos o ml consumidos en la tanda.
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

#### `recipe_yields` (Presentaciones y Rendimiento Físico de la Tanda)
Define cuántas piezas o porciones rinde la preparación según el corte o molde.
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY`)
* **`base_recipe_id`** (`BIGINT REFERENCES base_recipes(id) ON DELETE CASCADE`, FK)
* **`output_unit_type`** (`TEXT NOT NULL`): Tipo de rendimiento (`torta_entera`, `porcion_individual`, `docena_bocaditos`, `ciento_bocaditos`, `unidad_miniatura`).
* **`expected_units_yield`** (`NUMERIC(10, 2) NOT NULL CHECK (expected_units_yield > 0)`): Unidades o piezas producidas por tanda.
* **`unit_label`** (`TEXT`): Etiqueta para taller (ej. "80 tapitas", "12 porciones").
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

#### `product_recipe_mappings` (Vínculo Catálogo de Vitrina con Rendimiento de Tanda)
Permite que un producto a la venta deduzca proporcionalmente los insumos de una tanda maestra.
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY`)
* **`product_id`** (`BIGINT REFERENCES products(id) ON DELETE CASCADE`, FK)
* **`recipe_yield_id`** (`BIGINT REFERENCES recipe_yields(id) ON DELETE CASCADE`, FK)
* **`portions_consumed`** (`NUMERIC(10, 2) NOT NULL DEFAULT 1.00 CHECK (portions_consumed > 0)`): Fracción o cantidad de unidades que consume el postre.
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

#### `product_packaging_items` (Materiales de Empaque Desacoplados)
Cajas, cintas, blondas y domos que se descuentan al armar el producto terminado.
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY`)
* **`product_id`** (`BIGINT REFERENCES products(id) ON DELETE CASCADE`, FK)
* **`raw_material_id`** (`BIGINT REFERENCES raw_materials(id) ON DELETE RESTRICT`, FK)
* **`quantity`** (`NUMERIC(10, 2) NOT NULL DEFAULT 1.00 CHECK (quantity > 0)`): Unidades de empaque usadas por postre.
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

#### `piece_waste_logs` (Registro de Mermas y Descargos Rápidos de Taller)
Auditoría cuando se rompen o queman piezas de una tanda antes de llegar a vitrina.
* **`id`** (`BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY`)
* **`product_id`** (`BIGINT REFERENCES products(id) ON DELETE CASCADE`, FK)
* **`recipe_yield_id`** (`BIGINT REFERENCES recipe_yields(id) ON DELETE SET NULL`, FK, NULLABLE)
* **`pieces_wasted`** (`NUMERIC(10, 2) NOT NULL CHECK (pieces_wasted > 0)`): Piezas dadas de baja.
* **`reason`** (`TEXT NOT NULL`): Motivo (rotura, quemado, prueba de calidad).
* **`actor_id`** (`UUID`): Administrador o pastelero responsable.
* **`created_at`** (`TIMESTAMPTZ DEFAULT now()`)

---

## 🔐 Seguridad y Matriz Row Level Security (RLS)

Todas las políticas de seguridad están versionadas en `supabase/migrations/` y aplicadas en producción:

| Tabla / Recurso | Lectura (`SELECT`) | Escritura / Mutación (`INSERT`, `UPDATE`, `DELETE`) |
| :--- | :--- | :--- |
| `categories` | 🌐 **Pública** (`is_active = true`) | 🔒 **Solo Admin** (`is_admin() = true`) |
| `products` | 🌐 **Pública** (Cualquier visitante ve la vitrina) | 🔒 **Solo Admin** (`is_admin() = true`) |
| `raw_materials` | 🔒 **Solo Admin** | 🔒 **Solo Admin** |
| `recipe_items` | 🔒 **Solo Admin** | 🔒 **Solo Admin** |
| `base_recipes` | 🔒 **Solo Admin** (`public.is_admin()`) | 🔒 **Solo Admin** (`public.is_admin()`) |
| `base_recipe_items` | 🔒 **Solo Admin** (`public.is_admin()`) | 🔒 **Solo Admin** (`public.is_admin()`) |
| `recipe_yields` | 🔒 **Solo Admin** (`public.is_admin()`) | 🔒 **Solo Admin** (`public.is_admin()`) |
| `product_recipe_mappings` | 🔒 **Solo Admin** (`public.is_admin()`) | 🔒 **Solo Admin** (`public.is_admin()`) |
| `product_packaging_items` | 🔒 **Solo Admin** (`public.is_admin()`) | 🔒 **Solo Admin** (`public.is_admin()`) |
| `piece_waste_logs` | 🔒 **Solo Admin** (`public.is_admin()`) | 🔒 **Solo Admin** (`public.is_admin()`) |
| `profiles` | 👤 Propietario (`auth.uid() = id`) o 🔒 Admin | 👤 Propietario o 🔒 Admin |
| `addresses` | 👤 Propietario (`auth.uid() = profile_id`) | 👤 Propietario |
| `orders` | 👤 Propietario o 🔒 Admin (Invitados consultan vía `/api/orders/track/:token`) | 🌐 Inserción vía endpoint de checkout / Mutación de estado solo Admin |
| `order_items` | 👤 Propietario de la orden o 🔒 Admin | 🔒 Solo backend transaccional |
| `inventory_movements` | 🔒 **Solo Admin** / Service Role | 🔒 **Solo Service Role** (Inmutable) |
| `checkout_idempotency_keys` | 🔒 **Solo Service Role** | 🔒 **Solo Service Role** |
| `checkout_rate_windows` | 🔒 **Solo Service Role** | 🔒 **Solo Service Role** |
| `audit_events` | 🔒 **Solo Service Role** | 🔒 **Solo Service Role** (Append-only) |
| **Bucket `products`** | 🌐 **Pública** (Imágenes de tortas) | 🔒 **Solo Admin** (Validación Magic Bytes) |
| **Bucket `payment-receipts`**| 🌐 **Pública para comprobantes** | 🔒 **Solo Service Role** (Validación Magic Bytes) |


---

## 🔗 Documentos y Migraciones Relacionadas
- Fórmulas de cálculo de costo por gramo y margen: [[formulas-costeo]]
- Catálogo de endpoints API: [[api-endpoints]]
- Arquitectura de componentes de interfaz: [[componentes-arquitectura]]
- Guía de diseño móvil responsivo: [[guia-diseno-mobile-responsivo]]
- Archivo histórico de scripts y gobernanza: [[sql/README]]

