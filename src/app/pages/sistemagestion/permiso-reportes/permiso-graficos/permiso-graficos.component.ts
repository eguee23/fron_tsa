import { Component, OnInit } from '@angular/core';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';
import { descargarCsv, isoLocal, PresetRango, PRESETS_RANGO, rangoPreset } from '../../common/csv';

const CIAN = '#0b8fa3';
const GRID = '#eef0f3';
const TEXTO = '#6b7280';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

type Preset = PresetRango | '90d' | 'anio';
type FiltroLista = 'todos' | 'pendientes' | 'hallazgos' | 'anulados';

export interface FilaPermiso {
  id_permiso: number; numero: string; fecha: string; hora: string; fecha_cierre: string | null; lugar: string;
  estado: number; creador: string | null; trabajadores: number; trabajadores_firmados: number;
  jefes: number; jefes_firmados: number; peligros: number; hallazgos: number; aptitud_si: number; completo: boolean;
  integrantes: { user: string | null; firmado: boolean }[];
}

export interface Indicadores {
  desde: string; hasta: string; dias: number;
  totales: { permisos: number; abiertos: number; cerrados: number; anulados: number; trabajadores: number;
             participaciones: number; promedio_trabajadores: number; creadores: number; anterior: number; completos: number };
  por_dia: { fecha: string; permisos: number; trabajadores: number }[];
  lugares: { lugar: string; permisos: number }[];
  peligros: { catalogo: number; promedio_por_permiso: number; lista: { nombre: string; clasificacion: string | null; permisos: number }[] };
  firmas: { trabajadores: { firmadas: number; pendientes: number };
            jefes: { cargo: string; nombre: string; firmadas: number; pendientes: number }[] };
  aptitud: { evaluaciones: number; con_si: number; pendientes: number; sin_responder: number; respuestas: { pregunta: string; si: number }[] };
  inspeccion: { revisados: number; malos: { tipo: string; nombre: string; malos: number }[] };
  personas: { creadores: { user: string; permisos: number }[]; trabajadores: { user: string; permisos: number; sin_firma: number }[] };
  permisos: FilaPermiso[];
  permisos_truncado: boolean;
}

@Component({
  selector: 'app-permiso-graficos',
  templateUrl: './permiso-graficos.component.html',
  styleUrls: ['./permiso-graficos.component.css'],
})
export class PermisoGraficosComponent implements OnInit {

  readonly presets: { label: string; value: Preset }[] = [
    ...PRESETS_RANGO.filter(p => p.value !== 'personalizado'),
    { label: '90 días', value: '90d' },
    { label: '12 meses', value: 'anio' },
    { label: 'Otro', value: 'personalizado' }
  ];
  readonly filtrosLista: { label: string; value: FiltroLista }[] = [
    { label: 'Todos', value: 'todos' },
    { label: 'Firmas pendientes', value: 'pendientes' },
    { label: 'Con hallazgos', value: 'hallazgos' },
    { label: 'Anulados', value: 'anulados' }
  ];
  readonly hoy = new Date();

  preset: Preset = 'hoy';
  rango: Date[] = rangoPreset('hoy');
  datos: Indicadores | null = null;
  cargando = false;
  error = '';

  chart: any = null;
  opciones: any;
  agrupadoSemana = false;

  verTodosPeligros = false;
  filtroLista: FiltroLista = 'todos';
  buscarTexto = '';

  constructor(private sg: SistemaGestionService) {
    this.opciones = this.opcionesChart();
  }

  ngOnInit(): void {
    this.buscar();
  }

  // ------------------------------------------------------------ filtros

  cambiarPreset(p: Preset) {
    this.preset = p;
    if (p === 'personalizado') { return; }
    if (p === '90d' || p === 'anio') {
      const h = new Date(this.hoy.getFullYear(), this.hoy.getMonth(), this.hoy.getDate());
      const d = p === '90d' ? new Date(h.getFullYear(), h.getMonth(), h.getDate() - 89)
                            : new Date(h.getFullYear() - 1, h.getMonth(), h.getDate() + 1);
      this.rango = [d, h];
    } else {
      this.rango = rangoPreset(p);
    }
    this.buscar();
  }

