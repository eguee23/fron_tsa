import { CargarUsuarios } from './../interfaces/cargar-usuarios.interface';
import { Injectable } from '@angular/core';
import { RegisterForm } from '../interfaces/register-form.interface';
import { environment } from 'src/environments/environment';
import { HttpClient } from '@angular/common/http';
import { map , catchError , tap} from 'rxjs/operators';
import { of, Observable } from 'rxjs';
import { Usuario } from '../models/usuario.model';
import { IRole } from '../interfaces/role.interface';
import { Rol } from '../models/role.model';
const base_url = environment.base_url;
//const base_url = '/repositories/backend_jwt_3_slim/public/';
@Injectable({
  providedIn: 'root'
})
export class UsuariosService {
 

  constructor(private http:HttpClient ) { }

 

  register(user:RegisterForm){
    
    return this.http.post(`${base_url}auth/register` , user );

  }

  get headers()
  {
    return {}
  }
  private transformarUsuarios(resultado: any[]):Usuario[]
  {
    return resultado.map(
      user => new Usuario(user.user, user.email, '',user.id,user.marca,user.active,user.url_img,
      user.role,user.created_at,user.updated_at,user.id_empresa)
    )
    /*return resultado.map(
      /*user => new Usuario(
        user.user, user.email, '',user.id,user.marca,user.active,user.url_img,
        user.role,user.created_at,user.updated_at
      )*/
      //console.log(user)
    //)
  }

  List(desde:number = 0){
    const url = `${base_url}usuarios/list/${desde}`;
     return this.http.get<CargarUsuarios>( url )
     .pipe(
       map( resp => {
         const usuarios = resp.response.usuarios.map( 
           user => new Usuario(
           user.user, user.email, '',user.id,user.marca,user.active,user.url_img,
           user.role,user.created_at,user.updated_at,user.id_empresa
         ));
         return {
           total: resp.response.total,
           usuarios
         };
       }
        )
     );
  }
  findByName(letras:string = '')
  {
    const url = `${base_url}usuarios/findByName/${letras}`;
    return this.http.get<any[]>(url )
    .pipe(
        map( (resp:any) => {
           //console.log(resp.response)
          return this.transformarUsuarios(resp.response)
        })
    );
  }
  //buscar por empresa y nombre
  findByNameAndEmpresa(data:any)
  {
    return this.http.post(`${base_url}usuarios/findnameempresa` , data );
  }

  deleteById(usuario:Usuario)
  {
    const url = `${base_url}usuarios/delete/${usuario.id}`;

    return this.http.delete(url );
  }

  findByRole()
  {
    const url = `${base_url}roles/list`;
    return this.http.get<IRole>(url)
    .pipe(
      map( resp => {
        const roles = resp.response.roles.map(
          rol => new Rol(rol.role)
        );
        return roles
      })
    );
  }

  updateUser(user:Usuario)
  {
    
    return this.http.patch(`${base_url}usuarios/edit/${user.id}` , user );
  }

  // ---------------------------------------------------------------- perfil propio (/usuarios/me)
  miPerfil()
  {
    return this.http.get<any>(`${base_url}usuarios/me`).pipe(map(r => r.response));
  }
  cambiarMiPassword(actual:string , nueva:string)
  {
    return this.http.patch<any>(`${base_url}usuarios/me/password` , { actual, nueva });
  }
  actualizarMiContacto(celular:string)
  {
    return this.http.patch<any>(`${base_url}usuarios/me/contacto` , { celular }).pipe(map(r => r.response));
  }
  cambiarMiImagen(imagen:File)
  {
    const formData = new FormData();
    formData.append("img" , imagen);
    return this.http.post<any>(`${base_url}usuarios/me/imagen` , formData).pipe(map(r => r.response));
  }
  generarMiLlave()
  {
    return this.http.post<any>(`${base_url}usuarios/me/llave` , {}).pipe(map(r => r.response));
  }
  miTelegram(accion:'enlace' | 'comprobar' | 'desvincular')
  {
    return this.http.post<any>(`${base_url}usuarios/me/telegram/${accion}` , {}).pipe(map(r => r.response));
  }

  findKeyById(user:Usuario)
  {
    return this.http.get(`${base_url}usuarios/findKeyById/${user.id}` );
  }

  generateKeyElectronica(user:Usuario)
  {
    return this.http.get(`${base_url}usuarios/firmaElectronica/generate/${user.id}` );
  }

  updatedPassword(usuario:Usuario , password:string)
  {
    const data = {
      password : password
    } 
    return this.http.patch(`${base_url}usuarios/updatedPassword/${usuario.id}` , data );
  }

  findByIdempresa(id_empresa:any)
  {
    return this.http.get(`${base_url}usuarios/findByIdempresa/${id_empresa}`  );
  }

//recuperar datospersonales
  getfindByIdDatosPersonales(id:any){
    return this.http.get(`${base_url}usuarios/datospersonales/findbyid/${id}`);
  }

  ///guardardatospersonales

  saveDatosPersonales(datos:any)
  {
      return this.http.post(`${base_url}usuarios/datospersonales/save` , datos);
  }
  //actualizar
  updatedDatosPersonales(datos:any)
  {
    return this.http.patch(`${base_url}usuarios/datospersonales/updated/${datos.id}` , datos );
  }

  changeImage(imagen:any , idUser:any)
  {
    const formData = new FormData();

    formData.append("img" , imagen);
    formData.append("id_usuario" , idUser);

    return this.http.post(`${base_url}usuarios/imagen/update` , formData);
  }

  actualizarUser(user:any){
    return this.http.patch(`${base_url}usuarios/updatedUser/${user.id}` , user);
  }
  
}
