import { Link } from "react-router-dom";

/* Hand-drawn toy blocks spelling S-P-A-R-K */
const BLOCKS = [
  { letter: "S", fill: "var(--color-coral)", rotate: -6, y: 6 },
  { letter: "P", fill: "var(--color-marigold)", rotate: 4, y: 0 },
  { letter: "A", fill: "var(--color-mint)", rotate: -3, y: 10 },
  { letter: "R", fill: "var(--color-sky)", rotate: 5, y: 2 },
  { letter: "K", fill: "var(--color-coral)", rotate: -5, y: 8 },
];

function ToyBlocks() {
  return (
    <svg viewBox="0 0 380 100" className="w-full max-w-[380px]" aria-hidden="true">
      {BLOCKS.map((b, i) => {
        const x = 6 + i * 74;
        return (
          <g key={b.letter} transform={`rotate(${b.rotate} ${x + 32} ${b.y + 40})`}>
            {/* block side, gives a little depth */}
            <path
              d={`M${x + 4} ${b.y + 8} h64 v64 h-64 z`}
              fill="#000"
              opacity="0.25"
            />
            <path
              d={`M${x + 1} ${b.y + 2} q32 -3 63 1 q2 31 -1 63 q-31 2 -62 -1 q-2 -32 0 -63 z`}
              fill={b.fill}
              stroke="#1c1f24"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <text
              x={x + 32}
              y={b.y + 47}
              textAnchor="middle"
              fontFamily="Bricolage Grotesque, sans-serif"
              fontWeight="800"
              fontSize="36"
              fill="#1c1f24"
            >
              {b.letter}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function Wordmark({ light = false }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2">
      <span className="inline-block h-4 w-4 rotate-12 rounded-[3px] bg-marigold" />
      <span
        className={`font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight ${
          light ? "text-white" : "text-ink"
        }`}
      >
        spark
      </span>
    </Link>
  );
}

export { Field, Notice, PrimaryButton } from "../ui";

/* Split screen: charcoal block on the left, form on the right */
function AuthLayout({ headline, description, children }) {
  return (
    <main className="grid min-h-screen bg-paper lg:grid-cols-[1.1fr_1fr]">
      {/* LEFT */}
      <aside className="flex flex-col justify-between bg-brand px-8 py-8 text-white sm:px-12 lg:px-16 lg:py-12">
        <Wordmark light />

        <div className="my-12 lg:my-0">
          <h1 className="max-w-[14ch] font-[family-name:var(--font-display)] text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            {headline}
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-white/75">{description}</p>
        </div>

        <div className="hidden sm:block">
          <ToyBlocks />
          <p className="mt-6 text-xs text-white/50">
            SPARK: Screening Program for Autism Risk in Kids. A screening aid, not a diagnosis.
          </p>
        </div>
      </aside>

      {/* RIGHT */}
      <section className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-[400px]">{children}</div>
      </section>
    </main>
  );
}

export default AuthLayout;
