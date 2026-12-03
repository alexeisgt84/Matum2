import type { NavigateFunction } from 'react-router-dom';
import { buildAdDestination, trackAdClick } from '../../lib/ads';
import type { Ad } from '../../types/ad';

export const executeAdAction = (
  ad: Pick<Ad, 'id' | 'destination_type' | 'whatsapp_phone' | 'whatsapp_message' | 'product_url'>,
  navigate?: NavigateFunction
): void => {
  const destination = buildAdDestination(ad);
  if (!destination) return;

  void trackAdClick(ad.id);

  if (destination.type === 'internal') {
    if (navigate) {
      navigate(destination.path);
    } else if (typeof window !== 'undefined') {
      window.location.assign(destination.path);
    }
    return;
  }

  if (typeof window !== 'undefined') {
    window.open(destination.url, '_blank', 'noopener,noreferrer');
  }
};
