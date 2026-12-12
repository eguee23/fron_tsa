import { Component, OnInit } from '@angular/core';
import { MessageService } from 'primeng/api';
import Swal from 'sweetalert2';
import { TelegramConfig, TelegramLog, TelegramService, TelegramUsuario } from '../services/telegram.service';

@Component({
  selector: 'app-telegram-panel',
  templateUrl: './telegram-panel.component.html',
  styleUrls: ['./telegram-panel.component.css'],
  providers: [MessageService]
})
export class TelegramPanelComponent implements OnInit {

  readonly variables = ['{usuario}', '{codigo}', '{permiso}', '{minutos}', '{empresa}'];

  config: TelegramConfig | null = null;
  usuarios: TelegramUsuario[] = [];
  historial: TelegramLog[] = [];

  // formulario del bot
  token = '';
  verToken = false;
  activo = false;
  plantilla = '';
  probando = false;
  guardando = false;
  botProbado: { username: string; nombre: string } | null = null;

  // usuarios
  filtro = '';
  cargandoUsuarios = false;
  sincronizando = false;
  ocupado = new Set<number>();

  // diálogos
  enlaceDialogo: { usuario: TelegramUsuario; enlace: string; expira: string } | null = null;
  manualDialogo: TelegramUsuario | null = null;
  chatIdManual = '';
  vinculandoManual = false;

  cargandoHistorial = false;

  constructor(private telegram: TelegramService, private messages: MessageService) { }

  ngOnInit(): void {
    this.cargarConfig();
    this.cargarUsuarios();
  }

  // ------------------------------------------------------------------ bot

  cargarConfig() {
    this.telegram.getConfig().subscribe({
      next: c => this.aplicarConfig(c),
      error: e => this.error('No se pudo cargar la configuración', e)
    });
  }

  private aplicarConfig(c: TelegramConfig) {
    this.config = c;
    this.activo = c.activo;
    this.plantilla = c.plantilla;
    this.token = '';
  }

  probar() {
    this.probando = true;
    this.telegram.probar(this.token.trim() || undefined).subscribe({
      next: bot => {
        this.probando = false;
        this.botProbado = bot;
        this.ok('Conexión correcta', `Bot @${bot.username}`);
      },
      error: e => { this.probando = false; this.botProbado = null; this.error('Telegram rechazó el token', e); }
    });
  }

  guardar() {
    if (!this.plantilla.includes('{codigo}')) {
      this.messages.add({ severity: 'warn', summary: 'Plantilla incompleta', detail: 'Debe incluir {codigo}' });
      return;
    }
    this.guardando = true;
    this.telegram.saveConfig({ bot_token: this.token.trim() || undefined, activo: this.activo, plantilla: this.plantilla }).subscribe({
      next: c => {
        this.guardando = false;
        this.aplicarConfig(c);
        this.ok('Configuración guardada', c.activo ? 'Los códigos de firma se enviarán también por Telegram' : 'Envío por Telegram desactivado');
        this.cargarUsuarios();
      },
      error: e => { this.guardando = false; this.error('No se pudo guardar', e); }
    });
  }

  insertarVariable(v: string, area: HTMLTextAreaElement) {
    const ini = area.selectionStart ?? this.plantilla.length;
    const fin = area.selectionEnd ?? this.plantilla.length;
    this.plantilla = this.plantilla.slice(0, ini) + v + this.plantilla.slice(fin);
    setTimeout(() => { area.focus(); area.setSelectionRange(ini + v.length, ini + v.length); });
  }

  restaurarPlantilla() {
    if (this.config) { this.plantilla = this.config.plantilla_defecto; }
  }

  /** Vista previa aproximada de cómo se verá en Telegram (Angular sanitiza el HTML) */
  get vistaPrevia(): string {
    const ejemplo: Record<string, string> = {
      '{usuario}': 'Juan Pérez', '{codigo}': 'a1b2c3', '{permiso}': '1234', '{minutos}': '2', '{empresa}': 'Mi empresa'
    };
    let html = this.plantilla || '';
    Object.keys(ejemplo).forEach(k => html = html.split(k).join(ejemplo[k]));
    return html.replace(/\n/g, '<br>');
  }

  get tokenCambiado(): boolean { return this.token.trim().length > 0; }

  // -------------------------------------------------------------- usuarios

  cargarUsuarios() {
    this.cargandoUsuarios = true;
    this.telegram.usuarios().subscribe({
      next: u => { this.usuarios = u; this.cargandoUsuarios = false; },
      error: e => { this.cargandoUsuarios = false; this.error('No se pudo cargar los usuarios', e); }
    });
  }

  get usuariosFiltrados(): TelegramUsuario[] {
    const f = this.filtro.trim().toLowerCase();
    if (!f) { return this.usuarios; }
    return this.usuarios.filter(u =>
      [u.user, u.email, u.telegram_username, u.telegram_nombre].some(x => (x || '').toLowerCase().includes(f)));
  }

