import { Usuario } from 'src/app/models/usuario.model';
import { Login } from './../interfaces/login.interface';
import { environment } from './../../environments/environment';
import { RegisterForm } from './../interfaces/register-form.interface';
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { tap, map, catchError, finalize } from 'rxjs/operators';
import { Observable, of } from 'rxjs';
import { Router } from '@angular/router';
import { SidebarService } from '../services/sidebar.service';

const base_url = environment.base_url;

/** Claves que versiones anteriores guardaban en localStorage (se limpian al iniciar) */
const CLAVES_LEGADAS = ['jwt', 'abc', 'recor'];

/**
 * La sesión vive en una cookie HttpOnly que pone el backend: este servicio
 * NUNCA ve ni guarda el JWT. El usuario y el menú se mantienen solo en memoria
 * y se recuperan con GET auth/session al recargar la página.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {

  public usuario!: Usuario;

  /** Token de un solo uso para cambiar la contraseña (solo en memoria) */
  private resetToken: string | null = null;

  constructor(private http: HttpClient,
              private router: Router,
              private sidebarService: SidebarService) {
    CLAVES_LEGADAS.forEach(k => localStorage.removeItem(k));
  }

  private iniciarSesion(resp: any) {
    const { id, user, marca, active, email, url_img, role, created_at, updated_at, id_empresa } = resp.usuario[0];
    this.usuario = new Usuario(user, email, '', id, marca, active, url_img, role, created_at, updated_at, id_empresa);
    this.sidebarService.menu = resp.menu || [];
  }

  /** Lo usa el AuthGuard: ¿hay una sesión válida en la cookie? */
  validateToken(): Observable<boolean> {
    return this.http.get(`${base_url}auth/session`).pipe(
      tap((resp: any) => this.iniciarSesion(resp)),
      map(() => true),
      catchError(() => of(false))
    );
  }

  crear(formData: RegisterForm) {
    return this.http.post(`${base_url}auth/register`, formData);
  }

  login(formData: Login) {
    return this.http.post(`${base_url}auth/login`, formData).pipe(
      tap((resp: any) => this.iniciarSesion(resp))
    );
  }

  logout() {
    this.http.post(`${base_url}auth/logout`, {}).pipe(
      catchError(() => of(null)),
      finalize(() => {
        this.usuario = undefined as any;
        this.sidebarService.menu = [];
        this.router.navigateByUrl('/login');
      })
    ).subscribe();
  }

  recovery(data: { email: string }) {
    this.resetToken = null;
    return this.http.post(`${base_url}auth/recovery`, data);
  }

  validateTokenRecovey(data: { email: string; token: string }) {
    return this.http.post(`${base_url}auth/recoveryT/tokevalidate`, data).pipe(
      tap((resp: any) => this.resetToken = resp?.response?.reset_token || null)
    );
  }

  passwordNew(data: { password: string }) {
    return this.http.post(`${base_url}auth/recoveryP/newPassword`, {
      password: data.password,
      reset_token: this.resetToken
    }).pipe(
      tap(() => this.resetToken = null)
    );
  }
}
