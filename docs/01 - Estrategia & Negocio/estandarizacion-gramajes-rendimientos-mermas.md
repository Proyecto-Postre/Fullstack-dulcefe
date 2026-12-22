---
tipo: referencia-operativa
modulo: escandallo-tandas
fecha: 2026-12-21
estado: calibracion-lanzamiento
relacionado:
  - "[[plan-tandas-porcionamiento-recetas]]"
  - "[[formulas-costeo]]"
  - "[[escandallo-base-y-inventario-flexible-informe]]"
---

# Estandarización de Gramajes, Rendimientos y Mermas por Tanda

Documento maestro de referencia culinaria y de costeo para el taller de Dulce Fe. Establece el peso crudo por tanda, la merma operativa esperada, el **gramaje exacto por pieza** y el **rendimiento neto vendible** (`recipe_yields.yield_units`) para estandarizar producción, balanza y escandallo.

> **Convenciones de cálculo:**
> - Huevo entero estándar estimado en `55 g` (solo yema: `~20 g`; clara descartada cuenta como merma de insumo, aunque almacén descuenta `1 und`).
> - La merma operativa incluye residuos de bowl/olla/manga, recortes de masa que no se reutilizan, extremos/puntas y piezas frágiles rotas al desmoldar o cortar.
> - La evaporación de agua en horno (10–14% en masas/kekes) afecta el peso final horneado, no la cantidad de unidades por molde.

---

## 1. Galletas, Alfajores y Brownies

| Tanda maestra | Presentación / Corte | Peso crudo tanda | Merma op. | Peso útil | Gramaje por unidad (crudo) | Rendimiento neto sugerido | Notas de calibración |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Alfajores Clásicos** | Mini (3 cm) | 895 g masa + 350 g manjar* | 10% masa / 5% manjar | 805 g masa / 332 g manjar | ~13 g masa (2 tapas) + ~6 g manjar | **60 und** (conservador: 55) | Subir manjar de 150 g a **350 g** en receta para cubrir relleno normal en minis y tradicionales. |
| **Alfajores Clásicos** | Tradicional (5.5 cm) | 895 g masa + 350 g manjar* | 10% masa / 5% manjar | 805 g masa / 332 g manjar | ~42 g masa (2 tapas) + ~17 g manjar | **18–19 und** (fijar: **18**) | Calibrado para 18 und con relleno generoso. |
| **Alfajores con Chocochip** | Mini (3 cm) | 1,195 g masa + 350 g manjar* | 12% masa / 5% manjar | 1,050 g masa / 332 g manjar | ~17 g masa (2 tapas) + ~6 g manjar | **58–60 und** (fijar: **55–58**) | Mayor merma por chispas que quiebran bordes al cortar. |
| **Alfajores con Chocochip** | Grandes (5.5 cm) | 1,195 g masa + 350 g manjar* | 12% masa / 5% manjar | 1,050 g masa / 332 g manjar | ~50 g masa (2 tapas) + ~17 g manjar | **20 und** (conservador: **18**) | Mantener 18 o subir a 20 tras prueba en balanza. |
| **Galletas Chocochip** | Regulares (cuchara helado) | 1,025 g masa | 5% | 975 g | **40 g** (o 45 g) | **24 und** (21 si son de 45 g) | Ajustar desde 18 a **24 und** (40 g/galleta). |
| **Galletas Chocochip** | Mini | 1,025 g masa | 5% | 975 g | **16 g** | **60 und** | Rendimiento para caja de mini galletas. |
| **Galletas Avena con Pasas** | Regulares | **593 g** masa (incl. +70 g azúcar) | 5% | 563 g | **28 g** | **20 und** | **Pendiente en BD:** agregar `70 g` de azúcar blanca/rubia a la tanda. |
| **Galletas Avena con Pasas** | Mini | 593 g masa | 5% | 563 g | **14 g** | **40 und** | Agregar rendimiento Mini en `recipe_yields`. |
| **Galletas Craqueladas de Limón** | Regulares | 642 g masa (+100 g azúcar polvo rebozado) | 6% masa / 20% rebozado | 603 g | **30 g** (si son 35 g salen 17) | **20 und** | Con 30 g exactos salen 20 und; pesar a 30 g para estandarizar. |
| **Galletas Craqueladas de Limón** | Mini | 642 g masa (+100 g azúcar polvo) | 6% masa | 603 g | **15 g** | **40 und** | Agregar rendimiento Mini en `recipe_yields`. |
| **Pastisetas con Jalea** | Regulares (~5 cm, gorditas) | 357 g masa + 50 g jalea | 10% manga | 321 g masa / 45 g jalea | **16 g** masa + **2.5 g** jalea | **20 und** | Estándar para caja x12 regular. |
| **Pastisetas con Jalea** | Mini Bocadito (3.5–4 cm) | 357 g masa + 60 g jalea* | 10% manga | 321 g masa / 54 g jalea | **5.5–6 g** masa + **1 g** jalea | **55–60 und** (hasta 75 si son 4 g) | Agregar rendimiento Mini en `recipe_yields`. |
| **Brownies Melcochudos (1/2 receta)** | Grandes — doble opción (molde 20x20, 19x19 útil) | 452 g mezcla | 5% bowl | 430 g crudo (~385 g horneado) | Corte **3x3**: ~43 g horn. (6.3x6.3 cm) / Corte **4x3**: ~32 g horn. (4.75x6.3 cm) | **9 und** (`Caja x9`) y **12 und** (`Caja x12`) | Ambas opciones activas en catálogo (`Caja x4`, `Caja x9`, `Caja x12`). |
| **Brownies Melcochudos (1/2 receta)** | Mini (corte 6x6 en 19x19 cm) | 452 g mezcla | 5% bowl | 430 g crudo (~385 g horneado) | ~12 g crudo / ~10.7 g horneado (3.1 x 3.1 cm) | **36 und** | Actualizar en BD desde `25` a **`36 und`**. |

