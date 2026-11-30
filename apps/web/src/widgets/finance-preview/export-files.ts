import 'client-only'

export type ExportFormat = 'csv' | 'xlsx' | 'pdf'
export type ExportCell = string | number

export type ExportDocument = {
  title: string
  scope: string
  totals: string
  headers: string[]
  rows: ExportCell[][]
}

function csvCell(value: ExportCell): string {
  if (typeof value === 'number') return String(value)
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

function csv({ headers, rows }: ExportDocument): Blob {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(';'))
  return new Blob([String.fromCharCode(0xfeff), lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
}

async function xlsx({ title, scope, totals, headers, rows }: ExportDocument): Promise<Blob> {
  const { default: excel } = await import('exceljs')
  const workbook = new excel.Workbook()
  const sheet = workbook.addWorksheet(title.slice(0, 31))
  sheet.addRow(headers).font = { bold: true }
  sheet.addRows(rows)
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  sheet.getColumn(4).numFmt = '0.00'
  for (const column of sheet.columns) column.width = 21
  const summary = workbook.addWorksheet('AMSpace')
  summary.addRows([[title], [scope], [totals]])
  summary.getColumn(1).width = 95
  return new Blob([new Uint8Array(await workbook.xlsx.writeBuffer())], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

async function pdf({ title, scope, totals, headers, rows }: ExportDocument): Promise<Blob> {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ])
  pdfMake.addVirtualFileSystem(fonts)
  return pdfMake
    .createPdf({
      pageSize: 'A4',
      pageOrientation: 'landscape',
      defaultStyle: { fontSize: 8 },
      content: [
        { text: title, fontSize: 18, bold: true, margin: [0, 0, 0, 8] },
        { text: scope, margin: [0, 0, 0, 4] },
        { text: totals, bold: true, margin: [0, 0, 0, 12] },
        {
          layout: 'lightHorizontalLines',
          table: {
            headerRows: 1,
            widths: [49, 29, 42, 48, '*', '*', '*', '*', '*', '*'],
            body: [
              headers.map((text) => ({ text, bold: true })),
              ...rows.map((row) => row.map((value) => ({ text: String(value) }))),
            ],
          },
        },
      ],
    })
    .getBlob()
}

export const fileGenerators: Record<
  ExportFormat,
  (document: ExportDocument) => Blob | Promise<Blob>
> = {
  csv,
  xlsx,
  pdf,
}

export function saveExport(blob: Blob, format: ExportFormat): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'amspace-finance.' + format
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
