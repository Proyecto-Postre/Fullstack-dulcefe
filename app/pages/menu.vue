<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useAsyncData, useRoute, useRouter } from "nuxt/app";
import { useCartStore } from "~/stores/cart";
import type {
  CatalogApiResponse,
  CatalogProduct,
  CatalogCategory,
} from "~/types/catalog";
import { useCatalog } from "~/composables/useCatalog";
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
  groupedSections,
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

// Modo de vista en desktop ('lista' Master-Detail vs 'vitrina' Bento/Grid)
const cartStore = useCartStore();
const viewMode = ref<"lista" | "vitrina">("lista");
const selectedListProductId = ref<number | null>(null);

watch(
  filteredProducts,
  (list) => {
    if (
      list.length > 0 &&
      !list.some((p) => p.id === selectedListProductId.value)
    ) {
      selectedListProductId.value = list[0]?.id ?? null;
    }
  },
  { immediate: true },
);

const selectedListProduct = computed<CatalogProduct | null>(() => {
  return (
    filteredProducts.value.find((p) => p.id === selectedListProductId.value) ||
    filteredProducts.value[0] ||
    null
  );
});

function selectProductInList(product: CatalogProduct) {
  selectedListProductId.value = product.id;
  if (typeof window !== "undefined" && window.innerWidth < 1024) {
    openProductDetail(product);
  }
}

function getCategoryCount(catId: string): number {
  return rawProducts.value.filter(p => p.category_id === catId).length
}

const sidebarCategories = computed<CatalogCategory[]>(() => {
  return (categories.value || []).filter(c => c.id !== 'todos')
})

