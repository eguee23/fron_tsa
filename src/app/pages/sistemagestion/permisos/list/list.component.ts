import { DatePipe } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MenuItem, MessageService } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { AuthService } from 'src/app/auth/auth.service';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';
import { PermisoService } from '../services/permiso.service';
import { ErrorHandlingService } from 'src/app/services/error-handling.service';

type Severity = 'success' | 'info' | 'warning' | 'danger';

interface EstadoPermiso {
  label: string;
  severity: Severity;
}

@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styles: [`
    .permisos-toolbar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; justify-content: space-between; margin-bottom: 1rem; }
    .permisos-toolbar .acciones { display: flex; flex-wrap: wrap; gap: .5rem; }
    .permisos-toolbar h4 { margin: 0; }
    .filtro-activo { font-size: .875rem; color: #6c757d; }
    /* ---------- grilla de tarjetas: 4 / 3 / 2 / 1 por fila ---------- */
    .permisos-grid { display: grid; gap: 1rem; grid-template-columns: repeat(4, minmax(0, 1fr)); transition: opacity .2s; }
    .permisos-grid.recargando { opacity: .55; pointer-events: none; }
    @media (max-width: 1399px) { .permisos-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (max-width: 991px)  { .permisos-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 575px)  { .permisos-grid { grid-template-columns: 1fr; } }

    .permiso-card {
      --acento: #3b82f6;
      display: flex; flex-direction: column; background: #fff;
      border: 1px solid #e5e7eb; border-top: 4px solid var(--acento); border-radius: 12px;
      box-shadow: 0 1px 2px rgba(16,24,40,.06); transition: transform .15s ease, box-shadow .15s ease;
    }
    .permiso-card:hover { transform: translateY(-3px); box-shadow: 0 10px 24px rgba(16,24,40,.12); }
    .estado-success { --acento: #16a34a; }
    .estado-info    { --acento: #2563eb; }
    .estado-warning { --acento: #d97706; }
    .estado-danger  { --acento: #dc2626; }

    .pc-header { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .85rem 1rem .25rem; }
    .pc-numero { font-weight: 700; font-size: 1.05rem; color: #111827; white-space: nowrap; }
    .badge-estado { font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; padding: .2rem .55rem; border-radius: 999px; }
    .badge-success { background: #dcfce7; color: #166534; }
    .badge-info    { background: #dbeafe; color: #1e40af; }
    .badge-warning { background: #fef3c7; color: #92400e; }
    .badge-danger  { background: #fee2e2; color: #991b1b; }

    .pc-body { padding: .25rem 1rem 1rem; flex: 1; display: flex; flex-direction: column; }
    .pc-tipo { margin: .25rem 0 .15rem; font-size: .95rem; font-weight: 600; color: #374151;
               overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pc-lugar { margin: 0 0 .75rem; font-size: .82rem; color: #6b7280; }
    .pc-datos { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem .75rem; margin: 0 0 1rem; }
    .pc-datos .pc-full { grid-column: 1 / -1; }
    .pc-datos dt { font-size: .7rem; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: #9ca3af; margin: 0; }
    .pc-datos dd { margin: .1rem 0 0; font-size: .85rem; color: #1f2937; overflow-wrap: anywhere; }
    .pc-datos dd small { color: #6b7280; }
    .pc-vacio { color: #9ca3af; }

    .pc-avance { margin-top: auto; }
    .pc-avance-label { display: flex; justify-content: space-between; font-size: .78rem; color: #6b7280; margin-bottom: .3rem; }
    .pc-avance-label b { color: #111827; }
    .barra { height: 8px; background: #f1f5f9; border-radius: 999px; overflow: hidden; }
    .barra-relleno { height: 100%; background: var(--acento); border-radius: 999px; transition: width .4s ease; }

    .pc-footer { display: flex; gap: .5rem; padding: .75rem 1rem; border-top: 1px solid #f1f5f9; }

    /* ---------- botones propios ---------- */
    .btn-card { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; border-radius: 8px;
                border: 1px solid #d1d5db; background: #fff; color: #374151; font-size: .85rem; font-weight: 600;
                padding: .45rem .75rem; cursor: pointer; transition: background .15s, border-color .15s; }
    .btn-card:hover:not(:disabled) { background: #f9fafb; border-color: #9ca3af; }
    .btn-card:disabled { opacity: .45; cursor: not-allowed; }
    .btn-primario { flex: 1; background: #2563eb; border-color: #2563eb; color: #fff; }
    .btn-primario:hover:not(:disabled) { background: #1d4ed8; border-color: #1d4ed8; }
    .btn-icono { width: 2.25rem; padding: .45rem 0; margin-left: auto; }
    .pc-footer .btn-primario + .btn-icono { margin-left: 0; }
    .btn-pag { min-width: 2.25rem; padding: .45rem .5rem; }
    .btn-pag.activa { background: #2563eb; border-color: #2563eb; color: #fff; }

    .paginacion { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; justify-content: space-between; margin-top: 1.25rem; }
    .pag-info { font-size: .85rem; color: #6b7280; }
    .pag-botones { display: flex; flex-wrap: wrap; gap: .35rem; }
    .pag-botones .btn-icono { margin-left: 0; }

    /* ---------- esqueleto de carga ---------- */
    .skeleton { padding: 1rem; gap: .75rem; border-top-color: #e5e7eb; }
    .skeleton:hover { transform: none; box-shadow: 0 1px 2px rgba(16,24,40,.06); }
    .sk { height: .8rem; border-radius: 6px; background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
          background-size: 200% 100%; animation: sk 1.2s infinite; }
    .sk-title { height: 1.1rem; width: 55%; }
    .sk-short { width: 40%; }
    @keyframes sk { from { background-position: 200% 0; } to { background-position: -200% 0; } }

    .empty { text-align: center; padding: 2rem 1rem; color: #6c757d; }
    .empty i { font-size: 2rem; display: block; margin-bottom: .5rem; }
    .form-field { margin-bottom: 1rem; }
    .form-field label { display: block; font-weight: 600; margin-bottom: .35rem; }
    .preguntas-lista { display: flex; flex-wrap: wrap; gap: .5rem; }
  `],
  providers: [MessageService, ConfirmationService]
})
export class ListComponent implements OnInit {

