import { Component, ElementRef, OnDestroy, effect, input, viewChild } from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

export interface ScatterPoint {
  x: number;
  y: number;
  cveId?: string;
}

export interface ScatterSeries {
  label: string;
  color: string;
  points: ScatterPoint[];
}

@Component({
  selector: 'app-scatter-chart',
  template: `<canvas #canvas></canvas>`,
  styles: [
    `
      :host {
        display: block;
        position: relative;
        height: 420px;
      }
    `,
  ],
})
export class ScatterChart implements OnDestroy {
  series = input.required<ScatterSeries[]>();

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;

  constructor() {
    effect(() => {
      const config: ChartConfiguration<'scatter'> = {
        type: 'scatter',
        data: {
          datasets: this.series().map((s) => ({
            label: s.label,
            data: s.points,
            backgroundColor: s.color + 'cc',
            borderColor: s.color,
            pointRadius: 4,
            pointHoverRadius: 6,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom' },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const p = ctx.raw as ScatterPoint;
                  return p.cveId ? `${ctx.dataset.label} · ${p.cveId}` : `${ctx.dataset.label}`;
                },
              },
            },
          },
          scales: {
            x: { title: { display: true, text: 'Dimension 1' }, ticks: { display: false } },
            y: { title: { display: true, text: 'Dimension 2' }, ticks: { display: false } },
          },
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
