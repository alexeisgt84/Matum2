import { CatalogCommissionsModal } from '../../components/catalogs/CatalogCommissionsModal';
import { useCommissions } from '../../hooks/useCommissions';
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Switch } from '../../components/ui/Switch';
import { RichTextarea } from '../../components/ui/RichTextarea';
import { PageHeader } from '../../components/ui/PageHeader';
import { EvolutionConfig } from '../../components/profile/EvolutionConfig';
import { GroupCard } from '../../components/groups/GroupCard';
import { LinkGroupsModal } from '../../components/groups/LinkGroupsModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Skeleton } from '../../components/ui/Skeleton';
import { ExchangeRatesModal } from '../../components/catalogs/ExchangeRatesModal';
import { NemuImportModal } from '../../components/catalogs/NemuImportModal';
import { ScheduleSequenceModal } from '../../components/catalogs/ScheduleSequenceModal';
import { MessageFormModal } from '../../components/messages/MessageFormModal';
import { useCatalogs } from '../../hooks/useCatalogs';
import { useSystemSettings } from '../../hooks/useSystemSettings';
import { CatalogInactivityFields } from '../../components/catalogs/CatalogInactivityFields';
import { Select } from '../../components/ui/Select';
import { ImageUpload } from '../../components/ui/ImageUpload';
import { useProfile } from '../../hooks/useProfile';
import { useWhatsAppGroups } from '../../hooks/useWhatsAppGroups';
import { useMessages } from '../../hooks/useMessages';
import { useSendingEngine } from '../../hooks/useSendingEngine';
import { useEvolution } from '../../hooks/useEvolution';
import { usePlanLimits } from '../../hooks/usePlanLimits';
import { useHistory } from '../../hooks/useHistory';
import { EmptyState } from '../../components/ui/EmptyState';
import { useCollaboration } from '../../hooks/useCollaboration';
import { ThemePresetGrid, ThemePreviewCard } from '../../components/store/ThemePreviewCard';
import { BadgeStyleSelector } from '../../components/store/BadgeStyleSelector';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { toast } from 'react-hot-toast';
import type { RichTextareaHandle } from '../../types/ui';
import type { SequenceSchedule } from '../../types/catalog';
import type { WhatsAppMessage } from '../../types/message';
import { DEFAULT_MULTI_SHARE_TEMPLATE } from '../../lib/shareTemplate';
import { isValidBep20Address } from '../../lib/cryptoValidation';
import { 
  ShoppingBag, 
  Smartphone, 
  Users, 
  Zap, 
  Layout, 
  Save, 
  Camera, 
  Globe, 
  Lock,
  AlertCircle, 
  Clock, 
  Trash2, 
  RotateCcw, 
  CheckCircle2, 
  Info,
  Server,
  ZapOff,
  Palette,
  MapPin,
  Phone,
  Mail,
  Coins,
  DollarSign,
  ChevronRight,
  UserMinus,
  UserCheck,
  UserX,
  UserPlus,
  Shield,
  Wallet,
  Plus,
  Send,
  Edit2
} from 'lucide-react';

const InstagramIcon = ({ size = 20, className, ...props }: { size?: number; className?: string; [key: string]: any }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...props}
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

const FacebookIcon = ({ size = 20, className, ...props }: { size?: number; className?: string; [key: string]: any }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...props}
  >
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

