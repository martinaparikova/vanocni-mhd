import { getLang, localeTag, localizeWeekday, t } from "./i18n.js";

export async function loadSchedules() {
  const res = await fetch("./data/schedules.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(t("err.schedules"));
  const data = await res.json();
  return keepFromToday(data);
}

/** Skryje historii — nechá jen dnešek a budoucí dny. */
export function keepFromToday(data) {
  const today = todayIso();
  const entries = (data.entries || []).filter((e) => e.date >= today);
  const dates = [...new Set(entries.map((e) => e.date))].sort();
  const lines = new Set(entries.filter((e) => e.line).map((e) => String(e.line)));
  return {
    ...data,
    entries,
    dates,
    counts: {
      days: dates.length,
      lines: lines.size,
      vehicles: entries.length,
    },
  };
}

/**
 * Query v hashi přežije redirect `map.html` → `/map` (npx serve clean URLs).
 * Čte nejdřív `?…`, pak `#…`.
 */
export function readUrlParams() {
  const search = new URLSearchParams(location.search);
  if ([...search.keys()].length) return search;
  const hash = location.hash.replace(/^#/, "");
  if (hash.includes("=")) return new URLSearchParams(hash);
  return search;
}

/** Odkaz se parametry — hash, ať funguje na serve i GitHub Pages. */
export function hrefWithParams(page, params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === "") continue;
    qs.set(key, String(value));
  }
  const q = qs.toString();
  return q ? `./${page}.html#${q}` : `./${page}.html`;
}

export async function loadRoutes() {
  const res = await fetch("./data/routes.geojson", { cache: "no-cache" });
  if (!res.ok) throw new Error(t("err.routes"));
  return res.json();
}

