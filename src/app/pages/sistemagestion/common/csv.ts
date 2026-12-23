/**
 * Descarga filas como CSV (separador ";" y BOM UTF-8 para que Excel en español
 * lo abra con tildes y columnas correctas).
 */
export function descargarCsv(nombre: string, encabezados: string[], filas: (string | number | null | undefined)[][]) {
  const celda = (v: any) => {
    const t = v === null || v === undefined ? '' : String(v);
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const contenido = [encabezados, ...filas].map(f => f.map(celda).join(';')).join('\r\n');
  const blob = new Blob(['﻿' + contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre.endsWith('.csv') ? nombre : `${nombre}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fecha local en formato AAAA-MM-DD */
export function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export type PresetRango = 'hoy' | '7d' | '30d' | 'mes' | 'mes_anterior' | 'personalizado';

export const PRESETS_RANGO: { label: string; value: PresetRango }[] = [
  { label: 'Hoy', value: 'hoy' },
  { label: '7 días', value: '7d' },
  { label: '30 días', value: '30d' },
  { label: 'Este mes', value: 'mes' },
  { label: 'Mes anterior', value: 'mes_anterior' },
  { label: 'Otro', value: 'personalizado' }
];

/** Rango [desde, hasta] para un preset, en fechas locales */
export function rangoPreset(p: PresetRango, hoy = new Date()): [Date, Date] {
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  switch (p) {
    case 'hoy': return [h, h];
    case '7d': return [new Date(h.getFullYear(), h.getMonth(), h.getDate() - 6), h];
    case 'mes': return [new Date(h.getFullYear(), h.getMonth(), 1), h];
    case 'mes_anterior': return [new Date(h.getFullYear(), h.getMonth() - 1, 1), new Date(h.getFullYear(), h.getMonth(), 0)];
    default: return [new Date(h.getFullYear(), h.getMonth(), h.getDate() - 29), h];
  }
}
