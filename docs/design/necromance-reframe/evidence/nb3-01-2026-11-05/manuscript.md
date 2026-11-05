# NB3-01 序盤の本文一覧

著作JSONから抽出したレビュー用の写し。正本: docs/specs/necromance_opening_story_design.json。SHA-256: 90325acae100f54ca70c3da3398ec88c6e1f8f1670469d8b4244af0a0b998630。正式な検閲/ベイク・ゲーム実行の出力ではない。

## NBO_TEXT_BEGIN: 下り道の入口

事件: NBO_BEGIN / BEFORE / SCENE / 条件: ALWAYS

次の目的: 魔界の下り道を調べる

- NARRATOR: 魔王は、親友だった勇者を殺した。そして、その魂を{player_name}の魂へ縛り付けた。仇である魔王への道を求め、今は魔界縁辺の拠点にいる。ここから先は、陥没した王都へ下る道だ。
- PROTAGONIST: 魔王を追う。奪われた命の報いは、あいつに受けさせる。
- COMPANION_SOUL: 声は届いているね。歩く身体は一つでも、ここにいる。
- NARRATOR: {player_name}は闇の力を持つ魔族のネクロマンサーであり、勇者でもある。武器を振るうのも術を結ぶのも、同じ一つの身体だ。親友の声は、その内側から届く。

## NBO_TEXT_BEGIN_AFTER: 王都へ

事件: NBO_BEGIN / AFTER / SCENE / 条件: ALWAYS

次の目的: 王都へ下り、通れる街道を調べる

- PROTAGONIST: まずは王都へ。通れる道を確かめる。
- COMPANION_SOUL: 戻る道も見ておこう。進めなくなってからでは遅い。

## NBO_TEXT_EDGE: 陥没した王都

事件: NBO_EDGE / AFTER / SCENE / 条件: ALWAYS

次の目的: 街道の入口を確保する

- NARRATOR: 崩れた街並みの向こうで、街道がさらに下へ続いている。入口を塞いでいた獣が、こちらを向いた。
- COMPANION_SOUL: 来るぞ。
- NARRATOR: {player_name}は自分の武器を構えた。闇を宿すその身体で、勇者の力を振るう。

## NBO_TEXT_FIRST: 残された身体

事件: NBO_FIRST / AFTER / SCENE / 条件: ALWAYS

次の目的: 身体に残るものを確かめる

- NARRATOR: 獣は動かなくなった。身体には、かつての動きをなぞるような残滓が留まっている。
- PROTAGONIST: この身体なら、残滓を核に死霊を結べる。死んだ獣そのものを、生き返らせるわけじゃない。
- COMPANION_SOUL: こうして内側にいるのとは、違うんだな。
- PROTAGONIST: ああ。親友のままだ。

## NBO_TEXT_ACQUIRED: ひとつの核

事件: NBO_DECIDE / AFTER / SCENE / 条件: FIRST_CHOICE_ACQUIRE

次の目的: 近くの準備点で編成を確かめる

- NARRATOR: ひとつの核が結ばれた。生まれた死霊は、これから同じ個体として戦いを重ねていく。
- PROTAGONIST: 連れていくなら、先に形を整える。

## NBO_TEXT_MATERIAL: 残滓を収める

事件: NBO_DECIDE / AFTER / SCENE / 条件: FIRST_CHOICE_MATERIAL

次の目的: 近くの準備点へ進む

- NARRATOR: {player_name}は身体から一般の残滓を収めた。死霊の核は作らなかった。

## NBO_TEXT_PASS: 身体を残す

事件: NBO_DECIDE / AFTER / SCENE / 条件: FIRST_CHOICE_PASS

次の目的: 近くの準備点へ進む

- NARRATOR: {player_name}は身体をその場に残した。先で出会う魔物からも、死霊を得る機会はある。

## NBO_TEXT_PREPARE: 引き返せる場所

事件: NBO_PREPARE / AFTER / SCENE / 条件: ALWAYS

次の目的: 編成を確かめて街道へ進む

- NARRATOR: 入口近くの退避場所から、拠点への帰路を確かめた。ここなら準備を整えられる。
- COMPANION_SOUL: 進むか、いったん戻るか。ここなら選べる。

## NBO_TEXT_PREPARE_OWNED: 連れていく死霊

事件: NBO_PREPARE / AFTER / SCENE / 条件: OWNED_POSITIVE

次の目的: 出撃する個体と方針を選ぶ

- NARRATOR: 所持する核から、連れていく死霊を選べる。編成できるのは三体まで。今いる個体を連れるか、一人で進むかを決める。

## NBO_TEXT_PREPARE_SOLO: 一人で進む

事件: NBO_PREPARE / AFTER / SCENE / 条件: OWNED_ZERO

次の目的: 武器と状態を確かめる

- NARRATOR: 今は連れていける死霊がいない。{player_name}自身の武器と力で進める。道中では、魔物から新たな核を結べるか確かめることもできる。

## NBO_TEXT_SURVEY: 崩落した街道

事件: NBO_SURVEY / AFTER / SCENE / 条件: ALWAYS

次の目的: 街道の奥で下り道を確かめる

