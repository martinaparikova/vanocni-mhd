import { createCalendar } from "./calendar.js";
import {
  formatDateCs,
  groupByVehicleType,
  lineDisplay,
  lineTitle,
  lineTitleHtml,
  loadRoutes,
  loadSchedules,
  loadTimetables,
  readUrlParams,
  todayIso,
  typeClass,
  typeIcon,
} from "./data.js";
import { getLang, initI18n, localizeWeekday, onLangChange, t } from "./i18n.js";

const PRAHA = { lat: 50.0755, lon: 14.4378 };
const EARTH_M = 6371000;
const TIME_WINDOW_MIN = 180; // kolik minut dopředu hledat odjezdy

const state = {
  data: null,
  routes: null,
  timetablesByPdf: new Map(),
  selectedDate: null,
  place: null,
  time: "17:00",
  radiusM: 800,
  results: [],
  selectedLine: null,
};

const els = {
  form: document.querySelector("#nearby-form"),
  placeInput: document.querySelector("#place-input"),
  placeSuggest: document.querySelector("#place-suggest"),
  geoBtn: document.querySelector("#geo-btn"),
  hourInput: document.querySelector("#hour-input"),
  minuteInput: document.querySelector("#minute-input"),
  radiusInput: document.querySelector("#radius-input"),
  calendar: document.querySelector("#calendar"),
  list: document.querySelector("#nearby-list"),
  status: document.querySelector("#status"),
  searchBtn: document.querySelector("#search-btn"),
};

let calendar = null;
let suggestTimer = null;
let userMarker = null;
let radiusCircle = null;

const map = L.map("map", { scrollWheelZoom: true }).setView(
  [PRAHA.lat, PRAHA.lon],
  13,
);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 19,
}).addTo(map);

const routeLayer = L.layerGroup().addTo(map);

function colorFor(type) {
  if (type === "bus") return "#b42318";
  if (type === "trolleybus") return "#0f5f8a";
  if (type === "lubricator") return "#6b4e16";
  return "#1a5c45";
}

function weekdayFor(iso) {
  return state.data.entries.find((e) => e.date === iso)?.weekday || "";
}

function updateAttribution() {
  const el = document.querySelector(".leaflet-control-attribution");
  if (!el) return;
  el.innerHTML = `&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · ${t("nearby.attribution")}`;
}

function toXY(lat, lon, lat0) {
  const cos = Math.cos((lat0 * Math.PI) / 180);
  return [(lon * Math.PI) / 180 * cos * EARTH_M, (lat * Math.PI) / 180 * EARTH_M];
}

function distPointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) return Math.hypot(px - ax, py - ay);
  const tParam = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + tParam * dx), py - (ay + tParam * dy));
}

function minDistToCoords(lat, lon, coords) {
  if (!coords?.length) return Infinity;
  const [px, py] = toXY(lat, lon, lat);
  let best = Infinity;
  for (let i = 1; i < coords.length; i++) {
    const [lonA, latA] = coords[i - 1];
    const [lonB, latB] = coords[i];
    const [ax, ay] = toXY(latA, lonA, lat);
    const [bx, by] = toXY(latB, lonB, lat);
    const d = distPointToSegment(px, py, ax, ay, bx, by);
    if (d < best) best = d;
  }
  return best;
}

function haversineM(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(a));
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function readTimeInputs() {
  const h = Number(els.hourInput?.value);
  const m = Number(els.minuteInput?.value);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "17:00";
  return `${pad2(h)}:${pad2(m)}`;
}

function writeTimeInputs(hhmm) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
  if (!match || !els.hourInput || !els.minuteInput) return;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  let m = Math.min(59, Math.max(0, Number(match[2])));
  m = Math.round(m / 5) * 5;
  if (m === 60) m = 55;
  els.hourInput.value = String(h);
  els.minuteInput.value = String(m);
}

function serviceMinute(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  let mins = h * 60 + m;
  if (h < 4) mins += 24 * 60;
  return mins;
}

