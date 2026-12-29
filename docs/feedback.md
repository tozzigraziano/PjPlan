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
- [x] Completato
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
- [x] Completato
- Dove: projects/../offers
- Succede: Difficoltà di inserimento informazioni formattate in note offerta. Assenza informazioni offerta.
- Atteso: Il sistema dovrebbe permettere testo markdown nelle note offerta. Sono da aggiungere anche le informazioni principali dell'offerta come codice offerta, periodo di esecuzione attività in offerta (data di inizio e fine, si parla solo dell'installazione ed assistenza presso cliente), stato dell'offerta (in corso, inviata, accettata, rifiutata).
- Tipo: miglioria — Priorità: media

### 23. Offers
- [x] Completato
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
- [x] Completato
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
- [x] Completato
- Dove: /projects/:id/tasks
- Succede: Il collegamento tra i task e le loro date di inizio/scadenza funziona solo quando collego non più di 2 task, mi spiego, quando collego tipo una data di scadenza, quindi il task deve essere completato prima dell'inizio di un altro, la data di inizio di quel task non viene compilata automaticamente, non ho quindi la data di riferimento per collegare un altro task.
- Atteso: Il sistema dovrebbe calcolare automaticamente le date di inizio e scadenza dei task collegati, in modo da avere sempre una visione chiara delle dipendenze temporali tra i task, per il calcolo delle date è da inserire tra le impostazioni applicazione una sezione dove posso impostare le ore giornaliere in base al tipo di esecuzione (in sede, da remoto, presso cliente) in quanto spesso consideriamo 8 ore in sede, 8 da remoto, 10 presso cliente, ma devo poter scegliere.
- Tipo: miglioria — Priorità: alta

### 31. Ricerca Task in Pianificazione
- [x] Completato
- Dove: /planning
- Succede: Quando cerco un task nella pianificazione, non sempre riesco a trovarlo facilmente.
- Atteso: è da potenziare la funzionalità di ricerca dei task nella pianificazione, in modo da renderla più efficace e veloce, magari a parole chiave e cercando non solo i dati dei task ma anche nel nome progetto e nome cliente al quale il task è associato, nonché nei codici progetto interno e del cliente.
- Tipo: miglioria — Priorità: media

### 32. Filtri Avanzati Pianificazione
- [x] Completato
- Dove: /planning
- Succede: Quando visualizzo la pianificazione, il filtro progetti visualizza solo il nome del progetto, senza informazioni aggiuntive come il cliente associato.
- Atteso: Il filtro progetti dovrebbe mostrare anche informazioni aggiuntive come il cliente associato, il codice progetto interno e quello del cliente, in modo da facilitare la selezione del progetto corretto. È inoltre da visualizzare anche il numero di task non ancora assegnati per quel progetto.
- Tipo: miglioria — Priorità: media

### 33. Stato Progetto
- [x] Completato
- Dove: /projects/:id
- Succede: L'impostazione dello stato progetto aperto/chiuso è poco utile se devo modificarla nei dati del progetto.
- Atteso: La soluzione migliore è permettere di impostare aperto/chiuso direttamente nelle revisioni del progetto, lo stato del progetto deve essere aggiornato di conseguenza (aperto quando almeno una revisione è ancora aperta, chiuso quando tutte le revisioni sono chiuse).
- Tipo: miglioria — Priorità: media

### 34. Dashboard
- [ ] Completato
- Dove: /dashboard
- Succede: La dashboard attuale non fornisce una visione chiara dello stato dei progetti e dei task, rendendo difficile avere un quadro generale delle attività non ancora assegnate.
- Atteso: La dashboard dovrebbe mostrare chiaramente il numero di task non ancora assegnati, insieme ad altre informazioni sintetiche sullo stato dei progetti e dei task, in modo da avere una visione immediata delle attività che richiedono attenzione.
- Tipo: miglioria — Priorità: alta

### 35. Gantt
- [ ] Completato
- Dove: /gantt
- Succede: L'attuale visualizzazione Gantt non da visibilità immediata dei task non ancora assegnati.
- Atteso: è necessario che la visualizzazione Gantt evidenzi chiaramente i task non ancora assegnati, in modo da poterli individuare rapidamente e assegnare le risorse necessarie, l'idea è di utilizzare un colore per distinguerli dagli altri task.
- Tipo: miglioria — Priorità: alta