---

## 2. Familia Hojaldre (Base Compartida con Rendimientos por Forma)

La tanda **`Base: Masa Hojaldre Madre`** (`700 g` harina + `600 g` margarina hojaldre + `9 g` sal + `~350 ml` agua = **`1,659 g` crudos**) tiene una merma de laminado/recortes de **~14%**, dejando **`~1,420 g` útiles**. En lugar de usar un solo rendimiento genérico (`150`), se asigna un `recipe_yield` por formato de corte:

| Producto de Hojaldre | Formato de corte | Masa útil por unidad | Rendimiento 1 tanda madre (1,420 g) | Tanda de relleno / acabado | Merma relleno | Relleno útil por unidad | Rendimiento neto del relleno |
| :--- | :--- | :---: | :---: | :--- | :---: | :---: | :---: |
| **Empanaditas Mixtas** | Cuadrado 4x4 cm doblado en triángulo | **~7 g** | **200 und** | Jamón 150 g + Queso 150 g + Orégano 6 g* (o 250g+250g actual) | 5% corte | **3 g** | **100 und** (con 300 g) / **160 und** (con 500 g actual) |
| **Mini Milhojitas** | 2 capas de 3x4 cm | **~9 g** (4.5 g x 2) | **150 und** | Manjar blanco 250 g (o 300 g) | 8% manga | **5–5.5 g** | **42–45 und** (con 250 g) / **50 und** (con 300 g) |
| **Orejitas de Hojaldre** | Rollo laminado cortado ~8–10 mm | **~8 g** | **175 und** | Azúcar blanca 90 g | 15% mesa | **1.5 g** | **50 und** |
| **Enrolladito de Hot Dog** | Masa delgada + 1/4 bastón largo cortado en 3.5–4 cm | **~7.5–8 g** | **180 und** | Pack 15 Hot Dogs (60 bastones x 3–4 trozos) + 80 g mostaza | 10% puntas | **~3 g** hot dog + **0.4 g** mostaza | **180–200 und** (conservador: **180 und** por pack de 15) |
| **Canastilla de Aceituna** | Cuadrado 4x4 cm | **~7 g** | **190–200 und** | Aceituna 200 g (media aceituna por pieza) | 10% líquido/rotura | **~2 g** | **80–90 und** (fijar: **85 und**) |

