---
name: wordpress-theme-json
description: Sets colors, fonts, type scale, spacing and per-block styles in WordPress theme.json version 3, and finds out why a value has no effect. Use when defining design tokens, adding fonts, locking down editor choices, moving from version 2, or when a preset size is ignored, a color disappears in a child theme, or CSS and global styles fight. For templates and parts use wordpress-block-theme.
license: MIT
---

# WordPress theme.json

theme.json fails quietly. Unknown keys are dropped, a wrong preset name becomes a CSS variable that does not exist, and the page simply looks slightly off. Validate, then look at the CSS that comes out.

## 1. Know which layer wins

Core defaults, then block defaults, then parent theme, then child theme, then the user's changes in the Site Editor (`wp_global_styles` in the database). Later wins. If a file edit has no effect, look at the user layer first:

```bash
wp post list --post_type=wp_global_styles --post_status=any --fields=ID,post_name,post_modified
```

`"version": 3` needs WordPress 6.6 or later. Point `$schema` at the lowest release you support, for example `https://schemas.wp.org/wp/6.6/theme.json`, so the editor flags newer keys. The `trunk` schema accepts settings that no stable release has.

## 2. Settings and styles

- `settings` decides **what is offered**: presets and which controls appear.
- `styles` decides **what is applied**.

Defining a palette colors nothing. Defining a style does not add a control.

```json
{
  "$schema": "https://schemas.wp.org/wp/6.6/theme.json",
  "version": 3,
  "settings": {
    "appearanceTools": true,
    "useRootPaddingAwareAlignments": true,
    "layout": { "contentSize": "42rem", "wideSize": "75rem" },
    "color": {
      "defaultPalette": false,
      "defaultGradients": false,
      "palette": [
        { "slug": "base", "name": "Base", "color": "#ffffff" },
        { "slug": "contrast", "name": "Contrast", "color": "#1c1917" },
        { "slug": "accent", "name": "Accent", "color": "#0b6b47" }
      ]
    },
    "typography": {
      "fluid": true,
      "defaultFontSizes": false,
      "fontFamilies": [
        {
          "slug": "body",
          "name": "Body",
          "fontFamily": "Inter, system-ui, sans-serif",
          "fontFace": [
            { "fontFamily": "Inter", "fontWeight": "400 700", "fontStyle": "normal", "fontDisplay": "swap", "src": [ "file:./assets/fonts/inter.woff2" ] }
          ]
        }
      ],
      "fontSizes": [
        { "slug": "medium", "name": "Medium", "size": "1rem", "fluid": false },
        { "slug": "x-large", "name": "Extra large", "size": "2.5rem", "fluid": { "min": "1.75rem", "max": "2.5rem" } }
      ]
    },
    "spacing": {
      "defaultSpacingSizes": false,
      "spacingSizes": [
        { "slug": "20", "name": "Small", "size": "0.75rem" },
        { "slug": "50", "name": "Large", "size": "clamp(1.5rem, 4vw, 3rem)" }
      ]
    }
  },
  "styles": {
    "color": { "background": "var:preset|color|base", "text": "var:preset|color|contrast" },
    "typography": { "fontFamily": "var:preset|font-family|body", "fontSize": "var:preset|font-size|medium", "lineHeight": "1.6" },
    "spacing": { "padding": { "left": "var:preset|spacing|20", "right": "var:preset|spacing|20" }, "blockGap": "var:preset|spacing|20" },
    "elements": {
      "link": { "color": { "text": "var:preset|color|accent" }, ":hover": { "typography": { "textDecoration": "none" } } }
    }
  }
}
```

## 3. Traps

**Your preset is ignored because core owns the slug.** While `defaultSpacingSizes`, `defaultFontSizes`, `defaultPalette`, `defaultGradients` or the shadow `defaultPresets` is on (all are on by default), a theme preset that reuses a core slug is thrown away. A theme that defines spacing `20` as `1rem` still gets `0.44rem`. Turn the default off, or use another slug. Core uses spacing `20` to `80` and font sizes `small`, `medium`, `large` and `x-large`. Version 2 did not work this way for font sizes and spacing, so this appears when you change `2` to `3`.

**A child theme replaces a whole list.** Preset lists are not merged by slug. A child palette with one color removes all the parent's colors, and every parent style that uses them points at nothing. Copy the full list, then change it.

**Slugs become kebab-case.** `accent1` turns into `--wp--preset--color--accent-1`, `primaryDark` into `primary-dark`, `2xl` into `2-xl`. Use lowercase words with hyphens and avoid surprises.

**Renaming a slug breaks content.** Posts store `has-accent-color` and `"backgroundColor":"accent"`. Change the value, keep the slug. Name slugs by role (`accent`), not by look (`green`).

**`appearanceTools` turns on a fixed list**: background, border, element colors, dimensions, sticky position, block gap, margin, padding, line height and text columns. Anything else, such as letter spacing or custom font sizes, keeps its own setting. Check the reference before assuming a control is covered.

**Specificity is low on purpose.** Global styles are printed inside `:root :where(...)`. A plain class in your stylesheet beats them, which is why an old stylesheet can block theme.json. Remove the CSS rather than adding `!important` in JSON.

**Fluid type** only changes sizes when `fluid` is on. Set `"fluid": false` on body text, so small text is not reduced on phones.

## 4. Lock down choices

For client sites, limit what editors can break:

```json
{
  "version": 3,
  "settings": {
    "color": { "custom": false, "customGradient": false, "customDuotone": false },
    "typography": { "customFontSize": false, "fontStyle": false, "letterSpacing": false },
    "spacing": { "customSpacingSize": false },
    "blocks": { "core/button": { "border": { "radius": false } } }
  }
}
```

This hides controls. It does not remove values already saved in posts.

## 5. Where styles go

| Need | Put it in |
| --- | --- |
| Same for all links, buttons, headings | `styles.elements` |
| One block type everywhere | `styles.blocks.core/quote` |
| An optional look the editor can pick | a file in `styles/` with `slug`, `title` and `blockTypes` |
| A full alternative design | a file in `styles/` without `blockTypes` |
| A selector JSON cannot express | `"css"` on that block with `&`, or `wp_enqueue_block_style()` |

## 6. Check it

Presets that do not exist are the most common silent error. The bundled script lists every preset used in theme.json, templates, parts, patterns and CSS that nothing defines. For a child theme, pass the parent as the second folder:

```bash
node scripts/check-presets.mjs path/to/theme
node scripts/check-presets.mjs path/to/child path/to/parent
```

See [scripts/check-presets.mjs](scripts/check-presets.mjs). Then read what WordPress produces:

```bash
wp eval 'echo wp_get_global_stylesheet( array( "variables" ) );' | tr ';' '\n' | grep -E 'preset--(color|spacing|font-size)'
wp eval 'print_r( wp_get_global_settings( array( "spacing", "spacingSizes" ) ) );'
```

- Check text and link contrast for each color pair in use: 4.5 to 1 for normal text, 3 to 1 for large text. Include hover, buttons and every style variation.
- Font files load from the theme (status 200), are WOFF2, and their license allows bundling.
- Editor and front end look the same.

## Report

Give the tokens as a table (slug, value, where used), what editors can still change, removed or renamed slugs and how many posts use them, contrast results, and whether the live site has user styles that will hide the new values. Resetting user styles deletes someone's work: ask first.
