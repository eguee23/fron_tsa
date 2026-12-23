import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { DiaKm, ReporteKm, VehiculoServiceService } from '../services/vehiculo-service.service';
import { descargarCsv, isoLocal, PresetRango, PRESETS_RANGO, rangoPreset } from '../../common/csv';

const CIAN = '#0b8fa3';
const MORADO = '#7a2b86';
const GRID = '#eef0f3';
const TEXTO = '#6b7280';

@Component({
  selector: 'app-kilometraje',
  templateUrl: './kilometraje.component.html',
  styleUrls: ['./kilometraje.component.css']
})
export class KilometrajeComponent implements OnChanges {

  @Input() vehiculos: { vehiculo_id: number; vehiculo_placa: string; vehiculo_tipo: string; marca_nombre: string }[] = [];
  @Input() vehiculoId: number | null = null;

  readonly presets = PRESETS_RANGO;
  readonly hoy = new Date();
  preset: PresetRango = 'hoy';
  rango: Date[] = rangoPreset('hoy');
  seleccionado: number | null = null;

  datos: ReporteKm | null = null;
  cargando = false;
  error = '';
  vista: 'grafica' | 'tabla' = 'grafica';

  chartDiario: any = null;
  chartAcumulado: any = null;
  opcionesDiario: any;
  opcionesAcumulado: any;

  constructor(private vehiculoService: VehiculoServiceService) {
    this.opcionesDiario = this.opciones('km recorridos');
    this.opcionesAcumulado = this.opciones('km acumulados');
  }

  ngOnChanges(c: SimpleChanges): void {
    if (c['vehiculoId'] && this.vehiculoId && this.vehiculoId !== this.seleccionado) {
      this.seleccionado = this.vehiculoId;
      this.buscar();
    }
  }

  get opcionesVehiculo() {
    return this.vehiculos.map(v => ({
      value: v.vehiculo_id,
      label: `${v.vehiculo_placa} · ${v.marca_nombre || ''} ${v.vehiculo_tipo === 'MOTOCICLETA' ? '(moto)' : '(camioneta)'}`
    }));
  }

  cambiarPreset(p: PresetRango) {
    this.preset = p;
    if (p !== 'personalizado') { this.rango = rangoPreset(p); this.buscar(); }
  }

  rangoElegido() {
    if (this.rango?.[0] && this.rango?.[1]) { this.buscar(); }
  }

  buscar() {
    if (!this.seleccionado || !this.rango?.[0] || !this.rango?.[1]) { return; }
    this.cargando = true;
    this.error = '';
    this.vehiculoService.reporte_kilometraje({
      vehiculo_id: this.seleccionado,
      initial: isoLocal(this.rango[0]),
      finally: isoLocal(this.rango[1])
    }).subscribe({
      next: r => { this.datos = r; this.cargando = false; this.armarGraficas(); },
      error: e => {
        this.cargando = false;
        this.datos = null;
        const m = e?.error?.response;
        this.error = typeof m === 'string' ? m : 'No se pudo generar el reporte';
      }
    });
  }

  /** Todos los días del rango (los días sin uso cuentan como 0 para que el eje sea continuo) */
  private serieContinua(): { fecha: string; km: number; dia: DiaKm | null }[] {
    if (!this.datos) { return []; }
    const porFecha = new Map(this.datos.dias.map(d => [d.fecha, d]));
    const out: { fecha: string; km: number; dia: DiaKm | null }[] = [];
    const [a, m, d] = this.datos.desde.split('-').map(Number);
    const [b, n, e] = this.datos.hasta.split('-').map(Number);
    const fin = new Date(b, n - 1, e);
    for (let f = new Date(a, m - 1, d); f <= fin; f.setDate(f.getDate() + 1)) {
      const k = isoLocal(f);
      const dia = porFecha.get(k) || null;
      out.push({ fecha: k, km: dia && !dia.anomalia && dia.recorrido ? dia.recorrido : 0, dia });
    }
    return out;
  }