### 36. Stato Progetto
- [ ] Completato
- Dove: /projects/:id
- Succede: Non c'è una visibilità chiara dello scostamento del monte ore previsto rispetto a quello effettivo.
- Atteso: Lo stato del progetto dovrebbe mostrare chiaramente lo scostamento tra il monte ore previsto e quello effettivo, in modo da avere una visibilità immediata delle eventuali discrepanze e poter intervenire tempestivamente. Lo scostamento dovrebbe essere visualizzato anche sui task completati in base alle ore consuntivate.
- Tipo: miglioria — Priorità: media

### 37. Incolla da App Esterne
- [x] Completato
- Dove: /tasks
- Succede: Quando copio dati da applicazioni esterne (come Email, Excel, ...) in un campo markdown il formato non viene mantenuto correttamente e i dati non vengono riconosciuti.
- Atteso: La funzionalità di incolla dovrebbe riconoscere automaticamente i dati provenienti da applicazioni esterne, mantenendo il formato.
- Tipo: miglioria — Priorità: media

### 38. Nomi Attività
- [ ] Completato
- Dove: /planner
- Succede: Rimanendo con il mouse sopra un attività viene visualizzato il nome ed il nome del progetto.
- Atteso: È da visualizzare anche il codice progetto ed il nome del cliente.
- Tipo: miglioria — Priorità: media
    
### 39. Copia di un task
- [x] Completato
- Dove: /tasks/:id
- Succede: Quando copio un task attualmente viene duplicato nello stesso progetto.
- Atteso: Mi piacerebbe poter scegliere in quale progetto duplicare il task, invece di duplicarlo automaticamente nello stesso progetto. A mio avviso manterrei il tasto copia attuale, lo metterei in memoria, poi aggiungerei un pulsante incolla di fianco ai pulsanti per creare nuovi task, in modo che lo posso incollare dove desidero.
- Tipo: miglioria — Priorità: media

### 40. Nomi su elenco progetti cliente
- [x] Completato
- Dove: /clients/:id/projects
- Succede: L'elenco dei progetti di un cliente mostra codice progetto e nome progetto.
- Atteso: L'elenco dovrebbe mostrare anche il codice progetto del cliente per renderlo più facilmente identificabile.
- Tipo: miglioria — Priorità: media

### 41. Tipi di Risorsa
- [ ] Completato
- Dove: /resources
- Succede: Quando aggiungo un tipo di risorsa e poi vado ad aggiungere una nuova risorsa, non posso selezionare il tipo appena creato fino a che non aggiorno i permessi.
- Atteso: Serve un reminder che indichi di aggiornare i permessi dopo aver aggiunto un nuovo tipo di risorsa.
- Tipo: miglioria — Priorità: media

### 42. Stato Task in Progetto
- [ ] Completato
- Dove: /projects/:id
- Succede: Dalla pagina di progetto non si ha un effetto visivo immediato dei task in sede, da remoto, presso cliente.
- Atteso: Dalla pagina di progetto dovrebbe essere immediatamente visibile il luogo di esecuzione già dall'elenco dei task, magari con un icona rappresentativa (queste le icone da utilizzare: in sede 🏢, da remoto 💻, presso cliente 🏭).
- Tipo: miglioria — Priorità: media
    
### 43. Ore pianificate
- [ ] Completato
- Dove: /my
- Succede: Attualmente il sistema permettere di aggiungere attività senza specificare le ore pianificate.
- Atteso: Il sistema dovrebbe richiedere di specificare le ore pianificate quando si aggiunge una nuova attività.
- Tipo: miglioria — Priorità: media

### 44. Mie Assegnazioni
- [ ] Completato
- Dove: /my
- Succede: La pagina delle mie assegnazioni visualizza solo le attività con data pianificata successiva alla data odierna.
- Atteso: Il sistema dovrebbe visualizzare tutte le attività non flaggate come completate.
- Tipo: miglioria — Priorità: media

### 45. Registra Ore
- [ ] Completato
- Dove: /my
- Succede: Attualmente un utente può registrare le ore anche su un progetto che non è il suo, senza alcuna restrizione nonostante l'impostazione fosse solo per i progetti assegnati.
- Atteso: Lascerei la possibilità ma con un alert per l'utente ed un avviso per il responsabile del progetto ed utenti amministratori.
- Tipo: miglioria — Priorità: media

