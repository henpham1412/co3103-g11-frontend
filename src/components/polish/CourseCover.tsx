import coordinates from "@/assets/course-fallbacks/coordinates.svg";
import waveforms from "@/assets/course-fallbacks/waveforms.svg";
import folio from "@/assets/course-fallbacks/folio.svg";

const fallbacks = [coordinates, waveforms, folio];

export function CourseCover({ src, courseKey }: { src?: string | null; courseKey: string }) {
  const hash = Array.from(courseKey).reduce((seed, char) => Math.imul(seed ^ char.charCodeAt(0), 16777619), 2166136261);
  const index = (hash >>> 0) % fallbacks.length;
  const fallback = fallbacks[index];
  const uploaded = src?.trim();
  return <img className="course-cover-art" src={uploaded || fallback} alt="" width={416} height={236}
    onError={event => { if (event.currentTarget.getAttribute("src") !== fallback) event.currentTarget.src = fallback; }} />;
}
