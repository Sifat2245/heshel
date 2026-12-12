import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ThumbsUp } from "lucide-react";
import { postReactions, reactionTypes } from "../model/post-reactions";
import type { PostReaction, PostReactionSummary } from "../types/post.types";

interface PostReactionButtonProps {
  summary: PostReactionSummary;
  onReact: (reaction: PostReaction | null) => void;
}

export default function PostReactionButton({ summary, onReact }: PostReactionButtonProps) {
  const { myReaction, total } = summary;
  const current = myReaction && postReactions[myReaction];
  const pickerId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const focusPicker = useRef(false);
  const longPress = useRef(false);
  const [open, setOpen] = useState(false);
  const [animation, setAnimation] = useState(0);

  const clearTimer = () => window.clearTimeout(timer.current);
  const close = (restoreFocus = false) => {
    clearTimer();
    focusPicker.current = false;
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  };
  const show = (focus = false) => {
    clearTimer();
    if (open && focus) {
      focusPicker.current = true;
      const picker = pickerRef.current;
      const option = picker?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? picker?.querySelector("button");
      option?.focus({ preventScroll: true });
      return;
    }
    focusPicker.current = focus;
    setOpen(true);
  };
  const select = (type: PostReaction | null) => {
    close(Boolean(pickerRef.current?.contains(document.activeElement)));
    if (type) setAnimation((value) => value + 1);
    onReact(type);
  };

  useLayoutEffect(() => {
    const picker = pickerRef.current;
    const anchor = anchorRef.current;
    if (!open || !picker || !anchor) return;
    picker.showPopover();
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - picker.offsetWidth - 8));
      const top = rect.top > picker.offsetHeight + 12
        ? rect.top - picker.offsetHeight - 5
        : rect.bottom + 5;
      picker.style.left = `${left}px`;
      picker.style.top = `${top}px`;
    };
    position();
    if (focusPicker.current) {
      const option = picker.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? picker.querySelector("button");
      option?.focus({ preventScroll: true });
    }
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !anchor.contains(event.target)) setOpen(false);
    };
    const onScroll = () => setOpen(false);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("pointerdown", outside);
    return () => {
      picker.hidePopover();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div
      ref={anchorRef}
      className="flex items-center rounded-xl hover:bg-gray-100 dark:hover:bg-[#3a3b3c]"
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        clearTimer();
        if (!open) {
          focusPicker.current = false;
          timer.current = window.setTimeout(() => setOpen(true), 180);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") return;
        clearTimer();
        if (!pickerRef.current?.contains(document.activeElement)) {
          timer.current = window.setTimeout(() => setOpen(false), 190);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={current ? `Remove ${current.label} reaction, ${total} reactions` : `Like post, ${total} reactions`}
        aria-pressed={Boolean(myReaction)}
        aria-controls={pickerId}
        aria-expanded={open}
        aria-keyshortcuts="ArrowUp ArrowDown"
        aria-description="Press and hold or use the up or down arrow key for more reactions."
        title={current ? current.label : "Like"}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm tabular-nums ${current ? current.textColor : ""}`}
        onPointerDown={(event) => {
          longPress.current = false;
          if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
          clearTimer();
          timer.current = window.setTimeout(() => {
            longPress.current = true;
            show();
          }, 420);
        }}
        onPointerUp={clearTimer}
        onPointerCancel={clearTimer}
        onContextMenu={(event) => {
          event.preventDefault();
          longPress.current = true;
          show();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            show(true);
          }
        }}
        onClick={(event) => {
          if (longPress.current && event.detail > 0) {
            longPress.current = false;
            return;
          }
          select(myReaction ? null : "LIKE");
        }}
      >
        {current ? (
          <span aria-hidden="true" key={animation} className={`grid size-5 place-items-center text-lg leading-none ${animation ? "reaction-selected" : ""}`}>
            {current.emoji}
          </span>
        ) : <ThumbsUp aria-hidden="true" size={20} />}
        <span>{total.toLocaleString()}</span>
      </button>
      <div
        ref={pickerRef}
        id={pickerId}
        role="group"
        aria-label="Post reactions"
        popover="manual"
        className="reaction-picker fixed inset-auto m-0 max-w-[calc(100vw-16px)] overflow-visible rounded-full border border-gray-200 bg-white p-1.5 text-gray-900 shadow-lg dark:border-gray-700 dark:bg-[#292b2d] dark:text-white"
        onPointerEnter={clearTimer}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const buttons = [...event.currentTarget.querySelectorAll("button")];
          const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
            : (currentIndex + buttons.length + (event.key === "ArrowRight" ? 1 : -1)) % buttons.length;
          buttons[nextIndex]?.focus({ preventScroll: true });
        }}
      >
        <div className="flex items-center gap-0.5 sm:gap-1">
          {reactionTypes.map((type, index) => (
            <button
              key={type}
              type="button"
              title={postReactions[type].label}
              aria-label={postReactions[type].label}
              aria-pressed={myReaction === type}
              className={`reaction-option grid size-10 place-items-center rounded-full text-[1.65rem] leading-none hover:bg-gray-100 focus-visible:bg-gray-100 dark:hover:bg-gray-700 dark:focus-visible:bg-gray-700 ${myReaction === type ? "bg-gray-100 dark:bg-gray-700" : ""}`}
              style={{ animationDelay: `${index * 19}ms` }}
              onClick={() => select(type === myReaction ? null : type)}
            >
              <span aria-hidden="true">{postReactions[type].emoji}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
