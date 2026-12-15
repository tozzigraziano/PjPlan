# Archivi e sotto-moduli del progetto

Nella scheda di ogni progetto le schede (tab) sotto il riepilogo danno accesso agli archivi del progetto. Ogni tab compare solo se il tuo ruolo ha il permesso di lettura sulla sezione corrispondente; i pulsanti di scrittura richiedono i permessi di creazione, modifica o eliminazione e spariscono se il progetto è chiuso ([Chiudere e riaprire un progetto](#projects-closing)).

## Interventi eseguiti {#interventions}

Tab «Interventi»: l'archivio degli interventi effettuati sul progetto.

1. Premi «Nuovo intervento».
2. Indica data, descrizione, ore (facoltative), «Risorsa» coinvolta (facoltativa) e note.
3. Il totale in fondo somma le ore degli interventi ("Ore totali degli interventi").

Gli interventi sono un registro descrittivo: non modificano slot né consuntivo dei task.

## Segnalazioni del cliente {#issues}

Tab «Segnalazioni cliente»: richieste, problemi o feedback, con stato di risoluzione e assegnazione interna.

1. «Nuova segnalazione»: titolo, «Origine» (Cliente o Interna), «Gravità» (Bassa, Media, Alta, Critica), «Stato» (Aperta, In corso, Chiusa), «Scadenza», «Assegnata a» e descrizione (Markdown).
2. L'utente a cui assegni la segnalazione riceve una notifica.
3. Il filtro «Stato» sopra l'elenco restringe le segnalazioni mostrate.

**Dalla segnalazione al task.** Per trasformare una segnalazione in lavoro pianificabile:

1. Apri la segnalazione e premi «Crea task dalla segnalazione».
2. Conferma nome e «Ore pianificate»: il task viene creato nel progetto con la descrizione e la scadenza della segnalazione e rimane **collegato** ad essa («Task collegato»).
3. Poi pianificalo come ogni altro task ([Pianificazione a slot](#slot-planning)).

Se il task esiste già usa «Collega task esistente» (si scelgono solo task dello stesso progetto); «Scollega task» rimuove il collegamento senza toccare il task.

## Note e documenti allegati {#attachments}

Tab «Allegati» (e sezione «Note e documenti allegati» nella pagina del task per gli allegati del task).

Un allegato può essere di due tipi:

- **File conservato dal server.** Premi «Scegli file…» e seleziona un file dal tuo computer: viene **caricato** e conservato in una cartella dedicata del server (dimensione massima 25 MB per impostazione predefinita, modificabile da chi gestisce il server). Nell'elenco compare «File conservato sul server» con il pulsante «Scarica»: lo scarico richiede di essere autenticati e di avere il permesso di lettura sugli allegati.
- **Collegamento o percorso.** Scrivi a mano, nel campo «Collegamento o percorso», un URL http(s) oppure un percorso di rete o locale come `\\server\cartella\file.pdf`. I collegamenti http(s) sono cliccabili; i percorsi di rete o locali sono mostrati come testo, da copiare e aprire con il proprio sistema.

> **Perché «Scegli file…» carica il file.** Per sicurezza un browser non rivela mai il percorso reale di un file scelto dal computer: l'unico modo di usarlo è caricarlo sul server. Il file scelto con il selettore viene quindi **sempre** conservato nella cartella dedicata, qualunque sia l'impostazione degli allegati.

Cosa succede a un **percorso digitato a mano** dipende dall'impostazione scelta dall'amministratore in «Impostazioni applicazione» ([Impostazioni applicazione](#admin-data-settings)):

- «Mantieni il file nel percorso indicato (viene salvato solo il collegamento)» (predefinita): il percorso resta un semplice riferimento, il file non viene toccato.
- «Copia il file nella cartella dedicata e aggiorna il percorso»: se il percorso è locale e rientra in una delle cartelle consentite dall'amministratore, il server **copia il file** nella cartella dedicata e **aggiorna il percorso** con quello della copia. Gli URL http(s) non vengono mai copiati e un percorso fuori dalle cartelle consentite resta un semplice collegamento. Se il file indicato dentro una cartella consentita non esiste o supera il limite di dimensione, compare un errore e nulla viene salvato.

Il dialogo dell'allegato dice sempre cosa succederà, per esempio «Il file verrà caricato e conservato dal server nella cartella dedicata.» oppure «Verrà salvato solo il collegamento o il percorso: il file non viene copiato.».

1. «Nuovo allegato»: «Titolo», «Nome del file», «Collegamento o percorso» oppure «Scegli file…», e note. Scegliendo un file il percorso digitato non viene usato.
2. Con «Livello» scegli se l'allegato appartiene al progetto, a uno dei suoi task o a una delle sue offerte.
3. L'elenco mostra anche chi lo ha inserito.
4. In modifica, scegliendo un altro file o cambiando il percorso il file conservato precedente viene **sostituito** (o **eliminato**, se il nuovo valore è un semplice collegamento); se non tocchi il percorso il file resta. Eliminando l'allegato, il task o il progetto si elimina anche il file conservato.
5. I file conservati **non fanno parte** dell'Import/Export JSON ([Import/Export JSON](#admin-data)): un allegato importato mantiene titolo, nome del file e note, ma senza il file.

## Minute delle riunioni {#meetings}

Tab «Minute riunioni».

1. «Nuova riunione»: titolo, data, orario di inizio e fine, «Partecipanti» (scelti tra le risorse), «Ordine del giorno», «Minute / decisioni» (Markdown) e note.
2. La spunta «Ricorrente» con il «Giorno della settimana» indica una riunione che si ripete ogni settimana: nel «Calendario controlli» compare ogni settimana a partire dalla data di inizio.
3. Con l'ambito «Solo propri» si vedono solo le riunioni a cui partecipa la propria risorsa.

## Offerte {#offers}

Tab «Offerte»: preventivi del progetto, suddivisi in fasi.

1. «Nuova offerta»: titolo, «Codice offerta», «Stato» (In corso, Inviata, Accettata, Rifiutata), «Inizio esecuzione» e «Fine esecuzione» (il periodo di installazione e assistenza presso il cliente; la fine non può precedere l'inizio) e note. Le note supportano il Markdown (titoli, elenchi, tabelle, grassetto…) e, incollando da email, Excel o pagine web, il formato viene convertito ([Campi Markdown e incolla da altre applicazioni](#getting-started-markdown-paste)).
2. Nell'offerta aggiungi le righe con «Nuova riga»: «Fase», «Ore stimate», «Costo unitario» (costo per ora, senza valuta) e ordine. Il costo della riga è ore × costo unitario.
3. L'offerta mostra il totale delle ore e del costo, il codice, lo stato e il periodo di esecuzione.
4. «Copia offerta» duplica l'offerta con le sue righe e il periodo di esecuzione, utile per varianti: codice e allegati non vengono copiati e lo stato riparte da «In corso».
5. Ogni offerta ha la propria sezione «Note e documenti allegati», che funziona come quella del progetto ([Note e documenti allegati](#project-modules-attachments)): file caricati sul server oppure collegamenti/percorsi. Gli allegati di un'offerta compaiono anche nel tab «Allegati» del progetto, con il livello «Offerta» e il nome dell'offerta, e si eliminano insieme ad essa.

Le offerte non creano task né ore pianificate: sono un archivio di stima.

## Aggiornamenti di progetto {#updates}

Tab «Aggiornamenti»: una bacheca cronologica delle novità del progetto. «Nuovo aggiornamento» richiede titolo e contenuto (Markdown); l'autore è l'utente che lo pubblica.

## Commenti del progetto {#comments}

Tab «Commenti»: raccoglie in **sola lettura** i commenti di tutti i task del progetto. Per scrivere o modificare un commento apri il task ([Commenti e menzioni](#comments-notifications-comments)).

## Report del progetto {#report}

Tab «Report»: PDF, email e Markdown del progetto, con selezione dei contenuti ([Report ed esportazioni](#reports-exports)).
