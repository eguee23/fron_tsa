import { Component, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import Swal from 'sweetalert2';
import { AuthService } from 'src/app/auth/auth.service';
import { ClasificacionItem, ControlItem, PeligroItem, PeligrosService } from '../../../services/peligros.service';

@Component({
  selector: 'app-peligros',
  templateUrl: './peligros.component.html',
  styleUrls: ['./peligros.component.css'],
  providers: [MessageService]
})
export class PeligrosComponent implements OnInit {

  clasificaciones: ClasificacionItem[] = [];
  puedeEditar = false;
  esAdmin = false;
  cargando = true;

  /** 0 = todas */
  seleccion = 0;
  filtro = '';
  verInactivos = false;
  abiertos = new Set<number>();

  // diálogo de peligro
  dialogoPeligro = false;
  editando: PeligroItem | null = null;
  guardando = false;
  formPeligro = this.fb.group({
    nombre: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(75)]],
    id_clasificacion: [null as number | null, Validators.required],
    consecuencias: ['', [Validators.required, Validators.maxLength(500)]]
  });

  // diálogo de clasificación
  dialogoClasificacion = false;
  clasificacionEditando: ClasificacionItem | null = null;
  nombreClasificacion = '';

  // controles en línea
  nuevoControl: Record<number, string> = {};
  controlEditando: ControlItem | null = null;
  textoControl = '';

  constructor(private fb: FormBuilder,
              private peligrosService: PeligrosService,
              private authService: AuthService,
              private messages: MessageService) { }

  ngOnInit(): void {
    this.esAdmin = this.authService.usuario?.role === 'ADMIN_ADMIN';
    this.cargar();
  }

  cargar() {
    this.peligrosService.catalogo().subscribe({
      next: c => {
        this.clasificaciones = c.clasificaciones;
        this.puedeEditar = c.puede_editar;
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.error('No se pudo cargar el catálogo'); }
    });
  }

  // ------------------------------------------------------------ listado

  get clasificacionActual(): ClasificacionItem | undefined {
    return this.clasificaciones.find(c => c.id_clasificacion === this.seleccion);
  }

  get totalPeligros(): number {
    return this.clasificaciones.reduce((t, c) => t + c.peligros.filter(p => p.activo).length, 0);
  }

  activos(c: ClasificacionItem): number { return c.peligros.filter(p => p.activo).length; }

  get peligrosVisibles(): { clasificacion: ClasificacionItem; peligros: PeligroItem[] }[] {
    const f = this.normalizar(this.filtro);
    const fuente = this.seleccion ? this.clasificaciones.filter(c => c.id_clasificacion === this.seleccion) : this.clasificaciones;
    return fuente
      .map(c => ({
        clasificacion: c,
        peligros: c.peligros.filter(p =>
          (this.verInactivos || p.activo) &&
          (!f || this.normalizar(p.nombre + ' ' + p.consecuencias + ' ' + p.controles.map(x => x.nombre).join(' ')).includes(f)))
      }))
      .filter(g => g.peligros.length > 0);
  }

  get inactivosOcultos(): number {
    const fuente = this.seleccion ? this.clasificaciones.filter(c => c.id_clasificacion === this.seleccion) : this.clasificaciones;
    return fuente.reduce((t, c) => t + c.peligros.filter(p => !p.activo).length, 0);
  }

  porGrupo = (_: number, g: { clasificacion: ClasificacionItem }) => g.clasificacion.id_clasificacion;
  porPeligro = (_: number, p: PeligroItem) => p.id_peligro;
  porControl = (_: number, c: ControlItem) => c.id_control;

  alternar(p: PeligroItem) {
    this.abiertos.has(p.id_peligro) ? this.abiertos.delete(p.id_peligro) : this.abiertos.add(p.id_peligro);
  }

  // ------------------------------------------------------------ peligro

  nuevoPeligro() {
    this.editando = null;
    this.formPeligro.reset({ nombre: '', consecuencias: '', id_clasificacion: this.seleccion || null });
    this.dialogoPeligro = true;
  }

  editarPeligro(p: PeligroItem) {
    this.editando = p;
    this.formPeligro.reset({ nombre: p.nombre, consecuencias: p.consecuencias, id_clasificacion: p.id_clasificacion });
    this.dialogoPeligro = true;
  }

  guardarPeligro() {
    if (this.formPeligro.invalid) { this.formPeligro.markAllAsTouched(); return; }
    this.guardando = true;
    const datos = this.formPeligro.value;
    const peticion = this.editando
      ? this.peligrosService.actualizarPeligro(this.editando.id_peligro, datos)
      : this.peligrosService.savePeligro(datos as any);

    peticion.subscribe({
      next: () => {
        this.guardando = false;
        this.dialogoPeligro = false;
        this.ok(this.editando ? 'Peligro actualizado' : 'Peligro creado');
        this.cargar();
      },
      error: e => { this.guardando = false; this.error('No se pudo guardar', e); }
    });
  }

  cambiarEstado(p: PeligroItem) {
    const activo = !p.activo;
    this.peligrosService.estadoPeligro(p.id_peligro, activo).subscribe({
      next: () => { p.activo = activo; this.ok(activo ? 'Peligro activado' : 'Peligro desactivado', activo ? '' : 'Ya no aparecerá en permisos nuevos'); },
      error: e => this.error('No se pudo cambiar el estado', e)
    });
  }

  eliminarPeligro(p: PeligroItem) {
    Swal.fire({
      icon: 'warning',
      title: `¿Eliminar "${p.nombre}"?`,
      text: 'Se eliminarán también sus controles.',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626'
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.peligrosService.deletePeligro(p as any).subscribe({
        next: () => { this.ok('Peligro eliminado'); this.cargar(); },
        error: e => this.error('No se pudo eliminar', e)
      });
    });
  }

  // ------------------------------------------------------------ controles

  agregarControl(p: PeligroItem) {
    const nombre = (this.nuevoControl[p.id_peligro] || '').trim();
    if (nombre.length < 3) { return; }
    this.peligrosService.saveControl({ id_peligro: p.id_peligro, nombre }).subscribe({
      next: (r: any) => {
        p.controles.push(r.response);
        this.nuevoControl[p.id_peligro] = '';
      },
      error: e => this.error('No se pudo agregar el control', e)
    });
  }

  editarControl(c: ControlItem) {
    this.controlEditando = c;
    this.textoControl = c.nombre;
  }

  guardarControl() {
    const c = this.controlEditando;
    const nombre = this.textoControl.trim();
    if (!c || nombre.length < 3) { return; }
    this.peligrosService.actualizarControl(c.id_control, nombre).subscribe({
      next: () => { c.nombre = nombre; this.controlEditando = null; },
      error: e => this.error('No se pudo actualizar el control', e)
    });
  }

  eliminarControl(p: PeligroItem, c: ControlItem) {
    this.peligrosService.deleteControl(c.id_control).subscribe({
      next: () => p.controles = p.controles.filter(x => x.id_control !== c.id_control),
      error: e => this.error('No se pudo eliminar el control', e)
    });
  }

  // ------------------------------------------------------------ clasificaciones

  nuevaClasificacion() {
    this.clasificacionEditando = null;
    this.nombreClasificacion = '';
    this.dialogoClasificacion = true;
  }

  renombrarClasificacion(c: ClasificacionItem) {
    this.clasificacionEditando = c;
    this.nombreClasificacion = c.nombre;
    this.dialogoClasificacion = true;
  }

  guardarClasificacion() {
    const nombre = this.nombreClasificacion.trim();
    if (nombre.length < 3) { return; }
    const c = this.clasificacionEditando;
    const peticion = c
      ? this.peligrosService.actualizarClasificacion(c.id_clasificacion, nombre)
      : this.peligrosService.saveClasificacion({ nombre });
    peticion.subscribe({
      next: () => { this.dialogoClasificacion = false; this.ok(c ? 'Clasificación renombrada' : 'Clasificación creada'); this.cargar(); },
      error: e => this.error('No se pudo guardar', e)
    });
  }

  eliminarClasificacion(c: ClasificacionItem) {
    this.peligrosService.eliminarClasificacion(c.id_clasificacion).subscribe({
      next: () => { this.dialogoClasificacion = false; this.seleccion = 0; this.ok('Clasificación eliminada'); this.cargar(); },
      error: e => this.error('No se pudo eliminar', e)
    });
  }

  // ------------------------------------------------------------ helpers

  invalido(campo: string): boolean {
    const c = this.formPeligro.get(campo);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  private normalizar(t: string): string {
    return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }

  private ok(summary: string, detail = '') {
    this.messages.add({ severity: 'success', summary, detail });
  }

  private error(summary: string, err?: any) {
    const r = err?.error?.response;
    this.messages.add({ severity: 'error', summary, detail: typeof r === 'string' ? r : 'Intente de nuevo', life: 6000 });
  }
}
