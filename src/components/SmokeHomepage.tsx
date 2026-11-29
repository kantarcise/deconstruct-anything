import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Compass } from 'lucide-react';
import { DIMENSION_SUMMARIES, DimensionSummary } from '../data/dimensions/summaries';
import { DimensionId } from '../types/campaign';
import { loadAllProgress } from '../utils/storage';
import { DimensionIcon } from './DimensionIcon';

interface SmokeHomepageProps {
  onSelectDimension: (id: DimensionId) => void;
  onPrefetchCampaign: () => void;
}

export const SmokeHomepage: React.FC<SmokeHomepageProps> = ({
  onSelectDimension,
  onPrefetchCampaign,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const smokeRef = useRef<{ setAccentHex: (hex: string) => void; dispose: () => void } | null>(
    null
  );
  const [hoveredDim, setHoveredDim] = useState<DimensionSummary | null>(null);

  const savedProgress = useMemo(() => loadAllProgress(), []);

  useEffect(() => {
    let cancelled = false;
    import('../three/SmokeScene')
      .then(({ SmokeScene }) => {
        if (cancelled || !canvasHostRef.current) return;
        try {
          const scene = new SmokeScene(canvasHostRef.current);
          smokeRef.current = scene;
        } catch {
          // Gracefully degrade to static dark atmospheric gradient if WebGL is unavailable
        }
      })
      .catch(() => {
        // Ignore dynamic import or WebGL failure
      });

    return () => {
      cancelled = true;
      smokeRef.current?.dispose();
      smokeRef.current = null;
    };
  }, []);

  const handleHover = (dim: DimensionSummary | null) => {
    setHoveredDim(dim);
    smokeRef.current?.setAccentHex(dim ? dim.accent : '#f59e0b');
    if (dim) {
      onPrefetchCampaign();
    }
  };

  return (
    <div className="smoke-home">
      <div ref={canvasHostRef} className="smoke-canvas-wrap" aria-hidden="true" />
      <div className="smoke-vignette" aria-hidden="true" />

      <main className="smoke-content">
        <div className="brand-pill animate-fade-up">
          <Compass size={13} color={hoveredDim?.accent ?? '#fbbf24'} />
          <span>BRAVEMAP · 8 DIMENSIONS OF MEANING</span>
        </div>

        <h1 className="hero-question animate-fade-up">
          What do you want to achieve?
        </h1>

        <p className="hero-sub animate-fade-up">
          Bravery starts when a daunting life goal is broken into steps small enough to take today.
          Choose a territory below to unveil its 3D campaign map, clear the fog of war, and see how
          a single day’s action compounds.
        </p>

        <section
          className="dimension-grid"
          aria-label="8 Dimensions of Meaning"
        >
          {DIMENSION_SUMMARIES.map((dim) => {
            const prog = savedProgress[dim.id];
            const answered = prog ? Object.keys(prog.answers).length : 0;
            const isComplete = answered >= dim.questionCount;

            return (
              <button
                key={dim.id}
                type="button"
                className="dimension-card"
                style={{ '--card-accent': dim.accent } as React.CSSProperties}
                onMouseEnter={() => handleHover(dim)}
                onFocus={() => handleHover(dim)}
                onMouseLeave={() => handleHover(null)}
                onClick={() => onSelectDimension(dim.id)}
              >
                <div className="dimension-card-top">
                  <span className="dimension-icon-badge" aria-hidden="true">
                    <DimensionIcon name={dim.icon} size={17} />
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {answered > 0 && (
                      <span
                        className="progress-badge"
                        style={{
                          color: isComplete ? '#34d399' : dim.accent,
                          borderColor: isComplete ? 'rgba(52,211,153,0.45)' : `${dim.accent}55`,
                        }}
                      >
                        {isComplete ? (
                          <>
                            <CheckCircle2 size={11} /> Cleared
                          </>
                        ) : (
                          `${answered}/${dim.questionCount}`
                        )}
                      </span>
                    )}
                    <span className="dimension-tag">{dim.title}</span>
                  </div>
                </div>

                <div className="dimension-keyword">{dim.homepageKeyword}</div>
                <p className="dimension-desc">{dim.shortPromise}</p>

                <div className="dimension-cta">
                  <span>{dim.mapName}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </section>
      </main>
    </div>
  );
};
