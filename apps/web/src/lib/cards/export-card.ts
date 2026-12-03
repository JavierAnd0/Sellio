/**
 * Exporta la tarjeta del builder tal como se ve, sin librerías: copia el DOM de
 * cada cara con sus estilos calculados, mete fuentes e imágenes como data URLs
 * y lo envuelve en un SVG (foreignObject). De ese SVG salen el PNG (canvas) y
 * las hojas de impresión (PDF con el diálogo de imprimir del navegador).
 */

/** Tamaño de la tarjeta en el builder, en px. */
export const CARD_W = 380;
export const CARD_H = 230;

/** Tarjeta CR80: 85,6 × 54 mm. */
const CARD_MM = { w: 85.6, h: 54 };

const XHTML_NS = 'http://www.w3.org/1999/xhtml';

// ── Recursos como data URLs ────────────────────────────────────────────────

const dataUrlCache = new Map<string, Promise<string>>();

function toDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return Promise.resolve(url);
  const abs = new URL(url, document.baseURI).href;
  let p = dataUrlCache.get(abs);
  if (!p) {
    p = fetch(abs, { mode: 'cors', credentials: 'omit' })
      .then((r) => {
        if (!r.ok) throw new Error(`No se pudo leer ${abs} (${r.status})`);
        return r.blob();
      })
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      );
    dataUrlCache.set(abs, p);
  }
  return p;
}

