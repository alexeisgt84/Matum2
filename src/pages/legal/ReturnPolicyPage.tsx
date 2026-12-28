import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, MessageCircle, RefreshCw, ShieldCheck } from 'lucide-react';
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
        'Conoce las condiciones, plazos y proceso de devoluciones, cambios y reembolsos para compras realizadas en las tiendas de Nazaar (nazaar.shop).',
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
          'Conoce las condiciones, plazos y proceso de devoluciones, cambios y reembolsos para compras realizadas en las tiendas de Nazaar (nazaar.shop).',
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
          Esta política aplica a las compras realizadas en las tiendas y catálogos públicos de{' '}
          <strong className="text-primary">Nazaar</strong> (nazaar.shop). Última actualización: diciembre de 2026.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <Clock size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">7 días de plazo</p>
          <p className="text-[11px] text-secondary">Desde la recepción del pedido</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <RefreshCw size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Cambios y reembolsos</p>
          <p className="text-[11px] text-secondary">En 3 a 7 días hábiles tras revisión</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <ShieldCheck size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Defectos sin costo</p>
          <p className="text-[11px] text-secondary">Envío cubierto si llega dañado</p>
        </div>
      </div>

      <main className="space-y-5 bg-surface border border-border rounded-2xl p-5 sm:p-6 text-sm text-secondary leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">1. Plazo de devolución</h2>
          <p>
            Tienes un plazo de <strong className="text-primary">7 días naturales</strong> a partir de la recepción
            del producto para solicitar una devolución o cambio. Si la ficha del producto indica una garantía
            superior, prevalecerá el plazo de garantía especificado por la tienda.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">2. Condiciones para aceptar una devolución</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>El producto debe encontrarse sin uso, en su empaque original y con todos sus accesorios y etiquetas.</li>
            <li>
              También se aceptan devoluciones cuando el producto llega con defecto de fábrica, dañado durante el
              transporte o distinto al artículo solicitado.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">3. Productos no elegibles</h2>
          <p>
            Por razones de seguridad e higiene, no aplican devoluciones por cambio de opinión en artículos
            perecederos, productos de higiene personal abiertos ni artículos hechos bajo pedido personalizado,
            salvo que presenten defecto de origen o error en la entrega.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">4. Cómo solicitar una devolución</h2>
          <p className="flex items-start gap-2">
            <MessageCircle size={16} className="text-accent flex-shrink-0 mt-0.5" />
            <span>
              Escríbenos directamente al WhatsApp de la tienda donde realizaste tu pedido indicando el nombre del
              producto, la fecha de compra y el motivo de la devolución. Si el artículo presenta un defecto o daño,
              adjunta fotos o un video breve para agilizar la validación.
            </span>
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">5. Costos de envío de devolución</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong className="text-primary">Sin costo para el cliente</strong> cuando el producto llegue
              defectuoso, dañado o incorrecto.
            </li>
            <li>
              En devoluciones por cambio de opinión, el costo del envío de regreso corre por cuenta del comprador
              (o puede coordinarse la entrega directa con la tienda).
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">6. Reembolsos y cambios</h2>
          <p>
            Una vez recibido y verificado el estado del producto, podrás elegir entre un{' '}
            <strong className="text-primary">cambio por un artículo igual</strong> o un{' '}
            <strong className="text-primary">reembolso</strong> por el mismo medio de pago acordado con la tienda
            (efectivo, transferencia o USDT) en un plazo de <strong className="text-primary">3 a 7 días hábiles</strong>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-primary">7. Contacto</h2>
          <p>
            Para iniciar cualquier solicitud o resolver dudas sobre un pedido, contacta directamente a la tienda
            correspondiente dentro de{' '}
            <Link to="/" className="text-accent font-semibold hover:underline">
              nazaar.shop
            </Link>
            .
          </p>
        </section>
      </main>
    </div>
  );
};
