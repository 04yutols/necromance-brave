import type { CharacterVisualRecipe, WeaponVisualRecipe } from '@necromance/cardinal-engine';

export const iron = {
  material: ['#243236', '#536567', '#aebbb0', '#e3e2c9'],
  cloth: ['#4d2932', '#315b57', '#736342'],
  skin: ['#b59476', '#a77d64', '#72574b'],
  trim: '#c5ad77'
};
const path = (d: string, fill: string, stroke = 'none', width = 1, extra = '') => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" ${extra}/>`;
const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;

export function ironDefs(id: string, aura: string, cloth: number): string {
  const m = iron.material;
  return `<defs><linearGradient id="${id}steel" x1="0" x2="1"><stop stop-color="${m[0]}"/><stop offset=".36" stop-color="${m[2]}"/><stop offset=".49" stop-color="${m[3]}"/><stop offset=".51" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[0]}"/></linearGradient><linearGradient id="${id}cloth" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${iron.cloth[cloth]}"/><stop offset="1" stop-color="${m[0]}"/></linearGradient><radialGradient id="${id}soul"><stop stop-color="#f0f6d7"/><stop offset=".22" stop-color="${aura}"/><stop offset="1" stop-color="${aura}" stop-opacity="0"/></radialGradient><pattern id="${id}hatch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M-1 7L7 -1" stroke="${m[3]}" stroke-width=".6" opacity=".27"/></pattern></defs>`;
}

