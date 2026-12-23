// Adopted Depth 4 demon-form VFX assets (3 binary WebP files).
// Bundled by Vite via opening.css (`.nt-stage[data-form="ACTIVE"] .nb-tableau::before/::after`);
// key metadata and relative asset paths are exported here for the activation cut-in and particle animation.

export interface DemonFormVfxAsset {
  readonly assetKey: string;
  readonly relativePath: string;
  readonly width: number;
  readonly height: number;
  readonly alpha: boolean;
}

export const DEMON_FORM_VFX_ASSETS: Readonly<{
  readonly cutinBg: DemonFormVfxAsset;
  readonly emberFlame: DemonFormVfxAsset;
  readonly ashFeathers: DemonFormVfxAsset;
}> = {
  cutinBg: {
    assetKey: 'depth4:vfx:demon-cutin-bg',
    relativePath: './art/demonFormVfx/cutin-bg.webp',
    width: 768,
    height: 432,
    alpha: false,
  },
  emberFlame: {
    assetKey: 'depth4:vfx:demon-ember-flame',
    relativePath: './art/demonFormVfx/ember-flame.webp',
    width: 512,
    height: 512,
    alpha: true,
  },
  ashFeathers: {
    assetKey: 'depth4:vfx:demon-ash-feathers',
    relativePath: './art/demonFormVfx/ash-feathers.webp',
    width: 512,
    height: 342,
    alpha: true,
  },
};
