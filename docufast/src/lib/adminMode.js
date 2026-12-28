// Admins land on the admin area. "View as customer" shows the customer app (until they go back).
const KEY = "df_admin_customer_view";
export const isAdmin = (user) => user?.role === "admin";
export const viewingAsCustomer = () => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } };
export const setCustomerView = (on) => {
  try { if (on) sessionStorage.setItem(KEY, "1"); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  try { window.dispatchEvent(new Event("df-admin-view")); } catch { /* ignore */ }
};

// The bottom bar carries "Back to admin" itself, so the floating button hides while one is on screen.
let navs = 0;
export const bottomNavMounted = () => navs > 0;
export const markBottomNav = (on) => {
  navs = Math.max(0, navs + (on ? 1 : -1));
  try { window.dispatchEvent(new Event("df-admin-view")); } catch { /* ignore */ }
};
