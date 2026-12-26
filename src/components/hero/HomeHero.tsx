"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpenText, Monitor } from "@phosphor-icons/react/dist/ssr";
import { HeroEngine } from "./engine";
import { Loader, LOADER_SKEW, liftIntroCover } from "./Loader";
import { slashX } from "./slash";
import { CampusFilmBeside, filmProgress } from "@/components/home/CampusFilm";
import { Countdown } from "@/components/home/Countdown";
import { ThinkingSystem } from "@/components/scene/ThinkingSystem";
import { Field } from "@/components/ui/Field";
import { ConferenceLockup } from "@/components/ui/Lockup";
import { PillButton } from "@/components/ui/PillButton";
import { onFrame } from "@/lib/frame";
import { acquireScrollLock } from "@/lib/scroll";
import { clamp, smoothstep } from "@/lib/damp";
import { site, heroCampusPhoto, partners } from "@/content/site";
import { keep } from "@/lib/keep";

const INTRO_KEY = "iic-intro-seen";

/**
 * Press-and-hold that survives touch scrolling: mouse/pen hold immediately; touch
 * only counts after 280ms without moving more than 8px. Any cancel releases.
 */
function useHold(onHold: (on: boolean) => void, onTap: () => void) {
  const st = useRef({ id: -1, x: 0, y: 0, timer: 0 as unknown as ReturnType<typeof setTimeout>, held: false });
  const release = useCallback(() => {
    const s = st.current;
    clearTimeout(s.timer);
    if (s.held) onHold(false);
    s.held = false;
    s.id = -1;
  }, [onHold]);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      const s = st.current;
      s.id = e.pointerId;
      s.x = e.clientX;
      s.y = e.clientY;
      onTap();
      const go = () => {
        s.held = true;
        onHold(true);
      };
      if (e.pointerType === "touch") s.timer = setTimeout(go, 280);
      else go();
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = st.current;
      if (s.id === e.pointerId && !s.held && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) release();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
    onLostPointerCapture: release,
  };
}

