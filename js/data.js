/* Göteborg – Fastighetsspelet : speldata (gator, kort, pjäser) */
'use strict';

const KR = 20; // alla basvärden multipliceras med 20 → kronor

const GROUPS = {
  brown:     { name: 'Brun',     color: '#8a4b2a' },
  lightblue: { name: 'Ljusblå',  color: '#8fd3f4' },
  pink:      { name: 'Rosa',     color: '#d6338f' },
  orange:    { name: 'Orange',   color: '#f08a24' },
  red:       { name: 'Röd',      color: '#d62828' },
  yellow:    { name: 'Gul',      color: '#f2cb05' },
  green:     { name: 'Grön',     color: '#1f9d55' },
  darkblue:  { name: 'Mörkblå',  color: '#1d4ea0' }
};

const RAW_SQUARES = [
  { type: 'go',      name: 'Start' },
  { type: 'street',  name: 'Rymdtorget',        area: 'Bergsjön',        group: 'brown',     price: 60,  rent: [2,10,30,90,160,250],      house: 50 },
  { type: 'chest',   name: 'Allmänning',        label: 'ALLMÄN-\nNING' },
  { type: 'street',  name: 'Hammarkulletorget', area: 'Hammarkullen',    group: 'brown',     price: 60,  rent: [4,20,60,180,320,450],     house: 50,  label: 'HAMMARKULLE-\nTORGET' },
  { type: 'tax',     name: 'Inkomstskatt',      amount: 200,             label: 'INKOMST-\nSKATT' },
  { type: 'station', name: 'Centralstationen',  area: 'Spårvagnshållplats', price: 200, label: 'CENTRAL-\nSTATIONEN' },
  { type: 'street',  name: 'Frölunda torg',     area: 'Västra Frölunda', group: 'lightblue', price: 100, rent: [6,30,90,270,400,550],     house: 50,  label: 'FRÖLUNDA\nTORG' },
  { type: 'chance',  name: 'Chans' },
  { type: 'street',  name: 'Mariaplan',         area: 'Majorna',         group: 'lightblue', price: 100, rent: [6,30,90,270,400,550],     house: 50 },
  { type: 'street',  name: 'Karl Johansgatan',  area: 'Majorna',         group: 'lightblue', price: 120, rent: [8,40,100,300,450,600],    house: 50,  label: 'KARL JOHANS-\nGATAN' },
  { type: 'jail',    name: 'Fängelse' },
  { type: 'street',  name: 'Haga Nygata',       area: 'Haga',            group: 'pink',      price: 140, rent: [10,50,150,450,625,750],   house: 100, label: 'HAGA\nNYGATA' },
  { type: 'utility', name: 'Elverket',          area: 'Verk',            price: 150 },
  { type: 'street',  name: 'Landsvägsgatan',    area: 'Linnéstaden',     group: 'pink',      price: 140, rent: [10,50,150,450,625,750],   house: 100, label: 'LANDSVÄGS-\nGATAN' },
  { type: 'street',  name: 'Linnégatan',        area: 'Linnéstaden',     group: 'pink',      price: 160, rent: [12,60,180,500,700,900],   house: 100 },
  { type: 'station', name: 'Järntorget',        area: 'Spårvagnshållplats', price: 200 },
  { type: 'street',  name: 'Vasagatan',         area: 'Vasastaden',      group: 'orange',    price: 180, rent: [14,70,200,550,750,950],   house: 100 },
  { type: 'chest',   name: 'Allmänning',        label: 'ALLMÄN-\nNING' },
  { type: 'street',  name: 'Aschebergsgatan',   area: 'Vasastaden',      group: 'orange',    price: 180, rent: [14,70,200,550,750,950],   house: 100, label: 'ASCHEBERGS-\nGATAN' },
  { type: 'street',  name: 'Götabergsgatan',    area: 'Lorensberg',      group: 'orange',    price: 200, rent: [16,80,220,600,800,1000],  house: 100, label: 'GÖTABERGS-\nGATAN' },
  { type: 'parking', name: 'Fri parkering' },
  { type: 'street',  name: 'Drottninggatan',    area: 'Inom Vallgraven', group: 'red',       price: 220, rent: [18,90,250,700,875,1050],  house: 150, label: 'DROTTNING-\nGATAN' },
  { type: 'chance',  name: 'Chans' },
  { type: 'street',  name: 'Kungsgatan',        area: 'Inom Vallgraven', group: 'red',       price: 220, rent: [18,90,250,700,875,1050],  house: 150 },
  { type: 'street',  name: 'Fredsgatan',        area: 'Inom Vallgraven', group: 'red',       price: 240, rent: [20,100,300,750,925,1100], house: 150 },
  { type: 'station', name: 'Brunnsparken',      area: 'Spårvagnshållplats', price: 200, label: 'BRUNNS-\nPARKEN' },
  { type: 'street',  name: 'Södra Hamngatan',   area: 'Hamnkanalen',     group: 'yellow',    price: 260, rent: [22,110,330,800,975,1150], house: 150, label: 'SÖDRA\nHAMNGATAN' },
  { type: 'street',  name: 'Östra Hamngatan',   area: 'Hamnkanalen',     group: 'yellow',    price: 260, rent: [22,110,330,800,975,1150], house: 150, label: 'ÖSTRA\nHAMNGATAN' },
  { type: 'utility', name: 'Vattenverket',      area: 'Verk',            price: 150, label: 'VATTEN-\nVERKET' },
  { type: 'street',  name: 'Västra Hamngatan',  area: 'Hamnkanalen',     group: 'yellow',    price: 280, rent: [24,120,360,850,1025,1200],house: 150, label: 'VÄSTRA\nHAMNGATAN' },
  { type: 'gotojail',name: 'Gå i fängelse' },
  { type: 'street',  name: 'Magasinsgatan',     area: 'Inom Vallgraven', group: 'green',     price: 300, rent: [26,130,390,900,1100,1275],house: 200, label: 'MAGASINS-\nGATAN' },
  { type: 'street',  name: 'Kungstorget',       area: 'Inom Vallgraven', group: 'green',     price: 300, rent: [26,130,390,900,1100,1275],house: 200 },
  { type: 'chest',   name: 'Allmänning',        label: 'ALLMÄN-\nNING' },
  { type: 'street',  name: 'Korsgatan',         area: 'Inom Vallgraven', group: 'green',     price: 320, rent: [28,150,450,1000,1200,1400],house: 200 },
  { type: 'station', name: 'Korsvägen',         area: 'Spårvagnshållplats', price: 200 },
  { type: 'chance',  name: 'Chans' },
  { type: 'street',  name: 'Götaplatsen',       area: 'Lorensberg',      group: 'darkblue',  price: 350, rent: [35,175,500,1100,1300,1500],house: 200 },
  { type: 'tax',     name: 'Lyxskatt',          amount: 100 },
  { type: 'street',  name: 'Kungsportsavenyen', area: 'Avenyn',          group: 'darkblue',  price: 400, rent: [50,200,600,1400,1700,2000],house: 200, label: 'KUNGSPORTS-\nAVENYN' }
];

