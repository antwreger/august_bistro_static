// Localhost-only content used to exercise the public four-card pagination.
// It is opt-in through VITE_PREVIEW_PAGINATION=true and is never returned to
// admin views or production builds.

export const previewNews = [
  {
    id: 'preview-news-1',
    date: '2026-09-18',
    title: 'Höstens första flasknyheter',
    excerpt: 'Ett urval nya flaskor har hittat till hyllan inför hösten.',
    content:
      '<p>Ett urval nya flaskor har hittat till hyllan inför hösten. Fråga oss gärna om kvällens rekommendationer.</p>',
  },
  {
    id: 'preview-news-2',
    date: '2026-09-11',
    title: 'Kväll med Campbeltown i fokus',
    excerpt: 'Vi ägnar kvällen åt några personliga favoriter från Campbeltown.',
    content:
      '<p>Vi ägnar kvällen åt några personliga favoriter från Campbeltown och berättar mer om destillerierna bakom dem.</p>',
  },
  {
    id: 'preview-news-3',
    date: '2026-09-04',
    title: 'Nya romsorter på glas',
    excerpt: 'Fyra nya romsorter finns nu att upptäcka på glas.',
    content:
      '<p>Fyra nya romsorter finns nu att upptäcka på glas, från lättare stilar till djupare fatkaraktär.</p>',
  },
  {
    id: 'preview-news-4',
    date: '2026-08-28',
    title: 'Sensommarkväll på August',
    excerpt: 'En lugn sensommarkväll med utvalda glas och kvällens mindre rätter.',
    content:
      '<p>Välkommen till en lugn sensommarkväll med utvalda glas och kvällens mindre rätter.</p>',
  },
  {
    id: 'preview-news-5',
    date: '2026-08-21',
    title: 'September på bistron',
    excerpt: 'En kort överblick över kommande kvällar och provningar.',
    content:
      '<p>Här samlar vi en kort överblick över kommande kvällar och provningar under september.</p>',
  },
]

export const previewTastings = [
  {
    id: 'preview-tasting-1',
    date: '2026-10-10',
    time: '18:00',
    title: 'Campbeltown: kust och karaktär',
    excerpt: 'En provning med fem uttryck från en av Skottlands minsta regioner.',
    details:
      'Vi provar fem uttryck från Campbeltown och jämför destilleriernas olika karaktär.',
    price: 895,
    spots: 18,
  },
  {
    id: 'preview-tasting-2',
    date: '2026-10-24',
    time: '18:00',
    title: 'Rom från Barbados och Jamaica',
    excerpt: 'Två öar, tydliga traditioner och flera mycket olika fatuttryck.',
    details:
      'Vi jämför rom från Barbados och Jamaica med fokus på råvara, destillation och fat.',
    price: 795,
    spots: 20,
  },
  {
    id: 'preview-tasting-3',
    date: '2026-11-07',
    time: '18:30',
    title: 'Sherryfat genom Skottland',
    excerpt: 'En resa genom olika sherryfat och hur de formar whiskyn.',
    details:
      'Vi provar fem whiskies och undersöker hur olika typer av sherryfat påverkar doft och smak.',
    price: 845,
    spots: 16,
  },
  {
    id: 'preview-tasting-4',
    date: '2026-11-21',
    time: '18:30',
    title: 'Oberoende buteljerare',
    excerpt: 'Fem buteljeringar som visar ett annat perspektiv på välkända destillerier.',
    details:
      'Kvällen fokuserar på oberoende buteljerare och deras urval av fat från välkända destillerier.',
    price: 895,
    spots: 18,
  },
  {
    id: 'preview-tasting-5',
    date: '2026-12-05',
    time: '18:00',
    title: 'Vinterprovning: rök och sälta',
    excerpt: 'En vinterkväll med rökiga, maritima och värmande uttryck.',
    details:
      'Vi avslutar säsongen med rökiga och maritima whiskies som passar en mörk vinterkväll.',
    price: 925,
    spots: 16,
  },
]

export function ensurePaginationPreview(items, previewItems) {
  const currentItems = Array.isArray(items) ? items : []
  const missingItems = Math.max(0, 5 - currentItems.length)

  return [...currentItems, ...previewItems.slice(0, missingItems)]
}
