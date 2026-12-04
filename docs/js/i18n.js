const STORAGE_KEY = "vanocni-mhd-lang";

const WEEKDAY_KEYS = {
  pondělí: "monday",
  úterý: "tuesday",
  středa: "wednesday",
  čtvrtek: "thursday",
  pátek: "friday",
  sobota: "saturday",
  neděle: "sunday",
};

const MESSAGES = {
  cs: {
    "meta.index.title": "Vánoční MHD Praha",
    "meta.index.desc":
      "Kde dnes jezdí vánoční tramvaje a autobusy DPP. Filtr podle linky a přehled jízdních řádů.",
    "meta.map.title": "Mapa vánočních vozů · Vánoční MHD",
    "meta.map.desc": "Mapa linek, kde v daný den jezdí vánoční vozy DPP.",
    "meta.nearby.title": "Kolem tebe · Vánoční MHD",
    "meta.nearby.desc":
      "Zadej místo, den a čas — zjisti, jestli poblíž pojede vánoční vůz DPP.",

    "brand.sub": "Praha · flotila DPP",
    "nav.main": "Hlavní",
    "nav.schedules": "Jízdní řády",
    "nav.map": "Mapa",
    "nav.nearby": "Kolem tebe",
    "lang.label": "Jazyk",
    "lang.cs": "Čeština",
    "lang.en": "English",

    "index.heroTitle": "Je na tvé lince<br>vánoční vůz?",
    "index.heroIntro":
      "Nejdřív zvol dopravní prostředek a linku — uvidíš dny, kdy vůz jezdí, a oficiální jízdní řád z DPP.",
    "index.liveBefore": "Pro aktuální polohy vozů otevři",
    "index.pidMaps": "PID mapy",
    "index.liveAfter": "a do filtru zadej hvězdičku (*).",
    "index.filters": "Filtry a výsledky",
    "index.type": "Dopravní prostředek",
    "index.line": "Linka",
    "index.allLines": "Všechny linky",
    "index.all": "Vše",
    "index.none": "Nic",
    "index.clear": "Zrušit filtry",
    "index.day": "Den",
    "index.dayPick": "Výběr dne",
    "index.data": "Data:",
    "index.author": "Autorka:",
    "index.unofficial": "Neoficiální přehled",

    "map.heroTitle": "Kde vozy jezdí",
    "map.heroIntro": "Vyber datum, uvidíš trasy. Klikni na linku pro jízdní řád.",
    "map.calendar": "Kalendář dnů",
    "map.mapLabel": "Mapa linek",
    "map.sources": "Zdroje dat",
    "map.fleet": "DPP flotila",
    "map.routesNote": "Trasy jsou orientační (běžná geometrie linky)",
    "map.author": "Autorka:",
    "map.empty": "Pro tento den nic není.",
    "map.status": "{n} vozů na mapě",
    "map.schedules": "Jízdní řády",
    "map.attribution": "trasy PID GTFS",

    "nearby.heroTitle": "Pojedou kolem tebe?",
    "nearby.heroIntro":
      "Zadej místo, den a čas. Ukážeme vánoční vozy poblíž a nejbližší odjezdy ze zastávky (časy vytěžené z PDF jízdních řádů DPP).",
    "nearby.place": "Kde budeš?",
    "nearby.placePh": "např. Anděl, Václavské náměstí…",
    "nearby.geo": "Použít mou polohu",
    "nearby.day": "Den",
    "nearby.time": "V kolik?",
    "nearby.hour": "Hodina",
    "nearby.minute": "Minuta",
    "nearby.radius": "Jak daleko?",
    "nearby.r400": "do 400 m",
    "nearby.r800": "do 800 m",
    "nearby.r1500": "do 1,5 km",
    "nearby.r3000": "do 3 km",
    "nearby.search": "Hledat vozy",
    "nearby.hint": "Tip: místo můžeš vybrat i kliknutím do mapy.",
    "nearby.mapLabel": "Mapa okolí",
    "nearby.sources": "Zdroje dat",
    "nearby.fleet": "DPP flotila",
    "nearby.pdfNote":
      "Časy z PDF mohou mít drobné nepřesnosti · platí oficiální jízdní řád DPP",
    "nearby.author": "Autorka:",
    "nearby.myPlace": "Tvoje místo",
    "nearby.myLocation": "Moje poloha",
    "nearby.searching": "Hledám…",
    "nearby.locating": "Zjišťuji polohu…",
    "nearby.noGeo": "Prohlížeč nepodporuje geolokaci.",
    "nearby.geoFail":
      "Polohu se nepodařilo získat. Zadej místo ručně nebo klikni do mapy.",
    "nearby.needPlace": "Nejdřív zadej místo.",
    "nearby.placeFail":
      "Místo se nepodařilo najít. Zkus jiný název nebo klikni do mapy.",
    "nearby.searchFail": "Hledání selhalo.",
    "nearby.empty":
      "V okruhu {radius} ten den žádný vánoční vůz nejede. Zkus větší vzdálenost nebo jiný den.",
    "nearby.statusNone": "Nic poblíž · {place} · {when} · {time}",
    "nearby.statusSome": "{n}× vůz poblíž · {place} · {when} · {time}",
    "nearby.fromYou": "{dist} od tebe",
    "nearby.departures": "odjezdy {times}",
    "nearby.aroundTime": "kolem {time} (čas v PDF nejasný)",
    "nearby.routeNear": "trasa poblíž",
    "nearby.attribution": "trasy PID GTFS",

    "type.all": "Vše",
    "type.tram": "Tramvaj",
    "type.bus": "Autobus",
    "type.trolleybus": "Trolejbus",
    "type.lubricator": "Mazací tramvaj",

    "cal.allDays": "Všechny dny",
    "cal.pickDay": "Vyber den",
    "cal.prevMonth": "Předchozí měsíc",
    "cal.nextMonth": "Další měsíc",
    "cal.wd.mon": "Po",
    "cal.wd.tue": "Út",
    "cal.wd.wed": "St",
    "cal.wd.thu": "Čt",
    "cal.wd.fri": "Pá",
    "cal.wd.sat": "So",
    "cal.wd.sun": "Ne",

    "weekday.monday": "Pondělí",
    "weekday.tuesday": "Úterý",
    "weekday.wednesday": "Středa",
    "weekday.thursday": "Čtvrtek",
    "weekday.friday": "Pátek",
    "weekday.saturday": "Sobota",
    "weekday.sunday": "Neděle",
    "weekday.short.monday": "Po",
    "weekday.short.tuesday": "Út",
    "weekday.short.wednesday": "St",
    "weekday.short.thursday": "Čt",
    "weekday.short.friday": "Pá",
    "weekday.short.saturday": "So",
    "weekday.short.sunday": "Ne",

    "meta.days": "Dní: {n}",
    "meta.lines": "Linek: {n}",
    "meta.vehicles": "Vozů: {n}",
    "meta.updated": "Aktualizace: {when}",

    "line.all": "Všechny linky",
    "line.nLines": "{n} linek",
    "line.lubricator": "Mazací (M)",
    "line.lubricatorShort": "Mazací",
    "common.schedule": "Jízdní řád",
    "common.map": "Mapa",
    "common.emptyFilter": "Pro zvolený filtr teď žádný vánoční vůz není.",
    "common.vehicle": "Vánoční vůz",
    "common.vehicleShort": "Vůz",
    "spec.lubricator": "Mazací",
    "spec.heritage": "Historická",

    "err.schedules": "Nepodařilo se načíst jízdní řády.",
    "err.routes": "Nepodařilo se načíst trasy.",
    "err.timetables": "Nepodařilo se načíst časy z jízdních řádů.",
  },
  en: {
    "meta.index.title": "Christmas public transport · Prague",
    "meta.index.desc":
      "Where DPP Christmas trams and buses run today. Filter by line and browse timetables.",
    "meta.map.title": "Christmas vehicles map · Vánoční MHD",
    "meta.map.desc": "Map of lines with DPP Christmas vehicles on a given day.",
    "meta.nearby.title": "Near you · Vánoční MHD",
    "meta.nearby.desc":
      "Enter a place, day and time — see if a DPP Christmas vehicle will pass nearby.",

    "brand.sub": "Prague · DPP fleet",
    "nav.main": "Main",
    "nav.schedules": "Timetables",
    "nav.map": "Map",
    "nav.nearby": "Near you",
    "lang.label": "Language",
    "lang.cs": "Čeština",
    "lang.en": "English",

    "index.heroTitle": "Is there a Christmas vehicle<br>on your line?",
    "index.heroIntro":
      "First pick a vehicle type and line — you’ll see the days it runs and the official DPP timetable.",
    "index.liveBefore": "For live vehicle positions open",
    "index.pidMaps": "PID maps",
    "index.liveAfter": "and put a star (*) in the filter.",
    "index.filters": "Filters and results",
    "index.type": "Vehicle type",
    "index.line": "Line",
    "index.allLines": "All lines",
    "index.all": "All",
    "index.none": "None",
    "index.clear": "Clear filters",
    "index.day": "Day",
    "index.dayPick": "Pick a day",
    "index.data": "Data:",
    "index.author": "Author:",
    "index.unofficial": "Unofficial overview",

    "map.heroTitle": "Where the vehicles run",
    "map.heroIntro": "Pick a date to see routes. Tap a line for the timetable.",
    "map.calendar": "Day calendar",
    "map.mapLabel": "Line map",
    "map.sources": "Data sources",
    "map.fleet": "DPP fleet",
    "map.routesNote": "Routes are approximate (regular line geometry)",
    "map.author": "Author:",
    "map.empty": "Nothing for this day.",
    "map.status": "{n} vehicles on the map",
    "map.schedules": "Timetables",
    "map.attribution": "PID GTFS routes",

    "nearby.heroTitle": "Will they pass near you?",
    "nearby.heroIntro":
      "Enter a place, day and time. We’ll show nearby Christmas vehicles and the next departures (times extracted from DPP PDF timetables).",
    "nearby.place": "Where will you be?",
    "nearby.placePh": "e.g. Anděl, Wenceslas Square…",
    "nearby.geo": "Use my location",
    "nearby.day": "Day",
    "nearby.time": "What time?",
    "nearby.hour": "Hour",
    "nearby.minute": "Minute",
    "nearby.radius": "How far?",
    "nearby.r400": "within 400 m",
    "nearby.r800": "within 800 m",
    "nearby.r1500": "within 1.5 km",
    "nearby.r3000": "within 3 km",
    "nearby.search": "Find vehicles",
    "nearby.hint": "Tip: you can also pick a place by clicking the map.",
    "nearby.mapLabel": "Area map",
    "nearby.sources": "Data sources",
    "nearby.fleet": "DPP fleet",
    "nearby.pdfNote":
      "PDF times may have small inaccuracies · the official DPP timetable applies",
    "nearby.author": "Author:",
    "nearby.myPlace": "Your place",
    "nearby.myLocation": "My location",
    "nearby.searching": "Searching…",
    "nearby.locating": "Getting location…",
    "nearby.noGeo": "This browser doesn’t support geolocation.",
    "nearby.geoFail":
      "Couldn’t get your location. Enter a place or click the map.",
    "nearby.needPlace": "Enter a place first.",
    "nearby.placeFail":
      "Couldn’t find that place. Try another name or click the map.",
    "nearby.searchFail": "Search failed.",
    "nearby.empty":
      "No Christmas vehicle runs within {radius} that day. Try a larger radius or another day.",
    "nearby.statusNone": "Nothing nearby · {place} · {when} · {time}",
    "nearby.statusSome": "{n}× vehicle nearby · {place} · {when} · {time}",
    "nearby.fromYou": "{dist} from you",
    "nearby.departures": "departures {times}",
    "nearby.aroundTime": "around {time} (time unclear in PDF)",
    "nearby.routeNear": "route nearby",
    "nearby.attribution": "PID GTFS routes",

    "type.all": "All",
    "type.tram": "Tram",
    "type.bus": "Bus",
    "type.trolleybus": "Trolleybus",
    "type.lubricator": "Lubricator tram",

    "cal.allDays": "All days",
    "cal.pickDay": "Pick a day",
    "cal.prevMonth": "Previous month",
    "cal.nextMonth": "Next month",
    "cal.wd.mon": "Mo",
    "cal.wd.tue": "Tu",
    "cal.wd.wed": "We",
    "cal.wd.thu": "Th",
    "cal.wd.fri": "Fr",
    "cal.wd.sat": "Sa",
    "cal.wd.sun": "Su",

    "weekday.monday": "Monday",
    "weekday.tuesday": "Tuesday",
    "weekday.wednesday": "Wednesday",
    "weekday.thursday": "Thursday",
    "weekday.friday": "Friday",
    "weekday.saturday": "Saturday",
    "weekday.sunday": "Sunday",
    "weekday.short.monday": "Mo",
    "weekday.short.tuesday": "Tu",
    "weekday.short.wednesday": "We",
    "weekday.short.thursday": "Th",
    "weekday.short.friday": "Fr",
    "weekday.short.saturday": "Sa",
    "weekday.short.sunday": "Su",

    "meta.days": "Days: {n}",
    "meta.lines": "Lines: {n}",
    "meta.vehicles": "Vehicles: {n}",
    "meta.updated": "Updated: {when}",

    "line.all": "All lines",
    "line.nLines": "{n} lines",
    "line.lubricator": "Lubricator (M)",
    "line.lubricatorShort": "Lubricator",
    "common.schedule": "Timetable",
    "common.map": "Map",
    "common.emptyFilter": "No Christmas vehicle matches this filter right now.",
    "common.vehicle": "Christmas vehicle",
    "common.vehicleShort": "Vehicle",
    "spec.lubricator": "Lubricator",
    "spec.heritage": "Heritage",

    "err.schedules": "Couldn’t load timetables.",
    "err.routes": "Couldn’t load routes.",
    "err.timetables": "Couldn’t load departure times.",
  },
};

