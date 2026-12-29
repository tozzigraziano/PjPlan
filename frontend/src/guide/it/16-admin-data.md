# Import/Export JSON

## La pagina Import/Export {#page}

La pagina «Amministrazione» › «Import/Export» (percorso `/admin/data`) permette di esportare e importare una copia dei dati in formato JSON. È visibile a chi ha il permesso di esportazione o di creazione sulla sezione `import_export`: per impostazione predefinita solo all'amministratore.

## Esportare {#export}

1. Premi «Esporta JSON».
2. Viene scaricato un file con progetti, revisioni (con il loro stato), cartelle dei task, milestone, task, slot, consuntivi, commenti, archivi di progetto (interventi, segnalazioni, allegati, offerte e righe, aggiornamenti, riunioni), risorse con assenze, permessi e blocchi trasferte, tipi risorsa, clienti con indirizzi, sedi, festività locali, template e impostazioni.
3. **Non sono inclusi** utenti, hash delle password, token né segreti. I riferimenti a utenti (project manager, responsabile del task, autori) viaggiano come indirizzi email.

Il file ha un formato versionato (`pjplan-export`, versione 1).

## Importare {#import}

1. Premi «Scegli file JSON» e seleziona il file. L'applicazione lo controlla e mostra il contenuto («Contenuto del file:») con i conteggi per tipo; se il file non è valido compare il motivo (JSON non valido, formato non riconosciuto o versione non supportata).
2. Premi «Importa» e conferma la domanda «Confermi l'import?».
3. Al termine compare un riepilogo («Import completato») con quanti record sono stati creati per tipo.

> **Attenzione: l'import crea sempre nuovi record.** Importare due volte lo stesso file **duplica i dati** (tranne i progetti con codice: vedi sotto). L'operazione è **tutto-o-niente**: in caso di errore non viene importato nulla («Import non riuscito: nessun dato è stato importato.»).

> **Codici progetto.** Il «Codice» di un progetto è univoco. Se un progetto del file ha un codice già usato da un progetto esistente, o due progetti del file hanno lo stesso codice (senza distinguere maiuscole e spazi), l'import viene rifiutato per intero con un messaggio che elenca i codici in conflitto: modifica i codici nel file (o elimina i progetti già presenti) e riprova. Per questo reimportare lo stesso file fallisce finché esistono i progetti con codice. I progetti senza codice non hanno questo limite.

Dettagli utili:

- Gli identificativi vengono rimappati: i riferimenti tra i record importati restano coerenti.
- I tipi risorsa con lo stesso nome vengono riutilizzati; le impostazioni già presenti vengono ignorate («Impostazioni già presenti (ignorate)» nel riepilogo).
- I riferimenti agli utenti vengono risolti con gli utenti già presenti nella destinazione, tramite l'email.
- Le ore consuntivate dei task vengono **ricalcolate dalle registrazioni** importate.
- Il file può avere una dimensione massima, stabilita dalla configurazione del server (50 MB per impostazione predefinita).
- Le righe dei permessi dei ruoli e i nuovi utenti non sono parte dell'import: ricrea gli utenti dalla pagina «Utenti».
- **I file degli allegati non sono inclusi.** Il file conserva solo i metadati dell'allegato (titolo, nome del file, note): i file conservati dal server e il loro percorso sul server restano fuori dal JSON, quindi dopo l'import quell'allegato non ha più il file.

## Quando usarlo {#usecases}

- **Copia di sicurezza** o archivio dei dati di lavoro.
- **Trasferimento** di una configurazione di partenza (risorse, clienti, template) in una nuova installazione.
- Caricamento iniziale delle **sedi** (e delle loro coordinate), non gestibili dall'interfaccia ([Sedi e coordinate](#registries-plants)).

Non è uno strumento di sincronizzazione continua: per lo stesso motivo (nuovi record a ogni import) non va usato per aggiornare dati già presenti.

## Impostazioni applicazione {#settings}

