import { useEffect, useMemo, useState } from 'react';
import {
  fetchActiveAds,
  filterAdsForPlacement,
  hasSeenModalAdInSession,
} from '../lib/ads';
import { isOffline } from '../lib/offlineCache';
import type { Ad, AdPlacement } from '../types/ad';

interface UseActiveAdsOptions {
  placement: AdPlacement;
  enabled: boolean;
}

interface UseActiveAdsResult {
  bannerAds: Ad[];
  verticalAds: Ad[];
  inFeedAds: Ad[];
  modalAd: Ad | null;
  loading: boolean;
}

export const useActiveAds = ({ placement, enabled }: UseActiveAdsOptions): UseActiveAdsResult => {
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setAds([]);
      setLoading(false);
      return;
    }

    if (isOffline()) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    void fetchActiveAds()
      .then((list) => {
        if (!cancelled) {
          setAds(list);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, placement]);

  const bannerAds = useMemo(() => {
    if (!enabled) return [];
    return filterAdsForPlacement(ads, placement, 'banner');
  }, [ads, enabled, placement]);

  const verticalAds = useMemo(() => {
    if (!enabled) return [];
    return filterAdsForPlacement(ads, placement, 'vertical');
  }, [ads, enabled, placement]);

  const inFeedAds = useMemo(() => {
    if (!enabled) return [];
    return filterAdsForPlacement(ads, placement, 'in_feed');
  }, [ads, enabled, placement]);

  const modalAd = useMemo(() => {
    if (!enabled) return null;
    const modals = filterAdsForPlacement(ads, placement, 'modal');
    return modals.find((ad) => !hasSeenModalAdInSession(ad.id)) ?? null;
  }, [ads, enabled, placement]);

  return {
    bannerAds,
    verticalAds,
    inFeedAds,
    modalAd,
    loading,
  };
};
