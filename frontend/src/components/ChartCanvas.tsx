import { ArcElement, BarController, BarElement, CategoryScale, Chart, DoughnutController, LinearScale, Tooltip } from 'chart.js';
import { useEffect, useRef } from 'react';
import { useUiStore } from '../stores/ui';

// Chart.js è modulare: si registrano solo i controller/elementi usati (ciambelle e barre, senza legenda né animazioni
// del pacchetto completo) per contenere il peso del chunk caricato dalla dashboard.
Chart.register(ArcElement, BarController, BarElement, CategoryScale, DoughnutController, LinearScale, Tooltip);

export interface ChartSeries {
  label: string;
  data: number[];
  /** Nome di una variabile CSS (es. `--color-primary`) o un elenco, uno per dato: i colori seguono il tema. */
  color: string | string[];
}

interface ChartCanvasProps {
  kind: 'doughnut' | 'bar';
  labels: string[];
  series: ChartSeries[];
  /** Testo alternativo che riassume i valori (il canvas non è leggibile dagli screen reader). */
  ariaLabel: string;
  /** Barre orizzontali. */
  horizontal?: boolean;
  height?: number;
  testId?: string;
}

const cssColor = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';

/** Grafico Chart.js su canvas, ricostruito al cambio di dati, tema o lingua; colori letti dalle variabili CSS del tema. */
export function ChartCanvas({ kind, labels, series, ariaLabel, horizontal = false, height = 220, testId }: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useUiStore((state) => state.theme);
  const lang = useUiStore((state) => state.lang);
  const signature = JSON.stringify({ kind, labels, series, horizontal });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const text = cssColor('--color-text');
    const muted = cssColor('--color-muted');
    const grid = cssColor('--color-border');
    const surface = cssColor('--color-surface');
    const parsed = JSON.parse(signature) as { kind: 'doughnut' | 'bar'; labels: string[]; series: ChartSeries[]; horizontal: boolean };
    const { kind: chartKind, horizontal: isHorizontal } = parsed;
    const datasets = parsed.series.map((item) => {
      const colors = Array.isArray(item.color) ? item.color.map(cssColor) : cssColor(item.color);
      return {
        label: item.label,
        data: item.data,
        backgroundColor: colors,
        borderColor: chartKind === 'doughnut' ? surface : colors,
        borderWidth: chartKind === 'doughnut' ? 2 : 0,
        borderRadius: chartKind === 'bar' ? 3 : 0,
      };
    });
    const chart = new Chart(canvas, {
      type: chartKind,
      data: { labels: parsed.labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        indexAxis: isHorizontal ? 'y' : 'x',
        plugins: { tooltip: { enabled: true } },
        ...(chartKind === 'bar'
          ? {
              scales: {
                x: { ticks: { color: muted }, grid: { color: grid } },
                y: { beginAtZero: true, ticks: { color: muted }, grid: { color: grid } },
              },
            }
          : { cutout: '62%' }),
        color: text,
      },
    });
    return () => chart.destroy();
    // Tutti gli input del grafico sono in signature: si ricostruisce solo se cambiano dati, tema o lingua
  }, [signature, theme, lang]);

  return (
    <div className="chart-box" style={{ height }}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} data-testid={testId} />
    </div>
  );
}
