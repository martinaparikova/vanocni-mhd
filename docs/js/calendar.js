import {
  formatDateCs,
  monthLabel,
  parseIso,
  shortWeekday,
  todayIso,
} from "./data.js";
import { t } from "./i18n.js";

/**
 * Sbalitelný kalendář (stejný na Jízdních řádech i Mapě).
 * @param {HTMLElement} root
 * @param {{
 *   getSelectedDate: () => string | null,
 *   setSelectedDate: (iso: string) => void,
 *   getActiveDates: () => string[],
 *   getWeekday: (iso: string) => string,
 *   allowEmpty?: boolean,
 *   emptyLabel?: string,
 * }} opts
 */
export function createCalendar(root, opts) {
  let calOpen = false;
  let calMonth = null;

  function ensureMonth() {
    const selected = opts.getSelectedDate();
    const active = opts.getActiveDates();
    const base = selected || active[0];
    if (!calMonth && base) calMonth = parseIso(base);
    if (!calMonth) calMonth = new Date();
  }

  function emptyLabel() {
    if (typeof opts.emptyLabel === "function") return opts.emptyLabel();
    return opts.emptyLabel || t("cal.pickDay");
  }

  function labelFor(iso) {
    if (!iso) return emptyLabel();
    const wd = shortWeekday(opts.getWeekday(iso) || "");
    return `${wd} ${formatDateCs(iso)}`.trim();
  }

  function render() {
    ensureMonth();
    const selected = opts.getSelectedDate();
    const label = labelFor(selected);

    if (!calOpen) {
      root.innerHTML = `
        <button type="button" class="cal-summary" data-cal-toggle aria-expanded="false">
          <span>${label}</span>
          <span class="multi-caret" aria-hidden="true"></span>
        </button>
      `;
      root.querySelector("[data-cal-toggle]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        calOpen = true;
        render();
      });
      return;
    }

    const active = new Set(opts.getActiveDates());
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const first = new Date(year, month, 1);
    const startPad = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < startPad; i++) cells.push(`<span class="cal-cell empty"></span>`);

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const enabled = active.has(iso);
      const isSelected = iso === selected;
      const isToday = iso === todayIso();
      cells.push(`
        <button
          type="button"
          class="cal-cell ${enabled ? "has" : ""} ${isSelected ? "active" : ""} ${isToday ? "today" : ""}"
          data-date="${iso}"
          ${enabled ? "" : "disabled"}
          aria-pressed="${isSelected ? "true" : "false"}"
        >${day}</button>
      `);
    }

    const dates = opts.getActiveDates();
    const canPrev = dates.some((d) => {
      const dt = parseIso(d);
      return dt.getFullYear() < year || (dt.getFullYear() === year && dt.getMonth() < month);
    });
    const canNext = dates.some((d) => {
      const dt = parseIso(d);
      return dt.getFullYear() > year || (dt.getFullYear() === year && dt.getMonth() > month);
    });

    const weekdays = [
      t("cal.wd.mon"),
      t("cal.wd.tue"),
      t("cal.wd.wed"),
      t("cal.wd.thu"),
      t("cal.wd.fri"),
      t("cal.wd.sat"),
      t("cal.wd.sun"),
    ];

    root.innerHTML = `
      <button type="button" class="cal-summary open" data-cal-toggle aria-expanded="true">
        <span>${label}</span>
        <span class="multi-caret up" aria-hidden="true"></span>
      </button>
      <div class="cal-popover">
        ${
          opts.allowEmpty
            ? `<button type="button" class="cal-all" data-cal-all>${emptyLabel()}</button>`
            : ""
        }
        <div class="cal-head">
          <button type="button" class="cal-nav" data-cal-prev ${canPrev ? "" : "disabled"} aria-label="${t("cal.prevMonth")}">‹</button>
          <div class="cal-title">${monthLabel(calMonth)}</div>
          <button type="button" class="cal-nav" data-cal-next ${canNext ? "" : "disabled"} aria-label="${t("cal.nextMonth")}">›</button>
        </div>
        <div class="cal-weekdays">
          ${weekdays.map((d) => `<span>${d}</span>`).join("")}
        </div>
        <div class="cal-grid">${cells.join("")}</div>
      </div>
    `;

    root.querySelector("[data-cal-toggle]")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      calOpen = false;
      render();
    });
    root.querySelector("[data-cal-prev]")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      calMonth = new Date(year, month - 1, 1);
      render();
    });
    root.querySelector("[data-cal-next]")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      calMonth = new Date(year, month + 1, 1);
      render();
    });
    root.querySelector("[data-cal-all]")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      opts.setSelectedDate(null);
      calOpen = false;
      render();
    });
    root.querySelectorAll(".cal-cell[data-date]:not(:disabled)").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        opts.setSelectedDate(btn.dataset.date);
        calMonth = parseIso(btn.dataset.date);
        calOpen = false;
        render();
      });
    });
  }

  document.addEventListener("click", (ev) => {
    if (!calOpen) return;
    if (!root.contains(ev.target)) {
      calOpen = false;
      render();
    }
  });

  return {
    render,
    close() {
      calOpen = false;
      render();
    },
    setMonthFromSelected() {
      const selected = opts.getSelectedDate();
      if (selected) calMonth = parseIso(selected);
    },
  };
}
