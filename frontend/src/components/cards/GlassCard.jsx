function GlassCard({ children }) {
  return (
    <div
      className="
      rounded-[30px]
      bg-white/80
      backdrop-blur-xl
      shadow-xl
      border
      border-white
      p-8"
    >
      {children}
    </div>
  );
}

export default GlassCard;