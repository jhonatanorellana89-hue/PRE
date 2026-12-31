import proj4 from "proj4";
import {
  visibleRefs,
  parcelStats,
  landArea,
  crs,
  analyze,
  color,
  ll,
  xy,
  type Project,
} from "./model";
import { booleanPointInPolygon as inside } from "@turf/boolean-point-in-polygon";
import borders from "./peru.json";
import { jsPDF } from "jspdf";
export const titles = ["Mapa de registro de plantación"];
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
export async function plan(p: Project) {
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
    c.lineWidth = 0.2;
    c.strokeStyle = "#68867f";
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
  const portrait = H > W;
  const ratio = Math.max(W, H) / 420,
    width = W / ratio,
    height = H / ratio;
  c.scale(ratio, ratio);
  const top = 30,
    gap = 3,
    left = portrait ? width - 12 : 148,
    right = portrait ? width - 12 : width - left - 15;
  const rx = portrait ? 6 : 6 + left + gap,
    ry = portrait ? 155 : top;
  const contextW = portrait ? 188 : left,
    contextH = portrait ? 122 : 171;
  const dataHeight = Math.min(
    68,
    Math.max(40, 11 + Math.max(p.points.length, a.species.length) * 3.15),
  );
  const titleH = portrait ? 53 : 51;
  const detailH = height - 6 - ry - titleH - dataHeight - 6;
  const dark = "#103a36",
    muted = "#476661",
    paper = "#fafbf8",
    gold = "#f6c948",
    red = "#c04b30";
  const bold = (
    s: string,
    x: number,
    y: number,
    size: number,
    w: number,
    col = ink,
  ) => {
    c.font = "bold " + size + "px Arial";
    c.fillStyle = col;
    c.fillText(s, x, y, w);
  };
  function dot(x: number, y: number, r: number, col: string, stroke = "white") {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = col;
    c.fill();
    c.strokeStyle = stroke;
    c.lineWidth = 0.23;
    c.stroke();
  }
  function clip(x: number, y: number, w: number, h: number) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
  }
  function heading(x: number, y: number, w: number, label: string, extra = "") {
    box(x, y, w, 9, "#e6efeb");
    c.fillStyle = green;
    c.fillRect(x, y, 1, 9);
    bold(label, x + 3, y + 6, 3.16, w * 0.75, dark);
    if (extra) {
      c.textAlign = "right";
      bold(extra, x + w - 3, y + 6, 3, w * 0.24, green);
      c.textAlign = "left";
    }
  }
  const number = String(p.profile["Número inicial"] || 1).padStart(2, "0");
  const location = [
    p.land.Departamento,
    p.land.Provincia,
    p.land.Distrito,
    p.land.Sector,
  ]
    .filter(Boolean)
    .join("   /   ");
  const span = width - 12,
    metrics = portrait ? 129 : 177;
  box(6, 6, span, 21, dark);
  c.fillStyle = "#c1d78f";
  c.fillRect(6, 6, 1.6, 21);
  if (p.logo) {
    const logo = new Image();
    logo.src = p.logo;
    await logo.decode();
    const k = Math.min(14 / logo.width, 14 / logo.height);
    c.fillStyle = "white";
    c.fillRect(10, 8.5, 16, 16);
    c.drawImage(
      logo,
      18 - (logo.width * k) / 2,
      16.5 - (logo.height * k) / 2,
      logo.width * k,
      logo.height * k,
    );
  } else {
    for (const [x, y, r] of [
      [15, 18, 4],
      [21, 16, 5],
      [20, 20, 5.5],
    ]) {
      line(
        [
          [x - r, y + 2],
          [x, y - r - 1],
          [x + r, y + 2],
        ],
        "#c1d78f",
        0.62,
      );
    }
    line(
      [
        [12, 23],
        [25, 23],
      ],
      "#c1d78f",
      0.5,
    );
  }
  bold(
    "REGISTRO DE PLANTACIÓN FORESTAL    /    " +
      (p.land.Predio || p.name).toUpperCase(),
    30,
    15.3,
    portrait ? 4.55 : 5.45,
    width - metrics - 42,
    "white",
  );
  text(location || p.name, 30, 22, 3.25, width - metrics - 42, "#d6e9e0");
  const step = metrics / 4;
  const facts = [
    ["PREDIO", landArea(p) ? landArea(p) + " ha" : "Sin declarar"],
    ["PLANTACIÓN", a.ha + " ha"],
    ["ÁRBOLES", String(p.trees.length)],
    ["PLANO", number],
  ];
  facts.forEach(([key, value], i) => {
    const u = width - 6 - metrics + i * step;
    line(
      [
        [u, 10],
        [u, 23],
      ],
      "#52766d",
      0.24,
    );
    bold(key, u + 4, 13.6, 2.55, step - 7, "#c1d78f");
    bold(value, u + 4, 21, 4.65, step - 7, "white");
  });
  const origin = a.pts[0];
  let sx = 0,
    sy = 0,
    twice = 0;
  a.pts.forEach(([x, y], i) => {
    const [u, v] = a.ring[i + 1],
      m = x - origin[0],
      n = y - origin[1],
      r = u - origin[0],
      s = v - origin[1],
      k = m * s - n * r;
    sx += (m + r) * k;
    sy += (n + s) * k;
    twice += k;
  });
  const centroid = [origin[0] + sx / (3 * twice), origin[1] + sy / (3 * twice)];
  const center = ll(centroid, p.zone);
  const parcel = parcelStats(p);
  const refs = visibleRefs(p).map((r) => ({
    ...r,
    utm: r.locations.map((v) => proj4("EPSG:4326", crs(p.zone), v.slice(0, 2))),
  }));
  refs.sort((a, b) => Number(!!b.parcel) - Number(!!a.parcel));
  const nice = (v: number) => {
    const k = 10 ** Math.floor(Math.log10(v));
    return ([1, 2, 2.5, 5, 10].find((n) => n * k >= v) || 10) * k;
  };
  function panel(x: number, y: number, w: number, h: number, detail: boolean) {
    const extentPoints = detail
      ? a.pts.concat(p.trees.map(xy))
      : a.pts.concat(refs.filter((r) => r.subject).flatMap((r) => r.utm));
    const [l, b, r, t] = extent(extentPoints),
      cx = (l + r) / 2,
      cy = (b + t) / 2;
    const minimum = Math.max(
      1,
      Math.ceil(
        ((Math.max((r - l) / (w - 35), (t - b) / (h - 44)) * 1000) / ratio) *
          (detail ? 1.04 : refs.some((r) => r.subject) ? 1.22 : 2.35),
      ),
    );
    const increment = 10 ** Math.max(0, Math.floor(Math.log10(minimum)) - 1);
    const scale = Math.ceil(minimum / increment) * increment;
    const unit = 1000 / (scale * ratio);
    const pt = ([e, n]: number[]) => [
      x + w / 2 + (e - cx) * unit,
      y + h / 2 + 1 - (n - cy) * unit,
    ];
    box(x, y, w, h, paper);
    heading(
      x,
      y,
      w,
      detail
        ? "02   /   ÁREA DE REGISTRO Y CENSO"
        : "01   /   UBICACIÓN DEL PREDIO",
      "1 : " + scale.toLocaleString("es-PE"),
    );
    const west = x + 4.5,
      east = x + w - 4.5,
      topEdge = y + 13,
      bottom = y + h - 15;
    box(x + 0.15, y + 9.15, w - 0.3, h - 20);
    clip(west, topEdge, east - west, bottom - topEdge);
    for (const ref of refs) {
      const path = ref.utm.map(pt);
      if (ref.parcel) {
        c.beginPath();
        for (const ring of [
          path,
          ...(ref.holes || []).map((h) =>
            h.map((v) => pt(proj4("EPSG:4326", crs(p.zone), v.slice(0, 2)))),
          ),
        ]) {
          ring.forEach(([u, v], j) => (j ? c.lineTo(u, v) : c.moveTo(u, v)));
          c.closePath();
        }
        c.fillStyle = ref.subject ? "#d8dedf" : "#f7f6f0aa";
        c.fill("evenodd");
        c.strokeStyle = ref.subject ? "#5b6974" : "#929f9d";
        c.lineWidth = ref.subject ? 0.65 : 0.25;
        c.stroke();
      } else if (path.length === 1) dot(path[0][0], path[0][1], 1.3, "#a74d38");
      else line(path, "#bd8952", 0.58);
      const [u, v, z, q] = extent(path);
      if (ref.name && (!ref.subject || ref.labelField)) {
        c.save();
        c.textAlign = "center";
        text(ref.name, (u + z) / 2, (v + q) / 2, 2.35, 25, "#202725");
        c.restore();
      }
    }
    const step = Math.max(1, Math.ceil(nice(Math.min(w, h - 24) / 3.8 / unit)));
    const gridLabels: number[][] = [];
    for (let j = -20; j <= 20; j++) {
      const e = (Math.floor(cx / step) + j) * step,
        n = (Math.floor(cy / step) + j) * step;
      const [u, v] = pt([e, n]);
      if (u >= west && u <= east) {
        line(
          [
            [u, topEdge],
            [u, bottom],
          ],
          "#808580",
          0.24,
        );
        if (u > west + 6 && u < east - 6)
          gridLabels.push([e, u, y + 12.3, 0], [e, u, bottom + 3.1, 0]);
      }
      if (v >= topEdge && v <= bottom) {
        line(
          [
            [west, v],
            [east, v],
          ],
          "#808580",
          0.24,
        );
        if (v > topEdge + 7 && v < bottom - 7)
          gridLabels.push([n, west - 1.2, v, 1], [n, east + 3.2, v, 1]);
      }
    }
    line(a.ring.map(pt), "white", 1.45);
    line(
      a.ring.map(pt),
      detail ? green : red,
      0.7,
      detail ? "#b5e2c3c9" : "#ffc59fc4",
    );
    if (detail) {
      const taken: number[][] = [];
      function tag(
        s: string,
        u: number,
        v: number,
        size: number,
        priority = false,
      ) {
        c.font = "bold " + size + "px Arial";
        const len = Math.min(17, c.measureText(s).width) + 0.8;
        for (const [du, dv] of [
          [2, -1],
          [2, 3],
          [-len - 2, -1],
          [-len - 2, 3],
          [0, -3],
          [0, 5],
          [3, -4],
          [-len, -4],
        ]) {
          const X = u + du,
            Y = v + dv;
          if (X < west || X + len > east || Y < topEdge + size || Y > bottom)
            continue;
          if (
            taken.some(
              ([l, t, r, b]) => X < r && X + len > l && Y > t && Y - size < b,
            )
          )
            continue;
          taken.push([X, Y - size - 0.25, X + len, Y + 0.4]);
          c.fillStyle = "#ffffffda";
          c.fillRect(X, Y - size, len, size + 0.35);
          bold(s, X + 0.35, Y - 0.2, size, len - 0.7);
          return;
        }
        if (priority) bold(s, u + 1, v - 1, size, 16);
        else hidden++;
      }
      p.points.forEach((v) => {
        const [u, w] = pt(xy(v));
        tag(v.Vertice, u, w, 2.65, true);
      });
      const out = new Set(a.outside);
      p.trees.forEach((v) => {
        const [u, w] = pt(xy(v));
        tag(v.Código, u, w, 2.05);
      });
      p.trees.forEach((v) => {
        const [u, w] = pt(xy(v));
        dot(
          u,
          w,
          1.02,
          color(a.species.indexOf(v["Nombre común"])),
          out.has(v) ? red : "white",
        );
        if (out.has(v) || v.originalE) {
          c.beginPath();
          c.arc(u, w, 1.55, 0, Math.PI * 2);
          c.strokeStyle = out.has(v) ? red : dark;
          c.lineWidth = 0.36;
          c.stroke();
        }
      });
      p.points.forEach((v) => {
        const [u, w] = pt(xy(v));
        box(u - 1.05, w - 1.05, 2.1, 2.1, gold);
      });
    } else {
      const [u, v] = pt(centroid);
      dot(u, v, 1.1, dark);
      const tx = x + w * 0.5,
        ty = y + h - 23;
      line(
        [
          [u, v],
          [tx, ty],
        ],
        dark,
        0.25,
      );
      box(tx - 24, ty - 3.5, 48, 7, "#fff8d9");
      bold("PLANTACIÓN  ·  " + a.ha + " ha", tx - 22, ty + 1, 2.6, 44);
    }
    if (parcel && !detail) {
      const [east, north] = pt(parcel.center);
      dot(east, north, 2.1, "#3044a8");
      const labelX = east > x + w / 2 ? east - 34 : east + 3;
      box(labelX, north - 7, 31, 6, "#fff");
      bold("Centroide del predio", labelX + 1, north - 3, 2.6, 29, "#3044a8");
    }
    const [lng, lat] = ll([cx, cy], p.zone),
      [e, n] = proj4("EPSG:4326", crs(p.zone), [lng, lat + 0.001]);
    c.save();
    c.translate(x + 11, y + 26);
    c.rotate(Math.atan2(e - cx, n - cy));
    bold("N", -1.55, -6.7, 4, 4);
    line(
      [
        [0, -5],
        [-3, 6],
        [0, 3],
        [3, 6],
        [0, -5],
      ],
      dark,
      0.3,
      dark,
    );
    line(
      [
        [0, -4],
        [0, 3],
        [2.5, 5],
        [0, -4],
      ],
      dark,
      0.16,
      "white",
    );
    c.restore();
    c.restore();
    c.save();
    c.strokeStyle = "#494f4b";
    c.lineWidth = 0.24;
    c.strokeRect(west, topEdge, east - west, bottom - topEdge);
    for (const [value, u, v, vertical] of gridLabels) {
      c.save();
      c.translate(u, v);
      if (vertical) c.rotate(-Math.PI / 2);
      c.textAlign = "center";
      text(value, 0, 0, 2.75, 14, "#111");
      c.restore();
    }
    c.restore();
    const d = nice(16 / unit),
      length = d * unit;
    const Y = y + h - 7;
    line(
      [
        [x, y + h - 10.8],
        [x + w, y + h - 10.8],
      ],
      "#97aca3",
      0.22,
    );

    box(x + 4, Y, length / 2, 1.6, dark);
    box(x + 4 + length / 2, Y, length / 2, 1.6);
    text("0", x + 4, Y + 4.8, 2.3, 6);
    text(+d.toFixed(4) + " m", x + length, Y + 4.8, 2.3, 16);
    const symbols = detail
      ? ["Vértice", "Árbol", "Plantación", "Ajustado", "Exterior"]
      : ["Plantación", ...(parcel ? ["Predio", "Centroide"] : [])];
    const spacing = (w - 53) / symbols.length;
    symbols.forEach((name, i) => {
      const u = x + 53 + i * spacing,
        v = Y + 1.45;
      if (name === "Vértice") box(u, v - 1.1, 2.2, 2.2, gold);
      if (name === "Árbol") dot(u + 1, v, 1.25, green);
      if (name === "Plantación")
        line(
          [
            [u, v - 1.2],
            [u + 3, v - 1.2],
            [u + 3, v + 1.2],
            [u, v + 1.2],
            [u, v - 1.2],
          ],
          detail ? green : red,
          0.42,
          detail ? "#b5e2c3" : "#ffc59f",
        );
      if (name === "Predio") box(u, v - 1.2, 3, 2.4, "#d8dedf");
      if (name === "Centroide") dot(u + 1, v, 1.4, "#3044a8");
      if (name === "Ajustado" || name === "Exterior")
        dot(u + 1, v, 1.43, "white", name === "Exterior" ? red : dark);
      text(name, u + 4.4, v + 0.9, 2.7, spacing - 5, dark);
    });
    return scale;
  }
  let hidden = 0;
  const general = panel(6, top, contextW, contextH, false);
  const scale = panel(rx, ry, right, detailH, true);
  // Recuadros de referencia que parten de los límites políticos locales.
  const hits = borders.map((g) => g.find((f) => inside(center, f as any)));
  const rings = (g: any): number[][][] =>
    g.geometry.type === "Polygon"
      ? [g.geometry.coordinates[0]]
      : g.geometry.coordinates.map((v: number[][][]) => v[0]);
  for (let i = 0; i < 3; i++) {
    const w = portrait ? left - contextW - gap : (left - 2 * gap) / 3,
      h = portrait
        ? (contextH - 2 * gap) / 3
        : height - 6 - top - contextH - gap;
    const x = portrait ? 6 + contextW + gap : 6 + i * (w + gap),
      y = portrait ? top + i * (h + gap) : top + contextH + gap;
    box(x, y, w, h, "#edf4f6");
    heading(x, y, w, ["PERÚ", "PROVINCIA", "DISTRITO"][i]);
    const focus = hits[i];
    const data = i === 0 ? borders[0] : focus ? [focus] : [];
    if (!data.length) {
      text("Sin cobertura", x + 3, y + 17, 2.6, w - 6);
      continue;
    }
    const [l, b, r, t] = extent(data.flatMap((f) => rings(f).flat()));
    const k = Math.min((w - 7) / (r - l), (h - 21) / (t - b));
    const pos = ([u, v]: number[]) => [
      x + w / 2 + (u - (l + r) / 2) * k,
      y + h / 2 + 1 - (v - (b + t) / 2) * k,
    ];
    clip(x + 0.3, y + 9, w - 0.6, h - 17);
    if (i)
      for (const g of borders[i]) {
        const shapes = rings(g),
          [u, v, z, q] = extent(shapes.flat());
        if (u > r + w / k || z < l - w / k || v > t + h / k || q < b - h / k)
          continue;
        shapes.forEach((poly) =>
          line(poly.map(pos), "#97aaa4", 0.16, "#e1e8df"),
        );
      }
    data.forEach((g) =>
      rings(g).forEach((poly) =>
        line(poly.map(pos), muted, 0.25, g === focus ? "#f5d99a" : "#dde9da"),
      ),
    );
    const [u, v] = pos(center);
    dot(u, v, 2.35, "#ffffffcc", red);
    dot(u, v, 1.5, red);
    c.restore();
    bold(
      focus?.properties.name || "Sin cobertura",
      x + 2,
      y + h - 3,
      2.65,
      w - 4,
    );
  }
  const dy = ry + detailH + gap,
    tw = right * 0.56;
  function table(
    x: number,
    w: number,
    title: string,
    rows: string[][],
    legend = false,
  ) {
    box(x, dy, w, dataHeight);
    if (legend) heading(x, dy, w, title, "CANT.     /     %");
    else heading(x, dy, w, "");
    const columns = Math.max(
      1,
      Math.ceil(rows.length / Math.floor((dataHeight - 11) / 2.9)),
    );
    const count = Math.ceil(rows.length / columns),
      cw = w / columns,
      rh = Math.min(5, (dataHeight - 10) / Math.max(1, count));
    const columnsX = legend ? [0.1, 0.68, 0.82, 1] : [0.02, 0.24, 0.6, 1];
    if (!legend)
      for (let col = 0; col < columns; col++)
        ["VÉRTICE", "ESTE (m)", "NORTE (m)"].forEach((label, j) =>
          bold(
            label,
            x + col * cw + columnsX[j] * cw,
            dy + 6,
            3.1,
            cw * (columnsX[j + 1] - columnsX[j]) * 0.94,
            dark,
          ),
        );
    rows.forEach((row, i) => {
      const u = x + Math.floor(i / count) * cw,
        v = dy + 9 + (i % count) * rh;
      if ((i % count) % 2 === 0) {
        c.fillStyle = "#eef4f0";
        c.fillRect(u + 0.2, v, cw - 0.4, rh);
      }
      if (legend) {
        dot(u + cw * 0.05, v + rh * 0.5, Math.min(1.25, rh * 0.34), color(i));
        if (columns === 1 && count * rh < dataHeight - 18) {
          const y = dy + dataHeight - 6;
          const offset =
            a.summary.slice(0, i).reduce((n, r) => n + Number(r[1]), 0) /
            p.trees.length;
          c.fillStyle = color(i);
          c.fillRect(
            x + 3 + (w - 6) * offset,
            y,
            ((w - 6) * Number(row[1])) / p.trees.length,
            2.7,
          );
        }
      }
      row.forEach((s, j) =>
        text(
          s,
          u + cw * columnsX[j],
          v + rh * 0.74,
          Math.min(2.8, rh * 0.72),
          cw * (columnsX[j + 1] - columnsX[j]) * 0.96,
        ),
      );
    });
  }
  table(
    rx,
    tw,
    "VÉRTICES    /    ESTE    /    NORTE",
    p.points.map((t) => [t.Vertice, ...xy(t).map((n) => n.toFixed(3))]),
  );
  table(
    rx + tw + gap,
    right - tw - gap,
    "ESPECIES   ·   " +
      p.trees.length +
      (p.trees.length === 1 ? " ÁRBOL" : " ÁRBOLES"),
    a.summary.map(([name, count]) => [
      name,
      count,
      ((100 * Number(count)) / p.trees.length).toFixed(1) + " %",
    ]),
    true,
  );
  const ty = dy + dataHeight + gap;
  box(rx, ty, right, titleH);
  const parts = [rx, rx + right * 0.27, rx + right * 0.55, rx + right * 0.77];
  const signatures = p.owners.some((o) => o.casado === "sí") ? 2 : 1;
  const signH = (titleH - 11) / signatures;
  for (let i = 0; i < signatures; i++) {
    const sx = parts[3] + 1,
      sy = ty + i * signH + 0.65,
      sw = rx + right - sx - 1;
    box(sx, sy, sw, signH - 1.3);
    bold(
      "TITULAR DEL ÁREA" + (signatures === 2 ? "   " + (i + 1) : ""),
      sx + 2,
      sy + 4,
      2.35,
      sw - 4,
      dark,
    );
  }
  const blocks = [
    [
      "TITULAR Y PREDIO",
      p.owners.map((o) => o["Nombres y apellidos"]).join(" / ") || "—",
      p.land.Predio || p.name,
      parcel
        ? "Área según polígono: " + parcel.ha + " ha"
        : "Predio sin polígono de referencia",
      "Perímetro de plantación: " + a.length.toFixed(2) + " m",
    ],
    [
      "SISTEMA DE REFERENCIA",
      "WGS 84   /   UTM " + p.zone + "S   /   EPSG 327" + p.zone,
      parcel
        ? "Centroide predio: " +
          parcel.center.map((n) => n.toFixed(1)).join(" / ")
        : "Centroide predio: sin polígono",
      "Centroide plantación: " + centroid.map((n) => n.toFixed(1)).join(" / "),
      "Escalas   1:" + general + "   /   1:" + scale,
    ],
    [
      "RESPONSABLE TÉCNICO",
      p.profile["Responsable técnico"] || "—",
      "CIP: " +
        (p.profile.CIP || "—") +
        "    ·    Regente: " +
        (p.profile["Registro de regente"] || "—"),
      p.profile.Fecha || "",
      p.name,
    ],
  ];
  blocks.forEach(([title, ...rows], i) => {
    const u = parts[i],
      w = parts[i + 1] - u;
    heading(u, ty, w, title);
    if (i)
      line(
        [
          [u, ty + 9],
          [u, ty + titleH - 11],
        ],
        "#8ba098",
        0.2,
      );
    rows.forEach((value, j) => {
      if (j === 0) bold(value, u + 3, ty + 15, 3.1, w - 6, dark);
      else text(value, u + 3, ty + 15 + j * 6.9, 2.88, w - 6, ink);
    });
  });
  line(
    [
      [rx, ty + titleH - 11],
      [rx + right, ty + titleH - 11],
    ],
    muted,
    0.2,
  );
  text(
    "Fuente: datos del expediente · Límites referenciales: juaneladio/peru-geojson" +
      (refs.length ? " · Capas de referencia locales" : ""),
    rx + 3,
    ty + titleH - 7,
    2.35,
    right - 6,
    muted,
  );
  text(
    "Ajustados al límite: " +
      p.trees.filter((t) => t.originalE).length +
      "   ·   Exteriores: " +
      a.outside.length +
      "   ·   " +
      (hidden
        ? hidden + " códigos sin espacio. Consultar censo."
        : "Imprimir al 100 % para conservar las escalas."),
    rx + 3,
    ty + titleH - 2.7,
    2.45,
    right - 6,
    a.outside.length ? red : muted,
  );
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.96), "JPEG", 0, 0, W, H);
  return { canvas, pdf };
}
