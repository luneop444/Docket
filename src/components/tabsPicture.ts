/**
 * A picture of the tabs in their selected look, for the selection pill's glass to show: in
 * iOS 26 the lens magnifies the tab's icon and label and bends them round at its edge, so they
 * have to be in what the glass reads, not laid over it.
 *
 * Drawn from the row itself: each icon's own SVG (Apple's outline, as on screen) where it sits,
 * and each label in its own font, colour and place. Labels are marked data-tab-label.
 * Checked against the row itself at rest: same pixels, to within the text's antialiasing.
 */
export async function tabsPicture(row: HTMLElement, origin: DOMRect, scale: number): Promise<HTMLCanvasElement | null> {
  if (!origin.width || !origin.height) return null;
  // The label's font must be in before it's drawn, or the canvas falls back to another.
  await document.fonts?.ready;
  const cv = document.createElement('canvas');
  cv.width = Math.round(origin.width * scale);
  cv.height = Math.round(origin.height * scale);
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);

  // Positions here are on-screen; the text's size comes from CSS, in layout points. On a laptop
  // the phone frame is scaled to fit the window (0.82 in a 1024 window), so the labels were drawn
  // a fifth too wide for where they sat, and "Companies" spilled into the Claims lens as "Com"
  // (Edward, 7 Dec). The text is drawn at the frame's scale, as the screen shows it.
  const z = row.offsetWidth ? row.getBoundingClientRect().width / row.offsetWidth : 1;
  const svgs = Array.from(row.querySelectorAll('svg'));
  const shown = await Promise.all(
    svgs.map(async (svg) => {
      const r = svg.getBoundingClientRect();
      let xml = new XMLSerializer().serializeToString(svg);
      if (!/xmlns=/.test(xml)) xml = xml.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      try {
        await img.decode();
      } catch {
        return null;
      }
      return { img, x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
    }),
  );
  for (const s of shown) if (s) ctx.drawImage(s.img, s.x, s.y, s.w, s.h);

  for (const el of Array.from(row.querySelectorAll<HTMLElement>('[data-tab-label]'))) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const text = el.textContent ?? '';
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * z}px ${cs.fontFamily}`;
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing === 'normal' ? '0px' : `${parseFloat(cs.letterSpacing) * z}px`;
    ctx.fillStyle = cs.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // Placed as CSS places a line: the font's ascent and descent centred in the line box.
    const m = ctx.measureText(text);
    const asc = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
    const desc = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
    // The text's own box, as the browser laid it out (its top is the font's ascent above the
    // baseline): exact, where working it out from the line box was off by most of a pixel.
    const range = document.createRange();
    range.selectNodeContents(el);
    const tr = range.getBoundingClientRect();
    const base = tr.height ? tr.top - origin.top + asc : r.top - origin.top + (r.height - (asc + desc)) / 2 + asc;
    ctx.fillText(text, r.left - origin.left + r.width / 2, base);
  }
  return cv;
}
