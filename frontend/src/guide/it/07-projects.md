# Progetti

## La gerarchia: Cliente → Progetto → Revisione → Task {#hierarchy}

Il lavoro è organizzato su quattro livelli:

- **Cliente**: il soggetto per cui si lavora ([Clienti](#registries-clients)).
- **Progetto**: un incarico, con responsabile, date e archivi propri.
- **Revisione**: un raggruppamento dei task all'interno del progetto (ad esempio "Rev. A", "Rev. B"). È facoltativa.
- **Task**: l'unità di lavoro con il suo monte ore ([Task e modello orario](#tasks-hours)).

Si naviga dall'elenco «Progetti» (a sinistra il navigatore dei clienti, un filtro per stato e il campo di ricerca) o dalla scheda del cliente; il percorso in alto permette di risalire di livello. Per impostazione predefinita l'elenco mostra i progetti «Aperto»; il filtro stato permette di vedere anche i «Chiuso» o «Tutti».

## Creare un progetto {#create}

1. In «Progetti» premi «Nuovo progetto» (oppure dalla scheda di un cliente).
2. In «Parti da» scegli «Progetto vuoto» oppure un template ([Template](#projects-templates)).
3. Compila nome, «Codice», «Cliente» (facoltativo), «Responsabile» (il project manager che supervisiona il progetto), stato, date di inizio e fine, descrizione, «Informazioni generali» (supporta Markdown) e note.
4. Premi «Crea».

Le «Ore pianificate» del progetto non si inseriscono: sono sempre la **somma delle ore pianificate dei suoi task**.

## Template {#templates}

I template permettono di riusare una struttura di lavoro.

- **Creare un template:** apri un progetto e premi «Salva come template», poi dai un nome. I task (con nome, descrizione, ore pianificate e impostazioni come luogo, fascia oraria ed eccezioni, ma senza date né risorse) e le milestone del progetto diventano un template riutilizzabile.
- **Usarlo:** nella creazione di un progetto scegli il template in «Parti da». Il progetto nasce con i task del template; le milestone prendono la data di inizio del progetto (oppure la data di oggi, se non è indicata) più il numero di giorni previsto dal template.
- **Gestirli:** «Anagrafiche» › «Template» elenca i template con il riepilogo task e milestone e permette di modificarli o eliminarli. Servono i permessi della sezione template.

## La scheda del progetto {#overview}

La scheda del progetto mostra in alto cliente, responsabile, «Ore pianificate», «Ore consuntivate», «Ore residue» e periodo. Sotto, le schede (tab) variano in base ai tuoi permessi: «Panoramica», «Interventi», «Segnalazioni cliente», «Allegati», «Minute riunioni», «Offerte», «Aggiornamenti», «Commenti» e «Report» ([Archivi e sotto-moduli del progetto](#project-modules)).

Nella «Panoramica»:

- **Task:** elencati per revisione (e «Senza revisione») con responsabile, scadenza, completamento, ore residue e le tre barre. Da qui puoi creare («Nuovo task»), modificare, copiare ed eliminare un task e cambiarne l'ordine con le frecce su/giù.
- **Revisioni:** «Nuova revisione» (codice, titolo, note). Eliminando una revisione i suoi task restano nel progetto «Senza revisione».
- **Milestone:** «Nuova milestone» con nome, data, note e la spunta «Completata». Un task può essere collegato a una milestone.
- «Informazioni generali» è un testo Markdown libero, utile per riferimenti e note di contesto.

## Chiudere e riaprire un progetto {#closing}

Quando il lavoro è finito (o va congelato) premi «Chiudi progetto» e conferma.

- Il progetto diventa di **sola lettura**: compare il banner «Progetto chiuso: i contenuti sono in sola lettura.», i pulsanti di modifica scompaiono e ogni tentativo di scrittura viene rifiutato con il messaggio «Il progetto è chiuso: riaprilo prima di apportare modifiche.».
- I suoi task non compaiono più tra i «Task da assegnare» e i suoi slot non si possono modificare nella pianificazione.
- Restano consultabili la scheda, i report e gli export.
- Per modificarlo di nuovo usa «Riapri progetto».

L'eliminazione di un progetto (con conferma) rimuove anche revisioni, task, slot e consuntivi: è definitiva.