const URL_RE = /url\((['"]?)([^'")]+)\1\)/g;

async function inlineCssUrls(css: string, base: string): Promise<string> {
  const urls = new Set<string>();
  for (const m of css.matchAll(URL_RE)) {
    if (!m[2]!.startsWith('data:')) urls.add(m[2]!);
  }
  let out = css;
  for (const u of urls) {
    const data = await toDataUrl(new URL(u, base).href);
    out = out.split(u).join(data);
  }
  return out;
}

/** Las @font-face de la página cuyas familias usa la tarjeta, con la fuente incrustada. */
async function embeddedFontCss(families: Set<string>): Promise<string> {
  const rules: Promise<string>[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let cssRules: CSSRuleList;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue; // hoja de otro origen: no se puede leer
    }
    for (const rule of Array.from(cssRules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const family = rule.style.getPropertyValue('font-family').replace(/['"]/g, '').trim();
      if (!families.has(family)) continue;
      rules.push(inlineCssUrls(rule.cssText, sheet.href ?? document.baseURI));
    }
  }
  return (await Promise.all(rules)).join('\n');
}

// ── Copia del DOM con estilos calculados ───────────────────────────────────

function copyComputedStyle(from: Element, to: HTMLElement | SVGElement, families: Set<string>) {
  const cs = getComputedStyle(from);
  for (let i = 0; i < cs.length; i++) {
    const prop = cs[i]!;
    to.style.setProperty(prop, cs.getPropertyValue(prop), cs.getPropertyPriority(prop));
  }
  // Una foto fija: sin animaciones ni transiciones a medias.
  to.style.setProperty('animation', 'none');
  to.style.setProperty('transition', 'none');
  for (const f of cs.fontFamily.split(',')) families.add(f.replace(/['"]/g, '').trim());
}

async function cloneWithStyles(root: HTMLElement): Promise<{ node: HTMLElement; fontCss: string }> {
  const families = new Set<string>();
  const pending: Promise<void>[] = [];

  const walk = (src: Element, dst: Element) => {
    if (dst instanceof HTMLElement || dst instanceof SVGElement) copyComputedStyle(src, dst, families);

    if (dst instanceof HTMLImageElement && src instanceof HTMLImageElement && src.currentSrc) {
      pending.push(toDataUrl(src.currentSrc).then((d) => { dst.src = d; dst.removeAttribute('srcset'); }));
    }
    if (dst instanceof HTMLElement || dst instanceof SVGElement) {
      const bg = dst.style.getPropertyValue('background-image');
      if (bg.includes('url(') && !bg.includes('url("data:')) {
        pending.push(inlineCssUrls(bg, document.baseURI).then((v) => dst.style.setProperty('background-image', v)));
      }
    }
    if (dst instanceof HTMLCanvasElement && src instanceof HTMLCanvasElement) {
      const img = document.createElement('img');
      img.src = src.toDataURL();
      img.setAttribute('style', dst.getAttribute('style') ?? '');
      dst.replaceWith(img);
      return;
    }

    const srcKids = src.children;
    const dstKids = dst.children;
    for (let i = 0; i < srcKids.length; i++) walk(srcKids[i]!, dstKids[i]!);
  };

  const node = root.cloneNode(true) as HTMLElement;
  walk(root, node);

  // La cara se exporta derecha y visible, aunque en el builder esté volteada.
  for (const [prop, value] of [
    ['position', 'relative'],
    ['inset', 'auto'],
    ['transform', 'none'],
    ['opacity', '1'],
    ['margin', '0'],
    ['width', `${CARD_W}px`],
    ['height', `${CARD_H}px`],
  ] as const) {
    node.style.setProperty(prop, value);
  }

  await Promise.all(pending);
  return { node, fontCss: await embeddedFontCss(families) };
}

// ── Salidas ────────────────────────────────────────────────────────────────

/** SVG de una cara de la tarjeta, a 380 × 230. */
export async function faceToSvg(face: HTMLElement): Promise<string> {
  await document.fonts.ready;
  const { node, fontCss } = await cloneWithStyles(face);
  node.setAttribute('xmlns', XHTML_NS);
  const html = new XMLSerializer().serializeToString(node);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">` +
    `<defs>${fontCss ? `<style><![CDATA[${fontCss.replace(/]]>/g, '')}]]></style>` : ''}</defs>` +
    `<foreignObject x="0" y="0" width="${CARD_W}" height="${CARD_H}">${html}</foreignObject>` +
    `</svg>`
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'sync';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('El navegador no pudo dibujar la tarjeta.'));
    img.src = src;
  });
}

/** PNG de una cara. `scale` 4 da 1520 × 920 px, unos 450 ppp a tamaño real. */
export async function faceToPngBlob(face: HTMLElement, scale = 4): Promise<Blob> {
  const svg = await faceToSvg(face);
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * scale;
  canvas.height = CARD_H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no permite dibujar la imagen.');
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, CARD_W, CARD_H);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo crear el PNG.'))), 'image/png'),
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Nombre de archivo a partir del nombre de la tarjeta. */
export function exportFilename(cardName: string, suffix: string, ext: string) {
  const base =
    cardName
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'tarjeta';
  return `${base}-${suffix}.${ext}`;
}

/**
 * Abre el diálogo de imprimir con las caras a tamaño real (85,6 × 54 mm), donde
 * se elige "Guardar como PDF". `copies` > 1 arma hojas A4 de 10 tarjetas para
 * cortar (frente en una hoja, reverso en la siguiente, en espejo para dúplex).
 */
export async function printFaces(
  faces: { front: HTMLElement; back?: HTMLElement | null },
  { copies = 1, title }: { copies?: number; title: string },
): Promise<void> {
  const toUrl = async (el: HTMLElement) => URL.createObjectURL(await faceToPngBlob(el, 6));
  const frontUrl = await toUrl(faces.front);
  const backUrl = faces.back ? await toUrl(faces.back) : null;

  const card = (src: string) =>
    `<img src="${src}" alt="" style="width:${CARD_MM.w}mm;height:${CARD_MM.h}mm;display:block;border-radius:3mm">`;

  let body: string;
  let pageCss: string;
  if (copies <= 1) {
    pageCss = `@page{size:${CARD_MM.w}mm ${CARD_MM.h}mm;margin:0}`;
    body = [frontUrl, backUrl]
      .filter(Boolean)
      .map((u) => `<section style="page-break-after:always;break-after:page">${card(u!)}</section>`)
      .join('');
  } else {
    // A4: 2 columnas × 5 filas, 10 por hoja.
    const perSheet = 10;
    const sheets = Math.ceil(copies / perSheet);
    const sheet = (src: string, count: number, mirror: boolean) => {
      const cells = Array.from({ length: perSheet }, (_, i) => (i < count ? card(src) : '<div></div>'));
      if (mirror) for (let r = 0; r < cells.length; r += 2) [cells[r], cells[r + 1]] = [cells[r + 1]!, cells[r]!];
      return `<section class="sheet">${cells.join('')}</section>`;
    };
    pageCss =
      '@page{size:A4;margin:10mm}' +
      `.sheet{display:grid;grid-template-columns:repeat(2,${CARD_MM.w}mm);grid-auto-rows:${CARD_MM.h}mm;gap:2mm 4mm;justify-content:center;page-break-after:always;break-after:page}`;
    const parts: string[] = [];
    for (let s = 0; s < sheets; s++) {
      const count = Math.min(perSheet, copies - s * perSheet);
      parts.push(sheet(frontUrl, count, false));
      if (backUrl) parts.push(sheet(backUrl, count, true));
    }
    body = parts.join('');
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(
    `<!doctype html><html><head><title>${title.replace(/</g, '')}</title>` +
      `<style>${pageCss}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}section:last-child{page-break-after:auto;break-after:auto}</style>` +
      `</head><body>${body}</body></html>`,
  );
  doc.close();

  await Promise.all(
    Array.from(doc.images).map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; }))),
  );

  const cleanup = () => {
    iframe.remove();
    URL.revokeObjectURL(frontUrl);
    if (backUrl) URL.revokeObjectURL(backUrl);
  };
  iframe.contentWindow!.addEventListener('afterprint', () => setTimeout(cleanup, 500), { once: true });
  // Respaldo por si el navegador no avisa al cerrar el diálogo.
  setTimeout(cleanup, 5 * 60_000);
  iframe.contentWindow!.focus();
  iframe.contentWindow!.print();
}