  // Diálogos
  public displayNew = false;
  public displayFilter = false;
  public displayAuthorization = false;
  public displayQuestions = false;

  public loading = false;
  public saving = false;
  /** Al asignar una lista nueva (carga o filtro) se vuelve a la página 1 */
  private _listPermisos: any[] = [];
  get listPermisos(): any[] { return this._listPermisos; }
  set listPermisos(lista: any[]) { this._listPermisos = lista || []; this.pagina = 1; }

  // Paginación propia de las tarjetas (12 = 3 filas de 4)
  public pagina = 1;
  public readonly porPagina = 12;
  public readonly Math = Math;

  get totalPaginas(): number { return Math.ceil(this._listPermisos.length / this.porPagina); }
  get paginas(): number[] { return Array.from({ length: this.totalPaginas }, (_, i) => i + 1); }
  get permisosPagina(): any[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this._listPermisos.slice(inicio, inicio + this.porPagina);
  }
  irAPagina(n: number) {
    this.pagina = Math.min(Math.max(1, n), this.totalPaginas || 1);
  }
  public filtroAplicado: string | null = null;

  public selectedPermiso: any = { user: '', id_permiso: 0, numero: '' };
  public menuItems: MenuItem[] = [];

  private pipe = new DatePipe('en-US');

  public listTipoTrabajo: any[] = [];

  public formPermiso = this.fb.group({
    fecha_inicio: [null, [Validators.required]],
    lugar_de_trabajo: [null, [Validators.required]],
    tipo_trabajo: [null, [Validators.required]]
  });

  public lugar = [
    { name: 'Interno' },
    { name: 'Urbano' },
    { name: 'Rural' },
    { name: 'Urbano y Rural' }
  ];

  public estado = [
    { id: 1, estado: 'Abierto' },
    { id: 2, estado: 'Cerrado' },
    { id: 0, estado: 'Anulado' }
  ];

  private readonly estados: Record<string, EstadoPermiso> = {
    '1': { label: 'Abierto', severity: 'success' },
    '2': { label: 'Cerrado', severity: 'info' },
    '0': { label: 'Anulado', severity: 'danger' }
  };

  public formSearch = this.fb.group({
    estado: [null, Validators.required],
    fecha: [null, Validators.required]
  });

  // Aptitud
  public listPermisoAptitud: any[] = [];
  public listEmpleadoAptitud: any[] = [];

  constructor(public authService: AuthService,
    private permisoService: PermisoService,
    private fb: FormBuilder,
    private sistemaGestionService: SistemaGestionService,
    private _messageService: MessageService,
    private errorhandlingService: ErrorHandlingService,
    private confirmationService: ConfirmationService,
    private router: Router) { }

  ngOnInit(): void {
    this.getListPermisos();
  }

  // ---------------------------------------------------------------- helpers

  get esTecnico(): boolean {
    return this.authService.usuario.role === 'TECNICO_ST';
  }

  private errorMsg(defecto: string): string {
    return this.errorhandlingService.error?.error?.response || defecto;
  }

  private toastError(defecto: string) {
    this._messageService.add({ severity: 'error', summary: 'Error', detail: this.errorMsg(defecto) });
  }

