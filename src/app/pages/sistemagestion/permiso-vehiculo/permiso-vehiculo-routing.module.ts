import { NgModule } from "@angular/core";
import { RouterModule, Routes } from "@angular/router";
import { AddComponent } from "./add/add.component";

// Sin resolver: la pantalla trae el permiso junto con todo lo demás en una sola llamada
const pvehiculo: Routes = [
    {
        path: ':id/add',
        component: AddComponent,
        data: { titulo: 'Inspección de vehículos' },
    },
];

@NgModule({
    imports: [RouterModule.forChild(pvehiculo)],
    exports: [RouterModule],
})
export class PermisoVehiculoRoutingModule {}
