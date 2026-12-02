# Import/Export JSON

## La pagina Import/Export {#page}

La pagina «Amministrazione» › «Import/Export» (percorso `/admin/data`) permette di esportare e importare una copia dei dati in formato JSON. È visibile a chi ha il permesso di esportazione o di creazione sulla sezione `import_export`: per impostazione predefinita solo all'amministratore.

## Esportare {#export}

1. Premi «Esporta JSON».
2. Viene scaricato un file con progetti, revisioni, milestone, task, slot, consuntivi, commenti, archivi di progetto (interventi, segnalazioni, allegati, offerte e righe, aggiornamenti, riunioni), risorse con assenze, permessi e blocchi trasferte, tipi risorsa, clienti con indirizzi, sedi, festività locali, template e impostazioni.
3. **Non sono inclusi** utenti, hash delle password, token né segreti. I riferimenti a utenti (project manager, responsabile del task, autori) viaggiano come indirizzi email.

Il file ha un formato versionato (`pjplan-export`, versione 1).

## Importare {#import}

1. Premi «Scegli file JSON» e seleziona il file. L'applicazione lo controlla e mostra il contenuto («Contenuto del file:») con i conteggi per tipo; se il file non è valido compare il motivo (JSON non valido, formato non riconosciuto o versione non supportata).
2. Premi «Importa» e conferma la domanda «Confermi l'import?».
3. Al termine compare un riepilogo («Import completato») con quanti record sono stati creati per tipo.

> **Attenzione: l'import crea sempre nuovi record.** Importare due volte lo stesso file **duplica i dati**. L'operazione è **tutto-o-niente**: in caso di errore non viene importato nulla («Import non riuscito: nessun dato è stato importato.»).

Dettagli utili:

- Gli identificativi vengono rimappati: i riferimenti tra i record importati restano coerenti.
- I tipi risorsa con lo stesso nome vengono riutilizzati; le impostazioni già presenti vengono ignorate («Impostazioni già presenti (ignorate)» nel riepilogo).
- I riferimenti agli utenti vengono risolti con gli utenti già presenti nella destinazione, tramite l'email.
- Le ore consuntivate dei task vengono **ricalcolate dalle registrazioni** importate.
- Il file può avere una dimensione massima, stabilita dalla configurazione del server (50 MB per impostazione predefinita).
- Le righe dei permessi dei ruoli e i nuovi utenti non sono parte dell'import: ricrea gli utenti dalla pagina «Utenti».

## Quando usarlo {#usecases}

- **Copia di sicurezza** o archivio dei dati di lavoro.
- **Trasferimento** di una configurazione di partenza (risorse, clienti, template) in una nuova installazione.
- Caricamento iniziale di **sedi e coordinate** non gestibili dall'interfaccia ([Sedi e coordinate](#registries-plants)).

Non è uno strumento di sincronizzazione continua: per lo stesso motivo (nuovi record a ogni import) non va usato per aggiornare dati già presenti.

## Altre pagine amministrative {#other-admin}

Il gruppo «Amministrazione» comprende anche «Utenti», «Permessi» e «Tipi risorsa» ([Ruoli e permessi](#roles-permissions)). Il paese predefinito delle festività si imposta nella pagina «Festività» ([Paese predefinito](#holidays-default-country)).
