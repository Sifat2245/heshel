import { useAuth } from "../../context/AuthContext";
import React from "react";
import { NavLink, Link } from "react-router";
import { useSession } from "../../lib/auth-client";
import { useLanguage } from "../../context/LanguageContext";
import Avatar from "../../components/ui/Avatar";
import GroupHoverLink from "../../features/groups/components/GroupHoverLink";
import { useGroupsListQuery } from "../../features/groups/hooks/useGroupQueries";
import defaultGroupCover from "../../assets/group/group-default.png";
// Microsoft Fluent Emoji 3D (MIT) — see assets/icons/3d/LICENSE-fluent-emoji.txt
import feedIcon from "../../assets/icons/3d/feed--house.png";
import friendsIcon from "../../assets/icons/3d/friends--handshake.png";
import groupsIcon from "../../assets/icons/3d/friends--people-hugging.png";
import messengerIcon from "../../assets/icons/3d/messenger--speech-balloon-red.png";
import cookbooksIcon from "../../assets/icons/3d/cookbooks--books.png";
import pantryIcon from "../../assets/icons/3d/pantry--canned-food.png";
import mealPlannerIcon from "../../assets/icons/3d/meal-planner--tear-off-calendar.png";
import recipeDraftsIcon from "../../assets/icons/3d/recipe-drafts--memo.png";
import settingsIcon from "../../assets/icons/3d/settings--gear.png";

const kitchenLinks = [
  { to: "/cookbook", label: "Cookbooks", icon: cookbooksIcon },
  { to: "/pantry", label: "My pantry", icon: pantryIcon },
  { to: "/meal-planner", label: "Meal planner", icon: mealPlannerIcon },
  { to: "/drafts", label: "Recipe drafts", icon: recipeDraftsIcon },
];

const settingsLink = { to: "/settings", label: "Settings", icon: settingsIcon };

const LeftSidebar = ({ compact = false }: { compact?: boolean }) => {
  const { data: session } = useSession();
  const { t } = useLanguage();
  const { user: authUser } = useAuth();
  const user = session?.user || authUser;

  const { data: rawGroups = [], isLoading: loadingGroups } = useGroupsListQuery(
    { limit: 8 },
    session?.session?.token
  );
  const groups = compact ? [] : rawGroups;

  const mainLinks = [
    { to: "/", label: t("feed"), icon: feedIcon },
    { to: "/friends", label: "Friends", icon: friendsIcon },
    { to: "/groups", label: t("groups"), icon: groupsIcon },
    { to: "/messages", label: "Messenger", icon: messengerIcon },
  ];

  function renderLink({ to, label, icon }: (typeof kitchenLinks)[number]) {
    return (
      <NavLink
        key={to}
        end={to === "/"}
        to={to}
        title={compact ? label : undefined}
        aria-label={compact ? label : undefined}
        className={({ isActive }) =>
          `flex items-center rounded-xl transition ${compact ? "h-11 w-11 justify-center" : "gap-3 px-3.5 py-3 text-base font-medium"} ${
            isActive
              ? "bg-gray-200/80 dark:bg-[#3a3b3c] text-[#e02f21]"
              : "text-gray-800 dark:text-gray-200 hover:bg-gray-200/60 dark:hover:bg-[#3a3b3c]"
          }`
        }
      >
        <span className={`grid shrink-0 place-items-center ${compact ? "size-7" : "size-9"}`}>
          <img src={icon} alt="" className={`object-contain ${compact ? "size-7" : "size-8"}`} />
        </span>
        {!compact && <span>{label}</span>}
      </NavLink>
    );
  }

  if (compact) {
    return (
      <nav aria-label="Sidebar navigation" className="space-y-2">
        {[...mainLinks, ...kitchenLinks, settingsLink].map(renderLink)}
      </nav>
    );
  }

  return (
    <aside className="w-full space-y-1.5 select-none">
      {/* 1. User Profile Row */}
      {user ? (
        <Link
          to={`/profile/${user.id}`}
          className="flex items-center gap-3.5 px-3.5 py-3 rounded-xl hover:bg-gray-200/60 dark:hover:bg-[#3a3b3c] transition text-base font-semibold text-gray-900 dark:text-white"
        >
          <Avatar src={user.image} alt={user.name} size="md" />
          <span className="truncate">{user.name}</span>
        </Link>
      ) : (
        <Link
          to="/login"
          className="flex items-center gap-3.5 px-3.5 py-3 rounded-xl hover:bg-gray-200/60 dark:hover:bg-[#3a3b3c] transition text-base font-semibold text-gray-900 dark:text-white"
        >
          <div className="w-9 h-9 rounded-full bg-red-100 dark:bg-red-950 text-[#e02f21] flex items-center justify-center font-bold text-sm">
            H
          </div>
          <span className="truncate">Sign In to Heshel</span>
        </Link>
      )}

      {mainLinks.map(renderLink)}

      <div className="px-3.5 pt-4 pb-1 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
        My kitchen
      </div>
      {kitchenLinks.map(renderLink)}
      {user && renderLink(settingsLink)}

      {/* Divider */}
      <div className="border-t border-gray-200 dark:border-gray-800 my-2.5 pt-1"></div>

      {/* "Your shortcuts" / Groups List Section */}
      <div className="space-y-1.5">
        <div className="px-3.5 py-1.5 flex items-center justify-between">
          <span className="text-sm font-black text-gray-500 uppercase tracking-wider">
            Your shortcuts
          </span>
          <Link
            to="/groups"
            className="text-sm font-bold text-[#e02f21] hover:underline"
          >
            See all
          </Link>
        </div>

        {loadingGroups ? (
          <div className="px-3.5 py-2 space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="w-10 h-10 rounded-xl bg-gray-200 dark:bg-gray-800 shrink-0"></div>
                <div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-3/4"></div>
              </div>
            ))}
          </div>
        ) : groups.length > 0 ? (
          groups.map((g) => (
            <GroupHoverLink
              key={g.id}
              group={g}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-gray-200/60 dark:hover:bg-[#3a3b3c] transition text-base font-medium text-gray-800 dark:text-gray-200 group"
            >
              <img
                src={
                  g.coverImage ||
                  defaultGroupCover
                }
                alt={g.name}
                className="w-10 h-10 rounded-xl object-cover shrink-0 border border-gray-200 dark:border-gray-700 shadow-2xs"
              />
              <span className="truncate group-hover:text-[#e02f21] transition">
                {g.name}
              </span>
            </GroupHoverLink>
          ))
        ) : (
          <div className="px-3.5 py-2 text-base text-gray-400">
            No groups yet.{" "}
            <Link
              to="/groups/create"
              className="text-[#e02f21] underline font-bold"
            >
              Create one!
            </Link>
          </div>
        )}
      </div>

      {/* Mini Footer */}
      <div className="px-3.5 pt-4 text-sm text-gray-400 dark:text-gray-500 leading-relaxed">
        <p>Heshel © 2026 • Bengali Culinary Network</p>
        <p className="mt-0.5">Privacy • Terms • Multilingual EN & বাং</p>
      </div>
    </aside>
  );
};

export default LeftSidebar;
