# Clienti, indirizzi e sedi

## Clienti {#clients}

I clienti sono i soggetti per cui si pianificano i progetti. Si gestiscono in «Anagrafiche» › «Clienti».

1. Premi «Nuovo cliente» e compila nome, «Contatti» (testo libero: telefoni, email, referenti) e note.
2. La lista ha un campo di ricerca; cliccando un cliente si apre la sua scheda con le informazioni, gli indirizzi e i progetti collegati.
3. Dalla scheda puoi creare un progetto già associato al cliente con «Nuovo progetto».
4. Eliminando un cliente vengono eliminati i suoi indirizzi, mentre i progetti restano e diventano «Senza cliente». Se alcuni task usano indirizzi o sedi del cliente, l'applicazione chiede di aggiornarli prima di cambiare il cliente di un progetto.

## Indirizzi {#addresses}

Nella scheda del cliente, sezione «Indirizzi», premi «Nuovo indirizzo» e indica «Etichetta» (ad esempio "Stabilimento di Bologna"), indirizzo, città, CAP, paese e note.

Gli indirizzi servono quando pianifichi un task **presso il cliente**: nel modulo del task, scegliendo il luogo «Presso il cliente», il campo «Indirizzo del cliente» propone solo gli indirizzi del cliente del progetto. Se il progetto non ha un cliente, il campo è disattivato.

## Sedi e coordinate {#plants}

Le sedi sono i luoghi di lavoro di due tipi: «Sede aziendale» e «Sede cliente». Si usano in tre punti:

- nel modulo del task, campo «Sede» (per i luoghi «In sede» e «Presso il cliente»);
- nelle festività locali, per limitare una festività ai soli task di una sede ([Festività aziendali e locali](#holidays-local));
- nella «Mappa attività», insieme agli indirizzi dei clienti ([Mappa attività](#advanced-views-map)).

> **Limite della versione attuale.** L'interfaccia non ha una schermata per creare o modificare le sedi né campi per inserire latitudine e longitudine degli indirizzi. Sedi e coordinate possono essere caricate tramite l'import JSON ([Import/Export](#admin-data)) o dall'API; una volta presenti compaiono nei selettori e nella mappa. I luoghi senza coordinate non possono essere posizionati sulla mappa e vengono elencati a parte.
