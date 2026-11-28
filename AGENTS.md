# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build and Development Commands

```bash
npm start          # Dev server on port 8050
npm run build      # Production build (output: dist/task-fe)
npm test           # Run Jasmine tests via Karma
npm run watch      # Build in watch mode
```

**Regenerate models from backend OpenAPI spec:**

```bash
cd utils && ./generate-models.sh
```

Requires the backend repo at `../../Task/core/` with OpenAPI spec available.

## Architecture Overview

### Tech Stack

- Angular 21 with TypeScript 5.9 (still on zone.js: `provideZoneChangeDetection()` in `app.config.ts`)
- NgRx Signals 21 for state management
- PrimeNG 21 (styled mode, `AppThemePreset` based on Aura from `@primeuix/themes`) for UI components. PrimeNG 22+,
  `@primeuix/themes` 3+ and primeicons 8+ use the commercial PrimeUI License (licence key required), so don't upgrade
  past PrimeNG 21 / primeicons 7 without a licence decision
- Tailwind CSS v4 + `tailwindcss-primeui` for styling, Outfit font, PrimeIcons only
- Auth0 for authentication
- Jasmine/Karma for testing

### Module Structure

All components are **standalone** — there are no NgModule files. Feature areas follow this structure:

```
src/app/{feature}/
├── state/{feature}.state.ts        # NgRx Signal Store
├── rest/{feature}-rest.service.ts  # API service
├── {feature}-list-shell/           # Smart component (loads data from store)
├── {feature}-list/                 # Presentational list component
├── {feature}-detail-shell/         # Smart component (loads single item)
├── {feature}-detail/               # Presentational detail/edit component
└── add-{feature}/                  # Add/create dialog component
```

### Standalone Components

Every component uses `standalone: true` and declares its own `imports` array. There are no shared `*.module.ts` files.

```typescript
@Component({
    selector: 'feature-list',
    templateUrl: './feature-list.component.html',
    standalone: true,
    imports: [WrapperComponent, TableModule, ButtonModule, RouterLink]
})
export class FeatureListComponent {
    @Input() items!: Item[];
}
```

Import PrimeNG modules individually per component (e.g. `TableModule` from `primeng/table`, `ButtonModule` from `primeng/button`).

### Bootstrap & Application Configuration

- **`src/main.ts`** — bootstraps with `bootstrapApplication(AppComponent, appConfig)`
- **`src/app/app.config.ts`** — all application-level providers:
  - `provideRouter(appRoutes)` — routing
  - `provideHttpClient(withInterceptors([authHttpInterceptorFn]))` — HTTP + Auth0
  - `providePrimeNG({ theme: { preset: AppThemePreset, options: { darkModeSelector: '.app-dark', cssLayer: {...} } } })` — PrimeNG theme
  - `LOCALE_ID` `'pl'` with `registerLocaleData(localePl)` — Polish money and date formats
  - `ConfirmationService`, `MessageService` and all REST services
