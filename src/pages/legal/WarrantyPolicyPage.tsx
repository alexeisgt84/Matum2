import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { applyStoreSeo } from '../../lib/seo';
import { getAppBaseUrl } from '../../lib/urlHelper';
import { useSystemSettings } from '../../hooks/useSystemSettings';

const WARRANTY_CATEGORIES = [
  {
    category: 'Electrodomésticos mayores y movilidad',
    examples: 'Neveras, congeladores, lavadoras y bicimotos eléctricas',
    period: 'Hasta 1 mes',
  },
  {
    category: 'Climatización',
    examples: 'Aires acondicionados y splits',
    period: '15 días a 1 mes',
  },
  {
    category: 'Televisores y paneles solares',
    examples: 'Smart TV y módulos solares fotovoltaicos',
    period: '7 a 15 días (algunos TV hasta 1 mes)',
  },
  {
    category: 'Equipos menores y accesorios',
    examples: 'Ventiladores portátiles, cables y accesorios',
    period: '1 a 3 días o sin garantía',
  },
  {
    category: 'Equipos Felicity Solar',
    examples: 'Inversores híbridos y baterías de litio LiFePO4',
    period: 'Garantía oficial Felicity Solar con sede en Cuba',
  },
  {
    category: 'Artículos marcados "Sin garantía"',
    examples: 'Moda, bolsos, hogar, accesorios menores u otros señalados',
    period: 'Sin garantía posterior a la entrega',
  },
];

const WARRANTY_STEPS = [
  {
    number: 1,
    title: 'Reporte inicial por WhatsApp',
    description:
      'Contacte al WhatsApp de la tienda indicando el nombre del producto, la fecha de compra, el comprobante y una descripción detallada de la falla. Adjunte fotos o un video breve para agilizar la evaluación.',
    icon: MessageCircle,
  },
  {
    number: 2,
    title: 'Validación de requisitos previos',
    description:
      'La tienda verifica la vigencia del plazo de garantía, el comprobante de venta, el estado de los sellos o etiquetas y la conservación del embalaje original completo antes de recibir el equipo.',
    icon: ClipboardList,
  },
  {
    number: 3,
    title: 'Entrega y recepción en tienda',
    description:
      'El cliente entrega el equipo en la dirección de la tienda junto con su embalaje original completo, comprobante y todos sus accesorios. Si se coordina recogida a domicilio, el traslado se acuerda con la tienda según las condiciones de entrega.',
    icon: PackageCheck,
  },
  {
    number: 4,
    title: 'Revisión y diagnóstico técnico (hasta 15 días naturales)',
    description:
      'A partir de la recepción del equipo, el servicio técnico dispone de hasta 15 días naturales para realizar el diagnóstico y dar una respuesta. Durante este plazo no proceden cambios inmediatos ni devoluciones de dinero.',
    icon: Wrench,
  },
  {
    number: 5,
    title: 'Resolución final',
    description:
      'Según el dictamen del servicio técnico, se aplicará la solución correspondiente:',
    icon: CheckCircle2,
    outcomes: [
      {
        label: 'Si tiene solución',
        text: 'Se realiza la reparación o ajuste correspondiente.',
      },
      {
        label: 'Si no tiene solución y está cubierto',
        text: 'La tienda podrá sustituir el equipo por otro de iguales o similares características o devolver el importe pagado (efectivo, transferencia o USDT).',
      },
      {
        label: 'Si existe alguna causal de anulación',
        text: 'Se notifica al cliente y el caso queda fuera de cobertura de garantía.',
      },
    ],
  },
];

