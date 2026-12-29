import React, { useState } from "react";
import { t } from "@/lib/i18n";
import { useNavigate } from "react-router-dom";
import { Bell, ChevronLeft, Search as SearchIcon, User, X } from "lucide-react";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/lib/AuthContext";
import useNotifDot from "@/lib/useNotifDot";
import SearchHintTicker, { usePrefersReducedMotion } from "@/components/SearchHintTicker";

// Two looks, both from the B1 design:
//  • no title  → the Home bar: logo, theme, bell, profile (+ optional intro and search)
//  • with title → inner page: round back button, big title, small subtitle (+ optional search)
export default function Header({ title, subtitle, back, right, showSearch = false, onSearch, searchValue, intro, belowSearch, searchPlaceholder, searchHints, backdrop }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const dot = useNotifDot(user);
  const [photoFailed, setPhotoFailed] = useState(false);
  // Moving hint (Home): only while the box is empty and not being typed in.
  const [focused, setFocused] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const showTicker = !!searchHints?.length && !focused && !searchValue && !reduceMotion;
  const searchBox = showSearch && (
    <div className="relative mx-auto max-w-5xl px-4 pb-4">
      <div className="flex items-center gap-2 rounded-[14px] bg-white px-3.5 py-3 shadow-card">
        <SearchIcon className="h-5 w-5 text-muted-foreground" />
        <span className="relative min-w-0 flex-1">
          <input
            {...(searchValue !== undefined ? { value: searchValue } : {})}
            onChange={(e) => onSearch?.(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={showTicker ? "" : searchPlaceholder || t("What service do you need?")}
            aria-label={searchPlaceholder || t("What service do you need?")}
            enterKeyHint="search"
            className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          {showTicker && <SearchHintTicker hints={searchHints} />}
        </span>
        {searchValue && (
          <button onClick={() => onSearch?.("")} aria-label={t("Clear search")} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {belowSearch}
    </div>
  );
  const goBack = () => {
    if (typeof back === "function") return back();
    if (typeof back === "string") return navigate(back);
    if (window.history.length > 1) navigate(-1); else navigate("/home");
  };

  if (title) {
    return (
      <header className="sticky top-0 z-30 rounded-b-[26px] bg-navy text-white pt-[env(safe-area-inset-top)] shadow-[0_6px_20px_-12px_rgba(10,46,110,0.6)]">
        <div className="mx-auto flex max-w-5xl items-center gap-2.5 px-4 pb-[18px] pt-4">
          {back !== false && (
            <button onClick={goBack} aria-label={t("Back")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white hover:bg-white/20">
              <ChevronLeft className="h-5 w-5" strokeWidth={2.4} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-[21px] font-extrabold leading-tight text-white">{title}</h1>
            {subtitle && <p className="mt-0.5 text-xs leading-snug text-[#C9D3E8]">{subtitle}</p>}
          </div>
          {right}
        </div>
        {showSearch && <div className="-mt-1">{searchBox}</div>}
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 rounded-b-[26px] bg-navy text-white pt-[env(safe-area-inset-top)]">
      {/* Home's festival or season look sits behind everything, so search and buttons stay clear */}
      {backdrop}
      <div className="relative mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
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
      {intro && <div className="relative mx-auto max-w-5xl px-4 pb-3">{intro}</div>}
      {searchBox}
    </header>
  );
}