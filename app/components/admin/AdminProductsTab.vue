<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { toast } from "vue-sonner";
import type { CatalogCategory, ProductProductionCapacity, ProductRow } from "~/types/catalog";
import { extractVariantParts, normalizeCatalogText } from "~/composables/useCatalog";
import { getProductIcon } from "~/utils/productIcon";
import ProductModal from "./ProductModal.vue";

const props = defineProps<{
  catalog: { success: boolean; data: ProductRow[] } | null | undefined;
  pendingCatalog: boolean;
}>();

const emit = defineEmits<{
  (e: "refresh"): void;
  (e: "view-recipe", product: ProductRow): void;
}>();

type AdminProductItem = ProductRow & {
  parent_product_id?: number | null;
  variant_label?: string | null;
  is_available?: boolean | null;
  is_visible?: boolean | null;
};

interface AdminProductVariant {
  label: string;
  product: AdminProductItem;
}

interface AdminProductGroup {
  key: string;
  displayName: string;
  categoryId: string | null;
  primaryProduct: AdminProductItem;
  variants: AdminProductVariant[];
  isGroup: boolean;
}

type VisibleTableRow =
  | { rowKey: string; type: "single"; product: AdminProductItem; categoryId: string | null }
  | { rowKey: string; type: "group-header"; group: AdminProductGroup }
  | { rowKey: string; type: "group-variant"; group: AdminProductGroup; variant: AdminProductVariant };

// Categorías dinámicas para filtros por sección
const { data: categoriesResponse } = useFetch<{ success: boolean; data: CatalogCategory[] }>("/api/categories", {
  lazy: true,
});

// Capacidad de producción en tiempo real según inventario de insumos
const { data: capacityResponse, refresh: refreshCapacity } = useFetch<{
  success: boolean;
  data: Record<number, ProductProductionCapacity>;
}>("/api/admin/products/production-capacity", {
  lazy: true,
  default: () => ({ success: true, data: {} }),
});

const capacityMap = computed<Record<number, ProductProductionCapacity>>(() => {
  return capacityResponse.value?.data || {};
});

const categories = computed<CatalogCategory[]>(() => {
  const list = categoriesResponse.value?.data ?? [];
  return [...list].sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));
});

const categoryNameMap = computed<Map<string, CatalogCategory>>(() => {
  const map = new Map<string, CatalogCategory>();
  for (const cat of categories.value) {
    map.set(cat.id, cat);
  }
  return map;
});

// Modal State
const showModal = ref(false);
const productToEdit = ref<ProductRow | null>(null);

function openNewProductModal(): void {
  productToEdit.value = null;
  showModal.value = true;
}

function handleEditProduct(item: ProductRow): void {
  productToEdit.value = item;
  showModal.value = true;
}

function handleProductSaved(savedProduct: ProductRow, isNew: boolean): void {
  emit("refresh");
  refreshCapacity();
  if (isNew) {
    emit("view-recipe", savedProduct);
  }
}

// Local state for Optimistic UI
const localCatalog = ref<ProductRow[]>([]);

watch(() => props.catalog?.data, (newData) => {
  if (newData) {
    localCatalog.value = [...newData];
  }
}, { immediate: true });

// Filter & Search State
const selectedCategoryFilter = ref<string>("all");
const searchQuery = ref("");
const isSearchFocused = ref(false);
const expandedGroups = ref<Set<string>>(new Set());

function handleSearchBlur(): void {
  setTimeout(() => {
    isSearchFocused.value = false;
  }, 150);
}

function clearSearch(): void {
  searchQuery.value = "";
  currentPage.value = 1;
  isSearchFocused.value = false;
}

function clearAllFilters(): void {
  searchQuery.value = "";
  selectedCategoryFilter.value = "all";
  currentPage.value = 1;
  isSearchFocused.value = false;
}

function selectSuggestion(item: AdminProductGroup): void {
  searchQuery.value = item.displayName || item.primaryProduct.name || "";
  isSearchFocused.value = false;
}

function toggleGroup(key: string): void {
  const next = new Set(expandedGroups.value);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  expandedGroups.value = next;
}

function isGroupExpanded(key: string): boolean {
  return expandedGroups.value.has(key);
}

// Published products with price > 0
const publishedProducts = computed<AdminProductItem[]>(() => {
  if (!localCatalog.value.length) return [];
  return localCatalog.value.filter((p: ProductRow) => Number(p.price) > 0) as AdminProductItem[];
});

// Agrupar variantes (mismo parent_product_id o mismo nombre base + sección)
const allProductGroups = computed<AdminProductGroup[]>(() => {
  const list = publishedProducts.value;
  if (!list.length) return [];

  const hasExplicitParent = new Set<number>();
  for (const p of list) {
    if (p.parent_product_id) {
      hasExplicitParent.add(Number(p.parent_product_id));
    }
  }

  const groupMap = new Map<
    string,
    { displayName: string; categoryId: string | null; items: AdminProductVariant[] }
  >();
  const orderedKeys: string[] = [];

  for (const product of list) {
    const parsed = extractVariantParts(product.name);
    let groupKey: string;
    let displayName: string;
    let variantLabel: string;

    if (product.parent_product_id) {
      groupKey = `parent:${product.parent_product_id}`;
      displayName = parsed.baseName;
      variantLabel = product.variant_label?.trim() || parsed.label || `${product.portions || 1} u.`;
    } else if (hasExplicitParent.has(product.id)) {
      groupKey = `parent:${product.id}`;
      displayName = parsed.baseName;
      variantLabel = product.variant_label?.trim() || parsed.label || `${product.portions || 1} u.`;
    } else if (parsed.label) {
      groupKey = `name:${normalizeCatalogText(parsed.baseName)}:${product.category_id || "none"}`;
      displayName = parsed.baseName;
      variantLabel = product.variant_label?.trim() || parsed.label;
    } else {
      groupKey = `single:${product.id}`;
      displayName = product.name;
      variantLabel = product.variant_label?.trim() || (product.portions ? `${product.portions} porc.` : "Estándar");
    }

    let entry = groupMap.get(groupKey);
    if (!entry) {
      entry = {
        displayName,
        categoryId: product.category_id || null,
        items: [],
      };
      groupMap.set(groupKey, entry);
      orderedKeys.push(groupKey);
    } else if (product.parent_product_id === null && hasExplicitParent.has(product.id)) {
      entry.displayName = displayName;
      entry.categoryId = product.category_id || entry.categoryId;
    }

    entry.items.push({ label: variantLabel, product });
  }

  return orderedKeys.map((key) => {
    const entry = groupMap.get(key)!;
    const sortedVariants = [...entry.items].sort((a, b) => {
      const pA = Number(a.product.portions || 0);
      const pB = Number(b.product.portions || 0);
      if (pA !== pB) return pA - pB;
      return Number(a.product.price) - Number(b.product.price);
    });
    const primary = sortedVariants.find((v) => !v.product.parent_product_id)?.product || sortedVariants[0]!.product;
    return {
      key,
      displayName: entry.displayName,
      categoryId: primary.category_id || entry.categoryId || null,
      primaryProduct: primary,
      variants: sortedVariants,
      isGroup: sortedVariants.length > 1,
    };
  });
});

