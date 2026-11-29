import React from 'react';
import { DimensionId } from '../types/campaign';
import { getDimensionById } from '../data/dimensions';
import { CampaignView } from './CampaignView';

interface CampaignRouteProps {
  dimensionId: DimensionId;
  onBack: () => void;
}

const CampaignRoute: React.FC<CampaignRouteProps> = ({ dimensionId, onBack }) => {
  const dimension = getDimensionById(dimensionId);
  return <CampaignView key={dimension.id} dimension={dimension} onBack={onBack} />;
};

export default CampaignRoute;
