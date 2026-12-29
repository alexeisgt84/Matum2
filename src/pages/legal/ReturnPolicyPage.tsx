import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { applyStoreSeo } from '../../lib/seo';
import { getAppBaseUrl } from '../../lib/urlHelper';
import { useSystemSettings } from '../../hooks/useSystemSettings';

export const ReturnPolicyPage: React.FC = () => {
  const { settings } = useSystemSettings();

  useEffect(() => {
    const baseUrl = getAppBaseUrl(settings.app_url).replace(/\/+$/, '');
    const canonicalUrl = `${baseUrl}/politica-de-devoluciones`;
    return applyStoreSeo({
      title: 'Política de Devoluciones y Reembolsos · Nazaar',
      description:
        'Conoce las condiciones para devoluciones, cambios por error o daño en entrega, reglas de domicilio y reembolsos para compras en las tiendas de Nazaar (nazaar.shop).',
      image: `${baseUrl}/icon.png`,
      url: canonicalUrl,
      canonicalUrl,
      robots: 'index, follow',
      jsonLd: {
        '@type': 'WebPage',
        name: 'Política de Devoluciones y Reembolsos · Nazaar',
        url: canonicalUrl,
        inLanguage: 'es',
        description:
          'Conoce las condiciones para devoluciones, cambios por error o daño en entrega, reglas de domicilio y reembolsos para compras en las tiendas de Nazaar (nazaar.shop).',
      },
    });
  }, [settings.app_url]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-24 space-y-6">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary hover:text-primary transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Volver a Nazaar</span>
        </Link>
      </div>

      <header className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-black text-primary tracking-tight">
          Política de Devoluciones y Reembolsos
        </h1>
        <p className="text-sm text-secondary leading-relaxed">
          Esta política regula las devoluciones, entregas y reembolsos aplicables a las compras realizadas en las
          tiendas y catálogos públicos de <strong className="text-primary">Nazaar</strong> (nazaar.shop). Última
          actualización: diciembre de 2026.
        </p>
      </header>

      <Link
        to="/politica-de-garantia"
        className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-surface border border-border hover:border-[var(--accent)]/50 transition-colors group"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck size={20} className="text-accent flex-shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-bold text-primary">
              ¿Tu producto presenta una falla técnica?
            </p>
            <p className="text-xs text-secondary">
              Consulta las Reglas y el Proceder de Garantía (plazos, embalaje y diagnóstico técnico).
            </p>
          </div>
        </div>
        <ArrowRight
          size={16}
          className="text-accent flex-shrink-0 transition-transform group-hover:translate-x-0.5"
        />
      </Link>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <PackageCheck size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Revisa al recibir</p>
          <p className="text-[11px] text-secondary">Reporta daños o errores al instante</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <Truck size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Pago de domicilio</p>
          <p className="text-[11px] text-secondary">Se abona si no hay error ni defecto</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <RefreshCw size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Reembolsos</p>
          <p className="text-[11px] text-secondary">Por el mismo medio acordado</p>
        </div>
      </div>

      <main className="space-y-6 bg-surface border border-border rounded-2xl p-5 sm:p-6 text-sm text-secondary leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">1. Política general de devoluciones</h2>
          <p>
            <strong className="text-primary">
              No se realizan cambios ni devoluciones por arrepentimiento de compra o inconformidad subjetiva con el producto.
            </strong>{' '}
            Antes de confirmar su pedido, revise cuidadosamente las especificaciones, dimensiones, fotografías y el
            plazo de garantía indicado en la ficha del artículo.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">2. Cuándo procede una devolución o reembolso</h2>
          <p>Solo procederá una devolución o reembolso en los siguientes supuestos:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-primary">Error o daño en la entrega:</strong> producto recibido dañado durante
              el transporte, con un defecto evidente de origen o distinto al solicitado, reportado al momento de la
              entrega o de inmediato por WhatsApp.
            </li>
            <li>
              <strong className="text-primary">Resolución bajo garantía:</strong> casos tramitados conforme a las{' '}
              <Link to="/politica-de-garantia" className="text-accent font-semibold hover:underline">
                Reglas y Proceder de Garantía
              </Link>{' '}
              en los que el servicio técnico determine que el desperfecto cubierto no tiene solución y la tienda opte
              por devolver el importe pagado.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">
            3. Condiciones para devolución por error o daño en entrega
          </h2>
          <p>Para validar una devolución por error en el pedido o daño al recibirlo, el cliente deberá conservar:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>El <strong className="text-primary">comprobante de venta</strong>.</li>
            <li>Todos sus <strong className="text-primary">accesorios, piezas y componentes originales</strong>.</li>
            <li>
              El <strong className="text-primary">embalaje original completo</strong> sin alteraciones (cajas, cartones,
              nailon, cintas, poliespuma y protecciones).
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">4. Servicio de domicilio y entregas</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Si el producto llega defectuoso, dañado o incorrecto, el cliente debe reportarlo al momento de recibirlo
              para coordinar la revisión o sustitución sin penalidad.
            </li>
            <li className="flex items-start gap-2 list-none -ml-5 mt-2 p-3 rounded-xl bg-background/70 border border-border text-xs">
              <Truck size={15} className="text-accent flex-shrink-0 mt-0.5" />
              <span>
                <strong className="text-primary">Pago del domicilio:</strong> Aunque el cliente decida no quedarse con
                el equipo al momento de la entrega por motivos ajenos a defectos o errores del pedido, deberá abonar
                igualmente el costo del domicilio.
              </span>
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">5. Reembolsos</h2>
          <p>
            Cuando proceda un reembolso tras la validación correspondiente, la tienda devolverá el importe por el mismo
            medio de pago acordado con el cliente (<strong className="text-primary">efectivo, transferencia o USDT</strong>).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">6. Garantías y contacto</h2>
          <p>
            Si el producto presenta fallas técnicas posteriores a la entrega dentro del período de cobertura, consulta
            el protocolo completo en{' '}
            <Link to="/politica-de-garantia" className="text-accent font-semibold hover:underline">
              Reglas y Proceder de Garantía
            </Link>
            .
          </p>
          <p className="flex items-start gap-2 pt-1">
            <MessageCircle size={16} className="text-accent flex-shrink-0 mt-0.5" />
            <span>
              Para reportar una incidencia en tu entrega o realizar cualquier consulta, escribe directamente al
              WhatsApp de la tienda correspondiente dentro de{' '}
              <Link to="/" className="text-accent font-semibold hover:underline">
                nazaar.shop
              </Link>
              .
            </span>
          </p>
        </section>
      </main>
    </div>
  );
};
