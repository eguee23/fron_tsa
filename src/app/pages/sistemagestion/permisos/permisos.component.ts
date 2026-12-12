import { Component, OnInit } from '@angular/core'; 
import { FormBuilder } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { SistemaGestionService } from 'src/app/services/sistema-gestion.service';
import { AuthService } from 'src/app/auth/auth.service'; 
import { SGEmpleado } from 'src/app/models/sgEmpleado.model';
import Swal from 'sweetalert2';
import { SGPermisoActivo } from 'src/app/models/sgPermisoActivo.model'; 
import { ActivatedRoute, Router } from '@angular/router';
import { PermisoService } from './services/permiso.service';
@Component({
  selector: 'app-permisos',
  templateUrl: './permisos.component.html',
  styleUrls: ['./permisos.component.css'],
})
export class PermisosComponent implements OnInit {
  //componente app-moto-svg 
  public lugarTrabajo:string = '';

  public  sinPermisos:boolean = false;

  public index:number = 0; //inicio del accordion 
  public cargando:boolean = false;

 

  public permisosActivos:SGPermisoActivo = {
    id_permiso: '',
    fecha_inicio: '',
    hora_inicio: '',
    fecha_cierre: '',
    hora_cierre: '',
    lugar_de_trabajo: '',
    estado: '',
    prefijo: '',
    indicativo: 0,
    id_usuario: 0,
    id_empresa: 0,
    id_permiso_trabajo: 0,
    created_at: '',
    updated_at: ''
  } ;
  
  public pipe:DatePipe = new DatePipe('en-US');
  
  public listEmpleadoPermiso:any[] = [];

  //tabla empleados
  public modalEmpleados:boolean = true;
  public loading:boolean = false;
  public first:number = 0;
  public rows:number = 10;
  public listEmpleados:any[] = [];
 
   
  

   //public items card
   public items:any[] = [];

  constructor(private fb:FormBuilder , 
    private sistemaGestionService:SistemaGestionService , 
    private authService:AuthService ,  
    private permisoService:PermisoService,
    private route:Router , 
    private activatedRoute:ActivatedRoute) { }

  ngOnInit(): void {
     this.activatedRoute.data.subscribe(({permiso}) => {
      if(permiso)
      {
        this.permisosActivos = permiso;
        this.validarQueinCreoPermiso(permiso.id_usuario);
      }
     })
    //this.getListPermisoOpen(); 
    
  }

  //consultarpermiso para realizar ajuste
  public esCreador:boolean = false;

  public validarQueinCreoPermiso(usuario:any)
  {
    // == porque el id puede llegar como string o number
    this.esCreador = this.authService.usuario.id == usuario;
    const id = this.permisosActivos.id_permiso;

    const integrantes = {label:'Integrantes', descripcion:'Agregar y revisar el equipo de trabajo', url:'./assets/images/seguridad/add.png', link:'/dashboard/integrantes', idpermiso:id, router:'add'};
    const peligros    = {label:'Peligros', descripcion:'Identificar peligros y controles', url:'./assets/images/seguridad/peligro.png', link:'/dashboard/permisoPeligros', idpermiso:id, router:'add'};
    const preop       = {label:'Preoperacional', descripcion:'Revisar elementos y EPP', url:'./assets/images/seguridad/preoperacionl.png', link:'/dashboard/elementos-epp', idpermiso:id, router:'add'};
    const inspeccion  = {label:'Inspección', descripcion:'Inspección del sitio y equipos', url:'./assets/images/seguridad/inspeccion.png', link:'/dashboard/permisoInspeccion', idpermiso:id, router:'add'};
    const firma       = {label:'Firmar', descripcion:'Firmar el permiso de trabajo', url:'./assets/images/seguridad/firma.png', link:'/dashboard/firmas', idpermiso:id, router:'empleado'};

    this.items = this.esCreador
      ? [integrantes, peligros, preop, inspeccion, firma]
      : [preop, firma];
  }

  get estado(): {label:string, clase:string} {
    switch (String(this.permisosActivos.estado)) {
      case '1': return {label:'Abierto', clase:'abierto'};
      case '2': return {label:'Cerrado', clase:'cerrado'};
      case '0': return {label:'Anulado', clase:'anulado'};
      default:  return {label:'—', clase:'cerrado'};
    }
  }

  /** "2026-12-01" -> "01/12/2026" */
  formatoFecha(fecha:string): string {
    if (!fecha) { return ''; }
    const [y, m, d] = fecha.substring(0, 10).split('-');
    return d && m && y ? `${d}/${m}/${y}` : fecha;
  }

  /** "14:05:00" -> "2:05 p. m." */
  formatoHora(hora:string): string {
    if (!hora) { return ''; }
    const [hh, mm] = hora.split(':').map(Number);
    if (isNaN(hh) || isNaN(mm)) { return hora; }
    const h12 = hh % 12 || 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'a. m.' : 'p. m.'}`;
  }

  //consultar si existe un permiso activo
  getListPermisoOpen()
  {
    this.cargando = true; //un modal de true
    //consulta por id de usuario
    this.sistemaGestionService.getListPermisoOpen(this.authService.usuario.id)
              .subscribe((resp) => {
                //asignamos respuesta a permisosActivos
                  this.permisosActivos = resp;
                  this.cargando = false;//quitamos el false
                  /*if(this.permisosActivos.length > 0)
                  { 
                    console.log(this.permisosActivos);
                    //this.getlistEmpleadoPermiso();
                    //this.getListPermisoPeligro();
                    this.lugarTrabajo =  this.permisosActivos[0].lugar_de_trabajo;
                    this.sinPermisos = false;//desaárece el boton
                  }else{
                    //la respuesta es q no tiene permisos se activa boton
                    this.sinPermisos = true;
                  }*/
              })
  }


  
  
  


  //functiojn primeng
  next()
  {
    this.first = this.first + this.rows;
  }
  prev()
  {
    this.first = this.first - this.rows;
  }
  reset() {
    this.first = 0;
  }
  isLastPage():boolean{
    return this.listEmpleados ? this.first === (this.listEmpleados.length - this.rows):true;
  }
  isFirstPage():boolean{
    return this.listEmpleados ? this.first === 0 : true;
  }
  clear(table:any)
  {
    table.clear();
  }

  seleccionarEmpleado(empleado:SGEmpleado)
  {
    
    this.modalEmpleados = true;
    const seleccionarEmpleado = {
      "id_permiso_trabajo" : this.permisosActivos.id_permiso,
      "id_user": empleado.id,
      "id_empresa": empleado.id_empresa
    }
    this.sistemaGestionService.savePermisoEmpleado(seleccionarEmpleado)
              .subscribe((resp) => {
                this.getListPermisoOpen();
              } ,  (err) => {
                Swal.fire({
                  icon: 'error',
                  title: 'Oops...',
                  text: err.error.response
                })
              })

  }
 
  
 
  


  handleClick(event:any){
    const url = `${event.link}/${event.idpermiso}/${event.router}`;
    //console.log(url);
    this.route.navigateByUrl(url);
  }


  

}
