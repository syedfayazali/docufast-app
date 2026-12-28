import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// The DocuFast Android app asks window.dfBack() when the phone's Back button is pressed:
// true = handled here, "exit" = main screen (the app asks "Exit DocuFast?"), false = the app goes back in history.
const MAIN = new Set(["/home", "/welcome", "/login", "/"]);
const TABS = new Set(["/services", "/book-appointment", "/orders", "/profile", "/documents"]);

export default function NativeBack() {
  const location = useLocation();
  const navigate = useNavigate();
  const where = useRef(location.pathname);
  where.current = location.pathname;

  useEffect(() => {
    window.dfBack = () => {
      if (window.__dfTour) { window.__dfTour.close(); return true; }
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return true;
      }
      const p = where.current;
      if (MAIN.has(p)) return "exit";
      if (TABS.has(p)) { navigate("/home"); return true; }
      return false;
    };
    return () => { delete window.dfBack; };
  }, [navigate]);
  return null;
}
