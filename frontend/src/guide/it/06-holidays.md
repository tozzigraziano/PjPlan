# Festività e paese predefinito

## Festività nazionali {#national}

La pagina «Anagrafiche» › «Festività» mostra, per l'anno scelto (frecce «Anno precedente» e «Anno successivo»), le **festività nazionali** del paese predefinito, calcolate automaticamente e in sola lettura, e sotto le festività aziendali e locali.

> **Limite della versione attuale.** Il calcolo automatico è disponibile solo per l'**Italia (`IT`)**. Impostando un altro paese l'applicazione risponde «Festività nazionali non disponibili per questo paese.». Per un altro paese puoi comunque inserire a mano le festività come festività locali.

## Paese predefinito {#default-country}

Il campo «Paese predefinito» (codice ISO di 2 lettere) stabilisce quali festività nazionali vengono usate dal calcolo delle assegnazioni. Può essere modificato solo da chi ha il permesso di modifica sulle impostazioni (di norma l'amministratore): scrivi il codice e premi «Salva». Finché non viene salvato, vale il valore predefinito del server, come ricorda il messaggio sotto il campo.

## Festività aziendali e locali {#local}

L'amministratore (o chi ha i permessi sulla sezione Festività) aggiunge con «Nuova festività» i giorni di chiusura propri del contesto aziendale, e può modificarli o eliminarli.

- «Data» e «Nome» sono obbligatori.
- «Paese»: vuoto significa che la festività vale per qualsiasi paese predefinito; con un codice vale solo quando coincide con il paese predefinito.
- «Sede»: se indicata, la festività vale solo per i task di quella sede (quelli a cui una sede è già associata da dati precedenti: il modulo del task non permette più di sceglierla); vuoto = «Tutte le sedi».

## Come incidono sulla pianificazione {#effects}

- Una festività (nazionale o locale applicabile al task) **esclude il giorno** dal calcolo di capacità di uno slot, e nella pianificazione la colonna è evidenziata.
- Per lavorare in una festività attiva l'eccezione «Festivi» sullo slot (oppure «Festivi lavorativi» sul task, come valore predefinito dei nuovi slot): i giorni lavorativi della risorsa non cambiano.
- L'eccezione «Festivi» rende utilizzabile solo un giorno che sarebbe comunque lavorativo per la risorsa: una festività che cade di sabato o di domenica richiede anche l'eccezione «Sabato» o «Domenica» ([Eccezioni](#slot-planning-exceptions)).
- Un'assenza approvata vince sempre: il giorno resta escluso anche con l'eccezione ([Assenze](#resources-absences)).
