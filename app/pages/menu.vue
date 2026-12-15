<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useAsyncData, useRoute, useRouter } from "nuxt/app";
import { useCartStore } from "~/stores/cart";
import type {
  CatalogApiResponse,
  CatalogProduct,
  CatalogCategory,
} from "~/types/catalog";
import { useCatalog, groupCatalogProducts, type CatalogProductGroup } from "~/composables/useCatalog";
import CatalogHeader from "~/components/catalog/CatalogHeader.vue";
import CatalogSearchFilter from "~/components/catalog/CatalogSearchFilter.vue";
import CatalogProductCard from "~/components/catalog/CatalogProductCard.vue";
import CatalogEmptyState from "~/components/catalog/CatalogEmptyState.vue";
import CatalogLoadingSkeleton from "~/components/catalog/CatalogLoadingSkeleton.vue";
import ProductDetailModal from "~/components/catalog/ProductDetailModal.vue";
import AnimatedGrid from "~/components/ui/AnimatedGrid.vue";

const route = useRoute();
const router = useRouter();

const {
  data: catalogResponse,
  pending,
  error,
  refresh,
} = await useAsyncData(
  "products-catalog",
  () => $fetch<CatalogApiResponse>("/api/products"),
  {
    default: () => ({ success: true, count: 0, data: [] }),
  },
);

const { data: categoriesResponse } = await useAsyncData(
  "categories-catalog",
  () =>
    $fetch<{ success: boolean; data: CatalogCategory[] }>("/api/categories"),
  {
    default: () => ({ success: true, data: [] }),
  },
);

const rawProducts = computed<CatalogProduct[]>(() => {
  return catalogResponse.value?.data || [];
});

const rawCategories = computed<CatalogCategory[]>(() => {
  return categoriesResponse.value?.data || [];
});

const {
  searchQuery,
  selectedCategory,
  selectedCategories,
  categories,
  portionFilter,
  priceRangeFilter,
  filteredProducts,
  groupedProductList,
  groupedProductSections,
  isAllSelected,
  toggleCategory,
  setOnlyCategory,
  handleAddToCart,
  getProductImage,
  resetFilters,
} = useCatalog(rawProducts, rawCategories);

// Sincronización con Query Params de la URL (para accesos directos desde el Home)
if (route.query.q) {
  searchQuery.value = String(route.query.q);
}
if (route.query.cat) {
  setOnlyCategory(String(route.query.cat));
}

watch(
  () => route.query,
  (q) => {
    if (q.q !== undefined) searchQuery.value = String(q.q || "");
    if (q.cat !== undefined) setOnlyCategory(String(q.cat || "todos"));
  },
);

// Modo de vista en desktop ('lista' Master-Detail vs 'vitrina')
const cartStore = useCartStore();
const viewMode = ref<"lista" | "vitrina">("vitrina");
const selectedGroupKey = ref<string | null>(null);
const selectedListVariantId = ref<number | null>(null);

watch(
  groupedProductList,
  (groups) => {
    if (
      groups.length > 0 &&
      !groups.some((g) => g.key === selectedGroupKey.value)
    ) {
      selectedGroupKey.value = groups[0]?.key ?? null;
      selectedListVariantId.value = groups[0]?.primaryProduct.id ?? null;
    }
  },
  { immediate: true },
);

const selectedListGroup = computed<CatalogProductGroup | null>(() => {
  return (
    groupedProductList.value.find((g) => g.key === selectedGroupKey.value) ||
    groupedProductList.value[0] ||
    null
  );
});

const selectedListProduct = computed<CatalogProduct | null>(() => {
  const grp = selectedListGroup.value;
  if (!grp) return null;
  if (selectedListVariantId.value !== null) {
    const found = grp.variants.find((v) => v.product.id === selectedListVariantId.value)?.product;
    if (found) return found;
  }
  return grp.primaryProduct;
});

function selectGroupInList(group: CatalogProductGroup) {
  selectedGroupKey.value = group.key;
  selectedListVariantId.value = group.primaryProduct.id;
  if (typeof window !== "undefined" && window.innerWidth < 1024) {
    openProductDetail(group.primaryProduct);
  }
}

const allGroupedProducts = computed<CatalogProductGroup[]>(() => {
  return groupCatalogProducts(rawProducts.value.filter(p => p.is_visible !== false));
});

function getCategoryCount(catId: string): number {
  return allGroupedProducts.value.filter(g => g.primaryProduct.category_id === catId).length;
}

const sidebarCategories = computed<CatalogCategory[]>(() => {
  return (categories.value || []).filter(c => c.id !== 'todos');
});

