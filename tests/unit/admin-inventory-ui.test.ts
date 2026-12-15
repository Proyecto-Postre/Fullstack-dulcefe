import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import fs from 'node:fs'
import path from 'node:path'
import { calculateUnitCost, getMaterialIcon, useAdminMaterials } from '../../app/composables/admin/useAdminMaterials'
import type { RawMaterialRow } from '../../app/types/inventory'

describe('Fase 4 (PR-4c): Dominio Inventario y Materias Primas - Cálculo de Costos, Iconografía y Filtrado', () => {
  describe('calculateUnitCost', () => {
    it('retorna 0 si el precio o la cantidad son nulos, indefinidos o menores o iguales a cero', () => {
      expect(calculateUnitCost(null, 1000)).toBe(0)
      expect(calculateUnitCost(undefined, 1000)).toBe(0)
      expect(calculateUnitCost(20, null)).toBe(0)
      expect(calculateUnitCost(20, undefined)).toBe(0)
      expect(calculateUnitCost(0, 1000)).toBe(0)
      expect(calculateUnitCost(20, 0)).toBe(0)
      expect(calculateUnitCost(20, -50)).toBe(0)
    })

    it('calcula el costo unitario con precisión decimal', () => {
      // S/ 15.50 por un saco de 5000g -> S/ 0.0031 / g
      expect(calculateUnitCost(15.5, 5000)).toBeCloseTo(0.0031, 4)
      // S/ 38.00 por 12 unidades de huevos -> S/ 3.1666...
      expect(calculateUnitCost(38.0, 12)).toBeCloseTo(3.1667, 4)
      // S/ 8.20 por 1 Litro (1000 ml) -> S/ 0.0082 / ml
      expect(calculateUnitCost(8.2, 1000)).toBeCloseTo(0.0082, 4)
    })
  })

  describe('getMaterialIcon', () => {
    it('retorna icono por defecto lucide:box si el nombre es nulo o vacío', () => {
      expect(getMaterialIcon(null)).toBe('lucide:box')
      expect(getMaterialIcon(undefined)).toBe('lucide:box')
      expect(getMaterialIcon('')).toBe('lucide:box')
    })

    it('asigna iconos culinarios temáticos de repostería y panadería según el insumo', () => {
      // Harinas y polvos
      expect(getMaterialIcon('Harina sin preparar blanca')).toBe('lucide:wheat')
      expect(getMaterialIcon('Polvo de hornear')).toBe('lucide:wheat')
      expect(getMaterialIcon('Maizena')).toBe('lucide:wheat')

      // Lácteos y cremas
      expect(getMaterialIcon('Leche condensada Nestlé')).toBe('lucide:milk')
      expect(getMaterialIcon('Queso crema Philadelphia')).toBe('lucide:ice-cream-2')
      expect(getMaterialIcon('Mantequilla con sal')).toBe('lucide:sandwich')

      // Huevos
      expect(getMaterialIcon('Huevo de corral')).toBe('lucide:egg')
      expect(getMaterialIcon('Yemas pasteurizadas')).toBe('lucide:egg')

      // Azúcares y dulces
      expect(getMaterialIcon('Azúcar rubia')).toBe('lucide:candy')
      expect(getMaterialIcon('Manjar blanco de olla')).toBe('lucide:donut')
      expect(getMaterialIcon('Mermelada de saúco')).toBe('lucide:amphora')

      // Chocolates y galletas
      expect(getMaterialIcon('Chocolate cobertura bitter 70%')).toBe('lucide:cookie')
      expect(getMaterialIcon('Galleta Oreo triturada')).toBe('lucide:croissant')

      // Frutas y frutos secos
      expect(getMaterialIcon('Fresa fresca seleccionada')).toBe('lucide:cherry')
      expect(getMaterialIcon('Limón sutil')).toBe('lucide:citrus')
      expect(getMaterialIcon('Pecanas enteras peladas')).toBe('lucide:nut')

      // Carnes / Salados
      expect(getMaterialIcon('Carne molida especial')).toBe('lucide:beef')
      expect(getMaterialIcon('Pechuga de pollo')).toBe('lucide:drumstick')

      // Genérico / Insumo no mapeado
      expect(getMaterialIcon('Envase descartable biodegradable')).toBe('lucide:box')
    })
  })

  describe('useAdminMaterials Composable', () => {
    const mockMaterials: RawMaterialRow[] = Array.from({ length: 25 }, (_, i) => ({
      id: i + 1,
      name: i % 2 === 0 ? `Insumo Harina ${i + 1}` : `Insumo Azúcar ${i + 1}`,
      purchase_price: 10 + i,
      purchase_quantity: 1000,
      stock: 500,
      unit: i % 2 === 0 ? 'kg' : 'g',
      created_at: '2026-09-01T00:00:00Z'
    }))

    it('inicializa con la lista completa sin filtro y página 1', () => {
      const materialsList = ref<RawMaterialRow[]>(mockMaterials)
      const { paginatedMaterials, totalPages, currentPage } = useAdminMaterials(materialsList)

      expect(currentPage.value).toBe(1)
      expect(totalPages.value).toBe(4) // 25 items con 7 por página = 4 páginas (7, 7, 7, 4)
      expect(paginatedMaterials.value.length).toBe(7)
    })

    it('filtra correctamente por nombre de insumo y actualiza sugerencias', () => {
      const materialsList = ref<RawMaterialRow[]>(mockMaterials)
      const { searchQuery, filteredMaterials, searchSuggestions } = useAdminMaterials(materialsList)

      searchQuery.value = 'Azúcar'
      expect(filteredMaterials.value.length).toBe(12) // 12 impares en 25
      expect(searchSuggestions.value.length).toBe(5) // Máximo 5 sugerencias

      searchQuery.value = 'NoExisteInsumo'
      expect(filteredMaterials.value.length).toBe(0)
      expect(searchSuggestions.value.length).toBe(0)
    })

    it('permite paginar hacia adelante y hacia atrás con límites estrictos', () => {
      const materialsList = ref<RawMaterialRow[]>(mockMaterials)
      const { currentPage, nextPage, prevPage, totalPages } = useAdminMaterials(materialsList)

      expect(currentPage.value).toBe(1)
      prevPage()
      expect(currentPage.value).toBe(1) // No puede bajar de 1

      nextPage()
      expect(currentPage.value).toBe(2)

      nextPage()
      expect(currentPage.value).toBe(3)

      nextPage()
      expect(currentPage.value).toBe(4)

      nextPage()
      expect(currentPage.value).toBe(totalPages.value) // No puede superar totalPages (4)

      prevPage()
      expect(currentPage.value).toBe(3)
    })

    it('selecciona y limpia sugerencias de búsqueda', () => {
      const materialsList = ref<RawMaterialRow[]>(mockMaterials)
      const { searchQuery, isSearchFocused, selectSuggestion, clearSearch } = useAdminMaterials(materialsList)

      isSearchFocused.value = true
      selectSuggestion(mockMaterials[0]!)
      expect(searchQuery.value).toBe(mockMaterials[0]!.name)
      expect(isSearchFocused.value).toBe(false)

      clearSearch()
      expect(searchQuery.value).toBe('')
      expect(isSearchFocused.value).toBe(false)
    })
  })

  describe('AdminMaterialsTab UI Transitions & Search Animation', () => {
    const componentPath = path.resolve(__dirname, '../../app/components/admin/AdminMaterialsTab.vue')

    it('AdminMaterialsTab.vue debe existir y definir TransitionGroup tag="tbody" con nombre "material-row"', () => {
      expect(fs.existsSync(componentPath)).toBe(true)
      const content = fs.readFileSync(componentPath, 'utf-8')
      expect(content).toContain('<TransitionGroup')
      expect(content).toContain('name="material-row"')
      expect(content).toContain('tag="tbody"')
    })

    it('AdminMaterialsTab.vue debe definir las clases FLIP .material-row-move, .material-row-enter-active y .material-row-leave-active', () => {
      const content = fs.readFileSync(componentPath, 'utf-8')
      expect(content).toContain('.material-row-move')
      expect(content).toContain('will-change: transform;')
      expect(content).toContain('.material-row-enter-active')
      expect(content).toContain('.material-row-leave-active')
      expect(content).toContain('position: absolute;')
      expect(content).toContain('prefers-reduced-motion')
    })

    it('la barra de búsqueda debe contar con botón de limpieza animado y feedback de resultados', () => {
      const content = fs.readFileSync(componentPath, 'utf-8')
      expect(content).toContain('<Transition name="fade">')
      expect(content).toContain('<Transition name="dropdown">')
      expect(content).toContain('filteredMaterials.length')
    })
  })

  describe('Separación de Empaques vs Ingredientes & Smart Placement', () => {
    it('reconoce iconos para empaques y presentación comercial', () => {
      expect(getMaterialIcon('Caja Torta 25x25cm')).toBe('lucide:package')
      expect(getMaterialIcon('Bolsa Kraft Mediana')).toBe('lucide:shopping-bag')
      expect(getMaterialIcon('Etiqueta adhesiva logo')).toBe('lucide:tag')
      expect(getMaterialIcon('Cinta satinada dorada')).toBe('lucide:gift')
    })

    it('filtra correctamente según la subpestaña seleccionada (ingredient vs packaging)', () => {
      const mixedList: RawMaterialRow[] = [
        { id: 1, name: 'Harina', unit: 'kg', purchase_price: 4, purchase_quantity: 1, stock: 10, type: 'ingredient', created_at: '' },
        { id: 2, name: 'Azúcar', unit: 'kg', purchase_price: 3, purchase_quantity: 1, stock: 5, type: 'ingredient', created_at: '' },
        { id: 3, name: 'Caja 20x20', unit: 'und', purchase_price: 20, purchase_quantity: 10, stock: 50, type: 'packaging', created_at: '' },
        { id: 4, name: 'Bolsa Kraft', unit: 'und', purchase_price: 15, purchase_quantity: 25, stock: 100, type: 'packaging', created_at: '' }
      ]

      const materialsRef = ref<RawMaterialRow[]>(mixedList)
      const selectedType = ref<'all' | 'ingredient' | 'packaging'>('ingredient')
      const { filteredMaterials } = useAdminMaterials(materialsRef, 10, selectedType)

      expect(filteredMaterials.value.length).toBe(2)
      expect(filteredMaterials.value.every(m => m.type === 'ingredient')).toBe(true)

      selectedType.value = 'packaging'
      expect(filteredMaterials.value.length).toBe(2)
      expect(filteredMaterials.value.every(m => m.type === 'packaging')).toBe(true)
    })

    it('CustomSelect.vue contiene soporte para Smart Placement y placement auto/top/bottom', () => {
      const selectPath = path.resolve(__dirname, '../../app/components/ui/CustomSelect.vue')
      expect(fs.existsSync(selectPath)).toBe(true)
      const content = fs.readFileSync(selectPath, 'utf-8')
      expect(content).toContain('containerRef')
      expect(content).toContain('openUpward')
      expect(content).toContain('placement')
      expect(content).toContain('<Teleport to="body">')
      expect(content).toContain('origin-bottom')
    })
  })
})

