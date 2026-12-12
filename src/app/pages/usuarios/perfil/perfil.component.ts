import { Component, OnInit } from '@angular/core';
import { MessageService } from 'primeng/api';
import { AuthService } from 'src/app/auth/auth.service';
import { UsuariosService } from 'src/app/services/usuarios.service';

const BASE_AVATAR = 'https://apps.internetinalambrico.com.co/Files/profile';

interface Perfil {
  usuario: { id: number; user: string; email: string; role: string; rol: string; url_img: string | null;
             empresa: string | null; creado: string | null; ultimo_ingreso: string | null };
  datos_personales: { tipo_documento: string; documento: string; cargo: string; celular: string | null } | null;
  firma: { tiene_llave: boolean; huella: string | null; cargos: string[]; pendientes: number };
  vehiculos: { vehiculo_id: number; vehiculo_placa: string; vehiculo_tipo: string; vehiculo_modelo: string;
               vehiculo_color: string; marca_nombre: string; soat_vence: string | null; tecno_vence: string | null }[];
  telegram: { habilitado: boolean; vinculado: boolean; usuario_telegram: string | null; vinculado_at: string | null; enlace: string | null };
}

@Component({
  selector: 'app-perfil',
  templateUrl: './perfil.component.html',
  styleUrls: ['./perfil.component.css'],
  providers: [MessageService]
})
export class PerfilComponent implements OnInit {

  perfil: Perfil | null = null;
  cargando = true;

  // avatar
  imgTemp: string | null = null;
  archivo: File | null = null;
  subiendo = false;

  // contacto
  editandoCelular = false;
  celular = '';

  // contraseña
  pass = { actual: '', nueva: '', confirmar: '' };
  verPass = false;
  cambiandoPass = false;

  // acciones
  generandoLlave = false;
  telegramOcupado = false;

  constructor(public auth: AuthService,
              private usuarios: UsuariosService,
              private messages: MessageService) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar() {
    this.usuarios.miPerfil().subscribe({
      next: p => { this.perfil = p; this.cargando = false; },
      error: e => { this.cargando = false; this.error('No se pudo cargar el perfil', e); }
    });
  }

  // ------------------------------------------------------------ cabecera

  get avatarUrl(): string | null {
    if (this.imgTemp) { return this.imgTemp; }
    const img = this.perfil?.usuario.url_img;
    return img && img !== 'default.png' ? `${BASE_AVATAR}/${img}` : null;
  }

  get iniciales(): string {
    return (this.perfil?.usuario.user || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  elegirImagen(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0];
    (ev.target as HTMLInputElement).value = '';
    if (!f) { return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      this.messages.add({ severity: 'warn', summary: 'Formato no permitido', detail: 'Use JPG, PNG o WEBP' });
      return;
    }
    if (f.size > 2 * 1024 * 1024) {
      this.messages.add({ severity: 'warn', summary: 'Imagen muy pesada', detail: 'Máximo 2 MB' });
      return;
    }
    this.archivo = f;
    const reader = new FileReader();
    reader.onload = () => this.imgTemp = reader.result as string;
    reader.readAsDataURL(f);
  }

  cancelarImagen() {
    this.archivo = null;
    this.imgTemp = null;
  }

  subirImagen() {
    if (!this.archivo || !this.perfil) { return; }
    this.subiendo = true;
    this.usuarios.cambiarMiImagen(this.archivo).subscribe({
      next: r => {
        this.subiendo = false;
        this.perfil!.usuario.url_img = r.url_img;
        if (this.auth.usuario) { this.auth.usuario.url_img = r.url_img; }   // refresca el avatar del encabezado
        this.archivo = null;
        this.imgTemp = null;
        this.ok('Foto actualizada');
      },
      error: e => { this.subiendo = false; this.error('No se pudo subir la foto', e); }
    });
  }

  // ------------------------------------------------------------ contacto

  editarCelular() {
    this.celular = this.perfil?.datos_personales?.celular || '';
    this.editandoCelular = true;
  }

  guardarCelular() {
    this.usuarios.actualizarMiContacto(this.celular).subscribe({
      next: r => {
        if (this.perfil?.datos_personales) { this.perfil.datos_personales.celular = r.celular; }
        this.editandoCelular = false;
        this.ok('Celular actualizado');
      },
      error: e => this.error('No se pudo actualizar', e)
    });
  }

  // ------------------------------------------------------------ contraseña

  /** Mismas reglas que el backend (PerfilController::validarPassword) */
  get reglas() {
    const n = this.pass.nueva;
    const local = (this.perfil?.usuario.email || '').split('@')[0].toLowerCase();
    return [
      { ok: n.length >= 10, texto: 'Al menos 10 caracteres' },
      { ok: /[A-Za-z]/.test(n) && /\d/.test(n), texto: 'Letras y números' },
      { ok: !!n && !(local.length >= 4 && n.toLowerCase().includes(local)), texto: 'No contiene su correo' },
      { ok: !!n && n === this.pass.confirmar, texto: 'La confirmación coincide' }
    ];
  }

  get fuerza(): { nivel: number; texto: string } {
    const n = this.pass.nueva;
    if (!n) { return { nivel: 0, texto: '' }; }
    let p = 0;
    if (n.length >= 10) { p++; }
    if (n.length >= 14) { p++; }
    if (/[a-z]/.test(n) && /[A-Z]/.test(n)) { p++; }
    if (/\d/.test(n) && /[^A-Za-z0-9]/.test(n)) { p++; }
    const nivel = Math.max(1, Math.min(4, p));
    return { nivel, texto: ['', 'Débil', 'Aceptable', 'Buena', 'Fuerte'][nivel] };
  }

  get passValida(): boolean {
    return !!this.pass.actual && this.reglas.every(r => r.ok);
  }

  /** Contraseña aleatoria con el generador criptográfico del navegador */
  generarPassword() {
    const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    const numeros = '23456789';
    const simbolos = '@#$%&*-_+=?';
    const todos = letras + numeros + simbolos;
    const rnd = (max: number) => {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] % max;
    };
    const chars = [letras[rnd(letras.length)], numeros[rnd(numeros.length)], simbolos[rnd(simbolos.length)]];
    while (chars.length < 16) { chars.push(todos[rnd(todos.length)]); }
    for (let i = chars.length - 1; i > 0; i--) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
    this.pass.nueva = this.pass.confirmar = chars.join('');
    this.verPass = true;
  }

