import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Subscription } from 'rxjs';
import { PermisoVehiculoService } from '../../permisos/services/permiso-vehiculo.service';

type Valor = 'Bueno' | 'Malo' | 'Na' | null;

interface ItemInspeccion {
  id: number;
  nombre: string;
  categoria: string;
  inspeccion: Valor;
}

interface Categoria {
  nombre: string;
  items: ItemInspeccion[];
  esTrailer: boolean;
}

interface Vehiculo {
  permiso_vehiculo_id: number;
  vehiculo_id: number;
  placa: string;
  tipo: string;
  tarjeta: string;
  color: string;
  conductor: string;
  kilometro: number | null;
  inspeccion: ItemInspeccion[];
  categorias: Categoria[];
}

const TRAILER = 'Inspección de trailer';

@Component({
  selector: 'app-add',
  templateUrl: './add.component.html',
  styleUrls: ['./add.component.css'],
  providers: [MessageService, ConfirmationService]
})
export class AddComponent implements OnInit, OnDestroy {

  idPermiso = 0;
  permiso: any = null;
  editable = false;
  vehiculos: Vehiculo[] = [];
  conductores: any[] = [];
  flota: any[] = [];

  cargando = true;
  errorCarga = '';

  seleccionado: Vehiculo | null = null;
  categoriaActiva = '';
  guardando = false;
  eliminando: number | null = null;

  // diálogo agregar vehículo
  dialogo = false;
  nuevo = { vehiculo: null as any, conductor_id: null as number | null, kilometraje: null as number | null };
  agregando = false;

