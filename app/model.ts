import proj4 from "proj4";
import { kinks } from "@turf/kinks";
import { booleanPointInPolygon as inside } from "@turf/boolean-point-in-polygon";
export type Row = Record<string, string>;
export const fields = [
  [
    "Nombres y apellidos",
    "DNI",
    "RUC",
    "Domicilio",
    "Teléfono",
    "Correo",
    "Condición",
  ],
  [
    "Predio",
    "Departamento",
    "Provincia",
    "Distrito",
    "Centro poblado",
    "Sector",
    "Superficie predio (ha)",
    "Documento de propiedad o posesión",
    "Observaciones",
  ],
  [
    "Año",
    "Especies",
    "Individuos",
    "Distanciamiento",
    "Finalidad",
    "Observaciones",
  ],
  [
    "Código",
    "Nombre común",
    "Nombre científico",
    "DAP (cm)",
    "Altura comercial (m)",
    "Altura total (m)",
    "Este",
    "Norte",
    "Zona",
    "Estado",
    "Volumen (m³)",
    "Observaciones",
  ],
  ["Este", "Norte", "Vertice", "Titular", "Observaciones"],
  [
    "Responsable técnico",
    "CIP",
    "Registro de regente",
    "Fecha",
    "Número inicial",
  ],
];
export const blank = (config = {}) => ({
  id: crypto.randomUUID(),
  name: "Nuevo expediente",
  zone: "18",
  owners: [] as Row[],
  form01: {} as Row,
  land: {} as Row,
  plant: {} as Row,
  trees: [] as Row[],
  points: [] as Row[],
  docs: [] as { kind: string; file: string; data: string; rotation: number }[],
  profile: {
    Fecha: new Date().toLocaleDateString("es-PE"),
    "Número inicial": "1",
    ...config,
  } as Row,
  references: [] as {
    name: string;
    locations: number[][];
    parcel?: boolean;
    subject?: boolean;
    layer?: string;
    attributes?: Record<string, string>;
    labelField?: string;
    defaultName?: string;
    hidden?: boolean;
    uid?: string;
    holes?: number[][][];
  }[],
  originals: [] as { file: string; data: string }[],
  logo: "",
  size: "a3",
  orientation: "landscape",
  factor: "0.65",
  height: "Altura comercial (m)",
  font: "12",
  position: "Superior derecha",
  updated: Date.now(),
});
export type Project = ReturnType<typeof blank>;
export const num = (x: string) =>
  Number(
    String(x || "")
      .trim()
      .replace(",", "."),
  );
export const xy = (r: Row) => [num(r.Este), num(r.Norte)];
export const crs = (z: string) =>
  "+proj=utm +zone=" + z + " +south +datum=WGS84 +units=m +no_defs";
export const ll = (p: number[], z: string) => proj4(crs(z), "EPSG:4326", p);
export function valid(r: Row, z: string) {
  const [x, y] = xy(r);
  return (
    x >= 100000 &&
    x <= 900000 &&
    y >= 1000000 &&
    y <= 10000000 &&
    Math.abs(ll([x, y], z)[0] - (6 * Number(z) - 183)) <= 3.00001 &&
    (!r.Zona || r.Zona.toUpperCase().replace(/S$/, "") === z)
  );
}
export const key = (s: string) =>
  String(s || "")
    .trim()
    .toUpperCase();
export function check(rows: Row[], z: string, trees: boolean) {
  const seen = new Set(),
    coords = new Set();
  for (const [i, r] of rows.entries()) {
    const id = key(trees ? r.Código : r.Vertice);
    if (!valid(r, z))
      return "Coordenadas o zona incorrectas en fila " + (i + 1);
    if (!id || seen.has(id))
      return "Código vacío o repetido en fila " + (i + 1);
    if (!trees && coords.has(String(xy(r))))
      return "Vértice repetido en fila " + (i + 1);
    if (
      trees &&
      (!key(r["Nombre común"]) ||
        fields[3]
          .slice(3, 6)
          .concat("Volumen (m³)")
          .some((k) => r[k] && !(num(r[k]) >= 0)))
    )
      return "Especie o mediciones inválidas en fila " + (i + 1);
    seen.add(id);
    coords.add(String(xy(r)));
  }
  return "";
}
export const color = (i: number) =>
  ["#107457", "#cc641e", "#315bb0", "#992f85", "#918024", "#12758e"][i] ||
  "hsl(" + i * 137.5 + ",65%,38%)";
