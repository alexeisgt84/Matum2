export type AdFormat = 'banner' | 'vertical' | 'in_feed' | 'modal';

export type AdDestinationType = 'whatsapp' | 'product';

export type AdPlacement = 'store' | 'product' | 'directory';

export type AdStatus = 'active' | 'paused' | 'scheduled' | 'expired';

export interface Ad {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string;
  badge_text: string;
  format: AdFormat;
  destination_type: AdDestinationType;
  whatsapp_phone: string | null;
  whatsapp_message: string | null;
  product_url: string | null;
  target_catalog_id: string | null;
  target_product_id: string | null;
  show_in_store: boolean;
  show_in_product: boolean;
  show_in_directory: boolean;
  priority: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  impressions_count: number;
  clicks_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  product_price?: number | null;
  product_currency?: string | null;
  product_is_out_of_stock?: boolean;
}

export interface AdFormInput {
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string;
  badge_text: string;
  format: AdFormat;
  destination_type: AdDestinationType;
  whatsapp_phone: string | null;
  whatsapp_message: string | null;
  product_url: string | null;
  target_catalog_id: string | null;
  target_product_id: string | null;
  show_in_store: boolean;
  show_in_product: boolean;
  show_in_directory: boolean;
  priority: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export interface PromoteProductCandidate {
  id: string;
  name: string;
  description?: string | null;
  price?: number | null;
  currency?: string | null;
  imagen_url?: string | null;
  catalog_id: string;
  catalog_name: string;
  catalog_slug: string;
  is_public?: boolean;
}
