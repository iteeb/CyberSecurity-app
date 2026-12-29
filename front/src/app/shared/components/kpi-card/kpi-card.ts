import { Component, input } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-kpi-card',
  styleUrl: './kpi-card.css',
  templateUrl: './kpi-card.html',
})
export class KpiCard {
  label = input.required<string>();
  value = input.required<string | number>();
  icon = input<string>('pi pi-chart-bar');
  color = input<string>('#3b82f6');
}
