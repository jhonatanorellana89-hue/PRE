import proj4 from "proj4";
import { crs, analyze, color, ll, xy, type Project } from "./model";
import { booleanPointInPolygon as inside } from "@turf/boolean-point-in-polygon";
import borders from "./peru.json";
import { jsPDF } from "jspdf";
export const titles = [
  "Plano perimétrico",
  "Plano de ubicación",
  "Distribución espacial de árboles",
];
const extent = (ps: number[][]) =>
  ps.reduce(
    ([l, b, r, t], [x, y]) => [
      Math.min(x, l),
      Math.min(y, b),
      Math.max(x, r),
      Math.max(y, t),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
export async function plan(p: Project, i: number) {
  const a = analyze(p);
  if (!a.ok) throw Error("Se requiere un perímetro válido");
  const pdf = new jsPDF({
    format: p.size,
    orientation: p.orientation as "landscape",
    unit: "mm",
    compress: true,
  });
  const W = pdf.internal.pageSize.width,
    H = pdf.internal.pageSize.height;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((W * 300) / 25.4);
  canvas.height = Math.round((H * 300) / 25.4);
  const c = canvas.getContext("2d")!;
  c.scale(canvas.width / W, canvas.height / H);
  c.fillStyle = "white";
  c.fillRect(0, 0, W, H);
  const ink = "#103e32",
    green = "#147456";
  function box(x: number, y: number, w: number, h: number, fill = "white") {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
    c.lineWidth = 0.23;
    c.strokeStyle = ink;
    c.strokeRect(x, y, w, h);
  }
  function text(
    s: unknown,
    x: number,
    y: number,
    size = 3,
    w = W - 20,
    col = ink,
  ) {
    c.fillStyle = col;
    c.font = size + "px Arial";
    c.fillText(String(s ?? ""), x, y, w);
  }
  function line(points: number[][], col = ink, width = 0.25, fill = "") {
    c.beginPath();
    points.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = col;
    c.lineWidth = width;
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    c.stroke();
  }
  const R = W - 74,
    B = H - 45,
    mw = R - 10,
    mh = B - 24;
  box(10, 9, W - 20, 15, ink);
  text(titles[i].toUpperCase(), 14, 19, 5, W - 90, "white");
  text(
    "SISPLAN  /  " +
      String(Number(p.profile["Número inicial"] || 1) + i).padStart(2, "0"),
    W - 62,
    19,
    4,
    47,
    "white",
  );
  box(10, 24, mw, mh, "#fbfcf8");
  box(R, 24, 64, mh);
  const coords = a.pts.concat(i === 2 ? p.trees.map(xy) : []);
  const [l, b, r, t] = extent(coords),
    cx = (l + r) / 2,
    cy = (b + t) / 2;
  const scale =
    Math.ceil(
      (Math.max((r - l) / (mw - 35), (t - b) / (mh - 35)) *
        1000 *
        (i === 1 ? 3 : 1)) /
        10,
    ) * 10;
  const X = (x: number) => 10 + mw / 2 + ((x - cx) * 1000) / scale,
    Y = (y: number) => 24 + mh / 2 - ((y - cy) * 1000) / scale;
  const step =
    10 ** Math.floor(Math.log10(scale * 0.035)) *
    ([1, 2, 5, 10].find(
      (n) => n * 10 ** Math.floor(Math.log10(scale * 0.035)) >= scale * 0.022,
    ) || 10);
  for (
    let x = Math.ceil((cx - ((mw / 2 - 4) * scale) / 1000) / step) * step;
    X(x) < R - 8;
    x += step
  ) {
    line(
      [
        [X(x), 24],
        [X(x), B],
      ],
      "#c5d4cb",
      0.16,
    );
    text(x.toFixed(2), X(x) - 3, 28, 2.1, 12);
  }
  for (
    let y = Math.ceil((cy - ((mh / 2 - 12) * scale) / 1000) / step) * step;
    Y(y) > 32;
    y += step
  ) {
    line(
      [
        [10, Y(y)],
        [R, Y(y)],
      ],
      "#c5d4cb",
      0.16,
    );
    text(y.toFixed(2), 11, Y(y) - 1, 2, 13);
  }
  if (i === 1 && p.references?.length) {
    c.save();
    c.beginPath();
    c.rect(11, 29, mw - 2, mh - 16);
    c.clip();
    for (const ref of p.references) {
      const path = ref.locations.map(([lon, lat]) => {
        const [x, y] = proj4("EPSG:4326", crs(p.zone), [lon, lat]);
        return [X(x), Y(y)];
      });
      const [x, y] = path[0];
      if (path.length === 1) box(x - 1, y - 1, 2, 2, "#97371f");
      else line(path, "#bb712b", 0.5);
      text(ref.name, x + 2, y - 1, 2.3, 28, "#703617");
    }
    c.restore();
    text("Ocre: vías · Rojo: centros poblados", R - 49, B - 9, 2.4, 46);
  }
  line(
    a.ring.map(([x, y]) => [X(x), Y(y)]),
    green,
    0.6,
    "#95d7a44d",
  );
  if (i === 1) {
    const center = ll(a.pts[0], p.zone);
    const hh = (mh - 12) / 3;
    borders.forEach((layer, j) => {
      const found = layer.find((g) => inside(center, g as any));
      const top = 26 + j * hh;
      text(
        ["Departamento", "Provincia", "Distrito"][j] +
          " · " +
          (found?.properties.name || "Sin cobertura"),
        R + 3,
        top + 4,
        2.8,
        57,
      );
      if (!found) return;
      const shapes =
        found.geometry.type === "Polygon"
          ? [found.geometry.coordinates]
          : found.geometry.coordinates;
      const rings = (shapes as number[][][][]).map((s) => s[0]);
      const [x, y, u, v] = extent(rings.flat()),
        k = Math.min(54 / (u - x), (hh - 10) / (v - y));
      const pt = ([m, n]: number[]) => [
        R + 32 + (m - (x + u) / 2) * k,
        top + hh / 2 + 3 - (n - (y + v) / 2) * k,
      ];
      rings.forEach((ring) => line(ring.map(pt), green, 0.25, "#d9eee2"));
      const [px, py] = pt(center);
      box(px - 1, py - 1, 2, 2, "#d65e24");
    });
    text(
      "Límites referenciales · juaneladio/peru-geojson",
      R + 2,
      B - 3,
      2,
      59,
    );
  } else {
    const list =
      i === 0 ? p.points.map((v) => [v.Vertice, v.Este, v.Norte]) : a.summary;
    text(
      i === 0
        ? "VÉRTICE      ESTE                NORTE"
        : "ESPECIE  /  INDIVIDUOS",
      R + 3,
      31,
      3,
      58,
    );
    const cols = Math.ceil(list.length / Math.floor((mh - 24) / 4)) || 1,
      per = Math.ceil(list.length / cols),
      w = 60 / cols;
    list.forEach(([s, x, y], j) => {
      const left = R + 2 + Math.floor(j / per) * w,
        top = 37 + (j % per) * 4;
      if (i === 2) box(left, top - 2, 2, 2, color(j));
      text(s, left + (i ? 3 : 0), top, 2.6, w * (i ? 0.62 : 0.22));
      text(x, left + w * (i ? 0.76 : 0.24), top, 2.6, w * (i ? 0.22 : 0.34));
      if (!i) text(y, left + w * 0.61, top, 2.6, w * 0.38);
    });
    text(
      i ? "Total de árboles: " + p.trees.length : "Coordenadas en metros",
      R + 3,
      B - 6,
      3,
      56,
    );
  }
  if (i !== 1)
    (i ? p.trees : p.points).forEach((v) => {
      const [x, y] = xy(v),
        u = X(x),
        w = Y(y);
      c.beginPath();
      c.arc(u, w, i ? 0.85 : 1.1, 0, Math.PI * 2);
      c.fillStyle = i ? color(a.species.indexOf(v["Nombre común"])) : ink;
      c.fill();
      text(i ? v.Código : v.Vertice, u + 1.4, w - 1, i ? 2 : 2.8, 13);
    });
  const [lon, lat] = ll([cx, cy], p.zone);
  const [east, north] = proj4("EPSG:4326", crs(p.zone), [lon, lat + 0.001]);
  c.save();
  c.translate(R - 10, 39);
  c.rotate(Math.atan2(east - cx, north - cy));
  c.translate(10 - R, -39);
  text("N", R - 11, 33, 3);
  line(
    [
      [R - 10, 43],
      [R - 10, 35],
    ],
    ink,
    0.5,
  );
  line(
    [
      [R - 12, 39],
      [R - 10, 35],
      [R - 8, 39],
    ],
    ink,
    0.5,
  );
  c.restore();
  const sw = (step * 1000) / scale;
  box(15, B - 7, sw / 2, 1.6, ink);
  box(15 + sw / 2, B - 7, sw / 2, 1.6);
  text("0", 15, B - 8, 2.4);
  text(step + " m", 15 + sw, B - 8, 2.4, 15);
  text("Verde: límite de plantación", R - 49, B - 5, 2.6, 46);
  box(10, B, W - 20, 36);
  const start = p.logo ? 37 : 14;
  if (p.logo) {
    const img = new Image();
    img.src = p.logo;
    await img.decode();
    c.drawImage(img, 13, B + 6, 21, 21);
  }
  const left = [
    p.name,
    "Titular: " + p.owners.map((o) => o["Nombres y apellidos"]).join(", "),
    "Predio: " + (p.land.Predio || ""),
    [p.land.Departamento, p.land.Provincia, p.land.Distrito].join(" / "),
    a.ha +
      " ha   ·   " +
      a.area.toFixed(2) +
      " m²   ·   Perímetro: " +
      a.length.toFixed(2) +
      " m",
  ];
  const right = [
    "WGS 84  /  UTM " + p.zone + "S    1:" + scale,
    "Fecha: " + p.profile.Fecha,
    "Responsable: " + (p.profile["Responsable técnico"] || ""),
    "CIP: " + (p.profile.CIP || ""),
    "Regente: " + (p.profile["Registro de regente"] || ""),
  ];
  left.forEach((s, j) =>
    text(s, start, B + 6 + j * 6, j ? 3 : 4, W - 92 - start),
  );
  right.forEach((s, j) => text(s, W - 85, B + 6 + j * 6, 3, 71));
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.96), "JPEG", 0, 0, W, H);
  return { canvas, pdf };
}

export function references(g: any) {
  if (
    g.type !== "FeatureCollection" ||
    (g.crs && !/(4326|CRS84)$/i.test(g.crs.properties?.name))
  )
    throw Error("Use GeoJSON WGS84");
  return g.features.map((f: any) => {
    const { type, coordinates } = f.geometry;
    if (!["Point", "LineString"].includes(type))
      throw Error("Se requieren puntos o líneas simples");
    const locations: number[][] =
      type === "Point" ? [coordinates] : coordinates;
    if (
      !locations.length ||
      locations.some(
        ([lon, lat]) =>
          !Number.isFinite(lon) ||
          !Number.isFinite(lat) ||
          lon < -84 ||
          lon > -66 ||
          lat < -21 ||
          lat > 1,
      )
    )
      throw Error("Revise las coordenadas geográficas");
    return {
      name: String(f.properties?.name || f.properties?.nombre || ""),
      locations,
    };
  });
}
