---
name: Corporate Precision
colors:
  surface: '#f8f9fa'
  surface-dim: '#d9dadb'
  surface-bright: '#f8f9fa'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f4f5'
  surface-container: '#edeeef'
  surface-container-high: '#e7e8e9'
  surface-container-highest: '#e1e3e4'
  on-surface: '#191c1d'
  on-surface-variant: '#5a413d'
  inverse-surface: '#2e3132'
  inverse-on-surface: '#f0f1f2'
  outline: '#8e706c'
  outline-variant: '#e2beba'
  surface-tint: '#b32922'
  primary: '#830006'
  on-primary: '#ffffff'
  primary-container: '#a61f1a'
  on-primary-container: '#ffbab1'
  inverse-primary: '#ffb4aa'
  secondary: '#5b5f63'
  on-secondary: '#ffffff'
  secondary-container: '#dde0e5'
  on-secondary-container: '#5f6368'
  tertiary: '#00416d'
  on-tertiary: '#ffffff'
  tertiary-container: '#005992'
  on-tertiary-container: '#a5cfff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdad5'
  primary-fixed-dim: '#ffb4aa'
  on-primary-fixed: '#410001'
  on-primary-fixed-variant: '#900c0d'
  secondary-fixed: '#e0e3e8'
  secondary-fixed-dim: '#c3c7cc'
  on-secondary-fixed: '#181c20'
  on-secondary-fixed-variant: '#43474c'
  tertiary-fixed: '#d0e4ff'
  tertiary-fixed-dim: '#9bcaff'
  on-tertiary-fixed: '#001d35'
  on-tertiary-fixed-variant: '#004a7a'
  background: '#f8f9fa'
  on-background: '#191c1d'
  surface-variant: '#e1e3e4'
  surface-white: '#FFFFFF'
  text-primary: '#000000'
  text-secondary: '#495057'
  border-subtle: '#DEE2E6'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.01em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  3xl: 64px
  gutter: 24px
  margin-mobile: 16px
  margin-desktop: 80px
---

## Brand & Style

The design system is engineered to project institutional trust, technical expertise, and professional reliability. It adopts a **Corporate Modern** aesthetic, characterized by a structured grid, purposeful whitespace, and a high-contrast accent strategy. 

The visual narrative avoids unnecessary flourish, focusing instead on clarity and utilitarian elegance. By pairing a dominant neutral canvas with a singular, authoritative brand red, the interface guides the user's attention toward critical actions and information. The style is crisp and decisive, evoking the feeling of a high-performance enterprise environment where efficiency and accuracy are paramount.

## Colors

This design system utilizes a high-contrast palette to maximize legibility and professional impact. 

- **Primary Red (`#A61F1A`):** Reserved strictly for primary call-to-actions, active states, and critical brand highlights. It should be used sparingly to maintain its psychological weight.
- **Surface Strategy:** Backgrounds utilize the off-white neutral (`#F8F9FA`) to reduce eye strain, while cards and containers use pure white (`#FFFFFF`) to create subtle depth through tonal layering.
- **Typography & Icons:** Pure black (`#000000`) is used for headlines to ensure maximum authority, while a secondary dark gray is used for body text to improve long-form reading comfort.

## Typography

The design system relies exclusively on **Inter** to achieve a systematic and utilitarian feel. The typeface’s tall x-height and neutral character support the corporate identity.

- **Scale:** A tight typographic scale ensures that hierarchy is communicated through weight and color rather than excessive size differences.
- **Headlines:** Use SemiBold (600) or Bold (700) weights with slight negative letter-spacing for a modern, compact appearance.
- **Labels:** Small labels and captions should utilize Medium (500) weights and increased letter-spacing to maintain legibility in condensed UI areas.

## Layout & Spacing

The layout philosophy is built on a **12-column fixed-width grid** for desktop, ensuring content remains centered and scannable on large monitors. 

- **Grid:** On desktop, use a 12-column grid with 24px gutters. On mobile, transition to a single-column fluid layout with 16px side margins.
- **Rhythm:** An 8px linear scale (using the 4px base) governs all padding and margins. Vertical rhythm should be generous between sections (48px+) but tight within component groups (8px-16px).
- **Reflow:** Tablet views should shift to an 8-column layout, maintaining the same 24px gutter for consistency.

## Elevation & Depth

To maintain a clean, corporate look, this design system prioritizes **Tonal Layers** and **Low-Contrast Outlines** over heavy shadows.

- **Surface Tiers:** Backgrounds are `#F8F9FA`. Interactive components or content cards sit on top of this in `#FFFFFF`.
- **Borders:** Use 1px solid `#DEE2E6` for secondary containers. This provides structure without the visual "noise" of shadows.
- **Interactive Shadows:** Use shadows only for floating elements (modals, dropdowns). These should be ambient and diffused: `0px 4px 20px rgba(0, 0, 0, 0.05)`.

## Shapes

The shape language is conservative and professional. 

- **Radius:** A consistent **Soft (1)** roundedness is applied to buttons, input fields, and small components (4px). 
- **Large Elements:** Cards and containers may use `rounded-lg` (8px) to provide a slightly softer frame for content. 
- **Constraint:** Avoid fully circular/pill shapes except for status indicators or small notification badges to keep the interface feeling architectural rather than organic.

## Components

- **Buttons:** Primary buttons use the brand red background with white text. Secondary buttons use a white background with a dark gray border. Use "Soft" (4px) corner radii.
- **Input Fields:** Use 1px solid `#DEE2E6` borders. Focus states should transition the border color to the brand red or a 2px blue focus ring for accessibility.
- **Cards:** Cards should be pure white against the off-white background, featuring a subtle 1px border. Do not use shadows for static cards.
- **Chips/Badges:** Use a light tint of the brand red (low opacity) for positive status or brand-related labels to keep them distinct but secondary to buttons.
- **Lists:** Data lists should use "zebra-striping" with the neutral background color or thin 1px horizontal dividers to maintain row clarity.
- **Navigation:** The top navigation bar should be white with a subtle bottom border. Active links are indicated by a 2px bottom stroke in brand red.