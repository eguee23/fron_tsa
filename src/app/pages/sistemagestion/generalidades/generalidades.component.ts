import { Component, OnInit } from '@angular/core';
import { MessageService } from 'primeng/api';
import { SistemaGestionService } from '../../../services/sistema-gestion.service';

interface Generalidad { id_generalidades: number; nombre: string; item: string | null; activo: boolean; }
interface TipoGeneralidad {
  tipo: string; descripcion: string; total: number; activas: number; items: string[]; generalidades: Generalidad[];
}

const ICONOS: Record<string, string> = {
  'EPP': 'mdi mdi-account-alert',
  'EPCC': 'mdi mdi-security',
  'Herramientas': 'mdi mdi-wrench',
  'Condición Actual': 'mdi mdi-heart-pulse',
  'MOTOCICLETA': 'mdi mdi-motorbike',
  'CAMIONETA': 'mdi mdi-car'
};

const AYUDA: Record<string, string> = {
  'EPP': 'Elementos que el trabajador verifica antes de iniciar. El grupo es opcional.',
  'EPCC': 'Equipos para trabajo en alturas. El grupo es opcional.',
  'Herramientas': 'Herramientas disponibles para la labor. Use grupos para kits (p. ej. Kit Empalmería).',
  'Condición Actual': 'Preguntas de salud que responde cada trabajador. Si responde "Sí", el permiso requiere validación.',
  'MOTOCICLETA': 'Ítems de la inspección preoperacional. El grupo es la sección del formulario (Luces, Seguridad…).',
  'CAMIONETA': 'Ítems de la inspección preoperacional. El grupo es la sección del formulario (Motor, Luces…).'
};

@Component({
  selector: 'app-generalidades',
  templateUrl: './generalidades.component.html',
  styleUrls: ['./generalidades.component.css'],
  providers: [MessageService]
})
export class GeneralidadesComponent implements OnInit {

  tipos: TipoGeneralidad[] = [];
  puedeEditar = false;
  cargando = true;
  seleccion = '';
  filtro = '';
  verInactivas = false;

  dialogo = false;
  editando: Generalidad | null = null;
  form = { nombre: '', item: '' };
  guardando = false;

  constructor(private sg: SistemaGestionService, private messages: MessageService) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar() {
    this.sg.generalidadesCatalogo().subscribe({
      next: (r: any) => {
        this.tipos = r.tipos;
        this.puedeEditar = r.puede_editar;
        if (!this.seleccion && this.tipos.length) { this.seleccion = this.tipos[0].tipo; }
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.error('No se pudo cargar el catálogo'); }
    });
  }

  icono(tipo: string): string { return ICONOS[tipo] || 'mdi mdi-format-list-bulleted'; }
  ayuda(tipo: string): string { return AYUDA[tipo] || ''; }

  get actual(): TipoGeneralidad | undefined { return this.tipos.find(t => t.tipo === this.seleccion); }

  get esCondicion(): boolean { return this.seleccion === 'Condición Actual'; }
  get grupoObligatorio(): boolean { return this.seleccion === 'MOTOCICLETA' || this.seleccion === 'CAMIONETA'; }

  get inactivasOcultas(): number { return this.actual ? this.actual.generalidades.filter(g => !g.activo).length : 0; }

  /** Generalidades del tipo, agrupadas por item (sección) */
  get grupos(): { item: string; lista: Generalidad[] }[] {
    if (!this.actual) { return []; }
    const f = this.normalizar(this.filtro);
    const mapa = new Map<string, Generalidad[]>();
    this.actual.generalidades
      .filter(g => (this.verInactivas || g.activo) && (!f || this.normalizar(g.nombre + ' ' + (g.item || '')).includes(f)))
      .forEach(g => {
        const k = this.esCondicion ? 'Preguntas' : (g.item || 'Sin grupo');
        if (!mapa.has(k)) { mapa.set(k, []); }
        mapa.get(k)!.push(g);
      });
    return Array.from(mapa.entries())
      .sort(([a], [b]) => a === 'Sin grupo' ? 1 : b === 'Sin grupo' ? -1 : a.localeCompare(b))
      .map(([item, lista]) => ({ item, lista }));
  }

  porGrupo = (_: number, g: { item: string }) => g.item;
  porItem = (_: number, g: Generalidad) => g.id_generalidades;

  // ------------------------------------------------------------ edición

  nueva(item = '') {
    this.editando = null;
    this.form = { nombre: '', item: item === 'Sin grupo' ? '' : item };
    this.dialogo = true;
  }

  editar(g: Generalidad) {
    this.editando = g;
    this.form = { nombre: g.nombre, item: g.item || '' };
    this.dialogo = true;
  }

  get formValido(): boolean {
    const n = this.form.nombre.trim().length;
    const i = this.form.item.trim().length;
    return n >= 2 && n <= 75 && i <= 45 && (!this.grupoObligatorio || i >= 2);
  }

  guardar() {
    if (!this.formValido || !this.actual) { return; }
    this.guardando = true;
    const datos = { nombre: this.form.nombre.trim(), item: this.esCondicion ? 'Preguntas' : (this.form.item.trim() || null) };
    const peticion = this.editando
      ? this.sg.generalidadesActualizar(this.editando.id_generalidades, datos)
      : this.sg.generalidadesSave({ ...datos, tipo: this.actual.tipo });

    peticion.subscribe({
      next: () => {
        this.guardando = false;
        this.dialogo = false;
        this.ok(this.editando ? 'Actualizada' : 'Agregada', this.editando ? '' : 'Ya aparece en los permisos nuevos');
        this.cargar();
      },
      error: e => { this.guardando = false; this.error('No se pudo guardar', e); }
    });
  }

  cambiarEstado(g: Generalidad) {
    const activo = !g.activo;
    this.sg.generalidadesEstado(g.id_generalidades, activo).subscribe({
      next: () => {
        g.activo = activo;
        if (this.actual) { this.actual.activas += activo ? 1 : -1; }
        this.ok(activo ? 'Activada' : 'Desactivada', activo ? '' : 'No aparecerá en permisos nuevos');
      },
      error: e => this.error('No se pudo cambiar el estado', e)
    });
  }

  // ------------------------------------------------------------ helpers

  private normalizar(t: string): string {
    return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }

  private ok(summary: string, detail = '') { this.messages.add({ severity: 'success', summary, detail }); }

  private error(summary: string, err?: any) {
    const r = err?.error?.response;
    this.messages.add({ severity: 'error', summary, detail: typeof r === 'string' ? r : 'Intente de nuevo', life: 6000 });
  }
}