La pagina «Amministrazione» › «Impostazioni applicazione» (percorso `/admin/settings`) è visibile a chi ha il permesso di lettura sulla sezione `settings`; per modificare serve anche il permesso di modifica (per impostazione predefinita solo l'amministratore). Contiene le **ore giornaliere dei task** e le impostazioni degli **allegati** ([Note e documenti allegati](#project-modules-attachments)); ogni gruppo si salva con «Salva». In fondo c'è la sezione «Aggiornamenti» ([Aggiornamenti](#admin-data-updates)).

| Impostazione | Significato |
| --- | --- |
| «In sede», «Remoto», «Presso il cliente» (gruppo «Ore giornaliere dei task») | Ore di lavoro al giorno per luogo di esecuzione, tra 0,5 e 24 (predefinite 8, 8 e 10). Servono a calcolare la durata in giorni di un task (ore pianificate ÷ ore al giorno) nel ricalcolo delle date dei task collegati ([Collegamenti tra task e ricalcolo delle date](#tasks-hours-links)). Valgono dai ricalcoli successivi: le date già salvate non cambiano da sole. |
| «Percorsi digitati a mano» | «Mantieni il file nel percorso indicato (viene salvato solo il collegamento)» (predefinita) oppure «Copia il file nella cartella dedicata e aggiorna il percorso». Riguarda solo i percorsi scritti a mano: un file scelto con «Scegli file…» è sempre caricato nella cartella dedicata. |
| «Cartella dedicata dei file» | Percorso assoluto sul server in cui sono conservati i file. Vuoto = cartella predefinita (`backend/storage/attachments`, oppure quella indicata dalla variabile `ATTACHMENTS_DIR` del server). Viene creata se manca e deve essere scrivibile. Cambiandola, i file già conservati **non vengono spostati**: restano scaricabili dalla posizione originale. |
| «Cartelle da cui è consentita la copia» | Una cartella assoluta per riga. In modalità copia un percorso digitato viene copiato **solo** se il file (dopo aver risolto eventuali collegamenti simbolici) sta dentro una di queste cartelle. |

Perché le cartelle consentite: copiare un percorso significa che è il **server** a leggere quel file; senza un elenco chiuso, un utente potrebbe farsi copiare e scaricare qualsiasi file del server. Con l'elenco vuoto non si copia nulla e la pagina avvisa con «La copia è attiva ma l'elenco è vuoto: nessun percorso digitato verrà copiato.». Valgono inoltre queste regole: si copiano solo file regolari entro il limite di dimensione (variabile `ATTACHMENTS_MAX_MB`, 25 MB per impostazione predefinita); non sono ammesse la radice del disco né cartelle che contengono la cartella dedicata o sono al suo interno.

Il paese predefinito delle festività resta nella pagina «Festività» ([Paese predefinito](#holidays-default-country)).

## Aggiornamenti {#updates}

In fondo alla pagina «Impostazioni applicazione» c'è la sezione «Aggiornamenti», visibile a chi ha il permesso di lettura sulla sezione `settings`. **Avviare** un aggiornamento richiede anche il permesso di modifica (per impostazione predefinita solo l'amministratore); chi può solo leggere vede le informazioni ma non il pulsante «Aggiorna».

La sezione mostra:

- «Versione installata» (con l'identificativo del commit, se noto);
- «Modalità di aggiornamento»: **«Dall'applicazione: agente di aggiornamento attivo»**, **«Dall'applicazione: agente di aggiornamento non raggiungibile»** oppure **«Manuale: l'aggiornamento da questa pagina non è configurato»** (si sceglie in fase di installazione con la variabile `UPDATER_MODE`, `agent` oppure `none`, predefinita);
- «Ultima versione pubblicata» con la data, le «Note della versione» e il collegamento «Apri la release su GitHub».

**Controllo delle novità.** L'applicazione legge l'ultima release **stabile** (bozze e pre-release sono ignorate) dal repository GitHub configurato (`GITHUB_REPO`; se il repository è privato serve un token di sola lettura in `UPDATE_CHECK_TOKEN`). Il risultato resta in memoria per un'ora (cinque minuti se il controllo è fallito); «Controlla aggiornamenti» ripete subito il controllo, ma al massimo una volta al minuto. Se il server non ha accesso a Internet, o GitHub limita le richieste, compare il motivo e il resto della pagina continua a funzionare.

**Aggiornare dall'applicazione** (solo modalità con agente):

1. Premi «Aggiorna»: compare la finestra «Aggiornare l'applicazione?», che ricorda che l'applicazione sarà **indisponibile per qualche decina di secondi**, che prima viene fatto un **backup automatico** e che, **in caso di errore, si torna alla versione precedente**.
2. Confermando con «Aggiorna», l'applicazione non esegue nulla da sola: scrive una richiesta che viene presa in carico da un **agente di aggiornamento installato sul server**. È possibile aggiornare **solo all'ultima versione pubblicata e solo se più recente** di quella installata (niente ritorni a versioni precedenti né versioni arbitrarie) e **una richiesta alla volta**.
3. La pagina mostra l'avanzamento, aggiornato ogni pochi secondi, con la fase corrente («Backup», «Download», «Immagine», «Riavvio», «Verifica») e il messaggio dell'agente. Durante il riavvio la pagina può non ricevere risposta per qualche istante: è normale e viene segnalato.
4. A fine aggiornamento la pagina si **ricarica da sola** sulla nuova versione e tutti gli utenti ricevono la notifica di applicazione aggiornata ([Novità](#getting-started-whats-new)).
5. Se l'aggiornamento non riesce compare «Aggiornamento non riuscito.», con l'indicazione che è stata ripristinata la versione precedente (se il ripristino è avvenuto) e le «Ultime righe del log» dell'agente. Dopo un errore si può riprovare con «Aggiorna».

Se l'agente non è raggiungibile il pulsante «Aggiorna» è disattivato e la pagina spiega perché: verifica che il servizio di aggiornamento sia in esecuzione sul server. Se un aggiornamento è già in corso (anche avviato da un altro amministratore) non se ne può avviare un altro.

**Modalità manuale.** Senza agente (per esempio su TrueNAS) non c'è il pulsante: la pagina indica che l'aggiornamento è disponibile e invita ad aggiornare dall'interfaccia delle app di TrueNAS (o della tua piattaforma) cambiando il tag dell'immagine con la nuova versione.

**Avviso.** Chi ha il permesso di lettura su `settings` vede in alto, in ogni pagina, un avviso con il testo "Aggiornamento disponibile: vX.Y.Z" e il pulsante «Vai agli aggiornamenti». Il controllo avviene all'accesso e poi ogni 6 ore. «Chiudi avviso» lo nasconde **per quella versione** (la scelta è ricordata in questo browser): ricompare quando esce una versione ancora più recente.

Le impostazioni tecniche (`UPDATER_MODE`, `UPDATER_DIR`, `GITHUB_REPO`, `UPDATE_CHECK_TOKEN`) sono variabili d'ambiente del server, non campi di questa pagina.

## Segnalazioni bug {#bug-reports}

La pagina «Segnalazioni bug» (`/admin/bug-reports`, nel gruppo «Amministrazione») raccoglie le segnalazioni inviate dagli utenti ([Segnalare un bug](#getting-started-report-bug)). Serve il permesso di lettura su `bug_reports` (di norma solo l'amministratore); inviare una segnalazione invece non richiede alcun permesso.

- L'**elenco** mostra data, titolo, autore, pagina e stato («Aperta» o «Chiusa») e si filtra per stato; «Apri» mostra il dettaglio con la descrizione, i «Dati tecnici inclusi» e l'eventuale screenshot, che si può salvare con «Scarica screenshot».
- «Chiudi segnalazione» e «Riapri segnalazione» richiedono il permesso di modifica su `bug_reports`; «Elimina segnalazione» quello di eliminazione ed elimina anche lo screenshot dal server.
- Ogni nuova segnalazione genera una notifica per **tutti gli amministratori attivi** (anche per l'autore, se è un amministratore), che rimanda a questa pagina.
- Gli screenshot sono conservati dal server nella sottocartella `bug-reports` della cartella dei file allegati ([Impostazioni applicazione](#admin-data-settings)). Le segnalazioni **non** fanno parte dell'export e dell'import JSON.

## Altre pagine amministrative {#other-admin}

Il gruppo «Amministrazione» comprende anche «Utenti», «Permessi» e «Tipi risorsa» ([Ruoli e permessi](#roles-permissions)).
