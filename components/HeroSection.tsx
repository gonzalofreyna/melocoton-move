// components/HeroSection.tsx
"use client";

import { type MatShape, solidColorNames } from "../lib/mat-config";
import { HERO_SHAPES, HeroMatFallback } from "./hero-mat-shared";
import { motion } from "framer-motion";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import { type CSSProperties, useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { resolveImage } from "../lib/resolveImage";
import { useAppConfig } from "../context/ConfigContext";
import Link from "next/link";

type HeroSlide = {
  type: "image" | "video";
  desktopImage?: string;
  mobileImage?: string;
  desktopVideo?: string; // opcional
  mobileVideo?: string; // 👈 nuevo campo
  videoUrl?: string; // se mantiene como fallback general
  title?: string;
  paragraph?: string;
  alt?: string;
  cta?: { text?: string; href?: string; enabled?: boolean };
  overlay?: { enabled?: boolean; opacity?: number };
};

// An architectural product stage, using the same material and roll model as Crea tu Mat.
const HERO_COLORS = ["#3D3A3B", "#741D32", "#D5CEBC", "#285D48", "#F2DADD"];

// Load the WebGL module independently from the HTML, navigation and carousel.
// Start downloading as soon as Home hydrates; the configuration request runs in parallel.
const loadMatStage=()=>import("./HeroMatStage");
const MatStage=lazy(async()=>{
  try { return await loadMatStage(); }
  catch { return {default:HeroMatFallback}; }
});

function ImmersiveMat({href,isMain,reduceMotion,active}:{href:string;isMain:boolean;reduceMotion:boolean;active:boolean}){
  const [color,setColor]=useState(HERO_COLORS[0]);
  const [shape,setShape]=useState<MatShape>("bala");
  const [paused,setPaused]=useState(false);
  useEffect(()=>{
    if(!active||reduceMotion||paused)return;
    const timer=window.setInterval(()=>{
      setShape(current=>HERO_SHAPES[(HERO_SHAPES.findIndex(item=>item.id===current)+1)%3].id);
      setColor(current=>HERO_COLORS[(HERO_COLORS.indexOf(current)+1)%HERO_COLORS.length]);
    },3000);
    return ()=>window.clearInterval(timer);
  },[active,reduceMotion,paused]);
  const Heading=isMain?"h1":"h2";
  return <div className="relative isolate flex h-full w-full flex-col overflow-hidden bg-[#241325] text-white">
    <Suspense fallback={<HeroMatFallback color={color} shape={shape}/>}>
      <MatStage color={color} shape={shape} onShapeChange={setShape} active={active} reduceMotion={reduceMotion}/>
    </Suspense>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/35"/>
    <div className="pointer-events-none absolute z-10 hidden max-w-[90%] text-left md:left-[6vw] md:top-32 md:block">
      <p className="mt-2 hidden text-sm text-white/80 md:block">Forma · Color · Grabado láser</p>
    </div>
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-end gap-2 px-5 pb-[calc(136px+env(safe-area-inset-bottom))] text-center md:relative md:inset-auto md:mt-auto md:flex-row md:items-end md:justify-between md:gap-3 md:px-[6vw] md:pt-0 md:pb-16 md:text-left">
      <div className="max-w-full md:pointer-events-auto">
        <Heading className="font-display text-[clamp(1.45rem,5.6vw,2rem)] leading-[1.02] tracking-[-.045em] md:text-[clamp(2.2rem,6vw,5.5rem)] md:leading-[.94]">Tu movimiento.<br className="hidden md:block"/><em className="font-normal"> Tu esencia.</em></Heading>
        <p className="mt-2 text-xs text-white/85 sm:text-sm">Un mat profesional, creado por ti.</p>
      </div>
      <div className="pointer-events-auto flex shrink-0 flex-col items-center gap-1 md:items-end md:gap-1">
        <p className="text-[10px] uppercase tracking-[.14em] text-white/95 md:tracking-[.18em] md:text-white/85" aria-live={paused||reduceMotion?"polite":"off"}>{solidColorNames[color]} · {HERO_SHAPES.find(item=>item.id===shape)?.label}</p>
        <div className="swiper-no-swiping order-first flex items-center gap-2 md:order-none md:gap-3">
          <button type="button" aria-label="Ver forma anterior" onClick={()=>setShape(current=>HERO_SHAPES[(HERO_SHAPES.findIndex(item=>item.id===current)+2)%3].id)} className="min-h-10 min-w-10 px-2 md:min-h-8 md:min-w-0 text-white/80 hover:text-white">‹</button>
          {HERO_SHAPES.map(item=><span key={item.id} aria-hidden="true" className="h-1 w-1 rounded-full transition-colors md:h-1.5 md:w-1.5" style={{backgroundColor:item.id===shape?"white":"#ffffff44"}}/>)}
          <button type="button" aria-label="Ver forma siguiente" onClick={()=>setShape(current=>HERO_SHAPES[(HERO_SHAPES.findIndex(item=>item.id===current)+1)%3].id)} className="min-h-10 min-w-10 px-2 md:min-h-8 md:min-w-0 text-white/80 hover:text-white">›</button>
          {!reduceMotion&&<button type="button" aria-label={paused?"Reproducir carrusel":"Pausar carrusel"} onClick={()=>setPaused(value=>!value)} className="min-h-10 min-w-10 px-2 md:min-h-8 md:min-w-0 text-xs text-white/80">{paused ? <svg aria-hidden="true" className="mx-auto h-3 w-3 fill-current" viewBox="0 0 12 12"><path d="M3 1.5v9L10.5 6z"/></svg> : "Ⅱ"}</button>}
        </div>
        <div className="swiper-no-swiping flex gap-0 md:gap-1" role="group" aria-label="Previsualizar color del mat">
          {HERO_COLORS.map(item=><button key={item} type="button" aria-label={solidColorNames[item]} aria-pressed={item===color} onClick={()=>setColor(item)} className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-offset-2 md:h-10 md:w-10"><span className="h-5 w-5 rounded-full border border-white/30 outline-white md:h-6 md:w-6" style={{backgroundColor:item, outline:item===color?"1px solid white":"none", outlineOffset:"7px"}}/></button>)}
        </div>
        <a
          href={href}
          style={{
            "--mat-button": color,
            "--mat-ink": color === "#D5CEBC" || color === "#F2DADD" ? "#332823" : "#fff",
          } as CSSProperties}
          className="mt-2 inline-flex min-h-12 min-w-[10.5rem] items-center justify-center gap-8 rounded-full bg-[var(--mat-button)] px-8 py-3 text-sm font-medium text-[color:var(--mat-ink)] ring-1 ring-inset ring-white/25 motion-safe:max-md:[transition:background-color_650ms_ease-in-out,color_325ms_step-end] focus-visible:outline focus-visible:outline-offset-4 md:mt-0 md:min-w-0 md:bg-[#fff5e9] md:text-[#332823] md:ring-0"
        >
          Crea tu Mat <span className="hidden md:inline" aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  </div>;
}

export default function HeroSection() {
  const { config, loading } = useAppConfig();
  const [isMobile, setIsMobile] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const heroRef = useRef<HTMLElement | null>(null);
  useEffect(()=>{void loadMatStage().catch(()=>{});},[]);

  // 🔍 Detecta dispositivo una sola vez + listener de resize
  useEffect(() => {
    const updateSize = () => setIsMobile(window.innerWidth < 768);
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReduceMotion(motionPreference.matches);
    updateSize();
    updateMotion();
    motionPreference.addEventListener?.("change", updateMotion);
    window.addEventListener("resize", updateSize);
    return () => {
      window.removeEventListener("resize", updateSize);
      motionPreference.removeEventListener?.("change", updateMotion);
    };
  }, []);

  // Mantener las mismas llamadas de hooks en todos los renders.
  const slides: HeroSlide[] = useMemo(
    () => (Array.isArray(config?.heroSlides) ? config.heroSlides : []),
    [config?.heroSlides]
  );

  // En la configuración del carrusel sólo uno de sus títulos será el H1.
  // Los demás mantienen exactamente las mismas clases visuales como H2.
  const mainTitleIndex = slides.findIndex((slide) => !!slide.title?.trim() || (slide.cta?.enabled && slide.cta.href?.split("?")[0].replace(/\/$/, "") === "/crea-tu-mat"));
  const heroEnabled = !loading && !!config?.featureFlags?.showHero && slides.length > 0;

  // Solo reproduce el video del slide activo. Al cambiar de slide, pausa
  // los otros videos y respeta la preferencia del sistema por menos movimiento.
  useEffect(() => {
    if (!heroEnabled) return;
    const videos = heroRef.current?.querySelectorAll<HTMLVideoElement>("video");
    videos?.forEach((video) => {
      const slideActive = video.closest(".swiper-slide")?.classList.contains("swiper-slide-active");
      if (slideActive && !reduceMotion) {
        video.muted = true;
        void video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, [activeIndex, heroEnabled, reduceMotion]);

  // El config se carga en el navegador. El H1 debe existir también en el HTML
  // inicial (SSR/SSG) DENTRO del Hero, no en otra sección del Home.
  // No mostrar un placeholder visual que modifique la experiencia del carrusel.
  if (!heroEnabled) {
    return (
      <section aria-label="Hero de Melocotón Move" className="sr-only">
        <h1>Melocotón Move: tapetes de yoga y Pilates en México</h1>
      </section>
    );
  }

  return (
    <section ref={heroRef} aria-label="Hero de Melocotón Move" className="melocoton-hero relative isolate w-full h-[100svh] min-h-[660px] overflow-hidden bg-brand-ink sm:h-[100vh] sm:min-h-[650px]">
      {mainTitleIndex === -1 && (
        <h1 className="sr-only">Melocotón Move: tapetes de yoga y Pilates en México</h1>
      )}
      <Swiper
        modules={[Autoplay, Pagination]}
        autoplay={reduceMotion ? false : { delay: 8000, disableOnInteraction: false, pauseOnMouseEnter: true }}
        onSlideChange={(swiper) => setActiveIndex(swiper.realIndex)}
        speed={reduceMotion ? 0 : 850}
        pagination={{
          clickable: true,
          bulletClass: "swiper-pagination-bullet",
          bulletActiveClass: "swiper-pagination-bullet-active",
        }}
        loop
        className="h-full"
      >
        {slides.map((slide, idx) => {
          const isMat = slide.cta?.enabled && slide.cta?.href?.split("?")[0].replace(/\/$/, "") === "/crea-tu-mat";
          if (isMat) return <SwiperSlide key={idx}><ImmersiveMat href={slide.cta?.href || "/crea-tu-mat"} isMain={idx === mainTitleIndex} reduceMotion={reduceMotion} active={idx === activeIndex} /></SwiperSlide>;
          const isVideo = slide.type === "video";
          const overlayEnabled = !!slide?.overlay?.enabled;
          const overlayOpacity = slide?.overlay?.opacity ?? 0.3;

          // 📱 Imagen correcta según dispositivo
          const imgSrc = isMobile
            ? resolveImage(slide.mobileImage || slide.desktopImage)
            : resolveImage(slide.desktopImage);

          return (
            <SwiperSlide key={idx}>
              <div className="relative flex h-full w-full items-center justify-center text-center">
                {/* 🎥 Fondo dinámico */}

                {/* 🎥 Fondo dinámico con soporte para mobileVideo */}
                {isVideo ? (
                  isMobile && slide.mobileVideo ? (
                    <video
                      data-slide-index={idx}
                      className="absolute inset-0 w-full h-full object-cover"
                      src={slide.mobileVideo}
                      autoPlay={idx === activeIndex && !reduceMotion}
                      preload={idx === 0 ? "metadata" : "none"}
                      loop
                      muted
                      playsInline
                    />
                  ) : slide.desktopVideo ? (
                    <video
                      data-slide-index={idx}
                      className="absolute inset-0 w-full h-full object-cover"
                      src={slide.desktopVideo}
                      autoPlay={idx === activeIndex && !reduceMotion}
                      preload={idx === 0 ? "metadata" : "none"}
                      loop
                      muted
                      playsInline
                    />
                  ) : slide.videoUrl ? (
                    <video
                      data-slide-index={idx}
                      className="absolute inset-0 w-full h-full object-cover"
                      src={slide.videoUrl}
                      autoPlay={idx === activeIndex && !reduceMotion}
                      preload={idx === 0 ? "metadata" : "none"}
                      loop
                      muted
                      playsInline
                    />
                  ) : imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={slide.alt || slide.title || `Hero ${idx + 1}`}
                      className="absolute inset-0 w-full h-full object-cover"
                      loading={idx === 0 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  ) : null
                ) : (
                  imgSrc && (
                    <img
                      src={imgSrc}
                      alt={slide.alt || slide.title || `Hero ${idx + 1}`}
                      className="absolute inset-0 w-full h-full object-cover"
                      loading={idx === 0 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  )
                )}

                {/* Overlay editorial adaptado al móvil y escritorio; no altera la foto original. */}
                <div className="pointer-events-none absolute inset-0 bg-black/25" />

                {/* 🌫 Overlay */}
                {overlayEnabled && (
                  <div
                    className="absolute inset-0 bg-black"
                    style={{ opacity: overlayOpacity }}
                  />
                )}

                {/* ✨ Contenido */}
                {(slide.title || slide.paragraph || slide.cta?.enabled) && (
                  <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.75 }}
                    className="relative z-10 mx-auto w-full max-w-4xl px-6 pt-16 pb-12 text-center text-white sm:px-12"
                  >
                    <div className="mx-auto max-w-[780px]">
                    <p className="mb-6 text-[10px] font-normal uppercase tracking-[0.28em] text-white/90 sm:text-xs">MELOCOTÓN MOVE · EN MOVIMIENTO</p>
                    {slide.title && (idx === mainTitleIndex ? (
                      <h1 className="font-display text-[clamp(3rem,10vw,5.2rem)] leading-[1.02] font-normal tracking-[-0.025em] drop-shadow-sm sm:text-[clamp(4.6rem,6.5vw,7.2rem)] mb-5">
                        {slide.title}
                      </h1>
                    ) : (
                      <h2 className="font-display text-[clamp(3rem,10vw,5.2rem)] leading-[1.02] font-normal tracking-[-0.025em] drop-shadow-sm sm:text-[clamp(4.6rem,6.5vw,7.2rem)] mb-5">
                        {slide.title}
                      </h2>
                    ))}
                    {slide.paragraph && (
                      <p className="mx-auto mb-8 max-w-lg text-sm leading-7 text-white/90 sm:text-base sm:leading-8">
                        {slide.paragraph}
                      </p>
                    )}
                    {slide.cta?.enabled && slide.cta?.text && (
                                            (slide.cta.href?.split("?")[0].replace(/\/$/, "") === "/crea-tu-mat" ? (
                        // The canvas-based customizer needs a fresh document load.
                        // Avoid a broken dev-time webpack chunk transition from the hero.
                        <a
                          href={slide.cta.href}
                          className="inline-flex min-h-11 items-center justify-center border-b border-white pb-1 text-xs font-medium uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-70 sm:text-sm"
                        >
                          {slide.cta.text}
                        </a>
                      ) : (
                        <Link
                          href={slide.cta.href || "/products"}
                          className="inline-flex min-h-11 items-center justify-center border-b border-white pb-1 text-xs font-medium uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-70 sm:text-sm"
                        >
                          {slide.cta.text}
                        </Link>
                      ))
                    )}

                    </div>
                  </motion.div>
                )}
              </div>
            </SwiperSlide>
          );
        })}
      </Swiper>
    </section>
  );
}
