### 01. Assegnazione task a risorsa
- [x] Completato
- Dove: /planning
- Succede: Giustamente il sistema assegna le ore agli utenti sulla base della loro capacità che è generalmente 8 ore al giorno. Il problema avviene quando ad esempio è richiesto di fare dello straordinario per rientrare con i tempi previsti dal task.
- Atteso: Quando assegno un task a una risorsa mi deve permettere di assegnare anche ore superiori alla capacità di quella risorsa, indicando magari quanto straordinario al giorno è richiesto da quell'assegnazione.
- Tipo: miglioria — Priorità: alta

### 02. Creazione e Modifica Task
- [x] Completato
- Dove: /projects/tasks
- Succede: Nel modal di creazione e modifica ci sono i campi Luogo di Esecuzione e se imposto Presso il Cliente viene visualizzato l'indirizzo del cliente. Subito sotto trovo Sede ma non ho capito a cosa serva, a mio avviso è superflua e va rimossa.
- Atteso: Il campo Sede non dovrebbe essere presente o dovrebbe avere una funzione chiara e comprensibile per l'utente.
- Tipo: miglioria — Priorità: bassa

### 03. Campo Provincia su Indirizzo Cliente
- [x] Completato
- Dove: /clients
- Succede: Nel modal di creazione e modifica cliente non c'è il campo Provincia sotto l'indirizzo.
- Atteso: Il campo Provincia dovrebbe essere presente.
- Tipo: miglioria — Priorità: media

### 04. Latitudine e Longitudine su Indirizzo Cliente
- [x] Completato
- Dove: /clients
- Succede: Nel modal di creazione e modifica cliente non ci sono i campi Latitudine e Longitudine sotto l'indirizzo.
- Atteso: I campi Latitudine e Longitudine dovrebbero essere presenti in quanto richiesti dalla mappa.
- Tipo: miglioria — Priorità: media

### 05. Elenco Risorse che hanno contribuito al progetto
- [x] Completato
- Dove: /projects
- Succede: Nella pagina di dettaglio di un progetto è assente un elenco chiaro delle risorse che hanno contribuito al progetto.
- Atteso: Dovrebbe esserci un elenco delle risorse che hanno contribuito al progetto, con informazioni su nome, ruolo, ore di contributo e task assegnati.
- Tipo: miglioria — Priorità: media

### 06. Allegati
- [x] Completato
- Dove: /projects/attachments
- Succede: Nel modal di gestione degli allegati il percorso va scritto manualmente.
- Atteso: Mi va bene poter scrivere manualmente il percorso ma aggiungerei anche un pulsante per selezionare il file dal filesystem. Aggiungerei sulle impostzioni applicazione di poter configurare se mantenere il file nel percorso specificato o copiarlo in una cartella dedicata, in questo caso il sistema dovrebbe gestire automaticamente la copia del file nella cartella dedicata e aggiornare il percorso di conseguenza.
- Tipo: miglioria — Priorità: media

### 07. Esportazione PDF
- [x] Completato
- Dove: tutte le esportazioni
- Succede: Ci sono sovrapposizioni di scritte nel PDF esportato, rendendo difficile la lettura delle informazioni.
- Atteso: L'esportazione in PDF dovrebbe avere un layout chiaro e leggibile, senza sovrapposizioni di testo, garantendo che tutte le informazioni siano correttamente visualizzate.
- Tipo: bug — Priorità: media

