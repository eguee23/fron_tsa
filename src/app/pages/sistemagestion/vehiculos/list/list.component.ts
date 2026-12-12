import { Component, OnInit } from '@angular/core';
import { MessageService } from 'primeng/api';
import Swal from 'sweetalert2';
import { VehiculoServiceService } from '../services/vehiculo-service.service';
import { descargarCsv } from '../../common/csv';

type EstadoDoc = 'vigente' | 'por_vencer' | 'vencido' | 'sin_registro';
interface Documento { estado: EstadoDoc; vence: string | null; dias: number | null; }
export interface VehiculoFlota {
  vehiculo_id: number; vehiculo_placa: string; vehiculo_tipo: string; vehiculo_color: string;
  vehiculo_modelo: string; vehiculo_cilindraje: string; vehiculo_nombre_tarjeta: string;
  marca_nombre: string; user: string; id_usuario: number;
  documentos: { SOAT: Documento; TECNOMECANICA: Documento };
  ultimo_uso: string | null; ultimo_km: number | null; usos_30d: number;
}

@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.css'],
  providers: [MessageService]
})
export class ListComponent implements OnInit {

  vehiculos: VehiculoFlota[] = [];
  cargando = true;
  tab = 0;

  filtro = '';
  filtroTipo: 'TODOS' | 'MOTOCICLETA' | 'CAMIONETA' = 'TODOS';
  soloAlertas = false;
  readonly opcionesTipo = [
    { label: 'Todos', value: 'TODOS' },
    { label: 'Motos', value: 'MOTOCICLETA' },
    { label: 'Camionetas', value: 'CAMIONETA' }
  ];

  /** Vehículo a abrir en la pestaña de kilometraje */
  vehiculoKm: number | null = null;

  constructor(private vehiculoService: VehiculoServiceService, private messages: MessageService) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar() {
    this.cargando = true;
    this.vehiculoService.vehiculoList(0).subscribe({
      next: (r: any) => { this.vehiculos = r.response; this.cargando = false; },
      error: () => { this.cargando = false; this.messages.add({ severity: 'error', summary: 'No se pudo cargar la flota' }); }
    });
  }

  // ------------------------------------------------------------ KPIs

  get total(): number { return this.vehiculos.length; }
  contarTipo(t: string): number { return this.vehiculos.filter(v => v.vehiculo_tipo === t).length; }
  contarDoc(estado: EstadoDoc): number {
    return this.vehiculos.reduce((n, v) => n + (v.documentos.SOAT.estado === estado ? 1 : 0) + (v.documentos.TECNOMECANICA.estado === estado ? 1 : 0), 0);
  }
  get sinDocumentos(): number {
    return this.vehiculos.filter(v => v.documentos.SOAT.estado === 'sin_registro' || v.documentos.TECNOMECANICA.estado === 'sin_registro').length;
  }
  get sinUso30(): number { return this.vehiculos.filter(v => !v.usos_30d).length; }

  tieneAlerta(v: VehiculoFlota): boolean {
    return [v.documentos.SOAT.estado, v.documentos.TECNOMECANICA.estado].some(e => e === 'vencido' || e === 'por_vencer');
  }

  // ------------------------------------------------------------ tabla

  get filtrados(): VehiculoFlota[] {
    const f = this.normalizar(this.filtro);
    return this.vehiculos.filter(v =>
      (this.filtroTipo === 'TODOS' || v.vehiculo_tipo === this.filtroTipo) &&
      (!this.soloAlertas || this.tieneAlerta(v)) &&
      (!f || this.normalizar([v.vehiculo_placa, v.marca_nombre, v.user, v.vehiculo_color, v.vehiculo_modelo].join(' ')).includes(f)));
  }

  textoDoc(d: Documento): string {
    switch (d.estado) {
      case 'vencido': return `Vencido hace ${Math.abs(d.dias || 0)} d`;
      case 'por_vencer': return d.dias === 0 ? 'Vence hoy' : `Vence en ${d.dias} d`;
      case 'vigente': return 'Vigente';
      default: return 'Sin registro';
    }
  }
  claseDoc(d: Documento): string {
    return { vencido: 'error', por_vencer: 'aviso', vigente: 'ok', sin_registro: 'neutro' }[d.estado];
  }
  iconoDoc(d: Documento): string {
    return { vencido: 'pi-times-circle', por_vencer: 'pi-exclamation-triangle', vigente: 'pi-check-circle', sin_registro: 'pi-minus-circle' }[d.estado];
  }

  diasDesde(fecha: string | null): number | null {
    if (!fecha) { return null; }
    const d = new Date(fecha.replace(' ', 'T'));
    return Math.floor((Date.now() - d.getTime()) / 86400000);
  }

  verKilometraje(v: VehiculoFlota) {
    this.vehiculoKm = v.vehiculo_id;
    this.tab = 2;
  }

  eliminar(v: VehiculoFlota) {
    Swal.fire({
      icon: 'warning',
      title: `¿Eliminar ${v.vehiculo_placa}?`,
      text: 'Solo se pueden eliminar vehículos que nunca se usaron en un permiso.',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626'
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.vehiculoService.delete(v.vehiculo_id).subscribe({
        next: () => { this.messages.add({ severity: 'success', summary: 'Vehículo eliminado' }); this.cargar(); },
        error: e => {
          const m = e?.error?.response;
          this.messages.add({ severity: 'error', summary: 'No se pudo eliminar', detail: typeof m === 'string' ? m : '', life: 7000 });
        }
      });
    });
  }

  exportar() {
    descargarCsv('flota-vehiculos', ['Placa', 'Tipo', 'Marca', 'Modelo', 'Cilindraje', 'Color', 'Responsable', 'SOAT', 'SOAT vence', 'Tecnomecánica', 'Tecno vence', 'Último uso', 'Odómetro', 'Usos 30 días'],
      this.filtrados.map(v => [v.vehiculo_placa, v.vehiculo_tipo, v.marca_nombre, v.vehiculo_modelo, v.vehiculo_cilindraje, v.vehiculo_color, v.user,
        this.textoDoc(v.documentos.SOAT), v.documentos.SOAT.vence, this.textoDoc(v.documentos.TECNOMECANICA), v.documentos.TECNOMECANICA.vence,
        v.ultimo_uso, v.ultimo_km, v.usos_30d]));
  }

  private normalizar(t: string): string {
    return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '');
  }
}
