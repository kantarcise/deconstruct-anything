import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { DimensionId } from './types/campaign';
import { DIMENSION_SUMMARIES, VALID_DIMENSION_IDS } from './data/dimensions/summaries';
import { SmokeHomepage } from './components/SmokeHomepage';
import { getDimensionFromUrl, pushDimensionToUrl } from './utils/storage';

const loadCampaignRoute = () => import('./components/CampaignRoute');
const CampaignRoute = lazy(loadCampaignRoute);

export const App: React.FC = () => {
  const [selectedId, setSelectedId] = useState<DimensionId | null>(() =>
    getDimensionFromUrl(VALID_DIMENSION_IDS)
  );

  // Sync browser Back / Forward navigation with ?goal= URL parameter
  useEffect(() => {
    const onPopState = () => {
      setSelectedId(getDimensionFromUrl(VALID_DIMENSION_IDS));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Update document title per active dimension
  useEffect(() => {
    if (!selectedId) {
      document.title = 'BraveMap — Deconstruct Meaningful Life Tasks';
      return;
    }
    const summary = DIMENSION_SUMMARIES.find((d) => d.id === selectedId);
    document.title = summary
      ? `${summary.title} · BraveMap`
      : 'BraveMap — Deconstruct Meaningful Life Tasks';
  }, [selectedId]);

  const handleSelectDimension = useCallback((id: DimensionId) => {
    pushDimensionToUrl(id);
    setSelectedId(id);
  }, []);

  const handleBack = useCallback(() => {
    pushDimensionToUrl(null);
    setSelectedId(null);
  }, []);

  const handlePrefetch = useCallback(() => {
    void loadCampaignRoute();
  }, []);

  if (!selectedId) {
    return (
      <SmokeHomepage
        onSelectDimension={handleSelectDimension}
        onPrefetchCampaign={handlePrefetch}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <div className="campaign-loading">
          <span>Unrolling campaign map…</span>
        </div>
      }
    >
      <CampaignRoute dimensionId={selectedId} onBack={handleBack} />
    </Suspense>
  );
};

export default App;
