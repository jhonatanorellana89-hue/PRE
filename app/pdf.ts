import { registro } from "./registro";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { PDFDocument, degrees } from "pdf-lib";
import {
  audit,
  auditHeader,
  analyze,
  fields,
  errors,
  type Project,
} from "./model";
import { rows } from "./io";
import { plan } from "./plans";
export function report(p: Project) {
  const d = new jsPDF({ orientation: "landscape" });
  const a = analyze(p);
  d.setTextColor("#154535");
  d.setFontSize(15);
  d.text("Censo forestal", 14, 18);
  d.setFontSize(10);
  d.text(p.name.slice(0, 85), 14, 25);

  autoTable(d, {
    startY: 31,
    headStyles: { fillColor: "#124636" },
    styles: { fontSize: 7, cellPadding: 1 },
    head: [["N°", ...fields[3]]],
    body: rows(p, true).map((r, i) => [
      String(i + 1),
      ...fields[3].map((k) => r[k] || ""),
    ]),
  });
  autoTable(d, {
    head: [["Nombre común", "Individuos"]],
    body: [...a.summary, ["Total", String(p.trees.length)]],
    headStyles: { fillColor: "#124636" },
  });
  if (audit(p).length)
    autoTable(d, {
      head: [["Ajuste al límite", ...auditHeader.slice(1)]],
      body: audit(p),
      headStyles: { fillColor: "#124636" },
    });
  return d;
}
export async function attachment(doc: Project["docs"][number]) {
  const bytes = await (await fetch(doc.data)).arrayBuffer();
  if (doc.data.startsWith("data:application/pdf"))
    return PDFDocument.load(bytes);
  const d = await PDFDocument.create(),
    im = doc.data.startsWith("data:image/png")
      ? await d.embedPng(bytes)
      : await d.embedJpg(bytes);
  const page = d.addPage(),
    { width, height } = im.scaleToFit(555, 800);
  page.drawImage(im, { width, height, x: 20, y: 20 });
  return d;
}
export async function consolidate(p: Project) {
  const issues = errors(p);
  if (issues.length) throw Error(issues.join(" · "));
  const d = await PDFDocument.create();
  async function append(src: PDFDocument, turn = 0) {
    if (!src.getPageCount()) throw Error("Documento vacío");
    for (const page of await d.copyPages(src, src.getPageIndices())) {
      page.setRotation(degrees((page.getRotation().angle + turn) % 360));
      d.addPage(page);
    }
  }
  await append(await registro(p));
  await append(await PDFDocument.load(report(p).output("arraybuffer")));

  await append(
    await PDFDocument.load((await plan(p)).pdf.output("arraybuffer")),
  );
  for (const doc of [...p.docs].sort(
    (x, y) => Number(x.kind.includes(" · ")) - Number(y.kind.includes(" · ")),
  ))
    await append(await attachment(doc), doc.rotation);
  const total = d.getPageCount(),
    size = +p.font;
  if (total > 999999) throw Error("Demasiadas páginas");
  const folios: string[] = [];
  d.getPages().forEach((page, j) => {
    const angle = (page.getRotation().angle + 360) % 360;
    const { x, y, width: w, height: h } = page.getMediaBox();
    const band = size + 16;
    const [dx, dy, dw, dh] = (
      {
        0: [0, 0, 0, band],
        90: [-band, 0, band, 0],
        180: [0, -band, 0, band],
        270: [0, 0, band, 0],
      } as Record<number, number[]>
    )[angle];
    page.setMediaBox(x + dx, y + dy, w + dw, h + dh);
    page.setCropBox(x + dx, y + dy, w + dw, h + dh);
    const inset = p.position.endsWith("derecha") ? size * 3.5 + 10 : 10;
    const [u, v] = (
      {
        0: [w - inset, h + 6],
        90: [-6, h - inset],
        180: [inset, -6],
        270: [w + 6, inset],
      } as Record<number, number[]>
    )[angle];
    const s = String(total - j).padStart(6, "0");
    folios.push(s);
    page.drawText(s, { x: x + u, y: y + v, size, rotate: degrees(angle) });
  });
  const bytes = await d.save(),
    test = await PDFDocument.load(bytes);
  if (
    test.getPageCount() !== total ||
    folios.some((s, i) => s.length !== 6 || Number(s) !== total - i)
  )
    throw Error("Fallo al verificar PDF");
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
