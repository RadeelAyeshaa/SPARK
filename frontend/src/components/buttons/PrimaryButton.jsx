/* Kept for older imports. New screens use Button from components/ui.jsx. */
import { Button } from "../ui";

function PrimaryButton({ children, onClick, type = "button" }) {
  return (
    <Button type={type} onClick={onClick} size="lg" className="w-full">
      {children}
    </Button>
  );
}

export default PrimaryButton;
