import { holdPicturesFor } from './pagePicture';

/**
 * Something on the page is animating for `ms`: the glass's picture of the page (html2canvas, a
 * 200-300ms task on the main thread) waits until it's done. Taken mid-way, it froze the timeline's
 * fold and its liquid (profiled, 7 Dec), as it had the page slides (AppStack).
 */
export function holdPictures(ms: number) {
  holdPicturesFor(ms);
}
