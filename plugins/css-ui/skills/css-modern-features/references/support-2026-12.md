# Support snapshot, December 2026

Taken from the web-features data (version 3.51.0) on 21 December 2026. "Widely" means Baseline widely available, "Newly" means Baseline newly available, "Limited" means at least one major browser lacks it. Status changes every month: run `scripts/baseline.mjs` before relying on a row.

| Feature (web-features id) | Status | Since | Notes |
| --- | --- | --- | --- |
| Container size queries (`container-queries`) | Widely | 2025-08 | |
| Container style queries (`container-style-queries`) | Newly | 2026-05 | Custom properties only |
| Container scroll-state queries (`container-scroll-state-queries`) | Limited | | Chromium only |
| Subgrid (`subgrid`) | Widely | 2026-03 | |
| Grid lanes, the new masonry (`grid-lanes`) | Limited | | Safari 27.2 only |
| `:has()` (`has`) | Widely | 2026-06 | |
| Nesting (`nesting`) | Widely | 2026-06 | |
| Cascade layers (`cascade-layers`) | Widely | 2024-09 | |
| `@scope` (`scope`) | Newly | 2026-03 | |
| `light-dark()` (`light-dark`) | Widely | 2026-11 | Colors only |
| `color-mix()` (`color-mix`) | Widely | 2025-11 | |
| `oklch()` and `oklab()` (`oklab`) | Widely | 2025-11 | |
| Relative colors (`relative-color`) | Newly | 2024-09 | |
| `contrast-color()` (`contrast-color`) | Newly | 2026-04 | Picks black or white only |
| `@starting-style` (`starting-style`) | Newly | 2024-08 | |
| `transition-behavior: allow-discrete` (`transition-behavior`) | Newly | 2024-08 | |
| `overlay` property (`overlay`) | Limited | | Chromium only |
| View transitions in one document (`view-transitions`) | Newly | 2025-10 | |
| Cross-document view transitions (`cross-document-view-transitions`) | Newly | 2026-12 | |
| Scroll-driven animations (`scroll-driven-animations`) | Newly | 2026-10 | |
| Anchor positioning (`anchor-positioning`) | Newly | 2026-12 | Chrome 157, Firefox 162, Safari 27 |
| Popover (`popover`) | Newly | 2025-01 | |
| `popover="hint"` (`popover-hint`) | Newly | 2026-12 | |
| `<dialog>` (`dialog`) | Widely | 2024-09 | |
| `<dialog closedby>` (`dialog-closedby`) | Newly | 2026-12 | Safari 27.3 |
| Invoker commands, `command` and `commandfor` (`invoker-commands`) | Newly | 2025-12 | |
| Customizable `<select>` (`customizable-select`) | Limited | | No Firefox |
| `field-sizing` (`field-sizing`) | Newly | 2026-06 | |
| `text-wrap: balance` (`text-wrap-balance`) | Widely | 2026-11 | |
| `text-wrap: pretty` (`text-wrap-pretty`) | Limited | | No Firefox |
| `text-box` (`text-box`) | Newly | 2026-08 | |
| `::details-content` (`details-content`) | Newly | 2025-09 | |
| Exclusive `<details name>` (`details-name`) | Newly | 2024-09 | |
| `interpolate-size` and `calc-size()` | Limited | | Chromium only |
| `if()` (`if`) | Limited | | No Firefox |
| `attr()` with types (`attr`) | Newly | 2026-12 | |
| `sibling-index()` and `sibling-count()` (`sibling-count`) | Newly | 2026-08 | |
| `random()` (`random-function`) | Newly | 2026-12 | |
| `@property` (`registered-custom-properties`) | Newly | 2024-07 | |
| `:user-valid` and `:user-invalid` (`user-pseudos`) | Widely | 2026-05 | |
| Logical properties (`logical-properties`) | Widely | 2024-03 | |
| `svh`, `lvh`, `dvh` (`viewport-unit-variants`) | Widely | 2025-06 | |
| `reading-flow` (`reading-flow`) | Limited | | Chromium only |
| `backdrop-filter` (`backdrop-filter`) | Newly | 2024-09 | |
| `scrollbar-gutter` (`scrollbar-gutter`) | Newly | 2024-12 | |
| `scrollbar-color` (`scrollbar-color`) | Newly | 2025-12 | |
| `print-color-adjust` (`print-color-adjust`) | Newly | 2025-05 | |
| `hidden="until-found"` (`hidden-until-found`) | Limited | | No Safari |
| `corner-shape` (`corner-shape`) | Limited | | No Firefox |
| `content-visibility` (`content-visibility`) | Newly | 2025-09 | |
| `:open` (`open-pseudo`) | Newly | 2026-05 | |
