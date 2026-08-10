import { useEffect } from "react";
import { X } from "lucide-react";

function Modal({ open, onClose, children }) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B2B4B]/40 px-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[32px] border border-white bg-white p-8 shadow-[0_25px_70px_rgba(55,80,120,0.18)] sm:p-10"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-6 top-6 flex h-9 w-9 items-center justify-center rounded-full text-[#8190A7] transition hover:bg-[#F5F8FC] hover:text-[#243B67]"
        >
          <X size={18} />
        </button>

        {children}
      </div>
    </div>
  );
}

export default Modal;