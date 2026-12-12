import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { TelegramPanelComponent } from './panel/telegram-panel.component';

const routes: Routes = [
  { path: '', component: TelegramPanelComponent, data: { titulo: 'Notificaciones por Telegram' } }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class NotificacionesTelegramRoutingModule { }
