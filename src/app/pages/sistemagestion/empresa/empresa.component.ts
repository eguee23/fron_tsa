import { Component, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';

/** Dígito de verificación DIAN (mismo cálculo que el backend) */
export function calcularDv(nit: string): number | null {
  const d = (nit || '').replace(/\D/g, '');
  if (!d) { return null; }
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const suma = d.split('').reverse().slice(0, pesos.length).reduce((t, c, i) => t + Number(c) * pesos[i], 0);
  const r = suma % 11;
  return r > 1 ? 11 - r : r;
}

@Component({
  selector: 'app-empresa',
  templateUrl: './empresa.component.html',
  styleUrls: ['./empresa.component.css'],
  providers: [MessageService]
})
export class EmpresaComponent implements OnInit {

  empresas: any[] = [];
  seleccionada: any = null;
  cargando = true;
  guardando = false;
  passwordConfigurada = false;
  verPassword = false;
  seccion: 'datos' | 'correo' | 'plantilla' = 'datos';

  form = this.fb.group({
    id_empresa: [null as number | null],
    razon_social: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(75)]],
    nit: ['', [Validators.required, Validators.pattern(/^\d{5,15}$/)]],
    dv: ['', [Validators.required, Validators.pattern(/^\d$/)]],
    codigo_soporte: ['', [Validators.required, Validators.maxLength(10)]],
    logo: ['', [Validators.maxLength(75)]],
    direccion: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(75)]],
    prefijo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9-]{1,5}$/)]],
    host: ['', [Validators.maxLength(45)]],
    port: ['', [Validators.pattern(/^\d{0,5}$/)]],
    mail_send: ['', [Validators.email, Validators.maxLength(75)]],
    password: [''],
    html1: [''],
    html2: [''],
    html3: ['']
  });

  constructor(private fb: FormBuilder,
              private sg: SistemaGestionService,
              private sanitizer: DomSanitizer,
              private messages: MessageService) { }

  ngOnInit(): void {
    this.sg.empresaConfig().subscribe({
      next: lista => {
        this.empresas = lista;
        this.cargando = false;
        if (lista.length) { this.seleccionar(lista[0]); }
      },
      error: e => { this.cargando = false; this.error('No se pudo cargar la empresa', e); }
    });
  }

  seleccionar(e: any) {
    if (this.form.dirty && this.seleccionada && !confirm('Hay cambios sin guardar. ¿Descartarlos?')) { return; }
    this.seleccionada = e;
    this.passwordConfigurada = !!e.password_configurada;
    this.form.reset({ ...e, password: '' });
  }

  // ------------------------------------------------------------ NIT

  get dvCalculado(): number | null {
    const nit = this.form.value.nit || '';
    return /^\d{5,15}$/.test(nit) ? calcularDv(nit) : null;
  }

  get dvNoCoincide(): boolean {
    const dv = this.form.value.dv;
    return this.dvCalculado !== null && dv !== '' && dv !== null && Number(dv) !== this.dvCalculado;
  }

  usarDvCalculado() {
    if (this.dvCalculado !== null) {
      this.form.patchValue({ dv: String(this.dvCalculado) });
      this.form.markAsDirty();
    }
  }

  limpiarNit() {
    const limpio = (this.form.value.nit || '').replace(/\D/g, '');
    this.form.patchValue({ nit: limpio });
    if (!this.form.value.dv && this.dvCalculado !== null) { this.usarDvCalculado(); }
  }

  get nitFormateado(): string {
    const nit = (this.form.value.nit || '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return nit ? `${nit}-${this.form.value.dv ?? ''}` : '—';
  }

  get ejemploPermiso(): string {
    return `${(this.form.value.prefijo || 'PRE').toUpperCase()} 1234`;
  }

  get logoUrl(): string | null {
    const l = (this.form.value.logo || '').trim();
    return /^https?:\/\//i.test(l) ? l : null;
  }

  // ------------------------------------------------------------ plantilla

  /** Correo de ejemplo: html1 + nombre + html2 + código + html3 (igual que el backend) */
  get vistaPrevia(): SafeHtml {
    const v = this.form.value;
    const html = (v.html1 || '') + 'Juan Pérez' + (v.html2 || '') + 'a1b2c3' + (v.html3 || '');
    // Se muestra en un iframe con sandbox (sin scripts): es contenido del propio administrador
    return this.sanitizer.bypassSecurityTrustHtml(html || '<p style="font-family:sans-serif;color:#999;padding:1rem">Plantilla vacía</p>');
  }

  // ------------------------------------------------------------ guardar

  invalido(campo: string): boolean {
    const c = this.form.get(campo);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  get seccionConError(): Record<string, boolean> {
    const err = (cs: string[]) => cs.some(c => this.form.get(c)?.invalid) || false;
    return {
      datos: err(['razon_social', 'nit', 'dv', 'codigo_soporte', 'logo', 'direccion', 'prefijo']) || this.dvNoCoincide,
      correo: err(['host', 'port', 'mail_send']),
      plantilla: false
    };
  }

  guardar() {
    if (this.form.invalid || this.dvNoCoincide) {
      this.form.markAllAsTouched();
      this.seccion = this.seccionConError['datos'] ? 'datos' : 'correo';
      this.messages.add({ severity: 'warn', summary: 'Revise los campos marcados' });
      return;
    }
    this.guardando = true;
    const datos = { ...this.form.value, prefijo: (this.form.value.prefijo || '').toUpperCase() };
    this.sg.updatedEmpresa(datos).subscribe({
      next: () => {
        this.guardando = false;
        if (datos.password) { this.passwordConfigurada = true; }
        Object.assign(this.seleccionada, { ...datos, password: undefined, password_configurada: this.passwordConfigurada });
        this.form.reset({ ...this.seleccionada, password: '' });
        this.messages.add({ severity: 'success', summary: 'Empresa actualizada' });
      },
      error: e => { this.guardando = false; this.error('No se pudo guardar', e); }
    });
  }

  descartar() {
    if (this.seleccionada) { this.form.reset({ ...this.seleccionada, password: '' }); }
  }

  private error(summary: string, err?: any) {
    const r = err?.error?.response;
    this.messages.add({ severity: 'error', summary, detail: typeof r === 'string' ? r : 'Intente de nuevo', life: 7000 });
  }
}