function nextDepartures(times, aroundHhmm, limit = 3) {
  if (!times?.length) return [];
  const start = serviceMinute(aroundHhmm);
  const end = start + TIME_WINDOW_MIN;
  const upcoming = times
    .map((tt) => ({ time: tt, at: serviceMinute(tt) }))
    .filter((x) => x.at >= start - 5 && x.at <= end)
    .sort((a, b) => a.at - b.at);
  if (upcoming.length) return upcoming.slice(0, limit).map((x) => x.time);
  const later = times
    .map((tt) => ({ time: tt, at: serviceMinute(tt) }))
    .filter((x) => x.at >= start)
    .sort((a, b) => a.at - b.at);
  return later.slice(0, Math.min(2, limit)).map((x) => x.time);
}

function closestStopPass(entry, lat, lon) {
  const tt = entry.schedule_pdf
    ? state.timetablesByPdf.get(entry.schedule_pdf)
    : null;
  if (!tt?.stops?.length) return null;
  let best = null;
  for (const stop of tt.stops) {
    if (stop.lat == null || stop.lon == null) continue;
    const dist = haversineM(lat, lon, stop.lat, stop.lon);
    if (dist > state.radiusM) continue;
    if (!best || dist < best.dist) best = { stop, dist };
  }
  return best;
}

function featureCoords(feature) {
  const g = feature?.geometry;
  if (!g) return [];
  if (g.type === "LineString") return g.coordinates;
  if (g.type === "MultiLineString") return g.coordinates.flat();
  return [];
}

function featureForLine(line) {
  return state.routes.features.find((f) => String(f.properties.line) === String(line));
}

function formatDistance(m) {
  if (m < 1000) return `${Math.round(m)} m`;
  const km = (m / 1000).toFixed(1);
  return getLang() === "en" ? `${km} km` : `${km.replace(".", ",")} km`;
}

function setPlace({ lat, lon, label }) {
  state.place = { lat, lon, label };
  els.placeInput.value = label;
  hideSuggest();
  updateUserPin();
}

function updateUserPin() {
  if (!state.place) return;
  const { lat, lon } = state.place;
  if (userMarker) {
    userMarker.setLatLng([lat, lon]);
    userMarker.setTooltipContent?.(t("nearby.myPlace"));
  } else {
    userMarker = L.marker([lat, lon], { title: t("nearby.myPlace") }).addTo(map);
  }
  if (radiusCircle) radiusCircle.setLatLng([lat, lon]).setRadius(state.radiusM);
  else {
    radiusCircle = L.circle([lat, lon], {
      radius: state.radiusM,
      color: "#b42318",
      weight: 1.5,
      fillColor: "#b42318",
      fillOpacity: 0.08,
    }).addTo(map);
  }
}

function hideSuggest() {
  els.placeSuggest.hidden = true;
  els.placeSuggest.innerHTML = "";
}

function renderSuggest(items) {
  if (!items.length) {
    hideSuggest();
    return;
  }
  els.placeSuggest.hidden = false;
  els.placeSuggest.innerHTML = items
    .map(
      (item, i) => `
      <button type="button" class="suggest-item" data-i="${i}">
        <span class="suggest-main">${item.label}</span>
        ${item.city ? `<span class="suggest-sub">${item.city}</span>` : ""}
      </button>`,
    )
    .join("");
  els.placeSuggest.querySelectorAll("[data-i]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = items[Number(btn.dataset.i)];
      setPlace(item);
      runSearch();
    });
  });
}

function mapPhotonHits(features, fallbackLabel) {
  return (features || [])
    .map((f) => {
      const [lon, lat] = f.geometry.coordinates;
      const p = f.properties || {};
      let city = p.city || p.county || "";
      if (/^prague$/i.test(city)) city = "Praha";
      const parts = [p.name, p.street, p.locality, p.district, city].filter(Boolean);
      const label = [...new Set(parts)].join(", ") || p.name || fallbackLabel;
      return {
        lat,
        lon,
        label,
        city,
      };
    })
    .filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon));
}

