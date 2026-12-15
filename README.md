# August Bistro Static

Astro bygger restaurangens sidor som statisk HTML. React används för bland annat dryckessökning, bokningsdialog och CMS. Innehållet läses från Supabase, och demon körs i Cloudflare Workers bakom Access på august-bistro-demo.antwreger.workers.dev. Webbplatsen på augustbistro.se använder tills vidare den äldre lösningen. Se [CLAUDE.md](CLAUDE.md).

## Kom igång

Installera Node.js 24 med npm och Git. Kör från repots rot.

```sh
npm ci
npm run dev
npm test
npm run build
```

Utvecklingsservern öppnas på `http://localhost:4321`. Standardbygget skapar `dist-astro/` från exempeldata i `astro/data/`. Visa det med `npm run preview`. Lokal utveckling och kodkontroller kräver inga externa konton eller produktionsuppgifter.

För att prova CMS, kör även `npm run dev:cms` och öppna `/ab-admin-portal/` på utvecklingsservern. Efter **Publicera lokalt** visas resultatet med `npm run preview:cms` på `http://127.0.0.1:4322`. Se [lokalt CMS och återställning](docs/LOCAL_CMS.md).

## Hitta rätt

| Område | Filer |
| --- | --- |
| Publika sidor och SEO | `astro/pages/`, `astro/layouts/PublicLayout.astro` |
| Delade komponenter och stil | `src/components/`, `astro/styles/`, `src/*.css` |
| CMS-gränssnitt | `astro/islands/LocalCms.jsx`, `src/components/admin/` |
| Git, Access och publiceringsstatus i beta | `cloudflare/` |
| Beta-bygge, workflow och driftinstruktion | `scripts/build-beta.mjs`, `cloudflare/content-repository/publish-beta.yml`, [Cloudflare beta](docs/CLOUDFLARE_BETA.md) |
| Kvalitetskontroller | `qa/*.test.mjs`, [.github/workflows/check.yml](.github/workflows/check.yml) |

**Spara** versionshanterar en ändring i det privata betainnehållsrepot. **Publicera** startar byggkontroll och driftsättning från låsta kod- och innehållsversioner. `astro/data/` och det lokala CMS:ets `.local-cms/` är separata från betan.

## Äldre drift

Vite-sidan kan fortfarande köras med `npm run dev:legacy` och byggas med `npm run build:legacy`. Den äldre driften och `platform-api/` dokumenteras i [DEPLOYMENT.md](DEPLOYMENT.md) och [UPDATE.MD](UPDATE.MD).
