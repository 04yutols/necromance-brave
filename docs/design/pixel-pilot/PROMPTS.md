# 原画生成の記録

内蔵 image_gen を使用。採用基準画は ../pixel-art-proposals/a-natural-v2.png。原画は sources/ に保存。実行時・合成テストでは画像生成を呼ばない。

## body

Use case: stylized-concept / production sprite source.
Input image is a REFERENCE for the protagonist identity only: use the brown-haired protagonist in the upper-right study strip of the approved Necromance Brave board.
Generate a CLEAN TRANSPARENT sprite-source sheet. This is an asset sheet, NOT a game screenshot or concept board.
Canvas: landscape, 3 columns by 2 rows of equal square cells, six separate complete full-body sprites, one sprite centered in each cell, generous empty transparent gutters. No text, labels, grids, cell frames, scenery, shadows, UI, pedestals, sparkles or background.
Character: SAME original youthful adult adventurer in every cell, 2.5 to 3 heads tall, chestnut hair, expressive small warm eyes, short crimson scarf, dark teal tunic, ONE compact silver pauldron, brass belt and straps, brown gloves, sturdy short brown boots. Exact same hair shape, face, costume, straps, pauldron, boots and palette in every pose. Front three-quarter view facing RIGHT, never mirror or show the back. Professional Japanese fantasy game pixel art: carefully designed crisp pixel clusters, firm colored outlines, readable material ramps, restrained highlights. Preserve the appealing professional craft of the reference. Large head, short legs, compact torso. NOT smooth vector art, not a painted illustration passed through a pixel filter.
IMPORTANT: NO WEAPONS, SHIELDS, MAGIC EFFECTS or HELD OBJECTS in any cell. Right gloved hand forms a clearly visible grip for a later separately composited weapon, kept outside the face/body silhouette toward the right. Left hand remains visibly separate. All six sprites are the exact same drawing scale and similar grounded full-body height; no cropping.
Cells in reading order:
top-left IDLE: relaxed stable stance, right hand at lower-right hip with a closed vertical grip.
top-middle WINDUP: bent knees, right hand raised beside the shoulder at the right, preparing a strike.
top-right STRIKE: step forward with the front knee bent, right arm reaching outward toward the right, closed hand with a clear grip, scarf trailing left.
bottom-left RECOVER: returning to balance, right hand lowered outward to the right.
bottom-middle GUARD: braced stance, right hand at chest height toward the right, ready to parry, never cover the face.
bottom-right HURT: slight recoil and bent knees, same face and hair, right hand out to the right, no extreme squash or body deformation.
All feet and head tops remain inside each cell with plenty of margin. Genuine transparent background with no checkerboard painted in the pixels. No existing franchise characters, names, logos, watermarks or emojis.

## weapons

Use case: stylized-concept / production equipment sprite source.
Input image is a REFERENCE for the material design of the sword, axe and scythe in the approved Necromance Brave study strip.
Generate ONE clean TRANSPARENT source sheet with exactly THREE separate upright weapons, evenly spaced left-to-right in three equal-width columns on a landscape canvas. The three objects are: a straight one-handed sword; a compact double-headed battle axe; a curved scythe. No other objects, characters, hands, display stands, rubble, shadows, scenery, labels, frames, grids, text, UI, sparkles, ground or background.
All three share the same beautiful professional game pixel-art language: crisp intentional square pixel clusters and colored outlines, clean steel blade ramps with restrained ivory edge glints, dark brown wrapped grips, small functional brass fittings, a single modest turquoise soul-crystal inset. Useful sturdy shapes and coherent construction, minimal ornament. Cute low-head-count Japanese fantasy RPG equipment art, suitable for roughly 64-to-80-pixel tall game sprites after native pixel cleanup. Not vector shapes, not soft airbrushed painting, not excessive filigree.
Match the original sword's identity: straight steel blade, brass crossguard, small turquoise gem at the guard, dark brown wrapped handle, modest brass pommel. Axe has distinct thick steel cutting edges and a long readable wrapped shaft. Scythe has one well-formed curving blade and a long readable shaft, its curve extends to the right. Full objects with identical approximate total height, clearly isolated with very generous transparent gutters; no tip or handle cropping. Upright handles must be straight and clearly visible near the bottom so a separate character's hand can attach precisely. True transparent background; no painted checkerboard. No existing franchise designs, logos, names, watermarks or emojis.

## 透過確認

原画は alpha を含むが輪郭に半透明がある。背景抽出の再編集も試したが採用せず、最初の原画を固定した。ベイク時に alpha 128 を閾値に二値化。新しい画像生成で同一原画を再生成できることは保証しない。