export async function loadTimetables() {
  const res = await fetch("./data/timetables.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(t("err.timetables"));
  return res.json();
}

export const VEHICLE_TYPE_IDS = ["tram", "bus", "trolleybus", "lubricator"];

/** Aktuální popisky typů vozidel podle jazyka. */
export function vehicleTypes() {
  return VEHICLE_TYPE_IDS.map((id) => ({ id, label: t(`type.${id}`) }));
}

/** @deprecated Prefer vehicleTypes() — labels follow active language. */
export const VEHICLE_TYPES = VEHICLE_TYPE_IDS.map((id) => ({
  id,
  get label() {
    return t(`type.${id}`);
  },
}));

const TYPE_ICON_PATHS = {
  // pantograf T + hranaté tělo
  tram: `
    <path d="M9 2.5h6v1.5h-2v2.2h-2V4H9z"/>
    <path fill-rule="evenodd" d="M4.5 7h15a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-7A1.5 1.5 0 0 1 4.5 7zm2.3 2.2h4v3.2h-4V9.2zm6.4 0h4v3.2h-4V9.2z"/>
    <circle cx="8.2" cy="19.5" r="1.6"/>
    <circle cx="15.8" cy="19.5" r="1.6"/>
  `,
  // delší zaoblený autobus
  bus: `
    <path fill-rule="evenodd" d="M3.5 6.2h17A2.3 2.3 0 0 1 22.8 8.5v7.2a1.9 1.9 0 0 1-1.9 1.9h-.9a2.15 2.15 0 0 1-4.2 0H8.2a2.15 2.15 0 0 1-4.2 0h-.9A1.9 1.9 0 0 1 1.2 15.7V9A2.8 2.8 0 0 1 4 6.2h-.5zm1.3 2.2h5v3.4h-5V8.4zm6.2 0h4v3.4h-4V8.4zm5.2 0h4.3v3.4H16.2V8.4z"/>
  `,
  // autobus + tyče
  trolleybus: `
    <path d="M7 2.2 9.4 7.2h1.8L8.7 2.2z"/>
    <path d="M17 2.2 14.6 7.2h-1.8l2.5-5z"/>
    <path fill-rule="evenodd" d="M3.5 7.5h17A2.1 2.1 0 0 1 22.6 9.6v6.5a1.8 1.8 0 0 1-1.8 1.8h-.9a2.1 2.1 0 0 1-4.1 0H8.2a2.1 2.1 0 0 1-4.1 0h-.9A1.8 1.8 0 0 1 1.4 16.1V9.9A2.4 2.4 0 0 1 3.8 7.5h-.3zm1.3 2h4.8v3.1H4.8V9.5zm6 0h3.7v3.1h-3.7V9.5zm4.9 0h4.3v3.1h-4.3V9.5z"/>
  `,
  // tramvaj + kapka
  lubricator: `
    <path d="M9 4.2h6v1.4h-2v1.9h-2V5.6H9z"/>
    <path fill-rule="evenodd" d="M4.5 8.2h15a1.4 1.4 0 0 1 1.4 1.4v6.4a1.4 1.4 0 0 1-1.4 1.4h-15a1.4 1.4 0 0 1-1.4-1.4V9.6A1.4 1.4 0 0 1 4.5 8.2zm2.3 2h4v2.9h-4v-2.9zm6.4 0h4v2.9h-4v-2.9z"/>
    <circle cx="8.2" cy="19.6" r="1.5"/>
    <circle cx="15.8" cy="19.6" r="1.5"/>
    <path d="M19.3 2.3c0 1.6-2.4 3.6-2.4 3.6S14.5 3.9 14.5 2.3a2.4 2.4 0 1 1 4.8 0z"/>
  `,
};

export function typeIcon(type, className = "type-icon") {
  const paths = TYPE_ICON_PATHS[type] || TYPE_ICON_PATHS.tram;
  return `<span class="${className}" aria-hidden="true"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" focusable="false">${paths}</svg></span>`;
}

export function sortEntriesByLine(items, getEntry = (x) => x) {
  const loc = getLang() === "en" ? "en" : "cs";
  return [...items].sort((a, b) => {
    const ea = getEntry(a);
    const eb = getEntry(b);
    const la = ea.line ? String(ea.line) : "M";
    const lb = eb.line ? String(eb.line) : "M";
    const lineCmp = la.localeCompare(lb, loc, { numeric: true });
    if (lineCmp) return lineCmp;
    return String(ea.order || "").localeCompare(String(eb.order || ""), loc, {
      numeric: true,
    });
  });
}

/** Seskupí záznamy podle typu vozu (tram → bus → trolley → mazací). */
export function groupByVehicleType(items, getEntry = (x) => x) {
  const types = vehicleTypes();
  const buckets = new Map(types.map((vt) => [vt.id, []]));
  for (const item of items) {
    const e = getEntry(item);
    const key = types.some((vt) => vt.id === e.vehicle_type)
      ? e.vehicle_type
      : "tram";
    buckets.get(key).push(item);
  }
  return types
    .map((vt) => ({
      type: vt,
      items: sortEntriesByLine(buckets.get(vt.id), getEntry),
    }))
    .filter((g) => g.items.length);
}

export function formatDateCs(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  if (getLang() === "en") {
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
  const months = [
    "ledna",
    "února",
    "března",
    "dubna",
    "května",
    "června",
    "července",
    "srpna",
    "září",
    "října",
    "listopadu",
    "prosince",
  ];
  return `${d}. ${months[m - 1]} ${y}`;
}

export function shortWeekday(name) {
  return localizeWeekday(name, { short: true }) || (name || "").slice(0, 2);
}

export function todayIso() {
  const n = new Date();
  const y = n.getFullYear();
  const m = String(n.getMonth() + 1).padStart(2, "0");
  const d = String(n.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function vehicleLabel(entry) {
  return entry.vehicle || t("common.vehicle");
}

export function typeClass(type) {
  if (type === "bus") return "bus";
  if (type === "trolleybus") return "trolleybus";
  if (type === "lubricator") return "lubricator";
  return "tram";
}

export function lineDisplay(entry) {
  if (entry.vehicle_type === "lubricator" || !entry.line) return "M";
  return String(entry.line);
}

export function shortSpec(entry) {
  const v = entry.vehicle || "";
  if (entry.vehicle_type === "lubricator" || /mazací/i.test(v)) {
    return t("spec.lubricator");
  }
  if (/15T/i.test(v)) return "15T";
  if (/14T/i.test(v)) return "14T";
  if (/\bT3\b/i.test(v)) return "T3";
  if (/\bK2\b/i.test(v)) return "K2";
  if (/NB\s*18/i.test(v)) return "NB 18";
  if (/NB\s*12/i.test(v)) return "NB 12";
  if (/24M/i.test(v)) return "24M";
  if (/historick/i.test(v)) return t("spec.heritage");
  return v.split("(")[0].trim() || t("common.vehicleShort");
}

export function lineTitleParts(entry) {
  const line = lineDisplay(entry);
  const spec = shortSpec(entry);
  if (entry.vehicle_type === "lubricator" || !entry.line) {
    return { primary: spec, spec: "" };
  }
  return {
    primary: entry.order ? `${line}/${entry.order}` : line,
    spec,
  };
}

export function lineTitle(entry) {
  const { primary, spec } = lineTitleParts(entry);
  return spec ? `${primary} · ${spec}` : primary;
}

export function lineTitleHtml(entry) {
  const { primary, spec } = lineTitleParts(entry);
  if (!spec) return `<span class="line-primary">${primary}</span>`;
  return `<span class="line-primary">${primary}</span><span class="line-spec"> · ${spec}</span>`;
}

export function parseIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function monthLabel(isoOrDate) {
  const d = typeof isoOrDate === "string" ? parseIso(isoOrDate) : isoOrDate;
  return d.toLocaleDateString(localeTag(), { month: "long", year: "numeric" });
}
