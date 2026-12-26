import { Link } from "react-router-dom";

/* SPARK wordmark: a small tilted marigold block + lowercase "spark" */
function Logo({ light = false, to = "/dashboard", size = "normal" }) {
  const text = { small: "text-xl", normal: "text-2xl", large: "text-3xl" }[size];
  return (
    <Link to={to} className="inline-flex items-center gap-2" aria-label="SPARK home">
      <span className="inline-block h-4 w-4 rotate-12 rounded-[3px] bg-marigold" />
      <span
        className={`font-[family-name:var(--font-display)] ${text} font-extrabold tracking-tight ${
          light ? "text-white" : "text-ink"
        }`}
      >
        spark
      </span>
    </Link>
  );
}

export default Logo;
