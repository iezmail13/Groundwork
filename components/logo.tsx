import Image from "next/image";
import wordmark from "@/components/brand/wordmark.png";
import wordmarkWhite from "@/components/brand/wordmark-white.png";

// The Groundwork logo (D86, D121): a blue cube, its side in four layers like
// ground, with a white "G" cut into its dark face, and the "groundwork"
// wordmark ("ground" in ink, "work" in blue). The logo keeps its own colours.
// The empty-state illustrations (D99) below are drawn separately.

export const BRAND = {
  top: "#2F6BFF",
  layers: ["#2457DA", "#1C45B0", "#163689", "#0F2766"],
  face: "#15191C",
  g: "#FFFFFF",
  paper: "#F5F7FA",
} as const;

/** The cube, drawn in a 92 × 100 box. */
function Cube() {
  // the dark face, skewed so the "G" can be drawn square: x along the face, y down it
  const face = "matrix(1 -0.5435 0 1 46 50)";
  return (
    <>
      <path d="M46 0 92 25 46 50 0 25Z" fill={BRAND.top} />
      {BRAND.layers.map((c, i) => (
        <path key={c} d={`M0 ${25 + 12.5 * i} 46 ${50 + 12.5 * i} 46 ${62.5 + 12.5 * i} 0 ${37.5 + 12.5 * i}Z`} fill={c} />
      ))}
      <path d="M46 50 92 25 92 75 46 100Z" fill={BRAND.face} />
      <path transform={face} d="M9.5 8H46V17.5H20.5V32.5H33V28H25V21H43V42H9.5Z" fill={BRAND.g} />
    </>
  );
}

