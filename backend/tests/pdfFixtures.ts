import type { Report } from '../src/lib/report';

const LONG_TEXT =
  'Verifica della conformità dell’impianto: è necessario coordinare l’intervento con il cliente, ' +
  'raccogliere i certificati (già disponibili) e preparare la documentazione per la città di destinazione. '.repeat(3);
const NO_SPACES = 'https://example.com/documenti/progetto/revisione-finale/allegato-molto-lungo-senza-spazi-0123456789.pdf?token=abcdefghijklmnopqrstuvwxyz0123456789';
const LONG_NAME = 'Installazione e collaudo della linea di produzione principale — fase 2 (àèéìòù) con nome estremamente lungo';

const many = <T>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));

/** Report di stress per i test del layout PDF: celle lunghe, molte righe, accenti, pagine multiple. */
export function stressReports(): Record<'resource' | 'project' | 'task', Report> {
  const slotRows = many(70, (i) => [
    i % 3 === 0 ? LONG_NAME : `Progetto ${i}`,
    i % 4 === 0 ? `${LONG_NAME} ${i}` : `Attività ${i}`,
    '2027-03-01',
    '2027-03-31',
    `${i + 8}`,
    i % 5 === 0 ? '100% (+2h)' : '50%',
    i % 2 === 0 ? LONG_TEXT : '',
  ]);
  const commentRows = many(40, (i) => [
    `${LONG_NAME} ${i}`,
    `utente.con.indirizzo.molto.lungo.${i}@azienda-esempio.example.com`,
    '2027-03-02',
    i % 3 === 0 ? `${LONG_TEXT}\n\nSecondo paragrafo con accenti: àèìòù.\n${NO_SPACES}` : 'Breve commento',
  ]);
  const attachmentRows = many(15, (i) => [`Allegato ${i} ${LONG_NAME}`, `file-${i}.pdf`, NO_SPACES, LONG_NAME, LONG_TEXT]);

  const resource: Report = {
    title: `Pianificazione risorsa: Maria Concetta Rossi De Angelis Montefiore`,
    subtitle: '2027-03-01 - 2027-05-30 - Generato il 2026-12-10',
    blocks: [
      {
        type: 'fields',
        rows: [
          ['Ruolo', 'Responsabile del montaggio e della messa in servizio degli impianti industriali e civili'],
          ['Reparto', 'Produzione'],
          ['Periodo', '2027-03-01 - 2027-05-30'],
        ],
      },
      { type: 'heading', text: 'Ore' },
      {
        type: 'fields',
        rows: [
          ['Ore assegnate', '1234'],
          ['Ore consuntivate', '1000'],
        ],
      },
      { type: 'heading', text: 'Assegnazioni' },
      {
        type: 'table',
        columns: ['Progetto', 'Attività', 'Inizio', 'Fine', 'Ore assegnate', 'Carico', 'Note'],
        rows: slotRows,
      },
      { type: 'heading', text: 'Assenze' },
      {
        type: 'table',
        columns: ['Tipo', 'Inizio', 'Fine', 'Approvata'],
        rows: many(6, (i) => ['vacation', '2027-04-0' + (i + 1), '2027-04-0' + (i + 2), 'Sì']),
      },
      { type: 'heading', text: 'Blocchi trasferta' },
      { type: 'table', columns: ['Inizio', 'Fine', 'Note'], rows: [['2027-03-10', '2027-03-12', LONG_TEXT], ['2027-04-10', '2027-04-12', '']] },
      { type: 'heading', text: 'Nessun dato' },
      { type: 'text', text: 'Nessun elemento.' },
    ],
  };

  const project: Report = {
    title: `Progetto: ${LONG_NAME} — impianto di verniciatura automatica`,
    subtitle: 'Generato il 2026-12-10',
    blocks: [
      {
        type: 'fields',
        rows: [
          ['Codice', 'PRJ-2027-0001'],
          ['Cliente', 'Società Agricola Fratelli Bianchi & Figli di Giuseppe S.r.l. Unipersonale'],
          ['Responsabile', 'project.manager.con.email.lunga@azienda-esempio.example.com'],
          ['Stato', 'Aperto'],
          ['Periodo', '2027-01-01 - 2027-12-31'],
        ],
      },
      { type: 'text', text: LONG_TEXT + '\n\n' + LONG_TEXT },
      { type: 'heading', text: 'Ore' },
      { type: 'fields', rows: [['Ore pianificate', '3000'], ['Ore assegnate', '2500'], ['Ore consuntivate', '1000'], ['Ore residue', '2000'], ['Completamento', '33%']] },
      { type: 'heading', text: 'Task' },
      {
        type: 'table',
        columns: ['Nome', 'Stato', 'Responsabile', 'Scadenza', 'Ore pianificate', 'Ore consuntivate', 'Ore residue', 'Completamento'],
        rows: many(60, (i) => [
          i % 3 === 0 ? `${LONG_NAME} ${i}` : `Attività ${i}`,
          'in_progress',
          'responsabile.attivita.lungo@azienda-esempio.example.com',
          '2027-06-30',
          `${100 + i}`,
          `${i}`,
          `${100}`,
          `${i}%`,
        ]),
      },
      { type: 'heading', text: 'Assegnazioni' },
      {
        type: 'table',
        columns: ['Attività', 'Risorsa', 'Inizio', 'Fine', 'Ore assegnate', 'Carico', 'Note'],
        rows: many(50, (i) => [`${LONG_NAME} ${i}`, 'Maria Concetta Rossi De Angelis', '2027-03-01', '2027-03-31', `${i}`, '100%', i % 2 ? LONG_TEXT : '']),
      },
      { type: 'heading', text: 'Commenti' },
      { type: 'table', columns: ['Attività', 'Autore', 'Data', 'Testo'], rows: commentRows },
      { type: 'heading', text: 'Allegati' },
      { type: 'table', columns: ['Titolo', 'File', 'Collegamento', 'Attività', 'Note'], rows: attachmentRows },
    ],
  };

  const task: Report = {
    title: `Attività: ${LONG_NAME}`,
    subtitle: `Progetto: ${LONG_NAME} - Generato il 2026-12-10`,
    blocks: [
      {
        type: 'fields',
        rows: [
          ['Progetto', LONG_NAME],
          ['Stato', 'in_progress'],
          ['Responsabile', 'responsabile@azienda-esempio.example.com'],
          ['Inizio', '2027-03-01'],
          ['Scadenza', '2027-03-31'],
        ],
      },
      { type: 'text', text: LONG_TEXT + '\n\n- punto uno\n- punto due\n\n' + NO_SPACES },
      { type: 'heading', text: 'Ore' },
      { type: 'fields', rows: [['Ore pianificate', '300'], ['Ore assegnate', '250'], ['Ore consuntivate', '100'], ['Ore residue', '200'], ['Completamento', '33%']] },
      {
        type: 'table',
        columns: ['Risorsa', 'Inizio', 'Fine', 'Ore assegnate', 'Carico', 'Note'],
        rows: many(30, (i) => ['Maria Concetta Rossi De Angelis', '2027-03-01', '2027-03-31', `${i}`, '100%', i % 2 ? LONG_TEXT : '']),
      },
      { type: 'heading', text: 'Commenti' },
      { type: 'table', columns: ['Autore', 'Data', 'Testo'], rows: commentRows.map((r) => r.slice(1)) },
      { type: 'heading', text: 'Allegati' },
      { type: 'table', columns: ['Titolo', 'File', 'Collegamento', 'Attività', 'Note'], rows: attachmentRows },
    ],
  };

  return { resource, project, task };
}
