import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { forkJoin, Subscription } from 'rxjs';
import { AuthService } from 'src/app/auth/auth.service';
import { PeligrosService } from 'src/app/services/peligros.service';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';

interface PeligroPermiso {
  permiso_peligro_id: string;
  peligro_id: string;
  peligro_nombre: string;
  clasificacion_nombre: string;
  peligro_consecuencias: string;
  controles: { nombre: string }[];
}

@Component({
  selector: 'app-add',
  templateUrl: './add.component.html',
  styleUrls: ['./add.component.css'],
  providers: [MessageService, ConfirmationService]
})
export class AddComponent implements OnInit, OnDestroy {

  idPermiso = 0;
  permiso: any = null;
  peligros: PeligroPermiso[] = [];

  cargando = true;
  errorCarga = false;
  eliminando: string | null = null;
  cerrados = new Set<string>();   // tarjetas con controles plegados (abiertos por defecto)

  // ---- selector
  dialogo = false;
  categorias: any[] = [];
  categoria: any = null;
  opciones: any[] = [];
  filtro = '';
  seleccionados = new Set<number>();
  cargandoCategorias = false;
  cargandoOpciones = false;
  guardando = false;

  private cachePorCategoria = new Map<any, any[]>();
  private subs = new Subscription();
  private subOpciones?: Subscription;

  constructor(
    private activateRoute: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private sistemaGestionService: SistemaGestionService,
    private peligrosService: PeligrosService,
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
    this.subOpciones?.unsubscribe();
  }

  // ------------------------------------------------------------ permisos de edición (misma regla del backend)

  get puedeEditar(): boolean {
    if (!this.permiso || this.permiso.estado != 1) { return false; }
    const u = this.authService.usuario;
    return this.permiso.id_usuario == u.id || u.role !== 'TECNICO_ST';
  }

  get totalControles(): number {
    return this.peligros.reduce((n, p) => n + (p.controles?.length || 0), 0);
  }

  // ------------------------------------------------------------ carga

  cargar() {
    if (!this.idPermiso) { return; }
    this.cargando = true;
    this.errorCarga = false;

    forkJoin({
      permiso: this.sistemaGestionService.permisoTrabajoFindById(this.idPermiso),
      peligros: this.sistemaGestionService.getListPermisoPeligro(this.idPermiso)
    }).subscribe({
      next: ({ permiso, peligros }: any) => {
        this.permiso = permiso?.response?.[0] || null;
        this.peligros = peligros?.response || [];
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
      }
    });
  }

  private recargarPeligros() {
    this.sistemaGestionService.getListPermisoPeligro(this.idPermiso).subscribe({
      next: (resp: any) => this.peligros = resp?.response || []
    });
  }

  toggle(p: PeligroPermiso) {
    this.cerrados.has(p.permiso_peligro_id) ? this.cerrados.delete(p.permiso_peligro_id) : this.cerrados.add(p.permiso_peligro_id);
  }

  // ------------------------------------------------------------ selector de peligros

  abrirSelector() {
    this.dialogo = true;
    this.seleccionados.clear();
    this.filtro = '';

    if (!this.categorias.length) {
      this.cargandoCategorias = true;
      this.peligrosService.listClasificacion().subscribe({
        next: (resp: any) => {
          this.categorias = resp?.response || [];
          this.cargandoCategorias = false;
          if (this.categorias.length) { this.elegirCategoria(this.categorias[0]); }
        },
        error: () => {
          this.cargandoCategorias = false;
          this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudieron cargar las categorías' });
        }
      });
    } else if (!this.categoria) {
      this.elegirCategoria(this.categorias[0]);
    }
  }

  elegirCategoria(cat: any) {
    this.categoria = cat;
    this.filtro = '';
    this.subOpciones?.unsubscribe();   // evita que una categoría anterior pise a la actual

    const enCache = this.cachePorCategoria.get(cat.id_clasificacion);
    if (enCache) {
      this.opciones = enCache;
      return;
    }

    this.opciones = [];
    this.cargandoOpciones = true;
    this.subOpciones = this.peligrosService.listPeligros({
      id_clasificacion: cat.id_clasificacion,
      id_empresa: this.authService.usuario.id_empresa
    }).subscribe({
      next: (resp: any) => {
        const lista = resp || [];
        this.cachePorCategoria.set(cat.id_clasificacion, lista);
        this.opciones = lista;
        this.cargandoOpciones = false;
      },
      error: () => {
        this.cargandoOpciones = false;
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudieron cargar los peligros' });
      }
    });
  }

  get opcionesFiltradas(): any[] {
    const f = this.normalizar(this.filtro);
    return f ? this.opciones.filter(o => this.normalizar(o.nombre).includes(f)) : this.opciones;
  }

  yaAgregado(o: any): boolean {
    return this.peligros.some(p => p.peligro_id == o.id_peligro);
  }

  alternar(o: any) {
    if (this.yaAgregado(o) || this.guardando) { return; }
    const id = Number(o.id_peligro);
    this.seleccionados.has(id) ? this.seleccionados.delete(id) : this.seleccionados.add(id);
  }

  agregarSeleccionados() {
    if (!this.seleccionados.size || this.guardando) { return; }
    this.guardando = true;

    this.sistemaGestionService.savePermisoPeligro({
      permiso_id: this.idPermiso,
      peligros: Array.from(this.seleccionados)
    }).subscribe({
      next: (resp: any) => {
        this.guardando = false;
        this.dialogo = false;
        const n = resp?.response?.agregados ?? this.seleccionados.size;
        this.messageService.add({ severity: 'success', summary: 'Peligros agregados', detail: `${n} ${n === 1 ? 'peligro agregado' : 'peligros agregados'}` });
        this.seleccionados.clear();
        this.recargarPeligros();
      },
      error: (err) => {
        this.guardando = false;
        this.messageService.add({ severity: 'error', summary: 'No se pudo agregar', detail: this.mensajeError(err) });
      }
    });
  }

  // ------------------------------------------------------------ quitar

  confirmarQuitar(p: PeligroPermiso) {
    this.confirmationService.confirm({
      header: 'Quitar peligro',
      message: `¿Quitar <b>${p.peligro_nombre}</b> de este permiso?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, quitar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => this.quitar(p)
    });
  }

  private quitar(p: PeligroPermiso) {
    this.eliminando = p.permiso_peligro_id;
    this.sistemaGestionService.deletePermisoPeligro(p.permiso_peligro_id).subscribe({
      next: () => {
        this.eliminando = null;
        this.peligros = this.peligros.filter(x => x.permiso_peligro_id !== p.permiso_peligro_id);
        this.messageService.add({ severity: 'success', summary: 'Peligro quitado', detail: p.peligro_nombre });
      },
      error: (err) => {
        this.eliminando = null;
        this.messageService.add({ severity: 'error', summary: 'No se pudo quitar', detail: this.mensajeError(err) });
      }
    });
  }

  // ------------------------------------------------------------ utilidades

  volver() {
    this.router.navigate(['/dashboard/permisoTrabajo', this.idPermiso, 'permiso']);
  }

  trackPeligro(_: number, p: PeligroPermiso) { return p.permiso_peligro_id; }
  trackOpcion(_: number, o: any) { return o.id_peligro; }

  private normalizar(t: string): string {
    return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  private mensajeError(err: any): string {
    const r = err?.error?.response;
    return typeof r === 'string' ? r : 'Error de conexión, intente de nuevo';
  }
}
