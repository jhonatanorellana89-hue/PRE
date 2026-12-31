import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const tab = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  tab.setDefaultTimeout(12000);
  tab.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  tab.on("pageerror", console.error);
  tab.on("dialog", (d) => d.accept());
  tab.on("response", (r) => {
    if (r.status() >= 400) console.error(r.url(), r.status());
  });
  await tab.goto(process.env.URL || "http://localhost:4180/PRE/");
  const click = (s) =>
    tab.getByRole("button", { name: s, exact: true }).first().click();
  async function download(s) {
    const pending = tab.waitForEvent("download", { timeout: 25000 });
    await click(s);
    return fs.readFile(await (await pending).path());
  }
  const p = JSON.parse(await download("Crear copia"));
  p.name = "PRUEBA FICTICIA";
  p.owners = [
    {
      id: "prueba",
      "Nombres y apellidos": "Titular ficticio",
      DNI: "00000000",
      Condición: "Propietario",
      Domicilio: "Domicilio ficticio",
    },
  ];
  p.land = {
    Predio: "Ficticio",
    Departamento: "Junín",
    Provincia: "Chanchamayo",
    Distrito: "Perené",
    "Superficie predio (ha)": "10",
    "Documento de propiedad o posesión": "Prueba",
  };
  p.plant = {
    Año: "2020",

    Distanciamiento: "3",
    Finalidad: "Prueba",
  };
  p.form01 = {
    "Lugar y fecha de declaración": "Lugar ficticio, enero de 2026",
    "Partida SUNARP": "PRUEBA",
    "Mes de instalación": "01",
    "Mapas o croquis": "X",
  };
  p.points = [
    [500000, 8800000],
    [500100, 8800000],
    [500100, 8800100],
    [500000, 8800100],
  ].map(([x, y], i) => ({
    Este: String(x),
    Norte: String(y),
    Vertice: "V" + i,
  }));
  p.trees = [
    {
      Código: "A1",
      Este: "500103",
      Norte: "8800050.7",
      Estado: "Sano",
      Observaciones: "No imprimir",
      Zona: "18S",
      "Nombre común": "Pino",
      "DAP (cm)": "40",
      "Altura comercial (m)": "10",
      "Nombre científico": "Pinus radiata",
    },
  ];
  const doc = await PDFDocument.create();
  doc.addPage().drawText("PRUEBA FICTICIA");
  const data = await doc.saveAsBase64({ dataUri: true });
  p.docs = ["Propiedad o posesión"].map((kind, i) => ({
    kind,
    file: "test.pdf",
    data,
    rotation: i * 90,
  }));
  await click("Historial");
  await tab.locator("input[type=file]").setInputFiles({
    name: "test.sisplan",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await tab.getByText("1.0000 ha", { exact: true }).waitFor();
  await click("Titulares");
  await tab.getByLabel(/Casado/).check();
  assert.equal(
    JSON.parse(await download("Crear copia")).owners[0].casado,
    "sí",
  );
  await tab.locator("input[type=file]").setInputFiles({
    name: "dni-ficticio.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await tab.getByText(/DNI adjunto/).waitFor();
  await click("Documentos");
  assert.equal(await tab.getByText(/anverso|reverso/i).count(), 0);
  await click("Plantación");
  assert.equal(await tab.getByLabel("Individuos", { exact: true }).count(), 0);
  await click("Predio");
  const loc = (k) =>
    tab
      .locator("label")
      .filter({ hasText: new RegExp("^" + k) })
      .locator("select");
  await loc("Departamento").selectOption("CUSCO");
  assert.equal(await loc("Provincia").inputValue(), "");
  assert.equal(await loc("Distrito").isDisabled(), true);
  await loc("Provincia").selectOption("LA CONVENCIÓN");
  await loc("Distrito").selectOption("PICHARI");
  await loc("Provincia").selectOption("CUSCO");
  assert.equal(await loc("Distrito").inputValue(), "");
  assert.equal(
    await loc("Distrito").locator("option[value=PICHARI]").count(),
    0,
  );
  await loc("Departamento").selectOption("JUNÍN");
  await loc("Provincia").selectOption("CHANCHAMAYO");
  await loc("Distrito").selectOption("PERENÉ");
  await click("Planos");
  await click("Alinear al límite");
  const adjusted = JSON.parse(await download("Crear copia")).trees[0];
  assert.equal(adjusted.originalE, "500103");
  assert.equal(adjusted.Este, "500100");
  assert.equal(adjusted.Norte, "8800050.7");
  assert.equal(await tab.getByText("Alinear al límite").count(), 0);
  await tab.getByText(/Coordenadas ajustadas/).click();
  await click("Restaurar original");
  assert.equal(
    JSON.parse(await download("Crear copia")).trees[0].Este,
    "500103",
  );
  await click("Alinear al límite");
  await click("Ver");
  const overlay = tab.locator(".viewer img.leaflet-image-layer");
  await overlay.waitFor();
  const fit = async () => {
    const image = await overlay.boundingBox(),
      box = await tab.locator(".viewer").boundingBox();
    assert(
      image.x >= box.x &&
        image.y >= box.y &&
        image.width <= box.width &&
        image.height <= box.height,
    );
    return image.width;
  };
  const w = await fit();
  await tab.locator(".viewer .leaflet-control-zoom-in").click();
  await tab.waitForTimeout(450);
  assert((await overlay.boundingBox()).width > w);
  await click("Ajustar a pantalla");
  await fit();
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.waitForTimeout(450);
  await fit();
  await click("Cerrar");
  await tab.setViewportSize({ width: 1360, height: 900 });
  const sheet = await download("PDF");
  assert.equal((await PDFDocument.load(sheet)).getPageCount(), 1);
  await fs.writeFile("/tmp/sheet.pdf", sheet);
  await click("Vista previa y PDF");
  await fs.writeFile("/tmp/generated.xlsx", await download("Formato 01 Excel"));
  await fs.writeFile("/tmp/generated.pdf", await download("Formato 01 PDF"));
  const out = await download("Exportar PDF foliado");
  await fs.writeFile("/tmp/test.pdf", out);
  assert.equal((await PDFDocument.load(out)).getPageCount(), 7);
  const sample = await PDFDocument.load(
    await fs.readFile("/tmp/generated.pdf"),
  );
  assert.equal(sample.getPageCount(), 3);
  assert(Math.abs(sample.getPage(0).getWidth() - 1122.57) < 0.01);
  await click("Información geográfica");
  const files = [];
  for (const [f, ext] of Object.entries({
    Excel: "xlsx",
    GeoJSON: "geojson",
    KML: "kml",
    SHP: "zip",
  })) {
    const buffer = await download(f);
    files.push({
      buffer,
      name: "test." + ext,
      mimeType: "application/octet-stream",
    });
  }
  const layers = tab.getByLabel("Superponer capas");
  await tab.getByLabel("Cargar predio").setInputFiles(files[3]);
  await tab.getByText(/Área del polígono del predio: 1.0000 ha/).waitFor();
  await layers.setInputFiles(files[1]);
  await tab.getByText("Retirar capa", { exact: true }).nth(2).waitFor();
  const field = tab.getByLabel("Etiqueta de test.geojson");
  await field.selectOption("field:id");
  assert.equal(
    JSON.parse(await download("Crear copia")).references.at(-1).labelField,
    "id",
  );
  await field.selectOption("none");
  assert.equal(await tab.getByText("Retirar capa", { exact: true }).count(), 3);
  await tab.getByText("Retirar capa", { exact: true }).last().click();
  for (const checkbox of await tab
    .locator(".layers input[type=checkbox]")
    .all())
    await checkbox.uncheck();
  assert.equal(await tab.getByLabel("Predio principal").count(), 0);
  console.log(
    "Ubigeo, vista completa y zoom, SHP, GeoJSON y centroide correctos",
  );
  for (const file of files) {
    await click("Nuevo expediente");
    await click("Información geográfica");
    await tab.locator("input[type=file]:not([multiple])").setInputFiles(file);
    await tab.getByText("4 vértices").waitFor();
    console.log("Reimportado", file.name);
  }
  await click("Historial");
  await tab
    .locator(".item")
    .filter({ hasText: "PRUEBA FICTICIA" })
    .getByText("Abrir")
    .click();

  await tab.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await tab.context().setOffline(true);
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.reload();
  await tab.getByText("1.0000 ha", { exact: true }).waitFor();
  assert(await tab.evaluate(() => document.documentElement.scrollWidth <= 375));
  await tab.setViewportSize({ width: 1360, height: 900 });
  await click("Historial");
  p.trees = Array.from({ length: 82 }, (_, i) => ({
    ...p.trees[0],
    Código: "A" + (i + 1),
  }));
  p.plant.Individuos = "82";
  p.docs.push(
    ...["Anverso · prueba", "Reverso · prueba"].map((kind) => ({
      kind,
      file: "legacy.pdf",
      data,
      rotation: 0,
    })),
  );
  await tab.locator("input[type=file]").setInputFiles({
    name: "test.sisplan",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await tab.getByText("1.0000 ha", { exact: true }).waitFor();
  await click("Vista previa y PDF");
  await click("Alinear todos al límite");
  assert.equal(await tab.getByText("Alinear al límite").count(), 0);
  const extra = await download("Formato 01 PDF");
  assert.equal((await PDFDocument.load(extra)).getPageCount(), 4);
  await fs.writeFile("/tmp/extra.pdf", extra);
  const migrated = JSON.parse(await download("Crear copia"));
  assert.equal(
    migrated.docs.filter((d) => d.kind === "DNI · prueba").length,
    2,
  );
  await click("Nuevo expediente");
  await tab.getByLabel("DNI", { exact: true }).waitFor({ timeout: 3000 });
  assert.equal(await tab.getByLabel("DNI", { exact: true }).count(), 1);
  await click("Predio");
  await tab.getByLabel("Predio", { exact: true }).fill("Prueba de nombre");
  assert.equal(
    JSON.parse(await download("Crear copia")).name,
    "Prueba de nombre",
  );
  await click("Censo forestal");
  await tab.getByLabel(/Repetir especie/).check();
  for (const [key, value] of Object.entries({
    Código: "P009",
    "Nombre común": "Pino",
    Este: "500100",
    Norte: "8800100",
  }))
    await tab.getByLabel(key, { exact: true }).fill(value);
  await click("Guardar fila");
  assert.equal(
    await tab.getByLabel("Código", { exact: true }).inputValue(),
    "P010",
  );
  assert.equal(await tab.getByLabel("Este", { exact: true }).inputValue(), "");
  assert.equal(
    await tab.getByLabel("Nombre común", { exact: true }).inputValue(),
    "Pino",
  );
  await click("Nuevo expediente");
  await tab.getByText("PASO 1 DE 8").waitFor();
  await tab.setViewportSize({ width: 360, height: 800 });
  await tab.getByLabel("DNI", { exact: true }).fill("00000000");
  for (let i = 1; i <= 8; i++) {
    await tab.getByText("PASO " + i + " DE 8").waitFor();
    assert(
      await tab.evaluate(() => document.documentElement.scrollWidth <= 360),
    );
    if (i < 8) await tab.locator(".walk .primary").click();
  }
  await tab.locator(".fixes button").first().click();
  assert.equal(
    await tab.getByLabel("DNI", { exact: true }).inputValue(),
    "00000000",
  );
  console.log("Ocho pasos y corrección directa en móvil sin conexión");
  console.log("DNI único, migración y llenado rápido correctos");
  console.log(
    "OK: restauración, área, PDF, capas, IndexedDB, PWA móvil sin conexión",
  );
} catch (err) {
  console.log(err);
  throw err;
} finally {
  await browser.close();
}
