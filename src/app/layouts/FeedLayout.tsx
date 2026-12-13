import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import Modal from "../../components/ui/Modal";
import type { FeedFilters } from "../../features/posts/model/feed-filters";
import SocialHeader from "../../widgets/navbar/SocialHeader";
import LeftSidebar from "../../widgets/left-sidebar/LeftSidebar";
import RightSidebar from "../../widgets/right-sidebar/RightSidebar";

export interface FeedLayoutProps {
  children: React.ReactNode;
  scrollContainerRef?: React.Ref<HTMLElement>;
  filters: FeedFilters;
  hasActiveFilters: boolean;
  onApplyFilters: (filters: FeedFilters) => void;
  onResetFilters: () => void;
}

export const FeedLayout: React.FC<FeedLayoutProps> = ({
  children,
  scrollContainerRef,
  filters,
  hasActiveFilters,
  onApplyFilters,
  onResetFilters,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileMenuOpen(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [isMobileMenuOpen]);

  return (
    <div className="h-dvh flex flex-col overflow-hidden bg-[#f0f2f5] text-gray-900 transition-colors dark:bg-[#18191a] dark:text-gray-100">
      <SocialHeader
        onToggleLeftSidebar={() => setIsMobileMenuOpen((prev) => !prev)}
        onToggleRightSidebar={() => setIsFilterOpen(true)}
        hasActiveFilters={hasActiveFilters}
      />

      <section ref={scrollContainerRef} aria-label="Feed" className="mt-[100px] min-h-0 flex-1 overflow-x-hidden overflow-y-auto md:mt-14">
        <div className="grid min-h-full items-start lg:grid-cols-[15rem_minmax(0,1fr)] feed-filter-panel:grid-cols-[clamp(16rem,16.67vw,20rem)_minmax(0,1fr)_clamp(15rem,15vw,18rem)]">
          <aside aria-label="Feed navigation" tabIndex={0}
            className="sidebar-scrollbar sticky top-0 hidden h-[calc(100dvh-3.5rem)] overflow-y-auto px-3 pt-4 pb-6 lg:block">
            <LeftSidebar />
          </aside>

          <main className="min-w-0 py-0 sm:px-4 sm:py-5 2xl:px-6">
            <div className="mx-auto max-w-[760px] space-y-2.5 sm:space-y-4 xl:max-w-[800px]">
              {children}
            </div>
          </main>

          <aside aria-label="Filter controls" className="sticky top-0 hidden px-3 pt-4 pb-4 feed-filter-panel:block">
            <RightSidebar key={filterKey} value={filters} onApply={onApplyFilters} onReset={onResetFilters} />
          </aside>
        </div>
      </section>

      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setIsMobileMenuOpen(false)} />
          <div role="dialog" aria-modal="true" aria-label="Navigation menu"
            className="relative z-10 flex h-full w-[300px] max-w-[85vw] flex-col bg-white shadow-2xl animate-in slide-in-from-left dark:bg-[#242526]">
            <div className="flex items-center justify-between border-b border-gray-100 p-4 dark:border-gray-800">
              <span className="font-bold">Navigation Menu</span>
              <button type="button" onClick={() => setIsMobileMenuOpen(false)} aria-label="Close navigation menu"
                className="flex size-9 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3" onClick={() => setIsMobileMenuOpen(false)}>
              <LeftSidebar />
            </div>
          </div>
        </div>
      )}

      <Modal isOpen={isFilterOpen} onClose={() => setIsFilterOpen(false)} title="Feed filters" maxWidth="max-w-md">
        {isFilterOpen && (
          <RightSidebar
            key={filterKey}
            value={filters}
            inDialog
            onApply={(next) => {
              onApplyFilters(next);
              setIsFilterOpen(false);
            }}
            onReset={() => {
              onResetFilters();
              setIsFilterOpen(false);
            }}
          />
        )}
      </Modal>
    </div>
  );
};

export default FeedLayout;
