import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputSwitchModule } from 'primeng/inputswitch';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { TableModule } from 'primeng/table';
import { TabViewModule } from 'primeng/tabview';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';

import { NotificacionesTelegramRoutingModule } from './notificaciones-telegram-routing.module';
import { TelegramPanelComponent } from './panel/telegram-panel.component';

@NgModule({
  declarations: [TelegramPanelComponent],
  imports: [
    CommonModule,
    FormsModule,
    NotificacionesTelegramRoutingModule,
    ButtonModule,
    DialogModule,
    InputSwitchModule,
    InputTextModule,
    InputTextareaModule,
    TableModule,
    TabViewModule,
    TagModule,
    ToastModule,
    TooltipModule
  ]
})
export class NotificacionesTelegramModule { }
