import { serverSupabaseClient } from '#supabase/server'
import ExcelJS from 'exceljs'
import type { Database } from '~/types/database.types'
import { BatchRecipeService } from '../../services/batch-recipe.service'

interface RawMaterialInfo {
  name: string
  unit: string
  purchase_price: number
  purchase_quantity: number
}

interface RecipeItemExportRow {
  quantity_used: number
  raw_materials: RawMaterialInfo | RawMaterialInfo[] | null
}

interface ExportIngredientLine {
  name: string
  qty: number
  unit: string
  costUnit: number
}

export default defineEventHandler(async (event) => {
  // Validacion de privilegios de administrador (Fase 1 - PR-1b)
  await requireAdmin(event)

  const query = getQuery(event)
  const productId = Number(query.productId)
  const packaging = Number(query.packaging || 0)
  const utilities = Number(query.utilities || 0)
  const labor = Number(query.labor || 0)

  if (!productId || isNaN(productId)) {
    throw createError({ statusCode: 400, statusMessage: 'Falta el ID del producto o es inválido.' })
  }

  const supabase = await serverSupabaseClient<Database>(event)

  // Fetch product info
  const { data: product } = await supabase
    .from('products')
    .select('name, price')
    .eq('id', productId)
    .single()

  if (!product) {
    throw createError({ statusCode: 404, statusMessage: 'Producto no encontrado.' })
  }

  // Fetch recipe items (insumos directos tradicionales o extras)
  const { data: items } = await supabase
    .from('recipe_items')
    .select(`
      quantity_used,
      raw_materials (
        name,
        unit,
        purchase_price,
        purchase_quantity
      )
    `)
    .eq('product_id', productId)

  // Fetch composición de tandas maestras y empaques directos
  const composition = await BatchRecipeService.getProductBatchComposition(
    event,
    productId,
    `export-${productId}-${Date.now()}`
  )

  const exportLines: ExportIngredientLine[] = []

  // 1. Insumos prorrateados de Tandas Maestras
  for (const ing of composition.prorated_ingredients || []) {
    exportLines.push({
      name: `${ing.material_name} (Tanda)`,
      qty: Number(ing.quantity_used || 0),
      unit: ing.unit || '',
      costUnit: Number(ing.cost_per_unit || 0)
    })
  }

  // 2. Empaques directos de la composición
  for (const pkg of composition.packaging_items || []) {
    exportLines.push({
      name: `${pkg.material_name} (Empaque)`,
      qty: Number(pkg.quantity_used || 0),
      unit: pkg.unit || '',
      costUnit: Number(pkg.unit_cost || 0)
    })
  }

  // 3. Insumos directos tradicionales o extras
  const hasBatch = (composition.mappings?.length || 0) > 0
  if (items && items.length > 0) {
    for (const item of items as unknown as RecipeItemExportRow[]) {
      const mat = Array.isArray(item.raw_materials) ? item.raw_materials[0] : item.raw_materials
      const costPerUnit = (mat && mat.purchase_quantity > 0)
        ? Number(mat.purchase_price) / Number(mat.purchase_quantity)
        : 0
      const baseName = mat?.name || 'Insumo desconocido'

      exportLines.push({
        name: hasBatch ? `${baseName} (Extra)` : baseName,
        qty: Number(item.quantity_used || 0),
        unit: mat?.unit || '',
        costUnit: costPerUnit
      })
    }
  }

  // CIF prorrateado embebido en tandas (si las tandas maestras tienen mano de obra/servicios propios)
  const proratedMaterialsCost = (composition.prorated_ingredients || []).reduce(
    (sum, ing) => sum + Number(ing.total_cost || 0),
    0
  )
  const embeddedBatchCif = Math.max(
    0,
    Number((Number(composition.dough_total_cost || 0) - proratedMaterialsCost).toFixed(2))
  )

  // Evitar doble conteo de empaques cuando ya están detallados en packaging_items
  const manualPackagingCost = (composition.packaging_items?.length || 0) > 0 ? 0 : packaging

  // Crear el libro de Excel
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Dulce Fe ERP'
  workbook.created = new Date()

  const worksheet = workbook.addWorksheet('Escandallo', {
    views: [{ showGridLines: false }] // Clean white background outside table
  })

  // Estilos base
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFD4D4D4' } },
    left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
    bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } },
    right: { style: 'thin', color: { argb: 'FFD4D4D4' } }
  }

  // Configurar anchos de columna
  worksheet.columns = [
    { header: 'Insumo', key: 'name', width: 40 },
    { header: 'Cantidad Usada', key: 'qty', width: 18 },
    { header: 'Unidad', key: 'unit', width: 12 },
    { header: 'Costo Unitario', key: 'costUnit', width: 20 },
    { header: 'Costo Parcial', key: 'costTotal', width: 22 }
  ]

  // Estilo de encabezados Principales
  const headerRow = worksheet.getRow(1)
  headerRow.height = 25
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4A5D23' } } // Verde Dulce Fe
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.border = thinBorder
  })

  // Variables para rastrear las filas
  let currentRow = 2
  const firstIngredientRow = currentRow
  let ingredientsTotalResult = 0

  // Llenar ingredientes
  if (exportLines.length > 0) {
    exportLines.forEach((line, index) => {
      const lineTotal = Number((line.qty * line.costUnit).toFixed(4))
      ingredientsTotalResult += lineTotal

      const row = worksheet.addRow({
        name: line.name,
        qty: line.qty,
        unit: line.unit,
        costUnit: line.costUnit
      })

      // Aplicar fórmula al Costo Parcial (Cantidad * Costo Unitario)
      row.getCell('costTotal').value = { formula: `B${currentRow}*D${currentRow}`, result: lineTotal }

      // Formato y estilos de celda
      row.eachCell((cell, colNumber) => {
        cell.border = thinBorder
        cell.alignment = { vertical: 'middle' }
        if (colNumber > 1) cell.alignment.horizontal = 'center'
        if (colNumber === 4 || colNumber === 5) cell.alignment.horizontal = 'right'

        // Cebra sutil
        if (index % 2 !== 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } }
        }
      })

      row.getCell('qty').numFmt = '#,##0.00'
      row.getCell('costUnit').numFmt = '"S/" #,##0.0000'
      row.getCell('costTotal').numFmt = '"S/" #,##0.00'

      currentRow++
    })
  } else {
    const row = worksheet.addRow({ name: 'Sin ingredientes', qty: 0, unit: '-', costUnit: 0 })
    worksheet.getCell(`E${currentRow}`).value = 0
    row.eachCell((cell) => { cell.border = thinBorder })
    currentRow++
  }

  const lastIngredientRow = currentRow - 1

  // Fila de Subtotal inmediatamente debajo de los insumos y empaques
  const subtotalRowIndex = currentRow
  const subtotalRow = worksheet.addRow({ name: 'Subtotal Insumos y Empaques' })
  worksheet.mergeCells(`A${subtotalRowIndex}:D${subtotalRowIndex}`)
  subtotalRow.getCell(1).font = { bold: true, color: { argb: 'FF2A321B' }, size: 10 }
  subtotalRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }
  subtotalRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F1E1' } }
  subtotalRow.getCell(1).border = thinBorder

  const subtotalCostCell = subtotalRow.getCell('costTotal')
  subtotalCostCell.value = {
    formula: `SUM(E${firstIngredientRow}:E${lastIngredientRow})`,
    result: Number(ingredientsTotalResult.toFixed(2))
  }
  subtotalCostCell.numFmt = '"S/" #,##0.00'
  subtotalCostCell.font = { bold: true, color: { argb: 'FF2A321B' }, size: 11 }
  subtotalCostCell.alignment = { vertical: 'middle', horizontal: 'right' }
  subtotalCostCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F1E1' } }
  subtotalCostCell.border = thinBorder
  subtotalRow.height = 22
  currentRow++

  // Espacio en blanco
  currentRow++

  // --- COSTOS FIJOS ---
  // Título Sección
  const cifHeaderRow = worksheet.getRow(currentRow)
  worksheet.mergeCells(`A${currentRow}:E${currentRow}`)
  const cifCell = cifHeaderRow.getCell(1)
  cifCell.value = 'COSTOS INDIRECTOS (CIF)'
  cifCell.font = { bold: true, color: { argb: 'FF4A5D23' }, size: 10 }
  cifCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F1E1' } }
  cifCell.alignment = { vertical: 'middle', horizontal: 'center' }
  cifCell.border = thinBorder
  cifHeaderRow.height = 20
  currentRow++

  // Helper para filas de costos fijos
  const addFixedCostRow = (name: string, val: number) => {
    const row = worksheet.addRow({ name })
    row.getCell('costTotal').value = val
    row.getCell('costTotal').numFmt = '"S/" #,##0.00'

    // Merge de A hasta D
    worksheet.mergeCells(`A${currentRow}:D${currentRow}`)

    row.getCell(1).alignment = { vertical: 'middle', indent: 1 }
    row.getCell('costTotal').alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(1).border = thinBorder
    row.getCell('costTotal').border = thinBorder

    currentRow++
    return currentRow - 1
  }

  const fixedCostRows: number[] = []
  if (embeddedBatchCif > 0) {
    fixedCostRows.push(addFixedCostRow('CIF Prorrateado de Tandas Maestras', embeddedBatchCif))
  }
  fixedCostRows.push(addFixedCostRow('Empaques y Bases (adicional)', manualPackagingCost))
  fixedCostRows.push(addFixedCostRow('Servicios (Luz, Agua, Gas)', utilities))
  fixedCostRows.push(addFixedCostRow('Mano de Obra', labor))

  // Espacio en blanco
  currentRow++

  // --- RESUMEN FINANCIERO ---
  const finHeaderRow = worksheet.getRow(currentRow)
  worksheet.mergeCells(`A${currentRow}:E${currentRow}`)
  const finCell = finHeaderRow.getCell(1)
  finCell.value = 'RESUMEN FINANCIERO: ' + product.name.toUpperCase()
  finCell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
  finCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2A321B' } }
  finCell.alignment = { vertical: 'middle', horizontal: 'center' }
  finCell.border = thinBorder
  finHeaderRow.height = 25
  currentRow++

  // Helper para totales
  const addTotalRow = (name: string, formulaStr: string, colorHex: string, defaultResult: number) => {
    const row = worksheet.addRow({ name })
    worksheet.mergeCells(`A${currentRow}:D${currentRow}`)

    row.getCell(1).font = { bold: true, size: 11 }
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }
    row.getCell(1).border = thinBorder

    const costCell = row.getCell('costTotal')
    if (formulaStr.startsWith('=')) {
      costCell.value = { formula: formulaStr.substring(1), result: defaultResult }
    } else {
      costCell.value = defaultResult
    }

    costCell.numFmt = '"S/" #,##0.00'
    costCell.font = { bold: true, color: { argb: colorHex }, size: 12 }
    costCell.alignment = { vertical: 'middle', horizontal: 'right' }
    costCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } }
    costCell.border = thinBorder

    row.height = 22
    currentRow++
    return currentRow - 1
  }

  const totalCostResult = Number(
    (ingredientsTotalResult + embeddedBatchCif + manualPackagingCost + utilities + labor).toFixed(2)
  )
  const salePriceResult = Number(product.price || 0)
  const grossMarginResult = Number((salePriceResult - totalCostResult).toFixed(2))

  const fixedSumExpr = fixedCostRows.map((r) => `E${r}`).join(' + ')
  const totalRowIndex = addTotalRow(
    'Costo Total de Producción',
    `=E${subtotalRowIndex} + ${fixedSumExpr}`,
    'FF991B1B',
    totalCostResult
  )
  const priceRowIndex = addTotalRow('Precio de Venta en Vitrina', 'value', 'FF2A321B', salePriceResult)
  addTotalRow('Margen Bruto (Ganancia)', `=E${priceRowIndex} - E${totalRowIndex}`, 'FF4A5D23', grossMarginResult)

  // Generar Buffer
  const buffer = await workbook.xlsx.writeBuffer()

  // Limpiar nombre para el archivo
  const safeName = product.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()

  // Set Headers para descarga de Excel
  setResponseHeader(event, 'Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  setResponseHeader(event, 'Content-Disposition', `attachment; filename="escandallo_${safeName}.xlsx"`)

  return buffer
})