- **`src/app/app.routes.ts`** — all routes; route guards use `canActivate: [loggedInGuardGuard]`. Every route loads its
  page lazily (`loadComponent: () => import(…).then(m => m.XShellComponent)`), so each page is its own chunk and the first
  load stays within the 2 MB budget in `angular.json`; never import a page component into the routes file directly.
  Code the app shell loads at start (`app.config.ts`, `app.component.ts`, `security/`, every store and REST service)
  imports from the file itself, never through a barrel (`shared/index.ts`, a feature's `index.ts`): a barrel drags its
  page components and their PrimeNG modules into the first load. `import {MessageSeverity} from "../../shared/message"`,
  not `from "../../shared"`. Measure with `ng build --stats-json`; the initial total was 294 kB compressed

### State Management Pattern

Uses NgRx Signal Stores with `@ngrx/signals`:

```typescript
export const FeatureStore = signalStore(
    {providedIn: 'root'},
    withState(initialState),
    withComputed(({data}) => ({
        derivedValue: computed(() => /* ... */)
    })),
    withMethods((store, restService = inject(RestService)) => ({
        loadData: rxMethod<{}>(
            pipe(
                tap(() => patchState(store, {dataLoadFailed: false})),
                switchMap(() => restService.getData()
                    .pipe(
                        tap(data => patchState(store, {data, dataNeedsRefresh: false})),
                        // The REST service already shows the error toast; keep the stream alive for the next load
                        catchError(() => {
                            patchState(store, {dataNeedsRefresh: false, dataLoadFailed: true});
                            return EMPTY;
                        })
                    ))
            )
        ),
    }))
)
```

Key patterns:

- `xxxNeedsRefresh` flags control when data is fetched
- A store whose list shows data owned by another store is marked stale by that store: `ProjectStore.setProjectsNeedRefresh()`
  also marks the client and architect lists, which show project counts and values. Pages call `loadX()` on open and
  never set the flag themselves, so an unchanged list comes from the store
- A project and the project list carry each project's health, which changes with contracts, stages, installments,
  logged time and supervision visits: those stores call `ProjectStore.setProjectHealthNeedsRefresh()`, and
  `ProjectStore` loads a project or the list again on a later day, as health depends on the date
- `FinancialDataStore.setProjectFinancialDataNeedsUpdate()` means money changed, and also marks the financial report
  and the dashboard's report stale (so does saving a tax rate in Settings), so every store change affecting income or expenses calls it. Opening another project uses
  `setProjectSummaryNeedsRefresh()` instead, which leaves the report cached
- `CompanyCostStore` marks the financial report and the dashboard's report stale itself after every change, as company
  costs never change project figures
- `patchState()` for state updates
- `rxMethod()` for async operations with RxJS
- **All data shown in the app is loaded through a store**: components and shells never call REST services or
  `HttpClient` directly. Loading and error states also come from the store (`xxxNeedsRefresh`, `loading`,
  `xxxLoadFailed`), so templates never treat "data is still `null`" as "loading". A failed load must show an error state
  (`<app-load-error>` from `src/app/shared/load-error` on a page, `<app-empty-state>` with "Try again" inside a card),
  never skeletons that run forever. Detail shells only pass an entity whose id matches the route, so a different item
  left in the store is never shown while the new one loads
- Every `rxMethod` that calls the backend ends its inner pipe with `catchError(() => EMPTY)` (setting the failure flag
  for loads). Without it, one failed request completes the `rxMethod` and every later call does nothing until reload

### Component Pattern

Shell/Presentational separation:

- **Shell components** (`*-shell/`): Inject stores, handle routing params, orchestrate data loading
- **Presentational components**: Receive data via `@Input()`, emit events via `@Output()`
- Use `ChangeDetectionStrategy.OnPush`

### REST Services

Extend `AbstractRestService` from `src/app/shared/rest/abstract-rest.service.ts`:

- Provides centralized error handling via `handleError()`
- Displays errors through PrimeNG MessageService

### Styling

**Read `DESIGN_GUIDELINES.md` before building or changing any UI.** It defines the tokens, app shell, page templates
(dashboard, list, detail, edit dialog), components, copy rules and the pre-merge checklist. If a screen needs something
it doesn't cover, add the rule there first, then build it.

- **PrimeNG preset**: `src/app/theme/app-theme-preset.ts` — all component colors, radii and sizes. Change the look here.
- **Global styles**: `src/styles.css` — layer order, Outfit font, Tailwind, `tailwindcss-primeui`, the `@theme` palette
  (`brand-*`, `gray-*`, `success-*`, `warning-*`, `error-*`) and the reusable `.app-*` classes (`.app-card`,
  `.app-page-header`, `.app-field-label`, `.app-form-label`, `.app-seg`, `.app-num`...)
- **CSS layers**: PrimeNG renders into the `primeng` layer, ordered `theme, base, primeng, components, utilities`, so
  Tailwind utilities override PrimeNG without `!important`
- **PostCSS**: `.postcssrc.json` configures `@tailwindcss/postcss`
- Use **Tailwind utility classes** that match the tokens (`text-gray-500`, `bg-brand-50`, `border-gray-200`, `gap-gutter`, `p-6`)
- **No** `::ng-deep`, hex values, inline color styles or `!important` overrides in components
- **Status tags**: always `<p-tag>` with `statusSeverity()` from `src/app/shared/status-severity.ts`; it is keyed by the
  backend status enums, so a new enum value must get a severity there
- **Money**: `{{ v | currency:'PLN':'symbol':'1.2-2' }}` with `.app-num`. **Dates**: `dd.mm.yyyy`
- **Icons**: PrimeIcons (`pi pi-*`) only. Do **not** use PrimeFlex or Font Awesome — both have been removed
- **Dark mode**: off; `dark:` variants and PrimeNG dark tokens apply only under `<html class="app-dark">`

### Generated Models

Models in `src/app/generated/models/` are auto-generated from backend OpenAPI spec. These are used for type safety and
code completion and should not be edited manually. Also they are used in API services.

- Do not manually edit these files
- Run `utils/generate-models.sh` to regenerate after backend changes

### Key Shared Utilities

- `src/app/shared/utils/date-utils.ts` - Date handling with `toDateIfExists()`, `toTimeZoneString()`
- `src/app/shared/utils/label-utils.ts` - `resolveLabel()` for enum/config label mapping
- `src/app/shared/status-severity.ts` - `statusSeverity()` for `p-tag` colors of backend statuses
- `src/app/shared/configuration/` - Application configuration service and provider

### Environment

- Dev backend URL: `http://0.0.0.0:8100`
- Auth0 domain: `task-app-test.uk.auth0.com`
- Environment configs in `src/environments/`

### Important things to remember

- A story or bugfix that changes what users see or can do also adds a "What's new" note in the backend repo, even
  when only the frontend changes (see "Release Notes" in `../Task/AGENTS.md`)
- Before building any UI piece, look for an existing one and use it; write a custom component only when none fits.
  Check in this order: the app's own shared components (`src/app/shared/`: `page-header`, `kpi-card`, `empty-state`,
  `load-error`, `field`, `table-footer`...), PrimeNG components (https://v21.primeng.org/), PrimeBlocks for whole
  sections and layouts, then the other component sources. If a custom component is still needed, build it from PrimeNG
  parts and the design tokens, and put it in `src/app/shared/` when more than one feature can use it
- Use only the Tailwind version of PrimeBlocks; never take a block written with PrimeFlex classes, as PrimeFlex is not
  used here. Read a block's code at https://primeblocks.dev in the user's Chrome (Claude in Chrome), where they are
  signed in with a licence: open the block group (e.g. `/application/stats`), switch the block to "Code" with "Angular"
  selected and read it from screenshots (reading the code by script is blocked); for a long block, ask the user to paste
  it. Blocks are standalone components styled with `tailwindcss-primeui` classes, so when taking one, replace
  `surface-*`/`primary-*` colors with our `gray-*`/`brand-*` tokens and `.app-*` classes, drop the `dark:` variants and
  replace the demo image URLs
- Always make all components **standalone** (`standalone: true`) — never create NgModule files
- Declare all dependencies explicitly in each component's `imports: [...]` array
- Load every piece of displayed data through a signal store, with loading/failure flags in the store and
  `catchError(() => EMPTY)` in each `rxMethod` (see State Management Pattern)
- Follow `DESIGN_GUIDELINES.md` for every UI change and run through its checklist (section 7) before finishing
- Use **Tailwind utility classes** and the `.app-*` classes for layout and spacing; do not use PrimeFlex
- Style PrimeNG through `app-theme-preset.ts` tokens, never with `::ng-deep` or hex values in components
- Buttons have text labels; at most one primary button per card or dialog; icon-only buttons need `aria-label` and `pTooltip`
- Copy is sentence case ("Edit contract", "New project"); use "Net", never "Nett"
- No descriptions that state the obvious. A subtitle, hint or explanation line must tell users something the title,
  labels and data don't already say; otherwise leave it out. Not "Phases of the work, each with its own deadline and
  payment" under "Stages", or "Totals of all financial components below: installments, supplies, contractor jobs,
  supervision and costs" above the project Finance tab's totals
- Templates use built-in control flow (`@if`, `@for`, `@switch`). Give `@for` a stable `track` key (`item.id`,
  `stat.label`); tracking the item itself breaks with lists rebuilt by a getter (NG0100 in dev mode)
- PrimeNG templates are template refs (`<ng-template #body let-row>`), never `pTemplate`, and PrimeNG tags are
  lowercase (`p-datepicker`, `p-confirmdialog`); both old forms stop working in PrimeNG 22


### Docs
- Always use context7 to fetch up-to-date docs before implementing
- Always use https://v21.primeng.org/ as a source of documentation for PrimeNG related topics
