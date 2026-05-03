// Format for backend tenant_content table
const TASTINGS_CONTENT = {
  key: 'tastings',
  value: JSON.stringify([
    {
      id: 0,
      title: 'Nordiska fatval – specialserie',
      date: '2025-03-01',
      excerpt: 'En kväll med nordiska buteljeringar och lokala fatexperiment.',
      details:
        'Presentatör från importören går igenom fatval och hur nordiska influenser påverkar smakprofilen.',
      price: 495,
      spots: 12,
      thumbnail: '/images/august2.avif',
      size: '750 ml',
      strength: '43 %vol',
      statedAge: 'NAS',
      bottled: '2023',
      vintage: 2021,
      caskNumber: 'S-550',
      rating: 78.3,
      forSale: false,
    },
  ]),
  updated_at: '2024-01-01T00:00:00Z',
}

export default TASTINGS_CONTENT