  rangoElegido() {
    if (this.rango?.[0] && this.rango?.[1]) { this.buscar(); }
  }

  buscar() {
    if (!this.rango?.[0] || !this.rango?.[1]) { return; }
    this.cargando = true;
    this.error = '';
    this.sg.indicadoresPermisos(isoLocal(this.rango[0]), isoLocal(this.rango[1])).subscribe({
      next: (r: Indicadores) => { this.datos = r; this.cargando = false; this.armarGrafica(); },
      error: e => {
        this.cargando = false;
        this.datos = null;
        const m = e?.error?.response;
        this.error = typeof m === 'string' ? m : 'No se pudo generar el reporte';
      }
    });
  }

  // ------------------------------------------------------------ KPIs

  get variacion(): { texto: string; clase: string } | null {
    const t = this.datos?.totales;
    if (!t || !t.anterior) { return null; }
    const v = Math.round(((t.permisos - t.anterior) / t.anterior) * 100);
    if (v === 0) { return { texto: 'Igual que el periodo anterior', clase: '' }; }
    return { texto: `${v > 0 ? '▲' : '▼'} ${Math.abs(v)}% vs. periodo anterior (${this.num(t.anterior)})`, clase: v > 0 ? 'sube' : 'baja' };
  }

  get pctCompletos(): number {
    const t = this.datos?.totales;
    return t && t.permisos ? Math.round((t.completos / t.permisos) * 100) : 0;
  }

  get firmasJefesPendientes(): number {
    return (this.datos?.firmas.jefes || []).reduce((s, j) => s + j.pendientes, 0);
  }

  get elementosMalos(): number {
    return (this.datos?.inspeccion.malos || []).reduce((s, m) => s + m.malos, 0);
  }

  pct(a: number, total: number): number {
    return total ? Math.round((a / total) * 100) : 0;
  }

  // ------------------------------------------------------------ bloques

  get maxLugar(): number {
    return Math.max(1, ...(this.datos?.lugares || []).map(l => l.permisos));
  }

  get peligrosVisibles() {
    const l = this.datos?.peligros.lista || [];
    return this.verTodosPeligros ? l : l.slice(0, 8);
  }

  /** Si casi todos los peligros se marcan en casi todos los permisos, la matriz pierde valor */
  get peligrosEnBloque(): boolean {
    const p = this.datos?.peligros;
    return !!p && p.catalogo > 5 && p.promedio_por_permiso / p.catalogo >= 0.7;
  }

  // ------------------------------------------------------------ listado

  get permisosFiltrados(): FilaPermiso[] {
    const q = this.buscarTexto.trim().toLowerCase();
    return (this.datos?.permisos || []).filter(p => {
      if (this.filtroLista === 'pendientes' && (p.completo || p.estado === 0)) { return false; }
      if (this.filtroLista === 'hallazgos' && !p.hallazgos) { return false; }
      if (this.filtroLista === 'anulados' && p.estado !== 0) { return false; }
      return !q || p.numero.toLowerCase().includes(q) || (p.creador || '').toLowerCase().includes(q) || (p.lugar || '').toLowerCase().includes(q);
    });
  }

  conteoFiltro(f: FiltroLista): number {
    const l = this.datos?.permisos || [];
    switch (f) {
      case 'pendientes': return l.filter(p => !p.completo && p.estado !== 0).length;
      case 'hallazgos': return l.filter(p => p.hallazgos > 0).length;
      case 'anulados': return l.filter(p => p.estado === 0).length;
      default: return l.length;
    }
  }

