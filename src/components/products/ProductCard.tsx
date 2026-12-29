import React from 'react';
import type { Product } from '../../types/product';
import { Edit3, Trash2, Tag, Coins, Send, PackageX, PackageCheck, GripVertical, Share2, Link2Off, Eye, EyeOff, Truck, Clock, Star, ShieldCheck, Megaphone, TrendingUp, TrendingDown } from 'lucide-react';
import { calculateProductProfitability, formatAmount } from '../../lib/pricing';

import { shareContent } from '../../lib/share';
import {
  formatProductShareText,
  getProductSharePriceInfo,
  shareTemplateUsesProductUrl,
} from '../../lib/shareTemplate';
import { getOrCreateShortLink } from '../../lib/shortLinks';
import { getAppBaseUrl } from '../../lib/urlHelper';
import { ProductBadgesOverlay, ProductBadgesInline } from './ProductBadges';
import { CategoryIcon } from '../ui/CategoryIcon';

interface ProductCardProps {
  product: Product;
  category?: { name: string; icon?: string | null } | null;
  onEdit: (product: Product) => void;
  onDelete: (id: string) => void;
  onSendNow?: (product: Product) => void;
  isSending?: boolean;
  onOutOfStock?: (product: Product) => void;
  onAvailable?: (product: Product) => void;
  onToggleActive?: (product: Product) => void;
  onToggleFeatured?: (product: Product) => void;
  onUnlink?: (product: Product) => void;
  onPromoteAd?: (product: Product) => void;
  isPromotedInAds?: boolean;
  dragHandleProps?: any;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
  shareTemplate?: string | null;
  catalogId?: string | null;
  catalogName?: string | null;
  catalogLogoUrl?: string | null;
  catalogSlogan?: string | null;
  catalogPrimaryColor?: string | null;
  contactNumber?: string | null;
  catalogSlug?: string | null;
  displayCurrency?: string;
  usdToCupRate?: number;
  cupToUsdRate?: number;
  ownerPlan?: string;
  appUrl?: string;
  referralCode?: string | null;
}