  estadoInfo(permiso: any): EstadoPermiso {
    return this.estados[String(permiso.estado)] || { label: 'Desconocido', severity: 'warning' };
  }

  numero(permiso: any): string {
    return `${permiso.prefijo}-${permiso.indicativo}`;
  }

  /** Se calcula una sola vez al cargar, no en cada ciclo de detección de cambios */
  private prepararPermisos(lista: any[]): any[] {
    const idUsuario = this.authService.usuario.id;
    return (lista || []).map(p => ({
      ...p,
      avance: Number(p.avance) || 0,
      esIntegrante: (p.empleados || []).some((e: any) => e.id_user == idUsuario),
      esCreador: p.id_usuario == idUsuario
    }));
  }

  // ---------------------------------------------------------------- listado

  getListPermisos() {
    this.loading = true;
    const filter = { id_user: this.authService.usuario.id, estado: '', fecha: '' };
    this.permisoService.findByIdUsuarioActive(filter).subscribe({
      next: (resp: any) => {
        this.listPermisos = this.prepararPermisos(resp.response);
        this.filtroAplicado = null;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.toastError('No se pudo cargar la lista de permisos');
      }
    });
  }

  actualizar() {
    this.getListPermisos();
  }

  // ---------------------------------------------------------------- menú de acciones

  openMenu(menu: Menu, event: Event, permiso: any) {
    this.menuItems = this.buildMenu(permiso);
    menu.toggle(event);
  }

  private buildMenu(permiso: any): MenuItem[] {
    const abierto = permiso.estado == 1;
    const items: MenuItem[] = [
      {
        label: 'Ver PDF', icon: 'pi pi-file-pdf',
        command: () => this.router.navigate(['/dashboard/generate-pdf', permiso.id_permiso, 'pdf'])
      }
    ];

    if (abierto) {
      items.push({
        label: 'Observaciones', icon: 'pi pi-book',
        command: () => this.router.navigate(['/dashboard/permisoTrabajo', permiso.id_permiso, 'observacion'])
      });
    }

    if (abierto && !this.esTecnico) {
      items.push(
        {
          label: 'Firma supervisor', icon: 'pi pi-pencil',
          command: () => this.router.navigate(['/dashboard/firmas', permiso.id_permiso, 'supervisor'])
        },
        {
          label: 'Aprobar aptitud', icon: 'pi pi-lock',
          command: () => this.habilitar(permiso)
        }
      );
    }

    const peligrosas: MenuItem[] = [];
    if (abierto && (permiso.esCreador || !this.esTecnico)) {
      peligrosas.push({ label: 'Cerrar permiso', icon: 'pi pi-check-square', command: () => this.cerrarPermiso(permiso) });
    }
    if (abierto && (permiso.esCreador || !this.esTecnico)) {
      peligrosas.push({ label: 'Anular permiso', icon: 'pi pi-ban', styleClass: 'text-danger', command: () => this.inactive(permiso) });
    }
    if (peligrosas.length) {
      items.push({ separator: true }, ...peligrosas);
    }

    return items;
  }

  // ---------------------------------------------------------------- nuevo permiso

  addPermiso() {
    this.formPermiso.reset();
    this.displayNew = true;
    if (!this.listTipoTrabajo.length) {
      this.getListTipoTrabajo();
    }
  }

  cerrarModal() {
    this.displayNew = false;
  }

  saveClasificacion() {
    if (this.formPermiso.invalid || this.saving) {
      this.formPermiso.markAllAsTouched();
      return;
    }

    // Se arma el payload sin modificar el formulario: si falla, el usuario puede reintentar
    const { fecha_inicio, lugar_de_trabajo, tipo_trabajo } = this.formPermiso.value;
    const payload = {
      fecha_inicio: this.pipe.transform(fecha_inicio, 'yyyy-MM-dd'),
      hora_inicio: this.pipe.transform(fecha_inicio, 'HH:mm:ss'),
      lugar_de_trabajo: lugar_de_trabajo?.name,
      id_permiso_trabajo: tipo_trabajo?.id_tipo,
      // La API actual los toma del token; se envían por compatibilidad con la versión anterior
      id_usuario: this.authService.usuario.id,
      id_empresa: this.authService.usuario.id_empresa
    };

    this.saving = true;
    this.sistemaGestionService.savePermiso(payload).subscribe({
      next: () => {
        this.saving = false;
        this.displayNew = false;
        this.formPermiso.reset();
        this._messageService.add({ severity: 'success', summary: 'Permiso', detail: 'Creado con éxito' });
        this.getListPermisos();
      },
      error: () => {
        this.saving = false;
        this.toastError('No se pudo crear el permiso');
      }
    });
  }