export function analyze(p: Project) {
  const pts = p.points.map(xy),
    ring = pts.concat(pts.slice(0, 1)),
    polygon = { type: "Polygon" as const, coordinates: [ring] };
  let area = 0,
    length = 0;
  pts.forEach(([x, y], i) => {
    const [a, b] = ring[i + 1];
    area +=
      (x - pts[0][0]) * (b - pts[0][1]) - (y - pts[0][1]) * (a - pts[0][0]);
    length += Math.hypot(x - a, y - b);
  });
  area = Math.abs(area / 2);
  const ok =
    pts.length >= 3 &&
    !check(p.points, p.zone, false) &&
    area > 0 &&
    !kinks(polygon).features.length;
  const outside = ok
    ? p.trees.filter(
        (t) =>
          !inside(xy(t), polygon, { ignoreBoundary: false }) &&
          nearestBoundary(xy(t), ring).distance > 1e-7,
      )
    : [];
  const species = [...new Set(p.trees.map((t) => t["Nombre común"]))];
  const summary = species.map((s) => [
    s,
    String(p.trees.filter((t) => t["Nombre común"] === s).length),
  ]);
  return {
    pts,
    ring,
    area,
    length,
    ok,
    outside,
    species,
    summary,
    ha: (area / 10000).toFixed(4),
  };
}
export function volume(p: Project, t: Row) {
  const h = num(t[p.height]),
    d = num(t["DAP (cm)"]);
  return (
    t["Volumen (m³)"] ||
    (h && d ? (Math.PI * (d / 200) ** 2 * h * num(p.factor)).toFixed(4) : "")
  );
}
export function normalizeDocuments(p: Project): Project {
  // Preserve both legacy files and their order in the same DNI category.
  return {
    ...p,
    docs: p.docs.map((d) => ({
      ...d,
      kind: d.kind.replace(/^(Anverso|Reverso) · /, "DNI · "),
    })),
  };
}
export const kinds = (p: Project) => [
  "Propiedad o posesión",
  ...p.owners.map((o) => "DNI · " + o.id),
];
export function nextCode(rows: Row[], previous: string) {
  const match = previous?.match(/^(.*?)([0-9]+)$/);
  const used = new Set(rows.map((t) => key(t.Código)));
  let n = match ? Number(match[2]) + 1 : rows.length + 1;
  if (!Number.isSafeInteger(n)) return "";
  for (let i = 0; i <= rows.length; i++) {
    const code =
      (match?.[1] ?? "A") + String(n + i).padStart(match?.[2].length || 3, "0");
    if (!used.has(key(code))) return code;
  }
  return "";
}
export function review(p: Project, a = analyze(p)) {
  const pending: { step: number; message: string }[] = [];
  const add = (step: number, message: string) =>
    pending.push({ step, message });
  if (!p.owners.length) add(1, "Registra al menos un titular");
  p.owners.forEach((o, i) => {
    const who = "Titular " + (i + 1) + " · ";
    if (!key(o[fields[0][0]])) add(1, who + "Escribe los nombres y apellidos");
    if (!/^\d{8}$/.test(o.DNI)) add(1, who + "El DNI debe tener 8 dígitos");
    if (o.RUC && !/^\d{11}$/.test(o.RUC))
      add(1, who + "El RUC debe tener 11 dígitos");
  });
  if (!p.name.trim()) add(2, "Escribe el nombre del proyecto");
  for (const k of fields[1].slice(0, 4).concat(fields[1][7]))
    if (!key(p.land[k])) add(2, "Completa el campo «" + k + "»");
  if (!(num(landArea(p)) > 0))
    add(2, "Indica el área total en hectáreas o carga el predio");
  else if (a.ok && num(landArea(p)) < Number(a.ha))
    add(
      2,
      "El área del predio es menor que la plantación. Revisa ambas superficies",
    );
  for (const k of ["Año", "Distanciamiento", "Finalidad"])
    if (!key(p.plant[k])) add(3, "Completa el campo «" + k + "»");
  if (!p.trees.length) add(4, "Importa el censo o agrega un árbol");
  else if (a.summary.reduce((s, x) => s + Number(x[1]), 0) !== p.trees.length)
    add(4, "Revisa el total de árboles");
  const trees = check(p.trees, p.zone, true);
  if (trees) add(4, trees);
  const points = check(p.points, p.zone, false);
  if (points) add(5, points);
  else if (!a.ok)
    add(
      5,
      p.points.length < 3
        ? "Ingresa al menos tres vértices de la plantación"
        : "Revisa el orden de los vértices. El perímetro debe encerrar un área sin cruzarse",
    );
  if (!(num(p.factor) > 0 && num(p.factor) <= 1))
    add(10, "Revisa el factor de cubicación");
  if (!(+p.font >= 6 && +p.font <= 30))
    add(10, "Usa un tamaño de folio entre 6 y 30");
  for (const k of kinds(p))
    if (!p.docs.some((d) => d.kind === k)) add(7, "Adjunta " + label(p, k));
  return pending;
}
export function errors(p: Project) {
  return review(p).map((v) => v.message);
}
export function label(p: Project, k: string) {
  const [s, id] = k.split(" · ");
  return id
    ? s +
        " · " +
        (p.owners.find((o) => o.id === id)?.["Nombres y apellidos"] ||
          "Titular " + (1 + p.owners.findIndex((o) => o.id === id)))
    : s;
}