/** Local weapon coordinates share the grip socket (60, 230), scythes (47, 230). */
export function ironWeapon(r: WeaponVisualRecipe, id: string): string {
  const m = iron.material, ink = m[0], gold = iron.trim, steel = `url(#${id}steel)`, a = r.aura;
  let out = '';
  if (['SWORD_1H', 'RAPIER', 'DAGGER', 'KATANA'].includes(r.type)) {
    const narrow = r.type === 'RAPIER', dagger = r.type === 'DAGGER', katana = r.type === 'KATANA';
    const w = narrow ? 4 : dagger ? 16 + r.blade * 2 : 13 + r.blade * 3, tip = dagger ? 94 : 12;
    const edge = r.notch === 2 && !narrow && !katana ? `L${60 + w} 140L${56 + w} 145L${60 + w} 150` : '';
    const blade = katana ? 'M54 202Q65 89 87 13Q91 106 66 207Z' : `M60 ${tip}L${60 + w} ${tip + 36}V133${edge}L${60 + w} 194L60 207L${60 - w} 194V${tip + 36}Z`;
    out += path(blade, steel, ink, 2);
    out += katana ? path('M87 18Q72 127 57 201', 'none', m[3], 2) : path(`M60 ${tip + 7}L${61 - w} ${tip + 36}V190L60 200Z`, m[3]);
    out += path(katana ? 'M82 55Q73 137 63 184' : `M60 ${tip + 30}V190`, 'none', ink, 1.4);
    out += path(katana ? 'M82 60Q75 130 65 180' : `M62 ${tip + 36}V181`, 'none', a, 1.3, 'opacity=".65"');
    if (narrow) out += path('M60 198Q28 177 28 206Q31 227 60 214Q91 228 91 205Q89 177 60 198Z', 'none', gold, 3);
    else if (katana) out += `<ellipse cx="60" cy="205" rx="20" ry="6" fill="${gold}" stroke="${ink}" stroke-width="2"/>`;
    else out += path(`M${29 - r.crest * 3} 195L42 190L53 201H67L78 190L${91 + r.crest * 3} 195L80 207L64 209H56L40 207Z`, gold, ink, 2);
    if (r.crest === 2 && !narrow && !katana) out += path('M31 195L26 181L39 190M89 195L94 181L81 190', gold, ink, 2);
    out += path('M54 211H66L64 254H56Z', iron.cloth[r.cloth], ink, 2);
    for (let y = 216; y < 252; y += 7) out += path(`M55 ${y}L65 ${y - 3}`, 'none', gold, 1.5);
    out += path('M54 254L60 269L67 254L60 249Z', gold, ink, 2) + circle(60, 203, 3.5, a);
    for (let i = 0; i < Math.min(r.runes, narrow ? 1 : dagger ? 3 : 5); i++) {
      const y = (dagger ? 143 : 70) + i * 18;
      out += path(`M${katana ? 69 : 54} ${y}l-4 4l4 5`, 'none', gold, .9);
    }
    if (!katana && !narrow) out += path(`M${61 - w} ${tip + 40}H58V184H${61 - w}Z`, `url(#${id}hatch)`);
  } else if (r.type === 'AXE_2H') {
    out += path('M55 45H65L64 260L60 271L56 260Z', iron.cloth[r.cloth], ink, 2) + path('M59 61V257', 'none', gold, 2);
    const ex = 8 + r.blade * 3;
    out += path(`M56 53Q27 60 ${ex} 30Q${ex - 7} 74 ${ex + 3} 115Q31 89 55 95H65Q91 89 ${117 - ex} 115Q${127 - ex} 74 ${120 - ex} 30Q93 60 65 53Z`, steel, ink, 2);
    out += path(`M${ex} 33Q${ex - 5} 75 ${ex + 4} 110L${ex + 10} 98Q${ex + 4} 70 ${ex + 5} 44Z`, m[3]);
    out += path(`M${120 - ex} 33Q${125 - ex} 75 ${116 - ex} 110L${110 - ex} 98Q${116 - ex} 70 ${115 - ex} 44Z`, m[2]);
    out += path('M53 42L60 26L67 42L68 102L60 113L52 102Z', gold, ink, 2) + path('M60 48L64 72L60 91L56 72Z', a, ink, 1);
    out += path('M17 53L46 66V85L16 98Z M75 63L104 50L104 97L75 85Z', `url(#${id}hatch)`);
    for (let y = 172; y < 241; y += 8) out += path(`M55 ${y}L65 ${y - 4}`, 'none', gold, 1.5);
    out += path('M51 249H69V259H51Z', steel, ink, 2);
  } else if (r.type === 'SCYTHE') {
    out += path('M38 45H46L53 260L48 272L43 262Z', steel, ink, 2);
    const reach = 108 + r.blade * 3;
    out += path(`M30 59Q69 1 ${reach} 25Q112 44 111 79Q99 46 82 45Q63 41 44 74Z`, steel, ink, 2);
    out += path(`M32 59Q75 7 ${reach - 1} 27Q105 16 81 27Q54 37 43 62Z`, m[3]);
    out += path('M44 60Q76 24 102 35', 'none', gold, 1.5) + path('M33 51L43 35L54 51L46 74L36 72Z', gold, ink, 2) + circle(43, 55, 5, a);
    out += path('M43 104L56 120L48 157L39 147Z', iron.cloth[r.cloth], ink, 1.5);
    for (let y = 186; y < 246; y += 7) out += path(`M42 ${y}L51 ${y - 3}`, 'none', gold, 1.5);
    for (let i = 0; i < r.runes; i++) out += path(`M${62 + i * 8} ${41 - i * 2}l3 -7l4 3`, 'none', a, 1);
    out += path('M45 53Q76 14 102 30L84 38L63 46Z', `url(#${id}hatch)`);
  } else if (r.type === 'MACE_2H') {
    out += path('M55 74H65V258L60 271L55 258Z', iron.cloth[r.cloth], ink, 2);
    out += path(`M27 34L37 ${24 - r.crest * 3}L47 34H74L85 ${24 - r.crest * 3}L95 35L92 108L78 122H43L27 107Z`, steel, ink, 2.5);
    out += path('M27 40L40 45L42 107L31 103ZM81 44L93 39L89 104L77 109Z', m[3], ink, 1);
    out += path('M48 43H73V101H48Z', m[0], gold, 1.5) + path('M60 49L66 73L60 96L54 73Z', a);
    out += path('M44 109H78V120H44Z', gold, ink, 2);
    for (let y = 174; y < 247; y += 8) out += path(`M55 ${y}L65 ${y - 4}`, 'none', gold, 1.5);
    out += path('M50 250H70V260H50Z', steel, ink, 2);
  } else {
    out += path('M20 38L60 23L100 38L95 109L60 145L25 109Z', steel, ink, 3);
    out += path('M28 44L60 32L91 44L86 105L60 132L34 104Z', iron.cloth[r.cloth], gold, 2);
    out += path('M60 32V132M30 71H89', 'none', gold, 3);
    out += path('M60 51L71 72L60 98L49 72Z', a, ink, 1.4);
    out += path('M34 79L41 106L55 121M68 121L81 104L86 79', 'none', m[2], 1.3);
  }
  return out;
}

