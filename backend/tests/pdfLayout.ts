// Utilità di test: estrae da un PDF le posizioni dei testi (pdfjs-dist) e verifica il layout.
export interface TextRun {
  page: number;
  text: string;
  x: number;
  /** Bordo superiore (coordinate dall'alto della pagina) */
  top: number;
  width: number;
  height: number;
}

export interface PdfLayout {
  pageCount: number;
  pageWidth: number;
  pageHeight: number;
  runs: TextRun[];
}

export async function extractLayout(data: Buffer): Promise<PdfLayout> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  const runs: TextRun[] = [];
  let pageWidth = 0;
  let pageHeight = 0;
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const [, , width, height] = page.view;
    pageWidth = width;
    pageHeight = height;
    const content = await page.getTextContent();
    for (const item of content.items) {
      if (!('str' in item) || item.str.trim() === '') continue;
      const [, , , , x, y] = item.transform as number[];
      // y è la linea di base: il riquadro del testo va da 0,72 × corpo sopra la base (ascendente di Helvetica) a 0,21 sotto
      runs.push({ page: pageNumber, text: item.str, x, top: height - y - item.height * 0.72, width: item.width, height: item.height * 0.93 });
    }
  }
  const pageCount = doc.numPages;
  await task.destroy();
  return { pageCount, pageWidth, pageHeight, runs };
}

const EPSILON = 0.5;

/** Coppie di testi che si sovrappongono sulla stessa pagina (area di intersezione non trascurabile). */
export function findOverlaps(runs: TextRun[]): [TextRun, TextRun][] {
  const overlaps: [TextRun, TextRun][] = [];
  const byPage = new Map<number, TextRun[]>();
  for (const run of runs) byPage.set(run.page, [...(byPage.get(run.page) ?? []), run]);
  for (const pageRuns of byPage.values()) {
    for (let i = 0; i < pageRuns.length; i += 1) {
      for (let j = i + 1; j < pageRuns.length; j += 1) {
        const a = pageRuns[i];
        const b = pageRuns[j];
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
        if (overlapX > EPSILON && overlapY > EPSILON) overlaps.push([a, b]);
      }
    }
  }
  return overlaps;
}

/** Testi che escono dall'area di stampa (margini) della pagina. */
export function findOutsideMargins(layout: PdfLayout, margin: number): TextRun[] {
  return layout.runs.filter(
    (run) =>
      run.x < margin - EPSILON ||
      run.x + run.width > layout.pageWidth - margin + EPSILON ||
      run.top < margin - EPSILON ||
      run.top + run.height > layout.pageHeight - margin + EPSILON,
  );
}

