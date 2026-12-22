---
tipo: dashboard
proyecto: Dulce Fe Fullstack
stack: Nuxt 4, Vue 3.5, TypeScript, Tailwind CSS, Supabase, ExcelJS, n8n, Vitest, Playwright
ultima_actualizacion: 2026-12-21
---

# 🍰 Dulce Fe — Centro de Comando

> **Estado:** 🟢 Fases 0–8 Completadas | 🟢 341/341 Tests Pasando (100% Green) | 🌟 **Certificación Integral 10/10 Enterprise**
> **Vista Gráfica:** Presiona `Ctrl + G` en Obsidian para el mapa global.

---

## 📊 Arquitectura del Ecosistema

```mermaid
flowchart TD
    %% Estilos limpios y compactos
    classDef client fill:#e0f2fe,stroke:#0284c7,stroke-width:2px,color:#0369a1;
    classDef api fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#b45309;
    classDef data fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#15803d;
    classDef arch fill:#f3e8ff,stroke:#9333ea,stroke-width:2px,color:#7e22ce;

    subgraph C1["🎨 1. Experiencia de Cliente & Negocio"]
        PM["[[plan-maestro|📄 Plan Maestro]]"]:::client
        LNP["[[logica-negocio-pedidos|🍰 Reglas de Pedidos]]"]:::client
        FC["[[formulas-costeo|💰 Fórmulas Costeo]]"]:::client
    end

    subgraph C2["⚡ 2. Servidor API & Backend"]
        API["[[api-endpoints|⚡ Catálogo Endpoints]]"]:::api
        AP["[[arquitectura-patrones|🏛️ Patrones & Servicios]]"]:::arch
    end

    subgraph C3["🗄️ 3. Base de Datos & Seguridad"]
        EBD["[[esquema-base-datos|🗄️ Esquema Supabase]]"]:::data
        SQL["[[sql/README|📜 Historial Migraciones]]"]:::data
    end

    subgraph C4["🎨 4. Frontend & Componentes"]
        CA["[[componentes-arquitectura|🧩 Componentes Vue]]"]:::arch
        DST["[[design-system-tokens|🎨 Design Tokens]]"]:::arch
        HUI["[[herramientas-ui|🛠️ Herramientas UI]]"]:::arch
    end

    subgraph C5["🏛️ 5. Decisiones Técnicas (ADRs)"]
        ADRS["[[ADR-001-stack-nuxt4-fullstack|🏛️ ADRs 001 al 006]]"]:::arch
    end

    %% Conexiones verticales compactas
    PM --> LNP
    LNP --> API
    FC --> API
    API --> EBD
    EBD --> SQL
    AP --> CA
    CA --> DST
    DST --> HUI
    PM --> ADRS
```

---

## 🗂️ Índice de Documentación (Por Carpetas)

### 📁 01 - Estrategia & Negocio
* [[plan-maestro]] — Especificación general, arquitectura Nuxt 4, Guest Checkout y Roadmap.
* [[logica-negocio-pedidos]] — Ciclo de vida de órdenes, estados de cocina KDS y alertas n8n.
* [[formulas-costeo]] — Algoritmos de costeo en gramos/ml, CIF, mano de obra y margen.
* [[plan-tandas-porcionamiento-recetas]] — Plan Maestro de Tandas (Batch Recipes), Rendimientos (Yield), Descargo Rápido de Piezas y Vitrina A Pedido.
* [[estandarizacion-gramajes-rendimientos-mermas]] — Tablas maestras de gramajes por unidad, rendimientos netos con merma y checklist de calibración para lanzamiento.

