import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ViewsAnalyticsPage } from '../ViewsAnalyticsPage';
import { fetchViewsAnalytics, type AnalyticsData } from '../../../lib/analytics';
import { HeaderProvider } from '../../../lib/HeaderContext';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('../../../hooks/useSystemSettings', () => ({
  useSystemSettings: () => ({
    getAppUrl: () => 'https://nazaar.shop',
  }),
}));

vi.mock('../../../lib/analytics', () => ({
  fetchViewsAnalytics: vi.fn(),
  buildTrafficTimeSeries: vi.fn(() => ({ byDay: [], byWeek: [], byMonth: [] })),
}));

const makeAnalyticsData = (overrides?: Partial<AnalyticsData['summary']>): AnalyticsData => ({
  summary: {
    totalStoreViews: 120,
    totalProductViews: 340,
    totalCombinedViews: 460,
    totalReferralViews: 50,
    activeStoresCount: 12,
    activeUsersCount: 285,
    registeredUsersCount: 285,
    newUsersInPeriodCount: 285,
    countriesCount: 2,
    topStore: null,
    topProduct: null,
    topReferral: null,
    topCountry: null,
    ...overrides,
  },
  timeSeries: { byDay: [], byWeek: [], byMonth: [] },
  events: [],
  byStore: [],
  byUser: [],
  byReferral: [],
  byCountry: [],
  byProduct: [],
});

describe('ViewsAnalyticsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the registered users KPI card for all time and updates period subtitle when selecting 7d', async () => {
    const mockedFetch = fetchViewsAnalytics as unknown as ReturnType<typeof vi.fn>;
    mockedFetch
      .mockResolvedValueOnce(
        makeAnalyticsData({
          registeredUsersCount: 285,
          activeUsersCount: 285,
          newUsersInPeriodCount: 285,
        })
      )
      .mockResolvedValueOnce(
        makeAnalyticsData({
          registeredUsersCount: 285,
          activeUsersCount: 285,
          newUsersInPeriodCount: 14,
        })
      );

    render(
      <HeaderProvider>
        <ViewsAnalyticsPage />
      </HeaderProvider>
    );

    expect(await screen.findByText('Usuarios Registrados')).toBeInTheDocument();
    expect(await screen.findByText('Total en la plataforma')).toBeInTheDocument();
    expect(screen.getAllByText('285').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Últimos 7 días/i }));

    await waitFor(() => {
      expect(mockedFetch).toHaveBeenCalledWith('7d');
      expect(screen.getByText('+14 en este período')).toBeInTheDocument();
    });
  });
});
