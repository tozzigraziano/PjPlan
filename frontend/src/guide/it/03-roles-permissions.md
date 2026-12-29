# Ruoli e permessi

## I quattro ruoli {#roles}

Ogni utente ha un ruolo. I ruoli sono quattro e i loro permessi **predefiniti** (assegnati alle installazioni nuove) sono quelli della tabella. L'amministratore può cambiarli in qualsiasi momento senza modifiche al codice ([La matrice dei permessi](#roles-permissions-matrix)): se la tua installazione è stata personalizzata, valgono le impostazioni della matrice.

| Ruolo | Cosa fa di solito | Permessi predefiniti principali |
| --- | --- | --- |
| Amministratore (`admin`) | Configura l'applicazione e gestisce tutto | Tutte le azioni su tutte le sezioni, compresi utenti, permessi, impostazioni e import/export |
| Project manager (`project_manager`) | Gestisce clienti, progetti, task, slot e consuntivi | Lettura, creazione, modifica, eliminazione ed esportazione su clienti, progetti, task e slot; archivi di progetto (interventi, segnalazioni, allegati, riunioni, offerte, aggiornamenti), commenti e template; sola lettura sulle risorse (con esportazione) e sulle richieste di ferie |
| Responsabile di reparto (`department_manager`) | Gestisce le risorse, la loro disponibilità e gli slot | Gestione completa di risorse, assenze, permessi orari, blocchi trasferte e slot; approva le richieste di ferie e permessi; commenti; sola lettura sul resto |
| Risorsa (`resource`) | Lavora sui task assegnati | Sola lettura dei propri dati, richiesta di ferie e permessi, registrazione delle ore, commenti; ambito «Solo propri» |

Ogni utente vede solo i menu e i pulsanti consentiti dal suo ruolo; il server controlla comunque ogni richiesta.

## La matrice dei permessi {#matrix}

La pagina «Amministrazione» › «Permessi» (percorso `/admin/permissions`) mostra, per ogni ruolo, una riga per ogni sezione dell'applicazione e una colonna per ogni azione: «Lettura», «Creazione», «Modifica», «Eliminazione», «Approvazione» ed «Esportazione», più «Ambito dati».

Per cambiare i permessi:

1. Scegli il ruolo con le schede in alto.
2. Spunta o togli le azioni della sezione desiderata e, se serve, cambia l'«Ambito dati».
3. Le righe modificate vengono evidenziate e il contatore indica quante modifiche sono da salvare; «Annulla modifiche» le scarta.
4. Premi «Salva». Se hai modificato il tuo stesso ruolo, i tuoi permessi vengono riletti subito; per gli altri utenti l'aggiornamento arriva alla riapertura della finestra o al successivo accesso.

Una sezione senza riga o con tutte le azioni disattivate equivale a nessun permesso. L'amministratore non può togliere al proprio ruolo la lettura e la modifica dei permessi, per non bloccarsi fuori dall'applicazione.

## Chiavi di sezione {#keys}

Ogni sezione ha una chiave. La tabella spiega cosa controlla e a quali azioni si applica.

