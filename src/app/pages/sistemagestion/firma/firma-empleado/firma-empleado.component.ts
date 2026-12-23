import { Component, ElementRef, OnDestroy, OnInit, QueryList, ViewChildren } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { interval, Subscription } from 'rxjs';
import { PermisoService } from '../../permisos/services/permiso.service';

type Paso = 'revisar' | 'codigo' | 'firmado';

interface Pendiente { tipo: string; detalle: string; }

@Component({
  selector: 'app-firma-empleado',
  templateUrl: './firma-empleado.component.html',
  styleUrls: ['./firma-empleado.component.css'],
  providers: [MessageService]
})
export class FirmaEmpleadoComponent implements OnInit, OnDestroy {

  idPermiso = 0;
  data: any = null;
  cargando = true;
  errorCarga = '';

  paso: Paso = 'revisar';
  enviando = false;
  firmando = false;
  reFirmar = false;

  readonly LARGO = 6;
  digitos: string[] = Array(this.LARGO).fill('');
  errorCodigo = '';

  segundos = 0;            // vigencia del código
  private reloj?: Subscription;
  private subs = new Subscription();

  /** Secciones del resumen abiertas */
  abiertas = new Set<string>(['pre']);

  @ViewChildren('celda') celdas!: QueryList<ElementRef<HTMLInputElement>>;

