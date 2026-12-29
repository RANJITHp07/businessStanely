/**
 * Renders the printable invoice element to an A4 PDF. The element is captured
 * as one tall image and cut into pages; cuts are placed in the gaps between
 * lines of text (and never through a picture) so notes, terms and the
 * signature are not sliced in half.
 */
export async function downloadInvoicePdf(node: HTMLElement, filename: string) {
  const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);

  const PAGE_W_MM = 210;
  const PAGE_H_MM = 297;
  const MARGIN_MM = 8; // top margin on later pages, bottom margin on every page

  // 4x the on-screen size is about 380 dpi on A4, so small text stays sharp.
  const png = await toPng(node, { pixelRatio: 4, backgroundColor: "#ffffff", cacheBust: true });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = png;
  });

  const pxPerMm = node.offsetWidth / PAGE_W_MM;
  const imgScale = image.width / node.offsetWidth;

  // Boxes a page break must not cross: every line of text and every image.
  const origin = node.getBoundingClientRect().top;
  // A ruled box, closed at the foot of a page and reopened on the next.
  const frame = node.querySelector(".invoice-framed")?.getBoundingClientRect();
  // Stop at the end of the box: the sheet is a full A4 tall even when the content
  // is shorter, and that blank tail would otherwise print as an extra page.
  const totalPx = frame ? Math.min(node.offsetHeight, frame.bottom - origin + 1) : node.offsetHeight;
  const blocked: { top: number; bottom: number }[] = [];
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.textContent?.trim()) continue;
    range.selectNodeContents(text);
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.height > 0) blocked.push({ top: rect.top - origin, bottom: rect.bottom - origin });
    }
  }
  node.querySelectorAll("img").forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.height > 0) blocked.push({ top: rect.top - origin, bottom: rect.bottom - origin });
  });

  // Totals and bank/signature boxes move to the next page whole. The extra pixels
  // below stop a cut just above their border, which would print two lines.
  node.querySelectorAll("[data-keep]").forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.height < (PAGE_H_MM / 3) * pxPerMm) {
      blocked.push({ top: rect.top - origin, bottom: rect.bottom - origin + 3 });
    }
  });

  const isClear = (y: number) => !blocked.some((b) => b.top + 1 < y && y < b.bottom - 1);

  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  let start = 0;
  let page = 0;
  while (start < totalPx - 1) {
    const topMm = page === 0 ? 0 : MARGIN_MM;
    const capacity = (PAGE_H_MM - topMm - MARGIN_MM) * pxPerMm;
    let end = totalPx;
    // What is left may run into the bottom margin rather than start another page.
    if (totalPx - start > (PAGE_H_MM - topMm - 2) * pxPerMm) {
      end = start + capacity;
      // Walk up to the nearest gap between lines, but not past half a page.
      for (let y = end; y > start + capacity / 2; y -= 1) {
        if (isClear(y)) {
          end = y;
          break;
        }
      }
    }

    const slice = document.createElement("canvas");
    slice.width = image.width;
    slice.height = Math.max(1, Math.round((end - start) * imgScale));
    const ctx = slice.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(image, 0, Math.round(start * imgScale), image.width, slice.height, 0, 0, image.width, slice.height);

    if (page > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/png"), "PNG", 0, topMm, PAGE_W_MM, (end - start) / pxPerMm, undefined, "FAST");
    if (frame) {
      const left = (frame.left - node.getBoundingClientRect().left) / pxPerMm;
      const right = left + frame.width / pxPerMm;
      const crosses = (y: number) => y > frame.top - origin + 1 && y < frame.bottom - origin - 1;
      pdf.setDrawColor(107, 114, 128);
      pdf.setLineWidth(0.26);
      if (crosses(start)) pdf.line(left, topMm, right, topMm);
      if (crosses(end)) pdf.line(left, topMm + (end - start) / pxPerMm, right, topMm + (end - start) / pxPerMm);
    }
    start = end;
    page += 1;
  }
  pdf.save(filename);
}
