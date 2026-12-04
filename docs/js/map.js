import { createCalendar } from "./calendar.js";
import {
  groupByVehicleType,
  hrefWithParams,
  lineDisplay,
  lineTitle,
  lineTitleHtml,
  loadRoutes,
  loadSchedules,
  readUrlParams,
  todayIso,
  typeClass,
  typeIcon,
} from "./data.js";
import { initI18n, onLangChange, t } from "./i18n.js";

const state = {
  data: null,
  routes: null,
  selectedDate: null,
  selectedLine: null,
  selectedOrder: null,
  layerByLine: new Map(),
};

const els = {
  calendar: document.querySelector("#calendar"),
  list: document.querySelector("#map-list"),
  status: document.querySelector("#status"),
};

let calendar = null;

const map = L.map("map", { scrollWheelZoom: true }).setView([50.0755, 14.4378], 13);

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

function entriesForDate(date) {
  return state.data.entries.filter((e) => e.date === date);
}

function featureForLine(line) {
  return state.routes.features.find((f) => String(f.properties.line) === String(line));
}

function weekdayFor(iso) {
  return state.data.entries.find((e) => e.date === iso)?.weekday || "";
}

function updateAttribution() {
  const el = document.querySelector(".leaflet-control-attribution");
  if (!el) return;
  el.innerHTML = `&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · ${t("map.attribution")}`;
}

function drawRoutes(entries) {
  routeLayer.clearLayers();
  state.layerByLine.clear();
  const bounds = [];
  const withLine = entries.filter((e) => e.line);
  const uniqueLines = [...new Map(withLine.map((e) => [e.line, e])).values()];

  for (const base of uniqueLines) {
    const entry =
      state.selectedLine === base.line && state.selectedOrder
        ? withLine.find(
            (e) =>
              e.line === base.line &&
              String(e.order || "") === String(state.selectedOrder),
          ) || base
        : base;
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
      `<strong>${lineTitle(entry)}</strong><br><a href="${hrefWithParams("index", { date: entry.date, line: entry.line })}">${t("map.schedules")}</a>`,
    );
    layer.on("click", () => selectLine(entry.line, entry.order || null));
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

  if (bounds.length && !state.selectedLine) {
    map.fitBounds(bounds, { padding: [16, 16], maxZoom: 13 });
  }
}

function isActiveEntry(entry) {
  if (!entry.line || state.selectedLine !== entry.line) return false;
  if (state.selectedOrder == null || state.selectedOrder === "") return true;
  return String(entry.order || "") === String(state.selectedOrder);
}

function renderList(entries) {
  if (!entries.length) {
    els.list.innerHTML = `<div class="empty-sm">${t("map.empty")}</div>`;
    return;
  }

  els.list.innerHTML = groupByVehicleType(entries)
    .map(({ type, items }) => {
      const rows = items
        .map((e) => {
          const active = isActiveEntry(e) ? "active" : "";
          const schedule = e.schedule_pdf
            ? `<a href="${e.schedule_pdf}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${t("common.schedule")}</a>`
            : "";
          return `
            <article class="entry entry-row ${active}" data-line="${e.line || ""}" data-order="${e.order || ""}">
              <div class="entry-lead">
                <div class="line-badge sm ${typeClass(e.vehicle_type)}">${lineDisplay(e)}</div>
              </div>
              <div class="entry-body">
                <h3>${lineTitleHtml(e)}</h3>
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

function focusSelected() {
  const line = state.selectedLine;
  if (!line) return;
  const layer = state.layerByLine.get(line);
  if (layer) {
    map.fitBounds(layer.getBounds(), { padding: [24, 24], maxZoom: 14 });
    layer.openPopup();
  }
  const card =
    els.list.querySelector(
      `[data-line="${CSS.escape(line)}"][data-order="${CSS.escape(state.selectedOrder || "")}"]`,
    ) || els.list.querySelector(`[data-line="${CSS.escape(line)}"]`);
  card?.scrollIntoView({ block: "nearest" });
}

function selectLine(line, order = null, { toggle = true } = {}) {
  if (!line) return;
  const same =
    state.selectedLine === line &&
    String(state.selectedOrder || "") === String(order || "");
  if (toggle && same) {
    state.selectedLine = null;
    state.selectedOrder = null;
  } else {
    state.selectedLine = line;
    state.selectedOrder = order || null;
  }
  refresh();
  if (state.selectedLine) focusSelected();
}

function refresh() {
  const entries = entriesForDate(state.selectedDate);
  els.status.textContent = t("map.status", { n: entries.length });
  calendar?.setMonthFromSelected();
  calendar?.render();
  drawRoutes(entries);
  renderList(entries);
  updateAttribution();
}

function bind() {
  calendar = createCalendar(els.calendar, {
    allowEmpty: false,
    getSelectedDate: () => state.selectedDate,
    setSelectedDate: (iso) => {
      if (!iso) return;
      state.selectedDate = iso;
      state.selectedLine = null;
      state.selectedOrder = null;
      refresh();
    },
    getActiveDates: () => state.data.dates,
    getWeekday: weekdayFor,
  });

  els.list.addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-line]");
    if (!card) return;
    selectLine(card.dataset.line || null, card.dataset.order || null);
  });

  onLangChange(() => refresh());
}

function pickInitial() {
  const params = readUrlParams();
  const date = params.get("date");
  const line = params.get("line");
  const order = params.get("order");
  if (date && state.data.dates.includes(date)) state.selectedDate = date;
  else if (state.data.dates.includes(todayIso())) state.selectedDate = todayIso();
  else state.selectedDate = state.data.dates[0];
  if (line) {
    state.selectedLine = line;
    state.selectedOrder = order;
  }
}

async function init() {
  initI18n();
  try {
    const [data, routes] = await Promise.all([loadSchedules(), loadRoutes()]);
    state.data = data;
    state.routes = routes;
    pickInitial();
    bind();
    refresh();
    setTimeout(() => {
      map.invalidateSize();
      if (state.selectedLine) focusSelected();
    }, 50);
  } catch (err) {
    els.list.innerHTML = `<div class="empty">${err.message}</div>`;
  }
}

init();
