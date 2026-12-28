# Task e modello orario

## Il task come contenitore del monte ore {#container}

Ogni task nasce con un monte ore pianificato («Ore pianificate») e accumula le ore effettivamente lavorate («Ore consuntivate»). Il task è un **contenitore di ore**: anche se il lavoro verrà svolto in più periodi, da più persone o con delle interruzioni, il task resta **uno solo**.

**Non creare copie o task figli solo per spezzettare il lavoro.** Per distribuire il lavoro nel tempo si usano gli *slot di assegnazione* ([Pianificazione a slot](#slot-planning)); per gestire un'interruzione si accorciano o si spostano gli slot ([Interruzioni](#interruptions)).

Il pulsante «Copia task» **non duplica subito**: mette il task **in memoria**. Poi, nella panoramica di un progetto, «Incolla task» (accanto ai pulsanti di creazione dei task) crea la copia dove ti trovi, anche in un **altro progetto** ([Copiare e incollare un task](#tasks-hours-copy-paste)). La copia è un nuovo task **indipendente** con gli stessi dati di definizione (nome, descrizione, ore pianificate, date, luogo, eccezioni, note), aperto, con zero ore consuntivate e senza slot né commenti. Usalo per lavori simili, non per dividere un task.

## I campi del task {#fields}

Il modulo del task («Nuovo task» o «Modifica task») raccoglie:

- **Nome** (obbligatorio), «Revisione», «Cartella» (compare se il progetto ha cartelle; elenca quelle della revisione scelta), «Stato» e «Responsabile task» (chi supervisiona avanzamento e modifiche; è destinatario di alcune notifiche).
- **«Ore pianificate»**: il monte ore (anche frazioni di ora, a passi di 0,25).
- **Date facoltative:** «Data inizio» e «Scadenza». Un task può non avere né l'una né l'altra, per una pianificazione flessibile.
- **«Fascia oraria»:** inizio e fine della fascia giornaliera prevista (informativa, per pianificazioni di dettaglio).
- **«Luogo di esecuzione»:** «In sede», «Presso il cliente» o «Remoto». Con «Presso il cliente» scegli l'«Indirizzo del cliente» tra quelli del cliente del progetto. Il modulo non chiede più la sede: un task che ne ha già una la conserva e la mappa lo mostra su quella sede.
- **«Eccezioni giorni lavorativi»:** «Sabato lavorativo», «Domenica lavorativa» e «Festivi lavorativi» sono i valori predefiniti con cui si propongono i **nuovi slot** del task: non cambiano i giorni lavorativi della risorsa. «Data flessibile» è un'indicazione informativa.
- **«Milestone collegata»:** collegamento registrato per riferimento, non influisce sulle date.
- **«Inizio collegato ai task»** e **«Fine collegata ai task»:** puoi scegliere **più di un task** in ciascun elenco (casella per ogni task, con ricerca per nome; i task scelti compaiono come etichette sopra l'elenco). Sono ammessi solo i task dello stesso progetto, diversi dal task stesso e senza cicli (A dopo B e B dopo A). Vedi [Collegamenti tra task e ricalcolo delle date](#tasks-hours-links).
- **«Annotazione»:** una nota breve in testo semplice, raccolta nella vista «Annotazioni» ([Annotazioni](#advanced-views-annotations)). Descrizione e note supportano il Markdown.

## Cartelle dei task {#folders}

Per progetti con molti task puoi organizzarli in **cartelle gerarchiche** (cartelle padre e sottocartelle), ad esempio "Assemblaggio" › "Gruppo" › "Carpenteria" con i task di lavoro in fondo. Le cartelle sono **raggruppamenti organizzativi**, non task: non hanno ore proprie e non servono a spezzare il lavoro, quindi le formule del modello orario non cambiano.

- **Dove stanno.** Le cartelle appartengono a una revisione (o a «Senza revisione») e compaiono nell'elenco dei task della panoramica del progetto, prima dei task della radice. La freccia a sinistra del nome le comprime o le espande.
- **Creare.** «Nuova cartella» (in cima ai task, oppure accanto al titolo di una revisione) crea una cartella nella radice; «Sottocartella» sulla riga di una cartella ne crea una dentro di essa; il pulsante «Task» sulla riga della cartella crea un task già collocato lì. Nel modulo del task il campo «Cartella» permette di spostarlo (elenca le cartelle della revisione scelta; cambiando revisione il task torna nella radice della nuova revisione).
- **Modificare.** «Modifica cartella» cambia nome, «Revisione» e «Cartella padre» (la radice della revisione si chiama «— Radice della revisione —»); le frecce su/giù riordinano le cartelle sorelle. Una sottocartella segue sempre la revisione del padre; cambiando la revisione di una cartella si spostano anche sottocartelle e task contenuti. Una cartella non si può spostare dentro se stessa né dentro una sua sottocartella e i livelli sono al massimo 10.
- **Eliminare.** «Elimina cartella» **non elimina i task**: sottocartelle e task contenuti salgono al livello del padre.
- **Il monte ore della cartella.** La riga di una cartella mostra il numero di task e le tre barre con il **totale dei task contenuti, sottocartelle comprese**: ore pianificate, assegnate (somma degli slot) e consuntivate, con l'eventuale eccedenza evidenziata. È una somma calcolata: ogni task sta in una sola cartella, quindi le ore non sono mai contate due volte e le «Ore pianificate» del progetto restano la somma dei task.
- **Nel dettaglio del task** il percorso completo ("Assemblaggio / Gruppo / Carpenteria") compare alla voce «Cartella» e nel percorso in alto.
- **Permessi e progetto chiuso.** Le cartelle usano i permessi dei task (lettura, creazione, modifica, eliminazione) e, come i task, non si modificano nei progetti chiusi. Le cartelle sono incluse nella copia del progetto e nell'export/import JSON.

## Ordinare e spostare task e cartelle {#reorder}

Nella panoramica del progetto puoi **riordinare i task e assegnarli a una revisione o a una cartella** direttamente dall'elenco, trascinandoli. Serve il permesso di modifica sui task e il progetto deve essere aperto; altrimenti l'elenco è in sola lettura e le maniglie non compaiono.

- **Trascinare un task.** Afferra la riga (la maniglia a sinistra del nome indica che è trascinabile) e rilasciala: su **un altro task**, per metterlo **prima** (metà superiore della riga) o **dopo** (metà inferiore) di quel task, anche in un'altra cartella o revisione; su **una cartella**, per metterlo in fondo alla cartella; sull'**intestazione di una revisione** (o di «Senza revisione»), per metterlo in fondo alla radice di quella revisione. Un riquadro tratteggiato o una linea colorata mostrano dove finirà.
- **Trascinare una cartella.** Rilasciala su un'altra cartella per renderla **sua sottocartella** (con tutto il contenuto) o sull'intestazione di una revisione per portarla nella radice di quella revisione, con sottocartelle e task. Non è possibile spostare una cartella dentro se stessa o in una sua sottocartella né oltre i 10 livelli: in quei casi il rilascio non è accettato. Per cambiare l'ordine di cartelle sorelle usa le frecce su/giù.
- **Regole di assegnazione.** Task, cartelle e sottocartelle appartengono sempre alla stessa revisione: portando un task in una cartella ne prende la revisione, portandolo in un'altra revisione esce dalla cartella e va nella radice della nuova revisione. Ore pianificate, slot e consuntivi non cambiano mai: si sposta solo la posizione.
- **Alternativa da tastiera (e da tocco).** Le frecce su/giù accanto al task cambiano l'ordine tra i task dello stesso livello; «Sposta in…» (sulla riga di un task o di una cartella) apre una finestra in cui scegli «Revisione» e «Cartella» (o «Cartella padre») di destinazione: l'elemento va in fondo alla destinazione scelta. Il trascinamento del browser non funziona sugli schermi tattili: lì usa questi pulsanti.
- **Ordine manuale.** L'ordine in cui i task compaiono (nell'elenco, nelle cartelle e nelle altre viste) è quello **impostato a mano** con frecce e trascinamento; l'applicazione non riordina i task da sola per scadenza.
- Dopo ogni spostamento i totali delle cartelle e le ore del progetto si aggiornano. Se il progetto nel frattempo si è chiuso compare «Il progetto è chiuso: riaprilo prima di apportare modifiche.» e l'elenco viene ricaricato.
## Copiare e incollare un task {#copy-paste}

«Copia task» (nella riga del task e nel dettaglio del task) **mette il task in memoria** senza duplicarlo; il nome del task copiato compare accanto ai pulsanti di creazione del pannello dei task, con una X per svuotare la memoria. La memoria dura quanto la scheda del browser (resta dopo un ricaricamento e si svuota al cambio utente).

**«Incolla task»** compare, finché c'è un task in memoria, accanto a «Nuovo task», sulla riga di ogni revisione e su quella di ogni cartella: la copia viene creata **in quel punto** (revisione e cartella in cui ti trovi), anche in un **progetto diverso** da quello di origine. Nello stesso progetto il nome riceve il suffisso "(copia)"; in un altro progetto il nome resta invariato.

- La copia è un task nuovo e indipendente: stato «Aperto», **ore consuntivate a zero**, nessuno slot, commento o allegato; mantiene ore pianificate, date, fascia oraria, luogo, responsabile ed eccezioni.
- **Nello stesso progetto** restano anche la milestone, l'indirizzo e i collegamenti tra task (come prima). **In un altro progetto** milestone e collegamenti non si portano (appartengono al progetto di origine); indirizzo e sede del cliente restano solo se il cliente dei due progetti è lo stesso, mentre le sedi aziendali restano sempre.
- Il progetto di destinazione deve essere **aperto** (altrimenti: «Il progetto è chiuso: riaprilo prima di apportare modifiche.») e serve il permesso di creazione sui task; si può invece copiare **da** un progetto chiuso.
- Se il task copiato nel frattempo è stato eliminato compare «Il task copiato non esiste più: copia di nuovo il task.» e la memoria viene svuotata.

## Collegamenti tra task e ricalcolo delle date {#links}

I collegamenti tengono allineate le date dei task dello stesso progetto. La specifica non ne definisce il significato esatto, quindi l'applicazione adotta questa interpretazione:

- **«Inizio collegato ai task» = predecessori.** Il task inizia il **primo giorno lavorativo dopo la scadenza più tarda** tra i task scelti. I task scelti senza alcuna data sono ignorati.
- **«Fine collegata ai task» = successori.** La scadenza del task è l'**ultimo giorno lavorativo prima dell'inizio più vicino** tra i task scelti. I task scelti senza alcuna data sono ignorati.
- **Task collegato con una sola data.** Se un task scelto ha solo la scadenza (o solo l'inizio) la data mancante viene **dedotta solo per il calcolo**, senza scriverla su quel task: a ritroso dalla scadenza (o in avanti dall'inizio) si consumano le **ore rimanenti** (pianificate − consuntivate) non ancora coperte dagli slot di assegnazione, sui giorni lavorativi della sede del task (sabato/domenica, festivi nazionali e della sede) e con la capacità giornaliera delle risorse assegnate (somma di ore giornaliere × carico; senza assegnazioni, le ore del luogo di esecuzione). La data dedotta non supera il primo (o l'ultimo) slot del task. Assenze e permessi delle risorse non sono considerati.
- **L'altra data si calcola dalle ore.** Se il task ha l'inizio collegato e la scadenza manca (o cade prima dell'inizio), la scadenza è calcolata dall'inizio; se ha la fine collegata e manca l'inizio (o cade dopo la scadenza), l'inizio è calcolato a ritroso dalla scadenza. La durata è **ore pianificate ÷ ore giornaliere** del luogo di esecuzione («In sede», «Remoto», «Presso il cliente»; di default 8, 8 e 10 ore, modificabili in «Impostazioni applicazione», vedi [Impostazioni applicazione](#admin-data-settings)), arrotondata per eccesso, con un minimo di 1 giorno. Così le date si propagano lungo tutta la catena di task collegati. Una data già inserita e coerente non viene toccata.
- **Giorni lavorativi.** Si contano da lunedì a venerdì; il sabato e la domenica solo se il task ha «Sabato lavorativo» / «Domenica lavorativa»; i festivi (nazionali e locali) sono esclusi salvo «Festivi lavorativi».
- Le **ore pianificate non cambiano mai**: si spostano solo le date. Se i vincoli sono incompatibili (l'inizio imposto dai predecessori cade dopo la fine imposta dai successori) il task resta invariato e il ricalcolo lo segnala.
- Un task che non ha predecessori (o successori) con la data necessaria mantiene le date inserite a mano.

**Quando si ricalcola.** Al salvataggio di un task con collegamenti, date o ore pianificate modificate, e a cascata sui task che ne dipendono (anche tramite catene di collegamenti), nella stessa operazione. I task «Completato» e «Annullato» non vengono mai spostati (restano comunque un riferimento per gli altri) e un progetto chiuso non viene toccato.

**Date calcolate e date inserite a mano.** Le date scritte dal calcolo (ad esempio la scadenza dedotta dalle ore) si ricalcolano a ogni modifica di ore, date o collegamenti: se riduci le ore pianificate, la scadenza calcolata si accorcia. Una data che modifichi tu nel task viene rispettata nel salvataggio, anche se i collegamenti ne suggerirebbero un'altra, e le date dei task che ne dipendono si aggiornano di conseguenza; una data che svuoti viene ricalcolata. Le date inserite a mano sono sovrascritte solo da una modifica successiva dei task collegati o da «Ricalcola date».

**«Ricalcola date».** Nel pannello dei task della panoramica del progetto il pulsante «Ricalcola date» (visibile se almeno un task ha collegamenti, con il permesso di modifica sui task e il progetto aperto), dopo una conferma, rifà le date di tutti i task con collegamenti dai collegamenti e dalle ore rimanenti, comprese quelle inserite a mano: serve per ripartire quando restano date vecchie. Mostra quanti task sono stati aggiornati; se due vincoli sono incompatibili elenca i task lasciati invariati.

**Dove si vedono.** Nella riga del task compaiono "Inizia dopo: …" e "Termina prima di: …"; nel dettaglio del task i collegamenti sono elencati sotto «Inizio collegato ai task» e «Fine collegata ai task».

**Esempio.** "Progettazione" scade giovedì 4 marzo e "Cablaggio" giovedì 11 marzo; "Collaudo" (16 ore pianificate, in sede a 8 ore al giorno) ha entrambi come «Inizio collegato ai task»: inizierà venerdì 12 marzo e scadrà lunedì 15 marzo. Se poi sposti la scadenza di "Cablaggio" a giovedì 18 marzo, "Collaudo" passa a venerdì 19 marzo (scadenza lunedì 22) e, se a sua volta è collegato a un altro task, lo sposta di conseguenza.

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