### 08. Gestione Collegamenti tra Task
- [x] Completato (interpretazione da confermare: "inizio collegato" = predecessori, inizio = giorno dopo la scadenza più tardiva; "fine collegata" = successori, scadenza = giorno prima dell'inizio più vicino)
- Dove: /projects/tasks
- Succede: Non è chiaro come gestire i collegamenti tra task, ad esempio dipendenze o relazioni tra task.
- Atteso: Nel modal per ogni task posso impostare Inizio, Scadenza e monte ore. Sulla base della pianificazione del proetto il sistema dovrebbe ricalcolare le date di inizio o di fineNel modal sono presenti i campi "inizio collegato al task" e "fine collegato al task". Questi campi dovrebbero permettere di selezionare più di un task.
- Tipo: miglioria — Priorità: media

### 09. Email a risorsa
- [x] Completato
- Dove: /resources
- Succede: Non viene compilato automaticamente il campo destinatario.
- Atteso: Il campo destinatario dovrebbe essere compilato automaticamente con l'indirizzo email della risorsa selezionata.
- Tipo: miglioria — Priorità: media

### 10. Gantt
- [x] Completato
- Dove: /gantt
- Succede: Ho cancellato il progetto di test e navigando nel Gantt vedevo ancora i task del progetto cancellato, aggiornando la pagina scompaiono.
- Atteso: Il Gantt non dovrebbe mostrare i task dei progetti cancellati, anche senza aggiornare la pagina.
- Tipo: miglioria — Priorità: media

### 11. Projects
- [x] Completato
- Dove: /projects - creazione nuovo progetto
- Succede: Il campo code identifica il nostro codice assegnato al progetto. Alcuni clienti definiscono anche un loro codice identificativo che attualmente sto inserendo nel campo descrizione.
- Atteso: Sarebbe utile avere un campo separato per il codice identificativo del cliente, in modo da non doverlo inserire nel campo descrizione.
- Tipo: miglioria — Priorità: media

### 12. Projects
- [x] Completato
- Dove: /projects - creazione nuovo progetto
- Succede: I campi Start Date ed End Date per come li gestiamo non ho date da inserire.
- Atteso: Direi di togliere i campi Start Date ed End Date, nella vista progetto vanno visualizzate Start Date ed End Date in base alle date di inizio e fine task o milestone.
- Tipo: miglioria — Priorità: media

### 13. Projects
- [x] Completato
- Dove: /projects
- Succede: Non c'è nessun pulsante che mi permetta di copiare un progetto esistente.
- Atteso: Sarebbe utile avere un pulsante per copiare un progetto esistente, in modo da poter creare rapidamente un nuovo progetto basato su uno già esistente senza dover passare per i template, il motivo è che mi trovo progetti gemelli.
- Tipo: miglioria — Priorità: media

### 14. Planning / Alerts
- [x] Completato
- Dove: /planning e /alerts
- Succede: Quando alloco più di un task ad una risorsa ricevo una notifica di alert anche se la somma delle ore non supera la capacità della risorsa.
- Atteso: La notifica di alert dovrebbe comparire solo quando la somma delle ore allocate supera la capacità della risorsa.
- Tipo: miglioria — Priorità: media

### 15. Projects
- [x] Completato
- Dove: /projects
- Succede: Ho sbagliato ad inserire un codice progetto e ho messo lo stesso codice di un altro progetto.
- Atteso: Il sistema dovrebbe impedire la creazione di un progetto con un codice già esistente, parlo solamente del nostro codice progetto e non di quello che ho chiesto di inserire tra i punti precedenti.
- Tipo: miglioria — Priorità: media

### 16. Projects
- [x] Completato
- Dove: /projects
- Succede: I progetti attualmente sono visualizzati nella lista nell'ordine in cui sono stati creati.
- Atteso: Sarebbe utile avere la possibilità di ordinare i progetti nella lista in base a criteri diversi dalla data di creazione, impostando come default per codice progetto, lasciando comunque possibilità di ordinari per nome, per Cliente, per Project Manager
- Tipo: miglioria — Priorità: media

### 17. Planning
- [ ] Completato
- Dove: /planning
- Succede: Assegnando un task di durata maggiore alla capacità della risorsa, pre-imposta + giorni. Se aumento il valore dello straordinario, il sistema non aggiorna automaticamente la distribuzione dei giorni aggiuntivi.
- Atteso: Il sistema dovrebbe aggiornare automaticamente la distribuzione dei giorni aggiuntivi in base al valore dello straordinario impostato.
- Tipo: bug — Priorità: media

### 18. Planning
- [ ] Completato
- Dove: /planning
- Succede: Se assegno un task di durata maggiore alla capacità della risorsa il sistema lo distribuisce automaticamente su più giorni. Il tempo libero viene calcolato per tutti i giorni interessati e non viene lasciato disponibile solo nell'ultimo giorno, questo rende l'assegnazione di altre attività più complicata.
- Atteso: Il sistema dovrebbe allocare a pieno la capacità della risorsa nei giorni interessati, lasciando il tempo libero disponibile solo nell'ultimo giorno.
- Tipo: miglioria — Priorità: media

### 19. Allegati
- [ ] Completato
- Dove: /projects/attachments
- Succede: La selezione file importa sempre il file nel percorso specificato per l'archiviazione locale.
- Atteso: Il sistema, in base alle impostazioni dell'applicazione, dovrebbe gestire automaticamente la copia del file nella cartella dedicata o compilare il percorso senza copiare il file.
- Tipo: miglioria — Priorità: media

### 20. Codice Progetto Cliente
- [ ] Completato
- Dove: /clients
- Succede: Nella pagina clienti dove vedo l'elenco dei progetti non viene visualizzato il codice cliente.
- Atteso: Il sistema dovrebbe visualizzare il codice cliente accanto a ciascun progetto nell'elenco dei progetti della pagina clienti.
- Tipo: miglioria — Priorità: media

### 21. Codice Cliente
- [ ] Completato
- Dove: /clients
- Succede: Non abbiamo inserito un campo dedicato al codice cliente.
- Atteso: Il sistema dovrebbe prevedere un campo dedicato al codice cliente nella scheda cliente.
- Tipo: miglioria — Priorità: media

### 22. Offers
- [ ] Completato
- Dove: projects/../offers
- Succede: Difficoltà di inserimento informazioni formattate in note offerta. Assenza informazioni offerta.
- Atteso: Il sistema dovrebbe permettere testo markdown nelle note offerta. Sono da aggiungere anche le informazioni principali dell'offerta come codice offerta, periodo di esecuzione attività in offerta (data di inizio e fine, si parla solo dell'installazione ed assistenza presso cliente), stato dell'offerta (in corso, inviata, accettata, rifiutata).
- Tipo: miglioria — Priorità: media