async function geocodeNominatim(query) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "json");
  url.searchParams.set("q", `${query}, Praha`);
  url.searchParams.set("limit", "6");
  url.searchParams.set("countrycodes", "cz");
  url.searchParams.set("viewbox", "14.2,50.18,14.7,49.94");
  url.searchParams.set("bounded", "1");
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data || [])
    .map((item) => ({
      lat: Number(item.lat),
      lon: Number(item.lon),
      label: item.display_name?.split(",").slice(0, 3).join(",").trim() || query,
      city: "Praha",
    }))
    .filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon));
}

async function geocode(query) {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("lat", String(PRAHA.lat));
  url.searchParams.set("lon", String(PRAHA.lon));
  url.searchParams.set("limit", "6");
  try {
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const hits = mapPhotonHits(data.features, q);
      if (hits.length) return hits;
    }
  } catch {
    /* fallback below */
  }
  return geocodeNominatim(q);
}

async function resolvePlaceFromInput() {
  const q = els.placeInput.value.trim();
  if (!q) throw new Error(t("nearby.needPlace"));
  if (
    state.place &&
    state.place.label === q
  ) {
    return state.place;
  }
  const hits = await geocode(q);
  if (!hits.length) throw new Error(t("nearby.placeFail"));
  setPlace(hits[0]);
  return state.place;
}

function findNearby() {
  if (!state.place || !state.selectedDate) return [];
  const { lat, lon } = state.place;
  const dayEntries = state.data.entries.filter((e) => e.date === state.selectedDate);
  const out = [];

  for (const entry of dayEntries) {
    const pass = closestStopPass(entry, lat, lon);
    let dist = pass?.dist;
    let stop = pass?.stop || null;
    let feature = entry.line ? featureForLine(entry.line) : null;

    if (dist == null && feature) {
      dist = minDistToCoords(lat, lon, featureCoords(feature));
      if (dist > state.radiusM) continue;
    } else if (dist == null) {
      continue;
    }

    const departures = stop
      ? nextDepartures(stop.times, state.time)
      : [];

    out.push({
      entry,
      dist,
      feature,
      stop,
      departures,
    });
  }

  out.sort((a, b) => {
    const aNext = a.departures[0] ? serviceMinute(a.departures[0]) : 1e9;
    const bNext = b.departures[0] ? serviceMinute(b.departures[0]) : 1e9;
    if (a.departures.length && b.departures.length && aNext !== bNext) {
      return aNext - bNext;
    }
    if (a.departures.length !== b.departures.length) {
      return b.departures.length - a.departures.length;
    }
    return (
      a.dist - b.dist ||
      String(a.entry.line || "").localeCompare(String(b.entry.line || ""), "cs", {
        numeric: true,
      })
    );
  });
  return out;
}

function drawResults(results) {
  routeLayer.clearLayers();
  const bounds = [];

  if (state.place) {
    bounds.push([state.place.lat, state.place.lon]);
  }

  const drawn = new Set();
  for (const { entry, feature, dist } of results) {
    if (!feature || drawn.has(entry.line)) continue;
    drawn.add(entry.line);
    const active = !state.selectedLine || state.selectedLine === entry.line;
    const layer = L.geoJSON(feature, {
      style: {
        color: colorFor(entry.vehicle_type),
        weight: state.selectedLine === entry.line ? 7 : 4,
        opacity: state.selectedLine && state.selectedLine !== entry.line ? 0.22 : 0.9,
      },
    });
    const stopBits = results.find((r) => r.entry === entry);
    const stopLine = stopBits?.stop
      ? `<br>${stopBits.stop.name}${stopBits.departures?.length ? ` · ${stopBits.departures.join(", ")}` : ""}`
      : "";
    layer.bindPopup(
      `<strong>${lineTitle(entry)}</strong><br>${t("nearby.fromYou", { dist: formatDistance(dist) })}${stopLine}<br><a href="${entry.schedule_pdf || "#"}" target="_blank" rel="noopener">${t("common.schedule")}</a>`,
    );
    layer.on("click", () => {
      state.selectedLine = entry.line;
      renderList(results);
      drawResults(results);
    });
    layer.addTo(routeLayer);
    if (active) {
      layer.getLayers().forEach((l) => {
        if (l.getLatLngs) {
          const latlngs = l.getLatLngs();
          const flat = Array.isArray(latlngs[0]) ? latlngs.flat() : latlngs;
          bounds.push(...flat);
        }
      });
    }
  }

  if (bounds.length) {
    map.fitBounds(bounds, { padding: [20, 20], maxZoom: 14 });
  }
}

