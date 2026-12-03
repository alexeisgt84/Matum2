import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Edit2,
  Eye,
  Megaphone,
  MousePointerClick,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAuthStore } from '../../store/authStore';
import { useAdminAdStore } from '../../store/adminAdStore';
import { computeAdCtr, resolveAdStatus } from '../../lib/ads';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Switch } from '../../components/ui/Switch';
import { AdForm } from '../../components/admin/AdForm';
import type { Ad, AdFormat, AdStatus } from '../../types/ad';

const STATUS_LABELS: Record<AdStatus, { label: string; className: string }> = {
  active: {
    label: 'Activo',
    className: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25',
  },
  paused: {
    label: 'Pausado',
    className: 'bg-zinc-500/10 text-secondary border-border',
  },
  scheduled: {
    label: 'Programado',
    className: 'bg-blue-500/10 text-blue-500 border-blue-500/25',
  },
  expired: {
    label: 'Expirado',
    className: 'bg-amber-500/10 text-amber-500 border-amber-500/25',
  },
};

const FORMAT_LABELS: Record<AdFormat, string> = {
  banner: 'Banner',
  vertical: 'Vertical',
  in_feed: 'In-Feed',
  modal: 'Modal',
};

export const AdminAdsPage = () => {
  const { user } = useAuthStore();
  const {
    ads,
    loading,
    error,
    fetchAdminAds,
    toggleAdActive,
    deleteAd,
    resetMetrics,
  } = useAdminAdStore();

  const [showForm, setShowForm] = useState(false);
  const [selectedAd, setSelectedAd] = useState<Ad | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<'all' | AdStatus>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | AdFormat>('all');

  useEffect(() => {
    if (user?.role === 'admin') {
      void fetchAdminAds();
    }
  }, [user?.role, fetchAdminAds]);

  const kpis = useMemo(() => {
    let activeCount = 0;
    let totalImpressions = 0;
    let totalClicks = 0;

    for (const item of ads) {
      if (resolveAdStatus(item) === 'active') activeCount += 1;
      totalImpressions += Number(item.impressions_count) || 0;
      totalClicks += Number(item.clicks_count) || 0;
    }

    return {
      activeCount,
      totalImpressions,
      totalClicks,
      ctr: computeAdCtr(totalImpressions, totalClicks),
    };
  }, [ads]);

  const filteredAds = useMemo(() => {
    return ads.filter((item) => {
      const status = resolveAdStatus(item);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      return true;
    });
  }, [ads, statusFilter, formatFilter]);

  if (!user || user.role !== 'admin') {
    return null;
  }

  if (showForm) {
    return (
      <div className="p-4 max-w-2xl mx-auto pb-24 space-y-5">
        <PageHeader
          title={selectedAd ? 'Editar Anuncio' : 'Nuevo Anuncio'}
          subtitle="Gestión de Anuncios"
          onBack={() => {
            setShowForm(false);
            setSelectedAd(undefined);
          }}
        />
        <AdForm
          ad={selectedAd}
          onSuccess={() => {
            setShowForm(false);
            setSelectedAd(undefined);
          }}
          onCancel={() => {
            setShowForm(false);
            setSelectedAd(undefined);
          }}
        />
      </div>
    );
  }

  return (
    <div className="p-4 max-w-2xl mx-auto pb-24 space-y-5 animate-in fade-in duration-500">
      <PageHeader
        title="Anuncios"
        subtitle="Campañas Patrocinadas"
        rightAction={
          <Button
            size="sm"
            icon={Plus}
            onClick={() => {
              setSelectedAd(undefined);
              setShowForm(true);
            }}
          >
            Nuevo
          </Button>
        }
      />

      {/* KPIs globales */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="card p-3 space-y-1">
          <span className="text-[10px] font-bold uppercase text-secondary flex items-center gap-1">
            <Megaphone size={11} className="text-emerald-500" /> Activos
          </span>
          <p className="text-lg font-black text-primary tabular-nums">{kpis.activeCount}</p>
        </div>

        <div className="card p-3 space-y-1">
          <span className="text-[10px] font-bold uppercase text-secondary flex items-center gap-1">
            <Eye size={11} className="text-blue-500" /> Impresiones
          </span>
          <p className="text-lg font-black text-primary tabular-nums">
            {kpis.totalImpressions.toLocaleString()}
          </p>
        </div>

        <div className="card p-3 space-y-1">
          <span className="text-[10px] font-bold uppercase text-secondary flex items-center gap-1">
            <MousePointerClick size={11} className="text-purple-500" /> Clics
          </span>
          <p className="text-lg font-black text-primary tabular-nums">
            {kpis.totalClicks.toLocaleString()}
          </p>
        </div>

        <div className="card p-3 space-y-1">
          <span className="text-[10px] font-bold uppercase text-secondary flex items-center gap-1">
            <BarChart3 size={11} className="text-accent" /> CTR Global
          </span>
          <p className="text-lg font-black text-primary tabular-nums">{kpis.ctr}%</p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-xs font-semibold text-red-500">
          {error}
        </div>
      )}

      {/* Filtros */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['all', 'Todos'],
              ['active', 'Activos'],
              ['scheduled', 'Programados'],
              ['paused', 'Pausados'],
              ['expired', 'Expirados'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border flex-shrink-0 transition-colors ${
                statusFilter === val
                  ? 'bg-accent text-accent-text border-transparent'
                  : 'bg-surface border-border text-secondary hover:text-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['all', 'Todos los formatos'],
              ['banner', 'Banner'],
              ['vertical', 'Vertical'],
              ['in_feed', 'In-Feed'],
              ['modal', 'Modal'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFormatFilter(val)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex-shrink-0 transition-colors ${
                formatFilter === val
                  ? 'bg-surface-hover text-primary border-accent/50'
                  : 'bg-surface border-border text-secondary hover:text-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Listado */}
      {loading && ads.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card p-4 space-y-3">
              <div className="flex items-center gap-3">
                <Skeleton className="w-14 h-14 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-8 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredAds.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title={ads.length === 0 ? 'Sin anuncios creados' : 'Sin coincidencias'}
          description={
            ads.length === 0
              ? 'Crea anuncios para promocionar productos o contactos de WhatsApp en todas las tiendas y fichas.'
              : 'No hay anuncios que coincidan con los filtros seleccionados.'
          }
          actionLabel={ads.length === 0 ? 'Crear primer anuncio' : undefined}
          onAction={
            ads.length === 0
              ? () => {
                  setSelectedAd(undefined);
                  setShowForm(true);
                }
              : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredAds.map((item) => {
            const status = resolveAdStatus(item);
            const statusMeta = STATUS_LABELS[status];
            const ctr = computeAdCtr(item.impressions_count, item.clicks_count);

            return (
              <article key={item.id} className="card p-4 space-y-3">
                <div className="flex items-start gap-3">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.title}
                      className="w-14 h-14 rounded-xl object-cover border border-border flex-shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-accent/10 text-accent border border-accent/20 flex items-center justify-center flex-shrink-0">
                      <Megaphone size={20} />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-hover border border-border text-secondary">
                        {FORMAT_LABELS[item.format]}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-hover border border-border text-secondary">
                        {item.destination_type === 'whatsapp' ? 'WhatsApp' : 'Producto'}
                      </span>
                      <span className="text-[10px] font-semibold text-secondary tabular-nums">
                        Prioridad {item.priority}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-primary leading-snug truncate">
                      {item.title}
                    </h3>

                    {item.subtitle && (
                      <p className="text-xs text-secondary line-clamp-1">{item.subtitle}</p>
                    )}

                    <p className="text-[10px] text-secondary">
                      Vistas:{' '}
                      {[
                        item.show_in_store && 'Tiendas',
                        item.show_in_product && 'Productos',
                        item.show_in_directory && 'Directorio',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Ninguna'}
                    </p>

                    {(item.starts_at || item.ends_at) && (
                      <p className="text-[10px] text-secondary">
                        {item.starts_at
                          ? `Desde ${format(new Date(item.starts_at), 'dd MMM HH:mm', { locale: es })}`
                          : 'Desde ahora'}
                        {' · '}
                        {item.ends_at
                          ? `Hasta ${format(new Date(item.ends_at), 'dd MMM HH:mm', { locale: es })}`
                          : 'Sin fin'}
                      </p>
                    )}
                  </div>

                  <Switch
                    checked={item.is_active}
                    onChange={(checked) => void toggleAdActive(item.id, checked)}
                  />
                </div>

                {/* Métricas y acciones */}
                <div className="pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-secondary">
                      <strong className="text-primary tabular-nums">
                        {item.impressions_count.toLocaleString()}
                      </strong>{' '}
                      vistas
                    </span>
                    <span className="text-secondary">
                      <strong className="text-primary tabular-nums">
                        {item.clicks_count.toLocaleString()}
                      </strong>{' '}
                      clics
                    </span>
                    <span className="font-bold text-accent tabular-nums">{ctr}% CTR</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('¿Reiniciar impresiones y clics de este anuncio?')) {
                          void resetMetrics(item.id);
                        }
                      }}
                      title="Reiniciar métricas"
                      className="p-2 rounded-lg bg-surface-hover hover:bg-border text-secondary hover:text-primary transition-colors"
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAd(item);
                        setShowForm(true);
                      }}
                      title="Editar anuncio"
                      className="p-2 rounded-lg bg-surface-hover hover:bg-border text-secondary hover:text-primary transition-colors"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`¿Eliminar el anuncio "${item.title}"?`)) {
                          void deleteAd(item.id);
                        }
                      }}
                      title="Eliminar anuncio"
                      className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
