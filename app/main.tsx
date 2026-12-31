import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { get, set, del, keys } from "idb-keyval";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Trees,
  LayoutDashboard,
  Users,
  LandPlot,
  Sprout,
  TreePine,
  Map,
  MapPinned,
  Files,
  BookOpen,
  History,
  Settings,
  Plus,
  ShieldCheck,
  ChevronRight,
  Menu,
  Download,
  Trash2,
  FileText,
  X,
  ArrowRight,
} from "lucide-react";
import {
  fields,
  blank,
  check,
  analyze,
  nearestBoundary,
  snapped,
  restored,
  audit,
  color,
  errors,
  review,
  kinds,
  nextCode,
  normalizeDocuments,
  label,
  ll,
  num,
  volume,
  xy,
  type Row,
  type Project,
} from "./model";
import { save, read, excel, spatial, dataURL, csv } from "./io";
import { consolidate, report } from "./pdf";
import { plan, titles } from "./plans";
import { ownerNames, registro, excel01, sections, checks } from "./registro";
import { Preview } from "./Preview";
import { loadLayers } from "./layers";
import { type Reference, visibleRefs, parcelStats, landArea } from "./model";
import catalog from "./ubigeo.json";
import "./style.css";
const tabs = [
  "Panel principal",
  "Titulares",
  "Predio",
  "Plantación",
  "Censo forestal",
  "Información geográfica",
  "Planos",
  "Documentos",
  "Vista previa y PDF",
  "Historial",
  "Configuración",
];
const guide = [
  ["", ""],
  [
    "¿Quién solicita el registro?",
    "Escribe el nombre tal como figura en el DNI. Puedes adjuntar el archivo ahora o en Documentos.",
  ],
  [
    "¿Dónde está el predio?",
    "El predio es el terreno completo. Usa el área de tu documento o carga su límite para calcularla.",
  ],
  [
    "¿Cómo se hizo la plantación?",
    "Indica el año de instalación, la distancia entre árboles y el uso previsto. Las especies y cantidades se toman del censo.",
  ],
  [
    "¿Qué árboles hay?",
    "Elige la zona UTM de tu levantamiento. Importa la lista o registra un árbol por fila. DAP significa diámetro a la altura del pecho.",
  ],
  [
    "¿Qué parte del terreno está plantada?",
    "Importa el límite de la plantación o escribe sus vértices en orden. El sistema une el último punto con el primero.",
  ],
  [
    "Revisa el plano integrado",
    "Comprueba la ubicación, el perímetro y los árboles. El plano se incluye automáticamente en el PDF.",
  ],
  [
    "Reúne los archivos pendientes",
    "Solo necesitas adjuntar los archivos pendientes. Puedes revisar y ordenar los que ya cargaste.",
  ],
  [
    "Revisa y descarga",
    "Comprueba los datos del Formato 01 y los anexos antes de generar el expediente foliado.",
  ],
];
const hints: Row = {
  DNI: "8 dígitos",
  Año: "Ej. 2022",
  Distanciamiento: "Ej. 3 × 3 m",
  Finalidad: "Ej. Producción",
  Condición: "Ej. Propietario",
  "Superficie predio (ha)": "Ej. 5.25",
  "Documento de propiedad o posesión": "Ej. Título de propiedad",
  Este: "Ej. 500000",
  Norte: "Ej. 8800000",
  "Volumen (m³)": "Se calcula con DAP y altura",
  Vertice: "Numeración automática",
};
const icons = [
  LayoutDashboard,
  Users,
  LandPlot,
  Sprout,
  TreePine,
  Map,
  MapPinned,
  Files,
  BookOpen,
  History,
  Settings,
];
const root = createRoot(document.getElementById("root")!);
function MapView({
  p,
  choose,
}: {
  p: Project;
  choose?: (index: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pick = useRef(choose);
  pick.current = choose;
  useEffect(() => {
    const map = L.map(ref.current!, {
      attributionControl: false,
      preferCanvas: true,
      maxZoom: 22,
      minZoom: 3,
    });
    const a = analyze(p),
      group = L.featureGroup().addTo(map);
    const point = (r: Row) => ll(xy(r), p.zone).reverse() as [number, number];
    const layers = L.featureGroup().addTo(map);
    const latlng = ([x, y]: number[]) => [y, x] as [number, number];
    const parcel = parcelStats(p);
    const items = p.references || [];
    const colors = Array.from(new Set(items.map((r) => r.layer)));
    items.forEach((r, i) => {
      if (r.hidden) return;
      const path = r.locations.map(latlng);
      const style = {
        color: r.subject
          ? "#3449a5"
          : ["#7b6b57", "#8f4988", "#357dab", "#a7682b"][
              colors.indexOf(r.layer) % 4
            ],
        weight: r.subject ? 3 : 1.5,
        fillOpacity: r.subject ? 0.18 : 0.07,
      };
      const layer = r.parcel
        ? L.polygon([path, ...(r.holes || []).map((h) => h.map(latlng))], style)
        : path.length === 1
          ? L.circleMarker(path[0], { ...style, radius: 5 })
          : L.polyline(path, style);
      const title = document.createElement("span");
      title.textContent =
        (r.name || "Referencia") +
        (choose && r.parcel ? " · Seleccionar predio" : "");
      layer.addTo(layers);
      if (r.labelField && r.name) {
        title.textContent = r.name;
        layer.bindTooltip(title, {
          permanent: true,
          direction: "center",
          className: "parcel-label",
          interactive: false,
        });
      } else if (r.labelField !== "" || (choose && r.parcel)) {
        if (r.labelField === "") title.textContent = "Seleccionar predio";
        layer.bindTooltip(title);
      }
      if (choose && r.parcel) layer.on("click", () => pick.current?.(i));
    });
    if (parcel) {
      L.circleMarker(latlng(parcel.position), {
        radius: 7,
        color: "#fff",
        fillColor: "#3044a8",
        fillOpacity: 1,
      })
        .bindTooltip("Centroide del predio", {
          permanent: true,
          direction: "bottom",
        })
        .addTo(group);
      items
        .filter((r) => r.subject && !r.hidden)
        .forEach((r) =>
          L.polyline(r.locations.map(latlng), {
            interactive: false,
            weight: 2,
            color: "#3449a5",
          }).addTo(group),
        );
    }
    if (a.ok)
      L.polygon(p.points.map(point), {
        color: "#147755",
        interactive: false,
        fillOpacity: 0.16,
      }).addTo(group);
    for (const v of [...p.points, ...p.trees]) {
      const el = document.createElement("span");
      el.textContent = v.Código || v.Vertice;
      L.circleMarker(point(v), {
        radius: 5,
        color: "white",
        weight: 1.5,
        fillColor: a.outside.includes(v)
          ? "#c32f24"
          : v.Código
            ? color(a.species.indexOf(v["Nombre común"]))
            : "#164439",
        fillOpacity: 1,
      })
        .bindTooltip(el, { permanent: true, direction: "right" })
        .addTo(group);
    }
    const all = layers.getBounds().extend(group.getBounds());
    if (choose && all.isValid()) {
      const ctl = new L.Control({ position: "topright" });
      ctl.onAdd = () => {
        const el = L.DomUtil.create("button");
        el.textContent = "Ver todas las capas";
        L.DomEvent.disableClickPropagation(el);
        el.onclick = () =>
          map.fitBounds(all, { padding: [20, 20], maxZoom: 19 });
        return el;
      };
      ctl.addTo(map);
    }
    if (group.getBounds().isValid())
      map.fitBounds(group.getBounds(), { padding: [42, 42], maxZoom: 19 });
    else if (all.isValid())
      map.fitBounds(all, { padding: [20, 20], maxZoom: 19 });
    else map.setView([-10, -75], 5);
    return () => {
      map.remove();
    };
  }, [p.points, p.trees, p.zone, p.references]);
  return (
    <div className="map">
      <div ref={ref} />
      {!p.points.length && !p.trees.length && !visibleRefs(p).length && (
        <strong>
          Agrega vértices o importa una capa para visualizar el mapa
        </strong>
      )}
      <small>WGS 84 · UTM {p.zone}S</small>
    </div>
  );
}
const ubigeo = catalog as Record<string, Record<string, string[]>>;
const norm = (v: string) =>
  String(v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();
function locationInput(k: string, row: Row, change: (r: Row) => void) {
  const found = k.match(/^(Departamento|Provincia|Distrito)(.*)$/);
  if (!found) return null;
  const keys = ["Departamento", "Provincia", "Distrito"].map(
    (v) => v + found[2],
  );
  const i = keys.indexOf(k);
  const match = (opts: string[], v: string) =>
    opts.find((s) => norm(s) === norm(v)) || "";
  const departments = Object.keys(ubigeo),
    provinces = ubigeo[match(departments, row[keys[0]])] || {};
  const names = Object.keys(provinces);
  const options = [
    departments,
    names,
    provinces[match(names, row[keys[1]])] || [],
  ][i];
  const value = match(options, row[k]) || row[k] || "";
  return (
    <select
      disabled={!options.length}
      value={value}
      onChange={(e) => {
        const next = { ...row, [k]: e.target.value };
        for (const sub of keys.slice(i + 1)) next[sub] = "";
        change(next);
      }}
    >
      <option value="">Seleccionar</option>
      {!!value && !options.includes(value) && (
        <option value={value}>{value} (guardado)</option>
      )}
      {options.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
const suggestions: Record<string, string[]> = {
  Condición: ["Propietario", "Posesionario", "Copropietario"],
  Finalidad: ["Producción", "Protección", "Restauración"],
  "Documento de propiedad o posesión": [
    "Título de propiedad",
    "Constancia de posesión",
    "Partida registral",
  ],
  "Tipo vegetativo": ["Árbol", "Arbusto", "Palmera"],
  Estado: ["Sano", "Seco", "Aprovechable"],
};
function Form({
  names,
  row,
  change,
  defaults = {},
  required = [],
}: {
  defaults?: Row;
  required?: string[];
  names: string[];
  row: Row;
  change: (r: Row) => void;
}) {
  return (
    <div className="grid">
      {names.map((k) => (
        <label key={k} className={required.includes(k) ? "needed" : ""}>
          {k}
          {locationInput(k, row, change) ?? (
            <input
              placeholder={defaults[k] || hints[k]}
              list={
                suggestions[k]
                  ? "sug-" + Object.keys(suggestions).indexOf(k)
                  : undefined
              }
              inputMode={
                ["DNI", "RUC", "Teléfono", "Año"].includes(k)
                  ? "numeric"
                  : undefined
              }
              maxLength={k === "DNI" ? 8 : k === "RUC" ? 11 : undefined}
              value={row[k] || ""}
              onChange={(e) => change({ ...row, [k]: e.target.value })}
            />
          )}
        </label>
      ))}
    </div>
  );
}
function Upload({
  accept,
  run,
  children,
}: {
  accept: string;
  run: (f: File) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="button">
      {children}
      <input
        hidden
        type="file"
        accept={accept}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) run(f);
        }}
      />
    </label>
  );
}
function App({ initial }: { initial: Project }) {
  const [p, update] = useState(() => normalizeDocuments(initial)),
    [tab, select] = useState(0),
    [status, state] = useState("Guardando…"),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [menu, toggle] = useState(false),
    [query, search] = useState(""),
    [species, filter] = useState(""),
    [draft, edit] = useState<Row>({}),
    [index, at] = useState(-1),
    [history, list] = useState<Project[]>([]),
    [preview, view] = useState(""),
    [sheet, showSheet] = useState(""),
    [paste, input] = useState(""),
    [repeatSpecies, repeat] = useState(false);
  const a = analyze(p),
    issues = review(p, a),
    tree = tab === 4,
    records = tree ? p.trees : p.points,
    h = fields[tree ? 3 : 4].filter((k) => !tree || k !== "Observaciones");
  useEffect(() => {
    let alive = true;
    state("Guardando…");
    set("case:" + p.id, p)
      .then(() => set("current", p.id))
      .then(() => {
        if (alive) state("Guardado local");
      })
      .catch(() => state("Error al guardar · exporta una copia"));
    return () => {
      alive = false;
    };
  }, [p]);
  useEffect(() => {
    if (tab === 9)
      keys().then(async (ids) =>
        list(
          (
            await Promise.all(
              ids
                .filter((k) => String(k).startsWith("case:"))
                .map((k) => get<Project>(k)),
            )
          )
            .filter(Boolean)
            .sort((x, y) => y!.updated - x!.updated) as Project[],
        ),
      );
  }, [tab, p]);
  const dirtyRow = useRef(false);
  function writeDraft(row: Row) {
    dirtyRow.current = true;
    edit(row);
  }
  function leaveRows() {
    if (
      (tab === 4 || tab === 5) &&
      (dirtyRow.current || paste.trim()) &&
      !confirm(
        "Tienes una fila o tabla sin guardar. Aceptar descarta los cambios. Para conservarlos, cancela y pulsa Guardar fila o Incorporar filas.",
      )
    )
      return false;
    dirtyRow.current = false;
    return true;
  }
  function go(n: number) {
    if (!leaveRows()) return;
    if (n === 1 && !p.owners.length)
      patch({ owners: [{ id: crypto.randomUUID() }] });
    select(n);
    toggle(false);
    search("");
    filter("");
    edit({});
    at(-1);
    input("");
    warn("");
    repeat(false);
    window.scrollTo(0, 0);
  }
  function patch(o: Partial<Project>) {
    const next = { ...p, ...o, updated: Date.now() };
    if (
      o.land &&
      (!p.name.trim() ||
        p.name === "Nuevo expediente" ||
        p.name === p.land.Predio)
    )
      next.name = o.land.Predio || "Nuevo expediente";
    if (o.trees || o.plant)
      next.plant = {
        ...next.plant,
        Individuos: String(next.trees.length),
        Especies: [...new Set(next.trees.map((t) => t["Nombre común"]))].join(
          ", ",
        ),
      };
    update(next);
    warn("");
  }
  async function run(fn: () => unknown) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      console.error(e);
      warn(String(e));
    } finally {
      wait(false);
    }
  }
  async function fresh() {
    if (!leaveRows()) return;
    const config = await get("profile");
    update({
      ...blank({
        ...config?.profile,
        Fecha: new Date().toLocaleDateString("es-PE"),
      }),
      owners: [{ id: crypto.randomUUID() }],
      logo: config?.logo || "",
    });
    select(1);
    toggle(false);
    search("");
    filter("");
    edit({});
    at(-1);
    input("");
    warn("");
    repeat(false);
    window.scrollTo(0, 0);
  }
  function changeRows(next: Row[]) {
    if (
      !tree &&
      next.length > 3 &&
      String(xy(next[0])) === String(xy(next.at(-1)!))
    )
      next = next.slice(0, -1);
    const msg = check(next, p.zone, tree);
    if (msg) throw Error(msg);
    dirtyRow.current = false;
    patch(tree ? { trees: next } : { points: next });
    at(-1);
    edit({});
    input("");
  }
  function add(batch: Row[]) {
    if (!batch.length) throw Error("Archivo vacío o capa incompatible");
    changeRows(records.concat(batch));
  }
  const zone = (
    <label>
      WGS 84 · Zona UTM
      <select
        disabled={!!(p.points.length + p.trees.length)}
        value={p.zone}
        onChange={(e) => patch({ zone: e.target.value })}
      >
        {["17", "18", "19"].map((z) => (
          <option value={z} key={z}>
            {z}S
          </option>
        ))}
      </select>
    </label>
  );
  const profile = (
    <>
      <Form
        names={fields[5]}
        row={p.profile}
        change={(profile) => patch({ profile })}
      />
      <div className="bar">
        <Upload
          accept="image/png,image/jpeg"
          run={(f) => run(async () => patch({ logo: await dataURL(f) }))}
        >
          Cargar logotipo
        </Upload>
        {p.logo && (
          <button onClick={() => patch({ logo: "" })}>Quitar logo</button>
        )}
        <button
          onClick={() =>
            run(async () => {
              await set("profile", {
                profile: {
                  ...p.profile,
                  Fecha: new Date().toLocaleDateString("es-PE"),
                },
                logo: p.logo,
              });
              alert("Perfil guardado en este dispositivo");
            })
          }
        >
          Guardar perfil para futuros expedientes
        </button>
      </div>
    </>
  );
  function show(blob: Blob) {
    view(URL.createObjectURL(blob));
  }
  const summary = (
    <div className="bar">
      {a.summary.map(([s, n], i) => (
        <span key={s}>
          <b style={{ color: color(i) }}>●</b> {s} · {n}
        </span>
      ))}
    </div>
  );
  const selectParcel = (idx: number) => {
    const target = p.references?.[idx];
    const references = p.references.map((r, i) => ({
      ...r,
      subject:
        !!target && (idx === i || (!!target.uid && target.uid === r.uid)),
    }));
    if (target && !parcelStats({ ...p, references })) {
      warn("El predio no tiene un polígono válido para calcular el centroide.");
      return;
    }
    patch({ references });
  };
  const references = p.references || [];
  const layerNames = Array.from(
    new Set(references.map((r) => r.layer || "Referencias")),
  );
  const parcel = parcelStats(p);
  const areas = (
    <div className="layers">
      <strong>
        Área del predio · {landArea(p) ? landArea(p) + " ha" : "Sin registrar"}
      </strong>
      {parcel && (
        <p>
          Área del polígono del predio: {parcel.ha} ha · Centroide UTM {p.zone}S
          · E {parcel.center[0].toFixed(3)} / N {parcel.center[1].toFixed(3)}
        </p>
      )}
      {parcel &&
        p.land[fields[1][6]] &&
        Math.abs(num(p.land[fields[1][6]]) - Number(parcel.ha)) > 0.00005 && (
          <p className="alert">
            La superficie declarada difiere del polígono. Se usa la declarada en
            el formato y el plano.
          </p>
        )}
      <strong style={{ display: "block" }}>
        Área de plantación ·{" "}
        {a.ok ? a.ha + " ha · " + a.area.toFixed(2) + " m²" : "Sin delimitar"}
      </strong>
      {a.ok && <span>Perímetro de plantación · {a.length.toFixed(2)} m</span>}
    </div>
  );
  const layers = (
    <div className="layers">
      <h3>Capas de referencia</h3>
      <p>
        Agrega un ZIP con SHP, DBF, SHX y PRJ, selecciona los archivos juntos o
        carga GeoJSON. Las capas visibles también se incluyen en el plano.
      </p>
      {[true, false].map((direct) => (
        <label key={String(direct)} className="button">
          {direct ? "Cargar predio" : "Superponer capas"}
          <input
            hidden
            multiple
            type="file"
            accept=".shp,.shx,.prj,.cpg,.dbf,.zip,.geojson,.json"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              if (files.length)
                run(async () => {
                  const loaded = await loadLayers(files, references);
                  if (!direct) {
                    patch({ references: loaded });
                    return;
                  }
                  const parcels = loaded
                    .slice(references.length)
                    .filter((r) => r.parcel);
                  const ids = new Set(parcels.map((r) => r.uid));
                  if (!ids.size)
                    throw Error(
                      "El archivo del predio debe contener polígonos.",
                    );
                  const chosen = ids.size === 1 ? parcels[0].uid : undefined;
                  const next = loaded.map((r) => ({
                    ...r,
                    subject: !!chosen && chosen === r.uid,
                  }));
                  if (chosen && !parcelStats({ ...p, references: next }))
                    throw Error("Polígono del predio inválido.");
                  patch({ references: next });
                  if (!chosen)
                    warn(
                      "Se encontraron varios predios. Elige el predio principal en el selector o en el mapa.",
                    );
                });
            }}
          />
        </label>
      ))}
      <p>
        Cargar predio selecciona automáticamente una parcela única. Si hay
        varias, elige una en Predio principal. Para añadir colindantes usa
        Superponer capas.
      </p>
      {layerNames.map((name) => {
        const matches = (r: Reference) => (r.layer || "Referencias") === name;
        const features = references.filter(matches);
        const keys = Array.from(
          new Set(features.flatMap((r) => Object.keys(r.attributes || {}))),
        ).filter(Boolean);
        return (
          <div key={name} className="bar item">
            <label>
              <input
                type="checkbox"
                checked={!features[0].hidden}
                onChange={(e) =>
                  patch({
                    references: references.map((r) =>
                      matches(r)
                        ? {
                            ...r,
                            hidden: !e.target.checked,
                            subject: e.target.checked && r.subject,
                          }
                        : r,
                    ),
                  })
                }
              />
              {name} · {features.length}
            </label>
            <label>
              Etiqueta de {name}
              <select
                value={
                  features[0].labelField === undefined
                    ? "auto"
                    : features[0].labelField === ""
                      ? "none"
                      : "field:" + features[0].labelField
                }
                onChange={(e) => {
                  const val = e.target.value,
                    field =
                      val === "auto"
                        ? undefined
                        : val === "none"
                          ? ""
                          : val.slice(6);
                  patch({
                    references: references.map((r) => {
                      if (!matches(r)) return r;
                      const defaultName = r.defaultName ?? r.name;
                      return {
                        ...r,
                        defaultName,
                        labelField: field,
                        name:
                          field === undefined
                            ? defaultName
                            : field &&
                                r.attributes &&
                                Object.hasOwn(r.attributes, field)
                              ? r.attributes[field]
                              : "",
                      };
                    }),
                  });
                }}
              >
                <option value="auto">Automática</option>
                <option value="none">Sin etiqueta</option>
                {keys.map((k) => (
                  <option key={k} value={"field:" + k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() =>
                patch({ references: references.filter((r) => !matches(r)) })
              }
            >
              Retirar capa
            </button>
          </div>
        );
      })}
      {references.some((r) => r.parcel && !r.hidden) && (
        <label>
          Predio principal
          <select
            value={references.findIndex((r) => r.subject)}
            onChange={(e) => selectParcel(Number(e.target.value))}
          >
            <option value="-1">Seleccionar en el mapa o aquí</option>
            {references.map(
              (r, i) =>
                r.parcel &&
                !r.hidden &&
                (!i || !r.uid || references[i - 1].uid !== r.uid) && (
                  <option key={i} value={i}>
                    {r.name || r.defaultName || "Parcela " + (i + 1)} ·{" "}
                    {r.layer || "Referencias"}
                  </option>
                ),
            )}
          </select>
        </label>
      )}
      {!parcel && (
        <p>
          Selecciona el polígono del predio para calcular su área y centroide.
        </p>
      )}
    </div>
  );

  const indicators = Array.from(
    { length: 7 },
    (_, i) =>
      !issues.some((v) => v.step === i + 1) &&
      (i !== 5 || (a.ok && !!p.trees.length && !a.outside.length)) &&
      (i !== 6 || !!p.owners.length),
  );
  const pending = issues.filter((v) => v.step === tab);
  const derived = ownerNames(p);
  const previousTree = p.trees.at(-1);
  const suggestedCode =
    tree && index < 0 ? nextCode(p.trees, previousTree?.Código || "") : "";
  const stepLinks = (items: typeof issues) => (
    <div className="fixes">
      {items.map(({ step, message }, i) => (
        <button key={i} onClick={() => go(step)}>
          <span>{message}</span>
          <b>{tabs[step]} ›</b>
        </button>
      ))}
    </div>
  );
  const progress = indicators.filter(Boolean).length;
  const adjusted = p.trees.filter((t) => t.originalE);
  function align(list: Row[], undo = false) {
    const chosen = new Set(list);
    const farthest = list.reduce(
      (d, t) => Math.max(d, nearestBoundary(xy(t), a.ring).distance),
      0,
    );
    if (
      !confirm(
        undo
          ? "¿Restaurar las coordenadas originales de " +
              list.length +
              " árbol(es)?"
          : "Se moverán " +
              list.length +
              " árbol(es) al límite más cercano. Distancia máxima: " +
              farthest.toFixed(3) +
              " m. El ajuste se aplicará al censo, mapas y exportaciones. Verifica la medición de campo. ¿Continuar?",
      )
    )
      return;
    const trees = p.trees.map((t) =>
      !chosen.has(t) ? t : undo ? restored(t) : snapped(t, a.ring),
    );
    const msg = check(trees, p.zone, true);
    if (msg) {
      warn(msg);
      return;
    }
    patch({ trees });
    at(-1);
    edit({});
  }
  const warning = (
    <>
      {!!a.outside.length && (
        <div className="alert">
          <h3>Árboles fuera del perímetro ({a.outside.length})</h3>
          <p>
            Revisa la distancia antes de corregir. El límite cuenta como
            interior. Se conservan las coordenadas originales.
          </p>
          <div className="scroll">
            {a.outside.map((t) => {
              const q = nearestBoundary(xy(t), a.ring);
              return (
                <div className="bar item" key={t.Código}>
                  <strong>
                    {t.Código} · {q.distance.toFixed(3)} m
                  </strong>
                  <span>
                    {p.points[q.side].Vertice} –{" "}
                    {p.points[(q.side + 1) % p.points.length].Vertice} · E{" "}
                    {q.east.toFixed(3)} / N {q.north.toFixed(3)}
                  </span>
                  <button onClick={() => align([t])}>Alinear al límite</button>
                </div>
              );
            })}
          </div>
          {a.outside.length > 1 && (
            <button onClick={() => align(a.outside)}>
              Alinear todos al límite
            </button>
          )}
        </div>
      )}
      {!!adjusted.length && (
        <details>
          <summary>
            Coordenadas ajustadas ({adjusted.length}) · Revisar o deshacer
          </summary>
          <p>
            El historial queda en el expediente local. El censo exporta las
            coordenadas vigentes.
          </p>
          {audit(p).map(([code, x, y, u, v, d], i) => (
            <div key={code} className="bar item">
              <b>
                {code} · {d} m
              </b>
              <span>
                {x}, {y} → {u}, {v}
              </span>
              <button onClick={() => align([adjusted[i]], true)}>
                Restaurar original
              </button>
            </div>
          ))}
          {adjusted.length > 1 && (
            <button onClick={() => align(adjusted, true)}>
              Restaurar todos
            </button>
          )}
        </details>
      )}
    </>
  );
  const uploadFor = (kind: string) => {
    const attached = p.docs.some((d) => d.kind === kind);
    const dni = kind.startsWith("DNI · ");
    if (dni && attached)
      return <button onClick={() => go(7)}>✓ DNI adjunto · Revisar</button>;
    return (
      <Upload
        accept=".pdf,.jpg,.jpeg,.png"
        run={(f) =>
          run(async () => {
            const data = await dataURL(f);
            patch({
              docs: [...p.docs, { file: f.name, kind, data, rotation: 0 }].sort(
                (a, b) =>
                  Number(a.kind.includes(" · ")) -
                  Number(b.kind.includes(" · ")),
              ),
            });
          })
        }
      >
        {dni
          ? "Adjuntar DNI"
          : attached
            ? "Agregar otro documento"
            : "Adjuntar sustento"}
      </Upload>
    );
  };
  const docs = (k: string) =>
    p.docs.map(
      (d, i) =>
        d.kind === k && (
          <div key={i} className="bar item">
            <strong>
              {d.file} · {d.rotation}°
            </strong>
            <button onClick={() => view(d.data)}>Ver original</button>
            <Upload
              accept=".pdf,.jpg,.jpeg,.png"
              run={(f) =>
                run(async () => {
                  const data = await dataURL(f);
                  patch({
                    originals: [
                      ...(p.originals || []),
                      { file: d.file, data: d.data },
                    ],
                    docs: p.docs.map((v, j) =>
                      i === j ? { ...d, data, file: f.name, rotation: 0 } : v,
                    ),
                  });
                })
              }
            >
              Reemplazar
            </Upload>
            <button
              onClick={() =>
                patch({
                  docs: p.docs.map((v, j) =>
                    j === i ? { ...v, rotation: (v.rotation + 90) % 360 } : v,
                  ),
                })
              }
            >
              Girar 90°
            </button>
            {[-1, 1].map((dir) => (
              <button
                key={dir}
                disabled={
                  !p.docs[i + dir] ||
                  p.docs[i + dir].kind.includes(" · ") !== k.includes(" · ")
                }
                onClick={() => {
                  const docs = p.docs.slice();
                  docs.splice(i, 1);
                  docs.splice(i + dir, 0, d);
                  patch({ docs });
                }}
              >
                {dir < 0 ? "↑" : "↓"}
              </button>
            ))}
            <button
              onClick={() => {
                if (confirm("¿Retirar documento?"))
                  patch({
                    originals: [
                      ...(p.originals || []),
                      { file: d.file, data: d.data },
                    ],
                    docs: p.docs.filter((_, j) => i !== j),
                  });
              }}
            >
              Eliminar
            </button>
          </div>
        ),
    );
  return (
    <>
      {Object.values(suggestions).map((options, i) => (
        <datalist key={i} id={"sug-" + i}>
          {options.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      ))}
      <aside className={menu ? "open" : ""}>
        <div className="brand">
          <Trees size={36} />
          <div>
            SISPLAN<small>FORESTAL</small>
          </div>
        </div>
        <button className="new" onClick={fresh}>
          <Plus /> Nuevo expediente
        </button>
        {tabs.map((s, i) => {
          const Icon = icons[i];
          return (
            <React.Fragment key={s}>
              {[1, 6, 9].includes(i) && (
                <small>
                  {i === 1 ? "Registro" : i === 6 ? "Expediente" : "Sistema"}
                </small>
              )}
              <button
                className={i === tab ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {s}
              </button>
            </React.Fragment>
          );
        })}
      </aside>
      {menu && <div className="shade" onClick={() => toggle(false)} />}
      <main>
        <header>
          <button className="mobile" onClick={() => toggle(true)}>
            <Menu aria-label="Abrir menú" />
          </button>
          <span>Expedientes</span>
          <ChevronRight />
          <strong>{p.name}</strong>
          <em>
            <ShieldCheck />
            {status}
          </em>
        </header>
        <article>
          <div className="bar heading">
            <h1>{tabs[tab]}</h1>
            <button
              onClick={() =>
                save(new Blob([JSON.stringify(p)]), "expediente.sisplan")
              }
            >
              <Download /> Crear copia
            </button>
          </div>
          {tab >= 1 && tab <= 8 && (
            <section className="guide">
              <div className="trail">
                {guide.slice(1).map(([title], i) => (
                  <button
                    key={title}
                    aria-label={"Paso " + (i + 1) + " · " + tabs[i + 1]}
                    title={tabs[i + 1]}
                    className={
                      tab === i + 1 ? "here" : indicators[i] ? "done" : ""
                    }
                    onClick={() => go(i + 1)}
                  />
                ))}
              </div>
              <small>PASO {tab} DE 8</small>
              <h2>{guide[tab][0]}</h2>
              <p>{guide[tab][1]}</p>
              {tab <= 5 && (
                <span className="note">* Datos necesarios para este paso</span>
              )}
            </section>
          )}
          {error && (
            <div className="alert sticky" role="alert">
              {error}
              <button onClick={() => warn("")}>
                <X />
              </button>
            </div>
          )}
          {tab === 0 && (
            <>
              <section className="hero">
                <div>
                  <small>Expediente activo</small>
                  <h2>{p.name}</h2>
                  <p>
                    {progress === 7
                      ? "Revisa el formato y descarga el PDF."
                      : guide[indicators.indexOf(false) + 1][0]}
                  </p>
                  <button
                    onClick={() =>
                      go(
                        progress === 7
                          ? 8
                          : indicators.findIndex((x) => !x) + 1,
                      )
                    }
                  >
                    {progress ? "Continuar registro" : "Comenzar registro"}
                    <ArrowRight />
                  </button>
                </div>
                <div
                  className="ring"
                  style={{
                    background:
                      "conic-gradient(#c9ef8d " +
                      (progress / 7) * 100 +
                      "%,#ffffff30 0)",
                  }}
                >
                  <strong>
                    {Math.round((progress / 7) * 100)}%<small>Avance</small>
                  </strong>
                </div>
              </section>
              <div className="metrics">
                {[
                  [LandPlot, "Área plantada", a.ok ? a.ha + " ha" : "—", 5],
                  [TreePine, "Árboles", p.trees.length, 4],
                  [Sprout, "Especies", a.species.length, 4],
                  [Files, "Documentos", p.docs.length, 7],
                ].map(([Icon, s, v, n]: any) => (
                  <button key={s} onClick={() => go(n)}>
                    <Icon />
                    <div>
                      {s}
                      <strong>{v}</strong>
                    </div>
                  </button>
                ))}
              </div>
              <div className="split">
                <section>
                  <h2>Progreso del registro</h2>
                  {indicators.map((v, i) => (
                    <button key={i} className="step" onClick={() => go(i + 1)}>
                      <b>{v ? "✓" : i + 1}</b>
                      <span>
                        {tabs[i + 1]}
                        <small>
                          {v
                            ? "Listo"
                            : issues.find((v) => v.step === i + 1)?.message ||
                              (i === 5
                                ? "Revisa el censo y el perímetro"
                                : "Registra al titular")}
                        </small>
                      </span>
                      <ChevronRight />
                    </button>
                  ))}
                  <button className="step" onClick={() => go(8)}>
                    <b>8</b>
                    <span>
                      Vista previa y PDF
                      <small>
                        {issues.length
                          ? "Revisar pendientes"
                          : "Revisar el formato y descargar"}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                </section>
                <section>
                  {!p.points.length && !p.trees.length ? (
                    <>
                      <h2>Antes de empezar</h2>
                      <p>
                        Ten a mano el DNI, el documento del terreno y las
                        coordenadas de la plantación y de los árboles.
                      </p>
                      <p>
                        El avance se guarda en este navegador. Usa «Crear copia»
                        para llevarlo a otro equipo.
                      </p>
                      <button onClick={() => go(9)}>
                        Abrir o recuperar un expediente
                      </button>
                    </>
                  ) : (
                    <>
                      <h2>Cartografía</h2>
                      <MapView p={p} />
                    </>
                  )}
                  <button onClick={() => go(5)}>
                    Abrir mapa <ArrowRight />
                  </button>
                </section>
              </div>
            </>
          )}
          {[1, 2, 3].includes(tab) && (
            <section>
              {tab === 2 && (
                <details>
                  <summary>Nombre del proyecto · {p.name}</summary>
                  <p>
                    Se usa el nombre del predio. Si deseas otro nombre,
                    escríbelo aquí.
                  </p>
                  <input
                    aria-label="Nombre del proyecto"
                    value={p.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </details>
              )}
              {tab === 1 ? (
                <>
                  {p.owners.map((o, i) => (
                    <section key={o.id}>
                      <h2>Titular {i + 1}</h2>
                      <Form
                        required={["Nombres y apellidos", "DNI"]}
                        names={fields[0].filter(
                          (k) => k !== "RUC" && k !== "Correo",
                        )}
                        row={o}
                        change={(r) =>
                          patch({
                            owners: p.owners.map((v, j) => (j === i ? r : v)),
                          })
                        }
                      />
                      <label className="bar">
                        <input
                          type="checkbox"
                          checked={o.casado === "sí"}
                          onChange={(e) =>
                            patch({
                              owners: p.owners.map((v, j) =>
                                i === j
                                  ? {
                                      ...v,
                                      casado: e.target.checked ? "sí" : "",
                                    }
                                  : v,
                              ),
                            })
                          }
                        />
                        Casado/a · Dos recuadros de firma en el plano
                      </label>
                      <details>
                        <summary>RUC y correo electrónico</summary>
                        <Form
                          names={["RUC", "Correo"]}
                          row={o}
                          change={(r) =>
                            patch({
                              owners: p.owners.map((v, j) => (j === i ? r : v)),
                            })
                          }
                        />
                      </details>
                      <div className="bar">
                        {uploadFor("DNI · " + o.id)}
                        {i > 0 && (
                          <button
                            onClick={() =>
                              patch({
                                owners: p.owners.map((v, j) =>
                                  j === i
                                    ? {
                                        ...v,
                                        Domicilio:
                                          v.Domicilio || p.owners[0].Domicilio,
                                        Teléfono:
                                          v.Teléfono || p.owners[0].Teléfono,
                                        Correo: v.Correo || p.owners[0].Correo,
                                      }
                                    : v,
                                ),
                              })
                            }
                          >
                            Usar contacto del primer titular
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (confirm("¿Quitar titular y sus adjuntos?"))
                              patch({
                                owners: p.owners.filter((v) => v !== o),
                                docs: p.docs.filter(
                                  (d) => !d.kind.endsWith(o.id),
                                ),
                              });
                          }}
                        >
                          Quitar titular
                        </button>
                      </div>
                    </section>
                  ))}
                  <button
                    onClick={() =>
                      patch({
                        owners: [...p.owners, { id: crypto.randomUUID() }],
                      })
                    }
                  >
                    <Plus />
                    Agregar titular
                  </button>
                </>
              ) : (
                <>
                  {tab === 2 ? (
                    <>
                      <Form
                        names={fields[1].slice(0, 4)}
                        required={fields[1].slice(0, 4)}
                        row={p.land}
                        change={(land) => patch({ land })}
                      />
                      <h3>Superficie y sustento</h3>
                      <Form
                        names={[fields[1][7], fields[1][6]]}
                        required={
                          parcel ? [fields[1][7]] : [fields[1][7], fields[1][6]]
                        }
                        defaults={
                          parcel
                            ? {
                                [fields[1][6]]:
                                  parcel.ha + " · Calculada del predio",
                              }
                            : {}
                        }
                        row={p.land}
                        change={(land) => patch({ land })}
                      />
                      {parcel && (
                        <p>
                          Deja el área vacía para usar el cálculo del polígono.
                          Si escribes un valor, se usará el declarado.
                        </p>
                      )}
                      <details>
                        <summary>
                          Calcular el área desde un archivo del predio
                        </summary>
                        {layers}
                      </details>
                      <details>
                        <summary>
                          Centro poblado, sector y observaciones
                        </summary>
                        <Form
                          names={["Centro poblado", "Sector", "Observaciones"]}
                          row={p.land}
                          change={(land) => patch({ land })}
                        />
                      </details>
                      {areas}
                    </>
                  ) : (
                    <>
                      <Form
                        names={["Año", "Distanciamiento", "Finalidad"]}
                        required={["Año", "Distanciamiento", "Finalidad"]}
                        row={p.plant}
                        change={(plant) => patch({ plant })}
                      />
                      <details>
                        <summary>Observaciones de la plantación</summary>
                        <Form
                          names={["Observaciones"]}
                          row={p.plant}
                          change={(plant) => patch({ plant })}
                        />
                      </details>
                    </>
                  )}
                  {tab === 3 && (
                    <>
                      <h3>Datos del censo · {p.trees.length} individuos</h3>
                      {summary}
                    </>
                  )}
                </>
              )}
            </section>
          )}
          {[4, 5].includes(tab) && (
            <>
              <section>
                <div className="bar">
                  {zone}
                  <Upload
                    accept=".xlsx,.csv,.txt,.zip,.kml,.kmz,.geojson,.json"
                    run={(f) =>
                      run(async () => {
                        if (
                          confirm(
                            "¿Confirma WGS84, zona " +
                              p.zone +
                              "S para UTM o longitud/latitud WGS84 para datos geográficos?",
                          )
                        )
                          add(await read(f, tree, p.zone));
                      })
                    }
                  >
                    {tree ? "Importar censo" : "Importar límite de plantación"}
                  </Upload>
                  <button onClick={() => run(() => excel(p, tree, true))}>
                    Plantilla Excel
                  </button>
                </div>
                <p>
                  XLSX, CSV, SHP en ZIP con PRJ, KML, KMZ o GeoJSON. La zona
                  queda fija al ingresar coordenadas.
                </p>

                {summary}
                <details
                  open={
                    index >= 0 || !records.length || (tree && repeatSpecies)
                  }
                >
                  <summary>
                    {index < 0
                      ? "Añadir registro"
                      : "Editar fila " + (index + 1)}
                  </summary>
                  {tree && index < 0 && (
                    <div className="bar quick">
                      <label>
                        <input
                          type="checkbox"
                          checked={repeatSpecies}
                          onChange={(e) => repeat(e.target.checked)}
                        />{" "}
                        Repetir especie y avanzar código al guardar
                      </label>
                      <span>
                        Si dejas el código vacío se usará {suggestedCode}.
                      </span>
                    </div>
                  )}
                  <Form
                    names={
                      tree
                        ? [
                            "Código",
                            "Nombre común",
                            "Este",
                            "Norte",
                            "Nombre científico",
                            "DAP (cm)",
                            "Altura comercial (m)",
                            "Altura total (m)",
                            "Estado",
                          ]
                        : ["Este", "Norte", "Vertice"]
                    }
                    required={
                      tree
                        ? ["Nombre común", "Este", "Norte"]
                        : ["Este", "Norte"]
                    }
                    defaults={{ Código: suggestedCode }}
                    row={draft}
                    change={writeDraft}
                  />
                  <details
                    open={
                      !!(tree
                        ? draft["Volumen (m³)"]
                        : draft.Titular || draft.Observaciones)
                    }
                  >
                    <summary>
                      {tree
                        ? "Indicar un volumen medido en lugar del calculado"
                        : "Titular específico y observaciones del vértice"}
                    </summary>
                    <Form
                      names={
                        tree ? ["Volumen (m³)"] : ["Titular", "Observaciones"]
                      }
                      row={draft}
                      change={writeDraft}
                    />
                  </details>
                  <div className="bar">
                    <button
                      className="primary"
                      onClick={() =>
                        run(() => {
                          const row = tree
                            ? {
                                ...draft,
                                Código: draft.Código || suggestedCode,
                                Zona: p.zone + "S",
                              }
                            : {
                                ...draft,
                                Vertice:
                                  draft.Vertice || "V" + (records.length + 1),
                              };
                          changeRows(
                            index < 0
                              ? [...records, row]
                              : records.map((v, j) => (j === index ? row : v)),
                          );
                          if (tree && index < 0 && repeatSpecies)
                            edit({
                              "Nombre común": draft["Nombre común"],
                              "Nombre científico":
                                draft["Nombre científico"] || "",
                              Código: nextCode(
                                [...p.trees, draft],
                                draft.Código || suggestedCode,
                              ),
                            });
                        })
                      }
                    >
                      Guardar fila
                    </button>
                    <button
                      onClick={() => {
                        dirtyRow.current = false;
                        at(-1);
                        edit({});
                      }}
                    >
                      Limpiar
                    </button>
                  </div>
                </details>
                <details>
                  <summary>Pegar tabla</summary>
                  <p>{h.join(" · ")}</p>
                  <textarea
                    value={paste}
                    onChange={(e) => input(e.target.value)}
                  />
                  <button
                    onClick={() => run(() => add(csv(paste, tree, p.zone)))}
                  >
                    Incorporar filas en {p.zone}S
                  </button>
                </details>
                {!tree && (
                  <>
                    {areas}
                    <MapView p={p} choose={selectParcel} />
                    {layers}
                  </>
                )}
                {warning}
              </section>
              <section>
                <h2>
                  {records.length} {tree ? "árboles" : "vértices"}
                </h2>
                <div className="bar">
                  <input
                    placeholder="Buscar"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  {tree && (
                    <select
                      value={species}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">Todas las especies</option>
                      {a.species.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>N°</th>
                        <th>Acciones</th>
                        {h.map((k) => (
                          <th key={k}>{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {records.map(
                        (r, i) =>
                          (!species || r["Nombre común"] === species) &&
                          Object.values(r)
                            .join(" ")
                            .toLowerCase()
                            .includes(query.toLowerCase()) && (
                            <tr key={i}>
                              <td>{i + 1}</td>
                              <td>
                                <button
                                  onClick={() => {
                                    if (!leaveRows()) return;
                                    input("");
                                    at(i);
                                    edit(r);
                                    document
                                      .querySelector("details")
                                      ?.scrollIntoView();
                                  }}
                                >
                                  Editar
                                </button>
                                <button
                                  aria-label="Eliminar fila"
                                  onClick={() =>
                                    run(() => {
                                      if (confirm("¿Eliminar fila?"))
                                        changeRows(
                                          records.filter((_, j) => i !== j),
                                        );
                                    })
                                  }
                                >
                                  <Trash2 />
                                </button>
                              </td>
                              {h.map((k) => (
                                <td key={k}>
                                  {k === "Volumen (m³)" ? volume(p, r) : r[k]}
                                </td>
                              ))}
                            </tr>
                          ),
                      )}
                    </tbody>
                  </table>
                </div>
                {!!records.length && (
                  <div className="bar">
                    <button onClick={() => run(() => excel(p, tree))}>
                      Excel
                    </button>
                    {tree && (
                      <button onClick={() => report(p).save("censo.pdf")}>
                        PDF
                      </button>
                    )}
                    {["SHP", "KML", "GeoJSON"].map((f) => (
                      <button
                        key={f}
                        onClick={() => run(() => spatial(p, tree, f))}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
          {tab === 6 && (
            <>
              <section>
                {warning}
                {layers}
                <MapView p={p} choose={selectParcel} />
                {areas}
                <details>
                  <summary>
                    Datos del responsable y logotipo ·{" "}
                    {p.profile["Responsable técnico"] || "Configurar"}
                  </summary>
                  {profile}
                </details>
                <div className="bar">
                  <select
                    value={p.size}
                    onChange={(e) => patch({ size: e.target.value })}
                  >
                    <option value="a4">A4</option>
                    <option value="a3">A3</option>
                  </select>
                  <select
                    value={p.orientation}
                    onChange={(e) => patch({ orientation: e.target.value })}
                  >
                    <option value="landscape">Horizontal</option>
                    <option value="portrait">Vertical</option>
                  </select>
                </div>
              </section>
              {titles.map((s) => (
                <section key={s}>
                  <h2>{s}</h2>
                  <div className="bar">
                    {["Ver", "PDF", "PNG"].map((f) => (
                      <button
                        key={f}
                        onClick={() =>
                          run(async () => {
                            const { canvas, pdf } = await plan(p);
                            if (f === "PDF") pdf.save(s + ".pdf");
                            else
                              canvas.toBlob(
                                (b) =>
                                  b &&
                                  (f === "Ver"
                                    ? showSheet(URL.createObjectURL(b))
                                    : save(b, s + ".png")),
                              );
                          })
                        }
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
          {tab === 7 && (
            <section>
              <h2>Documentos del expediente</h2>
              <p>
                Adjunta el sustento y un solo archivo de DNI por titular. Se
                acepta PDF, JPG o PNG.
              </p>
              {!p.owners.length && (
                <button onClick={() => go(1)}>Registrar titular</button>
              )}
              {kinds(p).map((k) => {
                const count = p.docs.filter((d) => d.kind === k).length;
                return (
                  <div key={k} className="item bar">
                    <strong>{label(p, k)}</strong>
                    <span>
                      {count
                        ? count === 1
                          ? "✓ Adjunto"
                          : count + " archivos conservados"
                        : "Pendiente"}
                    </span>
                    {(!count || !k.startsWith("DNI · ")) && uploadFor(k)}
                  </div>
                );
              })}
              {!!p.originals?.length && (
                <details>
                  <summary>
                    Originales retirados (incluidos en la copia local)
                  </summary>
                  {p.originals.map((v, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        const a = document.createElement("a");
                        a.href = v.data;
                        a.download = v.file;
                        a.click();
                      }}
                    >
                      Descargar {v.file}
                    </button>
                  ))}
                </details>
              )}
              {p.docs.map((d, i) => (
                <React.Fragment key={i}>
                  <h3>{label(p, d.kind)}</h3>
                  {docs(d.kind)[i]}
                </React.Fragment>
              ))}
            </section>
          )}
          {tab === 8 && (
            <section>
              <h2>Revisión del expediente</h2>
              <p>Formato N.º 01 · Censo · Plano integrado · Sustento · DNI</p>
              <h3>Formato N.º 01</h3>
              <p>
                Revisa los datos importados del expediente. Completa los campos
                que correspondan y marca únicamente los anexos que adjuntas.
              </p>
              <div className="bar">
                <label>
                  Trámite
                  <select
                    value={p.form01?.Trámite || "Inscripción"}
                    onChange={(e) =>
                      patch({
                        form01: { ...p.form01, Trámite: e.target.value },
                      })
                    }
                  >
                    <option>Inscripción</option>
                    <option>Actualización</option>
                  </select>
                </label>
                <label>
                  Título habilitante
                  <select
                    value={p.form01?.Título || ""}
                    onChange={(e) =>
                      patch({ form01: { ...p.form01, Título: e.target.value } })
                    }
                  >
                    <option value="">Sin marcar</option>
                    <option>Cesión</option>
                    <option>Concesión</option>
                  </select>
                </label>
              </div>
              {p.form01?.Trámite === "Actualización" && (
                <Form
                  row={p.form01}
                  names={["Código"]}
                  change={(form01) => patch({ form01 })}
                />
              )}
              {sections.map(([name, ...names]) => (
                <details key={name}>
                  <summary>{name}</summary>
                  {name.startsWith("Propiedad") && (
                    <p>
                      Los nombres sugeridos se toman de la condición de cada
                      titular. Escribe solo si necesitas cambiarlos.
                    </p>
                  )}
                  {name === "Domicilio y contacto" && p.land.Distrito && (
                    <button
                      onClick={() =>
                        patch({
                          form01: {
                            ...p.form01,
                            "Departamento del titular": p.land.Departamento,
                            "Provincia del titular": p.land.Provincia,
                            "Distrito del titular": p.land.Distrito,
                          },
                        })
                      }
                    >
                      Usar ubicación del predio
                    </button>
                  )}
                  {name === "Plantación y declaración" && p.land.Distrito && (
                    <button
                      onClick={() =>
                        patch({
                          form01: {
                            ...p.form01,
                            "Lugar y fecha de declaración":
                              p.land.Distrito +
                              ", " +
                              new Date().toLocaleDateString("es-PE", {
                                dateStyle: "long",
                              }),
                          },
                        })
                      }
                    >
                      Usar distrito del predio y fecha de hoy
                    </button>
                  )}
                  <Form
                    names={names}
                    defaults={derived}
                    row={p.form01 || {}}
                    change={(form01) => patch({ form01 })}
                  />
                </details>
              ))}
              <details>
                <summary>Información adjunta</summary>
                {checks.map((k) => (
                  <label className="bar" key={k}>
                    <input
                      style={{ width: "auto" }}
                      type="checkbox"
                      checked={!!p.form01?.[k]}
                      onChange={(e) =>
                        patch({
                          form01: {
                            ...p.form01,
                            [k]: e.target.checked ? "X" : "",
                          },
                        })
                      }
                    />
                    {k}
                  </label>
                ))}
              </details>
              <p>
                El inventario del formato usa altura comercial, diámetro en
                metros y el factor configurado. Prevalece el volumen manual.
              </p>
              <div className="bar">
                <button
                  onClick={() =>
                    run(async () =>
                      show(
                        new Blob(
                          [new Uint8Array(await (await registro(p)).save())],
                          { type: "application/pdf" },
                        ),
                      ),
                    )
                  }
                >
                  Ver formato
                </button>
                <button
                  onClick={() =>
                    run(async () =>
                      save(
                        new Blob(
                          [new Uint8Array(await (await registro(p)).save())],
                          { type: "application/pdf" },
                        ),
                        "Formato-01.pdf",
                      ),
                    )
                  }
                >
                  Formato 01 PDF
                </button>
                <button
                  onClick={() =>
                    run(async () => save(await excel01(p), "Formato-01.xlsx"))
                  }
                >
                  Formato 01 Excel
                </button>
              </div>
              <h3>Validación del expediente</h3>
              {warning}
              {issues.length ? (
                stepLinks(issues)
              ) : (
                <p>
                  Datos completos. Al generar se creará el plano integrado y se
                  verificará el PDF.
                </p>
              )}
              <div className="bar">
                {["Vista previa", "Exportar PDF foliado"].map((s, i) => (
                  <button
                    key={s}
                    disabled={!!issues.length}
                    className="primary"
                    onClick={() =>
                      run(async () => {
                        const blob = await consolidate(p);
                        i ? save(blob, "expediente.pdf") : show(blob);
                      })
                    }
                  >
                    {s}
                  </button>
                ))}
              </div>
            </section>
          )}
          {tab === 9 && (
            <section>
              <div className="bar">
                <input
                  placeholder="Buscar expediente"
                  onChange={(e) => search(e.target.value)}
                />
                <Upload
                  accept=".sisplan"
                  run={(f) =>
                    run(async () => {
                      const r = JSON.parse(await f.text());
                      if (
                        !["17", "18", "19"].includes(r.zone) ||
                        check(r.points, r.zone, false) ||
                        check(r.trees, r.zone, true) ||
                        ![...r.docs, ...(r.originals || [])].every((d: any) =>
                          /^data:(application\/pdf|image\/(png|jpeg));base64,/.test(
                            d.data,
                          ),
                        ) ||
                        (r.logo &&
                          !/^data:image\/(png|jpeg);base64,/.test(r.logo))
                      )
                        throw Error("Copia inválida");
                      errors(r);
                      update(
                        normalizeDocuments({ ...r, id: crypto.randomUUID() }),
                      );
                      go(0);
                    })
                  }
                >
                  Restaurar copia
                </Upload>
              </div>
              <p>
                Las copias incluyen documentos privados sin cifrar. Guárdalas en
                un lugar protegido.
              </p>
              {history
                .filter((r) =>
                  JSON.stringify([r.name, r.owners, r.land, r.plant, r.trees])
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                )
                .map((r) => (
                  <div key={r.id} className="bar item">
                    <strong>
                      {r.name} · {r.land.Predio}
                    </strong>
                    {new Date(r.updated).toLocaleDateString()}
                    <button
                      onClick={() => {
                        update(normalizeDocuments(r));
                        go(0);
                      }}
                    >
                      Abrir
                    </button>
                    <button
                      onClick={() => {
                        update({
                          ...normalizeDocuments(r),
                          id: crypto.randomUUID(),
                          name: r.name + " (copia)",
                        });
                        go(0);
                      }}
                    >
                      Duplicar
                    </button>
                    <button
                      disabled={r.id === p.id}
                      onClick={() =>
                        run(async () => {
                          if (confirm("¿Eliminar definitivamente?")) {
                            await del("case:" + r.id);
                            list(history.filter((x) => x !== r));
                          }
                        })
                      }
                    >
                      Eliminar
                    </button>
                  </div>
                ))}
            </section>
          )}
          {tab === 10 && (
            <section>
              <h2>Foliación inversa</h2>
              <div className="bar">
                <label>
                  Tamaño (6–30 pt)
                  <input
                    type="number"
                    value={p.font}
                    onChange={(e) => patch({ font: e.target.value })}
                  />
                </label>
                <select
                  value={p.position}
                  onChange={(e) => patch({ position: e.target.value })}
                >
                  <option>Superior derecha</option>
                  <option>Superior izquierda</option>
                </select>
              </div>
              <h2>Cubicación</h2>
              <p>
                V = π × (DAP / 200)² × altura × factor. Prevalece el volumen
                manual.
              </p>
              <div className="bar">
                <label>
                  Factor de forma
                  <input
                    value={p.factor}
                    onChange={(e) => patch({ factor: e.target.value })}
                  />
                </label>
                <select
                  value={p.height}
                  onChange={(e) => patch({ height: e.target.value })}
                >
                  {fields[3].slice(4, 6).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <h2>Perfil técnico</h2>
              {profile}
            </section>
          )}
          {tab >= 1 && tab <= 7 && (
            <section className="walk">
              {pending.length > 0 ? (
                <details>
                  <summary>
                    Por completar en este paso · {pending.length}
                  </summary>
                  {pending.map((v, i) => (
                    <p key={i}>{v.message}</p>
                  ))}
                </details>
              ) : null}
              <div>
                <button onClick={() => go(tab - 1)}>Atrás</button>
                <button className="primary" onClick={() => go(tab + 1)}>
                  Siguiente · {tabs[tab + 1]} <ArrowRight />
                </button>
              </div>
            </section>
          )}
        </article>
      </main>
      {busy && <div className="overlay">Procesando en este dispositivo…</div>}
      {sheet && (
        <Preview
          src={sheet}
          close={() => {
            URL.revokeObjectURL(sheet);
            showSheet("");
          }}
        />
      )}
      {preview && (
        <div className="overlay">
          <button
            onClick={() => {
              URL.revokeObjectURL(preview);
              view("");
            }}
          >
            Cerrar
          </button>
          {preview.startsWith("data:image") ? (
            <img src={preview} />
          ) : (
            <iframe title="Vista previa" src={preview} />
          )}
        </div>
      )}
    </>
  );
}
async function start() {
  const id = await get("current");
  root.render(<App initial={(id && (await get("case:" + id))) || blank()} />);
}
start().catch(() =>
  root.render(<p>Habilita IndexedDB y vuelve a cargar la aplicación.</p>),
);