### 46. Chiusura Attività
- [ ] Completato
- Dove: /tasks/:id
- Succede: La risorsa non ha modo di chiudere un'attività.
- Atteso: Deve essere possibile per la risorsa inviare la richiesta di chiusura dell'attività al responsabile del progetto e agli amministratori.
- Tipo: miglioria — Priorità: media

### 47. Filtro progetti su pianificazione
- [x] Completato
- Dove: /planning
- Succede: Attualmente il filtro progetti nasconde anche le attività di altri progetti che sono assegnati alla risorsa rendendo difficile capire dove posso inserire gli slot.
- Atteso: La pagina di pianificazione dovrebbe visualizzare, magari con una colorazione neutra, anche le attività di altri progetti assegnati alla risorsa, rendendo chiaro dove è possibile inserire gli slot.
- Tipo: miglioria — Priorità: media

### 48. Task Parent Folders
- [x] Completato
- Dove: /tasks/:id
- Succede: Attualmente i task sono direttamente sotto la root della revisione del progetto.
- Atteso: Dovrebbe essere possibile organizzare i task in strutture gerarchiche, con cartelle padre e sotto-task. Ad esempio un task di assemblaggio meccanico potrebbe essere sotto le cartelle padre "Assemblaggio/Nome Gruppo/Carpenteria"... Nella riga delle cartelle deve essere visibile il monte ore totale dei sotto-task con ore allocate e consuntivate.
- Tipo: miglioria — Priorità: media

### 49. Assegnazione task a risorsa senza creare uno slot
- [ ] Completato
- Dove: /tasks/:id
- Succede: Attualmente la risorsa vede solo i task assegnati ma per assegnarli devo creare almeno uno slot per quella risorsa.
- Atteso: Può essere utile permettere l'assegnazione di un task a una risorsa anche senza creare uno slot, in modo che la risorsa possa vedere e lavorare sul task senza dover necessariamente avere uno slot pianificato (ad esempio quando ha del tempo libero non ancora pianificato).
- Tipo: miglioria — Priorità: media

### 50. Ordinamento task ed assegnazione a revisione o cartella
- [x] Completato
- Dove: /tasks/:id
- Succede: Attualmente i task possono essere spostati di revisione e di cartella solamente manualmente, senza possibilità di ordinamento o assegnazione diretta tramite interfaccia.
- Atteso: Dovrebbe essere possibile trascinare i task per ordinarli e assegnarli direttamente a una revisione o a una cartella tramite interfaccia, migliorando l'organizzazione e la gestione dei task.
- Tipo: miglioria — Priorità: media

### 51. Filtri Su Cambio Pagina
- [ ] Completato
- Dove: /planning
- Succede: Attualmente, quando cambio pagina nella pianificazione, i filtri impostati vengono resettati.
- Atteso: I filtri dovrebbero rimanere attivi anche quando si cambia pagina, in modo da non doverli reimpostare continuamente.
- Tipo: miglioria — Priorità: media

### 52. Segnalazione Bug
- [x] Completato
- Dove: /planning
- Succede: Attualmente non esiste un modo semplice per segnalare bug direttamente dall'interfaccia.
- Atteso: Dovrebbe essere possibile segnalare bug direttamente da qualsiasi pagina dell'interfaccia, magari con un pulsante dedicato che apra un modulo di segnalazione. Vengono precompilate alcune informazioni utili per la segnalazione, come la pagina corrente e lo stato dell'interfaccia. Le segnalazioni dovrebbero essere inviate all'amministratore senza dover essere inviate tramite email o altri canali esterni, magari utilizzando un sistema di notifiche interno che le riporta. Se in fase di integrazione della funzione di segnalazione bug ci sono elementi da decidere su come svilupparlo e farlo funzionare l'agente deve chiedere conferma all'utente su come procedere.
- Tipo: miglioria — Priorità: media

### 53. Revisione Progetti
- [ ] Completato
- Dove: /projects/:id
- Succede: Quando devo scorrere i progetti per verificare lo stato di avanzamento o le informazioni dettagliate devo sempre tornare alla vista principale dei progetti.
- Atteso: Sarebbe utilie avere da dentro i progetti dei pulsanti di navigazione per andare al progetto precedente o successivo, in base al codice progetto interno. Direi di aggiungere non due ma 4 pulsanti: precedente, successivo, precedente aperto, successivo aperto.
- Tipo: miglioria — Priorità: media

