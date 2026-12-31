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
  kinds,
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
import { references, plan, titles } from "./plans";
import { registro, excel01, sections, checks } from "./registro";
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
function MapView({ p }: { p: Project }) {
  const ref = useRef<HTMLDivElement>(null);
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
    if (a.ok)
      L.polygon(p.points.map(point), {
        color: "#147755",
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
    if (group.getBounds().isValid())
      map.fitBounds(group.getBounds(), { padding: [42, 42], maxZoom: 19 });
    else map.setView([-10, -75], 5);
    return () => {
      map.remove();
    };
  }, [p.points, p.trees, p.zone]);
  return (
    <div className="map">
      <div ref={ref} />
      {!p.points.length && !p.trees.length && (
        <strong>
          Agrega vértices o importa una capa para visualizar el mapa
        </strong>
      )}
      <small>WGS 84 · UTM {p.zone}S</small>
    </div>
  );
}
function Form({
  names,
  row,
  change,
}: {
  names: string[];
  row: Row;
  change: (r: Row) => void;
}) {
  return (
    <div className="grid">
      {names.map((k) => (
        <label key={k}>
          {k}
          <input
            value={row[k] || ""}
            onChange={(e) => change({ ...row, [k]: e.target.value })}
          />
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
  const [p, update] = useState(initial),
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
    [paste, input] = useState(""),
    [kind, choose] = useState(kinds(p)[0]);
  const a = analyze(p),
    issues = errors(p),
    tree = tab === 4,
    records = tree ? p.trees : p.points,
    h = fields[tree ? 3 : 4];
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
  function go(n: number) {
    select(n);
    toggle(false);
    search("");
    filter("");
    edit({});
    at(-1);
    input("");
    warn("");
    choose(kinds(p)[0]);
    window.scrollTo(0, 0);
  }
  function patch(o: Partial<Project>) {
    update({ ...p, ...o, updated: Date.now() });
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
    const config = await get("profile");
    update({
      ...blank({
        ...config?.profile,
        Fecha: new Date().toLocaleDateString("es-PE"),
      }),
      logo: config?.logo || "",
    });
    go(1);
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
  const indicators = [
    p.owners.length && p.owners.every((o) => o.DNI && o["Nombres y apellidos"]),
    p.land.Predio,
    p.plant.Individuos,
    p.trees.length,
    a.ok,
    a.ok && p.trees.length,
    p.docs.length && kinds(p).every((k) => p.docs.some((d) => d.kind === k)),
  ];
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
            El censo PDF y Excel incluye el historial de los ajustes vigentes.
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
            <Menu />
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
                    {p.land.Predio || "Registro de plantaciones forestales"} ·
                    Perú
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
                      {tabs[i + 1]}
                      <ChevronRight />
                    </button>
                  ))}
                </section>
                <section>
                  <h2>Cartografía</h2>
                  <MapView p={p} />
                  <button onClick={() => go(5)}>
                    Abrir mapa <ArrowRight />
                  </button>
                </section>
              </div>
            </>
          )}
          {[1, 2, 3].includes(tab) && (
            <section>
              <label>
                Nombre del proyecto
                <input
                  value={p.name}
                  onChange={(e) => patch({ name: e.target.value })}
                />
              </label>
              {tab === 1 ? (
                <>
                  {p.owners.map((o, i) => (
                    <section key={o.id}>
                      <h2>Titular {i + 1}</h2>
                      <Form
                        names={fields[0]}
                        row={o}
                        change={(r) =>
                          patch({
                            owners: p.owners.map((v, j) => (j === i ? r : v)),
                          })
                        }
                      />
                      <div className="bar">
                        <button onClick={() => go(7)}>Adjuntar DNI</button>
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
                  <Form
                    names={fields[tab - 1]}
                    row={tab === 2 ? p.land : p.plant}
                    change={(r) =>
                      patch(tab === 2 ? { land: r } : { plant: r })
                    }
                  />
                  <p>
                    Plantación según perímetro UTM ·{" "}
                    {a.ok
                      ? a.ha +
                        " ha / " +
                        a.area.toFixed(2) +
                        " m² / " +
                        a.length.toFixed(2) +
                        " m"
                      : "Sin delimitar"}
                  </p>
                </>
              )}
              <button className="primary" onClick={() => go(tab + 1)}>
                Siguiente <ArrowRight />
              </button>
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
                    Importar datos
                  </Upload>
                  <button onClick={() => run(() => excel(p, tree, true))}>
                    Plantilla Excel
                  </button>
                </div>
                <p>
                  XLSX, CSV, SHP en ZIP con PRJ, KML, KMZ o GeoJSON. La zona
                  queda fija al ingresar coordenadas.
                </p>
                {!tree && (
                  <>
                    <MapView p={p} />
                    <p>
                      {a.ok
                        ? a.ha +
                          " ha · " +
                          a.area.toFixed(2) +
                          " m² · " +
                          a.length.toFixed(2) +
                          " m de perímetro"
                        : "Registre al menos tres vértices en orden, sin cruces."}
                    </p>
                  </>
                )}
                {summary}
                <details open={index >= 0 || !records.length}>
                  <summary>
                    {index < 0
                      ? "Añadir registro"
                      : "Editar fila " + (index + 1)}
                  </summary>
                  <Form
                    names={h.filter((k) => k !== "Zona")}
                    row={draft}
                    change={edit}
                  />
                  <div className="bar">
                    <button
                      className="primary"
                      onClick={() =>
                        run(() => {
                          const row = tree
                            ? { ...draft, Zona: p.zone + "S" }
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
                        })
                      }
                    >
                      Guardar fila
                    </button>
                    <button
                      onClick={() => {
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
                <h2>Referencias del plano integrado</h2>
                <p>
                  GeoJSON WGS 84 con puntos, vías y polígonos de predios. Usa la
                  propiedad nombre para etiquetar las parcelas y selecciona el
                  predio principal después de importar. Sin esta capa solo se
                  muestra el perímetro registrado.
                </p>
                <div className="bar">
                  <Upload
                    accept=".geojson,.json"
                    run={(f) =>
                      run(async () =>
                        patch({
                          references: references(JSON.parse(await f.text())),
                        }),
                      )
                    }
                  >
                    Cargar referencias GeoJSON
                  </Upload>
                  {!!p.references?.length && (
                    <button onClick={() => patch({ references: [] })}>
                      Retirar {p.references.length} referencias
                    </button>
                  )}
                </div>
                {p.references?.some((r) => r.parcel) && (
                  <label>
                    Predio principal
                    <select
                      value={p.references.findIndex((r) => r.subject)}
                      onChange={(e) =>
                        patch({
                          references: p.references.map((r, i) => ({
                            ...r,
                            subject: i === Number(e.target.value),
                          })),
                        })
                      }
                    >
                      <option value="-1">Sin destacar</option>
                      {p.references.map(
                        (r, i) =>
                          r.parcel && (
                            <option key={i} value={i}>
                              {r.name || "Parcela " + (i + 1)}
                            </option>
                          ),
                      )}
                    </select>
                  </label>
                )}
                <h2>Membrete</h2>
                {profile}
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
                                  (f === "Ver" ? show(b) : save(b, s + ".png")),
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
              <p>
                Adjunta el sustento y ambas caras del DNI de cada titular. Si un
                PDF contiene ambas caras, sepáralas antes de adjuntarlas.
              </p>
              <div className="bar">
                <select value={kind} onChange={(e) => choose(e.target.value)}>
                  {kinds(p).map((k) => (
                    <option value={k} key={k}>
                      {label(p, k)}
                    </option>
                  ))}
                </select>
                <Upload
                  accept=".pdf,.jpg,.jpeg,.png"
                  run={(f) =>
                    run(async () =>
                      patch({
                        docs: [
                          ...p.docs,
                          {
                            file: f.name,
                            kind,
                            data: await dataURL(f),
                            rotation: 0,
                          },
                        ].sort(
                          (x, y) =>
                            Number(x.kind.includes(" · ")) -
                            Number(y.kind.includes(" · ")),
                        ),
                      }),
                    )
                  }
                >
                  Adjuntar PDF o imagen
                </Upload>
              </div>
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
                  <Form
                    names={names}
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
                <ul>
                  {issues.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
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
                      update({ ...r, id: crypto.randomUUID() });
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
                        update(r);
                        go(0);
                      }}
                    >
                      Abrir
                    </button>
                    <button
                      onClick={() => {
                        update({
                          ...r,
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
        </article>
      </main>
      {busy && <div className="overlay">Procesando en este dispositivo…</div>}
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
