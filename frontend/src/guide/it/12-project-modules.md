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

> **Gli allegati sono solo collegamenti.** L'applicazione **non carica né conserva file**: registra un titolo, il nome del file e un **collegamento o percorso** (un URL http(s) oppure un percorso di rete o locale come `\\server\cartella\file.pdf`). I collegamenti http(s) sono cliccabili; i percorsi di rete o locali sono mostrati come testo, da copiare e aprire con il proprio sistema.

1. «Nuovo allegato»: «Titolo», «Nome del file», «Collegamento o percorso» e note.
2. Con «Livello» scegli se l'allegato appartiene al progetto o a uno dei suoi task.
3. L'elenco mostra anche chi lo ha inserito.

## Minute delle riunioni {#meetings}

Tab «Minute riunioni».

1. «Nuova riunione»: titolo, data, orario di inizio e fine, «Partecipanti» (scelti tra le risorse), «Ordine del giorno», «Minute / decisioni» (Markdown) e note.
2. La spunta «Ricorrente» con il «Giorno della settimana» indica una riunione che si ripete ogni settimana: nel «Calendario controlli» compare ogni settimana a partire dalla data di inizio.
3. Con l'ambito «Solo propri» si vedono solo le riunioni a cui partecipa la propria risorsa.

## Offerte {#offers}

Tab «Offerte»: preventivi del progetto, suddivisi in fasi.

1. «Nuova offerta» (titolo e note).
2. Nell'offerta aggiungi le righe con «Nuova riga»: «Fase», «Ore stimate», «Costo unitario» (costo per ora, senza valuta) e ordine. Il costo della riga è ore × costo unitario.
3. L'offerta mostra il totale delle ore e del costo.
4. «Copia offerta» duplica l'offerta con le sue righe, utile per varianti.

Le offerte non creano task né ore pianificate: sono un archivio di stima.

## Aggiornamenti di progetto {#updates}

Tab «Aggiornamenti»: una bacheca cronologica delle novità del progetto. «Nuovo aggiornamento» richiede titolo e contenuto (Markdown); l'autore è l'utente che lo pubblica.

## Commenti del progetto {#comments}

Tab «Commenti»: raccoglie in **sola lettura** i commenti di tutti i task del progetto. Per scrivere o modificare un commento apri il task ([Commenti e menzioni](#comments-notifications-comments)).

## Report del progetto {#report}

Tab «Report»: PDF, email e Markdown del progetto, con selezione dei contenuti ([Report ed esportazioni](#reports-exports)).
