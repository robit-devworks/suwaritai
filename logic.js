/* スワリタイ！ 〜降りる人を見極めろ〜  ゲームロジック（描画なし・Node でテスト可能） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SW = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- 定数
  const C = {
    T_TRAVEL: 24, T_STOP: 8.5,
    DOOR_OPEN: 0.8, ALIGHT: 1.0, BOARD: 2.6, CLOSE_WARN: 6.8,
    STAND_DRAIN: 1.0, CROWD_DRAIN: 0.6, WALK_DRAIN: 0.3, BRACE_DRAIN: 0.7, SIT_REGEN: 2.0, // SIT_REGEN：2026-11-16 に 1.3 → 2.0（座れたら、はっきり元気になる）
    MAX_STAMINA: 100, MAX_KARMA: 100, MAX_MIND: 100, MIND_REGEN: 0.5,
    EYE_STAND: 1.6, EYE_SIT: 1.15,
    PLAYER_SPEED: 1.9, PLAYER_R: 0.26, NPC_R: 0.24,
    COMBO_WINDOW: 45,
    MAX_PEOPLE: 42,
  };
  const DOORS = [-6, 0, 6];
  const X_MIN = -6.75, X_MAX = 8.15;

  // 座席
  function buildSeats() {
    const seats = [];
    const benches = [{ cx: -3, n: 6, pri: false }, { cx: 3, n: 6, pri: false }, { cx: 7.45, n: 3, pri: true }];
    for (const side of [-1, 1]) {
      for (const b of benches) {
        for (let i = 0; i < b.n; i++) {
          const x = b.cx + (i - (b.n - 1) / 2) * 0.5;
          seats.push({ id: seats.length, x, side, z: side * 1.18, fz: side * 0.55, pri: b.pri, occ: -1, res: -1, freedAt: -99, freedBy: -1 });
        }
      }
    }
    return seats;
  }
  // 立ち位置
  function buildSlots(seats) {
    const slots = [];
    for (const s of seats) slots.push({ x: s.x, z: s.fz, kind: 'front', seat: s.id, occ: -1 });
    for (let x = -5.6; x <= 7.8; x += 0.8) if (DOORS.every(d => Math.abs(x - d) > 0.3)) slots.push({ x, z: 0, kind: 'mid', occ: -1 });
    for (const d of DOORS) for (const side of [-1, 1]) for (const dx of [-0.32, 0.32]) slots.push({ x: d + dx, z: side * 1.02, kind: 'door', door: d, side, occ: -1 });
    return slots;
  }

  // ---------------------------------------------------------------- 駅
  const LINE = [
    { name: '寝坊ヶ丘', kana: 'ねぼうがおか', board: [0, 0] },
    { name: '二度寝台', kana: 'にどねだい', board: [4, 6] },
    { name: '学園前', kana: 'がくえんまえ', board: [5, 7] },
    { name: '満員坂', kana: 'まんいんざか', board: [12, 15] },
    { name: 'オフィス街', kana: 'おふぃすがい', board: [5, 7] },
    { name: '病院前', kana: 'びょういんまえ', board: [5, 7] },
    { name: '乗換天国', kana: 'のりかえてんごく', board: [11, 14] },
    { name: '商店街前', kana: 'しょうてんがいまえ', board: [5, 7] },
    { name: '腰痛温泉', kana: 'ようつうおんせん', board: [4, 6] },
    { name: '推し活スタジアム', kana: 'おしかつすたじあむ', board: [4, 6] },
    { name: '迷子ヶ谷', kana: 'まいごがや', board: [2, 4] },
    { name: 'やっと座れ橋', kana: 'やっとすわればし', board: [0, 0] },
  ];
  const ENDLESS_NAMES = ['もう一駅', '帰りたい', '残業坂', '終電前', '星見台', 'ひざ笑う', '吊り革町', '満腹', '無限ヶ原', '明日こそ', '夢の島', 'まだ着かない', '揺れる谷', '腰が限界', '奇跡ヶ丘', '座席の森'];
  const FAV = { // 降りやすい駅
    salaryman: [4, 6], ol: [4, 6], student: [2], elderly: [5, 7, 8], obachan: [7, 5], tourist: [8, 9],
    otaku: [9], drunk: [11], pregnant: [5], injured: [5], mother: [7], gamer: [], yankee: [], ceo: [4], alien: [9], sick: [5],
  };

  // ---------------------------------------------------------------- 乗客タイプ
  const TYPES = {
    salaryman: { name: 'サラリーマン', female: 0, sleepy: 0.5, watch: 1, idle: ['phone', 'phone', 'none'], want: 0.85, react: 1.0, speed: 1.3 },
    ol: { name: 'OL', female: 1, sleepy: 0.25, watch: 1, idle: ['phone', 'makeup', 'none'], want: 0.85, react: 0.9, speed: 1.3 },
    student: { name: '学生', female: 0.5, sleepy: 0.3, watch: 0, idle: ['phone', 'book', 'phone'], want: 0.6, react: 0.8, speed: 1.5 },
    elderly: { name: 'お年寄り', female: 0.5, sleepy: 0.35, watch: 1, idle: ['none', 'none', 'book'], want: 1, react: 1.6, speed: 0.8, priority: 30 },
    pregnant: { name: '妊婦さん', female: 1, sleepy: 0.1, watch: 0, idle: ['none', 'phone'], want: 1, react: 1.4, speed: 0.9, priority: 45 },
    injured: { name: 'ケガ人', female: 0.3, sleepy: 0.1, watch: 0, idle: ['none', 'phone'], want: 1, react: 1.5, speed: 0.7, priority: 35 },
    mother: { name: '子連れママ', female: 1, sleepy: 0.05, watch: 0, idle: ['none'], want: 1, react: 1.2, speed: 1.0, priority: 40 },
    obachan: { name: '席ハンターおばちゃん', female: 1, sleepy: 0.15, watch: 0, idle: ['none', 'phone'], want: 1, react: 0.25, speed: 2.0 },
    tourist: { name: '観光客', female: 0.5, sleepy: 0, watch: 0, idle: ['map', 'map', 'phone'], want: 0.8, react: 1.2, speed: 1.1, alwaysLook: 1 },
    gamer: { name: 'スマホゲーマー', female: 0.3, sleepy: 0, watch: 0, idle: ['game'], want: 0.8, react: 1.5, speed: 1.2, noLook: 1 },
    yankee: { name: 'ヤンキー', female: 0.15, sleepy: 0, watch: 0, idle: ['phone', 'none'], want: 1, react: 0.6, speed: 1.4, tough: 1 },
    drunk: { name: '酔っぱらい', female: 0.1, sleepy: 1, watch: 0, idle: ['none'], want: 1, react: 2.0, speed: 0.8 },
    otaku: { name: '推し活オタク', female: 0.4, sleepy: 0.05, watch: 0, idle: ['phone', 'phone'], want: 0.7, react: 0.9, speed: 1.4 },
    ceo: { name: '謎の紳士', female: 0, sleepy: 0, watch: 1, idle: ['none'], want: 1, react: 1.6, speed: 0.8, priority: 200, rare: 1 },
    thief: { name: '若者', female: 0, sleepy: 0, watch: 0, idle: ['phone'], want: 0, react: 1, speed: 1.5, noLook: 1 },
    alien: { name: '???', female: 0, sleepy: 0, watch: 0, idle: ['none'], want: 1, react: 1.0, speed: 1.0, priority: 150, rare: 1 },
    sick: { name: '具合が悪そうな人', female: 0.5, sleepy: 0.05, watch: 0, idle: ['none'], want: 1, react: 1.4, speed: 0.9, priority: 35 },
    dasher: { name: 'せっかちな人', female: 0.3, sleepy: 0, watch: 0, idle: ['phone'], want: 1, react: 0.05, speed: 2.8 },
    emperor: { name: '車内の帝王', female: 0, sleepy: 0, watch: 0, idle: ['none'], want: 1, react: 0.1, speed: 0.9, tough: 1 },
    stroller: { name: 'ベビーカーの親', female: 0.65, sleepy: 0, watch: 0, idle: ['none'], want: 0, react: 1.2, speed: 0.8 }, // 👶 赤ちゃんに手を振ると笑う（BABY の項）
    henchman: { name: '帝王の子分', female: 0, sleepy: 0, watch: 0, idle: ['none'], want: 0, react: 1, speed: 1.4, tough: 1 },
  };
  const BASE_WEIGHTS = { salaryman: 22, ol: 14, student: 12, elderly: 9, pregnant: 2.5, injured: 2, mother: 2.5, obachan: 6, tourist: 4, gamer: 7, yankee: 3, drunk: 2, otaku: 4, sick: 1.2 };
  const STATION_BOOST = { 2: { student: 18 }, 3: { salaryman: 20, ol: 10 }, 5: { elderly: 10, injured: 3 }, 6: { tourist: 5, ol: 6 }, 7: { obachan: 8, elderly: 6, mother: 3 }, 8: { elderly: 8, tourist: 4 }, 9: { otaku: 14 } };

  const COLORS = [
    ['紺', '#1f2a44'], ['黒', '#1b1b1d'], ['灰色', '#6c7078'], ['赤', '#b0303a'], ['青', '#2f5fae'], ['緑', '#3e7a48'],
    ['黄色', '#d8b23a'], ['ピンク', '#d983a6'], ['白', '#e6e6e2'], ['茶色', '#7a5534'], ['紫', '#6d4a91'], ['オレンジ', '#d77a2c'], ['水色', '#7fbfe0'],
  ];
  const SKINS = ['#f1c9a5', '#e8b88f', '#d9a27a', '#f5d6bc', '#c98e64', '#e3b394'];
  const HAIRS = ['#1d1612', '#2b2018', '#3a2a1e', '#5a3d25', '#8a6a48', '#b8b2aa', '#dcdad6', '#c9a35a'];

  const ITEMS = [
    { key: 'wallet', name: '財布', pts: 25, w: 5 },
    { key: 'phone', name: 'スマホ', pts: 25, w: 5 },
    { key: 'pass', name: '定期券', pts: 20, w: 4 },
    { key: 'hanky', name: 'ハンカチ', pts: 12, w: 5 },
    { key: 'teeth', name: '入れ歯', pts: 40, w: 1.2 },
    { key: 'scroll', name: '謎の巻物', pts: 66, w: 0.4 },
    { key: 'umbrella', name: '傘', pts: 20, w: 5, weapon: 3 }, // 🆚 対戦版（2026-12-15・本人）：届ければ良いこと。持ったまま振ると攻撃力 3 倍の武器（ライバルにも効く）
  ];

  // 🥕 商店街前の野菜（2026-12-20・アンケート）。落とし物と同じ g.items に入れて、拾うとすぐ集まる（持ち歩かない）
  const VEG = [['daikon', '大根'], ['carrot', 'にんじん'], ['cabbage', 'キャベツ'], ['tomato', 'トマト'], ['negi', 'ねぎ'], ['potato', 'じゃがいも'], ['eggplant', 'なす'], ['pumpkin', 'かぼちゃ']];
  const VEG_KEY = {}; for (const v of VEG) VEG_KEY[v[0]] = 1;
  const isVeg = (it) => !!(it && (it.veg || VEG_KEY[it.key]));
  const HAND_D = 6; // 🦾 マジックハンドの届く所

  // 今日のダイヤの特別ルール（毎日 1 つ。全員同じ）。ためしたいルールはここに足す（効き目は hasRule で見る）
  const DAILY_RULES = [
    { key: 'mekiki', icon: '🙈', name: '目利きの日', desc: '乗客をねらっても様子のカードが出ない。見た目と動きだけで見極めろ' },
    { key: 'nodrink', icon: '🚫', name: '回復禁止の日', desc: 'エナドリが売り切れ。体力は座って回復するしかない' },
    { key: 'yure', icon: '🌀', name: '大揺れの日', desc: '揺れがいつもの 2 倍。踏ん張りが大事' },
    { key: 'items', icon: '👜', name: '落とし物ラッシュ', desc: '落とし物がいつもの 3 倍。持ち主を探しまくれ' },
    { key: 'half', icon: '💰', name: 'スキル半額の日', desc: 'スキルの値段が半分。使い放題！' },
  ];
  const hasRule = (g, k) => !!(g.rules && g.rules.includes(k));
  // 日付（YYYY-MM-DD）から今日のルールを決める（日ごとに順番に回る。となりの日は同じにならない）
  function dailyRule(dayKey) {
    if (String(dayKey) < '2026-11-12') return null; // 始めた日（11/11）のダイヤは、途中でルールが変わらないようにそのまま
    const [y, m, d] = String(dayKey).split('-').map(Number);
    const n = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    return DAILY_RULES[((n % DAILY_RULES.length) + DAILY_RULES.length) % DAILY_RULES.length];
  }
  // ================================================================ LOOP：環状線（2026-11-15・本人。乱入型にする前の、一人用の試作）
  // 12 駅の環状線を、自分が乗った駅から 12 駅でちょうど 1 周する（どこから乗っても全部の駅を 1 回ずつ通る＝公平）。
  // 駅の並び・ボス駅（4 駅ごとに初級・中級・最終を 1 つずつ。並び順は日によって変わる）はその日の日付で決まる（全員同じ）。乗る駅は毎回ランダム（ボス駅からは乗らない）
  const LOOP_N = 12, LOOP_BOSS_AT = [3, 7, 11];
  const VS_LEN = 6; // 🆚 対戦版：6 駅で終わる（2026-12-15・本人：短く）。ボス駅は 5 駅目の 1 回だけ（最終のボス駅） // ボス駅になる環状線の中の位置
  function loopPlan(dayKey) {
    const [y, m, d] = String(dayKey).split('-').map(Number);
    const r = rng(((Math.floor(Date.UTC(y, m - 1, d) / 86400000) * 2654435761) ^ 0x10095eed) >>> 0);
    const ring = [...Array(LOOP_N).keys()];
    for (let i = ring.length - 1; i > 0; i--) { const j = r.int(0, i); [ring[i], ring[j]] = [ring[j], ring[i]]; }
    const tiers = [1, 2, 3]; for (let i = 2; i > 0; i--) { const j = r.int(0, i); [tiers[i], tiers[j]] = [tiers[j], tiers[i]]; }
    const boss = {}; LOOP_BOSS_AT.forEach((at, k) => { boss[at] = r.pick(Object.keys(BOSS).filter((b) => BOSS[b].tier === tiers[k] && !BOSS[b].off)); });
    return { day: dayKey, ring, boss }; // ring[位置] = LINE の何番目の駅か
  }
  const loopAt = (g, i) => (g.loop.start + i) % LOOP_N; // 自分の i 駅目が、環状線のどの位置か
  const LOOP_BOARD = [4, 6]; // 始発・終点だった駅も、環状線ではふつうに人が乗る
  function loopBoard(g, i) { if (i === 0 || i >= LOOP_N) return [0, 0]; const b = LINE[g.loop.ring[loopAt(g, i)]].board; return b[1] === 0 ? LOOP_BOARD : b; }

  const SKILLS = [
    { key: 'glasses', name: '見極めメガネ', icon: '👓', cost: 25, dur: 30, desc: '乗客があと何駅で降りるか見える（30秒）' },
    { key: 'drink', name: 'エナドリ', icon: '🥤', cost: 20, desc: '体力+35。飲むたびに値段が倍・飲んだら 30 秒休み' },
    { key: 'brainwash', name: '洗脳ビーム', icon: '🌀', cost: 50, karma: 10, desc: '座っている人を狙って発射。急用を思い出して席を立つ（カルマ+10）' },
    { key: 'force', name: '強制どかし', icon: '💪', cost: 10, karma: 22, desc: '目の前の座っている人をどかして座る（カルマ+22）。強い人には反撃される' },
    { key: 'legs', name: '鉄の脚', icon: '🦵', cost: 35, dur: 40, desc: '立っていても体力が減らない＆揺れに強い（40秒）' },
    { key: 'protein', name: '鉄拳プロテイン', icon: '🥊', cost: 20, dur: 60, desc: 'パンチの威力2倍、ガードで無傷（60秒）' },
    { key: 'confess', name: '懺悔', icon: '🙏', cost: 45, desc: 'カルマ-25（30秒に1回）' },
    { key: 'shout', name: 'ひとこと注意', icon: '🗣', cost: 10, desc: '離れたところから、注意できる悪者を 1 人注意する（狙った人、いなければいちばん近い人）。こわい人は逆ギレして向かってくる' },
    { key: 'transfer', name: '乗換案内', icon: '📱', cost: 12, desc: '車両ぜんぶから、次の駅で空く席を 1 つ光らせて矢印で案内（その席が空くまで）。いなければ使えない' },
    { key: 'disguise', name: '変装', icon: '👴', cost: 30, dur: 20, desc: 'お年寄りに変装（20秒）。優しそうな人（サラリーマン・OL・学生など）の前に立つと席を譲ってくれる…かも（バレるとカルマ+15）。怖い人・寝ている人は譲ってくれない。オンラインではほかのプレイヤーにもお年寄りに見える' },
    // 🆚 たいせんだけのスキル（2026-12-16・vs: 1。ふだんのセットには出さず、たいせんのときだけ 8・9 番目のボタンに出る）
    { key: 'cam', name: 'スマホで撮る', icon: '📸', cost: 20, dur: 12, vs: 1, desc: '（たいせんだけ）12 秒、まわり 10m の悪いことを撮る。向いていなくても・変装していても・気配を消していても写る。撮った相手の頭に 👀 が出て、正体も分かる。撮った悪いことで通報が当たると +30' },
    { key: 'shadow', name: '気配を消す', icon: '🕶', cost: 45, dur: 8, vs: 1, desc: '（たいせんだけ）8 秒、ライバルにも乗客にも見られない。📸 スマホと 📹 防犯カメラには写る。かばんの財布は消えない' },
    // 🦾 マジックハンド（2026-12-20・アンケート「近くの落とし物を手元に持って来れるスキル」）。番号がずれないように、いちばん後ろに足す
    { key: 'hand', name: 'マジックハンド', icon: '🦾', cost: 10, desc: '6m 先までの落とし物を 1 つ、手もとまでつかんでくる（向いている方を先に）。座ったままでも使える。商店街前の野菜も拾える' },
  ];

  // ステータス（やりこむとレベルが上がって割り振れる）。どれも 0〜10、1 ポイントの効き目は小さめ
  const STATS = [
    { key: 'hp', name: '体力', icon: '💪', desc: '立っていても疲れにくい・座ると早く回復' },
    { key: 'spd', name: '足の速さ', icon: '🦵', desc: '歩くのが速い・混んでいても進みやすい' },
    { key: 'atk', name: '攻撃力', icon: '👊', desc: 'パンチがクリティカル（2倍）になりやすい' },
    { key: 'def', name: '防御力', icon: '🛡', desc: '殴られても痛くない・揺れで踏ん張りやすい' },
    { key: 'guts', name: '度胸', icon: '😤', desc: 'こわい人に注意しても言うことを聞いてくれやすい' },
    { key: 'eye', name: '観察力', icon: '👀', desc: '降りる合図がカードに出る（2 で荷物・4 で掲示板・6 で時計）・メガネが長持ち・あやしい人に気づきやすい' },
  ];
  const EYE_PACK = 2, EYE_LOOK = 4, EYE_WATCH = 6; // 観察力いくつで、カードに 🎒 荷物・🪧 掲示板・⌚ 時計 が出るか（2026-11-21）
  const STAT_MAX = 10, STAT_CAP_TOTAL = 60, STAT_CAP_FAIR = 20; // 合計の上限。ランキングのあるモード・オンラインは 20。ほか（ストーリー・イベント・終点なしなど）は全部 10 まで（2026-12-01・本人／アンケート：前は 30）
  function normStats(st) { const o = {}; for (const d of STATS) o[d.key] = clamp(Math.floor(+(st && st[d.key]) || 0), 0, STAT_MAX); return o; }
  function statSum(st) { let n = 0; for (const d of STATS) n += (st && st[d.key]) || 0; return n; }
  // 合計が上限をこえていたら、大きいものから 1 ずつ減らす
  function capStats(st, cap) {
    const o = normStats(st);
    while (statSum(o) > cap) { let k = STATS[0].key; for (const d of STATS) if (o[d.key] > o[k]) k = d.key; o[k]--; }
    return o;
  }
  // レベル：経験値の表（lv → lv+1 に必要な経験値）
  function xpNeed(lv) { return lv <= 30 ? 60 + 20 * lv : 400; } // Lv31 からは 1 レベル 400 で平ら（2026-12-01・本人：上限を 60 にしたら長すぎた。Lv30 までは前と同じ）
  function levelOf(xp) { let lv = 1, x = xp || 0; while (x >= xpNeed(lv) && lv < 99) { x -= xpNeed(lv); lv++; } return { lv, into: x, need: xpNeed(lv) }; }
  function statPoints(lv) { return Math.min(STAT_CAP_TOTAL, Math.max(0, lv - 1)); }
  function xpGain(g) { const sc = finalScore(g), res = g.multi ? (g.pi >= 0 ? g.players[g.pi].result : null) : g.result; return Math.round(sc.total / 10) + g.stats.stations * 3 + (res && res.cause === 'clear' ? 30 : 0); }
  const ST = (g, k) => (g.player.st && g.player.st[k]) || 0;

  const TITLES = [
    [0, '吊り革の妖精'], [150, 'ただの通勤者'], [350, '車内の常連'], [600, '気づかいの人'], [900, '車内の守護者'],
    [1300, '吊り革マスター'], [1800, '通勤電車の聖人'], [2500, '伝説の乗客'], [3500, '線路を統べる者'],
  ];
  function titleFor(score, karma) {
    let t = TITLES[0][1];
    for (const [s, n] of TITLES) if (score >= s) t = n;
    if (karma >= 80) t = '闇の' + t;
    return t;
  }

  const ACHIEVEMENTS = [
    { id: 'first_sit', name: 'はじめての着席', desc: '席に座る' },
    { id: 'shasou', name: '車窓マスター', desc: 'ふつうの景色を 6 種類ぜんぶ見る（🪟 景色図鑑）' },
    { id: 'shasou_rare', name: '奇跡の車窓', desc: 'レアな景色を見る' },
    { id: 'quick5', name: '秒速着席', desc: '空いてから1秒以内に座る×5（1回で）' },
    { id: 'saint5', name: '聖人', desc: '1回で5回席を譲る' },
    { id: 'hunter3', name: '絡み屋ハンター', desc: '絡み屋を合計3人KO' },
    { id: 'counter5', name: 'カウンターの鬼', desc: '1回でカウンター5回' },
    { id: 'lost5', name: '落とし物名人', desc: '1回で落とし物を5回届ける' },
    { id: 'teeth', name: '入れ歯の恩人', desc: '入れ歯を持ち主に届ける' },
    { id: 'ironman', name: '鉄人', desc: '一度も座らずに終点まで行く' },
    { id: 'devil', name: '悪魔の帰宅', desc: 'カルマ90以上で終点まで行く' },
    { id: 'pure', name: '聖人君子', desc: 'カルマ0のまま終点まで行く' },
    { id: 'ceo', name: '恩を売る', desc: '謎の紳士に席を譲る', hidden: 1 },
    { id: 'alien_seat', name: '銀河の善行', desc: '???に席を譲る', hidden: 1 },
    { id: 'alien_punch', name: '未知との遭遇', desc: '???を殴る', hidden: 1 },
    { id: 'arrested', name: '連行', desc: 'カルマが限界をこえる' },
    { id: 'collapse', name: '膝が笑う', desc: '体力0で倒れる' },
    { id: 'ko', name: '返り討ち', desc: '絡み屋に倒される' },
    { id: 'brain3', name: '洗脳マスター', desc: '1回で洗脳3回' },
    { id: 'wrong', name: '誤爆', desc: '関係ない人を殴る' },
    { id: 'tanuki', name: '狸', desc: '1回で狸寝入り合計60秒' },
    { id: 'clear', name: '終点到着', desc: 'やっと座れ橋に着く' },
    { id: 'oversleep', name: '寝過ごしハンター', desc: '寝過ごした人の席を奪う' },
    { id: 'brace10', name: '体幹おばけ', desc: '1回で揺れを10回踏ん張る' },
    { id: 'door3', name: '駆け込み幇助', desc: '1回でドアを3回押さえる' },
    { id: 'combo5', name: '善行コンボ', desc: '善行を5連続でつなぐ' },
    { id: 'score2000', name: '伝説の乗客', desc: 'スコア2000以上' },
    { id: 'endless30', name: '環状線の亡霊', desc: '終点なしモードで30駅', hidden: 1 },
    { id: 'jiji', name: '敬老の日', desc: '全員お年寄りモードで遊ぶ', hidden: 1 },
    { id: 'thief', name: '泥棒退治', desc: '落とし物泥棒を撃退する' },
    { id: 'hard', name: '満員地獄', desc: '地獄モードで終点まで行く', hidden: 1 },
    { id: 'suri', name: '現行犯', desc: 'スリを撃退する' },
    { id: 'faker', name: '名探偵', desc: '仮病を見破る' },
    { id: 'blocker', name: '鉄壁', desc: '席ダッシュを体でブロックする' },
    { id: 'hush', name: '車内の風紀委員', desc: '大声の電話をやめさせる' },
    { id: 'hogask', name: 'すみません、詰めて', desc: '2人分の席を詰めてもらう' },
    { id: 'emperor', name: '帝王討伐', desc: '車内の帝王を倒す', hidden: 1 },
    { id: 'false', name: '冤罪', desc: 'まだ何もしていない人を殴る', hidden: 1 },
    { id: 'speaker', name: '静かな車内', desc: '迷惑YouTuberのスピーカーを壊す' },
    { id: 'brawl', name: '逆ギレ返し', desc: '逆ギレして向かってきた人を返り討ちにする' },
    { id: 'bagthrow', name: 'かばん投げ', desc: '席に置かれたかばんをぶん投げる', hidden: 1 },
    { id: 'story_hero', name: '車両の英雄', desc: 'ストーリーのステージ 10「魔王城前」をクリアする' },
  ];

  // ---------------------------------------------------------------- 乱数
  function rng(seed) {
    let a = seed >>> 0;
    const f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.int = (lo, hi) => Math.floor(lo + f() * (hi - lo + 1));
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.chance = p => f() < p;
    f.state = () => a; f.setState = (v) => { a = v >>> 0; }; // 途中保存（saveGame）のため
    return f;
  }
  // 一人プレイの途中保存：ゲームの状態を JSON にする（乱数の状態もいっしょに）。オンライン（複数人）はできない
  function saveGame(g) {
    if (g.multi) return null;
    return JSON.stringify(Object.assign({}, g, { r: { rng: g.r.state() }, vr: { rng: g.vr.state() }, events: [] }));
  }
  function loadGame(str) {
    const g = JSON.parse(str);
    const mk = (o) => { const f = rng(0); f.setState(o && o.rng || 1); return f; };
    g.r = mk(g.r); g.vr = mk(g.vr); g.events = [];
    return g;
  }
  function weighted(r, obj) {
    let tot = 0; for (const k in obj) tot += obj[k];
    let v = r() * tot;
    for (const k in obj) { v -= obj[k]; if (v <= 0) return k; }
    return Object.keys(obj)[0];
  }
  const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------------------------------------------------------------- ゲーム作成
  function makePlayer(x, z) {
    return {
      x, z, yaw: Math.PI / 2, pitch: 0, seat: -1, stamina: C.MAX_STAMINA, karma: 0, toku: 0, earned: 0, good: 0,
      combo: 0, lastDeedT: -999, carrying: null, lastBraceT: -99, braceHeld: false, punchCD: 0, hitFlash: 0,
      fakeSleep: false, mode: null, modeT: 0, buffs: {}, nav: -1, drinkCount: 0, drinkCD: 0, confessCD: 0, stagger: 0, punchAnim: 0,
      ignoreT: 0, sitT: 0, st: normStats(null), mind: 100,
    };
  }
  // フェイントする人：id から決める（乱数を使わない）。およそ 18%
  const FEINT_OK = { salaryman: 1, ol: 1, student: 1, otaku: 1, obachan: 1, gamer: 1, yankee: 1, tourist: 1 };
  function feinter(p) { return ((Math.imul(p.id, 2654435761) >>> 0) % 100) < 18; }
  function makeStats() {
    return {
      sits: 0, quickSits: 0, gives: 0, chikanKO: 0, counters: 0, delivered: 0, teeth: 0, ceo: 0, alien: 0, alienPunch: 0,
      brainwash: 0, force: 0, wrongPunch: 0, thiefKO: 0, stolen: 0, tanuki: 0, oversleepSteal: 0, braces: 0, braceFail: 0, doorHolds: 0, maxCombo: 0,
      standTime: 0, sitTime: 0, stations: 0, sos: 0, deeds: 0, skillsUsed: 0, bestDeed: null,
      suriKO: 0, falseAccuse: 0, fakerExposed: 0, fooled: 0, dashBlock: 0, hush: 0, hogAsk: 0, henchKO: 0, emperorKO: 0, brawlKO: 0, bagThrow: 0, speakerKO: 0, warns: 0, wrongWarn: 0,
    };
  }
  // 📖 ストーリーモード（2026-12-01・本人：製品版に向けて。☆1〜☆3 で評価、☆1 でも次へ進める）
  //   1 ステージは短く（3〜4 駅）、1 ステージに 1 つのテーマ。☆1：クリア（倒れずに着く）・☆2：お題・☆3：目標スコア（クリアしたときだけ数える）
  const STORY = [
    { id: 1, name: '月曜の朝', icon: '🌅', len: 3, villains: [], noChikan: true,
      intro: '月曜の朝。今日こそ座って会社まで行きたい…（ぼくは毎朝、座れない会社員）', after: '座れた。…この感動、だれかに伝えたい', afterBest: '座れたうえに、乗りこなした。…今日のぼく、ちょっとすごい', afterNo: '今日も座れなかった。…あしたこそ', how: '降りそうな人（様子のカード）の前に立って、空いたら座ろう',
      odai: { key: 'sits', n: 2, label: '2 回座る' }, score: 550 },
    { id: 2, name: 'スリにご用心', icon: '👛', len: 4, villains: ['suri'], noChikan: true,
      intro: '「最近この路線、スリが出るらしいよ」…となりの人のひそひそ声', after: 'スリを捕まえたら、車内から拍手。…え、ぼく？', afterBest: 'スリを捕まえたら、車内から拍手と歓声。駅員さんに表彰された。…え、ぼく？', afterNo: 'スリには逃げられた。…あしたは、ぼくが捕まえる', how: '人のかばんに手をのばす人がいたら、照準を合わせてパンチ（何もしていない人を殴ると冤罪）',
      odai: { key: 'suriKO', n: 1, label: 'スリを撃退する' }, score: 650 },
    { id: 3, name: '動物園前', icon: '🐒', len: 4, villains: [], noChikan: true, boss: { 3: 'zoo' },
      intro: '今日は動物園の前を通る。…なんだか、獣くさい', after: '次の日の新聞のすみに「車内の猿を追い払った会社員」。…ぼくのことだ', afterBest: '次の日の新聞の一面に「車内の猿使い」。…いや、追い払っただけなんだけど', afterNo: '猿に追いかけ回された。…獣くさいまま会社に着いた', how: '3 駅目で動物が乗ってくる。照準を合わせて「シッシッ」と追い払おう',
      odai: { key: 'bossClear', n: 1, label: 'ボス駅（動物園前）をクリア' }, score: 650 },
    // 4〜10（2026-12-08・本人：一気に作る。アンケート「もっといろーーんなステージがほしい」）。1 ステージに 1 つ新しく覚えること
    //   thieves：泥棒をかならず何人か・chikan：絡み屋がかならず出る・viewFast：窓の外の景色がよく出る・odai.key 'mindEnd'：着いたときの精神
    { id: 4, name: '落とし物の多い路線', icon: '👜', len: 4, villains: [], noChikan: true, rules: ['items'], // 2026-12-09・本人：前の「座ったまま大活躍（足かけ）」は足をかけるのがむずかしかったので入れかえ
      intro: '今日はなぜか、落とし物がやたら多い…', after: '届けた人に「あなた、新聞の人！」と言われた。ちょっと有名になってきた', afterBest: '持ち主たちが口をそろえて「あなた、新聞の人！」。…サインまで頼まれた', afterNo: '落とし物は駅員さんに預けた。…持ち主、見つかるといいな', how: '落とし物を拾って、カードのヒント（服の色・特徴）の持ち主に届けよう',
      odai: { key: 'delivered', n: 2, label: '落とし物を 2 つ届ける' }, score: 600 },
    { id: 5, name: 'にらみの車両', icon: '👀', len: 4, villains: ['stare', 'irritate', 'grumble'], noChikan: true,
      intro: '最近、だれかに見られている気がする…今日の車両、空気が重い', after: 'ずっと見ていたのは、うわさを聞いたファンだった。…サインを求められた', afterBest: 'ずっと見ていたのは、うわさを聞いたファンだった。…ファンクラブができていた', afterNo: '心がすり減った。…あの視線、なんだったんだろう', how: '心を削る乗客が乗ってくる。目を合わせない・注意する・離れる…心を守ろう',
      odai: { key: 'mindEnd', n: 50, label: '精神を 50 以上残して着く' }, score: 650 },
    { id: 6, name: '絡み屋の路線', icon: '🥊', len: 4, villains: [], chikan: true,
      intro: '「絡み屋の兄貴分が、あんたを探してるぜ」', after: '倒した絡み屋がつぶやいた。「…覚えてろ。魔王様に言いつけてやる」', afterBest: 'あまりの一撃に、絡み屋が弟子入りを志願。「…魔王様には、内緒っす」', afterNo: '絡み屋はしぶしぶ降りていった。「…魔王様に言いつけてやる」', how: '絡み屋が構えたら、当たる直前にガード（🛡 パリィ）→ パンチで一撃',
      odai: { key: 'finishers', n: 1, label: 'パリィのあとの一撃で倒す' }, score: 700 },
    { id: 7, name: 'お年寄りの多い路線', icon: '🙏', len: 5, villains: [], noChikan: true, boost: { elderly: 25, pregnant: 3, injured: 3 },
      intro: '病院や老人ホームの多い路線。今日はゆっくり行こう', after: 'おばあちゃんに「魔王城前には気をつけなさい」と言われた。…魔王って、本当にいるの？', afterBest: 'おばあちゃんたちから、みかんをたくさんもらった。「魔王城前には気をつけなさい」…魔王って、本当にいるの？', afterNo: '降りぎわ、おばあちゃんに「魔王城前には気をつけなさい」と言われた。…魔王って、本当にいるの？', how: '座れたら、お年寄りや妊婦さんに席を譲ろう（早く譲ると徳が増える）',
      odai: { key: 'gives', n: 3, label: '3 回席を譲る' }, score: 750 },
    { id: 8, name: '海ぞいの各駅停車', icon: '🌊', len: 5, villains: [], noChikan: true, tod: 'day', viewFast: true,
      intro: '今日は休み。海ぞいの各駅停車で、ひと息つこう', after: '窓の外がきれいだった。…でも明日は、魔王の路線', afterBest: '窓の外がきれいだった。心もすっかり回復。…よし、明日は魔王の路線だ', afterNo: '窓の外、あまり見られなかった。…明日は、魔王の路線', how: '窓の外に何か見えたら、そちらを向いてしばらく見よう。心が回復する',
      odai: { key: 'views', n: 3, label: '景色を 3 つ眺める' }, score: 700 },
    { id: 9, name: '不良高校前', icon: '🏫', len: 5, villains: ['suri'], noChikan: true, boss: { 4: 'furyo' },
      intro: '4 駅目は不良高校前。魔王の子分たちが集まる駅らしい…', after: '改心したヤンキーが言った。「魔王はこの先です、兄貴」', afterBest: 'ヤンキーたちが整列して見送ってくれた。「魔王はこの先です、兄貴！」', afterNo: 'ヤンキーたちがひそひそ話していた。「魔王はこの先の駅だ」', how: 'ヤンキーは注意して止める。こわい相手はケンカになるので、パリィで',
      odai: { key: 'bossClear', n: 1, label: 'ボス駅（不良高校前）をクリア' }, score: 800 },
    { id: 10, name: '魔王城前', icon: '👑', len: 6, villains: ['suri', 'stare'], chikan: true, boss: { 5: 'maou' },
      intro: '…この路線の終点の手前には「車両の魔王」がいるという', afterNo: '魔王は高笑いして去っていった。…もう一度、挑もう', how: '手下を先に倒してから魔王へ。パリィ・一撃・投げて一撃も使おう',
      odai: { key: 'bossClear', n: 1, label: '車両の魔王を倒す' }, score: 1000 },
  ];
  // 🎉 期間限定のイベントステージ（2026-12-01・本人：年末年始）。ストーリーと同じしくみ（☆・お題）。順番に開くのではなく、期間中はいつでも遊べる（期間は game.js で見る）
  //   boost：乗ってくる人の種類を増やす・heavy：重い荷物の人の割合・tod：窓の外の時間帯（game.js）
  const STORY_EV = [
    { id: 101, name: '忘年会の終電', icon: '🍻', len: 4, villains: [], noChikan: true, boss: { 3: 'shuden' }, boost: { drunk: 14, salaryman: 10 }, tod: 'night', from: '12-01', to: '12-31',
      intro: '12 月、忘年会シーズン。終電は酔っぱらいでいっぱい…', how: '3 駅目は「終電の飲み屋街」。酔っぱらいにからまれる前に声をかけよう',
      odai: { key: 'bossClear', n: 1, label: '終電の飲み屋街をクリア' }, score: 650 },
    { id: 102, name: '帰省ラッシュ', icon: '🧳', len: 4, villains: ['pack'], noChikan: true, boost: { tourist: 30, mother: 4, elderly: 4 }, heavy: 0.75, from: '12-25', to: '01-05',
      intro: '年末の帰省ラッシュ。車内はスーツケースだらけ…', how: '座れたら、前に立った人の重い荷物を持ってあげよう。降りるときに返すと徳',
      odai: { key: 'bagHelp', n: 1, label: '重い荷物を持ってあげて、返す' }, score: 600 },
    { id: 103, name: '初詣電車', icon: '⛩', len: 4, villains: [], noChikan: true, boss: { 3: 'hatsumode' }, boost: { elderly: 6, mother: 3, tourist: 6 }, tod: 'morning', from: '01-01', to: '01-07',
      intro: 'あけましておめでとう。初詣に向かう人で、電車は大混雑！', how: '3 駅目は「初詣の神社前」。晴れ着の人で超満員。体力を 40 以上残して耐えろ',
      odai: { key: 'bossClear', n: 1, label: '初詣の神社前で体力 40 以上残す' }, score: 650 },
  ];
  // 📖 ストーリーのお話（2026-12-11・本人：案 2）：毎朝座れない会社員が、車内のトラブルを片づけるうちに「あの車両のヒーロー」とうわさされていく。
  //   intro：始める前・after：お題もできた（☆2）ときの結果の画面・afterNo：着いたけどお題ができなかったとき・afterBest：☆3（お題と目標点数の両方）のとき（2026-12-11・本人：目標点数でも分ける）（2026-12-11・本人：スリを捕まえていないのに拍手はおかしい）・STORY_END：ステージ 10 をはじめてクリアしたときのエンディング（game.js の storyEnding）
  const STORY_END = ['車両の魔王は、ひざをついた。', '「…ワシも、ただ座りたかっただけなんじゃ」', '魔王は立ち上がって、席をゆずってくれた。', 'ぼくは、そっと腰をおろした。', '…やっと、座れた。', 'あしたも、この電車に乗る。'];
  const STORY_END_BEST = '車内から、拍手が鳴りやまなかった。'; // ☆3 でクリアしたときだけ、最後の行の前に入る
  const storyDef = (id) => STORY.find((x) => x.id === id) || STORY_EV.find((x) => x.id === id) || null;
  function storyStars(g) { // { clear, odai, score, n }（n：☆の数。クリアしていなければ 0）
    const S = g.story && storyDef(g.story); if (!S) return null;
    const clear = !!(g.result && g.result.cause === 'clear'), odai = S.odai.key === 'mindEnd' ? g.player.mind >= S.odai.n : (g.stats[S.odai.key] || 0) >= S.odai.n, sc = finalScore(g).total >= S.score;
    return { clear, odai, score: sc, n: clear ? 1 + (odai ? 1 : 0) + (sc ? 1 : 0) : 0 };
  }
  function create(opts) {
    opts = opts || {};
    const seed = opts.seed != null ? opts.seed : (Math.random() * 1e9) | 0;
    const mode = opts.mode || 'normal'; // normal | daily | endless | hard | jiji
    const g = {
      C, seed, mode, r: rng(seed), t: 0, over: false, result: null,
      seats: null, slots: null, people: [], nextId: 1, events: [],
      phase: 'stop', phaseT: C.BOARD - 0.4, station: 0, doorSide: 1, doorsOpen: true, doorClose: C.T_STOP,
      items: [], chikan: null, lurch: null, runner: null, nextChikanCheck: 30, nextItemCheck: 12, samaritanT: 15,
      endless: mode === 'endless', hard: mode === 'hard', jiji: mode === 'jiji', bal2: !!opts.bal2,
      player: makePlayer(0.4, 0.6),
      stats: makeStats(),
      aim: -1, prompt: null, ann: '', online: mode === 'online',
    };
    // 複数プレイヤー（オンライン）：opts.players = [{ name, cpu }]
    if (opts.players && opts.players.length) {
      g.multi = true; g.pi = -1;
      const spots = [[0.4, 0.6], [-0.6, -0.55], [1.5, -0.5], [-1.4, 0.55]];
      g.players = opts.players.map((o, i) => ({
        i, name: o.name || ('プレイヤー' + (i + 1)), cpu: !!o.cpu, lv: o.cpu ? (o.lv || 0) : 0, pl: Object.assign(makePlayer(spots[i % 4][0], spots[i % 4][1]), { toku: MP_TOKU, st: capStats(o.cpu ? (CPU_LV[o.lv] || CPU_LV[0]).st : o.stats, STAT_CAP_FAIR) }), stats: makeStats(),
        aim: -1, prompt: null, events: [], out: false, result: null, ghost: false, tricks: 0, pko: 0,
      }));
      g.worldPlayer = makePlayer(999, 0); g.worldStats = makeStats(); g.worldEvents = [];
    }
    // 悪者：どの種類が出るか（ふつうはスリ＋日がわりのゲスト 1 種類。地獄・終点なしは全部）
    g.vr = rng((seed ^ 0x5eed5eed) >>> 0);
    const GUESTS = ['hog', 'faker', 'dasher', 'caller', 'tuber', 'leak', 'pack', 'bento', 'preach', 'door', 'stare', 'irritate', 'grumble']; // stare・irritate・grumble：心を削る悪者（2026-12-01・本人：精神で倒れることがなかった）
    g.tutorial = mode === 'tutorial';
    if (g.tutorial) { g.nextChikanCheck = 1e9; g.nextItemCheck = 1e9; }
    g.villainKinds = g.jiji || g.tutorial ? [] : ['suri'].concat(GUESTS); // 全部の悪者がランダムに出る（同時に 2 人まで）
    if (opts.villains) g.villainKinds = opts.villains.slice();
    g.noBoss = !!opts.noBoss || !!opts.villains; // テストで悪者を決めているときはボス駅なし
    // ボス駅テスト：毎駅がボス駅（1 つをくり返す／全部を順番に）。ほかの悪者は出ない。倒れない
    g.rules = (opts.rules || []).filter((k) => DAILY_RULES.some((r) => r.key === k)); // 今日のダイヤの特別ルール（DAILY_RULES）
    if (opts.mikiwame) { g.mikiwame = true; g.villainKinds = []; g.noBoss = true; g.nextChikanCheck = 1e9; g.nextItemCheck = 1e9; g.mkFree = []; Object.assign(g.stats, { mkSits: 0, mkHits: 0, mkCombo: 0, mkBest: 0, mkGive: 0 }); } // 見極め線（MIKIWAME の項）
    if (opts.survival && g.multi) g.survival = true; // 生き残り（CPU 戦）：倒れたら即脱落。最後の 1 人か、終点で生き残った人の中で点の高い人が勝ち
    if (g.multi && !opts.coop) g.anon = true; // ⚔ 対戦など：だれがプレイヤーか分からない（名前を出さない。共闘は仲間が分かるように出す）
    if (opts.coop && g.multi) { g.coop = true; g.coopRev = 0; g.coopPen = 0; } // 共闘モード（COOP の項）
    if (g.multi && !opts.coop) g.vs = true; // 🆚 たいせん（2026-12-16・本人：環状線（β 調整中）をそのまま対戦版にした。vsOn は環状線のときだけ）
    if (opts.loop) { // 環状線：その日の並び＋乗る駅（ボス駅からは乗らない）
      const P = loopPlan(opts.loop.day), ok = [...Array(LOOP_N).keys()].filter((i) => !P.boss[i]);
      g.loop = Object.assign(P, { start: opts.loop.start != null ? opts.loop.start : ok[rng((g.seed ^ 0x5717a7) >>> 0).int(0, ok.length - 1)], len: Math.max(1, Math.min(LOOP_N, opts.loop.len || (g.vs ? VS_LEN : LOOP_N))) }); // len：何駅で終わるか（ホストが降りて乗りかえたときは、残りの駅だけ・2026-11-18）
    }
    if (g.loop && g.multi && opts.riders) { // 環状線の CPU：2 人目からは「まだ乗っていない」席。駅ごとに乗ってきて、何駅か乗って降りる（RIDERS の項）
      g.loopRide = { r: rng((g.seed ^ 0x51de1d3) >>> 0), pool: opts.riders.slice(), k: 0, n: 0, st: -1, log: [] };
      g.players.forEach((P) => { if (P.cpu) { P.rider = true; P.away = true; P.out = true; P.pl.x = 999; } });
    }
    if (opts.platStart) g.platStart = true; // 🚉 ホームスタート（PLAT の項）。populateStart のあとで並べる
    if (opts.seatGuide && !g.multi) g.guide = { st: 'wait', tries: 0 }; // はじめての 1 回目だけ：座り方の案内（GUIDE の項）
    if (opts.classic) g.classic = true; // 🕰 旧ダイヤ（2026-11-16・本人：大型アップデート前の遊び方も残す。合図はカードに出る・落とし物いっぱい・読み的中／慣らしなし）
    if (opts.tells) g.tellsAll = true; // はじめての 3 回：降りる合図をカードに出す（練習）
    if (opts.newbie) g.newbie = true; // 🔰 はじめのころ（遊んだ回数 10 回未満）：慣らしを長く・カルマ 0.6 倍（2026-12-01・GoatCounter：半分以上が 3 駅目までに終わり・連行 35%・どうだった？の 8 割がむずかしい／遊び方が分からない）
    if (opts.ease) g.ease = true; // 続けて早く倒れた人：次の 1 回をこっそりやさしく（WARMUP の項）
    if (opts.practice) { g.practice = true; g.stats.saves = 0; } // 練習乗車：倒れても続けられる（gameOver の practiceSave）
    if (opts.bossRush) { g.bossRush = true; g.endless = true; g.villainKinds = []; g.noBoss = false; } // ボス駅ラッシュ（倒れるまで、毎駅がボス駅）
    if (opts.bossTest) { g.bossTest = opts.bossTest; g.endless = true; g.villainKinds = []; g.noBoss = false; }
    // 🎯 見極め（2026-11-16・本人：落とし物ゲームになっていた。見極めて座る体験を芯に）：一人用はどのモードでも、読み的中・答え合わせ（MIKIWAME の項）
    g.readOn = !!(g.mikiwame || (!g.multi && !g.bossRush && !g.bossTest && !g.tutorial && !g.classic) || (g.multi && g.loop)); // 環状線も（2026-11-16・本人）
    if (vsOn(g)) g.tellsAll = true; // 🆚 対戦版：降りそうな人のしぐさ（荷物・掲示板・時計）は、いつもカードに出す（2026-12-16・本人：降りそうな人の席を奪い合いたい）
    if (g.readOn && g.multi) g.players.forEach((P) => { for (const k of ['mkSits', 'mkHits', 'mkCombo', 'mkBest', 'mkGive']) P.stats[k] = P.stats[k] || 0; });
    if (g.readOn) { g.mkFree = g.mkFree || []; for (const k of ['mkSits', 'mkHits', 'mkCombo', 'mkBest', 'mkGive']) g.stats[k] = g.stats[k] || 0; }
    const SS = opts.story && storyDef(opts.story);
    if (SS) { g.story = SS.id; g.storyLen = SS.len; g.villainKinds = SS.villains.slice(); g.noBoss = true; g.newbie = true; if (SS.noChikan) g.nextChikanCheck = 1e9; if (SS.rules) g.rules = SS.rules.slice(); if (SS.boost) g.typeBoost = SS.boost; if (SS.heavy) g.heavyP = SS.heavy; if (SS.thieves) g.storyThief = SS.thieves; if (SS.chikan) g.storyChikan = true; if (SS.viewFast) g.viewFast = true; }
    planBoss(g);
    if (SS && SS.boss) g.bossAt = Object.assign({}, SS.boss);
    g.seenVillain = {};
    g.seats = buildSeats();
    g.slots = buildSlots(g.seats);
    g.player.stamina = C.MAX_STAMINA;
    if (opts.stats && !g.multi) g.player.st = capStats(opts.stats, opts.statCap || STAT_CAP_TOTAL);
    populateStart(g);
    if (g.platStart) platSetup(g);
    if (g.multi) setCtx(g, -1);
    return g;
  }
  // 🚉 ホームスタート：電車が着いてドアが開く前から、プレイヤーはホームのドアの前。席はいくつか空いていて、開いたら取り合い
  function platSetup(g) {
    const r = rng((g.seed ^ 0x9a7f0) >>> 0), sd = g.doorSide || 1;
    g.phaseT = 0; g.doorsOpen = false; g.doorClose = C.T_STOP + 3; g.alighted = g.boarded = g.warned = false;
    g.ann = stationName(g, 0) + '、' + stationName(g, 0) + '。電車が来ました。';
    const sat = g.people.filter((p) => p.state === 'seated' && !p.role); // 6 席くらい空けておく（前の駅で降りた人の分）
    // 環状線は最初から混んでいて、空いている席は 2 つだけ
    for (let k = 0, nf = g.loop ? 2 : 6; k < nf && sat.length; k++) { const p = sat.splice(r.int(0, sat.length - 1), 1)[0]; const s = g.seats[p.seat]; s.occ = -1; s.res = -1; p.state = 'gone'; p.seat = -1; }
    g.people = g.people.filter((p) => p.state !== 'gone');
    const bodies0 = g.multi ? g.players.filter((P) => !P.away).map((P) => P.pl) : [g.player];
    bodies0.forEach((b, k) => { const d = DOORS[(k + r.int(0, 2)) % DOORS.length]; b.plat = true; b.seat = -1; b.x = d + r.range(-0.9, 0.9); b.z = sd * r.range(2.1, 2.9); b.yaw = sd > 0 ? 0 : Math.PI; b.pitch = 0; });
  }

  function lastStation(g) { return g.storyLen ? g.storyLen : g.endless ? 1e9 : g.online ? 7 : g.loop ? (g.loop.len || LOOP_N) : LINE.length - 1; }
  function stationName(g, i) {
    if (g.bossAt && g.bossAt[i]) return BOSS[g.bossAt[i]].name;
    if (g.loop) return LINE[g.loop.ring[loopAt(g, i)]].name; // 環状線：12 駅目は乗った駅にもどる
    if (g.online && i >= 7) return LINE[LINE.length - 1].name;
    if (i < LINE.length - (g.endless ? 1 : 0)) return LINE[i].name;
    if (g.endless) {
      const k = i - (LINE.length - 1);
      return ENDLESS_NAMES[k % ENDLESS_NAMES.length] + (k >= ENDLESS_NAMES.length ? ' ' + (Math.floor(k / ENDLESS_NAMES.length) + 1) + '丁目' : '');
    }
    return LINE[LINE.length - 1].name;
  }
  function nextStation(g) { return g.phase === 'travel' ? g.station + 1 : g.station; }

  // ---------------------------------------------------------------- 複数プレイヤー
  const PID = 100000; // 照準で「ほかのプレイヤー」を表す番号（PID + 何人目か）
  // いま処理しているプレイヤーに切り替える（-1 は世界）。1 人用のときは何もしない
  function setCtx(g, i) {
    if (!g.multi) return;
    if (g.pi >= 0) { const P = g.players[g.pi]; P.aim = g.aim; P.prompt = g.prompt; }
    g.pi = i;
    if (i < 0) { g.player = g.worldPlayer; g.stats = g.worldStats; g.events = g.worldEvents; g.aim = -1; g.prompt = null; return; }
    const P = g.players[i]; g.player = P.pl; g.stats = P.stats; g.events = P.events; g.aim = P.aim; g.prompt = P.prompt;
  }
  function aliveIdx(g) { const a = []; g.players.forEach((P, i) => { if (!P.out) a.push(i); }); return a; }
  // 世界の処理から見たプレイヤーの体（脱落した人は含めない）
  function bodies(g) { return g.multi ? g.players.filter(P => !P.out).map(P => P.pl) : [g.player]; }
  function seatedBody(g) { for (const b of bodies(g)) if (b.seat >= 0) return b; return null; }
  // 😇 良い人度（GOOD・2026-11-15・本人）：善行で上がり、カルマで下がる（0〜100）。お年寄りなど優先の人は、座っているプレイヤーの中から
  //   良い人度の高い人のところへ行きがち（良い人度 100 は 3m 近いのと同じ。遠すぎれば近い人）。譲れば徳、座り続けるのもあり
  const GOOD_MAX = 100, GOOD_DEED = 8, GOOD_M = 3;
  function seatedPick(g, p) {
    let best = null, bs = 1e9;
    for (const b of bodies(g)) {
      if (b.seat < 0) continue;
      const s = g.seats[b.seat], sc = dist2(p.x, p.z, s.x, s.fz) - (b.good || 0) / GOOD_MAX * GOOD_M;
      if (sc < bs) { bs = sc; best = b; }
    }
    return best;
  }
  function withEach(g, fn) {
    if (!g.multi) { fn(g.player, 0); return; }
    const prev = g.pi;
    for (const i of aliveIdx(g)) { setCtx(g, i); fn(g.player, i); }
    setCtx(g, prev);
  }
  function toOthers(g, e) { if (!g.multi) return; g.players.forEach((P, i) => { if (i !== g.pi) P.events.push(e); }); }
  function emit(g, e) { g.events.push(e); if (g.events.length > 400) g.events.splice(0, 100); }
  function toast(g, text, kind) { emit(g, { type: 'toast', text, kind: kind || 'info' }); }
  // 💬 乗客のセリフ（2026-12-08・本人／アンケート「セリフのレパートリーが少ない」）：場面ごと・乗客の種類ごとに何通りか。say(g, p, 場面) で選ぶ
  const SAY = {
    thanks: { _: ['ありがとうございます', '助かります…！', 'すみません、ありがとう', 'え、いいんですか？ ありがとうございます'],
      elderly: ['ありがとうねぇ', 'まぁ、親切に…', '助かるわぁ、ひざが痛くてねぇ', 'いい子だねぇ、ありがとう'], pregnant: ['ありがとうございます、助かります', 'すみません…お言葉に甘えて'],
      injured: ['いてて…ありがとうございます', '助かります、足がちょっと…'], mother: ['ありがとうございます！ ほら、お礼言って', 'すみません、この子が…ありがとうございます'],
      obachan: ['あら悪いわねぇ！', 'まぁ〜ありがと！ アメちゃんあげよか？'], sick: ['ありがとうございます…うっ…', 'す、すみません…'], tourist: ['Thank you!! ありがと！', 'アリガトウゴザイマス！'], ceo: ['ほう…礼を言おう'] },
    taken: ['あっ…', 'え、そこ…', 'ああ…座りたかった…', '…はやっ', 'くっ…'],
    sitOba: ['よっこいしょ！', 'はぁ〜座れた', 'ラッキー♪', 'ここ空いてるわね！'],
    sitOld: ['よっこいしょ…', 'どっこいしょ', 'ふぅ…'],
    shoved: ['ちょっと…', 'いてっ', '押さないで…', 'おっとと', 'えぇ…'],
    hurt: { _: ['痛っ！なにするんですか！', 'えっ!? なんで殴るんですか！', 'いったぁ…！', 'ちょ、ちょっと！？', '何なんですか、あなた！'], elderly: ['ひぃっ！ 何をするんじゃ！', '年寄りになんてことを…'], student: ['いってぇ！ なんすか！', 'え、こわ…'], obachan: ['ちょっとアンタ！ 何すんのよ！'], salaryman: ['痛っ…訴えますよ！？', 'な、何なんですか…！'] },
    overslept: ['…寝過ごした', 'やばい、乗り過ごした…', 'ここ…どこ…？', '終わった…'],
    wakeOff: ['はっ！ 降ります降ります！', 'うわっ、ここだ！ 降ります！', 'すみません！ 通して！'],
    mutter: {
      salaryman: ['今日も残業か…', '会議、何時からだっけ', '月曜はつらい…', 'あ、メール返してない', '帰ったらビール…'],
      ol: ['ランチどこにしよ', 'このあと何着てこう…', '肩こった…', '週末まであと何日…'],
      student: ['テストやばい…', '課題終わってない', '眠い…', '部活だる…', 'あとで駅前のコンビニ寄ろ'],
      elderly: ['昔はこんなに混んでなかったのう', '孫に会いに行くんじゃ', 'どっこいしょ…'],
      obachan: ['今日の特売、何だったかしら', 'あら、あの人のバッグ素敵ねぇ', 'ちょっと詰めてくれないかしら'],
      tourist: ['Wow…すごい人', 'ここ、どこの駅？', 'Sugoi…'],
      gamer: ['ガチャ爆死…', 'あと 1 回…あと 1 回だけ…', 'ログボ取り忘れた'],
      otaku: ['推しが尊い…', '今日のライブ間に合うかな', 'グッズ売り切れてませんように'],
      drunk: ['ういっく…', 'もう一軒…いこう…', 'あれぇ…ここどこ…'],
      mother: ['もうすぐ着くからね', 'しーっ、静かにね'],
    },
  };
  function say(g, p, k, dur) { const t = SAY[k]; const arr = Array.isArray(t) ? t : (t[p.type] && g.r() < 0.7 ? t[p.type] : t._ || t[p.type]); if (arr && arr.length) bubble(g, p, g.r.pick(arr), dur); }
  function bubble(g, p, text, dur) { p.bubble = text; p.bubbleT = dur || 2.2; emit(g, { type: 'bubble', id: p.id, text }); }

  // ---------------------------------------------------------------- 乗客生成
  // ベビーカーは 12 駅に 1 回くらい（1 回の乗車で 1 台・終点なしは 12 駅ごと）。乗る駅はほかとは別の乱数で決める（2026-11-15・本人：めったに来ないから争奪戦）
  function strollerAt(g, st) {
    if (g.jiji || g.tutorial || g.mikiwame || g.bossRush || g.bossTest || g.noStroller || (g.bossAt && g.bossAt[st])) return false;
    if (!g.strollerPlan) {
      const r = rng((g.seed ^ 0xbab1e5) >>> 0), last = Math.min(lastStation(g), 400), plan = {};
      for (let a = 0; a < last; a += 12) { const lo = a + 2, hi = Math.min(a + 11, last - 3); if (hi >= lo) plan[r.int(lo, hi)] = 1; }
      g.strollerPlan = plan;
    }
    return !!g.strollerPlan[st];
  }
  function pickType(g, station) {
    const r = g.r;
    if (g.jiji) return r.chance(0.08) ? 'obachan' : 'elderly';
    if (station >= 3 && r.chance(0.035)) return 'ceo';
    if (station >= 2 && r.chance(0.012)) return 'alien';
    const w = Object.assign({}, BASE_WEIGHTS);
    const st = g.endless && station >= LINE.length ? (station % 9) + 1 : station;
    const boost = STATION_BOOST[st] || {};
    for (const k in boost) w[k] = (w[k] || 0) + boost[k];
    if (g.hard) { w.obachan *= 2; w.yankee *= 2; }
    if (g.typeBoost) for (const k in g.typeBoost) w[k] = (w[k] || 0) + g.typeBoost[k]; // イベントステージ
    return weighted(r, w);
  }
  function pickDest(g, type, from) {
    const r = g.r, last = lastStation(g);
    if (g.endless) {
      const maxRem = 8;
      // 好みの駅（周期 9 駅で同じ性格の駅がくる）
      const w = {};
      for (let d = from + 1; d <= from + maxRem; d++) {
        let v = 1;
        const base = d < LINE.length - 1 ? d : ((d - (LINE.length - 1)) % 9) + 1;
        if ((FAV[type] || []).includes(base)) v += 5;
        if (base === 6) v += 1.5;
        w[d] = v;
      }
      if (type === 'drunk') return from + 7 + r.int(0, 3);
      return parseInt(weighted(r, w), 10);
    }
    if (type === 'drunk') return r.chance(0.8) ? last : r.int(Math.min(from + 4, last), last);
    const w = {};
    for (let d = from + 1; d <= last; d++) {
      let v = 1;
      if ((FAV[type] || []).includes(d)) v += 6;
      if (d === 6) v += 2;
      if (d === last) v += 1.5;
      // 都心に向かう朝の電車：遠くの駅（終点の近く）で降りる人ほど多い → 終盤ほど混む
      { const x = (d - from) / Math.max(1, last - from); v *= 0.35 + 2.4 * x * x; }
      w[d] = v;
    }
    return parseInt(weighted(r, w), 10);
  }
  function makeLook(g, type, female) {
    const r = g.r;
    let top = r.pick(COLORS), bottom = r.pick(COLORS.slice(0, 3).concat([COLORS[9], COLORS[4]]));
    if (type === 'salaryman' || type === 'ceo') { top = r.pick([COLORS[0], COLORS[1], COLORS[2]]); bottom = top; }
    if (type === 'student') { top = r.pick([COLORS[0], COLORS[1]]); bottom = top; }
    let hairC = r.pick(HAIRS.slice(0, 5));
    if (type === 'elderly' || type === 'ceo') hairC = r.pick(HAIRS.slice(5, 7));
    if (type === 'yankee') hairC = r.pick(['#d9b04a', '#c9a35a', '#e0e0e0', '#b33']);
    let skin = r.pick(SKINS);
    if (type === 'alien') skin = '#8fd18a';
    if (type === 'drunk') skin = '#eaa58a';
    if (type === 'thief') { top = ['黒', '#26262b']; bottom = ['紺', '#1f2a44']; }
    if (type === 'dasher') { top = ['オレンジ', '#e0661c']; bottom = ['紺', '#1f2a44']; }
    if (type === 'emperor') { top = ['金色', '#c9a227']; bottom = ['黒', '#1b1b1d']; hairC = '#e8e8e8'; }
    if (type === 'henchman') { top = ['黒', '#1b1b1d']; bottom = top; hairC = '#1d1612'; }
    const hairStyle = female ? r.pick(['long', 'bob', 'pony', 'bun']) : r.pick(['short', 'short', 'side', 'buzz']);
    return {
      top: top[1], topName: top[0], bottom: bottom[1], skin, hair: hairC,
      hairStyle: type === 'elderly' && !female && r.chance(0.4) ? 'bald' : type === 'alien' ? 'hat' : type === 'henchman' ? 'buzz' : hairStyle,
      glasses: (type === 'otaku' || type === 'salaryman' || type === 'elderly' || type === 'ceo') && r.chance(0.45) || type === 'emperor' || type === 'henchman',
      mask: r.chance(0.12) && type !== 'alien' && type !== 'emperor' && type !== 'henchman' && type !== 'sick', // 具合が悪そうな人は表情が大事なのでマスクなし
      bag: r.chance(0.5) || type === 'tourist',
      tie: (type === 'salaryman' || type === 'ceo' || type === 'emperor') ? (type === 'ceo' ? '#d8b23a' : type === 'emperor' ? '#7a1020' : r.pick(['#8a2a2a', '#2a3f8a', '#3a6a3a', '#777'])) : null,
      shade: r.range(-0.1, 0.1),
      shades: type === 'emperor' || type === 'henchman', crown: type === 'emperor',
    };
  }
  function spawn(g, type, station, dest) {
    const r = g.r, T = TYPES[type];
    const female = r.chance(T.female) ? 1 : 0;
    const p = {
      id: g.nextId++, type, female, h: (female ? r.range(1.52, 1.68) : r.range(1.62, 1.84)) * (type === 'elderly' ? 0.95 : 1),
      x: 0, z: 0, ry: 0, state: 'stand', seat: -1, slot: -1, tx: 0, tz: 0, then: null,
      dest: dest != null ? dest : pickDest(g, type, station), boardedAt: station,
      priority: T.priority || 0, wantSeat: r.chance(T.want), react: T.react * r.range(0.75, 1.35), speed: T.speed * r.range(0.9, 1.1),
      sleep: 0, oversleep: false, anim: 'none', animT: 0, idle: r.pick(T.idle), looks: [], watches: [], packing: false, prep: -1,
      expr: 'neutral', exprT: 0, blink: r.range(0, 4), bubble: null, bubbleT: 0, role: null, scanT: 0, look: makeLook(g, type, female),
      tough: !!T.tough, wakeT: -1, arrivedFrontT: -1, targetPlayer: false, walkPhase: r.range(0, 6), angry: 0, stopLeaving: false,
      undercover: false, stunned: 0, wantT: 0, priOK: r.chance(0.5),
    };
    if (type === 'salaryman' && r.chance(0.06)) p.undercover = true;
    if (type === 'stroller') { p.look.costume = 'stroller'; p.look.bag = false; p.idle = 'none'; p.babyT = 0; p.babyN = 0; p.babyCD = {}; p.look.baby = ['#ffd6e4', '#cfe8ff', '#fff1b8', '#d8f5d0'][p.id % 4]; }
    return p;
  }
  function assignSleep(g, p) {
    const T = TYPES[p.type], rem = p.dest - nextStation(g);
    p.sleep = 0;
    if (rem >= 3 && g.r.chance(T.sleepy)) p.sleep = g.r.chance(0.6) ? 2 : 1;
    if (p.type === 'drunk') p.sleep = 2;
    if (rem <= 1 && g.r.chance(T.sleepy * 0.25)) { p.sleep = 2; p.oversleep = true; } // 寝過ごし予備軍
  }
  function sitAt(g, p, seat) {
    // 目の前で空いた席を取られた（席の前に立っていたプレイヤーの心が削られる）
    if (g.t > 3 && !seat.gift && g.t - seat.freedAt < 5) {
      const bi = bodyIndex(g, (b) => b.seat < 0 && dist2(b.x, b.z, seat.x, seat.fz) < 0.95);
      if (bi >= 0) asPlayer(g, bi, () => hurtMind(g, 8, '目の前で席を取られた'));
    }
    seat.occ = p.id; seat.res = -1; seat.gift = false;
    p.seat = seat.id; p.state = 'seated'; p.x = seat.x; p.z = seat.z; p.ry = seat.side > 0 ? Math.PI : 0;
    releaseSlot(g, p);
    p.prep = -1; p.anim = 'none';
    if (p.sleep === 0) assignSleep(g, p);
    if (p.role === 'hog') hogClaim(g, p);
  }
  function releaseSlot(g, p) { if (p.slot >= 0) { if (g.slots[p.slot].occ === p.id) g.slots[p.slot].occ = -1; p.slot = -1; } }
  function freeSeat(g, seat, by) { seat.occ = -1; seat.res = -1; seat.gift = false; seat.freedAt = g.t; seat.freedBy = by != null ? by : -1; seat.selfBy = -1; if (by !== -1 && by != null) emit(g, { type: 'seatFree', id: seat.id }); if (g.readOn && by != null && by >= 0) mkFreed(g, seat, by); }

  function populateStart(g) {
    const r = g.r;
    const nSeat = g.hard || g.loop ? 30 : 26, nStand = g.hard ? 12 : g.loop ? 14 : 8; // 環状線は最初から混んでいる（2026-11-15・本人）
    const seatOrder = g.seats.map(s => s.id).sort(() => r() - 0.5);
    for (let i = 0; i < nSeat; i++) {
      let type = pickType(g, 1); if (TYPES[type].priority && !g.jiji && type !== 'elderly' || type === 'stroller') type = 'salaryman'; // ベビーカーの親は座らない
      const p = spawn(g, type, 0);
      g.people.push(p); sitAt(g, p, g.seats[seatOrder[i]]);
    }
    for (let i = 0; i < nStand; i++) {
      const p = spawn(g, pickType(g, 1), 0);
      if (g.tutorial) { p.wantSeat = false; p.priority = 0; }
      g.people.push(p); placeStanding(g, p, true);
    }
    g.phase = 'stop'; g.phaseT = C.BOARD + 1.5; g.doorsOpen = true; g.doorSide = 1; g.nextDoorSide = 1;
    g.ann = stationName(g, 0) + '駅。この電車は ' + (g.loop ? (g.loop.len < LOOP_N ? '環状線です。あと ' + g.loop.len + ' 駅で 1 周です。' : '環状線です。12 駅で 1 周します。') : (g.endless ? 'どこまでも' : stationName(g, lastStation(g)) + ' 行き') + 'です。');
  }

  function chooseSlot(g, p, nearX, nearZ, preferFront) {
    let best = -1, bd = 1e9;
    for (let i = 0; i < g.slots.length; i++) {
      const s = g.slots[i];
      if (s.occ >= 0) continue;
      if (bodies(g).some(b => dist2(s.x, s.z, b.x, b.z) < 0.5)) continue;
      let d = dist2(s.x, s.z, nearX, nearZ);
      if (preferFront && s.kind !== 'front') d += 2.5;
      if (!preferFront && s.kind === 'front') d += 0.8;
      d += g.r() * 1.2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function placeStanding(g, p, instant) {
    const si = chooseSlot(g, p, p.x, p.z, p.wantSeat);
    if (si < 0) { p.tx = p.x; p.tz = 0; }
    else { g.slots[si].occ = p.id; p.slot = si; p.tx = g.slots[si].x; p.tz = g.slots[si].z; }
    if (instant) { p.x = p.tx; p.z = p.tz; p.state = 'stand'; }
    else { p.state = 'walk'; p.then = 'stand'; }
  }

  // ---------------------------------------------------------------- 照準
  function headY(p) {
    if (p.bxk === 'animal' && p.dispName === 'サル' && !p.bxDone && (p.state === 'stand' || p.state === 'walk')) return p.h * 0.93 + 0.5; // 🐒 つり革にぶら下がっている（見た目と同じ高さ・game.js の yOff 0.5。2026-12-01）
    if (p.state === 'seated') return p.h * 0.93 - 0.5 - (p.sleep ? 0.06 : 0);
    if (p.state === 'ko') return 0.25;
    return p.h * 0.93;
  }
  function eyeY(g) { return g.player.seat >= 0 ? C.EYE_SIT : C.EYE_STAND; }
  function aimTarget(g, maxD, loose) { // loose：パンチのとき（2026-11-20・アンケート：パンチの判定がよわい）。腰も見る・角度を少し広く
    const pl = g.player;
    const cp = Math.cos(pl.pitch);
    const fx = -Math.sin(pl.yaw) * cp, fy = Math.sin(pl.pitch), fz = -Math.cos(pl.yaw) * cp;
    const ey = eyeY(g);
    let best = -1, bs = 1e9;
    for (const p of g.people) {
      if (p.state === 'gone' || p.state === 'exit' && Math.abs(p.z) > 1.5) continue;
      const hy = headY(p), wide = (loose && isFoe(g, p)) || (p.bxk === 'animal' && !p.bxDone); // 動物は小さいので照準が合う広さを広く（2026-12-01・アンケート：動物を追い払うとき選択肢が出てこない） // 広く当たるのは悪者だけ（2026-12-01・アンケート：間違えて殴っちゃう）
      for (const yy of wide ? [hy - 0.05, hy - 0.45, hy - 0.85] : [hy - 0.05, hy - 0.45]) {
        const dx = p.x - pl.x, dy = yy - ey, dz = p.z - pl.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > maxD || d < 0.05) continue;
        const dot = (dx * fx + dy * fy + dz * fz) / d;
        if (dot <= 0) continue;
        const ang = Math.acos(clamp(dot, -1, 1));
        const allow = wide ? Math.atan(0.4 / d) + 0.09 : Math.atan(0.3 / d) + 0.05;
        if (ang < allow) { const sc = ang / allow + d * 0.05; if (sc < bs) { bs = sc; best = p.id; } }
      }
    }
    if (g.multi) {
      g.players.forEach((P, j) => {
        if (j === g.pi || P.out) return;
        const b = P.pl, hy = b.seat >= 0 ? C.EYE_SIT + 0.05 : C.EYE_STAND + 0.05;
        for (const yy of loose ? [hy - 0.05, hy - 0.45, hy - 0.85] : [hy - 0.05, hy - 0.45]) {
          const dx = b.x - pl.x, dy = yy - ey, dz = b.z - pl.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d > maxD || d < 0.05) continue;
          const dot = (dx * fx + dy * fy + dz * fz) / d;
          if (dot <= 0) continue;
          const ang = Math.acos(clamp(dot, -1, 1)), allow = loose ? Math.atan(0.4 / d) + 0.09 : Math.atan(0.3 / d) + 0.05;
          if (ang < allow) { const sc = ang / allow + d * 0.05; if (sc < bs) { bs = sc; best = PID + j; } }
        }
      });
    }
    return best;
  }
  function person(g, id) { for (const p of g.people) if (p.id === id) return p; return null; }

  // 目撃者による倍率
  function witnessFactor(g) {
    const pl = g.player;
    let n = 0, uc = false;
    for (const p of g.people) {
      if (p.state === 'gone' || p.state === 'exit') continue;
      const d = dist2(p.x, p.z, pl.x, pl.z);
      if (d < 5 && p.sleep === 0 && p.state !== 'ko') n++;
      if (p.undercover && d < 6 && p.sleep === 0) uc = true;
    }
    return { f: uc ? 2 : 1, n, uc }; // まわりの人の数でカルマが増えるのはやめた（2026-11-15・本人）。変装した駅員に見られていたら 2 倍は残す
  }
  // 🚨 強制どかしを変装した駅員（6m 以内）に見られたら、その場で連行（2026-11-15・本人：駅員は少ないし、強制どかしを使う場面も少ないので、まれに起きるくらい）
  function forceCaught(g) {
    const pl = g.player, uc = g.people.find((p) => p.undercover && p.state !== 'gone' && p.state !== 'exit' && p.sleep === 0 && dist2(p.x, p.z, pl.x, pl.z) < 6);
    if (!uc) return false;
    uc.expr = 'angry'; uc.exprT = 6; bubble(g, uc, '駅員です。ちょっと来てもらえますか', 3);
    toast(g, '🚨 変装した駅員に見られていた！', 'bad'); emit(g, { type: 'sfx', name: 'whistle' });
    gameOver(g, 'arrest', { text: '強制どかしを、乗客に変装した駅員に見られて連行された…' });
    return true;
  }
  function addKarma(g, base, why, useWitness) {
    let amt = base;
    if (useWitness !== false) {
      const w = witnessFactor(g);
      amt = base * w.f;
      if (w.uc) toast(g, '…変装した駅員に見られていた！', 'bad');
    }
    if (amt > 0) g.player.good = Math.max(0, (g.player.good || 0) - amt * 0.6); // 悪いことをすると良い人度が下がる
    if (g.newbie && amt > 0 && !g.multi) amt *= 0.6; // はじめのころは連行されにくく
    amt = Math.round(amt);
    const k0 = g.player.karma;
    g.player.karma = Math.min(C.MAX_KARMA, g.player.karma + amt);
    emit(g, { type: 'karma', amount: amt, text: why });
    // 連行が多かったので（2026-11-12：終わり方の 33%）、50 と 80 をこえたときにはっきり知らせる
    if (k0 < 50 && g.player.karma >= 50 && g.player.karma < C.MAX_KARMA) toast(g, '⚠ カルマ ' + Math.round(g.player.karma) + '：100 になると駅員に連行！ 関係ない人は殴らないで', 'warn');
    else if (k0 < 80 && g.player.karma >= 80 && g.player.karma < C.MAX_KARMA) toast(g, '🚨 カルマ ' + Math.round(g.player.karma) + '：あと少しで連行！ 善い行い（席を譲る・落とし物）で減らせる', 'bad');
    return amt;
  }
  // 新バランス（お試し）：座ることの点。コンボやカルマには関係しない
  function bonusPts(g, n, label) {
    const pl = g.player; pl.toku += n; pl.earned += n;
    emit(g, { type: 'points', amount: n, text: label, combo: 1 });
  }
  // スコアだけ増える（徳は増えない・スキルには使えない）：ほかのプレイヤー（CPU も）を KO したとき（2026-11-15・本人）
  const KO_PTS = 150; // 2026-11-15・本人：高めに（60 → 150）
  function scorePts(g, n, label) {
    const pl = g.player; pl.earned += n;
    emit(g, { type: 'points', amount: n, text: label, combo: 1, score: true });
  }
  function deed(g, base, label) {
    const pl = g.player;
    if (g.t - pl.lastDeedT < C.COMBO_WINDOW) pl.combo++; else pl.combo = 1;
    pl.lastDeedT = g.t;
    const mult = Math.min(2.5, 1 + 0.25 * (pl.combo - 1));
    const pts = Math.round(base * mult * (vsEvNow(g, 'good') ? 2 : 1)); // 🙏 たいせんの「善行キャンペーン」の区間は 2 倍
    pl.toku += pts; pl.earned += pts;
    pl.karma = Math.max(0, pl.karma - 5);
    pl.good = Math.min(GOOD_MAX, (pl.good || 0) + GOOD_DEED); // 😇 良い人度（GOOD の項）
    pl.mind = Math.min(C.MAX_MIND, pl.mind + 5); // 「ありがとう」で心も回復
    g.stats.deeds++;
    g.stats.maxCombo = Math.max(g.stats.maxCombo, pl.combo);
    if (!g.stats.bestDeed || pts > g.stats.bestDeed.pts) g.stats.bestDeed = { pts, label };
    emit(g, { type: 'points', amount: pts, text: label, combo: pl.combo });
    emit(g, { type: 'sfx', name: 'coin' });
    return pts;
  }
  // ---------------------------------------------------------------- WARMUP（2026-11-16・本人と桜井流レビュー：思ったより下げる）
  // 半分の人が 2 駅目で倒れていた（立ちっぱなしだと 1 駅で 35〜50 減る）。一人用のたちっぱ線などは、1〜2 駅目を慣らしにする：
  //   立っているときの減りが 2 駅目に着くまで 0.35 倍、2 駅目は 0.7 倍。続けて早く倒れた人（g.ease）は 6 駅目まで さらに 0.75 倍（表には出さない）
  const WARM = [0.35, 0.35, 0.7];
  const WARM_NEW = [0.35, 0.35, 0.5, 0.7, 0.85]; // はじめのころ（g.newbie）は 4 駅目まで慣らし・5 駅目も少しゆるく
  function warmup(g) {
    if (g.multi || g.hard || g.mikiwame || g.bossRush || g.bossTest || g.loop || g.classic) return 1;
    let k = g.station < WARM.length ? WARM[g.station] : 1;
    if (g.newbie) k = Math.min(k, g.station < WARM_NEW.length ? WARM_NEW[g.station] : 1);
    if (g.ease && g.station < 6) k *= 0.75;
    return k;
  }
  function hurt(g, amt, cause, extra) {
    const pl = g.player;
    pl.stamina -= amt; pl.hitFlash = 0.4;
    if (vsOn(g)) { pl.stamina = Math.max(1, pl.stamina); return; } // 🆚 対戦版：乗客に殴られても倒れない（倒れるのはライバルに殴られたときだけ）
    if (pl.stamina <= 0) { pl.stamina = 0; gameOver(g, cause, extra); }
  }
  // 精神ゲージ：人間関係のつらさで減る。度胸が高いと減りにくい。0 で「心が折れた」
  function hurtMind(g, amt, why) {
    const pl = g.player; if (g.over || g.multi && g.pi >= 0 && g.players[g.pi].out) return;
    const a = amt * (1 - 0.04 * ST(g, 'guts'));
    pl.mind = Math.max(0, pl.mind - a);
    if (a >= 1) emit(g, { type: 'mind', amount: -Math.round(a), text: why });
    if (pl.mind <= 0) gameOver(g, 'broken');
  }
  const CAUSES = {
    collapse: { title: '膝が笑った', text: '立ちっぱなしで体力が尽きた…' },
    ko: { title: 'KO負け', text: '絡み屋の反撃で床に沈んだ…' },
    arrest: { title: '駅員に連行', text: 'カルマがたまりすぎて、次の駅で降ろされた…' },
    clear: { title: '終点到着！', text: 'おつかれさまでした' },
    pko: { title: 'トドメを刺された', text: 'ライバルのパンチで床に沈んだ…' },
    broken: { title: '心が折れた', text: 'もう無理…次の駅で降りた' },
    leave: { title: '途中で降りた', text: '' },
  };
  // 練習乗車：体力・精神が 0 になったり連行されそうになっても、回復して続ける（何回「本番なら終わってた」かを数える）
  const SAVE_MSG = { collapse: '膝が笑って倒れてた', ko: 'KO負けしてた', pko: 'KO負けしてた', broken: '心が折れてた', arrest: '駅員に連行されてた' };
  function practiceSave(g, cause) {
    const pl = g.player;
    g.stats.saves = (g.stats.saves || 0) + 1;
    if (cause === 'broken') pl.mind = 50;
    else if (cause === 'arrest') pl.karma = 40;
    else pl.stamina = 50;
    pl.hitFlash = 0.6;
    toast(g, '💥 本番なら「' + (SAVE_MSG[cause] || '終わってた') + '」！（' + g.stats.saves + '回目）…練習なので続行', 'bad');
    emit(g, { type: 'sfx', name: 'hit' }); emit(g, { type: 'shake', amount: 0.8 });
  }
  // オンライン（⚔ 対戦）は脱落なし：倒れたら（膝が笑った・KO・連行・心が折れた）その場でやり直し。スコアは半分から（2026-11-15 まで 0）、徳は 30 から（はじめも徳 30）
  const MP_TOKU = 30;
  // 倒れたら、まず床に倒れる（ほかの人には倒れた姿・本人は床から見る）。MP_DOWN 秒たったらやり直し
  const MP_DOWN = 1.8;
  function mpRespawn(g, cause, extra) {
    const P = g.players[g.pi], pl = P.pl;
    if (pl.seat >= 0) { freeSeat(g, g.seats[pl.seat], -1); pl.seat = -1; }
    if (pl.carrying) { const it = pl.carrying; pl.carrying = null; [it.x, it.z] = aisleClamp(pl.x, pl.z); it.taken = false; it.t0 = g.t; g.items.push(it); }
    pl.fakeSleep = false; pl.mode = null; pl.stagger = 0;
    P.down = true; P.respawnAt = g.t + MP_DOWN;
    P.keepScore = Math.floor(finalScore(g).total / 2); // フレンド戦：倒れたらスコア半分（2026-11-15・本人。前は 0）
    toast(g, '💫 ' + (extra && extra.text ? extra.text : CAUSES[cause].title + '…！') + ' スコア半分（' + P.keepScore + ' 点）・徳 ' + MP_TOKU + ' からやり直し', 'bad');
    emit(g, { type: 'sfx', name: 'hit' }); emit(g, { type: 'shake', amount: 0.8 });
    toOthers(g, { type: 'toast', text: (g.anon ? 'だれか' : P.name) + 'が' + CAUSES[cause].title + '！（スコア半分からやり直し）', kind: 'warn' });
  }
  function mpRespawnNow(g, P) {
    const pl = P.pl;
    if (P.vsKO) { P.vsKO = false; pl.stamina = VS.UP_STAM; pl.hitFlash = 0.6; pl.stagger = 0; P.down = false; P.respawnAt = 0; P.vsInv = g.t + VS.INV_T; P.events.push({ type: 'toast', text: '💪 起き上がった！（' + VS.INV_T + ' 秒は殴られない）', kind: 'info' }); return; } // 🆚 その場で起き上がる（点はそのまま）
    pl.earned = P.keepScore || 0; P.keepScore = 0; pl.toku = MP_TOKU; pl.karma = 0; pl.stamina = C.MAX_STAMINA; pl.mind = C.MAX_MIND; pl.combo = 0; pl.stBase = g.stats.stations;
    pl.hitFlash = 0.6; pl.buffs = {};
    P.down = false; P.respawnAt = 0; P.respawns = (P.respawns || 0) + 1;
  }
  function gameOver(g, cause, extra) {
    if (g.practice && !g.multi && cause !== 'clear') { practiceSave(g, cause); return; }
    if (g.multi && !g.coop && !g.survival && !g.loopRide && cause !== 'clear' && cause !== 'leave' && CAUSES[cause]) { const P = g.players[g.pi]; if (P && !P.out && !P.down) mpRespawn(g, cause, extra); return; }
    if (g.multi) {
      const P = g.players[g.pi]; if (!P || P.out) return;
      P.out = true; P.outT = g.t; P.outStation = g.station; g.outCount = (g.outCount || 0) + 1; P.outOrder = g.outCount;
      P.result = Object.assign({ cause }, CAUSES[cause], extra || {});
      if (g.coop && cause !== 'clear' && cause !== 'leave') { P.down = true; toOthers(g, { type: 'toast', text: '🆘 ' + P.name + ' が倒れた！ そばに行って「復活させる」', kind: 'warn' }); } // 共闘：仲間が復活させられる
      const pl = P.pl;
      if (pl.seat >= 0) { freeSeat(g, g.seats[pl.seat], -1); pl.seat = -1; }
      if (pl.carrying) { const it = pl.carrying; pl.carrying = null; [it.x, it.z] = aisleClamp(pl.x, pl.z); it.taken = false; it.t0 = g.t; g.items.push(it); }
      pl.fakeSleep = false; pl.mode = null;
      emit(g, { type: cause === 'clear' ? 'clear' : 'gameover', cause });
      if (cause !== 'clear') toOthers(g, { type: 'toast', text: P.name + ' が脱落！（' + CAUSES[cause].title + '）', kind: 'warn' });
      return;
    }
    if (g.over) return;
    g.over = true;
    g.result = Object.assign({ cause }, CAUSES[cause], extra || {});
    if (cause !== 'clear') stLogPush(g, true);
    emit(g, { type: cause === 'clear' ? 'clear' : 'gameover', cause });
  }
  function finalScore(g) {
    const res = g.multi ? (g.pi >= 0 ? g.players[g.pi].result : null) : g.result;
    const pl = g.player, clear = res && res.cause === 'clear';
    const stationBonus = (g.stats.stations - (pl.stBase || 0)) * 10; // オンラインでやり直したら、そこからの駅だけ
    const clearBonus = clear ? 300 + Math.round(pl.stamina) : 0;
    const karmaPen = Math.round(pl.karma);
    const total = Math.max(0, pl.earned + stationBonus + clearBonus - karmaPen);
    return { earned: pl.earned, stationBonus, clearBonus, karmaPen, total, title: titleFor(total, pl.karma) };
  }

  // ---------------------------------------------------------------- 移動
  function moveToward(p, tx, tz, sp, dt) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.02) { p.x = tx; p.z = tz; return true; }
    const s = Math.min(d, sp * dt);
    p.x += dx / d * s; p.z += dz / d * s;
    p.ry = Math.atan2(dx, dz);
    p.walkPhase += dt * sp * 6;
    return d - s < 0.02;
  }
  function aisleClamp(x, z) {
    x = clamp(x, X_MIN, X_MAX);
    let zm = 0.82;
    for (const d of DOORS) if (Math.abs(x - d) < 0.62) zm = 1.3;
    return [x, clamp(z, -zm, zm)];
  }
  // 🚉 ホームスタート（PLAT・2026-11-15・本人）：プレイヤーはホームから、来た電車に乗り込む。pl.plat のあいだはホームの上（ドアが開いていればドアから車内へ）
  const PLAT_IN = 1.45, PLAT_OUT = 3.4;
  function bodyClamp(g, pl, x, z) {
    if (!pl.plat) return aisleClamp(x, z);
    const sd = g.doorSide || 1; x = clamp(x, X_MIN, X_MAX); let zs = z * sd;
    const atDoor = g.doorsOpen && DOORS.some((d) => Math.abs(x - d) < 0.62);
    if (zs < PLAT_IN) { if (atDoor && zs < 1.15) { pl.plat = false; return aisleClamp(x, z); } if (!atDoor) zs = PLAT_IN; }
    return [x, Math.min(zs, PLAT_OUT) * sd];
  }
  function platBoardAll(g) { // ドアが閉まる：まだホームにいる人は駆け込む
    for (const b of g.multi ? g.players.filter((P) => !P.out && !P.away).map((P) => P.pl) : [g.player]) if (b.plat) { b.plat = false; b.z = (g.doorSide || 1) * 0.9; b.x = nearestDoor(b.x); }
  }
  // 🚨 駅員に通報（REPORT・2026-11-15・本人）：ほかのプレイヤー（CPU も）に殴られたら、REPORT_T 秒以内にドア横の非常通報ボタンで通報 → 殴った人はその場で連行（1 回だけ）
  //   何度も殴られるのを防ぐため。通報させないには、弱っている（体力が少ない）ときを狙ってトドメを刺す
  const REPORT_T = 20;
  function sosSpot(g, pl) { for (const d of DOORS) for (const side of [-1, 1]) if (dist2(pl.x, pl.z, d + 0.75, side * 1.1) < 0.55 && Math.abs(pl.z) > 0.8) return [d + 0.75, side * 1.1]; return null; }
  function reportPrompt(g) {
    const pl = g.player; if (vsOn(g) || !g.multi || g.coop || pl.seat >= 0 || !pl.hitBy || g.t - pl.hitBy.t > REPORT_T || !sosSpot(g, pl)) return null;
    return { act: 'report', label: '🚨 駅員に通報（殴った人を連行・あと ' + Math.ceil(REPORT_T - (g.t - pl.hitBy.t)) + ' 秒）' };
  }
  function doReport(g) {
    const pl = g.player, me = g.pi, h = pl.hitBy; if (!h) return; pl.hitBy = null;
    const T = g.players[h.i];
    emit(g, { type: 'sfx', name: 'buzzer' });
    if (!T || T.out || T.away) { toast(g, '🚨 通報した…けど、殴った人はもういなかった', 'info'); return; }
    g.stats.reports = (g.stats.reports || 0) + 1;
    toast(g, '🚨 通報した！ 殴ったのは ' + T.name + ' だった。駅員に連行！', 'good');
    setCtx(g, h.i); emit(g, { type: 'sfx', name: 'whistle' }); gameOver(g, 'arrest', { text: '殴った相手に通報されて、駅員に連行された…', by: g.players[me].name }); setCtx(g, me);
  }
  function nearestDoor(x) { let b = DOORS[0]; for (const d of DOORS) if (Math.abs(d - x) < Math.abs(b - x)) b = d; return b; }


  // ================================================================ 🆚 対戦版（2026-12-15・本人：善も悪も自由・両方で争う）
  //   悪いこと：乗客の財布をスる（点が大きい）。近くでこちらを向いていたライバルには「見られる」
  //   通報：駅に止まっているあいだに 1 回。スった人を当てたら大きく得をして、スった人は大きく損（連行）。外れたら少し損
  //   良いこと（席を譲る・落とし物を届ける など）は今のスワリタイのまま
  const VS = { STEAL: 40, CAUGHT: 120, REP_OK: 60, REP_NG: 30, WIT_D: 8, WIT_ANG: 1.05, SEE_T: 10, OPEN_T: 150,
    NPC_D: 3, NPC_P: 0.15, NPC_MAX: 0.6, PLANT_D: 1.3, HINT_P: 0.6, CLUE_OK: 0.8, HIT: 8, KO_AT: 20, KO_RATE: 0.2, KO_MAX: 80, DOWN_T: 5, UP_STAM: 60, INV_T: 3, STAM_FLOOR: 40,
    PHOTO: 30, CAM_D: 10, BOUNTY: 50, BOUNTY_GAP: 60, DARK_T: 7, CCTV_P: 0.5 };
  // 🆚 ライバルを殴る（2026-12-15・本人：体力があってライバルを倒せても楽しい・倒れても脱落せずその場で 5 秒後に復帰）
  //   1 発 −8（傘は 3 倍）。体力 20 以下でもう一発で KO：相手の点の 20%（最大 80）をうばう。相手は 5 秒倒れて、その場で起き上がる（体力 60・3 秒は殴られない）
  //   殴るのは悪いこと：見た人と殴られた本人は、駅で通報できる
  function vsHitPlayer(g, j, mul, thrown) {
    const me = g.pi, A = g.players[me], T = g.players[j], tp = T.pl;
    if (T.vsInv > g.t) { toast(g, '💪 ' + T.name + ' は起き上がったばかり（まだ殴れない）', 'info'); return; }
    emit(g, { type: 'sfx', name: thrown ? 'hit' : 'punch' }); emit(g, { type: 'hitPlayer', i: j });
    T.stats.hitByP = (T.stats.hitByP || 0) + 1;
    const dis = vsDis(g), who = dis ? '👴 お年寄り（だれかの変装？）' : A.name;
    vsCrime(g, 'ライバルを殴った', j);
    if (!dis) { tp.vsKnow = tp.vsKnow || {}; tp.vsKnow[me] = g.t; } // 殴られた本人は、だれに殴られたか分かる（変装中は分からない）
    if (tp.stamina <= VS.KO_AT) {
      const take = Math.min(VS.KO_MAX, Math.floor(tp.earned * VS.KO_RATE));
      tp.earned -= take; A.pko++;
      if (take > 0) scorePts(g, take, '👊 ' + T.name + ' を KO（点をうばった）');
      vsBountyGet(g, j, 'KO');
      toast(g, '👊 ' + T.name + ' を KO！ ' + (take > 0 ? take + ' 点うばった' : 'でも相手は点を持っていなかった…'), 'warn');
      emit(g, { type: 'sfx', name: 'ko' }); emit(g, { type: 'koFx', pi: j, big: 0, fin: 0 });
      if (tp.seat >= 0) { freeSeat(g, g.seats[tp.seat], -1); tp.seat = -1; }
      if (tp.carrying) { const it = tp.carrying; tp.carrying = null; [it.x, it.z] = aisleClamp(tp.x, tp.z); it.taken = false; it.t0 = g.t; g.items.push(it); } // 持っていた物は落とす（傘もうばえる）
      tp.mode = null; tp.stagger = 0; tp.stamina = 1;
      T.down = true; T.vsKO = true; T.respawnAt = g.t + VS.DOWN_T;
      if (!dis) tp.vsGrudge = { j: me, t: g.t }; // 😤 KO した人をうらむ
      T.events.push({ type: 'points', amount: -take, text: '💫 KO された', combo: 1, score: true });
      T.events.push({ type: 'toast', text: '💫 ' + who + ' に KO された！（−' + take + '）' + VS.DOWN_T + ' 秒後にその場で起き上がる' + (dis ? '' : '。駅で通報できる'), kind: 'bad' });
      T.events.push({ type: 'shake', amount: 1.2 });
      vsSay(g, j, 'ko'); g.vsSayT = -99; vsSay(g, me, 'koed');
      g.players.forEach((Q, k) => { if (k !== me && k !== j) Q.events.push({ type: 'toast', text: '💥 ' + (dis ? 'お年寄り' : g.anon ? 'だれか' : A.name) + ' が ' + T.name + ' を KO した！', kind: 'info' }); });
      return;
    }
    const dmg = Math.round(VS.HIT * mul);
    tp.stamina = Math.max(1, tp.stamina - dmg); tp.stagger = 0.5; tp.hitFlash = 0.4;
    toast(g, '👊 ' + T.name + ' を殴った（体力 ' + Math.round(tp.stamina) + '）' + (tp.stamina <= VS.KO_AT ? '　あと 1 発で KO！' : ''), 'warn');
    T.events.push({ type: 'toast', text: (thrown ? '🎯 ' + who + ' に物をぶつけられた！' : '👊 ' + who + ' に殴られた！') + ' 体力−' + dmg + (tp.stamina <= VS.KO_AT ? '　⚠ あと 1 発で KO（座ると回復）' : ''), kind: 'bad' });
    T.events.push({ type: 'shake', amount: 1 }); T.events.push({ type: 'sfx', name: 'hit' });
  }
  function vsOn(g) { return !!(g && g.vs && g.loop && g.multi && !g.coop); } // 🆚 たいせんモードだけ（環状線・オンラインはそのまま・2026-12-16 にスワリタイへ組みこんだ）
  // 🆚 2 人対戦（2026-12-15・本人）：見ている人が相手しかいないので、通報は「証拠」があるときだけ当たる
  //   証拠＝自分で見た・自分が殴られた・近くの乗客が見ていて駅で教えてくれた（VS.NPC_P × 近くの乗客の数・最大 VS.NPC_MAX）
  function vsDuo(g) { return vsOn(g) && g.players.length <= 2; }
  const vsKnows = (g, me, c) => c.pub || (c.phs && c.phs.includes(me)) ? true : c.dis ? (c.w.includes(me) || c.vic === me) && vsDisNow(g, c.by) : c.kind === 'スリ' || c.kind === 'なすりつけ' ? (c.w.includes(me) || c.told) : (!vsDuo(g) || c.w.includes(me) || c.vic === me || c.told); // 👛 スリは見た人だけ（見ていない人は、かばんの財布でしか当てられない・2026-12-16）
  // 👴 変装中の悪いことは、見た人（殴られた人）が、まだ変装しているうちに「そのお年寄り」を通報すれば当たる（2026-12-15・本人：変装が安全すぎたので）
  const vsDisNow = (g, j) => { const Q = g.players[j]; return !!(Q && Q.pl.buffs && Q.pl.buffs.disguise > 0); };
  // 👴 変装（2026-12-15・本人）：変装中の悪いことは、見られても「お年寄りがやった」になる。変装がとけたら、もう通報されない
  const vsDis = (g) => !!(g.player.buffs && g.player.buffs.disguise > 0);
  const vsWhat = (kind) => kind === 'なすりつけ' ? '財布をだれかのかばんにこっそり入れる' : kind === 'スリ' ? '財布をスる' : kind === '乗客を殴った' ? '乗客を殴る' : kind === 'ライバルを殴った' ? 'ライバルを殴る' : '乗客に物をぶつける';
  function angTo(a, bx, bz) { let d = Math.atan2(-(bx - a.x), -(bz - a.z)) - a.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); }
  // j から見て、(x, z) の出来事が見えるか（近くて、そちらを向いている。ホームにいる人・倒れている人は見えない）
  function vsSees(g, j, x, z) {
    const Q = g.players[j]; if (!Q || Q.out || Q.down || Q.away || Q.pl.plat || vsDarkNow(g)) return false; // 💡 停電中はだれにも見えない
    return dist2(Q.pl.x, Q.pl.z, x, z) < VS.WIT_D && angTo(Q.pl, x, z) < VS.WIT_ANG;
  }
  function vsWatched(g, i) { const b = g.players[i].pl; if (b.buffs && b.buffs.shadow > 0) return false; return g.players.some((Q, j) => j !== i && vsSees(g, j, b.x, b.z)); }
  function vsPocketPrompt(g, ap, apd) {
    if (!vsOn(g) || g.phase !== 'travel' || g.pi < 0) return null;
    const pl = g.player; if (pl.seat >= 0 || pl.plat || !ap || apd > 1.3) return null;
    if (ap.vsRobbed || !(ap.state === 'stand' || ap.state === 'seated' || ap.state === 'walk') || ap.type === 'stroller') return null;
    if (vsBagKnown(pl).length) return null; // 👛 かばんに入る財布は 1 つまで（先に逃げきるか、なすりつける）
    { const P = g.players[g.pi]; if (P && P.cpu && P.pl.vsWant !== ap.id) return null; } // CPU は、ねらった人だけスる（ほかの動きのアクションでうっかりスらない）
    return { act: 'pocket', label: '🫳 財布をスる（次の駅を出るまで持てば +' + VS.STEAL + '）', id: ap.id };
  }
  function vsPocket(g, id) {
    const p = person(g, id), me = g.pi, pl = g.player; if (!p || p.vsRobbed) return;
    p.vsRobbed = { by: me, t: g.t };
    pl.vsPick = 0.6; pl.vsWant = 0; // 手をのばす見た目（game.js）
    (pl.vsBag = pl.vsBag || []).push({ p: id, by: me, t: g.t, t0: g.t, known: true, v: VS.STEAL * (vsEvNow(g, 'pay') ? 2 : 1) }); // 💸 給料日の区間は 2 倍 // 👛 点はすぐには入らない：次の駅を出発するまで持っていれば +STEAL（2026-12-16・本人：なすりつけ）
    g.stats.vsSteal = (g.stats.vsSteal || 0) + 1;
    emit(g, { type: 'sfx', name: 'coin' });
    const w = vsCrime(g, 'スリ');
    toast(g, (w.length ? '🫳 スった！ …だれかに見られたかも。' : '🫳 スった！ だれにも見られていない…はず。') + '次の駅を出発するまで持っていれば +' + pl.vsBag[pl.vsBag.length - 1].v + (vsEvNow(g, 'pay') ? '（💸 給料日で 2 倍）' : '') + '（かばんを調べられたら −' + VS.CAUGHT + '）。だれかのかばんにこっそり入れることもできる', w.length ? 'warn' : 'good');
  }
  // 👛 なすりつけ（2026-12-16・本人）：かばんの財布を、近くの人（ライバルでも乗客でも）のかばんにこっそり入れる
  //   ライバルに入れると、その人が通報されたとき当たる（相手は 6 割くらいで気づく）。乗客に入れると、財布は消えるだけ（点は入らない）。
  //   どちらに入れたかは、入れた人にも分からない（ライバルは乗客にまぎれているので）。入れるところを見られたら、それも悪いこと
  const vsBagKnown = (pl) => (pl.vsBag || []).filter((w) => w.known);
  function vsPlantPrompt(g, aimId, ap, apd) {
    if (!vsOn(g) || g.pi < 0) return null;
    const pl = g.player; if (pl.seat >= 0 || pl.plat || !vsBagKnown(pl).length) return null;
    let id = -1;
    if (aimId >= PID) { const j = aimId - PID, T = g.players[j]; if (T && j !== g.pi && !T.out && !T.down && !T.away && !T.pl.plat && dist2(T.pl.x, T.pl.z, pl.x, pl.z) < VS.PLANT_D) id = aimId; }
    else if (ap && apd < VS.PLANT_D && (ap.state === 'stand' || ap.state === 'seated' || ap.state === 'walk')) id = ap.id;
    return id < 0 ? null : { act: 'plant', label: '👛 財布をこっそり入れる（なすりつけ）', id };
  }
  function vsPlant(g, tid) {
    const pl = g.player, me = g.pi, bag = vsBagKnown(pl); if (!bag.length) return;
    const w = bag.find((x) => x.by === me) || bag[0]; pl.vsBag.splice(pl.vsBag.indexOf(w), 1);
    const j = tid >= PID ? tid - PID : -1, T = j >= 0 ? g.players[j] : null;
    pl.vsPick = 0.6; g.stats.vsPlant = (g.stats.vsPlant || 0) + 1;
    vsMark(g, w, 'plant');
    emit(g, { type: 'sfx', name: 'pick' });
    vsCrime(g, 'なすりつけ', j >= 0 ? j : null);
    if (T) {
      const known = g.r() < VS.HINT_P;
      (T.pl.vsBag = T.pl.vsBag || []).push({ p: w.p, by: w.by, t: g.t, t0: w.t0, known, pb: me, v: w.v });
      if (known) vsSay(g, j, 'heavy');
      if (known) T.events.push({ type: 'toast', text: '🎒 …あれ？ かばんが少し重い。だれかに財布を入れられた！？　このままだと、かばんを調べられたら −' + VS.CAUGHT + '。だれかにこっそり入れ返せる', kind: 'bad' });
    }
    toast(g, '👛 財布を、その人のかばんにこっそり入れた（ライバルだったかは分からない）', 'warn');
  }
  // 悪いことの記録：近くで向いていたライバルは「見た」（頭の上に 👀・駅で通報できる）。見た人の番号を返す
  function vsCrime(g, kind, vic) {
    const me = g.pi, pl = g.player, w = [], dis = vsDis(g), sh = !!(pl.buffs && pl.buffs.shadow > 0), ph = [];
    g.players.forEach((Q, j) => { // 📸 スマホで撮っている人には写る（向き・変装・気配・停電に関係なく。正体も分かる）
      if (j === me || Q.out || Q.down || Q.pl.plat || !(Q.pl.buffs && Q.pl.buffs.cam > 0) || dist2(Q.pl.x, Q.pl.z, pl.x, pl.z) >= VS.CAM_D) return;
      ph.push(j); Q.pl.vsSeen = Q.pl.vsSeen || {}; Q.pl.vsSeen[me] = g.t + VS.SEE_T * 2; Q.pl.vsKnow = Q.pl.vsKnow || {}; Q.pl.vsKnow[me] = g.t;
      Q.events.push({ type: 'toast', text: '📸 撮った！ ' + g.players[me].name + ' が' + vsWhat(kind) + 'ところ' + (dis ? '（お年寄りに変装していた！）' : '') + '。頭の上の 👀 の人を、停車中に通報すれば当たる（+' + VS.PHOTO + '）', kind: 'warn' });
    });
    g.players.forEach((Q, j) => {
      if (sh || j === me || j === vic || ph.includes(j) || !vsSees(g, j, pl.x, pl.z)) return; // 🕶 気配を消しているあいだは、だれにも見られない
      w.push(j); if (g.r() < 0.5) vsSay(g, j, 'saw');
      if (dis) { Q.pl.vsSeen = Q.pl.vsSeen || {}; Q.pl.vsSeen[me] = g.t + VS.SEE_T; Q.events.push({ type: 'toast', text: '👀 今、お年寄りが' + vsWhat(kind) + 'のを見た！ …だれかの変装？ 変装がとける前に、停車中にそのお年寄りを通報すれば当たる', kind: 'warn' }); return; } // 👴 変装中：だれがやったか分からない（頭の上の 👀 で、どのお年寄りかは分かる）
      Q.pl.vsSeen = Q.pl.vsSeen || {}; Q.pl.vsSeen[me] = g.t + VS.SEE_T;
      Q.pl.vsKnow = Q.pl.vsKnow || {}; Q.pl.vsKnow[me] = g.t;
      Q.events.push({ type: 'toast', text: '👀 今、だれかが' + vsWhat(kind) + 'のを見た！（頭の上の 👀 の人。駅で通報できる）', kind: 'warn' });
    });
    let npc = -1;
    if (vsDuo(g) && !dis && !sh && !vsDarkNow(g)) { // 2 人対戦：近くの乗客が見ていたかも（駅に着いたら教えてくれる）
      const near = g.people.filter((q) => (q.state === 'stand' || q.state === 'seated') && !q.sleep && dist2(q.x, q.z, pl.x, pl.z) < VS.NPC_D);
      if (near.length && g.r() < Math.min(VS.NPC_MAX, VS.NPC_P * near.length)) npc = near[Math.floor(g.r() * near.length)].id;
    }
    const cam = vsEvNow(g, 'cctv') && g.r() < VS.CCTV_P; // 📹 防犯カメラの区間：半分くらい写る（次の駅でみんなに知らされる）
    (g.vsCrimes = g.vsCrimes || []).push({ by: me, t: g.t, st: g.station, x: pl.x, z: pl.z, kind, w, caught: false, vic: vic == null ? -1 : vic, npc, told: false, dis, ph: g.phase, phs: ph, cam }); // ph は停車中か走行中・phs は 📸 で撮った人
    return w;
  }
  const vsOpen = (g, j, me) => (g.vsCrimes || []).filter((c) => c.by === j && !c.caught && g.t - c.t < VS.OPEN_T && (me == null || vsKnows(g, me, c)));
  function vsCanReport(g) { return vsOn(g) && g.pi >= 0 && g.phase === 'stop' && !g.player.plat && g.player.vsRepSt !== g.station; }
  // 通報：tid は照準の番号（乗客の id か PID + 何人目か）
  function vsReport(g, tid) {
    if (!vsCanReport(g)) return;
    const pl = g.player, me = g.pi; if (tid == null || tid < 0) { toast(g, '🚨 通報する人に照準を合わせてね', 'info'); return; }
    pl.vsRepSt = g.station;
    emit(g, { type: 'sfx', name: 'buzzer' });
    const j = tid >= PID ? tid - PID : -1, T = j >= 0 ? g.players[j] : null, open = T && j !== me ? vsOpen(g, j, me) : [];
    const bag = T && j !== me ? (T.pl.vsBag || []) : []; // 👛 かばんに財布があれば、見ていなくても当たる（なすりつけられた財布でも）
    g.stats.vsRep = (g.stats.vsRep || 0) + 1;
    if (!open.length && !bag.length) {
      vsSay(g, me, 'repNg');
      pl.earned = Math.max(0, pl.earned - VS.REP_NG);
      emit(g, { type: 'points', amount: -VS.REP_NG, text: '🚨 通報が外れた', combo: 1, score: true });
      const any = T && j !== me ? vsOpen(g, j) : [], noProof = any.length > 0; // やっていたが証拠がない（2 人対戦・変装がとけた）
      const ap = j < 0 ? person(g, tid) : null;
      toast(g, noProof ? (any.every((c) => c.dis) ? '🚨 通報した…けど、だれがやったか分からない（変装中の悪いことは、変装しているうちに通報しないと当たらない・−' + VS.REP_NG + '）' : '🚨 通報した…けど、かばんに財布はなかった（見ていない悪いことは、財布を持っているときだけ当たる・−' + VS.REP_NG + '）')
        : ap && ap.type === 'elderly' ? '🚨 通報した…けど、本物のお年寄りだった！「なんですか、いきなり…」（−' + VS.REP_NG + '）' : '🚨 通報した…けど、その人は何もしていなかった（−' + VS.REP_NG + '）', 'bad');
      if (ap && ap.type === 'elderly') { ap.expr = 'angry'; ap.exprT = 3; bubble(g, ap, 'なんですか、いきなり…', 2.2); }
      return;
    }
    for (const c of open) c.caught = true;
    const framed = bag.length > 0 && !open.length && bag.every((w) => w.by !== j); // なすりつけられた財布だけで捕まった
    vsSay(g, me, 'repOk'); g.vsSayT = -99; vsSay(g, j, framed ? 'framed' : 'caught');
    for (const w of bag) if (w.by !== j) vsMark(g, w, 'frameOk', j); // なすりつけた財布で、ほかの人が捕まった
    if (bag.length) { for (const c of g.vsCrimes || []) if (c.by === j && c.kind === 'スリ' && !c.caught && bag.some((w) => w.by === j)) c.caught = true; T.pl.vsBag = []; }
    const unmask = vsDisNow(g, j) && (open.some((c) => c.dis) || bag.length > 0);
    if (unmask) { delete T.pl.buffs.disguise; g.players.forEach((Q) => Q.events.push({ type: 'toast', text: '👴➡😱 あのお年寄りは変装だった！ 正体は ' + T.name, kind: 'warn' })); } // 変装をはがす
    g.stats.vsRepOk = (g.stats.vsRepOk || 0) + 1;
    scorePts(g, VS.REP_OK, '🚨 通報が当たった');
    if (open.some((c) => c.phs && c.phs.includes(me))) scorePts(g, VS.PHOTO, '📸 写真が決め手'); // スマホで撮った悪いことで当てた
    vsBountyGet(g, j, '通報');
    const tp = T.pl, lost = Math.min(tp.earned, VS.CAUGHT); tp.earned -= lost;
    T.stats.vsCaught = (T.stats.vsCaught || 0) + 1;
    tp.vsGrudge = { j: me, t: g.t }; // 😤 通報した人をうらむ（CPU は仕返しをねらう）
    for (const Q of g.players) if (Q.pl.vsKnow) delete Q.pl.vsKnow[j];
    T.events.push({ type: 'points', amount: -lost, text: '🚓 通報されて連行', combo: 1, score: true });
    T.events.push({ type: 'toast', text: framed ? '😱 ' + g.players[me].name + ' に通報された！ かばんから知らない財布が…！ だれかになすりつけられていた（連行 −' + lost + '）' : '🚓 ' + g.players[me].name + ' に通報された！ ' + (bag.length ? 'かばんから財布が出てきて' : '悪いことがばれて') + '連行（−' + lost + '）', kind: 'bad' });
    emit(g, { type: 'sfx', name: 'whistle' });
    g.players.forEach((Q, k) => { if (k !== j) Q.events.push({ type: 'toast', text: '🚨 ' + g.players[me].name + ' の通報が当たった！ ' + (bag.length ? T.name + ' のかばんから財布が出てきた（連行）' : '犯人は ' + T.name + ' だった（連行）'), kind: k === me ? 'good' : 'info' }); });
  }
  // 駅に着いた：スられた乗客が気づく（どの辺りでスられたかの手がかり）
  function vsArrive(g) {
    for (const c of g.vsCrimes || []) { // 📹 防犯カメラの映像：写っていた悪いことを、みんなに知らせる（変装していても正体が分かる）
      if (!c.cam || c.camTold || c.caught) continue;
      c.camTold = true; c.pub = true; const P = g.players[c.by];
      g.players.forEach((Q, k) => { if (k === c.by) return; Q.pl.vsSeen = Q.pl.vsSeen || {}; Q.pl.vsSeen[c.by] = g.t + VS.SEE_T * 2; Q.pl.vsKnow = Q.pl.vsKnow || {}; Q.pl.vsKnow[c.by] = g.t; });
      P.events.push({ type: 'toast', text: '📹 しまった…防犯カメラに' + vsWhat(c.kind) + 'ところが写っていた！ みんなに通報されるかも', kind: 'bad' });
      g.players.forEach((Q, k) => { if (k !== c.by) Q.events.push({ type: 'toast', text: '📹 防犯カメラの映像：' + P.name + ' が' + vsWhat(c.kind) + 'ところが写っていた！' + (c.dis ? '（お年寄りに変装していた）' : '') + '　頭の上の 👀 の人を通報すれば当たる', kind: 'warn' }); });
    }
    if (vsDuo(g)) for (const c of g.vsCrimes || []) { // 2 人対戦：見ていた乗客が教えてくれる
      if (c.npc < 0 || c.told || c.caught) continue;
      c.told = true; const q = person(g, c.npc); if (q && q.state !== 'gone') bubble(g, q, '👉 さっき、あの人が…！', 3);
      const what = vsWhat(c.kind);
      g.players.forEach((Q, k) => {
        if (k === c.by) { Q.events.push({ type: 'toast', text: '😰 ' + what + 'ところを乗客に見られていた…（通報されるかも）', kind: 'bad' }); return; }
        Q.pl.vsKnow = Q.pl.vsKnow || {}; Q.pl.vsKnow[c.by] = g.t;
        Q.events.push({ type: 'toast', text: '👉 乗客「ライバルが' + what + 'のを見ました！」　🚨 停車中に通報できる', kind: 'warn' });
      });
    }
    for (const p of g.people) {
      if (!p.vsRobbed || p.vsNoticed || p.state === 'gone') continue;
      p.vsNoticed = true;
      const c = (g.vsCrimes || []).find((x) => x.kind === 'スリ' && x.by === p.vsRobbed.by && x.t === p.vsRobbed.t), clue = vsClue(g, p.vsRobbed.by, c && c.dis);
      (g.vsClues = g.vsClues || []).push({ st: g.station, by: p.vsRobbed.by, tr: clue });
      { const cs = g.players.map((Q, k) => k).filter((k) => k !== p.vsRobbed.by && g.players[k].cpu); if (cs.length && g.r() < 0.6) vsSay(g, cs[Math.floor(g.r() * cs.length)], 'clue', { c: clue }); }
      if (p.state !== 'exit') bubble(g, p, '財布がない！', 2.5);
      g.worldEvents.push({ type: 'toast', text: '😱「財布がない！」' + (p.x < -3 ? '（車両の前のほう）' : p.x > 3 ? '（車両のうしろのほう）' : '（車両のまんなか）') + '「そういえば、' + clue + 'が近くにいた気がする…」　🚨 かばんに財布を持っている人を通報すれば当たる', kind: 'warn' });
    }
  }
  // 🔎 あいまいな手がかり（2026-12-16・本人）：スられた乗客は、犯人の見た目を 1 つだけ覚えている（ときどき覚えちがい）。
  //   ライバルは乗客にまぎれているので、同じ見た目の乗客もいる。見た目は game.js と同じ vsLook で決まる
  const LOOK_TOP = { '#e6e6e2': '白', '#1b1b1d': '黒', '#d983a6': 'ピンク', '#7fbfe0': '水色', '#6c7078': '灰色', '#7a5534': '茶色', '#1f2a44': '紺', '#2f5fae': '青', '#3e7a48': '緑' };
  const LOOK_HAIR = { long: '髪の長い', bob: 'ボブの', pony: 'ポニーテールの', bun: 'おだんご頭の', short: '短い髪の', side: '横分けの', buzz: '坊主頭の' };
  function vsLookGen(h0) { // game.js の plLook と同じ並び（乱数の使い方を変えないこと）
    let h = h0 >>> 0; const R = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }, pk = (a) => a[Math.floor(R() * a.length)];
    const female = R() < 0.45, tops = female ? ['#e6e6e2', '#1b1b1d', '#d983a6', '#7fbfe0', '#6c7078', '#7a5534'] : ['#1f2a44', '#1b1b1d', '#6c7078', '#2f5fae', '#3e7a48', '#e6e6e2'];
    return { female, type: female ? 'ol' : 'salaryman', h: female ? 1.52 + R() * 0.15 : 1.64 + R() * 0.18, look: { top: pk(tops), bottom: pk(['#1f2a44', '#1b1b1d', '#22252c', '#3a3f4a']), skin: pk(['#f1c9a5', '#e8b88f', '#d9a27a', '#f5d6bc', '#e3b394']), hair: pk(['#1d1612', '#2b2018', '#3a2a1e', '#5a3d25']), hairStyle: female ? pk(['long', 'bob', 'pony', 'bun']) : pk(['short', 'short', 'side', 'buzz']), glasses: R() < 0.25, mask: R() < 0.1, bag: R() < 0.5, tie: !female && R() < 0.6 ? pk(['#8a2a2a', '#2a3f8a', '#3a6a3a', '#777']) : null, topName: '' } };
  }
  function vsLook(g, i) { const P = g.players[i]; return vsLookGen(((g ? g.seed : 1) ^ (((P && P.rid) || 0) * 7919 + i * 104729)) >>> 0); }
  function vsTraits(L) {
    const k = L.look, out = [L.female ? '女の人' : '男の人', LOOK_TOP[k.top] + 'の服の人', LOOK_HAIR[k.hairStyle] + '人'];
    if (k.glasses) out.push('メガネの人'); if (k.mask) out.push('マスクの人'); if (k.bag) out.push('かばんを持った人'); if (k.tie) out.push('ネクタイの人');
    return out;
  }
  function vsClue(g, by, dis) {
    if (dis) return '杖をついたお年寄り';
    const T = vsTraits(vsLook(g, by));
    if (g.r() < VS.CLUE_OK) return T[Math.floor(g.r() * T.length)];
    const W = vsTraits(vsLookGen((g.r() * 4294967296) >>> 0)).filter((t) => !T.includes(t)); // 覚えちがい（本当の犯人とはちがう見た目）
    return W.length ? W[Math.floor(g.r() * W.length)] : T[0];
  }
  // 👛 駅を出発したとき：スった財布を持ったまま逃げきった人に +STEAL。なすりつけられた財布は、かばんに残る
  function vsDepart(g) {
    withEach(g, (pl) => {
      const mine = (pl.vsBag || []).filter((w) => w.by === g.pi); if (!mine.length) return;
      pl.vsBag = pl.vsBag.filter((w) => w.by !== g.pi);
      for (const w of mine) vsMark(g, w, 'esc');
      const v = mine.reduce((n, w) => n + (w.v || VS.STEAL), 0);
      scorePts(g, v, '👛 財布を持ったまま逃げきった');
      toast(g, '👛 逃げきった！ +' + v, 'good');
    });
    vsEvStart(g);
    vsBountySet(g);
    { // 出発のとき：トップの人にひとこと・降りそうな人の話
      const sc = g.players.map((Q, k) => [k, Q.pl.earned]).sort((a, b) => b[1] - a[1]), cs = g.players.map((Q, k) => k).filter((k) => g.players[k].cpu && k !== sc[0][0]);
      if (cs.length && sc[0][1] >= 80 && g.r() < 0.4) vsSay(g, cs[Math.floor(g.r() * cs.length)], 'lead', { n: g.players[sc[0][0]].name });
      else if (cs.length && g.r() < 0.25) vsSay(g, cs[Math.floor(g.r() * cs.length)], 'seat');
    }
    if (g.station + 1 === lastStation(g)) g.worldEvents.push({ type: 'toast', text: '🧳 次は終点。終点では持ち物検査！ かばんに財布があると没収（1 つ −' + VS.STEAL + '）。いらない財布は、だれかのかばんへ…', kind: 'warn' });
  }
  // 🧳 終点の持ち物検査：かばんに残った財布（なすりつけられたものも）は 1 つ −STEAL
  function vsEnd(g) {
    withEach(g, (pl) => {
      const n = (pl.vsBag || []).length; if (!n) return;
      const lost = Math.min(pl.earned, pl.vsBag.reduce((m, w) => m + (w.v || VS.STEAL), 0)), fr = pl.vsBag.some((w) => w.by !== g.pi); pl.earned -= lost;
      for (const w of pl.vsBag) vsMark(g, w, 'conf', g.pi); pl.vsBag = [];
      emit(g, { type: 'points', amount: -lost, text: '🧳 持ち物検査で没収', combo: 1, score: true });
      vsSay(g, g.pi, 'end'); g.vsSayT = -99;
      toast(g, '🧳 終点の持ち物検査：かばんから財布が ' + n + ' つ出てきた（−' + lost + '）' + (fr ? '　だれかになすりつけられていた…' : ''), 'bad');
    });
  }
  // 🚃 区間イベント（2026-12-16）：2〜5 駅目へ向かう 4 つの区間に、4 つのイベントを 1 つずつ（順番は試合ごとにくじ）。
  //   毎回ちがう区間になって、「いまは悪いことをする時？ 良いことをする時？」を読む。出発のときにみんなに知らせる
  const VS_EV = {
    dark: { icon: '💡', name: 'トンネルで停電', desc: 'とちゅうで ' + VS.DARK_T + ' 秒、車内が真っ暗になる。暗いあいだの悪いことは、だれにも見られない（📸 スマホには写る）' },
    cctv: { icon: '📹', name: '防犯カメラ作動中', desc: 'この区間の悪いことは、半分くらいカメラに写る。次の駅で、写っていた人がみんなに知らされる' },
    pay: { icon: '💸', name: '給料日', desc: '乗客の財布が分厚い。この区間にスった財布は 2 倍（逃げきると +' + VS.STEAL * 2 + '）' },
    good: { icon: '🙏', name: '善行キャンペーン', desc: 'この区間の良いこと（席を譲る・落とし物を届ける など）の点が 2 倍' },
  };
  const VS_EV_FROM = 1; // 1 駅目を出たあとから 4 区間
  const vsEvNow = (g, k) => !!(vsOn(g) && g.vsEv && g.phase === 'travel' && g.vsEv.st === g.station && (!k || g.vsEv.k === k));
  const vsDarkNow = (g) => vsEvNow(g, 'dark') && g.phaseT >= g.vsEv.at && g.phaseT < g.vsEv.at + VS.DARK_T;
  function vsEvStart(g) {
    if (!g.vsEvPlan) { const ks = Object.keys(VS_EV); for (let i = ks.length - 1; i > 0; i--) { const j = Math.floor(g.r() * (i + 1)); [ks[i], ks[j]] = [ks[j], ks[i]]; } g.vsEvPlan = ks; }
    const k = g.vsEvPlan[g.station - VS_EV_FROM];
    g.vsEv = k ? { k, st: g.station, at: k === 'dark' ? C.T_TRAVEL * (0.3 + g.r() * 0.3) : 0, on: false } : null;
    if (!k) return;
    const E = VS_EV[k];
    g.worldEvents.push({ type: 'toast', text: '🚃 この区間は ' + E.icon + ' ' + E.name + '！ ' + E.desc, kind: 'warn' });
    emit(g, { type: 'sfx', name: 'chime' });
  }
  function vsEvTick(g) { // 停電のはじまりと終わりを知らせる（世界のほうで 1 回）
    if (!vsEvNow(g, 'dark')) return;
    const on = vsDarkNow(g); if (on === g.vsEv.on) return; g.vsEv.on = on;
    g.worldEvents.push(on ? { type: 'toast', text: '💡 停電！ 真っ暗で、だれにも見られない（' + VS.DARK_T + ' 秒）', kind: 'warn' } : { type: 'toast', text: '💡 明かりがついた', kind: 'info' });
    emit(g, { type: 'sfx', name: on ? 'brake' : 'chime' });
  }
  // 📰 指名手配（2026-12-16）：出発のとき、2 位に BOUNTY_GAP 点以上の差をつけたトップは「指名手配」。見た目の特徴が 1 つ知らされ、
  //   通報が当たるか KO すると賞金 +BOUNTY（ひとり勝ちを止める・逆転のねらい）。次の出発で決めなおす。終点の前はなし
  function vsBountySet(g) {
    g.vsBounty = null;
    if (g.station + 1 >= lastStation(g) || g.players.length < 2) return;
    const sc = g.players.map((Q, k) => [k, Q.pl.earned]).filter(([k]) => !g.players[k].out).sort((a, b) => b[1] - a[1]);
    if (sc.length < 2 || sc[0][1] - sc[1][1] < VS.BOUNTY_GAP) return;
    const j = sc[0][0], T = vsTraits(vsLook(g, j)), tr = T[1 + Math.floor(g.r() * (T.length - 1))]; // 男女だけは分かりやすすぎるので、服・髪・持ち物から
    g.vsBounty = { j, tr, st: g.station };
    (g.vsClues = g.vsClues || []).push({ st: g.station + 1, by: j, tr, bty: 1 }); // CPU も手がかりとして使う
    const P = g.players[j];
    P.events.push({ type: 'toast', text: '📰 あなたは指名手配された！（トップ・特徴「' + tr + '」）　通報が当たるか KO されると、相手に賞金 +' + VS.BOUNTY, kind: 'bad' });
    g.players.forEach((Q, k) => { if (k !== j) Q.events.push({ type: 'toast', text: '📰 指名手配：トップの ' + P.name + '（特徴「' + tr + '」）。通報を当てるか KO すると賞金 +' + VS.BOUNTY, kind: 'warn' }); });
    vsSay(g, j, 'wanted');
  }
  function vsBountyGet(g, j, how) {
    const B = g.vsBounty; if (!B || B.j !== j || g.pi === j) return;
    g.vsBounty = null;
    scorePts(g, VS.BOUNTY, '📰 指名手配の賞金（' + how + '）');
    g.players.forEach((Q, k) => Q.events.push({ type: 'toast', text: '📰 ' + g.players[g.pi].name + ' が指名手配の ' + g.players[j].name + ' を' + (how === 'KO' ? '倒した' : '捕まえた') + '！ 賞金 +' + VS.BOUNTY, kind: k === g.pi ? 'good' : 'info' }));
  }
  // 🕵 ネタばらし（2026-12-16・本人：CPU と遊んでも楽しく）：試合のあと、だれが何をしていたかを全部見せる（だまされた実感・次は見ぬこう）
  //   スった財布のその後（res）：esc 逃げきり・plant だれかに入れた・conf 終点で没収・frameOk 入れた財布で別の人が捕まった
  function vsMark(g, w, res, who) {
    const c = (g.vsCrimes || []).find((x) => x.kind === 'スリ' && x.by === w.by && x.t === (w.t0 != null ? w.t0 : w.t));
    if (c && !(c.res === 'frameOk' || c.res === 'conf' && res === 'plant')) { c.res = res; if (who != null) c.who = who; }
  }
  function vsLog(g) { return (g.vsCrimes || []).map((c) => ({ st: c.st, ph: c.ph, by: c.by, kind: c.kind, vic: c.vic, caught: !!c.caught, res: c.res || '', who: c.who == null ? -1 : c.who, nw: c.w.length, dis: !!c.dis, cam: !!c.pub, nph: (c.phs || []).length })); }
  function vsRecap(log, me, names) {
    const nm = (k) => k === me ? 'あなた' : names[k] || '？', M = [];
    for (const c of log || []) { // 続けて殴ったものは 1 行に（「3 発」）
      const p = M[M.length - 1];
      if (p && c.kind === 'ライバルを殴った' && p.kind === c.kind && p.by === c.by && p.vic === c.vic && p.st === c.st && p.ph === c.ph && p.dis === c.dis) { p.n = (p.n || 1) + 1; p.caught = p.caught || c.caught; p.nw = Math.max(p.nw, c.nw); }
      else M.push(Object.assign({}, c));
    }
    return M.map((c) => {
      const when = c.ph === 'stop' ? c.st + ' 駅目（停車中）' : (c.st + 1) + ' 駅目の手前';
      let t = nm(c.by) + (c.dis ? '（👴 変装中）' : '') + ' が';
      if (c.kind === 'スリ') t += '乗客の財布をスった' + (c.caught ? ' → 🚓 通報されて捕まった' : c.res === 'esc' ? ' → 👛 逃げきった（+' + VS.STEAL + '）' : c.res === 'plant' ? ' → 👛 だれかのかばんへ' : c.res === 'frameOk' ? ' → 😈 入れた財布で ' + nm(c.who) + ' が捕まった' : c.res === 'conf' ? ' → 🧳 終点で ' + nm(c.who) + ' のかばんから没収' : '');
      else if (c.kind === 'なすりつけ') t += (c.vic >= 0 ? (c.vic === me ? '😱 あなた' : nm(c.vic)) + 'のかばんに' : '乗客のかばんに') + '財布をこっそり入れた';
      else if (c.kind === 'ライバルを殴った') t += (c.vic === me ? 'あなた' : nm(c.vic)) + 'を殴った' + (c.n > 1 ? '（' + c.n + ' 発）' : '');
      else t += vsWhat(c.kind).replace(/る$/, 'った').replace('ぶつけった', 'ぶつけた');
      if (c.kind !== 'スリ' && c.caught) t += ' → 🚓 捕まった';
      if (c.cam) t += '（📹 防犯カメラに写っていた）'; else if (c.nph) t += '（📸 スマホで撮られていた）';
      if (c.by !== me && c.nw === 0 && !c.nph && !c.cam && !c.caught) t += '（だれも見ていなかった）';
      return { when, t, mine: c.by === me, me: c.vic === me || c.who === me };
    });
  }
  // 😤 CPU のねらい（2026-12-16・本人：CPU がプレイヤーをねらってくる）：通報した人・KO した人（90 秒）か、点がいちばん多い人
  function vsPrey(g, i) {
    const P = g.players[i], gr = P.pl.vsGrudge, ok = (j) => j !== i && g.players[j] && !g.players[j].out && !g.players[j].away && !g.players[j].pl.plat;
    if (gr && g.t - gr.t < 90 && ok(gr.j)) return { j: gr.j, why: 'grudge' };
    let b = -1, bs = 40; g.players.forEach((Q, j) => { if (ok(j) && Q.pl.earned > bs && Q.pl.earned > P.pl.earned) { bs = Q.pl.earned; b = j; } });
    return b >= 0 ? { j: b, why: 'lead' } : null;
  }
  // 👂 気配（2026-12-16・本人）：CPU が人のプレイヤーのすぐ近くで悪いことをしようとしているのに、その人が見ていないときは「ごそごそ」と知らせる
  function vsNoise(g, i, text) {
    const pl = g.players[i].pl;
    g.players.forEach((Q, k) => {
      if (k === i || Q.cpu || Q.out || Q.down || Q.away) return;
      if (dist2(Q.pl.x, Q.pl.z, pl.x, pl.z) > 3.2 || vsSees(g, k, pl.x, pl.z) || g.t - (Q.pl.vsNoiseT || -99) < 14) return;
      Q.pl.vsNoiseT = g.t; Q.events.push({ type: 'toast', text, kind: 'warn' });
    });
  }
  // 💬 CPU がしゃべる（2026-12-16・本人：CPU と遊んでも楽しく）：出来事への反応を一言。名前は出るが、どの乗客かは分からない（体の上には出さない）
  //   性格（i % 3）：0 まじめ・1 ふつう・2 ワル。同じ CPU は 9 秒・全体で 4 秒あける
  const VS_SAY = {
    caught: [['すみません…出来心でした…', 'うわっ、バレた！', 'チッ…見てやがったか'], ['申し訳ありません…', 'え、なんで分かったの！？', '覚えてろよ…']],
    framed: [['えっ、私のかばんに財布が！？ 知りません！', 'ちょ、ちょっと待って、それ私のじゃない！', 'ハメやがったな…！ だれだ！']],
    repOk: [['やっぱりあなたでしたか', 'ほら、言ったとおり！', 'へへ、見逃さねえよ']],
    repNg: [['あれ…ちがいました？ すみません…', 'あれ？ ちがった…', 'チッ、ハズレかよ']],
    saw: [['…今、何か見てしまいました', 'あっ、今だれか何かした！', 'おいおい、今の見たぞ']],
    clue: [['{c}…気をつけて見ておきます', '{c}かぁ…どこだろう', '{c}ねえ…ちょっと探すか']],
    ko: [['うう…ひどいです…', 'いててて…', 'てめえ…覚えてろよ']],
    koed: [['正当防衛です！', 'ごめん、つい！', 'ふっ、甘いな']],
    heavy: [['…あれ？ かばんが重い気がします', 'ん？ かばん、なんか重くない？', '…だれか、オレのかばんに何か入れたな？']],
    lead: [['{n}さん、ちょっと稼ぎすぎでは…？', '{n}さん、点とりすぎじゃない？', 'おい {n}、調子乗んなよ']],
    seat: [['次の駅で、だれか降りそうですね', '降りそうな人、どこかな…', '次の席はオレのもんだ']],
    revenge: [['{n}さん、さっきのお返しです…', '{n}、さっきはよくもやったな…', 'おい {n}、借りは返すぜ']],
    end: [['そんな…財布なんて知りません！', 'え、財布！？ なんで！？', 'クソッ、最後に押しつけられた！']],
    wanted: [['指名手配…！？ 私、良いことしかしてません！', 'えっ、オレが手配犯！？', 'へっ、捕まえられるもんならな']],
  };
  function vsSay(g, i, key, v) {
    const P = g.players[i]; if (!P || !P.cpu || !vsOn(g) || P.out) return;
    if (g.t - (P.saidT || -99) < 9 || g.t - (g.vsSayT || -99) < 4) return; // 気配・ネタの知らせと重ならないよう少しあけた（2026-12-16）
    const L = VS_SAY[key]; if (!L) return; const row = L[Math.floor(g.r() * L.length)];
    let t = row[i % 3] || row[0]; for (const k in v || {}) t = t.split('{' + k + '}').join(v[k]);
    P.saidT = g.vsSayT = g.t;
    g.players.forEach((Q) => Q.events.push({ type: 'toast', text: '💬 ' + P.name + '「' + t + '」', kind: 'info' }));
  }
  // 🕵 怪しいくせ（2026-12-16・本人：CPU と遊んでも楽しく）：悪いことの直前に、まわりをキョロキョロ見回す（体が左右に向く・照準のカードに「👀 キョロキョロ」）。
  //   よく見ていれば「今からやる」と読める。乗客やまじめな CPU も、たまに意味なくキョロキョロする（決めつけられないように）
  function vsSusStep(g, i, inp, mem, len) {
    if (!mem.susEnd) mem.susEnd = g.t + len;
    if (g.t >= mem.susEnd) return false;
    const pl = g.players[i].pl; pl.vsSus = g.t + 2.5;
    inp.yaw = (inp.yaw != null ? inp.yaw : pl.yaw) + Math.sin(g.t * 4.5 + i) * 1.2; inp.mz = 0; inp.mx = 0;
    return true;
  }
  // 👛 CPU のなすりつけ：見られた・入れられた・次が終点・ときどき（大胆な CPU ほどライバルに入れる）
  function vsBotPlant(g, i, inp, mem) {
    const P = g.players[i], pl = P.pl, bag = vsBagKnown(pl);
    if (!bag.length || pl.seat >= 0 || pl.plat || P.leaving) { mem.plTgt = null; return false; }
    if (mem.plSt !== g.station + (g.phase === 'travel' ? 0.5 : 0)) { mem.plSt = g.station + (g.phase === 'travel' ? 0.5 : 0); mem.plRand = g.r() < 0.1 + mem.vsBad * 0.2; }
    const seen = (g.vsCrimes || []).some((c) => c.by === i && c.kind === 'スリ' && !c.caught && c.w.length);
    const need = (g.phase === 'travel' && g.station + 1 >= lastStation(g)) || bag.some((w) => w.by !== i) || seen || (g.phase === 'travel' && g.phaseT > C.T_TRAVEL - 20 && mem.plRand);
    if (!need) { mem.plTgt = null; return false; }
    const pos = (t) => t == null ? null : t >= PID ? (() => { const Q = g.players[t - PID]; return Q && !Q.out && !Q.down && !Q.pl.plat ? Q.pl : null; })() : (() => { const q = person(g, t); return q && (q.state === 'stand' || q.state === 'seated') ? q : null; })();
    if (!pos(mem.plTgt)) {
      mem.plTgt = null; mem.susEnd = 0; let bd = 9;
      const pv = vsPrey(g, i); // 😤 うらんでいる人・トップの人のかばんをねらう（遠くても歩いていく）
      if (pv && g.r() < (pv.why === 'grudge' ? 0.85 : 0.35 + mem.vsBad * 0.4)) { const Q = g.players[pv.j]; if (!Q.down && dist2(Q.pl.x, Q.pl.z, pl.x, pl.z) < 14) { mem.plTgt = PID + pv.j; if (pv.why === 'grudge') vsSay(g, i, 'revenge', { n: Q.name }); } }
      if (mem.plTgt == null && g.r() < 0.3 + mem.vsBad * 0.6) g.players.forEach((Q, j) => { if (j === i || Q.out || Q.down || Q.pl.plat) return; const d = dist2(Q.pl.x, Q.pl.z, pl.x, pl.z); if (d < bd) { bd = d; mem.plTgt = PID + j; } });
      if (mem.plTgt == null) { bd = 6; for (const q of g.people) { if (!(q.state === 'stand' || q.state === 'seated')) continue; const d = dist2(q.x, q.z, pl.x, pl.z); if (d < bd) { bd = d; mem.plTgt = q.id; } } }
      if (mem.plTgt == null) return false;
    }
    const T = pos(mem.plTgt), dx = T.x - pl.x, dz = T.z - pl.z, d = Math.hypot(dx, dz);
    inp.yaw = Math.atan2(-dx, -dz); inp.pitch = mem.plTgt >= PID ? -0.1 : T.state === 'seated' ? -0.45 : -0.15;
    if (d > 0.9) { inp.mz = d > 3 ? 0.85 : 0.6; return true; }
    if (mem.plTgt >= PID && d < 2.5) vsNoise(g, i, '🎒 …すぐうしろで、だれかがごそごそしている。かばんに気をつけて！');
    if (vsSusStep(g, i, inp, mem, 0.8 + g.r() * 0.8)) return true; // 🕵 入れる前にもキョロキョロ
    if (g.prompt && g.prompt.act === 'plant' && g.prompt.id === mem.plTgt) { inp.action = true; mem.plTgt = null; mem.susEnd = 0; }
    return true;
  }
  // CPU のライバル：悪いことをするか・通報するか（性格 vsBad で変わる）
  function vsBot(g, i, inp, mem) {
    const P = g.players[i], pl = P.pl, pr = g.prompt;
    if (mem.vsBad == null) mem.vsBad = [0.25, 0.6, 0.9][i % 3];
    if (g.phase === 'stop' && vsCanReport(g)) { // 見た人がいれば通報（少し考えてから）
      const k = Object.keys(pl.vsKnow || {}).map(Number).concat(g.players.map((Q, j) => j).filter((j) => j !== i && vsDisNow(g, j))).find((j) => vsOpen(g, j, i).length); // 見た相手・いま変装しているライバル
      if (k != null) { if (!mem.repT) mem.repT = g.t + 1.5 + g.r() * 3; if (g.t > mem.repT) { mem.repT = 0; inp.vsRep = PID + k; return true; } }
      else if (mem.clueSt !== g.station && (g.vsClues || []).some((c) => c.st === g.station && c.by !== i)) { // 🔎 手がかりに合うライバルを通報する（合う人が少ないほど思い切る）
        mem.clueSt = g.station; mem.clueTgt = -1;
        const cl = g.vsClues.filter((c) => c.st === g.station && c.by !== i), tr = cl[Math.floor(g.r() * cl.length)].tr;
        const cand = g.players.map((Q, j) => j).filter((j) => j !== i && !g.players[j].out && (tr === '杖をついたお年寄り' ? vsDisNow(g, j) : vsTraits(vsLook(g, j)).includes(tr)));
        if (cand.length && g.r() < (cand.length === 1 ? 0.5 : 0.25)) { mem.clueTgt = cand[Math.floor(g.r() * cand.length)]; mem.repT = g.t + 2 + g.r() * 4; }
      } else if (mem.clueTgt >= 0 && mem.clueSt === g.station) { if (g.t > mem.repT) { const k2 = mem.clueTgt; mem.clueTgt = -1; inp.vsRep = PID + k2; return true; } }
      else if (!vsDuo(g) && g.r() < 0.0008) { const q = g.people[Math.floor(g.r() * g.people.length)]; if (q) { inp.vsRep = q.id; return true; } } // ときどき当てずっぽうで通報する（ミス）
    }
    if (vsBotPlant(g, i, inp, mem)) return true;
    if (g.phase === 'travel' && mem.fkSt !== g.station) { mem.fkSt = g.station; mem.fkT = g.r() < 0.2 ? g.t + 4 + g.r() * 25 : -1; } // ときどき意味なくキョロキョロ（フェイク）
    if (mem.fkT > 0 && g.t > mem.fkT && g.t < mem.fkT + 2 && pl.seat < 0) { pl.vsSus = g.t + 2.5; inp.yaw = pl.yaw + Math.sin(g.t * 4.5 + i) * 0.08; return true; }
    if (g.phase === 'travel' && mem.camSt !== g.station) { mem.camSt = g.station; mem.camT = g.r() < 0.45 - mem.vsBad * 0.3 ? g.t + 4 + g.r() * 30 : -1; } // 📸 まじめな CPU ほど、ときどき録画する
    if (mem.camT > 0 && g.t > mem.camT && g.phase === 'travel') { mem.camT = -1; const k = SKILLS.findIndex((x) => x.key === 'cam'); if (!(pl.buffs && pl.buffs.cam) && pl.toku >= skillCost(g, k) + 10) { inp.skill = k; return true; } }
    if (g.phase === 'travel' && pl.seat >= 0 && mem.vsBad >= 0.6 && mem.vsGo && g.t > mem.vsT && g.prompt && g.prompt.act === 'stand') { inp.action = true; return true; } // 大胆な CPU は、座っていても立ち上がってスりに行く
    if (g.phase !== 'travel' || pl.seat >= 0 || pl.plat || P.leaving) return false;
    if (vsDarkNow(g) && mem.darkSt !== g.station) { mem.darkSt = g.station; if (g.r() < mem.vsBad) { mem.vsGo = true; mem.vsT = g.t; } } // 💡 停電はチャンス（大胆な CPU ほど）
    if ((mem.vsGo && g.t > mem.vsT - 1 || mem.vsFight && g.t > mem.vsFT - 1) && !(pl.buffs && (pl.buffs.disguise || pl.buffs.shadow)) && !vsDarkNow(g) && mem.vsDisSt !== g.station) { // 👴 悪いことの前に変装・🕶 気配を消す（徳があれば・駅に 1 回まで考える）
      mem.vsDisSt = g.station; const r = g.r(), k = SKILLS.findIndex((x) => x.key === 'disguise'), k2 = SKILLS.findIndex((x) => x.key === 'shadow');
      if (r < 0.45 && pl.toku >= skillCost(g, k)) { inp.skill = k; return true; }
      if (r < 0.75 && pl.toku >= skillCost(g, k2)) { inp.skill = k2; mem.vsT = Math.min(mem.vsT, g.t + 1); mem.vsFT = Math.min(mem.vsFT, g.t + 1); return true; }
    }
    if (mem.vsFSt !== g.station) { const pv = vsPrey(g, i); mem.vsFSt = g.station; mem.vsFight = g.r() < mem.vsBad * 0.5 + (pv && pv.why === 'grudge' ? 0.4 : 0); mem.vsFT = g.t + 5 + g.r() * 20; mem.vsFTgt = pv && g.r() < (pv.why === 'grudge' ? 0.9 : 0.5) ? pv.j : -1; } // 🆚 ライバルを殴りに行く（大胆な CPU ほど）
    if (mem.vsFight && g.t > mem.vsFT && pl.stamina > 30) {
      let T = null, td = 4;
      const fok = (Q, j) => !(j === i || Q.out || Q.down || Q.away || Q.pl.plat || Q.pl.seat >= 0 || Q.vsInv > g.t);
      { const Q = g.players[mem.vsFTgt]; if (Q && fok(Q, mem.vsFTgt) && dist2(Q.pl.x, Q.pl.z, pl.x, pl.z) < 12) { T = Q; td = dist2(Q.pl.x, Q.pl.z, pl.x, pl.z); } } // 😤 ねらった相手のところへ歩いていく
      if (!T) g.players.forEach((Q, j) => { if (!fok(Q, j)) return; const d = dist2(Q.pl.x, Q.pl.z, pl.x, pl.z); if (d < td) { td = d; T = Q; } });
      if (T && !(vsWatched(g, i) && mem.vsBad < 0.85 && T.pl.stamina > VS.KO_AT)) {
        const dx = T.pl.x - pl.x, dz = T.pl.z - pl.z;
        inp.yaw = Math.atan2(-dx, -dz); inp.pitch = Math.atan2(C.EYE_STAND - 0.3 - eyeY(g), Math.max(0.3, td));
        if (td > 1.1) { inp.mz = 0.8; if (td < 3) vsNoise(g, i, '⚠ だれかが、こっちへずんずん近づいてくる…！'); } else if (pl.punchCD <= 0) { inp.punch = true; if (T.pl.stamina <= VS.KO_AT) mem.vsFight = g.r() < mem.vsBad * 0.3; }
        return true;
      }
    }
    if (mem.vsSt !== g.station) { mem.vsSt = g.station; mem.vsGo = g.r() < Math.min(0.95, mem.vsBad * (vsEvNow(g, 'cctv') ? 0.5 : 1) + (vsEvNow(g, 'pay') ? 0.25 : 0)); mem.vsT = g.t + 10 + g.r() * 14; mem.vsTgt = -1; } // 📹 カメラの区間は控えめ・💸 給料日は張りきる
    if (!mem.vsGo || g.t < mem.vsT) return false;
    let T = person(g, mem.vsTgt);
    if (!T || T.vsRobbed || T.state === 'gone' || T.state === 'exit') {
      let bd = 6; T = null;
      for (const q of g.people) { if (q.vsRobbed || !(q.state === 'stand' || q.state === 'seated')) continue; const d = dist2(q.x, q.z, pl.x, pl.z); if (d < bd) { bd = d; T = q; } }
      if (!T) return false; mem.vsTgt = T.id; mem.susEnd = 0; mem.vsTry = 0; pl.vsWant = 0;
    }
    const dx = T.x - pl.x, dz = T.z - pl.z, d = Math.hypot(dx, dz);
    inp.yaw = Math.atan2(-dx, -dz); inp.pitch = T.state === 'seated' ? -0.45 : -0.15;
    if (d > 0.9) { inp.mz = 0.6; return true; }
    if (vsSusStep(g, i, inp, mem, 1.5 + g.r() * 1.5)) { vsNoise(g, i, '👂 近くで、だれかがキョロキョロしている気配…（見ていればスるところを見つけられるかも）'); return true; } // 🕵 スる前にキョロキョロ（怪しいくせ）
    pl.vsWant = T.id;
    if (!mem.vsTry) mem.vsTry = g.t;
    if (g.t - mem.vsTry > 12) { mem.vsTgt = -1; mem.vsTry = 0; mem.susEnd = 0; pl.vsWant = 0; return true; } // 12 秒スれなければ、ほかの人をねらう
    if (vsPocketPrompt(g, T, d)) { // CPU は照準を使わずに、ねらった人を直接スる（満員だと照準がとなりの人に当たって、ずっとスれなかった・2026-12-16）
      if (vsWatched(g, i) && mem.vsBad < 0.85 && g.r() > 0.02) { mem.susEnd = 0; return true; } // 見られていそうなら待つ（大胆な CPU は気にしない）。待ったら、やる前にもう一度キョロキョロ
      inp.vsPocket = T.id; mem.susEnd = 0; mem.vsTry = 0; mem.vsGo = g.r() < mem.vsBad * 0.3; mem.vsT = g.t + 15; return true;
    }
    return true;
  }

  // ---------------------------------------------------------------- プレイヤー行動
  function computePrompt(g) {
    const pl = g.player;
    const aimId = g.aim, ap = aimId >= 0 ? person(g, aimId) : null;
    const apd = ap ? dist2(ap.x, ap.z, pl.x, pl.z) : 99;
    if (g.over) return null;
    { const rv = revivePrompt(g); if (rv) return rv; }
    { const rp = reportPrompt(g); if (rp) return rp; }
    if (g.multi && !g.coop && aimId >= PID && (pl.mode === 'force' || pl.mode === 'brainwash')) { // ⚔ 座っているほかのプレイヤー（CPU も）にも、洗脳ビーム・強制どかし（2026-11-15・本人）
      const j = aimId - PID, T = g.players[j];
      if (T && j !== g.pi && !T.out && !T.down && T.pl.seat >= 0) {
        const d = dist2(T.pl.x, T.pl.z, pl.x, pl.z);
        if (pl.mode === 'brainwash' && d < 6) return { act: 'brainwashP', label: '洗脳ビーム発射', id: aimId };
        if (pl.mode === 'force' && d < 1.7 && pl.seat < 0) return { act: 'forceP', label: '無理やりどかす', id: aimId };
      }
    }
    if (pl.mode === 'brainwash' && ap && ap.state === 'seated' && apd < 6) return { act: 'brainwash', label: '洗脳ビーム発射', id: ap.id };
    if (pl.mode === 'force' && ap && ap.state === 'seated' && apd < 1.7 && pl.seat < 0) return { act: 'force', label: '無理やりどかす', id: ap.id };
    if (pl.seat >= 0) {
      { const sp = seatPrompt(g, ap); if (sp && (sp.act === 'trip' || !priorityNear(g, true))) return sp; } // 足をかけるがいちばん先。ほかは席を譲るのあと
      // オンライン：お年寄りに変装したプレイヤー（見た目はお年寄り）。譲ると、あとで「プレイヤーだった！」
      if (g.multi && aimId >= PID) { const j = aimId - PID, T = g.players[j]; if (T && j !== g.pi && !T.out && !T.down && T.pl.buffs.disguise && T.pl.seat < 0 && dist2(T.pl.x, T.pl.z, pl.x, pl.z) < 2.2) return { act: 'giveP', label: 'お年寄りに席を譲る', id: aimId }; }
      const pr = priorityNear(g, true); // 次の駅で降りる人にも譲れる（前に来ているのに「立ち上がる」になっていた・2026-12-16・アンケート）
      if (pl.carrying && ap && ap !== pr && apd < 1.8 && ap.state !== 'ko' && !(WARN_ROLES[ap.role] && !ap.warned)) return { act: 'deliver', label: pl.carrying.name + 'を渡す', id: ap.id };
      if (pr) return { act: 'give', label: TYPES[pr.type].name === '???' ? '席を譲る（？）' : TYPES[pr.type].name + 'に席を譲る', id: pr.id };
      { const sp = seatPrompt(g, ap); if (sp) return sp; }
      if (ap && ap.role === 'caller' && !ap.hushed && apd < 2.2) return { act: 'hush', label: '「電話は静かに…」と注意する', id: ap.id };
      { const wp = warnPrompt(g, ap, apd, true); if (wp) return wp; }
      { const wp = wrongWarnPrompt(g, ap, apd); if (wp) return wp; }
      { const bp = babyPrompt(g, ap, apd); if (bp) return bp; }
      if (g.mikiwame) return null; // 見極め線：一度座ったら、お年寄りに譲るまで立てない（立って座ってのくり返しで点を稼げないように）
      return { act: 'stand', label: '立ち上がる' };
    }
    // 落とし物を持っていても、注意・座るなどは先に出す（渡すのは、ほかにすることがないとき）
    if (pl.carrying && atOpenDoor(g)) return { act: 'staff', label: '駅員に' + pl.carrying.name + 'を届ける' };
    if (speakerNear(g)) return { act: 'speaker', label: '🔊 スピーカーを壊す（パンチでもOK）' };
    if (ap && ap.role === 'caller' && !ap.hushed && apd < 2.0 && ap.state !== 'ko') return { act: 'hush', label: '「電話は静かに…」と注意する', id: ap.id };
    { const wp = warnPrompt(g, ap, apd, false); if (wp) return wp; }
    { const bp = babyPrompt(g, ap, apd); if (bp) return bp; }
    if (ap && ap.type === 'sick' && (ap.state === 'stand' || ap.state === 'walk') && ap.role !== 'faked' && !ap.checked && apd < 1.8) return { act: 'expose', label: '「…仮病じゃない？」と指摘する', id: ap.id };
    { const sp = stealPrompt(g, aimId); if (sp) return sp; }
    { const vp = vsPlantPrompt(g, aimId, ap, apd) || vsPocketPrompt(g, ap, apd); if (vp) return vp; }
    for (const it of g.items) if (!it.taken && dist2(it.x, it.z, pl.x, pl.z) < (isVeg(it) ? 1.3 : 1.15) && (!pl.carrying || isVeg(it)) && !(it.dropBy === g.pi && g.t - it.dropT < 4)) return { act: 'pick', label: it.name + 'を拾う', id: it.id };
    for (const s of g.seats) if (s.hog && !pl.plat && dist2(s.x, s.fz, pl.x, pl.z) < 0.95) {
      const q = person(g, s.hog); if (!q) continue;
      if (q.hogKind === 'bag' && pl.pitch < -0.45) return { act: 'throw', label: '👜 かばんをぶん投げて座る（カルマ+）', id: s.id };
      if (!q.asked) return { act: 'ask', label: q.hogKind === 'bag' ? '「かばん、どけてもらえますか？」と頼む' : '「詰めてもらえますか？」と頼む', id: s.id };
    }
    if (pl.carrying && pl.pitch < -0.55 && !(ap && apd < 1.8 && ap.state !== 'ko')) return { act: 'putdown', label: pl.carrying.name + 'をそこに置く' };
    const fs = pl.plat ? null : nearestFreeSeat(g); // ホームにいるあいだは座れない（ホームの縁から壁ごしに車内の席に座れていた：2026-11-16・本人）
    if (fs) return { act: 'sit', label: fs.pri ? '優先席に座る' : '座る', id: fs.id };
    if (pl.carrying && ap && apd < 1.8 && ap.state !== 'ko') return { act: 'deliver', label: pl.carrying.name + 'を渡す', id: ap.id };
    if (g.runner && g.runner.active && !g.runner.held) {
      if (Math.abs(pl.x - g.runner.door) < 0.75 && Math.sign(pl.z) === g.doorSide && Math.abs(pl.z) > 0.9) return { act: 'door', label: 'ドアを押さえる' };
    }
    for (const d of DOORS) for (const side of [-1, 1]) {
      if (dist2(pl.x, pl.z, d + 0.75, side * 1.1) < 0.55 && Math.abs(pl.z) > 0.8) return { act: 'sos', label: g.chikan && g.chikan.stage === 'active' ? '非常通報ボタン（絡み屋を通報）' : '非常通報ボタン（いたずら厳禁）' };
    }
    { const wp = wrongWarnPrompt(g, ap, apd); if (wp) return wp; }
    return null;
  }
  // 停車中で、開いているドアの近くにいる（駅員に届けられる）
  function atOpenDoor(g) {
    const pl = g.player;
    if (g.phase !== 'stop' || !g.doorsOpen || pl.seat >= 0) return false;
    const d = nearestDoor(pl.x);
    return Math.abs(pl.x - d) < 0.95 && Math.sign(pl.z || 1) === g.doorSide && Math.abs(pl.z) > 0.55;
  }
  // ---------------------------------------------------------------- 👶 BABY：ベビーカーの赤ちゃんに手を振る（2026-11-15・本人）
  //   12 駅に 1 回くらいしか来ない（strollerAt）。赤ちゃんが笑うのは 1 回だけで、いちばん先に笑わせた人のカルマが全部消える（争奪戦）
  //   手を振っても笑うのは 4 割くらい。笑わなかったら、その人は BABY_CD 秒あける（ほかの人はすぐ振れる）
  const BABY_P = 0.4, BABY_CD = 6;
  const babyKey = (g) => (g.multi ? g.pi : 0);
  function babyPrompt(g, ap, apd) {
    if (!ap || ap.type !== 'stroller' || ap.babyDone || apd > 3 || ap.state === 'ko' || ap.state === 'exit' || ap.state === 'gone') return null;
    const cd = (ap.babyCD && ap.babyCD[babyKey(g)]) || 0;
    return { act: 'wave', label: cd > g.t ? '👋 赤ちゃんに手を振る（' + Math.ceil(cd - g.t) + '秒）' : '👋 赤ちゃんに手を振る（笑えばカルマ全回復）', id: ap.id };
  }
  function waveBaby(g, p) {
    const pl = g.player, k0 = babyKey(g); p.babyCD = p.babyCD || {};
    if (p.babyDone) return;
    if ((p.babyCD[k0] || 0) > g.t) { toast(g, '👶 赤ちゃんはそっぽを向いている…（' + Math.ceil(p.babyCD[k0] - g.t) + '秒）', 'info'); return; }
    p.babyN = (p.babyN || 0) + 1; pl.waveT = 1.2;
    emit(g, { type: 'wave' });
    if (g.r() < BABY_P) {
      p.babyT = g.t + 3.2; p.babyDone = true; g.stats.babySmile = (g.stats.babySmile || 0) + 1;
      const k = pl.karma; pl.karma = 0; pl.mind = Math.min(C.MAX_MIND, pl.mind + 4);
      bubble(g, p, g.r() < 0.5 ? 'あら、笑った！ ありがとうございます' : 'よかったねぇ〜、バイバイって', 2.2);
      toast(g, '👶 キャッキャ！ 赤ちゃんが笑った！ ' + (k >= 1 ? 'カルマが全部消えた（-' + Math.round(k) + '）' : '（カルマはもともと 0）'), 'good');
      toOthers(g, { type: 'toast', text: '👶 ' + (g.multi ? g.players[g.pi].name : '') + ' が赤ちゃんを笑わせた（カルマ全回復）', kind: 'info' });
      emit(g, { type: 'sfx', name: 'clear' });
    } else {
      p.babyCD[k0] = g.t + BABY_CD;
      p.babyStare = g.t + 2.5;
      toast(g, '👶 …じーっ（真顔だった。' + BABY_CD + '秒後にもう一回）', 'info');
    }
  }
  // soon：次の駅で降りる人も入れる（譲るボタン用）。カルマ（無視）は、次の駅で降りる人では増やさない
  function priorityNear(g, soon) {
    const pl = g.player; if (pl.seat < 0) return null;
    const seat = g.seats[pl.seat];
    let best = null, bd = 1.7;
    for (const p of g.people) {
      if (!p.priority || p.state === 'seated' || p.state === 'gone' || p.state === 'exit' || p.leaving || p.dest <= (soon ? g.station : nextStation(g))) continue;
      const d = dist2(p.x, p.z, seat.x, seat.fz);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function nearestFreeSeat(g) {
    const pl = g.player;
    let best = null, bd = 1.25;
    for (const s of g.seats) {
      if (s.occ >= 0) continue;
      const d = dist2(s.x, s.fz, pl.x, pl.z);
      if (d < bd) {
        if (s.res >= 0 && s.gift) continue; // 譲った席は取り返せない
        if (s.res >= 0) { // 予約した人がもう目の前なら無理
          const q = person(g, s.res);
          if (q && dist2(q.x, q.z, s.x, s.fz) < 0.3) continue;
        }
        bd = d; best = s;
      }
    }
    return best;
  }
  function playerSit(g, seat) {
    const pl = g.player;
    if (seat.res >= 0) {
      const q = person(g, seat.res);
      if (q) {
        const qd = dist2(q.x, q.z, seat.x, seat.fz);
        if (qd < 1.0) { addKarma(g, 4, '横取り'); q.expr = 'angry'; q.exprT = 4; bubble(g, q, 'ちょっと！'); }
        q.state = 'stand'; q.then = null; q.angry = 6; placeStanding(g, q, false);
      }
    }
    seat.occ = 0; seat.res = -1; pl.seat = seat.id; pl.x = seat.x; pl.z = seat.z * 0.92; pl.sitT = g.t;
    pl.yaw = seat.side > 0 ? 0 : Math.PI; pl.pitch = 0;
    g.stats.sits++; pl.segSat = true;
    if (g.readOn && seat.selfBy !== (g.pi || 0)) mkSit(g, seat); // 自分で立った席に座り直しても点はなし（2026-11-16・本人：立って座ってでスコアが伸びた）
    seat.selfBy = -1;
    if (g.t - seat.freedAt < 1.0 && seat.freedAt > 0) { g.stats.quickSits++; if (g.bal2) bonusPts(g, 15, '⚡ 秒速着席'); }
    if (seat.freedBy >= 0) { const q = person(g, seat.freedBy); if (q && q.oversleep) g.stats.oversleepSteal++; }
    emit(g, { type: 'sfx', name: 'sit' });
    emit(g, { type: 'sit' });
  }
  function playerStand(g) {
    const pl = g.player; if (pl.seat < 0) return;
    const s = g.seats[pl.seat];
    freeSeat(g, s, -1); s.selfBy = g.pi || 0; // 自分で空けた席（座り直しで「座れた」を稼げないように：mkSit）
    pl.seat = -1; pl.x = s.x; pl.z = s.fz * 1.15; pl.fakeSleep = false;
    pl.yaw = s.side > 0 ? 0 : Math.PI;
    emit(g, { type: 'stand' });
  }

  function doAction(g) {
    const pl = g.player, pr = g.prompt;
    if (!pr) return;
    const T = (p) => TYPES[p.type];
    if (seatAct(g, pr)) return;
    switch (pr.act) {
      case 'sit': playerSit(g, g.seats[pr.id]); break;
      case 'stand': if (!g.mikiwame) playerStand(g); break;
      case 'giveP': { // オンライン：変装したプレイヤーに席を譲ってしまった
        const j = pr.id - PID, T = g.players[j], me = g.pi; if (!T || !T.pl.buffs.disguise || T.pl.seat >= 0 || pl.seat < 0) return;
        const seat = g.seats[pl.seat]; playerStand(g);
        setCtx(g, j); playerSit(g, seat); g.stats.disguiseSits = (g.stats.disguiseSits || 0) + 1; toast(g, '👴 変装で ' + g.players[me].name + ' に席をゆずってもらった！', 'good'); setCtx(g, me);
        hurtMind(g, 10, 'お年寄りだと思ったらプレイヤーだった'); toast(g, '😳 …お年寄りじゃなくて ' + T.name + ' だった！', 'bad');
        break;
      }
      case 'forceP': case 'brainwashP': { // ほかのプレイヤーを立たせる（強制どかしは自分がそのまま座る）
        const j = pr.id - PID, T = g.players[j], me = g.pi, bw = pr.act === 'brainwashP', k = bw ? 2 : 3, sk = SKILLS[k], cost = skillCost(g, k);
        if (!T || T.out || T.pl.seat < 0) return;
        if (pl.toku < cost) { toast(g, '徳が足りない', 'bad'); return; }
        pl.toku -= cost; pl.mode = null; g.stats.skillsUsed++; skillCount(g, bw ? 'brainwash' : 'force'); if (bw) g.stats.brainwash++; else g.stats.force++;
        if (!bw && forceCaught(g)) return;
        addKarma(g, sk.karma, bw ? '洗脳' : '強制どかし');
        const seat = g.seats[T.pl.seat];
        setCtx(g, j); playerStand(g); hurtMind(g, bw ? 6 : 10, bw ? '洗脳ビームで立たされた' : '無理やりどかされた');
        { const by = g.anon ? 'だれか' : g.players[me].name; toast(g, bw ? '🌀 ' + by + 'の洗脳ビームで、思わず立ち上がってしまった…' : '😠 ' + by + 'に無理やりどかされた！（精神-10）', 'bad'); } setCtx(g, me);
        if (!bw) playerSit(g, seat);
        toast(g, bw ? '🌀 ' + T.name + '（プレイヤー）を立たせた！ 今のうちに座れ' : '💺 ' + T.name + '（プレイヤー）をどかして座った', 'good');
        emit(g, { type: 'sfx', name: bw ? 'beam' : 'push' }); emit(g, { type: 'skill', key: bw ? 'brainwash' : 'force', quiet: true });
        break;
      }
      case 'wave': { const p = person(g, pr.id); if (p) waveBaby(g, p); break; }
      case 'wake': pl.fakeSleep = false; break;
      case 'give': {
        const p = person(g, pr.id); if (!p) return;
        const seat = g.seats[pl.seat];
        playerStand(g);
        pl.z = seat.fz * 0.6 + (pl.x > seat.x ? 0 : 0); pl.x = seat.x + (p.x > seat.x ? -0.45 : 0.45);
        [pl.x, pl.z] = aisleClamp(pl.x, pl.z);
        seat.res = p.id; seat.gift = true; releaseSlot(g, p); p.state = 'walk'; p.tx = seat.x; p.tz = seat.fz; p.then = 'sit'; p.seatTarget = seat.id;
        let base = p.priority;
        let label = T(p).name + 'に席を譲った';
        if (p.arrivedFrontT > 0 && g.t - p.arrivedFrontT < 6) { base += 10; label += '（早い！）'; }
        if (p.type === 'ceo') { g.stats.ceo++; label = '謎の紳士に席を譲った…「君、うちの会社に来ないか」'; }
        if (p.type === 'alien') { g.stats.alien++; label = '???に席を譲った…「ワレワレハ カンシャ スル」'; }
        if (p.fake) { // 仮病にだまされた
          p.expr = 'happy'; p.exprT = 5; p.role = 'faked'; p.priority = 0; bubble(g, p, 'ラッキー♪', 2.5);
          g.stats.fooled++; toast(g, '…仮病だった！ だまされた（徳なし）', 'bad'); hurtMind(g, 20, '仮病にだまされた');
          break;
        }
        p.expr = 'happy'; p.exprT = 6; if (p.type === 'alien') bubble(g, p, 'ピピ…アリガト', 2.5); else say(g, p, 'thanks', 2.5);
        g.stats.gives++;
        deed(g, base, label);
        p.priority = 0; // 一度座らせた人で稼げない
        break;
      }
      case 'pick': {
        const it = g.items.find(i => i.id === pr.id); if (!it) return;
        if (isVeg(it)) { vegPick(g, it); break; }
        it.taken = true; pl.carrying = it; g.items = g.items.filter(i => i !== it);
        hurt(g, 4, 'collapse');
        const owner = person(g, it.owner);
        toast(g, it.name + 'を拾った。' + (owner && owner.state !== 'gone' ? '持ち主は「' + it.hint + '」らしい' : '持ち主はもう降りたかも…') + (it.weapon ? '　☂ パンチで振り回せる（攻撃力 ' + it.weapon + ' 倍）' : ''), 'info');
        emit(g, { type: 'sfx', name: 'pick' });
        if (g.multi) toOthers(g, { type: 'toast', text: '👜 だれかが' + it.name + 'を拾った！（スれるかも…）', kind: 'info' }); // オンライン：だれが拾ったかは言わない（2026-11-13・本人）
        break;
      }
      case 'pocket': vsPocket(g, pr.id); break;
      case 'plant': vsPlant(g, pr.id); break;
      case 'steal': { // オンライン：落とし物を持っているプレイヤーからスる（2026-11-13・本人）
        const T = g.players[pr.id]; if (!T || T.out || T.down || !T.pl.carrying || pl.carrying) return;
        const it = T.pl.carrying; T.pl.carrying = null; pl.carrying = it;
        addKarma(g, 10, 'プレイヤーからスった');
        toast(g, '🫳 ' + it.name + 'をスった！', 'good'); emit(g, { type: 'sfx', name: 'pick' });
        T.events.push({ type: 'toast', text: '😱 だれかに' + it.name + 'をスられた！', kind: 'bad' }); T.events.push({ type: 'sfx', name: 'hit' });
        break;
      }
      case 'deliver': {
        const p = person(g, pr.id); const it = pl.carrying; if (!p || !it) return;
        if (p.id === it.owner) {
          pl.carrying = null;
          if (it.key === 'teeth') g.stats.teeth++;
          g.stats.delivered++;
          p.expr = 'happy'; p.exprT = 5; bubble(g, p, it.key === 'teeth' ? 'ふがふが！（ありがとう）' : 'あっ！ありがとうございます！');
          const pts = g.classic ? it.pts + (it.ownerLeaving ? 15 : 0) : Math.round(it.pts * 0.7) + (it.ownerLeaving ? 10 : 0); // 2026-11-16：落とし物は脇役に（前は it.pts そのまま・ギリギリ +15）
          deed(g, pts, it.name + 'を届けた' + (it.ownerLeaving ? '（ギリギリ！）' : ''));
        } else {
          p.expr = 'surprised'; p.exprT = 2; bubble(g, p, '…違いますけど？', 1.6);
          pl.wrongDeliverT = g.t;
        }
        break;
      }
      case 'staff': {
        const it = pl.carrying; pl.carrying = null;
        const gone = !person(g, it.owner);
        deed(g, Math.round(it.pts * (gone ? 0.6 : 0.4)), it.name + 'を駅員に届けた');
        g.stats.delivered++;
        emit(g, { type: 'staffTake' });
        break;
      }
      case 'putdown': {
        const it = pl.carrying; pl.carrying = null;
        // 見ている床の所（照準の先）に投げて置く（2026-11-13・本人：その場に置くと、座りたいのにまた拾ってしまう）。近すぎ・遠すぎは 0.6〜2.5m に収める
        const dd = clamp(C.EYE_STAND / Math.tan(Math.max(0.3, -pl.pitch)), 0.6, 2.5);
        const fx = pl.x - Math.sin(pl.yaw) * dd, fz = pl.z - Math.cos(pl.yaw) * dd;
        [it.x, it.z] = aisleClamp(fx, fz); it.taken = false; it.t0 = g.t; it.noticed = true; it.dropT = g.t; it.dropBy = g.pi;
        g.items.push(it);
        toast(g, it.name + 'を床に置いた', 'info');
        break;
      }
      case 'door': {
        g.runner.held = true; g.doorClose += 1.6; g.stats.doorHolds++;
        deed(g, 12, '駆け込みの人のためにドアを押さえた');
        addKarma(g, 10, '駆け込み乗車はおやめください！', false);
        toast(g, '「駆け込み乗車はおやめください！」', 'bad');
        break;
      }
      case 'report': doReport(g); break;
      case 'sos': {
        if (g.chikan && g.chikan.stage === 'active') {
          g.chikan.stage = 'reported'; g.stats.sos++;
          deed(g, 35, '非常通報で絡み屋を通報した');
          toast(g, '通報した！次の駅で駅員が来る', 'good');
          const v = person(g, g.chikan.victimId); if (v) { v.expr = 'relief'; v.exprT = 4; }
        } else {
          addKarma(g, 15, 'いたずら通報');
          toast(g, '「いたずらはやめてください」', 'bad');
        }
        emit(g, { type: 'sfx', name: 'buzzer' });
        break;
      }
      case 'hush': {
        const p = person(g, pr.id); if (!p) return;
        p.hushed = true;
        if (p.scary && gutsWin(g, p)) p.scary = false;
        if (p.scary) {
          bubble(g, p, g.r.pick(['あぁ？ 関係ねぇだろ！', 'は？ 今大事な話なんだけど！']), 2.5);
          angerFight(g, p);
        } else {
          p.role = null; p.idle = 'phone'; p.expr = 'sad'; p.exprT = 4; bubble(g, p, 'あ…すみません', 2);
          g.stats.hush++; deed(g, 20, '大声の電話を注意した');
          for (const q of g.people) if (q !== p && q.sleep === 0 && q.state === 'seated' && dist2(q.x, q.z, p.x, p.z) < 3) { q.expr = 'happy'; q.exprT = 2.5; }
        }
        break;
      }
      case 'warn': {
        const p = person(g, pr.id); if (!p) return;
        if (p.role === 'bx' && !p.bxDone) { // ボス駅の困った人
          const X = BX[p.bxk];
          if (p.scary && p.bxk !== 'convict' && gutsWin(g, p)) p.scary = false; // 🚓 脱獄犯はかならず立ち向かってくる（2026-12-20・本人）
          if (p.bxk === 'convict') { p.dispName = '脱獄犯'; p.look.top = '#e8e8e8'; p.look.topName = 'しましま'; p.look.bottom = '#e8e8e8'; p.look.costume = 'convict'; p.look.mask = false; }
          if (p.scary && p.bxk === 'convict') { p.warned = true; bubble(g, p, g.r.pick(['捕まってたまるか！', 'どけぇ！']), 2.5); angerFight(g, p, '🚨 脱獄犯が立ち向かってきた！'); p.bxDone = true; g.stats.convict = (g.stats.convict || 0) + 1; break; }
          if (p.scary) { p.warned = true; bubble(g, p, g.r.pick(['あぁ？ なんか文句あんの？', 'は？ うるせぇな！']), 2.5); angerFight(g, p); p.bxDone = true; break; }
          if (p.bxk === 'convict') g.stats.convict = (g.stats.convict || 0) + 1;
          p.bxDone = true; p.warned = true; p.expr = p.bxk === 'ninja' ? 'surprised' : 'sad'; p.exprT = 4; bubble(g, p, X.reply, 2.2);
          if (p.bxk === 'ninja') { p.dispName = '忍者'; p.look.top = '#1c1c22'; p.look.topName = '黒'; p.look.bottom = '#1c1c22'; p.look.costume = 'ninja'; }
          if (p.bxk === 'animal' || p.bxk === 'cand' || p.bxk === 'ninja' || p.bxk === 'convict') { releaseSlot(g, p); if (p.seat >= 0) { freeSeat(g, g.seats[p.seat], p.id); p.seat = -1; } const d = nearestDoor(p.x); p.state = 'walk'; p.tx = d; p.tz = (p.z >= 0 ? 1 : -1) * 0.95; p.then = 'stand'; }
          g.stats.warns++; deed(g, X.pts, (p.dispName || '') + '：' + X.label.replace(/^「|」.*$/g, ''));
          break;
        }
        if (!WARN_ROLES[p.role]) { // 人まちがい
          p.expr = 'surprised'; p.exprT = 3; bubble(g, p, pr.wrong === 'bento' ? 'え？ 何も食べてませんけど…' : pr.wrong === 'ninja' ? 'え？ ただの会社員ですけど…' : pr.wrong === 'convict' ? 'ええっ！？ ただの乗客ですけど！？' : 'え？ 私じゃないですけど…', 2.2);
          g.stats.wrongWarn++; hurtMind(g, 8, pr.wrong === 'convict' ? '人まちがいで取り押さえた' : '人まちがいで注意した'); if (pr.wrong === 'convict') addKarma(g, 4, '人まちがいで取り押さえた'); emit(g, { type: 'sfx', name: 'buzzer' });
          break;
        }
        p.warned = true;
        if (p.scary && gutsWin(g, p)) p.scary = false;
        if (p.scary) {
          bubble(g, p, g.r.pick(['あぁ？ なんか文句あんの？', 'は？ うるせぇな！', '生意気言うな！']), 2.5);
          angerFight(g, p);
          break;
        }
        if (p.role === 'grumble') { // 2 人組：片方だけなら、しばらく静かになるだけ
          const m = person(g, p.mate);
          if (m && m.role === 'grumble' && !(m.quietT > 0) && m.state !== 'gone' && m.state !== 'exit') {
            p.quietT = 8; p.expr = 'sad'; p.exprT = 3; bubble(g, p, 'あ…すみません', 1.8); bubble(g, m, 'え、なに？ でさぁ…', 1.8);
            toast(g, '🗣 1 人は静かになった。もう 1 人も注意しないと、また始まる…', 'info'); g.stats.warns++; deed(g, 8, '愚痴を注意した');
            break;
          }
          if (m && m.role === 'grumble') { m.role = null; m.warned = true; m.quietT = 0; m.expr = 'sad'; m.exprT = 3; bubble(g, m, '…行こっか', 1.8); }
        }
        if (p.role === 'irritate' && p.irrSrc) for (const q of g.people) if (q.irrFrom === p.id && q.role === 'irritate') { q.role = null; q.expr = 'none'; bubble(g, q, 'ふぅ…', 1.2); } // 元の人が落ち着くと、うつった人も落ち着く
        const ok = { stare: ['あ、いえ…なんでもないです（目をそらす）', 'じっと見てくる人に声をかけた', 15], irritate: p.irrSrc ? ['…すみません（ため息をやめる）', 'イライラしている人を落ち着かせた', 20] : ['あ…すみません', 'イライラがうつった人を落ち着かせた', 8], grumble: ['…すみません、静かにします', '愚痴る 2 人組を静かにさせた', 30], leak: ['あ、すみません…（音を下げる）', '音もれを注意した', 20], bento: ['あ…すみません（ふたを閉める）', '車内の弁当を注意した', 20], pack: ['あ、すみません（リュックを前に抱える）', 'リュックを前に抱えてもらった', 15], door: ['あ、すみません（奥に詰める）', 'ドア前の人に詰めてもらった', 15], preach: ['…ふん、最近の若いもんは', '説教おじさんを追いはらった', 25] }[p.role];
        if (p.role === 'door') { p.state = 'walk'; p.tx = p.x + (p.x > 0 ? -1.2 : 1.2); p.tz = 0; p.then = 'stand'; }
        if (p.role === 'preach') { const [tx, tz] = aisleClamp(p.x + (p.x > g.player.x ? 3 : -3), 0); releaseSlot(g, p); p.state = 'walk'; p.tx = tx; p.tz = tz; p.then = 'stand'; }
        p.role = null; p.expr = 'sad'; p.exprT = 4; bubble(g, p, ok[0], 2.2);
        g.stats.warns++; deed(g, ok[2], ok[1]);
        for (const q of g.people) if (q !== p && q.sleep === 0 && q.state === 'seated' && dist2(q.x, q.z, p.x, p.z) < 3) { q.expr = 'happy'; q.exprT = 2.5; }
        break;
      }
      case 'revive': revive(g, pr.id - PID); break;
      case 'salt': {
        const p0 = person(g, pr.id); if (!p0) return;
        emit(g, { type: 'sfx', name: 'whoosh' });
        // 塩はまわりにも飛ぶ：となり（1m 以内）の取りつかれた人もいっしょに除霊（2026-12-18・アンケート：人が重なってクリアしにくい）
        for (const p of [p0].concat(g.people.filter((q) => q !== p0 && haunted(q) && dist2(q.x, q.z, p0.x, p0.z) < 1))) {
          if (!haunted(p)) continue;
          if (p.possessed) { p.possessed = false; p.expr = 'surprised'; p.exprT = 3; bubble(g, p, 'はっ…私は何を…？', 2.2); }
          else { p.bxDone = true; bubble(g, p, 'ぎゃああ…（成仏）', 1.8); p.state = 'gone'; releaseSlot(g, p); if (p.seat >= 0) { freeSeat(g, g.seats[p.seat], p.id); p.seat = -1; } }
          g.stats.salt = (g.stats.salt || 0) + 1; deed(g, 25, '🧂 塩で除霊した');
        }
        break;
      }
      case 'expose': {
        const p = person(g, pr.id); if (!p) return;
        if (p.fake) {
          p.role = 'faked'; p.priority = 0; p.targetPlayer = false; p.expr = 'angry'; p.exprT = 5; bubble(g, p, 'ちっ…バレたか', 2.2);
          g.stats.fakerExposed++; deed(g, 35, '仮病を見破った');
          if (p.state === 'stand') placeStanding(g, p, false);
        } else {
          p.checked = true; p.expr = 'sad'; p.exprT = 5; bubble(g, p, 'ほんとに…つらいんです…', 2.5);
          addKarma(g, 18, '本当に具合が悪い人を疑った'); toast(g, '本当に具合が悪い人だった…', 'bad'); hurtMind(g, 15, '病人を疑ってしまった');
        }
        break;
      }
      case 'ask': {
        const s = g.seats[pr.id], q = s && person(g, s.hog); if (!q) return;
        q.asked = true;
        if (q.scary && gutsWin(g, q)) q.scary = false;
        if (q.scary) {
          bubble(g, q, g.r.pick(['あぁ？ 荷物が座ってんだよ', 'は？ 狭いんだけど']), 2.2);
          angerFight(g, q);
        } else {
          q.expr = 'sad'; q.exprT = 3; bubble(g, q, 'あ…すみません', 1.8);
          q.hogSeat = null; q.role = null; s.hog = 0; s.occ = -1; s.res = -1;
          playerSit(g, s); g.stats.hogAsk++; deed(g, 15, '席を詰めてもらった');
        }
        break;
      }
      case 'speaker': if (speakerNear(g)) hitSpeaker(g, 1); break;
      case 'throw': {
        const s = g.seats[pr.id], q = s && person(g, s.hog); if (!q) return;
        q.hogSeat = null; q.role = null; q.asked = true; s.hog = 0; s.occ = -1; s.res = -1;
        q.expr = 'angry'; q.exprT = 5; bubble(g, q, q.scary ? 'てめぇ！ オレのかばん！' : 'ちょっと！？ 私のかばん！', 2.2);
        emit(g, { type: 'bagThrow', x: s.x, z: s.z, side: s.side }); emit(g, { type: 'sfx', name: 'push' });
        addKarma(g, 10, 'かばんをぶん投げた'); g.stats.bagThrow++;
        playerSit(g, s);
        if (q.scary) { hurt(g, 8, 'collapse'); emit(g, { type: 'shake', amount: 0.8 }); toast(g, 'どつかれた…（体力-8）', 'bad'); }
        break;
      }
      case 'brainwash': {
        const p = person(g, pr.id); if (!p) return;
        const sk = SKILLS[2];
        if (pl.toku < sk.cost) { toast(g, '徳が足りない', 'bad'); return; }
        pl.toku -= sk.cost; pl.mode = null; g.stats.brainwash++; g.stats.skillsUsed++; skillCount(g, 'brainwash');
        addKarma(g, sk.karma, '洗脳');
        p.expr = 'dazed'; p.exprT = 3; bubble(g, p, 'あ…用事を思い出した…', 2.5);
        p.sleep = 0; p.oversleep = false;
        p.dest = nextStation(g) + (g.phase === 'stop' && g.doorsOpen ? 0 : 0);
        if (g.phase === 'stop') p.dest = g.station;
        const seat = g.seats[p.seat];
        freeSeat(g, seat, p.id); p.seat = -1; p.leaving = true;
        p.state = 'walk'; const d = nearestDoor(p.x); p.tx = d + (g.r() - 0.5) * 0.5; p.tz = Math.sign(p.z || 1) * 1.0; p.then = 'stand';
        emit(g, { type: 'sfx', name: 'beam' });
        emit(g, { type: 'beam', id: p.id }); emit(g, { type: 'skill', key: 'brainwash', quiet: true });
        break;
      }
      case 'force': {
        const p = person(g, pr.id); if (!p) return;
        const sk = SKILLS[3];
        if (pl.toku < sk.cost) { toast(g, '徳が足りない', 'bad'); return; }
        pl.toku -= sk.cost; pl.mode = null; g.stats.skillsUsed++; skillCount(g, 'force');
        if (forceCaught(g)) return;
        if (p.tough || p.type === 'alien') {
          hurt(g, 25, 'ko');
          addKarma(g, 10, '乱暴');
          p.expr = 'angry'; p.exprT = 6; bubble(g, p, p.type === 'alien' ? 'ビビビ！！' : 'あぁ？なんだテメェ', 2.5);
          emit(g, { type: 'shake', amount: 1 }); emit(g, { type: 'sfx', name: 'hit' });
          toast(g, '反撃された！', 'bad');
          return;
        }
        g.stats.force++;
        addKarma(g, sk.karma, '強制どかし');
        const seat = g.seats[p.seat];
        freeSeat(g, seat, p.id); p.seat = -1;
        p.expr = 'angry'; p.exprT = 8; p.angry = 10; bubble(g, p, 'えっ!? ちょっと！', 2);
        p.state = 'stand'; p.x = seat.x + 0.5; p.z = seat.fz; placeStanding(g, p, false);
        playerSit(g, seat);
        emit(g, { type: 'sfx', name: 'push' }); emit(g, { type: 'skill', key: 'force', quiet: true });
        break;
      }
    }
  }

  function skillCount(g, k) { const b = g.stats.skillBy = g.stats.skillBy || {}; b[k] = (b[k] || 0) + 1; }
  // ================================================================ STYLE：遊び方のくせ（2026-11-15・本人。環状線で、実際のプレイヤーをまねた CPU を乗せるため）
  // 1 回の乗車をまとめて短い文字列に（1 駅あたりの数を 10 倍した整数など）。ランキングとは別に suwaritai/style/{uid} に送る（いちばん新しい 1 回分）
  //   a 殴った（悪者）/w 関係ない人を殴った/d 善行/s 座れた/q すばやく座れた割合%/r 座っていた時間の割合%/b 踏ん張り成功%/k スキル/sk よく使うスキル/c 終わり方/st 何駅
  function styleOf(g) {
    const S = g.stats, n = Math.max(1, S.stations || 0), per = (x) => Math.round((x || 0) / n * 10);
    const ko = (S.thiefKO || 0) + (S.suriKO || 0) + (S.chikanKO || 0) + (S.henchKO || 0) + (S.emperorKO || 0) + (S.brawlKO || 0) + (S.speakerKO || 0);
    const by = S.skillBy || {}, top = Object.keys(by).sort((x, y) => by[y] - by[x])[0] || '';
    const pct = (x, y) => (y ? Math.round(100 * x / y) : 0);
    const f = { a: per(ko), w: per(S.wrongPunch), d: per((S.gives || 0) + (S.deeds || 0) + (S.delivered || 0)), s: per(S.sits), q: pct(S.quickSits || 0, S.sits || 0), r: pct(S.sitTime || 0, (S.sitTime || 0) + (S.standTime || 0)), b: pct(S.braces || 0, (S.braces || 0) + (S.braceFail || 0)), k: per(S.skillsUsed), sk: top, c: g.result ? g.result.cause : '', st: S.stations || 0 };
    return Object.keys(f).map((k) => k + ':' + f[k]).join(',');
  }
  function useSkill(g, idx) {
    const pl = g.player, sk = SKILLS[idx]; if (!sk || g.over) return false;
    if (g.mikiwame) { toast(g, '見極め線ではスキルは使えない', 'info'); return false; }
    if (sk.vs && !vsOn(g)) { toast(g, sk.icon + ' ' + sk.name + ' は、たいせんだけで使える', 'info'); return false; }
    const cost = skillCost(g, idx);
    if (sk.key === 'brainwash' || sk.key === 'force') {
      if (pl.mode === sk.key) { pl.mode = null; return true; }
      if (pl.toku < cost) { toast(g, '徳が足りない（' + cost + '必要）', 'bad'); return false; }
      if (sk.key === 'force' && pl.seat >= 0) { toast(g, 'もう座っている', 'info'); return false; }
      pl.mode = sk.key; pl.modeT = 10;
      toast(g, sk.key === 'brainwash' ? '洗脳ビーム準備：座っている人を狙ってアクション' : '強制どかし準備：目の前の座っている人を狙ってアクション', 'info');
      return true;
    }
    if (sk.key === 'drink' && hasRule(g, 'nodrink')) { toast(g, '今日は「回復禁止の日」：エナドリは売り切れ…', 'bad'); return false; }
    if (pl.toku < cost) { toast(g, '徳が足りない（' + cost + '必要）', 'bad'); return false; }
    if (sk.key === 'shout') {
      // 注意できる相手（音もれ・弁当など＋ボス駅の困った人）。狙っている人がそうならその人、いなければいちばん近い人
      const ok = (p) => p && p.state !== 'gone' && p.state !== 'exit' && p.state !== 'ko' && p.state !== 'fight' && !p.warned && (WARN_ROLES[p.role] || (p.role === 'bx' && !p.bxDone && BX[p.bxk] && BX[p.bxk].label));
      let t = g.aim >= 0 && g.aim < PID ? person(g, g.aim) : null;
      if (!ok(t)) { t = null; let bd = 1e9; for (const p of g.people) if (ok(p)) { const d = dist2(p.x, p.z, pl.x, pl.z); if (d < bd) { bd = d; t = p; } } }
      if (!t) { toast(g, '注意できる相手がいない', 'info'); return false; }
      const keep = g.prompt; g.prompt = { act: 'warn', id: t.id };
      pl.toku -= cost; g.stats.skillsUsed++; skillCount(g, sk.key); g.stats.shouts = (g.stats.shouts || 0) + 1;
      emit(g, { type: 'skill', key: sk.key });
      doAction(g); g.prompt = keep;
      return true;
    }
    if (sk.key === 'hand') { // 🦾 マジックハンド：落とし物を 1 つ手もとへ（ないときは徳を使わない）
      const it = handTarget(g);
      if (!it) { toast(g, pl.carrying && g.items.some((i) => !isVeg(i)) ? '🦾 手がふさがっている（持っている物を渡すか置いてから）' : '🦾 落とし物に照準（＋）を合わせて使おう（' + HAND_D + 'm まで・照準がオレンジの丸になったらつかめる）。徳は減らない', 'info'); return false; }
      pl.toku -= cost; g.stats.skillsUsed++; skillCount(g, sk.key); g.stats.hand = (g.stats.hand || 0) + 1;
      emit(g, { type: 'skill', key: sk.key, quiet: true });
      emit(g, { type: 'handGrab', key: it.key, x: it.x, z: it.z });
      if (isVeg(it)) vegPick(g, it, true);
      else {
        it.taken = true; pl.carrying = it; g.items = g.items.filter((i) => i !== it);
        const owner = person(g, it.owner);
        toast(g, '🦾 ' + it.name + 'をつかんだ！ ' + (owner && owner.state !== 'gone' ? '持ち主は「' + it.hint + '」らしい' : '持ち主はもう降りたかも…') + (it.weapon ? '　☂ パンチで振り回せる' : ''), 'good'); // 「つかんだ」音は game.js のアニメーションで、つめが閉じたときに鳴らす
        if (g.multi) toOthers(g, { type: 'toast', text: '👜 だれかが' + it.name + 'を拾った！（スれるかも…）', kind: 'info' });
      }
      return true;
    }
    if (sk.key === 'transfer') {
      if (pl.seat >= 0) { toast(g, 'もう座っている', 'info'); return false; }
      const ns = nextStation(g);
      let best = null, bd = 1e9;
      for (const p of g.people) {
        if (p.state !== 'seated' || p.seat < 0 || p.role || p.fake || p.dest !== ns) continue;
        const sx = g.seats[p.seat];
        const d = dist2(sx.x, sx.z, pl.x, pl.z); if (d < bd) { bd = d; best = p; }
      }
      if (!best) { toast(g, '📱 次の駅で降りる人が見つからない…（徳は減らない）', 'info'); return false; }
      pl.nav = best.seat; pl.navId = best.id; pl.buffs.transfer = 90;
      pl.toku -= cost; g.stats.skillsUsed++; skillCount(g, sk.key);
      emit(g, { type: 'skill', key: sk.key });
      toast(g, '📱 次の駅で空く席を見つけた！ 光っている席へ', 'good');
      return true;
    }
    if (sk.key === 'confess') {
      if (pl.confessCD > 0) { toast(g, 'まだ懺悔できない（' + Math.ceil(pl.confessCD) + '秒）', 'bad'); return false; }
      if (pl.karma <= 0) { toast(g, '懺悔することがない', 'info'); return false; }
      pl.karma = Math.max(0, pl.karma - 25); pl.confessCD = 30;
      emit(g, { type: 'karma', amount: -25, text: '懺悔' });
    } else if (sk.key === 'drink') {
      if (pl.stamina >= C.MAX_STAMINA - 1) { toast(g, '体力は満タン', 'info'); return false; }
      if (pl.drinkCD > 0) { toast(g, 'まだ飲めない（' + Math.ceil(pl.drinkCD) + '秒）', 'bad'); return false; }
      pl.stamina = Math.min(C.MAX_STAMINA, pl.stamina + 35); pl.drinkCount++; pl.drinkCD = DRINK_CD;
      emit(g, { type: 'sfx', name: 'drink' });
    } else {
      pl.buffs[sk.key] = sk.dur + (sk.key === 'glasses' ? 2 * ST(g, 'eye') : 0);
      if (sk.key === 'cam') toast(g, '📸 録画をはじめた（' + sk.dur + ' 秒）。まわり ' + VS.CAM_D + 'm の悪いことは、向いていなくても写る', 'good');
      if (sk.key === 'shadow') toast(g, '🕶 気配を消した（' + sk.dur + ' 秒）。いまなら、だれにも見られない（📸 と 📹 には写る）', 'good');
      if (sk.key === 'disguise') toast(g, '👴 お年寄りに変装した！ 座っている優しそうな人（会社員・OL・学生など）のすぐ前に立つと、譲ってくれる…かも', 'good'); // 2026-12-01・本人：変装できているか分からなかった
    }
    pl.toku -= cost; g.stats.skillsUsed++; skillCount(g, sk.key);
    emit(g, { type: 'skill', key: sk.key });
    return true;
  }
  // 🦾 マジックハンドでつかむ落とし物：照準（画面のまんなか）を合わせた物だけ（2026-12-20・本人：ちゃんと合わせないと拾えないように）。
  //   見ている線から 0.25m（遠いほど少し広く）以内で、いちばん線に近い物。手がふさがっているときは野菜だけ
  function handTarget(g) {
    const pl = g.player, cp = Math.cos(pl.pitch), fx = -Math.sin(pl.yaw) * cp, fy = Math.sin(pl.pitch), fz = -Math.cos(pl.yaw) * cp, ey = eyeY(g);
    let best = null, bs = 1e9;
    for (const it of g.items) {
      if (it.taken || (pl.carrying && !isVeg(it)) || (it.dropBy === g.pi && g.t - it.dropT < 1)) continue;
      const dx = it.x - pl.x, dy = 0.05 - ey, dz = it.z - pl.z, d = Math.hypot(dx, dz); if (d > HAND_D) continue;
      const t = dx * fx + dy * fy + dz * fz; if (t <= 0) continue;
      const perp = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - t * t));
      if (perp < 0.25 + 0.03 * d && perp < bs) { bs = perp; best = it; }
    }
    return best;
  }
  // 🥕 商店街前：野菜を拾う（持ち歩かずに、すぐ集まる）
  function vegPick(g, it, hand) {
    g.items = g.items.filter((i) => i !== it);
    const b = g.boss, left = g.items.filter(isVeg).length;
    g.stats.veg = (g.stats.veg || 0) + 1;
    deed(g, 5, (hand ? '🦾 ' : '🥬 ') + it.name + 'を拾った（あと ' + left + ' 個）');
    if (!hand) emit(g, { type: 'sfx', name: 'pick' });
    const lady = b && b.vegLady != null ? person(g, b.vegLady) : null;
    if (!left) { if (lady && lady.state !== 'gone') { lady.expr = 'happy'; lady.exprT = 6; bubble(g, lady, 'まあ！ 全部拾ってくれたの！ ありがとうねぇ', 3); } toast(g, '🥬 野菜を全部拾った！', 'good'); }
    else if (lady && lady.state !== 'gone' && g.r.chance(0.4)) bubble(g, lady, g.r.pick(['あらありがとう！', 'まだ転がってるのよ〜', 'そっちにもあるわ！']), 1.8);
  }
  // 野菜をばらまく（おばちゃんの近くから、車両のあちこちへ転がっていく）
  function vegScatter(g, x0) {
    const r = g.r;
    for (const [key, name] of VEG) {
      const [x, z] = aisleClamp(x0 + r.range(-1.5, 1.5), r.range(-0.7, 0.7)), a = r.range(0, Math.PI * 2), v = r.range(0.6, 1.2);
      g.items.push({ id: g.nextId++, key, name, pts: 0, veg: 1, owner: -1, x, z, vx: Math.cos(a) * v * 2.5, vz: Math.sin(a) * v * 0.4, t0: g.t, noticeAfter: 1e9, hint: '', taken: false });
    }
    emit(g, { type: 'sfx', name: 'drop' });
  }
  // 野菜は電車がゆれるたびに、ころころ転がる（2026-12-20）
  function vegRoll(g, it, dt) {
    const k = Math.exp(-0.5 * dt); it.vx *= k; it.vz *= k;
    if (Math.hypot(it.vx, it.vz) < 0.08 && g.r() < (g.phase === 'stop' ? 0.03 : 0.12) * dt) { const a = g.r.range(0, Math.PI * 2), v = g.r.range(0.4, 0.9); it.vx = Math.cos(a) * v * 1.8; it.vz = Math.sin(a) * v * 0.4; }
    const nx = it.x + it.vx * dt, nz = it.z + it.vz * dt, [cx, cz] = aisleClamp(nx, nz);
    if (cx !== nx) it.vx = -it.vx * 0.6; if (cz !== nz) it.vz = -it.vz * 0.6;
    it.x = cx; it.z = cz;
  }
  // 変装：お年寄りに化けて、目の前に座っている人に席を譲ってもらう（2.5 秒ごとに。5 回に 1 回くらいバレる）
  // 変装しても譲ってくれない人：[ひとこと, 精神のダメージ]
  const DISG_NO = {
    yankee: ['あぁ？ じいさんでも立たねぇよ', 8], emperor: ['ここはワシの席じゃ', 8], henchman: ['帝王の前で何してんだ', 6],
    obachan: ['私だって疲れてるのよ！', 4], drunk: ['うぃ〜…じいちゃん、飲む？', 2], gamer: ['…（ゲームに夢中で気づかない）', 0],
    dasher: ['次で降りるんで！ …いや降りないけど', 2], thief: ['…（目をそらす）', 0],
  };
  function disguiseStep(g, dt) {
    const pl = g.player;
    pl.disgT = (pl.disgT || 0) - dt; if (pl.disgT > 0) return;
    pl.disgT = 2.5;
    let best = null, bd = 0.8;
    for (const s of g.seats) {
      if (s.occ < 0) continue;
      const q = person(g, s.occ); if (!q || q.role || q.priority || q.state !== 'seated' || q.leaving || q.disgNo) continue;
      const d = Math.hypot(s.x - pl.x, s.fz - pl.z); if (d < bd) { bd = d; best = [s, q]; }
    }
    if (!best) return;
    const [seat, q] = best;
    // 優しそうな人（サラリーマン・OL・学生・観光客・オタク）しか譲ってくれない。怖い人・自分のことで手いっぱいの人は断る（同じ人には 1 回だけ）
    const no = DISG_NO[q.type] || (q.sleep ? ['zzz…（寝ていて気づかない）', 0] : null);
    if (no) {
      q.disgNo = true; bubble(g, q, no[0], 2.2);
      if (no[1]) { q.expr = 'angry'; q.exprT = 2.5; hurtMind(g, no[1], '変装したのに断られた'); }
      g.stats.disguiseNo = (g.stats.disguiseNo || 0) + 1;
      return;
    }
    if (g.r.chance(0.15)) {
      delete pl.buffs.disguise; q.expr = 'angry'; q.exprT = 3; bubble(g, q, g.r.pick(['…あれ？ 若くない？', 'それ、つけヒゲですよね？']), 2.2);
      addKarma(g, 15, '変装がバレた', false); hurtMind(g, 4, '変装がバレて恥ずかしい');
      g.stats.disguiseCaught = (g.stats.disguiseCaught || 0) + 1;
      return;
    }
    bubble(g, q, g.r.pick(['どうぞ、おかけください', 'あ、どうぞどうぞ', 'お座りください']), 2);
    q.expr = 'happy'; q.exprT = 2;
    freeSeat(g, seat, q.id); q.seat = -1; q.state = 'stand'; q.x = seat.x + 0.45; q.z = seat.fz; placeStanding(g, q, false);
    playerSit(g, seat);
    g.stats.disguiseSits = (g.stats.disguiseSits || 0) + 1;
    toast(g, '👴 変装で席をゆずってもらった', 'good');
  }
  const DRINK_CD = 30; // エナドリを飲んだら 30 秒は飲めない
  function skillCost(g, idx) {
    const sk = SKILLS[idx];
    const c = sk.key === 'drink' ? sk.cost * Math.pow(2, g.player.drinkCount) : sk.cost; // エナドリは飲むたびに倍（20→40→80…。2026-12-01・本人：後半は徳が余って飲み放題だった）
    return hasRule(g, 'half') ? Math.ceil(c / 2) : c; // スキル半額の日
  }

  // 👊 パンチの当たり（2026-11-20・アンケート：パンチの判定がよわい）：届くのは PUNCH_R。照準に誰もいなくても、
  //   ケンカ中の悪者（絡み屋・逆ギレ・帝王の一味・逃げる泥棒）が前の 45 度・1.9m 以内にいれば当てる（関係ない人には手助けしない）
  const PUNCH_R = 1.8;
  function isFoe(g, p) { const ch = g.chikan; return !!((ch && p.id === ch.chikanId && ch.stage !== 'done') || (p.aggro && p.brute) || p.role === 'thief' || (p.role === 'suri' && p.loot)); }
  function foeNear(g) {
    const pl = g.player, ch = g.chikan, fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    let best = -1, bd = 1.9;
    for (const p of g.people) {
      const foe = (ch && p.id === ch.chikanId && ch.stage === 'fight') || (p.aggro && p.brute) || (p.role === 'thief' && p.fleeing);
      if (!foe || p.state === 'ko' || p.state === 'gone' || p.state === 'exit') continue;
      const dx = p.x - pl.x, dz = p.z - pl.z, d = Math.hypot(dx, dz);
      if (d < bd && d > 0.05 && (dx * fx + dz * fz) / d > Math.cos(Math.PI / 4)) { bd = d; best = p.id; }
    }
    return best;
  }
  // 🪑 座っているあいだにできること（2026-12-01・本人／アンケート「座った状態でできる行動を増やしてほしい」「色んな人と喋れる」）
  //   ① 足をかける：前を走って通る悪者（逃げる泥棒・盗ったスリ・駆けこみの人）を転ばせる
  //   ② 荷物を持ってあげる：前に立った人の重い荷物を預かる。その人が降りるときに返すと徳
  //   ③ もたれかかってくる隣の人：✋で肩を貸す（徳）／👊で押し返す（カルマ・すっきり）
  //   ④ 話しかけてくる隣の人（自分からは話しかけない：電車で知らない人に話しかけるのは迷惑なので）：おばちゃんのアメちゃん・観光客の道案内・お年寄りの昔話。降りる駅を教えてくれることも
  //   一人用だけ（オンライン・見極め線・チュートリアルはなし）
  const TALK = {
    obachan: { say: 'アメちゃん食べる？', act: 'candy', label: '🍬 アメちゃんをもらう' },
    tourist: { say: 'すみません、この電車 {st} に行きますか？', act: 'tell', label: '🗺「行きますよ」と教える' },
    elderly: { say: '座れてよかったねぇ。わしが若いころはね…', act: 'listen', label: '👂 話を聞いてあげる' },
  };
  //   ⑤ 窓の外を見る：走っているあいだ、ときどき窓の外に景色（富士山・海など）。座っているときに見ると精神が回復、見た景色は集められる
  const VIEWS = [
    { k: 'fuji', icon: '🗻', name: '富士山', text: '富士山がくっきり見える…' },
    { k: 'sea', icon: '🌊', name: '海', text: 'キラキラした海が広がっている' },
    { k: 'sunset', icon: '🌇', name: '夕焼け', text: '街が夕焼けで真っ赤に染まっている', day: true },
    { k: 'sakura', icon: '🌸', name: '桜並木', text: '線路ぞいの桜が満開だ' },
    { k: 'rainbow', icon: '🌈', name: '虹', text: '空に大きな虹がかかっている', day: true },
    { k: 'hanabi', icon: '🎆', name: '花火', text: '遠くで花火が上がった！', night: true },
    // ✨ レアな景色（2026-12-02・本人）：めったに出ない（RARE_P）。見られたら精神 +25・体力 +10
    { k: 'rocket', icon: '🚀', name: 'ロケットの打ち上げ', text: 'ロケットが打ち上がった！！', rare: true },
    { k: 'whale', icon: '🐋', name: 'クジラ', text: '海でクジラが跳ねた！！', rare: true, day: true },
    { k: 'shinkansen', icon: '🚄', name: '新幹線', text: '新幹線とすれちがった！', rare: true, day: true },
    { k: 'castle', icon: '🏯', name: 'お城', text: '丘の上にお城が見える…！', rare: true, day: true },
    { k: 'moon', icon: '🌕', name: '大きな満月', text: '大きな満月がのぼってきた…', rare: true, night: true },
    { k: 'ufo', icon: '🛸', name: 'UFO', text: '…UFO！？', rare: true, night: true }, // 夜だけ（g.night は game.js が窓の外の時間帯で決める）
  ];
  const RARE_P = 0.08; // 景色がレアになる割合
  function seeView(g) { // 景色を見た：精神 +12・体力 +4（レアは +25・+10）・集める
    const pl = g.player, v = VIEWS.find((x) => x.k === g.view.k); g.view.seen = true;
    pl.mind = Math.min(C.MAX_MIND, pl.mind + (v.rare ? 25 : 12)); pl.stamina = Math.min(C.MAX_STAMINA, pl.stamina + (v.rare ? 10 : 4));
    g.stats.views = (g.stats.views || 0) + 1; (g.stats.viewKeys = g.stats.viewKeys || []).includes(v.k) || g.stats.viewKeys.push(v.k);
    emit(g, { type: 'view', k: v.k, icon: v.icon, text: v.text, rare: !!v.rare });
  }
  function seatOn(g) { return !g.multi && !g.mikiwame && !g.tutorial; }
  function mySeat(g) { const pl = g.player; return pl.seat >= 0 ? g.seats[pl.seat] : null; }
  function seatNeighbor(g, seat, f) { return g.people.find((q) => q.state === 'seated' && q.seat >= 0 && q.seat !== seat.id && g.seats[q.seat].side === seat.side && Math.abs(g.seats[q.seat].x - seat.x) < 0.6 && (!f || f(q))); }
  function seatFront(g, seat, f) { return g.people.find((q) => q.state === 'stand' && dist2(q.x, q.z, seat.x, seat.fz) < 0.81 && (!f || f(q))); }
  const isRunner = (q) => (q.state === 'walk' || q.state === 'exit') && !(q.stunned > 0) && ((q.role === 'thief' && q.fleeing) || (q.role === 'suri' && q.loot && (q.caught || q.leaving)) || (q.role === 'dasher' && q.then === 'sit' && !q.tripped));
  function tripTarget(g) { // 足の届く所を走って通る悪者（2026-12-03・本人 A 案：前は席の前 1m だけで、ほとんど起きなかった → 席の左右 1.5m・通路の真ん中まで）
    const seat = mySeat(g); if (!seat) return null;
    return g.people.find((q) => isRunner(q) && Math.abs(q.x - seat.x) < 1.5 && q.z * Math.sign(seat.z) > -0.15) || null;
  }
  function tripWarn(g) { // 逃げる悪者が近づいてきたら知らせる（1 人に 1 回）
    const seat = mySeat(g); if (!seat) return;
    for (const q of g.people) if (!q.tripWarned && isRunner(q) && Math.abs(q.x - seat.x) < 5 && Math.abs(q.x - seat.x) >= 1.5) { q.tripWarned = true; toast(g, '🦵 ' + (q.role === 'dasher' ? 'せっかちな人' : q.role === 'suri' ? 'スリ' : '泥棒') + 'が走ってくる！ 前を通ったら足をかけろ', 'warn'); }
  }
  function doTrip(g, p) {
    emit(g, { type: 'sfx', name: 'push' }); emit(g, { type: 'hit', id: p.id }); g.stats.trips = (g.stats.trips || 0) + 1;
    if (p.role === 'dasher') { // 駆けこみの人は転ぶだけ（悪者だけど、倒すほどではない）
      p.tripped = true; p.stunned = 1.6; p.expr = 'pain'; p.exprT = 1.5; bubble(g, p, 'うわっ！？', 1.5); deed(g, 15, '駆けこみの人を足で止めた'); return;
    }
    bubble(g, p, 'うわぁっ！？', 1.2); p.finHit = true; punchHit(g, p.id, 999, false); p.finHit = false; // 逃げる泥棒・スリは、転んでそのまま撃退
    toast(g, '🦵 足をかけた！ 座ったまま撃退', 'good');
  }
  // 🙇 席を譲ってもらえる（2026-12-08・本人／アンケート「自分も席を譲ってもらえる機能が欲しい」）：体力が 35 より少なく、座っている優しそうな人のすぐ前に立っていると、
  //   ときどき「どうぞ」と譲ってくれる。良い人度（pl.good）が高いほど譲ってもらいやすい。カルマが 50 以上だと譲ってもらえない。同じ人は 1 回だけ・30 秒に 1 回まで
  const OFFER_TYPES = { salaryman: 1, ol: 1, student: 1, tourist: 1, otaku: 1, gamer: 0.5, obachan: 0.4 };
  const OFFER_SAY = ['顔色悪いですよ、どうぞ', '大丈夫ですか？ 座ってください', 'よかったら、どうぞ', 'あの…座ります？', 'ふらふらしてますよ、どうぞ'];
  function offerTick(g, dt) {
    const pl = g.player;
    if (pl.stamina >= 35 || pl.karma >= 50 || pl.buffs.disguise || g.phase !== 'travel' || (g.offerCD || 0) > g.t) return;
    pl.offerT = (pl.offerT || 0) - dt; if (pl.offerT > 0) return; pl.offerT = 1;
    let best = null, bd = 0.85;
    for (const s of g.seats) { if (s.occ < 0) continue; const q = person(g, s.occ); if (!q || q.role || q.priority || q.state !== 'seated' || q.sleep || q.leaving || q.offered || !OFFER_TYPES[q.type]) continue; const d = Math.hypot(s.x - pl.x, s.fz - pl.z); if (d < bd) { bd = d; best = [s, q]; } }
    if (!best) return;
    const [seat, q] = best;
    const ch = (pl.stamina < 20 ? 0.10 : 0.05) * OFFER_TYPES[q.type] /* 2026-12-08・本人：ちょうどよく（前は 35%・18% で数秒で座れた）。平均 10〜20 秒 */ * (1 + (pl.good || 0) / GOOD_MAX);
    if (!g.r.chance(ch)) return;
    q.offered = true; g.offerCD = g.t + 30;
    bubble(g, q, g.r.pick(OFFER_SAY), 2.2); q.expr = 'happy'; q.exprT = 3;
    freeSeat(g, seat, q.id); q.seat = -1; q.state = 'stand'; q.x = seat.x + 0.45; q.z = seat.fz; placeStanding(g, q, false);
    playerSit(g, seat);
    g.stats.offered = (g.stats.offered || 0) + 1;
    pl.mind = Math.min(C.MAX_MIND, pl.mind + 8);
    toast(g, '🙇 席を譲ってもらえた！（精神+8）', 'good'); emit(g, { type: 'sfx', name: 'happy' });
  }
  function seatLife(g, dt) {
    tripWarn(g);
    const pl = g.player, seat = mySeat(g);
    if (g.bag) { // ② 預かった荷物：持ち主が降りるとき（または自分が立ったとき）に返す
      const o = person(g, g.bag.id);
      if (!o || o.state === 'exit' || o.state === 'gone' || o.state === 'ko') { g.bag = null; if (o && o.state !== 'ko') { bubble(g, o, '荷物、ありがとうございました！', 2.2); o.expr = 'happy'; o.exprT = 3; } g.stats.bagHelp = (g.stats.bagHelp || 0) + 1; deed(g, 25, '預かった荷物を返した'); }
      else if (!seat) { g.bag = null; bubble(g, o, 'あ、どうも…', 1.6); deed(g, 8, '荷物を返して立ち上がった'); }
    }
    if (g.seatEv) { // ③④ のイベント：時間切れ・自分が立ったら終わり
      const e = g.seatEv, p = person(g, e.id);
      e.t -= dt;
      if (!seat || !p || p.state !== (e.k === 'lean' ? 'seated' : p.state) || e.t <= 0) {
        if (p && seat && e.k === 'lean') { p.sleep = 0; bubble(g, p, 'あ…すみません', 1.6); }
        g.seatEv = null;
      } else if (e.k === 'lean') pl.mind = Math.max(0, pl.mind - 0.6 * dt); // 重い…
    }
    if (g.view) { g.view.t -= dt; if (g.view.t <= 0) g.view = null; } // 駅に着いても、見られる時間のあいだは残す
    if (g.phase === 'travel' && !g.view && g.phaseT > 3) { // ⑤ 窓の外の景色（2026-12-02・本人：立っていても見られるように・見られる時間を長く。前は座っているときだけ 7 秒）
      g.viewT = (g.viewT == null ? g.r.range(g.viewFast ? 4 : 8, g.viewFast ? 8 : 20) : g.viewT) - dt;
      if (g.viewT <= 0) {
        g.viewT = g.viewFast ? g.r.range(18, 26) : g.r.range(30, 50); // viewFast：景色がよく出るステージ
        const ok = (v) => (g.night ? !v.day : !v.night), rare = g.r.chance(RARE_P), pool = VIEWS.filter((v) => ok(v) && !!v.rare === rare), v = g.r.pick(pool);
        // どちらの窓に出るか：景色の場所しだい（進行方向の右か左かは毎回ランダム）。座った席では決まらない（2026-12-02・本人）。進行方向は +x、右は +z
        g.view = { k: v.k, t: 16, side: g.r.chance(0.5) ? 1 : -1 };
        const pl = g.player, sd = g.view.side, rz = -Math.sin(pl.yaw) * sd, fz = -Math.cos(pl.yaw) * sd; // 自分から見て、どの窓か
        const where = seat ? (seat.side === sd ? 'うしろの窓' : '向かいの窓') : rz > 0.4 ? '右の窓' : rz < -0.4 ? '左の窓' : fz > 0 ? '前の窓' : 'うしろの窓';
        toast(g, v.icon + ' ' + where + 'の外に何か見える…（見ると心が回復）', 'info');
      }
    }
    if (!seat) { g.seatEvT = Math.max(g.seatEvT || 0, 10); offerTick(g, dt); return; }
    // ② 前に立った人：ときどき重そうな荷物を持っている
    for (const q of g.people) if (!q.frontSeen && q.state === 'stand' && dist2(q.x, q.z, seat.x, seat.fz) < 0.81) {
      q.frontSeen = true;
      if (!q.role && ['obachan', 'tourist', 'salaryman', 'ol', 'student', 'elderly', 'mother'].includes(q.type) && g.r.chance(g.heavyP || 0.3)) { q.heavy = true; q.heavyT = g.t; bubble(g, q, q.type === 'tourist' ? '（スーツケースが重い…）' : '（荷物が重い…）', 2.2); }
    }
    if (g.seatEv) return;
    g.seatEvT = (g.seatEvT == null ? g.r.range(10, 16) : g.seatEvT) - dt;
    if (g.seatEvT > 0) return;
    g.seatEvT = g.r.range(14, 22);
    const talker = seatNeighbor(g, seat, (q) => TALK[q.type] && !q.talked && !q.sleep) || seatFront(g, seat, (q) => TALK[q.type] && !q.talked);
    const leaner = seatNeighbor(g, seat, (q) => !q.leaned && !q.role && (q.sleep > 0 || TYPES[q.type].sleepy >= 0.25));
    const k = talker && leaner ? (g.r.chance(0.5) ? 'talk' : 'lean') : talker ? 'talk' : leaner ? 'lean' : null;
    if (!k) { g.seatEvT = 6; return; }
    if (k === 'lean') {
      leaner.leaned = true; leaner.sleep = Math.max(1, leaner.sleep); g.seatEv = { k, id: leaner.id, t: 9 };
      bubble(g, leaner, 'zzz…（もたれかかってくる）', 3); emit(g, { type: 'sfx', name: 'snore' });
      toast(g, '😪 隣の人がもたれかかってきた… ✋ 肩を貸す ／ 👊 押し返す', 'info');
    } else {
      const T = TALK[talker.type]; talker.talked = true; g.seatEv = { k, id: talker.id, t: 9 };
      bubble(g, talker, T.say.replace('{st}', stationName(g, Math.max(talker.dest || 0, g.station + 1))), 3.5);
      toast(g, '💬 ' + TYPES[talker.type].name + 'に話しかけられた', 'info');
    }
  }
  function seatPrompt(g, ap) { // 座っているときのボタン（足をかける・肩を貸す・話に答える・荷物を持つ）
    if (!seatOn(g)) return null;
    const seat = mySeat(g); if (!seat) return null;
    const tp = tripTarget(g); if (tp) return { act: 'trip', label: '🦵 足をかける', id: tp.id };
    const e = g.seatEv;
    if (e && e.k === 'lean') return { act: 'shoulder', label: '😪 肩を貸す（👊で押し返す）', id: e.id };
    if (e && e.k === 'talk') { const p = person(g, e.id); if (p && TALK[p.type]) return { act: TALK[p.type].act, label: TALK[p.type].label, id: p.id }; }
    // 荷物のボタンは 8 秒だけ（ずっと出ると「立ち上がる」が押せない）
    if (!g.bag) { const q = seatFront(g, seat, (q) => q.heavy && !q.bagDone && g.t - (q.heavyT || 0) < 8); if (q) return { act: 'bag', label: '🎒 荷物を持ってあげる', id: q.id }; }
    return null;
  }
  function seatAct(g, pr) { // seatPrompt のボタンを押したとき（true：ここで処理した）
    const pl = g.player, p = person(g, pr.id);
    switch (pr.act) {
      case 'trip': if (p) doTrip(g, p); return true;
      case 'shoulder': if (p) { g.seatEv = null; g.stats.shoulders = (g.stats.shoulders || 0) + 1; bubble(g, p, 'zzz…むにゃ…', 2); hurtMind(g, 3, '肩が重い'); deed(g, 20, '寝ている人に肩を貸した'); } return true;
      case 'candy': if (p) { g.seatEv = null; bubble(g, p, 'はい、どうぞ〜♪', 2); pl.stamina = Math.min(C.MAX_STAMINA, pl.stamina + 12); pl.mind = Math.min(C.MAX_MIND, pl.mind + 6); g.stats.candy = (g.stats.candy || 0) + 1; toast(g, '🍬 アメちゃんをもらった（体力+12）', 'good'); emit(g, { type: 'sfx', name: 'drink' }); } return true;
      case 'tell': case 'listen': if (p) {
        g.seatEv = null; g.stats.talks = (g.stats.talks || 0) + 1; p.told = true; p.expr = 'happy'; p.exprT = 3;
        const st = stationName(g, Math.max(p.dest || 0, g.station + 1));
        bubble(g, p, pr.act === 'tell' ? 'ありがとう！ 私は「' + st + '」で降ります' : '…というわけじゃ。わしは「' + st + '」で降りるよ', 3);
        deed(g, pr.act === 'tell' ? 20 : 12, pr.act === 'tell' ? '観光客に道を教えた' : 'お年寄りの話を聞いてあげた');
        if (pr.act === 'listen') pl.mind = Math.min(C.MAX_MIND, pl.mind + 8);
      } return true;
      case 'bag': if (p && !g.bag) { g.bag = { id: p.id }; p.bagDone = true; p.expr = 'happy'; p.exprT = 3; bubble(g, p, 'まぁ、すみません！ 助かります', 2.2); toast(g, '🎒 荷物を預かった。この人が降りるときに返そう', 'good'); } return true;
    }
    return false;
  }
  function doPunch(g) {
    const pl = g.player;
    if (pl.seat >= 0 && g.seatEv && g.seatEv.k === 'lean' && pl.punchCD <= 0) { // ③ 押し返す
      const p = person(g, g.seatEv.id); g.seatEv = null; pl.punchCD = 0.5;
      if (p) { p.sleep = 0; p.expr = 'surprised'; p.exprT = 2.5; bubble(g, p, 'んがっ！？ …す、すみません', 2); emit(g, { type: 'sfx', name: 'push' }); addKarma(g, 5, '寝ている人を押し返した'); pl.mind = Math.min(C.MAX_MIND, pl.mind + 8); g.stats.pushBack = (g.stats.pushBack || 0) + 1; }
      return;
    }
    if (pl.punchCD > 0 || pl.seat >= 0) return;
    pl.punchCD = 0.42; pl.punchAnim = 0.3;
    pl.stamina = Math.max(0.1, pl.stamina - 1);
    emit(g, { type: 'sfx', name: 'whoosh' });
    if (pl.finT > 0 && finisher(g)) return;
    if (speakerNear(g)) { hitSpeaker(g, pl.buffs.protein > 0 ? 2 : 1); return; }
    const wp = pl.carrying && pl.carrying.weapon || 1; // ☂ 武器を持っていると攻撃力が上がり、少し遠くまで届く
    if (wp > 1) emit(g, { type: 'sfx', name: 'whoosh' });
    let tid = aimTarget(g, PUNCH_R * (wp > 1 ? 1.5 : 1), true); if (tid < 0) tid = foeNear(g);
    punchHit(g, tid, wp, false);
    if (wp > 1) for (const p of g.people.slice()) if (p.id !== tid && isFoe(g, p) && p.state !== 'ko' && dist2(p.x, p.z, pl.x, pl.z) < PUNCH_R * 1.5 && angTo(pl, p.x, p.z) < 1.0) punchHit(g, p.id, wp, false); // ☂ 剣のように振る：前の扇形にいる悪者にはまとめて当たる（2026-12-15・本人）
  }
  // 💥 パリィのあとの一撃（2026-11-17・本人：パリィのメリットを大きく）：パリィしてから FIN_T 秒のあいだのパンチは、モーションが変わって一撃で倒す。
  //   相手が 2.2m 以内なら照準がずれていても当たる（よろめいて体がずれるため）。プレイヤー同士はトドメ
  function finisher(g) {
    const pl = g.player, R = 2.2;
    let id = -1;
    if (pl.finPi >= 0) { const P = g.players && g.players[pl.finPi]; if (P && !P.out && !P.down && Math.hypot(P.pl.x - pl.x, P.pl.z - pl.z) < R) id = PID + pl.finPi; }
    else { const p = person(g, pl.finId); if (p && p.state !== 'ko' && p.state !== 'gone' && p.state !== 'exit' && Math.hypot(p.x - pl.x, p.z - pl.z) < R) id = p.id; }
    if (id < 0) return false;
    pl.finT = 0; pl.punchCD = 0.6; pl.punchAnim = 0;
    emit(g, { type: 'finisher' }); emit(g, { type: 'sfx', name: 'bigPunch' });
    if (id >= PID) { const T = g.players[id - PID]; T.pl.stamina = Math.min(T.pl.stamina, 20); punchPlayer(g, id - PID, 1, false, true); }
    else { const p = person(g, id); p.finHit = true; punchHit(g, id, 999, false); p.finHit = false; }
    g.stats.finishers = (g.stats.finishers || 0) + 1;
    return true;
  }
  // 🎯 落とし物を投げる（2026-11-13・本人）：パンチ長押しのため具合（pow 0〜1）で飛ぶ距離が 2〜7m。照準の向きへ飛んで、途中の人（悪者・乗客・ほかのプレイヤー）に当たる
  //   悪者はパンチ 1 発分（入れ歯は 3 発分・謎の巻物は 5 発分）、ふつうの乗客はカルマ（殴ったときと同じ）、座っているプレイヤーには効かない。当たった・落ちた所に落とし物が残る（また拾って届けられる）
  //   2026-12-01 から：悪者（絡み屋・泥棒・スリ・乱暴者・帝王と子分）に当てたら種類に限らず一撃。落とし物はこわれる。魔王は THROW_POW のまま
  const THROW_MIN = 2, THROW_MAX = 7, THROW_POW = { teeth: 3, scroll: 5 };
  function throwRange(pow) { return THROW_MIN + (THROW_MAX - THROW_MIN) * clamp(pow || 0, 0, 1); }
  function throwTarget(g, R) { // 照準の向き（横から見た線）に沿って、いちばん手前の人
    const pl = g.player, fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    let best = -1, bt = 1e9, bh = 0;
    const ey = eyeY(g), tp = Math.tan(clamp(pl.pitch, -1.2, 1.2));
    // hy：頭の高さ。照準の上下の向きの線が、その人のところで頭のあたり（±0.17m）を通ったらヘッドショット（2026-11-13・本人）
    const chk = (id, x, z, hy) => { const dx = x - pl.x, dz = z - pl.z, t = dx * fx + dz * fz; if (t < 0.3 || t > R + 0.2) return; if (Math.abs(dx * fz - dz * fx) > 0.38) return; if (t < bt) { bt = t; best = id; bh = Math.abs(ey + tp * t - hy) < 0.17 ? 1 : 0; } };
    for (const p of g.people) { if (p.state === 'gone' || p.state === 'exit' || p.state === 'ko') continue; chk(p.id, p.x, p.z, headY(p) - 0.08); }
    if (g.multi) g.players.forEach((P, j) => { if (j !== g.pi && !P.out && !P.down) chk(PID + j, P.pl.x, P.pl.z, (P.pl.seat >= 0 ? C.EYE_SIT : C.EYE_STAND) + 0.02); });
    return { id: best, t: bt, head: !!bh };
  }
  function throwFoe(g, p) { // 投げて一撃で倒せる悪者（魔王はのぞく）
    const ch = g.chikan;
    if (ch && p.id === ch.chikanId) return ch.stage === 'active' || ch.stage === 'fight' || ch.stage === 'reported';
    if (p.state === 'ko' || p.maouGang && p.role === 'emperor') return false;
    if (p.role === 'emperor' && gangOf(g, p.id).some((q) => q.role === 'hench')) return false; // 子分がいるうちは届かない（パンチと同じ）
    return p.role === 'thief' || (p.role === 'suri' && !!p.loot) || !!p.brute;
  }
  function doThrow(g, pow) {
    const pl = g.player, it = pl.carrying;
    if (!it || pl.punchCD > 0 || pl.seat >= 0) return;
    pl.punchCD = 0.6; pl.punchAnim = 0.3; pl.carrying = null;
    emit(g, { type: 'sfx', name: 'whoosh' });
    const R = throwRange(pow), hit = throwTarget(g, R), fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    const d = hit.id >= 0 ? Math.max(0.3, hit.t - 0.25) : R;
    [it.x, it.z] = aisleClamp(pl.x + fx * d, pl.z + fz * d);
    it.taken = false; it.t0 = g.t; it.noticed = true; it.dropT = g.t; it.dropBy = g.pi; it.fly = 0.12 + d * 0.06; // fly：見た目で飛んでいる秒数
    g.stats.throws = (g.stats.throws || 0) + 1;
    // 💥 悪者に当てたら、落とし物の種類に限らず一撃（2026-12-01・本人：投げる人がいなかった）。落とし物はこわれて消える（拾って投げ放題にしない）。魔王は今までどおり
    const fp = hit.id >= 0 && hit.id < PID ? person(g, hit.id) : null;
    if (fp && throwFoe(g, fp)) {
      g.stats.throwKO = (g.stats.throwKO || 0) + 1;
      emit(g, { type: 'sfx', name: 'hit' }); if (hit.head) emit(g, { type: 'crit' });
      fp.finHit = true; punchHit(g, fp.id, 999, true); fp.finHit = false;
      toast(g, '💥 ' + (hit.head ? 'ヘッドショット！ ' : '') + '投げて一撃！（' + it.name + 'はこわれた）', 'good');
      return;
    }
    g.items.push(it);
    const pw0 = THROW_POW[it.key] || 1; // 何発分か：ふつうは 1、まれな入れ歯 3・とてもまれな謎の巻物 5（2026-11-13・本人と決めた）
    const pw = hit.head ? Math.ceil(pw0 * 1.5) : pw0; // 頭に当てたら 1.5 倍（切り上げ：1→2・3→5・5→8）
    if (hit.id >= 0) {
      punchHit(g, hit.id, pw, hit.head ? 'head' : true, pw0 * (hit.head ? 1.5 : 1));
      if (hit.head) { emit(g, { type: 'crit' }); g.stats.headshots = (g.stats.headshots || 0) + 1; }
      if (pw > 1 || hit.head) emit(g, { type: 'toast', text: (hit.head ? '🎯 ヘッドショット！ ' : '') + (it.key === 'teeth' ? '🦷 入れ歯アタック！' : it.key === 'scroll' ? '📜 謎の巻物アタック！' : '') + '（' + pw + ' 発分）', kind: 'good' });
    }
  }
  // パンチ・投げた落とし物が当たったとき（base：何発分か。投げた入れ歯は 2。thrown：投げてぶつけた）
  function punchHit(g, id, base, thrown, raw) {
    const pl = g.player;
    if (g.multi && id >= PID) { punchPlayer(g, id - PID, raw || base, thrown); return; } // 🆚 対戦版：ライバルは殴れない（2026-12-15・本人：悪いことはこっそり系に） // プレイヤーには切り上げない倍率（頭なら 1.5 倍）
    const p = id >= 0 ? person(g, id) : null;
    if (!p) return;
    const ch = g.chikan;
    let dmgMul = base * (pl.buffs.protein > 0 ? 2 : 1);
    const foe = ch && p.id === ch.chikanId && ch.stage !== 'done' || p.role === 'thief' || p.role === 'suri' && p.loot || p.brute && !(p.role === 'emperor' && gangOf(g, p.id).some(q => q.role === 'hench'));
    if (foe && p.state !== 'ko' && ST(g, 'atk') > 0 && g.r() < 0.04 * ST(g, 'atk')) { dmgMul++; emit(g, { type: 'crit' }); }
    if (ch && p.id === ch.chikanId && (ch.stage === 'active' || ch.stage === 'fight' || ch.stage === 'reported')) {
      if (ch.stage !== 'fight') {
        ch.stage = 'fight'; ch.fstate = 'idle'; ch.ft = 0.9; ch.pi = g.multi ? g.pi : 0;
        p.state = 'fight'; releaseSlot(g, p);
        bubble(g, p, ch.kind === 'boxer' ? 'ほう…やる気か' : 'な、なにを！', 1.8);
        const v = person(g, ch.victimId); if (v) { v.expr = 'surprised'; v.exprT = 3; }
        toast(g, '絡み屋との戦闘！ ' + (ch.kind === 'boxer' ? '（元ボクサーだ！）' : '') + ' 構えたらパンチでカウンター、当たる直前にガードでパリィ', 'warn');
      }
      let dmg = dmgMul;
      if (ch.fstate !== 'windup' && !(p.parryT > 0) && !p.finHit && g.r() < (ch.kind === 'boxer' ? 0.6 : ch.kind === 'small' ? 0.2 : 0.4)) {
        emit(g, { type: 'sfx', name: 'block' }); bubble(g, p, 'ガード！', 0.6); emit(g, { type: 'guarded', id: p.id });
        return;
      }
      if (ch.fstate === 'windup') { dmg += 1; ch.fstate = 'recover'; ch.ft = 0.9; g.stats.counters++; ch.counters++; emit(g, { type: 'counter' }); toast(g, 'カウンター！', 'good'); }
      ch.hp -= dmg; p.stunned = 0.25; p.expr = 'pain'; p.exprT = 0.6;
      emit(g, { type: 'sfx', name: p.finHit ? 'none' : 'punch' }); emit(g, { type: 'hit', id: p.id });
      if (ch.hp <= 0) {
        ch.stage = 'done'; p.state = 'ko'; p.expr = 'ko'; p.exprT = 999;
        const base = { small: 60, normal: 100, boxer: 180 }[ch.kind] + ch.counters * 10;
        g.stats.chikanKO++;
        const v = person(g, ch.victimId);
        if (v) { v.expr = 'happy'; v.exprT = 6; v.role = null; bubble(g, v, '助かりました…！', 2.5); }
        deed(g, base, '絡み屋を撃退した！');
        p.koT = 0;
        emit(g, { type: 'sfx', name: 'ko' }); emit(g, { type: 'koFx', id: p.id, big: ch.kind === 'boxer' || p.finHit ? 1 : 0, fin: p.finHit ? 1 : 0 }); // 💥 倒した演出（ヒットストップ・火花）
      }
      return;
    }
    if (ch && p.id === ch.chikanId && ch.stage === 'done') return; // 倒れた相手
    if (p.state === 'ko') return; // 倒れている人
    if (p.role === 'suri') { punchSuri(g, p, dmgMul); return; }
    if (p.brute) { punchBrute(g, p, dmgMul); return; }
    if (p.role === 'thief' && p.state !== 'ko') {
      p.thiefHp -= dmgMul; p.stunned = 0.3; p.expr = 'pain'; p.exprT = 0.6; p.pickT = 0; p.thiefGoal = null;
      emit(g, { type: 'sfx', name: 'punch' }); emit(g, { type: 'hit', id: p.id });
      if (p.thiefHp <= 0) {
        releaseSlot(g, p); p.state = 'ko'; p.expr = 'ko'; p.exprT = 999; p.koT = 0; p.fleeing = false; p.role = 'thiefKO';
        g.stats.thiefKO++;
        const n = p.stolen || 0;
        deed(g, 50 + 20 * n, n ? '泥棒を撃退！盗まれた物×' + n + 'を取り返した' : '泥棒を撃退！');
        emit(g, { type: 'sfx', name: 'ko' }); emit(g, { type: 'koFx', id: p.id, big: 0 });
        return;
      }
      if (!p.fleeing) {
        p.fleeing = true; releaseSlot(g, p); bubble(g, p, 'やべっ！', 1.2);
        toast(g, '泥棒だ！ 逃がすな！ 追いかけてもう一発', 'warn');
        const d = nearestDoor(p.x); p.state = 'walk'; p.tx = d + (p.x > d ? 0.3 : -0.3); p.tz = (p.z >= 0 ? 1 : -1) * 0.95; p.then = 'stand'; p.speed = 1.55;
      }
      return;
    }
    // 無関係の人
    // 見習い乗車（最初の 1 回）：1 回だけ止めて教える
    if (g.rookie && !g.rookieWarned) { g.rookieWarned = true; toast(g, '🔰 その人は悪者じゃないかも？ 関係ない人を殴るとカルマがたまって連行されます', 'warn'); return; }
    if (p.type === 'alien') g.stats.alienPunch++;
    if (g.newbie && !g.newbieWarned) { g.newbieWarned = true; toast(g, '⚠ 関係ない人を殴ると、カルマがたまって 100 で駅員に連行される。悪者は「照準を合わせて様子を見て」から', 'warn'); }
    g.stats.wrongPunch++;
    p.expr = 'angry'; p.exprT = 5; p.angry = 8; if (p.type === 'alien') bubble(g, p, 'ピギャッ!?', 2); else if (thrown) bubble(g, p, '痛っ！なに投げてるんですか！', 2); else say(g, p, 'hurt', 2);
    if (p.sleep) { p.sleep = 0; p.oversleep = false; }
    emit(g, { type: 'sfx', name: thrown ? 'hit' : 'punch' }); emit(g, { type: 'hit', id: p.id });
    if (vsOn(g) && g.pi >= 0) vsCrime(g, thrown ? '物をぶつけた' : '乗客を殴った'); // 🆚 関係ない乗客への暴力も悪いこと（見られたら通報される）
    addKarma(g, thrown === 'head' ? 30 : 20, thrown === 'head' ? '無関係の人の頭に物をぶつけた' : thrown ? '無関係の人に物をぶつけた' : '無関係の人を殴った');
    if (p.tough) { hurt(g, 18, 'ko'); bubble(g, p, 'やんのかコラァ！', 2); emit(g, { type: 'shake', amount: 1 }); }
  }

  // プレイヤー同士のパンチ：元気な相手はよろけるだけ。具合が悪そう（体力 20 以下）ならトドメで脱落
  function punchPlayer(g, j, base, thrown, fin) {
    const me = g.pi, T = g.players[j];
    if (!T || T.out || T.down) return;
    if (g.coop) return; // 共闘：仲間はなぐれない
    const tp = T.pl;
    if (tp.seat >= 0) { toast(g, '座っている人には効かない…', 'info'); return; } // 座っているプレイヤーはパンチ・投げた物でダメージを受けない（2026-11-13・本人）
    const mul = (base || 1) * (g.player.buffs.protein > 0 ? 2 : 1);
    if (!thrown && !fin && parryOk(g, tp)) { // 🛡 プレイヤー同士のパリィ（2026-11-17・本人）：殴った人がよろめいて、しばらく殴れない・パリィもできない
      const A = g.player; A.parryT = PARRY_T; A.stagger = PARRY_T; A.punchCD = Math.max(A.punchCD, PARRY_T);
      emit(g, { type: 'parried', i: j }); emit(g, { type: 'sfx', name: 'parry' }); emit(g, { type: 'shake', amount: 0.8 });
      toast(g, T.name + ' にパリィされた！ よろめいた…', 'bad');
      T.events.push({ type: 'parry', pi: me }); T.events.push({ type: 'sfx', name: 'parry' });
      T.stats.parries = (T.stats.parries || 0) + 1;
      tp.finT = FIN_T; tp.finPi = me; tp.finId = -1; // パリィした人の次のパンチはトドメ
      return;
    }
    if (vsOn(g)) { vsHitPlayer(g, j, mul, thrown); return; } // 🆚 対戦版：ライバルを殴れる・倒しても脱落なし（2026-12-15・本人）
    if (!fin) emit(g, { type: 'sfx', name: thrown ? 'hit' : 'punch' }); emit(g, { type: 'hitPlayer', i: j });
    T.stats.hitByP = (T.stats.hitByP || 0) + 1; // ほかのプレイヤーに殴られた回数（シェアの一言用）
    if (tp.stamina <= 20) {
      g.players[me].pko++;
      addKarma(g, 25, T.name + 'にトドメ');
      scorePts(g, KO_PTS, '👊 ' + T.name + ' を KO（スコアだけ・徳は増えない）');
      toast(g, T.name + ' にトドメを刺した！（スコア +' + KO_PTS + '）', 'warn');
      emit(g, { type: 'sfx', name: 'ko' }); emit(g, { type: 'koFx', pi: j, big: fin ? 1 : 0, fin: fin ? 1 : 0 }); // 💥 トドメの演出
      setCtx(g, j); emit(g, { type: 'killed', by: me, name: g.players[me].name }); gameOver(g, 'pko', { by: g.players[me].name, byI: me, text: g.players[me].name + (g.players[me].cpu ? '（🤖 CPU）' : '（👤 本物のプレイヤー）') + 'のパンチで床に沈んだ…' }); // 倒された瞬間に、人か CPU か分かる（2026-11-17・本人） setCtx(g, me); // killed：キルカメラ用（だれに・いつ）
    } else {
      addKarma(g, 15, T.name + (thrown ? 'に物をぶつけた' : 'を殴った'));
      tp.stamina = Math.max(1, tp.stamina - Math.round(8 * mul)); tp.stagger = 0.5; tp.hitFlash = 0.4;
      tp.hitBy = { i: me, t: g.t }; // 🚨 通報できる（REPORT）
      T.events.push({ type: 'toast', text: '🚨 ' + REPORT_T + ' 秒以内にドア横の非常通報ボタンで通報すると、殴った人を連行できる', kind: 'warn' });
      T.events.push({ type: 'toast', text: (g.anon ? 'だれか' : g.players[me].name) + (thrown === 'head' ? ' に頭へ物をぶつけられた！ 体力-' : thrown ? ' に物をぶつけられた！ 体力-' : ' に殴られた！ 体力-') + Math.round(8 * mul), kind: 'bad' });
      T.events.push({ type: 'shake', amount: 1 }); T.events.push({ type: 'sfx', name: 'hit' });
    }
  }

  // ---------------------------------------------------------------- 更新
  function update(g, dt, input) {
    if (g.over) return;
    input = input || {};
    dt = Math.min(dt, 0.1);
    g.t += dt;
    const keepUp = () => { if (g.practice && !g.over) { g.player.stamina = C.MAX_STAMINA; g.player.mind = 100; } }; // 練習乗車：体力・精神は減らない（操作を試しやすいように。2026-11-13）
    keepUp();
    if (g.platWait) { g.player.stamina = C.MAX_STAMINA; g.player.mind = 100; playerStep(g, dt, input); return; } // 🚉 乱入を待つあいだ：電車の来ないホームで歩けるだけ（2026-11-16・本人）
    if (!playerStep(g, dt, input)) return;
    updatePhase(g, dt);
    updatePeople(g, dt);
    updateEvents(g, dt);
    keepUp();
  }
  // 1 人分の操作と体の更新。脱落・終わりなら false
  // 🎭 しぐさ（GESTURE・2026-11-15・本人）：プレイヤーも乗客のふりができる。ほかの人（CPU も）からは、ふつうの乗客のしぐさに見える
  //   座って荷物をまとめるふりをすると、ライバルが「次で降りる」と思って前で待つ（わな）。タダ・同じしぐさは cd 秒あける
  const GESTS = { board: { name: '🪧 掲示板をチラ見', cd: 4 }, watch: { name: '⌚ 時計を見る', cd: 4 }, pack: { name: '🎒 荷物をまとめるふり', cd: 12, seat: true } };
  function doGesture(g, k) {
    const pl = g.player, G0 = GESTS[k]; if (!G0) return;
    pl.gcd = pl.gcd || {};
    if ((pl.gcd[k] || 0) > g.t) return;
    if (G0.seat && pl.seat < 0) { toast(g, '荷物をまとめるふりは、座っているときだけ', 'info'); return; }
    pl.gcd[k] = g.t + G0.cd; pl.looks = pl.looks || []; pl.watches = pl.watches || [];
    if (k === 'board') { pl.ganim = 'board'; pl.ganimT = 1.3; pl.looks.push(g.t); }
    else if (k === 'watch') { pl.ganim = 'watch'; pl.ganimT = 1.1; pl.watches.push(g.t); }
    else pl.gpack = g.t + 15;
    if (pl.looks.length > 8) pl.looks.shift(); if (pl.watches.length > 8) pl.watches.shift();
    g.stats.gestures = (g.stats.gestures || 0) + 1;
  }
  // プレイヤーの体のしぐさを、乗客と同じ様子のカードの文にする（game.js の playerObs）
  function gestureNotes(g, b) {
    const out = [], L = (b.looks || []).filter((t) => g.t - t < 30).length, W = (b.watches || []).filter((t) => g.t - t < 30).length;
    if (b.gpack > g.t && b.seat >= 0) out.push('🎒 荷物をまとめている');
    if (L) out.push('🪧 掲示板をチラ見 ×' + L + '（30秒）');
    if (W) out.push('⌚ 時計を見た ×' + W);
    if (b.vsSus > g.t) out.push('👀 キョロキョロしている…（あやしい？）'); // 🕵 CPU の怪しいくせ（2026-12-16）
    return out;
  }
  function playerStep(g, dt, input) {
    const pl = g.player;
    const isOver = () => g.multi ? g.players[g.pi].out : g.over;
    // 視点
    if (input.yaw != null) pl.yaw = input.yaw;
    if (input.pitch != null) pl.pitch = clamp(input.pitch, -1.2, 1.2);
    pl.punchCD = Math.max(0, pl.punchCD - dt); pl.punchAnim = Math.max(0, pl.punchAnim - dt); if (pl.waveT) pl.waveT = Math.max(0, pl.waveT - dt);
    if (input.gesture) doGesture(g, input.gesture);
    if (pl.ganimT) pl.ganimT = Math.max(0, pl.ganimT - dt);
    if (pl.gpack && (pl.seat < 0 || g.t > pl.gpack)) pl.gpack = 0;
    pl.hitFlash = Math.max(0, pl.hitFlash - dt); pl.confessCD = Math.max(0, pl.confessCD - dt); if (pl.drinkCD > 0) pl.drinkCD = Math.max(0, pl.drinkCD - dt); pl.stagger = Math.max(0, pl.stagger - dt); if (pl.parryT > 0) pl.parryT -= dt; if (pl.finT > 0) pl.finT -= dt;
    for (const k in pl.buffs) { pl.buffs[k] -= dt; if (pl.buffs[k] <= 0) { delete pl.buffs[k]; toast(g, (SKILLS.find(s => s.key === k) || {}).name + 'の効果が切れた', 'info'); } }
    if (pl.buffs.disguise && pl.seat < 0) disguiseStep(g, dt);
    if (pl.buffs.transfer) { // 乗換案内：座ったら終わり。案内した人が席を立ったら、あと 8 秒だけ光らせる
      const q = person(g, pl.navId);
      if (pl.seat >= 0) delete pl.buffs.transfer;
      else if ((!q || q.seat !== pl.nav) && pl.buffs.transfer > 8) pl.buffs.transfer = 8;
    }
    if (!pl.buffs.transfer) pl.nav = -1;
    if (g.guide) guideTick(g);
    if (pl.mode) { pl.modeT -= dt; if (pl.modeT <= 0) pl.mode = null; }
    pl.braceHeld = !!input.brace;
    if (input.bracePressed) { pl.prevBraceT = pl.lastBraceT; pl.lastBraceT = g.t; }

    // 移動（オンラインの参加者は自分の端末で動かして、場所だけ送ってくる）
    let moving = false;
    if (input.pos) { if (pl.seat < 0) { [pl.x, pl.z] = bodyClamp(g, pl, +input.pos[0] || 0, +input.pos[1] || 0); moving = !!input.mv; } }
    else if (pl.seat < 0) moving = movePlayer(g, pl, input, dt);
    pl.moving = moving;

    if (seatOn(g)) seatLife(g, dt); // 🪑 座っているあいだのこと
    if (input.gaze && g.view && !g.view.seen && seatOn(g)) seeView(g); // 🪟 「眺める」ボタン（2026-12-02・本人：向いただけで見た判定になると、見た実感がなかった）
    // 体力
    if (pl.seat >= 0) {
      const regen = g.mikiwame ? MK_REGEN : (g.classic ? 1.3 : C.SIT_REGEN) * (pl.fakeSleep ? 1.35 : 1) * (1 + 0.03 * ST(g, 'hp')); // 見極め線は座ると一気に回復
      pl.stamina = Math.min(C.MAX_STAMINA, pl.stamina + regen * dt);
      if (g.mikiwame) { pl.mind = Math.min(100, pl.mind + regen * dt); mkElder(g); }
      pl.mind = Math.min(C.MAX_MIND, pl.mind + C.MIND_REGEN * (pl.fakeSleep ? 1.6 : 1) * dt);
      g.stats.sitTime += dt;
      if (pl.fakeSleep) g.stats.tanuki += dt;
    } else {
      g.stats.standTime += dt;
      const standing = g.people.filter(p => p.state === 'stand' || p.state === 'walk' || p.state === 'fight').length;
      const crowd = clamp((standing - 4) / 18, 0, 1);
      let drain = C.STAND_DRAIN + C.CROWD_DRAIN * crowd + (moving ? C.WALK_DRAIN : 0) + (pl.braceHeld ? C.BRACE_DRAIN : 0);
      if (g.phase === 'stop') drain *= 0.7;
      if (g.hard) drain *= 1.25;
      if (g.rookie) drain *= 0.6; // 見習い乗車（最初の 1 回だけ）
      drain *= warmup(g); // 🔰 慣らし：1〜2 駅目は立っていてもほとんど減らない
      if (g.speaker && g.speaker.on && !g.speaker.broken && dist2(g.speaker.x, g.speaker.z, pl.x, pl.z) < 4) drain += 0.35; // うるさくて疲れる
      if (g.endless && g.station > 11) drain *= 1 + Math.min(2, (g.station - 11) * 0.05);
      drain *= 1 - 0.02 * ST(g, 'hp');
      if (pl.buffs.legs > 0) drain = pl.braceHeld ? C.BRACE_DRAIN * 0.5 : 0;
      if (vsOn(g)) pl.stamina = Math.max(Math.min(pl.stamina, VS.STAM_FLOOR), pl.stamina - drain * dt); // 🆚 対戦版：立っているだけでは VS.STAM_FLOOR より下がらない（弱るのは殴られたとき）
      else pl.stamina -= drain * dt;
      if (pl.stamina <= 0) { pl.stamina = 0; gameOver(g, 'collapse'); return false; }
    }

    // うるさいと心がすり減る（爆音スピーカー・大声電話の近く）
    if (g.speaker && g.speaker.on && !g.speaker.broken && dist2(g.speaker.x, g.speaker.z, pl.x, pl.z) < 4) hurtMind(g, 0.6 * dt, '');
    else if (g.people.some((q) => q.role === 'caller' && q.state !== 'ko' && q.state !== 'gone' && dist2(q.x, q.z, pl.x, pl.z) < 3)) hurtMind(g, 0.4 * dt, '');
    warneeHurt(g, dt); bxHurt(g, dt);
    if (g.tutorial) pl.mind = Math.max(pl.mind, 40);
    if (isOver()) return false;
    // 狸寝入り
    if (input.fakeSleep) { if (pl.seat >= 0) { pl.fakeSleep = !pl.fakeSleep; emit(g, { type: 'sfx', name: pl.fakeSleep ? 'snore' : 'sit' }); } }

    // 照準
    g.aim = pl.fakeSleep ? -1 : aimTarget(g, 7);
    // スキル
    if (input.skill != null && input.skill >= 0) useSkill(g, input.skill); // 🆚 対戦版も、今あるスキルを全部使える（2026-12-16・本人。前は変装だけ）
    // 行動
    g.prompt = pl.fakeSleep ? { act: 'wake', label: '目を開ける' } : computePrompt(g);
    if (input.action && g.prompt) { doAction(g); g.prompt = pl.fakeSleep ? { act: 'wake', label: '目を開ける' } : computePrompt(g); }
    if (input.throwPow != null && pl.carrying && !pl.fakeSleep) doThrow(g, input.throwPow);
    else if (input.punch && !pl.fakeSleep && (!pl.carrying || pl.carrying.weapon)) doPunch(g); // ☂ 武器（傘）は投げずに振る // 落とし物を持っているときのパンチは「投げる」（長押しで飛距離）
    if (isOver()) return false;

    // 優先が必要な人を無視
    const pr = priorityNear(g);
    if (pr && pl.seat >= 0) {
      pl.ignoreT += dt;
      if (pl.ignoreT > 3) {
        const rate = (pl.fakeSleep ? 0.15 : 0.55) * (g.seats[pl.seat].pri ? 1.8 : 1);
        pl.karma = Math.min(C.MAX_KARMA, pl.karma + rate * dt);
        if (g.r() < dt * 0.15 && !pl.fakeSleep) {
          const glare = g.people.filter(p => p.state === 'seated' && p.sleep === 0 && dist2(p.x, p.z, pl.x, pl.z) < 3);
          for (const q of glare.slice(0, 2)) { q.expr = 'glare'; q.exprT = 2.5; }
        }
      }
    } else pl.ignoreT = 0;

    if (g.tutorial) { pl.stamina = Math.max(pl.stamina, 40); pl.karma = Math.min(pl.karma, 60); } // チュートリアルでは負けない
    if (vsOn(g)) { pl.stamina = Math.max(pl.stamina, 1); pl.mind = Math.max(pl.mind, 60); pl.karma = 0; } // 🆚 対戦版：精神・カルマでは倒れない。体力はライバルに殴られて 20 以下でもう一発で KO（2026-12-15・本人）
    if (g.bossTest) { pl.stamina = Math.max(pl.stamina, 15); pl.mind = Math.max(pl.mind, 15); pl.karma = Math.min(pl.karma, 80); } // ボス駅テストでは倒れない
    if (pl.karma >= C.MAX_KARMA) { g.stats.arrestedAt = nextStation(g); gameOver(g, 'arrest'); return false; }
    return !isOver();
  }

  // 立っているプレイヤーの移動（混雑で遅くなる・人に押される）。動いたら true
  const BUMP_R = 0.3; // 立っている人とぶつかる距離（2026-12-01・アンケート：立っている人の当たり判定がきつい・ぶつかりやすすぎる。前は 0.42）
  const SHOVE_MIND = 0; // 押しのけても精神は減らない（2026-12-01・本人／アンケート「ぶつかりやすすぎる」など。前は 1 人ごとに -2）
  function movePlayer(g, pl, input, dt) {
    let moving = false, mvDir = null;
      let mx = input.mx || 0, mz = input.mz || 0;
      const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
      if (pl.braceHeld) { mx *= 0.25; mz *= 0.25; }
      if (ml > 0.05) {
        const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw);
        const spd = (pl.st && pl.st.spd) || 0;
        let sp = C.PLAYER_SPEED * (1 + 0.02 * spd) * (pl.stagger > 0 ? 0.4 : 1);
        // 混雑による減速
        let crowd = false;
        for (const p of g.people) {
          if (p.state === 'gone' || p.state === 'seated') continue;
          if (dist2(p.x, p.z, pl.x, pl.z) < 0.5) { crowd = true; break; }
        }
        if (crowd) sp *= 0.55 + 0.015 * spd;
        let nx = pl.x + (fx * mz + rx * mx) * sp * dt, nz = pl.z + (fz * mz + rz * mx) * sp * dt;
        [nx, nz] = bodyClamp(g, pl, nx, nz);
        pl.x = nx; pl.z = nz; moving = true;
        const vl = Math.hypot(fx * mz + rx * mx, fz * mz + rz * mx) || 1; mvDir = [(fx * mz + rx * mx) / vl, (fz * mz + rz * mx) / vl];
      }
      // 人との押し合い（やわらかい当たり）。進む先にいる立っている人は、精神をけずって押しのける（SHOVE・2026-11-15・本人：動けなくなるときがあった）
      let shoved = 0;
      for (const p of g.people) {
        if (p.state === 'gone' || p.state === 'seated' || p.state === 'exit' && Math.abs(p.z) > 1.4) continue;
        const d = dist2(p.x, p.z, pl.x, pl.z), m = BUMP_R;
        if (d < m && d > 0.001 && mvDir && (p.state === 'stand' || p.state === 'walk') && !p.hold && p.state !== 'ko' && p.state !== 'fight') {
          const ux = (p.x - pl.x) / d, uz = (p.z - pl.z) / d;
          if (ux * mvDir[0] + uz * mvDir[1] > 0.25) { // 前にいる人：横へずらす（自分は止まらない）
            const side = (ux * mvDir[1] - uz * mvDir[0]) >= 0 ? 1 : -1, k = (m - d) * 0.9;
            [p.x, p.z] = aisleClamp(p.x + (ux + side * mvDir[1] * 0.8) * k, p.z + (uz - side * mvDir[0] * 0.8) * k);
            if (!(p.shovedT > g.t)) { p.shovedT = g.t + 2.5; shoved++; p.expr = 'angry'; p.exprT = 1.5; if (g.r() < 0.35) say(g, p, 'shoved', 1.1); }
            continue;
          }
        }
        if (d < m && d > 0.001) {
          const push = (m - d) * 0.35;
          pl.x += (pl.x - p.x) / d * push; pl.z += (pl.z - p.z) / d * push;
          [pl.x, pl.z] = bodyClamp(g, pl, pl.x, pl.z);
        }
      }
      if (g.multi) for (const P of g.players) {
        const o = P.pl; if (o === pl || P.out || P.away || o.seat >= 0) continue;
        const d = dist2(o.x, o.z, pl.x, pl.z), m = 0.45;
        if (d < m && d > 0.001 && mvDir && (o.x - pl.x) / d * mvDir[0] + (o.z - pl.z) / d * mvDir[1] > 0.25) { const k = (m - d) * 0.7; [o.x, o.z] = bodyClamp(g, o, o.x + (o.x - pl.x) / d * k, o.z + (o.z - pl.z) / d * k); if (!(o.shovedT > g.t)) { o.shovedT = g.t + 2.5; shoved++; } continue; } // ほかのプレイヤー（CPU も）も押しのける
        if (d < m && d > 0.001) { const push = (m - d) * 0.4; pl.x += (pl.x - o.x) / d * push; pl.z += (pl.z - o.z) / d * push; [pl.x, pl.z] = bodyClamp(g, pl, pl.x, pl.z); }
      }
      if (shoved && pl === g.player) { g.stats.shoves = (g.stats.shoves || 0) + shoved; hurtMind(g, SHOVE_MIND * shoved, '人を押しのけた'); }
        return moving;
  }

  // ---------------------------------------------------------------- オンライン（複数プレイヤー）の更新
  // inputs[i]：i 人目の操作（CPU は自動）。ホストの端末だけが呼ぶ
  function updateMulti(g, dt, inputs) {
    if (g.over) return;
    dt = Math.min(dt, 0.1);
    g.t += dt;
    for (let i = 0; i < g.players.length; i++) {
      const P = g.players[i];
      setCtx(g, i);
      if (P.out) { if (P.ghost) ghostStep(g, dt, (inputs && inputs[i]) || {}); continue; }
      if (P.respawnAt) { if (g.t >= P.respawnAt) mpRespawnNow(g, P); else continue; } // ⚔ 対戦：倒れているあいだは動けない
      const inp = P.cpu ? botInput(g, i) : ((inputs && inputs[i]) || {});
      playerStep(g, dt, inp);
      if (inp.vsRep && vsOn(g) && !P.out) vsReport(g, inp.vsRep === true ? g.aim : inp.vsRep);
      if (inp.vsPocket && P.cpu && vsOn(g) && !P.out) { const q = person(g, inp.vsPocket); if (q && vsPocketPrompt(g, q, dist2(q.x, q.z, P.pl.x, P.pl.z))) vsPocket(g, q.id); } // 🫳 CPU のスリ
      if (P.pl.vsPick > 0) P.pl.vsPick = Math.max(0, P.pl.vsPick - dt);
      if (g.readOn && !P.out) mkTrack(g); // 🎯 だれの前に立っているか（人ごと）
    }
    setCtx(g, -1);
    updatePhase(g, dt);
    if (!g.over) { updatePeople(g, dt); updateEvents(g, dt); trickCheck(g); }
    if (g.worldEvents.length) { for (const P of g.players) for (const e of g.worldEvents) P.events.push(e); g.worldEvents.length = 0; }
    for (const P of g.players) if (P.events.length > 300) P.events.splice(0, P.events.length - 300);
    if (!g.over && g.players.every(P => P.out && !P.ghost) || !g.over && g.players.every(P => P.out)) { g.over = true; g.result = { cause: 'end' }; }
    if (g.loopRide && !g.over) { riderTick(g); if (g.players.some((P) => !P.rider && P.out) && !g.keepWatch) { g.over = true; g.result = { cause: 'end' }; } } // keepWatch：倒れたあと相手を見続けているあいだは終わらない（game.js）
    if (!g.over && g.survival) { // 生き残り：残りが 1 人になったら、その人の勝ち（終点まで行かなくても）。人間がみんな脱落したら、そこで終わり
      const alive = g.players.filter((P) => !P.out);
      if (alive.length <= 1 || g.players.filter((P) => !P.cpu).every((P) => P.out)) {
        if (alive.length === 1) { const W = alive[0]; setCtx(g, W.i); gameOver(g, 'clear', { last: true }); setCtx(g, -1); }
        g.over = true; g.result = { cause: 'end' };
      }
    }
  }
  // 脱落したあとの「ニセ乗客」：座っている人にウソの降りるサインを出させる
  const FAKE_KINDS = [['board', '掲示板をチラ見'], ['watch', '時計を見る'], ['pack', '荷物をまとめる']];
  function ghostStep(g, dt, input) {
    const pl = g.player, P = g.players[g.pi];
    if (input.yaw != null) pl.yaw = input.yaw;
    if (input.pitch != null) pl.pitch = clamp(input.pitch, -1.2, 1.2);
    if (input.pos) [pl.x, pl.z] = aisleClamp(+input.pos[0] || 0, +input.pos[1] || 0);
    else ghostMove(pl, input, dt);
    P.fakeCD = Math.max(0, (P.fakeCD || 0) - dt);
    const id = aimTarget(g, 7);
    const t = id >= 0 && id < PID ? person(g, id) : null;
    g.aim = id < PID ? id : -1;
    g.prompt = t && t.state === 'seated' ? { act: 'fake', label: P.fakeCD > 0 ? 'ウソのサイン（' + Math.ceil(P.fakeCD) + '秒）' : 'ウソの降りるサインを出させる', id: t.id } : null;
    if (input.action && g.prompt && P.fakeCD <= 0) {
      const k = FAKE_KINDS[(P.fakeN = ((P.fakeN || 0) + 1)) % FAKE_KINDS.length];
      if (k[0] === 'board') { t.anim = 'board'; t.animT = 1.3; t.looks.push(g.t); }
      else if (k[0] === 'watch') { t.anim = 'watch'; t.animT = 1.1; t.watches.push(g.t); }
      else { t.packing = true; t.fakePackT = g.t + 8; }
      t.sleep = 0; t.fakeUntil = g.t + 10; t.fakeBy = g.pi;
      P.fakeCD = 2.5;
      emit(g, { type: 'toast', text: '👻 ' + k[1] + 'させた', kind: 'info' });
    }
  }
  function ghostMove(pl, input, dt) {
    let mx = input.mx || 0, mz = input.mz || 0;
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    if (ml > 0.05) {
      const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw);
      [pl.x, pl.z] = aisleClamp(pl.x + (fx * mz + rx * mx) * 2.4 * dt, pl.z + (fz * mz + rz * mx) * 2.4 * dt);
    }
  }
  // 通信が切れた・部屋を出たプレイヤーを脱落にする
  function dropPlayer(g, i, cause) { const prev = g.pi; setCtx(g, i); gameOver(g, cause || 'leave'); setCtx(g, prev); }
  // ウソのサインにだまされて、その人の前に立ったプレイヤーを数える
  function trickCheck(g) {
    for (const p of g.people) {
      if (!(p.fakeUntil > g.t) || p.state !== 'seated') continue;
      const s = g.seats[p.seat]; if (!s) continue;
      g.players.forEach((P, i) => {
        if (P.out || i === p.fakeBy || P.pl.seat >= 0) return;
        if (dist2(P.pl.x, P.pl.z, s.x, s.fz) > 0.6) return;
        p.fooled = p.fooled || {};
        if (p.fooled[i]) return;
        p.fooled[i] = 1;
        const G = g.players[p.fakeBy]; if (!G) return;
        G.tricks++;
        G.events.push({ type: 'toast', text: '👻 ' + P.name + ' がだまされた！（いたずら +1）', kind: 'good' });
      });
    }
  }
  // CPU のプレイヤー（様子を見て、降りそうな人の前で待つ）
  // CPU の強さ（CPU 戦：初級 1・中級 2・上級 3。0 は前からの CPU）
  //   react：座れると分かってから座るまで（秒）・miss：席の読みの外れやすさ・brace：揺れで踏ん張る確率・hunt：弱った人にトドメを刺しに行く体力の線（0 はしない）・steal：スる
  const CPU_LV = [
    { st: { hp: 3, spd: 3, atk: 4, def: 4, guts: 3, eye: 3 }, react: [0.35, 0.85], miss: 0, brace: 1, hunt: 0, steal: 0 },
    { name: '初級', st: { hp: 0, spd: 0, atk: 0, def: 0, guts: 0, eye: 0 }, react: [1.4, 2.2], miss: 8, brace: 0.35, hunt: 0, steal: 0 },
    { name: '中級', st: { hp: 3, spd: 3, atk: 3, def: 3, guts: 2, eye: 2 }, react: [0.4, 0.65], miss: 2, brace: 0.85, hunt: 28, steal: 0.5 },
    { name: '上級', st: { hp: 4, spd: 4, atk: 3, def: 3, guts: 3, eye: 3 }, react: [0.3, 0.5], miss: 0, brace: 1, hunt: 26, steal: 1 },
  ];
  function botInput(g, i) {
    const P = g.players[i], pl = P.pl, L = P.L || CPU_LV[P.lv] || CPU_LV[0], mem = P.bot || (P.bot = { react: L.react[0] + ((i * 0.37) % 1) * (L.react[1] - L.react[0]) });
    const inp = { yaw: pl.yaw, pitch: 0 };
    if (g.phase === 'travel' && g.lurchPlan) for (const Lu of g.lurchPlan) if (Lu.warned && !Lu.done && g.phaseT > Lu.t - 0.55) { if (mem.br !== Lu) { mem.br = Lu; mem.brOk = g.r() < L.brace; } if (mem.brOk) inp.bracePressed = true; }
    const pr = g.prompt;
    if (vsOn(g) && vsBot(g, i, inp, mem)) return inp;
    if (pl.hitBy && g.t - pl.hitBy.t < REPORT_T && !g.coop && pl.seat < 0) { // 🚨 殴られた CPU は、ドア横の通報ボタンへ走る（ときどき）
      if (mem.repFor !== pl.hitBy.t) { mem.repFor = pl.hitBy.t; mem.repGo = g.r() < 0.7; }
      if (mem.repGo) {
        if (pr && pr.act === 'report') { inp.action = true; return inp; }
        let bx = 0, bz = 0, bd = 1e9; for (const d of DOORS) for (const sd of [-1, 1]) { const dd = dist2(pl.x, pl.z, d + 0.75, sd * 1.1); if (dd < bd) { bd = dd; bx = d + 0.75; bz = sd * 1.1; } }
        const dx = bx - pl.x, dz = bz - pl.z; inp.yaw = Math.atan2(-dx, -dz); inp.mz = 1; return inp;
      }
    }
    if (pl.plat) { // 🚉 ホームにいる：ドアの前で待って、開いたら乗りこむ
      const d = nearestDoor(pl.x), sd = g.doorSide || 1, tx = d, tz = g.doorsOpen ? sd * 0.6 : sd * 1.7;
      const dx = tx - pl.x, dz = tz - pl.z; if (Math.hypot(dx, dz) > 0.15) { inp.yaw = Math.atan2(-dx, -dz); inp.mz = 1; }
      return inp;
    }
    if (P.leaving) { // 環状線：降りる駅。立ってドアへ
      if (pl.seat >= 0) { if (pr && pr.act === 'stand') inp.action = true; return inp; }
      const dx = P.leaving[0] - pl.x, dz = P.leaving[1] - pl.z; inp.yaw = Math.atan2(-dx, -dz); inp.mz = 1; return inp;
    }
    { // 👶 ベビーカーの赤ちゃん（まだ笑っていない）を狙いに行く。善行の多いくせの CPU ほど行きやすい（ベビーカーごとに 1 回決める）
      const bp = g.people.find((q) => q.type === 'stroller' && !q.babyDone && q.state !== 'exit' && q.state !== 'gone');
      if (bp) {
        if (mem.babyFor !== bp.id) { mem.babyFor = bp.id; mem.babyGo = g.r() < 0.45 + (L.kind || 0) * 0.5; mem.babyT = g.t + 0.6 + g.r() * 2; }
        const cd = (bp.babyCD && bp.babyCD[i]) || 0;
        if (pr && pr.act === 'wave' && pr.id === bp.id && cd <= g.t && g.t > mem.babyT) { inp.action = true; mem.babyT = g.t + 0.8; return inp; }
        if (mem.babyGo && pl.seat < 0 && !(pr && pr.act === 'sit')) {
          const d = dist2(bp.x, bp.z, pl.x, pl.z), dx = bp.x - pl.x, dz = bp.z - pl.z;
          if (d < 9) { inp.yaw = Math.atan2(-dx, -dz); inp.pitch = -0.2; if (d > 1.6) inp.mz = 1; return inp; }
        }
        if (pl.seat >= 0 && dist2(bp.x, bp.z, pl.x, pl.z) < 3) { const dx = bp.x - pl.x, dz = bp.z - pl.z; inp.yaw = Math.atan2(-dx, -dz); inp.pitch = -0.1; }
      }
    }
    if (L.skill && L.skillK && g.r() < L.skillK * 0.004) { const k = SKILLS.findIndex((x) => x.key === L.skill); if (k >= 0 && pl.toku >= skillCost(g, k) + 10 && !(pl.buffs && pl.buffs[L.skill])) inp.skill = k; } // よく使うスキル（くせ）
    if (pl.seat >= 0) { if (pr && pr.act === 'give' && pl.stamina > 70 - (L.kind || 0) * 40) inp.action = true; else if (g.anon && !g.coop) { const rr = g.r(); if (rr < 0.0008) inp.gesture = 'board'; else if (rr < 0.0012) inp.gesture = 'pack'; } return inp; }
    if (pr && pr.act === 'sit') { if (!mem.sitSeen) mem.sitSeen = g.t; if (g.t - mem.sitSeen > mem.react) { inp.action = true; mem.sitSeen = 0; } return inp; }
    mem.sitSeen = 0;
    if (pr && pr.act === 'staff') { inp.action = true; return inp; }
    if (pr && pr.act === 'revive') { inp.action = true; return inp; }
    if (g.coop && pl.seat < 0) { const D = g.players.find((Q) => Q.down); if (D) { const dx = D.pl.x - pl.x, dz = D.pl.z - pl.z; inp.yaw = Math.atan2(-dx, -dz); inp.mz = 1; return inp; } } // 共闘の CPU：倒れた仲間のところへ
    if (pl.stamina < 30 && pl.toku >= skillCost(g, 1)) inp.skill = 1;
    if (pr && pr.act === 'steal' && L.steal && g.r() < L.steal * 0.05) { inp.action = true; return inp; } // スる（ときどき）
    if (L.hunt && !g.coop && pl.karma < 45 && pl.stamina > 25) { // カルマがたまってきたら・自分が弱っているときはやめる（連行されないように） // 弱ったライバル（体力が hunt 以下・立っている）を見つけたら、近づいてパンチ（トドメ）
      let T = null, td = 3.2;
      g.players.forEach((Q, j) => { if (j === i || Q.out || Q.down || Q.pl.seat >= 0 || Q.pl.stamina > L.hunt) return; const d = dist2(Q.pl.x, Q.pl.z, pl.x, pl.z); if (d < td) { td = d; T = Q; } });
      if (T) {
        const dx = T.pl.x - pl.x, dz = T.pl.z - pl.z;
        inp.yaw = Math.atan2(-dx, -dz); inp.pitch = Math.atan2((T.pl.seat >= 0 ? C.EYE_SIT : C.EYE_STAND) - 0.3 - eyeY(g), td);
        if (td > 1.1) inp.mz = 1; else if (pl.punchCD <= 0) inp.punch = true;
        return inp;
      }
    }
    let best = null, bs = -1e9;
    for (const p of g.people) {
      if (p.state !== 'seated') continue;
      const seat = g.seats[p.seat];
      let sc = p.looks.filter(t => g.t - t < 30).length * 2 + p.watches.filter(t => g.t - t < 30).length * 2 + (p.packing ? 6 : 0) - (p.sleep ? 5 : 0);
      if (p.type === 'tourist') sc -= 6;
      if (L.miss) sc += (((p.id * 7919 + i * 104729 + Math.floor(g.t / 6)) % 1000) / 1000 - 0.5) * L.miss * 2; // 初級・中級は読みがぶれる（6 秒ごとに考えが変わる）
      sc -= dist2(seat.x, seat.fz, pl.x, pl.z) * 0.3;
      // ほかのプレイヤーがもう前にいる席は避ける
      if (g.players.some((Q, j) => j !== i && !Q.out && dist2(Q.pl.x, Q.pl.z, seat.x, seat.fz) < 0.5)) sc -= 4;
      if (sc > bs) { bs = sc; best = seat; }
    }
    g.players.forEach((Q, j) => { // 座っているほかのプレイヤーのしぐさも読む（荷物をまとめるふりにだまされる）
      if (j === i || Q.out || Q.away || Q.pl.seat < 0) return;
      const b = Q.pl, seat = g.seats[b.seat];
      let sc = (b.looks || []).filter((t) => g.t - t < 30).length * 2 + (b.watches || []).filter((t) => g.t - t < 30).length * 2 + (b.gpack > g.t ? 6 : 0);
      if (sc <= 0) return;
      sc -= dist2(seat.x, seat.fz, pl.x, pl.z) * 0.3;
      if (sc > bs) { bs = sc; best = seat; }
    });
    if (g.anon && !g.coop) { const rr = g.r(); if (rr < 0.0012) inp.gesture = 'board'; else if (rr < 0.0022) inp.gesture = 'watch'; } // まぎれるために、ときどきしぐさをする
    if (best) {
      const dx = best.x - pl.x, dz = best.fz - pl.z, d = Math.hypot(dx, dz);
      if (d > 0.25) { inp.yaw = Math.atan2(-dx, -dz); inp.mz = 1; }
    }
    return inp;
  }
  // （CPU_LV は botInput の上）
  // ---------------------------------------------------------------- 環状線の CPU（RIDERS）
  // 本物のプレイヤーの名前と遊び方のくせ（styleOf の文字列）をまねて乗ってくる。opts.riders = [{ n: 名前, y: くせ }]
  function styleParse(y) { const o = {}; String(y || '').split(',').forEach((kv) => { const k = kv.split(':')[0], v = kv.slice(k.length + 1); if (k) o[k] = v === '' || isNaN(+v) ? v : +v; }); return o; }
  // くせ → CPU の強さ・性格（CPU_LV と同じ形）
  function styleLv(y) {
    const s = styleParse(y), cl = (x, a, b) => Math.max(a, Math.min(b, x)), has = y && String(y).indexOf('a:') === 0;
    if (!has) return Object.assign({}, CPU_LV[2]);
    const q = cl((s.q || 0) / 100, 0, 1), sits = s.s || 0, r0 = cl(1.5 - q * 0.9 - Math.min(sits, 10) * 0.04, 0.35, 1.6);
    return {
      st: CPU_LV[2].st, react: [r0, r0 + 0.35], miss: cl(6 - Math.min(sits, 10) * 0.5, 0, 8), brace: cl((s.b == null ? 60 : s.b) / 100, 0.2, 1),
      hunt: s.a >= 4 ? 30 : s.a >= 1 ? 24 : 0, steal: s.a >= 2 ? 0.6 : 0, kind: cl((s.d || 0) / 10, 0, 1),
      skill: ['brainwash', 'force', 'disguise'].indexOf(s.sk) < 0 ? s.sk || '' : '', skillK: cl((s.k || 0) / 10, 0, 1),
    };
  }
  function riderTick(g) {
    const R = g.loopRide;
    if (g.phase === 'stop' && (g.doorsOpen || (g.platStart && g.station === 0)) && R.st !== g.station) { R.st = g.station; riderStation(g); }
    for (const P of g.players) {
      if (!P.rider || P.away || !P.leaving) continue;
      if (dist2(P.pl.x, P.pl.z, P.leaving[0], P.leaving[1]) < 0.35 || g.phase !== 'stop' || g.phaseT > g.doorClose - 0.5) riderOff(g, P);
    }
  }
  function riderStation(g) {
    const R = g.loopRide, last = lastStation(g);
    for (const P of g.players) {
      if (!P.rider || P.away) continue;
      if (P.out || g.station >= last) { riderOff(g, P); continue; } // 倒れた CPU は駅で降ろす
      if (!P.leaving && g.station >= P.offAt) { const dx = DOORS.reduce((a, d) => (Math.abs(d - P.pl.x) < Math.abs(a - P.pl.x) ? d : a), DOORS[0]); P.leaving = [dx, g.doorSide * 1.25]; }
    }
    if (g.station >= last - 1 || (g.bossAt && g.bossAt[g.station])) return; // 終点の手前・ボス駅からは乗らない（ボス駅の助っ人はあとで）
    const away = g.players.filter((P) => P.rider && P.away), on = g.players.filter((P) => P.rider && !P.away).length;
    if (vsOn(g)) { if (g.station === 0) away.forEach((P) => riderOn(g, P)); return; } // 🆚 対戦版：4 人そろって始発から乗る（とちゅうからは乗らない）
    away.forEach((P, k) => { if (R.r() < (g.station === 0 && on + k === 0 ? 1 : 0.45)) riderOn(g, P); });
  }
  function riderOn(g, P) {
    const R = g.loopRide, aboard = g.players.filter((Q) => !Q.away).map((Q) => Q.name);
    let o = null;
    for (let t = 0; t < R.pool.length && !o; t++) { const c = R.pool[R.k++ % R.pool.length]; if (aboard.indexOf(c.n) < 0) o = c; }
    if (!o) o = { n: 'CPUの乗客' + (R.n + 1), y: '' };
    const L = styleLv(o.y), d = DOORS[R.r.int(0, DOORS.length - 1)], prev = g.pi;
    P.name = o.n; P.uid = o.u || ''; P.L = L; P.lv = 2; P.rid = ++R.n; P.bot = null; P.leaving = null; P.cpu = true; P.guest = false;
    P.pl = Object.assign(makePlayer(d + R.r.range(-0.3, 0.3), g.doorSide * 0.9), { toku: MP_TOKU, st: capStats(L.st, STAT_CAP_FAIR) });
    P.pl.yaw = g.doorSide > 0 ? 0 : Math.PI; P.stats = makeStats(); P.out = false; P.away = false; P.down = false; P.result = null; P.from = g.station;
    P.offAt = vsOn(g) ? 1e9 : g.station + R.r.int(3, 8); // 🆚 対戦版：ライバルは最後まで降りない
    if (g.platStart && g.station === 0 && !g.doorsOpen) { P.pl.plat = true; P.pl.z = g.doorSide * R.r.range(2.1, 2.9); P.pl.yaw = g.doorSide > 0 ? 0 : Math.PI; } // ホームスタート：CPU もホームから
    setCtx(g, prev);
    g.players.forEach((Q) => { if (!Q.cpu && !Q.away) Q.events.push({ type: 'toast', text: '🚃 ' + P.name + '（🤖）が乗ってきた！', kind: 'info' }); });
  }
  function riderOff(g, P) {
    const R = g.loopRide, pl = P.pl, prev = g.pi;
    if (pl.seat >= 0) { freeSeat(g, g.seats[pl.seat], -1); pl.seat = -1; }
    if (pl.carrying) { const it = pl.carrying; pl.carrying = null; [it.x, it.z] = aisleClamp(pl.x, pl.z); it.taken = false; it.t0 = g.t; g.items.push(it); }
    const sc = finalScoreOf(g, P.i).total, cause = P.result ? P.result.cause : 'off';
    R.log.push({ n: P.name, u: P.uid, s: sc, from: P.from, to: g.station, cause, g: P.guest ? 1 : 0 });
    P.away = true; P.out = true; P.leaving = null; pl.x = 999; pl.z = 0;
    setCtx(g, prev);
    g.players.forEach((Q) => { if (Q !== P && !Q.cpu && !Q.away) Q.events.push({ type: 'toast', text: (cause === 'off' ? '🚪 ' + P.name + ' が降りた（' : cause === 'leave' ? '🚪 ' + P.name + ' が電車を降りた（' : '💫 ' + P.name + ' は倒れて降ろされた（') + sc + '点）', kind: 'info' }); });
  }
  // 🚉 乱入（2026-11-16・本人：環状線にほかのプレイヤーが途中の駅から乗ってくる）：i 番目の席（いないか CPU）に、本物のプレイヤーを乗せる。
  //   CPU が乗っていたら先に降ろす。乗ったら倒れるまで（または 1 周まで）降りない。倒れたら次の駅で降ろす（CPU と同じ）
  // 🚉 乱入の待ち時間（2026-11-16・本人）：次に乱入を受け入れる駅でドアが開くまでの秒数。もう乗れない（終わりの手前・終わった）なら -1
  //   受け入れるのは、ドアが開いている・ボス駅でない・終わりの 2 駅手前より前の駅（game.js の loopHostTick と同じ条件）
  function boardEta(g) {
    if (!g || g.over) return -1;
    const last = lastStation(g), ok = (st) => st < last - 1 && !(g.bossAt && g.bossAt[st]);
    const stopLen = C.T_STOP + 0.8, cycle = stopLen + C.T_TRAVEL;
    let t, st = g.station;
    if (g.phase === 'stop') {
      const close = g.doorClose || C.T_STOP;
      if (ok(st) && g.phaseT < close) return Math.max(0, C.DOOR_OPEN - g.phaseT);
      t = Math.max(0, close + 0.8 - g.phaseT) + C.T_TRAVEL;
    } else t = Math.max(0, C.T_TRAVEL - g.phaseT);
    for (let k = 0; k < 400; k++) {
      st++;
      if (!ok(st) && st >= last - 1) return -1;
      if (ok(st)) return t + C.DOOR_OPEN;
      t += cycle;
    }
    return -1;
  }
  function guestOn(g, i, o) {
    const R = g.loopRide, P = g.players[i]; if (!R || !P || !P.rider) return false;
    if (!P.away) riderOff(g, P);
    const d = DOORS[R.r.int(0, DOORS.length - 1)], prev = g.pi;
    P.name = String(o.name || 'ライバル').slice(0, 14); P.uid = o.uid || ''; P.cpu = false; P.guest = true; P.L = null; P.lv = 0; P.rid = ++R.n; P.bot = null; P.leaving = null;
    P.pl = Object.assign(makePlayer(d + R.r.range(-0.5, 0.5), g.doorSide * R.r.range(2.2, 2.7)), { toku: MP_TOKU, st: capStats(o.stats || {}, STAT_CAP_FAIR) });
    P.pl.plat = true; // 🚉 乱入はホームから乗りこむ（ドアが閉まるまでにホームにいれば駆け込む：platBoardAll。2026-11-16・本人）
    P.pl.yaw = g.doorSide > 0 ? 0 : Math.PI; P.stats = makeStats(); P.out = false; P.away = false; P.down = false; P.result = null; P.from = g.station; P.offAt = 1e9;
    P.aim = -1; P.prompt = null; P.pko = 0; P.tricks = 0; P.ghost = false; P.events = [];
    const c = o.carry; // 🔁 前の電車から乗りかえてきた人：点数・徳・カルマ・体力・精神はそのまま（2026-11-18・本人。数はおかしくならない範囲に）
    if (c && typeof c === 'object') { const n = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d); Object.assign(P.pl, { earned: n(c.earned, 0, 20000, 0), toku: n(c.toku, 0, 9999, MP_TOKU), karma: n(c.karma, 0, 99, 0), stamina: n(c.stamina, 1, C.MAX_STAMINA, C.MAX_STAMINA), mind: n(c.mind, 1, C.MAX_MIND, C.MAX_MIND) }); }
    setCtx(g, prev);
    P.events.push({ type: 'toast', text: '🚉 乱入！ ' + stationName(g, g.station) + 'から乗りこんだ。だれがライバルか分からない…席を取り合え（倒れたら終わり）', kind: 'good' });
    g.players.forEach((Q) => { if (Q !== P && !Q.cpu && !Q.away) Q.events.push({ type: 'toast', text: '⚠ 本物のプレイヤーが乱入してきた！（だれかは分からない）', kind: 'warn' }); });
    return true;
  }
  // i 人目の最終スコア
  function finalScoreOf(g, i) { const prev = g.pi; setCtx(g, i); const r = finalScore(g); setCtx(g, prev); return r; }
  // ---------------------------------------------------------------- 共闘（COOP）
  // みんなのスコアの合計がチームのスコア。仲間はなぐれない。倒れた仲間はそばで「復活させる」：
  // 徳で払う（50 → 80 → 110…）。徳が足りなければ、チームのスコアから 2 倍（100 → 160 → 220…）を引く
  const reviveCost = (g) => 50 + 30 * (g.coopRev || 0);
  // オンライン（対戦）：落とし物を持っている、立っているプレイヤーをねらってそばに行くと「〇〇をスる」（共闘の仲間・座っている人からはスれない）
  function stealPrompt(g, aimId) {
    if (!g.multi || g.coop || g.pi < 0 || aimId < PID) return null;
    const pl = g.player; if (pl.carrying || pl.seat >= 0) return null;
    const j = aimId - PID, T = g.players[j];
    if (!T || j === g.pi || T.out || T.down || !T.pl.carrying || T.pl.seat >= 0) return null;
    if (dist2(T.pl.x, T.pl.z, pl.x, pl.z) > 1.3) return null;
    return { act: 'steal', label: '🫳 ' + T.pl.carrying.name + 'をスる（カルマ+）', id: j };
  }
  function revivePrompt(g) {
    if (!g.coop || g.pi < 0) return null;
    const pl = g.player; if (pl.seat >= 0) return null;
    for (let j = 0; j < g.players.length; j++) {
      const D = g.players[j]; if (j === g.pi || !D.down) continue;
      if (dist2(D.pl.x, D.pl.z, pl.x, pl.z) > 1.3) continue;
      const c = reviveCost(g);
      return { act: 'revive', label: '💊 復活させる（' + (pl.toku >= c ? '徳 ' + c : 'スコア −' + c * 2) + '）', id: PID + j };
    }
    return null;
  }
  function revive(g, j) {
    const D = g.players[j], pl = g.player; if (!g.coop || !D || !D.down || g.pi === j) return;
    const c = reviveCost(g);
    if (pl.toku >= c) pl.toku -= c; else g.coopPen += c * 2;
    g.coopRev++; g.stats.revives = (g.stats.revives || 0) + 1;
    D.out = false; D.down = false; D.result = null; g.outCount = Math.max(0, (g.outCount || 1) - 1);
    D.pl.stamina = Math.max(D.pl.stamina, 50); D.pl.mind = Math.max(D.pl.mind, 50); D.pl.karma = Math.min(D.pl.karma, 60); D.pl.stagger = 0;
    toast(g, '💊 ' + D.name + ' を復活させた！', 'good');
    D.events.push({ type: 'toast', text: '💊 ' + g.players[g.pi].name + ' に復活させてもらった！', kind: 'good' }, { type: 'revived' });
    emit(g, { type: 'sfx', name: 'clear' });
  }
  function teamScore(g) { if (!g.multi) return 0; let t = 0; g.players.forEach((P, i) => { t += finalScoreOf(g, i).total; }); return Math.max(0, t - (g.coopPen || 0)); }
  // 順位（スコアの高い順。同点なら長く残った人が上）
  function standings(g) {
    if (g.loopRide) { // 環状線：自分と、一緒に乗った CPU（降りた人も・いま乗っている人も）
      const me = g.players.find((P) => !P.rider), mi = g.players.indexOf(me), stn = (i) => stationName(g, i);
      const rows = [{ i: mi, name: me.name, cpu: false, score: finalScoreOf(g, mi).total, cause: me.result ? me.result.cause : 'alive', ride: '', st: me.stats.stations || 0 }];
      g.loopRide.log.forEach((l, k) => rows.push({ i: 1 + (k % 3), name: l.n, cpu: !l.g, uid: l.g ? l.u : '', score: l.s, cause: l.cause === 'off' ? '' : l.cause, ride: stn(l.from) + '〜' + stn(l.to), st: l.to - l.from }));
      g.players.forEach((P, i) => { if (P.rider && !P.away) rows.push({ i, name: P.name, cpu: !P.guest, uid: P.guest ? P.uid : '', score: finalScoreOf(g, i).total, cause: P.out && P.result ? P.result.cause : (P.guest ? 'alive' : ''), ride: stn(P.from) + '〜（乗車中）', st: g.station - P.from }); });
      const bad = (c) => (c && c !== 'clear' && c !== 'alive' ? 1 : 0);
      return rows.sort((a, b) => b.score - a.score || bad(a.cause) - bad(b.cause));
    }
    const rows = g.players.map((P, i) => ({ i, name: P.name, cpu: P.cpu, lv: P.lv, score: finalScoreOf(g, i).total, cause: P.result ? P.result.cause : (g.survival ? 'alive' : 'clear'), outOrder: P.outOrder || 99, tricks: P.tricks, pko: P.pko, alive: !P.out || (P.result && P.result.cause === 'clear') }));
    if (g.survival) return rows.sort((a, b) => (b.alive - a.alive) || (a.alive ? b.score - a.score : b.outOrder - a.outOrder) || b.score - a.score); // 生き残り：生き残った人が上（その中は点）、脱落した人は遅く脱落した人が上
    return rows.sort((a, b) => b.score - a.score || b.outOrder - a.outOrder);
  }

  function updatePhase(g, dt) {
    g.phaseT += dt;
    if (g.phase === 'travel') {
      if (vsOn(g)) vsEvTick(g);
      if (g.phaseT >= C.T_TRAVEL) {
        g.phase = 'stop'; g.phaseT = 0; g.station++; withEach(g, () => { g.stats.stations++; if (g.bal2 && g.player.seat >= 0) bonusPts(g, 8, '💺 座ったまま 1 駅'); });
        g.doorSide = g.nextDoorSide || 1; g.doorsOpen = false; g.doorClose = C.T_STOP;
        g.ann = stationName(g, g.station) + '、' + stationName(g, g.station) + '。お出口は' + (g.doorSide > 0 ? '右側' : '左側') + 'です。';
        emit(g, { type: 'arrive', station: g.station });
        if (vsOn(g)) vsArrive(g);
        emit(g, { type: 'sfx', name: 'brake' });
        withEach(g, () => bossJudge(g));
        if (g.mikiwame) mkArrive(g);
        if (!g.multi) stLogPush(g, false);
        if (g.station >= lastStation(g)) {
          if (vsOn(g)) vsEnd(g);
          if (g.multi) { withEach(g, () => gameOver(g, 'clear')); g.over = true; g.result = { cause: 'end' }; return; }
          gameOver(g, 'clear'); return;
        }
        // 洗脳中の人などを降ろす準備
      }
      // 予告アナウンス
      if (g.phaseT > C.T_TRAVEL - 9 && !g.annNext) { g.annNext = true; const n = stationName(g, g.station + 1); g.ann = '次は ' + n + '、' + n + '。'; emit(g, { type: 'announce', text: g.ann }); bossAnnounce(g); }
    } else {
      if (!g.doorsOpen && g.phaseT >= C.DOOR_OPEN && g.phaseT < g.doorClose) { g.doorsOpen = true; emit(g, { type: 'doors', open: true, side: g.doorSide }); emit(g, { type: 'sfx', name: 'door' }); }
      if (g.phaseT >= C.ALIGHT && !g.alighted) { g.alighted = true; startAlight(g); }
      if (g.phaseT >= C.BOARD && !g.boarded) { g.boarded = true; startBoard(g); }
      if (g.phaseT >= C.CLOSE_WARN && !g.warned) {
        g.warned = true; emit(g, { type: 'sfx', name: 'chime' }); emit(g, { type: 'announce', text: 'ドアが閉まります。ご注意ください。' });
        if (g.station > 0 && !g.tutorial && g.r.chance(0.3)) g.runner = { active: true, door: g.r.pick(DOORS), held: false };
      }
      if (g.phaseT >= g.doorClose && g.doorsOpen) {
        platBoardAll(g);
        g.doorsOpen = false; emit(g, { type: 'doors', open: false, side: g.doorSide }); emit(g, { type: 'sfx', name: 'door' });
        if (g.runner && g.runner.held) { // 駆け込みの人が乗る
          const p = spawn(g, g.r.pick(['salaryman', 'student', 'ol']), g.station);
          p.x = g.runner.door; p.z = g.doorSide * 1.6; g.people.push(p); p.expr = 'relief'; p.exprT = 3;
          bubble(g, p, 'すみません、ありがとう！', 2); placeStanding(g, p, false);
        }
        g.runner = null;
      }
      if (g.phaseT >= g.doorClose + 0.8) {
        g.phase = 'travel'; g.phaseT = 0; g.alighted = g.boarded = g.warned = g.annNext = false;
        if (g.readOn) mkAnswer(g);
        g.lurchPlan = planLurches(g);
        if (vsOn(g)) vsDepart(g);
        g.nextDoorSide = g.r.chance(0.5) ? 1 : -1;
        // 置いて行かれた落とし物の持ち主
        for (const it of g.items) { const o = person(g, it.owner); if (!o || o.state === 'gone') it.ownerGone = true; }
        g.items = g.items.filter(it => g.t - it.t0 < 100);
        withEach(g, (pl) => {
          if (pl.carrying) { const o = person(g, pl.carrying.owner); if (!o || o.state === 'gone') pl.carrying.ownerGone = true; }
          if (pl.carrying && !person(g, pl.carrying.owner) && !pl.carrying.told) { pl.carrying.told = true; toast(g, '持ち主は降りてしまった…次の駅で、開いたドアの近くの駅員に届けよう', 'warn'); }
        });
        emit(g, { type: 'depart' });
        emit(g, { type: 'sfx', name: 'depart' });
        g.ann = '';
      }
    }
  }
  function planLurches(g) {
    if (g.tutorial) return [];
    const n = ((g.hard ? 2 : 1) + (g.r.chance(0.45) ? 1 : 0)) * (hasRule(g, 'yure') ? 2 : 1); // 大揺れの日は 2 倍
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(g.r.range(4, C.T_TRAVEL - 4));
    return arr.sort((a, b) => a - b).map(t => ({ t, done: false, warned: false }));
  }

  // ---------------------------------------------------------------- 見極め線（MIKIWAME）
  // 悪者・落とし物・スキル・様子のカードなし。しぐさだけで降りる人を読む
  // 読み的中：席が空く 1.5 秒以上前から、その席の前に立っていた。座れたら、次の駅で自動で席を譲って、また読む
  function mkTrack(g) {
    const pl = g.player; if (pl.seat >= 0 || g.over) { pl.mkWatch = null; return; }
    let best = null, bd = 0.9;
    for (const s of g.seats) { if (s.occ < 0) continue; const d = dist2(s.x, s.fz, pl.x, pl.z); if (d < bd) { bd = d; best = s; } }
    if (!best) { pl.mkWatch = null; return; }
    if (!pl.mkWatch || pl.mkWatch.seat !== best.id || pl.mkWatch.occ !== best.occ) pl.mkWatch = { seat: best.id, occ: best.occ, since: g.t };
  }
  // 席を立った人のしぐさを覚えておく（ドアが閉まったら答え合わせ）
  function mkFreed(g, seat, by) {
    const p = person(g, by); if (!p) return;
    const okW = (pl) => { const w = pl && pl.mkWatch; return !!(w && w.seat === seat.id && w.occ === by && g.t - w.since >= 1.5); };
    seat.mkRead = g.multi ? false : okW(g.player);
    seat.mkReadBy = g.multi ? g.players.filter((P) => !P.out && okW(P.pl)).map((P) => P.i) : null; // 環状線：人ごとに読み的中を覚える
    const tells = [];
    if (p.packing) tells.push('かばん');
    const nl = (p.looks || []).filter((t) => g.t - t < 45).length; if (nl) tells.push('掲示板チラ見' + (nl > 1 ? '×' + nl : ''));
    if ((p.watches || []).some((t) => g.t - t < 45)) tells.push('時計');
    if (g.phase === 'travel') tells.push('早めに立つ');
    if (p.oversleep || p.wakeT) tells.push('寝過ごしかけ');
    g.mkFree.push({ tells, read: seat.mkRead });
  }
  function mkSit(g, seat) {
    const s = g.stats; s.mkSits = (s.mkSits || 0) + 1; s.mkCombo = s.mkCombo || 0; s.mkHits = s.mkHits || 0; s.mkBest = s.mkBest || 0;
    g.player.mkSitSt = g.station;
    const pt = g.mikiwame ? deed : scorePts; // たちっぱ線などは、座る・読みはスコアだけ（徳は増えない。2026-11-16・本人：座って徳が上がるのは納得できない）
    pt(g, g.mikiwame ? 20 : 15, '💺 座れた');
    const read = g.multi ? !!(seat.mkReadBy && seat.mkReadBy.indexOf(g.pi) >= 0) : seat.mkRead;
    if (read && g.t - seat.freedAt < 8) {
      s.mkHits++; s.mkCombo++; s.mkBest = Math.max(s.mkBest, s.mkCombo);
      pt(g, 30 * Math.min(5, s.mkCombo), '🎯 読み的中！' + (s.mkCombo > 1 ? '（' + s.mkCombo + '連続）' : ''));
      if (!g.mikiwame && s.mkCombo >= 3) emit(g, { type: 'moment', p: 200 + s.mkCombo * 20, text: '🎯 降りる人を ' + s.mkCombo + ' 連続で当てた' });
    } else { if (s.mkCombo > 1) toast(g, '読みのコンボがとぎれた…', 'info'); s.mkCombo = 0; }
    seat.mkRead = false; seat.mkReadBy = null;
  }
  // 座ると一気に回復（MK_REGEN）。満タンになったら、お年寄りが目の前に来て席を譲る（また立って読む）
  const MK_REGEN = 40;
  function mkArrive(g) { }
  function mkElder(g) {
    const pl = g.player, seat = g.seats[pl.seat]; if (!seat || g.over) return;
    if (pl.stamina < C.MAX_STAMINA - 0.5 || g.t - pl.sitT < 2) return;
    let e = pl.mkElder != null ? person(g, pl.mkElder) : null;
    if (!e || e.state === 'gone' || e.state === 'exit' || e.state === 'seated') {
      e = spawn(g, 'elderly', g.station, g.station + 2);
      [e.x, e.z] = aisleClamp(seat.x + (seat.x > 0 ? -1.4 : 1.4), seat.fz * 0.3);
      e.state = 'walk'; e.tx = seat.x; e.tz = seat.fz * 0.95; e.then = 'stand'; e.slot = -1; e.wantSeat = false; e.priority = 0;
      g.people.push(e); pl.mkElder = e.id; pl.mkElderT = g.t;
      say(g, e, 'sitOld', 1.6);
      return;
    }
    // 目の前に来たら（または 4 秒たったら）譲る
    if (dist2(e.x, e.z, seat.x, seat.fz) > 0.35 && g.t - pl.mkElderT < 4) return;
    playerStand(g);
    pl.z = seat.fz * 0.6; pl.x = seat.x + (e.x > seat.x ? -0.45 : 0.45); [pl.x, pl.z] = aisleClamp(pl.x, pl.z);
    seat.res = e.id; seat.gift = true; releaseSlot(g, e); e.state = 'walk'; e.tx = seat.x; e.tz = seat.fz; e.then = 'sit'; e.seatTarget = seat.id;
    e.expr = 'happy'; e.exprT = 4; bubble(g, e, 'あら、ありがとうねぇ', 2.2);
    pl.mkElder = null; g.stats.mkGive++;
    deed(g, 10, '席を譲った');
    toast(g, '🧓 体力満タン！ お年寄りに席を譲った。また降りる人を読もう', 'info');
  }
  function mkAnswer(g) {
    const f = g.mkFree; if (!f || !f.length) return;
    const cnt = {};
    for (const x of f) { if (!x.tells.length) cnt['合図なし'] = (cnt['合図なし'] || 0) + 1; for (const t of x.tells) { const k = t.replace(/×\d+$/, ''); cnt[k] = (cnt[k] || 0) + 1; } }
    const msg = '📝 答え合わせ：席を立ったのは ' + f.length + ' 人（' + Object.keys(cnt).map((k) => k + (cnt[k] > 1 ? '×' + cnt[k] : '')).join('・') + '）';
    if (g.multi) g.players.forEach((P) => { if (!P.cpu && !P.out) P.events.push({ type: 'toast', text: msg, kind: 'info' }); }); else toast(g, msg, 'info');
    g.mkFree = [];
  }
  function startAlight(g) {
    const ch = g.chikan;
    if (ch && (ch.stage === 'active' || ch.stage === 'reported') && ch.startStation < g.station) endChikan(g, ch.stage === 'reported' ? 'arrested' : 'escaped');
    for (const p of g.people) {
      if (p.state === 'gone' || p.state === 'ko' || p.state === 'fight') continue;
      if (p.dest <= g.station) {
        if (p.sleep && p.oversleep) { p.wakeT = g.r.range(0.6, 2.8); continue; } // 寝過ごし
        if (p.sleep) { p.sleep = 0; }
        leave(g, p);
      }
    }
  }
  function leave(g, p) {
    if (p.seat >= 0) { freeSeat(g, g.seats[p.seat], p.id); p.seat = -1; }
    releaseSlot(g, p);
    const d = nearestDoor(p.x);
    p.state = 'exit'; p.tx = d + (g.r() - 0.5) * 0.6; p.tz = g.doorSide * 1.2; p.then = 'out';
    p.packing = false; p.anim = 'none';
    if (p.role === 'thief' && p.stolen && !p.fleeing) toast(g, '…さっきの若者、盗んだ物を持って降りていった？', 'bad');
    if (p.role === 'tuber' && g.speaker && g.speaker.owner === p.id) g.speaker = null;
    if (p.role === 'suri' && p.loot) toast(g, p.caught ? 'スリに逃げられた…' : '…さっきの人、スリだった？ 財布を持って降りていった', 'bad');
    // 落とし物の持ち主が降りる
    for (const b of bodies(g)) { const it = b.carrying; if (it && it.owner === p.id) it.ownerLeaving = true; }
  }
  // 新ダイヤ（一人用の読むモード）だけ、駅の半分をすぎたら乗ってくる人を増やす（終点の手前で最大 +40%）。旧ダイヤ・見極め線・オンラインは前のまま
  const LATE_K = 0.4;
  function LATE_CROWD(g, frac) {
    if (!g.readOn || g.multi || g.mikiwame || g.classic || g.endless || g.hard || frac <= 0.5) return 0;
    return LATE_K * Math.min(1, (frac - 0.5) * 2);
  }
  function startBoard(g) {
    const st = g.station;
    let range = g.loop ? loopBoard(g, st) : st < LINE.length && !g.endless ? LINE[st].board : [3, 9];
    if (g.endless && st < LINE.length - 1) range = LINE[st].board;
    if (g.endless && st >= LINE.length - 1) range = [4 + Math.min(4, (st - 11) >> 2), 8 + Math.min(6, (st - 11) >> 1)];
    let n = g.r.int(range[0], range[1]);
    // 終点に向かってどんどん混む：後半の駅ほど乗ってくる人が多く、終点のひとつ手前でどっと乗ってくる
    const last = lastStation(g), frac = g.endless ? 0 : g.loop ? 0.8 : Math.min(1, st / Math.max(1, last)); // 環状線は最初から混んでいる（どの駅も同じくらい）
    if (!g.endless && st > 0 && st < last) { n = Math.max(n, 4) ; n = Math.round(n * (0.7 + 1.3 * frac)); if (st === last - 1 && !g.loop) n += 8; }
    const late = LATE_CROWD(g, frac); if (late) n = Math.round(n * (1 + late)); // 新ダイヤ：後半をもっと混ませる（2026-11-16・本人：メガネもビームもいらなかった）
    if (g.hard) n = Math.round(n * 1.4);
    if (g.tutorial) n = 0; // チュートリアル：乗ってくる人はいない
    const alive = g.people.filter(p => p.state !== 'gone' && p.state !== 'exit').length;
    n = Math.max(0, Math.min(n, C.MAX_PEOPLE + Math.round((12 + (late ? 4 : 0)) * frac) - alive));
    let i = 0;
    g.boardQueue = [];
    for (; i < n; i++) g.boardQueue.push({ at: g.phaseT + i * 0.32, type: pickType(g, st) });
    if (strollerAt(g, st)) { g.boardQueue.push({ at: g.phaseT + i * 0.32, type: 'stroller' }); g.strollerIn = st; }
    const thiefAboard = g.people.some(p => p.role === 'thief' && p.state !== 'ko');
    if (!g.endless && !g.mikiwame && st >= 2 && st <= lastStation(g) - 3 && !thiefAboard && !g.jiji && (g.thiefCount || 0) < 2 && g.r.chance(g.hard ? 0.4 : 0.25) && g.boardQueue.length)
      g.boardQueue.splice(g.r.int(0, g.boardQueue.length - 1), 0, { at: 0, type: 'thief' });
    if (g.endless && !g.bossRush && st >= 2 && !thiefAboard && g.r.chance(0.3) && g.boardQueue.length) g.boardQueue.splice(0, 0, { at: 0, type: 'thief' });
    if (g.storyThief && st >= 1 && st <= lastStation(g) - 2 && !thiefAboard && (g.thiefCount || 0) < g.storyThief && g.boardQueue.length) g.boardQueue.splice(0, 0, { at: 0, type: 'thief' }); // ストーリー：泥棒をかならず
    if (!bossBoard(g, st)) planVillains(g, st);
    g.boardQueue.forEach((q, k) => { q.at = g.phaseT + k * 0.32; });
  }
  function updateBoardQueue(g) {
    if (!g.boardQueue || !g.boardQueue.length || g.phase !== 'stop') return;
    while (g.boardQueue.length && g.boardQueue[0].at <= g.phaseT) {
      const q = g.boardQueue.shift();
      const p = spawn(g, q.type, g.station, q.type === 'thief' ? g.station + g.r.int(3, 5) : q.type === 'stroller' ? Math.min(lastStation(g), g.station + 5) : null);
      if (q.v) setupVillain(g, p, q.v);
      if (q.type === 'thief') { g.thiefCount = (g.thiefCount || 0) + 1; p.role = 'thief'; p.wantSeat = false; p.stolen = 0; p.thiefT = g.r.range(3, 7); p.thiefHp = 3; p.look.mask = g.r.chance(0.4); }
      const d = g.r.pick(DOORS);
      p.x = d + (g.r() - 0.5) * 0.6; p.z = g.doorSide * 1.7;
      g.people.push(p);
      // 空いている席へ（近いところ）
      let best = null, bd = 6;
      if (p.wantSeat) for (const s of g.seats) {
        if (s.occ >= 0 || s.res >= 0 || guideHold(g, s)) continue;
        if (s.pri && !p.priority && !p.priOK && p.type !== 'obachan' && p.type !== 'yankee') continue;
        const dd = dist2(s.x, s.fz, p.x, 0) + g.r() * 0.8;
        if (dd < bd) { bd = dd; best = s; }
      }
      if (!best && p.role === 'emperor') best = emperorKick(g, p);
      if (best) { best.res = p.id; p.state = 'walk'; p.tx = best.x; p.tz = best.fz; p.then = 'sit'; p.seatTarget = best.id; }
      else if (p.role === 'hench' || p.role === 'suri') { p.state = 'walk'; p.tx = p.x; p.tz = 0; p.then = 'stand'; }
      else if (p.priority && seatedBody(g) && g.r.chance(0.55)) {
        const s = g.seats[seatedPick(g, p).seat]; p.state = 'walk'; p.tx = s.x + (g.r() - 0.5) * 0.3; p.tz = s.fz; p.then = 'stand'; p.targetPlayer = true; p.targetSeat = s.id;
      } else placeStanding(g, p, false);
      if (q.type === 'ceo' || q.type === 'alien') emit(g, { type: 'rare', id: p.id });
      if (q.type === 'stroller') { toast(g, '👶 ベビーカーが乗ってきた！ 赤ちゃんを笑わせた人はカルマが全部消える（1 回だけ・早い者勝ち）', 'good'); emit(g, { type: 'sfx', name: 'chime' }); }
    }
  }

  function updatePeople(g, dt) {
    const pl = g.player;
    const ns = nextStation(g);
    const travelLeft = g.phase === 'travel' ? C.T_TRAVEL - g.phaseT : 0;
    updateBoardQueue(g);
    for (const p of g.people) {
      if (p.state === 'gone') continue;
      p.blink -= dt; if (p.blink < -0.13) p.blink = g.r.range(2, 5.5);
      if (p.exprT > 0) { p.exprT -= dt; if (p.exprT <= 0) p.expr = 'neutral'; }
      if (p.bubbleT > 0) { p.bubbleT -= dt; if (p.bubbleT <= 0) p.bubble = null; }
      if (p.angry > 0) p.angry -= dt;
      if (p.stunned > 0) p.stunned -= dt;
      if (p.animT > 0) { p.animT -= dt; if (p.animT <= 0) p.anim = 'none'; }
      const rem = p.dest - ns;

      // 寝過ごした人が飛び起きる
      if (p.wakeT > 0) {
        p.wakeT -= dt;
        if (p.wakeT <= 0) {
          p.sleep = 0; p.oversleep = false;
          if (g.phase === 'stop' && g.doorsOpen && g.phaseT < g.doorClose - 0.6) {
            p.expr = 'panic'; p.exprT = 3; say(g, p, 'wakeOff', 2); p.speed = 2.4;
            leave(g, p);
          } else {
            p.expr = 'sad'; p.exprT = 6; say(g, p, 'overslept', 2.5);
            p.dest = ns + g.r.int(1, 3); // 次で降りる気
            if (p.dest > lastStation(g)) p.dest = lastStation(g);
          }
        }
      }

      switch (p.state) {
        case 'seated': {
          // 行動のサイン
          if (g.phase === 'travel' && p.sleep === 0) {
            const T = TYPES[p.type];
            let lookRate = rem <= 0 ? 0.28 : rem === 1 ? 0.09 : rem === 2 ? 0.035 : 0.012;
            if (T.alwaysLook) lookRate = 0.2;
            if (T.noLook) lookRate = rem <= 0 ? 0.02 : 0.003;
            if (p.anim === 'none' && g.r() < lookRate * dt) { p.anim = 'board'; p.animT = 1.3; p.looks.push(g.t); }
            if (T.watch && p.anim === 'none' && g.r() < (rem <= 0 ? 0.06 : rem === 1 ? 0.045 : 0.012) * dt) { p.anim = 'watch'; p.animT = 1.1; p.watches.push(g.t); }
            if (rem <= 0 && travelLeft < 11 && !p.packing && g.r() < 0.35 * dt) { p.packing = true; }
            if (rem <= 0 && p.prep < 0) p.prep = g.r.chance(0.55) ? g.r.range(0.5, 6) : 0;
            if (rem <= 0 && p.prep > 0 && travelLeft < p.prep) { // 早めに立つ
              const seat = g.seats[p.seat]; freeSeat(g, seat, p.id); p.seat = -1;
              const d = nearestDoor(p.x);
              p.state = 'walk'; p.tx = d + (g.r() - 0.5) * 0.6; p.tz = (g.r() < 0.5 ? 1 : -1) * 0.95; p.then = 'stand'; p.leaving = true;
            }
            // フェイント：降りないのに降りるサイン（掲示板チラ見＋荷物まとめ）を出す人（およそ 18%・1 回の乗車で 1 回）
            // 乱数は使わない（今日のダイヤの電車が変わらないように）
            if (rem >= 1 && rem <= 3 && !p.feinted && !p.role && !p.priority && !p.fake && FEINT_OK[p.type] && feinter(p) && travelLeft < 4 + (p.id % 5)) {
              p.feinted = true; p.feintNow = true; p.packing = true; p.fakePackT = g.t + travelLeft + C.T_STOP + 3;
              if (p.anim === 'none') { p.anim = 'board'; p.animT = 1.3; } p.looks.push(g.t);
            }
            if (p.feintNow && !(p.fakePackT > g.t)) { p.feintNow = false; p.expr = 'surprised'; p.exprT = 2; bubble(g, p, (p.id % 2 ? '…あ、次だった' : '…まだだった'), 2); }
            if (rem > 0 && p.packing && !(p.fakePackT > g.t)) p.packing = false;
          }
          // 眠り：近づくと起きる
          if (g.phase === 'travel' && p.sleep && !p.oversleep && rem <= 1 && g.r() < 0.12 * dt) { p.sleep = 0; p.expr = 'sleepy'; p.exprT = 3; }
          if (p.role === 'hog' && p.hogSeat == null && !p.asked && g.r() < 0.5 * dt) hogClaim(g, p);
          if (!p.role && !p.sleep && !p.bubbleT && SAY.mutter[p.type] && g.r() < 0.008 * dt && dist2(p.x, p.z, g.player.x, g.player.z) < 25 && !(p.mutT > g.t)) { p.mutT = g.t + 30; say(g, p, 'mutter', 2.2); } // ひとりごと（近くの人だけ・同じ人は 30 秒あける）
          if (p.sleep && g.r() < 0.03 * dt) bubble(g, p, 'Zzz…', 2);
          // NPC が席を譲る（若者）
          break;
        }
        case 'exit': {
          const open = g.phase === 'stop' && g.doorsOpen;
          if (open && Math.abs(p.z) >= 1.05 && Math.sign(p.z) === g.doorSide) p.tz = g.doorSide * 3.2;
          else if (open && Math.abs(p.tz) < 3) p.tz = g.doorSide * 1.2;
          moveToward(p, p.tx, p.tz, p.speed * 1.1, dt);
          if (Math.abs(p.z) > 2.6) p.state = 'gone';
          break;
        }
        case 'walk': {
          if (p.role === 'dasher' && p.then === 'sit' && dasherBlocked(g, p)) break;
          const arrived = moveToward(p, p.tx, p.tz, p.speed, dt);
          if (arrived) {
            if (p.then === 'sit') {
              const s = g.seats[p.seatTarget];
              if (s && s.occ < 0 && (s.res === p.id || s.res < 0)) { sitAt(g, p, s); }
              else { p.then = null; p.state = 'stand'; placeStanding(g, p, false); }
            } else { p.state = 'stand'; p.then = null; if (p.targetPlayer) p.arrivedFrontT = g.t; }
          }
          break;
        }
        case 'stand': {
          if (p.slot < 0 && !p.leaving && !p.targetPlayer && !p.role && !p.hold) { // hold：台本（動画など）でその場に置いておく人
            // スロットが無い人：できれば取る
            if (g.r() < dt) placeStanding(g, p, false);
          }
          // 立っている人のサイン（席を探す）
          if (g.phase === 'travel' && p.sleep === 0) {
            const T = TYPES[p.type];
            let lookRate = rem <= 0 ? 0.25 : rem === 1 ? 0.08 : 0.02;
            if (T.alwaysLook) lookRate = 0.2;
            if (p.anim === 'none' && g.r() < lookRate * dt) { p.anim = 'board'; p.animT = 1.3; p.looks.push(g.t); }
          }
          // 空いた席を狙う
          if (p.wantSeat && !p.leaving && rem >= 1 && (!p.role || SEEKERS[p.role]) && !(p.blockCD > g.t) && !(g.phase === 'stop' && p.dest <= g.station)) {
            let best = null, bd = p.role === 'dasher' ? 5.5 : p.type === 'obachan' ? 4.0 : 3.0;
            for (const s of g.seats) {
              if (s.occ >= 0 || guideHold(g, s)) continue;
              if (s.res >= 0 && !(p.role === 'dasher' && dashSteal(g, p, s))) continue;
              if (s.pri && !p.priority && !p.priOK && p.type !== 'obachan' && p.type !== 'yankee' && p.type !== 'drunk') continue;
              const d = dist2(s.x, s.fz, p.x, p.z);
              if (d < bd) { bd = d; best = s; }
            }
            if (best) {
              p.scanT += dt;
              if (p.scanT >= p.react) {
                if (best.res >= 0) { const q = person(g, best.res); if (q) { q.then = null; q.state = 'stand'; q.expr = 'sad'; q.exprT = 3; say(g, q, 'taken', 1.2); placeStanding(g, q, false); } }
                p.scanT = 0; best.res = p.id; releaseSlot(g, p);
                p.state = 'walk'; p.tx = best.x; p.tz = best.fz; p.then = 'sit'; p.seatTarget = best.id; p.targetPlayer = false;
                if (p.type === 'obachan') say(g, p, 'sitOba', 1.2);
                if (p.role === 'dasher') bubble(g, p, g.r.pick(['どいてどいて〜！', 'その席もらったァ！']), 1.4);
              }
            } else p.scanT = 0;
          }
          // 優先の人：座っているプレイヤーの前へ寄ってくる
          const sb = p.priority && !p.targetPlayer ? seatedPick(g, p) : seatedBody(g);
          if (p.priority && !p.targetPlayer && sb && g.phase === 'travel' && g.r() < 0.02 * dt) {
            const s = g.seats[sb.seat];
            if (dist2(p.x, p.z, s.x, s.fz) < 4.5 + (sb.good || 0) / GOOD_MAX * GOOD_M) { if ((sb.good || 0) >= 40 && g.multi) bubble(g, p, 'あの人、優しそう…', 1.6); releaseSlot(g, p); p.state = 'walk'; p.tx = s.x + 0.15; p.tz = s.fz; p.then = 'stand'; p.targetPlayer = true; p.targetSeat = s.id; }
          }
          if (p.targetPlayer && !(p.targetSeat != null && g.multi ? g.seats[p.targetSeat].occ === 0 : sb)) p.targetPlayer = false;
          break;
        }
        case 'fight': if (p.brute) updateBrute(g, p, dt); else updateFighter(g, p, dt); break;
        case 'ko': {
          p.koT = (p.koT || 0) + dt;
          if (g.phase === 'stop' && g.doorsOpen && p.koT > 2) { // 駅員に引き渡し
            p.state = 'exit'; p.tx = nearestDoor(p.x); p.tz = g.doorSide * 1.2; p.speed = 1.0;
            if (g.chikan && g.chikan.chikanId === p.id) g.chikan = null;
          }
          break;
        }
      }
      if (p.role === 'thief') updateThief(g, p, dt);
      else if (p.role === 'suri') updateSuri(g, p, dt);
      else if (p.role === 'caller') updateCaller(g, p, dt);
      else if (p.role === 'tuber') updateTuber(g, p, dt);
      else if (WARN_ROLES[p.role]) updateWarnee(g, p, dt);
      else if (p.role === 'bx') updateBx(g, p, dt);
      else if (p.role === 'hench' || p.role === 'emperor') updateGang(g, p, dt);
      if (p.fake && p.role !== 'faked' && p.state !== 'seated' && p.state !== 'ko' && g.r() < 0.07 * dt) { p.expr = 'happy'; p.exprT = 0.8; } // 仮病：元気な顔がもれる
      if (p.robbedAt && g.t > p.robbedAt && p.state !== 'gone') { p.robbedAt = 0; p.sleep = 0; p.oversleep = false; p.expr = 'worried'; p.exprT = 6; bubble(g, p, 'あれ？財布がない…！', 2.5); }
      // 降りる人（席を立って待っている）→ ドアが開いたら出る
      if (p.leaving && g.phase === 'stop' && g.doorsOpen && p.state === 'stand' && p.dest <= g.station) { p.leaving = false; leave(g, p); }
    }
    // 降りた人を消す
    g.people = g.people.filter(p => p.state !== 'gone');
    for (const s of g.seats) if (s.res >= 0) { const q = person(g, s.res); if (!q || q.state !== 'walk' || q.then !== 'sit' || q.seatTarget !== s.id) { s.res = -1; s.gift = false; } }
    for (const s of g.slots) if (s.occ >= 0) { const q = person(g, s.occ); if (!q || q.slot < 0 || g.slots[q.slot] !== s) s.occ = -1; }
    // 2 人分使われていた席：その人が立ったら空く
    for (const s of g.seats) if (s.hog) { const q = person(g, s.hog); if (!q || q.state !== 'seated' || q.hogSeat !== s.id) { s.hog = 0; s.occ = -1; s.res = -1; s.freedAt = g.t; s.freedBy = -1; emit(g, { type: 'seatFree', id: s.id }); } }

    // NPC が優先の人に譲る
    g.samaritanT -= dt;
    if (g.samaritanT <= 0) {
      g.samaritanT = g.r.range(12, 22);
      const needy = g.people.filter(p => p.priority && (p.state === 'stand') && !p.targetPlayer);
      for (const n of needy) {
        const giver = g.people.find(q => q.state === 'seated' && !q.priority && !q.role && !q.guide && q.sleep === 0 && q.type !== 'yankee' && q.type !== 'obachan' && q.type !== 'gamer' && dist2(q.x, q.z, n.x, n.z) < 1.8);
        if (giver && g.r.chance(0.45)) {
          const s = g.seats[giver.seat]; freeSeat(g, s, giver.id); giver.seat = -1; giver.state = 'stand';
          giver.z = s.fz; placeStanding(g, giver, false);
          s.res = n.id; releaseSlot(g, n); n.state = 'walk'; n.tx = s.x; n.tz = s.fz; n.then = 'sit'; n.seatTarget = s.id;
          bubble(g, giver, 'どうぞ', 1.5); bubble(g, n, 'あらまぁ、ありがとう', 2);
          break;
        }
      }
    }
  }

  // ---------------------------------------------------------------- 落とし物泥棒
  function thiefRun(g, p) { // 🏃 盗んだあと、ときどき遠くのドアへ走って逃げる（2026-12-03）
    if (p.fleeing || !g.r.chance(0.55)) return;
    p.fleeing = true; releaseSlot(g, p); bubble(g, p, '（ニヤリ）', 1.2);
    const d = farDoor(g, p.x); p.state = 'walk'; p.tx = d + (p.x > d ? 0.3 : -0.3); p.tz = (p.z >= 0 ? 1 : -1) * 0.95; p.then = 'stand'; p.speed = 1.55;
    toast(g, '🏃 泥棒が盗んで逃げ出した！', 'warn');
  }
  function updateThief(g, p, dt) {
    if (p.state === 'ko' || p.state === 'exit' || p.state === 'gone') return;
    if (p.fleeing) {
      // 逃げる：ドアが開いていたら降りてしまう
      if (p.state === 'stand' && g.phase === 'stop' && g.doorsOpen) {
        p.dest = g.station; releaseSlot(g, p);
        const d = nearestDoor(p.x); p.state = 'exit'; p.tx = d; p.tz = g.doorSide * 1.2; p.speed = 1.7;
        if (p.stolen) toast(g, '泥棒は盗んだ物を持って逃げてしまった…', 'bad'); else toast(g, '泥棒は逃げてしまった…', 'bad');
      }
      return;
    }
    if (p.pickT > 0) {
      p.pickT -= dt;
      if (p.pickT <= 0) {
        const goal = p.thiefGoal; p.thiefGoal = null;
        if (goal && goal.kind === 'pocket') {
          const v = person(g, goal.id);
          if (v && v.state === 'seated' && v.sleep) { p.stolen++; g.stats.stolen++; v.robbedAt = g.t + g.r.range(6, 12); emit(g, { type: 'thiefSteal' }); thiefRun(g, p); }
        }
        p.thiefT = g.r.range(5, 9);
      }
      return;
    }
    if (p.state === 'stand' && p.thiefGoal) {
      const goal = p.thiefGoal;
      if (goal.kind === 'item') {
        const it = g.items.find(i => i.id === goal.id);
        p.thiefGoal = null; p.thiefT = g.r.range(4, 8);
        if (it && dist2(it.x, it.z, p.x, p.z) < 0.7) {
          g.items = g.items.filter(i => i !== it); p.stolen++; g.stats.stolen++;
          bubble(g, p, '（ひょい）', 1.2); emit(g, { type: 'thiefSteal' }); emit(g, { type: 'sfx', name: 'pick' }); thiefRun(g, p);
        }
      } else { p.pickT = 1.6; }
      return;
    }
    if (p.state !== 'stand') return;
    if (g.r() < dt * 0.5) { p.expr = 'shifty'; p.exprT = g.r.range(1, 3); }
    p.thiefT -= dt;
    if (p.thiefT > 0) return;
    p.thiefT = g.r.range(7, 12);
    if (p.stolen >= 3) return; // 盗みすぎない
    // 床の落とし物（プレイヤーの近くは避ける）
    let goal = null, bd = 9;
    for (const it of g.items) { if (isVeg(it)) continue; const d = dist2(it.x, it.z, p.x, p.z); if (d < bd && bodies(g).every(b => dist2(it.x, it.z, b.x, b.z) > 0.8)) { bd = d; goal = { kind: 'item', id: it.id, x: it.x, z: it.z }; } }
    if (!goal && g.r.chance(0.45)) {
      const sl = g.people.filter(q => q.state === 'seated' && q.sleep && !q.robbedAt && !q.robbed && dist2(q.x, q.z, p.x, p.z) < 7);
      if (sl.length) { const v = g.r.pick(sl); v.robbed = true; const s = g.seats[v.seat]; goal = { kind: 'pocket', id: v.id, x: s.x, z: s.fz }; }
    }
    if (!goal) return;
    releaseSlot(g, p);
    p.thiefGoal = goal; p.state = 'walk'; p.tx = goal.x; p.tz = goal.z; p.then = 'stand';
  }

  // ---------------------------------------------------------------- 悪者（スリ・席占領・仮病・席ダッシュ・大声電話・車内の帝王）
  const SEEKERS = { hog: 1, dasher: 1, caller: 1, emperor: 1 };
  // ================================================================ ボス駅（初級・中級・最終）とイベント駅
  // たちっぱ線では 3〜4 駅目・6〜7 駅目・終点の 1〜2 つ手前にボス駅が来る（どの駅になるかは毎回ランダム。今日のダイヤはみんな同じ）
  // ボス駅で乗ってくる「困った人たち」を、次の駅に着くまでに片付ければボーナス。残っていると精神ダメージ
  const BOSS = { // off: true は出てこない（作りは残す。🧪 ボス駅テストでは選べる）
    taiiku: { tier: 1, name: '体育大学前', kind: 'gym', n: [3, 3], msg: '体操部が乗ってくる。つり革で技をする人を注意しよう' },
    zoo: { tier: 1, name: '動物園前', kind: 'animal', n: [3, 3], msg: '動物が乗ってくる！？ 追い払おう' },
    tori: { tier: 1, off: true, name: '撮り鉄の聖地', kind: 'tori', n: [3, 3], msg: '撮り鉄が通路をふさぐ。注意しよう' },
    senkyo: { tier: 1, name: '選挙事務所前', kind: 'cand', n: [3, 3], msg: '候補者が車内で演説を始める…' },
    yuen: { tier: 1, name: '遊園地前', kind: 'balloon', n: [3, 3], msg: '風船を持った子どもたち。割れるとびっくり' },
    furyo: { tier: 2, name: '不良高校前', kind: 'yanki', n: [3, 3], msg: 'ヤンキーが大勢乗ってくる。床に座りこむ・客にからむ' },
    hatsumode: { tier: 2, off: true, ev: true, name: '初詣の神社前', kind: 'yukata', n: [11, 13], survive: true, msg: '晴れ着の人で超満員！ 次の駅まで体力を 40 以上残して耐えろ' }, // 🎉 イベント（初詣電車）だけ
    hanabi: { tier: 2, off: true, name: '花火大会前', kind: 'yukata', n: [11, 13], survive: true, msg: '浴衣の人で超満員！ 次の駅まで体力を 40 以上残して耐えろ' },
    keiba: { tier: 2, name: '競馬場前', kind: 'keiba', n: [3, 3], msg: '馬券が外れた人たちが八つ当たり…' },
    ninja: { tier: 2, name: '忍者の里', kind: 'ninja', n: [3, 3], msg: 'ふつうの乗客にまぎれた忍者を見破れ（人まちがいに注意）' },
    josei: { tier: 2, off: true, name: '女性専用車両の乗換駅', kind: 'lady', n: [9, 11], hands: true, msg: '女性客がどっと乗ってくる。近くを通るときは手を挙げて（踏ん張る）通ろう' },
    shoten: { tier: 1, name: '商店街前', kind: 'veg', veg: true, msg: '八百屋さん帰りのおばちゃんの袋がやぶれた！ 転がる野菜 8 個を、次の駅までに全部拾え' }, // 2026-12-20・アンケート
    police: { tier: 2, name: '刑務所前', kind: 'convict', n: [2, 2], all: true, msg: '刑務所から脱獄した 2 人が、乗客にまぎれた！ 📋 手配書の特徴をよく見て取り押さえろ（人まちがいに注意）' }, // 2026-12-20・アンケート
    reien: { tier: 3, name: 'うらめし霊園前', kind: 'ghost', n: [3, 3], msg: '幽霊が乗客に乗り移る！ 🧂 塩をまいて除霊しろ。次の駅までに' },
    shuden: { tier: 3, name: '終電の飲み屋街', kind: 'nomi', n: [4, 4], msg: '酔っぱらいだらけ。からまれる前に声をかけよう' },
    maou: { tier: 3, name: '魔王城前', maou: true, msg: '「車両の魔王」と手下が乗ってくる…！ 魔王を倒せ' },
    rojin: { tier: 0, name: 'ほのぼの老人ホーム前', event: true, msg: 'お年寄りがたくさん乗ってくる。席を譲るチャンス' },
  };
  // 困った人たち（ボス駅で乗ってくる）：types：見た目のもと、label：注意のことば、near：近くにいるときの効き方
  const BX = {
    gym: { types: ['student'], name: '体操部員', look: ['ジャージ', '#1f5fbf'], lines: ['ハッ！ 大車輪！', 'バク転いきまーす！', 'つり革で L 字支持！', '月面宙返り！'], note: '🤸 つり革で技をしている…', label: '「車内で技はやめて…」と注意する', reply: 'あ、すみません！（技をやめる）', pts: 20, scary: 0.1, near: { r: 1.0, sta: 4, mind: 2, cd: 3, why: 'バク転がぶつかった' } },
    animal: { types: ['student'], names: ['サル', 'ペンギン', 'カピバラ', '子ゾウ'], h: 0.7, looks: [['茶色', '#7a5230'], ['黒', '#26262b'], ['茶色', '#a07850'], ['灰色', '#8a8f96']], lines: { サル: ['ウキーッ！', 'ウキキッ（吊り革にぶら下がる）'], ペンギン: ['ペタペタ…', 'クェッ'], カピバラ: ['…（じっとしている）', '…（温泉を探している）'], 子ゾウ: ['パオーン！', '（鼻で吊り革をつかむ）'] }, note: '🐾 動物が乗ってる…！？', label: '「シッシッ」と追い払う', reply: '（しぶしぶドアのほうへ）', pts: 15, scary: 0, wantSeat: true, near: { r: 1.3, mind: 2, cd: 4, why: '動物にびっくり' } },
    tori: { types: ['otaku', 'gamer'], name: '撮り鉄', lines: ['パシャパシャパシャ！', 'どいて！ 今いいとこ！', 'この車両レアなんで！'], note: '📸 通路でカメラを構えている', label: '「通路をふさがないで…」と注意する', reply: 'あ、すみません…', pts: 15, scary: 0.25, near: { r: 1.6, cont: 0.5 } },
    cand: { types: ['salaryman'], name: '候補者', look: ['白', '#f2f2f2'], tie: '#c0392b', lines: ['清き一票をお願いします！', '握手！ 握手！', '〇〇、〇〇でございます！'], note: '🎤 演説しながら握手を求めてくる', label: '「車内での演説はちょっと…」と注意する', reply: '…清き一票を…（去る）', pts: 25, scary: 0.15, approach: true, near: { r: 1.6, cont: 0.9 } },
    balloon: { types: ['student'], name: '風船を持った子ども', h: 0.75, lines: ['ふうせーん！', 'わーい！'], note: '🎈 風船を持ってはしゃいでいる', label: '「風船、しっかり持っててね」と声をかける', reply: 'はーい！', pts: 15, scary: 0, pop: true },
    yanki: { types: ['yankee'], name: 'ヤンキー', look: ['黒（学ラン）', '#15161c'], bottom: '#15161c', lines: ['おい、何見てんだよ', 'ここ座っていいっすかぁ？（床に座りこむ）', 'ウェーイ！'], note: '😤 床に座りこんで、まわりにからんでいる', label: '「床に座らないで…」と注意する', reply: '…ちっ、わかったよ', pts: 25, scary: 0.5, near: { r: 2.0, cont: 0.4 } },
    yukata: { types: ['ol', 'student', 'salaryman'], name: '浴衣の人', looks: [['紺', '#26407a'], ['赤', '#c0392b'], ['ピンク', '#e88aa8'], ['白', '#f2f2f2']], lines: ['花火楽しみ〜！', '押さないで〜！', 'たまや〜！'], note: '👘 浴衣で花火大会へ', noWarn: true, near: { r: 0.8, sta: 3, cd: 2.5, why: '下駄で足をふまれた' } },
    keiba: { types: ['salaryman', 'drunk'], name: '外れた人', lines: ['くそっ、あと鼻差だったのに！', '（新聞をバサーッと広げる）', 'ちくしょー！'], note: '📰 新聞を広げて八つ当たりしている', label: '「新聞、たたんでもらえますか」と頼む', reply: '…はい（たたむ）', pts: 20, scary: 0.35, near: { r: 2.0, cont: 0.5 } },
    ninja: { types: ['salaryman', 'ol', 'student'], hidden: true, note: '🥷 …足音がまったくしない', label: '「…忍者ですよね？」と見破る', reply: 'ドロン！ …見破られたでござる', pts: 30, scary: 0.3, lines: ['…ニンニン', '（天井を見上げている）'] },
    lady: { types: ['ol'], female: true, plain: true },
    ghost: { types: ['ol', 'salaryman'], name: '幽霊', look: ['白', '#eef2f6'], skin: '#dfe8ee', lines: ['うらめしや…', '…さむい…', 'ひゅ〜どろどろ…'], note: '👻 足が…ない？', salt: true },
    convict: { types: ['salaryman', 'ol', 'student', 'otaku'], hidden: true, note: '👀 …目が泳いでいる。ドアのほうばかり見ている', label: '🚓「脱獄犯だな！」と取り押さえる', reply: '…くそっ、見つかったか（観念した）', pts: 35, scary: 1, lines: ['…（そわそわ）', '…（キョロキョロ）', '…（ちらっと後ろを見る）', '…（ドアをじっと見る）', '…ま、まだか…'] },
    nomi: { types: ['drunk', 'salaryman'], name: '酔っぱらい', lines: ['もう一軒いこうよぉ〜', 'ういっく…', '部長〜聞いてくださいよ〜'], note: '🍺 べろべろに酔っている', label: '「大丈夫ですか？」と声をかける', reply: '…すみませぇん（寝る）', pts: 20, scary: 0.2, approach: true, near: { r: 1.5, cont: 0.7 } },
  };
  const BOSS_PTS = [0, 60, 100, 150];
  const BOSS_LEFT = 1, SURVIVE_STA = 40;
  // ボス駅で、まだ片付いていない困った人の数（幽霊に乗り移られた人もふくむ）
  function bossLeft(g, b) {
    if (b.veg) return g.items.filter(isVeg).length;
    return b.ids.filter((id) => { const p = person(g, id); return p && p.state !== 'gone' && p.state !== 'exit' && p.state !== 'ko' && (p.possessed || (p.role === 'bx' && !p.bxDone)); }).length;
  }
  // 画面に出すボス駅の様子（game.js の HUD）
  function bossStatus(g) {
    const b = g.boss; if (!b) return null;
    const B = BOSS[b.key];
    if (b.survive) return { name: B.name, text: '体力 ' + SURVIVE_STA + ' 以上で耐えろ', ok: g.player.stamina >= SURVIVE_STA };
    if (b.hands) return { name: B.name, text: '手を挙げて通る・ミス ' + b.fail + '/1', ok: b.fail <= 1 };
    if (b.maou) return { name: B.name, text: '車両の魔王を倒せ', ok: false };
    const left = bossLeft(g, b), need = Math.max(0, left - (b.veg || B.all ? 0 : BOSS_LEFT));
    if (b.veg) return { name: B.name, text: need ? '野菜 あと ' + need + ' 個' : 'クリア！', ok: !need, left };
    if (B.all && need) { const w = b.ids.map((id) => person(g, id)).filter((p) => p && p.wanted && p.role === 'bx' && !p.bxDone && p.state !== 'gone' && p.state !== 'exit' && p.state !== 'ko').map((p) => p.wanted); return { name: B.name, text: 'あと ' + need + ' 人 📋 ' + w.join('／'), ok: false, left }; }
    return { name: B.name, text: need ? 'あと ' + need + ' 人' + (B.kind === 'ghost' ? '（🧂 塩）' : '') : 'クリア！', ok: !need, left };
  }
  function planBoss(g) {
    g.bossAt = {};
    if (g.bossRush) { // ボス駅ラッシュ：初級→中級→最終を、それぞれ順番をまぜて、くり返す（毎駅がボス駅）
      const rr = rng((g.seed ^ 0xb055a5a5) >>> 0), sh = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rr.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      let order = []; while (order.length < 150) for (const t of [1, 2, 3]) order = order.concat(sh(Object.keys(BOSS).filter((k) => BOSS[k].tier === t && !BOSS[k].off)));
      for (let st = 1; st <= order.length; st++) g.bossAt[st] = order[st - 1];
      return;
    }
    if (g.bossTest) { const all = Object.keys(BOSS); for (let st = 1; st <= 120; st++) g.bossAt[st] = g.bossTest === 'all' ? all[(st - 1) % all.length] : g.bossTest; return; }
    if (g.tutorial || g.jiji || opts_noBoss(g)) return;
    const r = rng((g.seed ^ 0xb055b055) >>> 0), last = lastStation(g);
    const pick = (tier) => r.pick(Object.keys(BOSS).filter((k) => BOSS[k].tier === tier && !BOSS[k].off)); // off のボス駅は出さない（2026-12-01・本人：遊んで確かめて、つまらないものは消す）
    if (g.endless) { for (let st = 4; st < 400; st += 4) g.bossAt[st] = pick(1 + ((st / 4 - 1) % 3)); return; }
    if (g.loop && g.vs) { const last = g.loop.len || VS_LEN; if (last >= 3) g.bossAt[last - 1] = pick(3); return; } // 🆚 対戦版：最後の手前に最終のボス駅を 1 回
    if (g.loop) { for (let i = 1; i < LOOP_N; i++) { const k = g.loop.boss[loopAt(g, i)]; if (k) g.bossAt[i] = k; } return; } // 環状線：その日のボス駅（どこから乗っても 3 つ）
    if (g.online) { g.bossAt[r.int(2, 3)] = pick(1); g.bossAt[5] = pick(3); return; }
    g.bossAt[r.int(3, 4)] = pick(1); g.bossAt[r.int(6, 7)] = pick(2); g.bossAt[r.int(last - 2, last - 1)] = pick(g.practice ? 2 : 3); // 最終ボス駅は本番だけ（練習乗車では中級が代わりに出る）
    if (r.chance(0.4)) { const st = r.pick([2, 5].filter((s) => !g.bossAt[s] && !g.bossAt[s + 1] && !g.bossAt[s - 1])); if (st) g.bossAt[st] = 'rojin'; }
  }
  function opts_noBoss(g) { return !!g.noBoss; }
  // ボス駅の予告（次の駅がボス駅のとき）
  function bossAnnounce(g) {
    const k = g.bossAt && g.bossAt[g.station + 1]; if (!k) return;
    const B = BOSS[k];
    toast(g, (B.event ? '📣 次はイベント駅「' : ['', '⚠ 次は初級ボス駅「', '⚠⚠ 次は中級ボス駅「', '☠ 次は最終ボス駅「'][B.tier]) + B.name + '」…' + B.msg, B.event ? 'info' : 'warn');
    emit(g, { type: 'sfx', name: 'chime' });
  }
  // ボス駅で乗ってくる人を、乗る列に入れる
  function bossBoard(g, st) {
    const k = g.bossAt && g.bossAt[st]; if (!k || !g.boardQueue) return false;
    const B = BOSS[k], r = g.r;
    g.boss = { key: k, st, deadline: st + 1, ids: [], fail: 0, tier: B.tier };
    // 乗れる人数をこえないように：ふつうに乗る人を減らして、ボス駅の人を乗せる
    const alive = g.people.filter((p) => p.state !== 'gone' && p.state !== 'exit').length;
    const room = () => C.MAX_PEOPLE + 16 - alive - g.boardQueue.length;
    const put = (arr) => { for (const q of arr) { while (room() <= 0) { const i = g.boardQueue.findIndex((x) => !x.v); if (i < 0) return; g.boardQueue.splice(i, 1); } g.boardQueue.push(q); } };
    if (B.event) { for (let i = 0; i < 8; i++) put([{ at: 0, type: 'elderly' }]); g.boss = null; return true; }
    if (B.maou) { put([{ at: 0, type: 'emperor', v: 'emperor' }, { at: 0, type: 'henchman', v: 'hench' }, { at: 0, type: 'henchman', v: 'hench' }]); g.boss.maou = true; return true; } // 手下は 2 人（2026-11-12：クリア率 6% だったので 3→2）
    if (B.veg) { g.boss.veg = true; put([{ at: 0, type: 'obachan', v: 'vegLady' }]); return true; }
    const X = BX[B.kind], n = r.int(B.n[0], B.n[1]);
    for (let i = 0; i < n; i++) put([{ at: 0, type: r.pick(X.types), v: 'bx:' + B.kind }]);
    if (B.hands) { g.boss.hands = true; g.nextChikanCheck = 4; }
    if (B.survive) g.boss.survive = true;
    return true;
  }
  function setupBx(g, p, kind) {
    const X = BX[kind], r = g.r;
    if (g.boss) g.boss.ids.push(p.id);
    p.dest = capDest(g, (g.boss ? g.boss.deadline : g.station + 1) + r.int(1, 2));
    if (X.plain) { if (X.female) { p.female = 1; } p.bxPlain = true; return; } // 女性専用車両：ふつうの乗客
    p.role = 'bx'; p.bxk = kind; p.wantSeat = !!X.wantSeat; p.sleep = 0; p.scary = r.chance(X.scary || 0); p.bxT = r.range(2, 5);
    if (X.names) { const i = r.int(0, X.names.length - 1); p.dispName = X.names[i]; if (X.looks) { p.look.top = X.looks[i][1]; p.look.topName = X.looks[i][0]; p.look.bottom = X.looks[i][1]; } }
    else if (!X.hidden) p.dispName = X.name;
    if (X.look) { p.look.top = X.look[1]; p.look.topName = X.look[0]; }
    if (X.bottom) p.look.bottom = X.bottom;
    if (X.looks && !X.names) { const L = r.pick(X.looks); p.look.top = L[1]; p.look.topName = L[0]; }
    if (X.skin) p.look.skin = X.skin;
    if (X.tie) p.look.tie = X.tie;
    if (X.h) p.h *= X.h;
    if (kind === 'ghost') { p.look.mask = false; p.possT = r.range(4, 8); }
    if (kind === 'nomi') p.look.skin = '#e89a7a';
    if (kind === 'convict') { // 📋 手配書：服の色・男女・メガネかマスク（どちらかはかならず。似た人もいるので、よく見る）
      const gl = r.chance(0.5); p.look.glasses = gl; p.look.mask = !gl; p.fleeCD = r.range(2, 5);
      p.wanted = p.look.topName + '・' + (p.female ? '女' : '男') + '・' + (gl ? 'メガネ' : 'マスク');
      if (g.boss) { g.boss.wn = (g.boss.wn || 0) + 1; toast(g, '📋 手配書 ' + g.boss.wn + '：' + p.look.topName + 'の服の' + (p.female ? '女性' : '男性') + '（' + (gl ? 'メガネ' : 'マスク') + '）', 'warn'); }
    }
    // 3D の衣装（見た目）：オンライン対戦の参加者にも届くように look に入れる
    if (!X.hidden) p.look.costume = kind === 'animal' ? 'animal:' + p.dispName : kind;
  }
  // 困った人たちの動き
  function updateBx(g, p, dt) {
    if (p.state === 'ko' || p.state === 'exit' || p.state === 'gone' || p.state === 'fight' || p.bxDone) return;
    const X = BX[p.bxk], pl = g.player;
    p.bxT -= dt;
    if (p.bxk === 'ghost') {
      // 近くの乗客に乗り移る（幽霊は消える）
      p.possT -= dt;
      if (p.possT <= 0) {
        const t = g.people.filter((q) => q !== p && !q.role && !q.possessed && q.state !== 'gone' && q.state !== 'exit' && q.state !== 'ko' && dist2(q.x, q.z, p.x, p.z) < 3.5)[0];
        if (t) {
          t.possessed = true; t.expr = 'dazed'; t.exprT = 9999; bubble(g, t, 'ウゥ…（目がうつろ）', 2.2);
          if (g.boss) g.boss.ids.push(t.id);
          p.bxDone = true; p.state = 'gone'; releaseSlot(g, p); if (p.seat >= 0) { freeSeat(g, g.seats[p.seat], p.id); p.seat = -1; }
          toast(g, '👻 幽霊が乗客に乗り移った…！ 🧂 塩をまけ', 'warn');
          return;
        }
        p.possT = 2;
      }
    }
    if (p.bxk === 'convict' && !p.bxDone && p.state !== 'ko') { // 🚓 挙動不審：目が泳ぐ・汗・うろうろ（2026-12-20・本人）
      if (!(p.exprT > 0) && g.r() < dt * 1.2) { p.expr = 'shifty'; p.exprT = g.r.range(1.5, 3.5); }
      p.pace = (p.pace == null ? g.r.range(3, 6) : p.pace) - dt;
      if (p.pace <= 0) { p.pace = g.r.range(4, 8); if (p.state === 'stand' && g.r.chance(0.55)) { releaseSlot(g, p); const [tx, tz] = aisleClamp(p.x + g.r.range(-1.8, 1.8), g.r.range(-0.6, 0.6)); p.state = 'walk'; p.tx = tx; p.tz = tz; p.then = 'stand'; } }
    }
    if (p.bxk === 'convict' && p.state === 'stand') { // 🚓 近づくと、すっと離れていく（追いつめれば取り押さえられる）
      p.fleeCD -= dt;
      if (p.fleeCD <= 0 && pl.seat < 0 && dist2(p.x, p.z, pl.x, pl.z) < 1.3) {
        p.fleeCD = g.r.range(6, 10);
        if (g.r.chance(0.5)) { releaseSlot(g, p); const [tx, tz] = aisleClamp(p.x + (p.x > pl.x ? 1 : -1) * g.r.range(2.5, 4), g.r.range(-0.6, 0.6)); p.state = 'walk'; p.tx = tx; p.tz = tz; p.then = 'stand'; bubble(g, p, '…（すっと離れる）', 1.5); }
      }
    }
    if (p.bxT <= 0) {
      p.bxT = g.r.range(4, 8);
      const L = Array.isArray(X.lines) ? X.lines : (X.lines && X.lines[p.dispName]) || [];
      if (L.length && (!X.hidden || g.r.chance(p.bxk === 'convict' ? 0.5 : 0.25))) bubble(g, p, g.r.pick(L), 2);
      if (X.pop && g.r.chance(0.4)) { // 風船が割れる
        bubble(g, p, 'パーン！！ うわーん！', 2); emit(g, { type: 'sfx', name: 'hit' });
        for (const q of g.people) if (q !== p && q.state !== 'gone' && dist2(q.x, q.z, p.x, p.z) < 3.5) { q.expr = 'surprised'; q.exprT = 2; if (q.sleep && !q.oversleep) q.sleep = 0; }
        if (dist2(p.x, p.z, pl.x, pl.z) < 3) hurtMind(g, 4, '風船が割れてびっくり');
      }
      if (X.approach && p.state === 'stand' && dist2(p.x, p.z, pl.x, pl.z) > 1.3) {
        releaseSlot(g, p); const [tx, tz] = aisleClamp(pl.x + (p.x > pl.x ? 0.7 : -0.7), pl.seat >= 0 ? pl.z * 0.55 : pl.z);
        p.state = 'walk'; p.tx = tx; p.tz = tz; p.then = 'stand';
      }
    }
  }
  // 近くにいるときの効き方・女性専用車両の手挙げ（プレイヤーの更新から呼ぶ）
  function bxHurt(g, dt) {
    const pl = g.player;
    for (const q of g.people) {
      if (q.role !== 'bx' || q.bxDone || q.state === 'ko' || q.state === 'gone' || q.state === 'exit' || q.state === 'fight') continue;
      const N = BX[q.bxk].near; if (!N) continue;
      const d = dist2(q.x, q.z, pl.x, pl.z); if (d > N.r) continue;
      if (N.cont) hurtMind(g, N.cont * dt, '');
      else if (pl.seat < 0) {
        q.bumpT = (q.bumpT || 0) - dt;
        if (q.bumpT <= 0) { q.bumpT = N.cd; if (N.sta) { pl.stamina = Math.max(0.1, pl.stamina - N.sta); pl.hitFlash = 0.25; } if (N.mind) hurtMind(g, N.mind, N.why || ''); else if (N.why) toast(g, N.why, 'bad'); emit(g, { type: 'sfx', name: 'block' }); }
      }
    }
    // 女性専用車両の乗換駅：手を挙げずに女性のすぐ横を通ると、不審者とまちがえられる
    if (g.boss && g.boss.hands && pl.seat < 0 && !pl.braceHeld && pl.moving) {
      g.handT = (g.handT || 0) - dt;
      if (g.handT <= 0) {
        const w = g.people.find((q) => q.female && !q.role && q.state !== 'gone' && q.state !== 'exit' && q.state !== 'ko' && dist2(q.x, q.z, pl.x, pl.z) < 0.7);
        if (w) {
          g.handT = 2.5; g.boss.fail++;
          w.expr = 'angry'; w.exprT = 3; bubble(g, w, g.r.pick(['ちょっと！ 今さわった？', 'え、なに？', '…（にらむ）']), 2);
          hurtMind(g, 4, '不審者とまちがえられそうになった'); addKarma(g, 3, '手を挙げずに通った');
          if (!g.handTip) { g.handTip = true; toast(g, '🙋 女性の近くを通るときは、踏ん張る（手を挙げる）で通ろう', 'warn'); }
        }
      }
    }
  }
  // 塩をまく（幽霊・乗り移られた人）
  const haunted = (q) => q && q.state !== 'gone' && q.state !== 'ko' && q.state !== 'exit' && (q.possessed || (q.role === 'bx' && q.bxk === 'ghost' && !q.bxDone));
  // 満員だと、照準が手前の人に当たって取りつかれた人をねらえなかった（2026-12-18・アンケート「幽霊の駅は人が重なってクリアしにくい」）：
  //   照準の人がちがっても、前のほう（左右 40° くらい）2.2m 以内か、すぐそば 1.2m 以内に取りつかれた人がいれば、その人に塩をまける
  function saltNear(g) {
    const pl = g.player, fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw); let best = null, bd = 99;
    for (const q of g.people) {
      if (!haunted(q)) continue;
      const dx = q.x - pl.x, dz = q.z - pl.z, d = Math.hypot(dx, dz); if (d > 2.2) continue;
      const c = d > 0.01 ? (dx * fx + dz * fz) / d : 1; if (!(d < 1.2 || c > 0.75)) continue;
      const sc = d * (2 - c); if (sc < bd) { bd = sc; best = q; }
    }
    return best;
  }
  function saltPrompt(g, ap, apd) {
    if (!g.people.some(haunted)) return null;
    const t = haunted(ap) && apd <= 2.2 ? ap : saltNear(g);
    return t ? { act: 'salt', label: '🧂 塩をまいて除霊する', id: t.id } : null;
  }
  // 次の駅に着いたら、ボス駅の結果
  // 1 駅ごとの結果（シェアの絵文字に使う）：🏆 ボス駅クリア・💀 ボス駅失敗・🟩 座れた・🟨 立ちっぱなし・🟥 倒れた
  function stLogPush(g, fell) {
    const pl = g.player, s = g.stats; s.stLog = s.stLog || [];
    let m = fell ? '🟥' : (pl.segSat || pl.seat >= 0) ? '🟩' : '🟨';
    if (!fell && s.lastBoss != null) { m = s.lastBoss ? '🏆' : '💀'; }
    s.stLog.push(m); s.lastBoss = null; pl.segSat = pl.seat >= 0;
  }
  function bossJudge(g) {
    const b = g.boss; if (!b || g.station < b.deadline) return;
    g.boss = null;
    const B = BOSS[b.key];
    const alive = (id) => { const p = person(g, id); return p && p.state !== 'gone' && p.state !== 'exit' && p.state !== 'ko' && (p.possessed || (p.role === 'bx' && !p.bxDone)) ? p : null; };
    let clear;
    // 2026-11-12：ボス駅ごとのクリア率の差が大きかった（2〜86%）ので、条件をそろえた：困った人は 1 人までなら残してもクリア（BOSS_LEFT）
    if (b.survive) clear = !g.over && g.player.stamina >= SURVIVE_STA;
    else if (b.hands) clear = b.fail <= 1;
    else if (b.maou) clear = !g.people.some((p) => p.role === 'emperor' && p.state !== 'ko' && p.state !== 'gone' && p.state !== 'exit');
    else clear = bossLeft(g, b) <= (b.veg || B.all ? 0 : BOSS_LEFT); // 商店街前（野菜）・刑務所前（脱獄犯）は全部
    if (b.veg) { const n = g.items.filter(isVeg).length; g.items = g.items.filter((i) => !isVeg(i)); if (n) toast(g, '🥬 拾えなかった野菜 ' + n + ' 個は、駅員さんが集めてくれた…', 'info'); }
    if (B.all && !clear) toast(g, '🚨 脱獄犯に逃げられた…', 'bad');
    if (b.key === 'reien') {
      const left = b.ids.map(alive).filter((p) => p && p.possessed);
      for (const p of left) { p.possessed = false; leave(g, p); bubble(g, p, '…（ふらふらと降りていく）', 2); }
      if (left.length) hurtMind(g, Math.min(30, 10 * left.length), '取りつかれたまま降りていった');
    }
    for (const id of b.ids) { const p = alive(id); if (p) { p.bxDone = true; p.dest = Math.min(p.dest, g.station + 1); } }
    emit(g, { type: 'bossResult', key: b.key, name: B.name, tier: B.tier, ok: !!clear }); // ボス駅ごとのクリア率を数える（game.js が GoatCounter に送る）
    g.stats.bossLog = (g.stats.bossLog || []).concat([[b.key, clear ? 1 : 0]]); g.stats.lastBoss = clear ? 1 : 0;
    if (clear) { deed(g, BOSS_PTS[b.tier], '🏆 ' + B.name + '（ボス駅）クリア！'); g.stats.bossClear = (g.stats.bossClear || 0) + 1; emit(g, { type: 'sfx', name: 'clear' }); }
    else { hurtMind(g, 12, 'ボス駅をクリアできなかった'); toast(g, '😵 ' + B.name + '…クリアならず', 'bad'); }
  }

  const VILLAIN_MSG = {
    suri: '⚠ スリが乗ってきた…！ 財布を抜く瞬間を見逃すな（抜く前に殴ると冤罪）',
    hog: '⚠ 席を2人分使う人が乗ってきた（頼めば詰めてくれる…かも）',
    faker: '⚠ 具合が悪そうな人が乗ってきた…本当に？',
    dasher: '⚠ 席ダッシュの人が乗ってきた！ 空いた席を横取りされるな',
    caller: '⚠ 大声で電話する人が乗ってきた…寝ている人が起きちゃう',
    tuber: '⚠ 迷惑YouTuberが乗ってきた！ 床のスピーカーを壊せ（下を見てパンチ）',
    emperor: '👑 車内の帝王が乗ってきた…！ 子分を倒さないと近づけない',
    leak: '⚠ どこからかシャカシャカ音が…音もれの人を探して注意しよう（人まちがいに注意）',
    pack: '⚠ 大きなリュックを背負ったままの人が乗ってきた。ぶつかると痛い',
    bento: '⚠ においのきつい弁当を食べている人がいる…離れるか、注意するか',
    preach: '⚠ 説教したそうなおじさんが乗ってきた…目が合うと長いぞ',
    door: '⚠ ドアの前から動かない人がいる。乗り降りのじゃま',
    stare: '⚠ なんだか、じっとこっちを見てくる人がいる…目を合わせると心がすり減る',
    irritate: '⚠ 舌打ちばかりしている人が乗ってきた…イライラはまわりにうつる',
    grumble: '⚠ 会社の愚痴を大声で話す 2 人組が乗ってきた（2 人とも注意しないと止まらない）',
  };
  const WARN_ROLES = { leak: 1, pack: 1, bento: 1, preach: 1, door: 1, stare: 1, irritate: 1, grumble: 1 };
  function capDest(g, d) { return Math.min(d, lastStation(g)); }
  function villainCount(g) {
    let n = g.chikan ? 1 : 0;
    for (const p of g.people) {
      if (p.state === 'gone' || p.state === 'exit' || p.state === 'ko') continue;
      if ((p.role === 'irritate' && !p.irrSrc) || (p.role === 'grumble' && p.mate != null && p.mate < p.id)) continue; // うつった人・2 人組の 2 人目は数えない
      if (p.role === 'thief' || p.role === 'suri' || p.role === 'hog' || p.role === 'caller' || WARN_ROLES[p.role]) n++;
      else if (p.role === 'dasher' && p.state !== 'seated') n++;
      else if (p.fake && p.role !== 'faked') n++;
      else if (p.role === 'emperor') n += 2;
      else if (p.role === 'tuber') n++;
    }
    return n;
  }
  // この駅で乗ってくる悪者を決める（同時に 2 人まで）
  function planVillains(g, st) {
    if (!g.villainKinds.length || st < 1 || st > lastStation(g) - 2 || !g.boardQueue) return;
    const vr = g.vr, active = villainCount(g);
    const put = (arr) => { const at = vr.int(0, g.boardQueue.length); g.boardQueue.splice(at, 0, ...arr); };
    if (!g.emperorDone && st >= 3 && st <= lastStation(g) - 3 && active === 0 && vr.chance(g.hard || g.endless ? 0.07 : 0.035)) {
      g.emperorDone = true;
      put([{ at: 0, type: 'emperor', v: 'emperor' }, { at: 0, type: 'henchman', v: 'hench' }, { at: 0, type: 'henchman', v: 'hench' }]);
      return;
    }
    if (active >= 2 || !(g.story && active === 0) && !vr.chance(g.hard ? 0.5 : 0.35)) return; // ストーリーは、悪者がいなければかならず乗ってくる（お題にできるように）
    const w = {}; for (const k of g.villainKinds) w[k] = k === 'suri' ? 2 : 1;
    const v = weighted(vr, w);
    if (v === 'tuber' && g.speaker && g.speaker.on && !g.speaker.broken) return;
    if (v === 'grumble') { const t = vr.pick(['salaryman', 'ol']); put([{ at: 0, type: t, v }, { at: 0, type: t, v }]); return; } // 愚痴る 2 人組はいっしょに乗ってくる
    const type = v === 'stare' ? vr.pick(['salaryman', 'otaku', 'elderly']) : v === 'irritate' ? vr.pick(['salaryman', 'ol']) : v === 'leak' ? vr.pick(['student', 'ol', 'salaryman', 'gamer']) : v === 'pack' ? vr.pick(['student', 'tourist', 'otaku']) : v === 'bento' ? vr.pick(['salaryman', 'obachan', 'otaku']) : v === 'preach' ? 'salaryman' : v === 'door' ? vr.pick(['salaryman', 'ol', 'gamer']) :
      v === 'suri' ? vr.pick(['salaryman', 'student', 'ol']) : v === 'hog' ? vr.pick(['salaryman', 'yankee', 'obachan', 'otaku']) : v === 'faker' ? 'sick' : v === 'dasher' ? 'dasher' : v === 'tuber' ? vr.pick(['student', 'yankee']) : vr.pick(['salaryman', 'ol', 'obachan', 'yankee']);
    put([{ at: 0, type, v }]);
  }
  function setupVillain(g, p, v) {
    const r = g.r, st = g.station;
    if (v.startsWith('bx:')) { setupBx(g, p, v.slice(3)); return; }
    if (v === 'vegLady') { // 🥕 商店街前：袋がやぶれて野菜が転がる
      p.wantSeat = true; p.dest = capDest(g, (g.boss ? g.boss.deadline : st + 1) + 1);
      if (g.boss && g.boss.veg) { g.boss.vegLady = p.id; vegScatter(g, p.x); }
      bubble(g, p, 'あらやだ！ 袋がやぶれて野菜が〜！ だれか拾って〜！', 3); p.expr = 'surprised'; p.exprT = 4;
      return;
    }
    if (g.boss && g.boss.maou && (v === 'emperor' || v === 'hench')) p.maouGang = true;
    if (!g.seenVillain[v] && VILLAIN_MSG[v] && !g.tutorial) { g.seenVillain[v] = true; toast(g, VILLAIN_MSG[v], 'warn'); }
    if (v === 'suri') { p.role = 'suri'; p.wantSeat = false; p.sleep = 0; p.suri = { ph: 'roam', t: r.range(4, 8) }; p.hp = 2; p.dest = capDest(g, st + r.int(3, 5)); }
    else if (v === 'hog') { p.role = 'hog'; p.wantSeat = true; p.react = 0.25; p.scary = p.tough || r.chance(0.3); p.hogKind = p.type === 'obachan' || p.type === 'otaku' || p.female ? 'bag' : 'spread'; p.dest = capDest(g, st + r.int(3, 6)); }
    else if (v === 'faker') { p.fake = true; p.idle = 'none'; p.wantSeat = true; } // 顔（ニヤッ）が見えるように、うつむかせない
    else if (v === 'dasher') { p.role = 'dasher'; p.wantSeat = true; p.dest = capDest(g, st + r.int(2, 4)); }
    else if (v === 'caller') { p.role = 'caller'; p.idle = 'call'; p.scary = p.tough || r.chance(0.3); p.callT = r.range(2, 4); p.dest = capDest(g, st + r.int(3, 5)); }
    else if (v === 'tuber') { p.role = 'tuber'; p.wantSeat = false; p.idle = 'phone'; p.tubT = r.range(1, 2); p.dest = capDest(g, st + r.int(3, 5)); g.speaker = { owner: p.id, x: p.x, z: 0, hp: 2, on: false, broken: false }; }
    else if (v === 'leak') { p.look.costume = 'leak'; p.role = 'leak'; p.idle = 'phone'; p.scary = p.tough || r.chance(0.2); p.leakT = r.range(3, 6); p.dest = capDest(g, st + r.int(3, 5)); }
    else if (v === 'pack') { p.look.costume = 'pack'; p.role = 'pack'; p.wantSeat = false; p.look.bag = true; p.scary = p.tough || r.chance(0.2); p.bumpT = 0; p.dest = capDest(g, st + r.int(3, 5)); }
    else if (v === 'bento') { p.look.costume = 'bento'; p.role = 'bento'; p.idle = 'none'; p.scary = p.tough || r.chance(0.2); p.eatT = r.range(3, 6); p.dest = capDest(g, st + r.int(3, 5)); }
    else if (v === 'stare') { p.role = 'stare'; p.wantSeat = r.chance(0.5); p.scary = r.chance(0.25); p.dest = capDest(g, st + r.int(3, 5)); p.stT = r.range(3, 6); }
    else if (v === 'irritate') { p.role = 'irritate'; p.irrSrc = true; p.wantSeat = r.chance(0.5); p.scary = r.chance(0.35); p.tskT = r.range(2, 4); p.dest = capDest(g, st + r.int(3, 5)); }
    else if (v === 'grumble') {
      p.role = 'grumble'; p.wantSeat = false; p.scary = r.chance(0.2); p.grT = r.range(1, 3); p.quietT = 0; p.mate = null; p.dest = capDest(g, st + r.int(3, 5));
      const m = g.people.find((q) => q !== p && q.role === 'grumble' && q.mate == null && q.state !== 'gone'); if (m) { p.mate = m.id; m.mate = p.id; p.dest = m.dest; }
    }
    else if (v === 'preach') { p.role = 'preach'; p.wantSeat = false; p.scary = r.chance(0.45); p.prT = r.range(2, 4); p.speed *= 0.85; p.dest = capDest(g, st + r.int(3, 5)); }
    else if (v === 'door') { p.role = 'door'; p.wantSeat = false; p.doorX = nearestDoor(p.x); p.doorZ = r.chance(0.5) ? 0.95 : -0.95; p.dest = capDest(g, st + r.int(3, 6)); }
    else if (v === 'emperor') { p.role = 'emperor'; p.wantSeat = true; p.priOK = true; p.brute = { hp: 6, dmg: 18, guard: 0.4 }; p.dest = capDest(g, st + r.int(3, 5)); g.emperorId = p.id; p.menT = r.range(6, 10); }
    else if (v === 'hench') {
      const boss = person(g, g.emperorId);
      p.role = 'hench'; p.wantSeat = false; p.brute = { hp: 3, dmg: 9, guard: 0.25 }; p.boss = g.emperorId; p.dest = boss ? boss.dest : capDest(g, st + 4);
      p.gIdx = g.people.filter(q => q.role === 'hench' && q.boss === g.emperorId).length; p.menT = g.r.range(4, 9);
    }
    if (p.maouGang) { p.look.costume = p.role === 'emperor' ? 'maou' : 'maouHench'; if (p.role === 'emperor') { p.dispName = '車両の魔王'; p.brute = { hp: 7, dmg: 16, guard: 0.35 }; p.look.top = '#3a1052'; p.look.topName = '紫'; } else { p.dispName = '魔王の手下'; p.brute.hp = 3; } p.dest = capDest(g, st + 2); } // 2026-11-12：クリア率 6% だったので弱めた（魔王 hp 9→7・ダメージ 22→16、手下 hp 4→3）
  }
  // テスト用：その場に悪者を出す
  function spawnVillain(g, v, x, z, typeOverride) {
    const type = typeOverride || (v.startsWith('bx:') ? BX[v.slice(3)].types[0] : v === 'tuber' ? 'student' : v === 'suri' ? 'salaryman' : v === 'faker' ? 'sick' : v === 'dasher' ? 'dasher' : v === 'emperor' ? 'emperor' : v === 'hench' ? 'henchman' : v === 'hog' ? 'salaryman' : 'ol');
    const p = spawn(g, type, g.station);
    p.x = x != null ? x : 0; p.z = z != null ? z : 0;
    g.people.push(p); setupVillain(g, p, v);
    p.state = 'stand';
    return p;
  }
  // ================================================================ GUIDE：座り方の案内（2026-11-14・本人。はじめての 1 回目の乗車だけ）
  // 1 駅目の走っているあいだに、近くに座っているふつうの人を 1 人選んで「次で降りる」ことにし、光らせて案内する。
  // その人は着く少し前に立つ（席が走っているうちに空く）。空いた席は、プレイヤーが座るまでほかの乗客に取らせない。
  // 1 駅目で座れなかったら、2 駅目でもう 1 回だけ。座れたら終わり。st：wait → show（光っている）→ free（空いた）→ done
  function guideHold(g, s) { return !!(g.guide && g.guide.st === 'free' && g.guide.seat === s.id); }
  function guideTick(g) {
    const G = g.guide, pl = g.player;
    if (G.st === 'done') return;
    if (pl.seat >= 0) { // 座れた（案内した席でも、ほかの席でも）
      if (G.st !== 'wait' || G.tries > 0) emit(g, { type: 'guide', k: 'sat' });
      G.st = 'done'; return;
    }
    if (G.st === 'wait') {
      if (g.phase !== 'travel' || g.phaseT < 2 || g.over) return;
      const ns = nextStation(g);
      let best = null, bd = 1e9;
      for (const p of g.people) {
        if (p.state !== 'seated' || p.seat < 0 || p.role || p.fake || p.sleep || p.undercover || p.priority || p.hogSeat != null) continue;
        const sx = g.seats[p.seat]; if (sx.pri || sx.hog) continue;
        const T = TYPES[p.type]; if (!T || T.noLook) continue;
        const dx = sx.x - pl.x, dz = sx.fz - pl.z, d0 = Math.hypot(dx, dz) || 1, fwd = (dx * -Math.sin(pl.yaw) + dz * -Math.cos(pl.yaw)) / d0;
        const d = d0 + (fwd < 0.85 ? 6 : 0); // 画面に映っている（見ている向きの）人を優先（横やうしろの人は見つけにくい）
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) return;
      best.dest = ns; best.feinted = true; best.feintNow = false; best.prep = 2.5; best.guide = true; // 着く 2.5 秒前に立つ
      Object.assign(G, { st: 'show', id: best.id, seat: best.seat, st0: g.station, near: false, tries: G.tries + 1 });
      emit(g, { type: 'guide', k: 'show', n: G.tries });
      return;
    }
    const seat = g.seats[G.seat];
    if (!seat) { G.st = 'done'; return; }
    if (!G.near && dist2(seat.x, seat.fz, pl.x, pl.z) < 0.8) { G.near = true; emit(g, { type: 'guide', k: 'near' }); }
    if (G.st === 'show' && seat.occ !== G.id) { G.st = 'free'; seat.res = -1; emit(g, { type: 'guide', k: 'free' }); }
    // 次の駅を出ても座れていなければ：もう 1 回（2 駅目）だけ、だめなら終わり
    if (g.phase === 'travel' && g.station > G.st0) {
      if (G.tries < 2) { G.st = 'wait'; emit(g, { type: 'guide', k: 'retry' }); }
      else { G.st = 'done'; emit(g, { type: 'guide', k: 'miss' }); }
    }
  }
  // 2 人分の席：となりの空き席も使う
  function hogClaim(g, p) {
    if (p.seat < 0 || p.hogSeat != null) return;
    const seat = g.seats[p.seat];
    const s2 = g.seats.find(o => o.id !== seat.id && o.side === seat.side && o.pri === seat.pri && Math.abs(o.x - seat.x) < 0.55 && o.occ < 0 && o.res < 0 && !guideHold(g, o));
    if (!s2) return;
    s2.occ = p.id; s2.hog = p.id; p.hogSeat = s2.id;
  }
  // 席ダッシュ：ほかの人が向かっている席も、自分のほうが近ければ横取りする
  function dashSteal(g, p, s) {
    const q = person(g, s.res); if (!q || q.role === 'emperor') return false;
    return dist2(q.x, q.z, s.x, s.fz) > dist2(p.x, p.z, s.x, s.fz) + 0.5;
  }
  // 席ダッシュ：立っているプレイヤーにぶつかると止まる
  function dasherBlocked(g, p) {
    const bi = bodyIndex(g, (b) => b.seat < 0 && dist2(b.x, b.z, p.x, p.z) < 0.42);
    if (bi < 0) return false;
    const s = g.seats[p.seatTarget]; if (s && s.res === p.id) s.res = -1;
    p.then = null; p.state = 'stand'; p.expr = 'surprised'; p.exprT = 2; p.blockCD = g.t + 6;
    bubble(g, p, 'うわっ、ちょっ…！', 1.6); placeStanding(g, p, false);
    asPlayer(g, bi, () => { g.stats.dashBlock++; deed(g, 15, '席ダッシュを体でブロック'); });
    return true;
  }
  // プレイヤーの体を探す（1 人用は 0、オンラインは何人目か）
  function bodyIndex(g, fn) {
    if (!g.multi) return fn(g.player) ? 0 : -1;
    return g.players.findIndex(P => !P.out && fn(P.pl));
  }
  function asPlayer(g, i, fn) { if (!g.multi) { fn(); return; } const prev = g.pi; setCtx(g, i); fn(); setCtx(g, prev); }
  function bodyOf(g, i) { return g.multi ? (g.players[i] && !g.players[i].out ? g.players[i].pl : null) : g.player; }

  // スリ：人に寄って、ポケットに手を入れて、抜いたら次の駅で逃げる
  function updateSuri(g, p, dt) {
    const S = p.suri; if (!S || p.state === 'ko' || p.state === 'exit' || p.state === 'gone') return;
    if (S.ph === 'escape') return;
    const tpos = () => { const T = S.target; if (!T) return null; if (T.kind === 'pl') { const b = bodyOf(g, T.i); return b && b.seat < 0 ? b : null; } const v = person(g, T.id); return v && (v.state === 'stand' || v.state === 'walk') ? v : null; };
    const roam = () => { S.ph = 'roam'; S.t = g.r.range(5, 9); S.target = null; if (p.anim === 'reach') { p.anim = 'none'; p.animT = 0; } if (p.state === 'stand' && p.slot < 0) placeStanding(g, p, false); };
    if (S.ph === 'roam') {
      if (p.state !== 'stand') return;
      if (g.r() < dt * 0.25) { p.expr = 'shifty'; p.exprT = g.r.range(0.5, 1.4); }
      S.t -= dt; if (S.t > 0) return;
      S.t = g.r.range(5, 9);
      if (g.phase !== 'travel' || C.T_TRAVEL - g.phaseT < 6) return;
      const npcs = g.people.filter(q => q !== p && q.state === 'stand' && !q.role && !q.priority && !q.leaving && !q.robbed && dist2(q.x, q.z, p.x, p.z) < 6);
      let T = null;
      const bi = bodyIndex(g, b => b.seat < 0 && dist2(b.x, b.z, p.x, p.z) < 6);
      if (bi >= 0 && (g.r.chance(0.45) || !npcs.length)) T = { kind: 'pl', i: bi };
      else if (npcs.length) T = { kind: 'npc', id: g.r.pick(npcs).id };
      if (!T) return;
      S.target = T; S.ph = 'approach'; S.t = 7;
    }
    const tp = tpos();
    if (!tp) { roam(); return; }
    const d = dist2(p.x, p.z, tp.x, tp.z);
    if (S.ph === 'approach') {
      S.t -= dt; if (S.t <= 0) { roam(); return; }
      if (d < 0.7) { S.ph = 'reach'; S.rt = 1.5; releaseSlot(g, p); p.state = 'stand'; p.then = null; }
      else if (p.state === 'stand' || p.state === 'walk') { releaseSlot(g, p); p.state = 'walk'; p.then = 'stand'; const side = tp.x > p.x ? -1 : 1; [p.tx, p.tz] = aisleClamp(tp.x + side * 0.38, tp.z * 0.9); }
      return;
    }
    if (S.ph === 'reach') {
      if (d > 1.15) { roam(); return; }
      p.anim = 'reach'; p.animT = 0.2; p.ry = Math.atan2(tp.x - p.x, tp.z - p.z);
      S.rt -= dt;
      if (S.rt <= 0) suriSteal(g, p, S.target);
    }
  }
  function suriSteal(g, p, T) {
    const S = p.suri; S.ph = 'escape'; p.anim = 'none'; p.animT = 0;
    p.loot = { kind: T.kind, id: T.id, i: T.i, amt: 0 };
    emit(g, { type: 'suriSteal', id: p.id });
    if (T.kind === 'npc') { const v = person(g, T.id); if (v) { v.robbed = true; v.robbedAt = g.t + g.r.range(3, 6); } }
    else asPlayer(g, T.i, () => {
      const pl = g.player, amt = Math.min(Math.floor(pl.toku), g.r.int(20, 40));
      pl.toku -= amt; p.loot.amt = amt;
      toast(g, '💸 …ポケットが軽い！？ 徳を' + amt + '抜かれた！ スリだ、次の駅までに捕まえろ', 'bad');
      emit(g, { type: 'shake', amount: 0.4 });
    });
    // 次の駅で逃げる
    p.dest = capDest(g, g.phase === 'stop' ? g.station + 1 : nextStation(g)); p.leaving = true;
    releaseSlot(g, p); const dd = nearestDoor(p.x);
    // 🏃 盗んだら、少し離れたドアへ走って逃げる（2026-12-03・本人：逃げる悪者を増やしたい。足かけのチャンスにも）
    const fd = farDoor(g, p.x); p.speed = 1.5;
    p.state = 'walk'; p.tx = fd + (g.r() - 0.5) * 0.6; p.tz = (p.z >= 0 ? 1 : -1) * 0.95; p.then = 'stand';
  }
  function farDoor(g, x) { const far = DOORS.filter((d) => Math.abs(d - x) >= 3); return far.length ? g.r.pick(far) : nearestDoor(x); }
  function punchSuri(g, p, dmgMul) {
    emit(g, { type: 'sfx', name: 'punch' }); emit(g, { type: 'hit', id: p.id });
    if (!p.loot) { // まだ何もしていない：冤罪
      g.stats.falseAccuse++; g.stats.wrongPunch++;
      p.expr = 'angry'; p.exprT = 5; p.angry = 8; bubble(g, p, '痛っ！なにするんですか！', 2);
      addKarma(g, 20, '冤罪（まだ何もしていない人を殴った）'); hurtMind(g, 15, '冤罪…');
      toast(g, '…まだ何もしていなかった。冤罪だ！', 'bad');
      const S = p.suri; S.ph = 'roam'; S.t = g.r.range(9, 14); S.target = null; p.anim = 'none';
      if (p.state === 'walk') { p.state = 'stand'; p.then = null; placeStanding(g, p, false); }
      return;
    }
    p.hp -= dmgMul; p.stunned = 0.3; p.expr = 'pain'; p.exprT = 0.6;
    if (p.hp <= 0) {
      releaseSlot(g, p); p.state = 'ko'; p.expr = 'ko'; p.exprT = 999; p.koT = 0; p.leaving = false; p.role = 'suriKO';
      g.stats.suriKO++; deed(g, 80, 'スリを現行犯で撃退！');
      returnLoot(g, p);
      emit(g, { type: 'sfx', name: 'ko' }); emit(g, { type: 'koFx', id: p.id, big: 0 });
      return;
    }
    if (!p.caught) { p.caught = true; bubble(g, p, 'ちっ！', 1.2); toast(g, 'スリだ！ 逃がすな！ もう一発', 'warn'); p.speed = 1.6; }
  }
  function returnLoot(g, p) {
    const L = p.loot; if (!L) return; p.loot = null;
    if (L.kind === 'pl') {
      const b = bodyOf(g, L.i); if (!b || !L.amt) return;
      b.toku += L.amt;
      asPlayer(g, L.i, () => toast(g, '抜かれた徳 ' + L.amt + ' が戻ってきた！', 'good'));
      return;
    }
    const v = person(g, L.id);
    const it = { id: g.nextId++, key: 'wallet', name: '財布', pts: 30, owner: L.id, x: p.x, z: p.z, t0: g.t, noticeAfter: 0, noticed: true, taken: true,
      hint: v ? v.look.topName + 'の服の' + (v.female ? '女性' : '男性') : '降りた人' };
    if (!g.player.carrying) { g.player.carrying = it; toast(g, '財布を取り返した！ 持ち主（' + it.hint + '）に返そう', 'good'); }
    else { it.taken = false; [it.x, it.z] = aisleClamp(p.x, p.z); g.items.push(it); toast(g, '財布が床に落ちた（持ち主は' + it.hint + '）', 'info'); }
  }

  // 大声電話：寝ている人を起こしてしまう
  function updateCaller(g, p, dt) {
    if (p.state === 'ko' || p.state === 'exit' || p.state === 'gone') return;
    p.callT -= dt; if (p.callT > 0) return;
    p.callT = g.r.range(4, 7);
    bubble(g, p, g.r.pick(['もしもし！？ 今電車！！', 'えーっ!? マジでぇ!?', 'だからさぁ！！ 聞こえる!?', 'ガハハハハ！！', 'うん、うん、今電車だって！！']), 2.2);
    for (const q of g.people) {
      if (q === p || q.state === 'gone' || dist2(q.x, q.z, p.x, p.z) > 3.2) continue;
      if (q.sleep && !q.oversleep) { q.sleep = 0; q.expr = 'angry'; q.exprT = 3; if (g.r.chance(0.3)) bubble(g, q, 'うるさいなぁ…', 1.5); }
      else if (q.sleep === 0 && q.state !== 'ko' && g.r.chance(0.3)) { q.expr = 'glare'; q.exprT = 2; }
    }
  }

  // 注意できる悪者（音もれ・リュック・弁当・説教・ドア前）：近くにいると心がすり減る。注意すると徳（こわい人は逆ギレ）
  function updateWarnee(g, p, dt) {
    if (p.state === 'ko' || p.state === 'exit' || p.state === 'gone' || p.state === 'fight') return;
    const pl = g.player;
    if (p.role === 'leak') {
      p.leakT -= dt; if (p.leakT > 0) return; p.leakT = g.r.range(5, 9);
      if (g.r.chance(0.3)) bubble(g, p, '♪', 1.2); // ときどきだけ。だれの音かは近くで見て探す
      else if (dist2(p.x, p.z, pl.x, pl.z) < 4) toast(g, '🎧 どこからかシャカシャカ音が…', 'info');
    } else if (p.role === 'bento') {
      p.eatT -= dt; if (p.eatT > 0) return; p.eatT = g.r.range(5, 8);
      bubble(g, p, g.r.pick(['もぐもぐ…', 'ずるずるっ', 'うまっ']), 1.6);
      for (const q of g.people) if (q !== p && q.sleep === 0 && q.state !== 'ko' && dist2(q.x, q.z, p.x, p.z) < 2.5 && g.r.chance(0.3)) { q.expr = 'glare'; q.exprT = 2; }
    } else if (p.role === 'door') {
      if (p.state === 'stand' && dist2(p.x, p.z, p.doorX, p.doorZ) > 0.45) { releaseSlot(g, p); p.state = 'walk'; p.tx = p.doorX; p.tz = p.doorZ; p.then = 'stand'; }
    } else if (p.role === 'stare') { // 👀 ずっとこっちを向いている
      p.ry = Math.atan2(pl.x - p.x, pl.z - p.z); p.expr = 'glare'; p.exprT = 0.5;
      p.stT -= dt; if (p.stT > 0) return; p.stT = g.r.range(5, 9); bubble(g, p, g.r.pick(['…', '（じーっ）', '…………']), 1.6);
    } else if (p.role === 'irritate') { // 😤 舌打ち・ため息。元の人はまわりにイライラをうつす（3 人まで）
      p.tskT -= dt; if (p.tskT > 0) return; p.tskT = g.r.range(3, 5);
      p.expr = 'glare'; p.exprT = 2; bubble(g, p, g.r.pick(['チッ', 'はぁ〜〜…', 'チッ…遅っ', '（貧乏ゆすり）', 'あ〜もう…']), 1.5);
      if (p.irrSrc && g.people.filter((q) => q.irrFrom === p.id && q.role === 'irritate').length < 3 && g.r.chance(0.4)) {
        const q = g.people.find((q) => q !== p && !q.role && !q.priority && !q.fake && q.sleep === 0 && (q.state === 'stand' || q.state === 'seated') && dist2(q.x, q.z, p.x, p.z) < 4.8);
        if (q) { q.role = 'irritate'; q.irrFrom = p.id; q.tskT = g.r.range(1, 3); q.warned = false; q.scary = false; bubble(g, q, '…チッ', 1.4); if (!g.irrToast) { g.irrToast = true; toast(g, '😤 イライラがまわりにうつった…', 'warn'); } }
      }
    } else if (p.role === 'grumble') { // 🗣 2 人で愚痴。片方だけ注意しても、相方がしゃべるとまた始まる
      const m = person(g, p.mate);
      if (m && m.state !== 'gone' && p.state === 'stand' && dist2(p.x, p.z, m.x, m.z) > 1.6 && !p.mateWalk) { releaseSlot(g, p); const [tx, tz] = aisleClamp(m.x + (p.x > m.x ? 0.55 : -0.55), m.z); p.state = 'walk'; p.tx = tx; p.tz = tz; p.then = 'stand'; p.mateWalk = true; }
      if (p.quietT > 0) {
        p.quietT -= dt; if (p.quietT > 0) return;
        if (m && m.role === 'grumble' && !(m.quietT > 0)) { p.warned = false; bubble(g, p, 'でさぁ、聞いてよ…', 1.8); toast(g, '🗣 また愚痴が始まった…（2 人とも注意しないと止まらない）', 'warn'); }
        return;
      }
      p.grT -= dt; if (p.grT > 0) return; p.grT = g.r.range(2.5, 4);
      bubble(g, p, g.r.pick(['うちの部長がさぁ！！', 'ありえなくない!?', 'だから言ったじゃん！', 'もう辞めよっかな〜！！', 'ねぇ聞いてる!?']), 2);
    } else if (p.role === 'preach') {
      // 自分（プレイヤー）に近づいてきて、説教をはじめる
      p.prT -= dt; if (p.prT > 0) return; p.prT = g.r.range(1.5, 3);
      const d = dist2(p.x, p.z, pl.x, pl.z);
      if (d > 1.3 && p.state === 'stand') { releaseSlot(g, p); const [tx, tz] = aisleClamp(pl.x + (p.x > pl.x ? 0.7 : -0.7), pl.seat >= 0 ? pl.z * 0.55 : pl.z); p.state = 'walk'; p.tx = tx; p.tz = tz; p.then = 'stand'; }
      else if (d <= 1.6) { p.ry = Math.atan2(pl.x - p.x, pl.z - p.z); bubble(g, p, g.r.pick(['だいたい最近の若いもんは…', '君ねぇ、立ち方がなってない！', 'わしが若いころはなぁ…', 'ちょっと聞きなさい！']), 2.2); p.expr = 'angry'; p.exprT = 2; }
    }
  }
  // 注意できる悪者がまわりにいるとき、心と体力に効く（プレイヤーの更新から呼ぶ）
  function warneeHurt(g, dt) {
    const pl = g.player;
    for (const q of g.people) {
      if (!WARN_ROLES[q.role] || q.state === 'ko' || q.state === 'gone' || q.state === 'exit' || q.state === 'fight') continue;
      const d = dist2(q.x, q.z, pl.x, pl.z);
      if (q.role === 'leak' && d < 2.5) hurtMind(g, 0.3 * dt, '');
      else if (q.role === 'bento' && d < 3) hurtMind(g, 0.35 * dt, '');
      else if (q.role === 'preach' && d < 1.7) hurtMind(g, 1.1 * dt, '');
      else if (q.role === 'stare' && d < 49) { // 目を合わせているあいだだけ（照準の向きから 20° 以内）
        const dl = Math.sqrt(d) || 1, c = ((q.x - pl.x) * -Math.sin(pl.yaw) + (q.z - pl.z) * -Math.cos(pl.yaw)) / dl;
        if (c > 0.94) { hurtMind(g, 2.2 * dt, ''); if (!q.eyeMet) { q.eyeMet = true; toast(g, '👀 目が合った…じっとこっちを見てくる（見ていると心がすり減る）', 'warn'); } }
      }
      else if (q.role === 'irritate' && d < 4.8) hurtMind(g, (q.irrSrc ? 1.2 : 0.5) * dt, '');
      else if (q.role === 'grumble' && d < 6 && !(q.quietT > 0)) hurtMind(g, 0.8 * dt, '');
      else if (q.role === 'pack' && d < 0.85 && pl.seat < 0) {
        q.bumpT = (q.bumpT || 0) - dt;
        if (q.bumpT <= 0) { q.bumpT = 3; pl.stamina = Math.max(0.1, pl.stamina - 3); pl.hitFlash = 0.25; hurtMind(g, 3, 'リュックがぶつかった'); emit(g, { type: 'sfx', name: 'block' }); }
      } else if (q.role === 'door' && d < 0.9 && pl.seat < 0 && g.phase === 'stop') {
        q.bumpT = (q.bumpT || 0) - dt;
        if (q.bumpT <= 0) { q.bumpT = 4; hurtMind(g, 3, 'ドア前の人にじゃまされた'); bubble(g, q, '…', 1); }
      }
    }
  }
  // 音もれ・弁当の人がまわりにいるか（いれば、ふつうの人にも「注意する」が出る＝人まちがいもある）
  function nearSmellOrLeak(g) {
    const pl = g.player;
    return g.people.find((q) => (q.role === 'leak' || q.role === 'bento' || (q.role === 'bx' && q.bxk === 'ninja' && !q.bxDone)) && q.state !== 'ko' && q.state !== 'gone' && q.state !== 'fight' && dist2(q.x, q.z, pl.x, pl.z) < 3.5)
      || g.people.find((q) => q.role === 'bx' && q.bxk === 'convict' && !q.bxDone && q.state !== 'ko' && q.state !== 'gone' && q.state !== 'exit') || null; // 🚓 脱獄犯はどこにいても（だれでも取り押さえられる＝人まちがいもある）
  }
  const WARN_LABEL = { stare: '「…なにか用ですか？」と聞く', irritate: '「落ち着いてください…」と声をかける', grumble: '「声、大きいですよ」と注意する', leak: '「音、もれてますよ」と注意する', bento: '「においが…」と注意する', pack: '「リュック、前に抱えてもらえますか」と頼む', door: '「奥に詰めてもらえますか」と頼む', preach: '「すみません、ひとりにしてください」と言う' };
  function warnPrompt(g, ap, apd, seated) {
    if (!ap || ap.state === 'ko' || ap.state === 'fight' || ap.warned) return null;
    { const sp = saltPrompt(g, ap, apd); if (sp) return sp; }
    if (ap.role === 'bx' && !ap.bxDone && BX[ap.bxk].label && apd < 2.2) return { act: 'warn', label: BX[ap.bxk].label, id: ap.id };
    if (WARN_ROLES[ap.role] && apd < (seated ? 2.0 : 2.2) && !(seated && (ap.role === 'pack' || ap.role === 'door'))) return { act: 'warn', label: WARN_LABEL[ap.role], id: ap.id };
    return null;
  }
  // 人まちがい：音もれ・弁当の人の近くでは、ふつうの人にも注意できてしまう（ほかにすることがないときだけ出す）
  function wrongWarnPrompt(g, ap, apd) {
    if (!ap || ap.state === 'ko' || ap.role || ap.priority || ap.warned || apd > 1.8) return null;
    const nz = nearSmellOrLeak(g);
    return nz && ap !== nz ? { act: 'warn', label: nz.role === 'bx' ? BX[nz.bxk].label : WARN_LABEL[nz.role], id: ap.id, wrong: nz.role === 'bx' ? nz.bxk : nz.role } : null;
  }

  // 迷惑YouTuber：床のスピーカーで音楽を流す。スピーカーを壊すと徳
  function updateTuber(g, p, dt) {
    const sp = g.speaker; if (!sp || sp.owner !== p.id || p.state === 'ko' || p.state === 'exit' || p.state === 'gone') return;
    if (!sp.on) {
      if (p.state !== 'stand') return;
      [sp.x, sp.z] = aisleClamp(p.x + 0.4, p.z * 0.4); sp.on = true;
      bubble(g, p, 'どうもー！ 今日は電車で爆音ライブしてみた！', 2.5); emit(g, { type: 'speaker', on: true });
      return;
    }
    if (sp.broken) return;
    p.tubT -= dt; if (p.tubT > 0) return;
    p.tubT = g.r.range(3, 5);
    bubble(g, p, g.r.pick(['♪♪ イェーイ！', 'チャンネル登録よろしく〜！', 'みんなノッてる〜？', '♪ ズンチャズンチャ ♪']), 2);
    for (const q of g.people) {
      if (q === p || q.state === 'gone' || dist2(q.x, q.z, sp.x, sp.z) > 4) continue;
      if (q.sleep && !q.oversleep) { q.sleep = 0; q.expr = 'angry'; q.exprT = 3; if (g.r.chance(0.25)) bubble(g, q, 'うるさっ…', 1.4); }
      else if (q.sleep === 0 && q.state !== 'ko' && g.r.chance(0.35)) { q.expr = 'glare'; q.exprT = 2; }
    }
  }
  function speakerNear(g) {
    const sp = g.speaker, pl = g.player;
    return !!(sp && sp.on && !sp.broken && pl.seat < 0 && pl.pitch < -0.3 && dist2(sp.x, sp.z, pl.x, pl.z) < 1.15);
  }
  function hitSpeaker(g, dmg) {
    const sp = g.speaker; sp.hp -= dmg || 1;
    emit(g, { type: 'sfx', name: 'hit' }); emit(g, { type: 'speakerHit' }); emit(g, { type: 'shake', amount: 0.4 });
    if (sp.hp > 0) { const o = person(g, sp.owner); if (o) { o.expr = 'surprised'; o.exprT = 1.5; bubble(g, o, 'ちょっ、機材に触んな！', 1.4); } return; }
    sp.broken = true; emit(g, { type: 'speaker', on: false });
    const o = person(g, sp.owner);
    if (o) { o.role = 'tuberSad'; o.idle = 'none'; o.expr = 'sad'; o.exprT = 8; bubble(g, o, 'ああっ！ 機材がぁ！', 2.5); }
    g.stats.speakerKO++; deed(g, 40, '迷惑スピーカーを壊した');
    for (const q of g.people) if (q !== o && q.sleep === 0 && q.state !== 'ko' && dist2(q.x, q.z, sp.x, sp.z) < 4) { q.expr = 'happy'; q.exprT = 3; }
  }

  // 車内の帝王と子分
  function emperorKick(g, p) {
    const cands = g.people.filter(q => q.state === 'seated' && !q.priority && !q.role && q.type !== 'alien');
    if (!cands.length) return null;
    let v = cands[0], bd = 1e9; for (const q of cands) { const d = dist2(q.x, q.z, p.x, 0); if (d < bd) { bd = d; v = q; } }
    const s = g.seats[v.seat]; freeSeat(g, s, -1); v.seat = -1; v.state = 'stand'; v.z = s.fz; v.expr = 'worried'; v.exprT = 4; bubble(g, v, 'ひっ…どうぞ…', 1.8); placeStanding(g, v, false);
    return s;
  }
  function gangOf(g, bossId) { return g.people.filter(q => (q.role === 'hench' && q.boss === bossId || q.role === 'emperor' && q.id === bossId) && q.state !== 'ko' && q.state !== 'gone' && q.state !== 'exit'); }
  function updateGang(g, p, dt) {
    if (p.state === 'ko' || p.state === 'exit' || p.state === 'gone' || p.state === 'fight') return;
    p.menT -= dt;
    if (p.role === 'hench') {
      const boss = person(g, p.boss);
      if (boss && boss.state === 'seated' && p.state === 'stand' && p.gSeat !== boss.seat) {
        const s = g.seats[boss.seat]; p.gSeat = boss.seat; releaseSlot(g, p);
        p.state = 'walk'; [p.tx, p.tz] = aisleClamp(s.x + (p.gIdx % 2 ? 0.45 : -0.45), s.fz); p.then = 'stand';
      }
      if (p.menT <= 0) {
        p.menT = g.r.range(9, 15);
        bubble(g, p, g.r.pick(['あぁん？', '見てんじゃねぇぞ', '帝王のお通りだ']), 1.8); p.expr = 'glare'; p.exprT = 2;
        for (const q of g.people) if (q !== p && !q.brute && q.sleep === 0 && q.state !== 'ko' && dist2(q.x, q.z, p.x, p.z) < 2) { q.expr = 'worried'; q.exprT = 3; }
      }
    } else if (p.menT <= 0) { p.menT = g.r.range(10, 16); bubble(g, p, g.r.pick(['フッ…', '庶民の電車も悪くない', 'ワシの席はどこじゃ']), 1.8); }
  }
  function setAggro(g, q, pi) {
    if (q.state === 'ko') return;
    if (q.role === 'caller') q.callT = 99;
    q.aggro = true; q.aggroPi = pi; releaseSlot(g, q);
    if (q.seat >= 0) { freeSeat(g, g.seats[q.seat], q.id); q.seat = -1; }
    if (q.hogSeat != null) q.hogSeat = null;
    q.state = 'fight'; q.bfs = 'idle'; q.bft = g.r.range(0.6, 1.2); q.then = null;
    if (!q.angryFight || q.role === 'emperor' || q.role === 'hench') bubble(g, q, q.role === 'emperor' ? 'ほう…やるじゃねぇか' : 'やんのかコラァ！', 1.8);
  }
  // 度胸：こわい人でも言うことを聞いてくれる
  function gutsWin(g, p) {
    if (!(g.r() < 0.07 * ST(g, 'guts'))) return false;
    emit(g, { type: 'guts' }); toast(g, '😤 度胸で押し切った！', 'good');
    return true;
  }
  // こわい人に注意すると、逆ギレして向かってくる
  function angerFight(g, p, msg) {
    hurtMind(g, 10, '逆ギレされた');
    p.brute = { hp: p.type === 'yankee' ? 4 : 3, dmg: p.type === 'yankee' ? 12 : 10, guard: 0.3 };
    p.angryFight = true; p.expr = 'angry'; p.exprT = 5;
    setAggro(g, p, g.multi ? g.pi : 0);
    toast(g, (msg || '逆ギレして向かってきた！') + ' 構えたらパンチでカウンター、当たる直前にガードでパリィ', 'warn');
  }
  function punchBrute(g, p, dmgMul) {
    const pi = g.multi ? g.pi : 0, isGang = p.role === 'hench' || p.role === 'emperor', bossId = p.role === 'emperor' ? p.id : p.boss;
    const gang = isGang ? gangOf(g, bossId) : [p], hench = gang.filter(q => q.role === 'hench');
    if (p.role === 'emperor' && hench.length) {
      bubble(g, hench[0], '帝王に触るな！', 1.5); emit(g, { type: 'sfx', name: 'block' });
      toast(g, '子分が邪魔で届かない！ 先に子分を倒せ', 'warn');
      for (const q of hench) if (!q.aggro) setAggro(g, q, pi);
      return;
    }
    if (!p.aggro) { if (p.role === 'emperor' || !isGang) setAggro(g, p, pi); else { for (const q of hench) if (!q.aggro) setAggro(g, q, pi); } toast(g, p.role === 'emperor' ? '👑 帝王との決戦！' : '帝王の子分とケンカだ！ 構えたらパンチでカウンター、当たる直前にガードでパリィ', 'warn'); }
    if (p.bfs !== 'windup' && !(p.parryT > 0) && !p.finHit && g.r() < p.brute.guard) { emit(g, { type: 'sfx', name: 'block' }); bubble(g, p, 'ガード！', 0.6); emit(g, { type: 'guarded', id: p.id }); return; }
    let dmg = dmgMul;
    if (p.bfs === 'windup') { dmg += 1; p.bfs = 'recover'; p.bft = 0.9; g.stats.counters++; emit(g, { type: 'counter' }); toast(g, 'カウンター！', 'good'); }
    p.brute.hp -= dmg; p.stunned = 0.25; p.expr = 'pain'; p.exprT = 0.6;
    emit(g, { type: 'sfx', name: p.finHit ? 'none' : 'punch' }); emit(g, { type: 'hit', id: p.id });
    if (p.brute.hp > 0) return;
    releaseSlot(g, p); p.state = 'ko'; p.expr = 'ko'; p.exprT = 999; p.koT = 0; p.aggro = false;
    emit(g, { type: 'sfx', name: 'ko' }); emit(g, { type: 'koFx', id: p.id, big: p.role === 'emperor' || p.finHit ? 1 : 0, fin: p.finHit ? 1 : 0 });
    if (!isGang) { g.stats.brawlKO++; p.role = null; deed(g, 45, '逆ギレした人を返り討ちにした'); }
    else if (p.role === 'hench') {
      g.stats.henchKO++; deed(g, 50, '帝王の子分を倒した！');
      const boss = person(g, bossId);
      if (boss && boss.state !== 'ko' && !gangOf(g, bossId).some(q => q.role === 'hench')) setAggro(g, boss, pi);
    } else {
      g.stats.emperorKO++; deed(g, 250, '車内の帝王を倒した！！');
      toast(g, '👑 車内に平和が戻った！', 'good');
      for (const q of g.people) if (q.state !== 'ko' && q.state !== 'gone' && q.sleep === 0) { q.expr = 'happy'; q.exprT = 3; }
    }
  }
  function updateBrute(g, p, dt) {
    if (!p.aggro) { p.state = 'stand'; placeStanding(g, p, false); return; }
    if (g.multi) {
      if (p.aggroPi == null || !g.players[p.aggroPi] || g.players[p.aggroPi].out) { calmBrute(g, p); return; }
      const prev = g.pi; setCtx(g, p.aggroPi); bruteStep(g, p, dt); setCtx(g, prev); return;
    }
    bruteStep(g, p, dt);
  }
  function calmBrute(g, p) { if (p.role === 'caller') p.callT = 2; p.aggro = false; p.bfs = 'idle'; p.state = 'stand'; p.gSeat = null; placeStanding(g, p, false); }
  function bruteStep(g, p, dt) {
    const pl = g.player;
    if (pl.seat >= 0) { bubble(g, p, 'ちっ、座りやがった…', 1.5); calmBrute(g, p); return; }
    const d = dist2(p.x, p.z, pl.x, pl.z);
    p.ry = Math.atan2(pl.x - p.x, pl.z - p.z);
    if (d > 0.8) { [p.x, p.z] = aisleClamp(p.x + (pl.x - p.x) / d * 1.3 * dt, p.z + (pl.z - p.z) / d * 1.3 * dt); }
    p.bft -= dt * (p.stunned > 0 ? 0.5 : 1); if (p.parryT > 0) p.parryT -= dt;
    if (p.bfs === 'idle' && p.bft <= 0) { p.bfs = 'windup'; p.bft = p.role === 'emperor' ? 0.5 : 0.65; emit(g, { type: 'windup', id: p.id }); p.expr = 'angry'; p.exprT = 1; }
    else if (p.bfs === 'windup' && p.bft <= 0) {
      p.bfs = 'recover'; p.bft = 0.6;
      if (d < 1.5) {
        if (parryOk(g)) { doParry(g, p); p.bft = 0.7; } // よろめき（stunned で半分の速さ＝約 1.4 秒は打ってこない）
        else if (pl.braceHeld) { const chip = pl.buffs.protein > 0 ? 0 : 2; if (chip) hurt(g, chip, 'ko', { text: '帝王の一味にのされた…' }); emit(g, { type: 'sfx', name: 'block' }); emit(g, { type: 'block' }); }
        else { hurt(g, Math.round(p.brute.dmg * (1 - 0.03 * ST(g, 'def'))), 'ko', { text: p.angryFight ? '逆ギレした人にのされた…' : '帝王の一味にのされた…' }); emit(g, { type: 'shake', amount: 1.2 }); emit(g, { type: 'sfx', name: 'hit' }); pl.stagger = 0.4; }
      }
    } else if (p.bfs === 'recover' && p.bft <= 0) { p.bfs = 'idle'; p.bft = g.r.range(0.9, 1.8); }
  }

  // 🛡 パリィ（2026-11-17・本人）：相手のパンチが当たる直前（PARRY_WIN 秒以内）にガードを押すと、はじき返す。ダメージなし・相手はよろめいて（PARRY_T 秒）、そのあいだのパンチは必ず通る（ガードされない）。
  // 連打では取れない（その前の押しから 0.5 秒あいていること）
  const PARRY_WIN = 0.25, PARRY_T = 1.2, FIN_T = 1.5; // FIN_T：パリィのあと、一撃で倒せるあいだ
  function parryOk(g, pl) { pl = pl || g.player; if (pl.parryT > 0) return false; return g.t - pl.lastBraceT <= PARRY_WIN && pl.lastBraceT - (pl.prevBraceT == null ? -99 : pl.prevBraceT) > 0.5; }
  function doParry(g, p) {
    p.parryT = PARRY_T; p.stunned = PARRY_T; p.expr = 'surprised'; p.exprT = PARRY_T;
    g.player.finT = FIN_T; g.player.finId = p.id; g.player.finPi = -1; // 💥 次のパンチは一撃で倒す（doPunch）
    bubble(g, p, 'うおっ!?', 1);
    g.stats.parries = (g.stats.parries || 0) + 1;
    emit(g, { type: 'parry', id: p.id }); emit(g, { type: 'sfx', name: 'parry' });
  }
  // ---------------------------------------------------------------- 絡み屋（ほかの乗客にしつこく絡む人。中の名前は前のまま chikan）
  function updateFighter(g, p, dt) {
    if (g.multi) {
      const ch = g.chikan;
      if (!ch || ch.pi == null || g.players[ch.pi].out) { if (ch && ch.chikanId === p.id) { ch.stage = 'active'; endChikan(g, 'escaped'); } else p.state = 'stand'; return; }
      const prev = g.pi; setCtx(g, ch.pi); fighterStep(g, p, dt); setCtx(g, prev); return;
    }
    fighterStep(g, p, dt);
  }
  function fighterStep(g, p, dt) {
    const ch = g.chikan, pl = g.player;
    if (!ch || ch.chikanId !== p.id) { p.state = 'stand'; return; }
    if (pl.seat >= 0) { toast(g, '絡み屋は逃げ出した！', 'bad'); ch.stage = 'active'; endChikan(g, 'escaped'); return; }
    const d = dist2(p.x, p.z, pl.x, pl.z);
    p.ry = Math.atan2(pl.x - p.x, pl.z - p.z);
    if (d > 0.85) { const [nx, nz] = aisleClamp(p.x + (pl.x - p.x) / d * 1.2 * dt, p.z + (pl.z - p.z) / d * 1.2 * dt); p.x = nx; p.z = nz; }
    ch.ft -= dt * (p.stunned > 0 ? 0.5 : 1); if (p.parryT > 0) p.parryT -= dt;
    if (ch.fstate === 'idle' && ch.ft <= 0) { ch.fstate = 'windup'; ch.ft = ch.kind === 'boxer' ? 0.55 : 0.7; emit(g, { type: 'windup', id: p.id }); p.expr = 'angry'; p.exprT = 1; }
    else if (ch.fstate === 'windup' && ch.ft <= 0) {
      ch.fstate = 'recover'; ch.ft = 0.6;
      if (d < 1.5 && pl.seat < 0) {
        const dmg = Math.round((ch.kind === 'boxer' ? 22 : ch.kind === 'small' ? 10 : 15) * (1 - 0.03 * ST(g, 'def')));
        if (parryOk(g)) { doParry(g, p); ch.ft = 0.7; }
        else if (pl.braceHeld) {
          const chip = pl.buffs.protein > 0 ? 0 : 2;
          if (chip) hurt(g, chip, 'ko');
          emit(g, { type: 'sfx', name: 'block' }); emit(g, { type: 'block' });
        } else {
          hurt(g, dmg, 'ko'); emit(g, { type: 'shake', amount: 1.2 }); emit(g, { type: 'sfx', name: 'hit' });
          pl.stagger = 0.4;
        }
      }
    } else if (ch.fstate === 'recover' && ch.ft <= 0) { ch.fstate = 'idle'; ch.ft = g.r.range(0.7, 1.5) * (ch.kind === 'boxer' ? 0.75 : 1); }
  }
  function endChikan(g, how) {
    const ch = g.chikan; if (!ch) return;
    const p = person(g, ch.chikanId), v = person(g, ch.victimId);
    if (how === 'escaped') { toast(g, '絡み屋は逃げてしまった…', 'bad'); if (v) { v.expr = 'sad'; v.exprT = 5; } }
    if (how === 'arrested') toast(g, '通報した絡み屋は駅員に連れていかれた', 'good');
    if (p && p.state !== 'gone') {
      if (how === 'arrested' || how === 'escaped') { p.role = null; p.dest = g.station; leave(g, p); p.state = 'exit'; }
    }
    if (v) v.role = null;
    g.chikan = null;
  }
  const KARAMI_LINES = ['なぁ、聞いてんのか？', 'ちょっと付き合えよ〜', 'その態度なんだよ', '無視すんなって', 'おまえ、どこの駅で降りんの？'];
  function tryStartChikan(g) {
    if (g.chikan || g.phase !== 'travel' || g.phaseT > C.T_TRAVEL - 8 || g.phaseT < 2) return;
    const standing = g.people.filter(p => p.state === 'stand' && p.sleep === 0 && !p.leaving && p.dest > g.station + 1 && !p.role && !p.fake);
    const victims = standing.filter(p => p.type === 'ol' || p.type === 'student' || p.type === 'salaryman' || p.type === 'elderly'); // 絡まれる人（男女とも）
    if (!victims.length || standing.length < 5) return;
    const v = g.r.pick(victims);
    // 絡み屋役：近くの人から選ぶ
    let men = standing.filter(p => p.id !== v.id && p.type !== 'elderly' && (p.type === 'salaryman' || p.type === 'otaku' || p.type === 'gamer') && dist2(p.x, p.z, v.x, v.z) < 3.5 && !p.undercover);
    if (men.length < 1) return;
    const c = g.r.pick(men);
    const decoys = men.filter(m => m !== c);
    // 被害者の横に移動
    releaseSlot(g, c);
    c.state = 'walk'; c.tx = v.x + (v.x > 0 ? -0.42 : 0.42); c.tz = v.z * 0.6; c.then = 'stand';
    let decoy = null;
    if (decoys.length) { decoy = g.r.pick(decoys); releaseSlot(g, decoy); decoy.state = 'walk'; decoy.tx = v.x + (v.x > 0 ? 0.42 : -0.42); decoy.tz = v.z * 0.6; decoy.then = 'stand'; decoy.role = 'decoy'; }
    c.role = 'chikan'; v.role = 'victim';
    const kind = g.r.chance(0.2 + (g.hard ? 0.15 : 0)) ? 'boxer' : g.r.chance(0.2) ? 'small' : 'normal';
    g.chikan = { stage: 'active', chikanId: c.id, victimId: v.id, decoyId: decoy ? decoy.id : -1, hp: { small: 2, normal: 4, boxer: 7 }[kind], kind, fstate: 'idle', ft: 1, counters: 0, startStation: g.station, t0: g.t };
    v.expr = 'distressed'; v.exprT = 999;
    emit(g, { type: 'chikan', id: v.id });
  }

  // ---------------------------------------------------------------- 出来事
  function updateEvents(g, dt) {
    if (g.readOn && !g.multi) mkTrack(g);
    // 揺れ
    if (g.phase === 'travel' && g.lurchPlan) {
      for (const L of g.lurchPlan) {
        if (!L.warned && g.phaseT >= L.t - 1.0) { L.warned = true; emit(g, { type: 'lurchWarn' }); g.lurchWarnT = g.t; }
        if (!L.done && g.phaseT >= L.t) {
          L.done = true;
          emit(g, { type: 'lurch' });
          withEach(g, (pl) => { if (pl.seat >= 0) return;
            const ok = pl.braceHeld || (g.t - pl.lastBraceT < 1.05 + 0.03 * ST(g, 'def') && pl.lastBraceT >= g.lurchWarnT - 0.1) || pl.buffs.legs > 0;
            if (ok) { g.stats.braces++; emit(g, { type: 'brace', ok: true }); }
            else {
              g.stats.braceFail++;
              hurt(g, Math.round(7 * (1 - 0.03 * ST(g, 'def'))), 'collapse'); pl.stagger = 0.8; emit(g, { type: 'brace', ok: false }); emit(g, { type: 'shake', amount: 1.5 });
              // ぶつかる
              const near = g.people.filter(p => (p.state === 'stand') && dist2(p.x, p.z, pl.x, pl.z) < 0.75);
              const f = near.find(p => p.female);
              if (f && g.r.chance(0.35)) { f.expr = 'angry'; f.exprT = 4; bubble(g, f, 'ちょっと！押さないで…！', 2); addKarma(g, 8, 'ぶつかった（誤解）'); hurtMind(g, 10, '誤解された'); }
              else if (near.length) { bubble(g, near[0], 'おっと', 1); }
            }
          });
        }
      }
    }
    // 絡み屋の発生
    g.nextChikanCheck -= dt;
    if (g.nextChikanCheck <= 0) {
      g.nextChikanCheck = g.r.range(9, 16);
      if (g.storyChikan ? g.station >= 1 && g.phase === 'travel' : g.station >= 2 && g.r.chance(g.hard ? 0.45 : 0.28)) tryStartChikan(g); // ストーリーで絡み屋のステージは、かならず出す
    }
    if (g.chikan) {
      const ch = g.chikan, c = person(g, ch.chikanId), v = person(g, ch.victimId);
      if (!c || !v && ch.stage !== 'fight' && ch.stage !== 'done') { g.chikan = null; }
      else if (ch.stage === 'active' || ch.stage === 'reported') {
        c.expr = 'glare'; c.exprT = 1;
        if (!c.bubble && g.r() < 0.16 * dt) bubble(g, c, g.r.pick(KARAMI_LINES), 1.8);
        if (v && g.r() < 0.12 * dt) bubble(g, v, g.r.chance(0.5) ? '…あの、やめてください' : '（こまったな…）', 1.5);
        if (v && v.state === 'seated') endChikan(g, 'escaped');
      }
    }
    // 落とし物
    if (!(g.guide && g.guide.st !== 'done')) g.nextItemCheck -= dt; // 座り方の案内のあいだは落とし物を出さない（アクションが「拾う」になってまぎらわしいので）
    if (g.nextItemCheck <= 0) {
      // 新バランス（お試し）：落とし物は 1 駅に 1 個くらい・同時に 1 個まで
      g.nextItemCheck = g.classic ? g.r.range(20, 36) : g.r.range(30, 45); // 落とし物は 1 駅に 1 個くらい（2026-11-16：拾ってばかりのゲームにならないように。前は 20〜36 秒・2 個まで）
      if (hasRule(g, 'items')) g.nextItemCheck /= 3; // 落とし物ラッシュ
      if (g.items.length < (hasRule(g, 'items') ? 4 : g.classic ? 2 : 1) && g.r.chance(g.bal2 ? 0.85 : 0.6)) dropItem(g);
    }
    for (const it of g.items) {
      if (isVeg(it)) { if (it.vx != null) vegRoll(g, it, dt); continue; }
      const o = person(g, it.owner);
      if (o && o.state !== 'gone' && !it.noticed && g.t - it.t0 > it.noticeAfter) {
        it.noticed = true; o.expr = 'worried'; o.exprT = 8; bubble(g, o, 'あれ？' + it.name + 'がない…', 2.5);
      }
    }
    for (const pl of bodies(g)) if (pl.carrying) {
      const o = person(g, pl.carrying.owner);
      if (o && o.state !== 'gone' && g.r() < 0.08 * dt) { o.expr = 'worried'; o.exprT = 4; }
    }
  }
  function dropItem(g) {
    const cands = g.people.filter(p => (p.state === 'seated' || p.state === 'stand') && p.type !== 'alien' && !p.role);
    if (!cands.length) return;
    // 降りる直前の人が落としやすい
    const ns = nextStation(g);
    const w = cands.map(p => (p.dest - ns <= 0 ? 4 : p.dest - ns === 1 ? 2 : 1));
    let tot = w.reduce((a, b) => a + b, 0), v = g.r() * tot, owner = cands[0];
    for (let i = 0; i < cands.length; i++) { v -= w[i]; if (v <= 0) { owner = cands[i]; break; } }
    const iw = {}; ITEMS.forEach((it, i) => iw[i] = it.weapon && !vsOn(g) ? 0 : owner.type === 'elderly' && it.key === 'teeth' ? it.w * 6 : it.w); // ☂ 傘（武器）はたいせんだけ
    const def = ITEMS[parseInt(weighted(g.r, iw), 10)];
    let x = owner.x + g.r.range(-0.3, 0.3), z = owner.state === 'seated' ? Math.sign(owner.z) * 0.7 : owner.z + g.r.range(-0.3, 0.3);
    [x, z] = aisleClamp(x, z);
    const hint = owner.look.topName + 'の服の' + (owner.female ? '女性' : '男性');
    g.items.push({ id: g.nextId++, key: def.key, name: def.name, pts: def.pts, weapon: def.weapon || 0, owner: owner.id, x, z, t0: g.t, noticeAfter: g.r.range(5, 14), hint, taken: false });
    emit(g, { type: 'drop', x, z });
    emit(g, { type: 'sfx', name: 'drop' });
  }

  // ---------------------------------------------------------------- 実績
  function checkAchievements(g, profile) {
    const s = g.stats, res = g.result || {}, out = [];
    const clear = res.cause === 'clear', sc = finalScore(g);
    const has = id => profile && profile.ach && profile.ach[id];
    const add = id => { if (!has(id) && !out.includes(id)) out.push(id); };
    if (s.sits > 0) add('first_sit');
    if (g.story === 10 && clear && (s.bossClear || 0) >= 1) add('story_hero'); // 魔王を倒したときだけ
    { const seen = Object.assign({}, profile && profile.views); for (const k of s.viewKeys || []) seen[k] = 1; // 景色図鑑
      if (VIEWS.filter((v) => !v.rare).every((v) => seen[v.k])) add('shasou'); if (VIEWS.some((v) => v.rare && seen[v.k])) add('shasou_rare'); }
    if (s.quickSits >= 5) add('quick5');
    if (s.gives >= 5) add('saint5');
    if ((profile ? (profile.chikanTotal || 0) : 0) + s.chikanKO >= 3) add('hunter3');
    if (s.counters >= 5) add('counter5');
    if (s.delivered >= 5) add('lost5');
    if (s.teeth > 0) add('teeth');
    if (clear && s.sits === 0) add('ironman');
    if (clear && g.player.karma >= 90) add('devil');
    if (clear && g.player.karma <= 0 && s.wrongPunch === 0 && s.force === 0 && s.brainwash === 0) add('pure');
    if (s.ceo) add('ceo');
    if (s.alien) add('alien_seat');
    if (s.alienPunch) add('alien_punch');
    if (res.cause === 'arrest') add('arrested');
    if (res.cause === 'collapse') add('collapse');
    if (res.cause === 'ko') add('ko');
    if (s.brainwash >= 3) add('brain3');
    if (s.wrongPunch > 0) add('wrong');
    if (s.tanuki >= 60) add('tanuki');
    if (clear) add('clear');
    if (s.oversleepSteal > 0) add('oversleep');
    if (s.braces >= 10) add('brace10');
    if (s.doorHolds >= 3) add('door3');
    if (s.maxCombo >= 5) add('combo5');
    if (sc.total >= 2000) add('score2000');
    if (g.endless && s.stations >= 30) add('endless30');
    if (g.jiji) add('jiji');
    if (g.hard && clear) add('hard');
    if (s.thiefKO) add('thief');
    if (s.suriKO) add('suri');
    if (s.fakerExposed) add('faker');
    if (s.dashBlock) add('blocker');
    if (s.hush) add('hush');
    if (s.hogAsk) add('hogask');
    if (s.emperorKO) add('emperor');
    if (s.falseAccuse) add('false');
    if (s.brawlKO) add('brawl');
    if (s.speakerKO) add('speaker');
    if (s.bagThrow) add('bagthrow');
    return out;
  }

  // 乗客タイプ診断（上から順に当てはまったもの。めずらしいものほど上）
  const PTYPES = [
    { key: 'emperor', icon: '👑', name: '帝王キラー', desc: '車内の帝王を倒した伝説の乗客', why: () => '車内の帝王を倒した', test: (s) => s.emperorKO > 0 },
    { key: 'arrest', icon: '🚨', name: '要注意人物', desc: '駅員さんに顔を覚えられている', why: () => 'カルマがあふれて連行された', test: (s, r) => r === 'arrest' },
    { key: 'dark', icon: '😈', name: '闇の乗客', desc: '座るためなら手段を選ばない', why: (s, g) => 'カルマ ' + Math.round(g.player.karma), test: (s, r, g) => g.player.karma >= 70 },
    { key: 'banchou', icon: '👊', name: '車内の番長', desc: '悪者がいる車両には必ずいる', why: (s) => '悪者を ' + villainKO(s) + ' 人撃退', test: (s) => villainKO(s) >= 3 },
    { key: 'saint', icon: '🙏', name: '聖人', desc: '自分より人の座席を優先する', why: (s) => '席を ' + s.gives + ' 回譲った', test: (s) => s.gives >= 4 },
    { key: 'lost', icon: '👛', name: '落とし物の守護神', desc: '車内の落とし物は全部この人が届ける', why: (s) => '落とし物を ' + s.delivered + ' 回届けた', test: (s) => s.delivered >= 3 },
    { key: 'detective', icon: '🕵', name: '車内の名探偵', desc: '仮病もスリも、すべてお見通し', why: () => '仮病やスリを見破った', test: (s) => s.fakerExposed > 0 && s.suriKO > 0 || s.fakerExposed >= 2 },
    { key: 'tanuki', icon: '💤', name: '狸寝入り名人', desc: '目の前にだれが立っても起きない（ふり）', why: (s) => '狸寝入り ' + Math.round(s.tanuki) + ' 秒', test: (s) => s.tanuki >= 40 },
    { key: 'ironleg', icon: '🦵', name: '鉄の脚', desc: '座らなくても平気。むしろ立ちたい', why: () => '一度も座らずに終点まで', test: (s, r) => r === 'clear' && s.sits === 0 },
    { key: 'flash', icon: '⚡', name: '秒速着席', desc: '空いた席には 1 秒で座る', why: (s) => '1 秒以内の着席 ' + s.quickSits + ' 回', test: (s) => s.quickSits >= 3 },
    { key: 'naive', icon: '🤡', name: 'お人よし', desc: '仮病にもあっさりだまされる、やさしい人', why: () => '仮病の人に席を譲った', test: (s) => s.fooled > 0 },
    { key: 'hasty', icon: '⚖', name: '早とちり', desc: '正義感が強すぎて、つい手が出る', why: (s) => '関係ない人を ' + s.wrongPunch + ' 回殴った', test: (s) => s.falseAccuse > 0 || s.wrongPunch >= 2 },
    { key: 'sitter', icon: '💺', name: '着席の達人', desc: '降りる人を見抜く目はプロ級', why: (s) => s.sits + ' 回座れた', test: (s) => s.sits >= 5 },
    { key: 'brace', icon: '🧘', name: '体幹おばけ', desc: 'どんな揺れでもびくともしない', why: (s) => '揺れを ' + s.braces + ' 回踏ん張った', test: (s) => s.braces >= 8 && s.braceFail === 0 },
    { key: 'broken', icon: '🫥', name: 'ガラスのハート', desc: 'やさしすぎて、満員電車はつらい', why: () => '心が折れて途中下車', test: (s, r) => r === 'broken' },
    { key: 'collapse', icon: '🫠', name: 'ひざ笑い', desc: '座りたい気持ちだけは誰にも負けない', why: () => '体力が尽きて倒れた', test: (s, r) => r === 'collapse' },
    { key: 'ko', icon: '🤕', name: '返り討ち', desc: '勇気はある。腕力はこれから', why: () => 'ケンカに負けた', test: (s, r) => r === 'ko' },
    { key: 'normal', icon: '🚃', name: 'ふつうの通勤者', desc: '今日もおつかれさまです', why: () => '可もなく不可もなく', test: () => true },
  ];
  function villainKO(s) { return (s.chikanKO || 0) + (s.thiefKO || 0) + (s.suriKO || 0) + (s.henchKO || 0) + (s.emperorKO || 0) + (s.brawlKO || 0); }
  function diagnose(g) {
    const s = g.stats, res = g.multi ? (g.pi >= 0 ? g.players[g.pi].result : null) : g.result, r = res ? res.cause : '';
    const t = PTYPES.find((d) => d.test(s, r, g));
    return { key: t.key, icon: t.icon, name: t.name, desc: t.desc, why: t.why(s, g) };
  }

  // 観察メモ（照準を合わせた人の様子）
  function observe(g, p) {
    if (hasRule(g, 'mekiki') || g.mikiwame) return null; // 目利きの日・見極め線：様子のカードは出さない
    const out = [];
    const T = TYPES[p.type];
    if (p.possessed) out.push('👻 目がうつろ…何かに取りつかれている？');
    if (p.told) out.push('🗣「' + stationName(g, Math.max(p.dest || 0, g.station + 1)) + '」で降りると言っていた');
    if (p.heavy && !p.bagDone) out.push('🎒 荷物が重そう');
    if (p.role === 'bx' && !p.bxDone) { const X = BX[p.bxk]; if (!X.hidden || dist2(p.x, p.z, g.player.x, g.player.z) < 1.6) out.push(X.note); }
    const recentLooks = p.looks.filter(t => g.t - t < 30).length;
    const recentWatch = p.watches.filter(t => g.t - t < 30).length;
    if (p.role === 'chikan' && g.chikan && g.chikan.stage !== 'done') out.push('😠 となりの人にしつこく絡んでいる');
    if (p.role === 'victim') out.push('😣 困った顔で固まっている');
    if (p.role === 'decoy') out.push('📱 スマホに夢中');
    if (p.role === 'thief') {
      if (p.fleeing) out.push('🏃 逃げようとしている！');
      out.push(p.state === 'walk' || p.pickT > 0 ? '🤏 床や寝ている人のまわりをうろうろ' : '👀 キョロキョロしている');
      if (p.stolen) out.push('🎒 ポケットがふくらんでいる');
    }
    if (p.role === 'suri') {
      if (p.anim === 'reach') out.push('🤏 となりの人のポケットに手が…！');
      else if (p.loot) out.push(p.caught ? '🏃 逃げようとしている！' : '💼 なにかをこっそりしまった…');
      else if (p.suri && p.suri.ph === 'approach') out.push('🚶 人のすぐ後ろに寄っていく');
      else if (ST(g, 'eye') >= 5) out.push('👀 人のポケットをちらちら見ている…？（観察力）');
    }
    if (p.role === 'hog') out.push(p.hogSeat != null ? (p.hogKind === 'bag' ? '👜 となりの席にかばんを置いている' : '🦵 大股開きでとなりの席まで使っている') : '😤 ふんぞり返っている');
    if (p.aggro && p.angryFight) out.push('💢 逆ギレして向かってくる！');
    if (p.role === 'caller') out.push('📞 大声で電話している');
    if (p.role === 'leak' && dist2(p.x, p.z, g.player.x, g.player.z) < 1.9) out.push('🎧 イヤホンからシャカシャカ音がもれている');
    if (p.role === 'pack') out.push('🎒 大きなリュックを背負ったまま');
    if (p.role === 'bento') out.push('🍱 においのきつい弁当を食べている');
    if (p.role === 'door') out.push('🚪 ドアの前から動かない');
    if (p.role === 'stare') out.push('👀 じっとこっちを見ている…（目を合わせると心がすり減る）');
    if (p.role === 'irritate') out.push(p.irrSrc ? '😤 舌打ちとため息が止まらない' : '😤 イライラがうつっている');
    if (p.role === 'grumble') out.push(p.quietT > 0 ? '🤐 今は静か（相方がしゃべると、また始まる）' : '🗣 会社の愚痴が止まらない');
    if (p.role === 'preach') out.push(dist2(p.x, p.z, g.player.x, g.player.z) < 1.7 ? '🗣 説教が止まらない…' : '🗣 だれかに説教したそうにしている');
    if (p.role === 'tuber') out.push('📹 自撮りで配信中。床のスピーカーから爆音');
    if (p.role === 'tuberSad') out.push('😢 スピーカーが壊れてしょんぼり');
    if (p.role === 'dasher') out.push('🏃 空いた席をすごい目で探している');
    if (p.type === 'sick' && p.role !== 'faked') out.push(p.fake && g.player.buffs && g.player.buffs.glasses > 0 ? '🤥 …仮病っぽい（メガネで見えた）' : p.fake && ST(g, 'eye') >= 5 ? '🤔 具合が悪そう…でも顔色は悪くない？（観察力）' : '🤒 具合が悪そう');
    if (p.role === 'faked') out.push('😏 さっきまで具合が悪そうだったのに…');
    if (p.role === 'hench') out.push('🕶 帝王の子分。にらみをきかせている');
    if (p.role === 'emperor') out.push('👑 車内の帝王。子分に守られている');
    if (p.state === 'seated') {
      if (p.sleep === 2) out.push('💤 熟睡している');
      else if (p.sleep === 1) out.push('😪 うとうとしている');
    }
    // 🎯 降りる合図（荷物・掲示板・時計）は、たちっぱ線などでは動きで見る（2026-11-16・本人：カードを見れば読めてしまっていた）。
    //   見えるのは：メガネのあいだ・はじめての 3 回（g.tellsAll）だけ（観察力では見えない：2026-11-16・本人。育てたら答えが見えるのは芯とぶつかる）。見極め線はカードなし・オンラインは今までどおり
    //   2026-11-21・本人：観察力を上げるほど、カードに出る合図が増える（2 で荷物・4 で掲示板・6 で時計）。ランキングはステータスの合計が 20 までなので、ほかを削って観察力に振ることになる
    const tellsAll = !g.readOn || g.tellsAll || (g.player.buffs && g.player.buffs.glasses > 0), eye = ST(g, 'eye');
    const packOk = tellsAll || eye >= EYE_PACK, looksOk = tellsAll || eye >= EYE_LOOK, watchOk = tellsAll || eye >= EYE_WATCH;
    const tellsHid = !(packOk && looksOk && watchOk) && p.state === 'seated';
    if ((packOk || looksOk || watchOk) && !tellsAll && (p.packing || recentLooks || recentWatch) && p.state === 'seated') g.eyeSeen = true; // 観察力で合図が見えた（アンケート用）
    if (p.packing && packOk) {
      // フェイントの人は、よく見ると分かる（スマホを見たまま）。観察力 5 以上かメガネなら、はっきり分かる
      out.push(p.feintNow ? '🎒 荷物をまとめている…けど、' + ({ book: '単語帳', game: 'ゲーム', makeup: '鏡', map: '路線図' }[p.idle] || 'スマホ') + 'から目を離さない' : '🎒 荷物をまとめている');
      if (p.feintNow && (ST(g, 'eye') >= 5 || (g.player.buffs && g.player.buffs.glasses > 0))) out.push('🤔 本当に降りる？ 落ち着きすぎている（' + (g.player.buffs && g.player.buffs.glasses > 0 ? 'メガネ' : '観察力') + '）');
    }
    if (recentLooks && looksOk) out.push('🪧 掲示板をチラ見 ×' + recentLooks + '（30秒）');
    if (recentWatch && watchOk) out.push('⌚ 時計を見た ×' + recentWatch);
    if (p.leaving || p.state === 'exit') out.push('🚪 降りる気まんまん');
    const idleTxt = { phone: '📱 スマホを見ている', book: '📖 単語帳を読んでいる', makeup: '💄 化粧をしている', map: '🗺 路線図を見ている', game: '🎮 ゲームに夢中' }[p.idle];
    if (p.state === 'seated' && p.sleep === 0 && idleTxt && !p.packing && out.length < 3) out.push(idleTxt);
    if (p.priority && p.state !== 'seated') out.push('🙇 座りたそうにしている');
    if (p.tough) out.push('😠 ちょっと怖い');
    if (p.type === 'drunk') out.push('🍶 お酒くさい');
    if (tellsHid && !out.length) out.push(eye >= EYE_PACK ? '👀 これより細かい合図は、しぐさを見て読もう（観察力を上げると見える）' : '👀 降りそうかどうかは、しぐさを見て読もう（観察力 ' + EYE_PACK + ' でカードに出る）');
    if (vsOn(g) && p.state !== 'seated' && ((p.id * 7 + Math.floor(g.t / 5)) % 29 === 0)) out.push('👀 キョロキョロしている…（あやしい？）'); // 乗客もたまにキョロキョロする（くせだけで決めつけられないように）
    if (!out.length) out.push('…特に変わった様子はない');
    return { name: p.dispName || T.name, notes: out };
  }

  return {
    VS, VS_EV, vsEvNow, vsDarkNow, vsOn, vsDuo, vsLog, vsRecap, vsCanReport, vsReport, vsLook, vsLookGen, vsTraits,
    PTYPES, diagnose, villainKO, BOSS, bossStatus, STORY, STORY_EV, storyDef, storyStars, VIEWS,
    C, LINE, LOOP_N, loopPlan, styleOf, TYPES, SKILLS, ITEMS, VEG, isVeg, HAND_D, ACHIEVEMENTS, TITLES, DOORS, STATS, STAT_MAX, STAT_CAP_TOTAL, STAT_CAP_FAIR, normStats, statSum, capStats, xpNeed, levelOf, statPoints, xpGain,
    DAILY_RULES, dailyRule, hasRule, saveGame, loadGame,
    teamScore, reviveCost,
    CPU_LV, styleLv, styleParse, guestOn, boardEta, create, update, updateMulti, movePlayer, ghostStep, ghostMove, dropPlayer, botInput, finalScoreOf, standings, setCtx, PID, finalScore, checkAchievements, observe, stationName, nextStation, lastStation, person, titleFor, skillCost, rng,
    KO_PTS, REPORT_T, STORY_END, STORY_END_BEST, GOOD_MAX, BABY_P, strollerAt, GESTS, gestureNotes, _internal: { vsCrime, vsArrive, vsDepart, vsEvStart, vsBountySet, vsSees, vsPocket, vsPocketPrompt, vsPlant, vsPlantPrompt, warmup, pickType, say, seatLife, seatPrompt, tripTarget, doTrip, seatedPick,  punchPlayer, addKarma, bxHurt, sitAt, updateThief, spawnVillain, updateSuri, villainCount, planVillains, hogClaim, atOpenDoor, spawn, freeSeat, leave, placeStanding, releaseSlot, aimTarget, computePrompt, doAction, doPunch, doThrow, throwRange, throwTarget, useSkill, tryStartChikan, dropItem, handTarget, vegScatter, witnessFactor, priorityNear, nearestFreeSeat, playerSit, playerStand, aisleClamp, headY },
  };
});
