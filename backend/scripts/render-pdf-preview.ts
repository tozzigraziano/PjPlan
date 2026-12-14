// Strumento di sviluppo: genera i PDF di stress (tests/pdfFixtures.ts) e li converte in PNG per controllarli a occhio.
// Uso: npx tsx scripts/render-pdf-preview.ts [cartella-output] — default backend/.pdf-preview/ (ignorata da git).
// Con `--file x.pdf` converte soltanto un PDF esistente.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { renderPdf } from '../src/lib/pdf';
import { stressReports } from '../tests/pdfFixtures';

async function toPng(pdf: Buffer, prefix: string): Promise<number> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: 1.4 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext('2d');
    await page.render({ canvas: canvas as never, canvasContext: context as never, viewport }).promise;
    writeFileSync(`${prefix}-p${n}.png`, canvas.toBuffer('image/png'));
  }
  const pages = doc.numPages;
  await task.destroy();
  return pages;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const fileIndex = args.indexOf('--file');
  const outDir = path.resolve(args.find((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--file') ?? '.pdf-preview');
  mkdirSync(outDir, { recursive: true });
  if (fileIndex >= 0) {
    const file = args[fileIndex + 1];
    const pages = await toPng(readFileSync(file), path.join(outDir, path.basename(file, '.pdf')));
    console.log(`${file}: ${pages} pagine`);
    return;
  }
  for (const [name, report] of Object.entries(stressReports())) {
    const pdf = await renderPdf(report);
    writeFileSync(path.join(outDir, `${name}.pdf`), pdf);
    const pages = await toPng(pdf, path.join(outDir, name));
    console.log(`${name}: ${pages} pagine`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

