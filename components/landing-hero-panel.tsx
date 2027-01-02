import type { ReactNode } from "react";
import styles from "./landing-hero-panel.module.css";

// Decorative and static. The search and filters share one controlled board.
export function LandingHeroPanel({ children }: { children?: ReactNode }) {
  return (
    <section className={styles.hero} aria-labelledby="careers-heading">
      <div className={`shell ${styles.inner}`}>
        <div className={styles.copy}>
          <h1 id="careers-heading">
            Find remote AI work <br />
            that <span>fits your skills.</span>
          </h1>
          <p>
            Explore projects in speech, language, creative work and AI
            evaluation.
          </p>
          <svg
            className={styles.wave}
            viewBox="0 0 600 208"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id="signal" x1="0" x2="1" y1="0" y2="0">
                <stop stopColor="#428cff" stopOpacity="0" />
                <stop offset=".24" stopColor="#267aff" />
                <stop offset=".46" stopColor="#00b9fa" />
                <stop offset=".68" stopColor="#244cff" />
                <stop offset=".87" stopColor="#578aff" />
                <stop offset="1" stopColor="#3677fc" stopOpacity="0" />
              </linearGradient>
            </defs>
            <g stroke="url(#signal)" strokeWidth="1.3">
              {Array.from({ length: 27 }, (_, i) => {
                const f = i / 26;
                return (
                  <path
                    key={i}
                    d={`M0 105 C85 105 78 ${18 + 158 * f} 164 ${82 + 10 * f} S270 ${244 - 263 * f} 350 ${126 - 40 * f} S458 ${-48 + 306 * f} 517 ${88 + 26 * f} Q560 127 600 100`}
                  />
                );
              })}
            </g>
            {Array.from({ length: 42 }, (_, i) => (
              <circle
                key={i}
                cx={70 + i * 11}
                cy={105 + Math.sin(i * 1.04) * (i % 2 ? 78 : 57)}
                r={i % 4 === 0 ? 2 : 1}
                fill="#3989fa"
                opacity=".58"
              />
            ))}
          </svg>
        </div>
        {children}
      </div>
    </section>
  );
}
