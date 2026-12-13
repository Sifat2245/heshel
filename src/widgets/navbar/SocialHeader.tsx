import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router";
import { useSession } from "../../lib/auth-client";
import { useAuth } from "../../context/AuthContext";
import FloatingChatDock from "../../features/messenger/components/FloatingChatDock";
import LeftSidebar from "../left-sidebar/LeftSidebar";
import { isDemoMode } from "../../lib/demo/demo-store";
import logo from "../../assets/logo.png";
import {
  Home,
  Users,
  Search,
  ChefHat,
  MessageSquare,
  Clock,
  X,
  UserCheck,
  Menu,
  SlidersHorizontal,
  ArrowLeft,
} from "lucide-react";
import HeaderSearchDropdown from "./HeaderSearchDropdown";
import HeaderAccountActions from "./HeaderAccountActions";
import {
  searchApi,
  type RecentSearchItem,
  type UserSearchResult,
  type GroupSearchResult,
} from "../../features/search/api/search.api";

export interface SocialHeaderProps {
  onToggleLeftSidebar?: () => void;
  onToggleRightSidebar?: () => void;
  hasActiveFilters?: boolean;
}

const SocialHeader: React.FC<SocialHeaderProps> = ({
  onToggleLeftSidebar,
  onToggleRightSidebar,
  hasActiveFilters = false,
}) => {
  const { data: session } = useSession();
  const { user: authUser } = useAuth();
  const user = session?.user || authUser;
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);
  const [loadingRecentSearches, setLoadingRecentSearches] = useState(Boolean(user));
  const [suggestions, setSuggestions] = useState<{
    users: UserSearchResult[];
    groups: GroupSearchResult[];
  }>({ users: [], groups: [] });
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [globalMenuOpen, setGlobalMenuOpen] = useState(false);

  useEffect(() => {
    setIsSearchOpen(false);
    setIsMobileSearchOpen(false);
    setGlobalMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!globalMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGlobalMenuOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [globalMenuOpen]);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  // Load recent searches from backend DB
  const loadRecentSearches = useCallback(async () => {
    if (!user?.id) return;
    setLoadingRecentSearches(true);
    try {
      const items = await searchApi.getRecentSearches(10);
      setRecentSearches(items);
    } catch (err) {
      console.warn("Failed to load recent searches:", err);
    } finally {
      setLoadingRecentSearches(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadRecentSearches();
  }, [loadRecentSearches]);

  // Debounced search suggestions (Users & Groups ONLY, no posts)
  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSuggestions({ users: [], groups: [] });
      setLoadingSuggestions(false);
      return;
    }

    let cancelled = false;
    setLoadingSuggestions(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchApi.getSearchSuggestions(q);
        if (!cancelled) setSuggestions(res);
      } catch (err) {
        if (!cancelled) setSuggestions({ users: [], groups: [] });
        console.warn("Failed to fetch search suggestions:", err);
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !searchContainerRef.current?.contains(event.target)) {
        setIsSearchOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsSearchOpen(false);
        setIsMobileSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const handleSelectQuery = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setIsSearchOpen(false);
    setIsMobileSearchOpen(false);
    setSearch("");
    searchApi.saveRecentSearch(clean, "KEYWORD").then(() => loadRecentSearches());
    navigate(`/search?q=${encodeURIComponent(clean)}`);
  };

  const handleSelectUser = (u: UserSearchResult) => {
    setIsSearchOpen(false);
    setIsMobileSearchOpen(false);
    setSearch("");
    searchApi.saveRecentSearch(u.name, "USER", u.id).then(() => loadRecentSearches());
    navigate(`/profile/${u.id}`);
  };

  const handleSelectGroup = (g: GroupSearchResult) => {
    setIsSearchOpen(false);
    setIsMobileSearchOpen(false);
    setSearch("");
    searchApi.saveRecentSearch(g.name, "GROUP", g.id).then(() => loadRecentSearches());
    navigate(`/group/${g.slug}`);
  };

  const handleRemoveRecent = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches((prev) => prev.filter((s) => s.id !== id));
    await searchApi.removeRecentSearch(id);
  };

  const handleClearAllRecent = async () => {
    setRecentSearches([]);
    await searchApi.clearRecentSearches();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) {
      handleSelectQuery(search.trim());
    }
  };

  // Determine current active top tab
  const currentPath = location.pathname;
  const currentType = searchParams.get("type");
  const currentFilter = searchParams.get("filter");

  const isHomeActive = currentPath === "/" && !currentType && !currentFilter;
  const isFriendsActive = currentPath.startsWith("/friends");
  const isRecipesActive = currentPath === "/" && currentType === "RECIPE";
  const isThoughtsActive = currentPath === "/" && currentType === "CASUAL";
  const isGroupsActive = currentPath.startsWith("/group");

  const navTabs = [
    { to: "/", label: "Home (All Posts)", icon: Home, isActive: isHomeActive },
    {
      to: "/friends",
      label: "Friends",
      icon: UserCheck,
      isActive: isFriendsActive,
    },
    {
      to: "/?type=RECIPE",
      label: "Recipes Only",
      icon: ChefHat,
      isActive: isRecipesActive,
    },
    {
      to: "/groups",
      label: "Foodie Groups",
      icon: Users,
      isActive: isGroupsActive,
    },
    {
      to: "/?type=CASUAL",
      label: "Foodie Thoughts",
      icon: MessageSquare,
      isActive: isThoughtsActive,
    },
  ];

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 w-full bg-white dark:bg-[#242526] border-b border-gray-200 dark:border-gray-800 shadow-xs select-none">
        {/* 1. Main Header Bar (h-14) */}
        <div className="relative h-14 px-3 sm:px-4 flex items-center justify-between">
          {/* Left: Brand Logo, Mobile Drawer Toggle & Desktop Search */}
          <div
            ref={searchContainerRef}
            className="flex items-center gap-2 sm:gap-3 min-w-0"
          >
            {/* Mobile Left Sidebar Toggle Button */}
            {
              <button
                type="button"
                onClick={onToggleLeftSidebar || (() => setGlobalMenuOpen(true))}
                aria-label="Open navigation menu"
                className="lg:hidden w-9 h-9 rounded-full bg-[#f0f2f5] dark:bg-[#3a3b3c] hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center justify-center transition cursor-pointer shrink-0"
                title="Open Navigation Menu"
              >
                <Menu size={19} />
              </button>
            }

            {/* Logo */}
            <Link to="/" className="flex-shrink-0 flex items-center">
              <img
                src={logo}
                alt="Heshel"
                className="h-9 w-9 object-contain rounded-xl"
              />
              {isDemoMode() && (
                <span className="hidden xl:inline ml-2 text-[10px] rounded-full bg-red-50 dark:bg-red-950/40 px-2 py-1 text-[#b92b20] dark:text-red-300 font-bold">
                  Demo
                </span>
              )}
            </Link>

            {/* Desktop Search Input Box (Visible on md and larger screens) */}
            <div className="hidden xl:block relative w-60 2xl:w-72">
              <form onSubmit={handleSearchSubmit}>
                <Search
                  size={17}
                  className="absolute left-3.5 top-2.5 text-gray-400"
                />
                <input
                  type="text"
                  value={search}
                  onFocus={() => setIsSearchOpen(true)}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search recipes, chefs..."
                  className="w-full pl-10 pr-3.5 py-2.5 bg-[#f0f2f5] dark:bg-[#3a3b3c] hover:bg-gray-200/70 rounded-full text-base focus:bg-white dark:focus:bg-[#3a3b3c] focus:outline-none dark:text-white transition shadow-2xs"
                />
              </form>

              {/* Desktop Recent Searches & Autocomplete Dropdown */}
              {isSearchOpen && (
                <div className="absolute left-0 top-12 w-80 sm:w-96 bg-white dark:bg-[#242526] rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800 z-50 animate-in fade-in slide-in-from-top-2 duration-150 overflow-hidden">
                  <HeaderSearchDropdown
                    query={search}
                    onSelectQuery={handleSelectQuery}
                    onSelectUser={handleSelectUser}
                    onSelectGroup={handleSelectGroup}
                    recentSearches={recentSearches}
                    loadingRecentSearches={loadingRecentSearches}
                    onRemoveRecent={handleRemoveRecent}
                    onClearAllRecent={handleClearAllRecent}
                    suggestions={suggestions}
                    loadingSuggestions={loadingSuggestions}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Center: Facebook Central Tabs (Desktop Only: md:flex) */}
          <nav className="hidden md:flex items-center justify-center flex-1 max-w-[640px] 2xl:max-w-[700px] h-full mx-auto px-2 gap-1 sm:gap-2">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  title={tab.label}
                  aria-label={tab.label}
                  aria-current={tab.isActive ? "page" : undefined}
                  className={`flex-1 max-w-[110px] lg:max-w-[124px] h-full flex items-center justify-center relative cursor-pointer border-b-[3px] transition duration-150 ${
                    tab.isActive
                      ? "border-[#e02f21] text-[#e02f21]"
                      : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                  }`}
                >
                  <div
                    className={`w-full h-[46px] my-auto rounded-xl flex items-center justify-center transition duration-150 ${
                      tab.isActive
                        ? ""
                        : "hover:bg-gray-100 dark:hover:bg-[#3a3b3c]"
                    }`}
                  >
                    <Icon
                      size={26}
                      className={tab.isActive ? "text-[#e02f21]" : "text-gray-500 dark:text-gray-400"}
                      strokeWidth={tab.isActive ? 2.3 : 2}
                    />
                  </div>
                </Link>
              );
            })}
          </nav>

          {/* Right: Action Controls (Mobile Search, Filters, Bell, Lang, Theme, Avatar) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 justify-end">
            {/* Mobile Search Toggle Button (Visible on screens < md) */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSearchOpen(true);
                setIsSearchOpen(true);
              }}
              className="xl:hidden w-9 h-9 rounded-full bg-[#f0f2f5] dark:bg-[#3a3b3c] hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center justify-center transition cursor-pointer shrink-0"
              title="Search recipes, chefs..."
            >
              <Search size={18} />
            </button>

            {/* Mobile Recipe Filter Toggle Button */}
            {onToggleRightSidebar && (
              <button
                type="button"
                onClick={onToggleRightSidebar}
                className="feed-filter-panel:hidden relative w-9 h-9 rounded-full bg-[#f0f2f5] dark:bg-[#3a3b3c] hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center justify-center transition cursor-pointer shrink-0"
                title="Feed filters"
                aria-label="Feed filters"
                aria-haspopup="dialog"
              >
                <SlidersHorizontal size={18} />
                {hasActiveFilters && (
                  <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-[#e02f21] rounded-full ring-2 ring-white dark:ring-[#242526]" />
                )}
              </button>
            )}

            <HeaderAccountActions />
          </div>

          {/* 2. Mobile Full-Screen / Overlay Search Bar */}
          {isMobileSearchOpen && (
            <div
              ref={mobileSearchRef}
              className="absolute inset-0 bg-white dark:bg-[#242526] z-50 px-3 flex items-center gap-2 animate-in fade-in duration-100"
            >
              <button
                type="button"
                onClick={() => {
                  setIsMobileSearchOpen(false);
                  setIsSearchOpen(false);
                }}
                className="w-9 h-9 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center transition cursor-pointer shrink-0"
                title="Back"
              >
                <ArrowLeft size={20} />
              </button>

              <form onSubmit={handleSearchSubmit} className="flex-1 relative">
                <Search
                  size={18}
                  className="absolute left-3.5 top-2.5 text-gray-400"
                />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onFocus={() => setIsSearchOpen(true)}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search recipes, chefs..."
                  className="w-full pl-10 pr-9 py-2 bg-[#f0f2f5] dark:bg-[#3a3b3c] rounded-full text-base focus:outline-none dark:text-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                )}
              </form>

              {/* Mobile Search Dropdown Overlay */}
              {isSearchOpen && (
                <div className="absolute left-0 top-14 w-full bg-white dark:bg-[#242526] shadow-2xl border-b border-gray-100 dark:border-gray-800 z-50 animate-in fade-in max-h-[calc(100vh-60px)] overflow-y-auto">
                  <HeaderSearchDropdown
                    query={search}
                    onSelectQuery={handleSelectQuery}
                    onSelectUser={handleSelectUser}
                    onSelectGroup={handleSelectGroup}
                    recentSearches={recentSearches}
                    loadingRecentSearches={loadingRecentSearches}
                    onRemoveRecent={handleRemoveRecent}
                    onClearAllRecent={handleClearAllRecent}
                    suggestions={suggestions}
                    loadingSuggestions={loadingSuggestions}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Mobile Navigation Tab Bar (Second Row: h-11, Visible on screens < md) */}
        <nav className="md:hidden flex items-center justify-around w-full h-11 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-[#242526] px-1">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.to}
                to={tab.to}
                title={tab.label}
                className={`flex-1 h-full flex items-center justify-center border-b-2 transition duration-150 cursor-pointer ${
                  tab.isActive
                    ? "border-[#e02f21] text-[#e02f21]"
                    : "border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-gray-200"
                }`}
              >
                <Icon size={22} />
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Floating Bottom-Right Chat Popup / Dock (Desktop only: hidden on mobile) */}
      <div className="hidden md:block">
        <FloatingChatDock />
      </div>

      {/* Mobile Left Sidebar Drawer */}
      {globalMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex animate-in fade-in duration-150">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setGlobalMenuOpen(false)}
          />
          {/* Slide-out Drawer Panel */}
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation sidebar"
            className="relative w-[300px] max-w-[85vw] bg-white dark:bg-[#242526] h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200"
          >
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-800">
              <span className="font-bold text-base text-gray-900 dark:text-white">
                Menu
              </span>
              <button
                type="button"
                onClick={() => setGlobalMenuOpen(false)}
                aria-label="Close navigation sidebar"
                className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div
              className="flex-1 overflow-y-auto p-3"
              onClick={() => setGlobalMenuOpen(false)}
            >
              <LeftSidebar />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default SocialHeader;