// Proyección ortogonal sobre cada tramo cerrado en metros UTM.
export function nearestBoundary([x, y]: number[], ring: number[][]) {
  let best = { east: 0, north: 0, distance: Infinity, side: 0 };
  for (let i = 1; i < ring.length; i++) {
    const [u, v] = ring[i - 1],
      dx = ring[i][0] - u,
      dy = ring[i][1] - v;
    const squared = dx * dx + dy * dy;
    if (!squared) continue;
    const t = Math.max(0, Math.min(1, ((x - u) * dx + (y - v) * dy) / squared));
    const east = u + t * dx,
      north = v + t * dy,
      distance = Math.hypot(x - east, y - north);
    if (distance < best.distance) best = { east, north, distance, side: i - 1 };
  }
  return best;
}
export function snapped(t: Row, ring: number[][]): Row {
  const { east, north } = nearestBoundary(xy(t), ring);
  return {
    ...t,
    originalE: t.originalE || t.Este,
    originalN: t.originalN || t.Norte,
    Este: String(east),
    Norte: String(north),
  };
}
export function restored(t: Row): Row {
  const { originalE, originalN, ...rest } = t;
  return { ...rest, Este: originalE, Norte: originalN };
}
export function audit(p: Project) {
  return p.trees
    .filter((t) => t.originalE)
    .map((t) => [
      t.Código,
      t.originalE,
      t.originalN,
      num(t.Este).toFixed(3),
      num(t.Norte).toFixed(3),
      Math.hypot(
        num(t.Este) - num(t.originalE),
        num(t.Norte) - num(t.originalN),
      ).toFixed(3),
    ]);
}
export type Reference = Project["references"][number];
export const visibleRefs = (p: Project) =>
  (p.references || []).filter((r) => !r.hidden);
export function parcelStats(p: Project) {
  const selected = visibleRefs(p).filter((r) => r.parcel && r.subject);
  if (!selected.length) return null;
  let area = 0,
    east = 0,
    north = 0;
  for (const ref of selected) {
    for (const [j, coords] of [ref.locations, ...(ref.holes || [])].entries()) {
      const ring = coords.map((point) =>
        proj4("EPSG:4326", crs(p.zone), point.slice(0, 2)),
      );
      if (
        ring.length < 4 ||
        kinks({ type: "Polygon", coordinates: [ring] }).features.length
      )
        return null;
      const [ox, oy] = ring[0];
      let cross = 0,
        x = 0,
        y = 0;
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1][0] - ox,
          b = ring[i - 1][1] - oy,
          c = ring[i][0] - ox,
          d = ring[i][1] - oy;
        const k = a * d - b * c;
        cross += k;
        x += (a + c) * k;
        y += (b + d) * k;
      }
      if (!cross) return null;
      const weight = (Math.abs(cross) / 2) * (j ? -1 : 1);
      area += weight;
      east += weight * (ox + x / (3 * cross));
      north += weight * (oy + y / (3 * cross));
    }
  }
  if (!(area > 0)) return null;
  const center = [east / area, north / area];
  return {
    area,
    ha: (area / 10000).toFixed(4),
    center,
    position: ll(center, p.zone),
  };
}
export function landArea(p: Project) {
  return p.land[fields[1][6]]?.trim() || parcelStats(p)?.ha || "";
}
