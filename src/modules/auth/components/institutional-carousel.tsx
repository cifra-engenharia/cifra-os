"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  IconBuilding,
  IconBuildingFactory2,
  IconBuildingSkyscraper,
  IconBuildingBank,
  IconChevronLeft,
  IconChevronRight,
  IconPlayerPause,
  IconPlayerPlay,
  IconMovie,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import styles from "./access.module.css";

function Presence() {
  return (
    <Image
      src="/images/cifra-nordeste.svg"
      alt="Piauí, Pernambuco, Alagoas e Sergipe"
      width={620}
      height={420}
      className="h-full min-h-0 w-full object-contain"
    />
  );
}

function Clients() {
  return (
    <div aria-hidden="true" className="grid w-[92%] max-w-xl grid-cols-2 gap-3">
      {[
        IconBuilding,
        IconBuildingFactory2,
        IconBuildingSkyscraper,
        IconBuildingBank,
      ].map((Icon, i) => (
        <div
          key={i}
          className="flex aspect-[1.85] items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-slate-600 sm:text-xl"
        >
          <Icon className="size-6 sm:size-9" stroke={1.5} /> Cliente 0{i + 1}
        </div>
      ))}
    </div>
  );
}

function Team() {
  const colors = ["#ffdf77", "#acc9ce", "#f6ba93", "#c1bbdc"];
  const tones = ["#ac6644", "#f3b68d", "#74442f", "#db9065"];
  return (
    <div
      aria-hidden="true"
      className="grid w-[85%] max-w-[34rem] grid-cols-4 gap-2"
    >
      {Array.from({ length: 12 }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 100 100"
          className="rounded-[20%]"
          style={{ background: colors[(i + Math.floor(i / 4)) % 4] }}
        >
          <rect
            x={i % 3 === 0 ? 24 : 30}
            y="15"
            width={i % 3 === 0 ? 52 : 40}
            height={i % 3 === 0 ? 64 : 41}
            rx="20"
            fill="#302833"
          />
          <circle
            cx="50"
            cy="104"
            r="37"
            fill={["#254357", "#845044", "#435c65"][i % 3]}
          />
          <g fill={tones[i % 4]}>
            <rect x="42" y="53" width="16" height="22" rx="8" />
            <rect x="32" y="23" width="36" height="40" rx="18" />
          </g>
          <path
            d={
              i % 2
                ? "M30 40Q30 7 62 17Q74 21 69 36L58 27Q48 38 30 40"
                : "M30 35Q28 7 57 15Q73 17 70 39Q61 25 50 31Z"
            }
            fill="#302833"
          />
          <path
            d="M43 42v2m14-2v2M46 52q4 4 8 0"
            fill="none"
            stroke="#302833"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {i % 3 === 1 && (
            <path
              d="M36 40h12v6q-6 7-12 0ZM52 40h12v6q-6 7-12 0ZM48 42h4"
              stroke="#302833"
              strokeWidth="1.5"
              fill="none"
            />
          )}
        </svg>
      ))}
    </div>
  );
}

function VideoCover() {
  return (
    <div
      aria-hidden="true"
      className="relative grid aspect-video w-[92%] max-w-xl place-items-center overflow-hidden rounded-2xl bg-[#09151f]"
    >
      <svg className="absolute w-full" viewBox="0 0 580 320">
        {Array.from({ length: 25 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${95 + i * 6} C230 ${370 - i * 8} 300 ${-120 + i * 7} 580 ${100 + i * 6}`}
            fill="none"
            stroke="var(--highlight)"
            opacity=".45"
          />
        ))}
      </svg>
      <IconMovie
        className="relative size-16 rounded-2xl bg-[#09151f] p-3"
        stroke={1.4}
      />
    </div>
  );
}

const slides = [
  {
    label: "Presença",
    title: "Onde atuamos",
    description: "Nossa presença no Nordeste",
    Art: Presence,
  },
  {
    label: "Clientes",
    title: "Nossos clientes",
    description: "Em breve, conheça nossos clientes.",
    Art: Clients,
  },
  {
    label: "Equipe",
    title: "Quem faz a Cifra",
    description: "Em breve, conheça a nossa equipe.",
    Art: Team,
  },
  {
    label: "Vídeo",
    title: "Cifra em vídeo",
    description: "Vídeo institucional em breve.",
    Art: VideoCover,
  },
];

const slideDuration = 5000;

export function InstitutionalCarousel() {
  const remaining = useRef(slideDuration);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { label, title, description, Art } = slides[index];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPlaying(!media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    remaining.current = slideDuration;
  }, [index]);

  useEffect(() => {
    if (!playing) return;
    const started = performance.now();
    const timer = window.setTimeout(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, remaining.current);
    return () => {
      window.clearTimeout(timer);
      const elapsed = performance.now() - started;
      remaining.current = Math.max(0, remaining.current - elapsed);
    };
  }, [playing, index]);

  function select(next: number) {
    setPlaying(false);
    setIndex((next + slides.length) % slides.length);
  }

  const control =
    "min-h-10! size-10 rounded-full! border border-white/40 p-0! hover:bg-white/15!";
  return (
    <section
      aria-label="Conheça a Cifra"
      aria-roledescription="carrossel"
      className={styles.carousel}
    >
      <div className="flex justify-between text-sm font-semibold">
        <span className="uppercase tracking-wider text-(--highlight)">
          Cifra &nbsp; / &nbsp; {label}
        </span>
        <span className="tabular-nums">
          0{index + 1} &nbsp; / &nbsp; 0{slides.length}
        </span>
      </div>
      <div aria-live={playing ? "off" : "polite"} aria-atomic="true">
        <div key={index} className={styles.slide}>
          <div className={styles.art}>
            <Art />
          </div>
          <h2 className="text-3xl font-semibold tracking-tight xl:text-5xl">
            {title}
          </h2>
          <p className="mt-3 text-white/80 lg:text-lg">{description}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-1">
        <Button
          variant="ghost"
          aria-label={playing ? "Pausar rotação" : "Iniciar rotação"}
          className={control}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? (
            <IconPlayerPause size={17} />
          ) : (
            <IconPlayerPlay size={17} />
          )}
        </Button>
        <div className="mr-auto flex" onFocus={() => setPlaying(false)}>
          {slides.map((slide, i) => (
            <Button
              key={slide.label}
              variant="ghost"
              aria-label={slide.title}
              aria-current={i === index}
              className="w-8 px-1! sm:w-12"
              onClick={() => select(i)}
            >
              <span
                className={`relative h-1 w-full rounded-full ${i === index ? "bg-white" : "bg-white/30"}`}
              >
                {i === index && (
                  <span
                    aria-hidden="true"
                    className={styles.progress}
                    style={{
                      animationDuration: `${slideDuration}ms`,
                      animationPlayState: playing ? "running" : "paused",
                    }}
                  />
                )}
              </span>
            </Button>
          ))}
        </div>
        <div className="flex gap-2" onFocus={() => setPlaying(false)}>
          <Button
            variant="ghost"
            className={control}
            aria-label="Slide anterior"
            onClick={() => select(index - 1)}
          >
            <IconChevronLeft size={18} />
          </Button>
          <Button
            variant="ghost"
            className={control}
            aria-label="Próximo slide"
            onClick={() => select(index + 1)}
          >
            <IconChevronRight size={18} />
          </Button>
        </div>
      </div>
    </section>
  );
}
