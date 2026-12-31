import { PDFDocument, StandardFonts, type PDFPage } from "pdf-lib";
import JSZip from "jszip";
import template from "./formato01.pdf?url";
import workbook from "./formato01.xlsx?url";
import {
  landArea,
  analyze,
  fields,
  num,
  xy,
  type Row,
  type Project,
} from "./model";

export const sections = [
  [
    "Domicilio y contacto",
    "Departamento del titular",
    "Provincia del titular",
    "Distrito del titular",
    "Persona de contacto y teléfono",
    "Autorización de uso del área",
  ],
  [
    "Representante legal",
    "Nombre del representante",
    "DNI o carné del representante",
    "RUC del representante",
    "Dirección del representante",
    "Departamento del representante",
    "Provincia del representante",
    "Distrito del representante",
    "Teléfono del representante",
    "Correo del representante",
  ],
  [
    "Propiedad, posesión y título habilitante",
    "Propietario",
    "Número de documento de propiedad",
    "Partida SUNARP",
    "Posesionario",
    "Documento de posesión",
    "Años de conducción",
    "Código de título habilitante",
  ],
  [
    "Plantación y declaración",
    "Bloque",
    "Tipo vegetativo",
    "Mes de instalación",
    "Lugar y fecha de declaración",
  ],
];
export const checks = [
  "Representación legal",
  "Derecho de propiedad",
  "Conducción directa",
  "Mapas o croquis",
  "Autorización del titular",
  "Acta de asamblea comunal",
];
type Box = [string, number, number, number, number];
const boxes: Box[] = [
  ["D14", 191, 235, 585, 271],
  ["M14", 736, 235, 860, 271],
  ["P14", 918, 235, 1075, 271],
  ["B16", 81, 287, 331, 321],
  ["G16", 404, 287, 524, 321],
  ["K16", 607, 287, 860, 321],
  ["P16", 918, 287, 1075, 321],
  ["C18", 135, 335, 257, 361],
  ["G18", 404, 335, 585, 361],
  ["P18", 918, 335, 1075, 361],
  ["I20", 524, 377, 1075, 402],
  ["D22", 191, 423, 524, 448],
  ["L22", 671, 423, 860, 448],
  ["P22", 918, 423, 1075, 448],
  ["B24", 81, 463, 331, 485],
  ["G24", 404, 463, 524, 485],
  ["K24", 607, 463, 860, 485],
  ["P24", 918, 463, 1075, 485],
  ["D26", 191, 501, 524, 533],
  ["L26", 671, 501, 973, 533],
  ["C30", 135, 592, 257, 634],
  ["F30", 331, 592, 404, 634],
  ["H30", 470, 592, 524, 634],
  ["J30", 585, 592, 671, 634],
  ["M30", 736, 592, 793, 634],
  ["O30", 860, 592, 1075, 634],
  ["D33", 191, 657, 585, 694],
  ["O33", 860, 657, 1060, 694],
  ["F35", 331, 709, 404, 752],
  ["H35", 470, 709, 585, 752],
  ["O35", 860, 709, 1060, 752],
  ["F37", 331, 768, 585, 788],
  ["O37", 860, 768, 1060, 788],
  ["F43", 331, 849, 404, 865],
  ["L43", 671, 849, 736, 865],
  ["P43", 918, 849, 1075, 865],
  ["A51", 35, 1031, 81, 1493],
  ["D51", 191, 1031, 257, 1493],
];
export function ownerNames(p: Project) {
  const names = (pattern: RegExp) =>
    p.owners
      .filter((o) => pattern.test((o.Condición || "").trim()))
      .map((o) => o["Nombres y apellidos"])
      .filter(Boolean)
      .join(" / ");
  return {
    Propietario: names(/^(co)?propietari[oa]$/i),
    Posesionario: names(/^posesionari[oa]$/i),
  } as Row;
}
function values(p: Project) {
  const a = analyze(p),
    f = p.form01 || {},
    l = p.land;
  const owners = (key: string) =>
    p.owners
      .map((o) => o[key])
      .filter(Boolean)
      .join(" / ");
  const update = f.Trámite === "Actualización";
  const cells: Row = {
    D10: update ? "" : "X",
    H10: update ? "X" : "",
    D14: owners("Nombres y apellidos"),
    M14: owners("DNI"),
    P14: owners("RUC"),
    B16: owners("Domicilio"),
    C18: owners("Teléfono"),
    G18: owners("Correo"),
    C30: l.Predio,
    F30: landArea(p),
    H30: l.Departamento,
    J30: l.Provincia,
    M30: l.Distrito,
    O30: l.Sector,
    F35: f["Documento de posesión"] ? "" : l[fields[1][7]],
    F43: f.Título === "Cesión" ? "X" : "",
    L43: f.Título === "Concesión" ? "X" : "",
    A51: f.Bloque || "1",
    D51: a.ok ? a.ha : "",
  };
  const refs =
    "G16 K16 P16 P18 I20 D22 L22 P22 B24 G24 K24 P24 D26 L26 D33 H35 F37 O33 O35 O37 P43 A51 G51 J51 D100".split(
      " ",
    );
  sections
    .flatMap((s) => s.slice(1))
    .forEach((k, i) => {
      if (f[k]) cells[refs[i]] = f[k];
    });
  const derived = ownerNames(p);
  cells.D33 ||= derived.Propietario;
  cells.O33 ||= derived.Posesionario;
  checks.forEach((k, j) => (cells["A" + (104 + j * 2)] = f[k] ? "X" : ""));
  const points = (a.ok ? a.ring : a.pts).map((point) => point.map(Math.round));
  const trees = p.trees.map((t, i) => {
    const hc = num(t["Altura comercial (m)"]),
      d = num(t["DAP (cm)"]) / 100,
      ff = num(p.factor);
    const v = t["Volumen (m³)"]
      ? num(t["Volumen (m³)"])
      : hc && d && ff
        ? (Math.PI / 4) * d * d * hc * ff
        : null;
    return [
      String(i + 1),
      t["Nombre común"],
      hc ? String(hc) : "",
      d ? String(d) : "",
      String(ff),
      v === null ? "" : v.toFixed(3),
      ...xy(t).map((n) => n.toFixed(0)),
      "",
    ];
  });
  const species = a.species.map((s) => {
    const set = trees.filter((t) => t[1] === s),
      vols = set.filter((t) => t[5]);
    return [
      s,
      p.trees.find((t) => t["Nombre común"] === s)?.["Nombre científico"] || "",
      f["Tipo vegetativo"] || "Árbol",
      String(set.length),
      p.plant.Finalidad,
      [f["Mes de instalación"], p.plant.Año].filter(Boolean).join("/"),
      "m³",
      vols.length
        ? vols.reduce((sum, t) => sum + Number(t[5]), 0).toFixed(3)
        : "",
      "",
    ];
  });
  return { cells, points, trees, species, update };
}
async function asset(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw Error("Plantilla no disponible. Recarga con conexión.");
  return r.arrayBuffer();
}
export async function registro(p: Project) {
  const { cells, points, trees, species, update } = values(p);
  const src = await PDFDocument.load(await asset(template)),
    doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const copy = async (n: number) =>
    doc.addPage((await doc.copyPages(src, [n]))[0]);
  function write(
    page: PDFPage,
    value: string,
    x: number,
    y: number,
    right: number,
    bottom: number,
    size = 11,
  ) {
    if (!value) return;
    const w = right - x - 3,
      h = bottom - y - 2;
    const text = String(value).replace(/\s+/g, " ").trim();
    let lines: string[] = [];
    for (; size >= 4; size -= 0.25) {
      lines = [""];
      for (const word of text.split(" ")) {
        const i = lines.length - 1,
          next = [lines[i], word].filter(Boolean).join(" ");
        if (lines[i] && font.widthOfTextAtSize(next, size) > w)
          lines.push(word);
        else lines[i] = next;
      }
      if (
        lines.length * size * 1.1 <= h &&
        lines.every((v) => font.widthOfTextAtSize(v, size) <= w)
      )
        break;
    }
    if (size < 4)
      throw Error(
        "Texto demasiado largo para la casilla «" +
          text.slice(0, 24) +
          "…». Abrevia el contenido.",
      );
    lines.forEach((line, i) =>
      page.drawText(line, {
        font,
        size,
        x: (x + right - font.widthOfTextAtSize(line, size)) / 2,
        y:
          page.getHeight() -
          (y + bottom) / 2 -
          size * 0.34 +
          ((lines.length - 1) / 2 - i) * size * 1.1,
      }),
    );
  }
  for (
    let start = 0;
    start < Math.max(1, points.length, species.length);
    start += 13
  ) {
    const page = await copy(0);
    for (const [key, x, y, r, b] of boxes) write(page, cells[key], x, y, r, b);
    write(page, "X", update ? 485 : 191, 164, update ? 506 : 257, 189, 13);
    if (update) write(page, p.form01?.Código, 860, 164, 1075, 190);
    write(page, p.zone, 123, 968, 139, 983, 10);
    points.slice(start, start + 13).forEach(([x, y], i) => {
      const top = 1031 + 35.55 * i;
      write(page, x.toFixed(0), 81, top, 135, top + 35, 9);
      write(page, y.toFixed(0), 135, top, 191, top + 35, 9);
    });
    const bounds = [
      [257, 331],
      [331, 404],
      [404, 470],
      [470, 524],
      [524, 585],
      [585, 671],
      [793, 860],
      [860, 973],
      [973, 1086],
    ];
    species
      .slice(start, start + 13)
      .forEach((row, i) =>
        row.forEach((v, j) =>
          write(
            page,
            v,
            bounds[j][0],
            1031 + i * 35.55,
            bounds[j][1],
            1066 + i * 35.55,
            10,
          ),
        ),
      );
  }
  const second = await copy(1);
  write(second, p.zone, 283, 47, 298, 61, 9);
  write(second, cells.D100, 191, 578, 470, 600, 12);
  checks.forEach((_, i) =>
    write(
      second,
      cells["A" + (104 + i * 2)],
      35,
      649 + i * 31.7,
      81,
      665 + i * 31.7,
    ),
  );
  function inventory(page: PDFPage, start: number, count: number, y: number) {
    const edges = [35, 81, 191, 257, 331, 404, 470, 524, 585, 736];
    trees
      .slice(start, start + count)
      .forEach((row, i) =>
        row.forEach((v, j) =>
          write(
            page,
            v,
            edges[j],
            y + i * 20.38,
            edges[j + 1],
            y + 20 + i * 20.38,
            10,
          ),
        ),
      );
  }
  inventory(second, 0, 24, 1058.5);
  for (let n = 24; n < Math.max(25, trees.length); n += 57)
    inventory(await copy(2), n, 57, 23.2);
  return doc;
}
export async function excel01(p: Project) {
  const { cells, points, trees, species, update } = values(p);
  const zip = await JSZip.loadAsync(await asset(workbook));
  const sheets: Row[] = [cells, {}, { A2: "WGS 84 / UTM " + p.zone + "S" }, {}];
  const [, aux, vertices, summary] = sheets;
  cells.B49 = "Coordenadas UTM³ Datum: WGS 84 Zona: " + p.zone + " S";
  cells.D66 = "Coordenadas UTM3 Datum: WGS 84 Zona: " + p.zone + " S";
  if (update)
    cells.I10 = "Codigo de la plantacion: " + (p.form01?.Código || "");
  for (const k of ["D100", ...checks.map((_, i) => "A" + (104 + i * 2))])
    aux[k[0] + (+k.slice(1) - 87)] = cells[k];
  const put = (s: Row, r: number, cols: string[], arr: string[]) =>
    cols.forEach((k, i) => (s[k + r] = arr[i]));
  points.forEach(([x, y], i) => {
    if (i < 13) put(cells, 51 + i, ["B", "C"], [String(x), String(y)]);
    put(
      vertices,
      5 + i,
      ["A", "B", "C"],
      ["V" + (i + 1), String(x), String(y)],
    );
  });
  const end = Math.max(19, points.length + 6);

  put(vertices, end, ["A", "B"], ["Área calculada (ha)", cells.D51]);
  put(
    vertices,
    end + 1,
    ["A", "B"],
    ["Vértices distintos", String(p.points.length)],
  );
  trees.forEach((row, i) => {
    if (i < 81) {
      put(cells, 128 + i, [..."ABDEFGHIJ"], row);
      put(aux, 41 + i, [..."ABDEFGHIJ"], row);
    }
    const t = p.trees[i];
    put(aux, 42 + i, "W X Y Z AA AB AC AD AE AF AG AH".split(" "), [
      row[0],
      row[1],
      row[1],
      t["DAP (cm)"],
      row[2],
      t["Altura total (m)"],
      t.Estado,
      row[5],
      row[8],
      p.zone + "S",
      row[6],
      row[7],
    ]);
  });
  Object.assign(summary, {
    B2: cells.D14,
    B3: cells.M14,
    B4: cells.F37,
    B5: [cells.C30, cells.O30].filter(Boolean).join(" - "),
    B6: cells.F30,
    B7: cells.D51,
    B8: "Plantación forestal",
    B9: String(trees.length),
    B10: String(trees.filter((t) => t[5]).length),
    B19: "Censo SISPLAN · " + p.zone + "S",
  });
  species.forEach((row, i) => {
    if (i < 13) put(cells, 51 + i, [..."EFGHIJNOQ"], row);
    put(
      summary,
      i < 3 ? 11 + i : 20 + i,
      ["A", "B", "C"],
      [row[0], row[3], row[7]],
    );
  });
  summary.C14 = summary.B20 = trees
    .reduce((s, t) => s + Number(t[5]), 0)
    .toFixed(3);
  if (points.length > 13 || species.length > 13 || trees.length > 81)
    summary.B15 =
      "Consulte las hojas auxiliares y el PDF para las filas adicionales.";
  for (const [index, values] of sheets.entries()) {
    const path = "xl/worksheets/sheet" + (index + 1) + ".xml";
    const xml = new DOMParser().parseFromString(
      await zip.file(path)!.async("string"),
      "application/xml",
    );
    const el = (name: string) =>
      xml.createElementNS(xml.documentElement.namespaceURI, name);
    const table = xml.getElementsByTagName("sheetData")[0];
    xml.getElementsByTagName("dimension")[0]?.remove();
    const start = index === 0 ? 128 : 41;

    const byRef = new Map(
      Array.from(xml.getElementsByTagName("c")).map((c) => [
        c.getAttribute("r"),
        c,
      ]),
    );
    const byRow = new Map(
      Array.from(table.children).map((r) => [r.getAttribute("r"), r]),
    );
    for (const [addr, v] of Object.entries(values)) {
      const r = addr.match(/\d+/)![0];
      let row = byRow.get(r);
      if (!row) {
        row = el("row");
        row.setAttribute("r", r);
        table.insertBefore(
          row,
          Array.from(table.children).find(
            (n) => Number(n.getAttribute("r")) > +r,
          ) || null,
        );
        byRow.set(r, row);
      }
      let c = byRef.get(addr);
      if (!c) {
        c = el("c");
        c.setAttribute("r", addr);
        const order = (k: string) => k.replace(/\d/g, "").padStart(3, " ");
        row.insertBefore(
          c,
          Array.from(row.children).find(
            (n) => order(n.getAttribute("r") || "") > order(addr),
          ) || null,
        );
      }
      c.replaceChildren();
      const col = addr.replace(/\d+/g, "");
      const inventory = index < 2 && +r >= start && +r < start + 81;
      const numeric =
        (inventory && /^[ADEFGHI]$/.test(col)) ||
        (index === 0 &&
          (addr === "F30" ||
            addr === "D51" ||
            (+r >= 51 && +r <= 63 && /^[BCHO]$/.test(col)))) ||
        (index === 1 && +r >= 42 && /^(W|Z|AA|AB|AD|AG|AH)$/.test(col)) ||
        (index === 2 && +r >= 5 && /^[BC]$/.test(col)) ||
        (index === 3 &&
          (/^B(6|7|9|10|11|12|13|20)$/.test(addr) ||
            col === "C" ||
            (+r >= 23 && col === "B")));
      if (numeric && v && Number.isFinite(num(v))) {
        c.setAttribute("t", "n");
        if (
          inventory &&
          col === "G" &&
          !p.trees[+r - start]?.["Volumen (m³)"]
        ) {
          const formula = el("f");
          formula.textContent =
            "ROUND(PI()/4*E" + r + "^2*D" + r + "*F" + r + ",3)";
          c.append(formula);
        }
        const value = el("v");
        value.textContent = String(num(v));
        c.append(value);
        continue;
      }
      c.setAttribute("t", "inlineStr");
      const is = el("is"),
        t = el("t");
      t.textContent = v || "";
      is.append(t);
      c.append(is);
    }
    zip.file(path, new XMLSerializer().serializeToString(xml));
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
