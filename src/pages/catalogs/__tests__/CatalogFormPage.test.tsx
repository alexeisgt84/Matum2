import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CatalogFormPage } from '../CatalogFormPage';
import { HeaderProvider } from '../../../lib/HeaderContext';
import { supabase } from '../../../lib/supabase';

const mockCreateCatalog = vi.fn();
const mockUpdateCatalog = vi.fn();
const mockNavigate = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../../hooks/useCatalogs', () => ({
  useCatalogs: () => ({
    loading: false,
    createCatalog: mockCreateCatalog,
    updateCatalog: mockUpdateCatalog,
  }),
}));

vi.mock('../../../hooks/useSystemSettings', () => ({
  useSystemSettings: () => ({
    getAppUrl: () => 'https://nazaar.shop',
    checkUserCatalogCreation: () => ({ allowed: true, message: '' }),
  }),
}));

vi.mock('../../../hooks/useProfile', () => ({
  useProfile: () => ({
    profile: { id: 'user-1', role: 'user', plan: 'free', can_create_catalogs: true },
  }),
}));

vi.mock('../../../store/authStore', () => ({
  useAuthStore: () => ({
    user: { id: 'user-1', role: 'user', plan: 'free' },
  }),
}));

vi.mock('../../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

vi.mock('../../../components/ui/ImageUpload', () => ({
  ImageUpload: ({ label }: { label?: string }) => <div>{label || 'ImageUpload'}</div>,
}));

vi.mock('react-hot-toast', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe('CatalogFormPage - visibilidad Público o Privado al crear', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();

    const neq = vi.fn().mockResolvedValue({ data: [], error: null });
    const eq = vi.fn().mockReturnValue({ neq });
    const select = vi.fn().mockReturnValue({ eq });
    vi.mocked(supabase.from).mockReturnValue({ select } as any);
  });

  const renderPage = () =>
    render(
      <HeaderProvider>
        <MemoryRouter initialEntries={['/catalogs/new']}>
          <Routes>
            <Route path="/catalogs/new" element={<CatalogFormPage />} />
          </Routes>
        </MemoryRouter>
      </HeaderProvider>
    );

  it('pide elegir si el catálogo es público o privado antes de crear', async () => {
    renderPage();

    fireEvent.change(screen.getByPlaceholderText('Ej: Ofertas del Mes'), {
      target: { value: 'Mi Tienda Secreta' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Crear Catálogo/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Selecciona si el catálogo será público o privado.')
      ).toBeInTheDocument();
    });
    expect(mockCreateCatalog).not.toHaveBeenCalled();
  });

  it('permite crear un catálogo privado con enlace directo sin aparecer en el directorio', async () => {
    mockCreateCatalog.mockResolvedValue({ id: 'cat-priv-1' });
    renderPage();

    fireEvent.change(screen.getByPlaceholderText('Ej: Ofertas del Mes'), {
      target: { value: 'Tienda VIP' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Privado/i }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('ej: mi-tienda')).toHaveValue('tienda-vip');
    });

    expect(
      screen.getByText(/Catálogo privado \(no saldrá en la página de catálogos\)/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Crear Catálogo/i }));

    await waitFor(() => {
      expect(mockCreateCatalog).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Tienda VIP',
          is_public: false,
          slug: 'tienda-vip',
        }),
        undefined,
        undefined
      );
    });
  });

  it('permite crear un catálogo público visible en la página de catálogos', async () => {
    mockCreateCatalog.mockResolvedValue({ id: 'cat-pub-1' });
    renderPage();

    fireEvent.change(screen.getByPlaceholderText('Ej: Ofertas del Mes'), {
      target: { value: 'Tienda Pública' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Público/i }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('ej: mi-tienda')).toHaveValue('tienda-publica');
    });

    fireEvent.click(screen.getByRole('button', { name: /Crear Catálogo/i }));

    await waitFor(() => {
      expect(mockCreateCatalog).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Tienda Pública',
          is_public: true,
          slug: 'tienda-publica',
        }),
        undefined,
        undefined
      );
    });
  });
});