export const WarrantyPolicyPage: React.FC = () => {
  const { settings } = useSystemSettings();

  useEffect(() => {
    const baseUrl = getAppBaseUrl(settings.app_url).replace(/\/+$/, '');
    const canonicalUrl = `${baseUrl}/politica-de-garantia`;
    return applyStoreSeo({
      title: 'Reglas y Proceder de Garantía · Nazaar',
      description:
        'Conoce las reglas, plazos por categoría, requisitos de embalaje, causales de anulación y el proceder paso a paso para tramitar una garantía en las tiendas de Nazaar (nazaar.shop).',
      image: `${baseUrl}/icon.png`,
      url: canonicalUrl,
      canonicalUrl,
      robots: 'index, follow',
      jsonLd: {
        '@type': 'WebPage',
        name: 'Reglas y Proceder de Garantía · Nazaar',
        url: canonicalUrl,
        inLanguage: 'es',
        description:
          'Conoce las reglas, plazos por categoría, requisitos de embalaje, causales de anulación y el proceder paso a paso para tramitar una garantía en las tiendas de Nazaar (nazaar.shop).',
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
          Reglas y Proceder de Garantía
        </h1>
        <p className="text-sm text-secondary leading-relaxed">
          Conoce las reglas obligatorias, los plazos por categoría y el protocolo paso a paso para tramitar una
          garantía en las tiendas y catálogos públicos de <strong className="text-primary">Nazaar</strong>{' '}
          (nazaar.shop). Última actualización: diciembre de 2026.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <ShieldCheck size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Plazo según ficha</p>
          <p className="text-[11px] text-secondary">Cada producto indica su garantía</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <Clock size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Diagnóstico técnico</p>
          <p className="text-[11px] text-secondary">Hasta 15 días naturales tras recepción</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-surface border border-border space-y-1">
          <PackageCheck size={18} className="text-accent" />
          <p className="text-xs font-bold text-primary">Embalaje obligatorio</p>
          <p className="text-[11px] text-secondary">Caja, cartones, nailon y protecciones</p>
        </div>
      </div>

      {/* Bloque 1: Reglas de la Garantía */}
      <section className="space-y-6 bg-surface border border-border rounded-2xl p-5 sm:p-6 text-sm text-secondary leading-relaxed">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <ShieldCheck size={20} className="text-accent flex-shrink-0" />
          <h2 className="font-display text-lg font-extrabold text-primary">
            Reglas de la Garantía
          </h2>
        </div>

        <div className="space-y-2">
          <h3 className="text-base font-bold text-primary">1. Alcance de la cobertura</h3>
          <p>
            La garantía cubre exclusivamente la <strong className="text-primary">revisión, ajuste, reparación o sustitución</strong>{' '}
            del equipo cuando proceda por defecto de fábrica dentro del plazo vigente.
          </p>
          <p>
            <strong className="text-primary">
              No aplica por arrepentimiento de compra ni inconformidad subjetiva con el producto.
            </strong>{' '}
            Antes de confirmar su compra, revise las especificaciones técnicas, fotos y plazo de garantía publicado en
            la ficha del artículo.
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-primary">2. Plazos de garantía por categoría</h3>
          <p>
            Los siguientes plazos son orientativos según la categoría del producto. En todos los casos{' '}
            <strong className="text-primary">prevalece el plazo exacto indicado en la ficha de cada producto</strong>{' '}
            dentro de su tienda:
          </p>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-background/70 border-b border-border text-primary">
                  <th className="py-2.5 px-3 font-bold">Categoría</th>
                  <th className="py-2.5 px-3 font-bold hidden sm:table-cell">Ejemplos</th>
                  <th className="py-2.5 px-3 font-bold">Plazo orientativo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {WARRANTY_CATEGORIES.map((row) => (
                  <tr key={row.category}>
                    <td className="py-2.5 px-3 font-semibold text-primary align-top">
                      <div>{row.category}</div>
                      <div className="sm:hidden text-[11px] font-normal text-secondary mt-0.5">{row.examples}</div>
                    </td>
                    <td className="py-2.5 px-3 text-secondary hidden sm:table-cell align-top">{row.examples}</td>
                    <td className="py-2.5 px-3 text-primary font-medium align-top">{row.period}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-primary">3. Requisitos obligatorios</h3>
          <p>
            Para poder tramitar y hacer válida cualquier garantía, el cliente deberá conservar durante todo el período
            de cobertura:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>El <strong className="text-primary">vale o comprobante de venta</strong>.</li>
            <li>El <strong className="text-primary">certificado de garantía</strong> (si aplica al equipo).</li>
            <li>
              El <strong className="text-primary">embalaje original completo</strong> (cajas, cartones, nailon, cintas,
              poliespuma y demás elementos de protección).
            </li>
          </ul>
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-start gap-2.5 text-xs leading-relaxed">
            <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold mb-0.5">Advertencia obligatoria sobre el embalaje original</p>
              <p>
                La pérdida, deterioro o ausencia del embalaje original completo (cajas, cartones, nailon, cintas,
                poliespuma y protecciones) podrá ocasionar la <strong className="font-bold">pérdida total de la garantía</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-base font-bold text-primary">4. Causales de anulación de la garantía</h3>
          <p>La garantía quedará anulada en cualquiera de los siguientes casos:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Daños ocasionados por mal uso, abuso, negligencia o manipulación incorrecta.</li>
            <li>Daños causados por caídas, golpes, humedad, líquidos, fuego o factores externos.</li>
            <li>Reparaciones o modificaciones realizadas por terceros no autorizados.</li>
            <li>Faltantes de accesorios, piezas o componentes originales.</li>
            <li>Alteración, deterioro o eliminación de etiquetas, sellos o números de serie.</li>
          </ul>
        </div>
      </section>

      {/* Bloque 2: Proceder para Tramitar una Garantía */}
      <section className="space-y-5 bg-surface border border-border rounded-2xl p-5 sm:p-6 text-sm text-secondary leading-relaxed">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <ClipboardList size={20} className="text-accent flex-shrink-0" />
          <h2 className="font-display text-lg font-extrabold text-primary">
            Proceder para Tramitar una Garantía
          </h2>
        </div>

        <ol className="space-y-4">
          {WARRANTY_STEPS.map((step) => {
            const StepIcon = step.icon;
            return (
              <li
                key={step.number}
                className="flex items-start gap-3.5 p-3.5 rounded-xl bg-background/60 border border-border"
              >
                <div className="w-7 h-7 rounded-full bg-accent text-[var(--accent-text)] flex items-center justify-center text-xs font-black flex-shrink-0 mt-0.5">
                  {step.number}
                </div>
                <div className="space-y-1.5 min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-primary flex items-center gap-1.5">
                    <StepIcon size={15} className="text-accent flex-shrink-0" />
                    <span>
                      Paso {step.number} · {step.title}
                    </span>
                  </h3>
                  <p className="text-xs sm:text-sm text-secondary leading-relaxed">{step.description}</p>
                  {step.outcomes && (
                    <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm pt-1">
                      {step.outcomes.map((outcome) => (
                        <li key={outcome.label}>
                          <strong className="text-primary">{outcome.label}:</strong> {outcome.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Aceptación y enlace cruzado */}
      <footer className="bg-surface border border-border rounded-2xl p-5 text-xs sm:text-sm text-secondary space-y-3 leading-relaxed">
        <p>
          Al adquirir un equipo en cualquiera de las tiendas de <strong className="text-primary">Nazaar</strong>, el
          cliente declara haber leído y aceptado estas reglas y el proceder para tramitar la garantía. Para iniciar una
          solicitud, contacta directamente a la tienda correspondiente dentro de{' '}
          <Link to="/" className="text-accent font-semibold hover:underline">
            nazaar.shop
          </Link>
          .
        </p>
        <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/politica-de-devoluciones"
            className="text-xs font-semibold text-accent hover:underline"
          >
            Ver Política de Devoluciones y Reembolsos →
          </Link>
        </div>
      </footer>
    </div>
  );
};
