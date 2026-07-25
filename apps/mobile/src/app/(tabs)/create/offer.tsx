import { isFeatureEnabled } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { ListingComposer } from '@/components/create/listing-composer';

const OFFERS_ENABLED = isFeatureEnabled('offers_v1');

/**
 * Redirects back if reached directly while offers_v1 is false, the same
 * guard poll/community/content-flywheel routes use for their own flags —
 * Opportunity/Help Request have no such guard since they were never
 * flag-gated, but Offer (Phase 14) is.
 */
export default function CreateOfferScreen() {
  useEffect(() => {
    if (!OFFERS_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  if (!OFFERS_ENABLED) {
    return null;
  }

  return <ListingComposer kind="offer" />;
}
