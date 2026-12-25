<p align="center">
  <img src="docs/banner.png" alt="Göteborg – Fastighetsspelet" width="100%">
</p>

<p align="center">
  <a href="https://github.com/christerjohansson/goteborg-fastighetsspelet/actions/workflows/ci.yml"><img src="https://github.com/christerjohansson/goteborg-fastighetsspelet/actions/workflows/ci.yml/badge.svg?branch=main" alt="Bygg och test"></a>
  <a href="https://github.com/christerjohansson/goteborg-fastighetsspelet/tags"><img src="https://img.shields.io/github/v/tag/christerjohansson/goteborg-fastighetsspelet?label=version&color=d8b05a" alt="Version"></a>
  <img src="https://img.shields.io/badge/three.js-r149-049ef4?logo=threedotjs&logoColor=white" alt="Three.js r149">
  <img src="https://img.shields.io/badge/spela%20i-webbl%C3%A4saren-2bb673" alt="Spela i webbläsaren">
  <img src="https://img.shields.io/badge/spelare-2%E2%80%936-9b5de5" alt="2–6 spelare">
  <img src="https://img.shields.io/badge/spr%C3%A5k-svenska-1f5fae" alt="Språk: svenska">
  <img src="https://img.shields.io/badge/installation-ingen-lightgrey" alt="Ingen installation">
</p>

<p align="center">
  <b>🇸🇪 <a href="#svenska">Svenska</a></b> &nbsp;·&nbsp; <b>🇬🇧 <a href="#english">English</a></b>
</p>

<p align="center">
  <img src="docs/screenshots/cafe.jpg" alt="Spelet på ett ekbord i ett café med fönster mot gatan" width="49%">
  <img src="docs/screenshots/spelplan.jpg" alt="Spelbrädet med Göteborgs gator under ett pågående parti" width="49%">
</p>

---

<a id="svenska"></a>

## 🇸🇪 Svenska

### Om spelet

**Göteborg – Fastighetsspelet** är ett fastighetsspel i 3D som spelas direkt i webbläsaren. Köp Avenyn, bygg hus på Haga Nygata och åk spårvagn till rikedom. Brädet står på ett ekbord i hörnet av ett café, och utanför de stora fönstren går folk förbi och blåvita spårvagnar passerar.

Allt är på svenska. Brädet har Göteborgs gator, Chans- och Allmänningskorten har lokala inslag, och pjäserna är stadens landmärken.

### Skärmdumpar

| Startskärm | Närbild på brädet |
|:---:|:---:|
| <img src="docs/screenshots/startskarm.jpg" alt="Startskärmen med val av spelare och pjäser"> | <img src="docs/screenshots/narbild.jpg" alt="Närbild med hus, hotell och spårvagnar runt brädet"> |
| **Chanskort** | **Caféet** |
| <img src="docs/screenshots/chanskort.jpg" alt="Ett Chanskort vänds upp"> | <img src="docs/screenshots/cafe.jpg" alt="Ekbordet i fönsterhörnet"> |

### Kom igång

1. Ladda ner eller klona repot.
2. Dubbelklicka på `index.html`. Ingen installation och ingen server behövs.
3. Välj spelare (människor och/eller datorspelare) och tryck **Starta spelet**.

Spelet fungerar i Chrome, Edge och Firefox. Typsnitten hämtas från Google Fonts när du är uppkopplad. Utan internet används reservtypsnitt.

### Funktioner

- **2–6 spelare** på samma dator, i valfri blandning av människor och datorspelare
- **Göteborgsgator:** från Rymdtorget och Haga Nygata till Götaplatsen och Kungsportsavenyn. Hållplatserna är Centralstationen, Järntorget, Brunnsparken och Korsvägen.
- **Pjäser som landmärken:** Poseidon, Läppstiftet, Karlatornet, Hotel Draken, Barken Viking, Feskekôrka, Lisebergshjulet och Masthuggskyrkan
- **Alla klassiska regler:** köp, auktion, hyra, hus och hotell, pantsättning, byteshandel, fängelse samt Chans och Allmänning
- **Datorspelare** som köper, bygger, bjuder på auktioner och föreslår affärer
- **Fysiktärningar** som kastas in mot mitten av brädet, studsar och rullar
- **Café-miljö** med ekbord, tre stolar, fönsterhörn och en levande gata utanför
- **Spårvagnar** runt brädet och på gatan, med en spårvagnsklocka som plingar ibland
- **Automatisk sparning** i webbläsaren i början av varje tur

### Kontroller

