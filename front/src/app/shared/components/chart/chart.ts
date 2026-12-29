import { Component, ElementRef, effect, input, viewChild, OnDestroy } from '@angular/core';
import { Chart, ChartConfiguration, ChartType, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-chart',
  template: `<canvas #canvas></canvas>`,
  styles: [
    `
      :host {
        display: block;
        position: relative;
        height: 300px;
      }
    `,
  ],
})
export class ChartComp implements OnDestroy {
  type = input<ChartType>('bar');
  labels = input.required<string[]>();
  data = input.required<number[]>();
  title = input<string>('');
  colors = input<string[]>(['#3b82f6']);

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;

  constructor() {
    effect(() => {
      const config: ChartConfiguration = {
        type: this.type(),
        data: {
          labels: this.labels(),
          datasets: [
            {
              label: this.title(),
              data: this.data(),
              backgroundColor: this.colors(),
              borderColor: this.type() === 'line' ? this.colors()[0] : undefined,
              tension: 0.35,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: this.type() === 'doughnut' || this.type() === 'pie' } },
        },
      };
      this.chart?.destroy();
      this.chart = new Chart(this.canvas().nativeElement, config);
    });
  }

  ngOnDestroy() {
    this.chart?.destroy();
  }
}
