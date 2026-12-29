# Indice delle schermate

Questa tabella elenca tutte le schermate dell'applicazione, il percorso (indirizzo) con cui si raggiungono e i permessi di **lettura** minimi richiesti (chiavi di sezione descritte in [Chiavi di sezione](#roles-permissions-keys)). Una voce di menu compare solo se tutti i permessi indicati sono presenti.

## Schermate del menu {#menu}

| Gruppo | Schermata | Percorso | Richiede (lettura) | A cosa serve |
| --- | --- | --- | --- | --- |
| Lavoro | Dashboard | `/dashboard` | `projects`, `tasks` | Indicatori e grafici personalizzabili ([Dashboard](#advanced-views-dashboard)) |
| Lavoro | Le mie assegnazioni | `/my` | `tasks`, `allocation_slots` e una risorsa collegata | Slot personali e registrazione ore ([Le mie assegnazioni](#resources-my-assignments)) |
| Lavoro | Pianificazione | `/planning` | `allocation_slots`, `resources`, `projects`, `tasks` | Assegnazione a slot con drag-and-drop ([Pianificazione a slot](#slot-planning)) |
| Lavoro | Progetti | `/projects` | `projects` | Elenco progetti per cliente ([Progetti](#projects)) |
| Viste | Gantt | `/gantt` | `projects`, `tasks` | Gantt per progetto o per risorsa ([Gantt](#advanced-views-gantt)) |
| Viste | Bacheca Kanban | `/kanban` | `projects`, `tasks` | Stato dei task in colonne ([Bacheca Kanban](#advanced-views-kanban)) |
| Viste | Carico risorse | `/resource-load` | `resources`, `allocation_slots`, `projects`, `tasks` | Mappa di calore del carico ([Carico risorse](#advanced-views-resource-load)) |
| Viste | Calendario controlli | `/calendar` | `projects`, `tasks` | Calendario mensile di scadenze ed eventi ([Calendario controlli](#advanced-views-calendar)) |
| Viste | Avvisi | `/alerts` | `tasks`, `allocation_slots` | Scadenze, ore oltre il pianificato, conflitti ([Avvisi](#advanced-views-alerts)) |
| Viste | Revisione attività | `/review` | `projects`, `tasks` | Tabella di controllo dei task ([Revisione attività](#advanced-views-review)) |
| Viste | Annotazioni | `/annotations` | `projects`, `tasks` | Annotazioni dei task ([Annotazioni](#advanced-views-annotations)) |
| Viste | Mappa attività | `/map` | `clients`, `projects`, `tasks` | Luoghi di lavoro su mappa ([Mappa attività](#advanced-views-map)) |
| Anagrafiche | Clienti | `/clients` | `clients` | Clienti e indirizzi ([Clienti](#registries-clients)) |
| Anagrafiche | Risorse | `/resources` | `resources` | Risorse e disponibilità ([Risorse e disponibilità](#resources)) |
| Anagrafiche | Ferie e permessi | `/leave-requests` | `leave_requests` | Richieste e approvazioni ([Ferie e permessi](#resources-leave-requests)) |
| Anagrafiche | Festività | `/holidays` | `holidays` | Festività nazionali e locali, paese predefinito ([Festività](#holidays)) |
| Anagrafiche | Template | `/templates` | `templates` | Template di progetto ([Template](#projects-templates)) |
| Amministrazione | Utenti | `/admin/users` | `users` | Gestione utenti ([Gestione utenti](#roles-permissions-users)) |
| Amministrazione | Permessi | `/admin/permissions` | `permissions` | Matrice dei permessi ([La matrice dei permessi](#roles-permissions-matrix)) |
| Amministrazione | Tipi risorsa | `/admin/resource-types` | `resource_types` | Tipi di risorsa ([Tipi risorsa](#roles-permissions-resource-types)) |
| Amministrazione | Impostazioni applicazione | `/admin/settings` | `settings` | Ore giornaliere dei task, impostazioni degli allegati e aggiornamenti ([Impostazioni applicazione](#admin-data-settings), [Aggiornamenti](#admin-data-updates)) |
| Amministrazione | Import/Export | `/admin/data` | `import_export` (esportazione o creazione) | Copia dei dati in JSON ([Import/Export JSON](#admin-data)) |
| Amministrazione | Segnalazioni bug | `/admin/bug-reports` | `bug_reports` | Segnalazioni di bug inviate dagli utenti ([Segnalazioni bug](#admin-data-bug-reports)) |

## Schermate di dettaglio e di servizio {#detail}

Non hanno una voce di menu: si raggiungono dagli elenchi, dalle notifiche o dal percorso (breadcrumb).

| Schermata | Percorso | Richiede (lettura) | Note |
| --- | --- | --- | --- |
| Accesso | `/login` | Nessuno | Pagina di accesso; con una sessione valida porta alla pagina iniziale |
| Guida | `/guide` | Solo l'accesso | Questa guida, disponibile a ogni utente autenticato nella lingua dell'interfaccia |
| Novità | `/whats-new` | Solo l'accesso | Versione installata e note delle ultime versioni ([Novità](#getting-started-whats-new)); vi rimanda la notifica di applicazione aggiornata |
| Scheda progetto | `/projects/:projectId` | `projects` | Con le schede (tab) di archivi e report, in base ai permessi |
| Scheda task | `/projects/:projectId/tasks/:taskId` | `projects`, `tasks` | Barre, slot, consuntivo, allegati, commenti, report |
| Collegamento a un task | `/tasks/:taskId` | `tasks` | Reindirizza alla scheda del task (usato dalle notifiche) |
| Scheda cliente | `/clients/:clientId` | `clients` | Informazioni, indirizzi e progetti del cliente |
| Scheda risorsa | `/resources/:resourceId` | `resources` | Assenze, permessi, blocchi trasferte, richieste, report |
| Nessun accesso | `/no-access` | Nessuno | Compare se il ruolo non ha accesso ad alcuna sezione |

Un indirizzo inesistente mostra «Pagina non trovata».
