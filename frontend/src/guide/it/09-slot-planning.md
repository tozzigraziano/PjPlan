# Pianificazione a slot

## I concetti: slot, capacità, carico {#concepts}

Un **slot di assegnazione** impegna una risorsa su un task per un intervallo di date. Ha una risorsa, una data di inizio e di fine, le «Ore allocate», un «Carico %», le eccezioni per sabato/domenica/festivi e delle note. Un task può avere **più slot**, anche su risorse diverse e in periodi lontani.

- I **giorni utili** di uno slot sono i giorni lavorativi della risorsa nell'intervallo, esclusi festività (salvo eccezione) e assenze approvate.
- La **capacità** di un giorno è `(ore al giorno della risorsa − ore dei permessi approvati) × carico %`, più l'eventuale **straordinario** dichiarato sullo slot ([Straordinario](#slot-planning-overtime)). La capacità dello slot è la somma dei suoi giorni utili.
- Le ore dello slot si **distribuiscono sui giorni utili** in proporzione alla capacità di ciascun giorno. Se non indichi le ore, lo slot usa tutta la sua capacità.
- Il «Carico %» (da 1 a 100) dice quanta parte della giornata della risorsa dedichi al task: con 50% e 8 h al giorno ogni giorno utile vale 4 h.
- Le ore assegnate del task sono sempre la somma degli slot; creare, accorciare, spostare o eliminare uno slot aggiorna subito ore assegnate e non assegnate ([Task e modello orario](#tasks-hours-hours)).

## Straordinario {#overtime}

Se per rientrare nei tempi serve lavorare **oltre la capacità normale** della risorsa (di solito 8 ore al giorno), indica lo straordinario nello slot con il campo «Straordinario al giorno (h)» della finestra dello slot (da 0 a 24, a passi di 0,25; 0 = nessuno straordinario).

- Lo straordinario è **per ogni giorno utile** dello slot e si **somma alla capacità normale** del giorno: con 8 h al giorno e «Straordinario al giorno (h)» = 2 ogni giorno utile vale 10 h, quindi uno slot di 5 giorni accetta fino a 50 «Ore allocate» invece di 40.
- Vale solo nei giorni utili: non rende utilizzabile un'assenza, una festività o un giorno senza capacità normale. Non è scalato dal «Carico %».
- Capacità normale più straordinario non possono superare **24 ore al giorno** (altrimenti l'errore `INVALID_OVERTIME`).
- L'anteprima mostra "capacità normale … h + straordinario … h = … h". Nella pianificazione lo slot ha un'etichetta con le ore di straordinario al giorno (ad esempio "+2h") e il riepilogo della corsia indica le ore di straordinario dichiarate; il dettaglio del task e l'export degli slot (colonna `overtime_hours_per_day`) lo riportano.
- Se togli o riduci lo straordinario senza indicare le ore, le ore dello slot si riscalano alla nuova capacità e quelle non più coperte tornano non assegnate sul task.
- Nel calcolo dei sovraccarichi lo straordinario dichiarato dagli slot attivi in un giorno **si somma alla capacità della risorsa di quel giorno** ([Conflitti, avvisi ed errori bloccanti](#slot-planning-conflicts)): le 10 ore dell'esempio non sono un sovraccarico. Nella vista «Carico risorse» e nella dashboard le ore disponibili comprendono lo straordinario dichiarato.

## La pagina Pianificazione {#planner-page}

Apri «Lavoro» › «Pianificazione» (scorciatoia <kbd>g</kbd> <kbd>l</kbd>). La pagina ha:

- **Barra degli strumenti:** vista «Giorno» (14 giorni dalla settimana corrente), «Settimana» (12 settimane) o «Mese» (6 mesi); frecce per spostare la finestra (di 1 settimana, 4 settimane o 3 mesi), «Oggi», «Vai alla data»; filtro «Progetti» (vedi sotto); elenco «Risorse» per scegliere quali mostrare; «Solo conflitti»; «Risorse nascoste»; «Esporta slot» ([Export slot](#reports-exports-slots)).
- **Pannello «Task da assegnare»:** i task dei progetti aperti che hanno ancora ore non assegnate (esclusi completati e annullati), con campo di ricerca, barre e scadenza. Serve il permesso di creazione sugli slot per vederlo. La **ricerca** accetta **più parole chiave**: un task compare solo se le contiene tutte, in qualsiasi ordine e anche come parte di una parola, senza distinguere maiuscole/minuscole né accenti ("citta" trova "Città"). Si cerca nei dati del task (nome, descrizione, annotazione, note, stato, luogo di esecuzione e, se hai il permesso di leggere gli utenti, il responsabile), nel **nome**, nel **codice** e nel «Codice cliente» del progetto e nel **nome del cliente** (se puoi leggere i clienti). Passando il mouse sul campo compare un promemoria; ogni scheda mostra codice e nome del progetto e il cliente.
- **Corsie delle risorse:** una per risorsa, con una colonna per giorno. A sinistra il riepilogo "ore assegnate / ore disponibili" del periodo visibile. Sono colorati i giorni di «Festività», «Non lavorativo», «Assenza», permesso orario e «Blocco trasferte»; i giorni con carico oltre la disponibilità sono evidenziati come «Sovraccarico».
- **Legenda** dei colori sopra la griglia.

Gli slot sono barre colorate per progetto, con il nome del task e le ore. Filtri e finestra temporale sono memorizzati nell'indirizzo della pagina. Senza i permessi di modifica la pagina è in sola lettura.

**Il filtro «Progetti» aiuta a scegliere il progetto giusto.** Ogni voce mostra il **codice interno** e il nome del progetto, il **cliente** (se puoi leggere i clienti), il «Cod. cliente» (se presente) e il **numero di task non ancora assegnati**, ad esempio "P-2027-01 · Linea 3 — Rossi · Cod. cliente: CLI-9 · 3 da assegnare". Per "non assegnato" si intende la stessa regola del pannello «Task da assegnare»: task non completato né annullato, di un progetto aperto, con ore pianificate non ancora coperte da slot (anche se assegnato solo in parte); i progetti chiusi mostrano «Chiuso» al posto del conteggio. Il conteggio usa i dati già caricati dalla pagina e si aggiorna con gli slot creati o eliminati.

**Il filtro «Progetti» non nasconde gli altri progetti.** Scegliendo un progetto, le **assegnazioni delle stesse risorse su task di altri progetti restano visibili** con una colorazione **neutra** (grigio, bordo tratteggiato) e una voce dedicata nella legenda, così vedi dove le risorse sono già occupate e dove inserire i nuovi slot. Gli slot di altri progetti sono **solo di consultazione** da questo filtro: non si trascinano, non si ridimensionano, non si selezionano per l'eliminazione e un clic apre il task a cui appartengono. Il pannello dei task da assegnare e gli avvisi di sovraccarico continuano a considerare tutti gli slot della risorsa. Scegliendo «Tutti» tornano i colori normali.

## Assegnare con il drag-and-drop {#drag-drop}

1. Apri la Pianificazione e scegli la vista (per assegnare a giorni precisi usa «Giorno»; per periodi lunghi «Settimana» o «Mese»).
2. Nel pannello «Task da assegnare» trova il task (campo di ricerca o scorrimento).
3. **Trascina la scheda del task** sulla corsia della risorsa, nel giorno desiderato. L'inizio dello slot si aggancia al giorno rilasciato nella vista «Giorno», al lunedì della settimana nella vista «Settimana» e al primo del mese nella vista «Mese».
4. Si apre la finestra «Nuovo slot», già compilata: risorsa, «Data inizio», «Data fine» (calcolata per coprire le ore ancora da assegnare, con carico 100%) e ore suggerite. Modifica quello che serve.
5. Leggi l'**anteprima** in basso: giorni utili, capacità, ore e l'elenco di errori (rossi) e avvisi (arancio) ([Conflitti, avvisi ed errori](#slot-planning-conflicts)).
6. Premi «Assegna». Il task resta nel pannello finché ha ore non assegnate.

**Modificare uno slot esistente:**

- **Sposta:** trascinalo su un altro giorno o su un'altra corsia (altra risorsa). Viene salvato subito e mantiene la durata in giorni di calendario.
- **Ridimensiona:** trascina la maniglia sul bordo sinistro o destro. Il bordo opposto resta fermo.
- **Modifica in dettaglio:** clicca sullo slot per aprire «Modifica slot» (risorsa, date, ore, carico, straordinario, eccezioni, note); da lì puoi anche eliminarlo con «Elimina».
- Se la modifica è rifiutata (errore bloccante) compare un messaggio e lo slot resta com'era, evidenziato.
- Gli slot di task completati o annullati o di progetti chiusi non sono modificabili: il clic apre il task.

Se cambi le date senza indicare le ore, le ore dello slot vengono **riscalate** in proporzione alla nuova capacità: è il meccanismo che restituisce al task le ore non più coperte ([Interruzioni](#interruptions)).

## Periodi non contigui e alternati {#non-contiguous}

Uno slot copre sempre un intervallo continuo di date. Per lavorare a periodi discontinui o alternati (giorni singoli, settimane, mesi, finestre ripetute) crei **più slot dello stesso task**, anche sulla stessa risorsa.

**Esempio:** un task da 40 h si svolge lunedì–mercoledì delle settimane 1 e 3.

1. Trascina il task sulla corsia della risorsa, lunedì della settimana 1; imposta la fine al mercoledì e le «Ore allocate» a 20 → «Assegna».
2. Il task è ancora nel pannello (restano 20 h non assegnate): trascinalo di nuovo sul lunedì della settimana 3, fine mercoledì, «Ore allocate» 20 → «Assegna».
3. Le due barre sono separate e le tre barre del task mostrano 40 h assegnate.

Indica sempre le ore dei singoli slot quando ne crei più d'uno, altrimenti il primo slot userebbe tutta la sua capacità e potrebbe superare le ore pianificate (avviso `TASK_OVER_ALLOCATED`). Puoi anche ripartire lo stesso task tra risorse diverse creando uno slot per ciascuna.

## Eccezioni: sabato, domenica, festivi {#exceptions}

I giorni lavorativi della risorsa (di norma lunedì–venerdì) non vengono mai modificati per un singolo lavoro. Per lavorare in un giorno normalmente non lavorativo si usano le **eccezioni dello slot**:

- «Sabato», «Domenica»: rendono utilizzabili quei giorni per questo slot.
- «Festivi»: rende utilizzabili le festività che cadono in un giorno lavorativo.

Si attivano nella finestra dello slot, sezione «Eccezioni». Sul task («Eccezioni giorni lavorativi») puoi impostare i valori predefiniti con cui si propongono i nuovi slot.

Regole utili:

- Una festività che cade di sabato o domenica richiede **entrambe** le eccezioni (ad esempio «Domenica» e «Festivi» per la domenica di Pasqua).
- Un'assenza approvata esclude sempre il giorno, anche con le eccezioni.
- L'anteprima mostra subito quanti giorni utili e quante ore di capacità ottieni.

**Esempio:** per un intervento che include un sabato e una domenica con una risorsa che lavora da lunedì a venerdì, apri lo slot e spunta «Sabato» e «Domenica»: i due giorni entrano nel calcolo e la scheda della risorsa resta invariata.

## Conflitti, avvisi ed errori bloccanti {#conflicts}

Quando salvi uno slot l'applicazione lo valuta e distingue due casi:

- **Errori bloccanti:** lo slot non viene salvato; il messaggio dice cosa correggere.
- **Avvisi:** lo slot viene salvato ma i problemi sono evidenziati e segnalati.

**Errori bloccanti** (codice → significato in parole semplici):

| Codice | Cosa significa | Come risolvere |
| --- | --- | --- |
| `NO_USABLE_DAYS` | Nell'intervallo non c'è nessun giorno lavorativo per la risorsa («Nessun giorno lavorativo utile nell'intervallo per questa risorsa.») | Allarga le date o attiva le eccezioni sabato/domenica/festivi |
| `RESOURCE_UNAVAILABLE` | Tutti i giorni lavorativi dell'intervallo sono coperti da assenze o permessi approvati | Sposta lo slot o scegli un'altra risorsa |
| `TRAVEL_BLOCKED` | Il task è «Presso il cliente» e la risorsa ha blocchi trasferte in alcuni giorni utili | Escludi quei giorni, scegli un'altra risorsa o cambia il luogo del task |
| `CAPACITY_EXCEEDED` | Le ore indicate superano la capacità dello slot (straordinario incluso) | Riduci le ore, allunga lo slot, alza il carico % o dichiara uno straordinario |
| `INVALID_OVERTIME` | Capacità normale più straordinario superano 24 ore al giorno | Riduci lo straordinario |
| `SLOT_RANGE_TOO_LONG` | Lo slot dura più di 3 anni | Dividi in più slot |
| `INVALID_DATE_RANGE` | La data di inizio è dopo la data di fine | Correggi le date |

**Avvisi** (non bloccanti):

| Codice | Cosa significa |
| --- | --- |
| `ABSENCE_OVERLAP` | Alcuni giorni dello slot sono esclusi perché la risorsa ha assenze approvate |
| `RESOURCE_OVERLOAD` | In alcuni giorni la **somma delle ore** degli slot della risorsa supera la sua capacità (ore al giorno meno permessi, più lo straordinario dichiarato dagli slot di quel giorno) |
| `TASK_OVER_ALLOCATED` | Le ore assegnate superano le ore pianificate del task |

**Sovrapposizione non è conflitto.** Due o più slot della stessa risorsa possono coprire gli stessi giorni senza alcun avviso, finché la somma delle ore di ogni giorno resta entro la capacità (ad esempio 4 h + 4 h su una giornata da 8 h). Avvisi, notifiche, evidenziazioni nella corsia e filtro «Solo conflitti» compaiono **solo quando la somma delle ore supera la capacità**.

**Dove li vedi:**

- Nell'**anteprima** della finestra dello slot, aggiornata mentre cambi i campi.
- Dopo il salvataggio, un avviso «Slot salvato con avvisi» e gli slot coinvolti nel sovraccarico segnati con un punto esclamativo e un contorno tratteggiato nella corsia; il filtro «Solo conflitti» mostra solo quelli.
- Nella vista «Avvisi» ([Avvisi](#advanced-views-alerts)) e, per i sovraccarichi, in una **notifica** al responsabile del task, al project manager e agli utenti collegati alla risorsa.

**Come risolverli:** accorcia o sposta uno degli slot, riduci il «Carico %», dichiara lo straordinario necessario, assegna il lavoro a un'altra risorsa o ridistribuisci le ore.

## Selezione multipla ed eliminazione {#multi-select}

Con <kbd>Ctrl</kbd>, <kbd>Cmd</kbd> o <kbd>Maiusc</kbd> premuti, cliccando uno slot lo si aggiunge o toglie dalla selezione (da tastiera: <kbd>Spazio</kbd> sullo slot attivo). Una barra mostra il numero di slot selezionati con «Elimina selezionati» (dopo conferma) e «Annulla selezione». Le ore degli slot eliminati tornano non assegnate sui rispettivi task. L'eliminazione richiede il permesso di eliminazione sugli slot.

## Da tastiera {#keyboard}

La pianificazione si può usare senza il mouse:

- Sulla scheda di un task, il pulsante «Assegna…» apre la finestra «Nuovo slot» dove scegli risorsa e date con i campi del modulo, senza trascinare.
- Con il tasto <kbd>Tab</kbd> raggiungi ogni slot: <kbd>Invio</kbd> apre «Modifica slot», <kbd>Spazio</kbd> lo seleziona.
- Spostare o ridimensionare uno slot da tastiera equivale a cambiare le date nel modulo di modifica.
- <kbd>Esc</kbd> chiude la finestra. La Bacheca Kanban ha un selettore dello stato come alternativa al trascinamento.

## Dal dettaglio del task {#from-task}

Puoi creare e modificare gli slot anche dalla pagina del task: sezione «Slot di assegnazione», pulsante «Nuovo slot» (stessa finestra con anteprima) e, per ogni riga, modifica ed elimina. Una tabella elenca risorsa, periodo, ore, carico, straordinario ed eccezioni di ogni slot.