const categoryCounts = computed<{ all: number; byId: Record<string, number> }>(() => {
  const byId: Record<string, number> = {};

  for (const g of allProductGroups.value) {
    if (g.categoryId && categoryNameMap.value.has(g.categoryId)) {
      byId[g.categoryId] = (byId[g.categoryId] || 0) + 1;
    }
  }

  return {
    all: allProductGroups.value.length,
    byId,
  };
});

// Filtered products by search query (para sugerencias y conteo plano)
const filteredProducts = computed<AdminProductItem[]>(() => {
  const list = publishedProducts.value;
  if (!list.length) return [];

  const bySection = list.filter((p) => {
    if (selectedCategoryFilter.value === "all") return true;
    return p.category_id === selectedCategoryFilter.value;
  });

  if (!searchQuery.value.trim()) return bySection;

  const q = normalizeCatalogText(searchQuery.value);
  return bySection.filter((p) => {
    const name = normalizeCatalogText(p.name || "");
    const idMatch = String(p.id) === q.replace(/^#/, "");
    return name.includes(q) || idMatch;
  });
});

// Grupos filtrados por sección + búsqueda
const filteredGroups = computed<AdminProductGroup[]>(() => {
  let groups = allProductGroups.value;

  if (selectedCategoryFilter.value !== "all") {
    groups = groups.filter((g) => g.categoryId === selectedCategoryFilter.value);
  }

  if (!searchQuery.value.trim()) return groups;

  const q = normalizeCatalogText(searchQuery.value);
  const idQuery = q.replace(/^#/, "");

  return groups.filter((g) => {
    if (normalizeCatalogText(g.displayName).includes(q)) return true;
    return g.variants.some(
      (v) =>
        normalizeCatalogText(v.product.name || "").includes(q) ||
        normalizeCatalogText(v.label).includes(q) ||
        String(v.product.id) === idQuery
    );
  });
});

const searchSuggestions = computed<AdminProductGroup[]>(() => {
  if (!searchQuery.value.trim()) return [];
  return filteredGroups.value.slice(0, 5);
});

// Paginación adaptativa según altura de pantalla (itemsPerPage = 7 base)
const currentPage = ref(1);
const itemsPerPage = ref(7);

function updateDynamicProductsPerPage(): void {
  if (typeof window === "undefined") return;
  if (window.innerWidth < 768) {
    itemsPerPage.value = 6;
    return;
  }
  const availableHeight = window.innerHeight - 380;
  const rowHeight = 68;
  const calculated = Math.floor(availableHeight / rowHeight) - 1;
  itemsPerPage.value = Math.max(5, Math.min(calculated, 10));
}

onMounted(() => {
  updateDynamicProductsPerPage();
  window.addEventListener("resize", updateDynamicProductsPerPage);
});

onUnmounted(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("resize", updateDynamicProductsPerPage);
  }
});

watch(itemsPerPage, () => {
  if (currentPage.value > totalPages.value) {
    currentPage.value = Math.max(1, totalPages.value);
  }
});

watch([searchQuery, selectedCategoryFilter], () => {
  currentPage.value = 1;
});

const totalPages = computed<number>(() => {
  if (!filteredGroups.value.length) return 1;
  return Math.ceil(filteredGroups.value.length / itemsPerPage.value);
});

const paginatedGroups = computed<AdminProductGroup[]>(() => {
  if (!filteredGroups.value.length) return [];
  const start = (currentPage.value - 1) * itemsPerPage.value;
  const end = start + itemsPerPage.value;
  return filteredGroups.value.slice(start, end);
});

const visibleTableRows = computed<VisibleTableRow[]>(() => {
  const rows: VisibleTableRow[] = [];
  for (const group of paginatedGroups.value) {
    if (!group.isGroup) {
      rows.push({
        rowKey: `single-${group.primaryProduct.id}`,
        type: "single",
        product: group.primaryProduct,
        categoryId: group.categoryId,
      });
    } else {
      rows.push({
        rowKey: `header-${group.key}`,
        type: "group-header",
        group,
      });
      if (isGroupExpanded(group.key)) {
        for (const variant of group.variants) {
          rows.push({
            rowKey: `variant-${group.key}-${variant.product.id}`,
            type: "group-variant",
            group,
            variant,
          });
        }
      }
    }
  }
  return rows;
});

function nextPage(): void {
  if (currentPage.value < totalPages.value) currentPage.value++;
}

function prevPage(): void {
  if (currentPage.value > 1) currentPage.value--;
}

watch(
  () => props.catalog?.data?.length,
  () => {
    currentPage.value = 1;
  },
);

function getCategoryLabel(categoryId: string | null | undefined): string {
  if (!categoryId) return "Sin sección";
  return categoryNameMap.value.get(categoryId)?.name || "Sin sección";
}

function formatGroupPriceRange(group: AdminProductGroup): string {
  const prices = group.variants.map((v) => Number(v.product.price));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return `S/ ${min.toFixed(2)}`;
  return `S/ ${min.toFixed(2)} - S/ ${max.toFixed(2)}`;
}

interface CapacityBadgeInfo {
  label: string;
  title: string;
  badgeClass: string;
}