### 📁 02 - Backend & Datos
* [[api-endpoints]] — **Catálogo Maestro de Endpoints API** (50 fichas técnicas individuales en `endpoints/` + 10 alias delegados en `/api/admin/*`, cubriendo las 60 rutas de `server/api/`):
  * **Productos:** [[GET-api-products]], [[POST-api-products]], [[GET-api-products-id]], [[PUT-api-products-id]], [[DELETE-api-products-id]], [[POST-api-products-upload]].
  * **Categorías:** [[GET-api-categories]], [[GET-api-admin-categories]], [[POST-api-admin-categories]], [[PUT-api-admin-categories-id]], [[DELETE-api-admin-categories-id]].
  * **Autenticación & Perfil:** [[GET-api-auth-profile]], [[GET-api-profile-orders]].
  * **Materias Primas:** [[GET-api-raw-materials]], [[POST-api-raw-materials]], [[PUT-api-raw-materials-id]], [[POST-api-raw-materials-id-restock]], [[DELETE-api-raw-materials-id]].
  * **Recetas & Excel:** [[GET-api-recipes-productId]], [[POST-api-recipes]], [[DELETE-api-recipes-id]], [[GET-api-recipes-export]].
  * **Carrito (Desactivado 410):** [[GET-api-cart]], [[POST-api-cart]], [[DELETE-api-cart-productId]].
  * **Checkout & Pagos:** [[POST-api-checkout]], [[POST-api-checkout-upload-receipt]].
  * **Tracking Invitados:** [[GET-api-orders-track-token]], [[GET-api-orders-track-token-stream]].
  * **Operaciones Admin & KDS:** [[GET-api-admin-orders]], [[GET-api-admin-orders-id]], [[PATCH-api-admin-orders-id]], [[PATCH-api-admin-orders-id-status]], [[POST-api-admin-orders]], [[POST-api-admin-orders-id-verify-payment]], [[GET-api-admin-orders-id-cost-snapshot]], [[GET-api-admin-kds-orders]].
  * **Tandas Maestras, Porcionamiento & Vitrina (Fases 7–8):** [[GET-api-admin-batch-recipes]], [[POST-api-admin-batch-recipes]], [[GET-api-admin-batch-recipes-id]], [[PUT-api-admin-batch-recipes-id]], [[DELETE-api-admin-batch-recipes-id]], [[POST-api-admin-batch-recipes-quick-deduction]], [[POST-api-admin-product-recipes-mapping]], [[GET-api-admin-product-recipes-productId-composition]], [[GET-api-admin-dashboard-at-risk-products]], [[GET-api-admin-products-production-capacity]].
  * **Auditoría, Kárdex & Trazabilidad (Fase 8):** [[GET-api-admin-audit-kardex]], [[GET-api-admin-audit-events]], [[GET-api-admin-audit-waste]], [[GET-api-admin-audit-financial]].
* [[esquema-base-datos]] — Esquema relacional oficial, tablas `products`, `categories`, `orders`, `order_items`, `profiles`, `addresses`, `inventory_movements`, `raw_materials`, `recipe_items`, `base_recipes`, `base_recipe_items`, `recipe_yields`, `product_recipe_mappings`, `product_packaging_items`, `piece_waste_logs` y RLS.
* [[sql/README]] — Gobernanza de base de datos y catálogo de 25 migraciones oficiales en `supabase/migrations/`.

### 📁 03 - Arquitectura & UI
* [[architecture-refactor-plan]] — Diagnóstico arquitectónico y plan de refactorización.
* [[arquitectura-patrones]] — Patrones de diseño aplicados y composables.
* [[componentes-arquitectura]] — Guía de estructuración de componentes Vue 3.
* [[patron-animacion-grid-flip]] — Patrón de cuadrícula animada FLIP (GPU 60fps) sin parpadeos para catálogos y listados.
* [[guia-diseno-mobile-responsivo]] — Guía de ingeniería y patrones de diseño móvil responsivo (carruseles, tabs, drawers, footer y scrollbars).
* [[design-system-tokens]] — Paleta de colores Dulce Fe, tipografía y bordes.
* [[herramientas-ui]] — Utilidades y librerías de UI (Lucide Icons, Toast, Modal).
* [[patron-enrutamiento-panel-admin-tabs-vs-rutas]] — Patrón de enrutamiento del panel administrativo: pestañas reactivas vs subrutas y puente tolerante a fallos.

### 📁 04 - Informes de Ejecucion (Estructurado por Fases)
* **Fase 0 — Base & Baseline:**
  * [[fase-0-informe-ejecucion]] — Auditoría inicial de dependencias y variables de entorno.
* **Fase 1 — Seguridad & RLS:**
  * [[fase-1-pr-1a-informe-ejecucion]] — Cierre de vulnerabilidad S1 y desactivación 410 de carrito.
  * [[fase-1-pr-1b-informe-ejecucion]] — Guards de servidor `require-user` y `require-admin` en 12 endpoints.
  * [[fase-1-pr-1c-informe-ejecucion]] — Blindaje de `isAdmin` en Pinia y migración SQL de RLS en Supabase.
  * [[fase-1-pr-1d-informe-ejecucion]] — Upload seguro con Magic Bytes, script `db:types` y suite de tests Vitest.
