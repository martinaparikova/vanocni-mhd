import { createCalendar } from "./calendar.js";
import {
  lineDisplay,
  lineTitle,
  lineTitleHtml,
  loadRoutes,
  loadSchedules,
  todayIso,
  typeClass,
} from "./data.js";

const state = {
  data: null,
  routes: null,
  selectedDate: null,
  selectedLine: null,
  layerByLine: new Map(),
};

const els = {
  calendar: document.querySelector("#calendar"),
  list: document.querySelector("#map-list"),
  status: document.querySelector("#status"),
};

let calendar = null;

const map = L.map("map", { scrollWheelZoom: true }).setView([50.0755, 14.4378], 12);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · trasy PID GTFS',
  maxZoom: 19,
}).addTo(map);

const routeLayer = L.layerGroup().addTo(map);

function colorFor(type) {
  if (type === "bus") return "#b42318";
  if (type === "trolleybus") return "#0f5f8a";
  if (type === "lubricator") return "#6b4e16";
  return "#1a5c45";
}

function entriesForDate(date) {
  return state.data.entries.filter((e) => e.date === date);
}

function featureForLine(line) {
  return state.routes.features.find((f) => String(f.properties.line) === String(line));
}

function weekdayFor(iso) {
  return state.data.entries.find((e) => e.date === iso)?.weekday || "";
}

function drawRoutes(entries) {
  routeLayer.clearLayers();
  state.layerByLine.clear();
  const bounds = [];
  const withLine = entries.filter((e) => e.line);
  const uniqueLines = [...new Map(withLine.map((e) => [e.line, e])).values()];

  for (const entry of uniqueLines) {
    const feature = featureForLine(entry.line);
    if (!feature) continue;
    const color = colorFor(entry.vehicle_type);
    const layer = L.geoJSON(feature, {
      style: {
        color,
        weight: state.selectedLine === entry.line ? 7 : 4,
        opacity: state.selectedLine && state.selectedLine !== entry.line ? 0.25 : 0.9,
      },
    });
    layer.bindPopup(
      `<strong>${lineTitle(entry)}</strong><br><a href="./index.html?date=${entry.date}&line=${encodeURIComponent(entry.line)}">Jízdní řády</a>`,
    );
    layer.on("click", () => selectLine(entry.line));
    layer.addTo(routeLayer);
    state.layerByLine.set(entry.line, layer);
    layer.getLayers().forEach((l) => {
      if (l.getLatLngs) {
        const latlngs = l.getLatLngs();
        const flat = Array.isArray(latlngs[0]) ? latlngs.flat() : latlngs;
        bounds.push(...flat);
      }
    });
  }

  if (bounds.length) map.fitBounds(bounds, { padding: [30, 30] });
}

function renderList(entries) {
  if (!entries.length) {
    els.list.innerHTML = `<div class="empty-sm">Pro tento den nic není.</div>`;
    return;
  }

  els.list.innerHTML = entries
    .map((e) => {
      const active = e.line && state.selectedLine === e.line ? "active" : "";
      const schedule = e.schedule_pdf
        ? `<a href="${e.schedule_pdf}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Jízdní řád</a>`
        : "";
      const detail = `<a href="./index.html?date=${e.date}${e.line ? `&line=${encodeURIComponent(e.line)}` : ""}" onclick="event.stopPropagation()">Detail</a>`;
      return `
        <article class="entry entry-row ${active}" data-line="${e.line || ""}">
          <div class="entry-lead">
            <div class="line-badge sm ${typeClass(e.vehicle_type)}">${lineDisplay(e)}</div>
          </div>
          <div class="entry-body">
            <h3>${lineTitleHtml(e)}</h3>
          </div>
          <div class="entry-actions">
            ${schedule}
            ${detail}
          </div>
        </article>
      `;
    })
    .join("");
}

function selectLine(line) {
  if (!line) return;
  state.selectedLine = state.selectedLine === line ? null : line;
  refresh();
  const layer = state.layerByLine.get(line);
  if (layer && state.selectedLine) {
    map.fitBounds(layer.getBounds(), { padding: [40, 40], maxZoom: 14 });
    layer.openPopup();
  }
}

function refresh() {
  const entries = entriesForDate(state.selectedDate);
  els.status.textContent = `${entries.length} vozů na mapě`;
  calendar?.setMonthFromSelected();
  calendar?.render();
  drawRoutes(entries);
  renderList(entries);
}

function bind() {
  calendar = createCalendar(els.calendar, {
    allowEmpty: false,
    getSelectedDate: () => state.selectedDate,
    setSelectedDate: (iso) => {
      if (!iso) return;
      state.selectedDate = iso;
      state.selectedLine = null;
      refresh();
    },
    getActiveDates: () => state.data.dates,
    getWeekday: weekdayFor,
  });

  els.list.addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-line]");
    if (!card) return;
    selectLine(card.dataset.line || null);
  });
}

function pickInitial() {
  const params = new URLSearchParams(location.search);
  const date = params.get("date");
  const line = params.get("line");
  if (date && state.data.dates.includes(date)) state.selectedDate = date;
  else if (state.data.dates.includes(todayIso())) state.selectedDate = todayIso();
  else state.selectedDate = state.data.dates[0];
  if (line) state.selectedLine = line;
}

async function init() {
  try {
    const [data, routes] = await Promise.all([loadSchedules(), loadRoutes()]);
    state.data = data;
    state.routes = routes;
    pickInitial();
    bind();
    refresh();
    setTimeout(() => map.invalidateSize(), 50);
  } catch (err) {
    els.list.innerHTML = `<div class="empty">${err.message}</div>`;
  }
}

init();
