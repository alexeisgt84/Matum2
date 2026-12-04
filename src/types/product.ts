export interface Product {
  id: string;
  catalog_id: string;
  name: string;
  description: string | null;
  price: number | null;
  currency: string;
  imagen_url: string | null;
  position: number;
  is_active: boolean;
  is_featured?: boolean;
  badges?: string[] | null;
  new_badge_assigned_at?: string | null;
  price_drop_percent?: number | null;
  price_drop_expires_at?: string | null;
  is_out_of_stock: boolean;
  stock_status: 'available' | 'out_of_stock';
  created_at: string;
  nemu_product_id: string | null;
  parent_product_id?: string | null;
  base_price?: number | null;
  is_discontinued?: boolean;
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
  contact_phone?: string | null;
  sender_name?: string | null;
  details_and_dimensions?: string | null;
  care_and_maintenance?: string | null;
}

export interface ProductForm {
  name: string;
  description: string;
  price: number | string;
  currency: string;
  imagen_url?: string | null;
  category_id?: number | null;
  is_active?: boolean;
  is_featured?: boolean;
  badges?: string[];
  clear_price_drop?: boolean;
  commission_amount?: number | string;
  commission_currency?: 'CUP' | 'USD';
  delivery_cost?: number | string;
  delivery_currency?: 'CUP' | 'USD';
  delivery_time_value?: number | string;
  delivery_time_unit?: 'hours' | 'days';
  warranty?: string;
  details_and_dimensions?: string;
  care_and_maintenance?: string;
}
