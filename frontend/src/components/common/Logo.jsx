import { useNavigate } from "react-router-dom";
import logo from "../../assets/logos/spark-logo.png";

function Logo({ size = "normal", clickable = true }) {
  const navigate = useNavigate();

  const sizes = {
    small: "h-10",
    normal: "h-14",
    large: "h-20",
  };

  const content = (
    <div className="flex items-center gap-3">
      <img
        src={logo}
        alt="SPARK"
        className={`${sizes[size]} w-auto object-contain`}
      />

      <div className="leading-tight">
        <div className="font-[Quicksand] text-xl font-bold text-[#243B67]">
          SPARK
        </div>

        <div className="text-[10px] font-semibold tracking-wide text-[#7896C1]">
          Screening Program for Autism Risk in Kids
        </div>
      </div>
    </div>
  );

  if (!clickable) {
    return content;
  }

  return (
    <button
      type="button"
      onClick={() => navigate("/dashboard")}
      className="transition duration-200 hover:scale-[1.02]"
    >
      {content}
    </button>
  );
}

export default Logo;