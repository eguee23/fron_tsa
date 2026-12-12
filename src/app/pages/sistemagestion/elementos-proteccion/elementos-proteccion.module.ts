import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ElementosProteccionRoutingModule } from './elementos-proteccion-routing.module';
import { ElementosProteccionComponent } from './elementos-proteccion.component';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TooltipModule } from 'primeng/tooltip';

@NgModule({
    declarations: [
        ElementosProteccionComponent
    ],
    imports: [
        ElementosProteccionRoutingModule,
        CommonModule,
        ButtonModule,
        ToastModule,
        ConfirmDialogModule,
        TooltipModule
    ]
})
export class ElementosProteccionModule { }