function renderList(results) {
  if (!results.length) {
    els.list.innerHTML = `<div class="empty-sm">${t("nearby.empty", { radius: formatDistance(state.radiusM) })}</div>`;
    return;
  }

  let anim = 0;
  els.list.innerHTML = groupByVehicleType(results, (r) => r.entry)
    .map(({ type, items }) => {
      const rows = items
        .map(({ entry, dist, stop, departures }) => {
          const active =
            entry.line && state.selectedLine === entry.line ? "active" : "";
          const schedule = entry.schedule_pdf
            ? `<a href="${entry.schedule_pdf}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${t("common.schedule")}</a>`
            : "";
          const when = departures?.length
            ? t("nearby.departures", { times: departures.join(", ") })
            : t("nearby.aroundTime", { time: state.time });
          const where = stop ? stop.name : t("nearby.routeNear");
          const i = anim++;
          return `
            <article class="entry entry-row ${active}" data-line="${entry.line || ""}" style="animation-delay:${Math.min(i, 10) * 25}ms">
              <div class="entry-lead">
                <div class="line-badge sm ${typeClass(entry.vehicle_type)}">${lineDisplay(entry)}</div>
              </div>
              <div class="entry-body nearby-body">
                <h3>${lineTitleHtml(entry)}</h3>
                <p class="dist-line">${formatDistance(dist)} · ${where}</p>
                <p class="dist-line times-line">${when}</p>
              </div>
              ${schedule ? `<div class="entry-actions">${schedule}</div>` : ""}
            </article>
          `;
        })
        .join("");
      return `
        <section class="type-group" aria-label="${type.label}">
          <header class="type-group-head">
            ${typeIcon(type.id, `type-icon entry-type ${typeClass(type.id)}`)}
            <h3>${type.label}</h3>
          </header>
          <div class="results-stack">${rows}</div>
        </section>
      `;
    })
    .join("");
}

async function runSearch() {
  try {
    els.searchBtn.disabled = true;
    els.status.textContent = t("nearby.searching");
    state.time = readTimeInputs();
    state.radiusM = Number(els.radiusInput.value) || 800;
    await resolvePlaceFromInput();
    updateUserPin();
    state.selectedLine = null;
    state.results = findNearby();
    const wd = localizeWeekday(weekdayFor(state.selectedDate));
    const placeLabel = state.place.label;
    const when = `${wd} ${formatDateCs(state.selectedDate)}`;
    if (!state.results.length) {
      els.status.textContent = t("nearby.statusNone", {
        place: placeLabel,
        when,
        time: state.time,
      });
    } else {
      els.status.textContent = t("nearby.statusSome", {
        n: state.results.length,
        place: placeLabel,
        when,
        time: state.time,
      });
    }
    renderList(state.results);
    drawResults(state.results);
  } catch (err) {
    const msg = err.message || t("nearby.searchFail");
    els.status.textContent = msg;
    els.list.innerHTML = `<div class="empty-sm">${msg}</div>`;
  } finally {
    els.searchBtn.disabled = false;
  }
}