  /** A dónde ir para resolver cada pendiente */
  private readonly rutas: Record<string, string> = {
    'EPP': 'elementos-epp', 'EPCC': 'elementos-epp', 'Herramientas': 'elementos-epp',
    'Peligros': 'permisoPeligros', 'Inspección': 'permisoInspeccion'
  };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private permisoService: PermisoService,
    private messageService: MessageService
  ) { }

  ngOnInit(): void {
    this.subs.add(this.route.paramMap.subscribe(p => {
      this.idPermiso = Number(p.get('id')) || 0;
      this.cargar();
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.reloj?.unsubscribe();
  }

  // ------------------------------------------------------------ carga: 1 llamada

  cargar() {
    this.cargando = !this.data;
    this.errorCarga = '';
    this.permisoService.firmaPanel(this.idPermiso).subscribe({
      next: (resp: any) => {
        this.data = resp.response;
        this.cargando = false;
        if (this.paso !== 'codigo') {
          this.paso = this.data.firmado && !this.reFirmar ? 'firmado' : 'revisar';
        }
      },
      error: (err) => {
        this.cargando = false;
        this.errorCarga = this.mensaje(err, 'No se pudo cargar la información del permiso');
      }
    });
  }

  // ------------------------------------------------------------ estado

  get abierto(): boolean { return this.data?.permiso?.estado == 1; }
  get pendientes(): Pendiente[] { return this.data?.pendientes || []; }
  get puedeFirmar(): boolean { return this.abierto && this.data?.es_integrante && !this.pendientes.length; }

  get firmados(): number { return (this.data?.integrantes || []).filter((i: any) => i.firmado).length; }
  get total(): number { return (this.data?.integrantes || []).length; }

  get preoperacionalPorTipo(): { tipo: string, items: any[] }[] {
    const mapa = new Map<string, any[]>();
    (this.data?.preoperacional || []).forEach((p: any) => {
      if (!mapa.has(p.tipo)) { mapa.set(p.tipo, []); }
      mapa.get(p.tipo)!.push(p);
    });
    return Array.from(mapa.entries()).map(([tipo, items]) => ({ tipo, items }));
  }

  rutaDe(p: Pendiente): string | null {
    const r = this.rutas[p.tipo];
    return r ? `/dashboard/${r}/${this.idPermiso}/add` : null;
  }

  alternar(seccion: string) {
    this.abiertas.has(seccion) ? this.abiertas.delete(seccion) : this.abiertas.add(seccion);
  }

  iniciales(n: string): string {
    return (n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  }

  // ------------------------------------------------------------ paso 2: código

  canales: string[] = ['correo'];

  get canalesTexto(): string {
    const destinos: string[] = [];
    if (this.canales.includes('correo')) { destinos.push(this.data?.email || 'su correo'); }
    if (this.canales.includes('telegram')) { destinos.push('su Telegram'); }
    return destinos.join(' y ');
  }

  enviarCodigo() {
    if (!this.puedeFirmar || this.enviando) { return; }
    this.enviando = true;
    this.permisoService.firmaEnviarCodigo(this.idPermiso).subscribe({
      next: (resp: any) => {
        this.enviando = false;
        const r = resp?.response;
        this.canales = Array.isArray(r?.canales) ? r.canales : ['correo'];
        if (r?.telegram_error) {
          this.messageService.add({ severity: 'warn', summary: 'No llegó a Telegram', detail: r.telegram_error });
        }
        this.paso = 'codigo';
        this.digitos = Array(this.LARGO).fill('');
        this.errorCodigo = '';
        this.iniciarReloj();
        setTimeout(() => this.enfocar(0));
      },
      error: (err) => {
        this.enviando = false;
        // 422: el backend devuelve la lista de requisitos pendientes
        if (err?.status === 422 && Array.isArray(err.error?.response)) {
          this.data.pendientes = err.error.response.map((e: any) => ({ tipo: e.tipo, detalle: e.value }));
          this.messageService.add({ severity: 'warn', summary: 'Requisitos pendientes', detail: 'Complete lo indicado antes de firmar' });
        } else {
          this.messageService.add({ severity: 'error', summary: 'No se pudo enviar el código', detail: this.mensaje(err, 'Intente de nuevo') });
        }
      }
    });
  }

  private iniciarReloj() {
    this.reloj?.unsubscribe();
    this.segundos = 300;
    this.reloj = interval(1000).subscribe(() => {
      this.segundos--;
      if (this.segundos <= 0) { this.reloj?.unsubscribe(); }
    });
  }

  get relojTexto(): string {
    const m = Math.floor(this.segundos / 60);
    const s = String(this.segundos % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  get codigo(): string { return this.digitos.join(''); }
  get codigoCompleto(): boolean { return this.codigo.length === this.LARGO; }

  onDigito(i: number, ev: Event) {
    const input = ev.target as HTMLInputElement;
    const limpio = input.value.toLowerCase().replace(/[^0-9a-f]/g, '');
    if (limpio.length > 1) {           // pegó o autocompletó varios caracteres
      this.repartir(limpio, i);
      return;
    }
    this.digitos[i] = limpio;
    input.value = limpio;
    this.errorCodigo = '';
    if (limpio && i < this.LARGO - 1) { this.enfocar(i + 1); }
    if (this.codigoCompleto) { this.firmar(); }
  }

  onTecla(i: number, ev: KeyboardEvent) {
    if (ev.key === 'Backspace' && !this.digitos[i] && i > 0) {
      this.digitos[i - 1] = '';
      this.enfocar(i - 1);
      ev.preventDefault();
    } else if (ev.key === 'ArrowLeft' && i > 0) {
      this.enfocar(i - 1);
    } else if (ev.key === 'ArrowRight' && i < this.LARGO - 1) {
      this.enfocar(i + 1);
    } else if (ev.key === 'Enter' && this.codigoCompleto) {
      this.firmar();
    }
  }

  onPegar(ev: ClipboardEvent) {
    const texto = (ev.clipboardData?.getData('text') || '').toLowerCase().replace(/[^0-9a-f]/g, '');
    if (!texto) { return; }
    ev.preventDefault();
    this.repartir(texto, 0);
  }

  private repartir(texto: string, desde: number) {
    texto.slice(0, this.LARGO - desde).split('').forEach((c, k) => this.digitos[desde + k] = c);
    this.errorCodigo = '';
    const siguiente = Math.min(desde + texto.length, this.LARGO - 1);
    setTimeout(() => this.enfocar(siguiente));
    if (this.codigoCompleto) { this.firmar(); }
  }

  private enfocar(i: number) {
    const el = this.celdas?.get(i)?.nativeElement;
    el?.focus();
    el?.select();
  }

  // ------------------------------------------------------------ paso 3: firmar (código + firma en 1 llamada)

  firmar() {
    if (!this.codigoCompleto || this.firmando) { return; }
    if (this.segundos <= 0) { this.errorCodigo = 'El código expiró. Solicite uno nuevo.'; return; }

    this.firmando = true;
    this.permisoService.firmaFirmar(this.idPermiso, this.codigo).subscribe({
      next: () => {
        this.firmando = false;
        this.reloj?.unsubscribe();
        this.reFirmar = false;
        this.paso = 'firmado';
        this.cargar();
      },
      error: (err) => {
        this.firmando = false;
        this.errorCodigo = this.mensaje(err, 'No se pudo firmar');
        this.digitos = Array(this.LARGO).fill('');
        setTimeout(() => this.enfocar(0));
      }
    });
  }

  cancelarCodigo() {
    this.reloj?.unsubscribe();
    this.paso = this.data?.firmado && !this.reFirmar ? 'firmado' : 'revisar';
  }

  volverAFirmar() {
    this.reFirmar = true;
    this.paso = 'revisar';
  }

  volver() {
    this.router.navigate(['/dashboard/permisoTrabajo', this.idPermiso, 'permiso']);
  }

  private mensaje(err: any, defecto: string): string {
    const r = err?.error?.response;
    return typeof r === 'string' ? r : defecto;
  }
}
