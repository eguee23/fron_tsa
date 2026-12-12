import { NgModule } from '@angular/core';
import { CommonModule, registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CalendarModule } from 'primeng/calendar';
import { ChartModule } from 'primeng/chart';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TooltipModule } from 'primeng/tooltip';
import { PermisoGraficosComponent } from './permiso-graficos/permiso-graficos.component';
import { PermisoReportesRoutingModule } from './permiro-reporte-routing.module';

registerLocaleData(localeEs, 'es');

@NgModule({
  declarations: [
    PermisoGraficosComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    PermisoReportesRoutingModule,
    CalendarModule,
    ChartModule,
    SelectButtonModule,
    TableModule,
    ButtonModule,
    InputTextModule,
    TooltipModule
  ]
})
export class PermisoReportesModule { }
