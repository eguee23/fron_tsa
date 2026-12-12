import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { forkJoin, Subscription } from 'rxjs';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';

type Estado = 'Bueno' | 'Malo' | null;
type Tipo = 'EPP' | 'EPCC' | 'Herramientas';

interface Elemento {
  id: number;
  nombre: string;
  inspeccion: Estado;
  no_aplica: boolean;
}

interface Seccion {
  tipo: Tipo;
  titulo: string;
  corto: string;
  descripcion: string;
  noAplica: Elemento | null;   // el ítem "No aplica" va aparte, como interruptor
  items: Elemento[];
}

@Component({
  selector: 'app-elementos-proteccion',
  templateUrl: './elementos-proteccion.component.html',
  styleUrls: ['./elementos-proteccion.component.css'],
  providers: [MessageService, ConfirmationService]
})
export class ElementosProteccionComponent implements OnInit, OnDestroy {

  idPermiso = 0;
  permiso: any = null;
  editable = false;

  secciones: Seccion[] = [];
  activa: Tipo = 'EPP';

  cargando = true;
  errorCarga = '';
  guardando = false;

  /** Valor que tiene el servidor, para saber qué cambió */
  private original = new Map<number, Estado>();
  private subs = new Subscription();

  private readonly config: Record<Tipo, { titulo: string, corto: string, descripcion: string }> = {
    EPP: { titulo: 'Elementos de protección personal', corto: 'EPP', descripcion: 'Casco, botas, gafas, guantes y barbuquejo' },
    EPCC: { titulo: 'Protección contra caídas', corto: 'Alturas', descripcion: 'Arnés, eslingas y equipo para trabajo en alturas' },
    Herramientas: { titulo: 'Herramientas', corto: 'Herramientas', descripcion: 'Herramientas manuales, llaves y escaleras' }
  };

  constructor(
    private sistemaGestionService: SistemaGestionService,
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) { }