/** Species silhouettes come from the actual encounter; details use a separate visual stream. */
export function ironMonster(skeleton: string, r: CharacterVisualRecipe, id: string, aura: string, weapon: WeaponVisualRecipe): string {
  const m = iron.material, steel = `url(#${id}steel)`, ink = '#111b1d', gold = iron.trim;
  const p = (d: string, fill = steel, stroke = ink, width = 2) => path(d, fill, stroke, width);
  const eye = (x: number, y: number) => path(`M${x} ${y}l10 2l-4 4l-7 -1Z`, aura);
  let out = '';
  if (skeleton === 'SKEL_MIMIC') {
    out += p('M40 199L120 170L202 197L193 260L120 282L48 260Z', iron.cloth[2]);
    out += p('M40 199L120 218L202 197L195 232L120 253L45 233Z', ink, gold, 2);
    out += p('M38 151L122 129L204 150L202 188L119 211L40 187Z');
    out += p('M42 153L121 177L200 152', 'none', gold, 3);
    out += p('M58 198L65 221L74 203M87 208L96 233L104 213M132 215L140 238L151 209M169 205L177 226L185 200', m[3], 'none');
    out += path('M56 246L121 265L183 245M119 178V210M121 252V279', 'none', gold, 3);
    out += eye(88, 169) + eye(143, 168) + circle(122, 235, 18, `url(#${id}soul)`);
  } else if (skeleton === 'SKEL_SLIME') {
    out += p('M37 268Q18 246 40 220Q44 160 90 150Q107 95 144 145Q192 150 194 216Q223 242 204 266Q126 289 37 268Z', m[1]);
    out += p('M52 232Q52 173 97 172Q109 132 137 162Q169 167 179 214L156 200L146 243L104 254L77 223Z', m[2], 'none');
    out += circle(122, 208, 30, `url(#${id}soul)`) + p('M121 185L139 205L126 232L108 211Z', aura, gold, 1);
    out += path('M44 258Q120 275 194 256', 'none', gold, 1);
  } else if (['SKEL_WOLF', 'SKEL_RABBIT'].includes(skeleton)) {
    out += p('M72 209L54 274L76 276L95 225M142 217L166 273L189 274L170 211', m[0]);
    out += p('M44 211L25 188L18 151L53 181L72 170L135 175L168 146L199 159L214 198L184 220L151 216L121 231L80 226Z');
    out += p('M66 178L86 158L121 175L146 166L142 205L115 221L81 210Z', m[2]);
    out += p(skeleton === 'SKEL_RABBIT' ? 'M170 163L145 62L162 49L186 154M189 162L191 64L208 51L205 180' : 'M164 164L164 128L185 152L200 130L207 176', m[1]);
    out += eye(183, 182) + p('M187 211L203 208L194 219Z', m[3], 'none');
    out += path('M62 189L82 202M86 174L106 191M145 191L162 183', 'none', gold, 1);
  } else if (['SKEL_INSECT', 'SKEL_BEETLE', 'SKEL_GOLDEN_BUG'].includes(skeleton)) {
    for (let i = 0; i < 4; i++) {
      const y = 145 + i * 22;
      out += p(`M90 ${y}L${38 - i * 3} ${y - 17}L17 ${y + 26}L30 ${y + 13}L46 ${y - 3}L97 ${y + 13}M148 ${y}L${200 + i * 3} ${y - 17}L225 ${y + 26}L212 ${y + 13}L192 ${y - 3}L142 ${y + 13}`, m[1]);
    }
    out += p('M72 157L91 118L146 118L170 157L164 225L142 255L102 255L76 228Z');
    out += p('M119 123L119 249L93 230L84 166Z', m[2]);
    out += p('M120 127V243', 'none', gold, 2) + p('M91 125L98 96L120 88L143 101L148 127L121 148Z');
    out += eye(103, 116) + eye(128, 116) + path('M101 98L82 70M137 98L158 72', 'none', gold, 3);
  } else if (['SKEL_WYVERN', 'SKEL_DRAKE'].includes(skeleton)) {
    out += p('M111 168L71 92L18 65L29 160L65 152L83 202M130 170L168 89L221 62L211 160L175 151L155 200', iron.cloth[r.cloth]);
    out += path('M108 167L28 83L39 150M135 165L211 80L201 149M66 114L65 151M174 112L175 150', 'none', gold, 2);
    out += p('M99 145L143 142L163 208L147 249L169 276L143 280L121 245L99 279L73 276L96 249L80 208Z');
    out += p('M96 101L92 70L111 87L140 86L153 65L147 109L159 137L143 155L112 153L93 132Z');
    out += eye(107, 121) + eye(133, 119) + p('M109 156L121 174L139 154L142 218L122 243L104 218Z', m[2]);
    out += path('M110 188H138M108 202H139M109 218H137', 'none', gold, 1);
  } else if (skeleton === 'SKEL_PLANT') {
    for (let i = 0; i < 5; i++) {
      const x = 32 + i * 39;
      out += p(`M116 207Q${x} 196 ${x} 275L${x - 9} 284L${x + 11} 283Q${x + 18} 240 128 233Z`, m[1]);
    }
    out += p('M119 226Q71 213 49 160Q96 159 121 198Q144 151 195 151Q172 205 131 220Z', iron.cloth[1]);
    out += p('M86 93L97 51L119 82L150 49L154 98L193 99L171 132L181 163L146 170L121 189L94 166L58 161L73 129L53 99Z', iron.cloth[r.cloth]);
    out += p('M96 101L140 97L158 130L140 158L104 158L82 128Z', ink, gold, 2);
    out += p('M97 106L105 125L113 107M127 107L133 127L141 104M104 151L112 135L120 154M128 154L137 138L141 150', m[3], 'none');
    out += circle(121, 129, 7, aura);
  } else if (skeleton === 'SKEL_GOLEM') {
    out += p('M67 216L59 278L100 278L109 221M139 220L151 278L190 278L179 215', m[0]);
    out += p('M60 221L71 206L106 210L99 260L65 261M139 211L170 205L186 260L151 263', m[1]);
    out += p('M54 122L32 131L21 198L52 218L78 193L76 139M169 126L195 131L218 197L187 216L164 190L160 143', m[1]);
    out += p('M61 123L82 95L162 97L181 127L171 218L147 240L94 240L65 213Z');
    out += p('M86 112L117 126L157 111L155 181L124 209L87 179Z', m[2]);
    out += p('M88 60L110 41L150 55L161 92L141 118L101 111L84 87Z');
    out += eye(102, 82) + eye(134, 83) + circle(121, 162, 27, `url(#${id}soul)`) + p('M120 140L131 160L121 185L109 161Z', aura, gold, 1);
    out += path('M69 140L87 148L80 173M149 188L160 198L155 218M120 57V70L127 75', 'none', ink, 2);
  } else if (skeleton === 'SKEL_SKELETON') {
    out += p('M86 221L73 275L90 278L108 223M135 223L152 278L170 275L154 215', m[2]);
    out += p('M79 208L98 189H142L159 207L141 230H103Z', m[2]);
    out += path('M120 102V202M91 120L78 130L89 141H151L163 130L149 119M89 146L80 157L96 167H146L158 155L149 146M96 174L91 185L119 197L148 185L142 174', 'none', m[2], 7);
    out += path('M86 119L63 145L57 190M151 118L173 143L181 188', 'none', m[2], 10);
    out += p('M93 56L117 44L143 54L153 78L143 99L134 113L107 113L97 99L84 80Z', m[2]);
    out += p('M96 73L112 76L107 87L95 83M126 77L143 72L140 85L126 88Z', ink);
    out += path('M116 88L111 96H122M106 102L134 101M113 101V109M122 102V109', 'none', ink, 2);
    out += `<g transform="translate(180 188) rotate(12) scale(.47) translate(-60 -230)">${ironWeapon(weapon, id)}</g>`;
  } else {
    const armored = skeleton === 'SKEL_ARMOR', hooded = ['SKEL_WRAITH', 'SKEL_ASSASSIN'].includes(skeleton);
    out += ironCharacter({ ...r, helm: armored ? 1 : hooded ? 2 : r.helm, shoulder: armored ? 2 : r.shoulder }, id, weapon);
    if (skeleton === 'SKEL_DEMON') out += p('M96 62L72 26L81 64M134 61L162 26L149 69', m[2]);
    if (['SKEL_LIZARD', 'SKEL_KOBOLD'].includes(skeleton)) out += p('M97 73L86 65L89 83L104 87M132 73L149 65L146 84L131 88', m[1]);
    if (skeleton === 'SKEL_WRAITH') out += circle(120, 174, 27, `url(#${id}soul)`);
  }
  out += path('M59 287Q121 302 183 287', 'none', '#080d10', 4);
  return out;
}