const SQUARES = RAW_SQUARES.map((s, i) => {
  const o = Object.assign({}, s, { idx: i });
  if (o.price) o.price *= KR;
  if (o.rent) o.rent = o.rent.map(r => r * KR);
  if (o.house) o.house *= KR;
  if (o.amount) o.amount *= KR;
  if (!o.label) o.label = o.name.toUpperCase();
  return o;
});

const GROUP_MEMBERS = {};
SQUARES.forEach(s => { if (s.group) (GROUP_MEMBERS[s.group] = GROUP_MEMBERS[s.group] || []).push(s.idx); });
const STATIONS = [5, 15, 25, 35];
const UTILITIES = [12, 28];
const STATION_RENT = [25, 50, 100, 200].map(v => v * KR);
const GO_SALARY = 200 * KR;      // 4 000 kr
const JAIL_FINE = 50 * KR;       // 1 000 kr
const START_CASH = 1500 * KR;    // 30 000 kr

const TOKENS = [
  { id: 'poseidon',   name: 'Poseidon' },
  { id: 'lipstick',   name: 'Läppstiftet' },
  { id: 'karla',      name: 'Karlatornet' },
  { id: 'draken',     name: 'Hotel Draken' },
  { id: 'viking',     name: 'Barken Viking' },
  { id: 'feskekorka', name: 'Feskekôrka' },
  { id: 'wheel',      name: 'Lisebergshjulet' },
  { id: 'masthugg',   name: 'Masthuggskyrkan' }
];

const PLAYER_COLORS = ['#e63946', '#2a9df4', '#f4c430', '#2bb673', '#9b5de5', '#ff8c42'];
const CPU_NAMES = ['Agnes', 'Bertil', 'Cecilia', 'Dagge', 'Elsa', 'Folke'];