- NARRATOR: 崩落した街道の奥に、大きな影がうずくまっている。足元の横道には硬い殻を引きずる跡、崩れた回廊には浮遊する灯が見えた。
- PROTAGONIST: 奥を通る前に、脇を調べてもいい。戻るなら今だ。

## NBO_TEXT_SHELL: 殻を持つ魔物

事件: NBO_SHELL / AFTER / SCENE / 条件: ALWAYS

次の目的: 獲得するか決め、準備点で比較する

- NARRATOR: 硬い殻を持つ魔物が倒れた。その身体には、身をかばう動きの残滓がある。
- PROTAGONIST: 核を結べば、護りを担う個体になる。連れていくかは、戻ってから決める。

## NBO_TEXT_WISP: 回廊の灯

事件: NBO_WISP / AFTER / SCENE / 条件: ALWAYS

次の目的: 獲得するか決め、準備点で比較する

- NARRATOR: 灯をまとった魔物は、攻撃を放つ前にこちらの動きを乱してきた。倒れたあとにも、その動きに似た残滓が留まっている。
- COMPANION_SOUL: あの動きで、敵の大きな一撃を止められるだろうか。
- PROTAGONIST: 相手次第だ。試すなら、まず核を結ぶ。

## NBO_TEXT_GUARDIAN_BEFORE: 街道の番獣

事件: NBO_GUARDIAN / BEFORE / SCENE / 条件: ALWAYS

次の目的: 番獣の構えを見て対処する

- NARRATOR: 街道を塞ぐ番獣が身を起こした。肩を沈め、重い一撃の構えを取る。
- COMPANION_SOUL: 構えている。踏み込むなら、次の動きを見てからだ。

## NBO_TEXT_GUARDIAN_AFTER: 静まった街道

事件: NBO_GUARDIAN / AFTER / SCENE / 条件: ALWAYS

次の目的: 亡骸と通路を調べる

- NARRATOR: 番獣は倒れた。通路を調べようとした{player_name}が、その亡骸の前で足を止める。

## NBO_TEXT_REMNANT: 同じ動きの残るもの

事件: NBO_REMNANT / AFTER / SCENE / 条件: ALWAYS

次の目的: 見た異常を記録する

- NARRATOR: 亡骸に残る影が、途切れたはずの動きをもう一度なぞった。身体の動きとは、わずかにずれている。
- PROTAGONIST: さっきの残滓とは違う。同じ形を写して、繰り返している。
- COMPANION_SOUL: 誰かが、そこにいるのか。
- PROTAGONIST: 分からない。今は結ばない。見たことだけ覚えておく。

## NBO_NOTICE_REMNANT: 亡骸の観測

事件: NBO_REMNANT / AFTER / NOTICE / 条件: ALWAYS

次の目的: 街道の先を調べる

- NARRATOR: 亡骸で通常と異なる残り方を観測した。由来はまだ分からない。

## NBO_TEXT_BANDIT: 頭上の飛空艇

事件: NBO_BANDIT / AFTER / SCENE / 条件: ALWAYS

次の目的: 手元の成果と帰路を確かめる

- NARRATOR: 大空洞の上方から、飛空艇の影が街道を横切った。盗賊団の首領が、倒れた番獣のそばにある戦利品へ目を向ける。
- BANDIT_LEADER: その獲物、もう自分のものにしたつもりか。
- PROTAGONIST: 欲しいなら、自分で探せ。
- NARRATOR: 首領は返事を残さず、艇へ身を戻した。艇影は王都の天井沿いを進み、同じ大空洞の柱の陰へ消えた。

## NBO_TEXT_PASSAGE: 街道の先

事件: NBO_PASSAGE / AFTER / SCENE / 条件: ALWAYS

次の目的: いったん拠点へ戻り、次の探索を整える

- NARRATOR: 瓦礫の間から、さらに下へ続く道が見つかった。先はまだ歩いていない。ここまでの道と退避場所を確かめ、帰路へ向き直る。
- PROTAGONIST: 先には進める。だが、今は戻る。見たものを整理する。

## NBO_TEXT_RETURN: 帰路の向こう

事件: NBO_RETURN / AFTER / SCENE / 条件: ALWAYS

次の目的: 状態を整え、街道の先へ再出撃する

- NARRATOR: 魔界縁辺の拠点へ戻った。王都へ続く帰路も、亡骸で見た異常も、消えてはいない。
- COMPANION_SOUL: あの影のこと、まだ分からないままだ。
- PROTAGONIST: だから調べる。魔王への道も、その先にある。

## NBO_TEXT_RETURN_OWNED: 残った核

事件: NBO_RETURN / AFTER / SCENE / 条件: OWNED_POSITIVE

次の目的: 個体の状態と編成を比較する

- NARRATOR: 持ち帰った核は、それぞれ獲得した同じ個体のものだ。離散した死霊がいれば、ここで同じ核から再構成できる。次に連れる個体と方針を選び直す。

## NBO_TEXT_RETURN_SOLO: 次の備え

事件: NBO_RETURN / AFTER / SCENE / 条件: OWNED_ZERO

次の目的: 状態を整え、獲得の機会を選ぶ

- NARRATOR: 今は連れていける死霊がいない。状態を整えて、また出発できる。道中で新たな核を結ぶかどうかも、選び直せる。