export function ironCharacter(r: CharacterVisualRecipe, id: string, main: WeaponVisualRecipe, sub?: WeaponVisualRecipe): string {
    const c=iron,m=c.material,a=main.aura,ink='#111b1d',s=`url(#${id}steel)`,cl=`url(#${id}cloth)`,gold=c.trim;
    let out='<g data-layer="body">';
    const mantle=r.cape===0?'M83 97L145 94Q172 170 172 270L144 257L126 284L104 267L70 282L78 212L52 254Q67 153 83 97Z':r.cape===1?'M84 96L149 96Q188 174 180 272L155 260L142 283L119 258L94 279L53 269Q80 199 73 133Z':'M81 95L151 99L169 156L181 274L153 264L138 285L122 272L103 286L72 267L46 277L63 179Z';
    out+=path(mantle,cl,ink,2.5);
    out+=path('M84 113L62 254L79 243L93 132M146 112L163 258L145 245L130 131',m[0]);
    out+=path('M67 263L80 252M100 263L107 267M148 255L157 263','none',gold,1);
    out+=path('M95 188L115 193L107 240L94 274L76 271L82 230Z',ink,ink,3);
    out+=path('M122 190L142 185L150 231L164 272L144 277L129 239Z',ink,ink,3);
    out+=path('M89 210L108 212L103 235L91 245L81 237Z',s,ink,2);
    out+=path('M131 210L146 205L152 230L145 243L134 232Z',s,ink,2);
    out+=path('M84 245L98 248L96 270L104 280L74 283L73 272Z',s,ink,2);
    out+=path('M143 247L155 242L166 267L179 276L175 282L144 281L142 269Z',s,ink,2);
    out+=path('M77 275L98 274M149 274L171 275','none',gold,1.8);
    out+='</g><g data-layer="armor">';
    out+=path('M92 110L137 107L150 155L137 190L94 194L78 155Z',s,ink,3);
    out+=path('M94 112L114 128L137 111L132 151L112 163L90 151Z',m[2],ink,1.8);
    out+=path('M114 129L112 163L130 151L136 114Z',m[1]);
    out+=path('M89 155L111 169L137 154M89 166L110 178L138 166M93 177L110 187L136 178','none',gold,1.3);
    out+=path('M86 185L140 181L143 195L89 200Z',ink,gold,1.3);
    out+=path('M106 185L120 184L120 197L107 199Z',gold,ink,1);
    out+=path('M89 199L111 205L103 241L84 237ZM119 204L139 195L150 232L130 241Z',c.cloth[r.cloth],ink,2);
    out+=path('M92 203L90 231L99 234M128 207L140 230L133 235','none',gold,1.1);
    out+=path('M77 118L88 143L69 169L62 180L49 175L52 163L64 143L59 128Z',s,ink,2.5);
    out+=path('M144 114L159 119L163 146L179 167L170 182L156 160L146 145Z',s,ink,2.5);
    out+=path('M62 157L76 162L67 179L53 174Z',m[1],gold,1);
    out+=path('M160 153L174 164L169 180L157 169Z',m[1],gold,1);
    const sw=r.broad;
    const shoulders=[`M65 106L83 102L96 121L85 142L62 134L55 117Z M140 102L155 105L171 123L161 136L142 132L132 117Z`,`M60 112L75 99L91 103L95 127L79 144L54 135L54 124Z M139 101L158 102L177 128L167 141L143 130L130 117Z`,`M59 112L68 91L82 101L92 99L98 126L80 142L54 133Z M139 101L155 90L162 106L174 110L180 131L158 139L138 128Z`];
    out+=`<g transform="translate(${-sw/5} 0)">${path(shoulders[r.shoulder],s,ink,2.5)}</g>`;
    out+=path('M62 118L80 112L90 126M142 113L158 114L168 128','none',m[3],1.4);
    out+=circle(75,126,3,gold)+circle(157,124,3,gold);
    out+=path('M90 96L138 94L150 105L139 116L113 107L86 118L77 108Z',c.cloth[r.cloth],ink,2);
    out+=path('M88 106L113 99L138 104','none',gold,1.4);
    out+=circle(117,108,5,gold)+circle(117,108,2.5,a);
    const head=()=>{
      let h=path('M95 55L129 48L141 66L134 89L119 99L100 88L92 70Z',c.skin[r.skin],ink,2);
      if(r.helm===0){
        h+=path('M93 70L90 55L100 42L122 39L139 51L143 72L132 66L124 53L112 64L104 57L101 73Z',ink,ink,2);
        h+=path('M97 53L109 46L122 45L135 54','none',m[1],2);
        h+=path('M97 74L105 70M120 69L130 72','none',ink,2.2);
        h+=path('M101 73H106M123 72H128','none','#e6ddbc',1.2);
        h+=path('M113 73L110 81L116 82M109 88H120','none','#70574d',1.3);
      }else if(r.helm===1){
        h+=path('M88 62L95 44L118 36L138 50L145 73L133 91L120 100L101 91L91 78Z',s,ink,2.5);
        h+=path('M119 41L119 68L102 82L93 64Z',m[3]);
        h+=path('M94 66L119 61L139 64L133 76L120 84L101 78Z',ink,gold,1.2);
        h+=path('M101 70L113 68M126 68L134 69','none',a,2);
        h+=path('M120 78V94M114 85L111 92M126 85L129 91','none',ink,1.5);
        if(r.crest===0)h+=path('M117 39L109 20L119 26L126 17L130 44Z',c.cloth[r.cloth],ink,2);
        if(r.crest===1)h+=path('M98 47L86 29L90 52M134 50L148 30L145 63',s,ink,2);
        if(r.crest===2)h+=path('M114 39L119 21L125 39',gold,ink,2);
      }else{
        h+=path('M90 77L87 59L104 35L125 35L145 57L146 78L133 93L137 63L123 50L105 55L97 82Z',c.cloth[r.cloth],ink,2.5);
        h+=path('M96 61L106 49L122 44L136 60','none',gold,1.3);
        h+=path('M99 72L108 69M121 69L130 71','none',ink,2);
        h+=path('M103 72L107 72M122 72L126 73','none',a,1.6);
        h+=path('M98 81L132 82L123 98L107 94Z',m[0]);
      }
      return `<g transform="translate(118 70) scale(.9) translate(-118 -70)">${h}</g>`;
    };
    out+=head();
    {
      out+=path('M65 112L84 107L90 126L77 137L59 129ZM94 133L107 141L104 153L92 148ZM132 135L141 140L136 151L127 156ZM87 214L101 216L99 233L85 237Z',`url(#${id}hatch)`);
      out+=path('M81 146L89 152M98 120L108 125M133 171L128 175M141 218L146 225','none',m[3],1);
    }
    out+='</g><g data-layer="main-weapon">';
    const grip=main.type==='SCYTHE'?[47,230]:[60,230];
    out+=`<g transform="translate(173 181) rotate(12) scale(.52) translate(${-grip[0]} ${-grip[1]})">${ironWeapon(main,id)}</g>`;
    out+=path('M169 171L178 174L179 183L172 188L165 182Z',s,ink,2);
    out+='</g><g data-layer="sub-hand">';
    if(sub){
      const sid=id+'sub';
      out+=ironDefs(sid,sub.aura,sub.cloth);
      if(sub.type==='SHIELD')out+=`<g transform="translate(19 137) scale(.65)">${ironWeapon(sub,sid)}</g>`;
      else {
        const sx=sub.type==='SCYTHE'?47:60;
        out+=`<g transform="translate(57 179) rotate(-12) scale(-.44 .44) translate(${-sx} -230)">${ironWeapon(sub,sid)}</g>`;
        out+=path('M52 171L61 172L64 181L57 188L50 183Z',s,ink,2);
      }
    }
    return out+'</g>';
  }
