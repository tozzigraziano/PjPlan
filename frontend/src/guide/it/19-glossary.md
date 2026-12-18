# Glossario

## Termini {#terms}

- **Allocazione / slot di assegnazione**: l'impegno di una risorsa su un task per un intervallo di date, con ore, carico percentuale ed eccezioni. Un task può avere più slot.
- **Annotazione**: breve nota in testo semplice associata a un task, raccolta nella vista «Annotazioni».
- **Assenza**: periodo (ferie, malattia, permesso, altro) in cui la risorsa non lavora. Conta solo se approvata e vince sempre sulle eccezioni.
- **Blocco trasferte**: periodo in cui la risorsa non è disponibile a trasferte; impedisce gli slot sui task presso il cliente.
- **Capacità**: ore che una risorsa può dedicare a un task in un giorno o in uno slot: `(ore al giorno − permessi) × carico %`, più l'eventuale straordinario dichiarato.
- **Carico %**: quota della giornata della risorsa dedicata allo slot.
- **Completamento**: avanzamento in percentuale, `min(100, consuntivate ÷ pianificate × 100)`.
- **Consuntivo**: registrazione delle ore realmente lavorate su un task.
- **Contenitore del monte ore**: il principio per cui il task è l'unico contenitore delle ore del lavoro; non si creano copie o task figli per spezzettarlo.
- **Eccedenza**: ore consuntivate oltre quelle pianificate, evidenziate in rosso.
- **Eccezione (slot)**: sabato, domenica o festivi resi utilizzabili per un singolo slot, senza cambiare i giorni lavorativi della risorsa.
- **Festività**: giorno nazionale o locale che esclude il giorno dalla capacità, salvo eccezione.
- **Giorni lavorativi**: i giorni della settimana in cui la risorsa lavora normalmente (di default lunedì–venerdì).
- **Interruzione**: sospensione del lavoro su un task, gestita accorciando, troncando o spostando gli slot. Le ore non coperte tornano non assegnate.
- **Menzione (@)**: citazione di un utente in un commento con `@` e la parte locale della sua email.
- **Milestone**: data significativa del progetto, con stato «Completata».
- **Ore assegnate**: somma delle ore degli slot del task.
- **Ore consuntivate** (`logged_hours`): somma delle ore registrate nel consuntivo.
- **Ore non assegnate**: ore pianificate non ancora coperte da slot, `max(0, pianificate − assegnate)`.
- **Ore pianificate** (`planned_hours`): monte ore del task.
- **Ore residue** (`remaining_hours`): `max(0, pianificate − consuntivate)`; 0 per i task completati o annullati.
- **Permesso orario**: assenza di poche ore in un giorno; riduce la capacità di quel giorno.
- **Progetto chiuso**: progetto in sola lettura.
- **Project manager**: ruolo che gestisce progetti, task e slot; è anche il responsabile di un progetto.
- **Responsabile del task**: utente che supervisiona avanzamento e modifiche di un task e riceve alcune notifiche.
- **Revisione**: raggruppamento dei task di un progetto, aperto o chiuso; lo stato del progetto deriva dalle revisioni.
- **Cartella**: raggruppamento gerarchico dei task dentro una revisione; non ha ore proprie, mostra il totale dei task contenuti.
- **Risorsa**: persona (o mezzo) a cui si assegna il lavoro; diversa dall'utente, a cui può essere collegata.
- **Sede**: luogo di lavoro (aziendale o di un cliente), usato per le festività locali e nella mappa; non si sceglie nel modulo del task.
- **Sovraccarico**: giorno in cui la somma delle ore assegnate supera la capacità della risorsa (straordinario dichiarato incluso); la semplice sovrapposizione di slot non lo è.
- **Straordinario**: ore extra per giorno utile dichiarate su uno slot, oltre la capacità normale della risorsa.
- **Template**: struttura riutilizzabile di task e milestone per creare nuovi progetti.
- **Tipo risorsa**: categoria di una risorsa; ha una chiave di permesso dedicata `resource_type:<id>`.
- **Utente**: persona che accede all'applicazione, con un ruolo; può essere collegato a una risorsa.
