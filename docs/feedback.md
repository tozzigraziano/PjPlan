### 01. Assegnazione task a risorsa
- Dove: /planning
- Succede: Giustamente il sistema assegna le ore agli utenti sulla base della loro capacità che è generalmente 8 ore al giorno. Il problema avviene quando ad esempio è richiesto di fare dello straordinario per rientrare con i tempi previsti dal task.
- Atteso: Quando assegno un task a una risorsa mi deve permettere di assegnare anche ore superiori alla capacità di quella risorsa, indicando magari quanto straordinario al giorno è richiesto da quell'assegnazione.
- Tipo: miglioria — Priorità: alta

### 02. Creazione e Modifica Task
- Dove: /projects/tasks
- Succede: Nel modal di creazione e modifica ci sono i campi Luogo di Esecuzione e se imposto Presso il Cliente viene visualizzato l'indirizzo del cliente. Subito sotto trovo Sede ma non ho capito a cosa serva, a mio avviso è superflua e va rimossa.
- Atteso: Il campo Sede non dovrebbe essere presente o dovrebbe avere una funzione chiara e comprensibile per l'utente.
- Tipo: miglioria — Priorità: bassa

### 03. Campo Provincia su Indirizzo Cliente
- Dove: /clients
- Succede: Nel modal di creazione e modifica cliente non c'è il campo Provincia sotto l'indirizzo.
- Atteso: Il campo Provincia dovrebbe essere presente.
- Tipo: miglioria — Priorità: media

### 04. Latitudine e Longitudine su Indirizzo Cliente
- Dove: /clients
- Succede: Nel modal di creazione e modifica cliente non ci sono i campi Latitudine e Longitudine sotto l'indirizzo.
- Atteso: I campi Latitudine e Longitudine dovrebbero essere presenti in quanto richiesti dalla mappa.
- Tipo: miglioria — Priorità: media

### 05. Elenco Risorse che hanno contribuito al progetto
- Dove: /projects
- Succede: Nella pagina di dettaglio di un progetto è assente un elenco chiaro delle risorse che hanno contribuito al progetto.
- Atteso: Dovrebbe esserci un elenco delle risorse che hanno contribuito al progetto, con informazioni su nome, ruolo, ore di contributo e task assegnati.
- Tipo: miglioria — Priorità: media

### 06. Allegati
- Dove: /projects/attachments
- Succede: Nel modal di gestione degli allegati il percorso va scritto manualmente.
- Atteso: Mi va bene poter scrivere manualmente il percorso ma aggiungerei anche un pulsante per selezionare il file dal filesystem. Aggiungerei sulle impostzioni applicazione di poter configurare se mantenere il file nel percorso specificato o copiarlo in una cartella dedicata, in questo caso il sistema dovrebbe gestire automaticamente la copia del file nella cartella dedicata e aggiornare il percorso di conseguenza.
- Tipo: miglioria — Priorità: media

### 07. Esportazione PDF
- Dove: tutte le esportazioni
- Succede: Ci sono sovrapposizioni di scritte nel PDF esportato, rendendo difficile la lettura delle informazioni.
- Atteso: L'esportazione in PDF dovrebbe avere un layout chiaro e leggibile, senza sovrapposizioni di testo, garantendo che tutte le informazioni siano correttamente visualizzate.
- Tipo: bug — Priorità: media

### 08. Gestione Collegamenti tra Task
- Dove: /projects/tasks
- Succede: Non è chiaro come gestire i collegamenti tra task, ad esempio dipendenze o relazioni tra task.
- Atteso: Nel modal per ogni task posso impostare Inizio, Scadenza e monte ore. Sulla base della pianificazione del proetto il sistema dovrebbe ricalcolare le date di inizio o di fineNel modal sono presenti i campi "inizio collegato al task" e "fine collegato al task". Questi campi dovrebbero permettere di selezionare più di un task.
- Tipo: miglioria — Priorità: media

### 09. Email a risorsa
- Dove: /resources
- Succede: Non viene compilato automaticamente il campo destinatario.
- Atteso: Il campo destinatario dovrebbe essere compilato automaticamente con l'indirizzo email della risorsa selezionata.
- Tipo: miglioria — Priorità: media

### 10. Gantt
- Dove: /gantt
- Succede: Ho cancellato il progetto di test e navigando nel Gantt vedevo ancora i task del progetto cancellato, aggiornando la pagina scompaiono.
- Atteso: Il Gantt non dovrebbe mostrare i task dei progetti cancellati, anche senza aggiornare la pagina.
- Tipo: miglioria — Priorità: media

### 11. Projects
- Dove: /projects - creazione nuovo progetto
- Succede: Il campo code identifica il nostro codice assegnato al progetto. Alcuni clienti definiscono anche un loro codice identificativo che attualmente sto inserendo nel campo descrizione.
- Atteso: Sarebbe utile avere un campo separato per il codice identificativo del cliente, in modo da non doverlo inserire nel campo descrizione.
- Tipo: miglioria — Priorità: media

### 12. Projects
- Dove: /projects - creazione nuovo progetto
- Succede: I campi Start Date ed End Date per come li gestiamo non ho date da inserire.
- Atteso: Direi di togliere i campi Start Date ed End Date, nella vista progetto vanno visualizzate Start Date ed End Date in base alle date di inizio e fine task o milestone.
- Tipo: miglioria — Priorità: media

### 13. Projects
- Dove: /projects
- Succede: Non c'è nessun pulsante che mi permetta di copiare un progetto esistente.
- Atteso: Sarebbe utile avere un pulsante per copiare un progetto esistente, in modo da poter creare rapidamente un nuovo progetto basato su uno già esistente senza dover passare per i template, il motivo è che mi trovo progetti gemelli.
- Tipo: miglioria — Priorità: media

### 14. Planning / Alerts
- Dove: /planning e /alerts
- Succede: Quando alloco più di un task ad una risorsa ricevo una notifica di alert anche se la somma delle ore non supera la capacità della risorsa.
- Atteso: La notifica di alert dovrebbe comparire solo quando la somma delle ore allocate supera la capacità della risorsa.
- Tipo: miglioria — Priorità: media

### 15. Projects
- Dove: /projects
- Succede: Ho sbagliato ad inserire un codice progetto e ho messo lo stesso codice di un altro progetto.
- Atteso: Il sistema dovrebbe impedire la creazione di un progetto con un codice già esistente, parlo solamente del nostro codice progetto e non di quello che ho chiesto di inserire tra i punti precedenti.
- Tipo: miglioria — Priorità: media

### 16. Projects
- Dove: /projects
- Succede: I progetti attualmente sono visualizzati nella lista nell'ordine in cui sono stati creati.
- Atteso: Sarebbe utile avere la possibilità di ordinare i progetti nella lista in base a criteri diversi dalla data di creazione, impostando come default per codice progetto, lasciando comunque possibilità di ordinari per nome, per Cliente, per Project Manager
- Tipo: miglioria — Priorità: media