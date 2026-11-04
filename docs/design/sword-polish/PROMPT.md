# 動作用部品の生成指示

内蔵 image_gen で編集。参照画像は sources/approved-player.png、採用出力は sources/rig-parts.png。顔と髪は生成出力から使わず、既存カタログから固定ドットとして抽出する。

Use case: precise-object-edit. Edit target: the supplied approved small chibi adventurer sprite. Create a clean RIG PARTS SHEET for animating THIS EXACT CHARACTER, with exactly NINE separated parts in a strict THREE COLUMN by THREE ROW layout, on genuinely transparent alpha. Preserve its teal cloth, chestnut/brown leather, simple brass straps and buckle, silver/ivory shoulder armor, crimson scarf, crisp pixel clusters and native low resolution proportions. Do not redesign the costume. No labels, outlines around cells, background gradients, ground shadows, weapons, extra parts, full figures, heads, faces or hair. We will keep the original head pixels in code.
Reading order:
0: torso only, neckline to waist, same crossed leather chest straps and teal tunic chest, small shoulder sockets, large silver pauldron on screen LEFT, no head, no arms, no belt skirt or legs. Natural filled-in torso under both removed arms.
1: pelvis/waist only, the brass buckle, belt pouch and teal tunic hem with brass edging, no chest or legs. Broad compact tunic skirt.
2: screen-left REAR LEG, from upper thigh to complete chunky boot, same brown trousers and brass knee strap, mildly diagonal down-left. No hips.
3: screen-right FRONT LEG, upper thigh to complete chunky boot, same trousers, strap and boot, mildly diagonal down-right. No hips.
4: MAIN UPPER ARM only, horizontal pointing RIGHT, dark short sleeve and brown leather upper arm, shoulder joint at left end, elbow at right end, rounded overlaps at the joints. No hand.
5: MAIN FOREARM only, horizontal pointing RIGHT, brown leather bracer and small muted steel cuff, elbow at left end, wrist at right end. No hand or fingers.
6: a single CLOSED BROWN GLOVED gripping FIST, compact round silhouette, wrist socket on LEFT side, thumb clearly readable, tiny transparent space through its center where a sword handle can be composited. No forearm.
7: FREE screen-left arm, shoulder to complete closed brown glove, relaxed hanging slightly down-left, same leather cuff, no shoulder pauldron.
8: CRIMSON SCARF TAILS only, two short pointed loose ends streaming to screen LEFT, right end has the small neck attachment point, no face or neck collar.
Every part must be isolated, with ample empty gutters, intact outlines and matching top-left lighting. Keep all parts at a consistent relative drawing scale: torso about 34 native pixels tall, leg 35 pixels tall, upper arm about 18 pixels long, forearm 17 long, fist only 11 pixels, scarf tails about 30 pixels wide. Do not enlarge the little fist to match the torso. Same handcrafted chibi pixel style, no soft painting or generated texture noise.
