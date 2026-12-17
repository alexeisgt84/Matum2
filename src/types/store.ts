// Tipos compartidos por las vistas públicas de la tienda (catálogo y ficha de producto)

export type DisplayCurrency = 'original' | 'usd' | 'cup' | 'both';

export interface PublicCatalog {
  id: string;
  slug?: string | null;
  name: string;
  slogan: string | null;
  description: string | null;
  user_id: string;
  logo_url: string | null;
  cover_url: string | null;
  primary_color: string | null;
  background_color: string | null;
  surface_color: string | null;
  text_color?: string | null;
  title_color?: string | null;
  badge_style?: string | null;
  follow_code?: string | null;
  footer_address?: string | null;
  footer_phone?: string | null;
  footer_email?: string | null;
  footer_schedule?: string | null;
  footer_instagram?: string | null;
  footer_facebook?: string | null;
  min_order_amount?: number | null;
  min_order_currency?: string | null;
  enable_crypto_payments?: boolean;
  bep20_wallet_address?: string | null;
  usd_to_cup_rate?: number;
  cup_to_usd_rate?: number;
  display_currency?: DisplayCurrency;
  share_template?: string | null;
  enable_affiliates?: boolean;
  catalog_type?: 'store' | 'marketplace' | string;
  is_blocked?: boolean;
  blocked_reason?: string | null;
  is_active?: boolean;
  is_public?: boolean;
  inactive_reason?: string | null;
  reopen_at?: string | null;
}

export interface PublicProduct {
  id: string;
  catalog_id?: string;
  name: string;
  description: string | null;
  price: number | null;
  currency: string;
  imagen_url: string | null;
  is_out_of_stock: boolean;
  is_featured?: boolean;
  badges?: string[] | null;
  new_badge_assigned_at?: string | null;
  price_drop_percent?: number | null;
  price_drop_expires_at?: string | null;
  created_at?: string | null;
  is_active?: boolean;
  stock_status: string;
  price_cup?: number | null;
  price_usd?: number | null;
  category_id?: number | null;
  commission_amount?: number | null;
  commission_currency?: 'CUP' | 'USD';
  delivery_cost?: number | null;
  delivery_currency?: 'CUP' | 'USD' | null;
  delivery_time_value?: number | null;
  delivery_time_unit?: 'hours' | 'days' | null;
  warranty?: string | null;
  position?: number | null;
  contact_phone?: string | null;
  sender_name?: string | null;
  details_and_dimensions?: string | null;
  care_and_maintenance?: string | null;
}

export interface StoreCategory {
  id: number;
  name: string;
  icon: string | null;
  display_order: number;
}

export interface CartItem {
  product: PublicProduct;
  quantity: number;
}

export type StoreSortBy = 'category' | 'default' | 'price-asc' | 'price-desc';