  get totalVinculados(): number { return this.usuarios.filter(u => u.vinculado).length; }
  get totalPendientes(): number { return this.usuarios.filter(u => u.enlace_pendiente).length; }

  sincronizar() {
    this.sincronizando = true;
    this.telegram.sincronizar().subscribe({
      next: r => {
        this.sincronizando = false;
        if (r.vinculados.length) {
          this.ok(`${r.vinculados.length} usuario(s) vinculado(s)`, r.vinculados.join(', '));
        } else {
          this.messages.add({ severity: 'info', summary: 'Sin vínculos nuevos', detail: 'Nadie ha abierto un enlace desde la última sincronización' });
        }
        this.cargarUsuarios();
      },
      error: e => { this.sincronizando = false; this.error('No se pudo sincronizar', e); }
    });
  }

  generarEnlace(u: TelegramUsuario) {
    this.ocupado.add(u.id);
    this.telegram.generarEnlace(u.id).subscribe({
      next: r => {
        this.ocupado.delete(u.id);
        this.enlaceDialogo = { usuario: u, enlace: r.enlace, expira: r.expira };
        u.enlace_pendiente = true; u.enlace = r.enlace; u.enlace_expira = r.expira;
      },
      error: e => { this.ocupado.delete(u.id); this.error('No se pudo generar el enlace', e); }
    });
  }

  verEnlace(u: TelegramUsuario) {
    if (u.enlace && u.enlace_expira) {
      this.enlaceDialogo = { usuario: u, enlace: u.enlace, expira: u.enlace_expira };
    }
  }

  copiar(texto: string) {
    navigator.clipboard?.writeText(texto).then(
      () => this.ok('Copiado', 'Envíe el enlace al usuario'),
      () => this.messages.add({ severity: 'warn', summary: 'No se pudo copiar', detail: 'Seleccione y copie el enlace manualmente' })
    );
  }

  get mensajeWhatsapp(): string {
    if (!this.enlaceDialogo) { return ''; }
    const texto = `Hola ${this.enlaceDialogo.usuario.user}, abre este enlace y pulsa "Iniciar" para recibir por Telegram tus códigos de firma: ${this.enlaceDialogo.enlace}`;
    return `https://wa.me/?text=${encodeURIComponent(texto)}`;
  }

  abrirManual(u: TelegramUsuario) {
    this.manualDialogo = u;
    this.chatIdManual = '';
  }

  vincularManual() {
    const u = this.manualDialogo;
    if (!u || !/^\d{3,15}$/.test(this.chatIdManual.trim())) { return; }
    this.vinculandoManual = true;
    this.telegram.vincular(u.id, this.chatIdManual.trim()).subscribe({
      next: () => {
        this.vinculandoManual = false;
        this.manualDialogo = null;
        this.ok('Vinculado', `${u.user} recibió un mensaje de confirmación`);
        this.cargarUsuarios();
      },
      error: e => { this.vinculandoManual = false; this.error('No se pudo vincular', e); }
    });
  }

  prueba(u: TelegramUsuario) {
    this.ocupado.add(u.id);
    this.telegram.prueba(u.id).subscribe({
      next: () => { this.ocupado.delete(u.id); this.ok('Mensaje de prueba enviado', `Revise el Telegram de ${u.user}`); },
      error: e => { this.ocupado.delete(u.id); this.error('No se pudo enviar', e); }
    });
  }

  desvincular(u: TelegramUsuario) {
    Swal.fire({
      title: `¿Desvincular a ${u.user}?`,
      text: 'Dejará de recibir los códigos de firma por Telegram. Seguirá recibiéndolos por correo.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Desvincular',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626'
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.ocupado.add(u.id);
      this.telegram.desvincular(u.id).subscribe({
        next: () => { this.ocupado.delete(u.id); this.ok('Desvinculado', u.user); this.cargarUsuarios(); },
        error: e => { this.ocupado.delete(u.id); this.error('No se pudo desvincular', e); }
      });
    });
  }

  // ------------------------------------------------------------- historial

  onTab(index: number) {
    if (index === 2) { this.cargarHistorial(); }
  }

  cargarHistorial() {
    this.cargandoHistorial = true;
    this.telegram.historial().subscribe({
      next: h => { this.historial = h; this.cargandoHistorial = false; },
      error: e => { this.cargandoHistorial = false; this.error('No se pudo cargar el historial', e); }
    });
  }

  tipoTexto(t: string): string {
    return ({ token_firma: 'Código de firma', prueba: 'Prueba', vinculacion: 'Vinculación' } as Record<string, string>)[t] || t;
  }

  // --------------------------------------------------------------- helpers

  private ok(summary: string, detail: string) {
    this.messages.add({ severity: 'success', summary, detail });
  }

  private error(summary: string, err: any) {
    const r = err?.error?.response;
    this.messages.add({ severity: 'error', summary, detail: typeof r === 'string' ? r : 'Intente de nuevo', life: 6000 });
  }
}
