import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Shield } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin, setCustomerView, viewingAsCustomer } from "@/lib/adminMode";

// Shown to an admin who is looking at the customer app: one tap back to the admin area.
export default function AdminViewBar() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [on, setOn] = useState(viewingAsCustomer());
  useEffect(() => {
    const f = () => setOn(viewingAsCustomer());
    window.addEventListener("df-admin-view", f);
    return () => window.removeEventListener("df-admin-view", f);
  }, []);
  if (!isAdmin(user) || !on || pathname.startsWith("/admin") || pathname === "/service-editor") return null;
  return (
    <button
      type="button"
      onClick={() => { setCustomerView(false); navigate("/admin-dashboard"); }}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+76px)] left-1/2 z-[60] flex h-10 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-navy px-4 text-xs font-bold text-white shadow-xl ring-2 ring-gold"
    >
      <Shield className="h-4 w-4 text-gold" /> Back to admin
    </button>
  );
}
