import { motion } from "framer-motion";

function PrimaryButton({ children, onClick, type = "button" }) {
  return (
    <motion.button
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      type={type}
      onClick={onClick}
      className="
      w-full
      rounded-full
      bg-blue-500
      py-4
      text-lg
      font-bold
      text-white
      shadow-lg
      transition-all
      hover:bg-blue-600"
    >
      {children}
    </motion.button>
  );
}

export default PrimaryButton;