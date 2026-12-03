import { createCalendar } from "./calendar.js";
import {
  VEHICLE_TYPES,
  formatDateCs,
  groupByVehicleType,
  hrefWithParams,
  lineDisplay,
  lineTitleHtml,
  loadSchedules,
  readUrlParams,
  todayIso,
  typeClass,
  typeIcon,
} from "./data.js";

const state = {
  data: null,
  vehicleType: null,
  selectedLines: new Set(),
  selectedDate: null,
  availableLines: [],
};

const els = {
  typeFilter: document.querySelector("#type-filter"),
  lineToggle: document.querySelector("#line-toggle"),
  lineToggleText: document.querySelector("#line-toggle-text"),
  linePanel: document.querySelector("#line-panel"),
  lineOptions: document.querySelector("#line-options"),
  lineAll: document.querySelector("#line-all"),
  lineNone: document.querySelector("#line-none"),
  lineMulti: document.querySelector("#line-multi"),
  calendar: document.querySelector("#calendar"),
  results: document.querySelector("#results"),
  clearBtn: document.querySelector("#clear-filters"),
  meta: document.querySelector("#meta"),
  status: document.querySelector("#status"),
};

let calendar = null;

function matchesFilters(entry) {
  if (state.vehicleType && entry.vehicle_type !== state.vehicleType) return false;
  if (state.selectedLines.size) {
    const line = entry.line ? String(entry.line) : "M";
    if (!state.selectedLines.has(line)) return false;
  }
  return true;
}

function filteredEntries() {
  return state.data.entries.filter(matchesFilters);
}

function matchingDates() {
  return [...new Set(filteredEntries().map((e) => e.date))].sort();
}

function linesForType() {
  const set = new Set();
  for (const e of state.data.entries) {
    if (state.vehicleType && e.vehicle_type !== state.vehicleType) continue;
    set.add(e.line ? String(e.line) : "M");
  }
  return [...set].sort((a, b) => {
    if (a === "M") return 1;
    if (b === "M") return -1;
    return a.localeCompare(b, "cs", { numeric: true });
  });
}

function weekdayFor(iso) {
  return state.data.entries.find((e) => e.date === iso)?.weekday || "";
}

function renderMeta() {
  const scraped = state.data.scraped_at
    ? new Date(state.data.scraped_at).toLocaleString("cs-CZ")
    : "—";
  els.meta.innerHTML = `
    <span class="pill">Dní: ${state.data.counts.days}</span>
    <span class="pill">Linek: ${state.data.counts.lines}</span>
    <span class="pill red">Vozů: ${state.data.counts.vehicles}</span>
    <span>Aktualizace: ${scraped}</span>
  `;
}

function renderTypeFilter() {
  els.typeFilter.innerHTML = `
    <button type="button" class="seg ${!state.vehicleType ? "active" : ""}" data-type="">Vše</button>
    ${VEHICLE_TYPES.map(
      (t) =>
        `<button type="button" class="seg ${state.vehicleType === t.id ? "active" : ""}" data-type="${t.id}">${typeIcon(t.id, "type-icon seg-icon")} <span>${t.label}</span></button>`,
    ).join("")}
  `;
}

function renderLineOptions() {
  state.availableLines = linesForType();
  for (const line of [...state.selectedLines]) {
    if (!state.availableLines.includes(line)) state.selectedLines.delete(line);
  }

  els.lineOptions.innerHTML = state.availableLines
    .map((line) => {
      const checked = state.selectedLines.has(line) ? "checked" : "";
      const label = line === "M" ? "Mazací (M)" : line;
      return `
        <label class="multi-option">
          <input type="checkbox" value="${line}" ${checked} />
          <span>${label}</span>
        </label>
      `;
    })
    .join("");

  updateLineToggleText();
}

function updateLineToggleText() {
  const n = state.selectedLines.size;
  if (!n) {
    els.lineToggleText.textContent = "Všechny linky";
    return;
  }
  const values = [...state.selectedLines];
  if (n <= 3) {
    els.lineToggleText.textContent = values
      .map((v) => (v === "M" ? "Mazací" : v))
      .join(", ");
    return;
  }
  els.lineToggleText.textContent = `${n} linek`;
}

