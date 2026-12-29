import { motion } from "framer-motion";
import { requestCaptureFe, requestCaptureAllFe } from "../lib/feCapture";

export function CaptureFeButton({ all = false, disabled = false }: { all?: boolean; disabled?: boolean }) {
  return (
    <motion.button
      whileHover={disabled ? undefined : { scale: 1.02 }}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      onClick={() => { if (!disabled) (all ? requestCaptureAllFe() : requestCaptureFe()); }}
      disabled={disabled}
      className="flex-1 max-w-[280px] py-6 px-4 rounded-xl bg-gradient-to-b from-secondary/20 to-secondary/5 border border-secondary/30 text-secondary-foreground font-semibold text-lg shadow-[0_0_15px_rgba(0,191,255,0.15)] hover:shadow-[0_0_25px_rgba(0,191,255,0.3)] transition-shadow duration-300 group disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
      data-testid={all ? "button-capture-all-fe" : "button-capture-fe"}
    >
      <span className="block group-active:text-white transition-colors">{all ? "CAPTURE ALL FE" : "CAPTURE FE"}</span>
    </motion.button>
  );
}
