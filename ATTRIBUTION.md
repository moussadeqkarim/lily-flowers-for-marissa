# Attribution and upstream provenance

The procedural flower geometry in `public/geometry.js` is adapted from **Kenzamn/lily**:

- Repository: https://github.com/Kenzamn/lily
- Original file: https://github.com/Kenzamn/lily/blob/5a4a49746cc34c1fdba12fe66f58e7617f6e7b2c/lily.html
- Inspected commit: `5a4a49746cc34c1fdba12fe66f58e7617f6e7b2c`
- Inspected on: December 4, 2026

The original deterministic seed, procedural petal surfaces, bouquet arrangement, stems, leaves, stamens, bud, wilted bloom, color calculations, and filament geometry are retained. The geometry is wrapped in a function and generated in a worker. The movement shader is adapted from the upstream flow and rotation approach, with new scatter motion and soft point rendering. The static poster is a screenshot of this adaptation's actual WebGL output.

New work includes the interface, responsive camera fitting, touch and keyboard input, quality controls, lifecycle handling, WebGL recovery, static fallback, local server, and build/deployment documentation.

**Upstream license status:** the inspected repository contained `lily.html` and `gitattributes.txt`, with no LICENSE file or explicit license notice. No open-source license is asserted or granted for the upstream code by this adaptation. Attribution does not substitute for permission. Upstream rights remain with their respective owners; confirm the author's permission for your intended redistribution or use. No broad license has been added that would purport to relicense the original work.

Keep this attribution notice with redistributed copies. A snapshot of the unmodified original file is included under `reference/` for comparison; it is not part of the deployed site.
