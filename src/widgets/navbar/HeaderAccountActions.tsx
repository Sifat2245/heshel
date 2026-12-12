import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Bell, Globe, LogOut, MessageCircle, Moon, Settings, Sun, UserCheck, Users } from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import { useAuth } from "../../context/AuthContext";
import { useChatDock } from "../../context/ChatDockContext";
import { useLanguage } from "../../context/LanguageContext";
import { useNotifications } from "../../context/NotificationContext";
import { useDarkMode } from "../../context/ThemeContext";
import MessengerDropdown from "../../features/messenger/components/MessengerDropdown";
import NotificationDropdown from "../../features/notifications/components/NotificationDropdown";
import { useSession } from "../../lib/auth-client";
import { isDemoMode } from "../../lib/demo/demo-store";

type Panel = "messages" | "notifications" | "account";

const iconButton = "relative size-9 shrink-0 place-items-center rounded-full bg-[#f0f2f5] text-gray-700 transition hover:bg-gray-200 sm:size-10 dark:bg-[#3a3b3c] dark:text-gray-200 dark:hover:bg-gray-700";
const menuRow = "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800";
const loginButton = "rounded-full bg-[#e02f21] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#c22417]";
const accountLinks = [
  { to: "/friends", label: "Friends & Requests", icon: UserCheck },
  { to: "/groups", label: "Your Groups", icon: Users },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/settings", label: "Settings & Privacy", icon: Settings },
];

function UnreadBadge({ count, max }: { count: number; max?: number }) {
  if (!count) return null;
  return (
    <span aria-hidden="true" className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-[#e02f21] px-1 text-xs leading-5 font-bold text-white ring-2 ring-white dark:ring-[#242526]">
      {max && count > max ? `${max}+` : count}
    </span>
  );
}

export default function HeaderAccountActions({
  compact = false,
  onSignIn,
}: { compact?: boolean; onSignIn?: () => void }) {
  const { data: session } = useSession();
  const { user: authUser, logoutUser } = useAuth();
  const user = session?.user || authUser;
  const { darkMode, setDarkMode } = useDarkMode();
  const { language, toggleLanguage } = useLanguage();
  const { notifications, loading, unreadCount, markRead, markAllRead, respond } = useNotifications();
  const { conversations, markChatRead } = useChatDock();
  const unreadMessages = conversations.reduce((sum, chat) => sum + chat.unreadCount, 0);
  const location = useLocation();
  const navigate = useNavigate();
  const actions = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);

  useEffect(() => setPanel(null), [location.key]);
  useEffect(() => {
    if (!panel) return;
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !actions.current?.contains(event.target)) setPanel(null);
    };
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [panel]);

  const close = () => setPanel(null);
  const toggle = (next: Panel) => setPanel((current) => current === next ? null : next);
  const openMessages = (chatId?: string) => {
    close();
    if (chatId) markChatRead(chatId);
    void navigate(chatId ? `/messages?chat=${encodeURIComponent(chatId)}` : "/messages");
  };
  const popoverAnchor = compact ? "md:relative" : "relative";

  if (!user) {
    return onSignIn
      ? <button type="button" onClick={onSignIn} className={loginButton}>Log in</button>
      : <Link to="/login" className={loginButton}>Log In</Link>;
  }

  return (
    <div ref={actions} className="flex shrink-0 items-center gap-1.5 sm:gap-2"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !panel) return;
        event.preventDefault();
        event.stopPropagation();
        actions.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
        close();
      }}
    >
      <div className={popoverAnchor}>
        <button type="button" onClick={() => toggle("messages")} title="Messenger"
          aria-label={unreadMessages ? `Messenger, ${unreadMessages} unread` : "Messenger"}
          aria-expanded={panel === "messages"} className={`grid ${iconButton}`}>
          <MessageCircle size={20} aria-hidden="true" />
          <UnreadBadge count={unreadMessages} max={9} />
        </button>
        {panel === "messages" && (
          <MessengerDropdown onClose={close} onOpenFullChat={openMessages}
            onSelectConversation={compact ? openMessages : undefined} />
        )}
      </div>

      <div className={popoverAnchor}>
        <button type="button" onClick={() => toggle("notifications")} title="Notifications"
          aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
          aria-expanded={panel === "notifications"} className={`grid ${iconButton}`}>
          <Bell size={20} aria-hidden="true" />
          <UnreadBadge count={unreadCount} />
        </button>
        {panel === "notifications" && (
          <NotificationDropdown notifications={notifications} loading={loading} onClose={close}
            onMarkAllRead={markAllRead} onMarkRead={(id: string) => markRead([id])} onAction={respond} />
        )}
      </div>

      {!compact && (
        <>
          <button type="button" onClick={toggleLanguage} title="Toggle Language" aria-label="Toggle language" className={`${iconButton} hidden font-bold lg:grid`}>
            {language === "en" ? "বাং" : "EN"}
          </button>
          <button type="button" onClick={() => setDarkMode(!darkMode)} title="Toggle Dark Mode" aria-label="Toggle dark mode" className={`${iconButton} hidden lg:grid`}>
            {darkMode ? <Sun size={19} className="text-amber-400" /> : <Moon size={19} />}
          </button>
        </>
      )}

      <div className={popoverAnchor}>
        <button type="button" onClick={() => toggle("account")} aria-label="Account menu" aria-expanded={panel === "account"}
          className="flex shrink-0 items-center rounded-full p-0.5 transition hover:bg-gray-100 dark:hover:bg-gray-800">
          <Avatar src={user.image} alt={user.name} size="md" />
        </button>
        {panel === "account" && (
          <div className="social-popover absolute right-0 top-full z-50 mt-2 max-h-[80dvh] w-72 overflow-y-auto rounded-2xl border border-gray-100 bg-white p-2.5 shadow-2xl sm:w-80 dark:border-gray-800 dark:bg-[#242526]">
            {isDemoMode() && <p className="px-3 py-2 text-xs text-gray-500">Demo preview · Changes stay in this browser</p>}
            <Link to={`/profile/${user.id}`} onClick={close} className={`${menuRow} mb-1`}>
              <Avatar src={user.image} alt="" size="md" />
              <span className="min-w-0">
                <span className="block truncate text-base font-bold text-gray-900 dark:text-white">{user.name}</span>
                <span className="block text-sm text-gray-500 dark:text-gray-400">View your profile</span>
              </span>
            </Link>
            <div className={`my-1 border-y border-gray-100 py-1 dark:border-gray-800 ${compact ? "" : "lg:hidden"}`}>
              <button type="button" onClick={toggleLanguage} className={`${menuRow} w-full`}>
                <Globe size={19} aria-hidden="true" />
                Language
                <span className="ml-auto text-xs font-bold text-[#e02f21]">{language === "en" ? "বাংলা" : "English"}</span>
              </button>
              <button type="button" onClick={() => setDarkMode(!darkMode)} className={`${menuRow} w-full`}>
                {darkMode ? <Sun size={19} className="text-amber-400" /> : <Moon size={19} />}
                Appearance
                <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">{darkMode ? "Dark" : "Light"}</span>
              </button>
            </div>
            {accountLinks.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} onClick={close} className={menuRow}>
                <Icon size={19} aria-hidden="true" />
                {label}
              </Link>
            ))}
            <button type="button" onClick={logoutUser} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-red-600 transition hover:bg-red-50 dark:hover:bg-red-950/30">
              <LogOut size={19} aria-hidden="true" />
              {isDemoMode() ? "Exit demo" : "Log Out"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
