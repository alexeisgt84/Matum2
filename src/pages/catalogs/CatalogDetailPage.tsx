import { CatalogCommissionsModal } from '../../components/catalogs/CatalogCommissionsModal';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { categorizeUncategorizedProducts } from '../../lib/aiService';
import { isOffline, saveCatalogToCache, getCatalogFromCache } from '../../lib/offlineCache';
import { useAuthStore } from '../../store/authStore';
import { useShareStore } from '../../store/shareStore';
import { useSystemSettings } from '../../hooks/useSystemSettings';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { 
  Package, 
  Users, 
  MessageSquare, 
  Plus, 
  Edit3, 
  Trash2, 
  Zap, 
  Clock, 
  GripVertical, 
  Settings, 
  Smartphone,
  ChevronLeft,
  Send,
  RotateCcw,
  AlertCircle,
  Check,
  CheckCircle,
  ArrowUpDown,
  SortAsc,
  SortDesc,
  Search,
  PackageX,
  PackageCheck,
  Tag,
  Share2,
  ShoppingBag,
  Layout,
  X,
  ZapOff,
  Globe,
  Coins,
  FolderHeart,
  Eye,
  EyeOff,
  Sparkles,
  Link2Off,
  Star,
  ShieldAlert,
  Layers,
  ChevronDown,
  ChevronRight,
  Folder,
  ArrowUp,
  ArrowDown,
  Megaphone
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { shareContent } from '../../lib/share';
import {
  formatMultiProductShareText,
  formatProductShareText,
  getProductSharePriceInfo,
  shareTemplateUsesProductUrl,
} from '../../lib/shareTemplate';
import { getOrCreateShortLink } from '../../lib/shortLinks';
import { getAppBaseUrl } from '../../lib/urlHelper';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { EmptyState } from '../../components/ui/EmptyState';
import { useProducts } from '../../hooks/useProducts';
import { useMessages } from '../../hooks/useMessages';
import { useWhatsAppGroups } from '../../hooks/useWhatsAppGroups';
import { useSendingEngine } from '../../hooks/useSendingEngine';
import { usePlanLimits } from '../../hooks/usePlanLimits';
import { ProductCard } from '../../components/products/ProductCard';
import { ProductFormModal } from '../../components/products/ProductFormModal';
import { SwipeableShareBanner } from '../../components/products/SwipeableShareBanner';
import { NemuImportModal } from '../../components/catalogs/NemuImportModal';
import { MessageCard } from '../../components/messages/MessageCard';
import { MessageFormModal } from '../../components/messages/MessageFormModal';
import { GroupCard } from '../../components/groups/GroupCard';
import { LinkGroupsModal } from '../../components/groups/LinkGroupsModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { UpgradeModal } from '../../components/ui/UpgradeModal';
import { Modal } from '../../components/ui/Modal';
import { ExchangeRatesModal } from '../../components/catalogs/ExchangeRatesModal';
import { Switch } from '../../components/ui/Switch';
import { EvolutionConfig } from '../../components/profile/EvolutionConfig';
import { useHeader } from '../../lib/HeaderContext';
import { useCategories } from '../../hooks/useCategories';
import { ManageCategoriesModal } from '../../components/products/ManageCategoriesModal';
import { CategoryIcon } from '../../components/ui/CategoryIcon';
import { CategoryRail, type CategorySelection } from '../../components/store/CategoryRail';
import { DropdownMenu, type DropdownItem } from '../../components/ui/DropdownMenu';
import { toast } from 'react-hot-toast';
import { useEvolution } from '../../hooks/useEvolution';
import type { Product } from '../../types/product';
import { normalizeProductBadges } from '../../constants/productBadges';
import type { WhatsAppMessage } from '../../types/message';
import { Skeleton } from '../../components/ui/Skeleton';
import { CatalogStatusBar } from '../../components/catalogs/CatalogStatusBar';
import { ScheduleSequenceModal } from '../../components/catalogs/ScheduleSequenceModal';
import { QuickPromoteProductsModal } from '../../components/ads/QuickPromoteProductsModal';
import { clearActiveAdsCache, fetchPromotedProductIdsForCatalog } from '../../lib/ads';
import type { PromoteProductCandidate } from '../../types/ad';
import type { SequenceSchedule } from '../../types/catalog';
import {
  FEATURED_DROPPABLE_ID,
  groupProductsByCategory,
  sortCategoriesByOrder,
  sortProductsFeaturedThenCategory,
  reorderProductsInGroups,
  filterCategoriesByQuery,
  normalizeCategorySearchText,
} from '../../lib/productCategories';

type View = 'individual' | 'sequences' | 'products' | 'groups';

export const CatalogDetailPage = () => {
  const { catalogId } = useParams();
  const navigate = useNavigate();
  const { setTitle, setSubtitle, setRightAction } = useHeader();
  const { user } = useAuthStore();
  const { getAppUrl } = useSystemSettings();

  const [searchParams, setSearchParams] = useSearchParams();
  const currentView = (searchParams.get('view') as View) || 'products';
  
  const setView = (newView: View) => {
    setSearchParams(prev => {
      prev.set('view', newView);
      return prev;
    }, { replace: true });
  };

  const view = currentView;
  const [catalog, setCatalog] = useState<any>(null);
  const [isCommissionsModalOpen, setIsCommissionsModalOpen] = useState(false);
  const [catLoading, setCatLoading] = useState(true);

  const isOwner = catalog ? catalog.user_id === user?.id : false;
  const isGeneralAdmin = user?.role === 'admin';
  const [catalogOwnerPlan, setCatalogOwnerPlan] = useState<string | null>(null);
  const catalogPlan = catalogOwnerPlan || user?.plan || 'free';
  const isPremium = catalogPlan === 'premium';

  const [adPromoteProducts, setAdPromoteProducts] = useState<PromoteProductCandidate[] | null>(null);
  const [promotedProductIds, setPromotedProductIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!isGeneralAdmin || !catalog?.id || isOffline()) {
      setPromotedProductIds(new Set());
      return;
    }
    let cancelled = false;
    void fetchPromotedProductIdsForCatalog(catalog.id).then((ids) => {
      if (!cancelled) {
        setPromotedProductIds(ids);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isGeneralAdmin, catalog?.id]);

  const toAdCandidate = useCallback(
    (product: Product): PromoteProductCandidate => ({
      id: product.id,
      name: product.name,
      description: product.description,
      price: product.price,
      currency: product.currency,
      imagen_url: product.imagen_url,
      catalog_id: catalog?.id || product.catalog_id,
      catalog_name: catalog?.name || 'Tienda',
      catalog_slug: catalog?.slug || catalog?.id || product.catalog_id,
      is_public: catalog?.is_public,
    }),
    [catalog?.id, catalog?.name, catalog?.slug, catalog?.is_public]
  );

  // Redirigir a colaboradores a la pestaña de productos por seguridad
  useEffect(() => {
    if (catalog && catalog.user_id !== user?.id && view !== 'products') {
      setView('products');
    }
  }, [catalog, user?.id, view]);



  // Modales
  const [isEvolutionOpen, setIsEvolutionOpen] = useState(false);

  // Hooks de Evolución (para saber si está conectado)
  const { instance } = useEvolution(catalogId);
  const hasInstance = !!instance;
  const isConnected = instance?.status === 'connected';

  // Redirigir si la vista activa es 'sequences' pero no hay conexión o no es Premium
  useEffect(() => {
    if (!catLoading && view === 'sequences' && (!hasInstance || !isPremium)) {
      setView('individual');
    }
  }, [view, hasInstance, isPremium, catLoading]);

  // Estados de Búsqueda y Ordenación
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortField, setSortField] = useState('position');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [selectedCategoryId, setSelectedCategoryId] = useState<CategorySelection>(null);
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [groupByCategory, setGroupByCategory] = useState<boolean>(() => {
    try {
      return localStorage.getItem('matum_catalog_group_by_category') === 'true';
    } catch {
      return false;
    }
  });
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  // Debounce para la búsqueda
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Hook de Categorías
  const { categories, getCategories, updateCategoriesOrder } = useCategories(catalogId);

  const shouldLoadAllProducts =
    groupByCategory || sortField === 'category' || sortField === 'position';

  // Hooks de Producto
  const { products, loading: prodLoading, hasMore, loadMore, getProducts, saveProduct, deleteProduct, deleteProducts, updateProductsOrder, toggleProductFeatured, updateProductBadges, updateProductsCategory } = useProducts(catalogId, debouncedSearch, sortField, sortOrder, selectedCategoryId, { loadAll: shouldLoadAllProducts });
  
  // Hooks de Mensaje
  const { messages, loading: msgLoading, getMessages, saveMessage, deleteMessage, deleteMessages, updateMessagesOrder, toggleMessageSequence } = useMessages(catalogId);
  
  // Hooks de Grupos (Seguimos usándolos para el modal de grupos)
  const { linkedGroups, availableGroups, loading: groupsLoading, fetchError: groupsError, getLinkedGroups, fetchAvailableGroups, linkGroup, unlinkGroup, toggleGroupStatus, applyGroupPreset } = useWhatsAppGroups(catalogId);


  // Motor de Envío
  const { sendCatalogToGroups, sendSingleMessage, sendSingleProduct, sendProductOutOfStock, sendProductAvailable, sendingIds } = useSendingEngine(catalogId);

  const { counts, limits, canAddProduct, refresh: refreshLimits } = usePlanLimits();

  // Estados de Modales
  const { sharedContentList, removeSharedContent } = useShareStore();
  const [prefillIndex, setPrefillIndex] = useState<number | null>(null);
  const [isProdFormOpen, setIsProdFormOpen] = useState(false);
  const [isExchangeRatesOpen, setIsExchangeRatesOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productToDelete, setProductToDelete] = useState<string | null>(null);
  const [productToAgotado, setProductToAgotado] = useState<Product | null>(null);
  const [productToAvailable, setProductToAvailable] = useState<Product | null>(null);
  const [isAgotadoLoading, setIsAgotadoLoading] = useState(false);

  const [isMsgFormOpen, setIsMsgFormOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<WhatsAppMessage | null>(null);
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);

  const [isClearQueueConfirmOpen, setIsClearQueueConfirmOpen] = useState(false);
  const [isClearingQueue, setIsClearingQueue] = useState(false);

  const [isLinkGroupOpen, setIsLinkGroupOpen] = useState(false);
  const [groupUnlinkId, setGroupUnlinkId] = useState<string | null>(null);

  // Estados y refs para accesos rápidos (Presets de grupos)
  const [presets, setPresets] = useState<Record<number, string[]>>({
    1: [],
    2: [],
    3: []
  });
  const presetTimeoutRef = useRef<Record<number, any>>({});
  const isLongPressRef = useRef<Record<number, boolean>>({});

  // Cargar presets de localStorage
  useEffect(() => {
    if (catalogId) {
      const loadedPresets: Record<number, string[]> = { 1: [], 2: [], 3: [] };
      for (let i = 1; i <= 3; i++) {
        try {
          const data = localStorage.getItem(`matum_group_preset_${catalogId}_${i}`);
          if (data) {
            loadedPresets[i] = JSON.parse(data);
          }
        } catch (e) {
          console.error(e);
        }
      }
      setPresets(loadedPresets);
    }
  }, [catalogId]);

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
      if (navigator.vibrate) {
        navigator.vibrate(100);
      }
      presetTimeoutRef.current[presetNum] = null;
    }, 1200);
  };

  const handlePresetPointerUp = (e: React.PointerEvent, presetNum: number) => {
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

  // Estados y refs para compartir catálogo (Discreto)
  const shareTimeoutRef = useRef<any>(null);
  const isShareLongPressRef = useRef(false);

  const handleShareCatalog = async () => {
    if (!catalog?.follow_code) return;
    const shareText = `Código de enlace al catálogo "${catalog.name}": ${catalog.follow_code}`;
    await shareContent({
      text: shareText
    });
  };

  const handleSharePointerDown = (e: React.PointerEvent) => {
    isShareLongPressRef.current = false;
    if (shareTimeoutRef.current) {
      clearTimeout(shareTimeoutRef.current);
    }
    shareTimeoutRef.current = setTimeout(() => {
      isShareLongPressRef.current = true;
      if (catalog?.follow_code) {
        navigator.clipboard.writeText(catalog.follow_code)
          .then(() => {
            toast.success('¡Código copiado al portapapeles!');
            if (navigator.vibrate) {
              navigator.vibrate(80);
            }
          })
          .catch((err) => {
            console.error('Error al copiar:', err);
          });
      }
      shareTimeoutRef.current = null;
    }, 800);
  };

  const handleSharePointerUp = (e: React.PointerEvent) => {
    if (shareTimeoutRef.current) {
      clearTimeout(shareTimeoutRef.current);
      shareTimeoutRef.current = null;
    }
    if (!isShareLongPressRef.current) {
      handleShareCatalog();
    }
  };

  const handleSharePointerCancel = () => {
    if (shareTimeoutRef.current) {
      clearTimeout(shareTimeoutRef.current);
      shareTimeoutRef.current = null;
    }
  };

  // Estados y refs para enlace de catálogo web (Copiar con pulsación larga)
  const webLinkTimeoutRef = useRef<any>(null);
  const isWebLinkLongPressRef = useRef(false);

  const handleWebLinkPointerDown = useCallback((e: React.PointerEvent) => {
    isWebLinkLongPressRef.current = false;
    if (webLinkTimeoutRef.current) {
      clearTimeout(webLinkTimeoutRef.current);
    }
    webLinkTimeoutRef.current = setTimeout(() => {
      isWebLinkLongPressRef.current = true;
      if (catalog?.slug) {
        const url = `${getAppUrl()}/${catalog.slug}`;
        navigator.clipboard.writeText(url)
          .then(() => {
            toast.success('¡Enlace del catálogo copiado!');
            if (navigator.vibrate) {
              navigator.vibrate(80);
            }
          })
          .catch((err) => {
            console.error('Error al copiar el enlace:', err);
          });
      }
      webLinkTimeoutRef.current = null;
    }, 800);
  }, [catalog?.slug, getAppUrl]);

  const handleWebLinkPointerUp = useCallback((e: React.PointerEvent) => {
    if (webLinkTimeoutRef.current) {
      clearTimeout(webLinkTimeoutRef.current);
      webLinkTimeoutRef.current = null;
    }
    if (!isWebLinkLongPressRef.current && catalog?.slug) {
      navigate(`/${catalog.slug}`);
    }
  }, [catalog?.slug]);

  const handleWebLinkPointerCancel = useCallback(() => {
    if (webLinkTimeoutRef.current) {
      clearTimeout(webLinkTimeoutRef.current);
      webLinkTimeoutRef.current = null;
    }
  }, []);

  const [showUpgrade, setShowUpgrade] = useState(false);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [isNemuImportOpen, setIsNemuImportOpen] = useState(false);
  
  const [statsLoading, setStatsLoading] = useState(false);
  const [queueStats, setQueueStats] = useState({ pending: 0, sent: 0, error: 0 });
  const [tempTime, setTempTime] = useState('');
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isQueueModalOpen, setIsQueueModalOpen] = useState(false);
  const [queueItems, setQueueItems] = useState<any[]>([]);
  const [isQueueLoading, setIsQueueLoading] = useState(false);

  
  // Estados de Selección
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkCategoryModalOpen, setIsBulkCategoryModalOpen] = useState(false);
  const [bulkCategorySelection, setBulkCategorySelection] = useState<number | 'none' | null>(null);
  const [bulkCategorySearchQuery, setBulkCategorySearchQuery] = useState('');
  const [isBulkAssigningCategory, setIsBulkAssigningCategory] = useState(false);
  const [isAutoCategorizing, setIsAutoCategorizing] = useState(false);

  useEffect(() => {
    if (!isBulkCategoryModalOpen) {
      setBulkCategorySearchQuery('');
    }
  }, [isBulkCategoryModalOpen]);
  
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasMore || prodLoading || view !== 'products') return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        loadMore();
      }
    }, { threshold: 0.1 });

    if (sentinelRef.current) {
      observer.observe(sentinelRef.current);
    }

    return () => observer.disconnect();
  }, [hasMore, prodLoading, loadMore, view]);

  useEffect(() => {
    if (catalog?.sequence_start_time) {
      setTempTime(catalog.sequence_start_time);
    }
  }, [catalog?.sequence_start_time]);

  useEffect(() => {
    loadCatalog();
    getMessages();
    getLinkedGroups();
    getCategories();
  }, [catalogId, getMessages, getLinkedGroups, getCategories]);

  useEffect(() => {
    getProducts(true);
  }, [catalogId, getProducts]);

  const sortedCategories = useMemo(() => sortCategoriesByOrder(categories), [categories]);

  const categoryMap = useMemo(
    () => new Map(sortedCategories.map((c) => [Number(c.id), c])),
    [sortedCategories]
  );

  const isCategoryGroupedView = groupByCategory && sortedCategories.length > 0;
  const canDragProducts =
    (sortField === 'position' || sortField === 'category') && !debouncedSearch.trim();

  const orderedFlatProducts = useMemo(
    () =>
      sortField === 'position' || sortField === 'category'
        ? sortProductsFeaturedThenCategory(products, sortedCategories, { outOfStockLast: true })
        : products,
    [products, sortedCategories, sortField]
  );

  const groupedProducts = useMemo(
    () =>
      isCategoryGroupedView
        ? groupProductsByCategory(
            sortProductsFeaturedThenCategory(products, sortedCategories, {
              outOfStockLast: true,
            }),
            sortedCategories,
            {
              includeEmptyCategories: selectedCategoryId === null && !debouncedSearch.trim(),
              uncategorizedLabel: 'Sin categoría',
              separateFeaturedGroup: selectedCategoryId === null,
              featuredLabel: 'Destacados',
            }
          )
        : [],
    [isCategoryGroupedView, products, sortedCategories, selectedCategoryId, debouncedSearch]
  );

  const toggleGroupByCategory = () => {
    if (sortedCategories.length === 0) {
      toast('Crea categorías para organizar tus productos');
      setIsCategoriesModalOpen(true);
      return;
    }
    setGroupByCategory((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('matum_catalog_group_by_category', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleCategoryCollapse = (key: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleMoveCategory = async (categoryId: number, direction: 'up' | 'down') => {
    const idx = sortedCategories.findIndex((c) => Number(c.id) === Number(categoryId));
    if (idx === -1) return;
    const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (nextIdx < 0 || nextIdx >= sortedCategories.length) return;

    const reordered = [...sortedCategories];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(nextIdx, 0, moved);
    await updateCategoriesOrder(reordered);
  };


  const [isEnsuringCatalog, setIsEnsuringCatalog] = useState(false);
  const ensuredCatalogRef = useRef<string | null>(null);

  // Asegurar que existe el item de catálogo en la secuencia (solo una vez por catálogo y si es propietario)
  useEffect(() => {
    if (
      catalogId &&
      catalog &&
      user &&
      catalog.user_id === user.id &&
      !msgLoading &&
      !isEnsuringCatalog &&
      ensuredCatalogRef.current !== catalogId &&
      !isOffline()
    ) {
      const hasCatalogItem = messages.some(m => m.type === 'catalog_products');
      if (!hasCatalogItem) {
        ensuredCatalogRef.current = catalogId;
        const createCatalogItem = async () => {
          setIsEnsuringCatalog(true);
          try {
            const { error } = await supabase.from('whatsapp_messages').insert([{
              catalog_id: catalogId,
              name: 'Catálogo',
              content: 'Productos del catálogo',
              type: 'catalog_products',
              is_sequence: true,
              is_individual: false,
              sequence_order: messages.length
            }]);
            if (!error) {
              await getMessages();
            }
          } finally {
            setIsEnsuringCatalog(false);
          }
        };
        createCatalogItem();
      } else {
        ensuredCatalogRef.current = catalogId;
      }
    }
  }, [catalogId, catalog, user, messages, msgLoading, getMessages, isEnsuringCatalog]);

  // Configurar el Header
  useEffect(() => {
    let interval: any;
    if (queueStats.pending > 0 || queueStats.error > 0) {
      interval = setInterval(fetchQueueStats, 30000); // Cada 30 seg si hay cola
    } else {
      interval = setInterval(fetchQueueStats, 120000); // Cada 2 min si no hay
    }
    return () => clearInterval(interval);
  }, [catalogId, queueStats.pending, queueStats.error]);

  useEffect(() => {
    if (catalog) {
      setTitle(catalog.name);
      setSubtitle('Gestión de Contenido');
      
      const optionsItems: DropdownItem[] = [];

      if (catalog.slug || catalog.id) {
        optionsItems.push({ 
          label: catalog.is_public ? 'Ver Catálogo Web' : 'Abrir Enlace Directo', 
          icon: Globe, 
          onClick: () => navigate(`/${catalog.slug || catalog.id}`) 
        });
      } else if (isOwner) {
        optionsItems.push({ 
          label: 'Configurar Enlace Web', 
          icon: Globe, 
          onClick: () => navigate(`/catalogs/${catalogId}/settings?tab=store`) 
        });
      }

      if (isOwner) {
        optionsItems.push(
          { 
            label: 'Ajustes de Tienda', 
            icon: Settings, 
            onClick: () => navigate(`/catalogs/${catalogId}/settings?tab=store`) 
          },
          { 
            label: 'Tasa de Cambio', 
            icon: Coins, 
            onClick: () => setIsExchangeRatesOpen(true) 
          },
          { 
            label: 'Configurar Plantillas', 
            icon: Layout, 
            onClick: () => navigate(`/catalogs/${catalogId}/settings?tab=templates`) 
          }
        );

        if (isPremium) {
          optionsItems.push(
            { 
              label: 'Conectar WhatsApp', 
              icon: Smartphone, 
              onClick: () => navigate(`/catalogs/${catalogId}/settings?tab=whatsapp`) 
            }
          );

          if (hasInstance) {
            optionsItems.push(
              { 
                label: 'Grupos Vinculados', 
                icon: Users, 
                onClick: () => navigate(`/catalogs/${catalogId}/settings?tab=groups`) 
              },
              { 
                label: 'Automatización y Colas', 
                icon: Zap, 
                onClick: () => navigate(`/catalogs/${catalogId}/settings?tab=automation`) 
              }
            );
          }
        }

        optionsItems.push(
          { 
            label: 'Vincular con Nemu', 
            icon: ShoppingBag, 
            onClick: () => setIsNemuImportOpen(true) 
          }
        );
      }

      const StatBadge = ({ icon: Icon, value, color, onClick, title }: { icon: any, value: number, color: string, onClick?: () => void, title?: string }) => (
        <div 
          onClick={onClick}
          title={title}
          className={`flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 border border-white/5 ${(onClick && isOwner) ? 'cursor-pointer hover:bg-white/10 active:scale-95 transition-all' : ''}`}
        >
          <Icon size={12} className={color} />
          <span className="text-[10px] font-bold text-gray-300 tabular-nums">{value}</span>
        </div>
      );

      setRightAction(
        <div className="flex items-center gap-1.5 animate-in fade-in duration-300">
          {/* Botón Ver Catálogo Online / Enlace Directo */}
          {(catalog.slug || catalog.id) && (
            <button
              onPointerDown={handleWebLinkPointerDown}
              onPointerUp={handleWebLinkPointerUp}
              onPointerCancel={handleWebLinkPointerCancel}
              onContextMenu={(e) => e.preventDefault()}
              title={
                catalog.is_public
                  ? 'Ver catálogo online (Mantén presionado para copiar)'
                  : 'Abrir enlace directo del catálogo privado (Mantén presionado para copiar)'
              }
              className="p-2.5 rounded-xl bg-surface-hover hover:bg-surface text-secondary hover:text-primary transition-all active:scale-95 flex items-center justify-center border border-border select-none"
            >
              <Globe size={16} />
            </button>
          )}

          {/* Botón Comisiones y Afiliados */}
          {isOwner && (
            <button
              onClick={() => setIsCommissionsModalOpen(true)}
              title="Comisiones y Afiliados"
              className="p-2.5 rounded-xl bg-surface-hover hover:bg-amber-500/10 text-secondary hover:text-amber-500 transition-all active:scale-95 flex items-center justify-center border border-border"
            >
              <Coins size={16} />
            </button>
          )}

          {/* Botón Configuración */}
          {isOwner && (
            <button
              onClick={() => navigate(`/catalogs/${catalogId}/settings?tab=menu`)}
              title="Configuración de Catálogo"
              className="p-2.5 rounded-xl bg-surface-hover hover:bg-surface text-secondary hover:text-primary transition-all active:scale-95 flex items-center justify-center border border-border"
            >
              <Settings size={16} />
            </button>
          )}
        </div>
      );
    }

    return () => {
      setTitle(null);
      setSubtitle(null);
      setRightAction(null);
    };
  }, [catalog, catalogId, navigate, setTitle, setSubtitle, setRightAction, instance?.status, messages.length, products.length, linkedGroups, queueStats, setIsQueueModalOpen, handleWebLinkPointerDown, handleWebLinkPointerUp, handleWebLinkPointerCancel]);

  const loadCatalog = async () => {
    if (!catalogId) return;
    const cached = await getCatalogFromCache(catalogId);
    if (cached) {
      setCatalog(cached);
      setCatLoading(false);
    } else {
      setCatLoading(true);
    }

    if (isOffline()) {
      setCatLoading(false);
      return;
    }

    try {
      const { data } = await supabase
        .from('catalogs')
        .select('*')
        .eq('id', catalogId)
        .single();
      
      if (data) {
        setCatalog(data);
        await saveCatalogToCache(data);
        if (data.user_id === user?.id) {
          setCatalogOwnerPlan(user?.plan || 'free');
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
      }
    } catch (err) {
      console.warn('Error loading catalog details, using cache if available:', err);
    } finally {
      setCatLoading(false);
    }
    fetchQueueStats();
  };

  const fetchQueueStats = async () => {
    if (!catalogId || isOffline()) return;
    setStatsLoading(true);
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
    } finally {
      setStatsLoading(false);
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
      setCatalog({ 
        ...catalog, 
        usd_to_cup_rate: usdToCup,
        cup_to_usd_rate: cupToUsd
      });
      toast.success('Tasas de cambio actualizadas');
    } catch (err: any) {
      toast.error('Error al actualizar tasas de cambio');
      throw err;
    }
  };

  const updateSequenceStartTime = async (time: string) => {
    if (!catalogId) return;
    try {
      const { error } = await supabase
        .from('catalogs')
        .update({ sequence_start_time: time })
        .eq('id', catalogId);
      
      if (error) throw error;
      setCatalog({ ...catalog, sequence_start_time: time });
      toast.success('Horario de inicio actualizado');
    } catch (err: any) {
      toast.error('Error al actualizar horario');
    }
  };

  const updateSequenceScheduled = async (scheduled: boolean) => {
    if (!catalogId) return;
    try {
      const { error } = await supabase
        .from('catalogs')
        .update({ is_sequence_scheduled: scheduled })
        .eq('id', catalogId);
      
      if (error) throw error;
      setCatalog({ ...catalog, is_sequence_scheduled: scheduled });
      toast.success(scheduled ? 'Programación activada' : 'Programación desactivada');
      
      // Al desactivar, cancelar automáticamente todos los mensajes pendientes en la cola
      if (!scheduled) {
        const { error: clearError } = await supabase
          .from('wa_message_queue')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('catalog_id', catalogId)
          .eq('status', 'pending');
        
        if (clearError) {
          console.error('Error al cancelar cola:', clearError);
        } else if (queueStats.pending > 0) {
          toast.success(`${queueStats.pending} mensajes pendientes cancelados`);
        }
        fetchQueueStats();
      }
    } catch (err: any) {
      toast.error('Error al actualizar programación');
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
      setCatalog({ ...catalog, sequence_schedules: schedules });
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
      fetchQueueStats();
      setIsClearQueueConfirmOpen(false);
    } catch (err: any) {
      toast.error('Error al limpiar cola: ' + err.message, { id: toastId });
    } finally {
      setIsClearingQueue(false);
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
        .limit(50);
      
      if (error) throw error;
      setQueueItems(data || []);
    } catch (err: any) {
      toast.error('Error al cargar la cola: ' + err.message);
    } finally {
      setIsQueueLoading(false);
    }
  };

  useEffect(() => {
    if (isQueueModalOpen) {
      fetchQueueItems();
    }
  }, [isQueueModalOpen, catalogId]);

  const onDragEnd = (result: any) => {
    if (!result.destination) return;

    if (
      (result.source.droppableId === FEATURED_DROPPABLE_ID ||
        result.source.droppableId.startsWith('category-')) &&
      (result.destination.droppableId === FEATURED_DROPPABLE_ID ||
        result.destination.droppableId.startsWith('category-'))
    ) {
      const reordered = reorderProductsInGroups(
        groupedProducts,
        result.source.droppableId,
        result.source.index,
        result.destination.droppableId,
        result.destination.index
      );
      if (!reordered) return;

      updateProductsOrder(reordered.reorderedProducts);
      if (reordered.featuredChanged && reordered.targetGroup.isFeaturedGroup) {
        toast.success('Marcado como destacado');
      } else if (reordered.categoryChanged) {
        toast.success(`Movido a "${reordered.targetGroup.name}"`);
      }
      return;
    }

    if (result.source.droppableId === 'products-list') {
      const items = Array.from(orderedFlatProducts);
      const [reorderedItem] = items.splice(result.source.index, 1);
      items.splice(result.destination.index, 0, reorderedItem);
      updateProductsOrder(items);
      return;
    }

    const isSequence = result.source.droppableId === 'sequence-messages';
    const targetMessages = isSequence ? messages.filter(m => m.is_sequence) : messages;
    
    const items = Array.from(targetMessages);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    updateMessagesOrder(items);
  };

  const onUnlinkGroup = async (id: string) => {
    await unlinkGroup(id);
  };

  const randomizeSequenceSchedules = async () => {
    if (!catalogId || !catalog?.sequence_start_time) {
      toast.error('Establece un horario de inicio primero');
      return;
    }
    
    const sequenceMessages = [...messages].filter(m => m.is_sequence).sort((a, b) => a.sequence_order - b.sequence_order);
    if (sequenceMessages.length === 0) {
      toast.error('No hay mensajes en la secuencia');
      return;
    }

    const baseTime = catalog.sequence_start_time;
    const [hours, minutes] = baseTime.split(':').map(Number);
    
    let currentTime = new Date();
    currentTime.setHours(hours, minutes, 0, 0);

    const updates = sequenceMessages.map((msg, index) => {
      // Usar a misma base o añadir minutos por orden de secuencia si conviene
      if (index > 0) {
        currentTime.setMinutes(currentTime.getMinutes() + 1); // al menos 1 min entre mensajes de secuencia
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

    try {
      const { error } = await supabase.from('whatsapp_messages').upsert(updates);
      if (error) throw error;
      toast.success('Horarios aleatorios generados');
      getMessages();
    } catch (err: any) {
      toast.error('Error al generar horarios: ' + err.message);
    }
  };

  const restoreDefaultMessages = async () => {
    if (!catalogId || !catalog) return;
    
    setCatLoading(true);
    try {
      // 1. Eliminar todos los mensajes del catálogo
      const { error: delError } = await supabase
        .from('whatsapp_messages')
        .delete()
        .eq('catalog_id', catalogId);
      
      if (delError) throw delError;

      // 2. Mensajes predeterminados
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

      toast.success('Mensajes restaurados con éxito');
      await getMessages();
    } catch (err: any) {
      toast.error('Error al restaurar: ' + err.message);
    } finally {
      setCatLoading(false);
      setIsRestoreOpen(false);
    }
  };

  // Handlers de Selección
  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectMessage = (id: string) => {
    setSelectedMessageIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const clearSelection = () => {
    setSelectedProductIds([]);
    setSelectedMessageIds([]);
  };

  const selectAllVisible = () => {
    if (view === 'products') {
      setSelectedProductIds(products.map(p => p.id));
    } else if (view === 'individual' || view === 'sequences') {
      const targetMessages = view === 'sequences' ? messages.filter(m => m.is_sequence) : messages;
      setSelectedMessageIds(targetMessages.map(m => m.id));
    }
  };

  const handleUnlinkProduct = async (p: Product): Promise<boolean> => {
    const confirm = window.confirm(`¿Estás seguro de que deseas desvincular el producto "${p.name}" de su catálogo origen? Ya no se sincronizará automáticamente.`);
    if (!confirm) return false;

    const toastId = toast.loading('Desvinculando producto…');
    try {
      const { error } = await supabase
        .from('products')
        .update({
          parent_product_id: null,
          is_discontinued: false
        })
        .eq('id', p.id);

      if (error) throw error;
      toast.success('Producto desvinculado con éxito', { id: toastId });
      getProducts(true);
      return true;
    } catch (err: any) {
      toast.error('Error al desvincular: ' + err.message, { id: toastId });
      return false;
    }
  };

  const handleToggleProductActive = async (p: Product) => {
    const nextState = !p.is_active;
    const toastId = toast.loading(nextState ? 'Mostrando producto…' : 'Ocultando producto…');
    try {
      const { error } = await supabase
        .from('products')
        .update({ is_active: nextState })
        .eq('id', p.id);

      if (error) throw error;
      toast.success(nextState ? 'Producto visible al público' : 'Producto oculto al público', { id: toastId });
      getProducts(true);
    } catch (err: any) {
      toast.error('Error al cambiar visibilidad: ' + err.message, { id: toastId });
    }
  };

  const handleBulkActiveStatus = async (isActive: boolean) => {
    if (selectedProductIds.length === 0) return;
    const toastId = toast.loading(`${isActive ? 'Activando' : 'Desactivando'} ${selectedProductIds.length} productos…`);
    try {
      const { error } = await supabase
        .from('products')
        .update({ is_active: isActive })
        .in('id', selectedProductIds);

      if (error) throw error;
      toast.success(`${selectedProductIds.length} productos actualizados`, { id: toastId });
      clearSelection();
      getProducts(true);
    } catch (err: any) {
      toast.error(`Error al actualizar productos: ${err.message}`, { id: toastId });
    }
  };

  const handleBulkFeaturedStatus = async (isFeatured: boolean) => {
    if (selectedProductIds.length === 0) return;
    const toastId = toast.loading(`${isFeatured ? 'Marcando como destacados' : 'Quitando de destacados'} ${selectedProductIds.length} productos…`);
    try {
      const { error } = await supabase
        .from('products')
        .update({ is_featured: isFeatured })
        .in('id', selectedProductIds);

      if (error) throw error;
      toast.success(`${selectedProductIds.length} productos actualizados`, { id: toastId });
      clearSelection();
      getProducts(true);
    } catch (err: any) {
      toast.error(`Error al actualizar productos: ${err.message}`, { id: toastId });
    }
  };

  const handleOpenBulkCategoryModal = () => {
    if (selectedProductIds.length === 0) return;
    const selectedProds = products.filter(p => selectedProductIds.includes(p.id));
    if (selectedProds.length > 0) {
      const firstCat = selectedProds[0].category_id ?? null;
      const allSame = selectedProds.every(p => (p.category_id ?? null) === firstCat);
      if (allSame && firstCat !== null) {
        setBulkCategorySelection(firstCat);
      } else {
        setBulkCategorySelection(null);
      }
    } else {
      setBulkCategorySelection(null);
    }
    setIsBulkCategoryModalOpen(true);
  };

  const handleBulkAssignCategory = async () => {
    if (selectedProductIds.length === 0 || bulkCategorySelection === null) return;
    const targetCatId = bulkCategorySelection === 'none' ? null : bulkCategorySelection;
    const catName =
      targetCatId === null
        ? 'Sin categoría'
        : categories.find(c => c.id === targetCatId)?.name || 'la categoría seleccionada';
    const count = selectedProductIds.length;

    setIsBulkAssigningCategory(true);
    const toastId = toast.loading(
      targetCatId === null
        ? `Quitando categoría a ${count} producto${count > 1 ? 's' : ''}…`
        : `Asignando "${catName}" a ${count} producto${count > 1 ? 's' : ''}…`
    );

    try {
      await updateProductsCategory(selectedProductIds, targetCatId);
      toast.success(
        targetCatId === null
          ? `Se quitó la categoría de ${count} producto${count > 1 ? 's' : ''}`
          : `${count} producto${count > 1 ? 's asignados' : ' asignado'} a "${catName}"`,
        { id: toastId }
      );
      setIsBulkCategoryModalOpen(false);
      setBulkCategorySelection(null);
      clearSelection();
      getProducts(true);
    } catch (err: any) {
      toast.error(`Error al asignar categoría: ${err.message || 'Error desconocido'}`, { id: toastId });
    } finally {
      setIsBulkAssigningCategory(false);
    }
  };

  const handleAutoCategorizeUncategorized = async () => {
    if (!catalogId || isAutoCategorizing) return;
    setIsAutoCategorizing(true);
    const toastId = toast.loading('Categorizando productos sin categoría con IA…');
    try {
      const res = await categorizeUncategorizedProducts(catalogId);
      if (res.totalUncategorized === 0) {
        toast('No hay productos sin categoría en este catálogo.', { id: toastId });
        return;
      }
      await getCategories();
      await getProducts(true);
      const createdMsg =
        res.createdCategoriesCount > 0
          ? ` (${res.createdCategoriesCount} categoría${res.createdCategoriesCount > 1 ? 's' : ''} añadida${res.createdCategoriesCount > 1 ? 's' : ''})`
          : '';
      toast.success(
        `Se categorizaron ${res.categorizedCount} producto${res.categorizedCount === 1 ? '' : 's'}${createdMsg}.`,
        { id: toastId, duration: 5000 }
      );
    } catch (err: any) {
      toast.error(err?.message || 'Error al categorizar con IA.', { id: toastId });
    } finally {
      setIsAutoCategorizing(false);
    }
  };

  const handleBulkUnlink = async () => {
    if (selectedProductIds.length === 0) return;
    
    const linkedSelectedProducts = products.filter(p => selectedProductIds.includes(p.id) && p.parent_product_id);
    if (linkedSelectedProducts.length === 0) {
      toast.error('Ninguno de los productos seleccionados está vinculado.');
      return;
    }

    const confirm = window.confirm(`¿Estás seguro de que deseas desvincular los ${linkedSelectedProducts.length} productos seleccionados de sus catálogos origen?`);
    if (!confirm) return;

    const toastId = toast.loading('Desvinculando productos…');
    try {
      const { error } = await supabase
        .from('products')
        .update({
          parent_product_id: null,
          is_discontinued: false
        })
        .in('id', linkedSelectedProducts.map(p => p.id));

      if (error) throw error;
      toast.success(`${linkedSelectedProducts.length} productos desvinculados con éxito`, { id: toastId });
      clearSelection();
      getProducts(true);
    } catch (err: any) {
      toast.error(`Error al desvincular productos: ${err.message}`, { id: toastId });
    }
  };

  // Acciones Masivas
  const handleBulkDeleteInitiate = () => {
    const total = selectedProductIds.length + selectedMessageIds.length;
    if (total > 0) {
      setIsBulkDeleteConfirmOpen(true);
    }
  };

  const executeBulkDelete = async () => {
    const total = selectedProductIds.length + selectedMessageIds.length;
    if (total === 0) {
      setIsBulkDeleteConfirmOpen(false);
      return;
    }

    setIsBulkDeleting(true);
    const toastId = toast.loading(`Eliminando ${total} ítem${total > 1 ? 's' : ''}…`);
    try {
      if (selectedProductIds.length > 0) {
        await deleteProducts(selectedProductIds);
      }
      if (selectedMessageIds.length > 0) {
        await deleteMessages(selectedMessageIds);
      }
      toast.success(`${total} ítem${total > 1 ? 's eliminados' : ' eliminado'}`, { id: toastId });
      clearSelection();
      setIsBulkDeleteConfirmOpen(false);
    } catch (err: any) {
      console.error('[BulkDelete] Error al eliminar selección:', err);
      toast.error('Error al eliminar: ' + (err.message || 'Error desconocido'), { id: toastId });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkSend = async () => {
    const total = selectedProductIds.length + selectedMessageIds.length;
    if (total === 0) return;

    const toastId = toast.loading(`Iniciando envío de ${total} ítems…`);
    try {
      // Enviar productos
      for (const id of selectedProductIds) {
        const product = products.find(p => p.id === id);
        if (product) {
          await sendSingleProduct(product);
        }
      }
      // Enviar mensajes
      for (const id of selectedMessageIds) {
        const message = messages.find(m => m.id === id);
        if (message) {
          await sendSingleMessage(message);
        }
      }
      toast.success('Envíos completados', { id: toastId });
      clearSelection();
    } catch (err: any) {
      toast.error('Error durante el envío masivo', { id: toastId });
    }
  };

  const handleBulkShare = async () => {
    const selectedProducts = selectedProductIds
      .map((id) => products.find((prod) => prod.id === id))
      .filter((p): p is Product => Boolean(p));
    const selectedMessages = selectedMessageIds
      .map((id) => messages.find((msg) => msg.id === id))
      .filter((m): m is WhatsAppMessage => Boolean(m));

    if (selectedProducts.length === 0 && selectedMessages.length === 0) return;

    const imageUrls: string[] = [];
    const baseUrl = getAppUrl() || getAppBaseUrl();
    const affiliateParam = user?.referral_code ? `?ref=${user.referral_code}` : '';
    const storeUrl = catalog?.slug ? `${baseUrl}/${catalog.slug}${affiliateParam}` : '';
    const priceOptions = {
      ownerPlan: catalogPlan,
      displayCurrency: catalog?.display_currency,
      usdToCupRate: catalog?.usd_to_cup_rate,
      cupToUsdRate: catalog?.cup_to_usd_rate,
    };

    const sections: string[] = [];

    if (selectedProducts.length === 1) {
      const product = selectedProducts[0];
      if (product.imagen_url) imageUrls.push(product.imagen_url);
      const { priceText, currencyText } = getProductSharePriceInfo(product, priceOptions);
      const longProductUrl = catalog?.slug
        ? `${baseUrl}/${catalog.slug}/p/${product.id}${affiliateParam}`
        : '';
      const targetCatalogId = catalog?.id || product.catalog_id;
      const productUrl =
        catalog?.slug && targetCatalogId && shareTemplateUsesProductUrl(catalog?.share_template)
          ? await getOrCreateShortLink({
              baseUrl,
              catalogId: targetCatalogId,
              productId: product.id,
              referralCode: user?.referral_code,
              fallbackUrl: longProductUrl,
            })
          : longProductUrl;

      const productText = formatProductShareText({
        shareTemplate: catalog?.share_template,
        productName: product.name,
        productDescription: product.description,
        priceText,
        currencyText,
        catalogName: catalog?.name,
        contactNumber: user?.phone,
        productUrl,
        storeUrl,
      });
      if (productText) sections.push(productText);
    } else if (selectedProducts.length > 1) {
      const multiItems = selectedProducts.map((product) => {
        if (product.imagen_url) imageUrls.push(product.imagen_url);
        const { priceText, currencyText } = getProductSharePriceInfo(product, priceOptions);
        return {
          name: product.name,
          description: product.description,
          priceText,
          currencyText,
        };
      });

      const multiText = formatMultiProductShareText({
        multiShareTemplate: catalog?.multi_share_template,
        products: multiItems,
        catalogName: catalog?.name,
        contactNumber: user?.phone,
        storeUrl,
      });
      if (multiText) sections.push(multiText);
    }

    selectedMessages.forEach((m) => {
      if (m.image_url) imageUrls.push(m.image_url);
      sections.push(`💬 *${m.name}*\n${m.content || ''}`.trim());
    });

    const finalText = sections.filter(Boolean).join('\n\n').trim();
    if (!finalText) return;

    const cleanStoreUrl = catalog?.slug ? `${getAppUrl()}/${catalog.slug}` : '';
    await shareContent({
      title:
        selectedProducts.length === 1 && selectedMessages.length === 0
          ? selectedProducts[0].name
          : catalog?.name || 'Selección de Catálogo',
      text: finalText,
      imageUrls,
      storeBanner: {
        storeName: catalog?.name,
        storeLogoUrl: catalog?.logo_url,
        storeSlogan: catalog?.slogan,
        storeUrl: cleanStoreUrl,
        userPhone: user?.phone || null,
        primaryColor: catalog?.primary_color,
      },
    });
  };

  const handleBulkSequence = async () => {
    if (selectedMessageIds.length === 0) {
      toast.error('Selecciona mensajes para agregar a la secuencia');
      return;
    }

    const toastId = toast.loading('Actualizando secuencia…');
    try {
      const { error } = await supabase
        .from('whatsapp_messages')
        .update({ is_sequence: true })
        .in('id', selectedMessageIds);

      if (error) throw error;
      toast.success(`${selectedMessageIds.length} mensajes agregados a la secuencia`, { id: toastId });
      getMessages();
      clearSelection();
    } catch (err: any) {
      toast.error('Error al actualizar: ' + err.message, { id: toastId });
    }
  };

  const handleBulkStockStatus = async (status: 'out_of_stock' | 'available') => {
    if (selectedProductIds.length === 0) return;
    
    const isOutOfStock = status === 'out_of_stock';
    const toastId = toast.loading(`Marcando ${selectedProductIds.length} productos como ${isOutOfStock ? 'agotados' : 'disponibles'}…`);
    
    try {
      const { error } = await supabase
        .from('products')
        .update({ 
          is_out_of_stock: isOutOfStock, 
          stock_status: status 
        })
        .in('id', selectedProductIds);

      if (error) throw error;

      if (isOutOfStock) {
        clearActiveAdsCache();
        setPromotedProductIds((prev) => {
          const next = new Set(prev);
          for (const id of selectedProductIds) {
            next.delete(id);
          }
          return next;
        });
      }

      toast.success(`${selectedProductIds.length} productos actualizados`, { id: toastId });
      getProducts(true);
      clearSelection();
    } catch (err: any) {
      toast.error('Error al actualizar productos: ' + err.message, { id: toastId });
    }
  };

  const handleAddAction = () => {
    if (view === 'products') {
      if (canAddProduct) {
        setEditingProduct(null);
        setIsProdFormOpen(true);
      } else {
        setShowUpgrade(true);
      }
    } else if (view === 'groups') {
      setIsLinkGroupOpen(true);
    } else {
      setEditingMessage(null);
      setIsMsgFormOpen(true);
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
            <Skeleton className="h-9 w-24" />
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

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)] max-w-lg mx-auto w-full">
      {/* Banner de bloqueo administrativo */}
      {catalog?.is_blocked && (
        <div className="mx-3 mt-2 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-500 animate-in fade-in">
          <ShieldAlert size={16} className="flex-shrink-0 mt-0.5 text-red-500" />
          <div className="flex-1">
            <p className="font-bold">Catálogo bloqueado por la administración</p>
            {catalog.blocked_reason && (
              <p className="text-red-400 text-[11px] mt-0.5 leading-relaxed">
                Motivo: {catalog.blocked_reason}
              </p>
            )}
            <p className="text-secondary text-[10px] mt-1">
              Tu tienda pública está temporalmente suspendida y los visitantes no pueden ver productos ni hacer compras.
            </p>
          </div>
        </div>
      )}

      {/* Barra de compartir catálogo (Ancho completo debajo del header) */}
      {catalog?.follow_code && (
        <div 
          className="w-full flex items-center justify-between px-3 py-1.5 bg-surface/50 border-b border-border/80 text-[10px] text-secondary select-none transition-colors"
        >
          <div 
            onPointerDown={handleSharePointerDown}
            onPointerUp={handleSharePointerUp}
            onPointerCancel={handleSharePointerCancel}
            onContextMenu={(e) => e.preventDefault()}
            className="flex items-center gap-1.5 active:bg-surface-hover/50 cursor-pointer transition-colors py-0.5 rounded px-1.5 -ml-1.5"
            title="Click para compartir, mantener presionado para copiar"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-accent/60 flex-shrink-0 animate-pulse" />
            <span>Código:</span>
            <span className="font-mono font-bold text-primary tracking-wider">{catalog.follow_code}</span>
          </div>
          {isOwner && (
            <div 
              onClick={() => setIsCommissionsModalOpen(true)}
              className="flex items-center gap-1.5 text-[10px] font-bold text-amber-500 uppercase tracking-wider cursor-pointer hover:text-amber-400 active:scale-95 transition-all py-0.5 rounded px-2 hover:bg-surface-hover/50 border border-amber-500/20 bg-amber-500/10"
              title="Ver comisiones y afiliados del catálogo"
            >
              <Coins size={12} className="text-amber-500" />
              <span>Comisiones</span>
            </div>
          )}
          <div 
            onClick={isOwner ? () => setIsExchangeRatesOpen(true) : undefined}
            className={`flex items-center gap-1.5 text-[10px] font-bold text-accent uppercase tracking-wider ${
              isOwner 
                ? 'cursor-pointer hover:text-accent-hover active:scale-95 transition-all py-0.5 rounded px-1.5 -mr-1.5 hover:bg-surface-hover/50' 
                : ''
            }`}
            title={isOwner ? "Actualizar Tasas de Cambio" : undefined}
          >
            <Coins size={12} className="text-accent/80" />
            <span>cambio:</span>
            <span className="text-primary font-mono">{catalog.usd_to_cup_rate || 0}</span>
            <span className="text-secondary/50 font-mono">/</span>
            <span className="text-primary font-mono">
              {catalog.cup_to_usd_rate && catalog.cup_to_usd_rate > 0 
                ? Math.round(1 / catalog.cup_to_usd_rate) 
                : 0}
            </span>
          </div>
        </div>
      )}

      {/* Selector de Vistas / Barra de Selección */}
      <div className="px-3 py-2.5 bg-gradient-to-b from-surface to-background border-b border-border w-full">
        {(selectedProductIds.length > 0 || selectedMessageIds.length > 0) ? (
          /* Barra de Selección Masiva (Integrada) */
          <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-accent text-accent-text flex items-center justify-center font-bold text-xs shadow-lg shadow-accent/20 tabular-nums">
                  {selectedProductIds.length + selectedMessageIds.length}
                </div>
                <div>
                  <p className="text-primary text-[10px] font-bold uppercase tracking-[0.2em]">Seleccionados</p>
                  <p className="text-secondary text-[9px] uppercase font-bold opacity-60">Acciones masivas</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={selectAllVisible}
                  className="text-[9px] bg-surface-hover hover:bg-surface text-secondary hover:text-primary px-3 py-1.5 rounded-xl border border-border transition-all font-bold uppercase tracking-wider"
                >
                  Todos
                </button>
                <button 
                  onClick={clearSelection}
                  className="p-2 bg-surface-hover hover:bg-surface text-secondary hover:text-red-500 rounded-xl border border-border transition-all"
                  title="Salir de selección"
                  aria-label="Cerrar modo de selección"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
              <button 
                onClick={handleBulkSend}
                className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-accent/10 text-secondary hover:text-accent border border-border hover:border-accent/20 transition-all group"
              >
                <Send size={16} className="group-hover:scale-110 transition-transform" />
                <span className="text-[8px] font-bold uppercase tracking-widest">Enviar</span>
              </button>

              <button 
                onClick={handleBulkDeleteInitiate}
                className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-red-500/10 text-secondary hover:text-red-500 border border-border hover:border-red-500/20 transition-all group"
              >
                <Trash2 size={16} className="group-hover:scale-110 transition-transform" />
                <span className="text-[8px] font-bold uppercase tracking-widest">Borrar</span>
              </button>

              <button 
                onClick={handleBulkShare}
                className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-blue-500/10 text-secondary hover:text-blue-500 border border-border hover:border-blue-500/20 transition-all group"
              >
                <Share2 size={16} className="group-hover:scale-110 transition-transform" />
                <span className="text-[8px] font-bold uppercase tracking-widest">Compartir</span>
              </button>

              {selectedMessageIds.length > 0 && hasInstance && (
                <button 
                  onClick={handleBulkSequence}
                  className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-yellow-500/10 text-secondary hover:text-yellow-400 border border-border hover:border-yellow-500/20 transition-all group"
                >
                  <Zap size={16} className="group-hover:scale-110 transition-transform" />
                  <span className="text-[8px] font-bold uppercase tracking-widest">Secuencia</span>
                </button>
              )}

              {selectedProductIds.length > 0 && (
                <>
                  <button 
                    onClick={handleOpenBulkCategoryModal}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-purple-500/10 text-secondary hover:text-purple-400 border border-border hover:border-purple-500/20 transition-all group"
                    title="Asignar categoría a los productos seleccionados"
                  >
                    <FolderHeart size={16} className="group-hover:scale-110 transition-transform" />
                    <span className="text-[8px] font-bold uppercase tracking-widest">Categoría</span>
                  </button>

                  <button 
                    onClick={() => handleBulkStockStatus('out_of_stock')}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-orange-500/10 text-secondary hover:text-orange-500 border border-border hover:border-orange-500/20 transition-all group"
                  >
                    <PackageX size={16} className="group-hover:scale-110 transition-transform" />
                    <span className="text-[8px] font-bold uppercase tracking-widest">Agotados</span>
                  </button>

                  <button 
                    onClick={() => handleBulkStockStatus('available')}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-green-500/10 text-secondary hover:text-green-500 border border-border hover:border-green-500/20 transition-all group"
                  >
                    <PackageCheck size={16} className="group-hover:scale-110 transition-transform" />
                    <span className="text-[8px] font-bold uppercase tracking-widest">Disponible</span>
                  </button>

                  <button 
                    onClick={() => handleBulkActiveStatus(true)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-emerald-500/10 text-secondary hover:text-emerald-500 border border-border hover:border-emerald-500/20 transition-all group"
                  >
                    <Eye size={16} className="group-hover:scale-110 transition-transform" />
                    <span className="text-[8px] font-bold uppercase tracking-widest">Activar</span>
                  </button>

                  <button 
                    onClick={() => handleBulkActiveStatus(false)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-red-500/10 text-secondary hover:text-red-500 border border-border hover:border-red-500/20 transition-all group"
                  >
                    <EyeOff size={16} className="group-hover:scale-110 transition-transform" />
                    <span className="text-[8px] font-bold uppercase tracking-widest">Desactivar</span>
                  </button>

                  <button 
                    onClick={() => handleBulkFeaturedStatus(true)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-amber-500/10 text-secondary hover:text-amber-400 border border-border hover:border-amber-500/20 transition-all group"
                    title="Marcar como destacados"
                  >
                    <Star size={16} className="group-hover:scale-110 transition-transform fill-amber-400 text-amber-400" />
                    <span className="text-[8px] font-bold uppercase tracking-widest">Destacar</span>
                  </button>

                  <button 
                    onClick={() => handleBulkFeaturedStatus(false)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-zinc-500/10 text-secondary hover:text-primary border border-border hover:border-zinc-500/20 transition-all group"
                    title="Quitar de destacados"
                  >
                    <Star size={16} className="group-hover:scale-110 transition-transform text-secondary" />
                    <span className="text-[8px] font-bold uppercase tracking-widest">No Destacar</span>
                  </button>

                  {products.some(p => selectedProductIds.includes(p.id) && p.parent_product_id) && (
                    <button 
                      onClick={handleBulkUnlink}
                      className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-orange-400/10 text-secondary hover:text-orange-400 border border-border hover:border-orange-400/20 transition-all group"
                    >
                      <Link2Off size={16} className="group-hover:scale-110 transition-transform" />
                      <span className="text-[8px] font-bold uppercase tracking-widest">Desvincular</span>
                    </button>
                  )}

                  {isGeneralAdmin && catalog && (
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = products
                          .filter(p => selectedProductIds.includes(p.id))
                          .map(toAdCandidate);
                        if (chosen.length > 0) {
                          setAdPromoteProducts(chosen);
                        }
                      }}
                      className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-surface-hover hover:bg-accent/10 text-secondary hover:text-accent border border-border hover:border-accent/20 transition-all group"
                      title="Agregar productos seleccionados a anuncios"
                    >
                      <Megaphone size={16} className="group-hover:scale-110 transition-transform" />
                      <span className="text-[8px] font-bold uppercase tracking-widest">Anunciar</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : isOwner ? (
          /* Switch Moderno Adaptativo (Triple o Doble) */
          <div className="relative flex p-1 bg-surface-hover rounded-2xl border border-border backdrop-blur-sm">
            <button
              onClick={() => setView('products')}
              className={`relative z-10 flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all duration-300 min-w-0 ${
                view === 'products' ? 'text-accent' : 'text-secondary hover:text-primary'
              }`}
            >
              <Package size={18} className={view === 'products' ? 'animate-pulse' : ''} />
              <span className="font-bold text-[9px] sm:text-[10px] uppercase tracking-wider text-center truncate w-full px-1">Productos</span>
            </button>

            <button
              onClick={() => setView('individual')}
              className={`relative z-10 flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all duration-300 min-w-0 ${
                view === 'individual' ? 'text-accent' : 'text-secondary hover:text-primary'
              }`}
            >
              <MessageSquare size={18} className={view === 'individual' ? 'animate-pulse' : ''} />
              <span className="font-bold text-[9px] sm:text-[10px] uppercase tracking-wider text-center truncate w-full px-1">Mensajes</span>
            </button>

            {isPremium && hasInstance && (
              <button
                onClick={() => setView('sequences')}
                className={`relative z-10 flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all duration-300 min-w-0 ${
                  view === 'sequences' ? 'text-accent' : 'text-secondary hover:text-primary'
                }`}
              >
                <Zap size={18} className={view === 'sequences' ? 'animate-pulse' : ''} />
                <span className="font-bold text-[9px] sm:text-[10px] uppercase tracking-wider text-center truncate w-full px-1">Secuencia</span>
              </button>
            )}

            {/* Indicador Deslizante Adaptativo */}
            <div 
              className="absolute top-1.5 bottom-1.5 left-1.5 transition-all duration-500 ease-out bg-primary/10 rounded-xl border border-primary/10 shadow-lg shadow-accent/10"
              style={{ 
                width: (isPremium && hasInstance) ? 'calc((100% - 12px) / 3)' : 'calc((100% - 8px) / 2)',
                transform: (isPremium && hasInstance)
                  ? `translateX(${view === 'products' ? '0%' : view === 'individual' ? '100%' : view === 'sequences' ? '200%' : '0%'})`
                  : `translateX(${view === 'products' ? '0%' : view === 'individual' ? '100%' : '0%'})`
              }}
            />
          </div>
        ) : (
          /* Vista simple para colaboradores */
          <div className="flex items-center justify-between px-3 py-3 border border-border bg-surface-hover rounded-2xl">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary flex items-center gap-2">
              <Package size={14} className="text-accent" />
              Gestión de Productos (Colaboración)
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 sm:px-3 py-2.5 pb-24">
        {view === 'products' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            
            {/* Buscador y Ordenación */}
            <div className="flex items-center gap-1.5 mb-2.5 flex-1">
              <Input
                type="text"
                placeholder="Buscar por nombre, descripción o precio…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                icon={Search}
                className="!h-8 py-0 !text-xs font-bold placeholder:!text-xs placeholder:font-bold"
                rightElement={
                  searchQuery ? (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="text-secondary hover:text-primary transition-colors p-1 cursor-pointer"
                      title="Limpiar búsqueda"
                    >
                      <X size={16} />
                    </button>
                  ) : undefined
                }
              />
              
              <button
                type="button"
                onClick={handleAutoCategorizeUncategorized}
                disabled={isAutoCategorizing}
                title="Auto-categorizar productos sin categoría con IA"
                aria-label="Auto-categorizar con IA"
                className="flex-shrink-0 h-8 px-2.5 flex items-center justify-center gap-1.5 bg-purple-500/10 border border-purple-500/25 text-purple-600 dark:text-purple-400 rounded-lg hover:bg-purple-500/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Sparkles size={15} className={isAutoCategorizing ? 'animate-spin' : ''} />
                <span className="hidden sm:inline text-[11px] font-bold">Auto-categorizar</span>
              </button>

              <button
                type="button"
                onClick={toggleGroupByCategory}
                aria-pressed={isCategoryGroupedView}
                aria-label={isCategoryGroupedView ? 'Desactivar organización por categoría' : 'Organizar productos por categoría'}
                title={isCategoryGroupedView ? 'Desactivar organización por categoría' : 'Organizar productos por categoría'}
                className={`flex-shrink-0 w-8 h-8 flex items-center justify-center border rounded-lg transition-colors cursor-pointer ${
                  isCategoryGroupedView
                    ? 'bg-[var(--accent)] text-[var(--accent-text)] border-[var(--accent)]'
                    : 'bg-surface-hover border-border text-secondary hover:text-primary hover:bg-surface'
                }`}
              >
                <Layers size={16} />
              </button>

              <DropdownMenu
                trigger={
                  <button type="button" className="flex-shrink-0 w-8 h-8 flex items-center justify-center bg-surface-hover border border-border rounded-lg hover:bg-surface transition-colors" title="Ordenar">
                    <ArrowUpDown size={18} className="text-accent" />
                  </button>
                }
                items={[
                  {
                    label: 'Destacados y categoría',
                    icon: sortField === 'position' ? Check : GripVertical,
                    onClick: () => { setSortField('position'); setSortOrder('asc'); }
                  },
                  {
                    label: 'Por categoría',
                    icon: sortField === 'category' ? Check : Layers,
                    onClick: () => {
                      if (sortedCategories.length === 0) {
                        toast('Crea categorías para organizar tus productos');
                        setIsCategoriesModalOpen(true);
                        return;
                      }
                      setSortField('category');
                      setSortOrder('asc');
                      setGroupByCategory(true);
                      try {
                        localStorage.setItem('matum_catalog_group_by_category', 'true');
                      } catch {
                        // ignore
                      }
                    }
                  },
                  {
                    label: 'Nombre (A-Z)',
                    icon: sortField === 'name' && sortOrder === 'asc' ? Check : SortAsc,
                    onClick: () => { setSortField('name'); setSortOrder('asc'); }
                  },
                  {
                    label: 'Nombre (Z-A)',
                    icon: sortField === 'name' && sortOrder === 'desc' ? Check : SortDesc,
                    onClick: () => { setSortField('name'); setSortOrder('desc'); }
                  },
                  {
                    label: 'Precio: Menor a Mayor',
                    icon: sortField === 'price' && sortOrder === 'asc' ? Check : SortAsc,
                    onClick: () => { setSortField('price'); setSortOrder('asc'); }
                  },
                  {
                    label: 'Precio: Mayor a Menor',
                    icon: sortField === 'price' && sortOrder === 'desc' ? Check : SortDesc,
                    onClick: () => { setSortField('price'); setSortOrder('desc'); }
                  }
                ]}
              />
            </div>

            {/* Chips de Categorías */}
            <CategoryRail
              categories={categories}
              selected={selectedCategoryId}
              onSelect={setSelectedCategoryId}
              showUncategorized={true}
              allLabel="Todos"
              uncategorizedLabel="Sin categoría"
              alwaysShowRail={true}
              className="mb-2.5"
              trailingAction={
                <button
                  type="button"
                  onClick={() => setIsCategoriesModalOpen(true)}
                  className="flex-shrink-0 w-7 h-7 flex items-center justify-center bg-surface-hover border border-dashed border-border rounded-full hover:bg-surface text-secondary hover:text-primary transition-all cursor-pointer"
                  title="Gestionar Categorías"
                  aria-label="Gestionar Categorías"
                >
                  <FolderHeart size={14} />
                </button>
              }
            />

            {selectedCategoryId === 'none' && products.length > 0 && (
              <div className="mb-3 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-purple-500/5 border border-purple-500/20">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-primary flex items-center gap-1.5">
                    <Sparkles size={14} className="text-purple-500 shrink-0" />
                    <span>Categorizar productos sin categoría con IA</span>
                  </p>
                  <p className="text-[11px] text-secondary truncate">
                    Usa categorías de este catálogo, de otras tiendas o crea nuevas si es necesario.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleAutoCategorizeUncategorized}
                  loading={isAutoCategorizing}
                  disabled={isAutoCategorizing}
                  icon={Sparkles}
                  className="shrink-0 h-8 px-3 text-xs"
                >
                  Categorizar con IA
                </Button>
              </div>
            )}

            {sharedContentList.length > 0 && (
              <div className="mb-4 space-y-1">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-secondary px-1 mb-1 flex justify-between items-center">
                  <span>Productos en espera ({sharedContentList.length})</span>
                  <span className="text-[8px] lowercase opacity-60">Arraste a la izquierda para borrar</span>
                </p>
                {sharedContentList.map((item, index) => (
                  <SwipeableShareBanner
                    key={index}
                    item={item}
                    onRegister={() => {
                      if (canAddProduct) {
                        setEditingProduct(null);
                        setPrefillIndex(index);
                        setIsProdFormOpen(true);
                      } else {
                        setShowUpgrade(true);
                      }
                    }}
                    onDelete={() => removeSharedContent(index)}
                  />
                ))}
              </div>
            )}

            {prodLoading && products.length === 0 ? (
              <div className="grid gap-2.5">
                {[1, 2, 3].map(i => (
                  <div key={i} className="card p-4 flex gap-4">
                    <Skeleton className="w-20 h-20 rounded-xl flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-5 w-3/4" />
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-6 w-20" />
                    </div>
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <EmptyState
                icon={searchQuery ? Search : Package}
                title={searchQuery ? "Sin resultados" : "Sin productos"}
                description={searchQuery ? `No encontramos productos que coincidan con "${searchQuery}"` : "Agrega los productos que deseas mostrar en este catálogo."}
                actionLabel={searchQuery ? "Limpiar búsqueda" : "Agregar Producto"}
                onAction={searchQuery ? () => setSearchQuery('') : handleAddAction}
              />
            ) : isCategoryGroupedView ? (
              <DragDropContext onDragEnd={onDragEnd}>
                <div className="space-y-3">
                  {groupedProducts.map((group) => {
                    const isCollapsed = !!collapsedCategories[group.key];
                    const catIdx =
                      group.categoryId !== null
                        ? sortedCategories.findIndex((c) => Number(c.id) === Number(group.categoryId))
                        : -1;
                    const showReorderCategoryControls =
                      isOwner &&
                      group.categoryId !== null &&
                      sortedCategories.length > 1 &&
                      selectedCategoryId === null &&
                      !debouncedSearch.trim();

                    return (
                      <section key={group.key} className="space-y-2">
                        <div
                          role="button"
                          tabIndex={0}
                          aria-expanded={!isCollapsed}
                          onClick={() => toggleCategoryCollapse(group.key)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleCategoryCollapse(group.key);
                            }
                          }}
                          className="flex items-center gap-2 py-1.5 px-2.5 rounded-xl bg-surface/90 hover:bg-surface border border-border cursor-pointer select-none transition-colors"
                        >
                          <span
                            className={`w-6 h-6 rounded-lg inline-flex items-center justify-center border flex-shrink-0 ${
                              group.isFeaturedGroup
                                ? 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                                : 'bg-[var(--accent)]/15 text-[var(--accent)] border-[var(--accent)]/30'
                            }`}
                          >
                            {group.isFeaturedGroup ? (
                              <Star size={13} className="fill-amber-400 text-amber-400" />
                            ) : group.icon ? (
                              <CategoryIcon name={group.icon} size={13} />
                            ) : (
                              <Folder size={13} />
                            )}
                          </span>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-primary truncate">
                            {group.name}
                          </h3>
                          <div className="h-px flex-1 bg-border/70 mx-1" />
                          <span className="text-[10px] font-bold text-secondary tabular-nums px-1.5 py-0.5 rounded-md bg-background border border-border">
                            {group.items.length}
                          </span>
                          {showReorderCategoryControls && (
                            <div
                              className="flex items-center gap-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={catIdx <= 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (group.categoryId !== null) {
                                    handleMoveCategory(group.categoryId, 'up');
                                  }
                                }}
                                aria-label={`Subir categoría ${group.name}`}
                                title="Subir categoría"
                                className="p-1 text-secondary hover:text-primary hover:bg-surface-hover rounded-md transition-colors disabled:opacity-30"
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={catIdx === -1 || catIdx >= sortedCategories.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (group.categoryId !== null) {
                                    handleMoveCategory(group.categoryId, 'down');
                                  }
                                }}
                                aria-label={`Bajar categoría ${group.name}`}
                                title="Bajar categoría"
                                className="p-1 text-secondary hover:text-primary hover:bg-surface-hover rounded-md transition-colors disabled:opacity-30"
                              >
                                <ArrowDown size={12} />
                              </button>
                            </div>
                          )}
                          <span className="text-secondary">
                            {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                          </span>
                        </div>

                        {!isCollapsed && (
                          <Droppable droppableId={group.droppableId} isDropDisabled={!canDragProducts}>
                            {(provided, snapshot) => (
                              <div
                                {...provided.droppableProps}
                                ref={provided.innerRef}
                                className={`grid grid-cols-1 gap-2 transition-colors ${
                                  snapshot.isDraggingOver
                                    ? 'ring-1 ring-[var(--accent)]/50 bg-[var(--accent)]/5 rounded-xl p-1'
                                    : ''
                                }`}
                              >
                                {group.items.length === 0 ? (
                                  <div className="min-h-[44px] border border-dashed border-border rounded-xl flex items-center justify-center text-[11px] text-secondary">
                                    {canDragProducts
                                      ? 'Arrastra productos aquí'
                                      : 'Sin productos en esta categoría'}
                                  </div>
                                ) : (
                                  group.items.map((product, index) => (
                                    <Draggable
                                      key={product.id}
                                      draggableId={product.id}
                                      index={index}
                                      isDragDisabled={!canDragProducts}
                                    >
                                      {(provided, snapshot) => (
                                        <div
                                          ref={provided.innerRef}
                                          {...provided.draggableProps}
                                          className={`${snapshot.isDragging ? 'z-50' : ''}`}
                                        >
                                          <ProductCard
                                            product={product}
                                            isSelected={selectedProductIds.includes(product.id)}
                                            onSelect={toggleSelectProduct}
                                            dragHandleProps={canDragProducts ? provided.dragHandleProps : undefined}
                                            shareTemplate={catalog?.share_template}
                                            catalogId={catalog?.id}
                                            catalogName={catalog?.name}
                                            catalogLogoUrl={catalog?.logo_url}
                                            catalogSlogan={catalog?.slogan}
                                            catalogPrimaryColor={catalog?.primary_color}
                                            catalogSlug={catalog?.slug}
                                            contactNumber={user?.phone}
                                            displayCurrency={catalog?.display_currency}
                                            usdToCupRate={catalog?.usd_to_cup_rate}
                                            cupToUsdRate={catalog?.cup_to_usd_rate}
                                            ownerPlan={user?.plan}
                                            referralCode={user?.referral_code}
                                            appUrl={getAppUrl()}
                                            onEdit={(p) => {
                                              setEditingProduct(p);
                                              setIsProdFormOpen(true);
                                            }}
                                            onDelete={setProductToDelete}
                                            onSendNow={hasInstance ? sendSingleProduct : undefined}
                                            isSending={sendingIds.has(`prod_${product.id}`)}
                                            onOutOfStock={(p) => setProductToAgotado(p)}
                                            onAvailable={(p) => setProductToAvailable(p)}
                                            onToggleActive={handleToggleProductActive}
                                            onToggleFeatured={toggleProductFeatured}
                                            onUnlink={handleUnlinkProduct}
                                            onPromoteAd={
                                              isGeneralAdmin && catalog
                                                ? (p) => setAdPromoteProducts([toAdCandidate(p)])
                                                : undefined
                                            }
                                            isPromotedInAds={isGeneralAdmin && promotedProductIds.has(product.id)}
                                          />
                                        </div>
                                      )}
                                    </Draggable>
                                  ))
                                )}
                                {provided.placeholder}
                              </div>
                            )}
                          </Droppable>
                        )}
                      </section>
                    );
                  })}

                  {hasMore && (
                    <div
                      ref={sentinelRef}
                      className="h-20 flex items-center justify-center"
                    >
                      {prodLoading && (
                        <div className="flex flex-col items-center gap-2">
                          <RotateCcw className="animate-spin text-[var(--accent)]" size={20} />
                          <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Cargando más…</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </DragDropContext>
            ) : (
              <DragDropContext onDragEnd={onDragEnd}>
                <Droppable droppableId="products-list">
                  {(provided) => (
                    <div 
                      {...provided.droppableProps} 
                      ref={provided.innerRef}
                      className="grid grid-cols-1 gap-2"
                    >
                      {orderedFlatProducts.map((product, index) => (
                        <Draggable 
                          key={product.id} 
                          draggableId={product.id} 
                          index={index}
                          isDragDisabled={!canDragProducts}
                        >
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={`${snapshot.isDragging ? 'z-50' : ''}`}
                            >
                                  <ProductCard
                                    product={product}
                                    category={
                                      product.category_id != null
                                        ? categoryMap.get(Number(product.category_id)) ?? null
                                        : null
                                    }
                                    isSelected={selectedProductIds.includes(product.id)}
                                    onSelect={toggleSelectProduct}
                                    dragHandleProps={canDragProducts ? provided.dragHandleProps : undefined}
                                    shareTemplate={catalog?.share_template}
                                    catalogId={catalog?.id}
                                    catalogName={catalog?.name}
                                    catalogLogoUrl={catalog?.logo_url}
                                    catalogSlogan={catalog?.slogan}
                                    catalogPrimaryColor={catalog?.primary_color}
                                    catalogSlug={catalog?.slug}
                                    contactNumber={user?.phone}
                                    displayCurrency={catalog?.display_currency}
                                    usdToCupRate={catalog?.usd_to_cup_rate}
                                    cupToUsdRate={catalog?.cup_to_usd_rate}
                                    ownerPlan={user?.plan}
                                    referralCode={user?.referral_code}
                                    appUrl={getAppUrl()}
                                    onEdit={(p) => {
                                      setEditingProduct(p);
                                      setIsProdFormOpen(true);
                                    }}
                                    onDelete={setProductToDelete}
                                    onSendNow={hasInstance ? sendSingleProduct : undefined}
                                    isSending={sendingIds.has(`prod_${product.id}`)}
                                    onOutOfStock={(p) => setProductToAgotado(p)}
                                    onAvailable={(p) => setProductToAvailable(p)}
                                    onToggleActive={handleToggleProductActive}
                                    onToggleFeatured={toggleProductFeatured}
                                    onUnlink={handleUnlinkProduct}
                                    onPromoteAd={
                                      isGeneralAdmin && catalog
                                        ? (p) => setAdPromoteProducts([toAdCandidate(p)])
                                        : undefined
                                    }
                                    isPromotedInAds={isGeneralAdmin && promotedProductIds.has(product.id)}
                                  />
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                      
                      {/* Sentinel for infinite scroll */}
                      {hasMore && (
                        <div 
                          ref={sentinelRef} 
                          className="h-20 flex items-center justify-center"
                        >
                          {prodLoading && (
                            <div className="flex flex-col items-center gap-2">
                              <RotateCcw className="animate-spin text-[var(--accent)]" size={20} />
                              <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Cargando más…</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>

            )}
          </div>
        )}
        
        {view === 'individual' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {msgLoading ? (
              <div className="grid gap-2.5">
                {[1, 2, 3].map(i => (
                  <div key={i} className="card p-6 space-y-4">
                    <div className="flex justify-between">
                      <Skeleton className="h-6 w-1/3" />
                      <div className="flex gap-2">
                        <Skeleton className="h-8 w-8 rounded-lg" />
                        <Skeleton className="h-8 w-8 rounded-lg" />
                      </div>
                    </div>
                    <Skeleton className="h-16 w-full" />
                  </div>
                ))}
              </div>
            ) : messages.filter(m => m.is_individual).length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="Sin mensajes"
                description="Configura mensajes predefinidos para responder o enviar a tus clientes."
                actionLabel="Nuevo Mensaje"
                onAction={handleAddAction}
              />
            ) : (
              <DragDropContext onDragEnd={onDragEnd}>
                <Droppable droppableId="individual-messages">
                  {(provided) => (
                    <div 
                      {...provided.droppableProps} 
                      ref={provided.innerRef}
                      className="grid gap-2.5"
                    >
                      {messages.filter(m => m.is_individual).map((message, index) => (
                        <Draggable key={message.id} draggableId={message.id} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={`${snapshot.isDragging ? 'z-50' : ''}`}
                            >
                                <MessageCard
                                  message={message}
                                  isSelected={selectedMessageIds.includes(message.id)}
                                  onSelect={toggleSelectMessage}
                                  dragHandleProps={provided.dragHandleProps}
                                  onEdit={(m) => {
                                    setEditingMessage(m);
                                    setIsMsgFormOpen(true);
                                  }}
                                  onDelete={setMessageToDelete}
                                  onSendNow={hasInstance ? sendSingleMessage : undefined}
                                  isSending={sendingIds.has(`msg_${message.id}`)}
                                  onToggleSequence={hasInstance ? toggleMessageSequence : undefined}
                                />
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>
            )}
          </div>
        )}

        {view === 'sequences' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {!isConnected && (
              <div className="flex items-center gap-3 p-4 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-orange-600 dark:text-orange-400">
                <AlertCircle size={18} className="flex-shrink-0" />
                <div className="text-xs">
                  <span className="font-bold">WhatsApp Desconectado:</span> Las secuencias no se enviarán automáticamente. Por favor, ve a la configuración y conecta tu número.
                </div>
              </div>
            )}
            {/* Control de Secuencia Minimalista */}
            <div className="flex items-center justify-between p-3 bg-surface border border-border rounded-2xl gap-4 shadow-sm">
              <Button 
                variant="ghost" 
                size="sm" 
                className="bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)] hover:text-accent-text border-[var(--accent)]/30 px-4 py-5 rounded-xl text-[10px] font-bold uppercase tracking-widest"
                icon={Send} 
                loading={sendingIds.has(`catalog_${catalogId}`)}
                onClick={() => catalogId && sendCatalogToGroups(catalogId)}
              >
                Enviar ahora
              </Button>

              <div className="flex items-center gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Clock}
                  className="bg-surface-hover text-primary hover:bg-surface border-border px-4 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest"
                  onClick={() => setIsScheduleModalOpen(true)}
                >
                  Programar
                </Button>
                
                <div className="flex items-center gap-2 pr-1">
                  <Switch
                    checked={catalog?.is_sequence_scheduled || false}
                    onChange={(checked) => updateSequenceScheduled(checked)}
                  />
                </div>
              </div>
            </div>

            {msgLoading ? (
              <div className="grid gap-2.5">
                {[1, 2, 3].map(i => (
                  <div key={i} className="card p-6 flex items-center gap-4">
                    <Skeleton className="h-8 w-8 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-5 w-1/2" />
                      <Skeleton className="h-4 w-1/3" />
                    </div>
                    <Skeleton className="h-6 w-6 rounded" />
                  </div>
                ))}
              </div>
            ) : messages.filter(m => m.is_sequence).length === 0 ? (
              <EmptyState
                icon={Zap}
                title="Sin secuencia"
                description="Marca tus mensajes como 'Secuencia' para que aparezcan aquí y se envíen automáticamente."
                actionLabel="Nuevo Mensaje"
                onAction={() => {
                  setEditingMessage(null);
                  setIsMsgFormOpen(true);
                }}
              />
            ) : (
              <DragDropContext onDragEnd={onDragEnd}>
                <Droppable droppableId="sequence-messages">
                  {(provided) => (
                    <div 
                      {...provided.droppableProps} 
                      ref={provided.innerRef}
                      className="grid gap-2.5"
                    >
                      {messages.filter(m => m.is_sequence).map((message, index) => (
                        <Draggable key={message.id} draggableId={message.id} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={`${snapshot.isDragging ? 'z-50' : ''}`}
                            >
                                <MessageCard
                                  message={message}
                                  isSelected={selectedMessageIds.includes(message.id)}
                                  onSelect={toggleSelectMessage}
                                  dragHandleProps={provided.dragHandleProps}
                                  productCount={products.filter(p => p.is_active !== false).length}
                                  onEdit={(m) => {
                                    setEditingMessage(m);
                                    setIsMsgFormOpen(true);
                                  }}
                                  onDelete={setMessageToDelete}
                                  onSendNow={hasInstance ? sendSingleMessage : undefined}
                                  isSending={sendingIds.has(`msg_${message.id}`)}
                                  onToggleSequence={hasInstance ? toggleMessageSequence : undefined}
                                />
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>
            )}
          </div>
        )}

        {view === 'groups' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-4">
            {groupsLoading ? (
              <div className="grid gap-2.5">
                {[1, 2].map(i => (
                  <div key={i} className="card p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <div className="space-y-1">
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-3 w-48" />
                      </div>
                    </div>
                    <Skeleton className="h-8 w-8 rounded-lg" />
                  </div>
                ))}
              </div>
            ) : linkedGroups.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Sin grupos"
                description="Vincula los grupos de WhatsApp donde deseas enviar este catálogo."
                actionLabel="Vincular Grupos"
                onAction={() => setIsLinkGroupOpen(true)}
              />
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1 mb-2 bg-surface-hover/20 p-3 rounded-2xl border border-border/40">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[1, 2, 3].map(num => {
                        const hasData = presets[num] && presets[num].length > 0;
                        return (
                          <button
                            key={num}
                            onPointerDown={(e) => handlePresetPointerDown(e, num)}
                            onPointerUp={(e) => handlePresetPointerUp(e, num)}
                            onPointerCancel={() => handlePresetPointerCancel(num)}
                            onPointerLeave={() => handlePresetPointerCancel(num)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all select-none duration-200 active:scale-95 ${
                              hasData 
                                ? 'bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/20 shadow-md shadow-accent/5' 
                                : 'bg-surface border border-dashed border-white/10 text-[var(--text-secondary)] hover:border-white/20 hover:text-[var(--text-primary)]'
                            }`}
                            title={hasData ? `Aplicar G${num} con ${presets[num].length} grupos (Mantén presionado para sobrescribir)` : `G${num} vacío (Mantén presionado para guardar actual)`}
                          >
                            {hasData ? <Zap size={12} className="text-[var(--accent)]" /> : <ZapOff size={12} className="opacity-50" />}
                            <span>G{num}</span>
                            {hasData && (
                              <span className="ml-0.5 text-[9px] bg-[var(--accent)]/20 px-1.5 py-0.5 rounded-full font-bold">
                                {presets[num].length}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[9px] text-[var(--text-secondary)] opacity-60">
                      * Clic para aplicar. Mantén presionado (1.2s) para guardar los grupos activos actuales.
                    </span>
                  </div>

                  <Button 
                    variant="secondary" 
                    size="sm" 
                    icon={Plus}
                    onClick={() => setIsLinkGroupOpen(true)}
                    className="bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 border-[var(--accent)]/20"
                  >
                    Vincular más grupos
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-4 w-full">
                  {linkedGroups.map(group => (
                    <GroupCard
                      key={group.id}
                      group={group}
                      onUnlink={() => setGroupUnlinkId(group.id)}
                      onToggle={toggleGroupStatus}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="fixed bottom-16 right-4 z-20">
        <Button 
          size="lg"
          className="w-10 h-10 rounded-full shadow-lg flex items-center justify-center p-0" 
          icon={Plus}
          iconSize={24}
          onClick={handleAddAction}
          title={view === 'products' ? 'Nuevo Producto' : view === 'groups' ? 'Vincular Grupos' : 'Nuevo Mensaje'}
        />
      </div>

      {/* Evolution Config Modal */}
      <Modal 
        isOpen={isEvolutionOpen} 
        onClose={() => setIsEvolutionOpen(false)} 
        title="Configurar WhatsApp"
      >
        <div className="py-4">
          <EvolutionConfig 
            catalogId={catalogId} 
            onConnected={() => {
              setIsEvolutionOpen(false);
              // Solo abrir modal de grupos en la primera conexión (sin grupos vinculados)
              if (linkedGroups.length === 0) {
                setIsLinkGroupOpen(true);
              }
            }}
          />
        </div>
      </Modal>

      {/* Modales de Producto */}
      <ProductFormModal
        isOpen={isProdFormOpen}
        onClose={() => {
          setIsProdFormOpen(false);
          setPrefillIndex(null);
        }}
        product={editingProduct}
        prefilledData={prefillIndex !== null ? sharedContentList[prefillIndex] : null}
        categories={categories}
        catalogId={catalogId}
        usdToCupRate={catalog?.usd_to_cup_rate}
        cupToUsdRate={catalog?.cup_to_usd_rate}
        onCategoryCreated={() => {
          getCategories();
        }}
        onUnlink={handleUnlinkProduct}
        onSaveBadges={async (prod, badges) => {
          const ok = await updateProductBadges(prod, badges);
          if (ok) {
            const normalized = normalizeProductBadges(badges);
            setEditingProduct(prev =>
              prev && prev.id === prod.id
                ? {
                    ...prev,
                    badges: normalized,
                    price_drop_percent: null,
                    price_drop_expires_at: null,
                  }
                : prev
            );
          }
          return ok;
        }}
        onSave={async (form, id, file, shouldSend) => {
          try {
            const product = await saveProduct(form, id, file);
            if (product) {
              refreshLimits();
              if (shouldSend) {
                await sendProductAvailable(product);
              }
              if (prefillIndex !== null) {
                removeSharedContent(prefillIndex);
                setPrefillIndex(null);
              }
              return true;
            }
            return false;
          } catch (err) {
            return false;
          }
        }}
        loading={prodLoading}
      />

      {catalogId && (
        <ManageCategoriesModal
          isOpen={isCategoriesModalOpen}
          onClose={() => setIsCategoriesModalOpen(false)}
          catalogId={catalogId}
          zIndex="z-[60]"
          onCategoryCreated={(newCat) => {
            getCategories();
            if (isBulkCategoryModalOpen && newCat?.id) {
              setBulkCategorySelection(newCat.id);
            }
          }}
          onCategoriesChange={() => {
            getCategories();
            getProducts(true);
          }}
        />
      )}

      {/* Modal de Asignación Masiva de Categoría */}
      <Modal
        isOpen={isBulkCategoryModalOpen}
        onClose={() => {
          if (!isBulkAssigningCategory) {
            setIsBulkCategoryModalOpen(false);
          }
        }}
        title="Asignar Categoría"
        footer={
          <div className="flex items-center justify-between w-full gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsBulkCategoryModalOpen(false)}
              disabled={isBulkAssigningCategory}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleBulkAssignCategory}
              disabled={bulkCategorySelection === null || isBulkAssigningCategory}
              loading={isBulkAssigningCategory}
              icon={Check}
            >
              Asignar ({selectedProductIds.length})
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <p className="text-xs text-secondary">
              Elige la categoría para{' '}
              <span className="font-bold text-primary">
                {selectedProductIds.length} producto{selectedProductIds.length > 1 ? 's' : ''} seleccionado{selectedProductIds.length > 1 ? 's' : ''}
              </span>:
            </p>
            {catalogId && (
              <button
                type="button"
                onClick={() => setIsCategoriesModalOpen(true)}
                className="flex items-center gap-1 text-[11px] font-bold text-accent hover:underline shrink-0 cursor-pointer"
              >
                <Plus size={13} />
                <span>Nueva / Gestionar</span>
              </button>
            )}
          </div>

          {categories.length > 0 && (
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
              />
              <input
                type="text"
                value={bulkCategorySearchQuery}
                onChange={(e) => setBulkCategorySearchQuery(e.target.value)}
                placeholder="Buscar categoría..."
                aria-label="Buscar categoría"
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-surface-hover/50 border border-border text-sm text-primary placeholder:text-secondary/60 focus:outline-none focus:border-accent focus:bg-background transition-all"
              />
              {bulkCategorySearchQuery && (
                <button
                  type="button"
                  onClick={() => setBulkCategorySearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary hover:text-primary p-1 rounded-full cursor-pointer"
                  title="Limpiar búsqueda"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          <div className="space-y-1.5 max-h-[55vh] overflow-y-auto pr-0.5">
            {categories.length === 0 && (
              <div className="p-4 rounded-2xl border border-dashed border-border bg-surface-hover/30 text-center space-y-2 mb-2">
                <p className="text-xs font-bold text-secondary">
                  Aún no hay categorías creadas en este catálogo
                </p>
                {catalogId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={Plus}
                    onClick={() => setIsCategoriesModalOpen(true)}
                  >
                    Crear primera categoría
                  </Button>
                )}
              </div>
            )}

            {(() => {
              const filteredBulkCategories = filterCategoriesByQuery(
                categories,
                bulkCategorySearchQuery
              );
              const normalizedBulkSearch = normalizeCategorySearchText(bulkCategorySearchQuery);
              const showNoneOption =
                !normalizedBulkSearch ||
                'sin categoria quitar categoria'.includes(normalizedBulkSearch);

              return (
                <>
                  {filteredBulkCategories.map((cat) => {
                    const isSelected = bulkCategorySelection === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBulkCategorySelection(cat.id)}
                        disabled={isBulkAssigningCategory}
                        className={`w-full px-3.5 py-2.5 rounded-xl border flex items-center justify-between transition-all text-left cursor-pointer ${
                          isSelected
                            ? 'bg-accent/15 border-accent text-accent font-bold shadow-sm'
                            : 'bg-surface-hover/40 border-border hover:bg-surface-hover text-primary'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                          <div
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-accent/20 border-accent/40 text-accent'
                                : 'bg-surface border-border text-accent'
                            }`}
                          >
                            <CategoryIcon name={cat.icon} size={16} />
                          </div>
                          <span className="text-sm truncate">{cat.name}</span>
                        </div>
                        {isSelected && <Check size={16} className="text-accent shrink-0" />}
                      </button>
                    );
                  })}

                  {/* Opción para quitar categoría */}
                  {showNoneOption && (
                    <button
                      type="button"
                      onClick={() => setBulkCategorySelection('none')}
                      disabled={isBulkAssigningCategory}
                      className={`w-full px-3.5 py-2.5 rounded-xl border flex items-center justify-between transition-all text-left cursor-pointer ${
                        bulkCategorySelection === 'none'
                          ? 'bg-accent/15 border-accent text-accent font-bold shadow-sm'
                          : 'bg-surface-hover/40 border-border hover:bg-surface-hover text-secondary hover:text-primary'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                        <div
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                            bulkCategorySelection === 'none'
                              ? 'bg-accent/20 border-accent/40 text-accent'
                              : 'bg-surface border-border text-secondary/70'
                          }`}
                        >
                          <Tag size={15} />
                        </div>
                        <span className="text-sm truncate">Sin categoría (quitar categoría)</span>
                      </div>
                      {bulkCategorySelection === 'none' && <Check size={16} className="text-accent shrink-0" />}
                    </button>
                  )}

                  {categories.length > 0 &&
                    filteredBulkCategories.length === 0 &&
                    !showNoneOption && (
                      <div className="py-6 px-3 text-center space-y-2 border border-dashed border-border rounded-2xl bg-surface-hover/20">
                        <p className="text-xs font-semibold text-secondary">
                          No se encontraron categorías para "{bulkCategorySearchQuery.trim()}"
                        </p>
                        <button
                          type="button"
                          onClick={() => setBulkCategorySearchQuery('')}
                          className="text-xs font-bold text-accent hover:underline cursor-pointer"
                        >
                          Limpiar búsqueda
                        </button>
                      </div>
                    )}
                </>
              );
            })()}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!productToDelete}
        onClose={() => setProductToDelete(null)}
        onConfirm={async () => {
          if (productToDelete) {
            await deleteProduct(productToDelete);
            refreshLimits();
            setProductToDelete(null);
          }
        }}
        title="Eliminar Producto"
        message="¿Estás seguro de que deseas eliminar este producto? Esta acción no se puede deshacer."
      />

      {/* Modales de Mensaje */}
      <MessageFormModal
        isOpen={isMsgFormOpen}
        onClose={() => setIsMsgFormOpen(false)}
        message={editingMessage}
        onSave={async (form, id, file) => {
          const success = await saveMessage(form, id, file);
          return !!success;
        }}
        loading={msgLoading}
      />

      <ConfirmDialog
        isOpen={!!messageToDelete}
        onClose={() => setMessageToDelete(null)}
        onConfirm={async () => {
          if (messageToDelete) {
            await deleteMessage(messageToDelete);
            setMessageToDelete(null);
          }
        }}
        title="Eliminar Mensaje"
        message="¿Estás seguro de que deseas eliminar este mensaje?"
      />

      {/* Modales de Grupos */}
      <LinkGroupsModal
        isOpen={isLinkGroupOpen}
        onClose={() => setIsLinkGroupOpen(false)}
        availableGroups={availableGroups}
        onFetch={fetchAvailableGroups}
        onLink={async (group) => {
          await linkGroup(group);
          // Opcional: toast.success('Grupo vinculado');
        }}
        loading={groupsLoading}
        error={groupsError}
      />

      <ConfirmDialog
        isOpen={!!groupUnlinkId}
        onClose={() => setGroupUnlinkId(null)}
        onConfirm={async () => {
          if (groupUnlinkId) {
            await unlinkGroup(groupUnlinkId);
            setGroupUnlinkId(null);
          }
        }}
        title="Desvincular Grupo"
        message="¿Estás seguro de que deseas desvincular este grupo?"
      />

      <ConfirmDialog
        isOpen={isRestoreOpen}
        onClose={() => setIsRestoreOpen(false)}
        onConfirm={restoreDefaultMessages}
        title="Restaurar Mensajes"
        message="¿Estás seguro de que deseas borrar todos los mensajes actuales y restaurar los mensajes predeterminados? Esta acción no se puede deshacer."
        confirmLabel="Restaurar"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={isBulkDeleteConfirmOpen}
        onClose={() => !isBulkDeleting && setIsBulkDeleteConfirmOpen(false)}
        onConfirm={executeBulkDelete}
        title="Eliminar Selección"
        message={`¿Estás seguro de que deseas eliminar los ${selectedProductIds.length + selectedMessageIds.length} ítems seleccionados? Esta acción no se puede deshacer.`}
        variant="danger"
        confirmLabel={isBulkDeleting ? "Eliminando..." : "Eliminar todos"}
        loading={isBulkDeleting}
      />

      <UpgradeModal
        isOpen={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        currentPlan={limits.products <= 8 ? 'free' : 'basic'}
        reachedLimit="products"
      />

      <ScheduleSequenceModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        schedules={catalog?.sequence_schedules || []}
        onSave={handleSaveSchedules}
      />

      {/* Modal de Agotado */}
      <Modal
        isOpen={!!productToAgotado}
        onClose={() => setProductToAgotado(null)}
        title="Marcar como Agotado"
        footer={
          <div className="flex justify-between items-center w-full">
            <Button 
              variant="ghost" 
              onClick={() => setProductToAgotado(null)}
              disabled={isAgotadoLoading}
            >
              Cancelar
            </Button>
            <div className="flex gap-2">
              <Button 
                variant={isPremium && hasInstance ? 'secondary' : 'primary'}
                onClick={async () => {
                  if (productToAgotado) {
                    setIsAgotadoLoading(true);
                    try {
                      const { error } = await supabase
                        .from('products')
                        .update({ is_out_of_stock: true, stock_status: 'out_of_stock' })
                        .eq('id', productToAgotado.id);
                      
                      if (error) throw error;
                      clearActiveAdsCache();
                      setPromotedProductIds((prev) => {
                        const next = new Set(prev);
                        next.delete(productToAgotado.id);
                        return next;
                      });
                      toast.success('Producto marcado como agotado');
                      getProducts();
                      setProductToAgotado(null);
                    } catch (err: any) {
                      toast.error('Error: ' + err.message);
                    } finally {
                      setIsAgotadoLoading(false);
                    }
                  }
                }}
                loading={isAgotadoLoading}
              >
                Confirmar
              </Button>
              {isPremium && hasInstance && (
                <Button 
                  variant="primary" 
                  icon={Send}
                  onClick={async () => {
                    if (productToAgotado) {
                      setIsAgotadoLoading(true);
                      try {
                        // 1. Actualizar DB
                        const { error } = await supabase
                          .from('products')
                          .update({ is_out_of_stock: true, stock_status: 'out_of_stock' })
                          .eq('id', productToAgotado.id);
                        
                        if (error) throw error;
                        clearActiveAdsCache();
                        setPromotedProductIds((prev) => {
                          const next = new Set(prev);
                          next.delete(productToAgotado.id);
                          return next;
                        });
                        
                        // 2. Enviar a grupos
                        await sendProductOutOfStock(productToAgotado);
                        
                        getProducts();
                        setProductToAgotado(null);
                      } catch (err: any) {
                        toast.error('Error: ' + err.message);
                      } finally {
                        setIsAgotadoLoading(false);
                      }
                    }
                  }}
                  loading={isAgotadoLoading}
                >
                  Confirmar y enviar
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-2xl bg-orange-500/10 text-orange-500">
            <PackageX size={24} />
          </div>
          <div>
            <p className="text-white font-bold mb-1">{productToAgotado?.name}</p>
            <p className="text-gray-400 text-sm leading-relaxed">
              {isPremium && hasInstance
                ? '¿Deseas marcar este producto como agotado? Puedes solo confirmarlo en el sistema o enviarlo también como aviso a los grupos de WhatsApp vinculados.'
                : '¿Deseas marcar este producto como agotado?'}
            </p>
          </div>
        </div>
      </Modal>

      {/* Modal de Disponible */}
      <Modal
        isOpen={!!productToAvailable}
        onClose={() => setProductToAvailable(null)}
        title="Marcar como Disponible"
        footer={
          <div className="flex justify-between items-center w-full">
            <Button 
              variant="ghost" 
              onClick={() => setProductToAvailable(null)}
              disabled={isAgotadoLoading}
            >
              Cancelar
            </Button>
            <div className="flex gap-2">
              <Button 
                variant={isPremium && hasInstance ? 'secondary' : 'primary'}
                onClick={async () => {
                  if (productToAvailable) {
                    setIsAgotadoLoading(true);
                    try {
                      const { error } = await supabase
                        .from('products')
                        .update({ is_out_of_stock: false, stock_status: 'available' })
                        .eq('id', productToAvailable.id);
                      
                      if (error) throw error;
                      toast.success('Producto marcado como disponible');
                      getProducts();
                      setProductToAvailable(null);
                    } catch (err: any) {
                      toast.error('Error: ' + err.message);
                    } finally {
                      setIsAgotadoLoading(false);
                    }
                  }
                }}
                loading={isAgotadoLoading}
              >
                Confirmar
              </Button>
              {isPremium && hasInstance && (
                <Button 
                  variant="primary" 
                  icon={Send}
                  onClick={async () => {
                    if (productToAvailable) {
                      setIsAgotadoLoading(true);
                      try {
                        // 1. Actualizar DB
                        const { error } = await supabase
                          .from('products')
                          .update({ is_out_of_stock: false, stock_status: 'available' })
                          .eq('id', productToAvailable.id);
                        
                        if (error) throw error;
                        clearActiveAdsCache();
                        
                        // 2. Enviar a grupos
                        await sendProductAvailable(productToAvailable);
                        
                        getProducts();
                        setProductToAvailable(null);
                      } catch (err: any) {
                        toast.error('Error: ' + err.message);
                      } finally {
                        setIsAgotadoLoading(false);
                      }
                    }
                  }}
                  loading={isAgotadoLoading}
                >
                  Confirmar y enviar
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-2xl bg-green-500/10 text-green-500">
            <PackageCheck size={24} />
          </div>
          <div>
            <p className="text-white font-bold mb-1">{productToAvailable?.name}</p>
            <p className="text-gray-400 text-sm leading-relaxed">
              {isPremium && hasInstance
                ? '¿Deseas marcar este producto nuevamente como disponible? Puedes solo confirmarlo en el sistema o enviarlo también como aviso a los grupos de WhatsApp vinculados.'
                : '¿Deseas marcar este producto nuevamente como disponible?'}
            </p>
          </div>
        </div>
      </Modal>
      <NemuImportModal
        isOpen={isNemuImportOpen}
        onClose={() => setIsNemuImportOpen(false)}
        catalogId={catalogId!}
        onSuccess={() => getProducts(true)}
      />

      <CatalogCommissionsModal
        isOpen={isCommissionsModalOpen}
        onClose={() => setIsCommissionsModalOpen(false)}
        catalogId={catalogId || ''}
        catalogName={catalog?.name || ''}
      />

      <ExchangeRatesModal
        isOpen={isExchangeRatesOpen}
        onClose={() => setIsExchangeRatesOpen(false)}
        initialUsdToCup={catalog?.usd_to_cup_rate || 1.0}
        initialCupToUsd={catalog?.cup_to_usd_rate || 1.0}
        onSave={updateExchangeRates}
      />

      <ConfirmDialog
        isOpen={isClearQueueConfirmOpen}
        onClose={() => setIsClearQueueConfirmOpen(false)}
        onConfirm={handleClearQueue}
        title="Limpiar Cola de Envío"
        message="¿Estás seguro de que deseas eliminar todos los mensajes pendientes de envío para este catálogo? Esta acción detendrá cualquier envío en curso."
        confirmLabel="Limpiar Cola"
        cancelLabel="Mantener Mensajes"
        loading={isClearingQueue}
        variant="danger"
      />

      {/* Modal de Cola de Envío */}
      <Modal
        isOpen={isQueueModalOpen}
        onClose={() => setIsQueueModalOpen(false)}
        title="Cola de Envío Pendiente"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Próximos Envíos Programados</p>
            <button 
              onClick={fetchQueueItems}
              className="text-[10px] font-bold text-[var(--accent)] hover:underline uppercase tracking-wider cursor-pointer"
              disabled={isQueueLoading}
            >
              {isQueueLoading ? 'Actualizando...' : 'Actualizar'}
            </button>
          </div>

          {isQueueLoading ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3">
              <div className="w-8 h-8 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
              <span className="text-[10px] text-gray-400 uppercase tracking-widest font-bold">Cargando cola...</span>
            </div>
          ) : queueItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
              <Clock size={36} className="text-gray-600 animate-pulse" />
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">No hay mensajes en cola</span>
              <p className="text-[10px] text-gray-500 max-w-[280px]">
                Cuando se cumpla el horario o intervalo de tus mensajes programados, aparecerán aquí antes de ser enviados.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5 max-h-[350px] overflow-y-auto pr-1">
              {queueItems.map((item) => {
                const date = new Date(item.scheduled_at);
                const localTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const payload = item.payload || {};
                const contentText = payload.text || payload.caption || 'Sin contenido';
                const isError = item.status === 'error';

                return (
                  <div 
                    key={item.id} 
                    className={`p-3 rounded-2xl bg-white/5 border flex flex-col gap-1.5 transition-all ${
                      isError ? 'border-red-500/20 bg-red-500/5' : 'border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-bold uppercase tracking-widest text-[var(--accent)] bg-[var(--accent)]/10 px-2 py-0.5 rounded-full">
                        {localTime}
                      </span>
                      <span className={`text-[8px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${
                        isError ? 'bg-red-500/20 text-red-400' : 'bg-orange-500/10 text-orange-400'
                      }`}>
                        {isError ? 'Error' : 'Pendiente'}
                      </span>
                    </div>

                    <p className="text-xs text-primary font-medium line-clamp-2 leading-relaxed">
                      {contentText}
                    </p>

                    <div className="flex items-center gap-1.5 text-[9px] text-secondary mt-1 font-semibold">
                      <span className="text-gray-400">Grupo ID:</span>
                      <span className="truncate max-w-[150px]">{item.group_id}</span>
                    </div>

                    {isError && item.error_message && (
                      <p className="text-[9px] text-red-400/80 italic mt-1 leading-relaxed bg-red-500/10 p-1.5 rounded-xl border border-red-500/10">
                        Error: {item.error_message}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 border-t border-white/5 flex gap-2">
            {queueItems.length > 0 && (
              <button
                onClick={async () => {
                  if (confirm('¿Estás seguro de que deseas vaciar toda la cola de envío pendiente de este catálogo?')) {
                    await handleClearQueue();
                    setIsQueueModalOpen(false);
                  }
                }}
                className="flex-1 py-2 px-3 rounded-xl border border-red-500/20 hover:bg-red-500/10 text-red-400 font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
              >
                Vaciar cola
              </button>
            )}
            <button
              onClick={() => setIsQueueModalOpen(false)}
              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </Modal>

      {isGeneralAdmin && (
        <QuickPromoteProductsModal
          isOpen={Boolean(adPromoteProducts)}
          products={adPromoteProducts ?? []}
          alreadyPromotedIds={promotedProductIds}
          onClose={() => setAdPromoteProducts(null)}
          onCreated={(created) => {
            setPromotedProductIds((prev) => {
              const next = new Set(prev);
              for (const ad of created) {
                if (ad.target_product_id) next.add(ad.target_product_id);
              }
              return next;
            });
            setSelectedProductIds([]);
          }}
        />
      )}
    </div>
  );
};
