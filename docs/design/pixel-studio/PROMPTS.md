# 原画生成の指示

内蔵 image_gen を使用。原画生成は制作時のみ。実行時は固定素材とカーディナルによる合成。最初の2枚は動作案、続く2件は持ち手と両手ガイドの修正、残りは別キャラと敵の制作。

## hero-onehand-v2

参照・編集対象: ../pixel-pilot/sources/hero.png

Use case: identity-preserve. Asset type: production chibi pixel-art character motion sheet. Edit target: supplied approved hero sheet. Preserve the exact same chestnut-haired hero identity, face, large red-brown eyes, crimson scarf, teal short tunic, silver pauldron on SCREEN LEFT, brass buckles, brown gloves and chunky boots, 2.5-to-3 heads proportions. Create exactly TEN full-body poses on a completely transparent background, in a strict FIVE COLUMN by TWO ROW grid. Equal cell sizes, generous empty gutters, NO overlap or cutoff, consistent full-body scale and grounded feet throughout. Each hero stands in front three-quarter view facing screen RIGHT. Native-looking crisp restrained pixel clusters, no soft painted shading, no gradients/glow/ground/shadows/UI/text/labels/cell borders. Top-left lighting. Same hairstyle and outfit in every cell. All ten poses belong to the SAME ATTACK, preserve handedness, don't mirror the hero between cells. NO weapons or held objects, no detached items. All gripping fists are CLOSED with visibly clear brown gloves and thumbs; not pointing or open hands.
Reading order top row left to right then bottom row left to right:
0 IDLE: relaxed balanced planted ready stance.
1 ANTICIPATE: slight knee bend, shoulders turn back preparing a swing.
2 WINDUP: loaded stance, arms raised next to screen-right shoulder, scarf lags.
3 RELEASE: push off rear foot, shoulder and elbow begin moving forward.
4 STRIKE: step and decisive extension to screen RIGHT, scarf trails screen LEFT.
5 FOLLOWTHROUGH: after the strike, slightly lowered hands to screen right, body weight forward.
6 RECOVER: elbows return near torso, feet rebalance.
7 SETTLE: almost returns to idle, scarf settles.
8 GUARD: braced closed grip at chest height toward screen right, face fully visible.
9 HURT: small recoil, knees bent, one eye squint, preserve identity, maintain closed gripping fist(s).
SINGLE-HANDED sword motion: The dominant gripping fist must ALWAYS be on SCREEN RIGHT of the torso in all ten cells. The screen-left arm is free for counterbalance. In windup do NOT use the screen-left fist as the weapon hand. In strike extend the same screen-right gripping hand. Grip is empty but closed, suitable for compositing an upright sword handle. Restrained readable motion, same head volume in every cell.

## hero-twohand-v2

参照・編集対象: ../pixel-pilot/sources/hero.png

Use case: identity-preserve. Asset type: production chibi pixel-art character motion sheet. Edit target: supplied approved hero sheet. Preserve the exact same chestnut-haired hero identity, face, large red-brown eyes, crimson scarf, teal short tunic, silver pauldron on SCREEN LEFT, brass buckles, brown gloves and chunky boots, 2.5-to-3 heads proportions. Create exactly TEN full-body poses on a completely transparent background, in a strict FIVE COLUMN by TWO ROW grid. Equal cell sizes, generous empty gutters, NO overlap or cutoff, consistent full-body scale and grounded feet throughout. Each hero stands in front three-quarter view facing screen RIGHT. Native-looking crisp restrained pixel clusters, no soft painted shading, no gradients/glow/ground/shadows/UI/text/labels/cell borders. Top-left lighting. Same hairstyle and outfit in every cell. All ten poses belong to the SAME ATTACK, preserve handedness, don't mirror the hero between cells. NO weapons or held objects, no detached items. All gripping fists are CLOSED with visibly clear brown gloves and thumbs; not pointing or open hands.
Reading order top row left to right then bottom row left to right:
0 IDLE: relaxed balanced planted ready stance.
1 ANTICIPATE: slight knee bend, shoulders turn back preparing a swing.
2 WINDUP: loaded stance, arms raised next to screen-right shoulder, scarf lags.
3 RELEASE: push off rear foot, shoulder and elbow begin moving forward.
4 STRIKE: step and decisive extension to screen RIGHT, scarf trails screen LEFT.
5 FOLLOWTHROUGH: after the strike, slightly lowered hands to screen right, body weight forward.
6 RECOVER: elbows return near torso, feet rebalance.
7 SETTLE: almost returns to idle, scarf settles.
8 GUARD: braced closed grip at chest height toward screen right, face fully visible.
9 HURT: small recoil, knees bent, one eye squint, preserve identity, maintain closed gripping fist(s).
TWO-HANDED heavy axe/scythe motion: BOTH brown-gloved fists grip the SAME imaginary straight shaft throughout all ten cells, with a clear 1-hand-width separation along its axis. Main hand is always closer to the blade (upper hand), support hand lower on the SAME straight shaft axis. Keep both hands outside the face and clear of torso details. Empty space where the shaft will be composited, no shaft drawn. No single-handed poses. The imaginary blade is upward-right during idle/guard, raised up/back during windup, aimed right during strike, diagonal downward-right in followthrough. Feet stay weighted and motion looks heavy rather than flailing. Preserve the upper hand identity throughout; never swap hands.