function readStoredLang() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "cs" || stored === "en") return stored;
  } catch {
    /* ignore */
  }
  return null;
}

let lang = readStoredLang() || "cs";

function fill(template, vars = {}) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] != null ? String(vars[key]) : `{${key}}`,
  );
}

export function getLang() {
  return lang;
}

export function t(key, vars) {
  const table = MESSAGES[lang] || MESSAGES.cs;
  const raw = table[key] ?? MESSAGES.cs[key] ?? key;
  return vars ? fill(raw, vars) : raw;
}

export function localeTag() {
  return lang === "en" ? "en-GB" : "cs-CZ";
}

function weekdayKeyFromCs(name) {
  if (!name) return null;
  const norm = String(name).trim().toLowerCase();
  return WEEKDAY_KEYS[norm] || null;
}

export function localizeWeekday(name, { short = false } = {}) {
  const key = weekdayKeyFromCs(name);
  if (!key) return name || "";
  return t(short ? `weekday.short.${key}` : `weekday.${key}`);
}

export function applyDom() {
  document.documentElement.lang = lang;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (!key) return;
    el.textContent = t(key);
  });

  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.getAttribute("data-i18n-html");
    if (!key) return;
    el.innerHTML = t(key);
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (key) el.setAttribute("placeholder", t(key));
  });

  document.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria-label");
    if (key) el.setAttribute("aria-label", t(key));
  });

  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (key) el.setAttribute("title", t(key));
  });

  document.querySelectorAll("[data-i18n-content]").forEach((el) => {
    const key = el.getAttribute("data-i18n-content");
    if (key) el.setAttribute("content", t(key));
  });

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    const active = btn.dataset.lang === lang;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

export function setLang(next) {
  if (next !== "cs" && next !== "en") return;
  if (next === lang) {
    applyDom();
    return;
  }
  lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
  applyDom();
  window.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
}

export function onLangChange(cb) {
  window.addEventListener("langchange", cb);
}

export function initI18n() {
  applyDom();
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => setLang(btn.dataset.lang));
  });
}