const activeVitrinaTitle = computed<string>(() => {
  if (isAllSelected.value) return 'Toda la Carta'
  if (selectedCategories.value.length === 1) {
    const match = sidebarCategories.value.find(c => c.id === selectedCategories.value[0])
    return match?.name || 'Selección'
  }
  return `${selectedCategories.value.length} categorías seleccionadas`
})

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
    <!-- Fila 1: Título a la izquierda + Conteo y Switch Lista / Vitrina a la derecha -->
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-brand-primary/10 pb-4 mb-5">
      <CatalogHeader />

      <div class="hidden lg:flex items-center gap-4 shrink-0">
        <span v-if="!pending && !error" class="text-xs font-semibold text-brand-primary/80">
          {{ filteredProducts.length }}
          {{
            filteredProducts.length === 1
              ? "especialidad disponible"
              : "especialidades disponibles"
          }}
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
              v-if="filteredProducts.length === 0"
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
                  v-for="section in groupedSections"
                  :key="`list-${section.id}`"
                  class="space-y-2.5"
                >
                  <div
                    class="flex items-center justify-between border-b border-brand-primary/10 pb-1.5"
                  >
                    <h2
                      class="font-playfair font-bold text-xl text-brand-secondary truncate"
                    >
                      {{ section.name }} ({{ section.products.length }})
                    </h2>
                  </div>

                  <div
                    class="bg-surface rounded-2xl border border-brand-primary/12 divide-y divide-brand-primary/10 overflow-hidden shadow-soft-sm"
                  >
                    <div
                      v-for="product in section.products"
                      :key="product.id"
                      @click="selectProductInList(product)"
                      :class="[
                        'px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors',
                        selectedListProduct?.id === product.id
                          ? 'bg-brand-cream/70 border-l-4 border-l-brand-primary'
                          : 'hover:bg-brand-cream/40',
                      ]"
                    >
                      <div class="flex items-center gap-3.5 min-w-0">
                        <div
                          class="w-11 h-11 rounded-xl overflow-hidden bg-brand-cream/60 border border-brand-primary/10 shrink-0 flex items-center justify-center"
                        >
                          <img
                            v-if="getProductImage(product)"
                            :src="getProductImage(product)"
                            :alt="product.name"
                            loading="lazy"
                            class="w-full h-full object-cover"
                          />
                          <Icon
                            v-else
                            :name="getProductIcon(product.name, product.category_id)"
                            class="w-5 h-5 text-brand-primary/75"
                          />
                        </div>
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <p
                              class="text-sm font-bold text-brand-secondary truncate"
                            >
                              {{ product.name }}
                            </p>
                            <span
                              v-if="product.stock <= 0"
                              class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-secondary/10 text-brand-secondary/70 shrink-0"
                            >
                              Agotado
                            </span>
                          </div>
                          <p class="text-[11px] text-brand-primary/75 truncate">
                            {{
                              product.portions
                                ? `${product.portions} porciones aprox.`
                                : product.shelf_life || "Receta artesanal"
                            }}
                          </p>
                        </div>
                      </div>

                      <div class="flex items-center gap-3 shrink-0">
                        <span
                          class="text-sm font-inter font-black text-brand-secondary"
                        >
                          S/ {{ Number(product.price).toFixed(2) }}
                        </span>
                        <button
                          @click.stop="handleAddToCart(product)"
                          type="button"
                          :disabled="
                            Number(product.price) <= 0 || product.stock === 0
                          "
                          :class="[
                            'px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95',
                            Number(product.price) > 0 && product.stock > 0
                              ? 'bg-surface border border-brand-primary/25 text-brand-secondary hover:bg-brand-primary hover:text-white hover:border-brand-primary cursor-pointer'
                              : 'bg-brand-cream/60 text-brand-primary/40 border border-brand-primary/10 cursor-not-allowed',
                          ]"
                        >
                          {{ product.stock > 0 ? "+ Añadir" : "Agotado" }}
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
                    v-if="selectedListProduct"
                    :key="selectedListProduct.id"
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
                            {{ selectedListProduct.name }}
                          </h2>
                        </div>
                        <span
                          class="font-inter font-black text-xl text-brand-secondary shrink-0"
                        >
                          S/ {{ Number(selectedListProduct.price).toFixed(2) }}
                        </span>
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
                              selectedListProduct.stock === 0
                          "
                          :class="[
                            'w-full py-3.5 rounded-full text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-soft-sm active:scale-[0.99]',
                            Number(selectedListProduct.price) > 0 &&
                              selectedListProduct.stock > 0
                              ? 'bg-brand-primary text-white hover:bg-brand-secondary cursor-pointer'
                              : 'bg-brand-cream/80 text-brand-primary/40 border border-brand-primary/10 cursor-not-allowed',
                          ]"
                        >
                          <Icon
                            v-if="selectedListProduct.stock > 0"
                            name="lucide:shopping-bag"
                            class="w-4 h-4"
                          />
                          <span>{{
                            selectedListProduct.stock > 0
                              ? "+ Añadir a la Bolsa"
                              : "Producto Agotado"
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
                    :placeholder="`Buscar en ${rawProducts.length} recetas...`"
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
                      {{ rawProducts.length }}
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
                  Mostrando {{ filteredProducts.length }} {{ filteredProducts.length === 1 ? 'receta' : 'recetas' }}
                </span>
              </div>

              <CatalogEmptyState
                v-if="filteredProducts.length === 0"
                :search-query="searchQuery"
                @reset="resetFilters"
              />

              <AnimatedGrid
                v-else
                :items="filteredProducts"
                grid-class="grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
              >
                <template #default="{ item: product }">
                  <CatalogProductCard
                    :product="product"
                    :image-url="getProductImage(product)"
                    @add-to-cart="handleAddToCart"
                    @view-detail="openProductDetail"
                  />
                </template>
              </AnimatedGrid>
            </div>
          </div>
        </Transition>
      </div>

      <!-- MODO MÓVIL / TABLET (< lg siempre) -->
      <div class="block lg:hidden">
        <CatalogEmptyState
          v-if="filteredProducts.length === 0"
          :search-query="searchQuery"
          @reset="resetFilters"
        />

        <!-- Estado: Catálogo Activo (Organizado por Secciones Dinámicas) -->
        <div v-else class="space-y-6 sm:space-y-8">
          <!-- CASO A: Categoría Específica Única Seleccionada (Vista Directa en Cuadrícula) -->
          <div
            v-if="!isAllSelected && selectedCategories.length === 1"
            class="space-y-4 sm:space-y-6"
          >
            <div
              class="flex items-center justify-between border-b border-brand-primary/10 pb-3"
            >
              <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div
                  class="w-9 h-9 rounded-xl bg-brand-cream text-brand-primary flex items-center justify-center border border-brand-primary/15 shrink-0"
                >
                  <Icon
                    :name="groupedSections?.[0]?.icon || 'lucide:cake'"
                    class="w-5 h-5"
                  />
                </div>
                <div>
                  <h2
                    class="font-playfair font-bold text-lg sm:text-2xl text-brand-secondary leading-tight truncate"
                  >
                    {{ groupedSections?.[0]?.name || "Selección" }}
                  </h2>
                  <span class="text-[11px] font-bold text-brand-primary/70">
                    {{ filteredProducts.length }} postres disponibles
                  </span>
                </div>
              </div>
              <button
                @click="setOnlyCategory('todos')"
                type="button"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-brand-primary/20 text-xs font-bold text-brand-secondary hover:bg-brand-cream transition-colors cursor-pointer shrink-0"
              >
                <Icon name="lucide:arrow-left" class="w-3.5 h-3.5" />
                <span class="hidden sm:inline">Ver toda la carta</span>
                <span class="sm:hidden">Todos</span>
              </button>
            </div>

            <AnimatedGrid
              :items="filteredProducts"
              grid-class="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 md:gap-5"
            >
              <template #default="{ item: product }">
                <CatalogProductCard
                  :product="product"
                  :image-url="getProductImage(product)"
                  @add-to-cart="handleAddToCart"
                  @view-detail="openProductDetail"
                />
              </template>
            </AnimatedGrid>
          </div>

          <!-- CASO B: Vista 'Todos' o Selección Múltiple (Secciones con Carrusel en Mobile y Editorial Bento + Grid en Desktop) -->
          <div v-else class="space-y-10 sm:space-y-14">
            <section
              v-for="(section, sectionIdx) in groupedSections"
              :key="section.id"
              class="space-y-4 sm:space-y-5"
            >
              <!-- Encabezado de la Sección: amplio, holgado y con flecha circular minimalista -->
              <div
                class="flex items-center justify-between border-b border-brand-primary/10 pb-2.5"
              >
                <div class="flex items-center gap-2 sm:gap-2.5 min-w-0 pr-2">
                  <div
                    class="w-8 h-8 rounded-xl bg-brand-cream text-brand-primary flex items-center justify-center border border-brand-primary/15 shrink-0"
                  >
                    <Icon :name="section.icon" class="w-4 h-4" />
                  </div>
                  <h2
                    class="font-playfair font-bold text-lg sm:text-2xl text-brand-secondary leading-tight truncate"
                  >
                    {{ section.name }}
                  </h2>
                  <span
                    class="text-[10px] font-bold text-brand-primary bg-brand-cream/80 px-2 py-0.5 rounded-full border border-brand-primary/15 shrink-0"
                  >
                    {{ section.products.length }}
                  </span>
                </div>

                <!-- Botón de acceso directo a la sección: "Ver todas" en desktop y botón circular compacto en mobile -->
                <button
                  v-if="section.id !== 'otras'"
                  @click="setOnlyCategory(section.id)"
                  type="button"
                  class="w-7 h-7 sm:w-auto sm:px-3 sm:py-1.5 rounded-full bg-brand-cream/80 hover:bg-brand-primary hover:text-white text-brand-primary border border-brand-primary/15 flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 active:scale-95 group shadow-soft-sm"
                  :aria-label="`Ver todas en ${section.name}`"
                  :title="`Ver todas en ${section.name}`"
                >
                  <span class="hidden sm:inline text-xs font-bold">Ver todas</span>
                  <Icon
                    name="lucide:arrow-right"
                    class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                  />
                </button>
              </div>

              <!-- Disposición Móvil: Carrusel Horizontal Calibrado (2 tarjetas completas simétricas + peek sutil de la 3ra en cualquier modelo) -->
              <div
                class="block sm:hidden -mx-4 px-4 overflow-x-auto flex gap-2.5 snap-x snap-mandatory scroll-px-4 hide-scrollbar pb-3 pt-1 touch-auto"
              >
                <div
                  v-for="product in section.products"
                  :key="product.id"
                  class="w-[calc((100vw-70px)/2)] min-w-[140px] max-w-[200px] shrink-0 snap-start flex flex-col h-auto"
                >
                  <CatalogProductCard
                    :product="product"
                    :image-url="getProductImage(product)"
                    @add-to-cart="handleAddToCart"
                    @view-detail="openProductDetail"
                  />
                </div>
                <!-- Espaciador de cierre para conservar margen derecho al llegar al final -->
                <div class="w-2 shrink-0" aria-hidden="true"></div>
              </div>

              <!-- Disposición Desktop / Tablet: Bento Editorial para la primera sección si tiene >= 3 productos -->
              <div
                v-if="sectionIdx === 0 && section.products.length >= 3"
                class="hidden sm:block space-y-6"
              >
                <div
                  class="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch"
                >
                  <!-- Tarjeta Protagonista (Izquierda) -->
                  <article
                    v-if="section.products[0]"
                    @click="openProductDetail(section.products[0])"
                    class="lg:col-span-6 group bg-surface rounded-2xl sm:rounded-3xl overflow-hidden shadow-soft-sm hover:shadow-soft-lg transition-all duration-300 border border-brand-primary/10 flex flex-col cursor-pointer"
                  >
                    <div
                      class="h-60 lg:flex-1 lg:min-h-[250px] w-full relative overflow-hidden bg-brand-cream/60"
                    >
                      <div
                        v-if="section.products[0].stock <= 0"
                        class="absolute top-3 right-3 z-20 bg-brand-secondary/90 backdrop-blur-sm text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase flex items-center gap-1 shadow-soft-sm"
                      >
                        <span
                          class="w-1.5 h-1.5 rounded-full bg-amber-400"
                        ></span>
                        <span>Agotado</span>
                      </div>
                      <img
                        v-if="getProductImage(section.products[0])"
                        :src="getProductImage(section.products[0])"
                        :alt="section.products[0].name"
                        loading="lazy"
                        class="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700 ease-out"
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
                                section.products[0].name,
                                section.products[0].category_id,
                              )
                            "
                            class="w-8 h-8 text-brand-primary/80"
                          />
                        </div>
                      </div>
                    </div>

                    <div
                      class="p-5 sm:p-6 flex flex-col justify-between gap-4 shrink-0 bg-surface"
                    >
                      <div>
                        <span
                          v-if="section.products[0].portions"
                          class="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-brand-primary/80 block mb-1"
                        >
                          {{ section.products[0].portions }}
                          {{
                            section.products[0].portions === 1
                              ? "porción aprox."
                              : "porciones aprox."
                          }}
                        </span>
                        <h3
                          class="text-xl sm:text-2xl font-playfair font-bold text-brand-secondary group-hover:text-brand-primary transition-colors leading-snug"
                        >
                          {{ section.products[0].name }}
                        </h3>
                        <p
                          v-if="section.products[0].description"
                          class="text-xs sm:text-sm text-brand-secondary/75 mt-1.5 line-clamp-2 leading-relaxed"
                        >
                          {{ section.products[0].description }}
                        </p>
                      </div>

                      <div
                        class="flex items-center justify-between pt-3 border-t border-brand-primary/10"
                      >
                        <div class="flex items-baseline gap-1">
                          <span
                            class="text-xs font-bold text-brand-primary uppercase"
                          >S/</span>
                          <span
                            class="text-lg sm:text-xl font-inter font-black text-brand-secondary"
                          >
                            {{ Number(section.products[0].price).toFixed(2) }}
                          </span>
                        </div>
                        <button
                          @click.stop="handleAddToCart(section.products[0])"
                          type="button"
                          :disabled="
                            Number(section.products[0].price) <= 0 ||
                              section.products[0].stock === 0
                          "
                          :class="[
                            'h-9 px-4 rounded-full flex items-center justify-center gap-1.5 transition-all duration-300 shadow-soft-sm active:scale-95',
                            Number(section.products[0].price) > 0 &&
                              section.products[0].stock > 0
                              ? 'bg-brand-primary text-white hover:bg-brand-secondary cursor-pointer'
                              : 'bg-brand-cream/80 text-brand-primary/40 border border-brand-primary/10 cursor-not-allowed',
                          ]"
                        >
                          <span class="text-xs font-bold">{{
                            section.products[0].stock > 0 ? "Pedir" : "Agotado"
                          }}</span>
                          <Icon
                            v-if="section.products[0].stock > 0"
                            name="lucide:shopping-bag"
                            class="w-3.5 h-3.5"
                          />
                        </button>
                      </div>
                    </div>
                  </article>

                  <!-- Dos Tarjetas Apiladas (Derecha, alturas sincronizadas) -->
                  <div class="lg:col-span-6 grid grid-rows-2 gap-5 lg:gap-6">
                    <article
                      v-for="product in section.products.slice(1, 3)"
                      :key="product.id"
                      @click="openProductDetail(product)"
                      class="group bg-surface rounded-2xl sm:rounded-3xl overflow-hidden shadow-soft-sm hover:shadow-soft-lg transition-all duration-300 border border-brand-primary/10 p-4 sm:p-5 flex items-center gap-4 sm:gap-5 cursor-pointer"
                    >
                      <div
                        class="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden bg-brand-cream/60 shrink-0 relative"
                      >
                        <img
                          v-if="getProductImage(product)"
                          :src="getProductImage(product)"
                          :alt="product.name"
                          loading="lazy"
                          class="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700 ease-out"
                        />
                        <div
                          v-else
                          class="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#FDFBF7] to-[#F5F1E1]"
                        >
                          <Icon
                            :name="
                              getProductIcon(product.name, product.category_id)
                            "
                            class="w-7 h-7 text-brand-primary/80"
                          />
                        </div>
                      </div>

                      <div
                        class="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5 gap-2"
                      >
                        <div>
                          <span
                            v-if="product.portions"
                            class="text-[10px] font-bold uppercase tracking-wider text-brand-primary/75 block mb-0.5"
                          >
                            {{ product.portions }}
                            {{
                              product.portions === 1
                                ? "porción aprox."
                                : "porciones aprox."
                            }}
                          </span>
                          <h3
                            class="text-base sm:text-lg font-playfair font-bold text-brand-secondary group-hover:text-brand-primary transition-colors truncate"
                          >
                            {{ product.name }}
                          </h3>
                          <p
                            v-if="product.description"
                            class="text-xs text-brand-secondary/75 mt-1 line-clamp-2 leading-relaxed"
                          >
                            {{ product.description }}
                          </p>
                        </div>

                        <div
                          class="flex items-center justify-between pt-2 border-t border-brand-primary/10"
                        >
                          <div class="flex items-baseline gap-1">
                            <span
                              class="text-xs font-bold text-brand-primary uppercase"
                            >S/</span>
                            <span
                              class="text-base sm:text-lg font-inter font-black text-brand-secondary"
                            >
                              {{ Number(product.price).toFixed(2) }}
                            </span>
                          </div>
                          <button
                            @click.stop="handleAddToCart(product)"
                            type="button"
                            :disabled="
                              Number(product.price) <= 0 || product.stock === 0
                            "
                            :class="[
                              'h-8 px-3.5 rounded-full flex items-center justify-center gap-1.5 transition-all duration-300 shadow-soft-sm active:scale-95 shrink-0',
                              Number(product.price) > 0 && product.stock > 0
                                ? 'bg-brand-primary text-white hover:bg-brand-secondary cursor-pointer'
                                : 'bg-brand-cream/80 text-brand-primary/40 border border-brand-primary/10 cursor-not-allowed',
                            ]"
                          >
                            <span class="text-xs font-bold">{{
                              product.stock > 0 ? "Pedir" : "Agotado"
                            }}</span>
                            <Icon
                              v-if="product.stock > 0"
                              name="lucide:shopping-bag"
                              class="w-3.5 h-3.5"
                            />
                          </button>
                        </div>
                      </div>
                    </article>
                  </div>
                </div>

                <!-- Productos adicionales de la primera sección si tiene > 3 -->
                <div
                  v-if="section.products.length > 3"
                  class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-5"
                >
                  <CatalogProductCard
                    v-for="product in section.products.slice(3)"
                    :key="product.id"
                    :product="product"
                    :image-url="getProductImage(product)"
                    @add-to-cart="handleAddToCart"
                    @view-detail="openProductDetail"
                  />
                </div>
              </div>

              <!-- Disposición Desktop / Tablet estándar para el resto de secciones -->
              <div
                v-else
                class="hidden sm:grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 md:gap-6"
              >
                <CatalogProductCard
                  v-for="product in section.products"
                  :key="product.id"
                  :product="product"
                  :image-url="getProductImage(product)"
                  @add-to-cart="handleAddToCart"
                  @view-detail="openProductDetail"
                />
              </div>
            </section>
          </div>
        </div>
      </div>

      <!-- Modal de Detalle de Producto -->
      <ProductDetailModal
        :product="selectedProductForDetail"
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
