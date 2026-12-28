import React, { useState } from "react";
import { t, tf } from "@/lib/i18n";
import { useNavigate } from "react-router-dom";
import { Bell, Search as SearchIcon, User, X } from "lucide-react";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/lib/AuthContext";
import useNotifDot from "@/lib/useNotifDot";

export default function Header({ title, showSearch = false, onSearch, searchValue, intro, belowSearch, searchPlaceholder }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const dot = useNotifDot(user);
  const [photoFailed, setPhotoFailed] = useState(false);
  return (
    <header className="sticky top-0 z-30 bg-navy text-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <button onClick={() => navigate("/home")} className="flex items-center">
          <Logo variant="light" />
        </button>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button
            onClick={() => navigate("/notifications")}
            className="relative flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
            aria-label={dot ? t("Notifications, new updates") : t("Notifications")}
          >
            <Bell className="h-5 w-5" />
            {dot && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-gold" />}
          </button>
          <button
            onClick={() => navigate("/profile")}
            className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label={t("Profile")}
          >
            {user?.avatar_url && !photoFailed ? (
              <img src={user.avatar_url} alt="" onError={() => setPhotoFailed(true)} className="h-full w-full object-cover" />
            ) : (
              <User className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>
      {title && (
        <div className="mx-auto max-w-5xl px-4 pb-4">
          <h1 className="font-heading text-xl font-bold text-white">{title}</h1>
        </div>
      )}
      {intro && <div className="mx-auto max-w-5xl px-4 pb-3">{intro}</div>}
      {showSearch && (
        <div className="mx-auto max-w-5xl px-4 pb-4">
          <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 shadow-card">
            <SearchIcon className="h-5 w-5 text-muted-foreground" />
            <input
              {...(searchValue !== undefined ? { value: searchValue } : {})}
              onChange={(e) => onSearch?.(e.target.value)}
              placeholder={searchPlaceholder || t("What service do you need?")}
              enterKeyHint="search"
              className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            {searchValue && (
              <button onClick={() => onSearch?.("")} aria-label={t("Clear search")} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {belowSearch}
        </div>
      )}
    </header>
  );
}