import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from 'src/environments/environment';

//const url_base = '/repositories/backend_jwt_3_slim/public/';
const url_base = environment.base_url;
@Injectable({
  providedIn: 'root'
})
export class PermisoVehiculoService {

  constructor(private http:HttpClient) { }
 

  findByPermiso(permiso:number)
  {
     
    return this.http.get<any>(`${url_base}seguridad/permisosVehiculos/findByPermiso/${permiso}` );
  }

  permisoVehiculoSave(permiso:any)
  {
    return this.http.post(`${url_base}seguridad/permisosVehiculos/save` , permiso );


  }
  

  /** Todo lo de la pantalla de inspección en una llamada */
  panel(permiso_id:number)
  {
    return this.http.post<any>(`${url_base}seguridad/permisosVehiculos/panel` , { permiso_id });
  }

  /** Guarda todos los cambios de inspección de un vehículo juntos */
  guardarInspeccion(permiso_vehiculo_id:number , items:{id:number , inspeccion:string|null}[])
  {
    return this.http.post<any>(`${url_base}seguridad/permisosVehiculos/inspeccion/guardar` , { permiso_vehiculo_id , items });
  }

  eliminar(permiso_vehiculo_id:number)
  {
    return this.http.delete<any>(`${url_base}seguridad/permisosVehiculos/delete/${permiso_vehiculo_id}`);
  }

  getListEmpleadoActivePermiso(idPermiso:any)
  {
    return this.http.get(`${url_base}seguridad/permisosEmpleados/active/${idPermiso}`);
  }

  
  
 
}
