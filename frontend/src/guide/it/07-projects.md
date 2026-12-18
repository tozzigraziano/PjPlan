# Progetti

## La gerarchia: Cliente → Progetto → Revisione → Task {#hierarchy}

Il lavoro è organizzato su quattro livelli:

- **Cliente**: il soggetto per cui si lavora ([Clienti](#registries-clients)).
- **Progetto**: un incarico, con responsabile, date e archivi propri.
- **Revisione**: un raggruppamento dei task all'interno del progetto (ad esempio "Rev. A", "Rev. B"). È facoltativa e può essere aperta o chiusa ([Revisioni aperte e chiuse](#projects-revisions)).
- **Task**: l'unità di lavoro con il suo monte ore ([Task e modello orario](#tasks-hours)). Dentro una revisione i task si possono organizzare in **cartelle** annidate ([Cartelle dei task](#tasks-hours-folders)).

Si naviga dall'elenco «Progetti» (a sinistra il navigatore dei clienti, un filtro per stato e il campo di ricerca) o dalla scheda del cliente; il percorso in alto permette di risalire di livello. Per impostazione predefinita l'elenco mostra i progetti «Aperto»; il filtro stato permette di vedere anche i «Chiuso» o «Tutti».

## Creare un progetto {#create}

1. In «Progetti» premi «Nuovo progetto» (oppure dalla scheda di un cliente).
2. In «Parti da» scegli «Progetto vuoto» oppure un template ([Template](#projects-templates)).
3. Compila nome, «Codice» (il **nostro** codice progetto, univoco), «Codice cliente» (l'eventuale codice identificativo assegnato dal cliente, facoltativo), «Cliente» (facoltativo), «Responsabile» (il project manager che supervisiona il progetto), descrizione, «Informazioni generali» (supporta Markdown) e note. Nella modifica compare anche lo stato (in sola lettura se il progetto ha revisioni: [Revisioni aperte e chiuse](#projects-revisions)).
4. Premi «Crea».

Le «Ore pianificate» del progetto non si inseriscono: sono sempre la **somma delle ore pianificate dei suoi task**. Neanche le date di inizio e fine si inseriscono: vedi [Date del progetto](#projects-dates).

## Codice progetto univoco {#code}

Il «Codice» identifica il progetto nella tua organizzazione e **non può essere usato da due progetti**: il confronto ignora maiuscole/minuscole e gli spazi ai bordi ("abc-1" e " ABC-1 " sono lo stesso codice). Se provi a salvare un codice già in uso il campo mostra «Questo codice è già usato da un altro progetto: scegline uno diverso.» e il progetto non viene salvato. Il controllo vale anche per la creazione da template, per la copia di un progetto e per l'import. Un codice vuoto è ammesso e può ripetersi.

Il «Codice cliente» è un campo libero a parte: non è soggetto al controllo e può ripetersi. Compare nell'elenco e nella scheda del progetto, nell'elenco dei progetti della scheda del cliente (accanto al nome del progetto), nei report (PDF, email, Markdown) e nella ricerca dell'elenco progetti.

Se nei dati esistevano già progetti con lo stesso codice (inseriti prima di questo controllo), nell'elenco compare accanto al nome l'etichetta «Codice duplicato»: modifica il codice di uno dei due. Finché non cambi il codice puoi comunque modificare gli altri dati del progetto.

## Date del progetto {#dates}

Un progetto non ha date proprie: nell'elenco («Inizio» e «Fine»), nella scheda (il «Periodo») e nei report le date sono **calcolate** da task e milestone. L'**inizio** è la prima fra le «Data inizio» dei task e le date delle milestone; la **fine** è l'ultima fra le «Scadenza» dei task e le date delle milestone. I task senza data sono ignorati; se non c'è nessuna data si vede "—". Cambiando le date di un task o di una milestone cambia anche il periodo del progetto.

## Copiare un progetto {#copy}

Per creare rapidamente un progetto "gemello" usa «Copia progetto» (dalla scheda del progetto o dall'icona di copia nella riga dell'elenco; serve il permesso di creazione sui progetti).

1. Nella finestra di copia il «Nome del nuovo progetto» è precompilato con il nome seguito da "(copia)".
2. Indica il nuovo «Codice» (non viene copiato: deve essere libero, oppure lascialo vuoto) e, se serve, il «Codice cliente».
3. Spunta «Copia anche le assegnazioni (slot)» solo se vuoi portare con te anche gli slot (risorsa, date, ore e straordinario); di default è disattivato. La spunta compare solo con il permesso di creare slot.
4. Premi «Crea copia»: si apre il nuovo progetto, **aperto**.

Cosa viene copiato: cliente, responsabile, descrizione, informazioni generali e note; le revisioni (che nella copia ripartono **aperte**) e le cartelle dei task; le milestone (stesse date e stato); i task con ore pianificate, descrizione, note, date, fascia oraria, luogo, responsabile, impostazioni, posizione nelle cartelle e **collegamenti tra task** (rimappati sui task copiati). I task ripartono dallo stato «Aperto» con **ore consuntivate a zero**. **Non** vengono copiati consuntivi, commenti, allegati, interventi, segnalazioni, offerte, riunioni e aggiornamenti. L'operazione è tutto-o-niente.

## Ordinare l'elenco progetti {#sorting}

Nell'elenco «Progetti» scegli l'ordine con «Ordina per»: «Codice progetto» (predefinito, con ordine naturale: P-2 prima di P-10, e i progetti senza codice in fondo), «Nome», «Cliente», «Project manager» oppure «Ordine manuale» (l'ordine di creazione salvato). Il pulsante accanto inverte il verso (crescente A→Z / decrescente Z→A). La scelta è salvata **solo nel browser**, per il tuo utente. I selettori di progetto delle viste (pianificazione, Gantt, Kanban, ecc.) elencano i progetti per codice e poi per nome.

## Template {#templates}

I template permettono di riusare una struttura di lavoro.

- **Creare un template:** apri un progetto e premi «Salva come template», poi dai un nome. I task (con nome, descrizione, ore pianificate e impostazioni come luogo, fascia oraria ed eccezioni, ma senza date né risorse) e le milestone del progetto diventano un template riutilizzabile.
- **Usarlo:** nella creazione di un progetto scegli il template in «Parti da». Il progetto nasce con i task del template; le milestone prendono la «Data di riferimento delle milestone» (il campo compare se il template ha milestone; se non lo compili vale la data di oggi) più il numero di giorni previsto dal template.
- **Gestirli:** «Anagrafiche» › «Template» elenca i template con il riepilogo task e milestone e permette di modificarli o eliminarli. Servono i permessi della sezione template.

## La scheda del progetto {#overview}

La scheda del progetto mostra in alto cliente, responsabile, «Ore pianificate», «Ore consuntivate», «Ore residue» e «Periodo» (calcolato: [Date del progetto](#projects-dates)); se è presente, accanto al nome compare il «Codice cliente». Sotto, le schede (tab) variano in base ai tuoi permessi: «Panoramica», «Interventi», «Segnalazioni cliente», «Allegati», «Minute riunioni», «Offerte», «Aggiornamenti», «Commenti» e «Report» ([Archivi e sotto-moduli del progetto](#project-modules)).

Sulla barra delle schede compaiono dei **badge con un contatore**, per vedere a colpo d'occhio cosa contiene il progetto senza aprire ogni scheda: sulla «Panoramica» le **attività aperte** (non completate né annullate), su «Interventi», «Allegati», «Minute riunioni», «Offerte», «Aggiornamenti» e «Commenti» il numero di elementi, su «Segnalazioni cliente» solo le segnalazioni **attive** (non chiuse). Un contatore a zero è mostrato in grigio; passando il mouse sul badge se ne legge il significato. I badge si aggiornano dopo ogni modifica e compaiono solo per le sezioni di cui hai il permesso di lettura (con l'ambito «Solo propri» le riunioni contate sono quelle a cui partecipa la tua risorsa); il «Report» non ha contatore.

Nella «Panoramica»:

- **Task:** elencati per revisione (e «Senza revisione») con responsabile, scadenza, completamento, ore residue e le tre barre. Da qui puoi creare («Nuovo task»), modificare, copiare ed eliminare un task e cambiarne l'ordine con le frecce su/giù o **trascinandolo** su un altro task, una cartella o una revisione ([Ordinare e spostare task e cartelle](#tasks-hours-reorder)). «Copia task» mette il task in memoria e «Incolla task» lo duplica dove ti trovi ([Copiare e incollare un task](#tasks-hours-copy-paste)). I task possono stare dentro **cartelle** («Nuova cartella»), che mostrano il monte ore totale dei task contenuti ([Cartelle dei task](#tasks-hours-folders)).
- **Risorse coinvolte:** l'elenco delle risorse che hanno contribuito al progetto, cioè con ore consuntivate o con slot sui suoi task. Per ogni risorsa vedi nome, tipo e «Ruolo», le «Ore consuntivate» (somma dei consuntivi sui task del progetto), le «Ore assegnate» (somma degli slot) e i task su cui ha consuntivo o assegnazioni, con il collegamento al task. Una risorsa con soli slot e nessuna ora lavorata compare con 0 h consuntivate. Serve il permesso di lettura delle risorse e di consuntivi o slot: senza uno dei due le relative ore sono "—"; con l'ambito «Solo propri» vedi solo la tua risorsa.
- **Revisioni:** «Nuova revisione» (codice, titolo, note e «Stato»). Ogni revisione è «Aperta» o «Chiusa» e si chiude o si riapre dal suo pulsante ([Revisioni aperte e chiuse](#projects-revisions)). Eliminando una revisione i suoi task restano nel progetto «Senza revisione».
- **Milestone:** «Nuova milestone» con nome, data, note e la spunta «Completata». Un task può essere collegato a una milestone.
- «Informazioni generali» è un testo Markdown libero, utile per riferimenti e note di contesto.

## Revisioni aperte e chiuse {#revisions}

Lo stato del progetto (aperto/chiuso) si imposta **sulle revisioni**, non nei dati del progetto:

- Ogni revisione ha uno «Stato»: «Aperta» (predefinita) o «Chiusa». Lo cambi dal modulo della revisione oppure dai pulsanti «Chiudi revisione» e «Riapri revisione» nell'elenco «Revisioni» della panoramica.
- **Il progetto è aperto finché almeno una revisione è aperta** e diventa **chiuso quando tutte le revisioni sono chiuse**. Chiudendo l'ultima revisione aperta la conferma ti avvisa che il progetto diventerà di sola lettura.
- Un progetto chiuso dalle revisioni si riapre riaprendo **una** revisione (il pulsante «Riapri revisione» resta disponibile anche a progetto chiuso); il banner del progetto chiuso lo ricorda. Per un progetto chiuso non si possono aggiungere nuove revisioni né modificarle in altro modo.
- Se il progetto ha revisioni, «Chiudi progetto» non compare e il campo «Stato» nella modifica del progetto è in sola lettura; un tentativo di forzarlo è rifiutato con il messaggio «Lo stato del progetto segue le sue revisioni: aprile o chiudile al posto del progetto.».
- Un progetto **senza revisioni** continua a usare «Chiudi progetto» e «Riapri progetto» ([Chiudere e riaprire un progetto](#projects-closing)).
- Una revisione chiusa non blocca da sola i suoi task: la sola lettura scatta quando il progetto (cioè tutte le revisioni) è chiuso.
- Nei dati esistenti prima di questa funzione, un progetto chiuso con revisioni aveva le revisioni ancora senza stato: all'avvio vengono chiuse tutte, così il progetto resta chiuso.

## Chiudere e riaprire un progetto {#closing}

Quando il lavoro è finito (o va congelato) premi «Chiudi progetto» e conferma. Questo pulsante c'è solo per i progetti **senza revisioni**: se il progetto ha revisioni lo stato deriva da esse ([Revisioni aperte e chiuse](#projects-revisions)).

- Il progetto diventa di **sola lettura**: compare il banner «Progetto chiuso: i contenuti sono in sola lettura.», i pulsanti di modifica scompaiono e ogni tentativo di scrittura viene rifiutato con il messaggio «Il progetto è chiuso: riaprilo prima di apportare modifiche.».
- I suoi task non compaiono più tra i «Task da assegnare» e i suoi slot non si possono modificare nella pianificazione.
- Restano consultabili la scheda, i report e gli export.
- Per modificarlo di nuovo usa «Riapri progetto» (se ha revisioni: «Riapri revisione» su una di esse).

L'eliminazione di un progetto (con conferma) rimuove anche revisioni, task, slot e consuntivi: è definitiva.