  /** valor en el servidor por id de ítem, para saber qué cambió */
  private original = new Map<number, Valor>();
  private subs = new Subscription();

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private permisoVehiculoService: PermisoVehiculoService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) { }

  ngOnInit(): void {
    this.subs.add(this.activatedRoute.paramMap.subscribe(p => {
      this.idPermiso = Number(p.get('id')) || 0;
      this.cargar();
    }));
  }

  ngOnDestroy(): void { this.subs.unsubscribe(); }

  @HostListener('window:beforeunload', ['$event'])
  antesDeSalir(e: BeforeUnloadEvent) {
    if (this.pendientes > 0) { e.preventDefault(); e.returnValue = ''; }
  }

  // ------------------------------------------------------------ carga: 1 llamada

  cargar(seleccionarId?: number) {
    if (!this.idPermiso) { return; }
    this.cargando = !this.vehiculos.length;
    this.errorCarga = '';

    this.permisoVehiculoService.panel(this.idPermiso).subscribe({
      next: (resp: any) => {
        const d = resp.response;
        this.permiso = d.permiso;
        this.editable = !!d.editable;
        this.conductores = d.conductores || [];
        this.flota = (d.flota || []).map((f: any) => ({
          ...f,
          etiqueta: [f.vehiculo_placa, f.vehiculo_tipo, f.vehiculo_cilindraje ? f.vehiculo_cilindraje + ' cc' : '', f.vehiculo_color].filter(Boolean).join(' · ')
        }));

        this.original.clear();
        this.vehiculos = (d.vehiculos || []).map((v: any) => this.armarVehiculo(v));

        const id = seleccionarId ?? this.seleccionado?.permiso_vehiculo_id;
        const sel = this.vehiculos.find(v => v.permiso_vehiculo_id === id) || this.vehiculos[0] || null;
        this.seleccionar(sel, true);
        this.cargando = false;
      },
      error: (err) => {
        this.cargando = false;
        this.errorCarga = this.mensajeError(err, 'No se pudo cargar la inspección');
      }
    });
  }

  private armarVehiculo(v: any): Vehiculo {
    const items: ItemInspeccion[] = (v.inspeccion || []).map((i: any) => ({ ...i, id: Number(i.id) }));
    items.forEach(i => this.original.set(i.id, i.inspeccion));
    this.aplicarBorrador(v.permiso_vehiculo_id, items);

    const mapa = new Map<string, ItemInspeccion[]>();
    items.forEach(i => {
      if (!mapa.has(i.categoria)) { mapa.set(i.categoria, []); }
      mapa.get(i.categoria)!.push(i);
    });
    // el trailer siempre al final
    const categorias = Array.from(mapa.entries())
      .map(([nombre, its]) => ({ nombre, items: its, esTrailer: nombre === TRAILER }))
      .sort((a, b) => Number(a.esTrailer) - Number(b.esTrailer));

    return { ...v, inspeccion: items, categorias };
  }

  // ------------------------------------------------------------ selección de vehículo y categoría

  seleccionar(v: Vehiculo | null, sinPreguntar = false) {
    if (v === this.seleccionado) { return; }
    const cambiar = () => {
      this.seleccionado = v;
      this.categoriaActiva = v?.categorias.find(c => !this.categoriaCompleta(c))?.nombre || v?.categorias[0]?.nombre || '';
    };

    if (sinPreguntar || !this.seleccionado || !this.pendientesDe(this.seleccionado)) { cambiar(); return; }

    this.confirmationService.confirm({
      header: 'Cambios sin guardar',
      message: `El vehículo <b>${this.seleccionado.placa}</b> tiene cambios sin guardar. ¿Guardarlos antes de cambiar?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Guardar y cambiar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => this.guardar(cambiar)
    });
  }

  get categoria(): Categoria | undefined {
    return this.seleccionado?.categorias.find(c => c.nombre === this.categoriaActiva);
  }

  // ------------------------------------------------------------ marcar (solo memoria + borrador)

  marcar(item: ItemInspeccion, valor: 'Bueno' | 'Malo') {
    if (!this.editable || this.guardando) { return; }
    item.inspeccion = item.inspeccion === valor ? null : valor;
    this.guardarBorrador();
  }

  /** Completa como "Bueno" solo los ítems sin responder de la categoría */
  todoBueno(c: Categoria) {
    if (!this.editable) { return; }
    const pendientes = c.items.filter(i => !i.inspeccion);
    if (!pendientes.length) { return; }
    this.confirmationService.confirm({
      header: 'Marcar como Bueno',
      message: `Se marcarán como <b>Bueno</b> los ${pendientes.length} ítems sin responder de <b>${c.nombre}</b>. Hágalo solo si los revisó.`,
      icon: 'pi pi-check-circle',
      acceptLabel: 'Sí, los revisé',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => { pendientes.forEach(i => i.inspeccion = 'Bueno'); this.guardarBorrador(); }
    });
  }

  trailerNoAplica(c: Categoria): boolean {
    return c.esTrailer && c.items.length > 0 && c.items.every(i => i.inspeccion === 'Na');
  }

  alternarTrailer(c: Categoria) {
    if (!this.editable || this.guardando) { return; }
    if (this.trailerNoAplica(c)) {
      c.items.forEach(i => i.inspeccion = null);
    } else {
      c.items.forEach(i => i.inspeccion = 'Na');
    }
    this.guardarBorrador();
  }

  // ------------------------------------------------------------ progreso

  categoriaCompleta(c: Categoria): boolean {
    return c.items.every(i => !!i.inspeccion);
  }

  respondidos(v: Vehiculo): number {
    return v.inspeccion.filter(i => !!i.inspeccion).length;
  }

  malos(v: Vehiculo): number {
    return v.inspeccion.filter(i => i.inspeccion === 'Malo').length;
  }

  progreso(v: Vehiculo): number {
    return v.inspeccion.length ? Math.round(this.respondidos(v) / v.inspeccion.length * 100) : 0;
  }

  contar(c: Categoria) {
    return { hechos: c.items.filter(i => !!i.inspeccion).length, malos: c.items.filter(i => i.inspeccion === 'Malo').length };
  }

  private pendientesDe(v: Vehiculo): number {
    return v.inspeccion.filter(i => this.original.get(i.id) !== i.inspeccion).length;
  }

  get pendientes(): number {
    return this.vehiculos.reduce((n, v) => n + this.pendientesDe(v), 0);
  }

  // ------------------------------------------------------------ guardar: 1 llamada por vehículo

  guardar(despues?: () => void) {
    const v = this.seleccionado;
    if (!v) { despues?.(); return; }
    const cambios = v.inspeccion
      .filter(i => this.original.get(i.id) !== i.inspeccion)
      .map(i => ({ id: i.id, inspeccion: i.inspeccion }));
    if (!cambios.length) { despues?.(); return; }

    this.guardando = true;
    this.permisoVehiculoService.guardarInspeccion(v.permiso_vehiculo_id, cambios).subscribe({
      next: () => {
        this.guardando = false;
        cambios.forEach(c => this.original.set(c.id, c.inspeccion));
        this.limpiarBorrador(v.permiso_vehiculo_id);
        this.messageService.add({ severity: 'success', summary: 'Inspección guardada', detail: `${v.placa}: ${cambios.length} ${cambios.length === 1 ? 'cambio' : 'cambios'}` });
        despues?.();
      },
      error: (err) => {
        this.guardando = false;
        this.messageService.add({ severity: 'error', summary: 'No se pudo guardar', detail: this.mensajeError(err, 'Sus cambios siguen en este equipo') });
      }
    });
  }

  descartar() {
    const v = this.seleccionado;
    if (!v) { return; }
    v.inspeccion.forEach(i => i.inspeccion = this.original.get(i.id) ?? null);
    this.limpiarBorrador(v.permiso_vehiculo_id);
  }

  // ------------------------------------------------------------ agregar / quitar vehículo

  get flotaDisponible(): any[] {
    const usados = new Set(this.vehiculos.map(v => v.vehiculo_id));
    return this.flota.filter(f => !usados.has(Number(f.vehiculo_id)));
  }

  abrirDialogo() {
    this.nuevo = { vehiculo: null, conductor_id: this.conductores.length === 1 ? this.conductores[0].id : null, kilometraje: null };
    this.dialogo = true;
  }

  get kmMenorAlUltimo(): boolean {
    const ult = this.nuevo.vehiculo?.ultimo_km;
    return !!ult && !!this.nuevo.kilometraje && this.nuevo.kilometraje < ult;
  }

  get nuevoValido(): boolean {
    return !!this.nuevo.vehiculo && !!this.nuevo.conductor_id && !!this.nuevo.kilometraje && this.nuevo.kilometraje > 0;
  }

  agregarVehiculo() {
    if (!this.nuevoValido || this.agregando) { return; }
    const enviar = () => {
      this.agregando = true;
      this.permisoVehiculoService.permisoVehiculoSave({
        permiso_id: this.idPermiso,
        vehiculo_id: this.nuevo.vehiculo.vehiculo_id,
        conductor_id: this.nuevo.conductor_id,
        kilometraje: this.nuevo.kilometraje
      }).subscribe({
        next: (resp: any) => {
          this.agregando = false;
          this.dialogo = false;
          this.messageService.add({ severity: 'success', summary: 'Vehículo agregado', detail: this.nuevo.vehiculo.vehiculo_placa });
          this.cargar(resp?.response?.permiso_vehiculo_id);
        },
        error: (err) => {
          this.agregando = false;
          this.messageService.add({ severity: 'error', summary: 'No se pudo agregar', detail: this.mensajeError(err, 'Error de conexión') });
        }
      });
    };

    if (!this.kmMenorAlUltimo) { enviar(); return; }
    this.confirmationService.confirm({
      header: 'Kilometraje menor al anterior',
      message: `El último kilometraje registrado de <b>${this.nuevo.vehiculo.vehiculo_placa}</b> es <b>${this.nuevo.vehiculo.ultimo_km}</b>. ¿Confirma <b>${this.nuevo.kilometraje}</b>?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, es correcto',
      rejectLabel: 'Corregir',
      rejectButtonStyleClass: 'p-button-text',
      accept: enviar
    });
  }

  confirmarQuitar(v: Vehiculo, ev: Event) {
    ev.stopPropagation();
    this.confirmationService.confirm({
      header: 'Quitar vehículo',
      message: `¿Quitar <b>${v.placa}</b> del permiso? Su inspección dejará de aparecer en el permiso.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, quitar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () => {
        this.eliminando = v.permiso_vehiculo_id;
        this.permisoVehiculoService.eliminar(v.permiso_vehiculo_id).subscribe({
          next: () => {
            this.eliminando = null;
            this.limpiarBorrador(v.permiso_vehiculo_id);
            v.inspeccion.forEach(i => this.original.delete(i.id));
            this.vehiculos = this.vehiculos.filter(x => x !== v);
            if (this.seleccionado === v) { this.seleccionar(this.vehiculos[0] || null, true); }
            this.messageService.add({ severity: 'success', summary: 'Vehículo quitado', detail: v.placa });
          },
          error: (err) => {
            this.eliminando = null;
            this.messageService.add({ severity: 'error', summary: 'No se pudo quitar', detail: this.mensajeError(err, 'Error de conexión') });
          }
        });
      }
    });
  }

  volver() {
    const ir = () => this.router.navigate(['/dashboard/permisoTrabajo', this.idPermiso, 'permiso']);
    if (!this.pendientes) { ir(); return; }
    this.confirmationService.confirm({
      header: 'Cambios sin guardar',
      message: `Tiene <b>${this.pendientes}</b> cambios sin guardar. ¿Guardarlos antes de salir?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Guardar y salir',
      rejectLabel: 'Salir sin guardar',
      rejectButtonStyleClass: 'p-button-text p-button-danger',
      accept: () => this.guardar(ir),
      reject: () => { this.vehiculos.forEach(v => this.limpiarBorrador(v.permiso_vehiculo_id)); ir(); }
    });
  }

  trackItem(_: number, i: ItemInspeccion) { return i.id; }
  trackVeh(_: number, v: Vehiculo) { return v.permiso_vehiculo_id; }

  // ------------------------------------------------------------ borrador local por vehículo

  private clave(id: number) { return `inspveh_${id}`; }

  private guardarBorrador() {
    const v = this.seleccionado;
    if (!v) { return; }
    const json: Record<number, Valor> = {};
    v.inspeccion.forEach(i => { if (this.original.get(i.id) !== i.inspeccion) { json[i.id] = i.inspeccion; } });
    try {
      Object.keys(json).length ? localStorage.setItem(this.clave(v.permiso_vehiculo_id), JSON.stringify(json))
                               : localStorage.removeItem(this.clave(v.permiso_vehiculo_id));
    } catch { }
  }

  private aplicarBorrador(id: number, items: ItemInspeccion[]) {
    if (!this.editable) { return; }
    let b: Record<string, Valor> = {};
    try { b = JSON.parse(localStorage.getItem(this.clave(id)) || '{}'); } catch { }
    items.forEach(i => { if (i.id in b) { i.inspeccion = b[i.id]; } });
  }

  private limpiarBorrador(id: number) {
    try { localStorage.removeItem(this.clave(id)); } catch { }
  }

  private mensajeError(err: any, defecto: string): string {
    const r = err?.error?.response;
    return typeof r === 'string' ? r : defecto;
  }
}