  ngOnInit(): void {
    this.subs.add(this.activatedRoute.data.subscribe(({ permiso }) => {
      this.idPermiso = Number(permiso) || 0;
      this.cargar();
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  /** Avisa si se intenta cerrar/recargar la pestaña con cambios sin guardar */
  @HostListener('window:beforeunload', ['$event'])
  antesDeSalir(e: BeforeUnloadEvent) {
    if (this.pendientes > 0) { e.preventDefault(); e.returnValue = ''; }
  }

  // ------------------------------------------------------------ carga (1 sola llamada al backend de datos)

  cargar() {
    if (!this.idPermiso) { return; }
    this.cargando = true;
    this.errorCarga = '';

    forkJoin({
      permiso: this.sistemaGestionService.permisoTrabajoFindById(this.idPermiso),
      preop: this.sistemaGestionService.getPreoperacional(this.idPermiso)
    }).subscribe({
      next: ({ permiso, preop }: any) => {
        this.permiso = permiso?.response?.[0] || null;
        const data = preop.response;
        this.editable = !!data.editable;
        this.construirSecciones(data.secciones || {});
        this.aplicarBorrador();
        this.cargando = false;
      },
      error: (err) => {
        this.cargando = false;
        this.errorCarga = this.mensajeError(err, 'No se pudo cargar el preoperacional');
      }
    });
  }

  private construirSecciones(data: Record<string, Elemento[]>) {
    this.original.clear();
    this.secciones = (Object.keys(this.config) as Tipo[]).map(tipo => {
      const lista = (data[tipo] || []).map(e => ({ ...e, id: Number(e.id) }));
      lista.forEach(e => this.original.set(e.id, e.inspeccion));
      return {
        tipo,
        titulo: this.config[tipo].titulo,
        corto: this.config[tipo].corto,
        descripcion: this.config[tipo].descripcion,
        noAplica: lista.find(e => e.no_aplica) || null,
        items: lista.filter(e => !e.no_aplica)
      };
    });
  }

  get seccion(): Seccion | undefined {
    return this.secciones.find(s => s.tipo === this.activa);
  }

  // ------------------------------------------------------------ marcar (solo en memoria)

  marcar(item: Elemento, estado: 'Bueno' | 'Malo', s: Seccion) {
    if (!this.editable || this.guardando) { return; }
    item.inspeccion = item.inspeccion === estado ? null : estado;

    // Marcar un elemento desactiva "No aplica" en esa sección
    if (item.inspeccion && s.noAplica?.inspeccion) {
      s.noAplica.inspeccion = null;
    }
    this.guardarBorrador();
  }

  alternarNoAplica(s: Seccion) {
    if (!this.editable || this.guardando || !s.noAplica) { return; }

    if (s.noAplica.inspeccion) {
      s.noAplica.inspeccion = null;
      this.guardarBorrador();
      return;
    }

    const marcados = s.items.filter(i => i.inspeccion).length;
    const activar = () => {
      s.items.forEach(i => i.inspeccion = null);
      s.noAplica!.inspeccion = 'Bueno';
      this.guardarBorrador();
    };

    if (marcados === 0) { activar(); return; }

    this.confirmationService.confirm({
      header: 'Marcar "No aplica"',
      message: `Se desmarcarán los <b>${marcados}</b> elementos que tiene seleccionados en ${s.titulo}. ¿Continuar?`,
      icon: 'pi pi-info-circle',
      acceptLabel: 'Sí, no aplica',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-text',
      accept: activar
    });
  }

  // ------------------------------------------------------------ resumen

  resumen(s: Seccion) {
    const buenos = s.items.filter(i => i.inspeccion === 'Bueno').length;
    const malos = s.items.filter(i => i.inspeccion === 'Malo').length;
    const noAplica = !!s.noAplica?.inspeccion;
    return { buenos, malos, noAplica, completa: noAplica || buenos + malos > 0 };
  }

  get totalMalos(): number {
    return this.secciones.reduce((n, s) => n + this.resumen(s).malos, 0);
  }

  get seccionesCompletas(): number {
    return this.secciones.filter(s => this.resumen(s).completa).length;
  }

  private get todos(): Elemento[] {
    return this.secciones.flatMap(s => s.noAplica ? [...s.items, s.noAplica] : s.items);
  }

  get pendientes(): number {
    return this.todos.filter(e => this.original.get(e.id) !== e.inspeccion).length;
  }

  // ------------------------------------------------------------ guardar (1 llamada con todos los cambios)

  guardar(despues?: () => void) {
    const cambios = this.todos
      .filter(e => this.original.get(e.id) !== e.inspeccion)
      .map(e => ({ id: e.id, inspeccion: e.inspeccion }));

    if (!cambios.length) { despues?.(); return; }

    this.guardando = true;
    this.sistemaGestionService.guardarPreoperacional(this.idPermiso, cambios).subscribe({
      next: () => {
        this.guardando = false;
        cambios.forEach(c => this.original.set(c.id, c.inspeccion));
        this.limpiarBorrador();
        this.messageService.add({ severity: 'success', summary: 'Preoperacional guardado', detail: `${cambios.length} ${cambios.length === 1 ? 'cambio' : 'cambios'}` });
        despues?.();
      },
      error: (err) => {
        this.guardando = false;
        this.messageService.add({ severity: 'error', summary: 'No se pudo guardar', detail: this.mensajeError(err, 'Sus cambios siguen en este equipo, intente de nuevo') });
      }
    });
  }

  descartar() {
    this.todos.forEach(e => e.inspeccion = this.original.get(e.id) ?? null);
    this.limpiarBorrador();
  }

  volver() {
    const ir = () => this.router.navigate(['/dashboard/permisoTrabajo', this.idPermiso, 'permiso']);
    if (!this.pendientes) { ir(); return; }

    this.confirmationService.confirm({
      header: 'Cambios sin guardar',
      message: `Tiene <b>${this.pendientes}</b> cambios sin guardar. ¿Desea guardarlos antes de salir?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Guardar y salir',
      rejectLabel: 'Salir sin guardar',
      rejectButtonStyleClass: 'p-button-text p-button-danger',
      accept: () => this.guardar(ir),
      reject: () => { this.limpiarBorrador(); ir(); }
    });
  }

  trackById(_: number, e: Elemento) { return e.id; }

  // ------------------------------------------------------------ borrador local (sobrevive a recargas / pérdida de señal)

  private get claveBorrador() { return `preop_${this.idPermiso}`; }

  private guardarBorrador() {
    const json: Record<number, Estado> = {};
    this.todos.forEach(e => { if (this.original.get(e.id) !== e.inspeccion) { json[e.id] = e.inspeccion; } });
    try {
      Object.keys(json).length
        ? localStorage.setItem(this.claveBorrador, JSON.stringify(json))
        : localStorage.removeItem(this.claveBorrador);
    } catch { }
  }

  private aplicarBorrador() {
    if (!this.editable) { this.limpiarBorrador(); return; }
    let borrador: Record<string, Estado> = {};
    try { borrador = JSON.parse(localStorage.getItem(this.claveBorrador) || '{}'); } catch { }
    const ids = Object.keys(borrador);
    if (!ids.length) { return; }

    this.todos.forEach(e => { if (e.id in borrador) { e.inspeccion = borrador[e.id]; } });
    this.messageService.add({ severity: 'info', summary: 'Borrador recuperado', detail: 'Tiene cambios sin guardar de una sesión anterior' });
  }

  private limpiarBorrador() {
    try { localStorage.removeItem(this.claveBorrador); } catch { }
  }

  private mensajeError(err: any, defecto: string): string {
    const r = err?.error?.response;
    return typeof r === 'string' ? r : defecto;
  }
}