const activeVitrinaTitle = computed<string>(() => {
  if (isAllSelected.value) return 'Catálogo Completo';
  if (selectedCategories.value.length === 1) {
    const match = sidebarCategories.value.find(c => c.id === selectedCategories.value[0]);
    return match?.name || 'Selección';
  }
  return `${selectedCategories.value.length} categorías seleccionadas`;
});

const selectedDetailGroup = computed<CatalogProductGroup | null>(() => {
  if (!selectedProductForDetail.value) return null;
  const targetId = selectedProductForDetail.value.id;
  return (
    allGroupedProducts.value.find((g) =>
      g.variants.some((v) => v.product.id === targetId),
    ) || null
  );
});

// Estado del Modal de Detalle y sincronización de URL (?producto=ID)
const selectedProductForDetail = ref<CatalogProduct | null>(null);
const isDetailModalOpen = ref(false);

function openProductDetail(product: CatalogProduct) {
  selectedProductForDetail.value = product;
  isDetailModalOpen.value = true;
  router.replace({
    query: { ...route.query, producto: String(product.id) },
  });
}

function closeProductDetail() {
  isDetailModalOpen.value = false;
  selectedProductForDetail.value = null;
  if (route.query.producto) {
    const { producto: _, ...rest } = route.query;
    router.replace({ query: rest });
  }
}

// Deep-linking inicial: si la URL contiene ?producto=ID, abrir automáticamente
watch(
  [rawProducts, () => route.query.producto],
  ([products, prodId]) => {
    if (prodId && Array.isArray(products) && products.length > 0) {
      const match = products.find((p) => String(p.id) === String(prodId));
      if (match) {
        selectedProductForDetail.value = match;
        isDetailModalOpen.value = true;
      }
    }
  },
  { immediate: true },
);

useSeoMeta({
  title: () =>
    selectedProductForDetail.value
      ? `${selectedProductForDetail.value.name} — Dulce Fe`
      : "Carta & Menú — Dulce Fe",
  ogTitle: () =>
    selectedProductForDetail.value
      ? `${selectedProductForDetail.value.name} — Dulce Fe`
      : "Carta & Menú — Dulce Fe",
  description: () =>
    selectedProductForDetail.value?.description ||
    "Descubre nuestra selección artesanal de tortas, postres y bocaditos finos hechos con dedicación.",
  ogDescription: () =>
    selectedProductForDetail.value?.description ||
    "Descubre nuestra selección artesanal de tortas, postres y bocaditos finos hechos con dedicación.",
  ogImage: () =>
    selectedProductForDetail.value?.image_url ||
    "https://dulcefe.vercel.app/og-banner.jpg",
  twitterCard: "summary_large_image",
  twitterTitle: () =>
    selectedProductForDetail.value
      ? `${selectedProductForDetail.value.name} — Dulce Fe`
      : "Carta & Menú — Dulce Fe",
  twitterDescription: () =>
    selectedProductForDetail.value?.description ||
    "Descubre nuestra selección artesanal de tortas, postres y bocaditos finos hechos con dedicación.",
  twitterImage: () =>
    selectedProductForDetail.value?.image_url ||
    "https://dulcefe.vercel.app/og-banner.jpg",
});
</script>

