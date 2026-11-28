import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

function initialTheme() {
  try {
    return localStorage.getItem("universal-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function ThemeToggle({ className = "" }) {
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("universal-theme", theme); } catch { /* Storage is optional. */ }
  }, [theme]);

  const dark = theme === "dark";
  return (
    <motion.button type="button" whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"} onClick={() => setTheme(dark ? "light" : "dark")}
      className={`studio-secondary !px-2.5 ${className}`}>
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </motion.button>
  );
}
