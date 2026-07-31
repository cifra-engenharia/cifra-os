"use client";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import {
  forwardRef,
  useEffect,
  useId,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { createPortal } from "react-dom";

export type DrawerSide = "left" | "right";

export type DrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  side?: DrawerSide;
  title: ReactNode;
  className?: string;
  children?: ReactNode;
};

const panelBySide: Record<DrawerSide, string> = {
  left: "inset-y-0 left-0 w-[min(88vw,288px)] border-r border-slate-200",
  right: "inset-y-0 right-0 w-[min(88vw,288px)] border-l border-slate-200",
};

const closeOffset = 96;
const closeVelocity = 560;

export const Drawer = forwardRef<HTMLDivElement, DrawerProps>(
  ({ open, onOpenChange, side = "left", title, className, children }, ref) => {
    const reduceMotion = useReducedMotion();
    const titleId = useId();

    useEffect(() => {
      if (!open) {
        return;
      }

      const previousOverflow = document.body.style.overflow;
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          onOpenChange(false);
        }
      };

      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";

      return () => {
        document.removeEventListener("keydown", handleKeyDown);
        document.body.style.overflow = previousOverflow;
      };
    }, [open, onOpenChange]);

    function handleDragEnd(
      _event:
        | MouseEvent
        | TouchEvent
        | PointerEvent
        | ReactMouseEvent
        | ReactTouchEvent
        | ReactPointerEvent,
      info: PanInfo,
    ) {
      const distance = side === "left" ? -info.offset.x : info.offset.x;
      const velocity = side === "left" ? -info.velocity.x : info.velocity.x;

      if (distance > closeOffset || velocity > closeVelocity) {
        onOpenChange(false);
      }
    }

    if (typeof document === "undefined") {
      return null;
    }

    const hidden = side === "left" ? { x: "-100%" } : { x: "100%" };
    const dragElastic =
      side === "left" ? { left: 0.55, right: 0 } : { left: 0, right: 0.55 };

    return createPortal(
      <AnimatePresence>
        {open ? (
          <div className="fixed inset-0 z-[70] lg:hidden">
            <motion.button
              type="button"
              aria-label="Fechar menu"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              onClick={() => onOpenChange(false)}
              className="absolute inset-0 cursor-default bg-[#19191a]/45"
            />
            <motion.div
              ref={ref}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              initial={reduceMotion ? false : hidden}
              animate={{ x: 0 }}
              exit={hidden}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { type: "spring", damping: 32, stiffness: 320, mass: 0.9 }
              }
              drag={reduceMotion ? false : "x"}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={dragElastic}
              onDragEnd={handleDragEnd}
              className={`absolute flex h-full flex-col overflow-hidden bg-white text-[#19191a] shadow-[0_24px_60px_rgba(25,25,26,0.18)] ${panelBySide[side]} ${className ?? ""}`}
            >
              <h2 id={titleId} className="sr-only">
                {title}
              </h2>
              {children}
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>,
      document.body,
    );
  },
);

Drawer.displayName = "Drawer";