| Chiave | Sezione | Cosa controlla |
| --- | --- | --- |
| `users` | Utenti | Elenco e gestione degli utenti; serve la lettura anche per l'autocompletamento delle @menzioni |
| `permissions` | Permessi | La matrice dei permessi |
| `resource_types` | Tipi risorsa | Elenco e gestione dei tipi di risorsa |
| `resources` | Risorse | Anagrafica delle risorse; l'esportazione abilita il report di pianificazione della risorsa |
| `absences` | Assenze | Assenze delle risorse |
| `permits` | Permessi orari | Permessi a ore delle risorse |
| `travel_blocks` | Blocchi trasferte | Periodi in cui la risorsa non può fare trasferte |
| `leave_requests` | Richieste ferie/permessi | Richieste e loro workflow; «Approvazione» abilita «Approva» e «Respingi» |
| `clients` | Clienti | Clienti e indirizzi |
| `plants` | Sedi | Sedi aziendali e dei clienti (sola consultazione nell'interfaccia) |
| `holidays` | Festività | Festività locali e aziendali |
| `projects` | Progetti | Progetti; l'esportazione abilita il report e il Markdown del progetto |
| `revisions` | Revisioni | Revisioni del progetto |
| `milestones` | Milestone | Milestone del progetto |
| `tasks` | Task | Task; l'esportazione abilita il report del task |
| `allocation_slots` | Slot di assegnazione | Slot di pianificazione; l'esportazione abilita il CSV/Excel degli slot |
| `time_logs` | Consuntivo ore | Registrazioni delle ore lavorate |
| `templates` | Template | Template di progetto |
| `interventions` | Interventi | Interventi eseguiti sul progetto |
| `issues` | Segnalazioni cliente | Segnalazioni e loro collegamento ai task |
| `attachments` | Allegati | Allegati di progetto e task: file caricati sul server e collegamenti |
| `meetings` | Riunioni | Minute delle riunioni |
| `offers` | Offerte | Offerte e righe offerta |
| `project_updates` | Aggiornamenti progetto | Aggiornamenti di progetto |
| `task_comments` | Commenti task | Commenti ai task e @menzioni |
| `notifications` | Notifiche | Campanella; la modifica permette di segnare come lette |
| `settings` | Impostazioni | Pagina «Impostazioni applicazione» (ore giornaliere dei task, allegati) e paese predefinito delle festività (la modifica è riservata, di norma, all'amministratore) |
| `import_export` | Import/Export | Pagina Import/Export: «Esportazione» = esporta JSON, «Creazione» = importa |
| `bug_reports` | Segnalazioni bug | Pagina «Segnalazioni bug»: elenco e dettaglio (lettura), chiusura/riapertura (modifica), eliminazione. Inviare una segnalazione è consentito a ogni utente autenticato e non richiede questa chiave |

## Tipi risorsa e chiavi `resource_type:<id>` {#resource-types}

Ogni risorsa appartiene a un tipo (ad esempio "Tecnico" o "Progettista"). La pagina «Amministrazione» › «Tipi risorsa» permette di creare, modificare ed eliminare i tipi (nome, colore, descrizione).

- Quando crei un tipo, nella matrice compare **automaticamente** una nuova riga per ogni ruolo, con la chiave `resource_type:<id>` e l'etichetta "Tipo risorsa:" seguita dal nome del tipo. La riga nasce con tutte le azioni disattivate, **anche per l'amministratore**: va abilitata a mano.
- Per creare, modificare o eliminare una risorsa servono **due** permessi: l'azione sulla sezione `resources` e la stessa azione sulla chiave del tipo della risorsa. Nel modulo risorsa i tipi per cui non hai il permesso sono contrassegnati «non autorizzato».
- Così puoi, per esempio, permettere a un responsabile di reparto di gestire solo le risorse di alcuni tipi.
- Un tipo usato da risorse esistenti non si può eliminare; eliminando un tipo vengono eliminate anche le sue righe di permesso.

## Ambito dati «Solo propri» {#data-scope}

La colonna «Ambito dati» accetta «Tutti i dati», «Reparto» e «Solo propri». Oggi **solo «Solo propri» restringe i dati**: gli altri valori non filtrano nulla.

Con «Solo propri» l'utente vede e modifica solo i dati della risorsa collegata al suo utente, nelle sezioni in cui il limite è applicato: risorse, disponibilità (assenze, permessi, blocchi trasferte), richieste di ferie, slot (in lettura), consuntivo ore, riunioni a cui partecipa la risorsa e avvisi. Serve quindi che all'utente sia collegata una risorsa (campo «Risorsa collegata» in «Utenti»); senza collegamento «Le mie assegnazioni» mostra un avviso e il consuntivo richiede di scegliere una risorsa. Le notifiche sono sempre solo dell'utente corrente.

## Gestione utenti {#users}

La pagina «Amministrazione» › «Utenti» elenca gli utenti con ruolo, risorsa collegata, stato e ultimo accesso.

1. Premi «Nuovo utente» e compila email, password (almeno 8 caratteri), «Ruolo» e, se serve, «Risorsa collegata».
2. Per cambiare ruolo o risorsa usa «Modifica».
3. «Disattiva» impedisce l'accesso senza cancellare l'utente; «Riattiva» lo ripristina.
4. «Reimposta password» assegna una nuova password, sblocca l'account e chiude tutte le sessioni dell'utente. Il badge «Bloccato» segnala un account temporaneamente bloccato.
5. Non puoi disattivare o eliminare il tuo account e non si può rimuovere l'ultimo amministratore attivo.

La risorsa collegata serve per «Le mie assegnazioni», per l'ambito «Solo propri», per la risorsa predefinita nelle richieste di ferie e nel consuntivo e per includere l'utente tra i destinatari delle email dei report.
