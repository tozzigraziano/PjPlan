# Domande frequenti e risoluzione dei problemi

## Accesso e permessi {#access}

**Non vedo una voce di menu o ottengo «Accesso negato».** Il tuo ruolo non ha il permesso di lettura su una o più sezioni richieste dalla schermata ([Indice delle schermate](#screens-index)). Chiedi a un amministratore di abilitare la sezione nella matrice dei permessi. Se l'hai appena fatto abilitare, riporta in primo piano la finestra del browser o ricarica la pagina.

**L'account è bloccato.** Dopo 5 tentativi consecutivi falliti l'accesso è sospeso per un tempo limitato (15 minuti per impostazione predefinita), anche con la password giusta. Attendi i minuti indicati nel messaggio oppure chiedi a un amministratore di usare «Reimposta password» ([Accesso e sessione](#getting-started-login)).

**Ho ricevuto «La sessione è scaduta: accedi di nuovo.».** La sessione non è più valida (per esempio dopo un cambio password o un'inattività lunga): accedi di nuovo; i dati non salvati in una finestra aperta vanno reinseriti.

**«Le mie assegnazioni» mostra che l'utente non è collegato a una risorsa.** Un amministratore deve collegare una risorsa al tuo utente in «Utenti» («Risorsa collegata»).

**Ho creato un tipo risorsa ma non riesco a usarlo.** I nuovi tipi nascono con tutte le azioni disattivate, anche per l'amministratore: abilita la riga del tipo nella matrice dei permessi ([Tipi risorsa](#roles-permissions-resource-types)).

## Pianificazione {#planning}

**Un task non compare tra i «Task da assegnare».** Il pannello mostra solo i task di progetti **aperti**, non completati né annullati e con ore ancora **non assegnate**. Controlla stato e progetto del task, il filtro «Progetti» e che le ore assegnate non coprano già tutte le pianificate. Senza il permesso di creazione sugli slot il pannello non compare.

**Non riesco a trascinare o modificare uno slot.** Servono i permessi sugli slot; inoltre lo slot non è modificabile se il progetto è chiuso o il task è «Completato» o «Annullato». In quel caso il clic apre il task.

**Lo slot viene rifiutato.** Leggi il messaggio: è uno dei codici bloccanti di [Conflitti, avvisi ed errori](#slot-planning-conflicts) (nessun giorno utile, risorsa assente, blocco trasferte, ore oltre la capacità).

**Lo slot è salvato ma segnato con un punto esclamativo.** È un avviso, non un errore: in alcuni giorni la somma delle ore della risorsa supera la sua capacità, oppure ci sono giorni esclusi per assenze o ore oltre il pianificato. Sposta o accorcia uno degli slot, riduci il «Carico %» o dichiara uno straordinario nello slot. Slot sovrapposti la cui somma resta entro la capacità non generano alcun avviso.

**Dopo aver accorciato uno slot le ore sono "sparite".** Sono tornate **non assegnate** sul task: le trovi nelle tre barre e nel pannello «Task da assegnare» ([Interruzioni](#interruptions)). Le ore consuntivate non cambiano.

**Voglio lavorare di sabato/domenica/festivi.** Attiva l'eccezione corrispondente sullo slot; non servono modifiche alla risorsa ([Eccezioni](#slot-planning-exceptions)).

## Ore e consuntivo {#hours}

**Non riesco a registrare ore.** Verifica che il progetto sia aperto, che il task non sia «Completato» o «Annullato» e che tu abbia il permesso di creazione sul consuntivo. Se il tuo utente non ha una risorsa collegata devi scegliere la risorsa nel modulo («Seleziona una risorsa…»).

**Il consuntivo supera le ore pianificate.** Non è un errore: un task aperto può accumulare ore oltre il pianificato. L'eccedenza è evidenziata in rosso e il responsabile e il project manager ricevono una notifica ([Oltre le ore pianificate](#time-logging-over-planned)).

**Le ore residue sono 0 ma il completamento non è 100%.** Le ore residue valgono 0 per un task «Completato» o «Annullato», anche se è stato chiuso in anticipo; il completamento dipende solo da consuntivo e pianificato ([Le ore](#tasks-hours-hours)).

## Progetti e archivi {#projects}

**Non posso modificare un progetto.** Se compare il banner «Progetto chiuso: i contenuti sono in sola lettura.» riaprilo con «Riapri progetto». Se il progetto ha revisioni, il pulsante non c'è: lo stato deriva dalle revisioni e basta riaprirne una con «Riapri revisione» ([Revisioni aperte e chiuse](#projects-revisions)).

**Un allegato non si apre.** Se è un «File conservato sul server» usa «Scarica»; se compare «Il file conservato non è più disponibile sul server.» il file è stato rimosso dal server (o l'allegato arriva da un import JSON, che non include i file): caricalo di nuovo con «Scegli file…». Se invece è un semplice collegamento e il valore non è un URL http(s), viene mostrato come testo (ad esempio un percorso di rete) e va aperto fuori dall'applicazione.

**Non riesco a caricare un file.** Se compare «Il file supera la dimensione massima consentita.» il file è oltre il limite del server (25 MB per impostazione predefinita, modificabile dall'amministratore). Se compare «La cartella dedicata non può essere creata o non è scrivibile.» chiedi all'amministratore di controllare la «Cartella dedicata dei file» in «Impostazioni applicazione».

**Il percorso che ho scritto non è stato copiato.** La copia avviene solo con «Copia il file nella cartella dedicata e aggiorna il percorso» attivo, per percorsi locali dentro le «Cartelle da cui è consentita la copia»; gli URL http(s) e i percorsi fuori da quelle cartelle restano collegamenti. Se il file dentro una cartella consentita non esiste compare «Il file indicato non esiste, non è un file regolare o non è raggiungibile dalle cartelle consentite.»

**Non trovo un tab del progetto.** Ogni tab compare solo con il permesso di lettura sulla sua sezione; «Report» richiede anche l'esportazione sui progetti.

## Mappa, festività e viste {#views}

**La mappa non mostra le tessere o i marcatori.** Le tessere OpenStreetMap richiedono Internet. I marcatori compaiono solo per indirizzi e sedi con coordinate: quelle degli indirizzi dei clienti si inseriscono nella scheda del cliente ([Indirizzi](#registries-addresses)), quelle delle sedi non si inseriscono dall'interfaccia ([Sedi e coordinate](#registries-plants)); i luoghi senza coordinate sono elencati a parte.

**Le festività di un altro paese non vengono caricate.** Il calcolo automatico è disponibile solo per l'Italia (`IT`): inserisci le festività a mano come locali ([Festività](#holidays)).

**La dashboard è diversa su un altro computer.** La personalizzazione è salvata nel browser ([Dashboard](#advanced-views-dashboard)).

## Report, email ed esportazioni {#reports}

**La finestra di posta si apre ma il corpo è vuoto.** È normale: un collegamento `mailto:` non può contenere il corpo. Incolla con <kbd>Ctrl</kbd>+<kbd>V</kbd> il report copiato negli appunti ([Email con l'HTML negli appunti](#reports-exports-email)).

**Compare «Copia negli appunti non riuscita».** Il browser ha negato l'accesso agli appunti o la pagina non è sicura (serve HTTPS o localhost). Riprova, consenti l'accesso agli appunti oppure scarica il PDF.

**Il report non ha destinatari.** Nessun utente attivo con email è collegato al progetto, al task o alla risorsa e le risorse coinvolte non hanno un'«Email»: inserisci i destinatari a mano oppure compila l'«Email» nella scheda della risorsa.

**Dopo un import ho dati doppi.** L'import crea sempre nuovi record: ripetere lo stesso file duplica i dati ([Importare](#admin-data-import)). Elimina i duplicati a mano. I progetti con un codice già usato non vengono invece importati: l'import fallisce per intero e indica i codici in conflitto.

## Notifiche {#notifications}

**Non ricevo le notifiche in tempo reale.** Servono il permesso di lettura sulle notifiche e una connessione WebSocket attiva; se cade, l'applicazione riprova da sola e al ritorno ricarica l'elenco. Se un proxy o una rete aziendale blocca i WebSocket ricarica la pagina per aggiornare l'elenco ([La campanella delle notifiche](#comments-notifications-bell)).

**Una menzione non ha notificato nessuno.** Controlla che la parte prima della chiocciola identifichi un solo utente attivo: se è ambigua, usa l'email completa ([Menzioni](#comments-notifications-mentions)).

## Lingua {#language}

**Il PDF è in una lingua diversa dall'interfaccia.** La lingua del report si sceglie nel pannello «Report», indipendentemente da quella dell'interfaccia.
