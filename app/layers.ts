import JSZip from "jszip";
import shp from "shpjs";
import proj4 from "proj4";
import type { Reference } from "./model";

export function parseLayer(g: any, layer: string): Reference[] {
  if (
    g.type !== "FeatureCollection" ||
    !Array.isArray(g.features) ||
    (g.crs && !/(4326|CRS84)$/i.test(g.crs.properties?.name))
  )
    throw Error("Use GeoJSON WGS 84 en longitud y latitud");
  const validate = (locations: number[][], closed = false) => {
    if (
      !locations.length ||
      locations.some(
        ([x, y]) =>
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          x < -84 ||
          x > -66 ||
          y < -21 ||
          y > 1,
      )
    )
      throw Error("Coordenadas fuera de cobertura. Revise la proyección.");
    if (
      closed &&
      (locations.length < 4 ||
        locations[0][0] !== locations.at(-1)![0] ||
        locations[0][1] !== locations.at(-1)![1])
    )
      throw Error("El polígono debe estar cerrado");
    return locations;
  };
  return g.features.flatMap((f: any, i: number) => {
    if (!f.geometry) return [];
    const { type, coordinates } = f.geometry,
      props = f.properties || {};
    const uid = crypto.randomUUID();
    const label = Object.keys(props).find(
      (k) =>
        /^(nombre|name|nom_predio|predio_nom|cod_predio|codigo|uc|unidad_cat|id)$/i.test(
          k,
        ) && props[k] != null,
    );
    const name = String(label ? props[label] : "Entidad " + (i + 1));
    const simple = type.replace(/^Multi/, "");
    if (!["Point", "LineString", "Polygon"].includes(simple))
      throw Error("Use puntos, líneas o polígonos");
    return (type.startsWith("Multi") ? coordinates : [coordinates]).map(
      (coords: any) => {
        const parcel = simple === "Polygon";
        const locations = validate(
          parcel ? coords[0] : simple === "Point" ? [coords] : coords,
          parcel,
        );
        return {
          name,
          defaultName: name,
          attributes: Object.fromEntries(
            Object.entries(props)
              .filter(
                ([, v]) =>
                  v == null ||
                  ["string", "boolean", "number"].includes(typeof v),
              )
              .map(([k, v]) => [k, String(v ?? "")]),
          ),

          layer,
          uid,
          locations,
          holes: parcel
            ? coords.slice(1).map((ring: number[][]) => validate(ring, true))
            : [],
          parcel,
          subject: parcel && props.predio === true,
        };
      },
    );
  });
}
export async function loadLayers(files: File[], previous: Reference[]) {
  const result: Reference[] = [];
  const names = new Set(previous.map((r) => r.layer || "Referencias"));
  function add(label: string, geo: any) {
    let name = label,
      n = 2;
    while (names.has(name)) name = label + " (" + n++ + ")";
    names.add(name);
    const rows = parseLayer(geo, name);
    for (const row of rows) result.push(row);
  }
  const zip = new JSZip();
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) await zip.loadAsync(file);
    else if (/\.(geojson|json)$/i.test(file.name))
      add(file.name, JSON.parse(await file.text()));
    else zip.file(file.name, file);
  }
  const all = Object.values(zip.files).filter(
    (f) => !f.dir && !f.name.includes("__MACOSX"),
  );
  const shapes = all.filter((f) => /\.shp$/i.test(f.name));
  if (all.length && !shapes.length)
    throw Error("Seleccione el archivo SHP junto con sus complementos.");
  for (const file of shapes) {
    const base = file.name.slice(0, -4);
    const part = (ext: string) =>
      all.find((f) => f.name.toLowerCase() === base.toLowerCase() + "." + ext);
    const prj = (await part("prj")?.async("string"))?.trim();
    if (!prj || !part("dbf")) throw Error("Faltan DBF o PRJ para " + base);
    if (
      !/WGS[_ ]*(19)?84/i.test(prj) ||
      !(
        /^(GEOGCS|GEOGCRS)\s*\[/i.test(prj) ||
        (/PROJCS/i.test(prj) && /UTM[_ ]+Zone[_ ]*1[789]S/i.test(prj))
      )
    )
      throw Error("Se requiere PRJ WGS 84 geográfico o UTM 17S, 18S o 19S");
    proj4(prj);
    const geo = await shp({
      shp: await file.async("arraybuffer"),
      dbf: await part("dbf")!.async("arraybuffer"),
      prj,
      cpg: await part("cpg")?.async("string"),
    });
    add(base, geo);
  }
  if (!result.length) throw Error("No hay entidades para superponer");
  const subject = previous.some((r) => r.subject)
    ? undefined
    : result.find((r) => r.subject)?.uid;
  return previous.concat(
    result.map((r) => ({ ...r, subject: !!subject && r.uid === subject })),
  );
}
