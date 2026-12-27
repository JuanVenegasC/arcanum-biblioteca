/** Lectura y escritura de Excel. Se carga aparte porque pesa y se usa poco. */
import readExcelFile from 'read-excel-file/universal-single-thread';
import writeExcelFile from 'write-excel-file/universal-single-thread';
import type { Table, Tables } from './transfer.ts';

const WIDTH: Record<string, number> = { 'Título': 38, 'Autoría': 26, 'Géneros': 22, 'Sinopsis': 40, 'Editorial': 22, ISBN: 18, 'Colecciones': 22, 'Qué escribir': 70, 'Columna': 24, 'Librería': 24, 'Enlace': 40, 'Portada': 30 };
export const writeExcel = (tables: Tables): Promise<Blob> => writeExcelFile(Object.entries(tables).map(([sheet, rows]) => ({
  sheet, stickyRowsCount: 1, columns: rows[0].map(h => ({ width: WIDTH[String(h)] ?? 16 })),
  data: rows.map((row, i) => row.map(v => v === null || v === undefined || v === '' ? null : typeof v === 'number' ? { type: Number, value: v } : { type: String, value: String(v).slice(0, 32_000), ...(i ? {} : { fontWeight: 'bold' as const }) })),
}))).toBlob();
export const readExcel = async (file: ArrayBuffer): Promise<Tables> => Object.fromEntries((await readExcelFile(file)).map(({ sheet, data }) => [sheet, data as Table]));