function getProductCapacityBadge(productId: number): CapacityBadgeInfo {
  const cap = capacityMap.value[productId];
  if (!cap || cap.status === "no_recipe") {
    return {
      label: "Sin receta",
      title: "Aún no tiene receta o empaques vinculados en Escandallo",
      badgeClass: "bg-gray-50 text-gray-500 border-gray-200",
    };
  }
  if (cap.status === "out_of_materials") {
    const mat = cap.limiting_material;
    const detail = mat
      ? `Falta ${mat.material_name} (quedan ${mat.available} ${mat.unit}, requiere ${mat.required})`
      : "Insumos insuficientes en almacén";
    return {
      label: "Sin insumos",
      title: detail,
      badgeClass: "bg-red-50 text-red-800 border-red-200",
    };
  }
  if (cap.status === "low_materials") {
    const mat = cap.limiting_material;
    const detail = mat
      ? `Por agotarse: ${mat.material_name} (quedan ${mat.available} ${mat.unit}, usa ${mat.required}/ped.)`
      : "Insumos bajos en almacén";
    return {
      label: `Solo para ${cap.producible_units}`,
      title: detail,
      badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  const mat = cap.limiting_material;
  const detail = mat
    ? `Alcanza para ${cap.producible_units} pedidos (limitado por ${mat.material_name})`
    : `Alcanza para ${cap.producible_units} pedidos`;
  return {
    label: `Para ${cap.producible_units}`,
    title: detail,
    badgeClass: "bg-brand-cream/60 text-brand-secondary border-brand-primary/20",
  };
}

function getGroupCapacityBadge(group: AdminProductGroup): CapacityBadgeInfo {
  const caps = group.variants
    .map((v) => capacityMap.value[v.product.id])
    .filter((c): c is ProductProductionCapacity => Boolean(c));

  const outOfMat = caps.find((c) => c.status === "out_of_materials");
  if (outOfMat) return getProductCapacityBadge(outOfMat.product_id);

  const lowList = caps
    .filter((c) => c.status === "low_materials")
    .sort((a, b) => (a.producible_units ?? 0) - (b.producible_units ?? 0));
  if (lowList[0]) return getProductCapacityBadge(lowList[0].product_id);

  const okList = caps
    .filter((c) => c.status === "ok")
    .sort((a, b) => (a.producible_units ?? 0) - (b.producible_units ?? 0));
  if (okList[0]) return getProductCapacityBadge(okList[0].product_id);

  return {
    label: "Sin receta",
    title: "Configura el escandallo para ver la capacidad por insumos",
    badgeClass: "bg-gray-50 text-gray-500 border-gray-200",
  };
}

function getGroupAvailabilitySummary(group: AdminProductGroup): { text: string; allAvailable: boolean } {
  const availableCount = group.variants.filter((v) => v.product.is_available !== false).length;
  const total = group.variants.length;
  if (availableCount === total) return { text: "Todos disp.", allAvailable: true };
  if (availableCount === 0) return { text: "No disp.", allAvailable: false };
  return { text: `${availableCount}/${total} disp.`, allAvailable: false };
}

function getGroupVisibilitySummary(group: AdminProductGroup): { text: string; allVisible: boolean } {
  const visibleCount = group.variants.filter((v) => v.product.is_visible !== false).length;
  const total = group.variants.length;
  if (visibleCount === total) return { text: "Público", allVisible: true };
  if (visibleCount === 0) return { text: "Oculto", allVisible: false };
  return { text: `${visibleCount}/${total} público`, allVisible: false };
}

async function handleDeleteProduct(id: number | string, name: string): Promise<void> {
  if (!confirm(`¿Estás seguro de eliminar "${name}" del catálogo?`)) return;
  
  // Optimistic UI update: Eliminar localmente primero para disparar la animación al instante
  const numId = Number(id);
  const index = localCatalog.value.findIndex((p: ProductRow) => p.id === numId);
  let deletedItem: ProductRow | null = null;
  if (index !== -1) {
    deletedItem = localCatalog.value[index] ?? null;
    localCatalog.value.splice(index, 1);
  }

  try {
    await $fetch(`/api/products/${id}`, { method: "DELETE" });
    toast.success("Producto eliminado del catálogo");
  } catch (err: unknown) {
    // Si falla, revertimos el cambio local
    if (deletedItem && index !== -1) {
      localCatalog.value.splice(index, 0, deletedItem);
    }
    const fetchErr = err as { data?: { statusMessage?: string }; message?: string };
    toast.error("Error al eliminar: " + (fetchErr.data?.statusMessage || fetchErr.message || "Error desconocido"));
  }
}

async function toggleProductFlag(item: ProductRow, field: "is_available" | "is_visible"): Promise<void> {
  const row = item as ProductRow & { is_available?: boolean | null; is_visible?: boolean | null };
  const currentVal = row[field] !== false;
  const nextVal = !currentVal;

  row[field] = nextVal;

  try {
    await $fetch(`/api/products/${item.id}`, {
      method: "PUT",
      body: { [field]: nextVal }
    });
    if (field === "is_available") {
      toast.success(nextVal ? `${item.name} marcado como disponible` : `${item.name} marcado como no disponible por el momento`);
    } else {
      toast.success(nextVal ? `${item.name} ahora es visible al público` : `${item.name} ocultado del catálogo público`);
    }
    emit("refresh");
  } catch (err: unknown) {
    row[field] = currentVal;
    const fetchErr = err as { data?: { statusMessage?: string }; message?: string };
    toast.error("Error al actualizar estado: " + (fetchErr.data?.statusMessage || fetchErr.message || "Error desconocido"));
  }
}
</script>

<template>
  <div class="space-y-3.5 sm:space-y-4">
    <!-- Header Section + Filtros Dinámicos por Sección -->
    <div class="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 shadow-soft-sm space-y-3.5">
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 sm:gap-4">
        <div class="min-w-0">
          <div class="flex items-center gap-2.5 flex-wrap">
            <h2 class="text-xl sm:text-2xl font-black font-playfair text-[#2A321B]">Vitrina Comercial</h2>
            <span v-if="publishedProducts.length" class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#4A5D23]/10 text-[#4A5D23] border border-[#4A5D23]/15">
              {{
                searchQuery || selectedCategoryFilter !== 'all'
                  ? `${filteredGroups.length} ${filteredGroups.length === 1 ? 'producto' : 'productos'} (${filteredProducts.length} variantes)`
                  : `${allProductGroups.length} ${allProductGroups.length === 1 ? 'producto' : 'productos'} · ${publishedProducts.length} totales`
              }}
            </span>
          </div>
          <p class="text-xs text-[#4A5D23]/70 font-medium mt-0.5">Gestiona los postres, presentaciones y visibilidad pública</p>
        </div>

        <!-- Barra de herramientas compacta: Búsqueda focalizada + Botón Nuevo Producto -->
        <div class="flex items-center gap-2 sm:gap-3 w-full xl:w-auto">
          <!-- Search Bar with Suggestions -->
          <div class="relative flex-1 sm:w-64 md:w-72 xl:w-80 min-w-0">
            <div class="relative">
              <Icon name="lucide:search" class="w-4 h-4 absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-[#4A5D23]/40" />
              <input 
                v-model="searchQuery"
                @focus="isSearchFocused = true"
                @blur="handleSearchBlur"
                type="text" 
                placeholder="Buscar productos o postres..."
                class="w-full pl-9 sm:pl-10 pr-8 sm:pr-10 py-2.5 bg-[#F4F1E1]/40 hover:bg-[#F4F1E1]/70 focus:bg-white border border-[#4A5D23]/15 rounded-xl text-xs font-bold text-[#2A321B] placeholder:text-[#4A5D23]/40 focus:outline-none focus:border-[#4A5D23] focus:ring-2 focus:ring-[#4A5D23]/15 transition-all shadow-xs"
              />
              <Transition name="fade">
                <button 
                  v-if="searchQuery" 
                  @click="clearSearch" 
                  type="button" 
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5D23]/40 hover:text-red-600 p-0.5 cursor-pointer transition-colors"
                  aria-label="Limpiar búsqueda"
                >
                  <Icon name="lucide:x" class="w-3.5 h-3.5" />
                </button>
              </Transition>
            </div>

            <!-- Dropdown de sugerencias -->
            <Transition name="dropdown">
              <div 
                v-if="isSearchFocused && searchSuggestions.length > 0 && searchQuery"
                class="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#4A5D23]/15 rounded-xl shadow-lg z-50 overflow-hidden divide-y divide-[#4A5D23]/5"
              >
                <button
                  v-for="sugg in searchSuggestions"
                  :key="sugg.key"
                  @mousedown.prevent="selectSuggestion(sugg)"
                  type="button"
                  class="w-full text-left px-4 py-2 text-xs font-bold text-[#2A321B] hover:bg-[#F4F1E1]/40 flex items-center justify-between cursor-pointer"
                >
                  <span class="truncate pr-2">{{ sugg.displayName }}</span>
                  <span class="text-[10px] text-[#4A5D23]/60 shrink-0">
                    {{
                      sugg.isGroup
                        ? `${sugg.variants.length} pres. · Desde S/ ${Number(sugg.primaryProduct.price).toFixed(2)}`
                        : `S/ ${Number(sugg.primaryProduct.price).toFixed(2)}`
                    }}
                  </span>
                </button>
              </div>
            </Transition>
          </div>

          <button
            @click="openNewProductModal"
            type="button"
            aria-label="Nuevo Producto"
            class="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 rounded-xl bg-[#4A5D23] text-white text-xs font-bold hover:bg-[#3C4A1C] transition-all shadow-sm active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Icon name="lucide:plus" class="w-4 h-4" />
            <span class="sm:hidden">Nuevo</span>
            <span class="hidden sm:inline">Nuevo Producto</span>
          </button>
        </div>
      </div>

      <!-- Filtros dinámicos por secciones creadas -->
      <div v-if="publishedProducts.length" class="pt-3 border-t border-[#4A5D23]/10 flex items-center gap-2 overflow-x-auto hide-scrollbar pb-0.5">
        <button
          @click="selectedCategoryFilter = 'all'"
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer shrink-0',
            selectedCategoryFilter === 'all'
              ? 'bg-[#4A5D23] text-white border-[#4A5D23] shadow-2xs'
              : 'bg-[#F4F1E1]/45 text-[#2A321B] border-[#4A5D23]/15 hover:bg-[#F4F1E1]'
          ]"
        >
          <span>Todos</span>
          <span
            :class="[
              'px-1.5 py-0.2 rounded-full text-[10px] font-extrabold',
              selectedCategoryFilter === 'all' ? 'bg-white/20 text-white' : 'bg-[#4A5D23]/10 text-[#4A5D23]'
            ]"
          >
            {{ categoryCounts.all }}
          </span>
        </button>

        <button
          v-for="cat in categories"
          :key="cat.id"
          @click="selectedCategoryFilter = cat.id"
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer shrink-0',
            selectedCategoryFilter === cat.id
              ? 'bg-[#4A5D23] text-white border-[#4A5D23] shadow-2xs'
              : 'bg-[#F4F1E1]/45 text-[#2A321B] border-[#4A5D23]/15 hover:bg-[#F4F1E1]'
          ]"
        >
          <span>{{ cat.name }}</span>
          <span
            :class="[
              'px-1.5 py-0.2 rounded-full text-[10px] font-extrabold',
              selectedCategoryFilter === cat.id ? 'bg-white/20 text-white' : 'bg-[#4A5D23]/10 text-[#4A5D23]'
            ]"
          >
            {{ categoryCounts.byId[cat.id] || 0 }}
          </span>
        </button>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="pendingCatalog" class="flex justify-center py-20">
      <Icon name="lucide:loader-2" class="w-8 h-8 text-[#4A5D23] animate-spin" />
    </div>

    <!-- Empty State General (Sin productos creados) -->
    <div v-else-if="!localCatalog.length" class="text-center py-16 bg-white rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 p-6 sm:p-8 shadow-soft-sm">
      <div class="w-16 h-16 rounded-full bg-[#F4F1E1] flex items-center justify-center mx-auto mb-4 text-[#4A5D23]">
        <Icon name="lucide:cake-slice" class="w-8 h-8" />
      </div>
      <h3 class="text-xl font-bold font-playfair text-[#2A321B] mb-1">Sin productos en la vitrina</h3>
      <p class="text-xs text-[#4A5D23]/70 max-w-sm mx-auto mb-6">Comienza agregando los postres artesanales de tu carta.</p>
      <button
        @click="openNewProductModal"
        type="button"
        class="px-5 py-2.5 rounded-xl bg-[#4A5D23] text-white text-xs font-bold hover:bg-[#3C4A1C] transition-all cursor-pointer shadow-sm"
      >
        Crear Primer Producto
      </button>
    </div>

    <!-- Main Content: Mobile Cards (< md) & Desktop Table (>= md) -->
    <div v-else class="space-y-3 sm:space-y-4">
      <!-- Empty State para búsquedas o filtros sin resultados -->
      <div 
        v-if="!paginatedGroups.length"
        class="bg-white rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 shadow-soft-sm text-center py-12 px-4 text-[#4A5D23]/60"
      >
        <div class="w-12 h-12 rounded-full bg-[#F4F1E1] flex items-center justify-center mx-auto mb-2 text-[#4A5D23]">
          <Icon name="lucide:search-x" class="w-6 h-6" />
        </div>
        <p class="text-xs sm:text-sm font-bold text-[#2A321B]">No se encontraron productos</p>
        <p class="text-[11px] sm:text-xs text-[#4A5D23]/60 mt-0.5">
          {{
            searchQuery
              ? `No hay productos que coincidan con "${searchQuery}" en esta sección`
              : "No hay productos registrados en esta sección todavía"
          }}
        </p>
        <button 
          v-if="searchQuery || selectedCategoryFilter !== 'all'" 
          @click="clearAllFilters" 
          type="button" 
          class="mt-3 px-3.5 py-1.5 text-xs font-bold text-[#4A5D23] bg-[#F4F1E1] hover:bg-[#4A5D23] hover:text-white rounded-xl transition-all cursor-pointer shadow-2xs"
        >
          Ver todos los productos
        </button>
      </div>

      <template v-else>
        <!-- Vista Móvil (< md): Cards individuales o Acordeón de variantes -->
        <TransitionGroup
          name="product-card"
          tag="div"
          class="space-y-3 md:hidden relative"
        >
          <template v-for="group in paginatedGroups" :key="group.key">
            <!-- Producto Individual (sin variantes) -->
            <div
              v-if="!group.isGroup"
              class="bg-white rounded-2xl border border-[#4A5D23]/10 shadow-soft-sm overflow-hidden flex flex-col justify-between transition-all hover:border-[#4A5D23]/25"
            >
              <div class="p-3.5 flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-12 h-12 rounded-xl bg-[#F4F1E1] border border-[#4A5D23]/10 overflow-hidden shrink-0 flex items-center justify-center">
                    <img 
                      v-if="group.primaryProduct.image_url" 
                      :src="group.primaryProduct.image_url" 
                      :alt="group.primaryProduct.name" 
                      class="w-full h-full object-cover" 
                    />
                    <Icon v-else :name="getProductIcon(group.primaryProduct.name)" class="w-6 h-6 text-[#4A5D23]/60" />
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <h4 class="font-bold text-sm text-[#2A321B] truncate leading-snug">{{ group.primaryProduct.name }}</h4>
                      <span 
                        v-if="group.primaryProduct.is_featured" 
                        class="inline-flex items-center gap-1 text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-300/80 px-1.5 py-0.2 rounded-md shrink-0 shadow-2xs"
                      >
                        <Icon name="lucide:star" class="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                        Destacado
                      </span>
                    </div>
                    <p class="text-[11px] text-[#4A5D23]/60 font-mono mt-0.5">
                      ID: #{{ group.primaryProduct.id }} · {{ getCategoryLabel(group.categoryId) }}
                    </p>
                  </div>
                </div>

                <div class="text-right shrink-0 flex flex-col items-end gap-1">
                  <span class="font-black text-sm text-[#2A321B] font-inter">
                    S/ {{ Number(group.primaryProduct.price).toFixed(2) }}
                  </span>
                  <span
                    :title="getProductCapacityBadge(group.primaryProduct.id).title"
                    :class="[
                      'inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border',
                      getProductCapacityBadge(group.primaryProduct.id).badgeClass
                    ]"
                  >
                    {{ getProductCapacityBadge(group.primaryProduct.id).label }}
                  </span>
                </div>
              </div>

              <div class="border-t border-[#4A5D23]/10 bg-[#F4F1E1]/20 px-3.5 py-2 flex items-center justify-between gap-2">
                <button
                  @click="toggleProductFlag(group.primaryProduct, 'is_available')"
                  type="button"
                  :class="[
                    'px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer flex items-center gap-1',
                    group.primaryProduct.is_available !== false
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  ]"
                >
                  <Icon :name="group.primaryProduct.is_available !== false ? 'lucide:check-circle-2' : 'lucide:pause-circle'" class="w-3 h-3" />
                  <span>{{ group.primaryProduct.is_available !== false ? 'Disponible' : 'No disp.' }}</span>
                </button>
                <button
                  @click="toggleProductFlag(group.primaryProduct, 'is_visible')"
                  type="button"
                  :class="[
                    'px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer flex items-center gap-1',
                    group.primaryProduct.is_visible !== false
                      ? 'bg-white text-[#4A5D23] border-[#4A5D23]/20'
                      : 'bg-gray-100 text-gray-600 border-gray-300'
                  ]"
                >
                  <Icon :name="group.primaryProduct.is_visible !== false ? 'lucide:eye' : 'lucide:eye-off'" class="w-3 h-3" />
                  <span>{{ group.primaryProduct.is_visible !== false ? 'Público' : 'Oculto' }}</span>
                </button>
              </div>
              <div class="border-t border-[#4A5D23]/10 bg-[#F4F1E1]/30 grid grid-cols-3 divide-x divide-[#4A5D23]/10">
                <button
                  @click="emit('view-recipe', group.primaryProduct)"
                  type="button"
                  class="h-10 flex items-center justify-center gap-1.5 text-xs font-bold text-[#4A5D23] hover:bg-[#F4F1E1] active:bg-[#4A5D23]/15 transition-colors cursor-pointer"
                >
                  <Icon name="lucide:calculator" class="w-4 h-4" />
                  <span>Escandallo</span>
                </button>
                <button
                  @click="handleEditProduct(group.primaryProduct)"
                  type="button"
                  class="h-10 flex items-center justify-center gap-1.5 text-xs font-bold text-[#2A321B] hover:bg-[#F4F1E1] active:bg-[#4A5D23]/15 transition-colors cursor-pointer"
                >
                  <Icon name="lucide:pencil" class="w-3.5 h-3.5 text-[#4A5D23]" />
                  <span>Editar</span>
                </button>
                <button
                  @click="handleDeleteProduct(group.primaryProduct.id, group.primaryProduct.name)"
                  type="button"
                  class="h-10 flex items-center justify-center gap-1.5 text-xs font-bold text-status-danger hover:bg-red-50 active:bg-red-100 transition-colors cursor-pointer"
                >
                  <Icon name="lucide:trash-2" class="w-3.5 h-3.5" />
                  <span>Eliminar</span>
                </button>
              </div>
            </div>

            <!-- Grupo de Variantes (Acordeón Móvil) -->
            <div
              v-else
              class="bg-white rounded-2xl border border-[#4A5D23]/15 shadow-soft-sm overflow-hidden"
            >
              <button
                @click="toggleGroup(group.key)"
                type="button"
                class="w-full text-left p-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F1E1]/25 transition-colors cursor-pointer"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-12 h-12 rounded-xl bg-[#F4F1E1] border border-[#4A5D23]/10 overflow-hidden shrink-0 flex items-center justify-center">
                    <img 
                      v-if="group.primaryProduct.image_url" 
                      :src="group.primaryProduct.image_url" 
                      :alt="group.displayName" 
                      class="w-full h-full object-cover" 
                    />
                    <Icon v-else :name="getProductIcon(group.displayName)" class="w-6 h-6 text-[#4A5D23]/60" />
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <h4 class="font-bold text-sm text-[#2A321B] truncate leading-snug">{{ group.displayName }}</h4>
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#4A5D23]/10 text-[#4A5D23] border border-[#4A5D23]/15 shrink-0">
                        {{ group.variants.length }} pres.
                      </span>
                    </div>
                    <p class="text-[11px] text-[#4A5D23]/70 mt-0.5 truncate">
                      {{ getCategoryLabel(group.categoryId) }} · {{ group.variants.map(v => v.label).join(" · ") }}
                    </p>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <div class="text-right">
                    <span class="block font-black text-xs text-[#2A321B] font-inter">{{ formatGroupPriceRange(group) }}</span>
                    <span
                      :title="getGroupCapacityBadge(group).title"
                      :class="[
                        'inline-block mt-0.5 px-2 py-0.2 rounded-full text-[10px] font-bold border',
                        getGroupCapacityBadge(group).badgeClass
                      ]"
                    >
                      {{ getGroupCapacityBadge(group).label }}
                    </span>
                  </div>
                  <Icon
                    name="lucide:chevron-down"
                    :class="['w-4 h-4 text-[#4A5D23] transition-transform duration-200', isGroupExpanded(group.key) ? 'rotate-180' : '']"
                  />
                </div>
              </button>

              <!-- Variantes desplegadas en móvil -->
              <div v-if="isGroupExpanded(group.key)" class="border-t border-[#4A5D23]/10 bg-[#F4F1E1]/20 divide-y divide-[#4A5D23]/10">
                <div v-for="variant in group.variants" :key="variant.product.id" class="p-3 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white text-[#2A321B] border border-[#4A5D23]/20 shrink-0">
                        {{ variant.label }}
                      </span>
                      <span class="text-[11px] font-mono text-[#4A5D23]/60">#{{ variant.product.id }}</span>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                      <span class="font-bold text-xs text-[#2A321B]">S/ {{ Number(variant.product.price).toFixed(2) }}</span>
                      <span
                        :title="getProductCapacityBadge(variant.product.id).title"
                        :class="[
                          'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                          getProductCapacityBadge(variant.product.id).badgeClass
                        ]"
                      >
                        {{ getProductCapacityBadge(variant.product.id).label }}
                      </span>
                    </div>
                  </div>

                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5">
                      <button
                        @click="toggleProductFlag(variant.product, 'is_available')"
                        type="button"
                        :class="[
                          'px-2 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer flex items-center gap-1',
                          variant.product.is_available !== false
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        ]"
                      >
                        <Icon :name="variant.product.is_available !== false ? 'lucide:check-circle-2' : 'lucide:pause-circle'" class="w-3 h-3" />
                        <span>{{ variant.product.is_available !== false ? 'Disponible' : 'No disp.' }}</span>
                      </button>
                      <button
                        @click="toggleProductFlag(variant.product, 'is_visible')"
                        type="button"
                        :class="[
                          'px-2 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer flex items-center gap-1',
                          variant.product.is_visible !== false
                            ? 'bg-white text-[#4A5D23] border-[#4A5D23]/20'
                            : 'bg-gray-100 text-gray-600 border-gray-300'
                        ]"
                      >
                        <Icon :name="variant.product.is_visible !== false ? 'lucide:eye' : 'lucide:eye-off'" class="w-3 h-3" />
                        <span>{{ variant.product.is_visible !== false ? 'Público' : 'Oculto' }}</span>
                      </button>
                    </div>

                    <div class="flex items-center gap-1">
                      <button
                        @click="emit('view-recipe', variant.product)"
                        type="button"
                        class="w-7 h-7 rounded-lg bg-white text-[#4A5D23] border border-[#4A5D23]/15 flex items-center justify-center cursor-pointer"
                        aria-label="Escandallo"
                      >
                        <Icon name="lucide:calculator" class="w-3.5 h-3.5" />
                      </button>
                      <button
                        @click="handleEditProduct(variant.product)"
                        type="button"
                        class="w-7 h-7 rounded-lg bg-white text-[#4A5D23] border border-[#4A5D23]/15 flex items-center justify-center cursor-pointer"
                        aria-label="Editar"
                      >
                        <Icon name="lucide:pencil" class="w-3 h-3" />
                      </button>
                      <button
                        @click="handleDeleteProduct(variant.product.id, variant.product.name)"
                        type="button"
                        class="w-7 h-7 rounded-lg bg-red-50 text-status-danger border border-red-200 flex items-center justify-center cursor-pointer"
                        aria-label="Eliminar"
                      >
                        <Icon name="lucide:trash-2" class="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </TransitionGroup>

        <!-- Vista Escritorio (>= md): Tabla Completa con Acordeón de Grupos -->
        <div class="hidden md:block bg-white rounded-2xl sm:rounded-[1.75rem] border border-[#4A5D23]/10 shadow-soft-sm overflow-hidden">
          <div class="overflow-x-auto custom-scrollbar">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-[#4A5D23]/10 bg-[#F4F1E1]/40">
                  <th class="py-3.5 px-5 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider">Producto</th>
                  <th class="py-3.5 px-5 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-right">Precio</th>
                  <th class="py-3.5 px-5 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-center">Insumos</th>
                  <th class="py-3.5 px-5 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-center">Estado</th>
                  <th class="py-3.5 px-5 text-[11px] font-bold text-[#4A5D23] uppercase tracking-wider text-right">Acciones</th>
                </tr>
              </thead>
              <TransitionGroup
                name="product-row"
                tag="tbody"
                class="divide-y divide-[#4A5D23]/5 relative"
              >
                <tr
                  v-for="row in visibleTableRows"
                  :key="row.rowKey"
                  @click="row.type === 'group-header' ? toggleGroup(row.group.key) : undefined"
                  :class="[
                    'transition-colors group',
                    row.type === 'group-header'
                      ? 'hover:bg-[#F4F1E1]/30 cursor-pointer bg-white'
                      : row.type === 'group-variant'
                        ? 'bg-[#F4F1E1]/20 hover:bg-[#F4F1E1]/35'
                        : 'hover:bg-[#F4F1E1]/20'
                  ]"
                >
                  <!-- 1. Fila de Grupo (Acordeón colapsable) -->
                  <template v-if="row.type === 'group-header'">
                    <td class="py-3 px-5">
                      <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-xl bg-[#F4F1E1] border border-[#4A5D23]/10 overflow-hidden shrink-0 flex items-center justify-center">
                          <img 
                            v-if="row.group.primaryProduct.image_url" 
                            :src="row.group.primaryProduct.image_url" 
                            :alt="row.group.displayName" 
                            class="w-full h-full object-cover" 
                          />
                          <Icon v-else :name="getProductIcon(row.group.displayName)" class="w-5 h-5 text-[#4A5D23]/60" />
                        </div>
                        <div class="min-w-0">
                          <div class="flex items-center gap-2 flex-wrap">
                            <h4 class="font-bold text-sm text-[#2A321B]">{{ row.group.displayName }}</h4>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#4A5D23]/10 text-[#4A5D23] border border-[#4A5D23]/15">
                              {{ row.group.variants.length }} presentaciones
                            </span>
                          </div>
                          <p class="text-[11px] text-[#4A5D23]/65 mt-0.5">
                            {{ getCategoryLabel(row.group.categoryId) }} · {{ row.group.variants.map(v => v.label).join(" · ") }}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td class="py-3 px-5 text-right">
                      <span class="font-bold text-sm text-[#2A321B] font-inter whitespace-nowrap">
                        {{ formatGroupPriceRange(row.group) }}
                      </span>
                    </td>

                    <td class="py-3 px-5 text-center">
                      <span
                        :title="getGroupCapacityBadge(row.group).title"
                        :class="[
                          'inline-block px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap',
                          getGroupCapacityBadge(row.group).badgeClass
                        ]"
                      >
                        {{ getGroupCapacityBadge(row.group).label }}
                      </span>
                    </td>

                    <td class="py-3 px-4 text-center">
                      <div class="inline-flex items-center gap-1.5">
                        <span
                          :class="[
                            'px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1',
                            getGroupAvailabilitySummary(row.group).allAvailable
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          ]"
                        >
                          {{ getGroupAvailabilitySummary(row.group).text }}
                        </span>
                        <span
                          :class="[
                            'px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1',
                            getGroupVisibilitySummary(row.group).allVisible
                              ? 'bg-white text-[#4A5D23] border-[#4A5D23]/20'
                              : 'bg-gray-100 text-gray-600 border-gray-300'
                          ]"
                        >
                          {{ getGroupVisibilitySummary(row.group).text }}
                        </span>
                      </div>
                    </td>

                    <td class="py-3 px-5 text-right">
                      <button
                        @click.stop="toggleGroup(row.group.key)"
                        type="button"
                        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F1E1]/70 hover:bg-[#4A5D23] text-[#4A5D23] hover:text-white text-xs font-bold transition-all cursor-pointer border border-[#4A5D23]/15"
                        :aria-expanded="isGroupExpanded(row.group.key)"
                      >
                        <span>{{ isGroupExpanded(row.group.key) ? 'Ocultar' : 'Presentaciones' }}</span>
                        <Icon
                          name="lucide:chevron-down"
                          :class="['w-3.5 h-3.5 transition-transform duration-200', isGroupExpanded(row.group.key) ? 'rotate-180' : '']"
                        />
                      </button>
                    </td>
                  </template>

                  <!-- 2. Fila de Variante Hija (desplegada dentro del acordeón) -->
                  <template v-else-if="row.type === 'group-variant'">
                    <td class="py-2.5 pl-12 pr-5 border-l-4 border-[#4A5D23]/30">
                      <div class="flex items-center gap-2.5">
                        <Icon name="lucide:corner-down-right" class="w-3.5 h-3.5 text-[#4A5D23]/45 shrink-0" />
                        <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-white text-[#2A321B] border border-[#4A5D23]/20 shadow-2xs">
                          {{ row.variant.label }}
                        </span>
                        <span
                          v-if="row.variant.product.is_featured"
                          class="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300/80 px-1.5 py-0.5 rounded-md shrink-0"
                        >
                          <Icon name="lucide:star" class="w-3 h-3 fill-amber-500 text-amber-600" />
                          Destacado
                        </span>
                        <span class="text-[11px] text-[#4A5D23]/60 font-mono">ID: #{{ row.variant.product.id }}</span>
                      </div>
                    </td>

                    <td class="py-2.5 px-5 text-right">
                      <span class="font-bold text-sm text-[#2A321B] font-inter">
                        S/ {{ Number(row.variant.product.price).toFixed(2) }}
                      </span>
                    </td>

                    <td class="py-2.5 px-5 text-center">
                      <span
                        :title="getProductCapacityBadge(row.variant.product.id).title"
                        :class="[
                          'inline-block px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap',
                          getProductCapacityBadge(row.variant.product.id).badgeClass
                        ]"
                      >
                        {{ getProductCapacityBadge(row.variant.product.id).label }}
                      </span>
                    </td>

                    <td class="py-2.5 px-4 text-center">
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          @click.stop="toggleProductFlag(row.variant.product, 'is_available')"
                          type="button"
                          :title="row.variant.product.is_available !== false ? 'Pausar temporalmente' : 'Reactivar disponibilidad'"
                          :class="[
                            'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1',
                            row.variant.product.is_available !== false
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                          ]"
                        >
                          <Icon :name="row.variant.product.is_available !== false ? 'lucide:check-circle-2' : 'lucide:pause-circle'" class="w-3 h-3" />
                          <span>{{ row.variant.product.is_available !== false ? 'Disponible' : 'No disp.' }}</span>
                        </button>

                        <button
                          @click.stop="toggleProductFlag(row.variant.product, 'is_visible')"
                          type="button"
                          :title="row.variant.product.is_visible !== false ? 'Ocultar al público' : 'Mostrar al público'"
                          :class="[
                            'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1',
                            row.variant.product.is_visible !== false
                              ? 'bg-white text-[#4A5D23] border-[#4A5D23]/20 hover:bg-[#F4F1E1]'
                              : 'bg-gray-100 text-gray-600 border-gray-300 hover:bg-gray-200'
                          ]"
                        >
                          <Icon :name="row.variant.product.is_visible !== false ? 'lucide:eye' : 'lucide:eye-off'" class="w-3 h-3" />
                          <span>{{ row.variant.product.is_visible !== false ? 'Público' : 'Oculto' }}</span>
                        </button>
                      </div>
                    </td>

                    <td class="py-2.5 px-5 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          @click.stop="emit('view-recipe', row.variant.product)"
                          type="button"
                          class="w-8 h-8 rounded-lg bg-white text-[#4A5D23] border border-[#4A5D23]/15 hover:bg-[#4A5D23] hover:text-white transition-all flex items-center justify-center shadow-2xs cursor-pointer"
                          aria-label="Ver Escandallo / Receta"
                        >
                          <Icon name="lucide:calculator" class="w-4 h-4" />
                        </button>
                        <button
                          @click.stop="handleEditProduct(row.variant.product)"
                          type="button"
                          class="w-8 h-8 rounded-lg bg-white text-[#4A5D23] border border-[#4A5D23]/15 hover:bg-[#4A5D23] hover:text-white transition-all flex items-center justify-center shadow-2xs cursor-pointer"
                          aria-label="Editar"
                        >
                          <Icon name="lucide:pencil" class="w-3.5 h-3.5" />
                        </button>
                        <button
                          @click.stop="handleDeleteProduct(row.variant.product.id, row.variant.product.name)"
                          type="button"
                          class="w-8 h-8 rounded-lg bg-red-50 text-status-danger hover:bg-status-danger hover:text-white transition-all flex items-center justify-center shadow-2xs cursor-pointer"
                          aria-label="Eliminar"
                        >
                          <Icon name="lucide:trash-2" class="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </template>

                  <!-- 3. Producto Individual (sin variantes) -->
                  <template v-else>
                    <td class="py-3 px-5">
                      <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-xl bg-[#F4F1E1] border border-[#4A5D23]/10 overflow-hidden shrink-0 flex items-center justify-center">
                          <img 
                            v-if="row.product.image_url" 
                            :src="row.product.image_url" 
                            :alt="row.product.name" 
                            class="w-full h-full object-cover" 
                          />
                          <Icon v-else :name="getProductIcon(row.product.name)" class="w-5 h-5 text-[#4A5D23]/60" />
                        </div>
                        <div>
                          <div class="flex items-center gap-2">
                            <h4 class="font-bold text-sm text-[#2A321B]">{{ row.product.name }}</h4>
                            <span 
                              v-if="row.product.is_featured" 
                              class="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300/80 px-1.5 py-0.5 rounded-md shrink-0 shadow-2xs"
                            >
                              <Icon name="lucide:star" class="w-3 h-3 fill-amber-500 text-amber-600" />
                              Destacado
                            </span>
                          </div>
                          <p class="text-[11px] text-[#4A5D23]/60">ID: #{{ row.product.id }} · {{ getCategoryLabel(row.categoryId) }}</p>
                        </div>
                      </div>
                    </td>

                    <td class="py-3 px-5 text-right">
                      <span class="font-bold text-sm text-[#2A321B] font-inter">
                        S/ {{ Number(row.product.price).toFixed(2) }}
                      </span>
                    </td>

                    <td class="py-3 px-5 text-center">
                      <span
                        :title="getProductCapacityBadge(row.product.id).title"
                        :class="[
                          'inline-block px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap',
                          getProductCapacityBadge(row.product.id).badgeClass
                        ]"
                      >
                        {{ getProductCapacityBadge(row.product.id).label }}
                      </span>
                    </td>

                    <td class="py-3 px-4 text-center">
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          @click="toggleProductFlag(row.product, 'is_available')"
                          type="button"
                          :title="row.product.is_available !== false ? 'Pausar temporalmente' : 'Reactivar disponibilidad'"
                          :class="[
                            'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1',
                            row.product.is_available !== false
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                          ]"
                        >
                          <Icon :name="row.product.is_available !== false ? 'lucide:check-circle-2' : 'lucide:pause-circle'" class="w-3 h-3" />
                          <span>{{ row.product.is_available !== false ? 'Disponible' : 'No disp.' }}</span>
                        </button>

                        <button
                          @click="toggleProductFlag(row.product, 'is_visible')"
                          type="button"
                          :title="row.product.is_visible !== false ? 'Ocultar al público' : 'Mostrar al público'"
                          :class="[
                            'px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1',
                            row.product.is_visible !== false
                              ? 'bg-white text-[#4A5D23] border-[#4A5D23]/20 hover:bg-[#F4F1E1]'
                              : 'bg-gray-100 text-gray-600 border-gray-300 hover:bg-gray-200'
                          ]"
                        >
                          <Icon :name="row.product.is_visible !== false ? 'lucide:eye' : 'lucide:eye-off'" class="w-3 h-3" />
                          <span>{{ row.product.is_visible !== false ? 'Público' : 'Oculto' }}</span>
                        </button>
                      </div>
                    </td>

                    <td class="py-3 px-5 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          @click="emit('view-recipe', row.product)"
                          type="button"
                          class="w-8 h-8 rounded-lg bg-[#F4F1E1]/60 text-[#4A5D23] hover:bg-[#4A5D23] hover:text-white transition-all flex items-center justify-center shadow-xs cursor-pointer"
                          aria-label="Ver Escandallo / Receta"
                        >
                          <Icon name="lucide:calculator" class="w-4 h-4" />
                        </button>
                        <button
                          @click="handleEditProduct(row.product)"
                          type="button"
                          class="w-8 h-8 rounded-lg bg-[#F4F1E1]/60 text-[#4A5D23] hover:bg-[#4A5D23] hover:text-white transition-all flex items-center justify-center shadow-xs cursor-pointer"
                          aria-label="Editar"
                        >
                          <Icon name="lucide:pencil" class="w-3.5 h-3.5" />
                        </button>
                        <button
                          @click="handleDeleteProduct(row.product.id, row.product.name)"
                          type="button"
                          class="w-8 h-8 rounded-lg bg-red-50 text-status-danger hover:bg-status-danger hover:text-white transition-all flex items-center justify-center shadow-xs cursor-pointer"
                          aria-label="Eliminar"
                        >
                          <Icon name="lucide:trash-2" class="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </template>
                </tr>
              </TransitionGroup>
            </table>
          </div>

          <!-- Pagination Footer de Tabla Desktop (después del 7mo elemento) -->
          <div v-if="totalPages > 1" class="flex items-center justify-between p-4 border-t border-[#4A5D23]/10 bg-[#F4F1E1]/20">
            <span class="text-xs text-[#4A5D23]/70 font-medium">
              Página {{ currentPage }} de {{ totalPages }}
            </span>
            <div class="flex items-center gap-2">
              <button
                @click="prevPage"
                :disabled="currentPage <= 1"
                type="button"
                class="px-3 py-1.5 rounded-lg border border-[#4A5D23]/20 text-xs font-bold text-[#2A321B] hover:bg-white transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Página anterior"
              >
                Anterior
              </button>
              <button
                @click="nextPage"
                :disabled="currentPage >= totalPages"
                type="button"
                class="px-3 py-1.5 rounded-lg border border-[#4A5D23]/20 text-xs font-bold text-[#2A321B] hover:bg-white transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Página siguiente"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>

        <!-- Paginación Mobile (< md) (después del 7mo elemento) -->
        <div 
          v-if="totalPages > 1" 
          class="flex md:hidden items-center justify-between p-3.5 rounded-2xl bg-white border border-[#4A5D23]/10 shadow-soft-sm"
        >
          <span class="text-xs text-[#4A5D23]/70 font-medium">
            Página {{ currentPage }} de {{ totalPages }}
          </span>
          <div class="flex items-center gap-1.5">
            <button
              @click="prevPage"
              :disabled="currentPage <= 1"
              type="button"
              class="px-3 py-1.5 rounded-xl border border-[#4A5D23]/20 bg-[#F4F1E1]/30 hover:bg-[#F4F1E1] text-xs font-bold text-[#2A321B] transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shadow-2xs"
              aria-label="Página anterior"
            >
              Anterior
            </button>
            <button
              @click="nextPage"
              :disabled="currentPage >= totalPages"
              type="button"
              class="px-3 py-1.5 rounded-xl border border-[#4A5D23]/20 bg-[#F4F1E1]/30 hover:bg-[#F4F1E1] text-xs font-bold text-[#2A321B] transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shadow-2xs"
              aria-label="Página siguiente"
            >
              Siguiente
            </button>
          </div>
        </div>
      </template>
    </div>

    <!-- Modal de Edición / Creación -->
    <ProductModal
      :show="showModal"
      :product-to-edit="productToEdit"
      @close="showModal = false"
      @saved="handleProductSaved"
    />
  </div>
</template>

<style scoped>
/* ==========================================================================
   Animación de Filtrado y Transiciones FLIP para Productos (Desktop & Mobile)
   ========================================================================== */

/* 1. Transición para filas de tabla (Desktop) */
.product-row-move {
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.product-row-enter-active {
  transition: opacity 0.25s ease-out, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.product-row-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

.product-row-leave-active {
  position: absolute;
  width: 100%;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.05s ease;
}

/* 2. Transición FLIP para Mobile Cards (Mobile) */
.product-card-move {
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.product-card-enter-active {
  transition: opacity 0.25s ease-out, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.product-card-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

.product-card-leave-active {
  position: absolute;
  width: 100%;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.05s ease;
}

/* Transiciones para el botón de limpiar búsqueda */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Transición para el dropdown de sugerencias */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (prefers-reduced-motion: reduce) {
  .product-row-move,
  .product-row-enter-active,
  .product-row-leave-active,
  .product-card-move,
  .product-card-enter-active,
  .product-card-leave-active,
  .dropdown-enter-active,
  .dropdown-leave-active {
    transition: none !important;
    transform: none !important;
  }
}
</style>
