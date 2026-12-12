import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Subscription } from 'rxjs';
import { PermisoService } from '../services/permiso.service';

type Vista = 'cargando' | 'formulario' | 'pendiente' | 'error';
type Respuesta = 'Si' | 'No';

interface Pregunta {
  id_empleado_aptitud: number;
  nombre: string;
  respuesta: Respuesta | null;
}

@Component({
  selector: 'app-permiso-preguntas',
  templateUrl: './permiso-preguntas.component.html',
  styleUrls: ['./permiso-preguntas.component.css'],
  providers: [MessageService]
})
export class PermisoPreguntasComponent implements OnInit, OnDestroy {

  vista: Vista = 'cargando';
  permiso: any;
  permisoAptitud: any;
  preguntas: Pregunta[] = [];

  enviando = false;
  intentoEnviar = false;

  private sub?: Subscription;

  constructor(
    private activatedRouter: ActivatedRoute,
    private _messageService: MessageService,
    private _permisoService: PermisoService,
    private _router: Router
  ) { }

  ngOnInit(): void {
    this.sub = this.activatedRouter.data.subscribe(({ permiso }) => {
      this.permiso = permiso;
      this.cargar();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  // ------------------------------------------------------------ carga

  cargar() {
    this.vista = 'cargando';
    this._permisoService.init_aptitud(this.permiso.id_permiso).subscribe({
      next: (resp: any) => {
        const data = resp.response;
        this.permisoAptitud = data.permiso_aptitud;

        switch (this.permisoAptitud.estado) {
          case 'APROVED':
            this.irAlPermiso();
            break;
          case 'PENDING':
            this.limpiarBorrador();
            this.vista = 'pendiente';
            break;
          default:
            this.preguntas = this.aplicarBorrador(data.empleado_aptitud || []);
            this.vista = 'formulario';
        }
      },
      error: () => this.vista = 'error'
    });
  }

  // ------------------------------------------------------------ respuestas (solo en memoria + borrador local)

  responder(pregunta: Pregunta, respuesta: Respuesta) {
    if (this.enviando) { return; }
    pregunta.respuesta = respuesta;
    this.guardarBorrador();
  }

  get respondidas(): number {
    return this.preguntas.filter(p => p.respuesta).length;
  }

  get progreso(): number {
    return this.preguntas.length ? Math.round(this.respondidas / this.preguntas.length * 100) : 0;
  }

  get completo(): boolean {
    return this.preguntas.length > 0 && this.respondidas === this.preguntas.length;
  }

  get conAnomalias(): number {
    return this.preguntas.filter(p => p.respuesta === 'Si').length;
  }

  // ------------------------------------------------------------ envío único

  continuar() {
    this.intentoEnviar = true;

    if (!this.completo) {
      const faltan = this.preguntas.length - this.respondidas;
      this._messageService.add({
        severity: 'warn', summary: 'Faltan respuestas',
        detail: `Responda ${faltan === 1 ? 'la pregunta pendiente' : 'las ' + faltan + ' preguntas pendientes'}`
      });
      this.irAPrimeraPendiente();
      return;
    }

    const respuestas = this.preguntas.map(p => ({
      id_empleado_aptitud: p.id_empleado_aptitud,
      respuesta: p.respuesta as Respuesta
    }));

    this.enviando = true;
    this._permisoService.responder_aptitud(this.permisoAptitud.id_permiso_aptitud, respuestas).subscribe({
      next: (resp: any) => {
        this.enviando = false;
        this.limpiarBorrador();

        if (resp.response === 'APROVED') {
          this.irAlPermiso();
        } else {
          this.vista = 'pendiente';
        }
      },
      error: (err) => {
        this.enviando = false;
        const detalle = typeof err?.error?.response === 'string' ? err.error.response : 'Sus respuestas siguen guardadas en este equipo. Intente de nuevo.';
        this._messageService.add({ severity: 'error', summary: 'No se pudo enviar', detail: detalle });
      }
    });
  }

  irAlPermiso() {
    this._router.navigate(['/dashboard/permisoTrabajo', this.permiso.id_permiso, 'permiso']);
  }

  volver() {
    this._router.navigate(['/dashboard/permisoTrabajo']);
  }

  trackById(_: number, p: Pregunta) {
    return p.id_empleado_aptitud;
  }

  private irAPrimeraPendiente() {
    const pendiente = this.preguntas.find(p => !p.respuesta);
    if (!pendiente) { return; }
    setTimeout(() => document.getElementById('preg-' + pendiente.id_empleado_aptitud)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  // ------------------------------------------------------------ borrador en localStorage
  // Si se recarga la página o se pierde la conexión, no se pierden las respuestas.

  private get claveBorrador(): string {
    return `aptitud_${this.permisoAptitud?.id_permiso_aptitud}`;
  }

  private guardarBorrador() {
    const json: Record<number, Respuesta> = {};
    this.preguntas.forEach(p => { if (p.respuesta) { json[p.id_empleado_aptitud] = p.respuesta; } });
    try { localStorage.setItem(this.claveBorrador, JSON.stringify(json)); } catch { /* almacenamiento lleno o bloqueado */ }
  }

  private aplicarBorrador(lista: any[]): Pregunta[] {
    let borrador: Record<number, Respuesta> = {};
    try { borrador = JSON.parse(localStorage.getItem(this.claveBorrador) || '{}'); } catch { borrador = {}; }

    return lista.map(p => ({
      id_empleado_aptitud: Number(p.id_empleado_aptitud),
      nombre: p.nombre,
      respuesta: borrador[p.id_empleado_aptitud] || p.respuesta || null
    }));
  }

  private limpiarBorrador() {
    try { localStorage.removeItem(this.claveBorrador); } catch { }
  }
}
