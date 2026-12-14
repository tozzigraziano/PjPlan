# Task e modello orario

## Il task come contenitore del monte ore {#container}

Ogni task nasce con un monte ore pianificato («Ore pianificate») e accumula le ore effettivamente lavorate («Ore consuntivate»). Il task è un **contenitore di ore**: anche se il lavoro verrà svolto in più periodi, da più persone o con delle interruzioni, il task resta **uno solo**.

**Non creare copie o task figli solo per spezzettare il lavoro.** Per distribuire il lavoro nel tempo si usano gli *slot di assegnazione* ([Pianificazione a slot](#slot-planning)); per gestire un'interruzione si accorciano o si spostano gli slot ([Interruzioni](#interruptions)).

Il pulsante «Copia task» esiste per un altro scopo: crea un nuovo task **indipendente** con gli stessi dati di definizione (nome con suffisso "copia", descrizione, ore pianificate, date, luogo, eccezioni, note), aperto, con zero ore consuntivate e senza slot né commenti. Usalo per lavori simili, non per dividere un task.

## I campi del task {#fields}

Il modulo del task («Nuovo task» o «Modifica task») raccoglie:

- **Nome** (obbligatorio), «Revisione», «Stato» e «Responsabile task» (chi supervisiona avanzamento e modifiche; è destinatario di alcune notifiche).
- **«Ore pianificate»**: il monte ore (anche frazioni di ora, a passi di 0,25).
- **Date facoltative:** «Data inizio» e «Scadenza». Un task può non avere né l'una né l'altra, per una pianificazione flessibile.
- **«Fascia oraria»:** inizio e fine della fascia giornaliera prevista (informativa, per pianificazioni di dettaglio).
- **«Luogo di esecuzione»:** «In sede», «Presso il cliente» o «Remoto». Con «Presso il cliente» scegli l'«Indirizzo del cliente» tra quelli del cliente del progetto. Il modulo non chiede più la sede: un task che ne ha già una la conserva e la mappa lo mostra su quella sede.
- **«Eccezioni giorni lavorativi»:** «Sabato lavorativo», «Domenica lavorativa» e «Festivi lavorativi» sono i valori predefiniti con cui si propongono i **nuovi slot** del task: non cambiano i giorni lavorativi della risorsa. «Data flessibile» è un'indicazione informativa.
- **«Milestone collegata»:** collegamento registrato per riferimento, non influisce sulle date.
- **«Inizio collegato ai task»** e **«Fine collegata ai task»:** puoi scegliere **più di un task** in ciascun elenco (casella per ogni task, con ricerca per nome; i task scelti compaiono come etichette sopra l'elenco). Sono ammessi solo i task dello stesso progetto, diversi dal task stesso e senza cicli (A dopo B e B dopo A). Vedi [Collegamenti tra task e ricalcolo delle date](#tasks-hours-links).
- **«Annotazione»:** una nota breve in testo semplice, raccolta nella vista «Annotazioni» ([Annotazioni](#advanced-views-annotations)). Descrizione e note supportano il Markdown.

## Collegamenti tra task e ricalcolo delle date {#links}

I collegamenti tengono allineate le date dei task dello stesso progetto. La specifica non ne definisce il significato esatto, quindi l'applicazione adotta questa interpretazione:

- **«Inizio collegato ai task» = predecessori.** Il task inizia il **giorno dopo la scadenza più tarda** tra i task scelti. I task scelti senza scadenza sono ignorati.
- **«Fine collegata ai task» = successori.** La scadenza del task è il **giorno prima dell'inizio più vicino** tra i task scelti. I task scelti senza data di inizio sono ignorati.
- Le **ore pianificate non cambiano mai**: si spostano solo le date. Se il nuovo inizio supera la scadenza del task, la scadenza viene portata al giorno di inizio. Se i vincoli sono incompatibili (l'inizio imposto dai predecessori cade dopo la fine imposta dai successori) il task resta invariato e il ricalcolo lo segnala.
- Un task che non ha predecessori (o successori) con la data necessaria mantiene le date inserite a mano.

**Quando si ricalcola.** Al salvataggio di un task con collegamenti o con date modificate, e a cascata sui task che ne dipendono (anche tramite catene di collegamenti), nella stessa operazione. I task «Completato» e «Annullato» non vengono mai spostati (restano comunque un riferimento per gli altri) e un progetto chiuso non viene toccato.

**«Ricalcola date».** Nel pannello dei task della panoramica del progetto il pulsante «Ricalcola date» (visibile se almeno un task ha collegamenti, con il permesso di modifica sui task e il progetto aperto) ricalcola tutto il progetto e mostra quanti task sono stati aggiornati; se due vincoli sono incompatibili elenca i task lasciati invariati.

**Dove si vedono.** Nella riga del task compaiono "Inizia dopo: …" e "Termina prima di: …"; nel dettaglio del task i collegamenti sono elencati sotto «Inizio collegato ai task» e «Fine collegata ai task».

**Esempio.** "Progettazione" scade il 5 marzo e "Cablaggio" il 12 marzo; "Collaudo" ha entrambi come «Inizio collegato ai task»: inizierà il 13 marzo. Se poi sposti la scadenza di "Cablaggio" al 20 marzo, "Collaudo" passa al 21 marzo e, se a sua volta è collegato a un altro task, lo sposta di conseguenza.

**Limiti.** Sono ammessi solo task dello stesso progetto, mai il task stesso, e i cicli (A dopo B e B dopo A) sono rifiutati. I collegamenti non cambiano slot né ore consuntivate; la data di inizio/scadenza di un task non sposta automaticamente i suoi slot.

## Stati del task {#statuses}

Gli stati sono «Aperto», «In corso», «Completato», «In pausa» e «Annullato».

- **«Completato» e «Annullato» chiudono il task:** le ore residue diventano 0, non si possono più modificare ore e assegnazioni (compare il banner con il motivo), il task esce dai «Task da assegnare» e non viene valutato rispetto alla scadenza. Per modificarlo di nuovo cambia lo stato (ad esempio con la Bacheca Kanban o il modulo del task).
- **«In pausa» è solo uno stato:** non tocca slot né ore. Per liberare davvero i giorni di una risorsa devi accorciare o spostare gli slot ([Interruzioni](#interruptions)).
- Un task «Aperto» può continuare ad accumulare ore anche oltre il pianificato.

## Le ore: pianificate, assegnate, consuntivate, residue {#hours}

| Grandezza | Significato | Come si calcola |
| --- | --- | --- |
| Ore pianificate (`planned_hours`) | Il monte ore del task | Lo inserisci tu |
| Ore assegnate (`allocated_hours`) | Ore coperte dagli slot | Somma delle ore di tutti gli slot del task, sempre aggiornata |
| Ore non assegnate | Ore ancora da collocare | `max(0, pianificate − assegnate)` |
| Ore consuntivate (`logged_hours`) | Ore realmente lavorate | Somma delle registrazioni del consuntivo |
| Ore residue (`remaining_hours`) | Lavoro ancora da fare | `max(0, pianificate − consuntivate)`; 0 se il task è completato o annullato |
| Completamento (`completion_pct`) | Avanzamento | `min(100, arrotondato(consuntivate ÷ pianificate × 100))`; 0 se le ore pianificate sono 0 |
| Eccedenza | Ore oltre il previsto | `max(0, consuntivate − pianificate)` |

Le ore **non assegnate** si calcolano sulle ore pianificate e non tengono conto di quelle già consuntivate.

**Esempio.** Un task da 40 h ha slot per 24 h e 10 h registrate: 16 h sono non assegnate, 30 h residue, completamento 25%. Se le ore registrate salgono a 46, le residue sono 0, il completamento resta 100% e l'eccedenza è di 6 h: il task, se non lo segni come completato, resta aperto e può continuare ad accumulare ore.

## Le tre barre visive {#bars}

Ogni scheda o riga di task (panoramica del progetto, pannello «Task da assegnare», dettaglio del task, «Le mie assegnazioni») mostra tre barre sovrapposte a colpo d'occhio:

1. **Durata totale** (grigia): le ore pianificate, il riferimento del 100%.
2. **Durata assegnata** (blu): la quota già coperta dagli slot. Il tratto **ambra** è il residuo ancora **non assegnato**. Se gli slot superano il pianificato compare anche la quota "assegnate oltre il pianificato".
3. **Durata completata** (verde): le ore consuntivate. Se superano le pianificate, la parte in più è **rossa** e un'etichetta mostra l'eccedenza (ad esempio "eccedenza +6 h").

La lunghezza delle barre è scalata sul valore più alto tra pianificate, assegnate e consuntivate: quando una quota supera il pianificato, un piccolo marcatore indica dove finiscono le ore pianificate e l'eccedenza resta visibile oltre quel punto. Nelle schede estese i valori in ore e in percentuale sono scritti accanto a ogni barra; in quelle compatte c'è una riga di riepilogo e un lettore di schermo legge le etichette delle barre.

Come leggerle: se la barra blu è corta rispetto alla grigia, il task ha ore da assegnare; se la verde è corta rispetto alla blu, il lavoro assegnato non è ancora stato svolto o registrato.

## Stato rispetto alla scadenza {#deadline}

Accanto al nome del task compare un'etichetta che dice se il task è in linea con la scadenza prevista. La regola è volutamente semplice e viene valutata in quest'ordine:

1. Task «Completato» o «Annullato»: «Chiuso» (nessuna valutazione).
2. Senza scadenza: «Senza scadenza».
3. Nessuna ora residua: «In linea».
4. Oggi è oltre la scadenza e restano ore: «In ritardo».
5. L'ultimo slot assegnato termina dopo la scadenza: «A rischio».
6. Ci sono ore non assegnate e mancano 14 giorni o meno alla scadenza: «A rischio».
7. In tutti gli altri casi: «In linea».

Nel dettaglio del task, sotto le barre, trovi anche la finestra temporale: data di inizio (o primo slot), scadenza e fine pianificata dagli slot.

## Operazioni sul task {#operations}

- **Creare:** dalla panoramica del progetto, «Nuovo task» (o «Task» dentro una revisione). Serve il permesso di creazione sui task.
- **Modificare:** «Modifica» nella scheda del task. Cambiando ore pianificate o stato, residue e completamento si ricalcolano subito.
- **Ordinare:** le frecce su/giù nella panoramica del progetto.
- **Eliminare:** elimina anche slot e consuntivi del task (con conferma).
- Se il progetto è chiuso tutte le modifiche sono bloccate ([Chiudere e riaprire un progetto](#projects-closing)).