---

## 3. Empanaditas Tradicionales (Carne y Pollo — Masa NO Hojaldre)

Actualmente en DEV la masa y el aderezo están en una sola tanda (`Base: Masa y Aderezo de Empanaditas`), pero sus rendimientos reales a tamaño cóctel difieren:

| Componente | Peso crudo | Merma / Reducción | Peso útil | Gramaje por unidad (cóctel ~6 cm) | Rendimiento neto real | Recomendación |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Masa tradicional** (375 g harina + 100 g manteca + 90 g margarina + 45 g azúcar + 12 g sal + ~120 ml agua) | 742 g | 8% recortes | 680 g | **10–11 g** por disco | **60–65 und** | Separar como `Base: Masa Empanaditas Tradicionales` (`65 und`). |
| **Aderezo común** (450 g cebolla + 2 tomates + 50 ml aceite + 1 ají) | ~730 g | 38% cocción + 5% olla | ~430 g | **~4 g** aderezo cocido | **100–105 und** | Separar como `Base: Aderezo Empanaditas` (`100 und`). |
| **Proteína Carne o Pollo** (300 g crudo c/u) | 300 g | 28% cocción | ~215 g | **~2 g** proteína cocida | **100–105 und** | Total relleno cocido = **6 g por empanadita** (`4 g` aderezo + `2 g` carne/pollo) -> **`100 und`**. |

---

## 4. Mini Tartaletas (Molde 5 cm — Multi-Tanda)

| Tanda / Base | Peso crudo | Merma operativa | Peso útil | Gramaje por tartaleta (5 cm) | Rendimiento neto sugerido | Notas de calibración |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Base: Masa Sablée (5 cm)** | ~550 g (solo yema) | 10% recortes/roturas | 495 g | **13–14 g** (forrado delgado) | **35–36 und** (fijar: **35**) | Subir desde `30` a **`35 und`**. |
| **Base: Crema Pastelera Universal** | ~810 g | 17% cocción + manga | 670 g | **15 g** | **45 und** | Subido desde `30` a **`45 und`** (21–22 g era excesivo para 5 cm). |
| **Base: Decoración Chantilly (Mini Tartaletas)** | 200 ml chantilly líquida | 12% manga/bowl | ~176 g batidos | **~4 g (~4 ml)** (aro de puntitos) | **45 und** | Nueva base compartida enlazada a las 12 presentaciones de Mini Tartaletas. |
| **Cobertura: Maracuyá** | 150 g pulpa + 50 g azúcar + 10 g maicena | 10% olla | 190 g | **5 g** | **38 und** (fijar: **35–38**) | Confirmado que 150 g es pulpa pura. |
| **Cobertura: Fresa** | 150 g fresa (+ ~20 g jalea brillo opcional) | 12% limpieza | 132 g fruta (+20 g brillo) | **4.5–5 g** | **30 und** | Mantener en **`30 und`**. Agregar `20 g` jalea si se glasea siempre. |
| **Cobertura: Durazno** | 200 g escurrido (+ ~40 ml almíbar + 6 g maicena) | 5% corte | ~225 g | **6 g** | **35–38 und** (fijar: **35**) | Espesar el almíbar con maicena mejora brillo y rinde más. |
| **Cobertura: Frutos Rojos** | 100 g fresa + 80 g arándanos + 50 g azúcar + 15 g maicena | 15% limpieza + olla | 208 g | **5 g** | **40–42 und** (fijar: **40**) | Subir desde `30` a **`40 und`**. |

---

## 5. Pai de Manzana, Roles de Canela, Piononitos y Mini Triples

