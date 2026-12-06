# BILLPRO — Design System Documentation (Phase 0)

BillPro's design system delivers a purple-led, fintech-grade experience across desktop, tablet, and mobile viewports, with full light and dark theme support.

## 1. Design Tokens

Defined in [tokens.ts](file:///d:/Billing%20App/frontend/src/design-system/tokens.ts) and CSS custom properties in [billpro.css](file:///d:/Billing%20App/frontend/src/styles/billpro.css).

### Color Palette

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--bp-primary` | `#7C3AED` | `#8B5CF6` | Primary actions, active nav, brand highlights |
| `--bp-primary-dark` | `#5B21B6` | `#7C3AED` | Hover states, hero gradient depth |
| `--bp-primary-light` | `#EDE9FE` | `rgba(139,92,246,0.18)` | Soft badges, icon containers, active pills |
| `--bp-bg` | `#F8F7FC` | `#0E0D16` | Page canvas |
| `--bp-surface` | `#FFFFFF` | `#171525` | Cards, tables, modals, sidebars |
| `--bp-surface-subtle` | `#F3F1FA` | `#201D33` | Subtle fills, table headers, input backgrounds |
| `--bp-border` | `#EAE7F5` | `#2A2640` | Hairline dividers and card borders |
| `--bp-text-primary` | `#191827` | `#F4F3FA` | Headings and primary copy |
| `--bp-text-secondary` | `#77758A` | `#9E9BB5` | Captions, metadata, secondary labels |
| `--bp-success` | `#16A34A` | `#22C55E` | Paid status, positive deltas |
| `--bp-warning` | `#F59E0B` | `#FBBF24` | Pending status, low stock alerts |
| `--bp-danger` | `#DC2626` | `#EF4444` | Overdue status, validation errors, destructive actions |

### Typography

- **Display / Headings**: `Plus Jakarta Sans` (`--font-display`)
- **Body / UI**: `Inter` (`--font-sans`)
- **Monospace / Codes**: `JetBrains Mono` (`--font-mono`) for Invoice IDs, SKUs, HSN codes, and GSTINs
- **Numeric Alignment**: `.tabular-nums` is enforced on all monetary values, quantities, and tax columns.

### Radii & Elevation

- **Radii**: `8px` (`sm`), `12px` (`md` inputs/buttons), `16px` (`lg`), `20px` (`cards/tables`), `24px` (`FintechHeroCard`, `Modal`), `full` (`pills/avatars`).
- **Elevation**: Soft purple-tinted ambient shadows in light mode (`--bp-shadow-sm`, `--bp-shadow-md`, `--bp-shadow-lg`, `--bp-shadow-hero`), crisp border-led elevation in dark mode.

## 2. Reusable Components (`frontend/src/components/ui/`)

| Component | File | Purpose |
|---|---|---|
| `BillProLogo` | `BillProLogo.tsx` | Brand mark and wordmark (`compact` mode for mobile) |
| `Button`, `IconButton` | `Button.tsx` | `primary`, `secondary`, `outline`, `ghost`, `danger`, `soft` variants + loading state |
| `Input`, `SearchInput`, `Select`, `Textarea`, `Switch` | `Input.tsx` | Accessible form controls with label, hint, error, and icons |
| `Card`, `StatCard`, `FintechHeroCard` | `Card.tsx` | Container cards, KPI cards with trend deltas, and purple fintech hero card |
| `Badge` | `Badge.tsx` | Status pills with optional status dot |
| `RevenueAreaChart`, `PaymentMixDonut`, `CategorySalesBarChart` | `Charts.tsx` | Recharts visualizations styled with BillPro tokens and INR formatting |
| `DataTable`, `FilterPills` | `DataTable.tsx` | Responsive data table with mobile card renderer and status filter pills |
| `Modal`, `Drawer` | `Modal.tsx` | Escape-closable dialogs and slide-over drawers |
| `Toaster`, `toast`, `useToastStore` | `Toast.tsx` | Zustand-backed notification queue |
| `Skeleton`, `StatCardSkeleton`, `TableSkeleton` | `Skeleton.tsx` | Loading placeholders |
| `EmptyState`, `ErrorState` | `StateFeedback.tsx` | Consistent empty and recoverable error states |

## 3. Theme Switching

Managed by `useThemeStore` in [theme.ts](file:///d:/Billing%20App/frontend/src/design-system/theme.ts). Persists user selection to `localStorage` (`billpro.theme`) and falls back to `prefers-color-scheme`.

## 4. Responsive Layouts & POS Screen

- **Desktop (`md+`)**: Fixed left sidebar (`256px`), sticky top bar, max-width `1440px` content grid.
- **Tablet & Mobile (`< md`)**: Slide-over navigation drawer, sticky top bar, and fixed bottom navigation bar.
- **POS Terminal (`/pos`)**: Prioritizes speed — barcode/SKU Enter-to-add, category filter pills, 1-tap product grid, sticky desktop cart panel, mobile floating cart bar, and integer-paise GST calculation.
