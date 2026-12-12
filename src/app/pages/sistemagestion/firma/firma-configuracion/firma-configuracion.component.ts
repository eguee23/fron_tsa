import { Component, OnInit } from '@angular/core';
import { MessageService } from 'primeng/api';
import Swal from 'sweetalert2';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';

interface Firma {
  id: number; cargo: string; activo: boolean; id_user: number; user: string; email: string; role: string;
  usuario_activo: boolean; tiene_llave: boolean; firmadas: number; pendientes: number;
  pendiente_desde: string | null; ultima_firma: string | null;
}
interface Cargo { cargo: string; nombre: string; ayuda: string; activas: Firma[]; historial: Firma[]; huerfanas: number; }
interface Candidato { id: number; user: string; email: string; role: string; }

@Component({
  selector: 'app-firma-configuracion',
  templateUrl: './firma-configuracion.component.html',
  styleUrls: ['./firma-configuracion.component.css'],
  providers: [MessageService]
})
export class FirmaConfiguracionComponent implements OnInit {

  cargos: Cargo[] = [];
  candidatos: Candidato[] = [];
  cargando = true;
  sinPermiso = false;
  historialAbierto = new Set<string>();

  // diálogo asignar
  dialogo = false;
  cargoDialogo: Cargo | null = null;
  idUser: number | null = null;
  reasignar = true;
  guardando = false;

  constructor(private sg: SistemaGestionService, private messages: MessageService) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar() {
    this.sg.firmasPanel().subscribe({
      next: r => { this.cargos = r.cargos; this.candidatos = r.candidatos; this.cargando = false; },
      error: e => {
        this.cargando = false;
        this.sinPermiso = e?.error?.response === 'No autorizado';
        if (!this.sinPermiso) { this.error('No se pudo cargar la configuración', e); }
      }
    });
  }

  // ------------------------------------------------------------ resumen

  get sinFirmante(): Cargo[] { return this.cargos.filter(c => !c.activas.length); }
  get totalHuerfanas(): number { return this.cargos.reduce((t, c) => t + c.huerfanas, 0); }
  get sinLlave(): Firma[] { return this.cargos.flatMap(c => c.activas.filter(f => !f.tiene_llave)); }

  iniciales(nombre: string): string {
    return (nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  // ------------------------------------------------------------ asignar / cambiar

  abrirAsignar(c: Cargo) {
    this.cargoDialogo = c;
    this.idUser = null;
    this.reasignar = true;
    this.dialogo = true;
  }

  get opcionesCandidatos() {
    const actuales = new Set(this.cargoDialogo?.activas.map(f => f.id_user) || []);
    return this.candidatos
      .filter(u => !actuales.has(u.id))
      .map(u => ({ value: u.id, label: u.user, email: u.email, role: u.role }));
  }

  get pendientesActuales(): number {
    return this.cargoDialogo ? this.cargoDialogo.activas.reduce((t, f) => t + f.pendientes, 0) : 0;
  }

  get nombreElegido(): string {
    return this.candidatos.find(u => u.id === this.idUser)?.user || '';
  }

  asignar() {
    const c = this.cargoDialogo;
    if (!c || !this.idUser) { return; }
    this.guardando = true;
    this.sg.firmasAsignar({ cargo: c.cargo, id_user: this.idUser, reasignar: this.reasignar }).subscribe({
      next: r => {
        this.guardando = false;
        this.dialogo = false;
        const det = r.reasignadas ? `${r.reasignadas} firma(s) pendiente(s) pasaron al nuevo firmante.` : '';
        this.ok(`${c.nombre}: firmante actualizado`, det);
        this.cargar();
      },
      error: e => { this.guardando = false; this.error('No se pudo asignar', e); }
    });
  }

  // ------------------------------------------------------------ acciones sobre una firma

  desactivar(c: Cargo, f: Firma) {
    Swal.fire({
      icon: 'warning',
      title: `¿Quitar a ${f.user} de "${c.nombre}"?`,
      html: `Los permisos nuevos <b>no pedirán</b> la firma de ${c.nombre} hasta que asigne otro firmante.` +
        (f.pendientes ? `<br><br>Sus <b>${f.pendientes}</b> firma(s) pendiente(s) quedarán sin quien las firme.` : ''),
      showCancelButton: true,
      confirmButtonText: 'Quitar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626'
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.sg.firmasEstado(f.id, false).subscribe({
        next: () => { this.ok('Firmante desactivado'); this.cargar(); },
        error: e => this.error('No se pudo desactivar', e)
      });
    });
  }

  reactivar(c: Cargo, f: Firma) {
    const actual = c.activas[0];
    Swal.fire({
      icon: 'question',
      title: `¿Volver a activar a ${f.user}?`,
      html: actual ? `Reemplazará a <b>${actual.user}</b> como firmante de ${c.nombre}.` : `Quedará como firmante de ${c.nombre}.`,
      showCancelButton: true,
      confirmButtonText: 'Activar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.sg.firmasEstado(f.id, true).subscribe({
        next: () => { this.ok('Firmante activado'); this.cargar(); },
        error: e => this.error('No se pudo activar', e)
      });
    });
  }

  reasignarPendientes(c: Cargo, f: Firma) {
    const destino = c.activas[0];
    if (!destino) { return; }
    Swal.fire({
      icon: 'question',
      title: `¿Pasar ${f.pendientes} firma(s) pendiente(s)?`,
      html: `De <b>${f.user}</b> a <b>${destino.user}</b> (${c.nombre}).` +
        (f.pendiente_desde ? `<br><small>Las más antiguas son del ${new Date(f.pendiente_desde.replace(' ', 'T')).toLocaleDateString('es-CO')}.</small>` : ''),
      showCancelButton: true,
      confirmButtonText: 'Reasignar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.sg.firmasReasignar(f.id).subscribe({
        next: x => { this.ok('Pendientes reasignadas', `${x.reasignadas} pasaron a ${destino.user}.`); this.cargar(); },
        error: e => this.error('No se pudo reasignar', e)
      });
    });
  }

  generarLlave(f: Firma) {
    this.sg.firmasGenerarLlave(f.id).subscribe({
      next: () => { this.ok('Llave de firma generada', `${f.user} ya puede firmar permisos.`); this.cargar(); },
      error: e => this.error('No se pudo generar la llave', e)
    });
  }

  alternarHistorial(c: Cargo) {
    this.historialAbierto.has(c.cargo) ? this.historialAbierto.delete(c.cargo) : this.historialAbierto.add(c.cargo);
  }

  porCargo = (_: number, c: Cargo) => c.cargo;
  porFirma = (_: number, f: Firma) => f.id;

  // ------------------------------------------------------------ helpers

  private ok(summary: string, detail = '') { this.messages.add({ severity: 'success', summary, detail, life: 5000 }); }

  private error(summary: string, err?: any) {
    const r = err?.error?.response;
    this.messages.add({ severity: 'error', summary, detail: typeof r === 'string' ? r : 'Intente de nuevo', life: 7000 });
  }
}