// Función para determinar si un color hexadecimal es claro u oscuro (YIQ)
const getContrastColor = (hexColor: string) => {
  if (!hexColor || !/^#[0-9A-F]{6}$/i.test(hexColor)) return '#ffffff';
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 128 ? '#121212' : '#ffffff';
};

// Función para obtener texto secundario en base al primario
const getSecondaryTextColor = (hexColor: string) => {
  const contrast = getContrastColor(hexColor);
  return contrast === '#ffffff' ? '#a0a0a0' : '#4b5563';
};

type SettingsTab = 'menu' | 'store' | 'whatsapp' | 'groups' | 'automation' | 'templates' | 'history' | 'members' | 'affiliates';

interface TemplateSectionProps {
  id: string;
  label: string;
  classes: { text: string; border: string; hoverText: string; hoverBorder: string; hoverBg: string };
  value: string;
  onChange: (val: string) => void;
  info: string;
  helperText: string;
  tagPrefix: string;
  sectionRef: React.RefObject<RichTextareaHandle | null>;
  tags?: string[];
}

const TemplateSection = ({ 
  id, 
  label, 
  classes, 
  value, 
  onChange, 
  info, 
  helperText,
  tagPrefix,
  sectionRef,
  tags
}: TemplateSectionProps) => (
  <div id={`template-${id}`} className={`card !p-4 sm:!p-6 space-y-4 w-full sm:min-w-[400px] snap-center shrink-0 border-border/40 ${classes.border}`}>
    <div className="flex items-center justify-between border-b border-border pb-3">
      <label className={`text-sm font-bold uppercase tracking-widest ${classes.text}`}>{label}</label>
      <div className="group relative">
        <Info size={16} className="text-secondary cursor-help" />
        <div className="absolute bottom-full right-0 mb-2 w-64 p-3 bg-surface border border-border rounded-xl text-[11px] text-secondary hidden group-hover:block z-50 shadow-2xl">
          {info}
        </div>
      </div>
    </div>
    
    <RichTextarea
      ref={sectionRef}
      placeholder="Escribe el mensaje..."
      value={value}
      onChange={onChange}
      helperText={helperText}
    />

    <div className="flex flex-wrap gap-2 mt-2">
      {(tags || [
        '{product_name}',
        '{product_description}',
        '{product_price}',
        '{product_currency}',
        '{product_url}',
        '{catalog_name}',
        '{contact_number}',
        '{store_url}'
      ]).map(tag => (
        <button
          key={tag + tagPrefix}
          type="button"
          onClick={() => sectionRef.current?.insertAtCursor(tag)}
          className={`px-2 py-1 bg-surface-hover ${classes.hoverBg} border border-border ${classes.hoverBorder} rounded text-[10px] font-mono text-secondary ${classes.hoverText} transition-all`}
        >
          {tag}
        </button>
      ))}
    </div>
  </div>
);

const HistoryTabContent = ({ catalogId }: { catalogId: string }) => {
  const { logs, loading, getLogs, clearLogs } = useHistory(catalogId);

  useEffect(() => {
    getLogs();
  }, [getLogs]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div>
          <h3 className="text-sm font-bold text-primary uppercase tracking-wider">Actividad de Envíos</h3>
          <p className="text-secondary text-[10px] mt-0.5 font-bold uppercase opacity-60">Mensajes enviados desde este catálogo</p>
        </div>
        {logs.length > 0 && (
          <Button
            variant="danger"
            size="sm"
            icon={Trash2}
            onClick={clearLogs}
            loading={loading}
            className="px-2 py-1.5"
          >
            Limpiar
          </Button>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="card p-5 flex items-start gap-4 animate-pulse border-border">
              <Skeleton className="h-12 w-12 rounded-2xl flex-shrink-0" />
              <div className="flex-1 space-y-3">
                <div className="flex justify-between items-start">
                  <Skeleton className="h-5 w-1/3" />
                  <Skeleton className="h-4 w-12 rounded-lg" />
                </div>
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="Sin actividad reciente"
          description="Aquí aparecerán los detalles de los envíos de este catálogo realizados a tus grupos."
        />
      ) : (
        <div className="space-y-4 max-h-[600px] overflow-y-auto pr-1">
          {logs.map((log) => (
            <div key={log.id} className="card group hover:border-accent/20 transition-all flex items-start gap-4 p-5 bg-surface">
              <div className={`p-3 rounded-2xl flex-shrink-0 ${
                log.status === 'success' ? 'bg-accent/10 text-accent' : 'bg-danger/10 text-danger'
              }`}>
                {log.status === 'success' ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start">
                  <h3 className="text-primary font-bold text-sm truncate uppercase tracking-tight group-hover:text-accent transition-colors">
                    {log.catalog_name}
                  </h3>
                  <span className="text-[10px] text-secondary font-bold whitespace-nowrap ml-2 bg-surface-hover px-2 py-0.5 rounded-lg border border-border">
                    {format(new Date(log.created_at), "HH:mm")}
                  </span>
                </div>
                
                <p className="text-secondary text-[11px] mt-2 leading-relaxed">
                  Enviado al grupo: <span className="text-primary font-medium">{log.group_name}</span>
                </p>

                <div className="flex items-center gap-2 mt-4 text-[10px] font-bold text-secondary uppercase tracking-widest">
                  <div className="w-1.5 h-1.5 rounded-full bg-secondary/20" />
                  <span>{format(new Date(log.created_at), "d 'de' MMMM, yyyy", { locale: es })}</span>
                </div>

                {log.status === 'failed' && log.error_message && (
                  <div className="mt-4 p-3 bg-danger/5 border border-danger/10 rounded-xl">
                    <p className="text-[10px] text-danger font-medium italic">
                      Error: {log.error_message}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const CatalogSettingsPage = () => {
  const { catalogId } = useParams();
  const navigate = useNavigate();
  
  const { profile } = useProfile();
  const { getAppUrl } = useSystemSettings();
  const isAdmin = profile?.role === 'admin';
  const hasDualityAccess = (profile?.plan && profile.plan !== 'free') || isAdmin;
  const [catalogOwnerPlan, setCatalogOwnerPlan] = useState<string | null>(null);
  const catalogPlan = catalogOwnerPlan || profile?.plan || 'free';
  const isPremium = catalogPlan === 'premium' || isAdmin;
  
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as SettingsTab) || 'menu';
  const [activeTab, setActiveTabState] = useState<SettingsTab>(initialTab);

  const setActiveTab = (tab: SettingsTab) => {
    setActiveTabState(tab);
    setSearchParams(prev => {
      prev.set('tab', tab);
      return prev;
    }, { replace: true });
  };
  const [catalog, setCatalog] = useState<any>(null);
  const [catLoading, setCatLoading] = useState(true);

  // Hook para actualizar catálogos
  const { loading: updateLoading, updateCatalog, deleteCatalog } = useCatalogs();
  const [isDeleteCatalogConfirmOpen, setIsDeleteCatalogConfirmOpen] = useState(false);

  // Hook de colaboración
  const { 
    members, 
    getCatalogMembers, 
    inviteMember, 
    removeMember,
    inviteFollower 
  } = useCollaboration();

  // Estados del Formulario de la Tienda
  const [storeForm, setStoreForm] = useState({
    nombre: '',
    descripcion: '',
    is_active: true,
    is_public: false,
    inactive_reason: '',
    reopen_at: '',
    slug: '',
    catalog_type: 'store' as 'store' | 'marketplace',
    is_sequence_scheduled: false,
    is_individual_scheduled: false,
    sequence_start_time: '09:00',
    primary_color: '#6c38ff',
    background_color: '#090812',
    surface_color: '#131122',
    text_color: '#f8f7ff',
    title_color: '#f8f7ff',
    badge_style: 'default',
    footer_address: '',
    footer_phone: '',
    footer_email: '',
    footer_schedule: '',
    footer_instagram: '',
    footer_facebook: '',
    usd_to_cup_rate: 1.0,
    cup_to_usd_rate: 1.0,
    display_currency: 'original' as 'original' | 'usd' | 'cup' | 'both',
    min_order_amount: 0,
    min_order_currency: 'CUP',
    enable_crypto_payments: false,
    bep20_wallet_address: ''
  });
  
  const [slugError, setSlugError] = useState('');
  const [isCheckingSlug, setIsCheckingSlug] = useState(false);
  const [logoFile, setLogoFile] = useState<File | undefined>();
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | undefined>();
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const [isExchangeRatesOpen, setIsExchangeRatesOpen] = useState(false);
  const [isNemuImportOpen, setIsNemuImportOpen] = useState(false);

  const reservedRoutes = ['s', 'login', 'register', 'forgot-password', 'catalogs', 'history', 'profile', 'admin'];

  // Estados de Afiliados y Comisiones
  const [affiliatesForm, setAffiliatesForm] = useState({
    enable_affiliates: false,
    min_payout_amount_cup: 0,
    min_payout_amount_usd: 0,
  });
  const [isCommissionsModalOpen, setIsCommissionsModalOpen] = useState(false);
  const [savingAffiliates, setSavingAffiliates] = useState(false);

  const { 
    catalogAffiliates, 
    loading: affiliatesLoading, 
    getCatalogAffiliates, 
    updateAffiliateStatus, 
    addAffiliateByPhone, 
    removeAffiliate 
  } = useCommissions();
  const [affiliatePhoneInput, setAffiliatePhoneInput] = useState('');
  const [affiliateTabFilter, setAffiliateTabFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [addingAffiliateLoading, setAddingAffiliateLoading] = useState(false);

  useEffect(() => {
    if (activeTab === 'affiliates' && catalogId) {
      getCatalogAffiliates(catalogId);
    }
  }, [activeTab, catalogId, getCatalogAffiliates]);

  // Estados del Formulario de Plantillas
  const [templatesForm, setTemplatesForm] = useState({
    plantilla: '',
    share_template: '',
    multi_share_template: '',
    out_of_stock_template: '',
    new_product_template: '',
    available_template: '',
  });

  const plantillaRef = useRef<RichTextareaHandle>(null);
  const shareRef = useRef<RichTextareaHandle>(null);
  const multiShareRef = useRef<RichTextareaHandle>(null);
  const newRef = useRef<RichTextareaHandle>(null);
  const outOfStockRef = useRef<RichTextareaHandle>(null);
  const availableRef = useRef<RichTextareaHandle>(null);

  // WhatsApp e Instancia
  const { instance, loading: instanceLoading, checkStatus } = useEvolution(catalogId);
  const hasInstance = !!instance;
  const isConnected = instance?.status === 'connected';

  // Redirigir si la pestaña activa requiere conexión o plan Premium
  useEffect(() => {
    if (!catLoading) {
      if (!isPremium && (activeTab === 'whatsapp' || activeTab === 'groups' || activeTab === 'automation' || activeTab === 'history')) {
        setActiveTab('menu');
        return;
      }
      if ((activeTab === 'groups' || activeTab === 'automation') && !hasInstance) {
        setActiveTab('whatsapp');
      }
    }
  }, [activeTab, hasInstance, isPremium, catLoading]);

  // Hooks de Grupos
  const { 
    linkedGroups, 
    availableGroups,
    loading: groupsLoading, 
    fetchError: groupsError,
    getLinkedGroups, 
    fetchAvailableGroups,
    linkGroup,
    unlinkGroup, 
    toggleGroupStatus, 
    applyGroupPreset 
  } = useWhatsAppGroups(catalogId);

  const [isLinkGroupOpen, setIsLinkGroupOpen] = useState(false);
  const [groupUnlinkId, setGroupUnlinkId] = useState<string | null>(null);

  // Presets de Grupos
  const [presets, setPresets] = useState<Record<number, string[]>>({ 1: [], 2: [], 3: [] });
  const presetTimeoutRef = useRef<Record<number, any>>({});
  const isLongPressRef = useRef<Record<number, boolean>>({});

  // Hooks de Mensajes (para restaurar, horarios aleatorios y publicaciones periódicas)
  const { messages, loading: messagesLoading, getMessages, saveMessage, deleteMessage } = useMessages(catalogId);
  const { sendSingleMessage, sendingIds } = useSendingEngine(catalogId);

  // Estados para modales de horarios y publicaciones periódicas
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<WhatsAppMessage | null>(null);
  const [messageToDeleteId, setMessageToDeleteId] = useState<string | null>(null);

  // Estados y estadísticas de Cola de Envío
  const [queueItems, setQueueItems] = useState<any[]>([]);
  const [isQueueLoading, setIsQueueLoading] = useState(false);
  const [isClearQueueConfirmOpen, setIsClearQueueConfirmOpen] = useState(false);
  const [isClearingQueue, setIsClearingQueue] = useState(false);
  const [isRestoreConfirmOpen, setIsRestoreConfirmOpen] = useState(false);
  const [queueStats, setQueueStats] = useState({ pending: 0, sent: 0, error: 0 });

  // Cargar presets de localStorage
  useEffect(() => {
    if (catalogId) {
      const loadedPresets: Record<number, string[]> = { 1: [], 2: [], 3: [] };
      for (let i = 1; i <= 3; i++) {
        try {
          const data = localStorage.getItem(`matum_group_preset_${catalogId}_${i}`);
          if (data) loadedPresets[i] = JSON.parse(data);
        } catch (e) {
          console.error(e);
        }
      }
      setPresets(loadedPresets);
    }
  }, [catalogId]);

  // Carga inicial del catálogo
  useEffect(() => {
    if (catalogId) {
      loadCatalog();
      getLinkedGroups();
      getMessages();
      getCatalogMembers(catalogId);
    }
  }, [catalogId, getCatalogMembers]);

  const loadCatalog = async () => {
    setCatLoading(true);
    try {
      const { data, error } = await supabase
        .from('catalogs')
        .select('*')
        .eq('id', catalogId)
        .single();
      
      if (error) throw error;
      if (data) {
        setCatalog(data);
        if (data.user_id === profile?.id) {
          setCatalogOwnerPlan(profile?.plan || 'free');
        } else {
          const { data: ownerData } = await supabase
            .from('users')
            .select('plan')
            .eq('id', data.user_id)
            .single();
          if (ownerData?.plan) {
            setCatalogOwnerPlan(ownerData.plan);
          }
        }
        setStoreForm({
          nombre: data.name,
          descripcion: data.description || '',
          is_active: data.is_active ?? true,
          is_public: data.is_public ?? false,
          inactive_reason: data.inactive_reason || '',
          reopen_at: data.reopen_at || '',
          slug: data.slug || '',
          catalog_type: data.catalog_type === 'marketplace' ? 'marketplace' : 'store',
          is_sequence_scheduled: data.is_sequence_scheduled ?? false,
          is_individual_scheduled: data.is_individual_scheduled ?? false,
          sequence_start_time: data.sequence_start_time || '09:00',
          primary_color: data.primary_color || '#6c38ff',
          background_color: data.background_color || '#090812',
          surface_color: data.surface_color || '#131122',
          text_color: data.text_color || '#f8f7ff',
          title_color: data.title_color || '#f8f7ff',
          badge_style: data.badge_style || 'default',
          footer_address: data.footer_address || '',
          footer_phone: data.footer_phone || '',
          footer_email: data.footer_email || '',
          footer_schedule: data.footer_schedule || '',
          footer_instagram: data.footer_instagram || '',
          footer_facebook: data.footer_facebook || '',
          usd_to_cup_rate: Number(data.usd_to_cup_rate) || 1.0,
          cup_to_usd_rate: Number(data.cup_to_usd_rate) > 1.0 ? (1 / Number(data.cup_to_usd_rate)) : (Number(data.cup_to_usd_rate) || 1.0),
          display_currency: data.display_currency || 'original',
          min_order_amount: Number(data.min_order_amount) || 0,
          min_order_currency: data.min_order_currency || 'CUP',
          enable_crypto_payments: Boolean(data.enable_crypto_payments),
          bep20_wallet_address: data.bep20_wallet_address || ''
        });
        setLogoPreview(data.logo_url);
        setCoverPreview(data.cover_url);

        setTemplatesForm({
          plantilla: data.template || '',
          share_template: data.share_template || '✨ *¡Mira este producto!* ✨\n\n🛍️ *{product_name}*\n💵 *Precio:* {product_price} {product_currency}\n\n📝 *Detalles:* {product_description}\n\n🔗 *Ver producto:* {product_url}\n\n💬 Escríbenos para ordenarlo o ver más detalles en el catálogo: *{catalog_name}*',
          multi_share_template: data.multi_share_template || DEFAULT_MULTI_SHARE_TEMPLATE,
          out_of_stock_template: data.out_of_stock_template || '⚠️ *¡Se agotó!* ⚠️\n\nEl artículo *{product_name}* ha volado y no nos queda stock por el momento.\n\n👉 Mira otros productos similares en nuestro catálogo: *{catalog_name}*',
          new_product_template: data.new_product_template || '🔥 *¡NUEVO INGRESO!* 🔥\n\n🛍️ *{product_name}*\n💵 *Precio:* {product_price} {product_currency}\n\n📝 *Detalles:* {product_description}\n\n🚀 ¡Pide el tuyo ahora escribiéndonos antes de que se agote!',
          available_template: data.available_template || '🎉 *¡DE VUELTA EN STOCK!* 🎉\n\nLo estabas esperando y ya está disponible nuevamente:\n🛍️ *{product_name}*\n💵 *Precio:* {product_price} {product_currency}\n\n📝 *Detalles:* {product_description}\n\n⚡ Las unidades son muy limitadas. ¡Escríbenos para asegurar el tuyo ahora mismo!',
        });

        fetchQueueStats();

        setAffiliatesForm({
          enable_affiliates: !!data.enable_affiliates,
          min_payout_amount_cup: Number(data.min_payout_amount_cup) || 0,
          min_payout_amount_usd: Number(data.min_payout_amount_usd) || 0,
        });
      }
    } catch (err: any) {
      toast.error('Error al cargar datos: ' + err.message);
    } finally {
      setCatLoading(false);
    }
  };

  const fetchQueueStats = async () => {
    if (!catalogId) return;
    try {
      const { data: pending } = await supabase
        .from('wa_message_queue')
        .select('count', { count: 'exact', head: true })
        .eq('catalog_id', catalogId)
        .eq('status', 'pending');

      const { data: errors } = await supabase
        .from('wa_message_queue')
        .select('count', { count: 'exact', head: true })
        .eq('catalog_id', catalogId)
        .eq('status', 'error');
      
      const { data: sent } = await supabase
        .from('wa_message_queue')
        .select('count', { count: 'exact', head: true })
        .eq('catalog_id', catalogId)
        .eq('status', 'sent');

      setQueueStats({
        pending: (pending as any)?.count || 0,
        sent: (sent as any)?.count || 0,
        error: (errors as any)?.count || 0
      });
    } catch (err) {
      console.error('Error fetching queue stats:', err);
    }
  };

  const fetchQueueItems = async () => {
    if (!catalogId) return;
    setIsQueueLoading(true);
    try {
      const { data, error } = await supabase
        .from('wa_message_queue')
        .select('*')
        .eq('catalog_id', catalogId)
        .in('status', ['pending', 'error'])
        .order('scheduled_at', { ascending: true })
        .limit(30);
      
      if (error) throw error;
      setQueueItems(data || []);
    } catch (err: any) {
      toast.error('Error al cargar cola: ' + err.message);
    } finally {
      setIsQueueLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'automation') {
      fetchQueueItems();
      fetchQueueStats();
    }
  }, [activeTab]);

  const validateSlug = async (slugToCheck: string): Promise<boolean> => {
    if (!slugToCheck) {
      setSlugError('El enlace del catálogo es obligatorio.');
      return false;
    }
    if (reservedRoutes.includes(slugToCheck)) {
      setSlugError('Este enlace es una palabra reservada. Elige otra.');
      return false;
    }
    if (!/^[a-z0-9-]+$/.test(slugToCheck)) {
      setSlugError('El enlace solo puede contener letras minúsculas, números y guiones.');
      return false;
    }

    setIsCheckingSlug(true);
    try {
      const { data, error } = await supabase
        .from('catalogs')
        .select('id')
        .eq('slug', slugToCheck)
        .neq('id', catalogId || '00000000-0000-0000-0000-000000000000');

      if (error) throw error;
      if (data && data.length > 0) {
        setSlugError('Este enlace ya está en uso por otro catálogo.');
        return false;
      }
      setSlugError('');
      return true;
    } catch (err) {
      console.error(err);
      return true;
    } finally {
      setIsCheckingSlug(false);
    }
  };

  const handleSlugChange = (val: string) => {
    const sanitizedVal = val.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    setStoreForm(prev => ({ ...prev, slug: sanitizedVal }));
    if (sanitizedVal) {
      validateSlug(sanitizedVal);
    } else {
      setSlugError('El enlace del catálogo es obligatorio.');
    }
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogId) return;

    const isValid = await validateSlug(storeForm.slug);
    if (!isValid) {
      toast.error('Corrige los errores del enlace antes de guardar.');
      return;
    }

    if (storeForm.enable_crypto_payments && !isValidBep20Address(storeForm.bep20_wallet_address)) {
      toast.error('Ingresa una dirección de wallet BEP-20 válida (ej: 0x...) para habilitar pagos con USDT.');
      return;
    }

    if (storeForm.bep20_wallet_address.trim() && !isValidBep20Address(storeForm.bep20_wallet_address)) {
      toast.error('El formato de la dirección BEP-20 debe comenzar por 0x y tener 42 caracteres.');
      return;
    }

    const success = await updateCatalog(catalogId, storeForm, logoFile, coverFile);
    if (success) {
      toast.success('Ajustes de la tienda guardados');
      loadCatalog();
    }
  };

  const updateExchangeRates = async (usdToCup: number, cupToUsd: number) => {
    if (!catalogId) return;
    try {
      const { error } = await supabase
        .from('catalogs')
        .update({ 
          usd_to_cup_rate: usdToCup,
          cup_to_usd_rate: cupToUsd
        })
        .eq('id', catalogId);
      
      if (error) throw error;
      setCatalog((prev: any) => ({ 
        ...prev, 
        usd_to_cup_rate: usdToCup,
        cup_to_usd_rate: cupToUsd
      }));
      setStoreForm(prev => ({
        ...prev,
        usd_to_cup_rate: usdToCup,
        cup_to_usd_rate: cupToUsd
      }));
      toast.success('Tasas de cambio actualizadas');
    } catch (err: any) {
      toast.error('Error al actualizar tasas de cambio');
      throw err;
    }
  };

  // Manejo de Presets de Grupos
  const savePreset = (presetNum: number) => {
    if (!catalogId) return;
    const activeJids = linkedGroups.filter(g => g.is_active).map(g => g.group_id);
    localStorage.setItem(`matum_group_preset_${catalogId}_${presetNum}`, JSON.stringify(activeJids));
    setPresets(prev => ({ ...prev, [presetNum]: activeJids }));
    toast.success(`Configuración guardada en G${presetNum}`);
  };

  const applyPreset = async (presetNum: number) => {
    const savedJids = presets[presetNum];
    if (!savedJids || savedJids.length === 0) {
      toast.error(`El acceso rápido "G${presetNum}" está vacío. Activa los grupos deseados y mantén presionado este botón para guardarlo.`);
      return;
    }
    const linkedGroupJids = linkedGroups.map(g => g.group_id);
    const validJidsToActive = savedJids.filter(jid => linkedGroupJids.includes(jid));
    await applyGroupPreset(validJidsToActive);
  };

  const handlePresetPointerDown = (e: React.PointerEvent, presetNum: number) => {
    isLongPressRef.current[presetNum] = false;
    if (presetTimeoutRef.current[presetNum]) {
      clearTimeout(presetTimeoutRef.current[presetNum]);
    }
    presetTimeoutRef.current[presetNum] = setTimeout(() => {
      isLongPressRef.current[presetNum] = true;
      savePreset(presetNum);
      if (navigator.vibrate) navigator.vibrate(100);
      presetTimeoutRef.current[presetNum] = null;
    }, 1200);
  };

  const handlePresetPointerUp = (presetNum: number) => {
    if (presetTimeoutRef.current[presetNum]) {
      clearTimeout(presetTimeoutRef.current[presetNum]);
      presetTimeoutRef.current[presetNum] = null;
    }
    if (!isLongPressRef.current[presetNum]) {
      applyPreset(presetNum);
    }
  };

  const handlePresetPointerCancel = (presetNum: number) => {
    if (presetTimeoutRef.current[presetNum]) {
      clearTimeout(presetTimeoutRef.current[presetNum]);
      presetTimeoutRef.current[presetNum] = null;
    }
  };

  // Acciones de Automatización
  const handleSaveAutomation = async () => {
    if (!catalogId) return;
    const success = await updateCatalog(catalogId, {
      is_sequence_scheduled: storeForm.is_sequence_scheduled,
      is_individual_scheduled: storeForm.is_individual_scheduled,
      sequence_start_time: storeForm.sequence_start_time
    });
    if (success) {
      toast.success('Ajustes de automatización guardados');
      loadCatalog();
    }
  };

  const handleSaveSchedules = async (schedules: SequenceSchedule[]) => {
    if (!catalogId) return;
    try {
      const { error } = await supabase
        .from('catalogs')
        .update({ sequence_schedules: schedules })
        .eq('id', catalogId);

      if (error) throw error;
      setCatalog((prev: any) => (prev ? { ...prev, sequence_schedules: schedules } : prev));
      toast.success('Horarios de secuencia actualizados');
    } catch (err: any) {
      toast.error('Error al guardar horarios');
      throw err;
    }
  };

  const handleClearQueue = async () => {
    if (!catalogId) return;
    setIsClearingQueue(true);
    const toastId = toast.loading('Limpiando cola de envío…');
    try {
      const { error } = await supabase
        .from('wa_message_queue')
        .delete()
        .eq('catalog_id', catalogId)
        .in('status', ['pending', 'error']);
      
      if (error) throw error;
      toast.success('Cola de envío limpiada', { id: toastId });
      setQueueItems([]);
      fetchQueueStats();
      setIsClearQueueConfirmOpen(false);
    } catch (err: any) {
      toast.error('Error al limpiar cola: ' + err.message, { id: toastId });
    } finally {
      setIsClearingQueue(false);
    }
  };

  const randomizeSequenceSchedules = async () => {
    if (!catalogId || !storeForm.sequence_start_time) {
      toast.error('Establece un horario de inicio primero');
      return;
    }
    
    const sequenceMessages = [...messages].filter(m => m.is_sequence).sort((a, b) => a.sequence_order - b.sequence_order);
    if (sequenceMessages.length === 0) {
      toast.error('No hay mensajes en la secuencia');
      return;
    }

    const baseTime = storeForm.sequence_start_time;
    const [hours, minutes] = baseTime.split(':').map(Number);
    
    let currentTime = new Date();
    currentTime.setHours(hours, minutes, 0, 0);

    const updates = sequenceMessages.map((msg, index) => {
      if (index > 0) {
        currentTime.setMinutes(currentTime.getMinutes() + 1);
      }
      
      const randomMargin = Math.floor(Math.random() * 6); 
      const scheduledDate = new Date(currentTime);
      scheduledDate.setMinutes(scheduledDate.getMinutes() + randomMargin);
      
      const HH = String(scheduledDate.getHours()).padStart(2, '0');
      const mm = String(scheduledDate.getMinutes()).padStart(2, '0');
      
      return {
        id: msg.id,
        catalog_id: catalogId,
        scheduled_time: `${HH}:${mm}`
      };
    });

    const toastId = toast.loading('Generando horarios aleatorios...');
    try {
      const { error } = await supabase.from('whatsapp_messages').upsert(updates);
      if (error) throw error;
      toast.success('Horarios aleatorios generados con éxito', { id: toastId });
      getMessages();
    } catch (err: any) {
      toast.error('Error al generar horarios: ' + err.message, { id: toastId });
    }
  };

  const restoreDefaultMessages = async () => {
    if (!catalogId) return;
    
    const toastId = toast.loading('Restaurando mensajes...');
    try {
      // 1. Eliminar todos los mensajes del catálogo
      const { error: delError } = await supabase
        .from('whatsapp_messages')
        .delete()
        .eq('catalog_id', catalogId);
      
      if (delError) throw delError;

      // 2. Insertar predeterminados
      const defaultMessages = [
        {
          name: 'Bienvenido',
          content: '¡Bienvenido al grupo de *{{nombre_catalogo}}*! 🚀 Estamos felices de tenerte aquí. Pronto recibirás nuestro catálogo de productos en esta misma secuencia.',
          is_sequence: true,
          is_individual: false,
          type: 'text' as const,
          sequence_order: 0
        },
        {
          name: 'Reglas del grupo',
          content: '📋 *Reglas de {{nombre_catalogo}}*:\n1. Mantén un trato respetuoso.\n2. No compartas contenido ajeno o spam.\n3. Pedidos por mensaje privado para mayor privacidad.',
          is_sequence: true,
          is_individual: false,
          type: 'text' as const,
          sequence_order: 1
        },
        {
          name: 'Invitación a preguntar',
          content: '🛍️ ¿Ya viste algo que te encante en *{{nombre_catalogo}}*? Si tienes dudas sobre tallas, colores o envíos, ¡aquí estamos para ayudarte!',
          is_sequence: false,
          is_individual: true,
          type: 'text' as const,
          scheduled_time: '10:00',
          sequence_order: 0
        },
        {
          name: 'Garantía',
          content: '✨ En *{{nombre_catalogo}}* nos esforzamos por ofrecerte solo lo mejor. Cada producto es seleccionado con amor y detalle. ¡Tu satisfacción es nuestra prioridad!',
          is_sequence: false,
          is_individual: true,
          type: 'text' as const,
          sequence_order: 0
        },
        {
          name: 'Catálogo',
          content: 'Productos del catálogo',
          type: 'catalog_products' as const,
          is_sequence: true,
          is_individual: false,
          sequence_order: 2
        },
        {
          name: 'Como comprar',
          content: '🛒 *¿Cómo comprar en {{nombre_catalogo}}?*\n1. Mira el catálogo.\n2. Envíanos captura del producto.\n3. Acordamos el pago y envío. ¡Así de fácil!',
          is_sequence: true,
          is_individual: false,
          type: 'text' as const,
          sequence_order: 3
        },
        {
          name: 'Nuestras redes',
          content: '📱 ¡No te pierdas nada! Síguenos también en nuestras redes sociales para ver más de *{{nombre_catalogo}}*. ¡Te esperamos!',
          is_sequence: false,
          is_individual: true,
          type: 'text' as const,
          sequence_order: 0
        },
        {
          name: 'Cerrado por hoy',
          content: '🌙 ¡Gracias por acompañarnos hoy en *{{nombre_catalogo}}*! Nuestro horario de atención ha finalizado. Seguiremos respondiendo mañana. ¡Descansen!',
          is_sequence: false,
          is_individual: true,
          type: 'text' as const,
          scheduled_time: '17:00',
          sequence_order: 0
        }
      ];

      const messagesToInsert = defaultMessages.map(m => ({
        ...m,
        catalog_id: catalogId
      }));

      const { error: insError } = await supabase
        .from('whatsapp_messages')
        .insert(messagesToInsert);
      
      if (insError) throw insError;

      toast.success('Mensajes restaurados con éxito', { id: toastId });
      getMessages();
      setIsRestoreConfirmOpen(false);
    } catch (err: any) {
      toast.error('Error al restaurar: ' + err.message, { id: toastId });
    }
  };

  // Guardar Plantillas
  // Cambiar estado directo del programa de afiliados (Auto-save inmediato)
  const handleToggleAffiliates = async (enabled: boolean) => {
    setAffiliatesForm(prev => ({ ...prev, enable_affiliates: enabled }));
    if (!catalogId) return;
    try {
      const { error } = await supabase
        .from('catalogs')
        .update({ enable_affiliates: enabled })
        .eq('id', catalogId);

      if (error) throw error;
      setCatalog((prev: any) => prev ? ({ ...prev, enable_affiliates: enabled }) : prev);
      toast.success(
        enabled 
          ? 'Programa de afiliados habilitado' 
          : 'Programa de afiliados deshabilitado'
      );
    } catch (err: any) {
      setAffiliatesForm(prev => ({ ...prev, enable_affiliates: !enabled }));
      toast.error('Error al cambiar estado de afiliados: ' + err.message);
    }
  };

  const handleSaveAffiliates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogId) return;
    setSavingAffiliates(true);
    try {
      const { error } = await supabase
        .from('catalogs')
        .update({
          enable_affiliates: affiliatesForm.enable_affiliates,
          min_payout_amount_cup: affiliatesForm.min_payout_amount_cup,
          min_payout_amount_usd: affiliatesForm.min_payout_amount_usd,
        })
        .eq('id', catalogId);

      if (error) throw error;
      toast.success('Configuración de afiliados guardada');
      await loadCatalog();
    } catch (err: any) {
      toast.error('Error al guardar: ' + err.message);
    } finally {
      setSavingAffiliates(false);
    }
  };

  const handleSaveTemplates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogId) return;

    const success = await updateCatalog(catalogId, templatesForm);
    if (success) {
      toast.success('Plantillas actualizadas correctamente');
      loadCatalog();
    }
  };

  if (catLoading) {
    return (
      <div className="p-4 max-w-lg mx-auto">
        <div className="space-y-6">
          <div className="flex justify-between items-center py-4">
            <div className="space-y-2">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
          <Skeleton className="h-24 w-full rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </div>
    );
  }

  const tabs: { id: SettingsTab; label: string; icon: any }[] = [
    { id: 'store' as SettingsTab, label: 'Tienda', icon: ShoppingBag },
    ...(isPremium ? [
      { id: 'whatsapp' as SettingsTab, label: 'WhatsApp', icon: Smartphone },
      ...(hasInstance ? [
        { id: 'groups' as SettingsTab, label: 'Grupos', icon: Users },
        { id: 'automation' as SettingsTab, label: 'Automatización', icon: Zap }
      ] : []),
    ] : []),
    { id: 'templates' as SettingsTab, label: 'Plantillas', icon: Layout },
    { id: 'affiliates' as SettingsTab, label: 'Afiliados y Comisiones', icon: Coins },
    { id: 'members' as SettingsTab, label: 'Miembros', icon: Users },
    ...(isPremium ? [
      { id: 'history' as SettingsTab, label: 'Historial', icon: Clock }
    ] : []),
  ];

  interface MenuItemProps {
    icon: React.ComponentType<{ className?: string; size?: number }>;
    label: string;
    value?: string;
    onClick: () => void;
    showArrow?: boolean;
    iconBgColorClass?: string;
    isLast?: boolean;
  }

  const MenuItem: React.FC<MenuItemProps> = ({
    icon: Icon,
    label,
    value,
    onClick,
    showArrow = true,
    iconBgColorClass = 'bg-accent/10 text-accent',
    isLast = false,
  }) => {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full flex items-center justify-between p-4 transition-all hover:bg-[var(--surface-hover)] active:bg-[var(--border)] outline-none text-left ${
          !isLast ? 'border-b border-[var(--border)]' : ''
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className={`p-2.5 rounded-xl flex-shrink-0 flex items-center justify-center transition-transform active:scale-95 ${iconBgColorClass}`}>
            <Icon size={18} />
          </div>
          <div className="min-w-0">
            <span className="block font-medium text-sm leading-tight text-primary truncate">
              {label}
            </span>
            {value && (
              <span className="block text-secondary text-[11px] font-semibold mt-0.5 leading-tight">
                {value}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0 text-secondary">
          {showArrow && (
            <ChevronRight size={16} className="opacity-50" />
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="p-4 max-w-lg mx-auto pb-32">
      <PageHeader 
        title={activeTab === 'menu' ? "Configuración" : tabs.find(t => t.id === activeTab)?.label || "Configuración"} 
        subtitle={catalog?.name || 'Ajustes de Catálogo'}
        onBack={activeTab !== 'menu' ? () => setActiveTab('menu') : null}
      />

      {activeTab === 'menu' ? (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div>
            <h3 className="text-[10px] font-bold text-secondary uppercase tracking-widest mb-2 ml-1">
              Ajustes de Catálogo
            </h3>
            <div className="card p-0 overflow-hidden">
              <MenuItem
                icon={ShoppingBag}
                label="Tienda"
                value="Configuración general, colores, logo y enlaces de la tienda"
                onClick={() => setActiveTab('store')}
                iconBgColorClass="bg-purple-500/10 text-purple-600 dark:text-purple-400"
              />
              <MenuItem
                icon={Coins}
                label="Tasa de Cambio"
                value="Configura los precios de compra y venta del dólar (USD a CUP)"
                onClick={() => setIsExchangeRatesOpen(true)}
                iconBgColorClass="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              />
              <MenuItem
                icon={Coins}
                label="Afiliados y Comisiones"
                value="Configura comisiones para usuarios que promocionan y comparten tus productos"
                onClick={() => setActiveTab('affiliates')}
                iconBgColorClass="bg-amber-500/10 text-amber-600 dark:text-amber-400"
              />
              <MenuItem
                icon={Layout}
                label="Plantillas"
                value="Personaliza las notificaciones y mensajes de stock del catálogo"
                onClick={() => setActiveTab('templates')}
                iconBgColorClass="bg-blue-500/10 text-blue-600 dark:text-blue-400"
              />
              {isPremium && (
                <>
                  <MenuItem
                    icon={Smartphone}
                    label="WhatsApp"
                    value="Conecta tu número y gestiona grupos o colas de automatización"
                    onClick={() => setActiveTab('whatsapp')}
                    iconBgColorClass="bg-orange-500/10 text-orange-600 dark:text-orange-400"
                  />
                  {hasInstance && (
                    <>
                      <MenuItem
                        icon={Users}
                        label="Grupos"
                        value={isConnected ? "Vincula y gestiona los grupos de WhatsApp para envíos" : "WhatsApp desconectado - Ver grupos vinculados"}
                        onClick={() => setActiveTab('groups')}
                        iconBgColorClass={isConnected ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-zinc-500/10 text-zinc-500 dark:text-zinc-400"}
                      />
                      <MenuItem
                        icon={Zap}
                        label="Automatización"
                        value={isConnected ? "Configura secuencias de mensajes y tiempos de envío" : "WhatsApp desconectado - Ver horarios"}
                        onClick={() => setActiveTab('automation')}
                        iconBgColorClass={isConnected ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-zinc-500/10 text-zinc-500 dark:text-zinc-400"}
                      />
                    </>
                  )}
                  <MenuItem
                    icon={Globe}
                    label="Vincular con Nemu"
                    value="Importa productos y sincroniza el catálogo con tu app Nemu"
                    onClick={() => setIsNemuImportOpen(true)}
                    iconBgColorClass="bg-pink-500/10 text-pink-600 dark:text-pink-400"
                  />
                </>
              )}
              <MenuItem
                icon={Users}
                label="Miembros"
                value="Gestiona los miembros colaboradores y seguidores del catálogo"
                onClick={() => setActiveTab('members')}
                iconBgColorClass="bg-teal-500/10 text-teal-600 dark:text-teal-400"
                isLast={!isPremium}
              />
              {isPremium && (
                <MenuItem
                  icon={Clock}
                  label="Historial de Envíos"
                  value="Visualiza el historial y estados de los mensajes de la cola"
                  onClick={() => setActiveTab('history')}
                  iconBgColorClass="bg-secondary/10 text-secondary"
                  isLast
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
        
        {/* PESTAÑA: TIENDA */}
        {activeTab === 'store' && (
          <form onSubmit={handleSaveStore} className="space-y-6 animate-in fade-in duration-300">
            <div className="card space-y-4">
              <h3 className="text-sm font-bold text-primary uppercase tracking-wider">Detalles Generales</h3>
              <Input
                label="Nombre del Catálogo"
                placeholder="Ej: Ofertas del Mes"
                value={storeForm.nombre}
                onChange={(e) => setStoreForm({ ...storeForm, nombre: e.target.value })}
                required
              />
              <Input
                label="Descripción (Opcional)"
                placeholder="Ej: Selección de productos con descuento"
                multiline
                rows={3}
                value={storeForm.descripcion}
                onChange={(e) => setStoreForm({ ...storeForm, descripcion: e.target.value })}
              />

              {isAdmin && (
                <div className="pt-3 border-t border-border/40 space-y-2">
                  <div className="flex items-center gap-2">
                    <Shield size={14} className="text-amber-500" />
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-500">
                      Tipo de Catálogo (Solo Administrador)
                    </span>
                  </div>
                  <Select
                    label="Modalidad del Catálogo"
                    value={storeForm.catalog_type}
                    onChange={(e) => setStoreForm({ ...storeForm, catalog_type: e.target.value as 'store' | 'marketplace' })}
                  >
                    <option value="store" className="bg-surface text-primary">Tienda Estándar</option>
                    <option value="marketplace" className="bg-surface text-primary">Grupo Tipo Nazaar (Marketplace Colaborativo)</option>
                  </Select>
                  <p className="text-[11px] text-secondary leading-relaxed">
                    {storeForm.catalog_type === 'marketplace'
                      ? 'Este catálogo funciona como grupo tipo Nazaar: puedes vincularlo en NazaarListener a un grupo de WhatsApp para escuchar y publicar productos con contacto directo del vendedor.'
                      : 'Catálogo estándar administrado por su propietario.'}
                  </p>
                </div>
              )}
            </div>

            {/* Diseño de la tienda */}
            <div className="card space-y-6">
              <div>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                  <Camera size={16} className="text-[var(--accent)]" /> Diseño de la Tienda
                </h3>
                <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Logo y banner de portada de tu tienda</p>
              </div>

              <div className="space-y-6 border-t border-border/40 pt-4">
                {/* Portada / Banner */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-secondary uppercase tracking-wider block ml-1">Banner de Portada (Tienda)</label>
                  <ImageUpload
                    value={coverPreview}
                    onChange={(newFile, newPreview) => {
                      setCoverFile(newFile);
                      setCoverPreview(newPreview);
                    }}
                    onRemove={() => {
                      if (coverPreview && coverPreview.startsWith('blob:')) {
                        URL.revokeObjectURL(coverPreview);
                      }
                      setCoverFile(undefined);
                      setCoverPreview(null);
                      setStoreForm((prev) => ({ ...prev, cover_url: null }));
                    }}
                    label="Subir Banner de Portada"
                    title="Studio de Banner"
                    defaultAspect={16 / 9}
                    filePrefix="cover"
                    className="w-full"
                    previewClassName="w-full h-28 sm:h-32"
                  />
                </div>

                {/* Logo */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-secondary uppercase tracking-wider block ml-1">Logo de la Tienda</label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <ImageUpload
                      value={logoPreview}
                      onChange={(newFile, newPreview) => {
                        setLogoFile(newFile);
                        setLogoPreview(newPreview);
                      }}
                      onRemove={() => {
                        if (logoPreview && logoPreview.startsWith('blob:')) {
                          URL.revokeObjectURL(logoPreview);
                        }
                        setLogoFile(undefined);
                        setLogoPreview(null);
                        setStoreForm((prev) => ({ ...prev, logo_url: null }));
                      }}
                      label="Subir Logo"
                      title="Studio de Logo"
                      defaultAspect={1}
                      filePrefix="logo"
                      previewClassName="w-24 h-24"
                    />
                    <div className="min-w-0 flex-grow text-center sm:text-left">
                      <p className="text-[11px] font-bold text-primary uppercase">Imagen de Logo</p>
                      <p className="text-[9px] text-secondary uppercase tracking-wider mt-0.5">Se recomienda una imagen cuadrada. Puedes recortarla y optimizarla en el Studio.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Colores de la Tienda */}
            <div className="card space-y-6">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                    <Palette size={16} className="text-[var(--accent)]" /> Colores de la Tienda
                  </h3>
                  <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Personaliza la paleta de colores de tu tienda pública</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStoreForm(prev => ({
                      ...prev,
                      primary_color: '#6c38ff',
                      background_color: '#090812',
                      surface_color: '#131122',
                      title_color: '#f8f7ff',
                      text_color: '#f8f7ff'
                    }));
                    toast.success('Colores restablecidos a los predeterminados');
                  }}
                  className="flex items-center gap-1 text-[9px] font-black uppercase text-secondary hover:text-[var(--accent)] tracking-wider border border-border px-2.5 py-1.5 rounded-xl bg-surface hover:bg-surface-hover transition-colors"
                >
                  <RotateCcw size={10} /> Restablecer
                </button>
              </div>

              <ThemePresetGrid
                theme={storeForm}
                onApplyPreset={(colors) => setStoreForm(prev => ({ ...prev, ...colors }))}
              />

              <div className="grid grid-cols-2 gap-3 border-t border-border/40 pt-4">
                {/* Color Primario */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-secondary uppercase tracking-wider block ml-0.5">Acento / Botones</label>
                  <div className="flex items-center gap-2 bg-surface-hover/50 p-2 rounded-xl border border-border focus-within:border-[var(--accent)] transition-colors">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/i.test(storeForm.primary_color) ? storeForm.primary_color : '#6c38ff'}
                      onChange={(e) => setStoreForm(prev => ({ ...prev, primary_color: e.target.value }))}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0 flex-shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-lg"
                    />
                    <input
                      type="text"
                      value={storeForm.primary_color}
                      onChange={(e) => {
                        let val = e.target.value.trim();
                        if (val.length > 0 && !val.startsWith('#')) val = '#' + val;
                        setStoreForm(prev => ({ ...prev, primary_color: val }));
                      }}
                      placeholder="#6C38FF"
                      maxLength={7}
                      className="w-full bg-transparent font-mono text-[11px] font-bold uppercase text-primary border-none p-0 focus:outline-none focus:ring-0 placeholder:text-secondary/40"
                    />
                  </div>
                </div>

                {/* Color de Fondo */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-secondary uppercase tracking-wider block ml-0.5">Fondo Tienda</label>
                  <div className="flex items-center gap-2 bg-surface-hover/50 p-2 rounded-xl border border-border focus-within:border-[var(--accent)] transition-colors">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/i.test(storeForm.background_color) ? storeForm.background_color : '#0a0a0a'}
                      onChange={(e) => setStoreForm(prev => ({ ...prev, background_color: e.target.value }))}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0 flex-shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-lg"
                    />
                    <input
                      type="text"
                      value={storeForm.background_color}
                      onChange={(e) => {
                        let val = e.target.value.trim();
                        if (val.length > 0 && !val.startsWith('#')) val = '#' + val;
                        setStoreForm(prev => ({ ...prev, background_color: val }));
                      }}
                      placeholder="#0A0A0A"
                      maxLength={7}
                      className="w-full bg-transparent font-mono text-[11px] font-bold uppercase text-primary border-none p-0 focus:outline-none focus:ring-0 placeholder:text-secondary/40"
                    />
                  </div>
                </div>

                {/* Color de Tarjeta */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-secondary uppercase tracking-wider block ml-0.5">Tarjetas / Cajas</label>
                  <div className="flex items-center gap-2 bg-surface-hover/50 p-2 rounded-xl border border-border focus-within:border-[var(--accent)] transition-colors">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/i.test(storeForm.surface_color) ? storeForm.surface_color : '#1a1a1a'}
                      onChange={(e) => setStoreForm(prev => ({ ...prev, surface_color: e.target.value }))}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0 flex-shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-lg"
                    />
                    <input
                      type="text"
                      value={storeForm.surface_color}
                      onChange={(e) => {
                        let val = e.target.value.trim();
                        if (val.length > 0 && !val.startsWith('#')) val = '#' + val;
                        setStoreForm(prev => ({ ...prev, surface_color: val }));
                      }}
                      placeholder="#1A1A1A"
                      maxLength={7}
                      className="w-full bg-transparent font-mono text-[11px] font-bold uppercase text-primary border-none p-0 focus:outline-none focus:ring-0 placeholder:text-secondary/40"
                    />
                  </div>
                </div>

                {/* Color de Título Tienda */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-secondary uppercase tracking-wider block ml-0.5">Título Tienda</label>
                  <div className="flex items-center gap-2 bg-surface-hover/50 p-2 rounded-xl border border-border focus-within:border-[var(--accent)] transition-colors">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/i.test(storeForm.title_color || '') ? (storeForm.title_color || '#ffffff') : '#ffffff'}
                      onChange={(e) => setStoreForm(prev => ({ ...prev, title_color: e.target.value }))}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0 flex-shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-lg"
                    />
                    <input
                      type="text"
                      value={storeForm.title_color || '#ffffff'}
                      onChange={(e) => {
                        let val = e.target.value.trim();
                        if (val.length > 0 && !val.startsWith('#')) val = '#' + val;
                        setStoreForm(prev => ({ ...prev, title_color: val }));
                      }}
                      placeholder="#FFFFFF"
                      maxLength={7}
                      className="w-full bg-transparent font-mono text-[11px] font-bold uppercase text-primary border-none p-0 focus:outline-none focus:ring-0 placeholder:text-secondary/40"
                    />
                  </div>
                </div>

                {/* Color de Textos */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-secondary uppercase tracking-wider block ml-0.5">Color de Textos</label>
                  <div className="flex items-center gap-2 bg-surface-hover/50 p-2 rounded-xl border border-border focus-within:border-[var(--accent)] transition-colors">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/i.test(storeForm.text_color) ? storeForm.text_color : '#ffffff'}
                      onChange={(e) => setStoreForm(prev => ({ ...prev, text_color: e.target.value }))}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0 flex-shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-lg"
                    />
                    <input
                      type="text"
                      value={storeForm.text_color}
                      onChange={(e) => {
                        let val = e.target.value.trim();
                        if (val.length > 0 && !val.startsWith('#')) val = '#' + val;
                        setStoreForm(prev => ({ ...prev, text_color: val }));
                      }}
                      placeholder="#FFFFFF"
                      maxLength={7}
                      className="w-full bg-transparent font-mono text-[11px] font-bold uppercase text-primary border-none p-0 focus:outline-none focus:ring-0 placeholder:text-secondary/40"
                    />
                  </div>
                </div>
              </div>

              <BadgeStyleSelector
                value={storeForm.badge_style}
                onChange={(badge_style) => setStoreForm(prev => ({ ...prev, badge_style }))}
              />

              <ThemePreviewCard
                storeName={storeForm.nombre}
                slogan={storeForm.descripcion}
                theme={storeForm}
                badgeStyle={storeForm.badge_style}
                onFixField={(field, color) => setStoreForm(prev => ({ ...prev, [field]: color }))}
              />
            </div>

            {/* Sección: Configuración de Moneda y Tasas */}
            <div className="card space-y-6">
              <div>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                  <Coins size={16} className="text-[var(--accent)]" /> Moneda y Tasa
                </h3>
                <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Configura la dualidad de moneda en tu tienda</p>
              </div>

              <div className="space-y-4 border-t border-border/40 pt-4">
                {!hasDualityAccess ? (
                  <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10 text-center space-y-3">
                    <p className="text-xs text-amber-400 font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 animate-pulse">
                      👑 Función Básico / Premium
                    </p>
                    <p className="text-[11px] text-secondary leading-relaxed">
                      La dualidad de moneda te permite ingresar productos en CUP o USD y mostrarlos convertidos automáticamente en tu tienda. Actualiza tu plan para habilitar esta opción.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 animate-in fade-in duration-300">
                    <Select
                      label="Visualización en la Tienda"
                      value={storeForm.display_currency}
                      onChange={(e) => setStoreForm({ ...storeForm, display_currency: e.target.value as any })}
                    >
                      <option value="original" className="bg-surface text-primary">Moneda Original del Producto</option>
                      <option value="usd" className="bg-surface text-primary">Mostrar solo en USD ($)</option>
                      <option value="cup" className="bg-surface text-primary">Mostrar solo en CUP (Cubano)</option>
                      <option value="both" className="bg-surface text-primary">Mostrar ambas monedas (USD / CUP)</option>
                    </Select>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Precio de Venta del Dólar (USD en CUP)"
                        type="number"
                        step="0.01"
                        placeholder="Ej: 600.00"
                        value={storeForm.usd_to_cup_rate}
                        onChange={(e) => setStoreForm({ ...storeForm, usd_to_cup_rate: Number(e.target.value) || 1.0 })}
                        icon={DollarSign}
                        helperText="Precio en CUP al que vendes el dólar. Usado cuando un producto en USD se muestra en CUP."
                      />

                      <Input
                        label="Precio de Compra del Dólar (USD en CUP)"
                        type="number"
                        step="1"
                        placeholder="Ej: 580"
                        value={storeForm.cup_to_usd_rate > 0 ? Math.round(1 / storeForm.cup_to_usd_rate) : ''}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setStoreForm({ ...storeForm, cup_to_usd_rate: val > 0 ? 1 / val : 1.0 });
                        }}
                        icon={DollarSign}
                        helperText="Precio en CUP al que compras el dólar. Usado cuando un producto en CUP se muestra en USD."
                      />
                    </div>
                    <p className="text-[10px] text-secondary italic">
                      * Los precios de tus productos se convertirán usando estas tasas de cambio en la tienda pública.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Sección: Monto Mínimo de Pedido */}
            <div className="card space-y-6">
              <div>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                  <ShoppingBag size={16} className="text-[var(--accent)]" /> Monto Mínimo de Pedido
                </h3>
                <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Configura un importe mínimo para que tus clientes puedan solicitar el pedido</p>
              </div>

              <div className="space-y-4 border-t border-border/40 pt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Monto Mínimo de Compra"
                    type="number"
                    step="0.01"
                    placeholder="Ej: 1500.00"
                    value={storeForm.min_order_amount || ''}
                    onChange={(e) => setStoreForm({ ...storeForm, min_order_amount: Number(e.target.value) || 0 })}
                    icon={Coins}
                  />

                  <Select
                    label="Moneda del Monto Mínimo"
                    value={storeForm.min_order_currency}
                    onChange={(e) => setStoreForm({ ...storeForm, min_order_currency: e.target.value })}
                  >
                    <option value="CUP" className="bg-surface text-primary">CUP (Pesos Cubanos)</option>
                    <option value="USD" className="bg-surface text-primary">USD (Dólares Estadounidenses)</option>
                  </Select>
                </div>
                <p className="text-[10px] text-secondary italic">
                  * Si configuras un monto mínimo, los pedidos que no alcancen esta cifra (calculada según la tasa de cambio) no podrán enviarse a WhatsApp. Deja en 0 para no requerir mínimo.
                </p>
              </div>
            </div>

            {/* Pagos en USDT (BEP-20) */}
            <div className="card space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                    <Wallet size={16} className="text-[var(--accent)]" /> Pagos con USDT (BEP-20)
                  </h3>
                  <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">
                    Opcional en checkout junto con WhatsApp
                  </p>
                </div>
                <Switch
                  checked={storeForm.enable_crypto_payments}
                  onChange={(checked) =>
                    setStoreForm((prev) => ({ ...prev, enable_crypto_payments: checked }))
                  }
                />
              </div>

              {storeForm.enable_crypto_payments && (
                <div className="space-y-4 border-t border-border/40 pt-4">
                  <Input
                    label="Dirección pública receptora (BNB Smart Chain / BEP-20)"
                    placeholder="0x..."
                    value={storeForm.bep20_wallet_address}
                    onChange={(e) =>
                      setStoreForm((prev) => ({
                        ...prev,
                        bep20_wallet_address: e.target.value,
                      }))
                    }
                    icon={Wallet}
                    helperText="Solo tu dirección pública 0x... (42 caracteres). Nunca ingreses frases semilla ni claves privadas."
                    required
                  />
                </div>
              )}
            </div>

            {/* Enlace Público */}
            <div className="card space-y-6">
              <div>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                  <Globe size={16} className="text-[var(--accent)]" /> Compartir en la Web
                </h3>
                <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Configuración de la tienda pública</p>
              </div>

              <div className="space-y-4 border-t border-border/40 pt-4">
                <Switch
                  label="Catálogo activo"
                  subtitle="Cuando está inactivo, la tienda y el envío de secuencias quedan pausados"
                  checked={storeForm.is_active}
                  onChange={(checked) => setStoreForm(prev => ({ ...prev, is_active: checked }))}
                />

                {!storeForm.is_active && (
                  <CatalogInactivityFields
                    inactiveReason={storeForm.inactive_reason}
                    reopenAt={storeForm.reopen_at}
                    onReasonChange={(val) => setStoreForm(prev => ({ ...prev, inactive_reason: val }))}
                    onReopenAtChange={(val) => setStoreForm(prev => ({ ...prev, reopen_at: val }))}
                  />
                )}

                <div className="space-y-2 pt-2">
                  <label className="block text-xs font-bold text-primary uppercase tracking-wider">
                    Visibilidad del Catálogo
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setStoreForm(prev => {
                          const newState = { ...prev, is_public: true };
                          if (!prev.slug && prev.nombre.trim()) {
                            const suggestedSlug = prev.nombre
                              .toLowerCase()
                              .normalize('NFD')
                              .replace(/[\u0300-\u036f]/g, '')
                              .replace(/[^a-z0-9-]/g, '-')
                              .replace(/-+/g, '-')
                              .replace(/^-|-$/g, '');
                            newState.slug = suggestedSlug;
                            validateSlug(suggestedSlug);
                          }
                          return newState;
                        });
                      }}
                      aria-pressed={storeForm.is_public}
                      className={`text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                        storeForm.is_public
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]/40'
                          : 'border-border bg-surface hover:border-[var(--accent)]/40'
                      }`}
                    >
                      <div
                        className={`p-2 rounded-lg flex-shrink-0 ${
                          storeForm.is_public
                            ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                            : 'bg-surface-hover text-secondary'
                        }`}
                      >
                        <Globe size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-primary">Público</p>
                        <p className="text-[11px] text-secondary leading-snug mt-0.5">
                          Aparece en la página de catálogos y cualquier persona puede encontrarlo.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStoreForm(prev => {
                          const newState = { ...prev, is_public: false };
                          if (!prev.slug && prev.nombre.trim()) {
                            const suggestedSlug = prev.nombre
                              .toLowerCase()
                              .normalize('NFD')
                              .replace(/[\u0300-\u036f]/g, '')
                              .replace(/[^a-z0-9-]/g, '-')
                              .replace(/-+/g, '-')
                              .replace(/^-|-$/g, '');
                            newState.slug = suggestedSlug;
                            validateSlug(suggestedSlug);
                          }
                          return newState;
                        });
                      }}
                      aria-pressed={!storeForm.is_public}
                      className={`text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                        !storeForm.is_public
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]/40'
                          : 'border-border bg-surface hover:border-[var(--accent)]/40'
                      }`}
                    >
                      <div
                        className={`p-2 rounded-lg flex-shrink-0 ${
                          !storeForm.is_public
                            ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                            : 'bg-surface-hover text-secondary'
                        }`}
                      >
                        <Lock size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-primary">Privado</p>
                        <p className="text-[11px] text-secondary leading-snug mt-0.5">
                          No sale en la página de catálogos. Solo se accede con el enlace directo.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                  <Input
                    label="Enlace directo del Catálogo (Slug)"
                    placeholder="ej: mi-tienda"
                    value={storeForm.slug}
                    onChange={(e) => handleSlugChange(e.target.value)}
                    required
                  />
                  
                  {isCheckingSlug && (
                    <p className="text-[10px] text-yellow-500 flex items-center gap-1">
                      <span className="w-2.5 h-2.5 border-2 border-yellow-500 border-t-transparent rounded-full animate-spin" />
                      Comprobando disponibilidad...
                    </p>
                  )}

                  {slugError ? (
                    <p className="text-xs text-red-500 font-medium flex items-center gap-1">
                      <AlertCircle size={12} /> {slugError}
                    </p>
                  ) : (
                    storeForm.slug && (
                      <p
                        className={`text-[11px] font-medium p-2.5 rounded-xl border ${
                          !storeForm.is_public
                            ? 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                            : 'text-green-500 bg-green-500/10 border-green-500/20'
                        }`}
                      >
                        {!storeForm.is_public
                          ? 'Catálogo privado (no saldrá en la página de catálogos). Enlace directo:'
                          : 'Tu tienda aparecerá en la página de catálogos y estará disponible en:'}{' '}
                        <br />
                        <span className="underline font-bold select-all">{getAppUrl()}/{storeForm.slug}</span>
                      </p>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Sección: Pie de Página y Contacto */}
            <div className="card space-y-6">
              <div>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                  <MapPin size={16} className="text-[var(--accent)]" /> Pie de Página y Contacto
                </h3>
                <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Datos de contacto y ubicación para mostrar al final de tu tienda</p>
              </div>

              <div className="space-y-4 border-t border-border/40 pt-4">
                <Input
                  label="Dirección Física de la Tienda"
                  placeholder="Ej: Calle Principal #123, Ciudad"
                  value={storeForm.footer_address}
                  onChange={(e) => setStoreForm({ ...storeForm, footer_address: e.target.value })}
                  icon={MapPin}
                />

                <Input
                  label="Horario de Atención"
                  placeholder="Ej: Lunes a Sábado: 9:00 AM - 6:00 PM"
                  value={storeForm.footer_schedule}
                  onChange={(e) => setStoreForm({ ...storeForm, footer_schedule: e.target.value })}
                  icon={Clock}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Teléfono de Contacto"
                    placeholder="Ej: +53 51234567"
                    value={storeForm.footer_phone}
                    onChange={(e) => setStoreForm({ ...storeForm, footer_phone: e.target.value })}
                    icon={Phone}
                  />

                  <Input
                    label="Correo Electrónico"
                    placeholder="Ej: contacto@tienda.com"
                    type="email"
                    value={storeForm.footer_email}
                    onChange={(e) => setStoreForm({ ...storeForm, footer_email: e.target.value })}
                    icon={Mail}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Usuario de Instagram"
                    placeholder="Ej: mi_tienda"
                    value={storeForm.footer_instagram}
                    onChange={(e) => setStoreForm({ ...storeForm, footer_instagram: e.target.value })}
                    icon={InstagramIcon}
                  />

                  <Input
                    label="Usuario de Facebook"
                    placeholder="Ej: mitienda.facebook"
                    value={storeForm.footer_facebook}
                    onChange={(e) => setStoreForm({ ...storeForm, footer_facebook: e.target.value })}
                    icon={FacebookIcon}
                  />
                </div>
              </div>
            </div>

            <Button 
              type="submit" 
              className="w-full py-4 font-bold" 
              loading={updateLoading || isCheckingSlug}
              icon={Save}
              size="lg"
            >
              Guardar Tienda
            </Button>

            {catalog?.user_id === profile?.id && (
              <div className="card border-red-500/20 bg-red-500/[0.03] space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-red-500 uppercase tracking-wider flex items-center gap-2">
                      <Trash2 size={16} /> Zona de Peligro
                    </h3>
                    <p className="text-xs text-secondary mt-1 leading-relaxed">
                      Al eliminar este catálogo se borrarán permanentemente todos sus productos, categorías, secuencias y configuraciones asociadas.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  icon={Trash2}
                  onClick={() => setIsDeleteCatalogConfirmOpen(true)}
                  className="!bg-red-500/10 hover:!bg-red-500/20 !text-red-500 border-red-500/30 w-full sm:w-auto"
                >
                  Eliminar Catálogo
                </Button>
              </div>
            )}
          </form>
        )}

        {/* PESTAÑA: WHATSAPP */}
        {isPremium && activeTab === 'whatsapp' && (
          <div className="animate-in fade-in duration-300 space-y-4">
            <EvolutionConfig 
              catalogId={catalogId} 
              onConnected={() => {
                toast.success('¡WhatsApp Conectado!');
                checkStatus();
              }}
            />
          </div>
        )}

        {/* PESTAÑA: GRUPOS */}
        {isPremium && activeTab === 'groups' && (
          <div className="animate-in fade-in duration-300 space-y-6">
            {!isConnected && (
              <div className="flex items-center gap-3 p-4 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-orange-600 dark:text-orange-400">
                <AlertCircle size={18} className="flex-shrink-0" />
                <div className="text-xs">
                  <span className="font-bold">WhatsApp Desconectado:</span> No podrás vincular nuevos grupos ni sincronizar la lista de grupos activos. Por favor, ve a la pestaña de <button type="button" onClick={() => setActiveTab('whatsapp')} className="underline font-bold hover:text-orange-500">WhatsApp</button> para reconectar.
                </div>
              </div>
            )}
            <div className="card space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-bold text-primary uppercase tracking-wider">Gestión de Grupos</h3>
                  <p className="text-[10px] text-secondary uppercase tracking-widest mt-0.5">Grupos de WhatsApp vinculados</p>
                </div>
                <Button 
                  variant="secondary" 
                  size="sm" 
                  icon={Users}
                  onClick={() => setIsLinkGroupOpen(true)}
                  className="bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 border-transparent text-xs"
                >
                  Vincular Grupos
                </Button>
              </div>

              {/* Presets Rápidos */}
              {linkedGroups.length > 0 && (
                <div className="bg-surface-hover/30 p-4 rounded-2xl border border-border/40 space-y-2 mt-4">
                  <label className="text-[10px] font-bold text-secondary uppercase tracking-wider block">Accesos Rápidos (Presets)</label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[1, 2, 3].map(num => {
                      const hasData = presets[num] && presets[num].length > 0;
                      return (
                        <button
                          key={num}
                          type="button"
                          onPointerDown={(e) => handlePresetPointerDown(e, num)}
                          onPointerUp={() => handlePresetPointerUp(num)}
                          onPointerCancel={() => handlePresetPointerCancel(num)}
                          onPointerLeave={() => handlePresetPointerCancel(num)}
                          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all select-none active:scale-95 border ${
                            hasData 
                              ? 'bg-[var(--accent)]/10 text-[var(--accent)] border-[var(--accent)]/30 hover:bg-[var(--accent)]/20' 
                              : 'bg-surface border-dashed border-border text-secondary hover:text-primary hover:border-white/20'
                          }`}
                        >
                          {hasData ? <Zap size={12} className="text-[var(--accent)]" /> : <ZapOff size={12} className="opacity-50" />}
                          <span>G{num}</span>
                          {hasData && (
                            <span className="ml-1 text-[9px] bg-[var(--accent)]/20 px-2 py-0.5 rounded-full font-bold">
                              {presets[num].length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[9px] text-secondary opacity-60 block mt-1">
                    * Clic para aplicar preset. Mantén presionado (1.2s) para guardar los grupos activos de hoy.
                  </span>
                </div>
              )}

              {/* Lista de Grupos */}
              {groupsLoading ? (
                <div className="space-y-3">
                  {[1, 2].map(i => (
                    <div key={i} className="flex justify-between items-center bg-surface-hover/20 p-4 rounded-xl border border-border/40">
                      <Skeleton className="h-10 w-44" />
                      <Skeleton className="h-6 w-10" />
                    </div>
                  ))}
                </div>
              ) : linkedGroups.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="Sin grupos vinculados"
                  description="Vincula los grupos de WhatsApp donde deseas enviar este catálogo."
                  actionLabel="Vincular primer grupo"
                  onAction={() => setIsLinkGroupOpen(true)}
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 mt-4">
                  {linkedGroups.map(group => (
                    <GroupCard
                      key={group.id}
                      group={group}
                      onUnlink={() => setGroupUnlinkId(group.id)}
                      onToggle={toggleGroupStatus}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PESTAÑA: AUTOMATIZACIÓN Y COLAS */}
        {isPremium && activeTab === 'automation' && (
          <div className="animate-in fade-in duration-300 space-y-6">
            {!isConnected && (
              <div className="flex items-center gap-3 p-4 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-orange-600 dark:text-orange-400">
                <AlertCircle size={18} className="flex-shrink-0" />
                <div className="text-xs">
                  <span className="font-bold">WhatsApp Desconectado:</span> Los envíos programados no se realizarán mientras WhatsApp esté desconectado. Por favor, ve a la pestaña de <button type="button" onClick={() => setActiveTab('whatsapp')} className="underline font-bold hover:text-orange-500">WhatsApp</button> para reconectar.
                </div>
              </div>
            )}
            
            {/* Ajustes de Automatización */}
            <div className="card space-y-6">
              <div>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                  <Zap size={16} className="text-yellow-500" /> Ajustes de Automatización
                </h3>
                <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Configuración de envíos automáticos</p>
              </div>

              <div className="space-y-4 border-t border-border/40 pt-4">
                <Switch
                  label="Envío de Secuencia Diaria"
                  subtitle="Dispara todos los mensajes de secuencia a la hora fijada"
                  checked={storeForm.is_sequence_scheduled}
                  onChange={(checked) => setStoreForm({ ...storeForm, is_sequence_scheduled: checked })}
                />

                <Switch
                  label="Mensajes Individuales"
                  subtitle="Permite el envío programado de mensajes sueltos"
                  checked={storeForm.is_individual_scheduled}
                  onChange={(checked) => setStoreForm({ ...storeForm, is_individual_scheduled: checked })}
                />

                {(storeForm.is_sequence_scheduled || storeForm.is_individual_scheduled) && (
                  <div className="pt-2 animate-in fade-in slide-in-from-top-2 duration-300">
                    <Input
                      label="Hora de Inicio Diaria"
                      type="time"
                      value={storeForm.sequence_start_time}
                      onChange={(e) => setStoreForm({ ...storeForm, sequence_start_time: e.target.value })}
                      icon={Clock}
                    />
                  </div>
                )}

                <Button 
                  onClick={handleSaveAutomation} 
                  loading={updateLoading} 
                  className="w-full mt-4 font-bold"
                  size="sm"
                >
                  Guardar Horarios
                </Button>

                {storeForm.is_sequence_scheduled && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={Clock}
                    onClick={() => setIsScheduleModalOpen(true)}
                    className="w-full"
                  >
                    Configurar Múltiples Horarios ({(catalog?.sequence_schedules || []).filter((s: any) => s.enabled).length} activos)
                  </Button>
                )}
              </div>
            </div>

            {/* Publicaciones Periódicas (Mensajes Individuales) */}
            <div className="card space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-border/40 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-primary uppercase tracking-wider">
                    Publicaciones Periódicas
                  </h3>
                  <p className="text-[10px] text-secondary uppercase tracking-widest mt-0.5">
                    Mensajes individuales programados por horario o intervalo
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setEditingMessage(null);
                    setIsMessageModalOpen(true);
                  }}
                >
                  Nueva
                </Button>
              </div>

              {!storeForm.is_individual_scheduled && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-500">
                  Activa el interruptor <strong>Mensajes Individuales</strong> arriba y guarda los ajustes para que estas publicaciones se envíen automáticamente según su programación.
                </div>
              )}

              {(() => {
                const periodicMessages = messages.filter((m) => m.is_individual && !m.is_sequence);
                if (periodicMessages.length === 0) {
                  return (
                    <div className="p-6 text-center bg-surface-hover/10 rounded-2xl border border-dashed border-border/80 space-y-2">
                      <p className="text-xs font-bold text-primary">Sin publicaciones periódicas</p>
                      <p className="text-[11px] text-secondary">
                        Crea mensajes con texto o imagen y prográmalos por intervalos (ej. cada 60 min) u horarios fijos del día para los grupos vinculados.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-2.5">
                    {periodicMessages.map((msg) => {
                      const scheduleLabel =
                        msg.schedule_type === 'interval' && msg.schedule_interval
                          ? `Cada ${
                              msg.schedule_interval >= 60
                                ? `${msg.schedule_interval / 60} ${msg.schedule_interval / 60 === 1 ? 'hora' : 'horas'}`
                                : `${msg.schedule_interval} min`
                            }`
                          : msg.fixed_schedules && msg.fixed_schedules.length > 0
                          ? `Horarios: ${msg.fixed_schedules.map((s) => s.time).join(', ')}`
                          : msg.scheduled_time
                          ? `Horario: ${msg.scheduled_time}`
                          : 'Solo envío manual';

                      return (
                        <div
                          key={msg.id}
                          className="p-3.5 rounded-2xl bg-surface-hover/20 border border-border/40 flex items-start justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            {msg.image_url && (
                              <img
                                src={msg.image_url}
                                alt={msg.name}
                                className="w-11 h-11 rounded-xl object-cover border border-border flex-shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-primary truncate">{msg.name}</p>
                              <p className="text-[11px] text-secondary line-clamp-2 mt-0.5">
                                {msg.content || 'Sin contenido'}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1.5 text-[10px] font-bold text-accent">
                                <Clock size={11} />
                                <span>{scheduleLabel}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => sendSingleMessage(msg)}
                              disabled={!isConnected || sendingIds.has(`msg_${msg.id}`)}
                              className="p-2 rounded-xl text-secondary hover:text-accent hover:bg-accent/10 transition-colors disabled:opacity-40"
                              title="Enviar ahora a los grupos activos"
                            >
                              <Send size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessage(msg);
                                setIsMessageModalOpen(true);
                              }}
                              className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-surface-hover transition-colors"
                              title="Editar publicación"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setMessageToDeleteId(msg.id)}
                              className="p-2 rounded-xl text-secondary hover:text-red-500 hover:bg-red-500/10 transition-colors"
                              title="Eliminar publicación"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Acciones Rápidas del Motor de Envío */}
            <div className="card space-y-4">
              <h3 className="text-sm font-bold text-primary uppercase tracking-wider">Acciones de Secuencia</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={randomizeSequenceSchedules}
                  className="flex flex-col items-center justify-center gap-2 p-4 bg-surface-hover/20 hover:bg-surface border border-border/40 rounded-2xl text-secondary hover:text-primary transition-all active:scale-95 group text-center"
                >
                  <Clock size={20} className="text-yellow-500 group-hover:rotate-12 transition-transform" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Aleatorizar Horarios</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsRestoreConfirmOpen(true)}
                  className="flex flex-col items-center justify-center gap-2 p-4 bg-surface-hover/20 hover:bg-surface border border-border/40 rounded-2xl text-secondary hover:text-primary transition-all active:scale-95 group text-center"
                >
                  <RotateCcw size={20} className="text-blue-500 group-hover:-rotate-45 transition-transform" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Mensajes Predeterminados</span>
                </button>
              </div>
            </div>

            {/* Cola de Envíos */}
            <div className="card space-y-4">
              <div className="flex justify-between items-center border-b border-border/40 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                    <Clock size={16} className="text-orange-400" /> Cola de Envíos
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[9px] bg-orange-500/10 text-orange-400 font-bold px-2 py-0.5 rounded-full">Pendientes: {queueStats.pending}</span>
                    {queueStats.error > 0 && (
                      <span className="text-[9px] bg-red-500/10 text-red-400 font-bold px-2 py-0.5 rounded-full">Errores: {queueStats.error}</span>
                    )}
                  </div>
                </div>
                {queueItems.length > 0 && (
                  <button
                    onClick={() => setIsClearQueueConfirmOpen(true)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-500/20 text-red-400 hover:bg-red-500/10 active:scale-95 text-[10px] font-bold uppercase tracking-wider transition-all"
                  >
                    <Trash2 size={12} /> Limpiar Cola
                  </button>
                )}
              </div>

              {isQueueLoading ? (
                <div className="space-y-2">
                  {[1, 2].map(i => <Skeleton key={i} className="h-12 w-full" />)}
                </div>
              ) : queueItems.length === 0 ? (
                <div className="p-8 text-center bg-surface-hover/10 rounded-2xl border border-dashed border-border/80">
                  <CheckCircle2 size={28} className="text-green-500 mx-auto mb-2" />
                  <p className="text-xs text-primary font-bold">Cola vacía</p>
                  <p className="text-[10px] text-secondary mt-1">No hay envíos pendientes programados para este catálogo.</p>
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {queueItems.map((item) => (
                    <div key={item.id} className="flex justify-between items-center p-3 bg-surface-hover/20 rounded-xl border border-border/40 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-primary truncate">{item.name || 'Mensaje de Secuencia'}</p>
                        <p className="text-[9px] text-secondary truncate mt-0.5">Destinatario: {item.recipient || 'Grupo vinculado'}</p>
                      </div>
                      <div className="text-right flex-shrink-0 ml-4">
                        <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          item.status === 'error' ? 'bg-red-500/10 text-red-400' : 'bg-orange-500/10 text-orange-400'
                        }`}>
                          {item.status === 'error' ? 'Error' : 'Pendiente'}
                        </span>
                        <p className="text-[9px] text-secondary mt-1">
                          {item.scheduled_at ? new Date(item.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Hora fijada'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* PESTAÑA: PLANTILLAS */}
        {activeTab === 'templates' && (
          <form onSubmit={handleSaveTemplates} className="space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col gap-3 px-1">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider">Configuración Visual</h3>
                <span className="text-[10px] text-secondary uppercase tracking-widest bg-surface-hover px-2 py-1 rounded-full">Desliza para ver más</span>
              </div>
              
              <div className="flex gap-2 p-1 overflow-x-auto [&::-webkit-scrollbar]:hidden">
                {[
                  { id: 'normal', label: 'Normal', border: 'border-[var(--accent)]/50', text: 'text-[var(--accent)]' },
                  { id: 'compartir', label: 'Compartir', border: 'border-pink-500/50', text: 'text-pink-400' },
                  { id: 'compartir-multiple', label: 'Compartir múltiple', border: 'border-cyan-500/50', text: 'text-cyan-400' },
                  { id: 'nuevo', label: 'Nuevo', border: 'border-blue-500/50', text: 'text-blue-400' },
                  { id: 'agotado', label: 'Agotados', border: 'border-orange-500/50', text: 'text-orange-400' },
                  { id: 'disponible', label: 'Disponible', border: 'border-purple-500/50', text: 'text-purple-400' }
                ].map(menuItem => (
                  <button
                    key={menuItem.id}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(`template-${menuItem.id}`);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest border bg-surface-hover whitespace-nowrap transition-all active:scale-95 ${menuItem.border} ${menuItem.text}`}
                  >
                    {menuItem.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-4 px-1 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }}>
              
              <TemplateSection 
                id="normal"
                label="Normal"
                classes={{ 
                  text: 'text-[var(--accent)]', 
                  border: 'border-[var(--accent)]/20',
                  hoverText: 'hover:text-[var(--accent)]',
                  hoverBorder: 'hover:border-[var(--accent)]/30',
                  hoverBg: 'hover:bg-[var(--accent)]/10'
                }}
                value={templatesForm.plantilla}
                onChange={(val) => setTemplatesForm({ ...templatesForm, plantilla: val })}
                info="Esta plantilla se usará para cada producto en el catálogo principal."
                helperText="Se envía cuando muestras los productos del catálogo."
                tagPrefix="_p"
                sectionRef={plantillaRef}
                tags={['{product_name}', '{product_description}', '{product_price}', '{product_currency}', '{product_url}', '{catalog_name}', '{products_list}', '{contact_number}', '{store_url}']}
              />

              <TemplateSection 
                id="compartir"
                label="Compartir"
                classes={{ 
                  text: 'text-pink-500', 
                  border: 'border-pink-500/20',
                  hoverText: 'hover:text-pink-500',
                  hoverBorder: 'hover:border-pink-500/30',
                  hoverBg: 'hover:bg-pink-500/10'
                }}
                value={templatesForm.share_template}
                onChange={(val) => setTemplatesForm({ ...templatesForm, share_template: val })}
                info="Esta plantilla se usará al compartir un producto individual. El enlace solo se incluye si agregas las etiquetas {product_url} o {store_url}."
                helperText="Plantilla personalizada para compartir productos individualmente."
                tagPrefix="_s"
                sectionRef={shareRef}
              />

              <TemplateSection 
                id="compartir-multiple"
                label="Compartir múltiple"
                classes={{ 
                  text: 'text-cyan-500', 
                  border: 'border-cyan-500/20',
                  hoverText: 'hover:text-cyan-500',
                  hoverBorder: 'hover:border-cyan-500/30',
                  hoverBg: 'hover:bg-cyan-500/10'
                }}
                value={templatesForm.multi_share_template}
                onChange={(val) => setTemplatesForm({ ...templatesForm, multi_share_template: val })}
                info="Esta plantilla se usará al compartir varios productos seleccionados a la vez desde el catálogo. Si seleccionas solo 1 producto, se usará la plantilla Compartir."
                helperText="Plantilla para compartir múltiples productos sin repetir encabezados ni despedidas."
                tagPrefix="_ms"
                sectionRef={multiShareRef}
                tags={['{products_list}', '{products_count}', '{catalog_name}', '{contact_number}', '{store_url}']}
              />

              <TemplateSection 
                id="nuevo"
                label="Nuevo"
                classes={{ 
                  text: 'text-blue-500', 
                  border: 'border-blue-500/20',
                  hoverText: 'hover:text-blue-500',
                  hoverBorder: 'hover:border-blue-500/30',
                  hoverBg: 'hover:bg-blue-500/10'
                }}
                value={templatesForm.new_product_template}
                onChange={(val) => setTemplatesForm({ ...templatesForm, new_product_template: val })}
                info="Se envía para notificar el ingreso de un nuevo producto."
                helperText="Notificación de nuevo ingreso."
                tagPrefix="_n"
                sectionRef={newRef}
              />

              <TemplateSection 
                id="agotado"
                label="Agotados"
                classes={{ 
                  text: 'text-orange-500', 
                  border: 'border-orange-500/20',
                  hoverText: 'hover:text-orange-500',
                  hoverBorder: 'hover:border-orange-500/30',
                  hoverBg: 'hover:bg-orange-500/10'
                }}
                value={templatesForm.out_of_stock_template}
                onChange={(val) => setTemplatesForm({ ...templatesForm, out_of_stock_template: val })}
                info="Se envía para notificar que un producto está agotado."
                helperText="Aviso de stock agotado."
                tagPrefix="_o"
                sectionRef={outOfStockRef}
              />

              <TemplateSection 
                id="disponible"
                label="Disponible"
                classes={{ 
                  text: 'text-purple-500', 
                  border: 'border-purple-500/20',
                  hoverText: 'hover:text-purple-400',
                  hoverBorder: 'hover:border-purple-500/30',
                  hoverBg: 'hover:bg-purple-500/10'
                }}
                value={templatesForm.available_template}
                onChange={(val) => setTemplatesForm({ ...templatesForm, available_template: val })}
                info="Se envía para notificar que el producto vuelve a estar disponible."
                helperText="Aviso de stock disponible."
                tagPrefix="_av"
                sectionRef={availableRef}
              />

            </div>

            <Button 
              type="submit" 
              className="w-full py-4 font-bold animate-in duration-500" 
              loading={updateLoading}
              icon={Save}
              size="lg"
            >
              Guardar Plantillas
            </Button>
          </form>
        )}

        {/* PESTAÑA: AFILIADOS Y COMISIONES */}
        {activeTab === 'affiliates' && (
          <form onSubmit={handleSaveAffiliates} className="space-y-6 animate-in fade-in duration-300">
            <div className="card space-y-5 border-border">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Coins size={18} className="text-accent" />
                  <h3 className="font-bold text-primary text-sm uppercase tracking-wider">
                    Sistema de Afiliados y Comisiones
                  </h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsCommissionsModalOpen(true)}
                  className="text-xs font-bold text-accent border-accent/30 hover:bg-accent/10"
                >
                  Ver Comisiones Registradas
                </Button>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-surface-hover rounded-xl border border-border">
                <div>
                  <h4 className="font-bold text-xs text-primary">Habilitar Programa de Afiliados</h4>
                  <p className="text-[11px] text-secondary mt-0.5">
                    Permite que usuarios registrados compartan productos y ganen comisiones cuando se concreten ventas.
                  </p>
                </div>
                <Switch
                  checked={affiliatesForm.enable_affiliates}
                  onChange={handleToggleAffiliates}
                />
              </div>

              {affiliatesForm.enable_affiliates && (
                <div className="space-y-4 pt-2 border-t border-border">
                  <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-xl space-y-1">
                    <p className="text-xs font-bold text-blue-400">💡 Comisión individual por producto</p>
                    <p className="text-[11px] text-secondary leading-relaxed">
                      Cada producto define su propia comisión (en CUP o USD) al crearlo o editarlo. La comisión se paga de tu margen de venta y <strong className="text-primary">no se suma al precio final del comprador</strong>.
                    </p>
                  </div>

                  <div className="space-y-3 pt-2">
                    <h5 className="text-[10px] font-bold text-secondary uppercase tracking-wider">
                      Montos Mínimos de Retiro / Liquidación (Opcional)
                    </h5>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-secondary uppercase tracking-wider block mb-1">
                          Mínimo en CUP
                        </label>
                        <Input
                          type="number"
                          min={0}
                          step={50}
                          value={affiliatesForm.min_payout_amount_cup || ''}
                          onChange={(e) => setAffiliatesForm(prev => ({ ...prev, min_payout_amount_cup: parseFloat(e.target.value) || 0 }))}
                          placeholder="Ej: 1000 CUP"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-secondary uppercase tracking-wider block mb-1">
                          Mínimo en USD
                        </label>
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          value={affiliatesForm.min_payout_amount_usd || ''}
                          onChange={(e) => setAffiliatesForm(prev => ({ ...prev, min_payout_amount_usd: parseFloat(e.target.value) || 0 }))}
                          placeholder="Ej: 10 USD"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-secondary leading-relaxed">
                      El promotor solo podrá cobrar o liquidar cuando alcance estos montos mínimos acumulados en la moneda respectiva.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Gestión de Afiliados y Solicitudes */}
            {affiliatesForm.enable_affiliates && (
              <div className="card space-y-4 border-border p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
                  <div className="flex items-center gap-2">
                    <Users size={18} className="text-accent" />
                    <div>
                      <h3 className="font-bold text-primary text-sm uppercase tracking-wider">
                        Afiliados y Solicitudes de Promotores
                      </h3>
                      <p className="text-[11px] text-secondary mt-0.5">
                        Aprueba quién puede promocionar tu catálogo y ganar comisiones por ventas.
                      </p>
                    </div>
                  </div>
                  {/* Badge de solicitudes pendientes */}
                  {catalogAffiliates.filter(a => a.status === 'pending').length > 0 && (
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-500 border border-amber-500/30 w-fit">
                      {catalogAffiliates.filter(a => a.status === 'pending').length} por aprobar
                    </span>
                  )}
                </div>

                {/* Formulario rápido para afiliar por teléfono */}
                <div className="p-3 bg-surface-hover/70 rounded-xl border border-border/80 space-y-2">
                  <span className="text-[11px] font-bold text-primary block">
                    Invitar o Aprobar Afiliado Directamente
                  </span>
                  <div className="flex gap-2">
                    <Input
                      type="tel"
                      value={affiliatePhoneInput}
                      onChange={(e) => setAffiliatePhoneInput(e.target.value)}
                      placeholder="Teléfono (ej: +5351234567)"
                      className="!h-9 !text-xs font-mono"
                    />
                    <Button
                      type="button"
                      size="md"
                      icon={UserPlus}
                      loading={addingAffiliateLoading}
                      disabled={!affiliatePhoneInput.trim()}
                      onClick={async () => {
                        if (!catalogId || !affiliatePhoneInput.trim()) return;
                        setAddingAffiliateLoading(true);
                        const ok = await addAffiliateByPhone(catalogId, affiliatePhoneInput.trim());
                        if (ok) setAffiliatePhoneInput('');
                        setAddingAffiliateLoading(false);
                      }}
                      className="whitespace-nowrap h-9 px-3"
                    >
                      Agregar
                    </Button>
                  </div>
                </div>

                {/* Filtros de Estado */}
                <div className="flex gap-1.5 p-1 bg-surface-hover rounded-xl border border-border text-xs">
                  {[
                    { key: 'all', label: 'Todos' },
                    { key: 'pending', label: 'Solicitudes' },
                    { key: 'approved', label: 'Aprobados' },
                    { key: 'rejected', label: 'Rechazados' },
                  ].map((tab) => {
                    const count = tab.key === 'all' 
                      ? catalogAffiliates.length 
                      : catalogAffiliates.filter(a => a.status === tab.key).length;
                    const isActive = affiliateTabFilter === tab.key;
                    return (
                      <button
                        type="button"
                        key={tab.key}
                        onClick={() => setAffiliateTabFilter(tab.key as any)}
                        className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-[11px] transition-all flex items-center justify-center gap-1 ${
                          isActive 
                            ? 'bg-accent text-accent-foreground shadow-sm' 
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="text-[9px] opacity-75">({count})</span>
                      </button>
                    );
                  })}
                </div>

                {/* Lista de afiliados */}
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {affiliatesLoading ? (
                    <div className="text-center py-8 text-secondary text-xs animate-pulse">
                      Cargando afiliados...
                    </div>
                  ) : catalogAffiliates.filter(a => affiliateTabFilter === 'all' || a.status === affiliateTabFilter).length === 0 ? (
                    <div className="text-center py-8 text-secondary text-xs">
                      No hay registros en esta sección.
                    </div>
                  ) : (
                    catalogAffiliates
                      .filter(a => affiliateTabFilter === 'all' || a.status === affiliateTabFilter)
                      .map((aff) => {
                        const statusBadge = {
                          pending: { label: 'Solicitud Pendiente', cls: 'bg-amber-500/15 text-amber-500 border-amber-500/30' },
                          approved: { label: 'Afiliado Aprobado', cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
                          rejected: { label: 'Rechazado', cls: 'bg-rose-500/15 text-rose-500 border-rose-500/30' },
                        }[aff.status];

                        return (
                          <div
                            key={aff.id}
                            className="p-3 bg-surface border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-primary truncate">
                                  {aff.user?.full_name || 'Usuario'}
                                </span>
                                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${statusBadge.cls}`}>
                                  {statusBadge.label}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary mt-1">
                                {aff.user?.phone && (
                                  <span className="flex items-center gap-1 font-mono">
                                    <Phone size={11} /> {aff.user.phone}
                                  </span>
                                )}
                                {aff.user?.referral_code && (
                                  <span className="text-[10px] bg-surface-hover px-1.5 py-0.5 rounded font-mono">
                                    Cod: {aff.user.referral_code}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Acciones del Dueño */}
                            <div className="flex items-center gap-1.5 self-end sm:self-auto">
                              {aff.status === 'pending' && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => updateAffiliateStatus(aff.id, 'approved')}
                                    className="h-7 px-2 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                                  >
                                    <CheckCircle2 size={12} className="mr-1" /> Aprobar
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => updateAffiliateStatus(aff.id, 'rejected')}
                                    className="h-7 px-2 text-[11px] font-bold text-rose-500 hover:bg-rose-500/10"
                                  >
                                    Rechazar
                                  </Button>
                                </>
                              )}

                              {aff.status === 'approved' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => removeAffiliate(aff.id)}
                                  className="h-7 px-2 text-[11px] font-bold text-rose-500 hover:bg-rose-500/10"
                                  title="Desvincular afiliado"
                                >
                                  <UserMinus size={13} className="mr-1" /> Desvincular
                                </Button>
                              )}

                              {aff.status === 'rejected' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => updateAffiliateStatus(aff.id, 'approved')}
                                  className="h-7 px-2 text-[11px] font-bold text-blue-500 hover:bg-blue-500/10"
                                >
                                  Reconsiderar y Aprobar
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              icon={Save}
              loading={savingAffiliates}
              className="w-full py-4 font-bold"
            >
              Guardar Configuración de Afiliados
            </Button>
          </form>
        )}

        {/* PESTAÑA: HISTORIAL */}
        {isPremium && activeTab === 'history' && (
          <HistoryTabContent catalogId={catalogId!} />
        )}

        {/* PESTAÑA: MIEMBROS */}
        {activeTab === 'members' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Sección: Colaboradores del Catálogo */}
            <div className="card p-5 space-y-4 border-border">
              <div className="flex items-center gap-2 pb-3 border-b border-border">
                <Shield size={18} className="text-accent" />
                <h3 className="font-bold text-primary text-sm uppercase tracking-wider">Miembros Colaboradores</h3>
              </div>
              <p className="text-secondary text-xs">
                Los colaboradores pueden agregar, editar y eliminar productos en este catálogo, además de compartirlo en sus propios perfiles.
              </p>

              {/* Formulario de invitación de colaboradores */}
              <form 
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const phoneInput = form.elements.namedItem('collabPhone') as HTMLInputElement;
                  let phone = phoneInput.value.trim();
                  if (!phone) return;
                  
                  // Si tiene 8 dígitos (ej. móvil en Cuba), agregar prefijo +53
                  const digits = phone.replace(/\D/g, '');
                  if (digits.length === 8) {
                    phone = '+53' + digits;
                  }
                  
                  const success = await inviteMember(catalogId!, phone);
                  if (success) phoneInput.value = '';
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-secondary">+</span>
                  <input
                    name="collabPhone"
                    type="tel"
                    placeholder="Teléfono del colaborador (ej. 54911...)"
                    className="w-full bg-background border border-border rounded-xl h-10 pl-6 pr-3 text-xs focus:border-accent focus:outline-none transition-colors text-primary"
                    required
                  />
                </div>
                <Button type="submit" size="sm" className="h-10 px-4 flex-shrink-0">
                  Invitar
                </Button>
              </form>

              {/* Lista de colaboradores */}
              <div className="space-y-2 pt-2">
                {members.length === 0 ? (
                  <p className="text-[10px] text-secondary italic text-center py-2">No hay colaboradores añadidos aún.</p>
                ) : (
                  members.map((member: any) => (
                    <div key={member.id} className="flex justify-between items-center bg-background border border-border p-3 rounded-xl animate-in fade-in duration-200">
                      <div className="min-w-0 flex-1 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-primary text-xs truncate">
                            {member.user_profile?.full_name || `+${member.invited_phone}`}
                          </span>
                          {member.user_profile?.full_name && (
                            <span className="text-[9px] text-secondary font-mono">+{member.invited_phone}</span>
                          )}
                        </div>
                        <span className={`inline-block text-[8px] font-black uppercase tracking-wider mt-1 px-1.5 py-0.5 rounded ${
                          member.status === 'accepted' 
                            ? 'bg-green-500/10 text-green-500 border border-green-500/20' 
                            : member.status === 'rejected'
                            ? 'bg-red-500/10 text-red-500 border border-red-500/20'
                            : 'bg-yellow-500/10 text-yellow-500 border border-yellow-500/20'
                        }`}>
                          {member.status === 'accepted' ? 'Aceptado' : member.status === 'rejected' ? 'Rechazado' : 'Pendiente'}
                        </span>
                      </div>
                      <button 
                        type="button"
                        onClick={() => removeMember(catalogId!, member.id)}
                        className="p-1.5 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors flex-shrink-0"
                        title="Eliminar miembro"
                      >
                        <UserMinus size={16} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Sección: Invitar Seguidores */}
            <div className="card p-5 space-y-4 border-border">
              <div className="flex items-center gap-2 pb-3 border-b border-border">
                <Users size={18} className="text-accent" />
                <h3 className="font-bold text-primary text-sm uppercase tracking-wider">Invitar Seguidores</h3>
              </div>
              <p className="text-secondary text-xs">
                Envía una invitación para que otros usuarios sigan tu catálogo. Recibirán la solicitud en su bandeja de catálogos seguidos.
              </p>

              <form 
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const phoneInput = form.elements.namedItem('followerPhone') as HTMLInputElement;
                  let phone = phoneInput.value.trim();
                  if (!phone) return;
                  
                  // Si tiene 8 dígitos (ej. móvil en Cuba), agregar prefijo +53
                  const digits = phone.replace(/\D/g, '');
                  if (digits.length === 8) {
                    phone = '+53' + digits;
                  }
                  
                  const success = await inviteFollower(catalogId!, phone);
                  if (success) phoneInput.value = '';
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-secondary">+</span>
                  <input
                    name="followerPhone"
                    type="tel"
                    placeholder="Teléfono del seguidor (ej. 54911...)"
                    className="w-full bg-background border border-border rounded-xl h-10 pl-6 pr-3 text-xs focus:border-accent focus:outline-none transition-colors text-primary"
                    required
                  />
                </div>
                <Button type="submit" size="sm" className="h-10 px-4 flex-shrink-0">
                  Enviar Invitación
                </Button>
              </form>
            </div>
          </div>
        )}

      </div>
      )}

      {/* MODALES REUTILIZADOS */}

      {/* Modal Vincular Grupos */}
      <LinkGroupsModal
        isOpen={isLinkGroupOpen}
        onClose={() => setIsLinkGroupOpen(false)}
        availableGroups={availableGroups}
        onFetch={fetchAvailableGroups}
        onLink={linkGroup}
        loading={groupsLoading}
        error={groupsError}
      />

      {/* Confirmar Desvincular Grupo */}
      <ConfirmDialog
        isOpen={!!groupUnlinkId}
        title="Desvincular Grupo"
        message="¿Estás seguro de que deseas desvincular este grupo? No se enviarán mensajes automáticos aquí."
        onConfirm={async () => {
          if (groupUnlinkId) {
            await unlinkGroup(groupUnlinkId);
            setGroupUnlinkId(null);
            getLinkedGroups();
          }
        }}
        onClose={() => setGroupUnlinkId(null)}
      />

      {/* Confirmar Limpiar Cola */}
      <ConfirmDialog
        isOpen={isClearQueueConfirmOpen}
        title="Limpiar Cola de Envíos"
        message="¿Estás seguro de que deseas eliminar todos los mensajes pendientes y con error en la cola? Esta acción no se puede deshacer."
        confirmLabel="Limpiar Cola"
        onConfirm={handleClearQueue}
        onClose={() => setIsClearQueueConfirmOpen(false)}
        loading={isClearingQueue}
      />

      {/* Confirmar Restaurar Mensajes */}
      <ConfirmDialog
        isOpen={isRestoreConfirmOpen}
        title="Restaurar Mensajes"
        message="Esta acción eliminará todos los mensajes actuales del catálogo y restablecerá la secuencia de mensajes predeterminada. ¿Deseas continuar?"
        confirmLabel="Restaurar"
        onConfirm={restoreDefaultMessages}
        onClose={() => setIsRestoreConfirmOpen(false)}
      />

      {/* Modal Tasa de Cambio */}
      {catalog && (
        <ExchangeRatesModal
          isOpen={isExchangeRatesOpen}
          onClose={() => setIsExchangeRatesOpen(false)}
          initialUsdToCup={catalog.usd_to_cup_rate || 1.0}
          initialCupToUsd={catalog.cup_to_usd_rate || 1.0}
          onSave={updateExchangeRates}
        />
      )}

      {/* Modal de Comisiones del Catálogo */}
      <CatalogCommissionsModal
        isOpen={isCommissionsModalOpen}
        onClose={() => setIsCommissionsModalOpen(false)}
        catalogId={catalogId!}
        catalogName={catalog?.name || ''}
      />

      {/* Confirmar Eliminar Catálogo */}
      <ConfirmDialog
        isOpen={isDeleteCatalogConfirmOpen}
        title="Eliminar Catálogo"
        message="¿Estás seguro de que deseas eliminar este catálogo? Todos los productos, mensajes y secuencias asociadas se perderán permanentemente."
        confirmLabel="Eliminar Catálogo"
        loading={updateLoading}
        onConfirm={async () => {
          if (!catalogId) return;
          const deleted = await deleteCatalog(catalogId);
          setIsDeleteCatalogConfirmOpen(false);
          if (deleted) {
            navigate('/catalogs');
          }
        }}
        onClose={() => setIsDeleteCatalogConfirmOpen(false)}
      />

      {/* Modal Vincular con Nemu */}
      <NemuImportModal
        isOpen={isNemuImportOpen}
        onClose={() => setIsNemuImportOpen(false)}
        catalogId={catalogId!}
        onSuccess={() => loadCatalog()}
      />

      {/* Modal Horarios de Secuencia */}
      <ScheduleSequenceModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        schedules={catalog?.sequence_schedules || []}
        onSave={handleSaveSchedules}
      />

      {/* Modal Crear / Editar Publicación Periódica */}
      <MessageFormModal
        isOpen={isMessageModalOpen}
        onClose={() => {
          setIsMessageModalOpen(false);
          setEditingMessage(null);
        }}
        onSave={async (form, id, file) => Boolean(await saveMessage(form, id, file))}
        message={editingMessage}
        loading={messagesLoading}
      />

      {/* Confirmar Eliminar Publicación Periódica */}
      <ConfirmDialog
        isOpen={!!messageToDeleteId}
        title="Eliminar Publicación"
        message="¿Estás seguro de que deseas eliminar esta publicación periódica?"
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (messageToDeleteId) {
            await deleteMessage(messageToDeleteId);
            setMessageToDeleteId(null);
          }
        }}
        onClose={() => setMessageToDeleteId(null)}
      />

    </div>
  );
};
