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
  vehicleTypes,
} from "./data.js";
import { initI18n, localeTag, localizeWeekday, onLangChange, t } from "./i18n.js";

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
    ? new Date(state.data.scraped_at).toLocaleString(localeTag())
    : "—";
  els.meta.innerHTML = `
    <span class="pill">${t("meta.days", { n: state.data.counts.days })}</span>
    <span class="pill">${t("meta.lines", { n: state.data.counts.lines })}</span>
    <span class="pill red">${t("meta.vehicles", { n: state.data.counts.vehicles })}</span>
    <span>${t("meta.updated", { when: scraped })}</span>
  `;
}

function renderTypeFilter() {
  const types = vehicleTypes();
  els.typeFilter.innerHTML = `
    <button type="button" class="seg ${!state.vehicleType ? "active" : ""}" data-type="">${t("type.all")}</button>
    ${types
      .map(
        (vt) =>
          `<button type="button" class="seg ${state.vehicleType === vt.id ? "active" : ""}" data-type="${vt.id}">${typeIcon(vt.id, "type-icon seg-icon")} <span>${vt.label}</span></button>`,
      )
      .join("")}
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
      const label = line === "M" ? t("line.lubricator") : line;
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
    els.lineToggleText.textContent = t("line.all");
    return;
  }
  const values = [...state.selectedLines];
  if (n <= 3) {
    els.lineToggleText.textContent = values
      .map((v) => (v === "M" ? t("line.lubricatorShort") : v))
      .join(", ");
    return;
  }
  els.lineToggleText.textContent = t("line.nLines", { n });
}

function setLinePanel(open) {
  els.linePanel.hidden = !open;
  els.lineToggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function renderEntry(e, i) {
  const line = lineDisplay(e);
  const schedule = e.schedule_pdf
    ? `<a href="${e.schedule_pdf}" target="_blank" rel="noopener">${t("common.schedule")}</a>`
    : "";
  const mapLink = e.line
    ? `<a href="${hrefWithParams("map", { date: e.date, line: e.line, order: e.order })}">${t("common.map")}</a>`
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
    els.results.innerHTML = `<div class="empty">${t("common.emptyFilter")}</div>`;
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
    const weekday = localizeWeekday(items[0]?.weekday || "");
    const head =
      state.selectedDate
        ? ""
        : `<header class="day-group-head">
            <h2>${weekday} ${formatDateCs(date)}</h2>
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
    emptyLabel: () => t("cal.allDays"),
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

  onLangChange(() => {
    renderMeta();
    refresh();
  });
}

function applyUrlParams() {
  const params = readUrlParams();
  const line = params.get("line");
  const date = params.get("date");
  const type = params.get("type");
  if (type && VEHICLE_TYPES.some((vt) => vt.id === type)) state.vehicleType = type;
  if (line) state.selectedLines.add(line);
  if (date && state.data.dates.includes(date)) state.selectedDate = date;
  else state.selectedDate = null;
}

async function init() {
  initI18n();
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