/** The cube on its own, sized by width. */
export function Logo({ size = 32, className }: { size?: number; dark?: boolean; className?: string }) {
  return (
    <svg
      width={size}
      height={Math.round((size * 100) / 92)}
      viewBox="-2 -2 96 104"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className ?? ""}`}
      strokeLinejoin="round"
    >
      <Cube />
    </svg>
  );
}

/** The app icon: the cube on a rounded square, light (default) or dark. */
export function LogoBadge({ size = 36, dark = false }: { size?: number; dark?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden="true" focusable="false" className="shrink-0">
      <rect x="0.5" y="0.5" width="127" height="127" rx="28" fill={dark ? BRAND.face : BRAND.paper} stroke={dark ? BRAND.face : "#E3E6EA"} />
      <g transform="translate(27.2 24) scale(0.8)">
        <Cube />
      </g>
    </svg>
  );
}

/**
 * The wordmark, sized by height. By default "ground" follows the mode (ink on
 * light, white on dark); `dark` keeps it white for a surface that is always dark.
 */
export function Wordmark({ dark = false, height = 22, className = "" }: { dark?: boolean; height?: number; className?: string }) {
  const image = (src: typeof wordmark, extra = "") => (
    <Image
      src={src}
      alt="groundwork"
      height={height}
      width={Math.round((height * src.width) / src.height)}
      className={`min-w-0 shrink object-contain object-left ${extra} ${className}`}
    />
  );
  if (dark) return image(wordmarkWhite);
  return (
    <>
      {image(wordmark, "only-light")}
      {image(wordmarkWhite, "only-dark")}
    </>
  );
}

const NAVY = "#15223D";
const YELLOW = "#F6B533";
const WHITE = "#FFFFFF";

/** The figure's body (torso, shirt, tie, head), shared by the mark and the illustrations. */
function Figure({ dark }: { dark: boolean }) {
  const outline = dark ? { stroke: WHITE, strokeWidth: 1.4 } : {};
  return (
    <>
      <path d="M20 60C20 46 26 38 37 38C47 38 52 46 52 60Z" fill={NAVY} {...outline} />
      <path d="M34.4 38.8H40.6L37.5 47.5Z" fill={WHITE} />
      <path d="M36.7 39.4H38.3L38.9 45.6L37.5 48.4L36.1 45.6Z" fill={NAVY} />
      <path d="M33 38.8L37.5 49.5L42 38.8" fill="none" stroke={WHITE} strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="38" cy="26.5" r="9.5" fill={NAVY} {...outline} />
    </>
  );
}

function Helmet() {
  return (
    <g className="logo-helmet">
      <path
        d="M27 24C27 14 33 8.5 39.5 8.5C46.5 8.5 51.5 14 51.5 22.5L54 23.3C54.9 23.6 54.7 25 53.6 25H28C27.4 25 27 24.6 27 24Z"
        fill={YELLOW}
      />
      <path d="M36 12.6C40 11.3 44.5 12.4 47 15.6" fill="none" stroke={NAVY} strokeWidth="1.8" strokeLinecap="round" />
    </g>
  );
}

function Briefcase() {
  return (
    <g className="logo-briefcase">
      <g transform="rotate(-8 19 51)">
        <path d="M14.5 43.6V41.2C14.5 39.9 15.4 39 16.7 39H21.3C22.6 39 23.5 39.9 23.5 41.2V43.6" fill="none" stroke={WHITE} strokeWidth="4.2" />
        <path d="M14.5 43.6V41.2C14.5 39.9 15.4 39 16.7 39H21.3C22.6 39 23.5 39.9 23.5 41.2V43.6" fill="none" stroke={NAVY} strokeWidth="2" />
        <rect x="7" y="43" width="24" height="16" rx="3.2" fill={NAVY} stroke={WHITE} strokeWidth="1.6" />
        <rect x="16.5" y="48.5" width="5" height="5" rx="0.8" fill="none" stroke={WHITE} strokeWidth="1.5" />
      </g>
    </g>
  );
}




export type IllustrationKind = "projects" | "tasks" | "schedule" | "documents" | "team" | "settings";

function Prop({ kind }: { kind: IllustrationKind }) {
  switch (kind) {
    case "projects":
      return null;
    case "tasks":
      return (
        <g transform="rotate(8 70 44)">
          <rect x="57" y="27" width="26" height="33" rx="3" fill={WHITE} stroke={NAVY} strokeWidth="2.6" />
          <rect x="64" y="23.5" width="12" height="6.5" rx="2" fill={NAVY} />
          <path d="M62.5 38L66 41.5L72.5 35" fill="none" stroke={NAVY} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M62.5 49L66 52.5L72.5 46" fill="none" stroke={NAVY} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case "schedule":
      return (
        <g>
          <rect x="56" y="30" width="30" height="29" rx="3.5" fill={WHITE} stroke={NAVY} strokeWidth="2.6" />
          <path d="M56 37H86" stroke={NAVY} strokeWidth="5" />
          <rect x="56" y="30" width="30" height="7" rx="3" fill={YELLOW} />
          <path d="M63 26.5V32.5M79 26.5V32.5" stroke={NAVY} strokeWidth="2.6" strokeLinecap="round" />
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={61 + c * 8} y={42 + r * 5.5} width="5" height="3.6" rx="0.6" fill={NAVY} />),
          )}
        </g>
      );
    case "documents":
      // documents have their own drawing, Papers()
      return null;
    case "team":
      return (
        <g fill={NAVY}>
          <circle cx="66" cy="35.5" r="6.5" />
          <path d="M53 60C53 50 58.5 44.5 66 44.5C73.5 44.5 79 50 79 60Z" />
          <circle cx="81.5" cy="40" r="5" />
          <path d="M73 60C73.6 52 77 48.3 81.5 48.3C86.5 48.3 90 52.5 90 60Z" />
        </g>
      );
    case "settings": {
      const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
      return (
        <g transform="translate(72 42)">
          {teeth.map((a) => (
            <rect key={a} x="-3.4" y="-17" width="6.8" height="8" rx="1.4" fill={NAVY} transform={`rotate(${a})`} />
          ))}
          <circle r="12" fill={NAVY} />
          <circle r="5.6" fill={YELLOW} />
        </g>
      );
    }
  }
}

/**
 * A section illustration: the figure with the object for that section. Used as
 * default artwork on empty states; organizations can turn it off (D99).
 */
export function Illustration({ kind, size = 96, className }: { kind: IllustrationKind; size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64" width={size} height={Math.round((size * 64) / 96)} className={className} aria-hidden="true" focusable="false">
      <ellipse cx={kind === "documents" ? 48 : 44} cy="60.8" rx="38" ry="2.2" fill={NAVY} opacity="0.1" />
      {kind === "documents" ? (
        <Papers />
      ) : (
        <>
          <Figure dark={false} />
          <Helmet />
          {kind === "projects" ? <Briefcase /> : <Prop kind={kind} />}
        </>
      )}
    </svg>
  );
}

/**
 * Documents' own drawing (D129): an open folder with pages standing in it and
 * one page lying beside it, in the logo's blues.
 */
function Papers() {
  const lines = (x: number, y: number, widths: number[]) =>
    widths.map((w, i) => <rect key={i} x={x} y={y + i * 4.6} width={w} height="1.9" rx="0.9" fill={BRAND.layers[1]} opacity="0.55" />);
  return (
    <g>
      {/* the folder's back */}
      <path d="M22 22C22 20.3 23.3 19 25 19H36L40 23H62C63.7 23 65 24.3 65 26V58C65 59.7 63.7 61 62 61H25C23.3 61 22 59.7 22 58Z" fill={BRAND.layers[2]} />
      {/* two pages standing in it */}
      <g transform="rotate(-6 36 36)">
        <rect x="27" y="14" width="24" height="31" rx="2" fill={WHITE} stroke={NAVY} strokeWidth="1.6" />
        {lines(31, 20, [15, 12, 16, 9])}
      </g>
      <g transform="rotate(5 48 36)">
        <rect x="36" y="12" width="24" height="31" rx="2" fill={BRAND.paper} stroke={NAVY} strokeWidth="1.6" />
        {lines(40, 18, [16, 13, 15, 10])}
      </g>
      {/* the folder's front */}
      <path d="M20 33.5C20 31.8 21.3 30.5 23 30.5H64C65.8 30.5 67 32.2 66.6 34L62.8 58.6C62.5 60 61.3 61 59.9 61H24.1C22.6 61 21.4 59.9 21.2 58.4Z" fill={BRAND.top} />
      <rect x="37" y="40" width="13" height="3.2" rx="1.6" fill={WHITE} opacity="0.9" />
      {/* a page lying beside it, its corner folded */}
      <g transform="rotate(10 80 44)">
        <path d="M70 29H83L89 35V58C89 59.1 88.1 60 87 60H70C68.9 60 68 59.1 68 58V31C68 29.9 68.9 29 70 29Z" fill={WHITE} stroke={NAVY} strokeWidth="1.6" />
        <path d="M83 29V35H89" fill={BRAND.paper} stroke={NAVY} strokeWidth="1.6" strokeLinejoin="round" />
        {lines(72, 40, [12, 9, 13])}
      </g>
    </g>
  );
}

/** The cube and wordmark together, for whichever mode is in force. */
export function Brand({ size = 36 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2">
      <Logo size={Math.round(size * 0.9)} />
      <Wordmark height={Math.round(size * 0.6)} />
    </span>
  );
}