## hero-twohand-guide

参照・編集対象: /Users/yuto/.codex/generated_images/01a182b8-8d7d-7301-b78b-c97dbb417f97/exec-4f8e0abf-26fd-48c8-baf3-157c4014376e.png

Use case: precise-object-edit. Edit target: attached 5-column 2-row chibi hero sheet. Preserve all ten cells, head, hair, face, outfit, leg poses, original scale and placement. CHANGE ONLY THE ARMS/HANDS AND ADD ONE THIN MAGENTA GUIDE SHAFT IN EACH CELL to make a physically coherent TWO-HANDED GRIP. Each hero must firmly hold the SAME straight magenta shaft with BOTH closed brown-gloved hands; hands spaced closely (about one glove width between them), both in front of body toward SCREEN RIGHT. All ten cells must have TWO hands around the same shaft. In top row cell 5 (strike) move the dangling screen-left arm forward across the belly so its fist supports the shaft right below the other hand. In top row cell 4 (release) similarly align both fists on one straight shaft. In every cell the shaft must pass THROUGH both closed fists, not between two open palms. Main hand upper, supporting hand below; no crossed or disconnected fingers. Wield it like a heavy axe. The magenta guide is a completely flat unshaded #FF00FF line, thin (about 1/6 glove width), between visible hands extending just above and below them, NO blade or axe head. Do not use magenta anywhere else. This flat magenta guide will be removed by a deterministic asset compiler. Transparent alpha backdrop with no shadows, no ground, no background or text. No other changes.

## hero-onehand-fixed

参照・編集対象: /Users/yuto/.codex/generated_images/01a182b8-8d7d-7301-b78b-c97dbb417f97/exec-b0933a62-bd0d-4e48-908c-13123a3c5fac.png

Use case: precise-object-edit. Edit target: attached 5-column 2-row ten-pose hero sprite sheet. Preserve the entire sheet layout and pixel art identity exactly. Fix ONLY the TOP ROW THIRD hero (windup): dominant closed gloved fist should be beside the SCREEN-RIGHT shoulder, at screen-right of the face, ready to swing a sword, while the screen-left arm is lowered in counterbalance. Maintain the silver pauldron on screen-left matching other cells; do not mirror the character. Do not touch any other cell or character. Same scale, boots, head, face, chestnut hair, crimson scarf, teal tunic. No weapon or held objects. Completely transparent alpha background.

## dps-one

参照・編集対象: /Users/yuto/workspace/necromance-brave/docs/design/pixel-studio/sources/player-one.png

Use case: identity-preserve. Edit target: supplied ten-pose 5x2 hero sheet. Change ONLY character identity/costume to a distinct original DPS adventurer, while preserving every single arm/hand/leg pose, full-body size, face location, cell layout and spacing EXACTLY. New identity: confident female chibi duelist, short dark indigo bob haircut with one side fringe, amber eyes, small navy hood lowered behind neck, muted ochre short tunic over charcoal fitted sleeves, simple dark leather shoulder guard, blue-gray short scarf, brown closed gloves and ankle boots, small silver buckles. 2.5-to-3 heads proportions, compact torso, same head size as reference. Slimmer silhouette, natural outfit and no unnecessary jewelry. NO weapons or held objects. Main gripping fist remains screen-right including top-row third cell windup. Do not mirror poses. Crisp Japanese fantasy game chibi pixel art, compact readable clusters and clean dark outlines, restrained top-left light, matte cloth/stone, no soft gradients, no painted blur, no decorative particles, no text or grid lines. Entirely transparent alpha background, no ground shadows, no scenery, no UI. Match the supplied hero reference's pixel density and illustration quality.

## tank-two

参照・編集対象: /Users/yuto/workspace/necromance-brave/docs/design/pixel-studio/sources/player-two.png