### 23. Offers
- [ ] Completato
- Dove: projects/../offers
- Succede: Non ho modo di allegare o linkare documenti alle offerte.
- Atteso: Il sistema dovrebbe permettere di allegare o linkare documenti alle offerte con la stessa logica di come avviene per i progetti.
- Tipo: miglioria — Priorità: media

### 24. Offers
- [ ] Completato
- Dove: /offers
- Atteso: Sarebbe da aggiungere la possibilità di inserire offerte non legate a progetti esistenti, dando modo di associare il cliente. Va previsto poi un pulsante per creare un nuovo progetto direttamente dall'offerta qualora venga accettata, con la creazione l'offerta viene automaticamente collegata al nuovo progetto.
- Tipo: aggiunta — Priorità: media

### 25. Planning
- [ ] Completato
- Dove: /planning
- Succede: Le viste mese e settimana non permettono di capire a colpo d'occhio i giorni occupati dalle risorse.
- Atteso: Il sistema dovrebbe riportare il numero del giorno come header delle colonne nelle viste mese e settimana, in modo da rendere immediatamente visibile quali giorni sono occupati dalle risorse. Con un elenco lungo di risorse potrebbe essere utile avere anche l'indicazione del numero di giorno anche come tooltip al passaggio del mouse.
- Tipo: modifica — Priorità: media

### 26. Calendario Offerte
- [ ] Completato
- Dove: /offers/calendar
- Atteso: Sarebbe utile una vista che permette di visualizzare i periodi di attività delle offerte in un formato calendario in modo da avere una visione immediata delle tempistiche e delle sovrapposizioni tra le offerte. Il calendario deve visualizzare sia le offerte legate a progetti sia quelle non legate a progetti, con la possibilità di filtrare per stato dell'offerta (lo stato rifiutata non viene mai mostrato, nemmeno selezionando mostra tutto, si può al limite prevedere una spunta per mostrarle).
- Tipo: aggiunta — Priorità: media

### 27. Caratteri Speciali
- [ ] Completato
- Dove: /clients, /projects, /offers
- Succede: Non sono riuscito ad incollare un indirizzo Polacco.
- Atteso: Il sistema dovrebbe permettere l'inserimento e la visualizzazione corretta di caratteri speciali e di indirizzi internazionali nei campi di testo senza causare problemi di visualizzazione o di salvataggio.
- Tipo: miglioria — Priorità: media

### 28. Badge Progetto
- [ ] Completato
- Dove: /projects
- Succede: Aprendo un progetto non ho visibilità immediata sul numero di attività aperte, interventi, segnalazioni attive, allegati, offerte, ...
- Atteso: Sarebbe utile avere dei badge o indicatori visivi che mostrino immediatamente il numero di attività aperte, interventi, segnalazioni attive, allegati, offerte, ... all'interno di un progetto direttamente sulla barra dei titoli.
- Tipo: miglioria — Priorità: media

### 29. Ordinamento Task
- [ ] Completato
- Dove: /projects/:id/tasks
- Succede: Mi capita di inserire i task a ritroso o comunque in un ordine non cronologico, rendendo difficile avere una visione immediata delle attività più urgenti.
- Atteso: Il sistema, per i task che hanno una data di scadenza, dovrebbe ordinarli automaticamente in ordine cronologico, in modo da avere una visione immediata delle attività più urgenti. Per i task senza data di scadenza deve essere possibile ordinarli manualmente.
- Tipo: miglioria — Priorità: media

### 30. Task Date
- [ ] Completato
- Dove: /projects/:id/tasks
- Succede: Il collegamento tra i task e le loro date di inizio/scadenza funziona solo quando collego non più di 2 task, mi spiego, quando collego tipo una data di scadenza, quindi il task deve essere completato prima dell'inizio di un altro, la data di inizio di quel task non viene compilata automaticamente, non ho quindi la data di riferimento per collegare un altro task.
- Atteso: Il sistema dovrebbe calcolare automaticamente le date di inizio e scadenza dei task collegati, in modo da avere sempre una visione chiara delle dipendenze temporali tra i task, per il calcolo delle date è da inserire tra le impostazioni applicazione una sezione dove posso impostare le ore giornaliere in base al tipo di esecuzione (in sede, da remoto, presso cliente) in quanto spesso consideriamo 8 ore in sede, 8 da remoto, 10 presso cliente, ma devo poter scegliere.
- Tipo: miglioria — Priorità: media