function setLinePanel(open) {
  els.linePanel.hidden = !open;
  els.lineToggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function renderEntry(e, i) {
  const line = lineDisplay(e);
  const schedule = e.schedule_pdf
    ? `<a href="${e.schedule_pdf}" target="_blank" rel="noopener">Jízdní řád</a>`
    : "";
  const mapLink = e.line
    ? `<a href="${hrefWithParams("map", { date: e.date, line: e.line, order: e.order })}">Mapa</a>`
    : "";
  return `
    <article class="entry entry-compact" style="animation-delay:${Math.min(i, 10) * 25}ms">
      <div class="entry-lead">
        <div class="line-badge sm ${typeClass(e.vehicle_type)}" aria-hidden="true">${line}</div>
      </div>
      <div class="entry-body">
        <h3>${lineTitleHtml(e)}</h3>
      </div>
      <div class="entry-actions">
        ${schedule}
        ${mapLink}
      </div>
    </article>
  `;
}

function renderResults() {
  let rows = filteredEntries();
  if (state.selectedDate) {
    rows = rows.filter((e) => e.date === state.selectedDate);
  }

  if (!rows.length) {
    els.results.innerHTML = `<div class="empty">Pro zvolený filtr teď žádný vánoční vůz není.</div>`;
    els.status.textContent = "0 výsledků";
    return;
  }

  const byDate = new Map();
  for (const e of rows) {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }

  const chunks = [];
  let anim = 0;
  for (const [date, items] of byDate) {
    const weekday = items[0]?.weekday || "";
    const head =
      state.selectedDate
        ? ""
        : `<header class="day-group-head">
            <h2>${weekday} ${formatDateCs(date)}</h2>
            <span class="pill">${items.length}</span>
          </header>`;
    const typeBlocks = groupByVehicleType(items)
      .map(({ type, items: typeItems }) => {
        const rowsHtml = typeItems
          .map((e) => renderEntry(e, anim++))
          .join("");
        return `
          <section class="type-group" aria-label="${type.label}">
            <header class="type-group-head">
              ${typeIcon(type.id, `type-icon entry-type ${typeClass(type.id)}`)}
              <h3>${type.label}</h3>
              <span class="pill">${typeItems.length}</span>
            </header>
            <div class="results-stack">${rowsHtml}</div>
          </section>
        `;
      })
      .join("");
    chunks.push(`
      <section class="day-group" id="day-${date}">
        ${head}
        ${typeBlocks}
      </section>
    `);
  }

  els.results.innerHTML = chunks.join("");

  const typeLabel = state.vehicleType
    ? VEHICLE_TYPES.find((t) => t.id === state.vehicleType)?.label
    : null;
  const bits = [`${rows.length}× vůz`];
  if (typeLabel) bits.push(typeLabel);
  if (state.selectedLines.size) bits.push(`${state.selectedLines.size} linek`);
  bits.push(
    state.selectedDate
      ? `${weekdayFor(state.selectedDate)} ${formatDateCs(state.selectedDate)}`.trim()
      : "všechny dny",
  );
  els.status.textContent = bits.join(" · ");
}

function syncDateWithFilters() {
  const dates = matchingDates();
  if (state.selectedDate && !dates.includes(state.selectedDate)) {
    state.selectedDate = dates.includes(todayIso()) ? todayIso() : dates[0] || null;
  }
}

function refresh() {
  renderTypeFilter();
  renderLineOptions();
  syncDateWithFilters();
  calendar?.setMonthFromSelected();
  calendar?.render();
  renderResults();
}

function bind() {
  calendar = createCalendar(els.calendar, {
    allowEmpty: true,
    emptyLabel: "Všechny dny",
    getSelectedDate: () => state.selectedDate,
    setSelectedDate: (iso) => {
      state.selectedDate = iso;
      renderResults();
    },
    getActiveDates: () => matchingDates(),
    getWeekday: weekdayFor,
  });

  els.typeFilter.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-type]");
    if (!btn) return;
    state.vehicleType = btn.dataset.type || null;
    state.selectedLines.clear();
    refresh();
  });

  els.lineToggle.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setLinePanel(els.linePanel.hidden);
  });

  els.lineOptions.addEventListener("change", (ev) => {
    const input = ev.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (input.checked) state.selectedLines.add(input.value);
    else state.selectedLines.delete(input.value);
    syncDateWithFilters();
    updateLineToggleText();
    calendar?.render();
    renderResults();
  });

  els.lineAll.addEventListener("click", () => {
    state.selectedLines = new Set(state.availableLines);
    refresh();
  });

  els.lineNone.addEventListener("click", () => {
    state.selectedLines.clear();
    refresh();
  });

  document.addEventListener("click", (ev) => {
    if (!els.lineMulti.contains(ev.target)) setLinePanel(false);
  });

  els.clearBtn.addEventListener("click", () => {
    state.vehicleType = null;
    state.selectedLines.clear();
    state.selectedDate = null;
    setLinePanel(false);
    refresh();
  });
}

function applyUrlParams() {
  const params = readUrlParams();
  const line = params.get("line");
  const date = params.get("date");
  const type = params.get("type");
  if (type && VEHICLE_TYPES.some((t) => t.id === type)) state.vehicleType = type;
  if (line) state.selectedLines.add(line);
  if (date && state.data.dates.includes(date)) state.selectedDate = date;
  else state.selectedDate = null;
}

async function init() {
  try {
    state.data = await loadSchedules();
    applyUrlParams();
    renderMeta();
    bind();
    refresh();
  } catch (err) {
    els.results.innerHTML = `<div class="empty">${err.message}</div>`;
  }
}

init();
