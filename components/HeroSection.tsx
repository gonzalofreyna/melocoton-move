// components/HeroSection.tsx
"use client";

import * as THREE from "three";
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

// Procedural hero: no external models or textures required.
function MatOcean({ color, active, reduceMotion }: { color: string; active: boolean; reduceMotion: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const material = useRef<THREE.MeshStandardMaterial | null>(null);
  const redraw = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { material.current?.color.set(color); if (reduceMotion) redraw.current?.(); }, [color, active, reduceMotion]);
  useEffect(() => {
    const el = host.current;
    if (!el || !active) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); }
    catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(37, 1, .1, 120);
    camera.position.set(0, 2.45, 7.5);
    camera.lookAt(0, .85, 0);
    scene.add(new THREE.HemisphereLight(0xffead8, 0x887b99, 2.0));
    const key = new THREE.DirectionalLight(0xffe2b9, 3.1);
    key.position.set(-3, 7, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(0xffb8a5, 2.1);
    rim.position.set(3, 2, -4); scene.add(rim);
    const group = new THREE.Group(); scene.add(group);
    // One continuous sheet with a rounded end and a progressively curled edge.
    const rows = 100, cols = 24, length = 3.06, halfWidth = .58;
    const vertices: number[] = [], indices: number[] = [];
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, distance = t * length;
        const cap = Math.min(distance, halfWidth);
        const width = Math.sqrt(Math.max(.00001, halfWidth * halfWidth - (halfWidth - cap) ** 2));
        const flat = 1.95, r = .43;
        const angle = Math.max(0, distance - flat) / r;
        const z = distance <= flat ? distance : flat + r * Math.sin(angle);
        const y = distance <= flat ? 0 : r * (1 - Math.cos(angle));
        for (let j = 0; j <= cols; j++) {
          const thickness = side === 0 ? .012 : -.012;
          vertices.push((j / cols * 2 - 1) * width, y + thickness * Math.cos(angle), z - 1.1 - thickness * Math.sin(angle));
        }
      }
    }
    const stride = cols + 1, layer = (rows + 1) * stride;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = i * stride + j, b = a + stride;
      indices.push(a,b,a+1,b,b+1,a+1, a+layer,a+1+layer,b+layer,b+layer,a+1+layer,b+1+layer);
    }
    const boundary: number[] = [];
    for(let j=0;j<=cols;j++) boundary.push(j);
    for(let i=1;i<=rows;i++) boundary.push(i*stride+cols);
    for(let j=cols-1;j>=0;j--) boundary.push(rows*stride+j);
    for(let i=rows-1;i>0;i--) boundary.push(i*stride);
    const faceCount = indices.length;
    boundary.forEach((a,i) => { const b=boundary[(i+1)%boundary.length]; indices.push(a,b,a+layer,b,b+layer,a+layer); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices); geo.computeVertexNormals();
    geo.addGroup(0,faceCount,0); geo.addGroup(faceCount,indices.length-faceCount,1);
    const surface = new THREE.MeshStandardMaterial({color, roughness:.72, metalness: .02, side: THREE.DoubleSide});
    material.current = surface;
    const edge = new THREE.MeshStandardMaterial({ color:0x322724, roughness:.94, side:THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo,[surface,edge]); group.add(mesh);
    const mirror = new THREE.Group(); mirror.scale.y = -1; scene.add(mirror);
    const reflected = new THREE.Mesh(geo,[surface,edge]); mirror.add(reflected);
    // Fine ring behind the product, echoed underneath the water surface.
    const ringGeo = new THREE.TorusGeometry(1.85,.012,10,120);
    const ringMat = new THREE.MeshBasicMaterial({color:0xffd6ad,transparent:true,opacity:.78});
    const ring = new THREE.Mesh(ringGeo,ringMat); ring.position.set(0,1.9,-2.25); scene.add(ring);
    const ringReflection = new THREE.Mesh(ringGeo,ringMat); ringReflection.position.set(0,-1.9,-2.25); scene.add(ringReflection);
    const water = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{time:{value:0}, wake:{value:new THREE.Vector2(0,0)}, strength:{value:0}},
      vertexShader:`varying vec3 world; void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader:`varying vec3 world; uniform float time; uniform vec2 wake; uniform float strength;
        void main(){vec2 p=world.xz; float d=length(p); float w=sin(d*17.-time*1.8)*exp(-d*.6);
        float r=sin(length(p-wake)*22.-time*4.)*exp(-length(p-wake)*1.3)*strength;
        float a=sin(p.z*15.+sin(p.x*2.6+time*.5)+time*.7)*.5+sin(p.z*31.-p.x*3.+time)*.25;
        float lines=pow(max(0.,a+w*.45+r*.7),3.); float far=smoothstep(2.,24.,d);
        vec3 c=mix(vec3(.43,.29,.32),vec3(.83,.52,.43),far); c+=lines*vec3(.38,.29,.22);
        gl_FragColor=vec4(c,mix(.44,.96,far)+lines*.13); }`
    });
    const waterGeo = new THREE.PlaneGeometry(85,85);
    const sea = new THREE.Mesh(waterGeo,water); sea.rotation.x=-Math.PI/2; sea.renderOrder=10; scene.add(sea);
    const pointer = new THREE.Vector2(), target = new THREE.Vector2();
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0,1,0),0), hit = new THREE.Vector3();
    let wake = 0, frame = 0, visible = true;
    const move = (event: PointerEvent) => {
      if(reduceMotion) return;
      const rect = el.getBoundingClientRect();
      target.set((event.clientX-rect.left)/rect.width*2-1, -(event.clientY-rect.top)/rect.height*2+1);
      ray.setFromCamera(target,camera);
      if(ray.ray.intersectPlane(plane,hit)){water.uniforms.wake.value.set(hit.x,hit.z);wake=1;}
    };
    const leave = () => target.set(0,0);
    const draw = (ts=0) => {
      if(!visible) return;
      const t = reduceMotion ? 0 : ts*.001;
      pointer.lerp(target,.055);
      group.position.y=.86+Math.sin(t*.8)*.09;
      group.rotation.set(-.19+pointer.y*.12,-.55+pointer.x*.2,-.22);
      mirror.position.y=-group.position.y;
      reflected.rotation.copy(group.rotation);
      water.uniforms.time.value=t; water.uniforms.strength.value=wake; wake*=.985;
      renderer.render(scene,camera);
      if(!reduceMotion) frame=requestAnimationFrame(draw);
    };
    redraw.current = () => draw();
    const resize = () => {
      const w=el.clientWidth,h=el.clientHeight; if(!w||!h) return;
      camera.aspect=w/h; camera.position.z=camera.aspect<1 ? 9 : 7.5; camera.updateProjectionMatrix();
      renderer.setSize(w,h,false); if(reduceMotion) draw();
    };
    const observer = new ResizeObserver(resize); observer.observe(el); resize();
    const intersection = new IntersectionObserver(([entry]) => {
      visible=entry.isIntersecting;
      cancelAnimationFrame(frame);
      if(visible) draw(performance.now());
    }); intersection.observe(el);
    el.addEventListener("pointermove",move); el.addEventListener("pointerdown",move); el.addEventListener("pointerleave",leave);
    setReady(true);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect();
      el.removeEventListener("pointermove",move); el.removeEventListener("pointerdown",move); el.removeEventListener("pointerleave",leave);
      geo.dispose(); surface.dispose(); edge.dispose(); ringGeo.dispose(); ringMat.dispose(); waterGeo.dispose(); water.dispose(); renderer.dispose(); renderer.domElement.remove(); material.current=null; redraw.current=null; setReady(false);
    };
  // Color is updated independently without rebuilding the renderer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduceMotion]);
  return <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,#f8b18d_0%,transparent_60%)]" ref={host} aria-hidden="true" style={{opacity:ready?1:0, background:ready?"linear-gradient(180deg,#34243d 0%,#f2aa86 50%,#725063 100%)":"transparent"}} />;
}

const HERO_COLORS = ["#741D32", "#D5CEBC", "#285D48", "#F2DADD", "#3D3A3B"];

function ImmersiveMat({ href, isMain, reduceMotion, active }: { href: string; isMain: boolean; reduceMotion: boolean; active: boolean }) {
  const [color, setColor] = useState(HERO_COLORS[0]);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const Heading = isMain ? "h1" : "h2";
  return (
    <div className="relative isolate flex h-full w-full flex-col overflow-hidden bg-[#201d2c] text-[#fff5e9] md:flex-row md:items-center"
      onPointerMove={(event) => {
        if (reduceMotion || event.pointerType !== "mouse") return;
        const rect = event.currentTarget.getBoundingClientRect();
        setTilt({ x: (event.clientX - rect.left) / rect.width - .5, y: (event.clientY - rect.top) / rect.height - .5 });
      }}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}>
      <div aria-hidden="true" className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 68% 48%, #f5ad83 0%, transparent 46%), linear-gradient(180deg,#211e35 0%,#81586a 42%,#d79984 58%,#4b3545 100%)" }} />

      <div className="relative z-10 flex shrink-0 flex-col items-start px-7 pt-12 sm:px-12 md:w-[47%] md:py-16 md:pl-[7vw]">
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : .8 }}>
          <p className="mb-3 text-[10px] uppercase tracking-[.28em] text-[#f9e4d6] sm:text-xs">Melocotón Move / Personalización</p>
          <Heading className="font-display text-[clamp(3.4rem,7vw,7.5rem)] leading-[.89] tracking-[-.055em]">Tu ritual.<br/><em className="font-normal">Tu mat.</em></Heading>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-[#fff1e5] sm:text-base">Elige tu forma, tu color y un grabado que sea solo tuyo.</p>
          <a href={href} className="group mt-6 inline-flex min-h-12 items-center gap-6 rounded-full bg-[#fff0e0] px-6 py-3 text-sm font-medium text-[#302823] transition-colors hover:bg-[#f7c5ae] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#302823]">
            Crea tu Mat <span aria-hidden="true" className="text-xl transition-transform group-hover:translate-x-1">↗</span>
          </a>
        </motion.div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center md:h-full md:w-[53%]">
        <div className="relative flex min-h-0 w-full flex-1 items-center justify-center" style={{ perspective: "1100px" }}>
          <span aria-hidden="true" className="absolute font-display text-[clamp(5rem,17vw,18rem)] leading-none tracking-[-.07em] text-white/[.07]">MOVE</span>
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
          <MatOcean color={color} active={active} reduceMotion={reduceMotion} />
          <div className="absolute bottom-2 right-6 hidden text-right text-[10px] uppercase tracking-[.18em] text-[#f9e4d6] sm:block">01 / Bala<br/>182 × 69 cm</div>
        </div>
        <div className="relative z-10 mb-12 flex flex-col items-center gap-2 px-4 md:mb-16">
          <p className="text-[10px] uppercase tracking-[.18em] text-[#f9e4d6]" aria-live="polite">{solidColorNames[color]} · Vista ilustrativa</p>
          <div className="swiper-no-swiping flex gap-2" role="group" aria-label="Previsualizar color del mat">
            {HERO_COLORS.map((item) => <button key={item} type="button" aria-label={solidColorNames[item]} aria-pressed={item === color} onClick={() => setColor(item)} className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ border: item === color ? "1px solid #fff0e0" : "1px solid transparent" }}><span className="h-8 w-8 rounded-full border border-black/10" style={{ backgroundColor: item }} /></button>)}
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