export function HomeHero() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const introText = useRef<HTMLParagraphElement>(null);
  const introBlock = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const staticSlash = useRef<HTMLSpanElement>(null);
  const sceneHost = useRef<HTMLDivElement>(null);
  const cardWords = useRef<HTMLDivElement>(null);
  const engine = useRef<HeroEngine | null>(null);
  const scene = useRef<ThinkingSystem | null>(null);
  const loaderLock = useRef<(() => void) | null>(null);

  const [mode, setMode] = useState<"gl" | "static">("gl");
  const [heroIn, setHeroIn] = useState(false);
  const [loader, setLoader] = useState<"none" | "load" | "out">("none");
  const [open, setOpen] = useState(false);
  // The campus film opens only once the intro's slash has landed, so the slash never crosses moving footage.
  const [filmIn, setFilmIn] = useState(false);

  const sceneReady = useMemo(() => {
    let resolve!: () => void;
    const p = new Promise<void>((r) => (resolve = r));
    return { p, resolve };
  }, []);


  const setHold = useCallback((on: boolean) => scene.current?.setHold(on), []);
  const poke = useCallback(() => scene.current?.poke(), []);
  const hold = useHold(setHold, poke);

  useEffect(() => {
    // Capture elements once: React clears refs on unmount before passive-effect
    // cleanup runs, and a frame can fire in between.
    const slotEl = slot.current!, hostEl = sceneHost.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
    let ts: ThinkingSystem | null = null;
    try {
      ts = new ThinkingSystem({ dense: fine && innerWidth > 900, frozen: reduce });
      hostEl.appendChild(ts.canvas);
      const r = slotEl.getBoundingClientRect();
      ts.setSize(r.width, r.height);
      ts.render(performance.now());
    } catch {
      ts = null;
    }
    scene.current = ts;
    sceneReady.resolve();

    let eng: HeroEngine | null = null;
    if (!reduce) {
      try {
        eng = new HeroEngine({ root: root.current!, canvas: canvas.current!, introText: introText.current!, introBlock: introBlock.current!, slot: slotEl, ink: ink.current });
      } catch (err) {
        console.warn("[hero] ribbon engine unavailable, using the static slash:", err);
        eng = null;
      }
    }
    engine.current = eng;
    if (eng) {
      const photo = new Image();
      photo.decoding = "async";
      photo.src = heroCampusPhoto;
      eng.setPhoto(photo);
    }

    let loaderTimeout: ReturnType<typeof setTimeout> | undefined;
    if (!eng) {
      liftIntroCover();
      setMode("static");
      setHeroIn(true);
      setFilmIn(true);
      setOpen(true);
    } else {
      if (ts) {
        const s = ts;
        eng.texSource = {
          canvas: s.canvas,
          render: (now) => {
            const r = slotEl.getBoundingClientRect();
            s.setSize(r.width, r.height);
            s.render(now);
          },
          width: () => s.canvas.width,
          height: () => s.canvas.height,
        };
      }
      eng.onOpenChange = setOpen;
      eng.start();
      let seen = false;
      try {
        seen = sessionStorage.getItem(INTRO_KEY) === "1";
      } catch {
        /* storage blocked: play the intro */
      }
      if (!seen && scrollY < innerHeight * 0.15) {
        try {
          history.scrollRestoration = "manual";
        } catch {}
        scrollTo(0, 0);
        loaderLock.current = acquireScrollLock();
        // The loader owns this lock; the timeout only ever releases the loader's own token.
        loaderTimeout = setTimeout(() => loaderLock.current?.(), 11000);
        setLoader("load");
      } else {
        liftIntroCover();
        eng.intro = 1;
        setHeroIn(true);
        setFilmIn(true);
      }
    }

    // Render the scene directly while the card is open (the engine only renders it during power-up).
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(slotEl);
    const off = onFrame((now) => {
      // The card's words follow its position, not a timer, so at any scroll speed they are fully in
      // by the time it rests below the nav (centre at 55% of the window), and they reverse with it.
      const words = cardWords.current;
      if (engine.current && words) {
        const b = slotEl.getBoundingClientRect(), h = innerHeight;
        words.style.opacity = String(smoothstep(0, 1, (h * 0.64 - (b.top + b.height / 2)) / (h * 0.09)));
      }
      const s = scene.current;
      if (!s) return;
      const isOpen = !engine.current || slotEl.classList.contains("is-open");
      if (!visible || !isOpen) return;
      const r = slotEl.getBoundingClientRect();
      s.setSize(r.width, r.height);
      s.setMix(clamp((innerHeight * 0.5 - (r.top + r.height / 2)) / (innerHeight * 0.8)) * 0.35);
      s.render(now);
    });

    return () => {
      off();
      io.disconnect();
      liftIntroCover();
      clearTimeout(loaderTimeout);
      loaderLock.current?.();
      loaderLock.current = null;
      eng?.destroy();
      ts?.dispose();
    };
  }, [sceneReady]);

  // The static slash takes the same spot as the WebGL one from md up (phones keep the class position).
  useEffect(() => {
    const el = staticSlash.current;
    if (mode !== "static" || !el) return;
    const place = () => {
      const box = el.offsetParent?.getBoundingClientRect();
      el.style.left = box && matchMedia("(min-width: 768px)").matches ? `${slashX(innerWidth, innerHeight, box.top + scrollY + innerHeight / 2) - box.left}px` : "";
    };
    place();
    document.fonts?.ready.then(place);
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [mode]);

  const onLoaderDone = useCallback((slash: HTMLElement) => {
    const eng = engine.current;
    loaderLock.current?.();
    loaderLock.current = null;
    try {
      sessionStorage.setItem(INTRO_KEY, "1");
    } catch {}
    if (!eng) {
      setHeroIn(true);
      setFilmIn(true);
      setLoader("none");
      return;
    }
    setLoader("out");
    eng.handoff(slash, LOADER_SKEW, () => setHeroIn(true), () => {
      setLoader("none");
      setFilmIn(true);
    });
  }, []);

  const pointer = (e: React.PointerEvent<HTMLElement>, el: HTMLElement | null) => {
    if (!el || !scene.current) return;
    const r = el.getBoundingClientRect();
    scene.current.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1), true);
  };

  const showCard = open || mode === "static";

  return (
    <>
      <section ref={root} id="hero" className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[100svh]">
          <Field />
        </div>
        {/* Campus film in the space right of the slash. */}
        <CampusFilmBeside shown={filmIn} />
        {mode === "gl" && (
          <div aria-hidden className="pointer-events-none sticky top-0 z-[1] -mb-[100lvh] h-[100lvh]">
            <canvas ref={canvas} className="block size-full" />
          </div>
        )}

        <div className="relative z-[2]">
          <div className={`wrap relative flex min-h-[100svh] flex-col pt-[calc(var(--header-h)+clamp(24px,6vh,80px))] pb-[clamp(28px,6vh,80px)] ${heroIn ? "is-in" : ""}`}>
            {mode === "static" && (
              // Sized like hero/slash.ts (2 x SLASH.hy of the height); from md up the effect above sets its left.
              <span
                ref={staticSlash}
                aria-hidden
                className="absolute top-[30svh] left-[82vw] h-[26svh] w-[15.6vw] -translate-x-1/2 -translate-y-1/2 -skew-x-[22deg] overflow-hidden rounded-[1.2svh] bg-brand md:top-[50svh] md:left-[50vw] md:h-[66svh] md:w-[14svh]"
              >
                {/* Same campus window as the WebGL slash: photo upright, bar slanted over it. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={heroCampusPhoto} alt="" className="absolute inset-y-0 left-1/2 h-full w-[400%] max-w-none -translate-x-1/2 skew-x-[22deg] object-cover" />
                <span className="absolute inset-0 bg-brand/45 mix-blend-multiply" />
              </span>
            )}
            <HeroCopy />
            {/* The same text in white, shown only where the ribbon runs under it (the engine sets its clip). */}
            {mode === "gl" && (
              <div ref={ink} aria-hidden inert className="pointer-events-none absolute inset-0 flex flex-col px-[inherit] pt-[inherit] pb-[inherit] [clip-path:polygon(0_0,0_0,0_0)]">
                <HeroCopy ghost />
              </div>
            )}
          </div>

          <div ref={introBlock} className="wrap pt-[clamp(90px,16vh,200px)] pb-[clamp(40px,8vh,100px)]">
            <p ref={introText} className="max-w-[34em] text-[clamp(20px,1.6vw,28px)] leading-[1.5] text-ink/90 max-md:pr-[20vw] md:max-w-[30em]">
              {site.short} brings engineering, business and psychology into one room to study the human side of intelligent systems.
            </p>
          </div>

          <div className="wrap pb-[clamp(60px,12vh,160px)]">
            <div ref={slot} id="slot" className="relative mx-auto aspect-video max-h-[78vh] w-full max-w-[1400px] rounded-[2.2vh] max-sm:aspect-square">
              <div
                ref={sceneHost}
                className={`absolute inset-0 touch-pan-y overflow-hidden rounded-[inherit] bg-paper transition-opacity duration-200 [&>canvas]:block [&>canvas]:size-full ${showCard ? "opacity-100" : "pointer-events-none opacity-0"}`}
                {...hold}
                onPointerMove={(e) => {
                  pointer(e, sceneHost.current);
                  hold.onPointerMove(e);
                }}
                onPointerDown={(e) => {
                  pointer(e, sceneHost.current);
                  hold.onPointerDown(e);
                }}
                onPointerLeave={(e) => {
                  scene.current?.setPointer(0, 0, false);
                  hold.onPointerLeave();
                  void e;
                }}
              />
              <div
                ref={cardWords}
                aria-hidden={!showCard}
                className={`pointer-events-none absolute inset-0 flex flex-col justify-between rounded-[inherit] p-[clamp(20px,3vw,48px)] text-ink ring-1 ring-ink/[0.07] ring-inset ${mode === "static" ? "" : "opacity-0"}`}
              >
                <p className="text-sm text-muted max-sm:hidden">Click a neuron to send a thought. Hold to watch the machine think.</p>
                <div className="mt-auto flex items-end justify-between gap-6 max-sm:justify-end">
                  <p className="t-h2 font-medium max-sm:hidden">
                    Mind <span className="em">and</span> Machine
                  </p>
                  {/* The theme on the card leads to the vision behind it. */}
                  <div className={showCard ? "pointer-events-auto" : "pointer-events-none"}>
                    <PillButton href="/about/" variant="dark" tabIndex={showCard ? 0 : -1}>
                      Read the Vision
                    </PillButton>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {loader !== "none" && <Loader ready={sceneReady.p} progress={filmProgress} onComplete={onLoaderDone} phase={loader === "out" ? "out" : "load"} />}
    </>
  );
}

/**
 * The hero's first screen of text. The ghost is its white twin for the ribbon overlay: no heading,
 * links or snap markers, and everything that is not type (logo, countdown tiles, icon, button) held
 * invisible, so only white letters sit over the blue.
 */
function HeroCopy({ ghost = false }: { ghost?: boolean }) {
  const hide = ghost ? "invisible" : "";
  const Title = ghost ? "div" : "h1";
  // Lines the resting slash keeps a gap from (hero/slash.ts); the ghost sits exactly on top, so only the real copy is marked.
  const clear = ghost ? {} : { "data-slash-clear": "" };
  // The publication route is a main draw for authors, so it sits beside the mode on the first screen.
  const publicationNote = (
    <>
      <span className={`grid size-[clamp(44px,3.4vw,56px)] shrink-0 place-items-center rounded-[14px] bg-amber text-navy ${hide}`}>
        <BookOpenText size={24} weight="duotone" />
      </span>
      <span className={`block leading-tight ${ghost ? "[&_*]:!text-white" : ""}`}>
        <span className="block font-display text-[clamp(22px,1.8vw,30px)] leading-none font-medium">Scopus-Indexed Journal</span>
        <span className="text-sm text-muted">Publication opportunity</span>
      </span>
    </>
  );
  return (
    <>
      {/* Lockup: conference label, title, theme line. */}
      <div className={`relative my-auto ${ghost ? "[&_*]:!text-white" : ""}`}>
        {/* Conference identity: the full event name leads, the host university sits under it.
            It is the first dock for the name, which snaps into the nav once scrolled past. */}
        <div className="fade-up mb-[clamp(18px,3vh,40px)]">
          {/* The host's mark, part of the page: it scrolls away with the hero rather than riding in the nav.
              Partners and sponsors follow it on the same line, each after a hairline, at the host mark's height. */}
          <div className={`mb-[clamp(14px,2.4vh,28px)] flex flex-wrap items-center gap-x-[clamp(14px,1.6vw,28px)] gap-y-3 ${hide}`}>
            <a
              href={ghost ? undefined : site.universityUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="CHRIST (Deemed to be University)"
              data-host-mark={ghost ? undefined : ""}
              className="block w-fit"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/brand/christ-logo.webp" alt="CHRIST (Deemed to be University)" width={480} height={153} className="h-[clamp(40px,4.6vw,68px)] w-auto" />
            </a>
            {partners.map((p) => (
              <a
                key={p.name}
                href={ghost ? undefined : p.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${p.kind === "sponsor" ? "Sponsor" : "Partner"}: ${p.name}`}
                tabIndex={ghost ? -1 : undefined}
                className="flex items-center gap-x-[clamp(14px,1.6vw,28px)] opacity-90 transition-opacity hover:opacity-100"
              >
                <span aria-hidden className="h-[clamp(30px,3.4vw,50px)] w-px bg-ink/15" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.logo} alt={p.name} width={p.w} height={p.h} className="h-[clamp(26px,3vw,44px)] w-auto" />
              </a>
            ))}
          </div>
          <div data-snap={ghost ? undefined : "up"} className="w-fit" {...clear}>
            <ConferenceLockup size="hero" host className="text-ink" />
          </div>
        </div>
        {/* The ghost is a div, so it repeats the global h1 rule's leading, tracking and balance. */}
        <Title className={`t-xl relative pb-[0.06em] font-semibold ${ghost ? "[line-height:1] [text-wrap:balance] tracking-[-0.01em]" : ""}`}>
          <span className="line-mask" {...clear}>
            <span>
              Mind <span className="em">and</span>
            </span>
          </span>
          <span className="line-mask" {...clear}>
            <span>Machine</span>
          </span>
        </Title>
        <p className="fade-up mt-[clamp(14px,2.2vh,28px)] flex max-w-[34ch] items-start gap-4 text-[clamp(18px,1.55vw,26px)] leading-[1.35] text-ink/85 max-md:max-w-[62vw] max-md:text-[17px]">
          <span aria-hidden className={`mt-[0.12em] inline-block h-[1.15em] w-[0.32em] shrink-0 -skew-x-[22deg] rounded-[3px] bg-[linear-gradient(180deg,var(--color-brand),var(--color-royal))] ${hide}`} />
          <span {...clear}>Reimagining Human-AI Collaboration Across Sectors.</span>
        </p>
      </div>
      <div className="fade-up mt-6 flex flex-wrap items-end justify-between gap-x-5 gap-y-4 md:mt-10 md:gap-y-8 lg:flex-nowrap">
        <div className="flex flex-wrap items-start gap-x-5 gap-y-3 md:gap-y-5 2xl:gap-x-8">
          {/* The ghost keeps the unit labels as white type and hides the tiles. */}
          <div className={`flex ${ghost ? "[&_*]:!text-white [&_.mono]:invisible" : ""}`}>
            <Countdown />
          </div>
          <div className="flex items-center gap-3">
            <span className={`grid size-[clamp(44px,3.4vw,56px)] shrink-0 place-items-center rounded-[14px] bg-amber text-navy ${hide}`}>
              <Monitor size={24} weight="duotone" />
            </span>
            <p className={`leading-tight ${ghost ? "[&_*]:!text-white" : ""}`}>
              <span className="block font-display text-[clamp(22px,1.8vw,30px)] leading-none font-medium">Hybrid Mode</span>
              <span className="text-sm text-muted">Online + offline, {keep(site.dates)}</span>
            </p>
          </div>
          {/* The ghost repeats the type only, so the link stays on the real copy. */}
          {ghost ? <div className="flex items-center gap-3">{publicationNote}</div> : <Link href="/publication/" className="group flex items-center gap-3">{publicationNote}</Link>}
        </div>
        <div className={`flex shrink-0 ${hide}`}>
          <PillButton href="/thematic-tracks/" variant="brand" tabIndex={ghost ? -1 : undefined}>
            View Tracks
          </PillButton>
        </div>
      </div>
    </>
  );
}