// Kortåtgärder: move(to) · money(amt) · jailfree · jail · back(n) · nearest(kind) · repairs(house,hotel) · payEach(amt) · collectEach(amt)
const CHANCE = [
  { text: 'Gå till START. Inkassera 4 000 kr.', a: { t: 'move', to: 0 } },
  { text: 'Ta en promenad på Kungsportsavenyen.', a: { t: 'move', to: 39 } },
  { text: 'Gå till Drottninggatan. Passerar du START inkasserar du 4 000 kr.', a: { t: 'move', to: 21 } },
  { text: 'Fika på Haga Nygata – gå dit. Passerar du START inkasserar du 4 000 kr.', a: { t: 'move', to: 11 } },
  { text: 'Hoppa på spårvagnen till närmaste hållplats. Ägs den betalar du dubbel hyra.', a: { t: 'nearest', kind: 'station' } },
  { text: 'Hoppa på spårvagnen till närmaste hållplats. Ägs den betalar du dubbel hyra.', a: { t: 'nearest', kind: 'station' } },
  { text: 'Gå till närmaste verk. Ägs det slår du tärningarna och betalar 200 kr gånger summan.', a: { t: 'nearest', kind: 'utility' } },
  { text: 'Banken betalar ut aktieutdelning: 1 000 kr.', a: { t: 'money', amt: 1000 } },
  { text: 'Kom ut ur fängelset gratis. Kortet kan sparas tills det behövs.', a: { t: 'jailfree' } },
  { text: 'Du gick fel i Nordstan. Gå tillbaka tre steg.', a: { t: 'back', n: 3 } },
  { text: 'Gå direkt i fängelse. Du passerar inte START.', a: { t: 'jail' } },
  { text: 'Dags att renovera: betala 500 kr per hus och 2 000 kr per hotell.', a: { t: 'repairs', house: 500, hotel: 2000 } },
  { text: 'Fortkörning på Götaleden. Böter: 300 kr.', a: { t: 'money', amt: -300 } },
  { text: 'Åk spårvagn till Centralstationen. Passerar du START inkasserar du 4 000 kr.', a: { t: 'move', to: 5 } },
  { text: 'Du har valts till ordförande i bostadsrättsföreningen. Betala varje spelare 1 000 kr.', a: { t: 'payEach', amt: 1000 } },
  { text: 'Ditt byggnadslån förfaller. Inkassera 3 000 kr.', a: { t: 'money', amt: 3000 } }
];

const CHEST = [
  { text: 'Gå till START. Inkassera 4 000 kr.', a: { t: 'move', to: 0 } },
  { text: 'Bankfel till din fördel. Inkassera 4 000 kr.', a: { t: 'money', amt: 4000 } },
  { text: 'Läkarbesök på Sahlgrenska. Betala 1 000 kr.', a: { t: 'money', amt: -1000 } },
  { text: 'Du säljer dina aktier i varvet. Inkassera 1 000 kr.', a: { t: 'money', amt: 1000 } },
  { text: 'Kom ut ur fängelset gratis. Kortet kan sparas tills det behövs.', a: { t: 'jailfree' } },
  { text: 'Gå direkt i fängelse. Du passerar inte START.', a: { t: 'jail' } },
  { text: 'Semesterkassan betalas ut. Inkassera 2 000 kr.', a: { t: 'money', amt: 2000 } },
  { text: 'Skatteåterbäring från Skatteverket. Inkassera 400 kr.', a: { t: 'money', amt: 400 } },
  { text: 'Det är din födelsedag! Få 200 kr av varje spelare.', a: { t: 'collectEach', amt: 200 } },
  { text: 'Din livförsäkring förfaller. Inkassera 2 000 kr.', a: { t: 'money', amt: 2000 } },
  { text: 'Räkfrossa i Feskekôrka. Betala 2 000 kr.', a: { t: 'money', amt: -2000 } },
  { text: 'Terminsavgift för kursen på Chalmers. Betala 1 000 kr.', a: { t: 'money', amt: -1000 } },
  { text: 'Konsultarvode. Inkassera 500 kr.', a: { t: 'money', amt: 500 } },
  { text: 'Gatuarbeten utanför dina hus: betala 800 kr per hus och 2 300 kr per hotell.', a: { t: 'repairs', house: 800, hotel: 2300 } },
  { text: 'Andra pris i skönhetstävlingen på Liseberg. Inkassera 200 kr.', a: { t: 'money', amt: 200 } },
  { text: 'Du ärver ett sommarhus i skärgården och säljer det. Inkassera 2 000 kr.', a: { t: 'money', amt: 2000 } }
];

function fmtKr(n) { return Math.round(n).toLocaleString('sv-SE') + ' kr'; }
