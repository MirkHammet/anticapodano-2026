# Telefoni in tema scuro

Note per chi riprende il lavoro (31/12, chiesto da Mirko a easy-ade).

## Il problema

Col telefono in tema scuro l'app si vedeva in modi diversi: giusta su un Galaxy A34, tutta scura su un S28, con lo sfondo
chiaro ma scritte e tasti scuri su un terzo telefono.

L'app non ha un tema scuro e non leggeva il tema del telefono. Non dichiarava però di voler tenere i suoi colori, e alcuni
browser in quel caso scuriscono i siti da soli, ognuno a modo suo.

## Cosa è cambiato

- `index.html`, `regia.html`, `tv.html`: `<meta name="color-scheme" content="only light">`, vale prima che arrivi il CSS.
- `src/comune/tema.css`: `color-scheme: only light` su `:root`. Nel CSS costruito compare come `light only`, è lo stesso.

"Light" qui non schiarisce niente: i fondi neri del Televideo restano neri. Vuol dire solo "questi colori non si toccano".

## Da tenere presente

- Una pagina HTML nuova vuole lo stesso `meta`.
- Niente `prefers-color-scheme` né colori di sistema (`Canvas`, `ButtonFace`...): i colori si scrivono.

## Cosa la pagina non può impedire

È il modo che Chrome documenta per non farsi scurire
([Auto Dark Theme](https://developer.chrome.com/blog/auto-dark-theme)). Samsung Internet invece può ignorarlo, e da una
pagina non si riesce né a impedirlo né ad accorgersene. Lì si spegne sul telefono: menu di Samsung Internet, Impostazioni,
Modalità scura (le voci cambiano un poco tra le versioni).

Durante la festa meglio non far cambiare browser: quello nuovo non sa chi sei, e serve il link personale dalla regia.

## Cosa è stato provato

- `npm run check` e `npm run build`.
- Le tre pagine costruite hanno il `meta` e caricano il CSS con la dichiarazione.

Non provato: l'aspetto in un browser (su quella macchina non se ne avviava nessuno) e nessun telefono vero.
Dopo la pubblicazione: chiudere e riaprire l'app sui telefoni che la vedevano scura.
