import { FROST, GLASS_CHROMA } from './glassLook';

/**
 * The glass as an SVG filter on the live page (backdrop-filter), for browsers that run one
 * there: Chromium. The same lens as the shader (glassGL.ts), step for step: the page frosted,
 * then each colour read through the lens map (red across, green down, 128 still), red and green
 * a little further than blue, then the rim shaded by the map's blue. The tint is the element's
 * own background, over it.
 *
 * It reads the page itself, so the glass shows a new screen the moment the screen changes:
 * the shader bends a picture of the page, and the picture takes most of a second to take
 * (Edward, 15 Dec: "as soon as the page changes the nav bar should change too").
 */
export const LIVE_GLASS = (() => {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  try {
    // Prototype switch: ?glass=gl keeps the shader everywhere, to compare the two.
    const q = new URLSearchParams(window.location.search).get('glass');
    if (q === 'gl') sessionStorage.setItem('glassgl', '1');
    else if (q === 'live') sessionStorage.removeItem('glassgl');
    if (sessionStorage.getItem('glassgl') === '1') return false;
  } catch {
    // No storage: the default.
  }
  // Chromium only. Chrome on iPhone is WebKit ("CriOS"), which can't.
  return /(Chrome|Chromium)\/\d/.test(navigator.userAgent);
})();

/**
 * The picture's frost as a Gaussian: three box blurs of 0.8 × FROST × scale each way (frosted,
 * glassPicture.ts) come to about 1.2 points at 2x.
 */
const SIGMA = 1.2 * FROST;

const only = (ch: 0 | 1 | 2) => `${ch === 0 ? 1 : 0} 0 0 0 0  0 ${ch === 1 ? 1 : 0} 0 0 0  0 0 ${ch === 2 ? 1 : 0} 0 0  0 0 0 1 0`;

/** `k`: the bend in points (glassK); `spec`: rim shading, 0 for none. */
export function LiveGlassFilter({ id, w, h, map, k, spec = 0 }: { id: string; w: number; h: number; map: string; k: number; spec?: number }) {
  if (!w || !h || !map) return null;
  const shade = `0 0 ${-spec} 0 ${1 + (spec * 128) / 255}`;
  return (
    <svg aria-hidden width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}>
      <filter id={id} x="0" y="0" width={w} height={h} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation={SIGMA} result="soft" />
        <feImage href={map} x="0" y="0" width={w} height={h} preserveAspectRatio="none" result="map" />
        {([0, 1, 2] as const).map((ch) => (
          <feDisplacementMap key={`d${ch}`} in="soft" in2="map" scale={k * GLASS_CHROMA[ch]} xChannelSelector="R" yChannelSelector="G" result={`d${ch}`} />
        ))}
        {([0, 1, 2] as const).map((ch) => (
          <feColorMatrix key={`c${ch}`} in={`d${ch}`} type="matrix" values={only(ch)} result={`c${ch}`} />
        ))}
        <feBlend in="c0" in2="c1" mode="screen" result="rg" />
        <feBlend in="rg" in2="c2" mode="screen" result="rgb" />
        {spec > 0 ? (
          <>
            <feColorMatrix in="map" type="matrix" values={`${shade}  ${shade}  ${shade}  0 0 0 0 1`} result="shade" />
            <feComposite in="rgb" in2="shade" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" />
          </>
        ) : null}
      </filter>
    </svg>
  );
}
