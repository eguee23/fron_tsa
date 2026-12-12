import { Component, OnInit } from '@angular/core';
import { VehiculoServiceService } from '../services/vehiculo-service.service';
import { descargarCsv, isoLocal } from '../../common/csv';

interface FilaDia {
  id_permiso: number; prefijo: string; indicativo: string; lugar_de_trabajo: string; permiso_vehiculo_id: number;
  kilometro: number | null; observaciones: string | null; registrado: string; user: string | null;
  vehiculo_id: number; vehiculo_placa: string; vehiculo_tipo: string; vehiculo_cilindraje: string; vehiculo_modelo: string;
  lectura_anterior: number | null; recorrido: number | null; anomalia: 'retroceso' | 'salto' | null; hallazgos: string[];
  decima: boolean; kilometro_registrado: number | null;
}

@Component({
  selector: 'app-reportexdia',
  templateUrl: './reportexdia.component.html',
  styleUrls: ['./reportexdia.component.css']
})
export class ReportexdiaComponent implements OnInit {

  fecha = new Date();
  readonly hoy = new Date();
  filas: FilaDia[] = [];
  cargando = false;
  error = '';
  soloHallazgos = false;

  constructor(private vehiculoService: VehiculoServiceService) { }

  ngOnInit(): void {
    this.buscar();
  }

  mover(dias: number) {
    const f = new Date(this.fecha);
    f.setDate(f.getDate() + dias);
    if (f > this.hoy) { return; }
    this.fecha = f;
    this.buscar();
  }

  get esHoy(): boolean { return isoLocal(this.fecha) === isoLocal(this.hoy); }

  buscar() {
    if (!this.fecha) { return; }
    this.cargando = true;
    this.error = '';
    this.vehiculoService.reporte_permiso_vehiculos(isoLocal(this.fecha)).subscribe({
      next: r => { this.filas = r as FilaDia[]; this.cargando = false; },
      error: e => {
        this.cargando = false;
        this.filas = [];
        const m = e?.error?.response;
        this.error = typeof m === 'string' ? m : 'No se pudo cargar el reporte';
      }
    });
  }

  get visibles(): FilaDia[] {
    return this.soloHallazgos ? this.filas.filter(f => f.hallazgos.length || f.anomalia) : this.filas;
  }

  get vehiculosDistintos(): number { return new Set(this.filas.map(f => f.vehiculo_id)).size; }
  get permisosDistintos(): number { return new Set(this.filas.map(f => f.id_permiso)).size; }
  get kmDia(): number { return this.filas.reduce((t, f) => t + (!f.anomalia && f.recorrido && f.recorrido > 0 ? f.recorrido : 0), 0); }
  get conHallazgos(): number { return this.filas.filter(f => f.hallazgos.length).length; }
  get sinOdometro(): number { return this.filas.filter(f => !f.kilometro).length; }

  num(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : Number(v).toLocaleString('es-CO', { maximumFractionDigits: 1 });
  }

  exportar() {
    descargarCsv(`vehiculos_${isoLocal(this.fecha)}`,
      ['Permiso', 'Lugar', 'Conductor', 'Placa', 'Tipo', 'Modelo', 'Odómetro registrado', 'Odómetro', 'Lectura anterior', 'Km', 'Anomalía', 'Hallazgos', 'Observaciones', 'Registrado'],
      this.visibles.map(f => [`${f.prefijo} ${f.indicativo}`, f.lugar_de_trabajo, f.user, f.vehiculo_placa, f.vehiculo_tipo, f.vehiculo_modelo,
        f.kilometro_registrado, f.kilometro, f.lectura_anterior, f.recorrido, f.anomalia || '', f.hallazgos.join(', '), f.observaciones, f.registrado]));
  }
}