export const ProductCard: React.FC<ProductCardProps> = ({ 
  product, 
  category,
  onEdit, 
  onDelete, 
  onSendNow, 
  isSending,
  onOutOfStock, 
  onAvailable,
  onToggleActive,
  onToggleFeatured,
  onUnlink,
  onPromoteAd,
  isPromotedInAds = false,
  dragHandleProps,
  isSelected,
  onSelect,
  shareTemplate,
  catalogId,
  catalogName,
  catalogLogoUrl,
  catalogSlogan,
  catalogPrimaryColor,
  contactNumber,
  catalogSlug,
  displayCurrency,
  usdToCupRate,
  cupToUsdRate,
  ownerPlan,
  appUrl,
  referralCode
}) => {
  const getDisplayPriceInfo = () =>
    getProductSharePriceInfo(product, {
      ownerPlan,
      displayCurrency,
      usdToCupRate,
      cupToUsdRate,
    });

  const renderAdminProductPrice = () => {
    const price = product.price;
    const currency = product.currency;
    const mainPriceClass = "text-accent font-extrabold text-base sm:text-lg tabular-nums mr-1";
    if (price === null) {
      return <span className={mainPriceClass}>Consultar</span>;
    }

    const hasDuality = ownerPlan && ownerPlan !== 'free';
    if (!hasDuality || !displayCurrency || displayCurrency === 'original') {
      return (
        <span className={mainPriceClass}>
          {price.toLocaleString()} {currency}
        </span>
      );
    }

    const usdToCup = Number(usdToCupRate) || 1.0;
    const cupToUsd = Number(cupToUsdRate) || 1.0;

    const pUsd = product.price_usd !== null && product.price_usd !== undefined ? product.price_usd : (currency === 'USD' ? price : price * cupToUsd);
    const pCup = product.price_cup !== null && product.price_cup !== undefined ? product.price_cup : (currency === 'CUP' ? price : price * usdToCup);

    const formattedUsd = pUsd.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' USD';
    const formattedCup = pCup.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' CUP';

    switch (displayCurrency) {
      case 'usd':
        return <span className={mainPriceClass}>{formattedUsd}</span>;
      case 'cup':
        return <span className={mainPriceClass}>{formattedCup}</span>;
      case 'both': {
        const isPrincipalUsd = currency === 'USD';
        const principal = isPrincipalUsd ? formattedUsd : formattedCup;
        const exchange = isPrincipalUsd ? formattedCup : formattedUsd;
        return (
          <span className={mainPriceClass}>
            {principal}
            <span className="text-xs font-medium opacity-70 text-secondary ml-1">
              / {exchange}
            </span>
          </span>
        );
      }
      default:
        return (
          <span className={mainPriceClass}>
            {price.toLocaleString()} {currency}
          </span>
        );
    }
  };

  const profitability = calculateProductProfitability({
    price: product.price,
    basePrice: product.base_price,
    currency: product.currency,
    commissionAmount: product.commission_amount,
    commissionCurrency: product.commission_currency,
    usdToCupRate,
    cupToUsdRate,
  });

  const handleShare = async () => {
    const { priceText, currencyText } = getDisplayPriceInfo();
    const baseUrl = appUrl || getAppBaseUrl();
    const affiliateParam = referralCode ? `?ref=${referralCode}` : '';
    const longProductUrl = catalogSlug ? `${baseUrl}/${catalogSlug}/p/${product.id}${affiliateParam}` : '';
    const storeUrl = catalogSlug ? `${baseUrl}/${catalogSlug}${affiliateParam}` : '';
    const targetCatalogId = catalogId || product.catalog_id;
    const productUrl =
      catalogSlug && targetCatalogId && shareTemplateUsesProductUrl(shareTemplate)
        ? await getOrCreateShortLink({
            baseUrl,
            catalogId: targetCatalogId,
            productId: product.id,
            referralCode,
            fallbackUrl: longProductUrl,
          })
        : longProductUrl;
    const text = formatProductShareText({
      shareTemplate,
      productName: product.name,
      productDescription: product.description,
      priceText,
      currencyText,
      catalogName,
      contactNumber,
      productUrl,
      storeUrl,
    });

    const cleanStoreUrl = catalogSlug ? `${baseUrl}/${catalogSlug}` : '';
    await shareContent({
      title: product.name,
      text,
      imageUrl: product.imagen_url || undefined,
      storeBanner: {
        storeName: catalogName,
        storeLogoUrl: catalogLogoUrl,
        storeSlogan: catalogSlogan,
        storeUrl: cleanStoreUrl,
        userPhone: contactNumber || null,
        primaryColor: catalogPrimaryColor,
      },
    });
  };

  return (
    <div className={`card rounded-card group hover:border-accent/30 transition-all flex flex-col p-2 gap-1.5 relative ${product.is_out_of_stock ? 'opacity-75 grayscale-[0.5]' : ''} ${isSelected ? 'border-accent bg-accent/5 ring-1 ring-accent' : ''} ${product.is_discontinued ? 'border-red-500/40 bg-red-500/5 hover:border-red-500/60' : ''} ${!product.is_active ? 'opacity-65 border-dashed border-red-500/20 bg-red-500/5 hover:border-red-500/40' : ''}`}>
      {/* Checkbox de Selección */}
      <button
        onClick={() => onSelect?.(product.id)}
        aria-label={`Seleccionar ${product.name}`}
        className={`absolute -top-1.5 -left-1.5 z-20 w-5 h-5 rounded-full border flex items-center justify-center transition-all shadow ${
          isSelected 
            ? 'bg-accent border-accent text-accent-text scale-105' 
            : 'bg-surface border-border text-transparent opacity-0 group-hover:opacity-100 hover:border-accent'
        }`}
      >
        <div className={`w-2 h-2 rounded-full ${isSelected ? 'bg-accent-text' : 'bg-transparent'}`} />
      </button>

      {/* Línea Superior: Botones de Acción */}
      <div className="flex justify-end gap-1 pb-0.5 flex-wrap sm:flex-nowrap">
        {onSendNow && !product.is_out_of_stock && (
          <button 
            onClick={() => onSendNow(product)}
            className="p-1 px-1.5 text-secondary hover:text-accent hover:bg-accent/10 rounded-md transition-colors text-[11px] flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Enviar como producto normal"
            aria-label={`Enviar producto ${product.name}`}
            disabled={isSending}
          >
            <Send size={12} />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        )}
        {onOutOfStock && !product.is_out_of_stock && (
          <button 
            onClick={() => onOutOfStock(product)}
            className="p-1 px-1.5 text-gray-500 hover:text-orange-500 hover:bg-orange-500/10 rounded-md transition-colors text-[11px] flex items-center gap-1"
            title="Marcar como agotado"
            aria-label={`Marcar ${product.name} como agotado`}
          >
            <PackageX size={12} />
            <span className="hidden sm:inline">Agotado</span>
          </button>
        )}
        {onAvailable && product.is_out_of_stock && (
          <button 
            onClick={() => onAvailable(product)}
            className="p-1 px-1.5 text-gray-400 hover:text-[var(--accent)] hover:bg-[var(--accent)]/10 rounded-md transition-colors text-[11px] flex items-center gap-1"
            title="Marcar como disponible"
            aria-label={`Marcar ${product.name} como disponible`}
          >
            <PackageCheck size={12} />
            <span className="hidden sm:inline">Disponible</span>
          </button>
        )}
        <button 
          onClick={() => onEdit(product)}
          className="p-1 px-1.5 text-secondary hover:text-primary hover:bg-surface-hover rounded-md transition-colors text-[11px] flex items-center gap-1"
          aria-label={`Editar producto ${product.name}`}
        >
          <Edit3 size={12} />
          <span className="hidden sm:inline">Editar</span>
        </button>
        {product.parent_product_id && onUnlink && (
          <button 
            onClick={() => onUnlink(product)}
            className="p-1 px-1.5 text-gray-500 hover:text-orange-400 hover:bg-orange-400/10 rounded-md transition-colors text-[11px] flex items-center gap-1"
            title="Desvincular del catálogo origen"
            aria-label={`Desvincular producto ${product.name}`}
          >
            <Link2Off size={12} />
            <span className="hidden sm:inline">Desvincular</span>
          </button>
        )}
        {onToggleFeatured && (
          <button 
            onClick={() => onToggleFeatured(product)}
            className={`p-1 px-1.5 rounded-md transition-colors text-[11px] flex items-center gap-1 ${
              product.is_featured 
                ? 'text-amber-400 hover:text-amber-300 hover:bg-amber-400/10' 
                : 'text-gray-400 hover:text-amber-400 hover:bg-amber-400/10'
            }`}
            title={product.is_featured ? "Quitar de destacados" : "Marcar como destacado"}
            aria-label={product.is_featured ? `Quitar de destacados a ${product.name}` : `Marcar ${product.name} como destacado`}
          >
            <Star size={12} className={product.is_featured ? 'fill-amber-400 text-amber-400' : ''} />
            <span className="hidden sm:inline">{product.is_featured ? 'Destacado' : 'Destacar'}</span>
          </button>
        )}
        <button 
          onClick={handleShare}
          className="p-1 px-1.5 text-gray-500 hover:text-blue-500 hover:bg-blue-500/10 rounded-md transition-colors text-[11px] flex items-center gap-1"
          title="Compartir producto"
          aria-label={`Compartir producto ${product.name}`}
        >
          <Share2 size={12} />
        </button>
        {onPromoteAd && !product.is_out_of_stock && product.stock_status !== 'out_of_stock' && (
          <button
            type="button"
            onClick={() => onPromoteAd(product)}
            className={`p-1 px-1.5 rounded-md transition-colors text-[11px] flex items-center gap-1 ${
              isPromotedInAds
                ? 'text-amber-500 bg-amber-500/10 hover:bg-amber-500/20'
                : 'text-gray-500 hover:text-accent hover:bg-accent/10'
            }`}
            title={isPromotedInAds ? 'Ya en anuncios · Agregar otro' : 'Agregar a anuncios'}
            aria-label={`Agregar ${product.name} a anuncios`}
          >
            <Megaphone size={12} />
            <span className="hidden sm:inline">Anunciar</span>
          </button>
        )}
        {onToggleActive && (
          <button 
            onClick={() => onToggleActive(product)}
            className={`p-1 px-1.5 rounded-md transition-colors text-[11px] flex items-center gap-1 ${
              product.is_active 
                ? 'text-gray-500 hover:text-red-500 hover:bg-red-500/10' 
                : 'text-gray-400 hover:text-emerald-500 hover:bg-emerald-500/10'
            }`}
            title={product.is_active ? "Desactivar producto" : "Activar producto"}
            aria-label={product.is_active ? `Desactivar producto ${product.name}` : `Activar producto ${product.name}`}
          >
            {product.is_active ? <EyeOff size={12} /> : <Eye size={12} />}
          </button>
        )}
        <button 
          onClick={() => onDelete(product.id)}
          className="p-1 px-1.5 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded-md transition-colors text-[11px] flex items-center gap-1"
          aria-label={`Eliminar producto ${product.name}`}
        >
          <Trash2 size={12} />
        </button>
      </div>

      {/* Línea Inferior: Imagen, Título, Descripción y Grip */}
      <div className="flex gap-2.5 items-center">
        <div className="w-12 h-12 flex-shrink-0 relative">
          <div className="w-full h-full rounded-card bg-surface-hover overflow-hidden relative">
            {product.imagen_url ? (
              <img 
                src={product.imagen_url} 
                alt={product.name} 
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-secondary">
                <Tag size={18} />
              </div>
            )}
            {product.is_out_of_stock && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                <span className="text-[7px] font-bold text-white uppercase tracking-widest border border-white/20 px-1 py-0.5 rounded-full bg-black/40">Agotado</span>
              </div>
            )}
          </div>
          <ProductBadgesOverlay
            badges={product.badges}
            badgeContext={product}
            size="xs"
            compact
          />
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="text-primary font-bold truncate group-hover:text-accent transition-colors uppercase text-[11px] tracking-wider">
            {product.name}
          </h3>
          <p className="text-secondary text-[11px] line-clamp-1 mt-0.5 leading-snug">
            {product.description || 'Sin descripción'}
          </p>
          <div className="mt-1 flex items-center gap-1 flex-wrap">
            {renderAdminProductPrice()}
            {category && (
              <span
                className="inline-flex items-center gap-1 text-[9px] bg-surface-hover text-secondary border border-border px-1.5 py-0.5 rounded-md font-semibold max-w-[140px]"
                title={`Categoría: ${category.name}`}
              >
                <CategoryIcon name={category.icon} size={9} className="text-accent flex-shrink-0" />
                <span className="truncate">{category.name}</span>
              </span>
            )}
            {product.base_price !== undefined && product.base_price !== null && (
              <span
                className="text-secondary text-[9px] font-semibold tabular-nums bg-surface-hover px-1 py-0.5 rounded-md border border-border/40 select-none"
                title="Precio base (privado, no visible para clientes)"
              >
                {product.parent_product_id ? 'Orig' : 'Base'}: {formatAmount(product.base_price)} {product.currency}
              </span>
            )}
            {profitability && (
              <span
                className={`text-[9px] font-bold tabular-nums px-1 py-0.5 rounded-md border flex items-center gap-0.5 select-none ${
                  profitability.status === 'profit'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : profitability.status === 'breakeven'
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      : 'bg-red-500/10 text-red-400 border-red-500/20'
                }`}
                title={[
                  profitability.profit < 0
                    ? `Pérdida por venta: ${formatAmount(profitability.profit)} ${product.currency}`
                    : `Ganancia por venta: +${formatAmount(profitability.profit)} ${product.currency}`,
                  profitability.profit > 0
                    ? `Margen para bajar: hasta -${formatAmount(profitability.maxDiscountAmount)} ${product.currency} (-${profitability.maxDiscountPercent}%)`
                    : profitability.profit === 0
                      ? 'En punto de equilibrio (0% margen)'
                      : 'Vendiendo por debajo del costo',
                  `Precio mínimo sin pérdida: ${formatAmount(profitability.minBreakEvenPrice)} ${product.currency}`,
                  profitability.commissionInProductCurrency
                    ? `Ganancia neta con comisión: ${profitability.netProfitAfterCommission && profitability.netProfitAfterCommission > 0 ? '+' : ''}${formatAmount(profitability.netProfitAfterCommission ?? 0)} ${product.currency}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                {profitability.status === 'loss' ? (
                  <TrendingDown size={9} />
                ) : (
                  <TrendingUp size={9} />
                )}
                {profitability.status === 'profit'
                  ? `+${formatAmount(profitability.profit)} ${product.currency} · -${profitability.maxDiscountPercent}%`
                  : profitability.status === 'breakeven'
                    ? `0 ${product.currency} · 0% margen`
                    : `${formatAmount(profitability.profit)} ${product.currency} (Pérdida)`}
              </span>
            )}
            {product.parent_product_id && (
              <span className="text-[8px] bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider">
                Importado
              </span>
            )}
            {product.commission_amount && Number(product.commission_amount) > 0 ? (
              <span className="text-[9px] bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1 py-0.5 rounded-md font-bold flex items-center gap-0.5 select-none" title="Comisión por venta para el promotor">
                <Coins size={9} />
                +{product.commission_amount} {product.commission_currency || 'CUP'}
              </span>
            ) : null}
            <span className="text-[9px] bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1 py-0.5 rounded-md font-bold flex items-center gap-0.5 select-none" title="Costo de entrega a domicilio">
              <Truck size={9} />
              {product.delivery_cost !== null && product.delivery_cost !== undefined
                ? Number(product.delivery_cost) === 0
                  ? 'Envío gratis'
                  : `${product.delivery_cost} ${product.delivery_currency || 'CUP'}`
                : 'A coordinar'}
            </span>
            {product.delivery_time_value !== null && product.delivery_time_value !== undefined ? (
              <span className="text-[9px] bg-sky-500/10 text-sky-300 border border-sky-500/20 px-1 py-0.5 rounded-md font-bold flex items-center gap-0.5 select-none" title="Tiempo de entrega estimado">
                <Clock size={9} />
                {product.delivery_time_value} {product.delivery_time_unit === 'days' ? 'd' : 'h'}
              </span>
            ) : null}
            {product.warranty && product.warranty.trim() ? (
              <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1 py-0.5 rounded-md font-bold flex items-center gap-0.5 select-none" title={`Garantía: ${product.warranty}`}>
                <ShieldCheck size={9} />
                <span className="truncate max-w-[90px]">{product.warranty}</span>
              </span>
            ) : null}
            <ProductBadgesInline
              badges={product.badges}
              badgeContext={product}
            />
            {product.is_discontinued && (
              <span className="text-[8px] bg-red-500/10 text-red-400 px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider animate-pulse">
                Descontinuado
              </span>
            )}
            {product.is_out_of_stock && (
              <span className="text-[8px] bg-orange-500/10 text-orange-500 px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider">
                Agotado
              </span>
            )}
            {!product.is_active && (
              <span className="text-[8px] bg-red-500/10 text-red-500 px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider">
                Inactivo
              </span>
            )}
          </div>
        </div>

        {dragHandleProps && (
          <div 
            {...dragHandleProps}
            className="text-secondary hover:text-primary cursor-grab active:cursor-grabbing p-1"
          >
            <GripVertical size={16} />
          </div>
        )}
      </div>
    </div>
  );
};