  getListTipoTrabajo() {
    this.sistemaGestionService.getListTipoTrabajo(this.authService.usuario.id_empresa)
      .subscribe({
        next: (resp: any) => this.listTipoTrabajo = resp.response,
        error: () => this.toastError('No se pudieron cargar los tipos de trabajo')
      });
  }

  // ---------------------------------------------------------------- anular / cerrar

  inactive(permiso: any) {
    this.confirmationService.confirm({
      header: 'Anular permiso',
      message: `¿Seguro que desea anular el permiso <b>${this.numero(permiso)}</b>? Esta acción no se puede deshacer.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, anular',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.permisoService.inactive(permiso.id_permiso).subscribe({
          next: () => {
            permiso.estado = 0;
            this._messageService.add({ severity: 'success', summary: 'Permiso', detail: 'Anulado con éxito' });
          },
          error: () => this.toastError('No se pudo anular el permiso')
        });
      }
    });
  }

  cerrarPermiso(permiso: any) {
    this.confirmationService.confirm({
      header: 'Cerrar permiso',
      message: `¿Desea cerrar el permiso de trabajo <b>${this.numero(permiso)}</b>?`,
      icon: 'pi pi-question-circle',
      acceptLabel: 'Sí, cerrar',
      rejectLabel: 'Cancelar',
      accept: () => this.cerrar(permiso.id_permiso)
    });
  }

  cerrar(id: any) {
    this.permisoService.cerrarPermiso(id).subscribe({
      next: () => {
        this._messageService.add({ severity: 'success', summary: 'Permiso', detail: 'Cerrado con éxito' });
        this.actualizar();
      },
      error: () => this.toastError('No se pudo cerrar el permiso')
    });
  }

  // ---------------------------------------------------------------- filtro

  openFilter() {
    this.displayFilter = true;
  }

  closeFilter() {
    this.displayFilter = false;
  }

  searchPermiso() {
    if (this.formSearch.invalid) {
      this.formSearch.markAllAsTouched();
      return;
    }

    const { fecha, estado } = this.formSearch.value;
    const filtro = { id_user: this.authService.usuario.id, fecha: this.pipe.transform(fecha, 'yyyy-MM-dd'), estado };

    this.loading = true;
    this.permisoService.findByIdUsuarioActive(filtro).subscribe({
      next: (resp: any) => {
        this.listPermisos = this.prepararPermisos(resp.response);
        const nombreEstado = this.estado.find(e => e.id === estado)?.estado;
        this.filtroAplicado = `${nombreEstado} · ${filtro.fecha}`;
        this.loading = false;
        this.closeFilter();
      },
      error: () => {
        this.loading = false;
        this.toastError('No se pudo realizar la búsqueda');
      }
    });
  }

  limpiarFiltro() {
    this.formSearch.reset();
    this.getListPermisos();
  }

  // ---------------------------------------------------------------- aptitud (supervisor)

  habilitar(permiso: any) {
    if (this.esTecnico) {
      return;
    }
    this.selectedPermiso = { user: permiso.user, id_permiso: permiso.id_permiso, numero: this.numero(permiso) };
    this.listPermisoAptitud = [];
    this.displayAuthorization = true;

    this.permisoService.get_all_permiso_aptitud_by_permiso(permiso.id_permiso).subscribe({
      next: (resp: any) => this.listPermisoAptitud = resp.response,
      error: () => this.toastError('No se pudo cargar la aptitud de los integrantes')
    });
  }

  view_search_empleado_aptitud(item: any) {
    this.listEmpleadoAptitud = [];
    this.displayQuestions = true;
    this.permisoService.get_find_by_empleado_aptitud_by_id_permiso_aptitud(item.id_permiso_aptitud).subscribe({
      next: (resp: any) => this.listEmpleadoAptitud = resp.response,
      error: () => this.toastError('No se pudieron cargar las respuestas')
    });
  }

  confirmation_permiso_aptitud(aptitud: any) {
    this.confirmationService.confirm({
      header: 'Aprobar preguntas de aptitud',
      message: `¿Desea aprobar las preguntas de aptitud de <b>${aptitud.user}</b>?`,
      icon: 'pi pi-check-circle',
      acceptLabel: 'Sí, aprobar',
      rejectLabel: 'Cancelar',
      accept: () => {
        this.permisoService.updated_permiso_aptitud(aptitud.id_permiso_aptitud).subscribe({
          next: () => aptitud.estado = 'APROVED',
          error: () => this.toastError('No se pudo aprobar la aptitud')
        });
      }
    });
  }

  aptitudInfo(estado: string): EstadoPermiso {
    switch (estado) {
      case 'APROVED': return { label: 'Aprobado', severity: 'success' };
      case 'PENDING': return { label: 'Pendiente', severity: 'warning' };
      case 'CREATE': return { label: 'Sin responder', severity: 'info' };
      default: return { label: estado, severity: 'info' };
    }
  }
}
