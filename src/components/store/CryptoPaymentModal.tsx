import React, { useEffect, useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  getCryptoOrderStatus,
  type CryptoOrderSession,
  type CryptoOrderStatus,
  type CryptoOrderStatusResponse,
} from '../../lib/cryptoPayments';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { WhatsAppIcon } from './SocialIcons';

interface CryptoPaymentModalProps {
  open: boolean;
  onClose: () => void;
  order: CryptoOrderSession | null;
  vendorPhone: string;
  catalogName: string;
  onPaidSendWhatsApp: (orderRef: string, uniqueAmount: number, txHash?: string | null) => void;
  onOrderTerminal?: () => void;
}

const POLL_INTERVAL_MS = 10_000;

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return '00:00';
  const totalSec = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CryptoPaymentModal: React.FC<CryptoPaymentModalProps> = ({
  open,
  onClose,
  order,
  vendorPhone,
  catalogName,
  onPaidSendWhatsApp,
  onOrderTerminal,
}) => {
  const [liveStatus, setLiveStatus] = useState<CryptoOrderStatusResponse | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [copiedField, setCopiedField] = useState<'address' | 'amount' | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const currentStatus: CryptoOrderStatus =
    liveStatus?.status ?? (remainingMs <= 0 && order ? 'expired' : 'pending');
  const confirmations = liveStatus?.confirmations ?? 0;
  const requiredConfirmations =
    liveStatus?.required_confirmations ?? order?.required_confirmations ?? 12;

  const pollStatus = useCallback(async () => {
    if (!order) return;
    setIsChecking(true);
    try {
      const res = await getCryptoOrderStatus(order.order_id, order.access_token);
      setLiveStatus(res);
      if (res.status !== 'pending' && onOrderTerminal) {
        onOrderTerminal();
      }
    } catch {
      // Silenciar errores transitorios de red en polling
    } finally {
      setIsChecking(false);
    }
  }, [order, onOrderTerminal]);

  // Resetear al cambiar de orden
  useEffect(() => {
    if (!order) {
      setLiveStatus(null);
      return;
    }
    setLiveStatus(null);
    setRemainingMs(Math.max(0, Date.parse(order.expires_at) - Date.now()));
  }, [order]);

  // Cuenta regresiva cada segundo mientras esté pendiente
  useEffect(() => {
    if (!open || !order) return;
    const updateRemaining = () => {
      setRemainingMs(Math.max(0, Date.parse(order.expires_at) - Date.now()));
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [open, order]);

  // Polling cada ~10 segundos mientras esté abierta y en estado pending
  useEffect(() => {
    if (!open || !order) return;
    if (liveStatus && liveStatus.status !== 'pending') return;

    void pollStatus();
    const interval = setInterval(() => {
      void pollStatus();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [open, order, liveStatus?.status, pollStatus]);

  if (!open || !order) return null;

  const handleCopy = async (value: string, field: 'address' | 'amount', label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success(`${label} copiado`);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error('No se pudo copiar automáticamente');
    }
  };

  const supportText =
    `Hola, tengo una consulta sobre mi pago USDT en *${catalogName}*.\n` +
    `• Referencia: *${order.order_ref}*\n` +
    `• Monto exacto: *${order.unique_amount} USDT (BEP-20)*\n` +
    `• Estado mostrado: *${currentStatus}*` +
    (liveStatus?.tx_hash ? `\n• Tx Hash: ${liveStatus.tx_hash}` : '');

  const supportUrl = buildWhatsAppUrl(vendorPhone, supportText);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pago con USDT BEP-20"
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-background border border-border rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 space-y-4 font-store animate-store-slide-up">
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-primary">
                Pagar con USDT (BEP-20)
              </h2>
              {order.network === 'bsc_testnet' && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  Testnet
                </span>
              )}
            </div>
            <p className="text-xs text-secondary mt-0.5">
              Orden: <strong className="text-primary font-mono">{order.order_ref}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full hover:bg-surface text-secondary hover:text-primary"
            aria-label="Cerrar pantalla de pago"
          >
            <X size={18} />
          </button>
        </div>

        {/* Aviso obligatorio de red */}
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-start gap-2.5 text-xs leading-relaxed">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5 text-amber-400" />
          <div>
            <p className="font-bold text-amber-300">Envía solo USDT por red BEP-20</p>
            <p className="text-[11px] text-amber-200/80 mt-0.5">
              Usa únicamente la red <strong>BNB Smart Chain (BEP-20)</strong> y envía el monto exacto con todos sus decimales.
            </p>
          </div>
        </div>

        {/* Estado en vivo */}
        {currentStatus === 'pending' && (
          <>
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface border border-border text-xs">
              <div className="flex items-center gap-2 text-secondary">
                <Clock size={14} className="text-[var(--accent)]" />
                <span>Tiempo restante</span>
              </div>
              <span className="font-mono text-sm font-bold text-primary tabular-nums">
                {formatCountdown(remainingMs)}
              </span>
            </div>

            {/* Código QR */}
            <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-white border border-border">
              <QRCodeSVG
                value={order.receiving_address}
                size={168}
                level="M"
                includeMargin={false}
              />
            </div>

            {/* Monto exacto */}
            <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                  Monto exacto a enviar
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(String(order.unique_amount), 'amount', 'Monto')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  {copiedField === 'amount' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedField === 'amount' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <p className="font-mono text-lg font-extrabold text-primary select-all">
                {order.unique_amount} USDT
              </p>
              <p className="text-[10px] text-secondary">
                Los decimales adicionales identifican tu pedido automáticamente.
              </p>
            </div>

            {/* Dirección BEP-20 */}
            <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                  Dirección receptora (BEP-20)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(order.receiving_address, 'address', 'Dirección')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  {copiedField === 'address' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedField === 'address' ? 'Copiada' : 'Copiar'}
                </button>
              </div>
              <p className="font-mono text-xs text-primary break-all select-all leading-relaxed">
                {order.receiving_address}
              </p>
            </div>

            {/* Indicador de polling en vivo */}
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface/60 border border-border/60 text-xs">
              <div className="flex items-center gap-2 text-secondary">
                <Loader2 size={14} className="animate-spin text-[var(--accent)]" />
                <span>
                  {confirmations > 0
                    ? `Confirmando transacción (${confirmations}/${requiredConfirmations})...`
                    : 'Esperando transferencia en BNB Smart Chain...'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void pollStatus()}
                disabled={isChecking}
                className="text-[11px] font-semibold text-secondary hover:text-primary inline-flex items-center gap-1"
                title="Actualizar ahora"
              >
                <RefreshCw size={12} className={isChecking ? 'animate-spin' : ''} />
              </button>
            </div>
          </>
        )}

        {currentStatus === 'paid' && (
          <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
            <CheckCircle2 size={40} className="mx-auto text-emerald-400" />
            <div>
              <h3 className="text-base font-extrabold text-emerald-300">¡Pago confirmado!</h3>
              <p className="text-xs text-secondary mt-1">
                Recibimos <strong>{order.unique_amount} USDT</strong> con{' '}
                <strong>{confirmations}</strong> confirmaciones.
              </p>
            </div>
            {liveStatus?.tx_hash && (
              <p className="text-[10px] font-mono text-secondary break-all bg-surface/80 p-2 rounded-lg border border-border">
                Tx: {liveStatus.tx_hash}
              </p>
            )}
            <button
              type="button"
              onClick={() =>
                onPaidSendWhatsApp(order.order_ref, order.unique_amount, liveStatus?.tx_hash)
              }
              className="w-full h-10 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <WhatsAppIcon size={16} />
              Enviar confirmación por WhatsApp
            </button>
          </div>
        )}

        {currentStatus === 'expired' && (
          <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 text-center space-y-2.5">
            <Clock size={34} className="mx-auto text-red-400" />
            <h3 className="text-sm font-bold text-red-300">Tiempo de pago expirado</h3>
            <p className="text-xs text-secondary leading-relaxed">
              La ventana de 30 minutos finalizó. Si aún no enviaste los USDT, cierra esta ventana y genera una nueva orden. Si ya transferiste, contáctanos por WhatsApp con tu referencia.
            </p>
          </div>
        )}

        {(currentStatus === 'underpaid' || currentStatus === 'needs_review') && (
          <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center space-y-2.5">
            <ShieldAlert size={34} className="mx-auto text-amber-400" />
            <h3 className="text-sm font-bold text-amber-300">Pago en revisión</h3>
            <p className="text-xs text-secondary leading-relaxed">
              Detectamos una transferencia con diferencia de monto o fuera de tiempo para la orden{' '}
              <strong>{order.order_ref}</strong>. Escríbenos por WhatsApp para validarla al instante.
            </p>
          </div>
        )}

        {/* Enlace visible de soporte por WhatsApp */}
        <a
          href={supportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2.5 px-3 rounded-xl border border-border bg-surface/60 hover:bg-surface text-xs font-semibold text-primary flex items-center justify-center gap-2 transition-colors"
        >
          <WhatsAppIcon size={15} />
          <span>¿Problemas con el pago? Contáctanos por WhatsApp</span>
        </a>
      </div>
    </div>
  );
};
