import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { CursorClick, HandTap } from '@phosphor-icons/react';
import { ArduinoBoardExplorer } from '../components/ArduinoBoardExplorer';

gsap.registerPlugin(useGSAP);

export function HomePage() {
  const heroRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.hero-reveal', {
          autoAlpha: 0,
          y: 14,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: heroRef },
  );

  return (
    <main
      ref={heroRef}
      className="relative flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 py-6 sm:px-8 sm:py-7 lg:py-8"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center">
        {/* Hero Header */}
        <div className="mx-auto max-w-3xl text-center">
          <h1
            className="hero-reveal text-[clamp(1.75rem,3.4vw,3rem)] font-bold uppercase leading-[1.06] tracking-[-0.025em] text-[var(--text-main)]"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            EXPLORE THE BOARD.
            <br />
            <span className="bg-gradient-to-r from-[var(--text-main)] via-[var(--accent-light)] to-[var(--accent-interactive)] bg-clip-text text-transparent">
              UNDERSTAND THE TECHNOLOGY.
            </span>
          </h1>

          <p className="hero-reveal mx-auto mt-3 max-w-xl text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
            Discover the hardware behind Arduino UNO through interactive exploration.
          </p>

          <p className="hero-reveal mt-2.5 inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[rgba(16,36,61,0.55)] px-3.5 py-1.5 text-xs sm:text-[13px] font-medium text-[var(--accent-light)]">
            <CursorClick
              size={15}
              weight="duotone"
              aria-hidden="true"
              className="hint-pointer shrink-0 text-[var(--accent-interactive)]"
            />
            <HandTap
              size={15}
              weight="duotone"
              aria-hidden="true"
              className="hint-touch shrink-0 text-[var(--accent-interactive)]"
            />
            <span className="hint-pointer">
              Move your cursor over the board to explore its components.
            </span>
            <span className="hint-touch">
              Tap the highlighted hotspots on the board to explore its components.
            </span>
          </p>
        </div>

        {/* Central Floating Arduino UNO R3 Showcase */}
        <section
          aria-label="Interactive Arduino UNO R3 hardware diagram"
          className="mt-5 w-full sm:mt-7 lg:mt-8"
        >
          <ArduinoBoardExplorer />
        </section>
      </div>
    </main>
  );
}
