import ExcelJS from "exceljs";
import Papa from "papaparse";
import { zip } from "@mapbox/shp-write";
import JSZip from "jszip";
import { kml } from "@tmcw/togeojson";
import shp from "shpjs";
import proj4 from "proj4";
import {
  analyze,
  audit,
  auditHeader,
  crs,
  fields,
  key,
  ll,
  volume,
  xy,
  type Project,
  type Row,
} from "./model";
export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const dataURL = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    if (!["application/pdf", "image/png", "image/jpeg"].includes(file.type))
      return reject(Error("Seleccione PDF, PNG o JPEG"));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
export const rows = (p: Project, t: boolean) =>
  t
    ? p.trees.map(
        (r) =>
          ({ ...r, Observaciones: "", "Volumen (m³)": volume(p, r) }) as Row,
      )
    : p.points;
export async function excel(p: Project, t: boolean, empty = false) {
  const book = new ExcelJS.Workbook(),
    s = book.addWorksheet(t ? "Censo" : "UTM " + p.zone + "S");
  const h = fields[t ? 3 : 4];
  s.columns = h.map((header) => ({ header, key: header, width: 24 }));
  if (!empty)
    for (const r of rows(p, t))
      s.addRow(
        h.map((k) =>
          ["Este", "Norte", ...fields[3].slice(3, 6), "Volumen (m³)"].includes(
            k,
          ) && r[k]
            ? Number(r[k].replace(",", "."))
            : r[k] || "",
        ),
      );
  s.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  s.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF14533C" },
  };
  if (t && !empty && audit(p).length)
    book.addWorksheet("Ajustes al límite").addRows([auditHeader, ...audit(p)]);
  if (t && !empty)
    book
      .addWorksheet("Resumen")
      .addRows([["Especie", "Individuos"], ...analyze(p).summary]);
  save(
    new Blob([await book.xlsx.writeBuffer()]),
    (empty ? "Plantilla-" : "") + s.name + ".xlsx",
  );
}
const normalize = (x: string) =>
  key(x)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9]/g, "");
export function table(matrix: string[][], trees: boolean, z: string) {
  const h = fields[trees ? 3 : 4],
    headers = matrix[0].map(normalize);
  const head = headers.includes("ESTE") && headers.includes("NORTE");
  return matrix
    .slice(head ? 1 : 0)
    .filter((r) => r.some(Boolean))
    .map((r, i) => {
      const row: Row = {};
      h.forEach(
        (k, j) =>
          (row[k] = String(
            r[head ? headers.indexOf(normalize(k)) : j] ?? "",
          ).trim()),
      );
      if (trees) {
        row.Zona ||= z + "S";
        row.Observaciones = "";
      } else row.Vertice ||= "V" + (i + 1);
      return row;
    });
}
export const csv = (s: string, t: boolean, z: string) =>
  table(
    Papa.parse<string[]>(s.trim(), {
      skipEmptyLines: true,
      delimitersToGuess: ["\t", ";", ","],
    }).data,
    t,
    z,
  );
