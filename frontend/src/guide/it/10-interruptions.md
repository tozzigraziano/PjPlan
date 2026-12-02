# Interruzioni del lavoro

## Il principio {#principle}

In Project Planner **non esiste una tabella di interruzioni o pause**, né un comando "interrompi task". Un'interruzione si gestisce nel modo più naturale: **riducendo, troncando o spostando le date degli slot** di assegnazione.

- Le ore che lo slot non copre più tornano **automaticamente** tra le «Ore non assegnate» del task, pronte per essere riassegnate più tardi, su altre date o ad altre risorse.
- Le **ore consuntivate non cambiano**: il lavoro già svolto resta registrato.
- Il task resta **uno solo**: non servono copie né task figli.

## Come funziona il ricalcolo {#recalculation}

Quando cambi le date di uno slot (o la risorsa, il «Carico %» o le eccezioni) **senza digitare nuove ore**, l'applicazione mantiene costante il rapporto tra ore e capacità: in pratica, le ore per ogni giorno utile restano le stesse.

| Operazione sullo slot | Effetto sulle ore |
| --- | --- |
| Accorcio la data di fine (5 giorni, 40 h → 3 giorni) | Lo slot passa a 24 h: **16 h tornano non assegnate** |
| Allungo lo slot (3 → 5 giorni) | Le ore salgono in proporzione (può comparire l'avviso `TASK_OVER_ALLOCATED` se superano le pianificate) |
| Sposto lo slot su giorni con festività o assenze | Le ore calano in proporzione alla capacità persa |
| Elimino lo slot | **Tutte** le sue ore tornano non assegnate |
| Digito io le «Ore allocate» | Valgono le ore indicate (entro la capacità dello slot) |

Se la nuova posizione non ha giorni utili o supera i limiti, la modifica viene rifiutata con un errore e lo slot resta com'era ([Conflitti, avvisi ed errori](#slot-planning-conflicts)).

## Esempio: interrompere e riprendere un task {#flow}

Anna lavora al task A (40 h) con uno slot dal lunedì al venerdì (5 giorni × 8 h). Mercoledì mattina arriva un lavoro urgente B che occupa Anna da mercoledì a venerdì.

1. Apri «Pianificazione» e trova lo slot del task A nella corsia di Anna.
2. **Tronca lo slot**: trascina la maniglia del bordo destro dal venerdì al martedì (oppure clicca lo slot, in «Modifica slot» porta la «Data fine» al martedì e lascia invariate le ore, poi «Salva»).
3. Lo slot ora copre lunedì–martedì con 16 h. Le 24 h restanti sono tornate **non assegnate**: nelle tre barre del task A la barra blu si accorcia e compare il tratto ambra, e il task riappare nel pannello «Task da assegnare» con "24 h da assegnare".
4. **Assegna il lavoro urgente**: trascina il task B sulla corsia di Anna dal mercoledì al venerdì e premi «Assegna».
5. **Riprendi A più tardi**: trascina il task A dal pannello sulla corsia di Anna nella settimana successiva. La finestra «Nuovo slot» propone le 24 h ancora da assegnare e una data di fine adeguata; premi «Assegna». Ora il task A ha due slot non contigui e tutte le sue ore sono di nuovo assegnate.
6. **Controlla:** le ore consuntivate di A sono rimaste quelle registrate, le ore residue e il completamento non sono cambiati.

## Altri modi di interrompere {#alternatives}

- **Spostare lo slot intero:** trascinalo su altri giorni o su un'altra risorsa; la durata in giorni resta uguale.
- **Dividere in due periodi:** accorcia lo slot esistente e crea un secondo slot per il resto del lavoro, indicando le ore di ciascuno ([Periodi non contigui](#slot-planning-non-contiguous)).
- **Cedere il lavoro a un'altra risorsa:** accorcia lo slot della prima e crea un nuovo slot sulla seconda per le ore liberate.
- **Rimandare tutto:** elimina lo slot (con «Elimina»): tutte le ore tornano non assegnate.

## Cosa non cambia e cosa tenere presente {#notes}

- Le **ore consuntivate, residue e il completamento** non cambiano mai modificando gli slot: dipendono solo dal consuntivo.
- Le ore non assegnate valgono `ore pianificate − ore assegnate` e **non sottraggono le ore già consuntivate**. Per questo, quando interrompi, **taglia dalla fine** dello slot: i giorni già lavorati restano coperti e non si ritrovano tra le ore da assegnare. Se tagli dall'inizio, le ore già svolte tornano comunque tra quelle non assegnate.
- Lo stato «In pausa» del task non è un'interruzione di pianificazione: non libera i giorni della risorsa ([Stati del task](#tasks-hours-statuses)).
- Un task con ore non assegnate vicino alla scadenza appare «A rischio» ([Stato rispetto alla scadenza](#tasks-hours-deadline)) e, se la scadenza è imminente e restano ore da lavorare, anche nella vista «Avvisi».
