import { depth5DemonFormVfxData } from './depth5DemonFormVfxData.js';

// The original demonFormVfx/*.webp files remain for snapshot compatibility only.
// Runtime styles use the embedded Depth 5 images and preserve the shared asset keys.
export interface DemonFormVfxAsset {
  readonly assetKey: string;
  readonly url: string;
  readonly cssProperty: string;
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
    ...depth5DemonFormVfxData.cutinBg,
    cssProperty: '--demon-cutin-bg',
    alpha: true,
  },
  emberFlame: {
    assetKey: 'depth4:vfx:demon-ember-flame',
    ...depth5DemonFormVfxData.emberFlame,
    cssProperty: '--demon-ember-flame',
    alpha: true,
  },
  ashFeathers: {
    assetKey: 'depth4:vfx:demon-ash-feathers',
    ...depth5DemonFormVfxData.ashFeathers,
    cssProperty: '--demon-ash-feathers',
    alpha: true,
  },
};