* **Fase 2 — UI Shell & Design System:**
  * [[fase-2-informe-ejecucion]] — Shell Visual, Design System, Layouts `default`/`admin` y Componentes Atómicos UI.
* **Fase 3 — Transaccional & Checkout:**
  * [[fase-3-pr-3a-informe-ejecucion]] — Checkout Seguro, Idempotencia Concurrente, Dinero en Céntimos y Tablas de Apoyo.
  * [[fase-3-pr-3b-informe-ejecucion]] — Frontend Seguro de Checkout, Composable `useCheckout` y Enlace Inviolable de WhatsApp.
  * [[fase-3-pr-3c-informe-ejecucion]] — Transiciones de Estado, Pedidos de Administración y Quiebre de Inventario.
  * [[fase-3-pr-3d-informe-ejecucion]] — Corte de Seguridad S9 en PostgreSQL y Revocación de RPCs.
  * [[fase-3-pr-3e-informe-ejecucion]] — Servicios de Dominio de Catálogo, Insumos y Recetas con Auditoría.
* **Fase 4 — Desacoplamiento Modular:**
  * [[fase-4-pr-4a-informe-ejecucion]] — Desacoplamiento de Perfil de Usuario y Direcciones.
  * [[fase-4-pr-4b-informe-ejecucion]] — Desacoplamiento de Catálogo y Carrito de Compras.
  * [[fase-4-pr-4c-informe-ejecucion]] — Desacoplamiento de Materias Primas e Inventario.
  * [[fase-4-pr-4d-informe-ejecucion]] — Desacoplamiento de Recetas y Costeo de Escandallo.
  * [[fase-4-pr-4e-informe-ejecucion]] — Desacoplamiento de Pedidos Administrativos (Kanban y Modales).
  * [[fase-4-pr-4f-checkout-y-refinamiento-10-10]] — Refinamiento Integral de Checkout UI y Certificación 10/10.
* **Fase 5 — Calidad, Disciplina & CI:**
  * [[fase-5-disciplina-informe-ejecucion]] — **Informe Maestro Consolidado de Fase 5**.
  * [[fase-5-subfase-5.1-eslint-informe]] — ESLint 10 Flat Config y Erradicación Total de `any`.
  * [[fase-5-subfase-5.2-limites-arquitectura-informe]] — Linter de Límites Arquitectónicos (§6.2).
  * [[fase-5-subfase-5.3-ci-type-drift-informe]] — Pipeline CI/CD en GitHub Actions y Type Drift Gate.
  * [[fase-5-subfase-5.4-adrs-informe]] — Formalización MADR 3.0.0 de Deudas Técnicas D1–D8.
  * [[fase-5-subfase-5.5-operaciones-informe]] — Playbook de Operaciones, Resiliencia y Telemetría.
  * [[fase-5-subfase-5.6-a11y-informe]] — Accesibilidad WCAG 2.1 AA en Formularios y Modales.
* **Fase 6 — KDS, Vouchers & Automatización:**
  * [[fase-6-producto-kds-informe-ejecucion]] — **Informe Maestro Consolidado de Fase 6**.
  * [[fase-6-subfase-6.1-tracking-invitados-informe]] — Guest Tracking sin cuenta, Tokens HMAC-SHA256 y Ley 29733 (ADR-002 / D2).
  * [[fase-6-subfase-6.2-reversion-stock-mermas-informe]] — Reversión Atómica de Stock y Declaración de Mermas (ADR-001 / D1).
  * [[fase-6-subfase-6.3-kds-cocina-informe]] — Kitchen Display System (KDS), Semáforos de Urgencia y Agregador de Lotes (Módulo C).
  * [[fase-6-subfase-6.4-pagos-comprobantes-informe]] — Pasarela Yape/Plin, Carga de Vouchers con Magic Bytes y Validación 1-Click (ADR-005 / D5).
  * [[fase-6-subfase-6.5-snapshot-escandallo-informe]] — Snapshot Inmutable de Escandallo y Freeze de COGS (ADR-008 / D8).
  * [[fase-6-subfase-6.6-webhooks-n8n-informe]] — Ecosistema de Webhooks Asíncronos Firmados con HMAC-SHA256 para n8n (ADR-006 / D6).