function bind() {
  calendar = createCalendar(els.calendar, {
    allowEmpty: false,
    getSelectedDate: () => state.selectedDate,
    setSelectedDate: (iso) => {
      if (!iso) return;
      state.selectedDate = iso;
      if (state.place) runSearch();
      else calendar?.render();
    },
    getActiveDates: () => state.data.dates,
    getWeekday: weekdayFor,
  });

  els.form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    runSearch();
  });

  els.placeInput.addEventListener("input", () => {
    const q = els.placeInput.value.trim();
    clearTimeout(suggestTimer);
    if (q.length < 2) {
      hideSuggest();
      return;
    }
    suggestTimer = setTimeout(async () => {
      try {
        const hits = await geocode(q);
        renderSuggest(hits);
      } catch {
        hideSuggest();
      }
    }, 280);
  });

  els.placeInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") hideSuggest();
  });

  document.addEventListener("click", (ev) => {
    if (!els.placeSuggest.contains(ev.target) && ev.target !== els.placeInput) {
      hideSuggest();
    }
  });

  els.geoBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      els.status.textContent = t("nearby.noGeo");
      return;
    }
    els.status.textContent = t("nearby.locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPlace({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: t("nearby.myLocation"),
        });
        runSearch();
      },
      () => {
        els.status.textContent = t("nearby.geoFail");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });

  els.radiusInput.addEventListener("change", () => {
    state.radiusM = Number(els.radiusInput.value) || 800;
    if (radiusCircle) radiusCircle.setRadius(state.radiusM);
    if (state.place) runSearch();
  });

  const onTimeChange = () => {
    state.time = readTimeInputs();
    if (state.place) runSearch();
  };
  els.hourInput?.addEventListener("change", onTimeChange);
  els.minuteInput?.addEventListener("change", onTimeChange);

  els.list.addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-line]");
    if (!card?.dataset.line) return;
    state.selectedLine = state.selectedLine === card.dataset.line ? null : card.dataset.line;
    renderList(state.results);
    drawResults(state.results);
  });

  map.on("click", (ev) => {
    const { lat, lng } = ev.latlng;
    setPlace({
      lat,
      lon: lng,
      label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    });
    runSearch();
  });

  onLangChange(() => {
    updateAttribution();
    calendar?.render();
    if (state.place) {
      if (state.place.label === "Moje poloha" || state.place.label === "My location") {
        state.place.label = t("nearby.myLocation");
        els.placeInput.value = state.place.label;
      }
      if (userMarker) userMarker.options.title = t("nearby.myPlace");
      runSearch();
    } else {
      renderList(state.results);
      drawResults(state.results);
    }
  });
}

function pickInitial() {
  const params = readUrlParams();
  const date = params.get("date");
  const time = params.get("time");
  const place = params.get("place");
  const radius = params.get("radius");
  if (date && state.data.dates.includes(date)) state.selectedDate = date;
  else if (state.data.dates.includes(todayIso())) state.selectedDate = todayIso();
  else state.selectedDate = state.data.dates[0];
  if (time) {
    state.time = time;
    writeTimeInputs(time);
  }
  if (radius && [...els.radiusInput.options].some((o) => o.value === radius)) {
    els.radiusInput.value = radius;
    state.radiusM = Number(radius);
  }
  if (place) els.placeInput.value = place;
}

async function init() {
  initI18n();
  try {
    const [data, routes, timetables] = await Promise.all([
      loadSchedules(),
      loadRoutes(),
      loadTimetables().catch(() => null),
    ]);
    state.data = data;
    state.routes = routes;
    state.timetablesByPdf = new Map(
      (timetables?.timetables || []).map((tt) => [tt.schedule_pdf, tt]),
    );
    pickInitial();
    bind();
    calendar?.setMonthFromSelected();
    calendar?.render();
    updateAttribution();
    els.status.textContent = "";
    els.list.innerHTML = "";
    setTimeout(() => map.invalidateSize(), 50);
    if (els.placeInput.value.trim()) runSearch();
  } catch (err) {
    els.list.innerHTML = `<div class="empty">${err.message}</div>`;
  }
}

init();
