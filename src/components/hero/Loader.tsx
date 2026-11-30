"use client";

import { useEffect, useRef, useState } from "react";
import { onFrame } from "@/lib/frame";
import { frameFactor } from "@/lib/damp";
import { Field } from "@/components/ui/Field";

export const LOADER_SKEW = 37;
const LETTERS = ["I", "I", "C", ".", "2", "0", "2", "7"];

type Props = {
  /** Extra readiness signal (e.g. scene compiled). */
  ready: Promise<unknown>;
  /** Continuous readiness (0 to 1) for something heavy that streams in, e.g. the campus film's buffer. */
  progress?: () => number;
  /** Called once progress reaches 100%; receives the slash element for the handoff. */
  onComplete: (slash: HTMLElement) => void;
  phase: "load" | "out";
};

/** Lifts the pre-paint cover set by the inline script in app/layout.tsx (see globals.css). */
export function liftIntroCover() {
  document.documentElement.classList.remove("intro-pending");
}

/** Loader: "/IIC.2027" rises in while the slash fills from the base; a hairline and counter track progress. */
export function Loader({ ready, progress, onComplete, phase }: Props) {
  const slash = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const num = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    liftIntroCover();
    requestAnimationFrame(() => setShown(true));
    let total = 0, ok = 0, capped = false;
    const track = (p: Promise<unknown>) => {
      total++;
      p.finally(() => ok++);
    };
    track(document.fonts ? document.fonts.ready : Promise.resolve());
    track(document.readyState === "complete" ? Promise.resolve() : new Promise((r) => addEventListener("load", r, { once: true })));
    track(ready);
    // Ceilings, so a slow or blocked video never traps the visitor behind the loader.
    const cap = setTimeout(() => (capped = true), 8000);
    // The streamed part weighs as much as everything else together: it is most of the bytes.
    const W = progress ? 3 : 0;
    const t0 = performance.now(), MIN = 1300;
    let s = 0, t100 = 0;
    const off = onFrame((now) => {
      const loaded = capped ? 1 : (ok + (progress ? progress() * W : 0)) / (total + W);
      const target = Math.min(Math.min(1, (now - t0) / MIN), loaded);
      s += (target - s) * (1 - Math.pow(0.86, frameFactor()));
      if (target >= 1 && s > 0.985) s = 1;
      // One measured fill, not a wave: the slash and the hairline move together.
      if (fill.current) fill.current.style.transform = `translate3d(0, ${((1 - s) * 100).toFixed(2)}%, 0)`;
      if (bar.current) bar.current.style.transform = `scaleX(${s.toFixed(4)})`;
      if (num.current) num.current.textContent = String(Math.round(s * 100)).padStart(3, "0");
      if (s >= 1 && !done.current) {
        if (!t100) t100 = now;
        if (now - t100 > 180) {
          done.current = true;
          off();
          if (slash.current) onComplete(slash.current);
        }
      }
    });
    const failsafe = setTimeout(() => {
      if (!done.current && slash.current) {
        done.current = true;
        off();
        onComplete(slash.current);
      }
    }, 10000);
    return () => {
      off();
      clearTimeout(cap);
      clearTimeout(failsafe);
    };
  }, [ready, progress, onComplete]);

  const out = phase === "out";
  const ease = "cubic-bezier(.76,0,.24,1)";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[90] grid place-items-center">
      {/* The hero behind is the same paper and field, so this clears quickly (before the slash leaves at 250ms) without a visible cut. */}
      <div
        className="absolute inset-0 bg-paper"
        style={{ opacity: out ? 0 : 1, transition: "opacity .24s ease" }}
      >
        <Field />
      </div>
      <div className="relative flex items-baseline text-[clamp(72px,15vw,250px)] leading-none tracking-[-0.05em] text-ink">
        <span
          ref={slash}
          className={`relative mr-[0.12em] inline-block h-[0.74em] w-[0.17em] overflow-hidden rounded-[0.025em] bg-brand/[0.12] ${shown ? "opacity-100" : "opacity-0"} ${out ? "invisible" : ""}`}
          // Held until the paper has cleared and the hero's ribbon has taken over at the same spot (engine handoff DELAY), so there is no blank frame.
          style={{ transform: `skewX(-${LOADER_SKEW}deg)`, transition: out ? "visibility 0s linear .26s" : "opacity .5s ease" }}
        >
          <span ref={fill} className="absolute inset-0 bg-brand will-change-transform" style={{ transform: "translate3d(0,100%,0)" }} />
        </span>
        <span className="flex items-baseline font-display [font-variant-numeric:lining-nums]">
          {LETTERS.map((l, i) => (
            <span key={i} className="inline-block overflow-hidden pb-[0.06em]">
              <span
                className={`inline-block ${i < 3 ? "font-bold" : "font-semibold"} ${l === "." ? "text-brand" : ""}`}
                style={{
                  // In: rise from below, left to right. Out: lift away upward through the same mask, so the slash is left alone.
                  transform: out ? "translateY(-108%)" : shown ? "none" : "translateY(108%)",
                  transition: out ? `transform .6s ${ease} ${i * 28}ms` : `transform .9s cubic-bezier(.16,1,.3,1) ${120 + i * 45}ms`,
                }}
              >
                {l}
              </span>
            </span>
          ))}
        </span>
      </div>
      <div
        className="absolute inset-x-[4vw] bottom-[5vh] flex items-end justify-between gap-6 text-ink"
        style={{ opacity: out ? 0 : shown ? 1 : 0, transition: `opacity ${out ? ".3s" : ".6s"} ease ${shown && !out ? ".35s" : "0s"}` }}
      >
        <p className="text-[12px] font-semibold tracking-[0.2em] text-gold uppercase">March 2-3, 2027 &middot; Hybrid</p>
        <span className="mono flex items-baseline gap-1 text-[clamp(18px,1.5vw,24px)] leading-none">
          <b ref={num} className="font-semibold">000</b>
          <small className="text-[0.6em] opacity-50">%</small>
        </span>
        {/* Hairline progress along the foot of the screen. */}
        <span className="absolute inset-x-0 -bottom-[clamp(12px,2vh,20px)] h-px bg-ink/10">
          <span ref={bar} className="absolute inset-0 origin-left bg-brand" style={{ transform: "scaleX(0)" }} />
        </span>
      </div>
    </div>
  );
}
