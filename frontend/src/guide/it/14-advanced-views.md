# Viste avanzate

Il gruppo «Viste» del menu raccoglie le schermate di sola analisi e controllo. Ognuna richiede la lettura delle sezioni di cui usa i dati ([Indice delle schermate](#screens-index)); le parti facoltative (slot, risorse, riunioni, milestone, sedi, assenze) compaiono solo se hai anche il relativo permesso. Dove la specifica elenca soltanto il nome di una vista, questa guida descrive l'**interpretazione adottata dall'applicazione**.

Le viste condividono gli stessi dati di progetti, task e slot e si **riallineano dopo ogni modifica**: se elimini un progetto o un task, questo sparisce subito da Gantt, Kanban, dashboard e dalle altre viste (senza ricaricare la pagina); creazione, copia e modifica di progetti, task, slot e consuntivi fanno ricaricare i dati alla visita successiva.

## Dashboard {#dashboard}

La Dashboard (scorciatoia <kbd>g</kbd> <kbd>d</kbd>) è la pagina iniziale per tutti i ruoli tranne «Risorsa». Mostra indicatori (KPI) con grafici a ciambella e a barre; ogni grafico ha legenda con i valori e un'alternativa testuale per i lettori di schermo.

I widget disponibili:

- «Progetti aperti e chiusi»;
- «Ore pianificate, consuntivate, residue» con la percentuale consuntivata;
- «Task per stato»;
- «Task oltre le ore pianificate»;
- «Carico delle risorse» (prossime 4 settimane, risorse più cariche; richiede la lettura di risorse e slot);
- «Scadenze imminenti» (task aperti con ore residue e scadenza entro 14 giorni, scaduti inclusi);
- «Avvisi» (finestra di 14 giorni; richiede la lettura di task e slot).

**Filtrare e ordinare.** Con i filtri della dashboard scegli un cliente e/o un progetto; «Ordina elenchi» ordina le liste per «Scadenza», «Nome», «Ore residue» o «Eccedenza».

**Personalizzare.** Premi «Personalizza»: puoi mostrare o nascondere ogni widget e cambiarne l'ordine con le frecce; «Ripristina predefinito» torna alla disposizione iniziale.

> **Dove sono salvate le scelte.** Widget visibili, ordine, filtri e ordinamento sono salvati **solo nel browser che stai usando**, per il tuo utente: non vengono memorizzati sul server e non si ritrovano su un altro computer o browser. Cancellando i dati del sito tornano i valori predefiniti.

## Gantt {#gantt}

La vista «Gantt» ha due modalità, scelte in «Tipo di Gantt», e uno zoom a giorno, settimana o mese.

- **«Per progetto»:** scegli il progetto; i task sono raggruppati per revisione («Senza revisione» per gli altri) e le milestone compaiono come marcatori. La barra di ogni task va dalla data di inizio alla scadenza; se il task non ha date la barra copre il periodo degli slot (segnalato in legenda come «Periodo ricavato dagli slot (task senza date)»); con una sola data compare un marcatore; senza date né slot il task resta in elenco con l'indicazione «Senza date» e nessuna barra. La barra mostra la quota assegnata e quella consuntivata (la stessa logica delle tre barre) e l'eccedenza oltre il pianificato; un indicatore segna oggi.
- **«Per risorsa»:** mostra la timeline delle risorse con i loro slot, festività, assenze, permessi e blocchi trasferte, **in sola lettura** («Sola lettura: per modificare gli slot usa la Pianificazione.»).

## Bacheca Kanban {#kanban}

La «Bacheca Kanban» (<kbd>g</kbd> <kbd>k</kbd>) mostra i task in colonne per stato: «Aperto», «In corso», «Completato», «In pausa», «Annullato».

1. Filtra per «Progetti», «Responsabile» o «Risorsa».
2. **Cambia lo stato** trascinando la scheda in un'altra colonna, oppure, da tastiera o da tocco, con il selettore dello stato presente sulla scheda.
3. La modifica è immediata; se il server la rifiuta (ad esempio perché il progetto è chiuso) la scheda torna dov'era e compare un messaggio.

La bacheca è in sola lettura per i progetti chiusi e per chi non ha il permesso di modifica sui task. Lo stato «Completato» o «Annullato» chiude il task ([Stati del task](#tasks-hours-statuses)).

## Carico risorse {#resource-load}

La vista «Carico risorse» è una mappa di calore delle ore assegnate rispetto alle ore disponibili di ogni risorsa, per giorno, settimana o mese. La disponibilità è la capacità del calendario della risorsa, già al netto di festività, assenze e permessi. Il colore indica il livello: «Libero», «Basso (< 50%)», «Medio (< 85%)», «Alto (fino al 100%)» e «Sovraccarico (> 100%)».

Puoi filtrare per «Tipo risorsa», «Reparto» e progetto, mostrare «Solo sovraccarichi» e includere le «Risorse nascoste». Cliccando una cella si apre la Pianificazione sullo stesso periodo, dove modificare gli slot.

## Avvisi {#alerts}

La vista «Avvisi» (<kbd>g</kbd> <kbd>a</kbd>) raggruppa per tipo ciò che richiede attenzione, nei prossimi giorni a scelta in «Giorni di anticipo» (7, 14, 30 o 60; predefinito 14):

- «Scadenze imminenti»: task aperti con ore residue e scadenza vicina o già superata;
- «Ore oltre il pianificato»: task con consuntivo superiore alle ore pianificate;
- «Conflitti e sovraccarichi di slot»: i giorni in cui la somma delle ore assegnate a una risorsa supera la sua capacità (straordinario dichiarato incluso); la semplice sovrapposizione di slot entro la capacità non compare;
- «Conflitti con blocchi trasferte»: slot di task presso il cliente in giorni di blocco trasferte.

Ogni avviso ha il testo in lingua e i collegamenti a task, progetto o risorsa. Il menu mostra, accanto ad «Avvisi», il numero degli avvisi attivi, aggiornato quando entri nell'applicazione, quando la finestra torna in primo piano e ogni 5 minuti. Con l'ambito «Solo propri» vedi solo gli avvisi dei tuoi task.

## Revisione attività {#review}

«Revisione attività» è una **tabella di controllo di tutti i task** (interpretazione adottata): per ciascuno mostra stato, responsabile, scadenza, ore pianificate, consuntivate e residue, completamento, eccedenza e lo stato rispetto alla scadenza ([Stato rispetto alla scadenza](#tasks-hours-deadline)).

1. Filtra con la ricerca, «Progetti», «Stato», il responsabile, «Rispetto alla scadenza» e «Solo oltre il pianificato».
2. Ordina cliccando l'intestazione di una colonna (di nuovo per invertire).
3. Cambia lo stato di un task direttamente dalla riga, se hai il permesso.

## Annotazioni {#annotations}

La vista «Annotazioni» raccoglie in un solo posto il campo «Annotazione» dei task di tutti i progetti (interpretazione adottata).

1. Con «Mostra» scegli «Con annotazione», «Da annotare» (task aperti senza annotazione) o «Tutti».
2. Filtra per progetto o cerca per testo.
3. Scrivi o correggi l'annotazione sul task («Aggiungi» per i task che ne sono privi); è un testo semplice, e lasciandolo vuoto l'annotazione viene rimossa. Serve il permesso di modifica sui task.

## Mappa attività {#map}

La «Mappa attività» mostra su una mappa (Leaflet con tessere OpenStreetMap) gli **indirizzi dei clienti e le sedi che hanno coordinate**, con i task che li usano: nel popup di ogni luogo trovi i task con il loro stato e il collegamento al progetto.

- Filtri: «Cliente», «Progetti», «Solo luoghi con task», «Solo task aperti».
- Il riepilogo indica quanti luoghi sono sulla mappa e quanti **senza coordinate**; questi ultimi sono elencati a parte, perché non possono essere posizionati. L'applicazione non fa geocodifica.
- Le tessere richiedono una connessione a Internet: se non si caricano la pagina lo segnala e restano utilizzabili marcatori ed elenco.
- Le coordinate degli indirizzi dei clienti si inseriscono nella scheda del cliente ([Indirizzi](#registries-addresses)); quelle delle sedi non si inseriscono dall'interfaccia ([Sedi e coordinate](#registries-plants)).

## Calendario controlli {#calendar}

Il «Calendario controlli» è un **calendario mensile** (interpretazione adottata) che riunisce le date già presenti nei dati: «Scadenza task», «Milestone», «Riunione» (anche le ricorrenti, ogni settimana dal giorno di inizio), «Assenza» (solo approvate), «Blocco trasferte» e «Festività».

1. Naviga con «Mese precedente» e «Mese successivo».
2. Filtra per progetto, risorsa e tipo di elemento con le spunte.
3. Clicca un giorno per leggerne i dettagli; le celle troppo piene mostrano "+N altri".

Non è un calendario in cui inserire eventi: le voci si creano nelle rispettive schermate (task, milestone, riunioni, assenze...).