| Tanda maestra | Presentación | Peso crudo tanda | Merma operativa | Peso útil | Gramaje por unidad | Rendimiento neto sugerido | Estado lanzamiento |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Mini Pai de Manzana** | Mini (molde 5 cm + enrejado) | 531 g masa + 765 g relleno | 10% masa / 35% manzana (cáscara+cocción) | 478 g masa / 460 g relleno | **~19 g** masa + **~18 g** relleno | **24 und** | Activo |
| **Mini Pai de Manzana** | Molde Familiar 24 cm | 531 g masa + 765 g relleno | Igual | 938 g total útil | 1 molde completo | **1 und** | Activo |
| **Roles de Canela** | Roles Grandes | ~1,184 g (masa + relleno) | 6% puntas | 1,100 g | **~92 g** | **12 und** | Activo |
| **Roles de Canela** | Mini Roles (tipo BonBites) | ~1,184 g (masa + relleno) | 6% puntas | 1,100 g | **~30–31 g** | **36 und** | Activo (subir desde `25` a **`36`**) |
| **Piononitos** | Bocadito delgado | 251 g bizcochuelo + 100 g manjar | 12% orillas/puntas | 220 g masa / 95 g manjar | **~8 g** bizcochuelo + **~3.4 g** manjar | **28 und** | Activo (ajustar desde `30` a **`28`**) |
| **Mini Triples Clásicos** | Bocadito (1/4 de triple) | 24 rebanadas + 650 g relleno | 18% corteza (peso) + 5% corte | 8 triples grandes | ~20 g relleno/pieza | **30–32 und** (fijar: **30**) | **Oculto** (pos-lanzamiento) |
| **Mini Triples Premium** | Bocadito (1/4 de triple) | 24 rebanadas + pollo/palta/tomate/huevo | 28% pollo + 30% palta + 5% corte | 8 triples grandes | ~22 g relleno/pieza | **30–32 und** (fijar: **30**) | **Oculto** (pos-lanzamiento) |

---

## 6. Familia de Kekes (7 sabores) y Vasos Cuchareables

| Tanda maestra | Molde | Peso crudo tanda | Merma bowl + horno | Peso horneado est. | Rendimiento en BD | Tajadas / Porciones estimadas | Estado lanzamiento |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Keke de Naranja** | Molde #22 | ~951 g | ~14% | ~820 g | **1 molde** | 16–18 tajadas (~45–51 g c/u) | Activo |
| **Keke Marmoleado** | Molde #22 | 1,230 g | ~14% | ~1,060 g | **1 molde** | 16–18 tajadas (~59–66 g c/u) | Activo |
| **Keke de Vainilla** | Molde #22 | 976 g | ~14% | ~840 g | **1 molde** | 16–18 tajadas (~47–52 g c/u) | Activo |
| **Keke de Chocolate** | Molde #22 | 1,067 g | ~14% | ~920 g | **1 molde** | 16–18 tajadas (~51–57 g c/u) | Activo |
| **Keke de Zanahoria** | Molde #22 | 995 g | ~14% (+15% pelado) | ~860 g | **1 molde** | 16–18 tajadas (~48–54 g c/u) | Activo |
| **Keke de Plátano Clásico** | Molde #24 alto | 1,853 g | ~14% (+30% cáscara) | ~1,590 g | **1 molde** | 20–22 tajadas (~72–80 g c/u) | Activo (confirmar foto) |
| **Keke de Plátano con Chispas** | Molde #24 alto | 2,013 g | ~14% (+30% cáscara) | ~1,730 g | **1 molde** | 20–22 tajadas (~79–86 g c/u) | Activo (confirmar foto) |
| **Vasos Cuchareables (5 sabores)** | Vaso 12 oz (~355 ml) | ~3,000 g (torta + cremas) | 10–12% ensamblado | ~2,650 g útil | **10–12 vasos** (220–260 g/vaso) | 1 porción por vaso | **Ocultar para lanzamiento** (`is_visible = false`) |

---

## 7. Estado de Aplicación en `dulcefe-dev` y Checklist de Pase a `dulcefe-prod`

