---
name: Studio AI Visual Systems
colors:
  surface: '#fcf8f8'
  surface-dim: '#ddd9d9'
  surface-bright: '#fcf8f8'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f6f3f2'
  surface-container: '#f1eded'
  surface-container-high: '#ebe7e7'
  surface-container-highest: '#e5e2e1'
  on-surface: '#1c1b1b'
  on-surface-variant: '#44474a'
  inverse-surface: '#313030'
  inverse-on-surface: '#f4f0ef'
  outline: '#75777a'
  outline-variant: '#c5c6ca'
  surface-tint: '#5d5e61'
  primary: '#000101'
  on-primary: '#ffffff'
  primary-container: '#1a1c1e'
  on-primary-container: '#838486'
  inverse-primary: '#c6c6c9'
  secondary: '#712ae2'
  on-secondary: '#ffffff'
  secondary-container: '#8a4cfc'
  on-secondary-container: '#fffbff'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#002114'
  on-tertiary-container: '#009768'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e2e2e5'
  primary-fixed-dim: '#c6c6c9'
  on-primary-fixed: '#1a1c1e'
  on-primary-fixed-variant: '#454749'
  secondary-fixed: '#eaddff'
  secondary-fixed-dim: '#d2bbff'
  on-secondary-fixed: '#25005a'
  on-secondary-fixed-variant: '#5a00c6'
  tertiary-fixed: '#6ffbbe'
  tertiary-fixed-dim: '#4edea3'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#fcf8f8'
  on-background: '#1c1b1b'
  surface-variant: '#e5e2e1'
typography:
  display-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.3'
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Manrope
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
    letterSpacing: '0'
  body-sm:
    fontFamily: Manrope
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
    letterSpacing: 0.01em
  label-caps:
    fontFamily: Manrope
    fontSize: 12px
    fontWeight: '700'
    lineHeight: '1'
    letterSpacing: 0.05em
rounded:
  sm: 0.5rem
  DEFAULT: 1rem
  md: 1.5rem
  lg: 2rem
  xl: 3rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  container-padding: 20px
  gutter: 12px
---

## Brand & Style

This design system is built for the **Premium Studio** aesthetic, targeting professional e-commerce sellers who require a sophisticated, high-end environment for their product photography. The brand personality is authoritative yet invisible—acting as a high-quality lens that enhances rather than distracts from the user's products.

The visual identity leverages **Minimalism** and **Modern Corporate** influences, drawing inspiration from high-fashion editorial layouts and Apple’s Human Interface Guidelines. The goal is to evoke a sense of calm, precision, and expensive simplicity. We avoid "AI clichés" like neon glows or chaotic gradients, opting instead for a "Digital Atelier" feel where whitespace is treated as a premium commodity.

## Colors

The palette is rooted in a **Warm Off-white (#F9F8F6)** foundation to differentiate from generic cold-white apps, providing a gallery-like backdrop for product images. 

- **Primary:** Dark Anthracite (#1A1C1E) is used for high-contrast headlines and primary actions, ensuring a grounded, professional feel.
- **Accent:** Controlled Violet (#7C3AED) is reserved exclusively for AI-driven features (e.g., "Remove Background," "Generate Scene"), acting as a functional signifier of intelligence.
- **Support:** Sage Green and Subtle Coral provide status feedback without disrupting the sophisticated tonal balance.
- **Neutrals:** Soft greys are utilized for secondary information to maintain a strict visual hierarchy.

## Typography

This design system employs a sophisticated pairing of **Plus Jakarta Sans** for headlines and **Manrope** for body text. 

- **Headlines:** Set in Plus Jakarta Sans with tighter letter-spacing to create a "locked-in," editorial look.
- **Body:** Manrope provides exceptional legibility for metadata and instructions, maintaining a clean, technical character.
- **Hierarchy:** We use generous vertical rhythm. Titles should never feel crowded. For the Turkish language, ensure line-heights account for ascenders and descenders (like 'ğ', 'ü', 'ş') to prevent visual clipping.

## Layout & Spacing

The layout follows a **Fluid Grid** model optimized for mobile-first interactions. It utilizes a base 4px increment system to ensure mathematical harmony across all components.

- **Margins:** A standard 20px (container-padding) horizontal margin is used to keep content away from screen edges, providing the "airy" feel requested.
- **Vertical Spacing:** Use `xl` (40px) spacing between major sections and `md` (16px) for internal component grouping.
- **Alignment:** All elements should align to the soft grid. Product cards should utilize a 2-column masonry or fixed-grid layout on mobile to showcase variety without clutter.

## Elevation & Depth

To maintain the "Premium Studio" feel, elevation is conveyed through **Tonal Layers** and **Ambient Shadows** rather than heavy borders or deep glows.

- **Surface Strategy:** Background elements live on the Warm Off-white layer. Interactive cards live on the Pure White surface layer.
- **Shadows:** Use extremely diffused, low-opacity shadows (e.g., `box-shadow: 0 4px 20px rgba(26, 28, 30, 0.04)`). The shadow should feel like a soft studio light is hitting the UI from directly above.
- **Z-Index:** AI-processing states or modals use a Backdrop Blur (10px - 20px) to maintain context while focusing the user on the task.

## Shapes

The shape language follows a **Pill-shaped** philosophy (Level 3) but applied with professional restraint. While the tokens suggest high rounding, the implementation focuses on creating a "smooth geometric" appearance.

- **Standard Elements:** Buttons and Input fields use a 1rem (16px) radius.
- **Large Containers:** Main product cards and bottom sheets use a 2rem (32px) radius on top corners to create a soft, inviting enclosure.
- **Icons:** Should be contained within circular or highly rounded "squircle" containers to match the overall fluid aesthetic.

## Components

### Buttons
- **Primary:** Dark Anthracite background with White text. High-contrast, no shadow.
- **AI-Action:** Controlled Violet background. This is the only button permitted to use a subtle glow or gradient to signify "AI magic."
- **Secondary/Ghost:** Transparent background with a 1px border of Soft Grey or simple text-only buttons for low-priority actions.

### Cards
- **Product Card:** Pure White background with a soft ambient shadow. Images should have a 12px internal border radius. Use minimal metadata below the image in `body-sm`.

### Form Inputs
- **Text Fields:** Subtle Soft Grey border (0.5px) or a slightly darker off-white fill. On focus, the border transitions to Dark Anthracite.
- **Labels:** Always use `label-caps` for field headers to provide a structured, professional look.

### AI Progress Indicators
- Use a shimmering skeleton screen or a subtle violet pulsing ring around the product being processed. Avoid heavy, "techy" loading bars; prefer elegant, minimal transitions.