import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { FilaFlota, ResumenFlota, VehiculoServiceService } from '../services/vehiculo-service.service';
import { descargarCsv, isoLocal, PresetRango, PRESETS_RANGO, rangoPreset } from '../../common/csv';

@Component({
  selector: 'app-uso-flota',
  templateUrl: './uso-flota.component.html',
  styleUrls: ['./uso-flota.component.css']
})
export class UsoFlotaComponent implements OnInit {

  @Output() verVehiculo = new EventEmitter<number>();

  readonly presets = PRESETS_RANGO;
  preset: PresetRango = 'hoy';
  rango: Date[] = rangoPreset('hoy');
  readonly hoy = new Date();

  datos: ResumenFlota | null = null;
  cargando = false;
  error = '';
  verSinUso = false;

  constructor(private vehiculoService: VehiculoServiceService) { }

  ngOnInit(): void {
    this.buscar();
  }

  cambiarPreset(p: PresetRango) {
    this.preset = p;
    if (p !== 'personalizado') {
      this.rango = rangoPreset(p);
      this.buscar();
    }
  }

  rangoElegido() {
    if (this.rango?.[0] && this.rango?.[1]) { this.buscar(); }
  }

  buscar() {
    if (!this.rango?.[0] || !this.rango?.[1]) { return; }
    this.cargando = true;
    this.error = '';
    this.vehiculoService.resumen_flota(isoLocal(this.rango[0]), isoLocal(this.rango[1])).subscribe({
      next: r => { this.datos = r; this.cargando = false; },
      error: e => {
        this.cargando = false;
        const m = e?.error?.response;
        this.error = typeof m === 'string' ? m : 'No se pudo generar el reporte';
      }
    });
  }

  get filas(): FilaFlota[] {
    if (!this.datos) { return []; }
    return this.verSinUso ? this.datos.vehiculos : this.datos.vehiculos.filter(v => v.usos > 0);
  }

  get sinUso(): number {
    return this.datos ? this.datos.vehiculos.filter(v => v.usos === 0).length : 0;
  }

  get maxKm(): number {
    return Math.max(1, ...this.filas.map(f => f.km));
  }

  /** Ancho de la barra en %, mínimo visible si hay km */
  ancho(km: number): number {
    return km > 0 ? Math.max(2, (km / this.maxKm) * 100) : 0;
  }

  exportar() {
    if (!this.datos) { return; }
    descargarCsv(`uso-flota_${this.datos.desde}_${this.datos.hasta}`,
      ['Placa', 'Tipo', 'Marca', 'Km recorridos', 'Días de uso', 'Usos', 'Conductores', 'Hallazgos (Malo)', 'Lecturas anómalas', 'Último odómetro'],
      this.filas.map(f => [f.placa, f.tipo, f.marca, f.km, f.dias_uso, f.usos, f.conductores.join(', '), f.hallazgos, f.anomalias, f.lectura_final]));
  }
}
