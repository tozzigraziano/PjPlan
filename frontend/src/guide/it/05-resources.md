# Risorse e disponibilità

## L'elenco delle risorse {#list}

Le risorse sono le persone (o i mezzi) a cui si assegna il lavoro. La pagina «Anagrafiche» › «Risorse» le elenca con tipo, reparto, ore al giorno e giorni lavorativi.

- Il campo di ricerca filtra per nome; «Mostra nascoste» include le risorse nascoste.
- Con il permesso di modifica puoi riordinare le risorse con le frecce su/giù (l'ordine vale anche nella pianificazione) e nascondere o mostrare una risorsa con l'icona occhio. Una risorsa nascosta non compare nella pianificazione, a meno di attivare «Risorse nascoste».
- Eliminare una risorsa elimina anche i suoi slot, le assenze e i permessi; non è possibile se ha ore consuntivate.
- Cliccando una risorsa si apre la sua scheda con disponibilità, richieste e report.

## Creare una risorsa {#create}

1. Premi «Nuova risorsa».
2. Compila «Nome» e «Cognome» e scegli il «Tipo risorsa». Se l'elenco è vuoto, o un tipo è contrassegnato «non autorizzato», chiedi all'amministratore ([Tipi risorsa](#roles-permissions-resource-types)).
3. Facoltativi: «Ruolo / competenza» e «Reparto» (etichette descrittive, usate anche per filtrare), colore e icona. L'«Email» della risorsa è facoltativa: se la indichi diventa il destinatario di «Prepara email» dalla scheda della risorsa (si aggiunge agli utenti collegati alla risorsa, senza doppioni; vedi [Email con l'HTML negli appunti](#reports-exports-email)) e compare nella scheda.
4. Imposta le «Ore al giorno» (da 0,5 a 24) e i «Giorni lavorativi» con il selettore dei giorni: di default dal lunedì al venerdì.
5. Con «Nascondi nella pianificazione» la risorsa non appare nelle viste di pianificazione.

I giorni lavorativi descrivono la settimana normale della risorsa. Le eccezioni (sabato, domenica, festivi) **non** si registrano qui: si attivano sui singoli slot ([Eccezioni](#slot-planning-exceptions)).

## Assenze {#absences}

Nella scheda della risorsa, sezione «Assenze», usa «Aggiungi assenza»: periodo, «Tipo» (Ferie, Malattia, Permesso, Altro), note e la spunta «Approvato».

- Solo le assenze **approvate** vengono considerate: escludono quei giorni dalla pianificazione. Quelle non approvate restano visibili con il badge «Non approvato» e non hanno effetto.
- Un'assenza approvata esclude sempre il giorno, anche se lo slot ha l'eccezione per il fine settimana o i festivi.
- Se uno slot copre giorni di assenza, viene salvato ma con l'avviso "Giorni esclusi per assenze approvate"; se tutti i giorni lavorativi dello slot sono assenze, lo slot viene rifiutato ([Conflitti, avvisi ed errori](#slot-planning-conflicts)).

## Permessi orari {#permits}

La sezione «Permessi orari» registra assenze di poche ore in un singolo giorno: data, «Dalle», «Alle» e «Approvato». Un permesso approvato riduce la capacità di quel giorno delle ore del permesso. La capacità di un giorno per uno slot è `(ore al giorno − ore di permesso) × carico %`.

## Blocchi trasferte {#travel-blocks}

I blocchi trasferte indicano le date in cui la risorsa **non è disponibile a trasferte o spostamenti**. Si aggiungono con «Aggiungi blocco trasferte» (data inizio, data fine, note).

- Valgono solo per i task con luogo «Presso il cliente»: uno slot di un task presso il cliente che include giorni di blocco viene rifiutato (errore `TRAVEL_BLOCKED`, spiegato in [Conflitti, avvisi ed errori](#slot-planning-conflicts)). I task «In sede» e «Remoto» non sono toccati.
- I blocchi appaiono in arancione nella pianificazione e, se uno slot già esistente li incrocia, nella vista «Avvisi».

## Ferie e permessi: il flusso di richiesta {#leave-requests}

Il workflow permette a una risorsa di chiedere un'assenza e a chi ne ha il potere di approvarla.

1. **Richiesta.** Apri «Anagrafiche» › «Ferie e permessi» (oppure la scheda della risorsa) e premi «Nuova richiesta». Scegli il «Tipo» e la «Durata»: «Giorni» (data inizio e fine) oppure «Fascia oraria» (un solo giorno, dalle ore alle ore), aggiungi note e premi «Invia richiesta». La richiesta nasce «In attesa». Se il tuo ambito è «Solo propri» la richiesta è sempre per la tua risorsa.
2. **Decisione.** Chi ha il permesso di approvazione (di norma amministratore e responsabile di reparto) filtra per «In attesa», quindi sceglie «Approva» o «Respingi» e può scrivere le «Note dell'approvatore».
3. **Effetto.** Approvando, l'applicazione crea l'assenza o il permesso orario corrispondente, già approvato, che da quel momento incide sulla pianificazione. Respingendo non viene creato nulla.
4. **Notifica.** Chi ha fatto la richiesta riceve una notifica con l'esito, a meno che la decisione l'abbia presa lui stesso. Gli approvatori non ricevono una notifica per le nuove richieste: controlla periodicamente l'elenco «In attesa».
5. Una richiesta già approvata non si può più eliminare né rivalutare («La richiesta è già stata gestita.»).

## Le mie assegnazioni {#my-assignments}

Gli utenti con una risorsa collegata hanno la pagina «Le mie assegnazioni»: elenca, per task, i propri slot con le tre barre del task. Il filtro «Periodo» alterna «In corso e future» e «Tutti»; il pulsante «Registra ore» permette di registrare subito il consuntivo ([Consuntivo](#time-logging)). Se l'utente non ha una risorsa collegata compare un avviso: chiedi a un amministratore di collegarla.

## Report della risorsa {#report}

Nella scheda della risorsa il pannello «Report» esporta la pianificazione delle assegnazioni in PDF o prepara un'email, per condividerla con la risorsa o con altri ([Report ed esportazioni](#reports-exports)).