* **Fase 7 — Tandas Maestras & Rendimientos:**
  * [[fase-7-subfase-7.1-migracion-tandas-informe]] — Capa de Datos & Migración SQL de Tandas (Batch Recipes), Rendimientos y Descargo Rápido.
  * [[fase-7-subfase-7.2-backend-nitro-tandas-informe]] — Backend Nitro & Servicios de Dominio de Tandas, Deducción en Pedidos y Descargo Rápido.
  * [[fase-7-subfase-7.3-ui-admin-tandas-informe]] — Interfaz Administrativa de Tandas Maestras, Rendimientos y Descargo Rápido.
  * [[fase-7-subfase-7.4-dashboard-vitrina-informe]] — Dashboard Preventivo de Productos en Riesgo y Vitrina Comercial Artesanal.
  * [[fase-7-subfase-7.5-pruebas-e2e-cierre-informe]] — Pruebas de Integración de Ciclo Completo, E2E y Cierre de Producción.
  * [[fase-7-adenda-custom-select-responsive-informe]] — Adenda de Estandarización Universal de CustomSelect, Single-Screen Fit y Refinamiento Estético.
* **Fase 8 — Hardening, Atelier & Experiencia Cliente:**
  * [[fase-8-hardening-checkout-mobile-y-asociacion-pedidos-informe]] — Hardening de Checkout Mobile, Asociación de Pedidos y Optimización Administrativa (259 Tests Passing).
  * [[rediseño-experiencia-cliente-atelier-editorial-y-categorias-informe]] — Rediseño Atelier Editorial de Cliente, Gestión de Categorías y Blindaje de Catálogo.
  * [[seguimiento-pedidos-responsivo-informe]] — Rediseño y Responsividad Móvil del Seguimiento de Pedidos.
  * [[refinamiento-ui-auth-checkout-kds-informe]] — Refinamiento UI, Autenticación Dedicada, Checkout Perú (Yape/Plin), Navegación Móvil y KDS.
  * [[hardening-estabilidad-informe-ejecucion]] — Hardening & Estabilidad del Sistema (Fix Modales, RLS Service Role & Sesiones Zombi).
  * [[elevacion-certificacion-10-10-informe-ejecucion]] — Elevación Integral a Calificación 10/10 Enterprise y Cierre Arquitectónico.
  * [[aislamiento-entornos-dev-prod-y-seguridad-credenciales-informe]] — Aislamiento de Entornos Dev/Prod y Seguridad de Credenciales.
  * [[notificaciones-resend-aislamiento-entornos-informe]] — Notificaciones Resend, Detección Unificada de Entornos y Política Cero Emojis.
  * [[auditoria-ux-modalidades-y-erradicacion-alerts-informe]] — Auditoría Integral UX, Modalidades de Entrega, Desacoplamiento Checkout WhatsApp y Erradicación de Alerts.
  * [[informe-manuales-faq-checkout-porciones]] — Manuales Operativos, Página de Preguntas Frecuentes (FAQ), Selector de Modalidad de Checkout y Porciones.
  * [[saneamiento-vulnerabilidades-dependabot-informe]] — Saneamiento de Vulnerabilidades Dependabot, Actualización Segura de Dependencias y Cero Regresiones.
  * [[poblado-catalogo-notion-y-ci-hardening-informe]] — Poblado Oficial de Catálogo desde Notion, Fotos 4:3, Eliminación Segura y Hardening CI/CD.
  * [[modulo-auditoria-kardex-informe-ejecucion]] — Módulo Administrativo de Auditoría, Kárdex de Insumos, Bitácora de Eventos y Exportación Excel (303 Tests Passing).
  * [[mejora-vistas-menu-y-variantes-presentacion-informe]] — Rediseño de Vistas de Menú, Agrupación de Variantes de Presentación (Migración #20) y Catálogo Fotográfico en Storage (306 Tests Passing).
  * [[modelo-a-pedido-capacidad-insumos-y-blindaje-checkout-informe]] — Modelo 100% a Pedido (Migraciones #22 y #23), Motor de Capacidad por Insumos, Acordeón/Modal Admin, CustomSelect con Teleport y Blindaje de Checkout/Carrito (320 Tests Passing).
  * [[escandallo-base-y-inventario-flexible-informe]] — Escandallo Base calibrado en `dulcefe-dev` (36 tandas maestras, 57 insumos, 50 rendimientos, 75 productos mapeados), Inventario Flexible ERP Opción 2, insumos porcionados en UI y persistencia de CIF por producto (Migración #25).

### 📁 05 - Operaciones & Resiliencia
* [[playbook-operaciones]] — Variables por entorno, rotación de claves, runbook de restore V44, Vercel Git-Ops y telemetría de alertas.
* [[runbook-despliegue-vercel-troubleshooting]] — Diagnóstico, blindaje y prevención del Error 500 en Vercel SSR (cadena Supabase/Pinia).

### 📁 decisions/ (ADRs Enterprise MADR 3.0.0 — D1 a D8)
* [[decisions/README|Índice de ADRs Enterprise]] — Registro formal de deudas técnicas (§20.5 D1–D8).
* [[ADR-001-cancellation-stock-reversal]] — Reversión atómica de stock ante cancelaciones (D1).
* [[ADR-002-guest-order-tracking]] — Tracking de pedidos de invitados vía token HMAC SHA-256 (D2).
* [[ADR-003-pinia-cart-vs-db-cart]] — Carrito híbrido en Pinia con validación server-side (D3).
* [[ADR-004-catalog-display-stock]] — Stock visual en catálogo vs. stock real deducido por recetas (D4).
* [[ADR-005-payment-gateways]] — Modelo de pagos transaccionales (WhatsApp a pasarelas electrónicas) (D5).
* [[ADR-006-external-integrations-scope]] — Límites modulares del monolito vs. n8n/KDS desacoplados (D6).
* [[ADR-007-completed-order-immutability]] — Inmutabilidad contractual de pedidos completados (D7).
* [[ADR-008-recipe-versioning]] — Versionado histórico de recetas y escandallos en pedidos pasados (D8).

### 📁 05 - Decisiones Técnicas Fundacionales (ADR)
* [[ADR-001-stack-nuxt4-fullstack]] — Monolito Modular Nuxt 4 vs Frontend/Backend separados.
* [[ADR-002-guest-checkout-auth-hibrida]] — Guest Checkout (comprar sin contraseña) para maximizar conversión.
* [[ADR-003-seguridad-rls-supabase-hardening]] — Seguridad RLS en PostgreSQL y blindaje `search_path`.
* [[ADR-004-motor-escandallos-exportacion-exceljs]] — Escandallos en gramos y exportación ExcelJS viva en servidor.
* [[ADR-005-automatizacion-event-driven-n8n]] — Automatizaciones con n8n Open-Source vs Zapier/Make.
* [[ADR-006-carrito-cliente-pinia-cookies]] — Carrito en cliente con Pinia + Cookies vs tablas en BD.
* [[ADR-007-tiempo-real-server-sent-events]] — Streaming de estado de pedidos con Server-Sent Events (SSE).
* [[ADR-008-modelo-tandas-maestras-rendimientos-porcionamiento]] — Modelo relacional de tandas maestras, rendimientos y porcionamiento desacoplado.

### 📁 06 - Manuales de Usuario (Guías Prácticas de Operación)
* [[06 - Manuales de Usuario/README|Índice de Manuales de Usuario]] — Centro de guías prácticas del equipo.
* [[manual-01-gestion-pedidos-y-estados]] — Manual 01: Gestión de pedidos, ciclo de vida y control de estados.
* [[manual-02-aprobacion-pagos-yape-plin]] — Manual 02: Aprobación de pagos Yape/Plin y validación de vouchers en 1-clic.
* [[manual-03-tandas-rendimientos-y-recetas]] — Manual 03: Tandas maestras, rendimientos y empaques desacoplados.
* [[manual-04-pantalla-cocina-kds]] — Manual 04: Pantalla táctil de cocina (KDS) y horneado en lotes.
* [[manual-05-almacen-insumos-y-mermas]] — Manual 05: Almacén de materias primas, alertas y descargo de mermas.
* [[manual-06-auditoria-kardex-y-trazabilidad]] — Manual 06: Auditoría, Kárdex de Insumos, Bitácora de Eventos y Exportación Excel.

---

## 🛠️ Plantillas del Sistema (`_system/templates/`)
* `_system/templates/TPL-Feature-Review.md` — Plantilla para lista de control por feature (Definition of Done §10.6).
* `_system/templates/TPL-Endpoint.md` — Plantilla para documentar nuevos endpoints.
* `_system/templates/TPL-ADR.md` — Plantilla para registrar nuevos ADRs.
