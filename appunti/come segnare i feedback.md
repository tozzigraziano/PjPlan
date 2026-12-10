# docs/feedback.md

## Come strutturarlo

Per ogni voce scrivi:
- **Dove:** pagina o percorso (ad es. `/planning`) e il ruolo con cui eri loggato.
- **Cosa succede / cosa ti aspettavi:** una riga per ciascuno.
- **Come riprodurlo:** i passi, se non è ovvio.
- **Tipo:**
  - **Bug:** non funziona come dovrebbe.
  - **Miglioria:** funziona ma lo vuoi diverso.
  - **Nuova funzione:** non c'è.
- **Priorità:** alta, media o bassa.

Esempio:
```
### 12. Slot spostato sul weekend non mostra l'avviso
- Dove: /planning, admin
- Succede: sposto lo slot di sabato e non compare nessun avviso
- Atteso: avviso o richiesta di abilitare il sabato
- Tipo: bug — Priorità: alta
```

## Come lavorare

- **Raccogli per qualche giorno, poi consegna tutto insieme.** Se aggiungi una nota alla volta, perdi i collegamenti tra problemi simili. Un file unico mi permette di raggrupparli per area e di correggerli in un passaggio.
- **Segna subito i bug bloccanti.** Quelli che ti impediscono di lavorare conviene farli correggere subito, senza aspettare il resto.
- **Separa le nuove funzioni dai bug.** Per le funzioni nuove controllo prima se sono in `docs/project-specs.md`. Se non ci sono, vanno decise insieme prima di essere implementate (il progetto ha una regola anti-invenzione).
- **Aggiungi screenshot** per i problemi grafici, con il nome del file accanto alla voce.
- **Indica la larghezza dello schermo** se il problema compare solo da mobile o tablet.
- **Segna cosa funziona bene**, se vuoi. Aiuta a non rompere comportamenti che ti vanno bene.

## Dove metterlo

Puoi salvarlo in `docs/feedback.md`. Quando lo hai pronto, dimmi il percorso e procedo così:
1. Leggo l'elenco e lo raggruppo per area (backend, planner, UI, guida), segnalando eventuali voci ambigue o in conflitto con la specifica.
2. Correggo per gruppi, verificando ogni gruppo con build, lint e test.
3. Aggiorno la guida utente IT/EN quando cambia un comportamento visibile, come previsto dalle regole del progetto.

Un consiglio sui dati: se l'app ha già dati di prova che vuoi conservare, copia la cartella `backend/.dev-db/` prima di una correzione che tocchi lo schema del database.