  private armarGraficas() {
    const serie = this.serieContinua();
    const etiquetas = serie.map(s => this.etiquetaFecha(s.fecha));
    let acum = 0;
    const acumulado = serie.map(s => (acum += s.km));
    const pocos = serie.length <= 45;

    this.chartDiario = {
      labels: etiquetas,
      datasets: [{
        data: serie.map(s => s.km),
        backgroundColor: CIAN,
        hoverBackgroundColor: '#087a8b',
        borderRadius: { topLeft: 4, topRight: 4 },
        borderSkipped: 'bottom',
        maxBarThickness: 24,
        categoryPercentage: pocos ? .8 : .95,
        barPercentage: .9
      }]
    };
    this.chartAcumulado = {
      labels: etiquetas,
      datasets: [{
        data: acumulado,
        borderColor: MORADO,
        backgroundColor: 'rgba(122, 43, 134, .08)',
        borderWidth: 2,
        fill: true,
        tension: .2,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: MORADO,
        pointHoverBorderColor: '#fff',
        pointHoverBorderWidth: 2
      }]
    };

    // Tooltip con contexto del día (permisos, conductor, anomalía)
    const detalle = (i: number): string[] => {
      const d = serie[i]?.dia;
      if (!d) { return ['Sin uso']; }
      const l: string[] = [];
      if (d.anomalia) { l.push(`⚠ Lectura ${d.anomalia === 'retroceso' ? 'menor a la anterior' : 'fuera de rango'}: ${this.num(d.lectura)} km (no suma)`); }
      else { l.push(`Odómetro: ${this.num(d.lectura)} km${d.decima ? ' (registrado con la décima)' : ''}`); }
      if (d.conductores.length) { l.push(`Conductor: ${d.conductores.join(', ')}`); }
      if (d.permisos.length) { l.push(`Permisos: ${d.permisos.join(', ')}`); }
      if (d.hallazgos.length) { l.push(`Hallazgos: ${d.hallazgos.length}`); }
      return l;
    };
    this.opcionesDiario.plugins.tooltip.callbacks.afterBody = (items: any[]) => detalle(items[0].dataIndex);
    this.opcionesDiario = { ...this.opcionesDiario };
  }

  private opciones(unidad: string): any {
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
          callbacks: { label: (c: any) => `${this.num(c.parsed.y)} ${unidad}` }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: TEXTO, maxRotation: 0, autoSkip: true, maxTicksLimit: 10 } },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: GRID, drawBorder: false, lineWidth: 1 },
          ticks: { color: TEXTO, maxTicksLimit: 5, callback: (v: number) => this.num(v) }
        }
      }
    };
  }

  // ------------------------------------------------------------ helpers de vista

  get anomalos(): DiaKm[] { return this.datos ? this.datos.dias.filter(d => d.anomalia) : []; }
  get conDecima(): number { return this.datos ? this.datos.dias.filter(d => d.decima).length : 0; }
  get conHallazgos(): number { return this.datos ? this.datos.dias.filter(d => d.hallazgos.length).length : 0; }

  etiquetaFecha(iso: string): string {
    const [, m, d] = iso.split('-');
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return `${Number(d)} ${meses[Number(m) - 1]}`;
  }

  num(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : Number(v).toLocaleString('es-CO', { maximumFractionDigits: 1 });
  }

  exportar() {
    if (!this.datos) { return; }
    const d = this.datos;
    descargarCsv(`kilometraje_${d.vehiculo.placa}_${d.desde}_${d.hasta}`,
      ['Fecha', 'Odómetro', 'Km del día', 'Anomalía', 'Permisos', 'Lugares', 'Conductores', 'Hallazgos'],
      d.dias.map(x => [x.fecha, x.lectura, x.recorrido, x.anomalia || (x.decima ? 'decima' : ''), x.permisos.join(', '), x.lugares.join(' | '),
        x.conductores.join(', '), x.hallazgos.join(', ')]));
  }
}