<template>
  <div
    class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-6 pb-24 sm:pb-12 w-full relative overflow-x-clip"
  >
    <!-- Encabezado Editorial Centrado Clásico -->
    <CatalogHeader />

    <!-- Barra de Conteo y Switch Lista / Vitrina (Tablet y Desktop >= sm) -->
    <div class="hidden sm:flex items-center justify-between gap-4 border-b border-brand-primary/10 pb-3 mb-6">
      <span v-if="!pending && !error" class="text-xs font-semibold text-brand-primary/80">
        {{ groupedProductList.length }}
        {{
          groupedProductList.length === 1
            ? "especialidad disponible"
            : "especialidades disponibles"
        }}
      </span>
      <span v-else class="text-xs font-semibold text-brand-primary/50">
        Cargando especialidades...
      </span>

      <div
        class="inline-flex items-center bg-surface border border-brand-primary/15 rounded-full p-0.5 shadow-soft-sm"
      >
        <button
          @click="viewMode = 'lista'"
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer',
            viewMode === 'lista'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'text-brand-secondary/75 hover:text-brand-primary',
          ]"
        >
          <Icon name="lucide:list" class="w-3.5 h-3.5" />
          <span>Lista</span>
        </button>
        <button
          @click="viewMode = 'vitrina'"
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer',
            viewMode === 'vitrina'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'text-brand-secondary/75 hover:text-brand-primary',
          ]"
        >
          <Icon name="lucide:layout-grid" class="w-3.5 h-3.5" />
          <span>Vitrina</span>
        </button>
      </div>
    </div>

    <!-- Barra de Búsqueda y Desplegables solo para Móvil/Tablet (< lg) -->
    <div class="mb-6 sm:mb-8 lg:hidden">
      <CatalogSearchFilter
        :search-query="searchQuery"
        :selected-category="selectedCategory"
        :selected-categories="selectedCategories"
        :categories="categories"
        :portion-filter="portionFilter"
        :price-range-filter="priceRangeFilter"
        @update:search-query="searchQuery = $event"
        @update:selected-category="selectedCategory = $event"
        @update:selected-categories="selectedCategories = $event"
        @update:portion-filter="portionFilter = $event"
        @update:price-range-filter="priceRangeFilter = $event"
        @toggle-category="toggleCategory"
        @reset-all="resetFilters"
      />
    </div>

    <!-- Estado: Cargando -->
    <CatalogLoadingSkeleton v-if="pending" />

    <!-- Estado: Error con Recuperación Graceful -->
    <div
      v-else-if="error"
      class="max-w-2xl mx-auto bg-surface border border-status-danger/20 text-status-danger px-6 sm:px-8 py-8 rounded-3xl flex flex-col sm:flex-row items-center sm:items-start gap-5 shadow-soft-sm text-center sm:text-left"
    >
      <div
        class="w-12 h-12 rounded-full bg-status-danger/10 flex items-center justify-center shrink-0"
      >
        <Icon name="lucide:triangle-alert" class="w-6 h-6 text-status-danger" />
      </div>
      <div class="flex-1">
        <h3 class="text-lg font-playfair font-bold mb-1 tracking-tight">
          Ocurrió un inconveniente al cargar la carta
        </h3>
        <p
          class="text-xs sm:text-sm text-brand-secondary/80 font-medium leading-relaxed mb-4"
        >
          No pudimos conectar con el servidor temporalmente. Por favor, reintenta
          o comunícate directamente con nuestro taller por WhatsApp.
        </p>
        <button
          @click="() => refresh()"
          type="button"
          class="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-primary text-white text-xs font-bold shadow-soft-sm hover:bg-brand-secondary transition-all active:scale-95 cursor-pointer"
        >
          <Icon name="lucide:refresh-cw" class="w-3.5 h-3.5" />
          <span>Reintentar Carga</span>
        </button>
      </div>
    </div>

    <!-- Estado: Catálogo Activo -->
    <div v-else class="space-y-6">
      <!-- CONTENEDOR DESKTOP (>= lg) CON TRANSICIÓN FLUIDA ENTRE LISTA Y VITRINA -->
      <div class="hidden lg:block">
        <Transition name="view-mode-switch" mode="out-in">
          <!-- MODO LISTA MASTER-DETAIL EN DESKTOP (>= lg) -->
          <div v-if="viewMode === 'lista'" key="lista" class="space-y-6">
            <CatalogSearchFilter
              :search-query="searchQuery"
              :selected-category="selectedCategory"
              :selected-categories="selectedCategories"
              :categories="categories"
              :portion-filter="portionFilter"
              :price-range-filter="priceRangeFilter"
              @update:search-query="searchQuery = $event"
              @update:selected-category="selectedCategory = $event"
              @update:selected-categories="selectedCategories = $event"
              @update:portion-filter="portionFilter = $event"
              @update:price-range-filter="priceRangeFilter = $event"
              @toggle-category="toggleCategory"
              @reset-all="resetFilters"
            />

            <CatalogEmptyState
              v-if="groupedProductList.length === 0"
              :search-query="searchQuery"
              @reset="resetFilters"
            />

            <div
              v-else
              class="grid grid-cols-12 gap-7 xl:gap-8 items-start"
            >
              <!-- Columna Izquierda (7 cols): Lista Densa Agrupada por Secciones -->
              <div class="lg:col-span-7 space-y-6">
                <section
                  v-for="section in groupedProductSections"
                  :key="`list-${section.id}`"
                  class="space-y-2.5"
                >
                  <div
                    class="flex items-center justify-between border-b border-brand-primary/10 pb-1.5"
                  >
                    <h2
                      class="font-playfair font-bold text-xl text-brand-secondary truncate"
                    >
                      {{ section.name }} ({{ section.groups.length }})
                    </h2>
                  </div>

                  <div
                    class="bg-surface rounded-2xl border border-brand-primary/12 divide-y divide-brand-primary/10 overflow-hidden shadow-soft-sm"
                  >
                    <div
                      v-for="group in section.groups"
                      :key="group.key"
                      @click="selectGroupInList(group)"
                      :class="[
                        'px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors',
                        selectedListGroup?.key === group.key
                          ? 'bg-brand-cream/70 border-l-4 border-l-brand-primary'
                          : 'hover:bg-brand-cream/40',
                      ]"
                    >
                      <div class="flex items-center gap-3.5 min-w-0">
                        <div
                          class="w-11 h-11 rounded-xl overflow-hidden bg-brand-cream/60 border border-brand-primary/10 shrink-0 flex items-center justify-center"
                        >
                          <img
                            v-if="getProductImage(group.primaryProduct)"
                            :src="getProductImage(group.primaryProduct)"
                            :alt="group.displayName"
                            loading="lazy"
                            class="w-full h-full object-cover"
                          />
                          <Icon
                            v-else
                            :name="getProductIcon(group.primaryProduct.name, group.primaryProduct.category_id)"
                            class="w-5 h-5 text-brand-primary/75"
                          />
                        </div>
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <p
                              class="text-sm font-bold text-brand-secondary truncate"
                            >
                              {{ group.displayName }}
                            </p>
                            <span
                              v-if="group.primaryProduct.is_available === false || group.primaryProduct.stock <= 0"
                              class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-secondary/10 text-brand-secondary/70 shrink-0"
                            >
                              {{ group.primaryProduct.is_available === false ? "No disponible" : "Agotado" }}
                            </span>
                          </div>
                          <p class="text-[11px] text-brand-primary/75 truncate">
                            {{
                              group.variants.length > 1
                                ? group.variants.map(v => v.label).join(" · ")
                                : (group.primaryProduct.portions
                                  ? `${group.primaryProduct.portions} porciones aprox.`
                                  : group.primaryProduct.shelf_life || "Receta artesanal")
                            }}
                          </p>
                        </div>
                      </div>

                      <div class="flex items-center gap-3 shrink-0">
                        <span
                          class="text-sm font-inter font-black text-brand-secondary"
                        >
                          {{ group.variants.length > 1 ? "Desde " : "" }}S/ {{ Number(group.primaryProduct.price).toFixed(2) }}
                        </span>
                        <button
                          @click.stop="handleAddToCart(group.primaryProduct)"
                          type="button"
                          :disabled="
                            Number(group.primaryProduct.price) <= 0 || group.primaryProduct.stock === 0 || group.primaryProduct.is_available === false
                          "
                          :class="[
                            'px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95',
                            Number(group.primaryProduct.price) > 0 && group.primaryProduct.stock > 0 && group.primaryProduct.is_available !== false
                              ? 'bg-surface border border-brand-primary/25 text-brand-secondary hover:bg-brand-primary hover:text-white hover:border-brand-primary cursor-pointer'
                              : 'bg-brand-cream/60 text-brand-primary/40 border border-brand-primary/10 cursor-not-allowed',
                          ]"
                        >
                          {{ group.primaryProduct.is_available === false ? "No disp." : (group.primaryProduct.stock > 0 ? "+ Añadir" : "Agotado") }}
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <!-- Columna Derecha (5 cols): Visor Sticky debajo de los filtros -->
              <aside class="lg:col-span-5 sticky top-24">
                <Transition name="product-switch" mode="out-in">
                  <div
                    v-if="selectedListProduct && selectedListGroup"
                    :key="selectedListGroup.key"
                    class="bg-surface rounded-3xl border border-brand-primary/15 shadow-soft-md overflow-hidden"
                  >
                    <div
                      @click="openProductDetail(selectedListProduct)"
                      class="aspect-[16/10] w-full relative overflow-hidden bg-brand-cream/60 cursor-pointer group"
                    >
                      <img
                        v-if="getProductImage(selectedListProduct)"
                        :src="getProductImage(selectedListProduct)"
                        :alt="selectedListProduct.name"
                        class="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
                      />
                      <div
                        v-else
                        class="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#FDFBF7] to-[#F5F1E1] p-6"
                      >
                        <div
                          class="w-16 h-16 rounded-2xl bg-[#EFEAD4]/80 border border-brand-primary/15 flex items-center justify-center shadow-soft-sm"
                        >
                          <Icon
                            :name="
                              getProductIcon(
                                selectedListProduct.name,
                                selectedListProduct.category_id,
                              )
                            "
                            class="w-8 h-8 text-brand-primary/80"
                          />
                        </div>
                        <span
                          class="text-xs font-serif italic text-brand-secondary/60 mt-2"
                        >Receta Artesanal</span>
                      </div>
                    </div>

                    <div class="p-6 space-y-4">
                      <div class="flex items-start justify-between gap-4">
                        <div>
                          <span
                            class="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary"
                          >
                            Viendo ahora
                          </span>
                          <h2
                            class="font-playfair font-bold text-2xl text-brand-secondary mt-0.5 leading-snug"
                          >
                            {{ selectedListGroup.displayName }}
                          </h2>
                        </div>
                        <span
                          class="font-inter font-black text-xl text-brand-secondary shrink-0"
                        >
                          S/ {{ Number(selectedListProduct.price).toFixed(2) }}
                        </span>
                      </div>

                      <!-- Selector de Presentación / Tamaño en Visor Derecho -->
                      <div v-if="selectedListGroup.variants.length > 1" class="space-y-1.5">
                        <span class="text-[10px] font-bold uppercase tracking-widest text-brand-primary/75 block">
                          Presentación / Tamaño
                        </span>
                        <div class="flex flex-wrap gap-2">
                          <button
                            v-for="variant in selectedListGroup.variants"
                            :key="variant.product.id"
                            type="button"
                            @click="selectedListVariantId = variant.product.id"
                            :class="[
                              'px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border',
                              selectedListProduct.id === variant.product.id
                                ? 'bg-brand-primary text-white border-brand-primary shadow-soft-sm'
                                : 'bg-brand-cream/70 text-brand-secondary border-brand-primary/15 hover:border-brand-primary/40',
                            ]"
                          >
                            {{ variant.label }} · S/ {{ Number(variant.product.price).toFixed(2) }}
                          </button>
                        </div>
                      </div>

                      <p
                        v-if="selectedListProduct.description"
                        class="text-xs sm:text-sm text-brand-secondary/80 leading-relaxed"
                      >
                        {{ selectedListProduct.description }}
                      </p>

                      <div
                        class="grid grid-cols-2 gap-3 bg-brand-cream/70 rounded-2xl p-3.5 border border-brand-primary/10"
                      >
                        <div>
                          <span
                            class="text-[10px] uppercase tracking-wider text-brand-primary/75 block"
                          >Porciones</span>
                          <span class="text-xs font-bold text-brand-secondary">
                            {{
                              selectedListProduct.portions
                                ? `${selectedListProduct.portions} aprox.`
                                : "Presentación estándar"
                            }}
                          </span>
                        </div>
                        <div>
                          <span
                            class="text-[10px] uppercase tracking-wider text-brand-primary/75 block"
                          >Conservación</span>
                          <span class="text-xs font-bold text-brand-secondary">
                            {{
                              selectedListProduct.shelf_life ||
                                "Horneado fresco bajo pedido"
                            }}
                          </span>
                        </div>
                      </div>

                      <div class="space-y-2.5 pt-1">
                        <button
                          @click="handleAddToCart(selectedListProduct)"
                          type="button"
                          :disabled="
                            Number(selectedListProduct.price) <= 0 ||
                              selectedListProduct.stock === 0 ||
                              selectedListProduct.is_available === false
                          "
                          :class="[
                            'w-full py-3.5 rounded-full text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-soft-sm active:scale-[0.99]',
                            Number(selectedListProduct.price) > 0 &&
                              selectedListProduct.stock > 0 &&
                              selectedListProduct.is_available !== false
                              ? 'bg-brand-primary text-white hover:bg-brand-secondary cursor-pointer'
                              : 'bg-brand-cream/80 text-brand-primary/40 border border-brand-primary/10 cursor-not-allowed',
                          ]"
                        >
                          <Icon
                            v-if="selectedListProduct.stock > 0 && selectedListProduct.is_available !== false"
                            name="lucide:shopping-bag"
                            class="w-4 h-4"
                          />
                          <span>{{
                            selectedListProduct.is_available === false
                              ? "No disponible por el momento"
                              : (selectedListProduct.stock > 0
                                ? "+ Añadir a la Bolsa"
                                : "Producto Agotado")
                          }}</span>
                        </button>

                        <button
                          @click="cartStore.openDrawer()"
                          type="button"
                          class="w-full flex items-center justify-between pt-3 border-t border-brand-primary/10 text-xs text-brand-primary/80 hover:text-brand-secondary transition-colors cursor-pointer"
                        >
                          <span>Bolsa actual:
                            <strong class="text-brand-secondary">{{ cartStore.cartItemCount }} productos</strong></span>
                          <span class="font-inter font-bold text-brand-secondary">S/ {{ cartStore.cartTotal.toFixed(2) }}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </Transition>
              </aside>
            </div>
          </div>

          <!-- MODO VITRINA EN DESKTOP (>= lg): Sidebar fijo siempre visible + Grid de 3 Columnas -->
          <div
            v-else
            key="vitrina"
            class="grid grid-cols-12 gap-7 xl:gap-8 items-start"
          >
            <!-- Sidebar Izquierdo (3 cols, sticky) -->
            <aside class="lg:col-span-3 sticky top-24">
              <div class="bg-surface rounded-3xl border border-brand-primary/15 p-4 xl:p-5 shadow-soft-sm space-y-5">
                <!-- Buscador en Sidebar -->
                <div class="relative">
                  <Icon
                    name="lucide:search"
                    class="w-4 h-4 text-brand-primary/60 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    :value="searchQuery"
                    @input="searchQuery = ($event.target as HTMLInputElement).value"
                    type="text"
                    :placeholder="`Buscar en ${allGroupedProducts.length} especialidades...`"
                    class="w-full pl-9 pr-8 py-2 bg-brand-cream/60 border border-brand-primary/15 rounded-xl text-xs font-medium text-brand-secondary placeholder:text-brand-primary/50 focus:outline-none focus:border-brand-primary transition"
                  />
                  <button
                    v-if="searchQuery"
                    @click="searchQuery = ''"
                    type="button"
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-primary/50 hover:text-status-danger cursor-pointer"
                    aria-label="Limpiar búsqueda"
                  >
                    <Icon name="lucide:x" class="w-3.5 h-3.5" />
                  </button>
                </div>

                <!-- Categorías con Conteo -->
                <div class="space-y-1.5">
                  <span class="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary/75 block px-1 pb-1">
                    Categorías
                  </span>

                  <button
                    @click="setOnlyCategory('todos')"
                    type="button"
                    :class="[
                      'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
                      isAllSelected
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-brand-secondary/85 hover:bg-brand-cream/70'
                    ]"
                  >
                    <span class="truncate">Toda la Carta</span>
                    <span :class="isAllSelected ? 'text-white/90' : 'text-brand-primary/70'">
                      {{ allGroupedProducts.length }}
                    </span>
                  </button>

                  <button
                    v-for="cat in sidebarCategories"
                    :key="cat.id"
                    @click="setOnlyCategory(cat.id)"
                    type="button"
                    :class="[
                      'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer gap-2',
                      !isAllSelected && selectedCategories.includes(cat.id)
                        ? 'bg-brand-primary text-white shadow-xs'
                        : 'text-brand-secondary/85 hover:bg-brand-cream/70'
                    ]"
                  >
                    <span class="truncate text-left">{{ cat.name }}</span>
                    <span
                      :class="[
                        'shrink-0',
                        !isAllSelected && selectedCategories.includes(cat.id)
                          ? 'text-white/90'
                          : 'text-brand-primary/70'
                      ]"
                    >
                      {{ getCategoryCount(cat.id) }}
                    </span>
                  </button>
                </div>

                <!-- Filtros rápidos de Porciones y Precio -->
                <div class="space-y-2.5 pt-3 border-t border-brand-primary/10">
                  <span class="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary/75 block px-1">
                    Porciones &amp; Precio
                  </span>
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="opt in [
                        { label: 'Todas', value: 'all' },
                        { label: '1-4 porc.', value: '1-4' },
                        { label: '6-10 porc.', value: '6-10' },
                        { label: '12+ porc.', value: '12+' }
                      ]"
                      :key="opt.value"
                      @click="portionFilter = opt.value"
                      type="button"
                      :class="[
                        'px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer',
                        portionFilter === opt.value
                          ? 'bg-brand-primary text-white'
                          : 'bg-brand-cream/70 text-brand-secondary/80 hover:bg-brand-cream'
                      ]"
                    >
                      {{ opt.label }}
                    </button>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="opt in [
                        { label: 'Todo precio', value: 'all' },
                        { label: 'Hasta S/ 30', value: 'under-30' },
                        { label: 'S/ 30-60', value: '30-60' },
                        { label: '+S/ 60', value: 'above-60' }
                      ]"
                      :key="opt.value"
                      @click="priceRangeFilter = opt.value"
                      type="button"
                      :class="[
                        'px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer',
                        priceRangeFilter === opt.value
                          ? 'bg-brand-primary text-white'
                          : 'bg-brand-cream/70 text-brand-secondary/80 hover:bg-brand-cream'
                      ]"
                    >
                      {{ opt.label }}
                    </button>
                  </div>
                </div>

                <!-- Resumen de Tu Bolsa -->
                <div class="pt-3 border-t border-brand-primary/10 space-y-2.5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-brand-secondary">
                      Tu Bolsa ({{ cartStore.cartItemCount }})
                    </span>
                    <span class="font-inter font-black text-brand-secondary">
                      S/ {{ cartStore.cartTotal.toFixed(2) }}
                    </span>
                  </div>
                  <button
                    @click="cartStore.openDrawer()"
                    type="button"
                    class="w-full py-2.5 rounded-full bg-brand-primary hover:bg-brand-secondary text-white text-xs font-bold shadow-soft-sm transition cursor-pointer"
                  >
                    Finalizar Pedido
                  </button>
                </div>
              </div>
            </aside>

            <!-- Área Derecha (9 cols): Título de Categoría + Grid de 3 Columnas -->
            <div class="lg:col-span-9 space-y-5">
              <div class="flex items-baseline justify-between border-b border-brand-primary/10 pb-2.5">
                <h2 class="font-playfair font-black text-2xl xl:text-3xl text-brand-secondary">
                  {{ activeVitrinaTitle }}
                </h2>
                <span class="text-xs font-medium text-brand-primary/80">
                  Mostrando {{ groupedProductList.length }} {{ groupedProductList.length === 1 ? 'especialidad' : 'especialidades' }}
                </span>
              </div>

              <CatalogEmptyState
                v-if="groupedProductList.length === 0"
                :search-query="searchQuery"
                @reset="resetFilters"
              />

              <AnimatedGrid
                v-else
                :items="groupedProductList"
                grid-class="grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
              >
                <template #default="{ item: group }">
                  <CatalogProductCard
                    :product="group.primaryProduct"
                    :display-name="group.displayName"
                    :variants="group.variants"
                    :image-url="getProductImage(group.primaryProduct)"
                    @add-to-cart="handleAddToCart"
                    @view-detail="openProductDetail"
                  />
                </template>
              </AnimatedGrid>
            </div>
          </div>
        </Transition>
      </div>

      <!-- MODO MÓVIL Y TABLET (< lg): Respeta el switch Lista / Vitrina en Tablet (>= sm) y Carrusel en Móvil (< sm) -->
      <div class="block lg:hidden">
        <CatalogEmptyState
          v-if="filteredProducts.length === 0"
          :search-query="searchQuery"
          @reset="resetFilters"
        />

        <Transition v-else name="view-mode-switch" mode="out-in">
          <!-- TABLET (sm..md) en MODO LISTA: Lista agrupada a ancho completo (abre Modal al hacer clic) -->
          <div v-if="viewMode === 'lista'" key="tablet-lista" class="hidden sm:block space-y-6">
            <section
              v-for="section in groupedProductSections"
              :key="`tablet-list-${section.id}`"
              class="space-y-2.5"
            >
              <div class="flex items-center justify-between border-b border-brand-primary/10 pb-1.5">
                <h2 class="font-playfair font-bold text-xl text-brand-secondary truncate">
                  {{ section.name }} ({{ section.groups.length }})
                </h2>
              </div>

              <div class="bg-surface rounded-2xl border border-brand-primary/12 divide-y divide-brand-primary/10 overflow-hidden shadow-soft-sm">
                <div
                  v-for="group in section.groups"
                  :key="group.key"
                  @click="selectGroupInList(group)"
                  class="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-brand-cream/40 transition-colors"
                >
                  <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-11 h-11 rounded-xl overflow-hidden bg-brand-cream/60 border border-brand-primary/10 shrink-0 flex items-center justify-center">
                      <img
                        v-if="getProductImage(group.primaryProduct)"
                        :src="getProductImage(group.primaryProduct)"
                        :alt="group.displayName"
                        loading="lazy"
                        class="w-full h-full object-cover"
                      />
                      <Icon
                        v-else
                        :name="getProductIcon(group.primaryProduct.name, group.primaryProduct.category_id)"
                        class="w-5 h-5 text-brand-primary/75"
                      />
                    </div>
                    <div class="min-w-0">
                      <p class="text-sm font-bold text-brand-secondary truncate">
                        {{ group.displayName }}
                      </p>
                      <p class="text-[11px] text-brand-primary/75 truncate">
                        {{
                          group.variants.length > 1
                            ? group.variants.map(v => v.label).join(" · ")
                            : (group.primaryProduct.portions ? `${group.primaryProduct.portions} porciones aprox.` : (group.primaryProduct.shelf_life || 'Receta artesanal'))
                        }}
                      </p>
                    </div>
                  </div>

                  <div class="flex items-center gap-3 shrink-0">
                    <span class="text-sm font-inter font-black text-brand-secondary">
                      {{ group.variants.length > 1 ? "Desde " : "" }}S/ {{ Number(group.primaryProduct.price).toFixed(2) }}
                    </span>
                    <button
                      @click.stop="handleAddToCart(group.primaryProduct)"
                      type="button"
                      :disabled="Number(group.primaryProduct.price) <= 0 || group.primaryProduct.stock === 0"
                      :class="[
                        'px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95',
                        Number(group.primaryProduct.price) > 0 && group.primaryProduct.stock > 0
                          ? 'bg-surface border border-brand-primary/25 text-brand-secondary hover:bg-brand-primary hover:text-white hover:border-brand-primary cursor-pointer'
                          : 'bg-brand-cream/60 text-brand-primary/40 border border-brand-primary/10 cursor-not-allowed',
                      ]"
                    >
                      {{ group.primaryProduct.stock > 0 ? '+ Añadir' : 'Agotado' }}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <!-- TABLET (sm..md) en MODO VITRINA: Grid uniforme de 2-3 columnas + MÓVIL (< sm): Carrusel por sección -->
          <div v-else key="tablet-vitrina" class="space-y-6 sm:space-y-8">
            <!-- Tablet Grid Uniforme (>= sm y < lg) -->
            <div class="hidden sm:block space-y-5">
              <div class="flex items-baseline justify-between border-b border-brand-primary/10 pb-2.5">
                <h2 class="font-playfair font-black text-2xl text-brand-secondary">
                  {{ activeVitrinaTitle }}
                </h2>
                <span class="text-xs font-medium text-brand-primary/80">
                  Mostrando {{ groupedProductList.length }} {{ groupedProductList.length === 1 ? 'especialidad' : 'especialidades' }}
                </span>
              </div>

              <AnimatedGrid
                :items="groupedProductList"
                grid-class="grid-cols-2 md:grid-cols-3 gap-4 md:gap-5"
              >
                <template #default="{ item: group }">
                  <CatalogProductCard
                    :product="group.primaryProduct"
                    :display-name="group.displayName"
                    :variants="group.variants"
                    :image-url="getProductImage(group.primaryProduct)"
                    @add-to-cart="handleAddToCart"
                    @view-detail="openProductDetail"
                  />
                </template>
              </AnimatedGrid>
            </div>

            <!-- Móvil (< sm): Secciones con Carrusel Horizontal Calibrado -->
            <div class="block sm:hidden space-y-8">
              <section
                v-for="section in groupedProductSections"
                :key="`mobile-${section.id}`"
                class="space-y-3"
              >
                <div class="flex items-center justify-between border-b border-brand-primary/10 pb-2">
                  <div class="flex items-center gap-2 min-w-0 pr-2">
                    <div class="w-8 h-8 rounded-xl bg-brand-cream text-brand-primary flex items-center justify-center border border-brand-primary/15 shrink-0">
                      <Icon :name="section.icon" class="w-4 h-4" />
                    </div>
                    <h2 class="font-playfair font-bold text-lg text-brand-secondary leading-tight truncate">
                      {{ section.name }}
                    </h2>
                    <span class="text-[10px] font-bold text-brand-primary bg-brand-cream/80 px-2 py-0.5 rounded-full border border-brand-primary/15 shrink-0">
                      {{ section.groups.length }}
                    </span>
                  </div>
                </div>

                <div class="-mx-4 px-4 overflow-x-auto flex gap-2.5 snap-x snap-mandatory scroll-px-4 hide-scrollbar pb-3 pt-1 touch-auto">
                  <div
                    v-for="group in section.groups"
                    :key="group.key"
                    class="w-[calc((100vw-70px)/2)] min-w-[140px] max-w-[200px] shrink-0 snap-start flex flex-col h-auto"
                  >
                    <CatalogProductCard
                      :product="group.primaryProduct"
                      :display-name="group.displayName"
                      :variants="group.variants"
                      :image-url="getProductImage(group.primaryProduct)"
                      @add-to-cart="handleAddToCart"
                      @view-detail="openProductDetail"
                    />
                  </div>
                  <div class="w-2 shrink-0" aria-hidden="true"></div>
                </div>
              </section>
            </div>
          </div>
        </Transition>
      </div>

      <!-- Modal de Detalle de Producto -->
      <ProductDetailModal
        :product="selectedProductForDetail"
        :display-name="selectedDetailGroup?.displayName"
        :variants="selectedDetailGroup?.variants"
        :is-open="isDetailModalOpen"
        :image-url="
          selectedProductForDetail
            ? getProductImage(selectedProductForDetail)
            : ''
        "
        @close="closeProductDetail"
        @add-to-cart="handleAddToCart"
      />

      <!-- Barra Flotante de Carrito en Móvil (Conversión E-commerce) -->
      <FloatingCartBar />
    </div>
  </div>
</template>

<style scoped>
.view-mode-switch-enter-active,
.view-mode-switch-leave-active {
  transition: opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.view-mode-switch-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.992);
}

.view-mode-switch-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.992);
}

.product-switch-enter-active,
.product-switch-leave-active {
  transition: opacity 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.product-switch-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.99);
}

.product-switch-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.99);
}

@media (prefers-reduced-motion: reduce) {
  .view-mode-switch-enter-active,
  .view-mode-switch-leave-active,
  .product-switch-enter-active,
  .product-switch-leave-active {
    transition: none;
  }
}
</style>
