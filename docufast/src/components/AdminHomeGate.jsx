import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin, viewingAsCustomer } from "@/lib/adminMode";

// The app's start page (/home): an admin goes to the admin area unless they chose "View as customer".
export default function AdminHomeGate({ children }) {
  const { user } = useAuth();
  if (isAdmin(user) && !viewingAsCustomer()) return <Navigate to="/admin-dashboard" replace />;
  return children;
}