  estadoPermiso(p: FilaPermiso): { clase: string; icono: string; texto: string } {
    if (p.estado === 0) { return { clase: 'neutro', icono: 'pi-ban', texto: 'Anulado' }; }
    if (p.estado === 1) { return { clase: 'aviso', icono: 'pi-clock', texto: 'Abierto' }; }
    if (!p.completo) { return { clase: 'error', icono: 'pi-exclamation-circle', texto: 'Firmas pendientes' }; }
    return { clase: 'ok', icono: 'pi-check-circle', texto: 'Completo' };
  }

  porId(_: number, p: FilaPermiso) { return p.id_permiso; }

  exportar() {
    if (!this.datos) { return; }
    const estado = (p: FilaPermiso) => this.estadoPermiso(p).texto;
    descargarCsv(`permisos_${this.datos.desde}_${this.datos.hasta}`,
      ['Permiso', 'Fecha', 'Hora', 'Lugar', 'Creador', 'Trabajadores', 'Trabajadores firmados', 'Firmas de jefes', 'Jefes firmados',
       'Peligros', 'Elementos en mal estado', 'Respuestas "Sí" aptitud', 'Estado'],
      this.permisosFiltrados.map(p => [p.numero, p.fecha, p.hora, p.lugar, p.creador, p.trabajadores, p.trabajadores_firmados,
        p.jefes, p.jefes_firmados, p.peligros, p.hallazgos, p.aptitud_si, estado(p)]));
  }

  // ------------------------------------------------------------ gráfica

  private armarGrafica() {
    if (!this.datos) { return; }
    const porFecha = new Map(this.datos.por_dia.map(d => [d.fecha, d]));
    const serie: { etiqueta: string; permisos: number; trabajadores: number; detalle: string }[] = [];
    const [a, m, d] = this.datos.desde.split('-').map(Number);
    const [b, n, e] = this.datos.hasta.split('-').map(Number);
    const fin = new Date(b, n - 1, e);
    this.agrupadoSemana = this.datos.dias > 92;

    for (let f = new Date(a, m - 1, d); f <= fin; f.setDate(f.getDate() + 1)) {
      const x = porFecha.get(isoLocal(f));
      if (this.agrupadoSemana && serie.length && f.getDay() !== 1) {
        const ult = serie[serie.length - 1];
        ult.permisos += x?.permisos || 0;
        ult.trabajadores += x?.trabajadores || 0;
        continue;
      }
      serie.push({
        etiqueta: `${f.getDate()} ${MESES[f.getMonth()]}`,
        permisos: x?.permisos || 0,
        trabajadores: x?.trabajadores || 0,
        detalle: this.agrupadoSemana ? `Semana del ${f.getDate()} ${MESES[f.getMonth()]} ${f.getFullYear()}`
                                     : f.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
      });
    }

    this.chart = {
      labels: serie.map(s => s.etiqueta),
      datasets: [{
        data: serie.map(s => s.permisos),
        backgroundColor: CIAN,
        hoverBackgroundColor: '#087a8b',
        borderRadius: { topLeft: 4, topRight: 4 },
        borderSkipped: 'bottom',
        maxBarThickness: 24,
        categoryPercentage: serie.length <= 45 ? .8 : .95,
        barPercentage: .9
      }]
    };
    this.opciones.plugins.tooltip.callbacks.title = (items: any[]) => serie[items[0].dataIndex]?.detalle;
    this.opciones.plugins.tooltip.callbacks.afterLabel = (c: any) => `${this.num(serie[c.dataIndex]?.trabajadores)} trabajadores`;
    this.opciones = { ...this.opciones };
  }

  private opcionesChart(): any {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1f2430',
          padding: 10,
          displayColors: false,
          callbacks: { label: (c: any) => `${this.num(c.parsed.y)} permisos` }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: TEXTO, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
        y: {
          beginAtZero: true,
          grid: { color: GRID, drawBorder: false },
          ticks: { color: TEXTO, maxTicksLimit: 5, precision: 0 }
        }
      }
    };
  }

  num(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : Number(v).toLocaleString('es-CO', { maximumFractionDigits: 1 });
  }
}
