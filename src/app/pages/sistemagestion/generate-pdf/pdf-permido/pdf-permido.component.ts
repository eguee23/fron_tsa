import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { Observable } from 'rxjs';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';

type TipoPdf = 'permiso' | 'preoperacional';

interface Documento {
  tipo: TipoPdf;
  titulo: string;
  descripcion: string;
  icono: string;
  archivo: string;
}

@Component({
  selector: 'app-pdf-permido',
  templateUrl: './pdf-permido.component.html',
  styleUrls: ['./pdf-permido.component.css'],
  providers: [MessageService]
})
export class PdfPermidoComponent implements OnInit, OnDestroy {

  readonly documentos: Documento[] = [
    { tipo: 'permiso', titulo: 'Permiso de trabajo en alturas', icono: 'pi-file',
      descripcion: 'Trabajadores, listas de chequeo, condición de salud, AST y firmas de aprobación.', archivo: 'Permiso_trabajo' },
    { tipo: 'preoperacional', titulo: 'Inspección preoperacional', icono: 'pi-car',
      descripcion: 'Datos del vehículo, conductor, kilometraje y estado de cada elemento inspeccionado.', archivo: 'Preoperacional' }
  ];

  readonly id: string;
  activo: TipoPdf = 'permiso';
  cargando: TipoPdf | null = null;
  descargando: TipoPdf | null = null;
  error = '';

  vista: SafeResourceUrl | null = null;
  private urlVista: string | null = null;
  private cache = new Map<TipoPdf, Blob>();

  constructor(route: ActivatedRoute,
              private sg: SistemaGestionService,
              private sanitizer: DomSanitizer,
              private messages: MessageService) {
    this.id = route.snapshot.params['id'];
  }

  ngOnInit(): void {
    this.ver('permiso');
  }

  ngOnDestroy(): void {
    this.liberarVista();
  }

  ver(tipo: TipoPdf) {
    this.activo = tipo;
    this.error = '';
    this.obtener(tipo, 'cargando', blob => {
      this.liberarVista();
      this.urlVista = URL.createObjectURL(blob);
      this.vista = this.sanitizer.bypassSecurityTrustResourceUrl(this.urlVista + '#view=FitH');
    });
  }

  descargar(tipo: TipoPdf) {
    const doc = this.documentos.find(d => d.tipo === tipo)!;
    this.obtener(tipo, 'descargando', blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${doc.archivo}_${this.id}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  abrirEnPestana() {
    if (this.urlVista) { window.open(this.urlVista, '_blank', 'noopener'); }
  }

  private obtener(tipo: TipoPdf, estado: 'cargando' | 'descargando', ok: (b: Blob) => void) {
    const enCache = this.cache.get(tipo);
    if (enCache) { ok(enCache); return; }
    this[estado] = tipo;
    const peticion: Observable<Blob> = tipo === 'permiso'
      ? this.sg.generate_pdf_permiso(this.id)
      : this.sg.generate_pdf_preoperacional(this.id);
    peticion.subscribe({
      next: blob => {
        this[estado] = null;
        this.cache.set(tipo, blob);
        ok(blob);
      },
      error: async e => {
        this[estado] = null;
        const msg = await this.mensajeError(e);
        if (estado === 'cargando') { this.error = msg; this.vista = null; }
        this.messages.add({ severity: 'error', summary: 'No se pudo generar el PDF', detail: msg });
      }
    });
  }

  /** Con responseType 'blob' el cuerpo de error también llega como Blob con JSON */
  private async mensajeError(e: any): Promise<string> {
    try {
      if (e?.error instanceof Blob) {
        const r = JSON.parse(await e.error.text())?.response;
        if (typeof r === 'string') { return r; }
      }
    } catch { /* sin cuerpo legible */ }
    return 'Intente de nuevo en unos segundos.';
  }

  private liberarVista() {
    if (this.urlVista) { URL.revokeObjectURL(this.urlVista); }
    this.urlVista = null;
  }
}