| Åtgärd | Så gör du |
|---|---|
| Rotera kameran | Dra med musen |
| Panorera | Högerklicka och dra, eller håll Shift och dra |
| Zooma | Scrollhjulet |
| Slå tärningarna eller bekräfta | Mellanslag eller Enter |
| Visa lagfart för en ruta | Klicka på rutan |

### Utveckling och test

```bash
npm install      # installerar testverktyget (puppeteer-core)
npm test         # syntaxkontroll + röktest i headless Chrome
```

Röktestet startar ett parti med fyra datorspelare och kontrollerar att det rullar på utan fel. Samma test körs i GitHub Actions vid varje push till `main` och `development`.

**Grenar:** `main` innehåller släppta versioner (taggade, t.ex. `v1.0.1`). Utveckling sker i `development` och i feature-grenar. Se [CHANGELOG.md](CHANGELOG.md) för versionshistorik.

### Projektstruktur

```
index.html            Gränssnitt och stil
js/data.js            Gator, kort, pjäser och priser
js/game.js            Regler, turordning, datorspelare, handel och auktioner
js/scene.js           3D-bräde, pjäser, tärningsfysik, effekter och kamera
js/cafe.js            Café-miljön och gatan utanför
js/ui.js              Spelarpaneler, dialoger och logg
js/audio.js           Ljudeffekter
js/three.min.js       Three.js r149
assets/sounds/        Ljudfiler
tests/                Kontroll- och röktest
```

### Om projektet

Ett fristående hobbyprojekt inspirerat av klassiska fastighetsspel. Det är inte knutet till Hasbro eller till varumärket Monopoly.

---

<a id="english"></a>

## 🇬🇧 English

### About the game

**Göteborg – Fastighetsspelet** ("The Gothenburg Property Game") is a 3D property-trading board game that runs straight in your browser. Buy Avenyn, build houses on Haga Nygata and ride the tram to riches. The board sits on an oak table in the corner of a café, with people walking by and classic blue-and-white trams passing outside the big windows.

The game is in Swedish. The board uses Gothenburg's streets, the Chance and Community cards have local flavour, and the playing pieces are the city's landmarks.

### Screenshots

| Start screen | Close-up of the board |
|:---:|:---:|
| <img src="docs/screenshots/startskarm.jpg" alt="Start screen with player and piece selection"> | <img src="docs/screenshots/narbild.jpg" alt="Close-up with houses, hotels and trams around the board"> |
| **Chance card** | **The café** |
| <img src="docs/screenshots/chanskort.jpg" alt="A Chance card being drawn"> | <img src="docs/screenshots/cafe.jpg" alt="The oak table in the window corner"> |

### Getting started

1. Download or clone the repository.
2. Double-click `index.html`. No installation or server is needed.
3. Choose your players (humans and/or computer players) and press **Starta spelet** (Start game).

Works in Chrome, Edge and Firefox. Fonts load from Google Fonts when you are online. Offline, fallback fonts are used.

### Features

- **2–6 players** on one computer, any mix of humans and computer players
- **Gothenburg streets**, from Rymdtorget and Haga Nygata to Götaplatsen and Kungsportsavenyn, with tram stops instead of railway stations
- **Landmark pieces:** Poseidon, Läppstiftet, Karlatornet, Hotel Draken, Barken Viking, Feskekôrka, Lisebergshjulet and Masthuggskyrkan
- **All the classic rules:** buying, auctions, rent, houses and hotels, mortgages, trading, jail, Chance and Community cards
- **Computer players** that buy, build, bid in auctions and propose trades
- **Physics-based dice** thrown into the middle of the board, bouncing and rolling
- **Café setting** with an oak table, three chairs, a window corner and a living street outside
- **Trams** around the board and on the street, with a tram bell that rings now and then
- **Autosave** in the browser at the start of every turn

### Controls

| Action | How |
|---|---|
| Rotate camera | Drag with the mouse |
| Pan | Right-click and drag, or hold Shift and drag |
| Zoom | Mouse wheel |
| Roll dice / confirm | Space or Enter |
| Show a square's title deed | Click the square |

### Development and testing

```bash
npm install      # installs the test tool (puppeteer-core)
npm test         # syntax check + smoke test in headless Chrome
```

The smoke test starts a game with four computer players and checks that it runs without errors. The same test runs in GitHub Actions on every push to `main` and `development`.

**Branches:** `main` holds released versions (tagged, e.g. `v1.0.1`). Development happens in `development` and in feature branches. See [CHANGELOG.md](CHANGELOG.md) for the version history.

### About the project

An independent hobby project inspired by classic property-trading games. It is not affiliated with Hasbro or the Monopoly brand.