Use case: identity-preserve. Edit target: supplied ten-pose 5x2 two-handed hero sheet. Change ONLY character identity/costume to a distinct original TANK adventurer. Preserve all ten two-handed arm/hand/leg poses, closed gloves around each straight MAGENTA GUIDE SHAFT, exact guide positions, same scale and exact cell layout. New identity: sturdy youthful chibi guardian with short ash-blond hair and a small tied-back tail, calm gray-green eyes, broad compact silhouette, muted navy-blue half cloak, dark iron plate cuirass and wide steel pauldrons with restrained silver edges, charcoal waistcloth, brown heavy gloves, thick leather boots and a simple belt. 2.5-to-3 heads tall, warm visible face, head same size as reference. No helmet or horns, no shield, no weapon blade. BOTH HANDS must grip the same magenta shaft in every pose, exactly like the reference. Keep the guide flat pure #FF00FF and no magenta anywhere else; it will be removed in baking. Crisp Japanese fantasy game chibi pixel art, compact readable clusters and clean dark outlines, restrained top-left light, matte cloth/stone, no soft gradients, no painted blur, no decorative particles, no text or grid lines. Entirely transparent alpha background, no ground shadows, no scenery, no UI. Match the supplied hero reference's pixel density and illustration quality.

## slime

参照・編集対象: /Users/yuto/workspace/necromance-brave/docs/design/pixel-pilot/sources/hero.png

Use case: stylized-concept. Supporting image is a STYLE REFERENCE only; create a new enemy sprite sheet. Exactly FIVE separate poses of the SAME small original teal dungeon slime, in ONE HORIZONTAL ROW of five equal cells with generous transparent gutters. Faces screen LEFT, to oppose a hero on the left. Native sprite target about 64px tall, simple appealing silhouette, two dark round eyes, asymmetrical gelatinous upper bulge, dark teal lower mass, only a few white specular highlights, one small stone chip caught inside. SAME design and volume in all poses. Reading order: IDLE rounded settled puddle; WINDUP squashes and leans back to the right; STRIKE stretches forward to the LEFT without leaving its ground baseline; RECOVER smaller settling wobble; HURT compressed left edge and startled eyes. No droplets detached from body, no extra slimes, no platforms. Crisp Japanese fantasy game chibi pixel art, compact readable clusters and clean dark outlines, restrained top-left light, matte cloth/stone, no soft gradients, no painted blur, no decorative particles, no text or grid lines. Entirely transparent alpha background, no ground shadows, no scenery, no UI. Match the supplied hero reference's pixel density and illustration quality.

## wolf

参照・編集対象: /Users/yuto/workspace/necromance-brave/docs/design/pixel-pilot/sources/hero.png

Use case: stylized-concept. Supporting image is a STYLE REFERENCE only; create a new enemy sprite sheet. Exactly FIVE full-body poses of the SAME original compact dark dungeon wolf, in ONE HORIZONTAL ROW of five equal cells, generous transparent gutters, no overlap. Faces screen LEFT, four-legged believable anatomy, charcoal-gray fur grouped into a few crisp masses, pale gray muzzle and underbelly, two restrained amber eyes, distinct ears, compact paws, one small healed ear notch, no clothes, no jewelry, no extra limbs. Native sprite target about 86px tall, not realistic painterly fur. Reading order: IDLE alert standing; WINDUP crouches with hind legs loaded; STRIKE short forward lunge to the LEFT with forepaws reaching, rear paw grounded; RECOVER returning to a low stable stance; HURT small recoil, ears back. Same head, silhouette scale, tail and fur markings all five frames. Crisp Japanese fantasy game chibi pixel art, compact readable clusters and clean dark outlines, restrained top-left light, matte cloth/stone, no soft gradients, no painted blur, no decorative particles, no text or grid lines. Entirely transparent alpha background, no ground shadows, no scenery, no UI. Match the supplied hero reference's pixel density and illustration quality.

## golem

参照・編集対象: /Users/yuto/workspace/necromance-brave/docs/design/pixel-pilot/sources/hero.png

Use case: stylized-concept. Supporting image is a STYLE REFERENCE only; create a new enemy sprite sheet. Exactly FIVE full-body poses of the SAME original dark iron-stone dungeon golem, in ONE HORIZONTAL ROW of five equal cells with generous empty transparent gutters. Faces screen LEFT. Squat heavy humanoid, large square forearms and small massive stone feet, head sunk between shoulders, weathered charcoal stone plates, restrained rusty metal bands, one small turquoise rune slit in chest, a few moss clumps only at shoulder joints, amber-gray eyes. Native sprite target about 138px tall, 1.3 times hero height, clear stone planes with quiet surfaces and localized cracks, not random noise. Reading order: IDLE planted heavy stance; WINDUP leftward attack arm pulls back; STRIKE one forward grounded punch toward screen LEFT; RECOVER elbow returns, feet planted; HURT shoulder recoils slightly, no disintegration. No floating rocks, no detached moss, no magic aura. Same proportions, head and rune in all five poses. Crisp Japanese fantasy game chibi pixel art, compact readable clusters and clean dark outlines, restrained top-left light, matte cloth/stone, no soft gradients, no painted blur, no decorative particles, no text or grid lines. Entirely transparent alpha background, no ground shadows, no scenery, no UI. Match the supplied hero reference's pixel density and illustration quality.