  copiarPassword() {
    navigator.clipboard?.writeText(this.pass.nueva).then(() => this.ok('Contraseña copiada'));
  }

  cambiarPassword() {
    if (!this.passValida) { return; }
    this.cambiandoPass = true;
    this.usuarios.cambiarMiPassword(this.pass.actual, this.pass.nueva).subscribe({
      next: () => {
        this.cambiandoPass = false;
        this.pass = { actual: '', nueva: '', confirmar: '' };
        this.verPass = false;
        this.ok('Contraseña actualizada', 'Úsela la próxima vez que inicie sesión.');
      },
      error: e => { this.cambiandoPass = false; this.error('No se pudo cambiar la contraseña', e); }
    });
  }

  // ------------------------------------------------------------ firma

  generarLlave() {
    this.generandoLlave = true;
    this.usuarios.generarMiLlave().subscribe({
      next: f => { this.generandoLlave = false; if (this.perfil) { this.perfil.firma = f; } this.ok('Llave de firma creada', 'Ya puede firmar permisos electrónicamente.'); },
      error: e => { this.generandoLlave = false; this.error('No se pudo crear la llave', e); }
    });
  }

  // ------------------------------------------------------------ telegram

  telegram(accion: 'enlace' | 'comprobar' | 'desvincular') {
    this.telegramOcupado = true;
    this.usuarios.miTelegram(accion).subscribe({
      next: t => {
        this.telegramOcupado = false;
        if (this.perfil) { this.perfil.telegram = t; }
        if (accion === 'comprobar') {
          t.vinculado ? this.ok('Telegram vinculado', 'Recibirá ahí sus códigos de firma.')
                      : this.messages.add({ severity: 'info', summary: 'Aún no se detecta', detail: 'Abra el enlace y pulse "Iniciar" en Telegram.' });
        }
        if (accion === 'desvincular') { this.ok('Telegram desvinculado'); }
      },
      error: e => { this.telegramOcupado = false; this.error('No se pudo completar', e); }
    });
  }

  // ------------------------------------------------------------ vehículos

  readonly limiteVehiculos = 6;
  verTodosVehiculos = false;

  /** Primero los que tienen documentos vencidos o por vencer */
  get vehiculosVisibles() {
    const peso = (v: Perfil['vehiculos'][0]) => {
      const c = [this.estadoDoc(v.soat_vence).clase, this.estadoDoc(v.tecno_vence).clase];
      return c.includes('error') ? 0 : c.includes('aviso') ? 1 : 2;
    };
    const lista = [...(this.perfil?.vehiculos || [])].sort((a, b) => peso(a) - peso(b) || a.vehiculo_placa.localeCompare(b.vehiculo_placa));
    return this.verTodosVehiculos ? lista : lista.slice(0, this.limiteVehiculos);
  }

  estadoDoc(fecha: string | null): { clase: string; icono: string; texto: string } {
    if (!fecha) { return { clase: 'neutro', icono: 'pi-minus-circle', texto: 'Sin registro' }; }
    const dias = Math.floor((new Date(fecha + 'T00:00:00').getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
    if (dias < 0) { return { clase: 'error', icono: 'pi-times-circle', texto: 'Vencido' }; }
    if (dias <= 30) { return { clase: 'aviso', icono: 'pi-exclamation-triangle', texto: `Vence en ${dias} d` }; }
    return { clase: 'ok', icono: 'pi-check-circle', texto: 'Vigente' };
  }

  // ------------------------------------------------------------ helpers

  private ok(summary: string, detail = '') { this.messages.add({ severity: 'success', summary, detail, life: 5000 }); }

  private error(summary: string, err?: any) {
    const r = err?.error?.response;
    this.messages.add({ severity: 'error', summary, detail: typeof r === 'string' ? r : 'Intente de nuevo', life: 7000 });
  }
}
