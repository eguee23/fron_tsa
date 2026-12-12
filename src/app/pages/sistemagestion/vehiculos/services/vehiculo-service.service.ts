import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from 'src/environments/environment';
import { Select } from '../../common/select-models';
import {map , tap} from 'rxjs/operators';
import { VehiculoQuery } from 'src/app/components/moto-svg/vehiculoQuery.model';
import { Observable } from 'rxjs';
const url_base = environment.base_url;

export interface DiaKm {
  fecha: string; lectura: number; recorrido: number | null; anomalia: 'retroceso' | 'salto' | null; decima: boolean;
  permisos: string[]; lugares: string[]; conductores: string[]; hallazgos: string[];
}
export interface ReporteKm {
  vehiculo: { vehiculo_id: number; placa: string; tipo: string };
  desde: string; hasta: string; dias: DiaKm[]; km_total: number; dias_uso: number; anomalias: number;
  promedio_dia: number; umbral_dia: number; lectura_inicial: number | null; lectura_final: number | null;
  max_dia: { fecha: string; km: number } | null; sin_lectura: string[];
}
export interface FilaFlota {
  vehiculo_id: number; placa: string; tipo: string; marca: string; km: number; usos: number; dias_uso: number;
  conductores: string[]; hallazgos: number; anomalias: number; lectura_final: number | null;
}
export interface ResumenFlota {
  desde: string; hasta: string; vehiculos: FilaFlota[];
  totales: { km: number; usos: number; hallazgos: number; anomalias: number; usados: number; vehiculos: number };
}
//const url_base = '/repositories/backend_jwt_3_slim/public/';

@Injectable({
  providedIn: 'root'
})
export class VehiculoServiceService {

  private headers = new HttpHeaders().set('X-Skip-Loading', 'true');
  private options = { headers: this.headers };

  constructor(private http:HttpClient) { }
 
 

  vehiculoList(id_empresa: number)
  {
    return this.http.get(`${url_base}seguridad/vehiculo/listFindByEmpresa/${id_empresa}`  );
  }

  save(vehiculo:any)
  {
    return this.http.post(`${url_base}seguridad/vehiculo/save` , vehiculo  );
  }

  updated(vehiculo:any)
  {
     
    return this.http.patch(`${url_base}seguridad/vehiculo/updated/${vehiculo.vehiculo_id}` , vehiculo  );
  }

  delete(id_vehiculo:any)
  {
    return this.http.delete(`${url_base}seguridad/vehiculo/delete/${id_vehiculo}`  );
  }

  findById(id:any)
  {
    return this.http.get(`${url_base}seguridad/vehiculo/findById/${id}`  );
  }

  usuarioSelect(id:number)
  {
    return this.http.get(`${url_base}usuarios/findByIdempresa/${id}`  )
              .pipe(
                map( (resp:any) => {
                  const usuarios = resp.response.map(
                    (usuario: { id: string | null | undefined; user: string | null | undefined; })  => new Select(usuario.id , usuario.user));

                    return usuarios;
                })
              )
  }

  listDocumentoTipo(data:any)
  {
      return this.http.post(`${url_base}seguridad/documento/findByTipo` , data  );
  }

  findByEmpresaAndPlaca(data:any)
  {
    return this.http.post<any>(`${url_base}seguridad/vehiculo/findByEmpresaAndPlaca` , data , this.options )
    .pipe(
       map(resp => {
          const vehiculos = resp.response.map(
            (vehiculo: {
              id_empresa?: string;
              vehiculo_color?: string;
              vehiculo_cilindraje?: string; 
              vehiculo_id?: string; 
              vehiculo_placa?: string; 
              vehiculo_tipo?: string; 
          }) => 
            new VehiculoQuery(vehiculo.vehiculo_id ,vehiculo.vehiculo_tipo ,vehiculo.id_empresa  , vehiculo.vehiculo_placa , (vehiculo.vehiculo_placa+' | '+vehiculo.vehiculo_tipo+' | '+vehiculo.vehiculo_cilindraje+' cc | '+vehiculo.vehiculo_color))
          );

          return vehiculos;
       })
    );
  }

  disctGeneralidades(item:any)
  {
    return this.http.get(`${url_base}seguridad/vehiculoGeneralidades/disctItem/${item}`  );
  }

  findByNameGeneralidadesVehiculos(item:any)
  {
    return this.http.post(`${url_base}seguridad/vehiculoGeneralidades/findByNameGeneralidadesVehiculos` , item  );
  }

  editVehiculoGeneralides(item:any)
  {
    return this.http.patch(`${url_base}seguridad/vehiculoGeneralidades/editInspeccion/${item.vehiculo_generalidades_id}` , item  );
  }
  editDisctTrailer(item:any)
  {
    return this.http.patch(`${url_base}seguridad/vehiculoGeneralidades/editDisctTrailer/${item.id_vehiculo}` , item);
  }


  deletePermisosVehiculos(item:any)
  {
    return this.http.delete(`${url_base}seguridad/permisosVehiculos/delete/${item.permiso_vehiculo_id}`  );
  }


  //buscar empleados para manejar por permiso de trabajo
  

  /** Detalle diario de kilometraje de un vehículo */
  reporte_kilometraje(data:{vehiculo_id:number; initial:string; finally:string}):Observable<ReporteKm>
  {
    const params = new HttpParams()
              .set("initial" , data.initial)
              .set("finally" , data.finally)
              .set("vehiculo_id" , String(data.vehiculo_id));

    return this.http.get<any>(`${url_base}seguridad/reportes/kilometros` , {params}).pipe(map(r => r.response));
  }

  /** Resumen de uso de toda la flota en un rango */
  resumen_flota(desde:string , hasta:string):Observable<ResumenFlota>
  {
    const params = new HttpParams().set("desde" , desde).set("hasta" , hasta);
    return this.http.get<any>(`${url_base}seguridad/reportes/vehiculos/resumen` , {params}).pipe(map(r => r.response));
  }

  /** Vehículos usados en los permisos de un día */
  reporte_permiso_vehiculos(fecha:string):Observable<any[]>
  {
    const params = new HttpParams().set("fecha" , fecha);
    return this.http.get<any>(`${url_base}seguridad/reportes/vehiculos` , {params}).pipe(map(r => r.response));
  }
}
