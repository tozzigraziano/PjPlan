# Consuntivo delle ore

## Che cos'è {#what}

Il consuntivo registra le ore **realmente lavorate** su un task. Ogni registrazione ha una risorsa, una data, le ore, uno slot facoltativo e delle note. Le «Ore consuntivate» del task sono la somma delle sue registrazioni e da esse derivano le ore residue, il completamento e l'eventuale eccedenza ([Le ore](#tasks-hours-hours)).

## Registrare le ore {#log}

**Dal task:**

1. Apri il task (da «Progetti», dalla Pianificazione o dalla Bacheca Kanban).
2. Nella sezione «Consuntivo ore» compila il modulo: «Risorsa» (di default la risorsa collegata al tuo utente), «Data» (di default oggi), «Ore» (da 0,25 a 24, a passi di 0,25), «Slot (facoltativo)» e «Note».
3. Premi «Registra ore». Le tre barre, le ore consuntivate, residue e il completamento si aggiornano subito.

**Da «Le mie assegnazioni»:** per ogni task assegnato premi «Registra ore» e compila lo stesso modulo.

Note:

- Lo «Slot (facoltativo)» collega la registrazione a uno slot della stessa risorsa e dello stesso task: serve solo come riferimento.
- Se il tuo utente non ha una risorsa collegata devi sceglierla nel modulo («Seleziona una risorsa…»); con l'ambito «Solo propri» puoi registrare solo per la tua risorsa.
- Il modulo non è disponibile se il progetto è chiuso o il task è «Completato» o «Annullato».

## Oltre le ore pianificate {#over-planned}

Le ore **non sono mai bloccate** dal monte ore: un task che non hai segnato come completato resta aperto e può continuare ad accumulare ore anche dopo aver raggiunto o superato le pianificate.

- Quando una registrazione porta il consuntivo oltre il pianificato compare un avviso con l'eccedenza.
- Il task mostra l'eccedenza in rosso nella terza barra e nei dati («Eccedenza»).
- Il responsabile del task e il project manager ricevono una notifica "ore pianificate superate" (non chi ha registrato le ore).
- I task oltre il pianificato sono elencati nella Dashboard, in «Avvisi» e in «Revisione attività» ([Viste avanzate](#advanced-views)).
- Il completamento non supera mai il 100%; l'eccedenza si legge nelle ore.

## Correggere un errore {#correct}

La tabella delle registrazioni del task mostra data, risorsa, ore, slot e note. Per correggere una registrazione sbagliata **eliminala** (icona cestino, con conferma) e inseriscila di nuovo: i totali si ricalcolano subito. L'eliminazione è consentita solo a chi ha il permesso di eliminazione sul consuntivo.

## Chiusura anticipata {#early-close}

Se un task finisce prima di aver usato tutte le ore, impostalo su «Completato»: le ore residue diventano 0 anche se le consuntivate sono meno delle pianificate. Il completamento percentuale continua invece a riflettere le ore registrate sul monte ore. Impostandolo di nuovo su «Aperto» o «In corso» le ore residue tornano calcolate sul consuntivo.

## Cosa non fa il consuntivo {#notes}

- Non modifica gli slot: ore lavorate e ore assegnate sono grandezze indipendenti ([Interruzioni](#interruptions)).
- Gli «Interventi» del progetto sono un archivio descrittivo separato: non alimentano il consuntivo dei task ([Archivi e sotto-moduli del progetto](#project-modules-interventions)).
