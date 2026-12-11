// components/HeroSection.tsx
"use client";

import { solidColorNames } from "../lib/mat-config";
import { motion } from "framer-motion";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import { useState, useEffect, useMemo, useRef } from "react";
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

const HERO_COLORS = ["#741D32", "#D5CEBC", "#285D48", "#F2DADD", "#3D3A3B"];

function ImmersiveMat({ href, isMain, reduceMotion }: { href: string; isMain: boolean; reduceMotion: boolean }) {
  const [color, setColor] = useState(HERO_COLORS[0]);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const Heading = isMain ? "h1" : "h2";
  return (
    <div className="relative isolate flex h-full w-full flex-col overflow-hidden bg-[#e9e3da] text-[#302823] md:flex-row md:items-center"
      onPointerMove={(event) => {
        if (reduceMotion || event.pointerType !== "mouse") return;
        const rect = event.currentTarget.getBoundingClientRect();
        setTilt({ x: (event.clientX - rect.left) / rect.width - .5, y: (event.clientY - rect.top) / rect.height - .5 });
      }}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}>
      <div aria-hidden="true" className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 74% 42%, #fcf8f0 0%, transparent 55%), linear-gradient(135deg,#e5dbcf,#f4eee5 50%,#d2c0b1)" }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-20" style={{ backgroundImage: "repeating-linear-gradient(105deg,transparent 0 79px,#9b8878 80px,transparent 81px 160px)" }} />
      <div className="relative z-10 flex shrink-0 flex-col items-start px-7 pt-12 sm:px-12 md:w-[47%] md:py-16 md:pl-[7vw]">
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : .8 }}>
          <p className="mb-3 text-[10px] uppercase tracking-[.28em] text-[#67584e] sm:text-xs">Melocotón Move / Personalización</p>
          <Heading className="font-display text-[clamp(3.4rem,7vw,7.5rem)] leading-[.89] tracking-[-.055em]">Tu ritual.<br/><em className="font-normal">Tu mat.</em></Heading>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-[#55483f] sm:text-base">Elige tu forma, tu color y un grabado que sea solo tuyo.</p>
          <a href={href} className="group mt-6 inline-flex min-h-12 items-center gap-6 rounded-full bg-[#302823] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#741D32] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#302823]">
            Crea tu Mat <span aria-hidden="true" className="text-xl transition-transform group-hover:translate-x-1">↗</span>
          </a>
        </motion.div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center md:h-full md:w-[53%]">
        <div className="relative flex min-h-0 w-full flex-1 items-center justify-center" style={{ perspective: "1100px" }}>
          <span aria-hidden="true" className="absolute font-display text-[clamp(5rem,17vw,18rem)] leading-none tracking-[-.07em] text-[#302823]/[.045]">MOVE</span>
          <motion.div aria-hidden="true" className="relative h-[78%] max-h-[580px] min-h-[140px] aspect-[68/181] origin-center md:h-[88%]" style={{ transformStyle: "preserve-3d" }}
            animate={{ rotateX: reduceMotion ? 12 : 18 - tilt.y * 15, rotateY: reduceMotion ? -12 : -18 + tilt.x * 24, rotateZ: -21, y: reduceMotion ? 0 : tilt.y * 12 }}
            transition={{ type: "spring", stiffness: 75, damping: 22 }}>
            <div className="absolute inset-0 rounded-[999px] bg-[#302823] shadow-[25px_38px_55px_#59483855]" style={{ transform: "translateZ(-5px) translateY(5px)" }} />
            <div className="absolute inset-0 overflow-hidden rounded-[999px] border border-black/10 transition-colors duration-500" style={{ backgroundColor: color }}>
              <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(circle,#0003 .5px,transparent .8px)", backgroundSize: "3px 3px" }} />
              <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/10" />
              <div className="absolute inset-x-0 top-[20%] text-center font-display text-[clamp(.8rem,2vw,2rem)] italic tracking-tight" style={{ color: ["#D5CEBC", "#F2DADD"].includes(color) ? "#302823" : "#f8eee1" }}>make it yours.</div>
            </div>
          </motion.div>
          <div className="absolute bottom-2 right-6 hidden text-right text-[10px] uppercase tracking-[.18em] text-[#67584e] sm:block">01 / Cápsula<br/>181 × 68 cm</div>
        </div>
        <div className="relative z-10 mb-12 flex flex-col items-center gap-2 px-4 md:mb-16">
          <p className="text-[10px] uppercase tracking-[.18em] text-[#67584e]" aria-live="polite">{solidColorNames[color]} · Vista ilustrativa</p>
          <div className="swiper-no-swiping flex gap-2" role="group" aria-label="Previsualizar color del mat">
            {HERO_COLORS.map((item) => <button key={item} type="button" aria-label={solidColorNames[item]} aria-pressed={item === color} onClick={() => setColor(item)} className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ border: item === color ? "1px solid #302823" : "1px solid transparent" }}><span className="h-8 w-8 rounded-full border border-black/10" style={{ backgroundColor: item }} /></button>)}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HeroSection() {
  const { config, loading } = useAppConfig();
  const [isMobile, setIsMobile] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const heroRef = useRef<HTMLElement | null>(null);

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
    <section ref={heroRef} aria-label="Hero de Melocotón Move" className="melocoton-hero relative isolate w-full h-[100svh] min-h-[580px] overflow-hidden bg-brand-ink sm:h-[100vh] sm:min-h-[650px]">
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
          if (isMat) return <SwiperSlide key={idx}><ImmersiveMat href={slide.cta?.href || "/crea-tu-mat"} isMain={idx === mainTitleIndex} reduceMotion={reduceMotion} /></SwiperSlide>;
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
