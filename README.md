# StaryesMonitor

Monitor cliente per la ricevitoria Doppio Passo: visualizza sul secondo schermo gli eventi, le quote e il carrello mostrati nella postazione operatore StarYes/XTerminal, senza intervenire sulle giocate.

## Funzionalità

- Sincronizzazione ogni circa 500 ms con gli eventi effettivamente visibili nella finestra operatore, anche durante lo scorrimento.
- Visualizzazione di quote, mercati espansi, eventi virtuali e corse.
- Carrello con selezioni, importo e riepilogo; dettaglio ticket con esiti e sistemi quando disponibili.
- Interfaccia web adattata al monitor verticale, animazioni per aggiornamenti e scorrimento automatico del carrello e del dettaglio ticket.
- Riconnessione automatica e occultamento dei dati obsoleti in caso di disconnessione.

## Architettura

```text
XTerminal / Chromium operatore
          | CDP (lettura locale)
          v
monitor.py + extract.js
          | HTTP locale /state (JSON)
          v
index.html + display.js + style.css
          | 
          v
Secondo monitor cliente
```

Il server Python ascolta su `127.0.0.1:8765`. L'estrattore JavaScript legge il DOM della sessione Chromium esistente tramite Chrome DevTools Protocol; la pagina cliente presenta i dati ricevuti, senza effettuare puntate o modificare il carrello.

## Requisiti

- Windows con XTerminal/Chromium già in esecuzione e porta di debug locale accessibile.
- Python 3 e pip.
- Dipendenze: `websocket-client`, `psutil`.
- Secondo monitor configurato in modalità estesa.

## Installazione e avvio

Aprire il terminale nella cartella del progetto:

```bat
python -m pip install -r requirements.txt
python monitor.py --open
```

In alternativa, eseguire `INSTALLA.cmd` una volta e poi `AVVIA.cmd`. Aprire `http://127.0.0.1:8765` nel browser, spostare la finestra sul secondo monitor e, se desiderato, premere F11. `AVVIA_SE_NON_ATTIVO.bat` e `start.bat` evitano di avviare una seconda istanza se il servizio risponde già.

Se la porta di debug è nota, è possibile indicarla con `python monitor.py --chrome-port 9222 --open` (sostituire 9222 con la porta effettiva).

## Struttura

| File | Ruolo |
| --- | --- |
| `monitor.py` | Server HTTP locale, collegamento e acquisizione CDP |
| `extract.js` | Estrazione degli eventi, carrello e dettaglio ticket dal DOM |
| `display.js` | Rendering, aggiornamenti e interazioni della pagina cliente |
| `index.html` | Struttura dell'interfaccia |
| `style.css` | Grafica e layout responsive |
| `requirements.txt` | Dipendenze Python |
| `INSTALLA.cmd`, `AVVIA.cmd` | Installazione e avvio |
| `AVVIA_SE_NON_ATTIVO.bat`, `start.bat` | Avvio condizionale |
| `LEGGIMI.txt` | Note originali di aggiornamento e limiti |

## Diagnostica e limiti

Se non si collega, verificare che XTerminal sia aperto, che Chromium esponga una porta di debug locale e che la porta HTTP non sia già occupata. Dopo un aggiornamento dei file, riavviare il lettore e premere Ctrl+F5. Eventuali modifiche al DOM StarYes possono richiedere un aggiornamento dell'estrattore. La sincronizzazione non è una copia pixel per pixel. Verificare la compatibilità e il funzionamento sul PC reale prima di distribuire nuove versioni.

## Sicurezza e uso

Repository privato, applicazione interna non ufficiale StarYes. Non esporre su Internet il servizio o le porte CDP; non versionare credenziali, profili browser, log o dati dei clienti. Il monitor è informativo e non costituisce un titolo valido per il gioco.