### 54. Chiusura Progetto
- [ ] Completato
- Dove: /projects/:id
- Succede: Attualmente la chiusura di un progetto è collegata alla chiusura delle revisioni ed è corretto che sia così. Il problema è che con tutte le revisioni chiuse non posso aggiungere nuove revisioni.
- Atteso: Devo avere la possibilità di aggiungere nuove revisioni anche quando il progetto è chiuso, senza dover riaprire una revisione esistente per far comparire il pulsante di aggiunta.
- Tipo: bug — Priorità: media

### 55. Calcolo Task
- [x] Completato
- Dove: /tasks/:id
- Succede: Attualmente se inserisco la data di scadenza di un task senza impostare quella di inizio il sistema non riesce a calcolare la scadenza dei task collegati.
- Atteso: Il sistema dovrebbe essere in grado di calcolare correttamente la scadenza dei task collegati anche se la data di inizio non è stata impostata, basandosi sulla data di scadenza disponibile, in base alle ore allocate e alle ore rimanenti nel monte ore (per le ore rimanenti deve considerare in base alle impostazioni per il luogo di lavoro).
- Tipo: bug — Priorità: media

### 56. Elenco Task da assegnare in Pianificazione
- [ ] Completato
- Dove: /planning
- Succede: Attualmente l'elenco dei task e non filtro la vista mostra i task da assegnare di tutti i progetti in un unico elenco continuo basato sulla scadenza.
- Atteso: Sarebbe utile poter continuare a visualizzare i task da assegnare per scadenza come ad oggi ma anche di poter switchare ad una vista che crei dei raggruppamenti dei task da assegnare per progetto, in modo da avere una visione più chiara e organizzata dei task che devono essere gestiti nella pianificazione.
- Tipo: miglioria — Priorità: media

### 57. Interventi su Progetto
- [ ] Completato
- Dove: /tasks/:id
- Succede: Attualmente quando il progetto risulta chiuso non è possibile aggiungere o modificare le voci di intervento.
- Atteso: Le voci di intervento dovrebbero poter essere aggiunte o modificate anche quando il progetto è chiuso, senza dover riaprire il progetto stesso.
- Tipo: miglioria — Priorità: media

### 58. Formato delle Ore
- [ ] Completato
- Dove: ovunque vengano visualizzate le ore
- Succede: Attualmente le ore vengono visualizzate in formato decimale, ad esempio 1,5 ore invece di 01:30.
- Atteso: Le ore dovrebbero essere visualizzate in un formato chiaro e coerente, ad esempio hh:mm, per facilitare la lettura e la gestione dei task. Quando applichi questa modifica è importante gestire la conversione corretta delle ore già inserite in formato decimale.
- Tipo: miglioria — Priorità: media

### 59. Assegnazione a Risorsa
- [ ] Completato
- Dove: /tasks/:id
- Succede: Attualmente quando assegno un task ad una risorsa che ha l'utente e che quindi può loggare al sistema, gli viene assegnato ma la risorsa non riceve alcuna notifica o indicazione del nuovo task.
- Atteso: La risorsa dovrebbe ricevere una notifica o un'indicazione chiara del nuovo task assegnato, in modo da essere informata tempestivamente e poter gestire il task assegnato.
- Tipo: miglioria — Priorità: media

### 60. Ferie e Permessi
- [ ] Completato
- Dove: /leave
- Succede: Ci sono troppi campi per poter richiedere ferie o permessi. Ci sono Assenze, Permessi Orari, Blocchi Trasferte, Ferie e Permessi, questo rende difficile capire dove inserire correttamente la richiesta.
- Atteso: Va benissimo un unico punto di inserimento per ferie e permessi, che semplifichi la richiesta e riduca la confusione tra i vari campi attualmente presenti. Quando seleziono ferie si parla di giornata intera o + giorni, quando seleziono permessi si parla di ore. Per quanto riguarda i Blocchi Trasferte va bene avere un campo separato dedicato a questo tipo di richiesta.
- Tipo: miglioria — Priorità: media

### 61. Gerarchia
- [ ] Completato
- Dove: /users/:id
- Succede: Attualmente non è chiaro quale sia la gerarchia tra le risorse e i loro superiori. Non è possibile visualizzare facilmente chi riporta a chi.
- Atteso: Dovrebbe essere possibile visualizzare chiaramente la gerarchia tra le risorse, ad esempio tramite un albero gerarchico o una lista strutturata, in modo da capire rapidamente le relazioni di reporting e di richiesta ferie/permessi delle risorse.
- Tipo: miglioria — Priorità: media