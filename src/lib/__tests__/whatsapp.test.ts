import { describe, it, expect } from 'vitest';
import {
  buildWhatsAppUrl,
  isMarketplaceCatalog,
  isSamePhone,
  normalizeWhatsAppPhone,
  resolveProductWhatsAppPhone,
  resolveStoreWhatsAppPhone,
} from '../whatsapp';

describe('whatsapp helpers', () => {
  it('normaliza teléfonos cubanos de 8 dígitos añadiendo 53', () => {
    expect(normalizeWhatsAppPhone('51234567')).toBe('5351234567');
    expect(normalizeWhatsAppPhone('+53 5123-4567')).toBe('5351234567');
    expect(buildWhatsAppUrl('51234567', 'Hola')).toBe('https://wa.me/5351234567?text=Hola');
  });

  it('detecta tiendas tipo Nazaar (marketplace) por catalog_type, nombre o slug', () => {
    expect(isMarketplaceCatalog({ catalog_type: 'marketplace', name: 'Tienda', slug: 'tienda' })).toBe(true);
    expect(isMarketplaceCatalog({ catalog_type: 'store', name: 'Nazaar Cuba', slug: 'cuba' })).toBe(true);
    expect(isMarketplaceCatalog({ catalog_type: 'store', name: 'Tienda', slug: 'nazaar-habana' })).toBe(true);
    expect(isMarketplaceCatalog({ catalog_type: 'store', name: 'Mi Tienda', slug: 'mi-tienda' })).toBe(false);
  });

  describe('resolveStoreWhatsAppPhone', () => {
    it('en tiendas que no son tipo Nazaar prioriza footer_phone sobre el teléfono del dueño', () => {
      const catalog = {
        catalog_type: 'store',
        name: 'Cafetería Sol',
        slug: 'cafeteria-sol',
        footer_phone: '+53 52223333',
      };
      expect(resolveStoreWhatsAppPhone(catalog, '5359998888')).toBe('+53 52223333');
    });

    it('en tiendas que no son tipo Nazaar usa el teléfono del dueño si footer_phone no existe o está vacío', () => {
      const catalogEmpty = {
        catalog_type: 'store',
        name: 'Cafetería Sol',
        slug: 'cafeteria-sol',
        footer_phone: '   ',
      };
      expect(resolveStoreWhatsAppPhone(catalogEmpty, '5359998888')).toBe('5359998888');
      expect(resolveStoreWhatsAppPhone({ catalog_type: 'store', footer_phone: null }, '5359998888')).toBe(
        '5359998888'
      );
    });

    it('en tiendas tipo Nazaar mantiene prioridad en el teléfono del dueño y respaldo en footer_phone', () => {
      const marketplace = {
        catalog_type: 'marketplace',
        name: 'Nazaar',
        slug: 'nazaar',
        footer_phone: '5352223333',
      };
      expect(resolveStoreWhatsAppPhone(marketplace, '5359998888')).toBe('5359998888');
      expect(resolveStoreWhatsAppPhone(marketplace, '')).toBe('5352223333');
    });
  });

  describe('resolveProductWhatsAppPhone', () => {
    it('en tiendas que no son tipo Nazaar ignora product.contact_phone y usa el teléfono de la tienda', () => {
      const store = {
        catalog_type: 'store',
        name: 'Mi Tienda',
        slug: 'mi-tienda',
        footer_phone: '5352223333',
      };
      expect(resolveProductWhatsAppPhone(store, '5351110000', '5352223333')).toBe('5352223333');
    });

    it('en tiendas tipo Nazaar prioriza product.contact_phone y usa storePhone como respaldo', () => {
      const marketplace = {
        catalog_type: 'marketplace',
        name: 'Nazaar',
        slug: 'nazaar',
      };
      expect(resolveProductWhatsAppPhone(marketplace, '5351110000', '5359998888')).toBe('5351110000');
      expect(resolveProductWhatsAppPhone(marketplace, '', '5359998888')).toBe('5359998888');
    });
  });

  it('compara teléfonos correctamente con isSamePhone', () => {
    expect(isSamePhone('+53 5123-4567', '51234567')).toBe(true);
    expect(isSamePhone('5351234567', '5359999999')).toBe(false);
  });
});
