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

La pagina «Amministrazione» › «Impostazioni applicazione» (percorso `/admin/settings`) è visibile a chi ha il permesso di lettura sulla sezione `settings`; per modificare serve anche il permesso di modifica (per impostazione predefinita solo l'amministratore). Contiene le **ore giornaliere dei task** e le impostazioni degli **allegati** ([Note e documenti allegati](#project-modules-attachments)); ogni gruppo si salva con «Salva».

| Impostazione | Significato |
| --- | --- |
| «In sede», «Remoto», «Presso il cliente» (gruppo «Ore giornaliere dei task») | Ore di lavoro al giorno per luogo di esecuzione, tra 0,5 e 24 (predefinite 8, 8 e 10). Servono a calcolare la durata in giorni di un task (ore pianificate ÷ ore al giorno) nel ricalcolo delle date dei task collegati ([Collegamenti tra task e ricalcolo delle date](#tasks-hours-links)). Valgono dai ricalcoli successivi: le date già salvate non cambiano da sole. |
| «Percorsi digitati a mano» | «Mantieni il file nel percorso indicato (viene salvato solo il collegamento)» (predefinita) oppure «Copia il file nella cartella dedicata e aggiorna il percorso». Riguarda solo i percorsi scritti a mano: un file scelto con «Scegli file…» è sempre caricato nella cartella dedicata. |
| «Cartella dedicata dei file» | Percorso assoluto sul server in cui sono conservati i file. Vuoto = cartella predefinita (`backend/storage/attachments`, oppure quella indicata dalla variabile `ATTACHMENTS_DIR` del server). Viene creata se manca e deve essere scrivibile. Cambiandola, i file già conservati **non vengono spostati**: restano scaricabili dalla posizione originale. |
| «Cartelle da cui è consentita la copia» | Una cartella assoluta per riga. In modalità copia un percorso digitato viene copiato **solo** se il file (dopo aver risolto eventuali collegamenti simbolici) sta dentro una di queste cartelle. |

Perché le cartelle consentite: copiare un percorso significa che è il **server** a leggere quel file; senza un elenco chiuso, un utente potrebbe farsi copiare e scaricare qualsiasi file del server. Con l'elenco vuoto non si copia nulla e la pagina avvisa con «La copia è attiva ma l'elenco è vuoto: nessun percorso digitato verrà copiato.». Valgono inoltre queste regole: si copiano solo file regolari entro il limite di dimensione (variabile `ATTACHMENTS_MAX_MB`, 25 MB per impostazione predefinita); non sono ammesse la radice del disco né cartelle che contengono la cartella dedicata o sono al suo interno.

Il paese predefinito delle festività resta nella pagina «Festività» ([Paese predefinito](#holidays-default-country)).

## Altre pagine amministrative {#other-admin}

Il gruppo «Amministrazione» comprende anche «Utenti», «Permessi» e «Tipi risorsa» ([Ruoli e permessi](#roles-permissions)).
