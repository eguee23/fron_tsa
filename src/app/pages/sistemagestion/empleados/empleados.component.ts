import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { forkJoin, Subscription } from 'rxjs';
import { AuthService } from 'src/app/auth/auth.service';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';

interface Integrante {
  id_permisos_empleado: string;
  id_user: string;
  user: string;
  email: string;
  firma: string;
}

@Component({
  selector: 'app-empleados',
  templateUrl: './empleados.component.html',
  styleUrls: ['./empleados.component.css'],
  providers: [MessageService, ConfirmationService]
})
export class EmpleadosComponent implements OnInit, OnDestroy {

  idPermiso = 0;
  permiso: any = null;
  integrantes: Integrante[] = [];

  cargando = true;
  errorCarga = false;

  // búsqueda / agregar
  sugerencias: any[] = [];
  seleccion: any = null;
  agregando = false;
  eliminando: string | null = null;

  private subs = new Subscription();
  private busqueda?: Subscription;

  constructor(
    private authService: AuthService,
    private activateRoute: ActivatedRoute,
    private router: Router,
    private sistemaGestionService: SistemaGestionService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) { }

  ngOnInit(): void {
    this.subs.add(this.activateRoute.data.subscribe(({ permiso }) => {
      this.idPermiso = Number(permiso) || 0;
      this.cargar();
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.busqueda?.unsubscribe();
  }

  // ------------------------------------------------------------ permisos de edición

  get esCreador(): boolean {
    return !!this.permiso && this.permiso.id_usuario == this.authService.usuario.id;
  }

  /** Igual que el backend: creador o perfil no técnico, con el permiso abierto */
  get puedeEditar(): boolean {
    return !!this.permiso
      && this.permiso.estado == 1
      && (this.esCreador || this.authService.usuario.role !== 'TECNICO_ST');
  }

  esCreadorDelPermiso(i: Integrante): boolean {
    return !!this.permiso && i.id_user == this.permiso.id_usuario;
  }

  get firmados(): number {
    return this.integrantes.filter(i => !!i.firma).length;
  }

  // ------------------------------------------------------------ carga

  cargar() {
    if (!this.idPermiso) { return; }
    this.cargando = true;
    this.errorCarga = false;

    forkJoin({
      permiso: this.sistemaGestionService.permisoTrabajoFindById(this.idPermiso),
      integrantes: this.sistemaGestionService.getListPermisoEmpleado(this.idPermiso)
    }).subscribe({
      next: ({ permiso, integrantes }: any) => {
        this.permiso = permiso?.response?.[0] || null;
        this.integrantes = this.ordenar(integrantes || []);
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
      }
    });
  }

  private recargarIntegrantes() {
    this.sistemaGestionService.getListPermisoEmpleado(this.idPermiso).subscribe({
      next: (lista: any[]) => this.integrantes = this.ordenar(lista || [])
    });
  }

  /** Creador primero, luego por nombre */
  private ordenar(lista: Integrante[]): Integrante[] {
    return [...lista].sort((a, b) => {
      const ca = this.esCreadorDelPermiso(a) ? 0 : 1;
      const cb = this.esCreadorDelPermiso(b) ? 0 : 1;
      return ca - cb || (a.user || '').localeCompare(b.user || '');
    });
  }

  // ------------------------------------------------------------ agregar

  buscar(event: any) {
    this.busqueda?.unsubscribe();   // descarta la búsqueda anterior si aún no responde
    const yaAgregados = new Set(this.integrantes.map(i => String(i.id_user)));

    this.busqueda = this.sistemaGestionService.getListEmpleados({
      query: event.query,
      idEmpresa: this.authService.usuario.id_empresa
    }).subscribe({
      next: (resp: any[]) => this.sugerencias = (resp || []).filter(e => !yaAgregados.has(String(e.id))),
      error: () => this.sugerencias = []
    });
  }

  agregar(empleado: any) {
    if (!empleado || this.agregando) { return; }
    this.agregando = true;

    this.sistemaGestionService.savePermisoEmpleado({
      id_permiso_trabajo: this.idPermiso,
      id_user: empleado.id,
      id_empresa: empleado.id_empresa
    }).subscribe({
      next: () => {
        this.agregando = false;
        this.seleccion = null;
        this.messageService.add({ severity: 'success', summary: 'Integrante agregado', detail: empleado.user });
        this.recargarIntegrantes();
      },
      error: (err) => {
        this.agregando = false;
        this.seleccion = null;
        this.messageService.add({ severity: 'error', summary: 'No se pudo agregar', detail: this.mensajeError(err) });
      }
    });
  }

  // ------------------------------------------------------------ quitar

  confirmarQuitar(integrante: Integrante) {
    this.confirmationService.confirm({
      header: 'Quitar integrante',
      message: `¿Quitar a <b>${integrante.user}</b> del permiso? Se borrarán también sus respuestas y observaciones en este permiso.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, quitar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => this.quitar(integrante)
    });
  }

  private quitar(integrante: Integrante) {
    this.eliminando = integrante.id_permisos_empleado;

    this.sistemaGestionService.deletePermisoEmpleado(integrante.id_permisos_empleado).subscribe({
      next: () => {
        this.eliminando = null;
        this.integrantes = this.integrantes.filter(i => i.id_permisos_empleado !== integrante.id_permisos_empleado);
        this.messageService.add({ severity: 'success', summary: 'Integrante quitado', detail: integrante.user });
      },
      error: (err) => {
        this.eliminando = null;
        this.messageService.add({ severity: 'error', summary: 'No se pudo quitar', detail: this.mensajeError(err) });
      }
    });
  }

  // ------------------------------------------------------------ utilidades

  iniciales(nombre: string): string {
    return (nombre || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  volver() {
    this.router.navigate(['/dashboard/permisoTrabajo', this.idPermiso, 'permiso']);
  }

  trackById(_: number, i: Integrante) {
    return i.id_permisos_empleado;
  }

  private mensajeError(err: any): string {
    const r = err?.error?.response;
    return typeof r === 'string' ? r : 'Error de conexión, intente de nuevo';
  }
}