### 7.1 Completado en `dulcefe-dev` (`vsqmstoiexuqndunorio`)
- **Insumos calibrados:** `+70 g` azúcar en `Galletas Avena con Pasas`, `350 g` manjar en ambos `Alfajores`, `150 g` jamón + `150 g` queso + `6 g` orégano en `Relleno: Empanaditas Mixtas`, `+20 g` jalea brillo en `Fresa` y `+6 g` maicena en `Durazno`.
- **Nueva base compartida:** `Base: Decoración Chantilly (Mini Tartaletas)` (`200 ml` -> `45 und`, `~4 ml/pieza` con 12% merma) enlazada a las 12 presentaciones de Mini Tartaletas.
- **Separación de Empanaditas Tradicionales:** `Base: Masa Empanaditas Tradicionales` (`65 und`) separada de `Base: Aderezo Empanaditas` (`100 und`) + `Proteínas Carne/Pollo` (`100 und`).
- **Doble opción de Brownies Grandes:** `Brownie Clásico de Chocolate (Caja x9)` (corte 3x3) y **`Brownie Clásico de Chocolate (Caja x12)`** (corte 4x3) + `Mini Brownies (6x6)` (`36 und`).
- **Productos comerciales creados para cerrar tandas huérfanas (`0` tandas sin uso):**
  - `Piononitos` (`id` 73–75: `x25`, `x50`, `x100`, visibles, pendientes de foto).
  - `Enrolladitos de Hot Dog` (`id` 76–78: `x25`, `x50`, `x100`, visibles, pendientes de foto).
  - `Canastillas de Aceituna` (`id` 79–81: `x25`, `x50`, `x100`, ocultos `is_visible = false`).
- **Ocultos para pos-lanzamiento:** los 5 `Vasos Cuchareables` (`id` 47–51), los 6 `Mini Triples` (`id` 14–19), las 3 `Canastillas de Aceituna` (`id` 79–81) y el `Combo Bocaditos Surtidos` (`id` 26).
- **Persistencia de CIF por producto (Migración #25):** columnas `utilities_cost`, `labor_minutes` y `labor_rate_per_minute` (`0.15`) en `products`, integradas al botón `Guardar Precio y CIF en Vitrina`.
- **Mejoras UX en `AdminRecipesTab.vue`:** desglose automático de `Insumos Porcionados por Tanda` (`prorated_ingredients`), rendimiento por tanda (`Rinde X u`) al lado de `Costo Tandas`, calculadora de mano de obra en minutos en tiempo real, atajos adaptativos (`20%–35% neto` con CIF vs `x2–x5` sin CIF), candado de costeo antes de publicar y persistencia de sub-pestaña/producto en la URL (`?subtab=products&productId=...`).

### 7.2 Pendiente Exacto antes de Abrir Producción (`dulcefe-prod`)
1. **Ajuste manual en `dulcefe-dev`:** revisar uno por uno `Servicios`, `Mano de Obra (min)` y `Precio en Vitrina` en **Costeo por Producto**.
2. **Fotos faltantes en `dulcefe-dev`:** subir foto de **Piononitos** y **Enrolladitos de Hot Dog**.
3. **GitOps (`dev` -> `main`):** mergear el PR a `dev` y luego a `main` para que GitHub Actions aplique automáticamente las Migraciones #24 (`store_settings`) y #25 (`products` CIF) en `dulcefe-prod`, y Vercel publique el frontend/backend actualizado.
4. **Storage de `dulcefe-prod` (`rklxfrwzuwjvnfcdhmei`):** copiar las fotos faltantes en el bucket `product_images` (`catalog/keke-platano.jpg`, `catalog/keke-platano-chispas.jpg`, y las nuevas de `Piononitos` y `Enrolladitos de Hot Dog`).
5. **Replicación de datos calibrados (`dev` -> `prod`):** sincronizar `raw_materials` (57 insumos), `products` (con precios, CIF y URLs apuntando a `rklxfrwzuwjvnfcdhmei`), `base_recipes` (36), `base_recipe_items`, `recipe_yields` (50), `product_recipe_mappings`, `product_packaging_items` y `store_settings`.
6. **Prueba E2E en Producción:** ejecutar 1 pedido de prueba real (checkout -> correo Resend -> KDS -> pasar a preparación -> verificar descuento de stock -> cancelar/limpiar).
