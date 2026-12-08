import "server-only";
import ExcelJS from "exceljs";
import { MARCA } from "@/config/marca";

// Hojas de Excel con la identidad sobria del informe: encabezado en tinta, filete, sin colores de relleno.
export async function libro(hoja: string, columnas: { titulo: string; ancho: number }[], filas: (string | number | null)[][], nota?: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = `Make One · ${MARCA.empresa}`;
  wb.created = new Date();
  const ws = wb.addWorksheet(hoja, { views: [{ state: "frozen", ySplit: nota ? 2 : 1 }] });
  if (nota) {
    ws.addRow([nota]);
    ws.getRow(1).font = { italic: true, color: { argb: "FF595B5B" }, size: 10 };
  }
  const encabezado = ws.addRow(columnas.map((c) => c.titulo));
  encabezado.font = { bold: true, color: { argb: "FF16191A" } };
  encabezado.eachCell((c) => (c.border = { bottom: { style: "thin", color: { argb: "FF1F6F6A" } } }));
  columnas.forEach((c, i) => (ws.getColumn(i + 1).width = c.ancho));
  for (const f of filas) ws.addRow(f).alignment = { vertical: "top", wrapText: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function respuestaExcel(buffer: Buffer, nombre: string) {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}

export type Hoja = { hoja: string; columnas: { titulo: string; ancho: number }[]; filas: (string | number | null)[][]; nota?: string };

// Varias hojas en un mismo libro (descarga «todo» antes de eliminar la cuenta).
export async function libroVarias(hojas: Hoja[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = `Make One · ${MARCA.empresa}`;
  wb.created = new Date();
  for (const h of hojas) {
    const ws = wb.addWorksheet(h.hoja.slice(0, 31), { views: [{ state: "frozen", ySplit: h.nota ? 2 : 1 }] });
    if (h.nota) {
      ws.addRow([h.nota]);
      ws.getRow(1).font = { italic: true, color: { argb: "FF595B5B" }, size: 10 };
    }
    const encabezado = ws.addRow(h.columnas.map((c) => c.titulo));
    encabezado.font = { bold: true, color: { argb: "FF16191A" } };
    encabezado.eachCell((c) => (c.border = { bottom: { style: "thin", color: { argb: "FF1F6F6A" } } }));
    h.columnas.forEach((c, i) => (ws.getColumn(i + 1).width = c.ancho));
    for (const f of h.filas) ws.addRow(f).alignment = { vertical: "top", wrapText: true };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
