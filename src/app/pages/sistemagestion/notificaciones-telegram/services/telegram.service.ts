import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';

const url = `${environment.base_url}seguridad/telegram`;

export interface TelegramConfig {
  configurado: boolean;
  activo: boolean;
  bot_username: string | null;
  bot_enlace: string | null;
  token_oculto: string | null;
  plantilla: string;
  plantilla_defecto: string;
}

export interface TelegramUsuario {
  id: number;
  user: string;
  email: string;
  role: string;
  active: any;
  vinculado: boolean;
  telegram_username: string | null;
  telegram_nombre: string | null;
  vinculado_at: string | null;
  enlace_pendiente: boolean;
  enlace: string | null;
  enlace_expira: string | null;
}

export interface TelegramLog {
  id: number;
  user: string | null;
  tipo: 'token_firma' | 'prueba' | 'vinculacion';
  id_permiso: number | null;
  estado: 'enviado' | 'error';
  detalle: string | null;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class TelegramService {

  constructor(private http: HttpClient) { }

  private r<T>(o: Observable<any>): Observable<T> {
    return o.pipe(map((resp: any) => resp.response as T));
  }

  getConfig() { return this.r<TelegramConfig>(this.http.get(`${url}/config`)); }

  saveConfig(data: { bot_token?: string; activo: boolean; plantilla: string }) {
    return this.r<TelegramConfig>(this.http.post(`${url}/config`, data));
  }

  probar(bot_token?: string) {
    return this.r<{ username: string; nombre: string; enlace: string }>(this.http.post(`${url}/probar`, { bot_token }));
  }

  usuarios() { return this.r<TelegramUsuario[]>(this.http.get(`${url}/usuarios`)); }

  generarEnlace(id: number) {
    return this.r<{ enlace: string; expira: string }>(this.http.post(`${url}/usuarios/${id}/enlace`, {}));
  }

  vincular(id: number, chat_id: string) { return this.r<string>(this.http.post(`${url}/usuarios/${id}/vincular`, { chat_id })); }

  desvincular(id: number) { return this.r<string>(this.http.delete(`${url}/usuarios/${id}`)); }

  prueba(id: number) { return this.r<string>(this.http.post(`${url}/usuarios/${id}/prueba`, {})); }

  sincronizar() { return this.r<{ vinculados: string[]; ignorados: number }>(this.http.post(`${url}/sincronizar`, {})); }

  historial() { return this.r<TelegramLog[]>(this.http.get(`${url}/historial`)); }
}
