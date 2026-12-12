import { AuthService } from './../auth.service';
import { FormBuilder, Validators } from '@angular/forms';
import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ErrorHandlingService } from 'src/app/services/error-handling.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css'],
  providers: [MessageService]
})
export class LoginComponent {

  public viewPass = false;
  public cargando = false;
  public error = '';
  public readonly anio = new Date().getFullYear();

  // Solo se recuerda el correo (no es un secreto); la sesión vive en una cookie HttpOnly
  public formLogin = this.fb.group({
    email: [localStorage.getItem('email') || '', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    remember: [!!localStorage.getItem('email')]
  });

  constructor(private router: Router,
              private fb: FormBuilder,
              private authService: AuthService,
              private messageService: MessageService,
              private errorHandlingService: ErrorHandlingService) { }

  invalido(campo: string): boolean {
    const c = this.formLogin.get(campo);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  login() {
    this.error = '';
    if (this.formLogin.invalid) {
      this.formLogin.markAllAsTouched();
      return;
    }

    this.cargando = true;
    this.errorHandlingService.error = null;
    const { email, remember } = this.formLogin.value;

    this.authService.login(this.formLogin.value).subscribe({
      next: () => {
        remember ? localStorage.setItem('email', email) : localStorage.removeItem('email');
        this.router.navigateByUrl('/');
      },
      error: () => {
        this.cargando = false;
        this.formLogin.get('password')?.reset();
        const r = this.errorHandlingService.error?.error?.response;
        this.error = typeof r === 'string' ? this.traducir(r) : 'No fue posible conectar con el servidor. Intente de nuevo.';
      }
    });
  }

  private traducir(msg: string): string {
    const m = msg.toLowerCase();
    if (m.includes('credenciales')) { return 'Correo o contraseña incorrectos.'; }
    if (m.includes('inactivo')) { return 'Su usuario está inactivo. Contacte al administrador.'; }
    return msg;
  }
}