const names = [
  "Codigo",
  "Comun",
  "Cientifico",
  "DAP",
  "Hcom",
  "Htotal",
  "Este",
  "Norte",
  "Zona",
  "Estado",
  "Volumen",
  "Obs",
];
export async function read(f: File, t: boolean, z: string) {
  const ext = f.name.split(".").pop()?.toLowerCase();
  if (ext === "xlsx") {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await f.arrayBuffer());
    const sheet = book.worksheets[0],
      m: string[][] = [];
    if (/^UTM \d+S$/.test(sheet.name) && sheet.name !== "UTM " + z + "S")
      throw Error("Zona de hoja incorrecta");
    sheet.eachRow((r) =>
      m.push(
        Array.from(
          { length: sheet.columnCount },
          (_, i) => r.getCell(i + 1).text,
        ),
      ),
    );
    return table(m, t, z);
  }
  if (ext === "csv" || ext === "txt") return csv(await f.text(), t, z);
  let geo: any;
  if (ext === "zip" || ext === "kmz") {
    const archive = await JSZip.loadAsync(f);
    if (ext === "zip") {
      const layers = archive.file(/\.shp$/i);
      if (!layers.length) throw Error("Falta SHP");
      for (const l of layers) {
        const prj = await archive
          .file(l.name.slice(0, -4) + ".prj")
          ?.async("string");
        if (
          !prj ||
          !/WGS[_ ]*(19)?84/i.test(prj) ||
          (/PROJCS/i.test(prj) &&
            !new RegExp("UTM[_ ]+Zone[_ ]*" + z + "S", "i").test(prj))
        )
          throw Error("Compruebe PRJ WGS84 y zona");
      }
      geo = await shp(await f.arrayBuffer());
    } else
      f = new File(
        [await archive.file(/\.kml$/i)[0].async("string")],
        "map.kml",
      );
  }
  if (!geo)
    geo =
      ext === "kml" || ext === "kmz"
        ? kml(new DOMParser().parseFromString(await f.text(), "text/xml"))
        : JSON.parse(await f.text());
  const result: Row[] = [];
  const groups = [geo].flat();
  for (const g of groups)
    if (g.crs && !/(4326|CRS84)$/i.test(g.crs.properties?.name))
      throw Error("GeoJSON requiere WGS84");
  for (const g of [{ features: groups.flatMap((x) => x.features || [x]) }]) {
    const features = g.features || [g];
    const polygons = features.filter(
      (v: any) => v.geometry?.type === "Polygon",
    );
    if (!t && polygons.length > 1) throw Error("Importe una sola parcela");
    const tagged = features.filter(
      (v: any) => v.geometry?.type === "Point" && v.properties?.Vertice,
    );
    for (const v of !t && polygons.length
      ? tagged.length === polygons[0].geometry.coordinates[0].length - 1
        ? tagged
        : polygons
      : features) {
      const { geometry: b, properties: a = {} } = v;
      if (b.type === "Polygon" && b.coordinates.length !== 1)
        throw Error("No se admiten huecos");
      const coords =
        b.type === "Point"
          ? [b.coordinates]
          : !t && b.type === "Polygon"
            ? b.coordinates[0].slice(0, -1)
            : [];
      for (const [lon, lat] of coords) {
        if (Math.abs(lon - (Number(z) * 6 - 183)) > 3 || lat > 0 || lat < -80)
          throw Error("Fuera de la zona WGS84 seleccionada");
        const [x, y] = proj4("EPSG:4326", crs(z), [lon, lat]);
        const r: Row = {};
        fields[t ? 3 : 4].forEach(
          (k, i) =>
            (r[k] = String(a[k] ?? a[t ? names[i] : k.slice(0, 10)] ?? "")),
        );
        r.Este = x.toFixed(3);
        r.Norte = y.toFixed(3);
        if (t) {
          r.Código ||= a.name || "A" + (result.length + 1);
          r.Zona = z + "S";
          r.Observaciones = "";
          r["Nombre común"] ||= "Sin identificar";
        } else if (b.type === "Polygon") r.Vertice = "V" + (result.length + 1);
        else r.Vertice ||= a.name || "V" + (result.length + 1);
        result.push(r);
      }
    }
  }
  return result;
}
const escapeXML = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export async function spatial(p: Project, t: boolean, format: string) {
  const a = analyze(p),
    utm = format === "SHP",
    convert = (v: number[]) => (utm ? v : ll(v, p.zone));
  if (!t && p.points.length >= 3 && !a.ok) throw Error("Polígono inválido");
  const features: any[] = rows(p, t).map((r) => ({
    type: "Feature",
    properties: Object.fromEntries(
      fields[t ? 3 : 4].map((k, i) => [
        t ? names[i] : k.slice(0, 10),
        r[k] || "",
      ]),
    ),
    geometry: { type: "Point", coordinates: convert(xy(r)) },
  }));
  if (!t && a.ok)
    features.push({
      type: "Feature",
      properties: { id: 1 },
      geometry: { type: "Polygon", coordinates: [a.ring.map(convert)] },
    });
  const group = { type: "FeatureCollection" as const, features },
    base = t ? "Censo" : "Parcela";
  if (utm) {
    const prj = `PROJCS["WGS_1984_UTM_Zone_${p.zone}S",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000],PARAMETER["False_Northing",10000000],PARAMETER["Central_Meridian",${6 * Number(p.zone) - 183}],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0],UNIT["Meter",1]]`;
    save(
      (await zip(group, { outputType: "blob", prj } as any)) as unknown as Blob,
      base + ".zip",
    );
  } else if (format === "GeoJSON")
    save(new Blob([JSON.stringify(group)]), base + ".geojson");
  else
    save(
      new Blob([
        '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
        ...features.map(
          ({ geometry: g, properties: r }) =>
            "<Placemark><name>" +
            escapeXML(r.Codigo || r.Vertice || base) +
            "</name><ExtendedData>" +
            Object.entries(r)
              .map(
                ([k, v]) =>
                  '<Data name="' +
                  k +
                  '"><value>' +
                  escapeXML(String(v)) +
                  "</value></Data>",
              )
              .join("") +
            "</ExtendedData>" +
            (g.type === "Point"
              ? "<Point><coordinates>" +
                g.coordinates +
                "</coordinates></Point>"
              : "<Polygon><outerBoundaryIs><LinearRing><coordinates>" +
                g.coordinates[0].join(" ") +
                "</coordinates></LinearRing></outerBoundaryIs></Polygon>") +
            "</Placemark>",
        ),
        "</Document></kml>",
      ]),
      base + ".kml",
    );
}
