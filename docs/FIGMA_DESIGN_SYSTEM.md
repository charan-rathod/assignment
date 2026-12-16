# Figma-Ready Design System Specification

## Visual Philosophy

Inspired by **Linear**, **Stripe Dashboard**, **Vercel**, and **Retool**—built for CloudEagle enterprise IT & engineering teams:
- Clean light canvas with crisp 1px hairline borders (`#E2E8F0`), subtle elevation, and zero visual clutter.
- High-contrast dark navy typography (`#0F172A`) paired with purposeful indigo (`#4F46E5`) and violet (`#7C3AED`) accents.
- Semantic status indicators limited to Emerald (`#10B981`), Amber (`#F59E0B`), and Rose (`#F43F5E`).

## Color Tokens

| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | Application shell background |
| `--bg-surface` | `#FFFFFF` | Cards, sidebar, modals, tables |
| `--text-primary` | `#0F172A` | Headings, primary labels, table titles |
| `--text-secondary` | `#475569` | Body descriptions, metadata |
| `--text-muted` | `#94A3B8` | Timestamps, secondary hints |
| `--accent-primary` | `#4F46E5` | Primary CTAs, active nav, focus rings |
| `--accent-secondary` | `#7C3AED` | AI badge highlights & wizard callouts |
| `--border-subtle` | `#E2E8F0` | Card & table hairline dividers |
| `--status-green` | `#ECFDF5` / `#047857` | Passed tests, Active prod, Secure checks |
| `--status-yellow` | `#FFFBEB` / `#B45309` | Testing, Warnings, Review checks |
| `--status-red` | `#FFF1F2` / `#BE123C` | Failed tests, Critical security alerts |

## Typography

- **UI Sans**: `Inter` (`400`, `500`, `600`, `700`)
  - Page Title: `24px / 600 / -0.02em`
  - Section Header: `16px / 600`
  - Card Title: `14px / 600`
  - Body / Table Cell: `13.5px–14px / 400`
  - Micro Labels / Badges: `11px–12px / 500–600`
- **Code / Monospace**: `JetBrains Mono` (`12px–13px`) for URLs, endpoints, Vault URIs, correlation IDs, and Monaco Editor.

## Component Inventory

1. **Buttons**: Primary (`#4F46E5`, 8px radius, `h-9`), Secondary (`#0F172A`), Outline (`1px #E2E8F0`), Ghost, Danger (`#E11D48`).
2. **Cards**: `12px` border radius (`rounded-xl`), `1px solid #E2E8F0`, `0 1px 2px rgba(15,23,42,0.04)`.
3. **Status Pills**: Rounded-full with 6px status dot (`Active (Prod)`, `Sandbox Validated`, `In Testing`, `Failed`, `Green · Secure`, `Yellow · Review`, `Red · Action Required`).
4. **Sidebar Shell**: Fixed `256px` desktop rail with collapsible mobile drawer + sticky `56px` top header displaying default `SANDBOX` badge.
5. **5-Step Integration Wizard**: Horizontal numbered progress bar, split 2/3 form + 1/3 presets layout, clickable endpoint inspector modal, selectable capability cards, and 10-stage animated generation checklist.
6. **Code Workspace**: 3/9 split File Explorer + Monaco Editor (`vs-light`), toolbar with Copy / Explain / Save & Validate / Regenerate / Download `.zip`, and inline AI modification prompt bar.
7. **Sandbox Test Center & Security Center**: Environment toggle pill defaulting to `SANDBOX`, 5-column KPI strip, expandable assertion chips, interactive SSRF & Prompt Injection labs.
8. **Deployment Gate Modal**: Explicit summary grid + mandatory confirmation checkbox before unlocking production deployment.
