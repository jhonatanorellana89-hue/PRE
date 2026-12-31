import proj4 from "proj4";
import { crs, analyze, color, ll, xy, type Project } from "./model";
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
  const portrait = H > W;
  const ratio = Math.max(W, H) / 420,
    width = W / ratio,
    height = H / ratio;
  c.scale(ratio, ratio);
  const gap = 3,
    left = portrait ? width - 12 : 169,
    right = portrait ? width - 12 : width - left - 15;
  const rx = portrait ? 6 : 6 + left + gap,
    ry = portrait ? 143 : 6;
  const contextW = portrait ? 188 : left,
    contextH = portrait ? 134 : 184;
  const dataHeight = Math.min(
    68,
    Math.max(41, 11 + Math.max(p.points.length, a.species.length) * 3.15),
  );
  const titleH = portrait ? 61 : 66;
  const detailH = height - 6 - ry - titleH - dataHeight - 6;
  const dark = "#123e37",
    muted = "#476661",
    paper = "#f5f8f4",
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
    box(x, y, w, 9, dark);
    bold(label, x + 3, y + 6.1, 3.35, w * 0.72, "white");
    if (extra) {
      c.textAlign = "right";
      text(extra, x + w - 3, y + 6, 2.8, w * 0.26, "#d6f3cf");
      c.textAlign = "left";
    }
  }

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
  const refs = (p.references || []).map((r) => ({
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
    clip(x + 0.25, y + 9.2, w - 0.5, h - 20);
    for (const ref of refs) {
      const path = ref.utm.map(pt);
      if (ref.parcel)
        line(
          path,
          ref.subject ? "#5b6974" : "#929f9d",
          ref.subject ? 0.65 : 0.25,
          ref.subject ? "#d8dedf" : "#f7f6f0",
        );
      else if (path.length === 1) dot(path[0][0], path[0][1], 1.3, "#a74d38");
      else line(path, "#bd8952", 0.58);
      const [u, v, z, q] = extent(path);
      if (!ref.subject)
        text(ref.name, (u + z) / 2 + 1, (v + q) / 2 - 1, 2.1, 25, muted);
    }
    const step = nice(24 / unit);
    c.setLineDash([1, 0.7]);
    for (let j = -12; j <= 12; j++) {
      const e = (Math.floor(cx / step) + j) * step,
        n = (Math.floor(cy / step) + j) * step;
      const [u, v] = pt([e, n]);
      line(
        [
          [u, y + 9],
          [u, y + h],
        ],
        "#a3bab3",
        0.16,
      );
      line(
        [
          [x, v],
          [x + w, v],
        ],
        "#a3bab3",
        0.16,
      );
      if (u > x + 13 && u < x + w - 8)
        text(+e.toFixed(3), u - 4, y + 13, 2.2, 14, muted);
      if (v > y + 32 && v < y + h - 13)
        text(+n.toFixed(3), x + 1, v - 1, 2.2, 13, muted);
    }
    c.setLineDash([]);
    line(
      a.ring.map(pt),
      detail ? green : red,
      0.7,
      detail ? "#a7e8af99" : "#ffad848f",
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
          if (X < x + 1 || X + len > x + w - 1 || Y < y + 13 || Y > y + h - 12)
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
    const [lng, lat] = ll([cx, cy], p.zone),
      [e, n] = proj4("EPSG:4326", crs(p.zone), [lng, lat + 0.001]);
    c.save();
    c.translate(x + 10, y + 24);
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
    const d = nice(16 / unit),
      length = d * unit;
    const Y = y + h - 7;
    box(x + 4, Y, length / 2, 1.6, dark);
    box(x + 4 + length / 2, Y, length / 2, 1.6);
    text("0", x + 4, Y + 4.8, 2.3, 6);
    text(+d.toFixed(4) + " m", x + length, Y + 4.8, 2.3, 16);
    text(
      detail
        ? "■ Vértices   /   ● Árboles   /   Verde: plantación   /   Aro oscuro: ajuste   /   Aro rojo: exterior"
        : "Rojo: plantación    /    " +
            (refs.some((r) => r.subject) ? "Gris: predio" : "Entorno UTM"),
      x + 61,
      Y + 2,
      2.6,
      w - 66,
      muted,
    );
    return scale;
  }
  let hidden = 0;
  const general = panel(6, 6, contextW, contextH, false);
  const scale = panel(rx, ry, right, detailH, true);
  // Recuadros de referencia que parten de los límites políticos locales.
  const hits = borders.map((g) => g.find((f) => inside(center, f as any)));
  const rings = (g: any): number[][][] =>
    g.geometry.type === "Polygon"
      ? [g.geometry.coordinates[0]]
      : g.geometry.coordinates.map((v: number[][][]) => v[0]);
  for (let i = 0; i < 3; i++) {
    const w = portrait ? left - contextW - gap : (left - 2 * gap) / 3,
      h = portrait ? (contextH - 2 * gap) / 3 : height - 6 - 6 - contextH - gap;
    const x = portrait ? 6 + contextW + gap : 6 + i * (w + gap),
      y = portrait ? 6 + i * (h + gap) : 6 + contextH + gap;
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
    dot(u, v, 1.55, red);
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
    if (legend) heading(x, dy, w, title);
    else heading(x, dy, w, "");
    const columns = Math.max(
      1,
      Math.ceil(rows.length / Math.floor((dataHeight - 11) / 2.9)),
    );
    const count = Math.ceil(rows.length / columns),
      cw = w / columns,
      rh = Math.min(5, (dataHeight - 10) / Math.max(1, count));
    const columnsX = legend ? [0.12, 0.8, 1] : [0.02, 0.24, 0.6, 1];
    if (!legend)
      for (let col = 0; col < columns; col++)
        ["VÉRTICE", "ESTE (m)", "NORTE (m)"].forEach((label, j) =>
          bold(
            label,
            x + col * cw + columnsX[j] * cw,
            dy + 6,
            3.1,
            cw * (columnsX[j + 1] - columnsX[j]) * 0.94,
            "white",
          ),
        );
    rows.forEach((row, i) => {
      const u = x + Math.floor(i / count) * cw,
        v = dy + 9 + (i % count) * rh;
      if ((i % count) % 2 === 0) {
        c.fillStyle = "#eef4f0";
        c.fillRect(u + 0.2, v, cw - 0.4, rh);
      }
      if (legend)
        dot(u + cw * 0.06, v + rh * 0.5, Math.min(1.25, rh * 0.34), color(i));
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
    a.summary,
    true,
  );
  const ty = dy + dataHeight + gap;
  box(rx, ty, right, titleH);
  heading(
    rx,
    ty,
    right,
    "MAPA DE REGISTRO DE PLANTACIÓN",
    "PLANO   " + String(p.profile["Número inicial"] || 1).padStart(2, "0"),
  );
  const a1 = rx + right * 0.39,
    a2 = rx + right * 0.71;
  for (const x of [a1, a2])
    line(
      [
        [x, ty + 9],
        [x, ty + titleH - 11],
      ],
      muted,
      0.22,
    );
  function block(x: number, w: number, title: string, rows: string[]) {
    bold(title, x + 3, ty + 15, 2.8, w - 5, green);
    rows.forEach((s, i) =>
      text(s, x + 3, ty + 21 + (i * (titleH - 35)) / 5, 2.85, w - 6),
    );
  }
  block(rx, a1 - rx, "TITULARES Y PREDIO", [
    p.owners.map((t) => t["Nombres y apellidos"]).join(" / "),
    p.land.Predio || p.name,
    [p.land.Departamento, p.land.Provincia, p.land.Distrito]
      .filter(Boolean)
      .join(" / "),
    "Área: " + a.ha + " ha    ·    " + a.area.toFixed(2) + " m²",
    "Perímetro: " + a.length.toFixed(2) + " m",
  ]);
  block(a1, a2 - a1, "REFERENCIA ESPACIAL", [
    "WGS 84   /   UTM " + p.zone + "S",
    "Centroide E: " + centroid[0].toFixed(3),
    "Centroide N: " + centroid[1].toFixed(3),
    "Ubicación  1 : " + general,
    "Detalle  1 : " + scale,
  ]);
  block(a2, right * 0.29, "ELABORACIÓN", [
    p.profile["Responsable técnico"] || "",
    "CIP: " + (p.profile.CIP || "—"),
    "Regente: " + (p.profile["Registro de regente"] || "—"),
    p.profile.Fecha || "",
    p.name,
  ]);
  if (p.logo) {
    const img = new Image();
    img.src = p.logo;
    await img.decode();
    c.drawImage(img, rx + right - 15, ty + 10, 12, 6);
  }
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
      (refs.length ? " · Referencias GeoJSON locales" : ""),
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

export function references(g: any) {
  if (
    g.type !== "FeatureCollection" ||
    (g.crs && !/(4326|CRS84)$/i.test(g.crs.properties?.name))
  )
    throw Error("Use GeoJSON WGS84");
  return g.features.map((f: any) => {
    const { type, coordinates } = f.geometry;
    if (!["Point", "LineString", "Polygon"].includes(type))
      throw Error("Se requieren puntos, líneas o polígonos simples");
    const locations: number[][] =
      type === "Point"
        ? [coordinates]
        : type === "Polygon"
          ? coordinates[0]
          : coordinates;
    if (
      type === "Polygon" &&
      (locations.length < 4 ||
        locations[0][0] !== locations.at(-1)?.[0] ||
        locations[0][1] !== locations.at(-1)?.[1])
    )
      throw Error("El polígono del predio debe estar cerrado");
    if (type === "Polygon" && coordinates.length !== 1)
      throw Error("El predio debe ser un polígono sin huecos");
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
      parcel: type === "Polygon",
      subject: type === "Polygon" && f.properties?.predio === true,
    };
  });
}
