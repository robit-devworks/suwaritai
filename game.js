/* スワリタイ！ 描画・操作・画面 */
(function () {
  'use strict';
  const SW = window.SW;
  const $ = id => document.getElementById(id);
  if (!window.THREE) { $('loading').textContent = '3D の読み込みに失敗しました。通信を確認して再読み込みしてください。'; return; }
  const T3 = THREE;
  const TAU = Math.PI * 2;
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
  // 新バランスのお試し（落とし物を減らす・座ると点）：?bal=2 か、お試し用のページだけ。ランキングには載せない
  const BAL2 = /[?&]bal=2\b/.test(location.search) || !!window.__SW_BAL2;
  if (isTouch) document.body.classList.add('touch');
  const SHARE_URL = window.SUWARITAI_URL || (location.href.split('?')[0].split('#')[0] + '?ref=share');
  // シェアの URL には自分の招待の印をつける（その URL から来た人が 1 回遊ぶと、2 人ともチケット）
  const shareUrl = () => SHARE_URL + (profile.fbUid && !window.SUWARITAI_URL ? '&inv=' + profile.fbUid : '');

  // ================================================================ 数える（GoatCounter）
  // 遊ばれ方の回数だけを数える（個人は分からない）。公開サイトで count.js が読めたときだけ動く
  // 🧪 友だちとのテスト版（https://robit-devworks.github.io/suwaritai/beta/・2026-12-01）：window.SW_BETA。数えない・ランキングとオンラインなし・記録は本番と別・イベントとボス駅テストは全部出す
  const BETA = !!window.SW_BETA;
  function track(name) {
    if (BETA) return;
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: name, event: true }); } catch (e) { /* 無視 */ }
  }
  // 遊んだ回数と人数を数える（Firebase の stats/{ゲーム}：p＝回数・u＝はじめて遊んだ端末の数。ROBIT のサイトに出す・2026-12-21・本人）。公開サイトだけ・開発者とテスターの端末は数えない
  const playCount = (g) => { try {
    if (!/(^|\.)robit-devworks\.(com|github\.io)$/.test(location.hostname) || localStorage.getItem('skipgc') === 't' || localStorage.getItem('destroy-go-dev') === '1' || localStorage.getItem('destroy-go-tester') === '1') return;
    const U = 'https://destroy-go-default-rtdb.asia-southeast1.firebasedatabase.app/stats/' + g + '/', inc = JSON.stringify({ '.sv': { increment: 1 } });
    const put = (k) => fetch(U + k + '.json', { method: 'PUT', body: inc, keepalive: true }).catch(() => {});
    put('p'); const k = 'robit-played-' + g; if (!localStorage.getItem(k)) { localStorage.setItem(k, '1'); put('u'); }
    // 遊んだ時間（1 分ごとに m を +1・tu＝時間を数えはじめてから遊んだ端末の数。サイトの「1 人あたりの平均時間」・2026-12-22・本人）。画面が見えていて、3 分以内にさわった間だけ数える
    const t = 'robit-timed-' + g; if (!localStorage.getItem(t)) { localStorage.setItem(t, '1'); put('tu'); }
    if (!window.__robitTime) { window.__robitTime = 1; let last = Date.now(); const touch = () => { last = Date.now(); }; ['pointerdown', 'keydown', 'touchstart'].forEach((e) => addEventListener(e, touch, { passive: true, capture: true })); setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - last < 180000) put('m'); }, 60000); }
  } catch (e) {} };
  const NEW_UNTIL = '2026-11-25'; // この日まで、新しく入ったもの（今日のルール・練習乗車）に「NEW」の印
  const MODE_JA = { classic: '旧ダイヤ', rookie: '見習い乗車', online: 'オンライン', bossrush: 'ボス駅ラッシュ', ranked: 'ランク線', mikiwame: '見極め線', ruletest: 'ルールのお試し', practice: '練習乗車', bosstest: 'ボス駅テスト', story: 'ストーリー', loop: '環状線β', guidetest: '座り方の案内のお試し', tutorial: 'チュートリアル', normal: 'たちっぱ線', daily: '今日のダイヤ', endless: '終点なし', hard: '満員地獄', jiji: '敬老の日' };

  // ================================================================ 保存
  const STORE_KEY = BETA ? 'suwaritai.beta' : 'suwaritai.v1';
  let TUT = null; // チュートリアルの進み具合
  let profile = { name: '', best: 0, bestTitle: '', daily: { date: '', score: 0 }, ach: {}, chikanTotal: 0, plays: 0, unlock: {}, sound: true, bests: {} };
  try { const s = localStorage.getItem(STORE_KEY); if (s) profile = Object.assign(profile, JSON.parse(s)); } catch (e) { }
  function saveProfile() { try { localStorage.setItem(STORE_KEY, JSON.stringify(profile)); } catch (e) { } }
  // 招待のリンク（?inv=招待した人の uid か robit）で来た、はじめての人だけ覚える。1 回遊び終わると、2 人にチケット
  const INV_IN = (() => { try { const v = new URLSearchParams(location.search).get('inv'); return v && /^[A-Za-z0-9_-]{2,40}$/.test(v) ? v : null; } catch (e) { return null; } })();
  if (INV_IN && !profile.invBy && !profile.invDone && !(profile.plays > 0)) { profile.invBy = INV_IN; saveProfile(); }
  // 今週（月曜はじまり）の月曜の日付
  function weekKey() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function todayKey() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  // ランク線（一人用のレート）の段位など。ほかの場所（タイトルなど）から先に使うので、ここに置く
  const rkSeason = () => todayKey().slice(0, 7);
  function rkSeed(week, i) { let h = 2166136261; for (const c of 'rk' + week + ':' + i) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const RK_TIERS = [[2100, '🌌', '伝説の乗客', '#c58bff'], [1900, '👑', '座席王', '#ffd447'], [1750, '🎯', '座席ハンター', '#ff8a5e'], [1600, '👀', '見極め上手', '#7fd1ff'], [1400, '🚃', '通勤者', '#9be39b'], [0, '🪑', '見習い乗客', '#c9c9c9']]; // はじめは 1500＝通勤者
  const rkTier = (r) => RK_TIERS.find((t) => r >= t[0]);
  const rkBadge = (r) => { const t = rkTier(r); return `<span class="rkb" style="color:${t[3]}">${t[1]} ${t[2]}</span>`; };
  function dailySeed() { const k = todayKey(); let h = 2166136261; for (const c of k) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ================================================================ レンダラー
  const LOOK2 = !/[?&]look=old\b/.test(location.search);
  const canvas = $('c');
  const renderer = new T3.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
  const PR = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 1.75);
  renderer.setPixelRatio(PR);
  renderer.outputEncoding = T3.sRGBEncoding;
  // ✨ 画面の仕上げ（2026-12-02・本人：きれいな画面のゲームにしたい）：光のにじみ（ブルーム）・色の調整（あざやかさ・コントラスト）・画面のふちを少し暗く（ビネット）。
  //   three.js の examples は使わず、自前の小さな後処理（画面を一度テクスチャに描いてから仕上げる）。WebGL2 の端末だけ。?fx=off で前の見た目（比べる用）。描くのは draw()
  const FX = (() => {
    if (!LOOK2 || /[?&]fx=off\b/.test(location.search) || !renderer.capabilities.isWebGL2) return null;
    const RT = (o) => new T3.WebGLRenderTarget(1, 1, Object.assign({ type: T3.HalfFloatType }, o));
    const main = RT({ samples: isTouch ? 0 : 4 }), A = RT({ depthBuffer: false }), B = RT({ depthBuffer: false });
    const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    const mk = (fs, u) => new T3.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    // 明るい所だけ取り出す（半分の大きさに。4 か所を混ぜてちらつきを減らす）
    const bright = mk(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      vec3 f(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb; return c * smoothstep(1.0, 1.6, max(c.r, max(c.g, c.b))); }
      void main(){ gl_FragColor = vec4((f(vec2(-1.,-1.)) + f(vec2(1.,-1.)) + f(vec2(-1.,1.)) + f(vec2(1.,1.))) * 0.25, 1.); }`, { t: { value: null }, px: { value: new T3.Vector2() } });
    const blur = mk(`uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227027;
        c += (texture2D(t, vUv + d * 1.384615).rgb + texture2D(t, vUv - d * 1.384615).rgb) * 0.316216;
        c += (texture2D(t, vUv + d * 3.230769).rgb + texture2D(t, vUv - d * 3.230769).rgb) * 0.070270;
        gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, d: { value: new T3.Vector2() } });
    const comp = mk(`uniform sampler2D t; uniform sampler2D bl; uniform float k; uniform float sat; uniform float con; uniform float vig; uniform vec3 tint; varying vec2 vUv;
      void main(){
        vec3 c = min(texture2D(t, vUv).rgb + texture2D(bl, vUv).rgb * k, vec3(1.));
        c = pow(c, vec3(1. / 2.2));
        c = (c - 0.5) * con + 0.5;
        c *= tint;
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, sat);
        c *= mix(1. - vig, 1., smoothstep(0.85, 0.3, distance(vUv, vec2(0.5))));
        gl_FragColor = vec4(pow(clamp(c, 0., 1.), vec3(2.2)), 1.);
        #include <encodings_fragment>
      }`, { t: { value: main.texture }, bl: { value: A.texture }, k: { value: 1.1 }, sat: { value: 1.12 }, con: { value: 1.06 }, vig: { value: 0.22 }, tint: { value: new T3.Color(1, 1, 1) } });
    const quad = new T3.Mesh(new T3.PlaneGeometry(2, 2), comp); quad.frustumCulled = false;
    const qs = new T3.Scene(); qs.add(quad); const qc = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const pass = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(qs, qc); };
    const bg = new T3.Color();
    return {
      tint: comp.uniforms.tint.value, // 時間帯の色み（applyTod で決める）
      size(w, h) { main.setSize(w, h); const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1); A.setSize(hw, hh); B.setSize(hw, hh); bright.uniforms.px.value.set(1 / w, 1 / h); },
      draw(sc, cam) {
        // 空の色（クリアの色）は、そのままだと明るく出てしまうので、ほかの色と同じ形（リニア）にしてから描く
        const sb = sc.background; if (sb && sb.isColor) sc.background = bg.copy(sb).convertSRGBToLinear();
        renderer.setRenderTarget(main); renderer.render(sc, cam); sc.background = sb;
        bright.uniforms.t.value = main.texture; pass(bright, A);
        const w = A.width, h = A.height;
        for (const s of [1, 2]) {
          blur.uniforms.t.value = A.texture; blur.uniforms.d.value.set(s / w, 0); pass(blur, B);
          blur.uniforms.t.value = B.texture; blur.uniforms.d.value.set(0, s / h); pass(blur, A);
        }
        pass(comp, null);
      },
    };
  })();
  let hqLast = 0; const draw = () => { if (typeof HQ !== 'undefined' && HQ.on) { const n = performance.now() / 1000; HQ.tick(n - hqLast); hqLast = n; } return FX ? FX.draw(scene, camera) : renderer.render(scene, camera); };
  const scene = new T3.Scene();
  scene.background = new T3.Color('#9ec9e8');
  scene.fog = new T3.Fog('#b9d6ea', 25, 90);
  const camera = new T3.PerspectiveCamera(72, 1, 0.05, 200);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  // 疑似横向き：スマホが縦のままでも、画面全体を 90 度回して横長で遊ぶ（iPhone など向きを変えられない端末用）
  let pland = false, pseudoWant = false;
  const realPortrait = () => window.innerHeight > window.innerWidth;
  function applyPland() {
    const on = pseudoWant && realPortrait();
    document.documentElement.style.setProperty('--pw', window.innerWidth + 'px');
    document.documentElement.style.setProperty('--ph', window.innerHeight + 'px');
    if (on !== pland) { pland = on; document.documentElement.classList.toggle('pland', on); }
  }
  // 画面の点（指の位置）を、回した画面の中の座標にする
  const tp = (t) => pland ? { x: t.clientY, y: window.innerWidth - t.clientX } : { x: t.clientX, y: t.clientY };
  let baseFov = 80;
  function resize() {
    applyPland();
    const w = pland ? window.innerHeight : window.innerWidth, h = pland ? window.innerWidth : window.innerHeight;
    renderer.setSize(w, h, false);
    if (FX) FX.size(Math.round(w * PR), Math.round(h * PR));
    camera.aspect = w / h;
    camera.fov = baseFov = w < h ? 80 : 70;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  // 光
  const hemi = new T3.HemisphereLight('#ffffff', '#6b6f78', LOOK2 ? 0.5 : 0.75); scene.add(hemi);
  const dl = new T3.DirectionalLight('#fff6e6', LOOK2 ? 0.6 : 0.55); dl.position.set(3, 8, 4); scene.add(dl);
  const dl2 = new T3.DirectionalLight('#dfe9ff', 0.3); dl2.position.set(-4, 5, -6); scene.add(dl2);
  scene.add(new T3.AmbientLight('#ffffff', 0.18));
  // 🎨 質感の試し（2026-12-15・本人：今の絵柄のまま質感を足したサンプル）：窓から差す日の光と、人・座席・つり革の本物の影。?look=hq で入る（__SW.hq(true/false) で切りかえ）
  const HQ = (() => {
    const sun = new T3.DirectionalLight('#ffe2b0', 0); sun.position.set(-2.5, 5, 6.5); sun.target.position.set(0.7, 0, 0); scene.add(sun); scene.add(sun.target);
    sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
    renderer.shadowMap.type = T3.PCFSoftShadowMap;
    const H = { on: false, t: 0 };
    const mark = () => scene.traverse((o) => { // 光で陰をつける物だけ影を落とす・受ける（看板・空・光る物・輪郭線はそのまま）
      if (!o.isMesh || o.userData.hqK === H.on) return; o.userData.hqK = H.on;
      const m = o.material, lit = m && !Array.isArray(m) && (m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial);
      o.castShadow = H.on && !!lit && !m.transparent && m.side !== T3.BackSide; o.receiveShadow = H.on && !!lit;
    });
    H.set = (on) => {
      H.on = !!on; renderer.shadowMap.enabled = H.on; renderer.shadowMap.needsUpdate = true;
      sun.intensity = H.on ? 1.5 : 0; hemi.intensity = H.on ? 0.42 : (LOOK2 ? 0.5 : 0.75); dl.intensity = H.on ? 0.22 : (LOOK2 ? 0.6 : 0.55);
      hemi.groundColor.set(H.on ? '#5a5560' : '#6b6f78'); // 床からの照り返しを少し暖かく・陰を深く
      scene.traverse((o) => { if (o.isMesh) { delete o.userData.hqK; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m) m.needsUpdate = true; } });
      mark();
    };
    H.info = () => { let c = 0, r = 0; scene.traverse((o) => { if (o.castShadow) c++; if (o.receiveShadow) r++; }); return { on: H.on, sm: renderer.shadowMap.enabled, cast: c, recv: r }; };
    H.tick = (dt) => { if (!H.on) return; H.t -= dt; if (H.t <= 0) { H.t = 0.5; mark(); } }; // あとから出てくる人・物にも影
    return H;
  })();

  if (/[?&]look=hq\b/.test(location.search)) setTimeout(() => HQ.set(true), 0);
  // ================================================================ テクスチャ
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); draw(ctx, w, h);
    const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding; t.anisotropy = 4;
    t.userData = { canvas: c, ctx };
    return t;
  }
  const FONT = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  const matCache = {};
  // ✨ 見た目（2026-12-01・本人：バズらせたい。three.js のまま少し良く）：アニメ風の 3 段の陰（トゥーン）・人の輪郭線・足もとの影・時間で変わる空。?look=old で前の見た目
  const TOON_G = (() => { const d = new Uint8Array([110, 180, 232]); const t = new T3.DataTexture(d, 3, 1, T3.RedFormat); t.minFilter = t.magFilter = T3.NearestFilter; t.needsUpdate = true; return t; })();
  function lam(color, opts) {
    const key = color + JSON.stringify(opts || {});
    if (!matCache[key]) matCache[key] = LOOK2 ? new T3.MeshToonMaterial(Object.assign({ color, gradientMap: TOON_G }, opts || {})) : new T3.MeshLambertMaterial(Object.assign({ color }, opts || {}));
    return matCache[key];
  }
  const box = (w, h, d) => new T3.BoxGeometry(w, h, d);

  // ================================================================ 車両
  const car = new T3.Group(); scene.add(car);
  const CAR_X0 = -7.1, CAR_X1 = 8.5, CAR_L = CAR_X1 - CAR_X0, CAR_CX = (CAR_X0 + CAR_X1) / 2, WALL_Z = 1.48;
  (function buildCar() {
    // 床
    const floorTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#8a8478'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},.05)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    });
    floorTex.wrapS = floorTex.wrapT = T3.RepeatWrapping; floorTex.repeat.set(8, 2);
    const floor = new T3.Mesh(new T3.PlaneGeometry(CAR_L, WALL_Z * 2), new T3.MeshLambertMaterial({ map: floorTex }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(CAR_CX, 0, 0); car.add(floor);
    // 通路の帯
    const aisle = new T3.Mesh(new T3.PlaneGeometry(CAR_L, 1.0), lam('#7b766c'));
    aisle.rotation.x = -Math.PI / 2; aisle.position.set(CAR_CX, 0.002, 0); car.add(aisle);
    // ドア前の黄色い線
    for (const d of SW.DOORS) for (const s of [-1, 1]) {
      const y = new T3.Mesh(new T3.PlaneGeometry(1.3, 0.12), lam('#e4c02e'));
      y.rotation.x = -Math.PI / 2; y.position.set(d, 0.004, s * 0.95); car.add(y);
    }
    // 天井
    const ceil = new T3.Mesh(new T3.PlaneGeometry(CAR_L, WALL_Z * 2), lam('#eceae4'));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(CAR_CX, 2.38, 0); car.add(ceil);
    for (const z of [-0.62, 0.62]) {
      const l = new T3.Mesh(box(CAR_L - 0.4, 0.04, 0.16), new T3.MeshBasicMaterial({ color: new T3.Color('#fffdf5').multiplyScalar(FX ? 3 : 1) })); // FX のときは明るくして光をにじませる
      l.position.set(CAR_CX, 2.35, z); car.add(l);
    }
    const duct = new T3.Mesh(box(CAR_L, 0.08, 0.5), lam('#dcd9d0')); duct.position.set(CAR_CX, 2.33, 0); car.add(duct);
    // 側壁（窓の上下と柱）
    const wallMat = lam('#e2ddd2'), wallLow = lam('#cfc8b9');
    const segs = [];
    let prev = CAR_X0;
    for (const d of SW.DOORS) { segs.push([prev, d - 0.66]); prev = d + 0.66; }
    segs.push([prev, CAR_X1]);
    for (const s of [-1, 1]) {
      for (const [a, b] of segs) {
        const L = b - a, cx = (a + b) / 2;
        const low = new T3.Mesh(box(L, 0.95, 0.06), wallLow); low.position.set(cx, 0.475, s * WALL_Z); car.add(low);
        const up = new T3.Mesh(box(L, 0.5, 0.06), wallMat); up.position.set(cx, 2.13, s * WALL_Z); car.add(up);
        // 窓の柱
        const n = Math.max(1, Math.round(L / 1.6));
        for (let i = 0; i <= n; i++) {
          const px = a + (L * i) / n;
          const pil = new T3.Mesh(box(0.12, 0.95, 0.07), wallMat); pil.position.set(px, 1.4, s * WALL_Z); car.add(pil);
        }
        const sill = new T3.Mesh(box(L, 0.04, 0.12), lam('#b9b2a3')); sill.position.set(cx, 0.96, s * (WALL_Z - 0.04)); car.add(sill);
      }
      // ドア上
      for (const d of SW.DOORS) {
        const top = new T3.Mesh(box(1.32, 0.42, 0.08), wallMat); top.position.set(d, 2.17, s * WALL_Z); car.add(top);
      }
      // 外側（ホームから見た車体・2026-11-15）：銀色の車体と緑の帯。車内からは内側の壁にかくれて見えない
      const silver = new T3.MeshPhongMaterial({ color: '#c9ced4', shininess: 60 }), band = lam('#2f9e5a'), skirt = lam('#5b6068');
      for (const [a2, b2] of segs) {
        const L = b2 - a2, cx = (a2 + b2) / 2, oz = s * (WALL_Z + 0.06);
        const lo = new T3.Mesh(box(L, 0.95, 0.04), silver); lo.position.set(cx, 0.475, oz); car.add(lo);
        const bd = new T3.Mesh(box(L, 0.12, 0.05), band); bd.position.set(cx, 0.82, s * (WALL_Z + 0.075)); car.add(bd);
        const hi = new T3.Mesh(box(L, 0.66, 0.04), silver); hi.position.set(cx, 2.21, oz); car.add(hi);
        const n = Math.max(1, Math.round(L / 1.6));
        for (let i = 0; i <= n; i++) { const pil = new T3.Mesh(box(0.14, 0.95, 0.04), silver); pil.position.set(a2 + (L * i) / n, 1.4, oz); car.add(pil); }
      }
      for (const d of SW.DOORS) { const tp = new T3.Mesh(box(1.4, 0.66, 0.04), silver); tp.position.set(d, 2.21, s * (WALL_Z + 0.06)); car.add(tp); }
      const sk = new T3.Mesh(box(CAR_L, 0.35, 0.05), skirt); sk.position.set(CAR_CX, -0.12, s * (WALL_Z + 0.06)); car.add(sk);
      const rf = new T3.Mesh(box(CAR_L, 0.12, 0.3), silver); rf.position.set(CAR_CX, 2.56, s * (WALL_Z - 0.08)); car.add(rf);
    }
    // 端の壁
    const endTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#d8d2c4'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#9aa3ad'; c.fillRect(88, 30, 80, 200);
      c.fillStyle = '#bfe0f5'; c.fillRect(98, 46, 60, 90);
      c.fillStyle = '#555'; c.font = 'bold 18px ' + FONT; c.textAlign = 'center'; c.fillText('非常用', 128, 175);
    });
    for (const x of [CAR_X0, CAR_X1]) {
      const e = new T3.Mesh(new T3.PlaneGeometry(WALL_Z * 2, 2.4), new T3.MeshLambertMaterial({ map: endTex }));
      e.position.set(x, 1.2, 0); e.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; car.add(e);
    }
  })();

  // 座席
  const seatGlow = [], hogBags = [], flyBags = [];
  let navGlow = null, navTag = null, navArrow = null, guideTag = null, guideTag2 = null, awMark = null, thMark = null; // thMark：投げる落とし物の落ちる所 // awMark：タップした行き先の床の輪
  let speakerM = null, lastBeat = -1;
  const glowMat = new T3.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.4, depthWrite: false });
  (function buildSeats() {
    const g0 = SW.create({ seed: 1 });
    const benches = {};
    for (const s of g0.seats) {
      const key = s.side + ':' + (s.pri ? 'p' : Math.round(s.x / 3));
      (benches[key] = benches[key] || []).push(s);
    }
    const cushion = c2 => canvasTex(256, 64, (c, w, h) => {
      c.fillStyle = c2; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 4) { c.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.08) + ')'; c.fillRect(x, 0, 2, h); }
    });
    const normalTex = cushion('#3f6aa8'), priTex = cushion('#c96a3a');
    for (const k in benches) {
      const arr = benches[k], s0 = arr[0];
      const xs = arr.map(s => s.x), x0 = Math.min(...xs) - 0.25, x1 = Math.max(...xs) + 0.25, cx = (x0 + x1) / 2, L = x1 - x0;
      const mat = new T3.MeshLambertMaterial({ map: s0.pri ? priTex : normalTex });
      const seat = new T3.Mesh(box(L, 0.1, 0.5), mat); seat.position.set(cx, 0.43, s0.side * 1.17); car.add(seat);
      const back = new T3.Mesh(box(L, 0.5, 0.08), mat); back.position.set(cx, 0.75, s0.side * 1.42); back.rotation.x = s0.side * 0.12; car.add(back);
      const base = new T3.Mesh(box(L, 0.36, 0.42), lam('#8f8a80')); base.position.set(cx, 0.19, s0.side * 1.2); car.add(base);
      // 仕切り
      for (const ex of [x0, x1]) {
        const p = new T3.Mesh(new T3.CylinderGeometry(0.02, 0.02, 0.9, 6), lam('#c9cdd3')); p.position.set(ex, 0.88, s0.side * 0.98); car.add(p);
        const arm = new T3.Mesh(box(0.04, 0.04, 0.5), lam('#c9cdd3')); arm.position.set(ex, 0.65, s0.side * 1.2); car.add(arm);
      }
      if (s0.pri) {
        const sign = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#e8762f'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 40px ' + FONT; c.textAlign = 'center'; c.fillText('優先席', w / 2, 62); });
        const sg = new T3.Mesh(new T3.PlaneGeometry(0.6, 0.22), new T3.MeshBasicMaterial({ map: sign }));
        sg.position.set(cx, 1.7, s0.side * (WALL_Z - 0.05)); sg.rotation.y = s0.side > 0 ? Math.PI : 0; car.add(sg);
      }
    }
    // 乗換案内：次で空く席（水色の光・上の札・足もとの矢印）
    navGlow = new T3.Mesh(new T3.PlaneGeometry(0.5, 0.48), new T3.MeshBasicMaterial({ color: 0x38c8ff, transparent: true, opacity: 0.6, depthWrite: false }));
    navGlow.rotation.x = -Math.PI / 2; navGlow.visible = false; car.add(navGlow);
    navTag = makeSpriteText('📱 次で空く！', { bg: '#1689c9', fg: '#fff', noTail: true }); navTag.scale.set(0.62, 0.155, 1); navTag.visible = false; car.add(navTag);
    guideTag = makeSpriteText('👀 次で降りそう！', { bg: '#e0a800', fg: '#1a1a1a', noTail: true }); guideTag.scale.set(0.7, 0.16, 1); guideTag.visible = false; car.add(guideTag); // 座り方の案内（はじめての 1 回目だけ）
    guideTag2 = makeSpriteText('💺 空いた！ 座ろう', { bg: '#e0a800', fg: '#1a1a1a', noTail: true }); guideTag2.scale.set(0.7, 0.16, 1); guideTag2.visible = false; car.add(guideTag2);
    { const sh = new T3.Shape(); sh.moveTo(0, 0.28); sh.lineTo(0.16, 0); sh.lineTo(0.06, 0); sh.lineTo(0.06, -0.22); sh.lineTo(-0.06, -0.22); sh.lineTo(-0.06, 0); sh.lineTo(-0.16, 0); sh.lineTo(0, 0.28);
      const am = new T3.Mesh(new T3.ShapeGeometry(sh), new T3.MeshBasicMaterial({ color: 0x38c8ff, transparent: true, opacity: 0.85, depthWrite: false, side: T3.DoubleSide })); am.rotation.x = Math.PI / 2;
      navArrow = new T3.Group(); navArrow.add(am); navArrow.visible = false; car.add(navArrow); }
    awMark = new T3.Mesh(new T3.RingGeometry(0.13, 0.2, 28), new T3.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.9, depthWrite: false, side: T3.DoubleSide })); awMark.rotation.x = -Math.PI / 2; awMark.visible = false; car.add(awMark);
    thMark = new T3.Mesh(new T3.RingGeometry(0.1, 0.17, 24), new T3.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.9, depthWrite: false, side: T3.DoubleSide })); thMark.rotation.x = -Math.PI / 2; thMark.visible = false; car.add(thMark);
    for (const s of g0.seats) {
      const m = new T3.Mesh(new T3.PlaneGeometry(0.44, 0.42), glowMat);
      m.rotation.x = -Math.PI / 2; m.position.set(s.x, 0.485, s.z); m.visible = false; car.add(m); seatGlow.push(m);
    }
  })();

  // 手すり・ポール・吊り革
  const strapGroup = new T3.Group(); car.add(strapGroup);
  const straps = [];
  (function buildRails() {
    const metal = new T3.MeshPhongMaterial({ color: '#d7dbe0', shininess: 80 });
    for (const s of [-1, 1]) {
      const rail = new T3.Mesh(new T3.CylinderGeometry(0.018, 0.018, CAR_L - 0.3, 8), metal);
      rail.rotation.z = Math.PI / 2; rail.position.set(CAR_CX, 1.98, s * 0.6); car.add(rail);
      for (const d of SW.DOORS) for (const dx of [-0.7, 0.7]) {
        const pole = new T3.Mesh(new T3.CylinderGeometry(0.02, 0.02, 2.35, 8), metal); pole.position.set(d + dx, 1.18, s * 1.0); car.add(pole);
      }
    }
    const bandGeo = box(0.03, 0.26, 0.01), ringGeo = new T3.TorusGeometry(0.06, 0.012, 6, 14);
    const bandMat = lam('#e2e2e2'), ringMat = lam('#f2f2f2');
    for (const s of [-1, 1]) for (let x = CAR_X0 + 0.4; x < CAR_X1 - 0.3; x += 0.42) {
      if (SW.DOORS.some(d => Math.abs(d - x) < 0.5)) continue;
      const g = new T3.Group(); g.position.set(x, 1.98, s * 0.6);
      const b = new T3.Mesh(bandGeo, bandMat); b.position.y = -0.13; g.add(b);
      const r = new T3.Mesh(ringGeo, ringMat); r.position.y = -0.31; g.add(r);
      strapGroup.add(g); straps.push(g);
    }
  })();

  // ドアと電光掲示板
  const doors = [];
  const ledTex = canvasTex(512, 64, () => { });
  const ledState = { text: '', scroll: 0 };
  (function buildDoors() {
    const doorTex = canvasTex(128, 256, (c, w, h) => {
      c.fillStyle = '#c4c9cf'; c.fillRect(0, 0, w, h);
      c.clearRect(18, 26, w - 36, 110);
      c.strokeStyle = '#8b9096'; c.lineWidth = 6; c.strokeRect(18, 26, w - 36, 110);
      c.fillStyle = '#d23'; c.font = 'bold 16px ' + FONT; c.textAlign = 'center'; c.fillText('指をはさまないで', w / 2, 170);
    });
    const dmat = new T3.MeshLambertMaterial({ map: doorTex, transparent: true, alphaTest: 0.5, side: T3.DoubleSide });
    const ledMat = new T3.MeshBasicMaterial({ map: ledTex });
    for (const d of SW.DOORS) for (const s of [-1, 1]) {
      const pair = [];
      for (const k of [-1, 1]) {
        const m = new T3.Mesh(new T3.PlaneGeometry(0.64, 1.92), dmat);
        m.position.set(d + k * 0.32, 0.96, s * (WALL_Z - 0.01)); car.add(m);
        pair.push({ mesh: m, base: d + k * 0.32, dir: k });
      }
      doors.push({ side: s, x: d, pair, open: 0 });
      const led = new T3.Mesh(new T3.PlaneGeometry(1.0, 0.13), ledMat);
      led.position.set(d, 2.05, s * (WALL_Z - 0.06)); led.rotation.y = s > 0 ? Math.PI : 0; car.add(led);
      const frame = new T3.Mesh(box(1.06, 0.18, 0.04), lam('#222')); frame.position.set(d, 2.05, s * (WALL_Z - 0.03)); car.add(frame);
      // 非常通報ボタン
      const sos = new T3.Mesh(box(0.12, 0.16, 0.03), new T3.MeshBasicMaterial({ color: '#e53935' }));
      sos.position.set(d + 0.75, 1.25, s * (WALL_Z - 0.05)); car.add(sos);
      const sl = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#e53935'; c.font = 'bold 22px ' + FONT; c.textAlign = 'center'; c.fillText('非常通報', w / 2, 40); });
      const slm = new T3.Mesh(new T3.PlaneGeometry(0.2, 0.1), new T3.MeshBasicMaterial({ map: sl }));
      slm.position.set(d + 0.75, 1.42, s * (WALL_Z - 0.05)); slm.rotation.y = s > 0 ? Math.PI : 0; car.add(slm);
    }
  })();
  function drawLED(text, t) {
    const { ctx: c, canvas: cv } = ledTex.userData;
    c.fillStyle = '#0b0b0b'; c.fillRect(0, 0, cv.width, cv.height);
    c.font = 'bold 40px ' + FONT; c.fillStyle = '#ff9b2f'; c.textBaseline = 'middle';
    const w = c.measureText(text).width;
    if (w < cv.width - 20) { c.textAlign = 'center'; c.fillText(text, cv.width / 2, 34); }
    else { c.textAlign = 'left'; const off = (t * 110) % (w + 200); c.fillText(text, cv.width - off, 34); c.fillText(text, cv.width - off + w + 200, 34); }
    // ドット感
    c.fillStyle = 'rgba(0,0,0,.35)';
    for (let x = 0; x < cv.width; x += 4) c.fillRect(x, 0, 1, cv.height);
    for (let y = 0; y < cv.height; y += 4) c.fillRect(0, y, cv.width, 1);
    ledTex.needsUpdate = true;
  }

  // 中吊り広告（ヒント入り）
  (function buildAds() {
    const ads = [
      ['降りる人の見分け方', '掲示板をチラ見する人は', 'もうすぐ降りる！', '#fff3c4', '#b45309'],
      ['鉄の脚プロテイン', '立ちっぱなしの', 'あなたに。', '#dff3ff', '#0b5394'],
      ['寝てる人ほど', '目覚めは突然。', '〜寝過ごし注意〜', '#ffe1e1', '#b91c1c'],
      ['迷惑行為は', '見て見ぬふり', 'しないで！', '#e7ffe7', '#166534'],
      ['週刊ヒマ人', '観光客は路線図ばかり', '見ている…!?', '#f3e8ff', '#6b21a8'],
      ['善い行いを。', '徳は つながる。', 'コンボ最大2.5倍', '#fff', '#c2410c'],
    ];
    ads.forEach((a, i) => {
      const tex = canvasTex(256, 180, (c, w, h) => {
        c.fillStyle = a[3]; c.fillRect(0, 0, w, h);
        c.fillStyle = a[4]; c.fillRect(0, 0, w, 44);
        c.fillStyle = '#fff'; c.font = 'bold 26px ' + FONT; c.textAlign = 'center'; c.fillText(a[0], w / 2, 31);
        c.fillStyle = '#222'; c.font = 'bold 22px ' + FONT; c.fillText(a[1], w / 2, 90); c.fillText(a[2], w / 2, 130);
      });
      const xs = [-4.6, -2.2, 2.2, 4.6, 7.4, -1.2];
      for (const r of [Math.PI / 2, -Math.PI / 2]) {
        const m = new T3.Mesh(new T3.PlaneGeometry(0.5, 0.36), new T3.MeshBasicMaterial({ map: tex }));
        m.position.set(xs[i] + (r > 0 ? 0.004 : -0.004), 2.12, i === 5 ? 0.0 : 0); m.rotation.y = r; car.add(m);
      }
    });
  })();

  // ================================================================ 外の景色
  const outside = new T3.Group(); scene.add(outside);
  const cityTex = canvasTex(1024, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8ec5ec'); gr.addColorStop(1, '#d7ebf7'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    let x = 0; const cols = ['#9aa4b1', '#b7b0a6', '#8d97a6', '#c4c0b8', '#a3aab2', '#d0c6b8'];
    while (x < w) {
      const bw = 30 + Math.random() * 70, bh = 50 + Math.random() * 150;
      c.fillStyle = cols[(Math.random() * cols.length) | 0]; c.fillRect(x, h - bh, bw, bh);
      c.fillStyle = 'rgba(40,60,90,.35)';
      for (let yy = h - bh + 8; yy < h - 10; yy += 14) for (let xx = x + 5; xx < x + bw - 8; xx += 11) c.fillRect(xx, yy, 6, 8);
      x += bw + Math.random() * 10;
    }
    c.fillStyle = '#6f7a63'; c.fillRect(0, h - 22, w, 22);
  });
  cityTex.wrapS = T3.RepeatWrapping; cityTex.repeat.set(3, 1);
  const poleTex = canvasTex(512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#5a5248'; c.fillRect(60, 10, 10, h); c.fillRect(310, 10, 10, h);
    c.fillRect(30, 30, 70, 6); c.fillRect(280, 30, 70, 6);
    c.strokeStyle = '#333'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 40); c.quadraticCurveTo(190, 70, 512, 40); c.stroke();
    c.fillStyle = '#7d8b6a'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(Math.random() * w, h - 10 - Math.random() * 30, 14 + Math.random() * 16, 0, TAU); c.fill(); }
  });
  poleTex.wrapS = T3.RepeatWrapping; poleTex.repeat.set(6, 1);
  const outsideLayers = [];
  for (const s of [-1, 1]) {
    const far = new T3.Mesh(new T3.PlaneGeometry(180, 40), new T3.MeshBasicMaterial({ map: cityTex.clone(), fog: false }));
    far.material.map.needsUpdate = true; far.material.map.wrapS = T3.RepeatWrapping; far.material.map.repeat.set(3, 1);
    far.position.set(0, 4, s * 40); far.rotation.y = s > 0 ? Math.PI : 0; outside.add(far);
    const near = new T3.Mesh(new T3.PlaneGeometry(80, 10), new T3.MeshBasicMaterial({ map: poleTex.clone(), transparent: true, fog: false }));
    near.material.map.needsUpdate = true; near.material.map.wrapS = T3.RepeatWrapping; near.material.map.repeat.set(6, 1);
    near.position.set(0, 1.5, s * 6); near.rotation.y = s > 0 ? Math.PI : 0; outside.add(near);
    const ground = new T3.Mesh(new T3.PlaneGeometry(200, 40), new T3.MeshLambertMaterial({ color: '#7c8471' })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -1.2, s * 21); outside.add(ground);
    outsideLayers.push({ far, near, s, ground, dayMap: far.material.map });
  }
  // 🌇 時間帯（2026-12-01・見た目を良く）：遊んでいる時刻で、窓の外が朝・昼・夕方・夜に変わる（遊ばれているのは夜 21〜23 時が多い）。?tod=night などで試せる
  const nightTex = canvasTex(1024, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d1330'); gr.addColorStop(1, '#2b2f55'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    let x = 0; const cols = ['#1c2033', '#23283d', '#191c2b', '#2a2d40'];
    while (x < w) {
      const bw = 30 + Math.random() * 70, bh = 50 + Math.random() * 150;
      c.fillStyle = cols[(Math.random() * cols.length) | 0]; c.fillRect(x, h - bh, bw, bh);
      for (let yy = h - bh + 8; yy < h - 10; yy += 14) for (let xx = x + 5; xx < x + bw - 8; xx += 11) { c.fillStyle = Math.random() < 0.45 ? (Math.random() < 0.8 ? '#ffd98a' : '#bfe3ff') : '#11131c'; c.fillRect(xx, yy, 6, 8); }
      if (Math.random() < 0.15) { c.fillStyle = '#ff3b3b'; c.fillRect(x + bw / 2 - 2, h - bh - 4, 4, 4); }
      x += bw + Math.random() * 10;
    }
    c.fillStyle = '#1a1f1a'; c.fillRect(0, h - 22, w, 22);
  });
  const TODS = {
    morning: { bg: '#cfe6f5', fog: '#d9ecf7', tint: '#fff4e0', ground: '#7c8471', pole: '#ffffff', hemi: '#fffaf0', grade: '#fffaf2' },
    day: { bg: '#9ec9e8', fog: '#b9d6ea', tint: '#ffffff', ground: '#7c8471', pole: '#ffffff', hemi: '#ffffff' },
    evening: { bg: '#f0a06a', fog: '#f2b48a', tint: '#ffc39a', ground: '#6e5a48', pole: '#8a6a5a', hemi: '#fff0e0', grade: '#fff0dc' },
    night: { bg: '#10142b', fog: '#161b36', tint: '#ffffff', ground: '#1e231e', pole: '#3a3a48', hemi: '#e8ecff', night: true, grade: '#f2f4ff' },
  };
  // 🪟 窓の外の景色（VIEWS）を、ほんとうに窓の外に出す（2026-12-02・本人：景色が描かれていなかった → 絵を貼ると違和感があるので、外の世界そのものを 3D で入れかえる）
  //   空（大きな球の内側）・海（水面）・富士山（円すい）・桜並木（木）・虹（半円の輪）・夕日・花火（光の粒）。太陽や虹は 1 つだけ（見ている側の窓）。夜は月夜（暗くして月）
  const VW = { k: null, side: 1, root: new T3.Group(), parts: {}, t: 0, night: false };
  scene.add(VW.root); VW.root.visible = false;
  const vBasic = (col, o) => new T3.MeshBasicMaterial(Object.assign({ color: col, fog: false }, o || {}));
  const vLam = (col, o) => new T3.MeshLambertMaterial(Object.assign({ color: col, fog: false }, o || {}));
  function skyTex(stops, extra) {
    return canvasTex(64, 512, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); for (const [p, col] of stops) gr.addColorStop(p, col); c.fillStyle = gr; c.fillRect(0, 0, w, h); if (extra) extra(c, w, h); });
  }
  const SKY = {
    day: skyTex([[0, '#2f7fd6'], [0.42, '#7fbff0'], [0.5, '#d9eefb'], [1, '#d9eefb']]),
    sunset: skyTex([[0, '#2b2a6b'], [0.3, '#8a4a8f'], [0.44, '#f2875a'], [0.5, '#ffd08a'], [1, '#ffd08a']]),
    night: skyTex([[0, '#03061a'], [0.42, '#0f1a44'], [0.5, '#27305e'], [1, '#27305e']], (c, w, h) => { c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) c.fillRect(Math.random() * w, Math.random() * h * 0.42, 1, 1); }),
  };
  const sky = new T3.Mesh(new T3.SphereGeometry(190, 32, 16), new T3.MeshBasicMaterial({ map: SKY.day, side: T3.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10; VW.root.add(sky);
  function glowTex(inner, outer) { return canvasTex(256, 256, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, inner); gr.addColorStop(0.25, inner); gr.addColorStop(0.32, outer); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }); }
  function vPart(k) {
    if (VW.parts[k]) return VW.parts[k];
    const g = new T3.Group(); VW.root.add(g); const P = VW.parts[k] = { g, movers: [], mats: [] };
    const keep = (m) => { P.mats.push({ m, base: m.color.clone() }); return m; };
    if (k === 'sea') {
      const water = new T3.Mesh(new T3.PlaneGeometry(420, 200), keep(new T3.MeshPhongMaterial({ color: '#1f6fb5', specular: '#cfe8ff', shininess: 90, fog: false })));
      water.rotation.x = -Math.PI / 2; water.position.set(0, -0.9, 104); g.add(water);
      const glint = canvasTex(512, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 420; i++) { const y = Math.random() * h; c.fillRect(Math.random() * w, y, 4 + Math.random() * 14 * (1 - y / h * 0.5), 1.5); } });
      glint.wrapS = glint.wrapT = T3.RepeatWrapping; glint.repeat.set(8, 4);
      const gl = new T3.Mesh(new T3.PlaneGeometry(420, 200), new T3.MeshBasicMaterial({ map: glint, transparent: true, opacity: 0.55, fog: false, depthWrite: false }));
      gl.rotation.x = -Math.PI / 2; gl.position.set(0, -0.88, 104); g.add(gl); P.glint = glint; P.focus = new T3.Object3D(); P.focus.position.set(0, 1, 55); g.add(P.focus); // 見どころ：水平線のあたり
      const sand = new T3.Mesh(new T3.PlaneGeometry(420, 4), keep(vLam('#e6d3a0'))); sand.rotation.x = -Math.PI / 2; sand.position.set(0, -0.86, 5.5); g.add(sand);
      for (let i = 0; i < 3; i++) { const isl = new T3.Mesh(new T3.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), keep(vLam('#4f7a5a'))); isl.scale.set(14 + i * 6, 4 + i * 2, 8); isl.position.set(-60 + i * 55, -0.9, 150 + i * 10); g.add(isl); P.movers.push({ o: isl, k: 0.02 }); }
    } else if (k === 'fuji') {
      const mt = new T3.Mesh(new T3.ConeGeometry(70, 40, 48, 1, true), keep(vLam('#4b6896'))); mt.position.set(0, 18, 150); g.add(mt);
      const cap = new T3.Mesh(new T3.ConeGeometry(21.2, 12.1, 48, 1, true), keep(vLam('#f4f7fb'))); cap.position.set(0, 32.1, 149.6); g.add(cap);
      P.movers.push({ o: mt, k: 0.015 }, { o: cap, k: 0.015 }); P.focus = cap;
      for (let i = 0; i < 6; i++) { const hl = new T3.Mesh(new T3.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), keep(vLam(i % 2 ? '#5f8a4e' : '#6f9a58'))); hl.scale.set(18 + (i % 3) * 8, 5 + (i % 2) * 3, 10); hl.position.set(-90 + i * 36, -1, 60 + (i % 3) * 12); g.add(hl); P.movers.push({ o: hl, k: 0.12, wrap: 110 }); }
      const field = new T3.Mesh(new T3.PlaneGeometry(420, 120), keep(vLam('#7a9a5a'))); field.rotation.x = -Math.PI / 2; field.position.set(0, -1.05, 66); g.add(field);
    } else if (k === 'sakura') {
      const field = new T3.Mesh(new T3.PlaneGeometry(420, 120), keep(vLam('#8aa36a'))); field.rotation.x = -Math.PI / 2; field.position.set(0, -1.05, 66); g.add(field);
      const trunk = keep(vLam('#6b4a38')), pinks = [keep(vLam('#f7b6cf')), keep(vLam('#fbcfe0')), keep(vLam('#f29fbf'))];
      for (let i = 0; i < 18; i++) {
        const t = new T3.Group(), z = 16 + (i % 2) * 6;
        const tr = new T3.Mesh(new T3.CylinderGeometry(0.18, 0.28, 3, 8), trunk); tr.position.y = 0.5; t.add(tr);
        for (let j = 0; j < 6; j++) { const b = new T3.Mesh(new T3.SphereGeometry(1, 14, 10), pinks[(i + j) % 3]); const a = j / 6 * TAU; b.scale.setScalar(1.3 + (j % 3) * 0.35); b.position.set(Math.cos(a) * 1.3, 2.6 + (j % 2) * 0.8, Math.sin(a) * 1.0); t.add(b); }
        t.position.set(-60 + i * 7, -1, z); t.scale.setScalar(0.85 + (i % 3) * 0.15); g.add(t); P.movers.push({ o: t, k: 0.6, wrap: 126 });
      }
      P.focus = new T3.Object3D(); P.focus.position.set(0, 2.5, 18); g.add(P.focus); // 見どころ：桜並木
      for (let i = 0; i < 4; i++) { const hl = new T3.Mesh(new T3.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), keep(vLam('#6f9a58'))); hl.scale.set(30, 7, 12); hl.position.set(-90 + i * 60, -1, 90); g.add(hl); P.movers.push({ o: hl, k: 0.1, wrap: 120 }); }
    } else if (k === 'rainbow') {
      const field = new T3.Mesh(new T3.PlaneGeometry(420, 120), keep(vLam('#7f9f62'))); field.rotation.x = -Math.PI / 2; field.position.set(0, -1.05, 66); g.add(field);
      const cols = ['#ff4b4b', '#ff9b3d', '#ffe14a', '#5fdc6a', '#4aa8ff', '#5a5ae0', '#a65ee0'];
      cols.forEach((col, i) => { const ring = new T3.Mesh(new T3.TorusGeometry(42 - i * 1.3, 0.7, 6, 96, Math.PI), new T3.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, fog: false, depthWrite: false })); ring.position.set(0, -6, 140); g.add(ring); P.movers.push({ o: ring, k: 0.01 }); }); P.focus = new T3.Object3D(); P.focus.position.set(0, 18, 140); g.add(P.focus); // 見どころ：虹のてっぺん
      for (let i = 0; i < 6; i++) { const hl = new T3.Mesh(new T3.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), keep(vLam(i % 2 ? '#5f8a4e' : '#6f9a58'))); hl.scale.set(20, 6, 10); hl.position.set(-90 + i * 36, -1, 70); g.add(hl); P.movers.push({ o: hl, k: 0.12, wrap: 110 }); }
    } else if (k === 'sunset') {
      const sun = new T3.Sprite(new T3.SpriteMaterial({ map: glowTex('#fff3c4', 'rgba(255,170,90,.55)'), fog: false, depthWrite: false })); sun.scale.set(46, 46, 1); sun.position.set(0, 20, 170); g.add(sun); P.focus = sun; P.movers.push({ o: sun, k: 0.005 });
      const sl = canvasTex(1024, 128, (c, w, h) => { c.clearRect(0, 0, w, h); let x = 0; c.fillStyle = '#2b1f33'; while (x < w) { const bw = 14 + Math.random() * 40, bh = 20 + Math.random() * 90; c.fillRect(x, h - bh, bw, bh); x += bw + Math.random() * 6; } });
      sl.wrapS = T3.RepeatWrapping; sl.repeat.set(2, 1);
      const sky2 = new T3.Mesh(new T3.PlaneGeometry(300, 12), new T3.MeshBasicMaterial({ map: sl, transparent: true, fog: false, depthWrite: false })); sky2.position.set(0, 2.5, 70); sky2.rotation.y = Math.PI; g.add(sky2); P.skyline = sl;
      const field = new T3.Mesh(new T3.PlaneGeometry(420, 120), keep(vLam('#4a3a3a'))); field.rotation.x = -Math.PI / 2; field.position.set(0, -1.05, 66); g.add(field);
    } else if (k === 'hanabi') {
      const sl = canvasTex(1024, 128, (c, w, h) => { c.clearRect(0, 0, w, h); let x = 0; while (x < w) { const bw = 14 + Math.random() * 40, bh = 20 + Math.random() * 90; c.fillStyle = '#10131f'; c.fillRect(x, h - bh, bw, bh); for (let yy = h - bh + 4; yy < h - 4; yy += 7) for (let xx = x + 3; xx < x + bw - 4; xx += 6) if (Math.random() < 0.35) { c.fillStyle = '#ffd98a'; c.fillRect(xx, yy, 2, 3); } x += bw + Math.random() * 6; } });
      sl.wrapS = T3.RepeatWrapping; sl.repeat.set(2, 1);
      const sky2 = new T3.Mesh(new T3.PlaneGeometry(300, 22), new T3.MeshBasicMaterial({ map: sl, transparent: true, fog: false, depthWrite: false })); sky2.position.set(0, 8, 70); sky2.rotation.y = Math.PI; g.add(sky2); P.skyline = sl;
      P.bursts = []; P.nextT = 0; P.dot = new T3.SphereGeometry(0.7, 6, 4); P.focus = new T3.Object3D(); P.focus.position.set(0, 15, 60); g.add(P.focus); // 見どころ：花火の上がるあたり
    } else vRare(k, g, P, keep);
    return P;
  }
  // ✨ レアな景色（2026-12-02・本人）：形と動き（P.anim(dt) を毎フレーム呼ぶ）
  const puffGeo = new T3.SphereGeometry(1, 10, 8);
  function vField(g, P, keep, col) { const f = new T3.Mesh(new T3.PlaneGeometry(420, 120), keep(vLam(col || '#7f9f62'))); f.rotation.x = -Math.PI / 2; f.position.set(0, -1.05, 66); g.add(f); }
  function vHills(g, P, keep, z) { for (let i = 0; i < 6; i++) { const hl = new T3.Mesh(new T3.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), keep(vLam(i % 2 ? '#5f8a4e' : '#6f9a58'))); hl.scale.set(20, 6, 10); hl.position.set(-90 + i * 36, -1, z || 70); g.add(hl); P.movers.push({ o: hl, k: 0.12, wrap: 110 }); } }
  function vSea(g, P, keep) {
    const water = new T3.Mesh(new T3.PlaneGeometry(420, 200), keep(new T3.MeshPhongMaterial({ color: '#1f6fb5', specular: '#cfe8ff', shininess: 90, fog: false }))); water.rotation.x = -Math.PI / 2; water.position.set(0, -0.9, 104); g.add(water);
    const sand = new T3.Mesh(new T3.PlaneGeometry(420, 4), keep(vLam('#e6d3a0'))); sand.rotation.x = -Math.PI / 2; sand.position.set(0, -0.86, 5.5); g.add(sand);
  }
  function vSkyline(g, P, night) {
    const sl = canvasTex(1024, 128, (c, w, h) => { c.clearRect(0, 0, w, h); let x = 0; while (x < w) { const bw = 14 + Math.random() * 40, bh = 20 + Math.random() * 90; c.fillStyle = night ? '#10131f' : '#8d97a6'; c.fillRect(x, h - bh, bw, bh); if (night) for (let yy = h - bh + 4; yy < h - 4; yy += 7) for (let xx = x + 3; xx < x + bw - 4; xx += 6) if (Math.random() < 0.35) { c.fillStyle = '#ffd98a'; c.fillRect(xx, yy, 2, 3); } x += bw + Math.random() * 6; } });
    sl.wrapS = T3.RepeatWrapping; sl.repeat.set(2, 1);
    const m = new T3.Mesh(new T3.PlaneGeometry(300, 14), new T3.MeshBasicMaterial({ map: sl, transparent: true, fog: false, depthWrite: false })); m.position.set(0, 3, 70); m.rotation.y = Math.PI; g.add(m); P.skyline = sl;
  }
  function vPuffs(P, at, n, col, size, up) { // 煙・水しぶき
    for (let i = 0; i < n; i++) { const m = new T3.Mesh(puffGeo, new T3.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, fog: false, depthWrite: false })); m.position.copy(at); m.position.x += (Math.random() - 0.5) * size; m.position.z += (Math.random() - 0.5) * size * 0.5; m.scale.setScalar(size * (0.4 + Math.random() * 0.4)); P.g.add(m); (P.puffs = P.puffs || []).push({ m, t: 0, life: 1.6 + Math.random(), v: new T3.Vector3((Math.random() - 0.5) * 3, up + Math.random() * 2, (Math.random() - 0.5) * 2), s0: m.scale.x }); }
  }
  function puffTick(P, dt) { if (!P.puffs) return; for (let i = P.puffs.length - 1; i >= 0; i--) { const q = P.puffs[i]; q.t += dt; q.m.position.addScaledVector(q.v, dt); q.v.y -= dt * (q.fall || 0); q.m.scale.setScalar(q.s0 * (1 + q.t * 0.8)); q.m.material.opacity = Math.max(0, 0.85 * (1 - q.t / q.life)); if (q.t > q.life) { P.g.remove(q.m); q.m.material.dispose(); P.puffs.splice(i, 1); } } }
  function vRare(k, g, P, keep) {
    if (k === 'rocket') { // 🚀 海ぞいの発射台から打ち上がる
      vSea(g, P, keep);
      const tower = new T3.Mesh(new T3.BoxGeometry(2.2, 22, 2.2), keep(vLam('#c9473b'))); tower.position.set(5, 10, 62); g.add(tower);
      const rk = new T3.Group(); const body = new T3.Mesh(new T3.CylinderGeometry(1.3, 1.3, 14, 16), keep(vLam('#f2f2f2'))); rk.add(body);
      const nose = new T3.Mesh(new T3.ConeGeometry(1.3, 4, 16), keep(vLam('#f2f2f2'))); nose.position.y = 9; rk.add(nose);
      for (let i = 0; i < 4; i++) { const fin = new T3.Mesh(new T3.BoxGeometry(0.3, 3, 2), keep(vLam('#2f5fae'))); fin.position.set(Math.cos(i * Math.PI / 2) * 1.4, -6, Math.sin(i * Math.PI / 2) * 1.4); fin.rotation.y = -i * Math.PI / 2; rk.add(fin); }
      const fl = new T3.Sprite(new T3.SpriteMaterial({ map: glowTex('#fff6c8', 'rgba(255,140,40,.7)'), fog: false, depthWrite: false, blending: T3.AdditiveBlending })); fl.scale.set(8, 14, 1); fl.position.y = -10; rk.add(fl);
      rk.position.set(0, 6, 62); g.add(rk); P.focus = rk;
      P.anim = (dt) => { P.t = (P.t || 0) + dt; const t = P.t % 7, up = t < 1.0 ? 0 : (t - 1.0) * (t - 1.0) * 1.6; rk.position.y = 6 + up; fl.visible = t > 0.3; fl.scale.set(7 + Math.random() * 2, 12 + Math.random() * 5, 1);
        if (t > 0.3 && Math.random() < (t < 2 ? 0.9 : 0.5)) vPuffs(P, new T3.Vector3(rk.position.x, rk.position.y - 11, rk.position.z), 1, '#f0f0f0', t < 2 ? 5 : 3, t < 2 ? 0.5 : -1); puffTick(P, dt); };
    } else if (k === 'whale') { // 🐋 沖でクジラが跳ねる
      vSea(g, P, keep);
      const wh = new T3.Group(), mat = keep(vLam('#3d5a78'));
      const b = new T3.Mesh(new T3.SphereGeometry(1, 20, 12), mat); b.scale.set(6, 2.2, 2.4); wh.add(b);
      const belly = new T3.Mesh(new T3.SphereGeometry(1, 20, 12), keep(vLam('#d9dfe6'))); belly.scale.set(5.2, 1.4, 1.8); belly.position.y = -0.9; wh.add(belly);
      const tail = new T3.Mesh(new T3.BoxGeometry(0.4, 0.4, 5), mat); tail.position.set(-6.4, 0.3, 0); wh.add(tail);
      g.add(wh); wh.visible = false; P.focus = wh;
      P.anim = (dt) => { P.t = (P.t || 0) + dt; const t = P.t % 3.2;
        if (t < 2.2) { const u = t / 2.2; wh.visible = true; wh.position.set(-10 + u * 18, -3 + Math.sin(u * Math.PI) * 9, 34); wh.rotation.z = Math.cos(u * Math.PI) * 0.9; if (t < 0.05 || (t > 2.1 && !P.spl)) { vPuffs(P, new T3.Vector3(wh.position.x, -0.5, 34), 16, '#ffffff', 3, 5); P.spl = t > 2.1; } }
        else { wh.visible = false; P.spl = false; }
        for (const q of P.puffs || []) q.fall = 6; puffTick(P, dt); };
    } else if (k === 'shinkansen') { // 🚄 となりの線路を新幹線がすれちがう
      vField(g, P, keep); vHills(g, P, keep, 80);
      const rail = new T3.Mesh(new T3.PlaneGeometry(420, 3), keep(vLam('#8b8580'))); rail.rotation.x = -Math.PI / 2; rail.position.set(0, -0.95, 9); g.add(rail);
      const tr = new T3.Group(), wm = keep(vLam('#f4f6f8')), bm = keep(vLam('#1f4fae'));
      const car = new T3.Mesh(new T3.BoxGeometry(70, 3.4, 3.2), wm); car.position.y = 1.2; tr.add(car);
      const st = new T3.Mesh(new T3.BoxGeometry(70.2, 0.35, 3.3), bm); st.position.y = 0.4; tr.add(st);
      const win = new T3.Mesh(new T3.BoxGeometry(66, 0.7, 3.3), keep(vLam('#2a3a52'))); win.position.y = 1.9; tr.add(win);
      const nose = new T3.Mesh(new T3.SphereGeometry(1, 16, 10), wm); nose.scale.set(9, 1.7, 1.6); nose.position.set(35, 1.0, 0); tr.add(nose);
      tr.position.set(110, -0.6, 8); g.add(tr); P.focus = tr;
      P.anim = (dt) => { P.t = (P.t || 0) + dt; const t = P.t % 3; tr.position.x = 110 - t * 90; }; // 向こうから来て、うしろへ
    } else if (k === 'castle') { // 🏯 丘の上のお城
      vField(g, P, keep); vHills(g, P, keep, 95);
      const c = new T3.Group(), wall = keep(vLam('#f4f1ea')), roof = keep(vLam('#3f5a55')), stone = keep(vLam('#8a8780'));
      const hill = new T3.Mesh(new T3.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2), keep(vLam('#6f9a58'))); hill.scale.set(26, 7, 16); c.add(hill);
      const base = new T3.Mesh(new T3.BoxGeometry(14, 4, 10), stone); base.position.y = 8; c.add(base);
      [[11, 3.4, 8], [8.5, 3, 6.2], [6, 2.8, 4.4]].forEach(([w, h, d], i) => {
        const y = 10 + i * 4.6; const b = new T3.Mesh(new T3.BoxGeometry(w, h, d), wall); b.position.y = y + h / 2; c.add(b);
        const rf = new T3.Mesh(new T3.ConeGeometry(w * 0.85, 2.2, 4), roof); rf.rotation.y = Math.PI / 4; rf.scale.z = d / w; rf.position.y = y + h + 1; c.add(rf);
      });
      const gold = new T3.Mesh(new T3.SphereGeometry(0.5, 8, 6), new T3.MeshBasicMaterial({ color: '#f2c230', fog: false })); gold.position.y = 26; c.add(gold);
      c.position.set(4, -1, 58); g.add(c); P.movers.push({ o: c, k: 0.05 }); P.focus = gold;
    } else if (k === 'moon') { // 🌕 大きな満月がのぼる
      vSkyline(g, P, true);
      const mt = canvasTex(256, 256, (cx, w, h) => { const gr = cx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff8dc'); gr.addColorStop(0.36, '#ffe9a8'); gr.addColorStop(0.4, 'rgba(255,230,150,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, w, h); cx.fillStyle = 'rgba(200,180,120,.35)'; for (const [x, y, r] of [[110, 100, 14], [150, 140, 10], [120, 150, 8], [100, 130, 6]]) { cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill(); } });
      const moon = new T3.Sprite(new T3.SpriteMaterial({ map: mt, fog: false, depthWrite: false })); moon.scale.set(70, 70, 1); moon.position.set(-8, 6, 170); g.add(moon); P.focus = moon;
      P.anim = (dt) => { P.t = (P.t || 0) + dt; moon.position.y = 6 + Math.min(16, P.t * 1.6); };
    } else if (k === 'ufo') { // 🛸 夜の街の上に UFO
      vSkyline(g, P, true);
      const u = new T3.Group(); const disk = new T3.Mesh(new T3.SphereGeometry(1, 24, 12), new T3.MeshPhongMaterial({ color: '#b9c2cc', shininess: 90, fog: false })); disk.scale.set(6, 1.2, 6); u.add(disk);
      const dome = new T3.Mesh(new T3.SphereGeometry(2.2, 20, 10, 0, TAU, 0, Math.PI / 2), new T3.MeshBasicMaterial({ color: '#8fe8ff', transparent: true, opacity: 0.7, fog: false })); dome.position.y = 0.8; u.add(dome);
      const lights = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, l = new T3.Mesh(new T3.SphereGeometry(0.35, 8, 6), new T3.MeshBasicMaterial({ color: ['#ff4b4b', '#ffe14a', '#5fdc6a'][i % 3], fog: false })); l.position.set(Math.cos(a) * 5.6, -0.2, Math.sin(a) * 5.6); u.add(l); lights.push(l); }
      const beam = new T3.Mesh(new T3.ConeGeometry(5, 16, 24, 1, true), new T3.MeshBasicMaterial({ color: '#c8ffb0', transparent: true, opacity: 0.22, fog: false, depthWrite: false, side: T3.DoubleSide })); beam.position.y = -8; u.add(beam);
      u.position.set(0, 9, 45); g.add(u); P.focus = u;
      P.anim = (dt) => { P.t = (P.t || 0) + dt; const t = P.t; u.position.y = 9 + Math.sin(t * 2) * 0.8; u.position.x = Math.sin(t * 0.7) * 6 + (t % 5 > 4.6 ? (t % 5 - 4.6) * 30 : 0); u.rotation.y += dt * 1.5; lights.forEach((l, i) => { l.visible = Math.floor(t * 6 + i) % 3 !== 0; }); beam.material.opacity = 0.15 + Math.abs(Math.sin(t * 3)) * 0.15; };
    }
  }
  function fireBurst(P) {
    const cols = ['#ff5a7a', '#ffd447', '#7fd1ff', '#8aff8a', '#ff9a3d', '#e07aff'], col = cols[(Math.random() * cols.length) | 0], c = new T3.Vector3((Math.random() - 0.5) * 36, 11 + Math.random() * 6, 52 + Math.random() * 10);
    const m = new T3.MeshBasicMaterial({ color: col, transparent: true, fog: false, depthWrite: false, blending: T3.AdditiveBlending });
    const dots = []; for (let i = 0; i < 40; i++) { const u = Math.random() * 2 - 1, a = Math.random() * TAU, r = Math.sqrt(1 - u * u); const d = new T3.Mesh(P.dot, m); d.position.copy(c); P.g.add(d); dots.push({ d, v: new T3.Vector3(Math.cos(a) * r, u, Math.sin(a) * r * 0.4).multiplyScalar(12 + Math.random() * 2) }); }
    P.bursts.push({ dots, m, t: 0 }); sfxSoft();
  }
  function sfxSoft() { try { if (AU.ctx && AU.on) tone(90, 0.25, 'sine', 0.05); } catch (e) { } }
  // 切りかえはパッとではなく、景色が前から流れてきて、ビル群はうしろへ流れていく（2026-12-02・本人）。VW.tr：0（ビル群）〜1（景色）
  const VW_D = 40, VW_SEC = 3; const _vp = new T3.Vector3(), _vp2 = new T3.Vector3(), _ray = new T3.Raycaster(); // 3 秒かけて、ビル群がうすれながらうしろへ流れ、景色が濃くなりながら前から流れてくる
  function viewSetup(g, k) {
    const pl = g.player, s = pl.seat >= 0 ? g.seats[pl.seat] : null;
    VW.side = g.view && g.view.side ? g.view.side : s ? -s.side : (Math.cos(pl.yaw) < 0 ? 1 : -1); // 景色の出る側の窓（logic.js が決める）
    VW.night = todKey === 'night' && k !== 'sunset';
    sky.material.map = k === 'sunset' ? SKY.sunset : VW.night || k === 'hanabi' || k === 'moon' || k === 'ufo' ? SKY.night : SKY.day; sky.material.needsUpdate = true;
    for (const kk in VW.parts) VW.parts[kk].g.visible = false;
    const P = vPart(k); P.g.visible = true; P.g.rotation.y = VW.side > 0 ? 0 : Math.PI; // 向こう側の窓なら 180° 回す
    for (const it of P.mats) it.m.color.copy(it.base).multiplyScalar(VW.night ? 0.32 : 1);
    for (const mv of P.movers) if (mv.x0 == null) mv.x0 = mv.o.position.x; else mv.o.position.x = mv.x0;
    if (!P.fadeMats) { P.fadeMats = []; P.g.traverse((o) => { if (o.material && !P.fadeMats.includes(o.material)) { P.fadeMats.push(o.material); o.material.transparent = true; o.material.userData.op0 = o.material.opacity; } }); }
    P.t = 0; for (const q of P.puffs || []) { P.g.remove(q.m); q.m.material.dispose(); } P.puffs = [];
    VW.k = k; VW.tr = 0; VW.dir = 1; VW.root.visible = true;
    sky.material.transparent = true; for (const L of outsideLayers) L.far.material.transparent = true;
  }
  function viewTick(g, dt) {
    if (viewShowT > 0) viewShowT -= dt;
    const want = (g && g.view && g.view.k) || (viewShowT > 0 ? viewShowK : null);
    if (!VW.k && want) viewSetup(g, want);
    if (!VW.k) return;
    VW.dir = want === VW.k ? 1 : -1; // 景色が終わったら（または別の景色なら）いったんビル群にもどす
    VW.tr = Math.max(0, Math.min(1, VW.tr + VW.dir * dt / VW_SEC));
    const e = VW.tr * VW.tr * (3 - 2 * VW.tr); // なめらかに
    if (VW.tr <= 0 && VW.dir < 0) { // ビル群にもどりきった
      VW.k = null; VW.root.visible = false;
      for (const L of outsideLayers) { L.far.position.x = 0; L.far.material.opacity = 1; L.far.visible = true; }
      return;
    }
    const P0 = VW.parts[VW.k];
    P0.g.position.x = VW.dir > 0 ? (1 - e) * VW_D : -(1 - e) * VW_D; // 景色は前（+x）から来て、うしろ（-x）へ去る
    const fx = VW.dir > 0 ? -e * VW_D : e * VW_D;
    for (const L of outsideLayers) { const on = L.s === VW.side; L.far.position.x = on ? fx : 0; L.far.material.opacity = on ? 1 - e : 1; L.far.visible = !on || e < 0.999; } // 景色が出る側の窓だけ
    sky.material.opacity = e;
    // 👀 見た判定（2026-12-10・本人：ボタンなし・きびしく）：切りかわりきっていて、見どころ（P.focus）が画面の中（ふちから 15% より内側）に 1.5 秒映っていたら見た
    if (g.view && !g.view.seen && VW.dir > 0 && VW.tr > 0.95 && P0.focus && !RP.active && state === 'play') {
      P0.focus.getWorldPosition(_vp); _vp.project(camera);
      let on = _vp.z < 1 && Math.abs(_vp.x) < 0.85 && Math.abs(_vp.y) < 0.85;
      if (on) { // 車両の壁や柱にかくれていないか（カメラから見どころへ線を引く。透けているもの＝窓ガラスはぶつからない）。重いので 0.2 秒ごと
        VW.rayT = (VW.rayT || 0) - dt;
        if (VW.rayT <= 0) { VW.rayT = 0.2; P0.focus.getWorldPosition(_vp2); const o = camera.position, dir = _vp2.clone().sub(o), dist = dir.length(); _ray.set(o, dir.normalize()); _ray.far = dist; _ray.camera = camera;
          VW.clear = !_ray.intersectObject(car, true).some((h) => h.object.visible && h.object.material && !(h.object.material.transparent && h.object.material.opacity < 0.95)); }
        on = !!VW.clear;
      }
      VW.look = on ? (VW.look || 0) + dt : Math.max(0, (VW.look || 0) - dt * 0.5);
      if (VW.look >= 1.5) { VW.look = 0; inp.gaze = true; }
    } else VW.look = 0;
    for (const m of P0.fadeMats) m.opacity = (m.userData.op0 == null ? 1 : m.userData.op0) * e;
    const k = VW.k;
    const P = VW.parts[k], v = trainSpeed(g);
    for (const mv of P.movers) { // 景色は電車のうしろへ流れる（向こう側は 180° 回しているので向きを逆に）
      mv.o.position.x -= v * dt * mv.k * VW.side;
      if (mv.wrap) { const lim = mv.wrap / 2 + 10; if (mv.o.position.x < -lim) mv.o.position.x += mv.wrap + 20; else if (mv.o.position.x > lim) mv.o.position.x -= mv.wrap + 20; }
    }
    if (P.anim) P.anim(dt);
    if (P.glint) P.glint.offset.x += v * dt * 0.004;
    if (P.skyline) P.skyline.offset.x += v * dt * 0.0012;
    if (P.bursts) {
      P.nextT -= dt; if (P.nextT <= 0) { P.nextT = 0.6 + Math.random() * 0.6; fireBurst(P); }
      for (let i = P.bursts.length - 1; i >= 0; i--) { const B = P.bursts[i]; B.t += dt; for (const D of B.dots) { D.d.position.addScaledVector(D.v, dt * Math.max(0, 1 - B.t * 0.9)); D.d.position.y -= dt * B.t * 1.5; } B.m.opacity = Math.max(0, 1 - B.t / 1.8); if (B.t > 1.8) { for (const D of B.dots) P.g.remove(D.d); B.m.dispose(); P.bursts.splice(i, 1); } }
    }
  }
  let viewShowK = null, viewShowT = 0, viewCut = 0; // 見たあとも少しのあいだ出しておく。viewCut：見た瞬間、窓ぎわから外を映す残り秒
  const _vf = new T3.Vector3();
  function viewCam(g) { // 景色の側の窓ぎわ（頭の上あたり）から外を見る。見どころ（P.focus）があればそこに寄る
    const pl = g.player, sd = VW.side, P = VW.k && VW.parts[VW.k];
    let cx = pl.x; if (P && P.focus) { P.focus.getWorldPosition(_vf); cx = Math.max(CAR_X0 + 1, Math.min(CAR_X1 - 1, _vf.x)); } // 見どころの正面の窓へ（柱でかくれないように）
    camera.position.set(cx, 1.62, sd * 1.62); camera.rotation.set(0.04, sd > 0 ? Math.PI : 0, 0); // 窓ガラスのすぐ外（柱にかからない）
    if (P && P.focus) { camera.lookAt(_vf.x, Math.max(1.4, _vf.y), _vf.z); camera.fov = 50; camera.updateProjectionMatrix(); }
    document.body.classList.add('tpv'); // 照準・様子のカードを出さない
    for (const L of outsideLayers) if (L.s === sd) L.near.visible = false; // 手前の電柱でかくれないように
  }
  let todKey = '';
  let todForce = null; // イベントステージで時間帯を決めるとき
  function todNow() {
    const m = location.search.match(/[?&]tod=(morning|day|evening|night)/); if (m) return m[1];
    if (todForce) return todForce;
    if (!LOOK2) return 'day';
    const hr = new Date().getHours(); return hr >= 5 && hr < 9 ? 'morning' : hr >= 9 && hr < 16 ? 'day' : hr >= 16 && hr < 18 ? 'evening' : 'night';
  }
  function applyTod() {
    const k = todNow(); if (k === todKey) return; todKey = k; const T = TODS[k];
    scene.background = new T3.Color(T.bg); scene.fog.color.set(T.fog);
    for (const L of outsideLayers) {
      const want = T.night ? (L.nightMap || (L.nightMap = (() => { const t = nightTex.clone(); t.needsUpdate = true; t.wrapS = T3.RepeatWrapping; t.repeat.set(3, 1); return t; })())) : L.dayMap;
      if (L.far.material.map !== want) { want.offset.x = L.far.material.map.offset.x; L.far.material.map = want; L.far.material.needsUpdate = true; }
      L.far.material.color.set(T.tint); if (FX && T.night) L.far.material.color.multiplyScalar(1.8); // 夜はビルの窓あかりをにじませる
      L.near.material.color.set(T.pole); L.ground.material.color.set(T.ground);
    }
    hemi.color.set(T.hemi);
    if (FX) FX.tint.set(T.grade || '#ffffff');
  }
  applyTod();
  // ホーム
  const platform = new T3.Group(); scene.add(platform);
  const stationSignTex = canvasTex(512, 160, () => { });
  function drawStationSign(name, kana, prev, next) {
    const { ctx: c, canvas: cv } = stationSignTex.userData;
    c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = '#1f7a3a'; c.fillRect(0, 108, cv.width, 18);
    c.fillStyle = '#111'; c.textAlign = 'center'; c.font = 'bold 60px ' + FONT; c.fillText(name, cv.width / 2, 70);
    c.font = 'bold 20px ' + FONT; c.fillStyle = '#444'; c.fillText(kana, cv.width / 2, 98);
    c.font = 'bold 18px ' + FONT; c.textAlign = 'left'; c.fillStyle = '#fff'; c.fillText('◀ ' + (prev || ''), 8, 123);
    c.textAlign = 'right'; c.fillText((next || '') + ' ▶', cv.width - 8, 123);
    c.fillStyle = '#333'; c.font = '14px ' + FONT; c.textAlign = 'center'; c.fillText('たちっぱ線', cv.width / 2, 150);
    stationSignTex.needsUpdate = true;
  }
  (function buildPlatform() {
    const top = new T3.Mesh(box(90, 0.6, 4.4), lam('#a8a397')); top.position.set(0, -0.3, 3.75); platform.add(top);
    const edge = new T3.Mesh(box(90, 0.01, 0.35), lam('#e8c534')); edge.position.set(0, 0.005, 2.05); platform.add(edge);
    const wall = new T3.Mesh(box(90, 3.4, 0.2), lam('#d5cfc2')); wall.position.set(0, 1.4, 6); platform.add(wall);
    const roof = new T3.Mesh(box(90, 0.15, 4.6), lam('#8b8f96')); roof.position.set(0, 3.1, 3.75); platform.add(roof);
    for (let x = -42; x <= 42; x += 7) {
      const p = new T3.Mesh(new T3.CylinderGeometry(0.12, 0.12, 3.1, 8), lam('#9aa0a8')); p.position.set(x, 1.55, 4.6); platform.add(p);
    }
    for (let x = -35; x <= 35; x += 14) {
      const sg = new T3.Mesh(new T3.PlaneGeometry(2.4, 0.75), new T3.MeshBasicMaterial({ map: stationSignTex }));
      sg.position.set(x, 2.3, 4.45); sg.rotation.y = Math.PI; platform.add(sg);
      const bench = new T3.Mesh(box(1.6, 0.45, 0.45), lam('#4f7fb5')); bench.position.set(x + 3.5, 0.22, 5.4); platform.add(bench);
    }
    const adTex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#ffde59'; c.fillRect(0, 0, w, h); c.fillStyle = '#222'; c.font = 'bold 28px ' + FONT; c.textAlign = 'center'; c.fillText('座れたら勝ち。', w / 2, 56); c.font = '18px ' + FONT; c.fillText('たちっぱ線', w / 2, 96); });
    for (let x = -28; x <= 28; x += 14) { const a = new T3.Mesh(new T3.PlaneGeometry(2, 1), new T3.MeshBasicMaterial({ map: adTex })); a.position.set(x, 1.5, 5.88); a.rotation.y = Math.PI; platform.add(a); }
  })();
  platform.visible = false;

  // ================================================================ 人間
  const OUTLINE_M = new T3.MeshBasicMaterial({ color: '#1b1a22', side: T3.BackSide });
  function addOutline(m, k) { const o = new T3.Mesh(m.geometry, OUTLINE_M); o.scale.setScalar(k); o.renderOrder = -1; m.add(o); return o; }
  const SHADOW_G = new T3.CircleGeometry(1, 20), SHADOW_M = new T3.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false });
  const UCAP = new T3.CapsuleGeometry(0.5, 1, 4, 10);
  const USPH = new T3.SphereGeometry(1, 18, 14);
  const PSPH = new T3.SphereGeometry(1, 40, 30); // ペンギン用のなめらかな球（境目がギザギザにならないように）
  const FACE_GEO = new T3.SphereGeometry(1.015, 14, 12, Math.PI / 2 - 0.95, 1.9, 0.95, 1.4);
  const HAIR_CAP = new T3.SphereGeometry(1.07, 16, 10, 0, TAU, 0, Math.PI * 0.5);
  const HAIR_BOB = new T3.SphereGeometry(1.1, 16, 10, 0, TAU, 0, Math.PI * 0.62);
  const HAIR_BUZZ = new T3.SphereGeometry(1.03, 14, 8, 0, TAU, 0, Math.PI * 0.42);
  const shoeMat = lam('#1d1b1a');
  function limb(mat, r, len, parent, y) {
    const m = new T3.Mesh(UCAP, mat);
    m.scale.set(r * 2, len / 2, r * 2); m.position.y = y != null ? y : -len / 2;
    parent.add(m); return m;
  }
  function pivot(parent, x, y, z) { const g = new T3.Group(); g.position.set(x, y, z); parent.add(g); return g; }

  function buildHuman(p) {
    const L = p.look, h = p.h, fem = p.female;
    const skin = lam(L.skin), top = lam(L.top), bottom = lam(L.bottom), hair = new T3.MeshPhongMaterial({ color: L.hair, shininess: 25 });
    const root = new T3.Group();
    const H = {
      root, p, h, legLen: h * 0.47, parts: {}, faceKey: '', bubbleKey: '', labelKey: '',
      ang: { pelvisY: h * 0.47, lean: 0, hy: 0, hp: 0, hr: 0, shLx: 0, shLz: 0.08, elL: 0, shRx: 0, shRz: -0.08, elR: 0, hipL: 0, kneeL: 0, hipR: 0, kneeR: 0, rootTilt: 0, yOff: 0, splay: 0 },
      strap: (p.id % 3) !== 0, ry: p.ry,
    };
    const pel = pivot(root, 0, H.legLen, 0); H.pelvis = pel;
    const shoulderW = h * (fem ? 0.105 : 0.118);
    // 腰
    const hips = new T3.Mesh(USPH, bottom); hips.scale.set(h * 0.088, h * 0.06, h * 0.06); hips.position.y = 0.01; pel.add(hips);
    // 胴
    const torsoG = pivot(pel, 0, 0.02, 0); H.torso = torsoG;
    const chest = new T3.Mesh(UCAP, top); chest.scale.set(shoulderW * 1.75, h * 0.17, h * 0.115); chest.position.y = h * 0.16; torsoG.add(chest);
    if (L.tie) { const tie = new T3.Mesh(box(0.05, h * 0.16, 0.01), lam(L.tie)); tie.position.set(0, h * 0.2, h * 0.06); torsoG.add(tie); const sh = new T3.Mesh(box(0.1, h * 0.12, 0.01), lam('#f2f2f2')); sh.position.set(0, h * 0.235, h * 0.057); torsoG.add(sh); }
    if (p.type === 'pregnant') { const b = new T3.Mesh(USPH, top); b.scale.set(0.15, 0.16, 0.15); b.position.set(0, h * 0.06, h * 0.07); torsoG.add(b); const badge = new T3.Mesh(new T3.CircleGeometry(0.03, 12), lam('#ff7eb6')); badge.position.set(0.08, h * 0.25, h * 0.064); torsoG.add(badge); }
    if (fem && p.type !== 'pregnant' && (p.id % 2 === 0)) { // スカート
      const sk = new T3.Mesh(new T3.CylinderGeometry(h * 0.07, h * 0.12, h * 0.2, 12, 1, true), new T3.MeshLambertMaterial({ color: L.bottom, side: T3.DoubleSide }));
      sk.position.y = -h * 0.08; pel.add(sk); H.skirt = true;
    }
    // 頭
    const headP = pivot(torsoG, 0, h * 0.3, 0); H.head = headP;
    const neck = new T3.Mesh(UCAP, skin); neck.scale.set(h * 0.04, h * 0.03, h * 0.04); neck.position.y = h * 0.015; headP.add(neck);
    const rH = h * 0.07;
    const head = new T3.Mesh(USPH, skin); head.scale.set(rH * 0.92, rH * 1.12, rH * 1.0); head.position.set(0, h * 0.075, 0.005); headP.add(head);
    H.headMesh = head;
    // 顔テクスチャ
    const fc = document.createElement('canvas'); fc.width = fc.height = 128;
    const ft = new T3.CanvasTexture(fc); ft.encoding = T3.sRGBEncoding; ft.anisotropy = 2;
    const fm = new T3.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false });
    const face = new T3.Mesh(FACE_GEO, fm); head.add(face);
    H.face = { canvas: fc, ctx: fc.getContext('2d'), tex: ft };
    // 鼻
    const nose = new T3.Mesh(USPH, skin); nose.scale.set(0.11, 0.16, 0.14); nose.position.set(0, -0.08, 0.98); head.add(nose);
    // 耳
    for (const sx of [-1, 1]) { const e = new T3.Mesh(USPH, skin); e.scale.set(0.12, 0.22, 0.12); e.position.set(sx * 0.95, 0, -0.02); head.add(e); }
    // 髪
    const st = L.hairStyle;
    if (st !== 'bald' && st !== 'hat') {
      const geo = st === 'buzz' ? HAIR_BUZZ : (st === 'bob' || st === 'long') ? HAIR_BOB : HAIR_CAP;
      const hm = new T3.Mesh(geo, hair); hm.rotation.x = -0.28; hm.position.y = 0.04; head.add(hm);
      if (st === 'long') { const back = new T3.Mesh(UCAP, hair); back.scale.set(1.7, 1.1, 0.6); back.position.set(0, -0.75, -0.55); head.add(back); }
      if (st === 'pony') { const pt = new T3.Mesh(UCAP, hair); pt.scale.set(0.45, 0.55, 0.45); pt.position.set(0, -0.35, -1.05); pt.rotation.x = 0.4; head.add(pt); }
      if (st === 'bun') { const bn = new T3.Mesh(USPH, hair); bn.scale.set(0.42, 0.42, 0.42); bn.position.set(0, 0.85, -0.6); head.add(bn); }
      if (st === 'side') { const fr = new T3.Mesh(USPH, hair); fr.scale.set(0.9, 0.3, 0.4); fr.position.set(-0.25, 0.75, 0.6); fr.rotation.z = 0.4; head.add(fr); }
    } else if (st === 'bald') {
      const ring = new T3.Mesh(new T3.SphereGeometry(1.04, 14, 6, 0, TAU, Math.PI * 0.42, Math.PI * 0.2), hair); ring.rotation.x = -0.35; head.add(ring);
    } else {
      const brim = new T3.Mesh(new T3.CylinderGeometry(1.6, 1.6, 0.08, 18), lam('#3b2f2a')); brim.position.y = 0.55; head.add(brim);
      const crown = new T3.Mesh(new T3.CylinderGeometry(0.95, 1.05, 0.8, 18), lam('#3b2f2a')); crown.position.y = 0.95; head.add(crown);
    }
    if (p.type === 'elderly' || p.type === 'ceo') { /* しわは顔に描く */ }
    if (L.crown) { const gold = new T3.MeshPhongMaterial({ color: '#f2c230', shininess: 80 }); const cr = new T3.Mesh(new T3.CylinderGeometry(0.75, 0.7, 0.45, 8, 1, true), gold); cr.position.y = 1.1; head.add(cr); for (let i = 0; i < 8; i++) { const t = new T3.Mesh(new T3.ConeGeometry(0.14, 0.32, 4), gold); const a = i / 8 * TAU; t.position.set(Math.sin(a) * 0.72, 1.45, Math.cos(a) * 0.72); head.add(t); } }
    // 腕
    const mkArm = (sx) => {
      const sh = pivot(torsoG, sx * shoulderW, h * 0.27, 0);
      limb(top, h * 0.025, h * 0.165, sh);
      const el = pivot(sh, 0, -h * 0.165, 0);
      limb(top, h * 0.021, h * 0.14, el);
      const hand = new T3.Mesh(USPH, skin); hand.scale.set(h * 0.022, h * 0.03, h * 0.016); hand.position.y = -h * 0.155; el.add(hand);
      return { sh, el, hand };
    };
    H.armL = mkArm(-1); H.armR = mkArm(1);
    // 脚
    const mkLeg = (sx) => {
      const hp = pivot(root, sx * h * 0.05, H.legLen, 0);
      limb(bottom, h * 0.043, h * 0.24, hp);
      const kn = pivot(hp, 0, -h * 0.235, 0);
      limb(H.skirt ? skin : bottom, h * 0.033, h * 0.22, kn);
      const shoe = new T3.Mesh(box(h * 0.055, h * 0.04, h * 0.14), shoeMat); shoe.position.set(0, -h * 0.23, h * 0.03); kn.add(shoe);
      return { hp, kn };
    };
    H.legL = mkLeg(-1); H.legR = mkLeg(1);
    // 持ち物
    if (L.bag) {
      const bg = new T3.Mesh(box(0.3, 0.24, 0.1), lam(p.type === 'student' ? '#222' : p.type === 'tourist' ? '#d14' : '#5b3a26'));
      root.add(bg); H.bag = bg;
    }
    if (p.type === 'injured') { const cr = new T3.Mesh(new T3.CylinderGeometry(0.015, 0.015, 1.2, 6), lam('#999')); root.add(cr); H.crutch = cr; }
    if (p.type === 'mother') {
      const kid = new T3.Group();
      const kb = new T3.Mesh(UCAP, lam('#f59ec4')); kb.scale.set(0.16, 0.13, 0.13); kid.add(kb);
      const kh = new T3.Mesh(USPH, skin); kh.scale.set(0.085, 0.09, 0.085); kh.position.y = 0.17; kid.add(kh);
      const khr = new T3.Mesh(HAIR_CAP, hair); khr.scale.set(0.088, 0.09, 0.088); khr.position.y = 0.18; khr.rotation.x = -0.3; kid.add(khr);
      kid.position.set(0, h * 0.2, h * 0.11); torsoG.add(kid);
    }
    if (p.type === 'tourist') { const sc = new T3.Mesh(box(0.38, 0.55, 0.22), lam('#e0a020')); root.add(sc); H.suitcase = sc; }
    if (p.type === 'otaku') { const ub = new T3.Mesh(box(0.22, 0.04, 0.04), new T3.MeshBasicMaterial({ color: '#ff3fa4' })); H.armR.el.add(ub); ub.position.y = -h * 0.17; ub.rotation.z = Math.PI / 2; }
    if (p.type === 'yankee') yankeeStyle(H, p);
    H.costume = costumeOf(p);
    if (H.costume) addCostume(H, p, H.costume);
    if (LOOK2) { // 足もとの影
      // 輪郭線は 2026-12-01 にやめた（本人：いらない）。addOutline は残してある
      const sh = new T3.Mesh(SHADOW_G, SHADOW_M); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; sh.scale.setScalar(h * 0.2); root.add(sh); H.shadow = sh;
    }
    root.traverse(o => { if (o.isMesh) o.frustumCulled = true; });
    scene.add(root);
    return H;
  }
  // ---------------------------------------------------------------- 衣装（ボス駅・注意できる悪者の 3D の見た目）
  // p.look.costume で決まる。体の上に部品を足したり、頭を動物に取りかえたりする
  let STRIPE_M = null;
  function costumeOf(p) { return (p.look && p.look.costume) || ''; }
  function addCostume(H, p, c) {
    const h = p.h, L = p.look, head = H.headMesh, headP = H.head, torso = H.torso;
    const M = (col) => lam(col), P = (col, sh) => new T3.MeshPhongMaterial({ color: col, shininess: sh || 30 });
    const hideHuman = () => { for (const ch of head.children) ch.visible = false; head.material = M(L.skin); };
    const ball = (mat, sx, sy, sz, x, y, z, parent) => { const m = new T3.Mesh(USPH, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); (parent || head).add(m); return m; };
    if (c === 'stroller') { // 👶 ベビーカー（2026-11-15・本人）：親の前に押して歩く。赤ちゃんは前を向いていて、手を振ると笑う（costumeAfter）
      const sg = new T3.Group(); sg.position.set(0, 0, 0.55); H.root.add(sg); H.stroller = sg;
      const frame = M('#2b2d33'), body = M(L.baby === '#fff1b8' ? '#e0b030' : L.baby === '#d8f5d0' ? '#4f8a5a' : L.baby === '#cfe8ff' ? '#33609e' : '#c24f78'), metal = P('#c8ccd2', 60);
      for (const x of [-0.19, 0.19]) for (const z of [-0.16, 0.2]) { const w = new T3.Mesh(new T3.CylinderGeometry(0.075, 0.075, 0.04, 14), frame); w.rotation.z = Math.PI / 2; w.position.set(x, 0.075, z); sg.add(w); }
      const bar = (x1, y1, z1, x2, y2, z2) => { const a = new T3.Vector3(x1, y1, z1), b = new T3.Vector3(x2, y2, z2), d = b.clone().sub(a), m = new T3.Mesh(new T3.CylinderGeometry(0.014, 0.014, d.length(), 6), metal); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), d.normalize()); sg.add(m); };
      for (const x of [-0.19, 0.19]) { bar(x, 0.08, -0.16, x, 0.36, 0.0); bar(x, 0.08, 0.2, x, 0.36, 0.0); bar(x, 0.42, -0.12, x, 0.95, -0.4); } // 足・持ち手
      bar(-0.2, 0.95, -0.4, 0.2, 0.95, -0.4); // 持ち手の横の棒
      const bk = new T3.Mesh(box(0.42, 0.26, 0.46), body); bk.position.set(0, 0.5, 0.02); sg.add(bk); // かご
      const hm = body.clone(); hm.side = T3.DoubleSide; const cn = new T3.Mesh(new T3.SphereGeometry(0.24, 18, 9, 0, Math.PI, 0, Math.PI / 2), hm); cn.rotation.y = Math.PI; cn.scale.set(0.9, 1.05, 1); cn.position.set(0, 0.6, 0.0); sg.add(cn); // 日よけ（赤ちゃんの頭のうしろ・上をおおう）
      const bb = new T3.Group(); bb.position.set(0, 0.62, 0.05); sg.add(bb); H.babyG = bb;
      const blanket = new T3.Mesh(box(0.3, 0.07, 0.3), M(L.baby || '#ffd6e4')); blanket.position.set(0, 0.0, 0.06); bb.add(blanket);
      const hd = new T3.Group(); hd.position.set(0, 0.11, -0.02); bb.add(hd); H.babyHead = hd;
      const sk = M(L.skin);
      ball(sk, 0.1, 0.1, 0.095, 0, 0, 0, hd);
      ball(M(L.baby || '#ffd6e4'), 0.108, 0.07, 0.1, 0, 0.045, -0.01, hd); // ぼうし
      H.babyEyes = [-1, 1].map((sx) => ball(M('#1a1a1a'), 0.013, 0.016, 0.01, sx * 0.034, 0.0, 0.092, hd));
      H.babyMouth = ball(M('#b94a5a'), 0.016, 0.006, 0.01, 0, -0.04, 0.09, hd);
      H.babyLaugh = ball(M('#e0707e'), 0.03, 0.022, 0.012, 0, -0.04, 0.088, hd); H.babyLaugh.visible = false;
      for (const sx of [-1, 1]) ball(M('#ffb3c0'), 0.02, 0.013, 0.01, sx * 0.06, -0.025, 0.08, hd); // ほっぺ
      H.babyHands = [-1, 1].map((sx) => ball(sk, 0.03, 0.03, 0.03, sx * 0.11, 0.04, 0.12, bb));
      return;
    }
    if (c.startsWith('animal:')) {
      const a = c.slice(7);
      H.animal = a;
      if (a === 'サル') {
        hideHuman(); head.material = M('#7a5230');
        ball(M('#e8b896'), 0.75, 0.62, 0.4, 0, -0.12, 0.72); // 顔
        for (const sx of [-1, 1]) { ball(M('#e8b896'), 0.32, 0.36, 0.14, sx * 1.02, 0.05, 0); ball(M('#1a1a1a'), 0.1, 0.12, 0.06, sx * 0.25, 0.08, 1.05); }
        ball(M('#c98a6a'), 0.32, 0.18, 0.2, 0, -0.38, 1.0); // 口
        const tail = new T3.Mesh(new T3.TorusGeometry(0.16, 0.025, 6, 12, Math.PI * 1.4), M('#7a5230')); tail.position.set(0, 0.05, -0.12); tail.rotation.y = Math.PI / 2; H.pelvis.add(tail);
      } else if (a === 'ペンギン') {
        // 子連れペンギン（2026-11-15・本人：人の体をなおしただけだと人っぽい。本物みたいに足はみじかく・かわいく・赤ちゃんペンギンも）
        // 人の体はかくして、卵みたいな丸い体の親ペンギン＋となりに灰色のふわふわの赤ちゃん。歩くとよちよち・ヒレがパタパタ（costumeAfter）
        for (const o of [H.pelvis, H.legL.hp, H.legR.hp]) o.visible = false;
        const peng = new T3.Group(); H.root.add(peng); H.peng = peng;
        // ペンギンはなめらかな球（ふつうの球は面が少なく、白いお腹・顔と黒い体の境目がギザギザになっていた）
        const mk = (s, baby) => {
          const g = new T3.Group();
          const B = (mat, sx, sy, sz, x, y, z, par) => { const m = new T3.Mesh(PSPH, mat); m.scale.set(sx * s, sy * s, sz * s); m.position.set(x * s, y * s, z * s); (par || g).add(m); return m; };
          const back = M(baby ? '#8f969e' : '#1d2024'), white = M('#f7f7f5'), orange = M('#f2a03a');
          B(back, 0.27, 0.34, 0.25, 0, 0.36, 0); // 体（卵みたい）
          B(baby ? M('#b9bfc6') : white, 0.21, 0.27, 0.14, 0, 0.33, 0.13); // お腹
          const hd = new T3.Group(); hd.position.set(0, 0.74 * s, 0.02 * s); g.add(hd);
          B(M('#1d2024'), 0.19, 0.18, 0.18, 0, 0, 0, hd); // 頭
          B(white, baby ? 0.15 : 0.13, baby ? 0.12 : 0.11, 0.08, 0, -0.03, 0.12, hd); // 顔の白いところ
          for (const sx of [-1, 1]) {
            B(M('#111'), 0.03, 0.036, 0.02, sx * 0.065, 0.0, 0.19, hd); // 目
            B(white, 0.011, 0.011, 0.008, sx * 0.058, 0.014, 0.205, hd); // 目の光
            B(M('#ff9fb0'), 0.03, 0.018, 0.01, sx * 0.1, -0.06, 0.17, hd); // ほっぺ
          }
          const beak = new T3.Mesh(new T3.ConeGeometry(0.035 * s, 0.11 * s, 8), baby ? M('#3a3a3a') : orange); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.04 * s, 0.22 * s); hd.add(beak);
          const fl = []; for (const sx of [-1, 1]) { const f = new T3.Group(); f.position.set(sx * 0.25 * s, 0.5 * s, 0); g.add(f); B(back, 0.05, 0.2, 0.11, 0, -0.17, 0, f); f.rotation.z = sx * 0.25; fl.push(f); } // ヒレ
          for (const sx of [-1, 1]) B(orange, 0.07, 0.022, 0.1, sx * 0.1, 0.02, 0.08); // みじかい足
          g.userData = { fl, hd };
          return g;
        };
        const mom = mk(0.82, false); peng.add(mom);
        const baby = mk(0.42, true); baby.position.set(0.3, 0, 0.12); peng.add(baby);
        H.pengMom = mom; H.pengBaby = baby;
        for (const ch of H.root.children) if (ch !== peng) ch.visible = false; // 人のときのかばんなども見せない
      } else if (a === 'カピバラ') {
        // 体ごと横長のカピバラにする（人の体はかくす）
        for (const o of [H.pelvis, H.torso, H.legL.hp, H.legR.hp]) o.visible = false;
        const cap = new T3.Group(); H.root.add(cap); H.capy = cap;
        const fur = M('#a07850');
        const body = new T3.Mesh(UCAP, fur); body.scale.set(0.42, 0.42, 0.42); body.rotation.x = Math.PI / 2; body.position.y = 0.32; cap.add(body);
        const hd = new T3.Mesh(box(0.28, 0.26, 0.4), fur); hd.position.set(0, 0.45, 0.45); cap.add(hd);
        const nose = new T3.Mesh(box(0.26, 0.2, 0.12), M('#6b4a32')); nose.position.set(0, 0.42, 0.68); cap.add(nose);
        for (const sx of [-1, 1]) { const e = new T3.Mesh(USPH, M('#111')); e.scale.set(0.03, 0.03, 0.03); e.position.set(sx * 0.1, 0.52, 0.6); cap.add(e); const ear = new T3.Mesh(USPH, M('#7a5a40')); ear.scale.set(0.05, 0.05, 0.03); ear.position.set(sx * 0.12, 0.6, 0.32); cap.add(ear); }
        for (const [x, z] of [[-0.14, 0.3], [0.14, 0.3], [-0.14, -0.25], [0.14, -0.25]]) { const lg = new T3.Mesh(UCAP, fur); lg.scale.set(0.09, 0.12, 0.09); lg.position.set(x, 0.1, z); cap.add(lg); }
        const towel = new T3.Mesh(box(0.2, 0.04, 0.16), M('#f2f2f2')); towel.position.set(0, 0.6, 0.42); cap.add(towel); // 頭に手ぬぐい
      } else if (a === '子ゾウ') {
        // 4 本足の子ゾウ（2026-11-15・本人：人の体のまま 2 本足で立っていた）。人の体はかくして一から作る。歩くと足が交互に動き、耳がパタパタ、鼻がゆれる（costumeAfter）
        for (const o of [H.pelvis, H.legL.hp, H.legR.hp]) o.visible = false;
        const zou = new T3.Group(); H.root.add(zou); H.zou = zou;
        const gray = M('#9aa1aa'), dk = M('#848b94'), pink = M('#f2b6c2'), white = M('#f7f7f5');
        const S = (mat, sx, sy, sz, x, y, z, par) => { const m = new T3.Mesh(PSPH, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); (par || zou).add(m); return m; };
        S(gray, 0.27, 0.25, 0.38, 0, 0.5, -0.04); // 体
        const hd = new T3.Group(); hd.position.set(0, 0.66, 0.36); zou.add(hd); H.zouHead = hd;
        S(gray, 0.21, 0.2, 0.2, 0, 0, 0, hd); // 頭
        const ears = []; for (const sx of [-1, 1]) {
          const e = new T3.Group(); e.position.set(sx * 0.17, 0.02, -0.04); hd.add(e);
          const outer = new T3.Mesh(new T3.CircleGeometry(0.22, 24), new T3.MeshLambertMaterial({ color: '#8e959e', side: T3.DoubleSide })); outer.position.set(sx * 0.15, -0.05, 0); e.add(outer);
          const inner = new T3.Mesh(new T3.CircleGeometry(0.15, 20), new T3.MeshLambertMaterial({ color: '#f2b6c2', side: T3.DoubleSide })); inner.position.set(sx * 0.15, -0.05, 0.003); e.add(inner);
          e.rotation.y = -sx * 0.35; ears.push(e);
          S(M('#111'), 0.028, 0.034, 0.02, sx * 0.08, 0.05, 0.18, hd); S(white, 0.009, 0.009, 0.006, sx * 0.072, 0.064, 0.196, hd); // 目
          S(pink, 0.03, 0.018, 0.01, sx * 0.12, -0.02, 0.16, hd); // ほっぺ
        }
        H.zouEars = ears;
        const trunk = new T3.Group(); trunk.position.set(0, -0.06, 0.19); hd.add(trunk); H.trunk = trunk; H.zouTrunk = [];
        let par = trunk; for (let i = 0; i < 4; i++) { const seg = new T3.Group(); seg.position.y = i ? -0.075 : 0; par.add(seg); const r = 0.055 - i * 0.007; const m = new T3.Mesh(UCAP, gray); m.scale.set(r * 2, 0.045, r * 2); m.position.y = -0.04; seg.add(m); par = seg; H.zouTrunk.push(seg); } // 鼻（前へくるんと曲げる：costumeAfter）
        H.zouLegs = []; for (const [x, z] of [[-0.14, 0.2], [0.14, 0.2], [-0.14, -0.24], [0.14, -0.24]]) {
          const lg = new T3.Group(); lg.position.set(x, 0.36, z); zou.add(lg);
          const m = new T3.Mesh(UCAP, gray); m.scale.set(0.15, 0.13, 0.15); m.position.y = -0.18; lg.add(m);
          const toe = S(white, 0.06, 0.025, 0.04, 0, -0.33, 0.05, lg); toe.material = M('#e8e2d6'); // つめ
          H.zouLegs.push(lg);
        }
        const tail = new T3.Group(); tail.position.set(0, 0.55, -0.4); zou.add(tail); H.zouTail = tail;
        const tl = new T3.Mesh(UCAP, dk); tl.scale.set(0.025, 0.07, 0.025); tl.position.y = -0.07; tail.add(tl); S(M('#555'), 0.025, 0.035, 0.025, 0, -0.16, 0, tail);
        for (const ch of H.root.children) if (ch !== zou) ch.visible = false; // 人のときのかばんなども見せない
      }
    } else if (c === 'ghost') {
      H.ghost = true;
      H.root.traverse((o) => { if (o.isMesh && o.material && !o.material.map) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; o.material.depthWrite = false; } });
      H.legL.hp.visible = H.legR.hp.visible = false;
      const tri = new T3.Mesh(new T3.ConeGeometry(0.35, 0.5, 3), new T3.MeshBasicMaterial({ color: '#ffffff' })); tri.rotation.set(-0.2, 0, Math.PI); tri.position.set(0, 0.55, 0.75); head.add(tri); // 三角の布
      const tail = new T3.Mesh(new T3.ConeGeometry(h * 0.1, h * 0.35, 10), new T3.MeshLambertMaterial({ color: '#eef2f6', transparent: true, opacity: 0.45, depthWrite: false })); tail.rotation.x = Math.PI; tail.position.y = -h * 0.15; H.pelvis.add(tail);
    } else if (c === 'gym') {
      H.gym = true;
    } else if (c === 'tori') {
      const cam = new T3.Group(); const body = new T3.Mesh(box(0.14, 0.09, 0.07), M('#1a1a1a')); cam.add(body);
      const lens = new T3.Mesh(new T3.CylinderGeometry(0.035, 0.04, 0.12, 10), M('#333')); lens.rotation.x = Math.PI / 2; lens.position.z = 0.08; cam.add(lens);
      const fl = new T3.Mesh(USPH, new T3.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 })); fl.scale.set(0.12, 0.12, 0.12); fl.position.set(0, 0.07, 0.05); cam.add(fl); H.flash = fl;
      cam.position.set(0, h * 0.32, h * 0.1); torso.add(cam); H.camera = cam; H.tori = true;
    } else if (c === 'cand') {
      const sash = new T3.Mesh(box(0.08, h * 0.42, 0.012), M('#f2f2f2')); sash.position.set(0, h * 0.17, h * 0.062); sash.rotation.z = 0.75; torso.add(sash);
      const stripe = new T3.Mesh(box(0.03, h * 0.42, 0.014), M('#c0392b')); stripe.position.copy(sash.position); stripe.rotation.z = 0.75; torso.add(stripe);
      H.cand = true;
    } else if (c === 'balloon') {
      const col = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71'][p.id % 4];
      // 手（小さく縮めてある）ではなく、ひじから先につける。腕を上げると -y が上になる
      const bl = new T3.Mesh(USPH, P(col, 80)); bl.scale.set(0.16, 0.2, 0.16); bl.position.set(0, -h * 0.155 - 0.62, 0); H.armR.el.add(bl); H.balloon = bl;
      const str = new T3.Mesh(new T3.CylinderGeometry(0.004, 0.004, 0.45, 4), M('#eee')); str.position.y = -h * 0.155 - 0.24; H.armR.el.add(str);
    } else if (c === 'yanki') {
      H.yanki = true;
      // 学ラン（長ラン）：金ボタン・つめえり・ひざまである長いすそ
      const gold = new T3.MeshPhongMaterial({ color: '#e8c25a', shininess: 90 });
      for (let i = 0; i < 5; i++) { const b = new T3.Mesh(USPH, gold); b.scale.setScalar(h * 0.011); b.position.set(0, h * (0.27 - i * 0.055), h * 0.066); torso.add(b); }
      const collar = new T3.Mesh(new T3.CylinderGeometry(h * 0.045, h * 0.05, h * 0.05, 12, 1, true), new T3.MeshLambertMaterial({ color: '#15161c', side: T3.DoubleSide })); collar.position.y = h * 0.315; torso.add(collar);
      const hem = new T3.Mesh(new T3.CylinderGeometry(h * 0.09, h * 0.12, h * 0.3, 12, 1, true), new T3.MeshLambertMaterial({ color: '#15161c', side: T3.DoubleSide })); hem.position.y = -h * 0.12; H.pelvis.add(hem);
    } else if (c === 'yukata') {
      const robe = new T3.Mesh(new T3.CylinderGeometry(h * 0.085, h * 0.11, h * 0.47, 12, 1, true), new T3.MeshLambertMaterial({ color: L.top, side: T3.DoubleSide })); robe.position.y = h * 0.235; H.root.add(robe); H.robe = robe;
      const obi = new T3.Mesh(new T3.CylinderGeometry(h * 0.075, h * 0.075, h * 0.06, 12), M(p.id % 2 ? '#f1c40f' : '#c0392b')); obi.position.y = h * 0.07; torso.add(obi);
      const uchiwa = new T3.Mesh(new T3.CircleGeometry(0.1, 12), new T3.MeshLambertMaterial({ color: '#f5e6a8', side: T3.DoubleSide })); uchiwa.position.y = -h * 0.17; H.armL.el.add(uchiwa);
    } else if (c === 'keiba') {
      const np = new T3.Mesh(box(0.62, 0.42, 0.01), M('#e8e4d8')); np.position.set(0, h * 0.3, h * 0.2); torso.add(np); H.paper = np;
      const pen = new T3.Mesh(new T3.CylinderGeometry(0.008, 0.008, 0.14, 5), M('#c0392b')); pen.position.set(0.95, 0.15, 0); pen.rotation.x = 1.3; head.add(pen); // 耳に赤ペン
    } else if (c === 'nomi') {
      const band = new T3.Mesh(new T3.TorusGeometry(1.0, 0.12, 6, 16), M(L.tie || '#c0392b')); band.rotation.x = Math.PI / 2 - 0.3; band.position.y = 0.45; head.add(band); // ネクタイのはちまき
      H.drunk = true;
    } else if (c === 'convict') { // 🚓 脱獄犯（白黒しましまの服・布に模様をはる・2026-12-20）
      if (!STRIPE_M) {
        const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const x = cv.getContext('2d');
        for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#1b1b1d' : '#f0f0f0'; x.fillRect(0, i * 8, 4, 8); }
        const tx = new T3.CanvasTexture(cv); tx.magFilter = T3.NearestFilter; tx.minFilter = T3.LinearFilter;
        STRIPE_M = LOOK2 ? new T3.MeshToonMaterial({ color: '#ffffff', map: tx, gradientMap: TOON_G }) : new T3.MeshLambertMaterial({ color: '#ffffff', map: tx });
      }
      const tm = lam(p.look.top), bm = lam(p.look.bottom);
      H.root.traverse((o) => { if (o.isMesh && (o.material === tm || o.material === bm)) o.material = STRIPE_M; });
    } else if (c === 'ninja') {
      const hood = new T3.Mesh(USPH, M('#1c1c22')); hood.scale.set(1.08, 1.1, 1.08); head.add(hood);
      const eyes = new T3.Mesh(box(1.4, 0.32, 0.4), M(L.skin)); eyes.position.set(0, 0.12, 0.85); head.add(eyes);
      for (const sx of [-1, 1]) ball(M('#111'), 0.09, 0.1, 0.05, sx * 0.28, 0.12, 1.06);
      H.ninja = true;
    } else if (c === 'maou' || c === 'maouHench') {
      const big = c === 'maou';
      for (const sx of [-1, 1]) { const hn = new T3.Mesh(new T3.ConeGeometry(big ? 0.22 : 0.13, big ? 0.8 : 0.4, 8), P('#f2e6c8', 60)); hn.position.set(sx * 0.55, 0.95, 0); hn.rotation.z = -sx * 0.45; head.add(hn); }
      if (big) { const cape = new T3.Mesh(new T3.PlaneGeometry(h * 0.32, h * 0.62), new T3.MeshLambertMaterial({ color: '#5a0f1e', side: T3.DoubleSide })); cape.position.set(0, h * 0.0, -h * 0.08); cape.rotation.x = 0.12; torso.add(cape); H.cape = cape; }
    } else if (c === 'leak') {
      const bandM = M('#222');
      const band = new T3.Mesh(new T3.TorusGeometry(1.08, 0.08, 6, 16, Math.PI), bandM); band.rotation.z = 0; band.position.y = 0.1; head.add(band);
      for (const sx of [-1, 1]) { const cup = new T3.Mesh(new T3.CylinderGeometry(0.32, 0.32, 0.2, 12), bandM); cup.rotation.z = Math.PI / 2; cup.position.set(sx * 1.05, 0.05, 0); head.add(cup); }
      H.leak = true;
    } else if (c === 'bento') {
      const bx = new T3.Mesh(box(0.2, 0.06, 0.14), M('#1a1a1a')); bx.position.set(0, h * 0.2, h * 0.17); torso.add(bx);
      const food = new T3.Mesh(box(0.18, 0.02, 0.12), M('#f5d76e')); food.position.y = 0.035; bx.add(food);
      const chop = new T3.Mesh(box(0.008, 0.008, 0.2), M('#b5835a')); chop.position.set(0.05, 0.05, 0.02); chop.rotation.x = -0.6; bx.add(chop);
      H.bento = bx;
    } else if (c === 'pack') {
      const bp = new T3.Mesh(box(0.38, 0.5, 0.26), M(['#2c3e50', '#c0392b', '#16a085'][p.id % 3])); bp.position.set(0, h * 0.17, -h * 0.13); torso.add(bp);
    }
  }
  // ヤンキー：リーゼントかパンチパーマ＋グラサン（ふつうのヤンキーも、不良高校前のヤンキーも）
  function yankeeStyle(H, p) {
    const head = H.headMesh;
    for (const ch of head.children) if (ch.material && ch.material.isMeshPhongMaterial) ch.visible = false; // もとの髪をかくす
    const dyed = p.id % 3 === 0;
    const hairM = new T3.MeshPhongMaterial({ color: dyed ? '#d9b04a' : '#1a1410', shininess: 70 });
    if (p.id % 2 === 0) {
      // リーゼント：前に長くつき出した髪＋なでつけた横と後ろ
      const top = new T3.Mesh(UCAP, hairM); top.scale.set(0.95, 0.75, 0.95); top.rotation.x = Math.PI / 2 - 0.35; top.position.set(0, 0.85, 0.75); head.add(top);
      const side = new T3.Mesh(HAIR_CAP, hairM); side.scale.set(1.02, 0.9, 1.02); side.rotation.x = -0.15; side.position.y = 0.05; head.add(side);
    } else {
      // パンチパーマ：小さな丸いカールがびっしり
      const permM = new T3.MeshPhongMaterial({ color: dyed ? '#7a3b2e' : '#1d1612', shininess: 20 });
      const base = new T3.Mesh(HAIR_CAP, permM); base.scale.set(1.04, 1.0, 1.04); base.rotation.x = -0.2; head.add(base);
      for (let i = 0; i < 46; i++) {
        const u = (i * 0.618) % 1, v = Math.min(1, (i + 0.5) / 46);
        const th = u * TAU, ph = Math.acos(1 - v * 1.15) ; if (ph > 1.45) continue;
        const r = 1.08, b = new T3.Mesh(USPH, permM);
        b.scale.setScalar(0.17); b.position.set(Math.sin(ph) * Math.sin(th) * r, Math.cos(ph) * r + 0.02, Math.sin(ph) * Math.cos(th) * r - 0.05);
        if (b.position.z > 0.55 && b.position.y < 0.55) continue; // おでこは出す
        head.add(b);
      }
    }
    // グラサン
    const gl = new T3.MeshPhongMaterial({ color: '#0d0d10', shininess: 120 });
    for (const sx of [-1, 1]) { const lens = new T3.Mesh(box(0.62, 0.3, 0.08), gl); lens.position.set(sx * 0.36, 0.14, 0.98); lens.rotation.y = sx * 0.18; head.add(lens); }
    const bridge = new T3.Mesh(box(0.2, 0.06, 0.06), gl); bridge.position.set(0, 0.2, 1.02); head.add(bridge);
  }
  // 衣装ごとの動き（ポーズ）。tgt は poseHuman の目標の角度
  function costumePose(H, p, tgt, now, g) {
    const st = p.state, standing = st === 'stand', t = now + p.id * 0.7;
    if (st === 'ko' || st === 'fight') return;
    if (H.gym && standing && !p.bxDone) {
      const ph = (t * 0.32) % 3;
      const crouch = (y) => { tgt.pelvisY = H.h * 0.47 - H.h * 0.17 * y; tgt.hipL = tgt.hipR = -1.0 * y; tgt.kneeL = tgt.kneeR = 1.9 * y; };
      if (ph < 1) { // バク転：しゃがむ → 腕をふり上げて跳ぶ → ひざを抱えて回る → 着地してしゃがむ → 立つ
        H.flip = -1; H.flipA = 0; H.flipL = 0; H.flipFast = true; H.gymHang = 0;
        if (ph < 0.22) { const y = Math.sin(ph / 0.22 * Math.PI / 2); crouch(y); tgt.shLx = tgt.shRx = 0.9 * y; tgt.elL = tgt.elR = 0; } // 腕を後ろに引いてしゃがむ
        else if (ph < 0.72) {
          const u = (ph - 0.22) / 0.5, v = Math.min(1, u / 0.82), e = v * v * (3 - 2 * v); // 着地より少し前に回りきる
          H.flip = u; H.flipA = e * TAU; H.flipL = Math.sin(u * Math.PI) * H.h * 0.32;
          const tuck = Math.sin(Math.min(1, u * 1.45) * Math.PI); // 回りきる前に足をのばして着地にそなえる
          tgt.pelvisY = H.h * 0.47; tgt.hipL = tgt.hipR = -2.1 * tuck - (u > 0.7 ? 0.5 : 0); tgt.kneeL = tgt.kneeR = 2.3 * tuck + (u > 0.7 ? 0.8 : 0);
          tgt.shLx = tgt.shRx = u < 0.25 ? -2.9 : -1.3; tgt.elL = tgt.elR = u < 0.25 ? 0 : -0.6; tgt.hp = -0.3 * tuck;
        } else { const y = Math.sin((1 - (ph - 0.72) / 0.28) * Math.PI / 2); crouch(y); tgt.shLx = tgt.shRx = -1.6 * y; tgt.shLz = 0.4 * y; tgt.shRz = -0.4 * y; } // 着地（手を広げてバランス）
      }
      else if (ph < 1.4) { // 着地のあと「ビシッ」：背すじをのばして両手を V の字に上げる
        H.flip = -1; H.flipFast = true; H.gymHang = 0;
        tgt.pelvisY = H.h * 0.47; tgt.hipL = tgt.hipR = 0; tgt.kneeL = tgt.kneeR = 0; tgt.lean = 0; tgt.hp = -0.15;
        tgt.shLx = tgt.shRx = -2.7; tgt.shLz = -GYM_IN * 1.6; tgt.shRz = GYM_IN * 1.6; tgt.elL = tgt.elR = 0;
      } else if (ph < 1.62) { // 軽くしゃがんで、つり革へジャンプ（手が輪に届くように costumeAfter で位置を合わせる）
        H.flip = -1; H.flipFast = true;
        const u = (ph - 1.4) / 0.22;
        if (u < 0.35) { crouch(Math.sin(u / 0.35 * Math.PI / 2) * 0.6); tgt.shLx = tgt.shRx = 0.6; tgt.elL = tgt.elR = 0; H.gymHang = 0; }
        else { const v = (u - 0.35) / 0.65; H.gymHang = Math.min(1, v * 1.5); tgt.shLx = tgt.shRx = -Math.PI; tgt.shLz = GYM_IN; tgt.shRz = -GYM_IN; tgt.elL = tgt.elR = 0; tgt.hipL = tgt.hipR = -1.5 * v; tgt.kneeL = tgt.kneeR = 0.6 * (1 - v); }
      }
      else { H.flip = -1; H.flipFast = false; H.gymHang = 1; tgt.shLx = tgt.shRx = -Math.PI; tgt.shLz = GYM_IN; tgt.shRz = -GYM_IN; tgt.elL = tgt.elR = 0; tgt.hipL = tgt.hipR = -1.5; tgt.kneeL = tgt.kneeR = 0; } // つり革で L 字支持
    } else { H.flip = -1; H.flipFast = false; H.gymHang = 0; }
    if (H.yanki && standing && !p.bxDone) { tgt.pelvisY = 0.32; tgt.hipL = tgt.hipR = -1.65; tgt.kneeL = tgt.kneeR = 2.5; tgt.splay = 0.35; tgt.lean = 0.25; tgt.shLx = tgt.shRx = -0.6; tgt.elL = tgt.elR = -0.5; tgt.hp = -0.15; } // 床に座りこむ
    if (H.animal === 'サル' && standing && !p.bxDone) { tgt.shLx = tgt.shRx = -2.95; tgt.elL = tgt.elR = -0.1; tgt.hipL = tgt.hipR = -1.1; tgt.kneeL = tgt.kneeR = 1.7; tgt.yOff = 0.5 + Math.sin(t * 3) * 0.05; tgt.lean = Math.sin(t * 2.2) * 0.2; } // つり革にぶら下がる
    if (H.waddle && (st === 'stand' || st === 'walk')) { tgt.shLz = 0.55; tgt.shRz = -0.55; tgt.shLx = tgt.shRx = 0; tgt.elL = tgt.elR = 0; tgt.hr = Math.sin(t * 6) * 0.2; }
    if (H.trunkSegs) H.trunkSegs.forEach((s, i) => { s.rotation.x = 0.25 + Math.sin(t * 2 + i) * 0.25; s.rotation.z = Math.sin(t * 1.3 + i) * 0.2; });
    if (H.ghost) { tgt.shLx = tgt.shRx = -1.35; tgt.elL = tgt.elR = -0.2; tgt.yOff = 0.12 + Math.sin(t * 1.6) * 0.06; tgt.hp = 0.25; } // うらめしや
    if (H.tori && !p.bxDone) { tgt.shLx = tgt.shRx = -1.25; tgt.shLz = 0.35; tgt.shRz = -0.35; tgt.elL = tgt.elR = -1.7; tgt.hp = 0.05; if (H.flash) H.flash.material.opacity = (t * 1.3) % 2 < 0.08 ? 0.95 : 0; }
    if (H.stroller && (st === 'stand' || st === 'walk')) { tgt.shLx = tgt.shRx = -1.15; tgt.shLz = -0.12; tgt.shRz = 0.12; tgt.elL = tgt.elR = -0.35; } // ベビーカーの持ち手をにぎる
    if (H.cand && !p.bxDone) { tgt.shRx = -2.6; tgt.shRz = 0.25 + Math.sin(t * 5) * 0.3; tgt.elR = -0.4; } // 手をふる
    if (H.balloon) { tgt.shRx = -2.2; tgt.elR = -0.3; H.balloon.position.x = Math.sin(t * 1.5) * 0.05; }
    if (H.paper && !p.bxDone) { tgt.shLx = tgt.shRx = -1.2; tgt.shLz = 0.5; tgt.shRz = -0.5; tgt.elL = tgt.elR = -0.9; } else if (H.paper) H.paper.visible = false;
    if (H.drunk && !p.bxDone && st !== 'seated') { tgt.lean = Math.sin(t * 1.4) * 0.18; tgt.hr = Math.sin(t * 1.1) * 0.25; }
    if (H.ninja) { tgt.shLx = tgt.shRx = -1.2; tgt.shLz = -0.45; tgt.shRz = 0.45; tgt.elL = tgt.elR = -1.5; } // ニンニン
    if (H.bento && st === 'seated' && p.role === 'bento') { tgt.shLx = tgt.shRx = -0.7; tgt.elL = -1.2; tgt.elR = -2.0; tgt.hp = 0.3; }
    if (H.leak && p.role === 'leak') { tgt.hr = Math.sin(t * 4) * 0.12; } // ノリノリ
    if (p.role === 'preach' && Math.hypot(p.x - g.player.x, p.z - g.player.z) < 1.8) { tgt.shRx = -1.4; tgt.shRz = 0.1; tgt.elR = -0.2 + Math.sin(t * 6) * 0.25; } // 指をさして説教
  }
  // 体ごと回る動き（バク転・カピバラ）は、角度を反映したあとに足す
  // 体操部：両手のまん中が、いちばん近いつり革の輪に来るように体ごと動かす（gymW でなめらかに）
  const GYM_IN = 0.36, _v1 = new T3.Vector3(), _v2 = new T3.Vector3(), _v3 = new T3.Vector3();
  function gymSnap(H, p) { // 人の root は scene の直下なので、ワールド座標のまま足し引きできる
    const want = H.gymHang || 0;
    H.gymW = (H.gymW || 0) + (want - (H.gymW || 0)) * (want > (H.gymW || 0) ? 0.35 : 0.12);
    if (H.gymW < 0.01) { H.gymRing = null; return; }
    if (!H.gymRing) { let b = null, bd = 1e9; for (const s of straps) { const d = Math.hypot(s.position.x - p.x, s.position.z - p.z); if (d < bd) { bd = d; b = s; } } H.gymRing = b; }
    if (!H.gymRing) return;
    H.root.updateMatrixWorld(true);
    H.armL.hand.getWorldPosition(_v1); H.armR.hand.getWorldPosition(_v2); _v1.add(_v2).multiplyScalar(0.5);
    H.gymRing.children[1].getWorldPosition(_v3); _v3.y -= 0.02;
    H.root.position.addScaledVector(_v3.sub(_v1), H.gymW);
  }
  function costumeAfter(H, p) {
    if (H.gym) gymSnap(H, p);
    if (H.flip >= 0 && H.gym) { // 腰のあたりを中心にうしろへ一回転（足もとを軸にしない）
      const c = H.h * 0.5, th = -H.flipA, lz = -c * Math.sin(th), ly = c - c * Math.cos(th) + H.flipL, back = -Math.sin(H.flip * Math.PI) * 0.3;
      H.root.rotation.x = th;
      H.root.position.x += Math.sin(H.ry) * (lz + back); H.root.position.z += Math.cos(H.ry) * (lz + back); H.root.position.y += ly;
    }
    if (H.babyG && G) { // 赤ちゃん：ふだんはきょろきょろ。笑うと口を開けて手をパタパタ・ぴょこぴょこ、真顔のときはじっと見る
      const t = performance.now() / 1000, laugh = p.babyT > G.t, stare = p.babyStare > G.t;
      H.babyLaugh.visible = laugh; H.babyMouth.visible = !laugh;
      H.babyEyes.forEach((e) => { e.scale.y = laugh ? 0.006 : stare ? 0.02 : 0.016; });
      H.babyHead.rotation.y = laugh || stare ? 0 : Math.sin(t * 0.9 + p.id) * 0.5;
      H.babyHead.position.y = 0.11 + (laugh ? Math.abs(Math.sin(t * 9)) * 0.025 : 0);
      H.babyHands.forEach((h, i) => { h.position.y = laugh ? 0.12 + Math.sin(t * 14 + i * 2) * 0.04 : 0.04; });
      H.stroller.visible = p.state !== 'seated';
    }
    if (H.capy) { H.capy.position.y = p.state === 'seated' ? 0.38 : 0; }
    if (H.zou) { // 4 本足の子ゾウ：歩くと足が交互に・耳がパタパタ・しっぽがゆれる（鼻は costumePose の trunkSegs）
      const t = performance.now() / 1000, walk = p.state === 'walk';
      H.zou.position.y = p.state === 'seated' ? 0.3 : (walk ? Math.abs(Math.sin(t * 7)) * 0.015 : 0);
      H.zouLegs.forEach((l, i) => { l.rotation.x = walk ? Math.sin(t * 7 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45 : 0; });
      H.zouEars.forEach((e, i) => { e.rotation.y = (i ? -1 : 1) * (0.45 + 0.25 * Math.sin(t * (walk ? 6 : 2.2) + i)); });
      H.zouTail.rotation.z = Math.sin(t * 3) * 0.4;
      H.zouHead.rotation.y = walk ? 0 : Math.sin(t * 0.8) * 0.25;
      H.zouTrunk.forEach((sg, i) => { sg.rotation.x = -(0.22 + 0.18 * Math.sin(t * 1.8 + i * 0.6)) * (i ? 1 : 0.5); sg.rotation.z = Math.sin(t * 1.2 + i) * 0.12; }); // 鼻は前へ（うしろに曲げると顔の中に入って見えなかった）
    }
    if (H.peng) { // 子連れペンギン：よちよち歩き・ヒレがパタパタ・赤ちゃんはぴょこぴょこ
      const t = performance.now() / 1000, walk = p.state === 'walk', seat = p.state === 'seated';
      H.peng.position.y = seat ? 0.38 : 0;
      const sw = walk ? Math.sin(t * 9) : Math.sin(t * 1.6) * 0.25;
      H.pengMom.rotation.z = sw * 0.14; H.pengMom.userData.fl.forEach((f, i) => { f.rotation.z = (i ? 1 : -1) * (0.25 + (walk ? 0.35 + 0.3 * Math.sin(t * 9 + i * 3) : 0.08 * Math.sin(t * 2))); });
      H.pengMom.userData.hd.rotation.y = walk ? 0 : Math.sin(t * 0.7) * 0.35;
      const bw = walk ? Math.sin(t * 11 + 1) : Math.sin(t * 2.3) * 0.3;
      H.pengBaby.rotation.z = bw * 0.18;
      // 座っているときは、赤ちゃんはお母さんのお腹の前（膝の上）にちょこんと乗る（2026-11-15・本人：横で浮いていた）。立っているときはとなりを歩く
      if (seat) H.pengBaby.position.set(0, 0.16 + 0.006 * Math.sin(t * 2.3), 0.2); else H.pengBaby.position.set(0.3, walk ? Math.abs(Math.sin(t * 11)) * 0.03 : 0, 0.12);
      H.pengBaby.userData.fl.forEach((f, i) => { f.rotation.z = (i ? 1 : -1) * (0.3 + 0.35 * Math.abs(Math.sin(t * (walk ? 11 : 3) + i))); });
      H.pengBaby.userData.hd.rotation.x = -0.15 + 0.08 * Math.sin(t * 1.9);
    }
  }
  function disposeHuman(H) {
    scene.remove(H.root);
    H.face.tex.dispose(); H.face.mesh && H.face.mesh.material.dispose();
    if (H.bubble) { H.bubble.material.map.dispose(); H.bubble.material.dispose(); }
    if (H.label) { H.label.material.map.dispose(); H.label.material.dispose(); }
  }

  // 顔を描く
  function drawFace(H, expr, blink, lookX, lookY) {
    const p = H.p, L = p.look, c = H.face.ctx;
    c.clearRect(0, 0, 128, 128);
    const ey = 57, ex = 21, alien = p.type === 'alien';
    const elder = p.type === 'elderly' || p.type === 'ceo';
    // 頬
    const blushA = expr === 'happy' ? 0.35 : expr === 'distressed' || expr === 'worried' ? 0.25 : p.type === 'drunk' ? 0.55 : expr === 'angry' ? 0.3 : 0.1;
    c.fillStyle = `rgba(230,90,90,${blushA})`;
    for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(64 + sx * 27, 76, 10, 6, 0, 0, TAU); c.fill(); }
    if (elder) { c.strokeStyle = 'rgba(90,50,30,.35)'; c.lineWidth = 1.2; for (const y of [30, 36]) { c.beginPath(); c.moveTo(46, y); c.quadraticCurveTo(64, y - 3, 82, y); c.stroke(); } for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(64 + sx * 14, 80); c.quadraticCurveTo(64 + sx * 20, 92, 64 + sx * 16, 100); c.stroke(); } }
    // 眉
    const browCol = alien ? 'rgba(0,0,0,0)' : shadeHair(L.hair);
    c.strokeStyle = browCol; c.lineWidth = p.female ? 2.2 : 3.4; c.lineCap = 'round';
    let bIn = 0, bOut = 0;
    if (expr === 'angry' || expr === 'glare' || expr === 'pain') { bIn = 5; bOut = -2; }
    if (expr === 'worried' || expr === 'distressed' || expr === 'sad' || expr === 'panic' || expr === 'sick') { bIn = -5; bOut = 2; }
    if (expr === 'surprised' || expr === 'shifty') { bIn = -5; bOut = -5; }
    for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(64 + sx * 9, ey - 15 + bIn * 1.3); c.quadraticCurveTo(64 + sx * 20, ey - 20 + (bIn + bOut) / 2 - 2, 64 + sx * 32, ey - 13 + bOut); c.stroke(); }
    // 目
    const closed = blink || expr === 'sleep' || expr === 'ko' && false;
    for (const sx of [-1, 1]) {
      const cx = 64 + sx * ex;
      if (alien) { c.fillStyle = '#050505'; c.beginPath(); c.ellipse(cx, ey + 2, 11, 7, sx * 0.4, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(cx - 3, ey - 1, 2, 0, TAU); c.fill(); continue; }
      if (expr === 'ko') { c.strokeStyle = '#222'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 6, ey - 5); c.lineTo(cx + 6, ey + 5); c.moveTo(cx + 6, ey - 5); c.lineTo(cx - 6, ey + 5); c.stroke(); continue; }
      if (expr === 'happy' || expr === 'relief') { c.strokeStyle = '#2a1d16'; c.lineWidth = 3.4; c.beginPath(); c.arc(cx, ey + 4, 9, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); continue; }
      if (closed) { c.strokeStyle = '#2a1d16'; c.lineWidth = 3; c.beginPath(); c.arc(cx, ey - 3, 9, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); if (p.female) { c.beginPath(); c.moveTo(cx + sx * 7, ey + 1); c.lineTo(cx + sx * 9, ey + 3); c.stroke(); } continue; }
      let oh = expr === 'surprised' || expr === 'panic' ? 7.5 : expr === 'sleepy' || expr === 'dazed' || expr === 'sick' ? 3 : expr === 'glare' || expr === 'angry' ? 4.5 : 5.5;
      oh *= 1.25;
      c.fillStyle = '#fbfbf8'; c.beginPath(); c.ellipse(cx, ey, 11.5, oh, 0, 0, TAU); c.fill();
      c.save(); c.beginPath(); c.ellipse(cx, ey, 11.5, oh, 0, 0, TAU); c.clip();
      const ix = cx + lookX * 5, iy = ey + lookY * 3.5;
      c.fillStyle = expr === 'dazed' ? '#d23ad8' : '#4a2c18'; c.beginPath(); c.arc(ix, iy, 6.4, 0, TAU); c.fill();
      c.fillStyle = '#0c0806'; c.beginPath(); c.arc(ix, iy, 3.1, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.arc(ix - 2, iy - 2.2, 1.8, 0, TAU); c.fill();
      c.restore();
      c.strokeStyle = '#2a1d16'; c.lineWidth = p.female ? 3.2 : 2.6; c.beginPath(); c.ellipse(cx, ey, 12, oh + 0.6, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      if (p.female) { c.beginPath(); c.moveTo(cx + sx * 11.5, ey - 2); c.lineTo(cx + sx * 15, ey - 5); c.stroke(); }
      c.strokeStyle = 'rgba(120,70,50,.35)'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(cx, ey + 1, 11, oh + 1, 0, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
      if (expr === 'dazed') { c.strokeStyle = '#d23ad8'; c.lineWidth = 1.2; c.beginPath(); c.arc(ix, iy, 3.5, 0, Math.PI * 1.5); c.stroke(); }
    }
    // メガネ
    if (L.glasses && !alien) { c.strokeStyle = '#222'; c.lineWidth = 2.6; for (const sx of [-1, 1]) { roundRect(c, 64 + sx * ex - 15, ey - 10, 30, 20, 6); if (L.shades && expr !== 'ko') { c.fillStyle = '#111'; c.fill(); } c.stroke(); } c.beginPath(); c.moveTo(56, ey - 3); c.lineTo(72, ey - 3); c.stroke(); }
    // 口
    const my = 96;
    if (L.mask && expr !== 'ko') {
      c.fillStyle = '#f4f6f8'; roundRect(c, 38, 72, 52, 38, 12); c.fill(); c.strokeStyle = '#cdd2d8'; c.lineWidth = 1; c.beginPath(); c.moveTo(42, 86); c.lineTo(86, 86); c.moveTo(42, 96); c.lineTo(86, 96); c.stroke();
    } else if (!alien) {
      const lip = p.female ? '#c4515a' : '#8a4b40';
      c.strokeStyle = lip; c.fillStyle = '#5a1f1f'; c.lineWidth = 2.6; c.lineCap = 'round';
      c.beginPath();
      switch (expr) {
        case 'happy': case 'relief': c.moveTo(52, my - 4); c.quadraticCurveTo(64, my + 10, 76, my - 4); c.closePath(); c.fill(); c.fillStyle = '#fff'; c.fillRect(56, my - 4, 16, 3); break;
        case 'angry': case 'glare': c.moveTo(54, my + 3); c.quadraticCurveTo(64, my - 5, 74, my + 3); c.stroke(); break;
        case 'surprised': case 'panic': c.ellipse(64, my, 6, 8, 0, 0, TAU); c.fill(); break;
        case 'distressed': case 'worried': case 'sad': c.moveTo(54, my + 2); c.quadraticCurveTo(59, my - 2, 64, my + 1); c.quadraticCurveTo(69, my + 4, 74, my); c.stroke(); break;
        case 'shifty': c.moveTo(55, my); c.quadraticCurveTo(66, my + 3, 75, my - 4); c.stroke(); break;
        case 'sleep': c.ellipse(64, my, 4, 3, 0, 0, TAU); c.fill(); break;
        case 'pain': c.fillStyle = '#fff'; roundRect(c, 52, my - 5, 24, 9, 3); c.fill(); c.strokeStyle = '#555'; c.lineWidth = 1; c.stroke(); break;
        case 'ko': c.ellipse(64, my, 7, 5, 0, 0, TAU); c.fill(); break;
        case 'sick': c.moveTo(52, my + 2); c.bezierCurveTo(56, my - 4, 60, my + 6, 64, my); c.bezierCurveTo(68, my - 6, 72, my + 4, 76, my - 1); c.stroke(); break;
        case 'dazed': c.moveTo(54, my); c.bezierCurveTo(58, my + 5, 62, my - 5, 66, my); c.bezierCurveTo(70, my + 5, 72, my - 2, 75, my); c.stroke(); break;
        default: c.moveTo(55, my); c.quadraticCurveTo(64, my + 2, 73, my); c.stroke();
      }
      if (!p.female && (p.id % 4 === 1) && !elder) { c.fillStyle = 'rgba(40,30,30,.18)'; for (let i = 0; i < 40; i++) c.fillRect(46 + Math.random() * 36, 100 + Math.random() * 16, 1.5, 1.5); }
    }
    // 汗・涙
    if (expr === 'sick') { c.fillStyle = 'rgba(110,190,110,.28)'; c.beginPath(); c.ellipse(64, 70, 46, 50, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(60,110,60,.5)'; c.lineWidth = 1.5; for (const sx of [-1, 1]) { c.beginPath(); c.arc(64 + sx * ex, ey + 9, 7, 0.2, Math.PI - 0.2); c.stroke(); } }
    if (expr === 'shifty' || expr === 'panic' || expr === 'worried' || expr === 'sick') { c.fillStyle = '#7cc8ff'; c.beginPath(); c.moveTo(98, 34); c.quadraticCurveTo(106, 48, 98, 52); c.quadraticCurveTo(90, 48, 98, 34); c.fill(); }
    if (expr === 'sad' || expr === 'distressed') { c.fillStyle = 'rgba(120,200,255,.8)'; c.fillRect(64 - ex - 1, ey + 6, 2.5, 14); }
    if (expr === 'sleep' && p.type !== 'alien') { c.fillStyle = 'rgba(160,220,255,.7)'; c.beginPath(); c.arc(70, my + 6, 2, 0, TAU); c.fill(); }
    H.face.tex.needsUpdate = true;
  }
  function shadeHair(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (r + g + b) / 3 > 150 ? 0.7 : 0.8;
    return `rgb(${(r * f) | 0},${(g * f) | 0},${(b * f) | 0})`;
  }

  // 吹き出し・ラベル
  function makeSpriteText(text, opts) {
    opts = opts || {};
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.font = 'bold 44px ' + FONT;
    const w = Math.min(500, ctx.measureText(text).width + 44);
    const bg = opts.bg || 'rgba(255,255,255,.95)', fg = opts.fg || '#222';
    ctx.fillStyle = bg; roundRect(ctx, (512 - w) / 2, 10, w, 84, 30); ctx.fill();
    if (!opts.noTail) { ctx.beginPath(); ctx.moveTo(240, 92); ctx.lineTo(256, 118); ctx.lineTo(272, 92); ctx.fill(); }
    if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 5; roundRect(ctx, (512 - w) / 2, 10, w, 84, 30); ctx.stroke(); }
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = 44; while (ctx.measureText(text).width > 470 && fs > 20) { fs -= 2; ctx.font = 'bold ' + fs + 'px ' + FONT; }
    ctx.fillText(text, 256, 53);
    const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding;
    const s = new T3.Sprite(new T3.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    s.scale.set(0.8, 0.2, 1); s.renderOrder = 10;
    return s;
  }

  // ================================================================ 姿勢
  const lerp = (a, b, k) => a + (b - a) * k;
  function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }
  function poseHuman(H, g, dt, now) {
    const p = H.p, h = H.h, A = H.ang;
    const tgt = { pelvisY: H.legLen, lean: 0, hy: 0, hp: 0, hr: 0, shLx: 0.04, shLz: -0.08, elL: -0.12, shRx: 0.04, shRz: 0.08, elR: -0.12, hipL: 0, kneeL: 0, hipR: 0, kneeR: 0, rootTilt: 0, yOff: 0, splay: 0 };
    let faceRy = p.ry;
    const st = p.state;
    const ch = g.chikan;
    const pl = g.player;
    const seated = st === 'seated';
    let anim = p.anim, idle = p.idle;
    H.hold = null; H.bagUp = false; // 手に持つ物・膝のかばん（このあとのポーズで決める）
    if (seated) {
      tgt.pelvisY = 0.47; tgt.hipL = tgt.hipR = -1.42; tgt.kneeL = tgt.kneeR = 1.42; tgt.lean = -0.06;
      tgt.shLx = tgt.shRx = -0.45; tgt.elL = tgt.elR = -0.95;
      // 降りる合図を見た目で：荷物をまとめる（かばんを膝に・持ち手をにぎる）・しまう・フェイント・浅く座り直す・そわそわ・ハッと起きる
      const holdIdle = HOLD_KINDS[idle] && anim === 'none' && p.type !== 'drunk' ? idle : null;
      if (p.packing && !H.prevPack && holdIdle && !p.feintNow) { H.stowT = 0.9; H.stowKind = holdIdle; } // スマホや本をしまう
      H.prevPack = !!p.packing;
      if (H.stowT > 0) H.stowT -= dt;
      if (p.sleep) { tgt.hp = 0.6; tgt.hr = (p.id % 2 ? 0.32 : -0.32) + Math.sin(now * 0.6 + p.id) * 0.04; tgt.lean = 0.12; }
      else if (p.packing) {
        H.bagUp = true;
        tgt.shLx = tgt.shRx = 0; tgt.elL = tgt.elR = -1.85; tgt.shLz = 0.14; tgt.shRz = -0.14; tgt.lean = 0.1; tgt.hp = 0.05; // 両手でかばんの持ち手
        if (p.feintNow) { tgt.shRx = -0.45; tgt.elR = -1.7; tgt.shRz = -0.15; tgt.hp = 0.42; H.hold = { kind: HOLD_KINDS[idle] ? idle : 'phone', hand: 'R' }; } // フェイント：かばんは膝に、でも目はスマホ
        else if (H.stowT > 0) { tgt.shRx = 0.3; tgt.shRz = -0.4; tgt.elR = -0.45; H.hold = { kind: H.stowKind, hand: 'R', scale: Math.max(0.15, H.stowT / 0.9) }; } // しまう
      }
      else if (anim === 'none' && idle !== 'none' && p.type !== 'drunk') { applyIdle(tgt, idle); if (holdIdle) H.hold = { kind: idle, hand: idle === 'makeup' ? 'L' : 'B' }; }
      // 浅く座り直す（降りる駅に着く直前）
      const rem = p.dest - SW.nextStation(g);
      if (!p.sleep && rem <= 0 && g.phase === 'travel' && SW.C.T_TRAVEL - g.phaseT < 4.5 && !p.feintNow) { tgt.lean = 0.3; tgt.kneeL = tgt.kneeR = 1.75; tgt.hp = Math.min(tgt.hp, 0); }
      // そわそわ（何回も掲示板を見た人）
      if (!p.sleep && p.looks && p.looks.filter((t) => g.t - t < 25).length >= 2) { tgt.kneeL += Math.max(0, Math.sin(now * 15 + p.id)) * 0.14; if (anim === 'none' && !p.feintNow) tgt.hy += Math.sin(now * 0.9 + p.id) * 0.35; }
      // ハッと起きて、うしろの窓の外（駅名）を見る
      if (!p.sleep && p.expr === 'sleepy' && p.exprT > 0) { tgt.hy = Math.sin(now * 1.4 + p.id) * 1.15; tgt.hp = -0.08; }
      if (p.role === 'hog' && p.hogKind !== 'bag') { tgt.splay = 0.5; tgt.lean = -0.22; tgt.shLz = 0.9; tgt.shLx = -0.2; tgt.elL = -0.3; }
      if (p.role === 'emperor') { tgt.splay = 0.35; tgt.lean = -0.18; tgt.shLz = 0.5; tgt.shRz = -0.5; }
    } else if (st === 'walk' || st === 'exit') {
      const ph = p.walkPhase;
      tgt.hipL = Math.sin(ph) * 0.45; tgt.hipR = -Math.sin(ph) * 0.45;
      tgt.kneeL = Math.max(0, Math.sin(ph + 1.6)) * 0.7; tgt.kneeR = Math.max(0, -Math.sin(ph + 1.6)) * 0.7;
      tgt.shLx = -Math.sin(ph) * 0.35; tgt.shRx = Math.sin(ph) * 0.35; tgt.elL = tgt.elR = -0.35;
      tgt.lean = p.speed > 2 ? 0.2 : 0.06; tgt.yOff = Math.abs(Math.sin(ph)) * 0.02;
    } else if (st === 'ko') {
      tgt.rootTilt = -Math.PI / 2; tgt.yOff = 0.13; tgt.shLz = -1.3; tgt.shRz = 1.3; tgt.hr = 0.4;
    } else if (st === 'fight' && (ch || p.bfs || p.brute)) {
      const fs = p.bfs || (ch ? ch.fstate : 'idle'), ft = p.bfs ? (p.bft || 0) : ch ? ch.ft : 0;
      tgt.shLx = tgt.shRx = -1.1; tgt.elL = tgt.elR = -2.05; tgt.lean = 0.08; tgt.hipL = -0.25; tgt.kneeL = 0.35; tgt.hipR = 0.15;
      if (fs === 'windup') { tgt.shRx = -0.15; tgt.shRz = 0.55; tgt.elR = -2.3; tgt.lean = -0.12; }
      if (fs === 'recover' && ft > 0.4) { tgt.shRx = -1.55; tgt.shRz = 0; tgt.elR = -0.1; tgt.lean = 0.22; }
      if (p.stunned > 0) tgt.lean = -0.3;
      if (p.parryT > 0) { tgt.lean = -0.38 + Math.sin(now * 9) * 0.12; tgt.hr = Math.sin(now * 7) * 0.35; tgt.shLx = tgt.shRx = -0.4; tgt.shLz = 0.9; tgt.shRz = -0.9; tgt.elL = tgt.elR = -0.3; } // 🛡 パリィでよろめく（腕がひらく）
      faceRy = p.ry;
    } else {
      // 立っている
      const sway = Math.sin(now * 1.3 + p.id) * 0.02;
      tgt.lean = sway;
      const slot = p.slot >= 0 ? g.slots[p.slot] : null;
      if (p.leaving) faceRy = (g.phase === 'stop' ? g.doorSide : (p.z >= 0 ? 1 : -1)) > 0 ? 0 : Math.PI;
      else if (slot && slot.kind === 'front') faceRy = slot.z > 0 ? 0 : Math.PI;
      else if (slot && slot.kind === 'mid') faceRy = p.id % 2 ? 0 : Math.PI;
      else if (slot && slot.kind === 'door') faceRy = slot.side > 0 ? Math.PI : 0;
      if (p.role === 'stare') faceRy = Math.atan2(pl.x - p.x, pl.z - p.z); // 👀 じっと見てくる人は、いつもこっちを向く
      else if (p.targetPlayer && pl.seat >= 0) { const s = g.seats[pl.seat]; faceRy = s.side > 0 ? 0 : Math.PI; }
      if (p.role === 'victim') { tgt.shLx = tgt.shRx = -0.35; tgt.elL = tgt.elR = -1.9; tgt.shLz = 0.25; tgt.shRz = -0.25; tgt.hp = 0.35; tgt.lean = -0.04; }
      else if (p.role === 'chikan' && ch && ch.stage !== 'fight') { // 絡み屋：相手のほうを向いて、指をさしながら話しかける
        const v = g.people.find((q) => q.id === ch.victimId); if (v) faceRy = Math.atan2(v.x - p.x, v.z - p.z);
        tgt.lean = 0.12; tgt.shRx = -1.35; tgt.shRz = 0.1; tgt.elR = -0.25 + Math.sin(now * 5 + p.id) * 0.3; tgt.hp = -0.05; tgt.hr = Math.sin(now * 2 + p.id) * 0.15; }
      else if (H.strap && anim === 'none' && idle !== 'map' && idle !== 'game') { tgt.shRx = -2.85; tgt.shRz = 0.12; tgt.elR = -0.25; if (idle === 'phone' || idle === 'book') { tgt.shLx = -0.45; tgt.elL = -1.65; tgt.hp = 0.4; H.hold = { kind: idle, hand: 'L' }; } }
      else if (anim === 'none') { applyIdle(tgt, idle); if (HOLD_KINDS[idle] && p.type !== 'drunk') H.hold = { kind: idle, hand: idle === 'makeup' ? 'L' : 'B' }; }
      if (p.priority && p.targetPlayer) { tgt.lean = 0.12; tgt.hp = 0.15; }
      if (anim === 'reach') { tgt.shRx = -0.75; tgt.shRz = 0.25; tgt.elR = -0.25; tgt.lean = 0.14; tgt.hp = 0.35; tgt.hy = 0.25; faceRy = p.ry; }
      if (p.role === 'thief' && p.pickT > 0) { tgt.lean = 0.55; tgt.hp = 0.5; tgt.shRx = tgt.shLx = -0.9; tgt.elR = tgt.elL = -0.3; tgt.hipL = tgt.hipR = -0.3; tgt.kneeL = tgt.kneeR = 0.5; }
      if (p.type === 'elderly' && !H.strap) tgt.lean += 0.12;
    }
    if (H.disg && !seated) { tgt.lean += 0.26; tgt.hp -= 0.12; tgt.shRx = -0.38 + (st === 'walk' ? Math.sin(p.walkPhase) * 0.12 : 0); tgt.elR = -0.08; tgt.kneeL += 0.12; tgt.kneeR += 0.12; } // 👴 変装：腰を曲げて、右手で杖をつく
    if (st === 'walk' || st === 'exit' || st === 'stand') { /* 向きはそのまま */ }
    // 掲示板チラ見・時計
    if (!seated || !p.sleep) {
      if (anim === 'board' && st !== 'ko') {
        const side = seated ? -Math.sign(p.z || 1) : (faceRy === 0 ? 1 : -1);
        let bx = SW.DOORS[0]; for (const d of SW.DOORS) if (Math.abs(d - p.x) < Math.abs(bx - p.x)) bx = d;
        const dx = bx - p.x, dz = side * 1.42 - p.z, dy = 2.05 - (seated ? 1.15 : h * 0.93);
        const yaw = angDiff(H.ry, Math.atan2(dx, dz));
        tgt.hy = Math.max(-1.3, Math.min(1.3, yaw)); tgt.hp = -Math.atan2(dy, Math.hypot(dx, dz)); tgt.hr = 0;
        H.lookUp = true;
      } else H.lookUp = false;
      if (anim === 'watch') { tgt.shLx = -0.75; tgt.shLz = 0.45; tgt.elL = -1.75; tgt.hp = 0.55; tgt.hy = -0.35; }
    }
    // 怒り・にらむ人はプレイヤーを見る
    if ((p.expr === 'angry' || p.expr === 'glare' || p.bubble) && st !== 'ko' && !p.sleep && anim !== 'board' && !(p.role === 'chikan' && ch && ch.stage !== 'fight')) { // 絡み屋は相手を見たまま
      const yaw = angDiff(H.ry, Math.atan2(pl.x - p.x, pl.z - p.z));
      if (Math.abs(yaw) < 1.6) { tgt.hy = yaw * 0.8; tgt.hp = 0; }
    }
    if (p.role === 'bx' && p.bxk === 'convict' && !p.bxDone && st !== 'ko' && !seated && anim !== 'board') { // 🚓 挙動不審：キョロキョロ・ちらっと後ろ・足ぶみ
      const ph = Math.floor(now * 1.4 + p.id * 0.37), rn = Math.sin(ph * 12.9898 + p.id * 78.233) * 43758.5453, rr = rn - Math.floor(rn);
      tgt.hy = (rr - 0.5) * 2.4; tgt.hp = rr > 0.8 ? -0.25 : 0.12; tgt.hr = 0;
      if (st === 'stand') tgt.kneeL += Math.max(0, Math.sin(now * 13 + p.id)) * 0.16;
    }
    if (H.costume) costumePose(H, p, tgt, now, g);
    // 補間
    const k = Math.min(1, dt * (st === 'fight' || H.flipFast ? 14 : 7));
    for (const key in tgt) A[key] = lerp(A[key], tgt[key], key === 'rootTilt' ? Math.min(1, dt * 4) : k);
    H.ry += angDiff(H.ry, faceRy) * Math.min(1, dt * (st === 'walk' || st === 'exit' || st === 'fight' ? 10 : 4));
    // 反映
    H.root.position.set(p.x, A.yOff, p.z);
    H.root.rotation.set(A.rootTilt, H.ry, 0, 'YXZ');
    H.pelvis.position.y = A.pelvisY;
    H.legL.hp.position.y = H.legR.hp.position.y = A.pelvisY;
    H.torso.rotation.x = A.lean;
    H.head.rotation.set(A.hp, A.hy, A.hr, 'YXZ');
    H.armL.sh.rotation.set(A.shLx, 0, A.shLz); H.armL.el.rotation.x = A.elL;
    H.armR.sh.rotation.set(A.shRx, 0, A.shRz); H.armR.el.rotation.x = A.elR;
    H.legL.hp.rotation.set(A.hipL, 0, -A.splay, 'YXZ'); H.legL.kn.rotation.x = A.kneeL;
    H.legR.hp.rotation.set(A.hipR, 0, A.splay, 'YXZ'); H.legR.kn.rotation.x = A.kneeR;
    placeHeld(H, seated);
    // 持ち物
    if (H.bag) {
      if (seated) H.bag.position.set(0, H.bagUp ? 0.64 : 0.6, H.bagUp ? 0.26 : 0.22), H.bag.rotation.set(0, 0, 0);
      else H.bag.position.set(-h * 0.13, h * 0.47, 0.02), H.bag.rotation.set(0, Math.PI / 2, 0);
    }
    if (H.crutch) H.crutch.position.set(h * 0.17, 0.6, 0.12);
    if (H.suitcase) { if (seated) H.suitcase.position.set(0, 0.28, 0.75); else H.suitcase.position.set(h * 0.2, 0.28, 0.1); }
    if (H.costume) costumeAfter(H, p);
  }
  // 手に持つ物（スマホ・単語帳・ゲーム機・鏡）と、荷物をまとめるときの膝のかばん。必要になったときに作る
  const HOLD_KINDS = { phone: 1, book: 1, game: 1, makeup: 1 };
  const _hv1 = new T3.Vector3(), _hv2 = new T3.Vector3();
  function heldMesh(H, kind) {
    H.props = H.props || {};
    if (H.props[kind]) return H.props[kind];
    const g = new T3.Group(), dark = lam('#1d1f26');
    if (kind === 'phone') { g.add(new T3.Mesh(box(0.075, 0.14, 0.012), dark)); const sc = new T3.Mesh(box(0.064, 0.122, 0.002), new T3.MeshBasicMaterial({ color: '#8fd3ff' })); sc.position.z = 0.007; g.add(sc); }
    else if (kind === 'book') { const cols = ['#d6453d', '#2f6fb8', '#f2c230', '#3c9a5f']; g.add(new T3.Mesh(box(0.11, 0.16, 0.035), lam(cols[H.p.id % 4]))); const pg = new T3.Mesh(box(0.1, 0.15, 0.002), lam('#fafafa')); pg.position.z = 0.019; g.add(pg); }
    else if (kind === 'game') { g.add(new T3.Mesh(box(0.19, 0.085, 0.022), lam('#3a3d48'))); const sc = new T3.Mesh(box(0.09, 0.06, 0.002), new T3.MeshBasicMaterial({ color: '#b9f5a8' })); sc.position.z = 0.012; g.add(sc); for (const [x, c] of [[-0.07, '#e04848'], [0.07, '#4878e0']]) { const b = new T3.Mesh(box(0.02, 0.02, 0.006), lam(c)); b.position.set(x, 0, 0.013); g.add(b); } }
    else if (kind === 'makeup') { const m = new T3.Mesh(new T3.CylinderGeometry(0.05, 0.05, 0.012, 16), lam('#e8b7c8')); m.rotation.x = Math.PI / 2; g.add(m); const gl = new T3.Mesh(new T3.CircleGeometry(0.043, 16), new T3.MeshBasicMaterial({ color: '#dff1ff' })); gl.position.z = 0.007; g.add(gl); }
    else if (kind === 'lapbag') { g.add(new T3.Mesh(box(0.3, 0.22, 0.09), lam(['#5b3a26', '#222', '#6b6f7a', '#7a2f3a'][H.p.id % 4]))); const hd = new T3.Mesh(new T3.TorusGeometry(0.06, 0.008, 4, 10, Math.PI), lam('#222')); hd.position.y = 0.11; g.add(hd); }
    g.visible = false; H.root.add(g); H.props[kind] = g;
    return g;
  }
  function placeHeld(H, seated) {
    if (H.props) for (const k in H.props) H.props[k].visible = false;
    if (H.peng || H.capy || H.zou) return; // ペンギン・カピバラ・子ゾウはスマホやかばんを持たない（ペンギンの頭の横にスマホが浮いていた）
    if (H.bagUp && seated && !H.bag) { const b = heldMesh(H, 'lapbag'); b.visible = true; b.position.set(0, 0.64, 0.26); b.rotation.set(0, 0, 0); }
    const hd = H.hold; if (!hd) return;
    const m = heldMesh(H, hd.kind);
    H.root.updateMatrixWorld(true);
    if (hd.hand === 'B') { H.armL.hand.getWorldPosition(_hv1); H.armR.hand.getWorldPosition(_hv2); _hv1.add(_hv2).multiplyScalar(0.5); }
    else (hd.hand === 'L' ? H.armL : H.armR).hand.getWorldPosition(_hv1);
    H.root.worldToLocal(_hv1);
    m.position.copy(_hv1); m.position.z += 0.02;
    m.rotation.set(hd.kind === 'game' ? -1.0 : hd.kind === 'makeup' ? 0.2 : -0.75, hd.kind === 'makeup' ? Math.PI : 0, 0); // 鏡は自分の顔に向ける
    m.scale.setScalar((hd.scale || 1) * (hd.kind === 'makeup' ? 1.4 : 1));
    m.visible = true;
  }
  function applyIdle(t, idle) {
    if (idle === 'phone' || idle === 'book' || idle === 'game') { t.shLx = -0.45; t.elL = -1.7; t.shRx = -0.45; t.elR = -1.7; t.shLz = 0.15; t.shRz = -0.15; t.hp = idle === 'game' ? 0.55 : 0.42; }
    else if (idle === 'map') { t.shLx = t.shRx = -0.65; t.elL = t.elR = -1.3; t.shLz = -0.15; t.shRz = 0.15; t.hp = 0.3; }
    else if (idle === 'call') { t.shRx = -0.55; t.shRz = 0.45; t.elR = -2.45; t.hy = -0.2; t.hr = 0.12; }
    else if (idle === 'makeup') { t.shRx = -0.95; t.shRz = 0.15; t.elR = -2.35; t.shLx = -0.6; t.elL = -1.55; t.hp = 0.08; }
  }

  // 表情
  function faceState(H, g, now) {
    const p = H.p, pl = g.player;
    let expr = p.expr;
    if (expr === 'neutral') {
      if (p.sleep && p.state === 'seated') expr = 'sleep';
      else if (p.type === 'yankee' || p.type === 'henchman' || p.type === 'emperor') expr = 'glare';
      else if (p.type === 'sick' && p.role !== 'faked') expr = 'sick';
      else if (p.role === 'caller') expr = 'happy';
      else if (p.priority && p.targetPlayer && pl.seat >= 0) expr = 'worried';
      else if (p.type === 'drunk') expr = 'sleepy';
    }
    const blink = p.blink < 0 && expr !== 'sleep';
    let lx = 0, ly = 0;
    if (H.lookUp) { ly = -1; lx = 0; }
    else if (expr === 'shifty') { lx = Math.sin(now * 4 + p.id) > 0 ? 1 : -1; }
    else if (p.idle === 'phone' || p.idle === 'book' || p.idle === 'game' || p.anim === 'watch') ly = 0.8;
    else { lx = Math.round(Math.sin(now * 0.3 + p.id * 1.7) * 1.2) * 0.6; }
    const key = expr + (blink ? 'b' : '') + lx + ',' + ly;
    if (key !== H.faceKey) { H.faceKey = key; drawFace(H, expr, blink, lx, ly); }
  }

  // ================================================================ 世界の同期
  const humans = new Map();
  const itemMeshes = new Map();
  // 🦾 マジックハンドのアニメーション（見た目だけ・2026-12-20・本人）：手もとから、じゃばらのマジックハンドがシャキーンと伸びて、
  //   先のつめでつかんで、物ごと手もとへもどってくる。伸びる 0〜0.3 秒・つかむ 〜0.42 秒・もどる 〜0.75 秒
  const handFly = [], HAND_T = [0.3, 0.42, 0.75];
  function makeGrabber() {
    const g = new T3.Group(), lat = new T3.Group(); g.add(lat); // lat：じゃばら（z の 0〜1 に作って、z の大きさで伸び縮み）
    const red = lam('#e0352b'), yel = lam('#f5c518'), gray = lam('#c8ccd2'), N = 10, W = 0.045;
    for (let i = 0; i < N; i++) for (const sx of [-1, 1]) { // X の形を、はしどうしがつながるようにならべる（z だけ伸ばすと、X がつぶれて伸びて見える）
      const bar = new T3.Mesh(box(0.012, 0.012, Math.hypot(2 * W, 1 / N)), sx > 0 ? red : yel); bar.position.set(0, 0, (i + 0.5) / N); bar.rotation.y = sx * Math.atan2(2 * W, 1 / N); lat.add(bar);
      if (sx > 0) for (const px of [-W, W]) { const pin = new T3.Mesh(USPH, gray); pin.scale.set(0.012, 0.012, 0.012 / N); pin.position.set(px, 0, (i + (px > 0 ? 1 : 0)) / N); lat.add(pin); } // つなぎ目のピン
    }
    const tip = new T3.Group(); g.add(tip); // 先のつめ（伸び縮みしない）
    const base = new T3.Mesh(new T3.CylinderGeometry(0.03, 0.03, 0.03, 10), red); base.rotation.x = Math.PI / 2; tip.add(base);
    const claws = [];
    for (const sx of [-1, 1]) { const c = new T3.Group(); c.position.x = sx * 0.025; tip.add(c); const f = new T3.Mesh(box(0.012, 0.02, 0.08), gray); f.position.z = 0.04; c.add(f); const k = new T3.Mesh(box(0.025, 0.02, 0.012), gray); k.position.set(-sx * 0.01, 0, 0.078); c.add(k); claws.push([c, sx]); }
    const grip = new T3.Mesh(box(0.035, 0.09, 0.035), yel); grip.position.set(0, -0.04, -0.03); g.add(grip); // 手で持つ所
    g.userData = { lat, tip, claws };
    return g;
  }
  const ITEM_GEO = {
    wallet: [box(0.11, 0.025, 0.08), '#6b3f22'], phone: [box(0.075, 0.012, 0.15), '#111'], pass: [box(0.09, 0.006, 0.06), '#3ba0e0'],
    hanky: [box(0.14, 0.01, 0.14), '#f39ac0'],
    // 🥕 商店街前の野菜（2026-12-20）
    daikon: [new T3.CylinderGeometry(0.04, 0.015, 0.34, 8), '#f4f1e6'], carrot: [new T3.ConeGeometry(0.035, 0.2, 8), '#ee7a1f'], cabbage: [new T3.SphereGeometry(0.1, 10, 8), '#8fcf5a'], tomato: [new T3.SphereGeometry(0.05, 10, 8), '#e0352b'],
    negi: [new T3.CylinderGeometry(0.018, 0.018, 0.45, 6), '#f2f2e8'], potato: [new T3.SphereGeometry(0.05, 8, 6), '#b08a52'], eggplant: [new T3.CapsuleGeometry ? new T3.CapsuleGeometry(0.035, 0.1, 4, 8) : new T3.CylinderGeometry(0.035, 0.035, 0.15, 8), '#4b2a63'], pumpkin: [new T3.SphereGeometry(0.11, 10, 8), '#2f5a32'], umbrella: [new T3.CylinderGeometry(0.04, 0.012, 0.78, 8), '#1f3a6b'], teeth: [new T3.TorusGeometry(0.045, 0.018, 6, 12, Math.PI), '#f5f0e8'], scroll: [new T3.CylinderGeometry(0.03, 0.03, 0.2, 10), '#d9c08a'],
  };
  function makeItemMesh(key) {
    const [geo, col] = ITEM_GEO[key] || ITEM_GEO.wallet;
    const g = new T3.Group();
    const m = new T3.Mesh(geo, lam(col)); g.add(m);
    if (key === 'teeth') { m.rotation.x = -Math.PI / 2; const gum = new T3.Mesh(new T3.TorusGeometry(0.045, 0.012, 6, 12, Math.PI), lam('#e57a8a')); gum.rotation.x = -Math.PI / 2; gum.position.y = 0.012; g.add(gum); }
    if (key === 'scroll' || key === 'umbrella' || key === 'daikon' || key === 'carrot' || key === 'negi' || key === 'eggplant') m.rotation.z = Math.PI / 2;
    if (key === 'potato') m.scale.set(1.3, 0.8, 1);
    if (key === 'pumpkin') m.scale.set(1, 0.75, 1);
    if (key === 'daikon' || key === 'carrot' || key === 'negi') { const lf = new T3.Mesh(new T3.ConeGeometry(0.04, 0.16, 6), lam('#3f9a3a')); lf.rotation.z = -Math.PI / 2; lf.position.x = key === 'negi' ? 0.3 : key === 'daikon' ? 0.24 : 0.16; g.add(lf); }
    if (key === 'tomato' || key === 'eggplant') { const hb = new T3.Mesh(new T3.ConeGeometry(0.03, 0.03, 6), lam('#2f7a2a')); hb.position.set(key === 'eggplant' ? 0.09 : 0, key === 'eggplant' ? 0 : 0.05, 0); if (key === 'eggplant') hb.rotation.z = -Math.PI / 2; g.add(hb); }
    if (SW.isVeg({ key })) g.userData.veg = key === 'cabbage' ? 0.1 : key === 'pumpkin' ? 0.08 : key === 'tomato' || key === 'potato' ? 0.045 : 0.035;
    if (key === 'umbrella') { const hd = new T3.Mesh(new T3.TorusGeometry(0.05, 0.012, 6, 10, Math.PI), lam('#6b4a2b')); hd.position.x = 0.4; hd.rotation.z = Math.PI / 2; g.add(hd); } // ☂ 柄
    if (key === 'phone') { const sc = new T3.Mesh(new T3.PlaneGeometry(0.065, 0.13), new T3.MeshBasicMaterial({ color: '#5ab0ff' })); sc.rotation.x = -Math.PI / 2; sc.position.y = 0.007; g.add(sc); }
    const sp = makeSpriteText('✨', { bg: 'rgba(0,0,0,0)', fg: '#ffe680', noTail: true }); sp.scale.set(0.5, 0.125, 1); sp.position.y = 0.18; g.add(sp); g.userData.spark = sp;
    return g;
  }
  // 駅員と駆け込み客（ホーム）
  function fakePerson(id, opts) {
    return Object.assign({ id, type: 'staff', female: 0, h: 1.72, x: 0, z: 0, ry: 0, state: 'stand', look: { top: '#1d2b4f', bottom: '#1d2b4f', skin: '#e8b88f', hair: '#1d1612', hairStyle: 'short', glasses: false, mask: false, bag: false, tie: '#8a2a2a', topName: '紺' }, expr: 'neutral', blink: 1, idle: 'none', anim: 'none', sleep: 0, slot: -1, walkPhase: 0, speed: 1 }, opts || {});
  }
  const staffH = buildHuman(fakePerson(-1));
  { const cap = new T3.Mesh(new T3.CylinderGeometry(1.05, 1.08, 0.5, 16), lam('#1d2b4f')); cap.position.y = 0.75; staffH.headMesh.add(cap); const bill = new T3.Mesh(box(1.6, 0.08, 0.9), lam('#111')); bill.position.set(0, 0.55, 0.7); staffH.headMesh.add(bill); }
  staffH.root.visible = false;
  const runnerH = buildHuman(fakePerson(-2, { look: { top: '#2f5fae', bottom: '#1b1b1d', skin: '#f1c9a5', hair: '#2b2018', hairStyle: 'side', tie: '#2a3f8a', bag: true, topName: '青' }, state: 'walk', speed: 3 }));
  runnerH.root.visible = false;

  // 一人称の手
  const hands = new T3.Group(); camera.add(hands);
  const handSkin = lam('#efc39b'), sleeve = lam('#3a3f4a');
  function mkFPArm(sx) {
    const g = new T3.Group();
    const sl = new T3.Mesh(UCAP, sleeve); sl.scale.set(0.09, 0.2, 0.09); sl.rotation.x = Math.PI / 2; sl.position.z = 0.15; g.add(sl);
    const fist = new T3.Mesh(USPH, handSkin); fist.scale.set(0.05, 0.045, 0.055); fist.position.z = -0.06; g.add(fist);
    g.position.set(sx * 0.22, -0.3, -0.45); hands.add(g);
    return g;
  }
  const fpR = mkFPArm(1), fpL = mkFPArm(-1);
  // ☂ 傘（剣のように振る・2026-12-15・本人）。手で持つ所が原点、+y の向きに伸びる
  function makeUmb() {
    const g = new T3.Group(), cloth = lam('#1f3a6b');
    const sh = new T3.Mesh(new T3.CylinderGeometry(0.016, 0.042, 0.62, 8), cloth); sh.position.y = 0.36; g.add(sh);
    const tip = new T3.Mesh(new T3.CylinderGeometry(0.006, 0.01, 0.12, 6), lam('#c9c9c9')); tip.position.y = 0.73; g.add(tip);
    const grip = new T3.Mesh(new T3.CylinderGeometry(0.016, 0.016, 0.12, 6), lam('#6b4a2b')); grip.position.y = 0.0; g.add(grip);
    const hook = new T3.Mesh(new T3.TorusGeometry(0.04, 0.014, 6, 10, Math.PI), lam('#6b4a2b')); hook.position.set(0.04, -0.06, 0); hook.rotation.z = Math.PI; g.add(hook);
    return g;
  }
  const umbFP = new T3.Group(); hands.add(umbFP); umbFP.visible = false; umbFP.scale.setScalar(0.6);
  { umbFP.add(makeUmb()); const fist = new T3.Mesh(USPH, handSkin); fist.scale.set(0.05, 0.05, 0.055); umbFP.add(fist); }
  // ほかの人（自分の 3 人称も）の右手に傘を持たせて、振るときは上から斜めに振り下ろす
  function umbPose(H, b) {
    const on = !!(b && b.carrying && b.carrying.weapon && b.seat < 0);
    if (on && !H.umb) { H.umb = makeUmb(); H.umb.position.y = -H.h * 0.155; H.umb.rotation.x = Math.PI; H.armR.el.add(H.umb); }
    if (H.umb) H.umb.visible = on;
    if (on && b.punchAnim > 0) { const s = 1 - b.punchAnim / 0.3; H.armR.sh.rotation.set(-2.7 + s * 2.0, 0, 0.6 - s * 1.3); H.armR.el.rotation.x = -0.2; }
    else if (on) { H.armR.sh.rotation.set(-0.5, 0, 0.1); H.armR.el.rotation.x = -0.9; } // 構え：少し前に向ける
  }
  // 👴 変装中の 1 人称：右下に杖を持った手（2026-12-01・本人）
  const caneFP = new T3.Group(); hands.add(caneFP); caneFP.visible = false;
  { const wood = lam('#6b4a2b'), st = new T3.Mesh(new T3.CylinderGeometry(0.012, 0.012, 0.7, 6), wood); st.position.y = -0.32; caneFP.add(st);
    const cr = new T3.Mesh(new T3.CylinderGeometry(0.012, 0.012, 0.09, 6), wood); cr.rotation.x = Math.PI / 2; cr.position.set(0, 0.02, -0.04); caneFP.add(cr);
    const fist = new T3.Mesh(USPH, lam('#e9c3a3')); fist.scale.set(0.045, 0.04, 0.05); caneFP.add(fist);
    const sl = new T3.Mesh(UCAP, lam('#8b7d6b')); sl.scale.set(0.08, 0.18, 0.08); sl.rotation.x = Math.PI / 2 - 0.5; sl.position.set(0, -0.06, 0.15); caneFP.add(sl);
    caneFP.position.set(0.2, -0.26, -0.42); caneFP.rotation.set(0.25, 0, -0.12); }
  let fpItem = null, fpItemKey = '';

  // ビーム
  const beams = [];
  function addBeam(from, to) {
    const dir = new T3.Vector3().subVectors(to, from); const len = dir.length();
    const m = new T3.Mesh(new T3.CylinderGeometry(0.03, 0.06, len, 8, 1, true), new T3.MeshBasicMaterial({ color: '#ff4fd8', transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.copy(from).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), dir.normalize());
    scene.add(m); beams.push({ m, t: 0.6 });
  }

  // 列車の速度と景色
  const VMAX = 14;
  let trainPos = 0, lastSignStation = -1;
  function trainSpeed(g) {
    if (g.phase !== 'travel') return 0;
    const t = g.phaseT, T = SW.C.T_TRAVEL;
    if (t < 6) return VMAX * t / 6;
    if (t > T - 6) return VMAX * (T - t) / 6;
    return VMAX;
  }
  function updateWorld(g, dt, now) {
    // 乗客
    const alive = new Set();
    for (const p of g.people) {
      alive.add(p.id);
      let H = humans.get(p.id);
      if (H && H.costume !== costumeOf(p)) { disposeHuman(H); humans.delete(p.id); H = null; } // 衣装が変わった（忍者を見破った など）
      if (!H) { H = buildHuman(p); H.ry = p.ry; humans.set(p.id, H); }
      H.p = p;
      poseHuman(H, g, dt, now);
      const d = Math.hypot(p.x - g.player.x, p.z - g.player.z);
      if (d < 11) faceState(H, g, now);
      // 吹き出し
      const btxt = p.bubble && d < 10 ? p.bubble : '';
      if (btxt !== H.bubbleKey) {
        H.bubbleKey = btxt;
        if (H.bubble) { scene.remove(H.bubble); H.bubble.material.map.dispose(); H.bubble.material.dispose(); H.bubble = null; }
        if (btxt) { H.bubble = makeSpriteText(btxt); scene.add(H.bubble); }
      }
      const hy = SW._internal.headY(p);
      if (H.bubble) H.bubble.position.set(p.x, hy + 0.32, p.z);
      // メガネのラベル
      let ltxt = '';
      if (g.player.buffs.glasses > 0 && p.state !== 'ko' && d < 12) {
        const rem = p.dest - SW.nextStation(g);
        if (p.undercover) ltxt = '👮 変装した駅員';
        else if (p.sleep && p.oversleep) ltxt = '💤 寝過ごしそう…';
        else if (p.state === 'exit' || p.leaving) ltxt = '🚪 降りる';
        else ltxt = rem <= 0 ? '次で降りる！' : 'あと' + (rem + 1) + '駅';
        if (p.type === 'alien') ltxt = '👽 宇宙人';
        if (p.role === 'suri') ltxt = '🕵 スリ';
        if (p.fake && p.role !== 'faked') ltxt = '🤥 仮病';
      }
      if (!ltxt && g.boss && g.boss.key === 'reien' && p.expr === 'dazed' && p.state !== 'ko' && d < 14) ltxt = '👻 取りつかれている'; // 幽霊の駅：取りつかれた人に札（メガネなしでも・2026-12-18・アンケート）
      if (ltxt !== H.labelKey) {
        H.labelKey = ltxt;
        if (H.label) { scene.remove(H.label); H.label.material.map.dispose(); H.label.material.dispose(); H.label = null; }
        if (ltxt) {
          const rem = p.dest - SW.nextStation(g);
          const col = ltxt.startsWith('👻') ? '#8e44ad' : rem <= 0 ? '#ff4d4d' : rem === 1 ? '#ff9f2e' : rem === 2 ? '#e6c229' : '#5aa9ff';
          H.label = makeSpriteText(ltxt, { bg: col, fg: '#fff', noTail: true }); H.label.scale.set(0.5, 0.125, 1); scene.add(H.label);
        }
      }
      if (H.label) H.label.position.set(p.x, hy + (H.bubble ? 0.5 : 0.3), p.z);
    }
    for (const [id, H] of humans) if (!alive.has(id)) { disposeHuman(H); humans.delete(id); }
    // 落とし物
    const ids = new Set();
    for (const it of g.items) {
      ids.add(it.id);
      let m = itemMeshes.get(it.id);
      if (!m) { m = makeItemMesh(it.key); scene.add(m); itemMeshes.set(it.id, m); }
      const ft = it.dropT != null ? (g.t - it.dropT) / (it.fly || 0.4) : 1, pl0 = g.player; // 置いたとき：手もとから見ている所へ、ふわっと投げる（0.4 秒）
      if (ft >= 0 && ft < 1 && it.dropBy === g.pi) { if (!m.userData.from) m.userData.from = [pl0.x, pl0.z]; const [x0, z0] = m.userData.from; m.position.set(x0 + (it.x - x0) * ft, 0.02 + 1.1 * (1 - ft) + (it.fly ? 0.25 + it.fly * 1.2 : 0.5) * Math.sin(Math.PI * ft), z0 + (it.z - z0) * ft); m.rotation.y = it.id + ft * 6; }
      else if (m.userData.veg) { const ox = m.position.x, oz = m.position.z; m.position.set(it.x, m.userData.veg, it.z); const dd = Math.hypot(it.x - ox, it.z - oz); if (dd > 0.001 && dd < 1) m.children[0].rotation.x += dd / m.userData.veg; m.rotation.y = it.id; } // 🥕 転がる野菜
      else { m.userData.from = null; m.position.set(it.x, 0.02, it.z); m.rotation.y = it.id; }
      m.userData.spark.material.opacity = 0.5 + 0.5 * Math.sin(now * 5);
    }
    for (const [id, m] of itemMeshes) if (!ids.has(id)) { scene.remove(m); itemMeshes.delete(id); }
    for (let i = handFly.length - 1; i >= 0; i--) {
      const f = handFly[i]; if (f.t0 == null) f.t0 = now; const el = now - f.t0; // はじめて描くときから数える（描く時計とそろえる）
      if (el >= HAND_T[2] || !(el >= 0)) { scene.remove(f.m); scene.remove(f.h); handFly.splice(i, 1); continue; }
      const from = camera.localToWorld(new T3.Vector3(0.2, -0.24, -0.35)), to = new T3.Vector3(f.x, 0.06, f.z); // 右手から床の物へ
      const full = from.distanceTo(to), U = f.h.userData;
      let k; // 伸びている割合
      if (el < HAND_T[0]) { const u = el / HAND_T[0]; k = 1 - Math.pow(1 - u, 3); } // シャキーン（はじめ速く）
      else if (el < HAND_T[1]) k = 1 + 0.04 * Math.sin((el - HAND_T[0]) / (HAND_T[1] - HAND_T[0]) * Math.PI); // つかむ（少しはねる）
      else { const u = (el - HAND_T[1]) / (HAND_T[2] - HAND_T[1]); k = 1 - u * u; } // もどる
      const len = Math.max(0.05, full * k);
      f.h.position.copy(from); f.h.lookAt(to); U.lat.scale.set(1, 1, len); U.tip.position.z = len;
      const close = el < HAND_T[0] ? 0 : Math.min(1, (el - HAND_T[0]) / 0.08); // つめが閉じる
      for (const [c, sx] of U.claws) c.rotation.y = sx * (0.55 - 0.65 * close);
      if (el >= HAND_T[0]) { const tp = U.tip.getWorldPosition(new T3.Vector3()); f.m.position.set(tp.x, tp.y - 0.03, tp.z); f.m.scale.setScalar(1 - 0.5 * Math.max(0, (el - HAND_T[1]) / (HAND_T[2] - HAND_T[1]))); }
      else f.m.position.set(f.x, f.m.userData.veg || 0.02, f.z);
      if (!f.snap && el >= HAND_T[0]) { f.snap = 1; sfx('pick'); }
    }
    // 空席
    const pulse = 0.25 + 0.2 * Math.sin(now * 6);
    glowMat.opacity = pulse;
    g.seats.forEach((s, i) => {
      seatGlow[i].visible = s.occ < 0 && s.res < 0 && g.player.seat !== s.id;
      // 席に置かれたかばん（2 人分使う人）
      const q = s.hog ? SW.person(g, s.hog) : null, bag = s.hog && (s.hogBag != null ? s.hogBag : q && q.hogKind === 'bag');
      if (bag && !hogBags[i]) { const m = new T3.Mesh(box(0.34, 0.26, 0.2), lam('#8a3b5c')); m.position.set(s.x, 0.62, s.z * 0.97); m.rotation.y = 0.2; const h = new T3.Mesh(new T3.TorusGeometry(0.08, 0.012, 6, 12, Math.PI), lam('#5a2238')); h.position.y = 0.13; m.add(h); scene.add(m); hogBags[i] = m; }
      if (!bag && hogBags[i]) { scene.remove(hogBags[i]); hogBags[i] = null; }
    });
    { // 乗換案内
      const pl = g.player, gd = g.guide && (g.guide.st === 'show' || g.guide.st === 'free') && pl.seat < 0 ? g.guide : null; // 座り方の案内も同じ光・矢印を使う
      const ns = pl.buffs && pl.buffs.transfer && pl.nav >= 0 && pl.seat < 0 ? g.seats[pl.nav] : gd ? g.seats[gd.seat] : null;
      navGlow.visible = navArrow.visible = !!ns; navTag.visible = !!ns && !gd;
      guideTag.visible = !!gd && gd.st === 'show' && !gd.near; guideTag2.visible = !!gd && gd.st === 'free' && !gd.near; // そばに来たら札は出さない（目の前で大きくなって見えなくなるので。文は画面の上に出る）
      guideMsg(gd);
      if (ns) {
        navGlow.position.set(ns.x, 0.49, ns.z); navGlow.material.opacity = 0.45 + 0.3 * Math.sin(now * 7);
        for (const t of [navTag, guideTag, guideTag2]) t.position.set(ns.x, 1.55 + 0.05 * Math.sin(now * 3), ns.z * 0.8);
        const dx = ns.x - pl.x, dz = ns.fz - pl.z, d = Math.hypot(dx, dz);
        navArrow.visible = d > 0.7;
        if (d > 0.7) { const a = Math.atan2(dx, dz); navArrow.position.set(pl.x + dx / d * 0.75, 0.03, pl.z + dz / d * 0.75); navArrow.rotation.set(0, a, 0); }
      }
    }
    // 迷惑YouTuberのスピーカー
    const sp = g.speaker;
    if (sp && sp.on && !speakerM) {
      speakerM = new T3.Group();
      const bodyM = new T3.Mesh(box(0.26, 0.4, 0.22), lam('#1c1c22')); bodyM.position.y = 0.2; speakerM.add(bodyM);
      for (const [y, r] of [[0.28, 0.07], [0.12, 0.05]]) { const c = new T3.Mesh(new T3.CircleGeometry(r, 16), lam('#55555e')); c.position.set(0, y, 0.111); speakerM.add(c); }
      const led = new T3.Mesh(box(0.2, 0.02, 0.005), new T3.MeshBasicMaterial({ color: '#ff3fd2' })); led.position.set(0, 0.38, 0.112); speakerM.add(led); speakerM.userData.led = led;
      const nt = makeSpriteText('♪ ♫ ♪', { bg: 'rgba(0,0,0,0)', fg: '#ff7ee0', noTail: true }); nt.scale.set(0.6, 0.15, 1); nt.position.y = 0.62; speakerM.add(nt); speakerM.userData.notes = nt;
      scene.add(speakerM);
    }
    if (speakerM && (!sp || !sp.on)) { scene.remove(speakerM); speakerM = null; }
    if (speakerM) {
      speakerM.position.set(sp.x, 0, sp.z); speakerM.rotation.y = Math.atan2(g.player.x - sp.x, g.player.z - sp.z);
      if (sp.broken) { speakerM.rotation.z = 0.5; speakerM.userData.notes.visible = false; speakerM.userData.led.material.color.set('#333'); speakerM.position.y = -0.04; }
      else {
        const bt = Math.floor(now / 0.42);
        speakerM.scale.setScalar(1 + (bt % 2 ? 0.04 : 0));
        speakerM.userData.notes.position.y = 0.62 + (now % 0.84) * 0.15;
        const d = Math.hypot(sp.x - g.player.x, sp.z - g.player.z);
        if (bt !== lastBeat && d < 6 && !g.over) { lastBeat = bt; const v = 0.14 * (1 - d / 6); if (bt % 2 === 0) tone(70, 0.12, 'sine', v * 1.6, 0, 40); else noise(0.05, 7000, v * 0.5, 'highpass'); if (bt % 4 === 1) tone([330, 392, 440, 523][(bt >> 2) % 4], 0.18, 'square', v * 0.35); }
      }
    }
    for (let k = flyBags.length - 1; k >= 0; k--) {
      const f = flyBags[k]; f.t += dt; f.v.y -= 9.8 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += dt * 9; f.m.rotation.z += dt * 6;
      if (f.m.position.y < 0.12) { f.m.position.y = 0.12; f.v.set(0, 0, 0); }
      if (f.t > 2.5) { scene.remove(f.m); flyBags.splice(k, 1); }
    }
    // ドア
    for (const d of doors) {
      const want = g.doorsOpen && d.side === g.doorSide ? 1 : 0;
      d.open += (want - d.open) * Math.min(1, dt * 5);
      for (const pp of d.pair) pp.mesh.position.x = pp.base + pp.dir * 0.62 * d.open;
    }
    // 景色
    const v = trainSpeed(g);
    trainPos += v * dt;
    for (const L of outsideLayers) {
      const sgn = L.s > 0 ? -1 : 1;
      L.far.material.map.offset.x = sgn * trainPos * 0.0016;
    }
    viewTick(g, dt);
    if (BETA && g.viewT > 6 && !g.view) g.viewT = 6; // 🧪 テスト版：座っていると 6 秒ごとに景色（確かめやすく）
    for (const L of outsideLayers) {
      const sgn = L.s > 0 ? -1 : 1;
      L.near.material.map.offset.x = sgn * trainPos * 0.075;
    }
    // 🚉 乱入を待つあいだ：ふだんは電車がいない。ホストの電車が来るまでの残り秒数（MP.joinEta＝ドアが開く時刻）が分かれば、
    //   ふつうの到着と同じ減速で走ってきて止まり、ドアが開く（2026-11-18・本人：電車がいきなり目の前に出ていた）
    let carShow = !g.platWait, carX = 0;
    if (g.platWait && MP.joining && MP.joinEta) {
      const tl = (MP.joinEta - Date.now()) / 1000 - SW.C.DOOR_OPEN, d = tl <= 0 ? 0 : tl < 6 ? VMAX * tl * tl / 12 : VMAX * 3 + VMAX * (tl - 6);
      if (d < 90) { carShow = true; carX = -d; }
      if (tl < 1.8 && tl > -1 && !MP.brakeS) { MP.brakeS = 1; sfx('brake'); }
      if (tl <= 0 && !g.doorsOpen) { g.doorsOpen = true; sfx('door'); }
    }
    car.visible = carShow; car.position.x = carX;
    // ホーム
    const T = SW.C.T_TRAVEL;
    let px = null, pside = g.doorSide;
    if (g.phase === 'stop') px = 0;
    else if (g.phaseT > T - 6) { px = VMAX * Math.pow(T - g.phaseT, 2) / 12; pside = g.nextDoorSide || 1; }
    else if (g.phaseT < 6) px = -VMAX * g.phaseT * g.phaseT / 12;
    if (px != null && Math.abs(px) < 70) {
      platform.visible = true; platform.position.x = px; platform.rotation.y = pside > 0 ? 0 : Math.PI;
      const sti = g.phase === 'stop' || g.phaseT < 6 ? g.station : g.station + 1;
      if (sti !== lastSignStation) {
        lastSignStation = sti;
        const kana = g.loop ? (g.bossAt && g.bossAt[sti] ? '' : SW.LINE[g.loop.ring[(g.loop.start + sti) % SW.LOOP_N]].kana) : sti < SW.LINE.length ? SW.LINE[sti].kana : '';
        drawStationSign(SW.stationName(g, sti), kana, sti > 0 ? SW.stationName(g, sti - 1) : '', sti < SW.lastStation(g) || g.loop ? SW.stationName(g, sti + 1) : '終点'); // 環状線は「終点」と出さない（2026-11-15・本人）
      }
      for (const L of outsideLayers) L.near.visible = L.s !== pside;
    } else { platform.visible = false; for (const L of outsideLayers) L.near.visible = true; }
    // 駅員（停車中のホーム）
    const showStaff = g.phase === 'stop' && g.station > 0;
    staffH.root.visible = showStaff;
    if (showStaff) { staffH.p.x = (function () { let b = SW.DOORS[0]; for (const d of SW.DOORS) if (Math.abs(d - g.player.x) < Math.abs(b - g.player.x)) b = d; return b + 0.9; })(); staffH.p.z = g.doorSide * 2.3; staffH.p.ry = g.doorSide > 0 ? Math.PI : 0; staffH.p.state = 'stand'; poseHuman(staffH, g, dt, now); faceState(staffH, g, now); }
    // 駆け込み客
    const R = g.runner;
    runnerH.root.visible = !!(R && R.active && g.phase === 'stop' && !R.held);
    if (runnerH.root.visible) {
      const rp = runnerH.p; const t = g.phaseT - SW.C.CLOSE_WARN;
      rp.x = R.door + Math.max(0, 7 - t * 4.5); rp.z = g.doorSide * 2.0; rp.ry = -Math.PI / 2; rp.state = 'walk'; rp.walkPhase = now * 14; rp.speed = 3;
      rp.expr = 'panic'; rp.bubble = null; poseHuman(runnerH, g, dt, now); faceState(runnerH, g, now);
    }
    // 吊り革の揺れ
    const sw = Math.sin(now * 1.7) * 0.08 * (v / VMAX) + lurchKick * 0.5;
    for (const s of straps) s.rotation.z = sw;
    updateAvatars(g, dt, now);
    updateSelfFig(g, dt, now);
    sparksTick(dt);
    // ビーム
    for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t -= dt; b.m.material.opacity = Math.max(0, b.t / 0.6); b.m.rotation.y += dt * 20; if (b.t <= 0) { scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); beams.splice(i, 1); } }
  }
  let lurchKick = 0, shakeAmt = 0, bobT = 0;
  // 💥 悪者を倒したときの演出（2026-11-17・本人：倒したときに気持ちよく）：ヒットストップ（一瞬止める）→ 火花・衝撃の輪・白い光・画面のズーム・揺れ・重い音・振動
  let finAnim = 0; const FIN_A = 0.5; // 💥 パリィのあとの一撃のモーション（下から突き上げる大きなアッパー）
  let hitStop = 0, slowT = 0, frozenT = 0, fovKick = 0, koFlashV = 0;
  const sparks = [], SPARK_G = new T3.BoxGeometry(0.05, 0.05, 0.05), RING_G = new T3.RingGeometry(0.15, 0.24, 32);
  function koFx(g, e) {
    const p = fxAt(g, e), big = !!e.big;
    hitStop = big ? 0.2 : 0.11; slowT = big ? 0.45 : 0; // 止めたあと、強い相手のときは少しスローに
    shakeAmt = Math.max(shakeAmt, big ? 1.4 : 1); fovKick = big ? 1.4 : 1; koFlashV = big ? 0.7 : 0.45;
    if (!e.fin) sfx('koHit'); if (navigator.vibrate) try { navigator.vibrate(big ? [40, 30, 90] : 50); } catch (er) { }
    addPop(e.fin ? '一撃！！' : big ? 'K.O.!!' : 'K.O.!', 'ko');
    if (p) burst(p, big ? 26 : 16, ['#fff6a8', '#ffd23f', '#ff8a3d', '#ffffff'], big ? 2 : 1);
  }
  // 🛡 パリィ（はじき返した）：短く止めて、青白い火花と金属音
  function parryFx(g, e) {
    const p = fxAt(g, e);
    hitStop = Math.max(hitStop, 0.08); shakeAmt = Math.max(shakeAmt, 0.5); fovKick = Math.max(fovKick, 0.5);
    if (navigator.vibrate) try { navigator.vibrate(30); } catch (er) { }
    addPop('パリィ！', 'parry'); $('warn').classList.add('hidden');
    if (p) burst(p, 12, ['#ffffff', '#bfe9ff', '#6cc8ff', '#ffffff'], 1, 0.5);
  }
  // 演出の場所：乗客（id）かプレイヤー（pi）
  function fxAt(g, e) {
    if (e.pi != null) { const P = g.players && g.players[e.pi]; return P && P.pl ? { x: P.pl.x, z: P.pl.z, hy: P.pl.seat >= 0 ? 1.15 : 1.55 } : null; }
    return SW.person(g, e.id);
  }
  function burst(p, n, cols, rings, y) {
    const at = new T3.Vector3(p.x, (p.hy || SW._internal.headY(p)) - (y || 0.1), p.z);
    for (let i = 0; i < n; i++) {
      const m = new T3.Mesh(SPARK_G, new T3.MeshBasicMaterial({ color: cols[i % 4], transparent: true }));
      m.position.copy(at); scene.add(m);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, sp = 2.5 + Math.random() * 3.5, r = Math.sqrt(1 - u * u);
      sparks.push({ m, t: 0, life: 0.45 + Math.random() * 0.3, v: new T3.Vector3(Math.cos(a) * r * sp, u * sp + 1.5, Math.sin(a) * r * sp) });
    }
    for (let k = 0; k < rings; k++) { // 衝撃の輪（こちらを向いて広がる）
      const m = new T3.Mesh(RING_G, new T3.MeshBasicMaterial({ color: k ? cols[2] : cols[0], transparent: true, side: T3.DoubleSide, depthWrite: false }));
      m.position.copy(at); m.lookAt(camera.position); scene.add(m);
      sparks.push({ m, t: -k * 0.08, life: 0.35, ring: 1 });
    }
  }
  function puff(x, y, z) { // ボンッ（白いけむり）
    for (let i = 0; i < 16; i++) {
      const m = new T3.Mesh(USPH, new T3.MeshBasicMaterial({ color: i % 3 ? '#f2f2f2' : '#d8d8e0', transparent: true, depthWrite: false })), r0 = 0.18 + Math.random() * 0.14;
      m.position.set(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.3) * 1.2, z + (Math.random() - 0.5) * 0.3); m.scale.setScalar(r0); scene.add(m);
      const a = Math.random() * Math.PI * 2; sparks.push({ m, t: 0, life: 0.8 + Math.random() * 0.4, smoke: 1, r0, v: new T3.Vector3(Math.cos(a) * 1.6, 0.4 + Math.random(), Math.sin(a) * 1.6) });
    }
  }
  function sparksTick(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.t += dt; const k = Math.max(0, s.t / s.life);
      if (s.ring) { s.m.scale.setScalar(1 + k * 9); s.m.lookAt(camera.position); }
      else if (s.smoke) { s.m.position.addScaledVector(s.v, dt); s.v.multiplyScalar(Math.max(0, 1 - dt * 3)); s.m.scale.setScalar(s.r0 * (1 + k * 1.6)); }
      else { s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 12; s.m.scale.setScalar(Math.max(0.2, 1 - k)); }
      s.m.material.opacity = s.t < 0 ? 0 : Math.max(0, 1 - k);
      if (s.t >= s.life) { scene.remove(s.m); s.m.material.dispose(); sparks.splice(i, 1); }
    }
  }

  // ================================================================ 音
  const AU = { ctx: null, master: null, rumbleGain: null, nextThump: 0, on: profile.sound !== false };
  function initAudio() {
    if (AU.ctx) { // 🔇 たまに無音になる（2026-11-20・アンケート）：iPhone は電話・通知・アプリの切りかえのあと 'interrupted' になり、前は 'suspended' しか鳴らし直していなかった
      if (AU.ctx.state !== 'running') {
        const was = AU.ctx.state; try { const r = AU.ctx.resume(); if (r && r.catch) r.catch(() => { }); } catch (e) { }
        if (!AU.wake) { AU.wake = 1; setTimeout(() => { // 鳴らし直してもだめなら、作り直す（次にさわったときに鳴る）
          AU.wake = 0; if (!AU.ctx || document.hidden) return;
          if (AU.ctx.state === 'running') { if (!AU.told1) { AU.told1 = 1; track('音：止まっていたので鳴らし直した（' + was + '）'); } return; }
          if (!AU.told2) { AU.told2 = 1; track('音：鳴らし直せず作り直した（' + AU.ctx.state + '）'); }
          try { AU.ctx.close(); } catch (e) { } AU.ctx = null; initAudio();
        }, 700); }
      }
      return;
    }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const ctx = new C(); AU.ctx = ctx;
      AU.master = ctx.createGain(); AU.master.gain.value = AU.on ? 0.6 : 0; AU.master.connect(ctx.destination);
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      AU.noise = buf;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      AU.rumbleGain = ctx.createGain(); AU.rumbleGain.gain.value = 0;
      src.connect(lp); lp.connect(AU.rumbleGain); AU.rumbleGain.connect(AU.master); src.start();
      loadSnd('bigPunch', 'punch-big.mp3'); // sounds/punch-mid.mp3（中パンチ）はハリセン・傘など、これから作る物のためにとってある（2026-11-17・本人）
    } catch (e) { AU.ctx = null; }
  }
  // さわるたびに、音が止まっていないか見る（iPhone は画面をさわったときにしか鳴らし直せない）・アプリが戻ってきたときも
  for (const ev of ['touchend', 'pointerdown', 'keydown']) document.addEventListener(ev, () => { if (AU.ctx && AU.ctx.state !== 'running') initAudio(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && AU.ctx && AU.ctx.state !== 'running') initAudio(); });
  // 🔊 音のファイル（2026-11-17・本人：中パンチ＝ふつうのパンチが当たった・大パンチ＝パリィのあとの一撃）。sounds/ に置く。Artifact 版は build.py が window.SW_SOUNDS に埋めこむ
  AU.buf = {};
  function loadSnd(key, file) {
    const url = (window.SW_SOUNDS && window.SW_SOUNDS[file]) || 'sounds/' + file;
    // data: URL（Artifact 版）は fetch が止められることがあるので、自分で読む
    const get = url.startsWith('data:') ? Promise.resolve().then(() => { const bin = atob(url.slice(url.indexOf(',') + 1)), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }) : fetch(url).then(r => r.arrayBuffer());
    get.then(ab => new Promise((ok, ng) => AU.ctx.decodeAudioData(ab, ok, ng))).then(b => { AU.buf[key] = b; }).catch(() => { });
  }
  function playSnd(key, vol) {
    const ctx = AU.ctx, b = AU.buf[key]; if (!ctx || !AU.on || !b) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vol || 1;
    s.connect(g); g.connect(AU.master); s.start(ctx.currentTime + (AU.tOff || 0)); return true;
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    const ctx = AU.ctx; if (!ctx || !AU.on) return;
    const t0 = ctx.currentTime + (when || 0) + (AU.tOff || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AU.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, freq, vol, type, when) {
    const ctx = AU.ctx; if (!ctx || !AU.on || !AU.noise) return;
    const t0 = ctx.currentTime + (when || 0) + (AU.tOff || 0);
    const s = ctx.createBufferSource(); s.buffer = AU.noise;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1000;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol || 0.3, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(AU.master); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }
  // 心臓の音（ドクン・ドクン）：体力 15 未満で鳴る
  function heartbeat() { tone(75, 0.3, 'sine', 0.35, 0, 40); tone(62, 0.3, 'sine', 0.25, 0.18, 35); }
  function sfx(name) {
    if (window.__sfxLog) window.__sfxLog.push([performance.now() / 1000, name]); // 宣伝動画用の記録
    switch (name) {
      case 'coin': tone(988, 0.08, 'square', 0.12); tone(1319, 0.25, 'square', 0.12, 0.07); break;
      case 'hit': noise(0.15, 600, 0.7, 'lowpass'); tone(110, 0.15, 'sine', 0.5, 0, 50); break;
      case 'whoosh': noise(0.12, 2500, 0.15, 'highpass'); break;
      case 'block': tone(1400, 0.06, 'triangle', 0.2); noise(0.08, 3000, 0.2); break;
      case 'ko': tone(500, 0.6, 'sawtooth', 0.15, 0, 80); break;
      case 'parry': tone(2200, 0.18, 'square', 0.09); tone(3300, 0.25, 'triangle', 0.08, 0.02, 2600); noise(0.1, 4000, 0.25, 'highpass'); break; // キィン
      case 'punch': noise(0.15, 600, 0.7, 'lowpass'); tone(110, 0.15, 'sine', 0.5, 0, 50); break; // ふつうのパンチが当たった（前の音のまま・2026-11-17・本人）
      case 'bigPunch': if (!playSnd('bigPunch', 1.3)) { noise(0.35, 380, 1, 'lowpass'); tone(95, 0.4, 'sine', 0.8, 0, 32); } break; // 大パンチ
      case 'koHit': noise(0.35, 380, 1, 'lowpass'); tone(95, 0.4, 'sine', 0.8, 0, 32); tone(1900, 0.09, 'square', 0.07); noise(0.5, 3200, 0.12, 'highpass', 0.12); break; // ドゴォン（倒した）
      case 'beam': tone(300, 0.5, 'sine', 0.2, 0, 1800); tone(310, 0.5, 'triangle', 0.1, 0, 1500); break;
      case 'buzzer': tone(160, 0.5, 'square', 0.15); break;
      case 'drink': for (let i = 0; i < 5; i++) tone(500 + i * 120, 0.06, 'sine', 0.15, i * 0.05); break;
      case 'sit': tone(140, 0.12, 'sine', 0.3, 0, 70); break;
      case 'push': noise(0.2, 400, 0.5, 'lowpass'); break;
      case 'pick': tone(660, 0.07, 'triangle', 0.15); tone(880, 0.1, 'triangle', 0.15, 0.06); break;
      case 'drop': tone(1200, 0.05, 'triangle', 0.08); tone(900, 0.05, 'triangle', 0.08, 0.05); break;
      case 'door': noise(0.6, 900, 0.18, 'bandpass'); tone(120, 0.15, 'sine', 0.2, 0.5); break;
      case 'chime': [784, 659, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'sine', 0.12, i * 0.16)); break;
      case 'arrive': tone(880, 0.35, 'sine', 0.14); tone(698, 0.6, 'sine', 0.14, 0.32); break;
      case 'brake': noise(1.6, 2600, 0.06, 'bandpass'); tone(2400, 1.4, 'sine', 0.02, 0, 1800); break;
      case 'depart': tone(80, 1.2, 'sawtooth', 0.04, 0, 180); break;
      case 'warn': tone(1000, 0.08, 'square', 0.1); tone(1000, 0.08, 'square', 0.1, 0.14); break;
      case 'lurch': noise(0.3, 200, 0.9, 'lowpass'); tone(70, 0.3, 'sine', 0.5); break;
      case 'snore': tone(90, 0.6, 'sawtooth', 0.05, 0, 70); break;
      case 'over': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, i * 0.22)); break;
      case 'clear': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.2, 'square', 0.1, i * 0.12)); break;
      case 'whistle': tone(2600, 0.25, 'sine', 0.15); tone(2600, 0.5, 'sine', 0.15, 0.3); break;
      case 'free': tone(520, 0.05, 'triangle', 0.06); break;
      case 'combo': tone(1568, 0.12, 'square', 0.08, 0.15); break;
    }
  }
  function updateAudio(g, dt) {
    if (!AU.ctx || !AU.rumbleGain) return;
    const v = g ? trainSpeed(g) / VMAX : 0;
    AU.rumbleGain.gain.value = AU.on ? 0.05 + 0.25 * v : 0;
    AU.nextThump -= dt * (0.3 + v);
    if (v > 0.15 && AU.nextThump <= 0) { AU.nextThump = 1.2; noise(0.09, 150, 0.35 * v, 'lowpass'); noise(0.09, 130, 0.3 * v, 'lowpass', 0.16); }
  }
  let speechOK = false;
  try { speechOK = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'; } catch (e) { }
  function speak(text) {
    if (!speechOK || !AU.on) return;
    try { const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; u.rate = 1.05; u.pitch = 1.1; u.volume = 0.6; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { }
  }

  // ================================================================ 入力
  const keys = {};
  const inp = { yaw: Math.PI / 2, pitch: 0, action: false, punch: false, bracePressed: false, braceTouch: false, fakeSleep: false, skill: -1, joyX: 0, joyY: 0, throwPow: null };
  // 🎯 落とし物を持っているときのパンチ＝投げる：押しているあいだためて（最大 1 秒）、離したときのため具合で飛距離（2026-11-13・本人）
  let TH = null; // { t0 }：ためている
  const canThrow = () => state === 'play' && G && !G.over && G.player && G.player.carrying && !G.player.carrying.weapon && G.player.seat < 0; // ☂ 傘は投げずに振る
  const thPow = () => TH ? Math.min(1, (performance.now() - TH.t0) / 1000) : 0;
  function punchDown() { if (canThrow()) { if (!TH) TH = { t0: performance.now() }; } else inp.punch = true; }
  function punchUp() { if (!TH) return; const pw = thPow(); TH = null; if (canThrow()) { inp.throwPow = pw; track('落とし物を投げた'); } }
  let state = 'loading', G = null, demo = null, locked = false, noLock = false, endT = 0, pendingResult = false;
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    keys[e.code] = true;
    konami(e.code);
    if (state !== 'play') return;
    if (e.code === 'KeyE' || e.code === 'Enter') inp.action = true;
    if (e.code === 'KeyR' && G && SW.vsOn(G)) inp.vsRep = true; // 🆚 通報
    if (e.code === 'KeyF' && !e.repeat) punchDown();
    if (e.code === 'Space') { if (!e.repeat) inp.bracePressed = true; e.preventDefault(); }
    if (e.code === 'KeyQ') inp.fakeSleep = true;
    if (e.code === 'KeyV' && state === 'play') $('tpvBtn').click(); // V：1人称／3人称
    if (e.code === 'KeyR' && state === 'play') turnBack();
    if (/^Digit[1-9]$/.test(e.code) && SLOT[+e.code.slice(5) - 1] != null) inp.skill = SLOT[+e.code.slice(5) - 1];
    if (e.code === 'KeyH' && !e.repeat && /[?&]look=hq\b/.test(location.search)) { HQ.set(!HQ.on); addToast(HQ.on ? '🎨 質感の試し：オン（日の光と影・H で切りかえ）' : '🎨 質感の試し：オフ', 'info'); } // 🎨 H キーで質感の試しを切りかえ
    if (G && G.anon && { Digit8: 1, Digit9: 1, Digit0: 1 }[e.code]) inp.gesture = { Digit8: 'board', Digit9: 'watch', Digit0: 'pack' }[e.code]; // 🎭 しぐさ
    // P・Tab でも一時停止（全画面のまま）。Chrome・Edge の全画面では Esc も横取りしているので、Esc でもメニューが開く
    if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Tab') { if (e.code === 'Tab') e.preventDefault(); pause(); if (document.pointerLockElement) document.exitPointerLock(); }
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyF') punchUp(); });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (state === 'play') pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
  // マウス
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked && state === 'play' && !isTouch && !noLock) pause();
  });
  // クリックしたときのお願いが断られたときだけ「固定できない」にする（環状線などは電車をさがしてから始まるので、始めたときのお願いはブラウザに断られる。それで noLock になり、長押しでしか視点が動かなくなっていた：2026-11-16・本人）
  let lockGesture = false;
  document.addEventListener('pointerlockerror', () => { if (lockGesture) noLock = true; lockGesture = false; });
  let drag = null;
  canvas.addEventListener('mousedown', e => {
    if (isTouch || state !== 'play') return;
    initAudio();
    if (!locked && !noLock) { lockGesture = true; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { noLock = true; }); } catch (err) { noLock = true; } drag = { x: e.clientX, y: e.clientY, moved: 0, btn: e.button }; return; }
    if (locked) { if (e.button === 0) inp.action = true; else if (e.button === 2) punchDown(); return; }
    drag = { x: e.clientX, y: e.clientY, moved: 0, btn: e.button };
  });
  window.addEventListener('mousemove', e => {
    if (state !== 'play') return;
    if (locked) { inp.yaw -= e.movementX * 0.0024 * sens(); inp.pitch -= e.movementY * 0.0024 * sens(); }
    else if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); inp.yaw -= dx * 0.005 * sens(); inp.pitch -= dy * 0.005 * sens(); }
    inp.pitch = Math.max(-1.2, Math.min(1.2, inp.pitch));
  });
  window.addEventListener('mouseup', e => {
    if (e.button === 2 && TH) { punchUp(); drag = null; return; }
    if (drag && state === 'play' && !locked && drag.moved < 6) { if (drag.btn === 2) { if (canThrow()) inp.throwPow = 0.5; else inp.punch = true; } else if (noLock) inp.action = true; }
    drag = null;
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  // タッチ
  const joyEl = $('joy'), joyBase = $('joyBase'), joyKnob = $('joyKnob');
  let joyId = null, joyO = null, lookId = null, lookP = null, lookMv = 0, lookT0 = 0;
  // 視点の感度（一時停止の画面で 0.5〜5 倍。指でなぞる・マウスに効く）
  const SENS0 = isTouch ? 1.4 : 1; // はじめの感度（2026-11-12：スマホは上げる人が多かったので 1.4 に）
  const sens = () => profile.sens || SENS0;
  // ---- タップした人・空いた席のほうを向く（指で画面を軽くたたく）
  const TAP_FLOOR_ONLY = true;
  let FACE = null, TACT = null; // TACT：目の前の相手をタップした → 向き終わったらアクション
  const _fv = new T3.Vector3();
  function tapFace(q) {
    const g = G; if (!g || g.over || !canvas.clientWidth) return;
    const W = pland ? window.innerHeight : window.innerWidth, Hh = pland ? window.innerWidth : window.innerHeight;
    camera.updateMatrixWorld();
    let best = null, bd = 70 * 70;
    const cand = (x, y, z, kind) => {
      _fv.set(x, y, z).project(camera); if (_fv.z > 1 || _fv.z < -1) return;
      const sx = (_fv.x + 1) / 2 * W, sy = (1 - _fv.y) / 2 * Hh, d = (sx - q.x) ** 2 + (sy - q.y) ** 2;
      const w = kind === 'seat' ? d * 1.6 : d; // 人を少し優先
      if (w < bd) { bd = w; best = { x, y, z, seat: kind === 'seat' ? sref : null, person: kind === 'p' ? pref : null }; }
    };
    let pref = null, sref = null;
    // 人：その人の体（足もと〜頭）の上をタップしたときだけ（2026-11-13・本人：人の近くの床をタップしても、その人の所へ行ってしまい、タップした所を通りすぎていた）
    { let bz = 1e9; const cp = camera.position;
      for (const p of g.people) {
        if (p.state === 'gone' || p.state === 'exit') continue;
        const sit = p.seat >= 0; _fv.set(p.x, 0, p.z).project(camera); if (_fv.z > 1 || _fv.z < -1) continue;
        const fx0 = (_fv.x + 1) / 2 * W, fy0 = (1 - _fv.y) / 2 * Hh; _fv.set(p.x, sit ? 1.3 : 1.7, p.z).project(camera); if (_fv.z > 1 || _fv.z < -1) continue;
        const hx0 = (_fv.x + 1) / 2 * W, hy0 = (1 - _fv.y) / 2 * Hh, hgt = Math.abs(fy0 - hy0);
        if (q.y < hy0 - 8 || q.y > fy0 + 4) continue;
        const k = (q.y - hy0) / (fy0 - hy0 || 1), cx = hx0 + (fx0 - hx0) * Math.max(0, Math.min(1, k));
        if (Math.abs(q.x - cx) > hgt * 0.2 + 6) continue;
        const dz = Math.hypot(p.x - cp.x, p.z - cp.z); if (dz < bz) { bz = dz; best = { x: p.x, y: 1, z: p.z, seat: null, person: p }; bd = 0; } // 重なっていたら手前の人
      }
    }
    for (const st of g.seats) if (st.occ < 0) { sref = st; cand(st.x, 0.45, st.z, 'seat'); }
    // ② 片手スティックのとき：タップした所まで自動で歩く（空いた席＝席の前・人＝その人の目の前・床＝その場所）。座る・話しかけるのは自分でアクション（オンラインの取り合いで有利にならないように）
    const oneHand = profile.tapWalk !== 0 && g.player.seat < 0 && !g.mikiwame; // 2026-11-13・本人：片手モードだけでなく、どの操作方法でも（「🎛 感度・ボタン調整」の「👆 タップで移動」・はじめはオン）
    // 床：タップした所から、床（高さ 0）までのばした線のぶつかる所
    _fv.set(q.x / W * 2 - 1, -(q.y / Hh * 2 - 1), 0.5).unproject(camera);
    const c0 = camera.position, vx = _fv.x - c0.x, vy = _fv.y - c0.y, vz = _fv.z - c0.z;
    const fl = vy < -0.01 ? (() => { const t = -c0.y / vy; return { x: c0.x + vx * t, z: c0.z + vz * t }; })() : null;
    // 人・席の近くの床をタップしたとき：床の点がその人・席より手前なら、床をタップしたことにする（2026-11-13・本人：タップした所を過ぎても歩き続けた＝奥の人の所まで行っていた）
    if (TAP_FLOOR_ONLY && best && !best.person) best = null; // 2026-11-13・本人：タップは「その床まで歩く」（席は選ばない：席をタップすると、床の点が通路に収まって席の前になる）。人の体をタップしたときだけ、その人の正面まで行く（本人：やっぱり残して）
    if (best && best.seat && fl && Math.hypot(best.seat.x - c0.x, best.seat.fz - c0.z) > Math.hypot(fl.x - c0.x, fl.z - c0.z) + 0.3) best = null; // 席の手前の床をタップしたら床
    if (!best) {
      if (!oneHand || !fl) return;
      const [fx, fz] = SW._internal.aisleClamp(fl.x, fl.z);
      AW = { kind: 'floor', tx: fx, tz: fz, stopD: 0.25, t: 0, best: 1e9, stuck: 0 }; track('タップで移動：床まで自動で歩く');
      // 2026-11-13・本人：タップしても向きは変えない（向きはスライドで自分で）
      return;
    }
    // 着いたあと（すでに目の前）に同じ相手をもう一度タップ＝アクション（2026-11-13・本人）。歩いている途中のタップでは、着いても勝手に座らない
    const pl0 = g.player, near = !TAP_FLOOR_ONLY && oneHand && (best.seat ? Math.hypot(best.seat.x - pl0.x, best.seat.fz - pl0.z) < 0.55 : best.person ? Math.hypot(best.person.x - pl0.x, best.person.z - pl0.z) < 1.25 : false);
    if (near) { AW = null; TACT = { t: performance.now(), seat: best.seat, p: best.person }; }
    else if (oneHand && best.seat) { AW = { kind: 'seat', s: best.seat, stopD: 0.35, t: 0, best: 1e9, stuck: 0 }; addToast('🚶 席の前まで歩きます（着いたら、もう一度タップで座る）', 'info'); track('タップで移動：席まで自動で歩く'); }
    else if (oneHand && best.person) { AW = { kind: 'person', p: best.person, stopD: 0.25, t: 0, best: 1e9, stuck: 0 }; track('タップで移動：人の正面まで自動で歩く'); }
    // タップした方を向く動きは 2026-11-13 にやめた（本人：いらない。タップ＝移動、スライド＝視点）
  }
  // 片手スティック：輪の内側にあるあいだは、毎コマ視点を回す（JO = { lx, ly }：-1〜1）
  let JO = null, AW = null; // AW：タップした所まで自動で歩いている（{ kind: seat/person/floor, s・p・tx/tz, stopD: 止まる距離, t, best, stuck }）
  // ② 席の前まで、手でいっぱいに倒したのと同じ速さで歩く。着いた・取られた・進めない・スティックにさわったら止まる
  function autoWalk(dt) {
    if (!AW) return;
    const g = G, pl = g && g.player, s = AW.s;
    const stop = () => { const sk = AW && AW.stk; AW = null; if (joyId == null) inp.joyX = inp.joyY = 0; else if (sk) { inp.joyX = sk[0]; inp.joyY = sk[1]; } };
    if (!g || g.over || state !== 'play' || pl.seat >= 0) { AW = null; return; }
    // スティックにさわっても止めない（2026-11-13・本人）：タップした所へ向かいながら、スティックの分を足して動く（止めたいときはスライド）
    //   スティックの値は inp.joyX/joyY に書かれるので、自分が前のコマに書いた値と違えばスティックが動いたとみなして覚える
    if (joyId == null) AW.stk = null;
    else if (!AW.out || inp.joyX !== AW.out[0] || inp.joyY !== AW.out[1]) AW.stk = [inp.joyX, inp.joyY];
    let tx, tz;
    if (AW.kind === 'seat') { if (s.occ >= 0) { stop(); addToast('先に座られた…', 'warn'); return; } tx = s.x; tz = s.fz; }
    else if (AW.kind === 'person') { // 人：その人の正面まで行って止まる（2026-11-13・本人）。座っている人は席の前、立っている人は顔の向いている先 0.75m（相手が動けば追いかける）
      const p = AW.p; if (!p || p.state === 'gone' || p.state === 'exit') { stop(); return; }
      if (p.seat >= 0) { tx = g.seats[p.seat].x; tz = g.seats[p.seat].fz; }
      else { const H = humans.get(p.id), ry = H ? H.ry : (p.ry || 0); tx = p.x + Math.sin(ry) * 0.75; tz = p.z + Math.cos(ry) * 0.75; }
      [tx, tz] = SW._internal.aisleClamp(tx, tz);
    }
    else { tx = AW.tx; tz = AW.tz; }
    const dx = tx - pl.x, dz = tz - pl.z, d = Math.hypot(dx, dz);
    if (AW.kind === 'floor' && AW.pd != null && d < 0.7 && d > AW.pd + 0.005 && !AW.stk) { stop(); return; } // 行き先のすぐそばで遠ざかり始めた＝通りすぎた → 止まる
    AW.pd = d;
    if (AW.kind === 'floor' && !AW.stk && d > 0.4) { // 場所をタップしたとき：進む先（行き先の正面）を見続ける（2026-11-13・本人。スライドで視点を回すと歩きごと止まる）
      const k = Math.min(1, dt * 7); inp.yaw += angDiff(inp.yaw, Math.atan2(-dx, -dz)) * k; // 上下の向きは変えない（変えると、タップした所が画面の下へ流れて、通りすぎたように見えた）
    }
    if (d < AW.stopD) { const wasSeat = AW.kind === 'seat', wp = AW.kind === 'person' && AW.p; stop(); if (wasSeat) addToast('🪑 着いた！ アクションで座る', 'good');
      if (false && wp) { const ddx = wp.x - pl.x, ddz = wp.z - pl.z; if (Math.hypot(ddx, ddz) > 0.2) { const dy = angDiff(inp.yaw, Math.atan2(-ddx, -ddz)), tp = Math.max(-1.2, Math.min(1.2, Math.atan2((wp.seat >= 0 ? 1.0 : 1.4) - 1.55, Math.hypot(ddx, ddz)))); FACE = { y0: inp.yaw, y1: inp.yaw + dy, p0: inp.pitch, p1: tp, t: 0, dur: 0.3 }; } } // 着いたらその人のほうを向く
      return; }
    if (AW.kind === 'person') { if (AW.lt && Math.hypot(tx - AW.lt[0], tz - AW.lt[1]) > 0.005) { AW.best = d; AW.stuck = 0; } AW.lt = [tx, tz]; } // 相手が動いたら、進めていないことにしない（追いかける）
    AW.t += dt; if (d < AW.best - 0.05 || AW.stk) { AW.best = Math.min(AW.best, d); AW.stuck = 0; } else AW.stuck += dt; // スティックで寄り道しているあいだは「進めない」にしない
    if (AW.stuck > 1.2 || AW.t > 10) { const k = AW.kind; stop(); if (k !== 'person') addToast('人にふさがれて進めない…', 'warn'); return; } // 人のときは、そばまで来て止まっただけ
    let ax = dx, az = dz;
    if (AW.kind === 'person' && AW.p.seat < 0) { // 背中側から来たときは、相手をよけて横から回りこむ
      const q = AW.p, qx = q.x - pl.x, qz = q.z - pl.z, t = (qx * dx + qz * dz) / (d * d), perp = Math.abs(qx * dz - qz * dx) / d;
      if (t > 0 && t < 1 && perp < 0.55) {
        let sz = pl.z >= q.z ? 1 : -1; const [, cz1] = SW._internal.aisleClamp(q.x, q.z + sz * 0.65); if (Math.abs(cz1 - q.z) < 0.5) sz = -sz; // 回りこむ側に通路の幅がなければ反対側
        const [wx, wz] = SW._internal.aisleClamp(q.x, q.z + sz * 0.65); ax = wx - pl.x; az = wz - pl.z;
      }
    }
    { // 途中に立っている人がいたら、よけて進む（2026-11-13・本人）：進む先 1.8m 以内で、進む線から 0.6m 以内の人を横へよける。よける側に通路の幅がなければ反対側
      const al = Math.hypot(ax, az) || 1, ux = ax / al, uz = az / al, nx = -uz, nz = ux; let sx = 0, sz = 0;
      for (const q of g.people) {
        if (q === AW.p || q.state === 'seated' || q.state === 'gone' || q.state === 'exit') continue;
        const rx = q.x - pl.x, rz = q.z - pl.z, t = rx * ux + rz * uz; if (t <= 0.05 || t > Math.min(1.8, d + 0.3)) continue;
        const cr = rx * nx + rz * nz; if (Math.abs(cr) > 0.6) continue; // cr：その人が進む線の左右どちらにどれだけずれているか
        let sg = cr > 0 ? -1 : 1; const room = (k) => { const wz = q.z + k * 0.6 * nz, [, cz] = SW._internal.aisleClamp(q.x + k * 0.6 * nx, wz); return Math.abs(cz - wz) < 0.05; }; // その側へよけた所が通路の中か
        if (Math.abs(nz) > 0.3 && !room(sg)) sg = -sg; // 通路のはしに寄りすぎるなら反対側から
        const w = (0.6 - Math.abs(cr)) / 0.6 * (1 - t / 1.8) * 1.8 + 0.25;
        sx += nx * sg * w; sz += nz * sg * w;
      }
      ax = ux + sx; az = uz + sz;
    }
    const y = inp.yaw, f = ax * -Math.sin(y) + az * -Math.cos(y), r = ax * Math.cos(y) - az * Math.sin(y), n = Math.hypot(f, r) || 1;
    let jx = r / n, jy = -f / n;
    if (AW.stk) { jx += AW.stk[0]; jy += AW.stk[1]; const m = Math.hypot(jx, jy); if (m > 1) { jx /= m; jy /= m; } } // スティックの分を足す
    inp.joyX = jx; inp.joyY = jy; AW.out = [jx, jy];
  }
  const AIM_ASSIST = false; // ねらいの吸いつき：2026-11-13 にやめた（本人：いらない）。true で戻る
  // ① ねらいの吸いつき（片手スティックのときだけ）：照準が人・空いた席の近く（画面のまん中から 55px 以内）に来たら、少しずつ寄せる
  //    すばやく回しているとき・歩いているときは寄せない（通りすぎたい・まっすぐ歩きたいので）
  function aimAssist(dt) {
    if (inp.joyX || inp.joyY || (JO && Math.hypot(JO.lx, JO.ly) > 0.6) || FACE || lookId != null) return; // 画面をなぞって見回しているあいだも寄せない
    const g = G, W = pland ? window.innerHeight : window.innerWidth, Hh = pland ? window.innerWidth : window.innerHeight;
    camera.updateMatrixWorld();
    let best = null, bd = 55 * 55;
    const cand = (x, y, z) => { _fv.set(x, y, z).project(camera); if (_fv.z > 1 || _fv.z < -1) return; const sx = (_fv.x + 1) / 2 * W - W / 2, sy = (1 - _fv.y) / 2 * Hh - Hh / 2, d = sx * sx + sy * sy; if (d < bd) { bd = d; best = { x, y, z }; } };
    for (const p of g.people) { if (p.state === 'gone' || p.state === 'exit') continue; cand(p.x, p.seat >= 0 ? 1.0 : 1.35, p.z); }
    if (g.player.seat < 0) for (const st of g.seats) if (st.occ < 0) cand(st.x, 0.45, st.z);
    if (!best) return;
    const c = camera.position, dx = best.x - c.x, dz = best.z - c.z, h = Math.hypot(dx, dz); if (h < 0.3) return;
    const k = Math.min(1, dt * 5);
    inp.yaw += angDiff(inp.yaw, Math.atan2(-dx, -dz)) * k;
    inp.pitch += (Math.max(-1.2, Math.min(1.2, Math.atan2(best.y - c.y, h))) - inp.pitch) * k * 0.6;
  }
  // 🔄 振り向く：車両の反対の端をまっすぐ向く（faceTick の FACE を使う）
  const turnT = () => profile.turnT || 0.45; // 振り向くのにかける秒数（0.2〜1。2026-11-13：はじめ 0.22 は速すぎた）
  function turnBack() { // 2026-11-13・本人：今の向きの 180 度ではなく、電車の進む向き（車両の長い向き＝x）に対して反対の端をまっすぐ向く
    if (!G || G.over) return;
    const tgt = -Math.sin(inp.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2; // いま +x 側を見ていれば -x の端へ、-x 側なら +x の端へ
    let d = tgt - inp.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > Math.PI - 1e-3) d = Math.PI;
    FACE = { y0: inp.yaw, y1: inp.yaw + d, p0: inp.pitch, p1: inp.pitch, t: 0, dur: turnT() }; track('振り向いた'); }
  function faceTick(dt) {
    autoWalk(dt);
    { // 🎯 ためているあいだ：照準のまわりのゲージと、落ちる所（当たる人がいればその人の足もと）に赤い輪
      const on = !!TH && canThrow(); $('thGauge').classList.toggle('hidden', !on); if (TH && !canThrow()) TH = null;
      if (thMark) { thMark.visible = on; if (on) { const g = G, pl = g.player, pw = thPow(); $('thGauge').style.setProperty('--p', pw.toFixed(3));
        const yw = inp.yaw, Rr = SW._internal.throwRange(pw), pl0 = { yaw: pl.yaw, pitch: pl.pitch }; pl.yaw = yw; pl.pitch = inp.pitch; const h = SW._internal.throwTarget(g, Rr); pl.yaw = pl0.yaw; pl.pitch = pl0.pitch;
        thMark.material.color.setHex(h.head ? 0xffd400 : 0xff5a3c); $('thGauge').classList.toggle('head', !!h.head); // 頭をねらえていたら金色（ヘッドショット）
        const d = h.id >= 0 ? h.t : Rr, [mx, mz] = SW._internal.aisleClamp(pl.x - Math.sin(yw) * d, pl.z - Math.cos(yw) * d); thMark.position.set(mx, 0.035, mz); const sc = h.id >= 0 ? 2.2 : 1; thMark.scale.set(sc, sc, 1); } }
    }
    if (awMark) { // 行き先に黄色い輪。人をタップしたときは、その人の足もとに大きめの輪（相手が動けばついていく）＝その人が光って見える
      const on = !!(AW && (AW.kind === 'floor' || (AW.kind === 'person' && AW.p))); awMark.visible = on;
      if (on) { const pp = AW.kind === 'person', sc = (pp ? 2.3 : 1) * (1 + 0.15 * Math.sin(performance.now() / 120)); awMark.position.set(pp ? AW.p.x : AW.tx, 0.03, pp ? AW.p.z : AW.tz); awMark.scale.set(sc, sc, 1); awMark.material.opacity = pp ? 0.6 : 0.9; }
    }
    if (JO && (state === 'play')) { inp.yaw -= JO.lx * 1.7 * sens() * dt; inp.pitch = Math.max(-1.2, Math.min(1.2, inp.pitch - JO.ly * 0.9 * sens() * dt)); }
    if (AIM_ASSIST && state === 'play' && G && !G.over && profile.joyFix === 'O') aimAssist(dt);
    if (TACT && !FACE) { // 向き終わって、ねらいがその相手に合ったらアクション（0.8 秒で合わなければやめる）
      const g = G, pr = g && g.prompt, ok = pr && (TACT.seat ? pr.act === 'sit' : pr.id === TACT.p.id && !['sit', 'ask', 'throw', 'pick'].includes(pr.act)); // 人をタップしたのに近くの席に座る、などにならないように（その相手へのアクションのときだけ）
      if (ok && state === 'play') { inp.action = true; track('タップで移動：もう一度タップでアクション'); TACT = null; } else if (performance.now() - TACT.t > 800) TACT = null;
    }
    if (!FACE) return;
    FACE.t = Math.min(1, FACE.t + dt / (FACE.dur || 0.22));
    const e = 1 - (1 - FACE.t) ** 3;
    inp.yaw = FACE.y0 + (FACE.y1 - FACE.y0) * e; inp.pitch = FACE.p0 + (FACE.p1 - FACE.p0) * e;
    if (FACE.t >= 1) FACE = null;
  }
  // 移動スティックの場所：自由（さわった所に出る）／固定・左下／固定・左下（片手用：ボタンも左へ）／固定・右下（片手用）
  // 片手用（右下 r・左下 L）は 2026-11-13 に一旦やめた（本人：使いにくすぎる）。選んでいた人は「自由」に戻す
  if (profile.joyFix === 'r' || profile.joyFix === 'L') { profile.joyFix = null; saveProfile(); }
  const joyFix = () => profile.joyFix || '';
  const OH_TURN = 0.4; // 片手スティックの外側（歩いている）ときの、向きの回り方（内側の 4 割くらい）
  const OH_RING = false; // 片手モードのスティックで視点も回す（点線の輪）か。2026-11-13 に一旦やめた（本人：スティックは移動だけ・視点は画面をなぞる・タップで移動）。true で前の形に戻る
  const OH_M = 60; // 片手スティックの、いちばん大きく動かしたときのずれ（px）
  const ohR = () => profile.ohR || 0.6; // 視点だけの範囲（スティックの半径に対する割合）
  const ringD = (r) => Math.round((r || ohR()) * OH_M * 2 + 48); // 輪の直径（スティックの台の中で。台は 150px）
  let joyS = () => 1; // スティックの大きさ（あとで、操作方法ごとの設定を読むものに入れかえる）
  // 🔄 振り向くボタンを出すか（2026-11-18・本人：ジャマ）：自分で決めていなければ（profile.turnBtn なし）片手モードのときだけ出す
  const turnBtnOn = () => (profile.turnBtn == null ? joyFix() === 'O' : !!profile.turnBtn);
  function applyJoy() { document.body.classList.toggle('noTurn', !turnBtnOn()); if ($('leTurnOn')) $('leTurnOn').checked = turnBtnOn(); const f = joyFix(); document.body.classList.toggle('joyfix', !!f); document.body.classList.toggle('joyR', f === 'r' || (f === 'O' && OH_RING)); document.body.classList.toggle('joyO', f === 'O' && OH_RING);
    const rg = $('joyRing'), d = ringD(); rg.style.width = rg.style.height = d + 'px'; rg.style.margin = (-d / 2) + 'px 0 0 ' + (-d / 2) + 'px';
    if ($('ohRow')) { /* 一時停止の「視点だけの範囲」は 2026-11-13 にやめた（感度・ボタン調整の画面で輪を見ながら） */ $('ohR').value = ohR(); $('ohV').textContent = Math.round(ohR() * 100) + '%'; const pv = $('ohPrev').firstChild; pv.style.width = pv.style.height = (d / 150 * 100) + '%'; }
    JO = null; applyLay(); document.body.classList.toggle('joyL1', f === 'L'); document.body.classList.toggle('joyRR', f === 'R'); joyKnob.style.transform = ''; if ($('joyMode')) $('joyMode').value = f; }
  // 感度・ボタン調整の中でも移動スティックを選べる（2026-11-13・本人：一時停止の中にしかなかった）。変えたら、その操作方法の並びで開き直す（ボタンの位置は操作方法ごとに覚えている）
  $('leJoy').addEventListener('change', () => { $('joyMode').value = $('leJoy').value; $('joyMode').dispatchEvent(new Event('change')); layOpen(); });
  $('joyMode').addEventListener('change', () => { profile.joyFix = $('joyMode').value || null; saveProfile(); applyJoy(); track('移動スティック：' + ({ l: '固定・左下', R: '固定・右下（ボタンは左）', O: '片手モード', L: '固定・左下（片手）', r: '固定・右下（片手）' }[profile.joyFix] || '自由')); });
  // 画面のタップ：「どこでも 2 回タップでアクション」（profile.dblTap）のとき（2026-11-13・本人と決めた形）
  //   1 回目：向きだけすぐ変える（遅れなし）。歩き出すのは 2 回目が来なかったとき（0.33 秒後）
  //   2 回目：向きを 1 回目の前に戻してからアクション（位置は動いていないので、ねらっていた相手にそのまま当たる）
  let STAP = null; // { t, q, tid, y0, p0, aw }：待っている 1 回目のタップ
  function screenTap(q) {
    if (!profile.dblTap) { tapFace(q); return; }
    const now = performance.now();
    if (STAP && now - STAP.t < 330 && Math.hypot(q.x - STAP.q.x, q.y - STAP.q.y) < 60) {
      clearTimeout(STAP.tid); inp.yaw = STAP.y0; inp.pitch = STAP.p0; FACE = null; AW = null; TACT = null; STAP = null;
      inp.action = true; track('画面を 2 回タップでアクション'); return;
    }
    if (STAP) clearTimeout(STAP.tid);
    const y0 = inp.yaw, p0 = inp.pitch;
    tapFace(q); TACT = null; // 2 回タップがアクションなので、「目の前の相手をタップでアクション」はしない
    const st = { t: now, q, y0, p0, aw: AW }; AW = null;
    st.tid = setTimeout(() => { if (STAP === st) { STAP = null; if (state === 'play' && st.aw && joyId == null) AW = st.aw; } }, 330); STAP = st;
  }
  let JT = null, lastTap = 0, lookPT = 0, lookV = 0; // lookPT・lookV：なぞる速さ（加速のとき） // トントン（2 回タップ）を見分ける
  // 片手スティック：輪の内側＝視点（ずらした分だけ回り続ける）、輪の外＝その向きへ歩く
  function joyOne(dx, dy) {
    // 輪（視点だけの範囲）はスティックの台より大きくもできる（最大 200%）：指のずれそのもので内側・外側を決め、ノブの見た目だけ台の中に収める
    const sc = joyS(), m = OH_M * sc, l = Math.hypot(dx, dy), k = l > m ? m / l : 1, R = ohR() * m;
    joyKnob.style.transform = `translate(${dx * k / sc}px,${dy * k / sc}px)`;
    if (l <= R) { inp.joyX = inp.joyY = 0; const dz = 4 * sc, c = Math.pow(l / R, 2) * 1.2; JO = l < dz ? null : { lx: dx / l * c, ly: dy / l * c }; joyKnob.classList.add('look'); joyKnob.classList.remove('move'); } // まん中はゆっくり、ふちほど速く（2 乗）
    else { const mag = 0.55 + 0.45 * Math.min(1, (l - R) / Math.max(m * 0.4, m - R)); inp.joyX = dx / l * mag; inp.joyY = dy / l * mag; JO = { lx: dx / l * Math.min(1, l / m) * OH_TURN, ly: 0 }; joyKnob.classList.add('move'); joyKnob.classList.remove('look'); } // 外側：歩きながら、左右にずらした分だけ控えめに向きも回る
  }

  $('ohR').addEventListener('input', () => { profile.ohR = Math.round(+$('ohR').value * 100) / 100; applyJoy(); });
  $('ohR').addEventListener('change', () => { saveProfile(); track('片手スティックの視点の範囲：' + Math.round(ohR() * 100) + '%'); });
  // ---- ボタンの位置と大きさを自分で決める
  //   操作方法（自由・固定・左下・固定・右下・片手スティック）ごと、縦向き・横向きごとに別々に覚える
  //   profile.lay3 = { 'O:p': { pos: { act: [x, y], ... }（画面に対する割合）, size: { act: 1.2, joy: 1.1, ... } }, ... }
  const LAY_KEYS = [['act', 'bAct', '✋', 'アクション'], ['punch', 'bPunch', '👊', 'パンチ'], ['guard', 'bGuard', '🛡', '踏ん張る'], ['turn', 'bTurn', '🔄', '振り向く'], ['joy', 'joy', '🕹', '移動']];
  const JOY_JA = { '': '自由', l: '固定・左下', R: '固定・右下', O: '片手モード' };
  const layO = () => (pland || window.innerWidth > window.innerHeight ? 'l' : 'p');
  const layKey = () => (joyFix() || 'free') + ':' + layO();
  const curLay = () => (profile.lay3 || {})[layKey()] || null;
  const scrWH = () => (pland ? [window.innerHeight, window.innerWidth] : [window.innerWidth, window.innerHeight]);
  const sizeOf = (k) => { const L = curLay(); return (L && L.size && L.size[k]) || 1; };
  joyS = () => sizeOf('joy');
  // 前の形（profile.lay・btnS・joyS：操作方法で共通）を、いまの操作方法のほうに引きつぐ
  if (!profile.lay3 && (profile.lay || profile.btnS || profile.joyS)) {
    profile.lay3 = {}; const m = joyFix() || 'free', b = profile.btnS || 1, j = profile.joyS || 1;
    for (const o of ['p', 'l']) { const pos = (profile.lay || {})[o] || {}; if (Object.keys(pos).length || b !== 1 || j !== 1) profile.lay3[m + ':' + o] = { pos, size: { act: b, punch: b, guard: b, joy: j } }; }
    delete profile.lay; delete profile.btnS; delete profile.joyS; saveProfile();
  }
  function applyLay() {
    const L = curLay(), P = (L && L.pos) || {};
    document.body.classList.toggle('customlay', !!(P.act || P.punch || P.guard || P.turn));
    const put = (el, v) => { if (v) { Object.assign(el.style, { left: v[0] * 100 + '%', top: v[1] * 100 + '%', right: 'auto', bottom: 'auto' }); } else { for (const k of ['left', 'top', 'right', 'bottom']) el.style[k] = ''; } };
    for (const [k, id] of LAY_KEYS) put($(id), P[k] && (k !== 'joy' || joyFix()) ? P[k] : null);
    put($('bSleep'), P.punch ? [P.punch[0], Math.max(0.05, P.punch[1] - 0.1)] : null); // 狸寝入りはパンチの上
    // 大きさ：ボタンは transform の scale（置いた場所が真ん中のまま）、スティックは台を scale して、さわれる範囲も広げる
    for (const [k, id] of [['act', 'bAct'], ['punch', 'bPunch'], ['guard', 'bGuard'], ['turn', 'bTurn'], ['punch', 'bSleep']]) { const el = $(id), s = sizeOf(k); el.style.transform = (el.style.left ? 'translate(-50%,-50%) ' : '') + (s !== 1 ? `scale(${s})` : ''); }
    const jz = $('joy'); jz.style.transform = jz.style.left ? 'translate(-50%,-50%)' : '';
    const js = joyS(); joyBase.style.transform = js !== 1 ? `scale(${js})` : '';
    if (joyFix() && js !== 1) { const w = Math.round((profile.joyFix === 'O' ? 190 : 170) * js) + 'px'; jz.style.width = jz.style.height = w; } else { jz.style.width = jz.style.height = ''; }
  }
  window.addEventListener('resize', () => setTimeout(applyLay, 50));
  applyJoy(); // ここで最初に一回（LAY_KEYS などができてから）
  let LE = null, LS = null, SEL = 'act'; // LE：置き場所　LS：大きさと輪（保存するまでの仮）　SEL：選んでいる丸
  function layPlace(h, v) { h.style.left = v[0] * 100 + '%'; h.style.top = v[1] * 100 + '%'; }
  // 編集の画面：丸をタップして選ぶと、その丸だけ大きさが変わる。輪のスライダーは片手スティックの点線の輪
  function laySizes() {
    for (const h of $('leBox').children) { const k = h.dataset.k, sz = Math.round(+h.dataset.base * (LS.sz[k] || 1)); h.style.width = h.style.height = sz + 'px'; h.classList.toggle('sel', k === SEL); }
    const rg = $('leBox').querySelector('.leRing'); if (rg) rg.style.width = rg.style.height = (ringD(LS.r) / 150 * 100) + '%';
    const nm = (LAY_KEYS.find((x) => x[0] === SEL) || [])[3] || '';
    $('leSel').textContent = (SEL === 'joy' && joyFix() === 'O' && OH_RING ? '片手スティック（視点・移動）' : nm); $('leB').value = LS.sz[SEL] || 1;
    $('leBv').textContent = Math.round((LS.sz[SEL] || 1) * 100) + '%'; $('leRv').textContent = Math.round(LS.r * 100) + '%';
  }
  $('leB').addEventListener('input', () => { LS.sz[SEL] = +$('leB').value; laySizes(); });
  $('leR').addEventListener('input', () => { LS.r = +$('leR').value; laySizes(); });
  $('leSens').addEventListener('input', () => { profile.sens = Math.round(+$('leSens').value * 10) / 10; $('leSensV').textContent = profile.sens.toFixed(1) + '倍'; showSens(); });
  for (const id of ['leTurn', 'turnR']) {
    $(id).addEventListener('input', () => { profile.turnT = Math.round(+$(id).value * 100) / 100; for (const [i2, v2] of [['leTurn', 'leTurnV'], ['turnR', 'turnV']]) { $(i2).value = turnT(); $(v2).textContent = turnT().toFixed(2) + '秒'; } });
    $(id).addEventListener('change', () => { saveProfile(); track('振り向く速さ：' + turnT().toFixed(2) + '秒'); turnBack(); }); // 離したら一回振り向いて見せる
  }
  const accK = () => profile.accelK || 1;
  const accUI = () => { $('leAKrow').classList.toggle('hidden', !profile.lookAccel); $('leAK').value = accK(); $('leAKV').textContent = accK().toFixed(1) + '倍'; };
  // タブ：🖐 ボタンの位置・大きさ ／ 👀 感度・操作（2026-11-13：設定がふえてパネルが画面をおおい、ボタンを動かす所が分からなかったため）
  function leTab(k) { for (const [t, id] of [['B', 'lePaneB'], ['S', 'lePaneS']]) { $(id).classList.toggle('hidden', t !== k); $('leTab' + t).classList.toggle('on', t === k); } }
  // ▾ 小さく：パネルをたたんで、タイトルと保存だけにする（横向きでパネルがボタンにかかるとき用・2026-11-14）
  const leMini = (on) => { $('layEdit').classList.toggle('mini', on); $('leMin').textContent = on ? '▴ ひらく' : '▾ 小さく'; };
  $('leMin').addEventListener('click', () => leMini(!$('layEdit').classList.contains('mini')));
  $('leTabB').addEventListener('click', () => leTab('B')); $('leTabS').addEventListener('click', () => leTab('S'));
  $('leAK').addEventListener('input', () => { profile.accelK = Math.round(+$('leAK').value * 10) / 10; accUI(); });
  $('leAK').addEventListener('change', () => { saveProfile(); track('視点の加速の強さ：' + accK().toFixed(1)); });
  $('leDbl').addEventListener('change', () => { profile.dblTap = $('leDbl').checked ? 1 : 0; saveProfile(); track('どこでも 2 回タップ：' + (profile.dblTap ? 'オン' : 'オフ')); });
  $('leTurnOn').addEventListener('change', () => { profile.turnBtn = $('leTurnOn').checked ? 1 : 0; saveProfile(); applyJoy(); track('振り向くボタン：' + (profile.turnBtn ? '出す' : '出さない')); });
  $('leTap').addEventListener('change', () => { profile.tapWalk = $('leTap').checked ? 1 : 0; if (!profile.tapWalk) AW = null; $('leNote').classList.toggle('hidden', !profile.tapWalk); saveProfile(); track('タップで移動：' + (profile.tapWalk ? 'オン' : 'オフ')); });
  $('leAccel').addEventListener('change', () => { profile.lookAccel = $('leAccel').checked ? 1 : 0; accUI(); saveProfile(); track('視点の加速：' + (profile.lookAccel ? 'オン' : 'オフ')); });
  $('turnR').value = turnT(); $('turnV').textContent = turnT().toFixed(2) + '秒';
  $('leSens').addEventListener('change', () => { saveProfile(); track('感度を変えた：' + (profile.sens || 1).toFixed(1)); });
  function layOpen() {
    const box = $('leBox'), [W, H] = scrWH(), L = curLay(); box.innerHTML = ''; LE = {};
    LS = { sz: Object.assign({}, (L && L.size) || {}), r: ohR() }; $('leR').value = LS.r;
    $('leRrow').classList.toggle('hidden', !(joyFix() === 'O' && OH_RING));
    $('leNote').classList.toggle('hidden', profile.tapWalk === 0); $('leTap').checked = profile.tapWalk !== 0; $('leTurnOn').checked = turnBtnOn(); $('leDbl').checked = !!profile.dblTap;
    $('leJoy').value = joyFix() || '';
    $('leTitle').textContent = '🎛 感度・ボタン調整（' + JOY_JA[joyFix()] + '・' + (layO() === 'l' ? '横' : '縦') + '）'; leTab('B');
    $('leSens').value = profile.sens || SENS0; $('leSensV').textContent = (profile.sens || SENS0).toFixed(1) + '倍';
    $('leAccel').checked = !!profile.lookAccel; accUI();
    $('leTurn').value = turnT(); $('leTurnV').textContent = turnT().toFixed(2) + '秒';
    $('touch').classList.remove('hidden');
    for (const [k, id, ic, nm] of LAY_KEYS) {
      if (k === 'joy' && !joyFix()) continue;
      const el = k === 'joy' ? $('joyBase') : $(id); if (!el || el.offsetParent === null) continue;
      const r = el.getBoundingClientRect(), c = tp({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }), sz = Math.max(56, Math.round(Math.max(r.width, r.height)));
      LE[k] = [c.x / W, c.y / H];
      const h = document.createElement('div'); h.className = 'leH'; h.dataset.k = k; h.dataset.base = sz / sizeOf(k); h.innerHTML = (k === 'joy' && joyFix() === 'O' && OH_RING ? '<i class="leRing"></i>' : '') + `<span>${ic}</span>${nm}`; layPlace(h, LE[k]); box.appendChild(h);
    }
    if (!LE[SEL]) SEL = Object.keys(LE)[0] || 'act';
    laySizes();
    $('pause').classList.add('hidden'); $('layEdit').classList.remove('hidden');
  }
  (function layDrag() {
    const box = $('layEdit'); let cur = null;
    box.addEventListener('pointerdown', (e) => { const h = e.target.closest('.leH'); if (!h) return; cur = h; $('layEdit').classList.add('drag'); SEL = h.dataset.k; laySizes(); h.setPointerCapture(e.pointerId); e.preventDefault(); });
    box.addEventListener('pointermove', (e) => { if (!cur) return; const q = tp(e), [W, H] = scrWH(), v = [Math.max(0.06, Math.min(0.94, q.x / W)), Math.max(0.1, Math.min(0.96, q.y / H))]; LE[cur.dataset.k] = v; layPlace(cur, v); });
    const up = () => { cur = null; $('layEdit').classList.remove('drag'); }; box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  })();
  const layClose = () => { $('layEdit').classList.add('hidden'); leMini(false); if (state === 'pause') show('pause'); };
  $('bLay').addEventListener('click', () => { if (!G) { titleToast('遊んでいるときに、一時停止の画面から動かせます'); return; } layOpen(); track('ボタンの位置を動かすを開いた'); });
  $('leSave').addEventListener('click', () => { profile.lay3 = profile.lay3 || {}; profile.lay3[layKey()] = { pos: LE, size: LS.sz }; profile.ohR = LS.r; saveProfile(); applyJoy(); layClose(); track('ボタンの位置を保存した（' + JOY_JA[joyFix()] + '・' + (layO() === 'l' ? '横' : '縦') + '）'); });
  $('leReset').addEventListener('click', () => { if (profile.lay3) delete profile.lay3[layKey()]; saveProfile(); applyJoy(); layOpen(); });
  $('leX').addEventListener('click', layClose);
  // 右上の ✕（2026-11-13・本人：一時停止のボタンと重なっていて、一時停止が優先されていた）：保存せずに閉じて、そのままゲームにもどる
  //   指を離したときに閉じる。そのあとに来る「クリック」が下の一時停止ボタンに当たらないよう、preventDefault で止める
  const leXClose = () => { layClose(); if (state === 'pause') $('bResume').click(); track('感度・ボタン調整を ✕ で閉じた'); };
  $('leXTop').addEventListener('touchstart', e => { e.stopPropagation(); }, { passive: true });
  $('leXTop').addEventListener('touchend', e => { e.preventDefault(); e.stopPropagation(); leXClose(); }, { passive: false });
  $('leXTop').addEventListener('click', e => { e.stopPropagation(); leXClose(); });
  joyEl.addEventListener('touchstart', e => {
    initAudio();
    const t = e.changedTouches[0], q = tp(t); joyId = t.identifier; joyO = q;
    JT = { t: performance.now(), x: q.x, y: q.y, mv: false };
    if (joyFix()) { // 固定：スティックのまん中から、どれだけずらしたかで動く
      const r = joyBase.getBoundingClientRect(); joyO = tp({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
      const dx0 = q.x - joyO.x, dy0 = q.y - joyO.y;
      if (joyFix() === 'O' && OH_RING) joyOne(dx0, dy0);
      else { const sc = joyS(), l0 = Math.hypot(dx0, dy0), m0 = 48 * sc, k0 = l0 > m0 ? m0 / l0 : 1; joyKnob.style.transform = `translate(${dx0 * k0 / sc}px,${dy0 * k0 / sc}px)`; inp.joyX = dx0 * k0 / m0; inp.joyY = dy0 * k0 / m0; }
      e.preventDefault(); return;
    }
    const H = pland ? window.innerWidth : window.innerHeight;
    joyBase.style.display = 'block'; joyBase.style.left = q.x + 'px'; joyBase.style.top = (q.y - (H - joyEl.offsetHeight)) + 'px';
    joyKnob.style.transform = ''; $('joyHint').style.display = 'none'; e.preventDefault();
  }, { passive: false });
  window.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId && JT && !JT.mv) { const q = tp(t); if (Math.hypot(q.x - JT.x, q.y - JT.y) > 12) JT.mv = true; }
      if (t.identifier === joyId && joyFix() === 'O' && OH_RING) { const q = tp(t); joyOne(q.x - joyO.x, q.y - joyO.y); }
      else if (t.identifier === joyId) {
        const sc = joyS(), q = tp(t); let dx = q.x - joyO.x, dy = q.y - joyO.y; const l = Math.hypot(dx, dy), m = 48 * sc;
        if (l > m) { dx *= m / l; dy *= m / l; }
        joyKnob.style.transform = `translate(${dx / sc}px,${dy / sc}px)`;
        inp.joyX = dx / m; inp.joyY = dy / m;
      } else if (t.identifier === lookId) {
        const q = tp(t), dx = q.x - lookP.x, dy = q.y - lookP.y; lookP = q;
        lookMv += Math.abs(dx) + Math.abs(dy); if (lookMv > 10) { FACE = null; if (AW) { AW = null; inp.joyX = inp.joyY = 0; } if (STAP) { clearTimeout(STAP.tid); STAP = null; } } // スライドしたら自動の歩きは止まる（2026-11-13・本人）
        // 加速（profile.lookAccel）：なぞる速さ（px/ミリ秒・少しならす）で回る量を 0.5〜3 倍に。ゆっくり＝細かく、速く＝大きく
        let ac = 1;
        if (profile.lookAccel) { const now = performance.now(), dtm = Math.max(4, now - (lookPT || now - 16)); lookPT = now; lookV = lookV * 0.6 + (Math.hypot(dx, dy) / dtm) * 0.4; ac = Math.min(3, Math.max(0.5, 0.5 + lookV * 0.9)); ac = Math.min(6, Math.max(0.15, 1 + (ac - 1) * accK())); } // 加速の強さ（profile.accelK・0.3〜3 倍・はじめ 1）：1 倍からのずれを大きく・小さく
        inp.yaw -= dx * 0.0062 * sens() * ac; inp.pitch = Math.max(-1.2, Math.min(1.2, inp.pitch - dy * 0.0062 * sens() * ac));
      }
    }
    if (state === 'play') e.preventDefault();
  }, { passive: false });
  const endTouch = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        // ③ 片手スティックをトントン（すばやく 2 回タップ）でアクション
        const now = performance.now();
        if (profile.tapWalk !== 0 && JT && !JT.mv && now - JT.t < 300) { if (now - lastTap < 500) { if (state === 'play') { inp.action = true; track('スティックをトントンでアクション'); } lastTap = 0; } else lastTap = now; }
        JT = null;
        joyId = null; inp.joyX = inp.joyY = 0; JO = null; joyKnob.classList.remove('look', 'move'); joyKnob.style.transform = ''; joyBase.style.display = 'none'; $('joyHint').style.display = ''; }
      if (t.identifier === lookId) { lookId = null; if (lookMv < 10 && performance.now() - lookT0 < 350 && state === 'play') screenTap(tp(t)); }
    }
  };
  window.addEventListener('touchend', endTouch); window.addEventListener('touchcancel', endTouch);
  canvas.addEventListener('touchstart', e => {
    initAudio();
    if (state !== 'play') return;
    const t = e.changedTouches[0];
    if (lookId == null) { lookId = t.identifier; lookP = tp(t); lookMv = 0; lookT0 = performance.now(); lookPT = 0; lookV = 0; }
    e.preventDefault();
  }, { passive: false });
  function holdBtn(el, down, up) {
    let tid = null;
    const release = () => { if (tid === null && !el.classList.contains('down')) return; tid = null; el.classList.remove('down'); up && up(); };
    el.addEventListener('touchstart', e => { initAudio(); tid = e.changedTouches[0].identifier; el.classList.add('down'); down(); e.preventDefault(); e.stopPropagation(); }, { passive: false });
    el.addEventListener('touchend', e => { release(); e.preventDefault(); }, { passive: false });
    el.addEventListener('touchcancel', release);
    // 念のため：画面のどこで離しても、押していた指なら解除する
    const winEnd = (e) => { if (tid !== null && [...e.changedTouches].some((t) => t.identifier === tid)) release(); };
    window.addEventListener('touchend', winEnd); window.addEventListener('touchcancel', winEnd);
    el.addEventListener('mousedown', e => { down(); e.stopPropagation(); }); el.addEventListener('mouseup', () => { up && up(); });
  }
  holdBtn($('bAct'), () => { inp.action = true; });
  holdBtn($('bPunch'), punchDown, punchUp);
  holdBtn($('bTurn'), () => turnBack());
  holdBtn($('bGuard'), () => { inp.braceTouch = true; inp.bracePressed = true; }, () => { inp.braceTouch = false; });
  holdBtn($('bSleep'), () => { inp.fakeSleep = true; });

  // 隠しコマンド
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
  let kIdx = 0;
  function konami(code) {
    if (state !== 'title') return;
    kIdx = code === KONAMI[kIdx] ? kIdx + 1 : (code === KONAMI[0] ? 1 : 0);
    if (kIdx === KONAMI.length) { kIdx = 0; unlock('hard', '満員地獄モードが開放された！'); }
  }
  let logoTaps = 0, logoTimer = 0;
  $('logo').addEventListener('click', () => {
    logoTaps++; clearTimeout(logoTimer); logoTimer = setTimeout(() => logoTaps = 0, 1500);
    $('logo').style.transform = 'scale(' + (1 + logoTaps * 0.02) + ')';
    if (logoTaps >= 7) { logoTaps = 0; $('logo').style.transform = ''; unlock('jiji', '敬老の日モードが開放された！'); }
    // スワイプでの上下左右（スマホ用のコナミコマンド）
  });
  function unlock(k, msg) {
    if (!profile.unlock[k]) track('隠しモード開放：' + ({ endless: '終点なし', hard: '満員地獄', jiji: '敬老の日' }[k] || k));
    if (!profile.unlock[k]) { profile.unlock[k] = true; saveProfile(); }
    titleToast(msg); sfx('clear'); renderModes();
  }
  function titleToast(msg) { const el = document.createElement('div'); el.className = 'toast good'; el.textContent = msg; el.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 16px);transform:translateX(-50%);z-index:60'; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); }
  // スマホ：タイトルでスワイプ上上下下左右左右→ロゴ2回タップ
  (function swipeKonami() {
    let sx = 0, sy = 0; const seq = [];
    window.addEventListener('touchstart', e => { if (state !== 'title') return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    window.addEventListener('touchend', e => {
      if (state !== 'title') return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return;
      seq.push(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp'));
      while (seq.length > 8) seq.shift();
      if (seq.join() === KONAMI.slice(0, 8).join()) { seq.length = 0; unlock('hard', '満員地獄モードが開放された！'); }
    }, { passive: true });
  })();

  // ================================================================ HUD
  const hud = { stam: -1, karma: -1, toku: -1, st: '', sub: '', prompt: '', target: '', skills: '', buffs: '' };
  // スキル：タップ（クリック）で使う／長押し（マウスを乗せる）で説明。はじめての 1 回は説明を出して、もう一回タップで使う
  const skillsEl = $('skills');
  const skTip = document.createElement('div'); skTip.id = 'skTip'; skTip.className = 'hidden'; skillsEl.appendChild(skTip);
  let skTipT = 0;
  const skBtns = []; // スキルのボタン（skillsEl.children は先頭が説明の吹き出しなので、ずれないようにこちらを使う）
  function showSkTip(i, first, ms) {
    const s = SW.SKILLS[i], cost = G ? SW.skillCost(G, i) : s.cost;
    skTip.innerHTML = `<b>${s.icon} ${s.name}</b>（${cost}徳）<br>${s.desc}` + (s.karma ? `<br><span class="k">⚠ 悪いこと：カルマ +${s.karma}</span>` : '') +
      `<small>${first ? '👆 もう一回タップで使う' : isTouch ? '長押しで説明・タップで使う' : 'クリック（または ' + (SLOT.indexOf(i) + 1) + ' キー）で使う'}</small>`;
    skTip.classList.remove('hidden'); clearTimeout(skTipT); if (ms) skTipT = setTimeout(hideSkTip, ms);
  }
  function hideSkTip() { clearTimeout(skTipT); skTip.classList.add('hidden'); }
  // スキルのセット（付け替えできる・7 つまで）：SLOT[ボタンの番号] = SW.SKILLS の番号
  const SK_MAX = 7, SK_DEF = ['glasses', 'drink', 'brainwash', 'force', 'legs', 'protein', 'confess'];
  let SLOT = [];
  function loadout() { const l = (profile.loadout || SK_DEF).filter((k) => SW.SKILLS.some((s) => s.key === k && !s.vs)).slice(0, SK_MAX); return l.length ? l : SK_DEF; }
  const SK_NORM = () => SW.SKILLS.filter((s) => !s.vs); // ふだんのセットにえらべるスキル（🆚 たいせんだけのスキルはのぞく）
  function buildSkillBar() {
    for (const b of skBtns) b.remove(); skBtns.length = 0;
    SLOT = loadout().map((k) => SW.SKILLS.findIndex((s) => s.key === k));
    if (G && SW.vsOn(G)) SW.SKILLS.forEach((s, i) => { if (s.vs) SLOT.push(i); }); // 🆚 たいせんのときだけ、📸 スマホで撮る・🕶 気配を消す を 8・9 番目に足す（2026-12-16）
    hud.skVs = !!(G && SW.vsOn(G)); $('skills').classList.toggle('n9', SLOT.length > 7);
    SLOT.forEach((si, slot) => addSkillBtn(si, slot));
    hud.skills = '';
  }
  function addSkillBtn(i, slot) {
    const s = SW.SKILLS[i];
    const b = document.createElement('button'); b.className = 'sk';
    b.innerHTML = `<kbd>${slot + 1}</kbd>${s.icon}<small class="skc">${s.cost}</small><div class="cd" style="height:0"></div>`;
    const use = () => { initAudio(); if (state === 'play') inp.skill = i; };
    let hold = 0, long = false;
    b.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation(); long = false; b.classList.add('down');
      clearTimeout(hold); hold = setTimeout(() => { long = true; showSkTip(i, false); }, 420);
    }, { passive: false });
    const end = (e) => {
      if (e) e.preventDefault(); clearTimeout(hold); b.classList.remove('down');
      if (long) { skTipT = setTimeout(hideSkTip, 1800); return; }
      profile.skSeen = profile.skSeen || {};
      if (!profile.skSeen[s.key]) { profile.skSeen[s.key] = 1; saveProfile(); showSkTip(i, true, 4000); return; } // はじめて：まず説明
      hideSkTip(); use();
    };
    b.addEventListener('touchend', end, { passive: false });
    b.addEventListener('touchcancel', () => { clearTimeout(hold); b.classList.remove('down'); hideSkTip(); });
    b.addEventListener('mouseenter', () => { if (!isTouch) showSkTip(i, false); });
    b.addEventListener('mouseleave', () => { if (!isTouch) hideSkTip(); });
    b.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); if (!isTouch) use(); });
    skillsEl.appendChild(b); skBtns.push(b);
  }
  buildSkillBar();
  $('skillHelp').innerHTML = `<div class="small" style="color:var(--sub);margin:2px 0 4px">${isTouch ? 'スキルのボタンは<b>長押しで説明</b>・タップで使う' : 'スキルのボタンに<b>マウスを乗せると説明</b>・クリックか数字キーで使う'}</div>` + SK_NORM().map(s => `<div style="font-size:13px;margin:3px 0">${s.icon} <b>${s.name}</b>（${s.cost}徳）… ${s.desc}</div>`).join('');
  function addToast(text, kind) {
    const box = $('toasts');
    const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = text; box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 2800);
  }
  let popN = 0;
  function addPop(html, cls) {
    const el = document.createElement('div'); el.className = 'pop ' + (cls || ''); el.innerHTML = html;
    el.style.top = ((popN++ % 3) * 30) + 'px'; $('pops').appendChild(el); setTimeout(() => el.remove(), 1850);
  }
  let warnT = 0, annT = 0, targetT = 0;
  const tgtV = new T3.Vector3();
  function placeTarget(g) {
    const el = $('target');
    const p = g.aim >= 0 && g.aim < SW.PID ? SW.person(g, g.aim) : null;
    if (!p || el.classList.contains('hidden')) { if (el.style.top) el.style.top = ''; return; }
    const H = $('hud').clientHeight || window.innerHeight;
    tgtV.set(p.x, SW._internal.headY(p) - 0.2, p.z).project(camera); // あごの少し下
    if (tgtV.z > 1) { el.style.top = ''; return; }
    let y = (1 - tgtV.y) / 2 * H + 4;
    y = Math.max(H / 2 + 22, Math.min(y, H - el.offsetHeight - (isTouch ? 150 : 100))); // 照準のすぐ下より上には出さない・下のボタンに重ねない
    el.style.top = Math.round(y) + 'px';
  }
  function updateHUD(g, dt) {
    { // 🚨 殴られたあと、通報できる残り時間（2026-11-15・本人）
      const pl = g.player, h = pl && pl.hitBy, me = g.multi && g.players[MP.me];
      const left = h && g.multi && !g.coop && state === 'play' && MP.active && MP.follow < 0 && me && !me.out ? Math.ceil(SW.REPORT_T - (g.t - h.t)) : 0;
      const txt = left > 0 ? '🚨 通報できる あと ' + left + ' 秒（ドア横の非常通報ボタン）' : '';
      if (txt !== hud.rep) { hud.rep = txt; $('repTag').textContent = txt; $('repTag').classList.toggle('hidden', !txt); }
    }
    { const me = g.players && g.players[MP.me], on = state === 'play' && SW.vsOn(g) && MP.active && !MP.spect && MP.follow < 0 && !RP.active && me && !me.out && g.phase === 'stop' && !me.pl.plat && me.pl.vsRepSt !== g.station; if ($('vsRepB').classList.contains('hidden') === on) $('vsRepB').classList.toggle('hidden', !on);
      const vp = state === 'play' && SW.vsOn(g); if (document.body.classList.contains('vsPlay') !== vp) { document.body.classList.toggle('vsPlay', vp); $('tpvBtn').textContent = tpvPlay() ? '👁' : '🎥'; } } // 🆚 たいせん中は精神・カルマのバーを隠す // 🆚 通報ボタン（停車中・1 駅 1 回）
    { const on = state === 'play' && !!g.anon && MP.active && !MP.spect && MP.follow < 0 && !RP.active && !(g.players[MP.me] && g.players[MP.me].out); if ($('gestW').classList.contains('hidden') === on) { $('gestW').classList.toggle('hidden', !on); if (!on) $('gestPop').classList.add('hidden'); } }
    { const c = !!(g.player && g.player.carrying && g.player.seat < 0); if (c !== hud.thr) { hud.thr = c; $('bPunch').innerHTML = c ? '<span>🎯</span>投げる' : '<span>👊</span>パンチ'; $('bPunch').classList.toggle('thr', c);
      if (c && !profile.thTip2) { profile.thTip2 = 1; saveProfile(); addToast('🎯 落とし物は投げつけられる！ パンチを長押し（ためるほど遠くへ）。悪者に当てれば一撃（落とし物はこわれる）', 'info'); } } }
    const pl = g.player;
    const st = Math.ceil(pl.stamina);
    if (st !== hud.stam) { hud.stam = st; $('stamF').style.width = st + '%'; $('stamV').textContent = st; $('stamBar').classList.toggle('danger', st < 30); $('stamF').style.background = st < 30 ? 'linear-gradient(90deg,#b8261d,#ff5a4f)' : st < 50 ? 'linear-gradient(90deg,#c9971c,#f2c23a)' : ''; }
    const ka = Math.floor(pl.karma);
    const mi = Math.ceil(pl.mind == null ? 100 : pl.mind);
    if (mi !== hud.mind) { hud.mind = mi; $('mindF').style.width = mi + '%'; $('mindV').textContent = mi; $('mindBar').classList.toggle('danger', mi <= 25); }
    if (ka !== hud.karma) { hud.karma = ka; $('karmaF').style.width = ka + '%'; $('karmaV').textContent = ka; $('karmaBar').classList.toggle('danger', ka >= 75); }
    // スコア（集めた徳の合計。スキルを使っても減らない）と、スキルに使える徳を分けて出す
    const scoreNow = Math.max(0, pl.earned + (g.stats.stations - (pl.stBase || 0)) * 10 - Math.round(pl.karma));
    if (scoreNow !== hud.toku) { hud.toku = scoreNow; $('toku').textContent = scoreNow; }
    if (pl.toku !== hud.wallet) { hud.wallet = pl.toku; $('walletV').textContent = pl.toku; }
    $('combo').textContent = pl.combo > 1 && g.t - pl.lastDeedT < SW.C.COMBO_WINDOW ? '善行コンボ ×' + Math.min(2.5, 1 + 0.25 * (pl.combo - 1)).toFixed(2).replace(/0$/, '') + '（' + Math.ceil(SW.C.COMBO_WINDOW - (g.t - pl.lastDeedT)) + '秒）' : '';
    // 駅
    const last = SW.lastStation(g);
    const total = g.endless ? '∞' : last;
    let sName, sSub, prog;
    if (g.phase === 'travel') { sName = '次は ' + SW.stationName(g, g.station + 1); sSub = (g.station + 1) + ' / ' + total + ' 駅目' + (g.station + 1 === last ? (g.loop ? '（ここで 1 周）' : '（終点）') : '') + '・出口 ' + ((g.nextDoorSide || 1) > 0 ? '右' : '左') + '側'; prog = g.phaseT / SW.C.T_TRAVEL; }
    else { sName = g.platWait ? '環状線のホーム' : SW.stationName(g, g.station) + ' 停車中'; sSub = g.platWait ? '🚉 電車を待っています' : (g.doorsOpen ? 'ドアが開いています' : 'まもなく発車') + '（' + ((g.doorSide > 0) ? '右' : '左') + '側）'; prog = 1; }
    if (sName !== hud.st) { hud.st = sName; $('stName').textContent = sName; }
    if (sSub !== hud.sub) { hud.sub = sSub; $('stSub').textContent = sSub; }
    $('stProg').firstChild.style.width = (prog * 100).toFixed(1) + '%';
    // ボス駅の様子（あと何人でクリアか）
    const bst = SW.bossStatus(g);
    let bt = bst ? (bst.ok ? '✅ ' : '⚠ ') + bst.name + '　' + bst.text : '';
    if (SW.vsOn(g)) { // 🆚 区間イベント・指名手配（2026-12-16）
      if (hud.skVs !== true) buildSkillBar();
      const ev = SW.vsEvNow(g) && SW.VS_EV[g.vsEv.k], dk = SW.vsDarkNow(g), B = g.vsBounty;
      const t = [dk ? '🌑 停電で真っ暗！' : ev ? ev.icon + ' ' + ev.name : '', B ? (B.j === MP.me ? '📰 あなたが手配中' : '📰 手配「' + B.tr + '」') : ''].filter(Boolean).join('\n');
      if (t) bt = bt ? bt + '\n' + t : t;
      if (dk !== hud.dark) { hud.dark = dk; $('vsDark').classList.toggle('on', dk); }
    } else { if (hud.skVs === true) buildSkillBar(); if (hud.dark) { hud.dark = false; $('vsDark').classList.remove('on'); } }
    if (bt !== hud.boss) { hud.boss = bt; $('stBoss').textContent = bt; $('stBoss').classList.toggle('hidden', !bt); $('stBoss').classList.toggle('ok', !!(bst && bst.ok)); }
    // バフ
    const bl = [];
    for (const k in pl.buffs) { const s = SW.SKILLS.find(s => s.key === k); bl.push(k === 'transfer' ? s.icon + ' 案内中' : k === 'disguise' ? '👴 変装中（お年寄りに見えている）' + Math.ceil(pl.buffs[k]) + '秒' : k === 'cam' ? '📸 録画中 ' + Math.ceil(pl.buffs[k]) + '秒' : k === 'shadow' ? '🕶 気配を消している ' + Math.ceil(pl.buffs[k]) + '秒' : s.icon + ' ' + Math.ceil(pl.buffs[k]) + '秒'); }
    if (pl.mode) bl.push((pl.mode === 'brainwash' ? '🌀' : '💪') + ' 照準中 ' + Math.ceil(pl.modeT) + '秒');
    { const bag = (pl.vsBag || []).filter((w) => w.known), own = bag.filter((w) => w.by === g.pi).length, oth = bag.length - own; // 👛 なすりつけ（2026-12-16）
      if (own) bl.push('👛 スった財布（次の駅を出れば +' + SW.VS.STEAL + '・調べられたら −' + SW.VS.CAUGHT + '）');
      if (oth) bl.push('🎒 入れられた財布（だれかに入れ返そう）'); }
    // 落とし物の持ち主の表示
    // PC：画面の上のまん中に大きなカード。スマホ縦：右上のあいているところに小さなカード。スマホ横：左上の小さな表示
    {
      const it = pl.carrying, mini = isTouch && isPortrait();
      let html = '';
      if (it && (!isTouch || mini)) {
        const o = it.owner != null ? SW.person(g, it.owner) : null;
        const sw = o && o.look && o.look.top ? `<i style="background:${o.look.top}"></i>` : '';
        const gone = it.ownerGone || (it.owner != null && (!o || o.state === 'gone'));
        html = mini
          ? `<b>👜 ${esc(it.name)}</b>` + (gone ? '<span class="cw">持ち主は降りた→駅員へ</span>' : it.hint ? `<span>${sw}<em>${esc(it.hint)}</em></span>` + (it.ownerLeaving ? '<span class="cw">⚠ もうすぐ降りる！</span>' : '') : '')
          : `<b>👜 ${esc(it.name)}を持っている</b>` + (gone ? '<span class="cw">持ち主は降りた → 次の駅で、開いたドアの近くの駅員へ</span>'
            : it.hint ? `<span>持ち主：${sw}<em>${esc(it.hint)}</em></span>` + (it.ownerLeaving ? '<span class="cw">⚠ 持ち主がもうすぐ降りる！</span>' : '') : '');
      }
      const key = (mini ? 'm' : '') + html;
      if (key !== hud.carry) { hud.carry = key; $('carryCard').innerHTML = html; $('carryCard').classList.toggle('hidden', !html); $('carryCard').classList.toggle('mini', mini); }
      if (it && isTouch && !mini) {
        const o = it.owner != null ? SW.person(g, it.owner) : null;
        const gone = it.ownerGone || (it.owner != null && (!o || o.state === 'gone'));
        const sw = o && o.look && o.look.top ? `<i class="sw" style="background:${o.look.top}"></i>` : '';
        bl.push('👜 ' + esc(it.name) + (gone ? '→駅員へ' : it.hint ? '→' + sw + esc(it.hint) + (it.ownerLeaving ? '（降りそう！）' : '') : 'を持っている'));
      }
    }
    const bs = bl.join('|');
    if (bs !== hud.buffs) { hud.buffs = bs; $('buffs').innerHTML = bl.map(b => `<span class="buff">${b}</span>`).join(''); document.body.classList.toggle('hasbuff', bl.length > 0); }
    // スキル
    SLOT.forEach((i, slot) => {
      const s = SW.SKILLS[i], cost = SW.skillCost(g, i);
      const el = skBtns[slot]; if (!el) return;
      const on = !!pl.buffs[s.key] || pl.mode === s.key;
      const off = pl.toku < cost || (s.key === 'confess' && pl.confessCD > 0) || (s.key === 'drink' && pl.drinkCD > 0) || (s.key === 'drink' && SW.hasRule(g, 'nodrink'));
      const key = cost + (on ? 'o' : '') + (off ? 'x' : '');
      if (el.dataset.k !== key) { el.dataset.k = key; el.classList.toggle('on', on); el.classList.toggle('off', off && !on); el.querySelector('.skc').textContent = cost; }
      const cd = el.querySelector('.cd');
      if (s.key === 'confess') cd.style.height = (pl.confessCD / 30 * 100) + '%';
      else if (s.key === 'drink' && pl.drinkCD > 0) cd.style.height = (pl.drinkCD / 30 * 100) + '%';
      else if (s.dur && pl.buffs[s.key]) cd.style.height = (pl.buffs[s.key] / s.dur * 100) + '%';
      else cd.style.height = '0';
    });
    // プロンプト
    const pr = g.prompt;
    const ptxt = pr ? pr.label : '';
    if (ptxt !== hud.prompt) {
      hud.prompt = ptxt;
      $('prompt').classList.toggle('hidden', !ptxt || isTouch);
      $('prompt').innerHTML = ptxt ? `<kbd>${noLock ? 'E' : 'E/クリック'}</kbd>${ptxt}` : '';
      $('bActL').textContent = ptxt ? (ptxt.length > 7 ? ptxt.slice(0, 7) + '…' : ptxt) : 'アクション';
      $('bAct').classList.toggle('dim', !ptxt);
      if (isTouch && ptxt) { $('prompt').classList.remove('hidden'); $('prompt').textContent = '✋ ' + ptxt; }
    }
    $('bSleep').classList.toggle('hidden', pl.seat < 0);
    // ボタンの文字は変わったときだけ書きかえる（押している最中に中身を作り直すと、指を離したのが届かなくなる）
    const sleepH = pl.fakeSleep ? '<span style="font-size:18px">👀</span>起きる' : '<span style="font-size:18px">😪</span>狸寝入り';
    if (hud.sleepH !== sleepH) { hud.sleepH = sleepH; $('bSleep').innerHTML = sleepH; }
    const guardH = g.chikan && g.chikan.stage === 'fight' || g.people.some((p) => p.aggro) ? '<span>🛡</span>ガード' : '<span>🛡</span>踏ん張る';
    if (hud.guardH !== guardH) { hud.guardH = guardH; $('bGuard').innerHTML = guardH; }
    // 照準
    targetT -= dt;
    const cross = $('cross');
    cross.classList.toggle('aim', g.aim >= 0); cross.classList.toggle('mode', !!pl.mode);
    { const hi = SW.SKILLS.findIndex((s) => s.key === 'hand'); cross.classList.toggle('hand', !RP.active && SLOT.includes(hi) && !!SW._internal.handTarget(g)); } // 🦾 マジックハンドでつかめる物に照準が合うと、オレンジの丸
    if (targetT <= 0) {
      targetT = 0.15;
      const p = g.aim >= 0 && g.aim < SW.PID ? SW.person(g, g.aim) : null;
      let html = '', o = null;
      if (!pl.fakeSleep) {
        if (RP.active) o = RP.obs;
        else if (MP.active && !MP.isHost) o = MP.myObs;
        else if (p) o = SW.observe(g, p);
        else if (g.multi && g.aim >= SW.PID) o = playerObs(g, g.aim - SW.PID);
      }
      if (o) html = `<h4>${esc(o.name)}</h4>` + o.notes.slice(0, 3).map(n => `<div>${esc(n)}</div>`).join('');
      if (html !== hud.target) { hud.target = html; $('target').innerHTML = html; $('target').classList.toggle('hidden', !html); }
    }
    // 様子カードは、照準を合わせた人の「あごの下」に出す（顔にかぶらず、目もあまり動かさずに読める）
    placeTarget(g);
    // 揺れ警告
    if (warnT > 0) { warnT -= dt; if (warnT <= 0) $('warn').classList.add('hidden'); }
    if (annT > 0) { annT -= dt; if (annT <= 0) $('ann').classList.add('hidden'); }
    // 画面効果
    $('hitFlash').style.opacity = Math.min(1, pl.hitFlash * 2.5);
    $('sleepFx').style.opacity = pl.fakeSleep ? 1 : 0;
    // 体力が減ってきたら画面のふち：50 未満は黄色（点滅なし）、30 未満は赤く点滅（減るほど速く）、15 未満は濃い赤＋心臓の音。立っているときだけ
    const sta = pl.stamina, standing = pl.seat < 0 && !g.over;
    let fx = 'none';
    if (standing && sta < 30) {
      const per = sta < 15 ? 0.5 : 1.0 - (30 - sta) / 15 * 0.35; // 1 秒〜0.65 秒、15 未満は 0.5 秒（1 秒に 2 回まで）
      const w = 0.5 + 0.5 * Math.sin(performance.now() / 1000 / per * TAU);
      fx = sta < 15 ? `inset 0 0 ${110 + 40 * w}px ${20 + 20 * w}px rgba(255,10,10,${(0.4 + 0.38 * w).toFixed(2)})`
        : `inset 0 0 ${70 + 50 * w}px ${4 + 22 * w}px rgba(255,30,30,${(0.25 + 0.37 * w).toFixed(2)})`;
    } else if (standing && sta < 50) fx = 'inset 0 0 90px 10px rgba(255,200,40,.45)';
    $('lowFx').style.boxShadow = fx;
    if (standing && sta < 15) {
      AU.hbT = (AU.hbT || 0) - dt;
      if (AU.hbT <= 0) { AU.hbT = 60 / (80 + (15 - sta) * 3); heartbeat(); }
    } else AU.hbT = 0;
  }
  function showAnn(text) { $('ann').textContent = '📢 ' + text; $('ann').classList.remove('hidden'); annT = 5; }

  // ================================================================ 出来事
  const tipsDone = {};
  function tip(key, text) {
    if (tipsDone[key] || (profile.plays || 0) >= 3 || TUT) return;
    tipsDone[key] = true;
    const box = $('toasts'); const el = document.createElement('div'); el.className = 'toast warn'; el.textContent = '💡 ' + text; box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 6000);
  }
  function tipsTick(g) {
    const pl = g.player;
    if (g.t > 3) tip('observe', '座っている人に照準を合わせると「様子」が見える。掲示板をチラ見する人は、降りるのが近い');
    if (g.t > 14 && pl.seat < 0) tip('stand', '立っていると体力が減る。降りそうな人の前で待ち、空いたらすぐアクションで座ろう');
    if (pl.toku >= 25) tip('shop', '徳がたまった！ スキルのボタンが使える（使ってもスコアは減らない。👓メガネで降りる駅が見える）');
    if (pl.seat >= 0 && SW._internal.priorityNear(g)) tip('give', '目の前に座りたそうな人が。譲ると徳が入る…けど、また立つことに。無視するとカルマ');
    if (pl.karma >= 40) tip('karma', 'カルマが100になると駅員に連行される。🙏懺悔か善行で減らそう');
  }
  // 座り方の案内の文（画面の上）と、空いたときのアクションボタンの点滅
  let guideTxt = '';
  function guideMsg(gd) {
    const act = isTouch ? '✋ アクション' : 'E キー';
    const t = !gd ? '' : gd.st === 'free' ? '💺 今だ！ 「' + act + '」で座ろう' : gd.near ? '👍 いい位置！ 席が空いたら「' + act + '」で座ろう' : '👀 光っている人、そわそわしてる…次で降りそう！ その人の前に立って待とう';
    if (t === guideTxt) return; guideTxt = t;
    const el = $('guideMsg'); el.textContent = t; el.classList.toggle('hidden', !t); document.body.classList.toggle('guideOn', !!t);
    $('bAct').classList.toggle('guideP', !!gd && gd.st === 'free');
  }
  function handleEvents(g) {
    tipsTick(g);
    for (const e of g.events) {
      if (e.type === 'seatFree') { const s = g.seats[e.id]; if (s && Math.hypot(s.x - g.player.x, s.fz - g.player.z) < 3.5 && g.player.seat < 0) tip('seat', '🟩 光っている席は空席！ 近づいてアクションで座れ'); }
      if (e.type === 'thiefSteal') tip('thief', '落とし物泥棒がいる！ キョロキョロしている人を探してパンチ。逃げたら追いかけてもう一発');
      if (e.type === 'chikan') tip('chikan', '困っている人のそばに絡み屋が。照準を合わせて見極めてからパンチ！ 間違えるとカルマ。非常通報ボタンでも助けられる');
      if (e.type === 'drop') tip('drop', '落とし物！ 拾って持ち主に届けよう。持ち主は「あれ？」と探しはじめる');
      if (e.type === 'killed' && MP.active && !RP.active && G) MP.kc = { t: G.t, by: e.by, name: e.name }; // 🎥 キルカメラ：やられた時刻と相手（いちばん新しい 1 回）
      switch (e.type) {
        case 'toast': addToast(e.text, e.kind); break;
        case 'points': if (e.amount >= 50 && G) addMoment(e.amount, e.text); addPop(`+${e.amount} ${e.score ? 'スコア' : '徳'}<small>${e.text}</small>`); if (e.combo > 1) { addToast('善行コンボ ×' + e.combo + '！', 'good'); sfx('combo'); } break;
        case 'mind': addPop(`${e.amount} 精神<small>${e.text}</small>`, 'm'); if (e.amount <= -8) shakeAmt = Math.max(shakeAmt, 0.3); break;
        case 'karma': if (e.amount > 0) addPop(`+${e.amount} カルマ<small>${e.text}</small>`, 'k'); else addPop(`${e.amount} カルマ<small>${e.text}</small>`, 'k'); break;
        case 'sfx': sfx(e.name); break;
        case 'shake': shakeAmt = Math.max(shakeAmt, e.amount); break;
        case 'lurchWarn': if (g.player.seat < 0) { $('warn').classList.remove('hidden'); $('warn').firstChild.textContent = '⚠ 揺れるぞ！'; $('warnSub').textContent = isTouch ? '🛡「踏ん張る」を押せ！' : '[Space] で踏ん張れ！'; warnT = 1.15; sfx('warn'); } break;
        case 'lurch': lurchKick = 1; sfx('lurch'); break;
        case 'brace': if (e.ok) addPop('踏ん張った！'); else addToast('よろけた！ 体力-7', 'bad'); $('warn').classList.add('hidden'); break;
        case 'chikan': addToast('…どこかで困っている人がいる？（絡まれているかも）', 'warn'); break;
        case 'moment': if (G) addMoment(e.p, e.text); break; // 🎯 読みの連続など（シェアの見せ場）
        case 'bossResult': if (e.ok && G) addMoment(80 + e.tier * 60, '🏆 ボス駅「' + e.name + '」をクリア'); if (!RP.active && !(MP.active && !MP.isHost)) track('ボス駅：' + e.name + '：' + (e.ok ? 'クリア' : '失敗') + (G.modeName === 'bossrush' ? '（ラッシュ）' : '')); break;
        case 'thiefSteal': if (!G.__thiefTold) { G.__thiefTold = true; addToast('…だれかが落とし物をこっそり持っていった？（泥棒かも）', 'warn'); } break;
        case 'rare': { const p = SW.person(g, e.id); if (p) addToast(p.type === 'ceo' ? '金のネクタイの紳士が乗ってきた…' : '…なにか様子のおかしい乗客が乗ってきた', 'warn'); break; }
        case 'arrive': sfx('arrive'); showAnn(g.ann); speak(SW.stationName(g, g.station) + '、' + SW.stationName(g, g.station)); break;
        case 'announce': showAnn(e.text); if (/^次は/.test(e.text)) speak(e.text); break;
        case 'guide': { // 座り方の案内（はじめての 1 回目だけ）
          if (e.k === 'show') track('座り方の案内：出した（' + e.n + '回目）');
          else if (e.k === 'near') track('座り方の案内：前に立った');
          else if (e.k === 'free') { track('座り方の案内：席が空いた'); sfx('free'); }
          else if (e.k === 'sat') { track('座り方の案内：座れた'); addToast('🎉 座れた！ 座ると体力が回復する。掲示板をチラ見する・荷物をまとめる人は、もうすぐ降りる。しぐさを見極めて座ろう', 'good'); }
          else if (e.k === 'retry') addToast('もう 1 回！ 次の駅でも、降りそうな人を光らせるよ', 'info');
          else if (e.k === 'miss') track('座り方の案内：座れなかった');
          break;
        }
        case 'seatFree': { const s = g.seats[e.id]; if (s && Math.hypot(s.x - g.player.x, s.fz - g.player.z) < 3.5) sfx('free'); break; }
        case 'view': { // 🪟 窓の外の景色（座っているとき）
          viewShowK = e.k; viewShowT = 6; // 2026-12-10・本人：「眺める」ボタンをなくした（窓ぎわからのカメラもなし）。見どころが画面に映っていたら見たことになる（viewTick） // 🪟 眺める：5 秒、窓ぎわから景色を映す（レアはその景色に寄る）。見たあとも少し窓の外に残す
          const v = $('viewFx'); v.querySelector('b').textContent = e.icon; v.querySelector('span').textContent = e.text; v.classList.add('on'); clearTimeout(v._t); v._t = setTimeout(() => v.classList.remove('on'), 2600);
          profile.views = profile.views || {}; const nw = !profile.views[e.k]; profile.views[e.k] = 1; saveProfile();
          addToast((e.rare ? '✨ レアな景色！ ' : '🪟 ') + e.text + (e.rare ? '（精神+25・体力+10）' : '（精神+12）') + (nw ? '　📷 景色図鑑 ' + Object.keys(profile.views).filter((k) => SW.VIEWS.some((v) => v.k === k)).length + ' / ' + SW.VIEWS.length : ''), 'good'); track('景色を見た：' + e.k); if (e.rare && G) addMoment(400, e.icon + ' レアな景色「' + (SW.VIEWS.find((v) => v.k === e.k) || {}).name + '」を見た'); break;
        }
        case 'bagThrow': { const m = new T3.Mesh(box(0.34, 0.26, 0.2), lam('#8a3b5c')); m.position.set(e.x, 0.62, e.z); scene.add(m); flyBags.push({ m, t: 0, v: new T3.Vector3((Math.random() - 0.5) * 2.5, 3.2, -e.side * 2.2) }); shakeAmt = Math.max(shakeAmt, 0.5); addPop('ぶん投げた！', 'k'); break; }
        case 'speakerHit': addPop('バキッ！'); break;
        case 'koFx': koFx(g, e); break;
        case 'parry': parryFx(g, e); break;
        case 'finisher': finAnim = FIN_A; break;
        case 'parried': fovKick = Math.max(fovKick, 0.4); break; // パリィされた（よろめく。知らせは toast）
        case 'crit': addPop('クリティカル！'); shakeAmt = Math.max(shakeAmt, 0.5); break;
        case 'suriSteal': { const p = SW.person(g, e.id); if (p && Math.hypot(p.x - g.player.x, p.z - g.player.z) < 3.5) sfx('pick'); break; }
        case 'counter': addPop('カウンター！'); shakeAmt = Math.max(shakeAmt, 0.6); break;
        case 'windup': sfx('warn'); if (Math.hypot((SW.person(g, e.id) || g.player).x - g.player.x, (SW.person(g, e.id) || g.player).z - g.player.z) < 2.5) { $('warn').classList.remove('hidden'); $('warn').firstChild.textContent = '👊 構えた！ '; $('warnSub').textContent = isTouch ? '今パンチでカウンター／当たる瞬間に🛡でパリィ' : '今 F でカウンター／当たる瞬間に Space でパリィ'; warnT = 0.6; } break;
        case 'guarded': addPop('ガードされた！', 'k'); break;
        case 'beam': { const p = SW.person(g, e.id); if (p) addBeam(camera.getWorldPosition(new T3.Vector3()).add(new T3.Vector3(0, -0.15, 0)), new T3.Vector3(p.x, SW._internal.headY(p), p.z)); break; }
        case 'sit': case 'stand': inp.yaw = g.player.yaw; inp.pitch = 0; break;
        case 'handGrab': if (!RP.active) { const m = makeItemMesh(e.key), h = makeGrabber(); m.userData.spark.visible = false; m.position.set(e.x, m.userData.veg || 0.02, e.z); scene.add(m); scene.add(h); handFly.push({ m, h, x: e.x, z: e.z, t0: null }); sfx('whoosh'); } break;
        case 'skill': if (e.key === 'disguise' && !RP.active && G) { disgFem = Math.random() < 0.5 ? 1 : 0; disgCut = 1.6; const pl = G.player; setTimeout(() => puff(pl.x, pl.seat >= 0 ? 0.6 : 0.9, pl.z), 0); sfx('whoosh'); }
        { const s = SW.SKILLS.find(s => s.key === e.key); if (!e.quiet) addToast(s.icon + ' ' + s.name + '！', 'good'); if (!RP.active && G) track('スキル：' + s.name + (G.modeName && G.modeName !== 'normal' ? '（' + (MODE_JA[G.modeName] || G.modeName) + '）' : '')); break; } // どのスキルがよく使われるか数える
        case 'clear': sfx('clear'); break;
        case 'gameover': sfx(e.cause === 'arrest' ? 'whistle' : 'over'); break;
      }
    }
    g.events.length = 0;
  }

  // ================================================================ カメラ
  let eyeH = 1.6, disgCut = 0, disgFem = 0; // disgCut：変装した瞬間を外から見せる残り秒
  function updateCamera(g, dt, now) {
    const pl = g.player;
    const v = trainSpeed(g) / VMAX;
    eyeH = lerp(eyeH, pl.seat >= 0 ? SW.C.EYE_SIT : SW.C.EYE_STAND, Math.min(1, dt * 6));
    let y = eyeH, roll = Math.sin(now * 1.1) * 0.006 * v;
    const moving = pl.seat < 0 && (Math.abs(inp.joyX) + Math.abs(inp.joyY) > 0.1 || keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD || keys.ArrowUp || keys.ArrowDown);
    if (moving) { bobT += dt * 9; y += Math.sin(bobT) * 0.025; }
    lurchKick = Math.max(0, lurchKick - dt * 2.5);
    shakeAmt = Math.max(0, shakeAmt - dt * 3);
    let ox = lurchKick * 0.18 * Math.sin(now * 30) + (Math.random() - 0.5) * shakeAmt * 0.08;
    let oy = (Math.random() - 0.5) * shakeAmt * 0.06;
    roll += lurchKick * 0.05 + (pl.stagger > 0 ? Math.sin(now * 12) * 0.03 : 0);
    let yaw = pl.yaw, pitch = pl.pitch;
    if (g.multi && g.player === g.players[avMe()].pl && g.players[avMe()].down) { y = 0.45; roll = 0.5; pitch = Math.min(pitch, 0.1); } // 共闘で倒れているあいだは床から
    if (g.over) {
      endT += dt;
      const c = g.result.cause;
      if (c === 'collapse' || c === 'ko') { y = lerp(eyeH, 0.32, Math.min(1, endT * 1.5)); roll = Math.min(1.3, endT * 1.6); pitch = c === 'ko' ? Math.min(1.1, endT) : pitch; }
      if (c === 'arrest') { pitch = lerp(pitch, -0.2, Math.min(1, endT)); }
    }
    camera.position.set(pl.x + ox, y + oy, pl.z);
    camera.rotation.set(pitch, yaw, roll);
    if (fovKick > 0 || camera.fov !== baseFov) { fovKick = Math.max(0, fovKick - dt * 5); camera.fov = baseFov - 7 * fovKick * fovKick; camera.updateProjectionMatrix(); } // 💥 倒した瞬間にぐっと寄る
    if (koFlashV > 0 || $('koFlash').style.opacity !== '0') { koFlashV = Math.max(0, koFlashV - dt * 3.5); $('koFlash').style.opacity = koFlashV.toFixed(2); }
    if (viewCut > 0 && VW.k && !g.over) { viewCut -= dt; fpR.visible = fpL.visible = caneFP.visible = false; viewCam(g); return; } // 🪟 窓の外を見た瞬間
    if (disgCut > 0) { // 👴 変装した瞬間：1.6 秒だけ前から自分を映す
      disgCut -= dt; fpR.visible = fpL.visible = caneFP.visible = false;
      const sx = pl.x < (CAR_X0 + CAR_X1) / 2 ? 1 : -1; // 通路の横（車両の長いほう）から映す（前から映すと席や人にかくれる）
      let cx = pl.x + sx * 1.7, cz = pl.seat >= 0 ? pl.z * 0.25 : pl.z * 0.4; cz = Math.max(-1.2, Math.min(1.2, cz)); cx = Math.max(CAR_X0 + 0.4, Math.min(CAR_X1 - 0.4, cx));
      camera.position.set(cx, 1.65, cz); camera.lookAt(pl.x, pl.seat >= 0 ? 0.9 : 1.0, pl.z); return;
    }
    if (tpvOn()) { tpvCamera(g, dt); fpR.visible = fpL.visible = caneFP.visible = false; return; }
    // 手
    const guard = pl.seat < 0 && (pl.braceHeld) && !g.over;
    const pa = pl.punchAnim > 0 ? 1 - pl.punchAnim / 0.3 : 0;
    finAnim = Math.max(0, finAnim - dt);
    const fa = finAnim > 0 ? 1 - finAnim / FIN_A : 0;
    fpR.visible = !!(pl.seat < 0 && (fa > 0 || !g.over && (guard || pa > 0 || (g.chikan && g.chikan.stage === 'fight')))) || (pl.waveT > 0 && !g.over);
    fpR.rotation.z = 0; fpR.rotation.x = 0; fpR.scale.setScalar(1);
    { const on = !!(pl.carrying && pl.carrying.weapon && pl.seat < 0 && !g.over); umbFP.visible = on; // ☂ 1 人称：右手で傘を構えて、振ると右上から左下へ
      if (on) { fpR.visible = false; const s = pa > 0 ? pa : 0, e = s * s * (3 - 2 * s);
        umbFP.position.set(0.24 - e * 0.36, -0.3 + Math.sin(s * Math.PI) * 0.08, -0.45);
        umbFP.rotation.set(-0.55 - Math.sin(s * Math.PI) * 0.6, 0, s > 0 ? 0.9 - e * 2.3 : 0.35); } }
    caneFP.visible = !!(pl.buffs && pl.buffs.disguise) && pl.seat < 0 && !g.over && !fpR.visible; if (caneFP.visible) { const th = 0.42 * Math.tan(camera.fov * Math.PI / 360); caneFP.position.set(Math.min(0.2, th * camera.aspect * 0.55), -th * 0.62 + (moving ? Math.abs(Math.sin(bobT)) * 0.03 : 0), -0.42); } // 縦画面でも右下に見えるように
    if (fa > 0) { // ためて（下に引く）→ 突き上げる → 戻す
      const up = fa < 0.25 ? 0 : Math.min(1, (fa - 0.25) / 0.25), back = fa > 0.75 ? (fa - 0.75) / 0.25 : 0;
      const k = up * (1 - back);
      fpR.position.set(0.17 - k * 0.07, -0.4 + k * 0.3 - (fa < 0.25 ? fa * 0.2 : 0), -0.4 - k * 0.35);
      fpR.rotation.x = 0.35 * k - (fa < 0.25 ? fa * 0.8 : 0); fpR.rotation.z = -0.2 * k; fpR.scale.setScalar(1 + 0.2 * k);
    }
    else if (pl.waveT > 0 && pa <= 0) { const w = performance.now() / 1000; fpR.position.set(0.17 + Math.sin(w * 13) * 0.05, -0.06, -0.42); fpR.rotation.z = Math.sin(w * 13) * 0.35; } // 👋 赤ちゃんに手を振る
    else if (pa > 0) fpR.position.set(0.12, -0.2, -0.45 - Math.sin(pa * Math.PI) * 0.35);
    else if (guard || (g.chikan && g.chikan.stage === 'fight')) fpR.position.set(0.14, -0.17, -0.36);
    fpL.visible = !!((guard || (pl.carrying && !pl.carrying.weapon) || (g.chikan && g.chikan.stage === 'fight' && pl.seat < 0)) && !g.over);
    if (pl.carrying) {
      fpL.position.set(-0.24, -0.27, -0.45);
      if (pl.carrying.weapon) { if (fpItem) { fpL.remove(fpItem); fpItem = null; fpItemKey = ''; } }
      else if (fpItemKey !== pl.carrying.key) { if (fpItem) fpL.remove(fpItem); fpItem = makeItemMesh(pl.carrying.key); fpItem.remove(fpItem.userData.spark); fpItem.scale.setScalar(1.3); fpItem.position.set(0, 0.04, -0.08); fpItem.rotation.set(0.6, 0.3, 0); fpL.add(fpItem); fpItemKey = pl.carrying.key; }
    } else { if (fpItem) { fpL.remove(fpItem); fpItem = null; fpItemKey = ''; } fpL.position.set(-0.14, -0.17, -0.36); }
    sleeve.color.set(pl.buffs.protein ? '#c0392b' : '#3a3f4a');
  }

  // ================================================================ 画面
  const screens = ['title', 'story', 'modes', 'howto', 'rank', 'ach', 'stat', 'videos', 'others', 'news', 'namegacha', 'tutask', 'pause', 'result', 'online', 'mpres'];
  let backTo = 'title';
  function show(id) {
    for (const s of screens) $(s).classList.toggle('hidden', s !== id);
  }
  // 「もどる」がある画面（ランキング・実績・お知らせなど）は、カードの右上にも ✕（スクロールしても上に残る）（2026-11-13・本人：下までスクロールしてもどるを押すしかなかった）
  for (const c of new Set([...document.querySelectorAll('.card [data-back]')].map((b) => b.closest('.card')))) { const w = document.createElement('div'); w.className = 'cardXw'; w.innerHTML = '<button class="cardX" data-back aria-label="とじる">✕</button>'; c.prepend(w); }
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { show(backTo); }));
  // ---- 名前ガチャ（デストロイ碁と同じしくみ）：「〇〇の」＋「△△」＋2けたの数字。名前はゲームが組み合わせて作る
  // たまにレアな言葉が出て、片方なら金色（レア・およそ 4%）、両方なら虹色（伝説・およそ 0.04%）。色は言葉で決まるので、ほかの人の画面でも同じ
  const NAME_A = ['立ちっぱの', '寝不足の', '満員の', '始発の', '終電の', '各停の', '快速の', 'ねむい', '通勤中の', '腰痛の', '吊り革の', '優先席の', '急ぎの', 'ほろ酔いの',
    '月曜の', '金曜の', '週末の', '雨の日の', 'はらぺこの', '謎の', '静かな', 'のんびり', 'せっかちな', '寝過ごし', '見極めの', '徳の高い', '窓際の', '網棚の', '早起きの', '定時の',
    '残業の', '遅延の', '乗換の', '終点の', '揺れる', '踏ん張る', '狸寝入り', 'やさしい', 'こわもての', '迷子の', '眼鏡の', '無口な', '腹ぺこの', 'まったり', '期待の'];
  const NAME_B = ['乗客', 'リーマン', 'OL', '学生', '車掌', '駅員', '吊り革', '網棚', '座席', 'ドア', '急行', '各駅', '定期券', '改札', 'ホーム', '始発', '終電', '車両',
    '侍', '忍者', '勇者', '魔王', 'おばちゃん', 'ヤンキー', '紳士', '旅人', '番長', '探偵', '聖人'];
  // 動物（顔アイコンがその動物になる）はレア寄り：およそ 33 回に 1 回
  const NAME_ANIMAL = ['タヌキ', '狸', 'ペンギン', 'ハト', 'カラス', 'ネコ', 'パンダ', 'ゴリラ', 'ロボ'];
  const ANIMAL_P = 0.03;
  const RARE_A = ['神座りの', '覇王の', '幻の', '永遠の', '銀河の', '光速の', '伝説の', '帝王の'];
  const RARE_B = ['帝王', '座席王', '座り神', '終着駅', '銀河鉄道', '予言者', '吊革王', '大聖人'];
  const rareP = () => 0.02;
  const pickW = (a) => a[Math.floor(Math.random() * a.length)];
  // 動物は「顔」ごとに同じ確率にする（「タヌキ」と「狸」はどちらもタヌキの顔なので、2 つで 1 種類ぶん）
  const pickAnimal = () => { const w = pickW(NAME_ANIMAL.filter((x) => x !== '狸')); return w === 'タヌキ' && Math.random() < 0.5 ? '狸' : w; };
  function pickB() { const r = Math.random(); return r < rareP() ? pickW(RARE_B) : r < rareP() + ANIMAL_P ? pickAnimal() : pickW(NAME_B); }
  function makeName() {
    for (let i = 0; i < 50; i++) {
      const n = `${Math.random() < rareP() ? pickW(RARE_A) : pickW(NAME_A)}${pickB()}${Math.floor(10 + Math.random() * 90)}`;
      if (n.length <= 12) return n; // ランキングの名前は 12 文字まで
    }
    return '立ちっぱの' + pickW(NAME_B.filter((w) => w.length <= 5)) + Math.floor(10 + Math.random() * 90);
  }
  // 名前は自分で入れられない（ガチャの組み合わせだけ）。組み合わせになっていない名前（前に自分で入れた名前など）は使わない
  // 「ROBIT」「開発」入りは開発者の端末だけ（データベースの決まりで止めている）
  const NAME_A_ALL = NAME_A.concat(RARE_A), NAME_B_ALL = NAME_B.concat(RARE_B, NAME_ANIMAL);
  function validName(n) {
    n = String(n || ''); if (/ROBIT|開発/.test(n)) return true;
    const m = n.match(/^(.+?)(\d{2})$/); if (!m) return false;
    return NAME_A_ALL.some((a) => m[1].startsWith(a) && NAME_B_ALL.includes(m[1].slice(a.length)));
  }
  // 組み合わせでない名前（前に自分で入れた名前・空）は「名無しの乗客」と出す（顔もみんな同じ。ガチャで変えればよい）
  const dispName = (n) => (validName(n) ? String(n) : '名無しの乗客');
  // 0：ふつう、1：レア（金色）、2：伝説（虹色）
  const nameRank = (n) => (RARE_A.some((w) => String(n).startsWith(w)) ? 1 : 0) + (RARE_B.some((w) => String(n).includes(w)) ? 1 : 0);
  // ---------------------------------------------------------------- 顔アイコン（名前から決まる 12×12 のドット絵。同じ名前ならいつも同じ顔）
  // 動物の名前（「〇〇のタヌキ」など）は、その動物の顔にする。目は 4,6 と 7,6 にそろえて、メガネや寝てる目も重ねられるように
  const AV_ANIMALS = ['タヌキ', '狸', 'ペンギン', 'ハト', 'カラス', 'ネコ', 'パンダ', 'ゴリラ', 'ロボ'];
  function drawAnimal(px, R, a, eyeForce) {
    const dark = '#1a1a1a', eyes = (col = dark) => { px(col, 4, 6); px(col, 7, 6); };
    const head = (col) => { px(col, 3, 3, 6, 8); px(col, 2, 4, 8, 6); };
    if (a === 'タヌキ') {
      const f = ['#8a6a48', '#9a7650', '#7a5c40'][R(3)];
      px(f, 2, 2, 2, 2); px(f, 8, 2, 2, 2); px('#3a2a20', 3, 3); px('#3a2a20', 8, 3); head(f);
      px('#3a2a20', 2, 5, 4, 3); px('#3a2a20', 6, 5, 4, 3); px('#f0e0c8', 4, 8, 4, 3); px('#f0e0c8', 3, 9, 6, 1);
      px('#fff', 4, 6); px('#fff', 7, 6); px(dark, 5, 8, 2, 1); px(dark, 5, 10, 2, 1);
    } else if (a === 'ネコ') {
      const f = ['#e8963a', '#9a9a9a', '#3a3a3a', '#f2f2f2', '#c8a070'][R(5)], ear = f === '#3a3a3a' ? '#f08aa0' : '#f0a0b0';
      px(f, 2, 1, 2, 3); px(f, 8, 1, 2, 3); px(ear, 3, 2); px(ear, 8, 2); head(f);
      if (R(2)) { px('#00000033', 5, 3, 2, 2); }
      px('#b8e05a', 3, 6, 2, 1); px('#b8e05a', 7, 6, 2, 1); px(dark, 4, 6); px(dark, 7, 6);
      px('#f08aa0', 5, 8, 2, 1); px(dark, 5, 9); px(dark, 6, 9);
      px('#cfcfcf', 0, 8, 2, 1); px('#cfcfcf', 10, 8, 2, 1); px('#cfcfcf', 0, 9, 2, 1); px('#cfcfcf', 10, 9, 2, 1);
    } else if (a === 'パンダ') {
      px(dark, 1, 2, 3, 3); px(dark, 8, 2, 3, 3); head('#f4f4f4');
      px(dark, 3, 5, 2, 3); px(dark, 7, 5, 2, 3); px('#fff', 4, 6); px('#fff', 7, 6);
      px(dark, 5, 8, 2, 1); px(dark, 5, 9, 1, 1); px(dark, 6, 9, 1, 1); px(dark, 4, 10, 1, 1); px(dark, 7, 10, 1, 1);
      if (R(3) === 0) { px('#f0a0b0', 3, 9); px('#f0a0b0', 8, 9); }
    } else if (a === 'ゴリラ') {
      const f = ['#3a3a3a', '#4a4040', '#2e2e34'][R(3)];
      px(f, 3, 2, 6, 1); head(f); px(f, 1, 5, 1, 3); px(f, 10, 5, 1, 3);
      px('#7a6458', 3, 5, 6, 6); px('#7a6458', 2, 7, 8, 3); px('#2a2222', 3, 5, 6, 1);
      px('#fff', 4, 6); px('#fff', 7, 6); px(dark, 4, 6); px(dark, 7, 6);
      px('#3a2a2a', 5, 7, 2, 1); px(dark, 4, 8); px(dark, 7, 8); px('#3a2a2a', 4, 9, 4, 1);
    } else if (a === 'ペンギン') {
      head('#22262e'); px('#22262e', 4, 2, 4, 1); px('#fff', 3, 5, 6, 6); px('#fff', 4, 4, 1, 1); px('#fff', 7, 4, 1, 1);
      eyes(); px('#f2a03a', 5, 7, 2, 2); px('#f2a03a', 4, 8, 4, 1);
      if (R(3) === 0) { px('#f08aa0', 3, 8); px('#f08aa0', 8, 8); }
    } else if (a === 'ハト') {
      const f = ['#9aa0aa', '#b0b4bc', '#7a808a'][R(3)];
      head(f); px(f, 4, 2, 4, 1); px('#5a9a7a', 2, 9, 8, 2); px('#8a5aa0', 3, 10, 6, 1);
      px('#f2902a', 3, 6, 2, 1); px('#f2902a', 7, 6, 2, 1); px(dark, 4, 6); px(dark, 7, 6);
      px('#eee', 5, 7, 2, 1); px('#3a3a3a', 5, 8, 2, 1);
    } else if (a === 'カラス') {
      head('#16181e'); px('#16181e', 4, 2, 4, 1); px('#2a3048', 3, 3, 2, 1);
      px('#fff', 4, 6); px('#fff', 7, 6); px(dark, 4, 6); px(dark, 7, 6); px('#fff', 3, 5); px('#fff', 8, 5);
      px('#3a3e48', 4, 7, 4, 2); px('#3a3e48', 5, 9, 2, 1); px('#5a5e68', 4, 7, 4, 1);
    } else { // ロボ
      const f = a === 'ROBIT' ? '#d0a040' : ['#a8b0bc', '#c8ccd4', '#8a94a4', '#d0a040'][R(4)]; // 開発者は金色のロボ
      px('#555', 5, 1, 2, 2); px('#ff4a4a', 5, 0, 2, 1); px(f, 2, 3, 8, 8); px('#606a78', 1, 5, 1, 3); px('#606a78', 10, 5, 1, 3);
      px('#2a2e38', 3, 5, 6, 3); px('#5affe0', 4, 6); px('#5affe0', 7, 6);
      px('#2a2e38', 4, 9, 4, 1); px('#c8ccd4', 5, 9); px('#c8ccd4', 7, 9);
    }
    // 名前で決まる目（眼鏡の・狸寝入りなど）を上から重ねる
    if (eyeForce === 3) { px('#e8e8e8', 3, 5, 3, 3); px('#e8e8e8', 6, 5, 3, 3); px('#88a', 4, 6); px('#88a', 7, 6); px(dark, 4, 6); px(dark, 7, 6); }
    else if (eyeForce === 2) { // 寝てる目：まぶたの線だけ
      const mask = a === 'パンダ' ? dark : a === 'タヌキ' ? '#3a2a20' : null;
      if (mask) { px(mask, 3, 5, 2, 3); px(mask, 7, 5, 2, 3); px('#fff', 3, 7, 2, 1); px('#fff', 7, 7, 2, 1); }
      else { const lid = a === 'カラス' ? '#fff' : a === 'ロボ' ? '#2a8a7a' : dark; px(lid, 3, 6, 2, 1); px(lid, 7, 6, 2, 1); }
    }
  }
  const AV_CACHE = new Map();
  function avHash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function avatarUrl(name) {
    name = String(name || '名無しの乗客');
    if (AV_CACHE.has(name)) return AV_CACHE.get(name);
    let h = avHash(name);
    const R = (n) => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return h % n; };
    const BG = ['#3d5a80', '#4a6b52', '#6b4a6b', '#7a5c3a', '#3a6b6b', '#5c4a7a', '#7a3d3d', '#4f5d6b'];
    const SKIN = ['#f5d0b0', '#e8b896', '#d29b72', '#a8714a', '#f0c8a0'];
    const HAIR = ['#2b2321', '#4a3426', '#7a5230', '#c9a227', '#9a9a9a', '#b8433a', '#3a4a8a', '#e8e8e8'];
    const SHIRT = ['#2f3b52', '#d8d8d8', '#8a2f2f', '#2f6b4a', '#c98a2f', '#5a3f7a', '#3f6fa8'];
    const cv = document.createElement('canvas'); cv.width = cv.height = 12;
    const c = cv.getContext('2d');
    const px = (col, x, y, w = 1, hh = 1) => { c.fillStyle = col; c.fillRect(x, y, w, hh); };
    const rank = nameRank(name);
    px(rank === 2 ? '#2a1f4a' : rank === 1 ? '#6b5a1a' : BG[R(BG.length)], 0, 0, 12, 12);
    const base = name.replace(/\d+$/, ''), dark = '#1a1a1a';
    const animal = /ROBIT/.test(base) ? 'ROBIT' : AV_ANIMALS.find((w) => base.endsWith(w));
    const eyeForce = /^眼鏡の/.test(base) ? 3 : /^(狸寝入り|寝不足の|ねむい|寝過ごし)/.test(base) ? 2 : -1;
    if (animal) drawAnimal(px, R, animal === '狸' ? 'タヌキ' : animal, eyeForce);
    else {
      const skin = SKIN[R(SKIN.length)], hair = HAIR[R(HAIR.length)], shirt = SHIRT[R(SHIRT.length)];
      // 服と首
      px(shirt, 2, 11, 8, 1); px(shirt, 1, 11, 1, 1); px(shirt, 10, 11, 1, 1); px(skin, 5, 11, 2, 1);
      if (R(3) === 0) px('#c03030', 5, 11, 2, 1); // ネクタイ
      // 顔
      px(skin, 3, 3, 6, 8); px(skin, 2, 4, 8, 6);
      // 髪型
      const hs = R(7);
      if (hs === 0) { px(hair, 3, 2, 6, 1); px(hair, 2, 3, 8, 1); px(hair, 2, 4, 1, 1); px(hair, 9, 4, 1, 1); } // 短髪
      else if (hs === 1) { px(hair, 3, 2, 6, 1); px(hair, 2, 3, 8, 1); px(hair, 3, 1, 1, 1); px(hair, 5, 1, 1, 1); px(hair, 7, 1, 1, 1); px(hair, 8, 1, 1, 1); } // ツンツン
      else if (hs === 2) { px(hair, 3, 2, 6, 1); px(hair, 2, 3, 8, 1); px(hair, 1, 4, 2, 6); px(hair, 9, 4, 2, 6); } // ロング
      else if (hs === 3) { px(hair, 2, 4, 1, 2); px(hair, 9, 4, 1, 2); } // つるつる
      else if (hs === 4) { const cap = SHIRT[R(SHIRT.length)]; px(cap, 3, 1, 6, 2); px(cap, 2, 3, 9, 1); px(hair, 2, 4, 1, 1); } // 帽子
      else if (hs === 5) { px(hair, 3, 1, 6, 1); px(hair, 2, 2, 8, 1); px(hair, 1, 3, 10, 1); px(hair, 1, 4, 1, 3); px(hair, 10, 4, 1, 3); } // もじゃもじゃ
      else { px(hair, 5, 0, 2, 4); } // モヒカン
      // 目
      let ey = R(6); const dark = '#1a1a1a';
      if (eyeForce >= 0) ey = eyeForce;
      if (ey === 0 || ey === 1) { px(dark, 4, 6, 1, 1); px(dark, 7, 6, 1, 1); } // 点の目
      else if (ey === 2) { px(dark, 3, 6, 2, 1); px(dark, 7, 6, 2, 1); } // 寝てる目（狸寝入り）
      else if (ey === 3) { px('#d8d8d8', 3, 5, 3, 3); px('#d8d8d8', 7, 5, 3, 3); px(skin, 4, 6, 1, 1); px(skin, 8, 6, 1, 1); px(dark, 4, 6, 1, 1); px(dark, 8, 6, 1, 1); px('#d8d8d8', 6, 6, 1, 1); } // メガネ
      else if (ey === 4) { px(dark, 3, 6, 6, 1); px(dark, 3, 5, 2, 1); px(dark, 7, 5, 2, 1); } // サングラス
      else { px('#fff', 3, 6, 2, 1); px('#fff', 7, 6, 2, 1); px(dark, 4, 6, 1, 1); px(dark, 7, 6, 1, 1); } // 大きい目
      if (R(3) === 0) { px(dark, 3, 4, 2, 1); px(dark, 7, 4, 2, 1); } // 太まゆ
      // 口・マスク・ひげ
      const mo = R(10);
      if (mo < 2) { px('#f2f2f2', 3, 8, 6, 3); px('#cfcfcf', 2, 8, 1, 1); px('#cfcfcf', 9, 8, 1, 1); } // マスク
      else {
        if (mo === 2) { px(dark, 4, 8, 1, 1); px(dark, 7, 8, 1, 1); px(dark, 5, 9, 2, 1); } // にっこり
        else if (mo === 3) { px('#8a2a2a', 5, 8, 2, 2); } // ぽかん
        else if (mo === 4) { px(dark, 4, 9, 4, 1); px('#fff', 5, 9, 2, 1); } // にやり
        else if (mo === 5) { px(dark, 5, 9, 2, 1); px(dark, 4, 10, 1, 1); px(dark, 7, 10, 1, 1); } // へ の字
        else px(dark, 5, 9, 2, 1); // ふつう
        if (R(5) === 0) px(hair === '#e8e8e8' ? '#bbb' : hair, 4, 8, 4, 1); // ひげ
        if (R(4) === 0) { px('#f08a8a', 3, 8, 1, 1); px('#f08a8a', 8, 8, 1, 1); } // ほっぺ
      }
    }
    // レアは王冠
    if (rank) { px('#ffd23f', 3, 0, 6, 1); px('#ffd23f', 3, 1, 1, 1); px('#ffd23f', 5, 1, 2, 1); px('#ffd23f', 8, 1, 1, 1); if (rank === 2) { px('#ff5a8a', 5, 0, 2, 1); } }
    const url = cv.toDataURL();
    AV_CACHE.set(name, url);
    return url;
  }
  const avHtml = (n, cls = '') => { const r = nameRank(n); return `<img class="av ${r === 2 ? 'av2' : r === 1 ? 'av1' : ''} ${cls}" src="${avatarUrl(n)}" alt="">`; };
  const nameHtml = (n, noAv) => { const r = nameRank(n); return `${noAv ? '' : avHtml(n)}<span class="${/ROBIT/.test(n) ? 'nm-dev' : r === 2 ? 'nm-legend' : r === 1 ? 'nm-rare' : ''}"${r ? ` title="${r === 2 ? '伝説の名前' : 'レアな名前'}"` : ''}>${esc(n)}</span>`; };
  // 引き直しは 1 日 3 回（Lv20 からは 5 回）。気に入った名前（顔アイコンも名前で決まる）は 3 つまで「キープ」でき、いつでも戻せる（回数は使わない）
  const KEEP_MAX = 3;
  const isAnimalName = (n) => NAME_ANIMAL.some((w) => String(n).replace(/\d+$/, '').endsWith(w));
  const special = (n) => nameRank(n) > 0 || isAnimalName(n);
  const nameRolls = () => (SW.levelOf(profile.xp || 0).lv >= 20 ? 5 : 3);
  function rollsLeft() { const v = profile.nameRolls; return v && v.d === todayKey() ? Math.max(0, nameRolls() - v.n) : nameRolls(); }
  // ランキングのごほうびの「名前ガチャチケット」（profile.nameTickets）。その日の回数を使い切ったあとに使う
  const ticketsLeft = () => Math.max(0, profile.nameTickets || 0);
  const canRoll = () => rollsLeft() + ticketsLeft() > 0;
  function useRoll() {
    if (rollsLeft() > 0) { profile.nameRolls = { d: todayKey(), n: nameRolls() - rollsLeft() + 1 }; return; }
    if (ticketsLeft() > 0) { profile.nameTickets = ticketsLeft() - 1; track('名前ガチャチケットを使った'); }
  }
  const keepList = () => { const k = (profile.nameKeep || []).filter(Boolean); if (k.length > KEEP_MAX) { k.sort((x, y) => nameRank(y) - nameRank(x)); k.length = KEEP_MAX; profile.nameKeep = k; } return k; };
  const isKept = (n) => keepList().includes(n);
  function keepName(n) { // 空きがあればキープ。できたら true
    if (!n) return false; const k = keepList();
    if (k.includes(n)) return true;
    if (k.length >= KEEP_MAX) return false;
    k.push(n); profile.nameKeep = k; saveProfile(); return true;
  }
  function unkeepName(n) { profile.nameKeep = keepList().filter((x) => x !== n); saveProfile(); }
  if ((profile.nameKeep || []).some((n) => !validName(n))) profile.nameKeep = profile.nameKeep.filter(validName);
  keepList();
  // 名前がない人・前に自分で入れた名前の人には、ガチャで 1 つ引いておく（ランキングの名前も次に送るときに変わる）
  if (!validName(profile.name)) { profile.name = makeName(); profile.nameFix = 1; saveProfile(); }
  // プレイヤーID：uid から決まる 4 文字（#ABCD）。名前を変えても変わらないので、ランキングでだれか分かる（デストロイ碁と同じ作り）
  function playerTag(u) {
    if (!u) return '';
    let h = 2166136261; for (let i = 0; i < u.length; i++) { h ^= u.charCodeAt(i); h = Math.imul(h, 16777619); }
    const C = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let t = ''; h >>>= 0;
    for (let i = 0; i < 4; i++) { t += C[h % C.length]; h = Math.floor(h / C.length); }
    return t;
  }
  const tagHtml = (u) => (u && u !== 'me' ? `<small class="ptag" title="プレイヤーID（名前を変えても変わりません）">#${playerTag(u)}</small>` : '');
  function showName() {
    $('nameShow').innerHTML = nameHtml(profile.name || '名無しの乗客') + tagHtml(profile.fbUid);
    $('nameIn').value = profile.name || '';
    if ($('olNameShow')) $('olNameShow').innerHTML = nameHtml(profile.name || '名無しの乗客');
    if ($('olName')) $('olName').value = profile.name || '';
  }
  function renderNameGacha() {
    const left = rollsLeft(), keep = keepList(), kept = keep.includes(profile.name);
    $('ngName').innerHTML = avHtml(profile.name, 'avbig') + '<div>' + nameHtml(profile.name, 1) + '</div>'
      + `<button class="ngpin ${kept ? 'on' : ''}" id="ngPin" ${!kept && keep.length >= KEEP_MAX ? 'disabled' : ''}>${kept ? '📌 キープ中' : keep.length >= KEEP_MAX ? 'キープ枠がいっぱい' : '📌 この名前をキープ'}</button>`;
    const tk = ticketsLeft();
    $('ngRoll').disabled = !left && !tk; $('ngRoll').textContent = left ? '🎲 名前を引き直す（今日あと ' + left + ' 回' + (tk ? '＋🎟' + tk + '枚' : '') + '）' : tk ? '🎟 チケットで引き直す（あと ' + tk + ' 枚）' : '🎲 明日また引けます';
    $('ngNote').textContent = !left && !tk ? '' : kept ? '今の名前はキープしてあるので、いつでも戻せます' : 'キープしていない今の名前は、引き直すと消えます';
    let h = `<div class="small" style="width:100%;color:var(--sub)">キープ ${keep.length}/${KEEP_MAX}（押すとその名前と顔にする・✕ で外す）</div>`;
    for (let i = 0; i < KEEP_MAX; i++) {
      const n = keep[i];
      h += n ? `<div class="ngslot ${n === profile.name ? 'cur' : ''}"><button data-keep="${i}">${nameHtml(n)}${n === profile.name ? ' <span class="pill">使用中</span>' : ''}</button><button class="x" data-unkeep="${i}" title="キープから外す">✕</button></div>`
        : '<div class="ngslot empty">（あき）</div>';
    }
    $('ngKeep').innerHTML = h;
  }
  function setName(n) { profile.name = n; profile.nameFix = 0; saveProfile(); showName(); syncName(); }
  function fixName() { if (profile.nameFix) setName(profile.name); } // ランキングに載っている前の名前も、ガチャの名前に変える
  $('bName').addEventListener('click', () => { backTo = 'title'; renderNameGacha(); show('namegacha'); track('名前ガチャを開いた'); });
  $('ngName').addEventListener('click', (e) => {
    if (!e.target.closest('#ngPin')) return;
    if (isKept(profile.name)) unkeepName(profile.name); else keepName(profile.name);
    renderNameGacha();
  });
  $('ngRoll').addEventListener('click', () => {
    if (!canRoll()) return;
    if (special(profile.name) && !isKept(profile.name) && !confirm('今の名前「' + profile.name + '」はキープしていません。引き直すと消えますが、いいですか？')) return;
    useRoll();
    const n = makeName(); setName(n);
    const r = nameRank(n), an = isAnimalName(n);
    let kept = false; if (r || an) kept = keepName(n);
    renderNameGacha();
    const tail = (r || an) ? (kept ? '（自動でキープしました）' : '（キープ枠がいっぱい。残すならどれかを外してキープしてね）') : '';
    if (r === 2) { addToast('🌈 伝説の名前！「' + n + '」 虹色に光ります' + tail, 'good'); sfx('clear'); }
    else if (r === 1) { addToast('✨ レアな名前！「' + n + '」 金色に光ります' + tail, 'good'); sfx('combo'); }
    else if (an) { addToast('🐾 動物の名前！「' + n + '」 顔も動物になります' + tail, 'good'); sfx('combo'); }
    else sfx('coin');
    track(r ? ['', '名前ガチャで金色の名前', '名前ガチャで虹色の名前'][r] : an ? '名前ガチャで動物の名前' : '名前ガチャを引いた（ふつう）');
  });
  $('ngKeep').addEventListener('click', (e) => {
    const keep = keepList();
    const x = e.target.closest('[data-unkeep]');
    if (x) { const n = keep[+x.dataset.unkeep]; if (n && (n === profile.name || confirm('「' + n + '」をキープから外しますか？'))) { unkeepName(n); renderNameGacha(); } return; }
    const b = e.target.closest('[data-keep]'); if (!b) return;
    const n = keep[+b.dataset.keep]; if (n && n !== profile.name) { setName(n); renderNameGacha(); }
  });
  // 開発者の名前：一度だけ ?dev=robit をつけて開くと「ROBIT（開発者）」になる（キープにも入る）
  // ランキングやオンラインに書けるのは、データベースの決まりで開発者の端末だけ（ほかの端末は「名無しの乗客」で送られる）
  const DEV_NAME = 'ROBIT（開発者）';
  if (/[?&]dev=robit\b/.test(location.search)) {
    keepName(DEV_NAME); profile.name = DEV_NAME; profile.nameFix = 1; saveProfile(); // ランキングへは fixName で送る
    try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]dev=robit\b/, '').replace(/^&/, '?') + location.hash); } catch (e) { }
  }
  showName(); setTimeout(fixName, 0);
  $('bSnd').textContent = AU.on ? '🔊' : '🔇';
  $('bSnd').addEventListener('click', () => { AU.on = !AU.on; profile.sound = AU.on; saveProfile(); $('bSnd').textContent = AU.on ? '🔊' : '🔇'; initAudio(); if (AU.master) AU.master.gain.value = AU.on ? 0.6 : 0; if (!AU.on && speechOK) try { speechSynthesis.cancel(); } catch (e) { } });
  function titleScreen() {
    state = 'title'; backTo = 'title';
    if (MP.joining) { MP.joining = false; clearTimeout(MP.joinTO); joinWaitShow(false); loopJoinLeave().then(() => mpReset()); } // 乱入を待っている途中でタイトルへ
    if (TUT) tutClose();
    $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); $('mpBoard').classList.add('hidden'); $('mpOut').classList.add('hidden');
    if (RP.active) { RP.active = false; RP.fr = null; } document.body.classList.remove('replay'); $('rpBar').classList.add('hidden'); $('rpEnd').classList.add('hidden');
    $('sleepFx').style.opacity = 0; $('hitFlash').style.opacity = 0; $('lowFx').style.boxShadow = 'none'; koFlashV = 0; $('koFlash').style.opacity = 0;
    if (document.pointerLockElement) document.exitPointerLock();
    if (!demo || demo.over) demo = SW.create({ seed: (Math.random() * 1e9) | 0 });
    G = null; clearWorld();
    show('title'); showInapp(true); loopLockUI();
    const dk = todayKey();
    const dr = SW.dailyRule(dk); // 今日の特別ルール
    showResume();
    verCheck();
    // 片手で遊べるようになったお知らせ（スマホで、まだ選んでいない人に 1 回だけ。2026-11-13）
    if (profile.plays > 0 && !profile.upd1116 && !$('updCard').dataset.shown) { $('updCard').dataset.shown = 1; setTimeout(() => { if (state === 'title') { $('updCard').classList.remove('hidden'); track('大型アップデートのお知らせを出した'); } }, 700); } // 🎯 2026-11-16 の大型アップデート（遊んだことのある人に 1 回だけ）
    if (OH_ON && isTouch && profile.plays > 0 && !profile.ohSeen && !profile.joyFix && !(window.claude && window.claude.use)) { profile.ohSeen = 1; saveProfile(); setTimeout(() => { if (state === 'title') { $('oneHand').classList.remove('hidden'); track('片手のお知らせを出した'); } }, 900); }
    else if (profile.plays > 0 && profile.newSkill !== 'hand') { profile.newSkill = 'hand'; saveProfile(); setTimeout(() => titleToast('🆕 新しいスキル「🦾 マジックハンド」（遠くの落とし物をつかむ）と、ボス駅「刑務所前」「商店街前」！ スキルは Lv の画面の「🎒 スキルのセット」でつけかえられます'), 1200); }
    // 新しく入ったもの（今日のルール・練習乗車）に「NEW」の印（2 週間だけ）
    const isNew = dk <= NEW_UNTIL;
    $('bDaily').querySelector('.newb') || (isNew && $('bDaily').insertAdjacentHTML('afterbegin', '<span class="newb">NEW</span>'));
    $('dailyBest').textContent = dr ? dr.name : (profile.daily && profile.daily.date === dk ? 'ベスト ' + profile.daily.score : '未挑戦'); // ボタンが 3 つ並ぶので短く
    $('bestLine').textContent = profile.best ? `自己ベスト ${profile.best}点「${profile.bestTitle}」・乗車 ${profile.plays} 回` : '降りる人を見極めて、座って、徳を積め。';
    if (BAL2) $('bestLine').textContent = '🧪 新バランスのお試し版（落とし物が少なめ・座ると点）';
    renderModes();
  }
  const ROOKIE_N = 0; // はじめの何回を見習い乗車にするか（2026-11-13・本人：0 にした。最初の 1 回からランキングに載せる。すぐ倒れた人には結果画面で見習い乗車をすすめる：rkTip）
  function renderModes() {
    const n = (profile.unlock.endless ? 1 : 0) + (profile.unlock.hard ? 1 : 0) + (profile.unlock.jiji ? 1 : 0);
    $('bModes').innerHTML = '<i class="ic">🚇</i>路線・練習・感度調整'; // NEW の印は中の練習乗車・ボス駅ラッシュに出す（ボタンがせまいので）
    const list = [
      ['endless', '♾ 終点なしモード', '終点がない。どこまで立っていられるか。だんだん疲れやすくなる', '開放条件：一度、終点まで行く'],
      ['hard', '🔥 満員地獄モード', '超満員・席取りおばちゃん倍増・絡み屋多め', '開放条件：タイトル画面で伝説のコマンド（スマホはスワイプで）'],
      ['jiji', '👴 敬老の日モード', '乗客がほぼ全員お年寄り。譲り放題…体力がもつか？', '開放条件：タイトルのロゴを何度もタップ'],
    ];
    $('modeList').innerHTML = list.map(([k, name, desc, cond]) => profile.unlock[k]
      ? `<button class="btn" data-mode="${k}">${name}</button><p class="modeinfo">${desc}${profile.bests[k] ? '・ベスト ' + profile.bests[k] : ''}</p>`
      : `<button class="btn" disabled style="opacity:.45">🔒 ？？？</button><p class="modeinfo">${cond}</p>`).join('');
    $('modeList').innerHTML = `<button class="btn sub2" id="bTune">🎛 感度・ボタン調整</button><p class="modeinfo">練習乗車（体力が減らない）で、視点の感度・移動スティック・ボタンの位置と大きさを試しながら決める</p>`
      + `<h3 style="margin:10px 0 4px">🤖 CPU 戦（生き残り）</h3><div class="cpuRow">${[1, 2, 3].map((l) => `<button class="btn sub2" data-cpu="${l}">${['', '🟢 初級', '🟡 中級', '🔴 上級'][l]}${profile.cpuWin && profile.cpuWin[l] ? ' 🏆' : ''}</button>`).join('')}</div><p class="modeinfo">CPU 3 人と 7 駅。倒れたら即脱落。最後の 1 人になるか、終点で生き残った人の中で徳がいちばん多ければ勝ち。上級の CPU は弱ったライバルにトドメを刺しにくる</p>` + `<button class="btn sub2" data-mode="bossrush">${todayKey() <= NEW_UNTIL ? '<span class="newb">NEW</span>' : ''}⚠ ボス駅ラッシュ</button><p class="modeinfo">毎駅がボス駅。倒れるまでに、いくつクリアできるか${profile.bests.bossrush ? '・ベスト ' + profile.bests.bossrush : ''}</p>` + `<button class="btn sub2" data-mode="rookie">🔰 見習い乗車</button><p class="modeinfo">体力がへりにくい・最初のボス駅はおそめ（ランキングなし）</p>` + `<button class="btn sub2" data-mode="practice">${todayKey() <= NEW_UNTIL ? '<span class="newb">NEW</span>' : ''}🔰 練習乗車</button><p class="modeinfo">体力・精神が減らない（操作やボタンの位置を試すのにも）。連行されても続く。まずは慣れたい人に（最終ボス駅は本番だけ・ランキングなし・経験値は少なめ）</p>` + $('modeList').innerHTML;
    // ボス駅テスト（作者のお試し用）：claude.ai 版か ?bosstest=1 か開発者の名前のときだけ
    if (inClaude || BETA || /[?&]bosstest=1\b/.test(location.search) || /ROBIT/.test(profile.name || '')) {
      const B = SW.BOSS, tierJ = ['イベント', '初級', '中級', '最終'];
      $('modeList').innerHTML += '<h3 style="margin:12px 0 4px">🔄 環状線（試作・今日の並びで 12 駅 1 周・ランキングなし）</h3><div class="btest"><button class="btn sub2" data-loopcpu="1">🔄 環状線（🤖 CPU が乗ってくる）</button><button class="btn sub2" data-mode="loop">🔄 環状線（ひとり）</button></div>'
        + '<h3 style="margin:12px 0 4px">🧪 座り方の案内のお試し（はじめての 1 回目と同じ・ランキングなし）</h3><div class="btest"><button class="btn sub2" data-mode="guidetest">🔰 座り方の案内を見る</button></div>'
        + '<h3 style="margin:12px 0 4px">🧪 ボス駅テスト（毎駅がボス駅・倒れない・ランキングなし）</h3><div class="btest">'
        + '<button class="btn sub2" data-mode="bosstest:all">全部を順番に</button>'
        + Object.keys(B).sort((a, b) => (B[a].tier || 9) - (B[b].tier || 9)).map((k) => `<button class="btn sub2" data-mode="bosstest:${k}">${tierJ[B[k].tier]}：${B[k].name}${B[k].ev ? '（イベント）' : B[k].off ? '（休み）' : ''}</button>`).join('') + '</div>'
        + '<h3 style="margin:12px 0 4px">📅 今日のルールのお試し（ランキングなし）</h3><div class="btest">' + SW.DAILY_RULES.map((r) => `<button class="btn sub2" data-mode="ruletest:${r.key}">${r.icon} ${r.name}</button>`).join('') + '</div>';
    }
    $('modeList').querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => startGame(b.dataset.mode)));
    $('modeList').querySelectorAll('[data-cpu]').forEach(b => b.addEventListener('click', () => cpuStart(+b.dataset.cpu)));
    $('modeList').querySelectorAll('[data-loopcpu]').forEach(b => b.addEventListener('click', () => loopRideStart()));
    $('bTune').addEventListener('click', () => { track('路線・練習から感度・ボタン調整'); startGame('practice'); setTimeout(() => { if (state !== 'play') return; pause(); if (document.body.classList.contains('touch')) layOpen(); }, 700); });
  }
  function clearWorld() {
    for (const [, H] of humans) disposeHuman(H); humans.clear();
    for (const [, m] of itemMeshes) scene.remove(m); itemMeshes.clear();
  }
  let shownFairTip = false; // ランキングで能力値が 20 までになる知らせ（1 回だけ）
  function startGame(mode, resume) {
    // 一人プレイの途中保存（オンラインに飛んだとき）があれば、新しく始める前に確かめる
    if (!resume && loadSave() && !confirm('保存してある続き（' + loadSave().desc + '）は消えます。新しく始めますか？')) return;
    if (!resume) clearSave();
    track(resume ? '続きから再開：' + (MODE_JA[mode.split(':')[0]] || mode) : (profile.plays ? '出発した：' : '初めて出発した：') + (MODE_JA[mode.split(':')[0]] || mode));
    if (!resume && !BETA) playCount('suwaritai');
    initAudio();
    clearWorld();
    // 見習い乗車：はじめの 3 回は自動（たちっぱ線）。「路線・練習」の「🔰 見習い乗車」でいつでも遊べる
    const rookieSel = mode === 'rookie';
    if (rookieSel) mode = 'normal';
    const guideTest = mode === 'guidetest'; // 座り方の案内のお試し（作者用・ランキングなし）
    if (guideTest) mode = 'normal';
    const loopSel = mode === 'loop'; // 🔄 環状線（試作・2026-11-15）：その日の並びで 12 駅 1 周。ランキングはまだなし
    if (loopSel) mode = 'normal';
    const rkTrain = mode.startsWith('ranked:') ? +mode.slice(7) : -1; // ランク線：今週の電車（rkSeed）
    if (rkTrain >= 0) mode = 'ranked';
    const seed = mode === 'daily' ? dailySeed() : rkTrain >= 0 ? rkSeed(weekKey(), rkTrain) : (Math.random() * 1e9) | 0;
    const bossTest = mode.startsWith('bosstest:') ? mode.slice(9) : null; // ボス駅テスト（ランキングには載らない）
    const storyId = mode.startsWith('story:') ? +mode.slice(6) : 0, storyS = storyId ? SW.storyDef(storyId) : null; todForce = storyS && storyS.tod || null; // 📖 ストーリー
    if (storyId) mode = 'normal';
    const practice = mode === 'practice'; // 練習乗車：たちっぱ線と同じ路線で、倒れない
    const bossRush = mode === 'bossrush'; // ボス駅ラッシュ：倒れるまで毎駅がボス駅
    const mikiwame = mode === 'mikiwame'; // 見極め線：しぐさだけで降りる人を読む（カード・悪者・落とし物・スキルなし）
    const ruleTest = mode.startsWith('ruletest:') ? SW.DAILY_RULES.find((r) => r.key === mode.slice(9)) : null; // ルールのお試し（開発者用・ランキングなし）
    const rule = mode === 'daily' ? SW.dailyRule(todayKey()) : ruleTest; // 今日のダイヤの特別ルール
    G = resume ? SW.loadGame(resume.d) : SW.create({ story: storyId || undefined, seed, mode: bossTest || bossRush ? 'endless' : practice || ruleTest || mikiwame || mode === 'ranked' || mode === 'classic' ? 'normal' : mode, classic: mode === 'classic', bossTest, bossRush, practice, mikiwame, rules: rule ? [rule.key] : [], bal2: BAL2, loop: loopSel ? { day: todayKey() } : null, seatGuide: guideTest || (mode === 'normal' && !storyId && !rookieSel && !(profile.plays || 0)), ease: (mode === 'normal' || mode === 'daily') && !storyId && !rookieSel && (profile.earlyFail || 0) >= 2, newbie: (mode === 'normal' || mode === 'daily') && !storyId && !resume && (profile.plays || 0) < 10, tells: (profile.plays || 0) < 3 || guideTest, stats: profile.st, statCap: !storyId && (mode === 'classic' || mode === 'daily' || mode === 'hard' || mode === 'jiji' || mode === 'mikiwame' || mode === 'ranked' )? SW.STAT_CAP_FAIR : SW.STAT_CAP_TOTAL });
    if (bossTest && !resume) { // 🧪 ボス駅テスト：最初の駅の分を早送りして、ボス駅に着く 5 秒前から（2026-11-17・本人）。予告（着く 9 秒前）の知らせは残す
      const T = SW.C.T_TRAVEL;
      for (let i = 0; i < 30 * 120 && !(G.phase === 'travel' && G.phaseT >= T - 5); i++) { SW.update(G, 1 / 30, {}); if (!(G.phase === 'travel' && G.phaseT > T - 10)) G.events.length = 0; }
      G.player.stamina = SW.C.MAX_STAMINA; G.player.mind = 100;
    }
    G.modeName = storyId ? 'story:' + storyId : bossTest ? 'bosstest' : ruleTest ? 'ruletest' : guideTest ? 'guidetest' : loopSel ? 'loop' : mode;
    G.rkTrain = rkTrain; G.rkWeek = resume ? resume.meta.rkWeek : weekKey();
    // 見習い乗車：はじめての 1 回だけ体力がへりにくい（ランキング・リプレイには載らない）
    G.rookie = resume ? !!resume.meta.rookie : rookieSel || (mode === 'normal' && !storyId && (profile.plays || 0) < ROOKIE_N && !profile.rookieOff);
    if (rookieSel) G.modeName = 'rookie';
    if (G.rookie && !resume && G.bossAt) { // 見習い乗車：はじめのボス駅（初級）は 5 駅目から（2026-11-12：はじめての人の多くが 2〜3 駅目で倒れていた）
      for (const st of Object.keys(G.bossAt).map(Number)) if (SW.BOSS[G.bossAt[st]] && SW.BOSS[G.bossAt[st]].tier === 1 && st < 5) { const k = G.bossAt[st]; delete G.bossAt[st]; if (!G.bossAt[5] && !G.bossAt[6]) G.bossAt[5] = k; }
    }
    $('rookieTag').classList.toggle('hidden', !G.rookie); document.body.classList.toggle('rookie', !!G.rookie);
    document.body.classList.toggle('rookie', !!G.rookie || !!rule); // 右上の札の分、落とし物の小さいカードを下げる
    G.moments = []; SHOT.url = null; SHOT.raw = null; SHOT.p = 0; SHOT.pending = null;
    G.rule = rule; $('ruleTag').textContent = rule ? rule.icon + ' ' + rule.name : ''; $('ruleTag').classList.toggle('hidden', !rule);
    inp.yaw = G.player.yaw; inp.pitch = 0; endT = 0; pendingResult = false; eyeH = 1.6;
    applyTod(); // 窓の外の時間帯（遊びはじめの時刻）
    if (G) G.night = todKey === 'night'; // 夜は花火、昼は夕焼け・虹（logic.js の VIEWS）
    state = 'play'; show(null); showInapp(false);
    $('hud').classList.remove('hidden');
    if (isTouch) $('touch').classList.remove('hidden');
    hud.st = hud.sub = hud.prompt = hud.target = hud.buffs = ''; hud.stam = hud.karma = hud.toku = hud.wallet = hud.mind = -1;
    $('toasts').innerHTML = ''; $('pops').innerHTML = '';
    if (!isTouch) {
      $('pcHint').innerHTML = '<b>画面をクリック</b>でマウス操作開始<br>WASD 移動 ／ E・クリック アクション ／ F・右クリック パンチ<br>Space 踏ん張る・ガード ／ Q 狸寝入り ／ 1〜7 スキル ／ Esc 一時停止';
      $('pcHint').classList.remove('hidden');
      setTimeout(() => $('pcHint').classList.add('hidden'), 9000);
      if (!noLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } }
    }
    if (isTouch && isPortrait()) setTimeout(() => { if (state === 'play' && isPortrait()) addToast('📱 スマホを横にすると遊びやすいよ', 'warn'); }, 4000);
    if (!G.rookie && !BAL2 && !resume && !storyId) recStart(mode); else REC = null; // 続きからのときはリプレイなし
    document.body.classList.toggle('nosk', mikiwame);
    if (resume) { addToast('▶ 続きから再開：' + resume.desc, 'good'); showAnn(G.ann); return; }
    if (G.rookie && !rookieSel && !profile.rookieOff) setTimeout(() => { if (G && G.rookie && state === 'play') addToast('すぐ本番にしたいときは、一時停止の「🚃 本番にする」から', 'info'); }, 4000);
    if (G.rookie) addToast(rookieSel ? '🔰 見習い乗車：体力がへりにくい・最初のボス駅はおそめ（ランキングには載りません）' : '🔰 見習い乗車（' + ((profile.plays || 0) + 1) + '/' + ROOKIE_N + '回目）：体力がへりにくい（ランキングには載りません）', 'good');
    if (!resume && G.player.st && SW.statSum(profile.st || {}) > SW.STAT_CAP_FAIR && SW.statSum(G.player.st) === SW.STAT_CAP_FAIR && !shownFairTip) { shownFairTip = true; addToast('⚖ このモードは腕の勝負なので、能力値は合計 ' + SW.STAT_CAP_FAIR + ' まで効きます（たちっぱ線・ストーリー・イベントでは全部効く）', 'info'); }
    if (rule) { addToast('📅 今日のルール「' + rule.icon + ' ' + rule.name + '」：' + rule.desc, 'warn'); track('今日のルール：' + rule.name + '：出発'); }
    document.body.classList.toggle('nosk', mikiwame);
    if (mikiwame) addToast('👀 見極め線：様子のカードはなし。しぐさだけで降りる人を読もう。座れたら次の駅で席を譲って、また読む', 'good');
    if (bossRush) addToast('⚠ ボス駅ラッシュ：毎駅がボス駅！ 倒れるまで、いくつクリアできるか', 'warn');
    if (rkTrain >= 0) addToast('🏅 ランク線：今週の電車 No.' + (rkTrain + 1) + '。同じ電車を走った、レートの近い人と点数で勝負', 'good');
    if (storyS) track(storyS.id > 100 ? 'イベント：' + storyS.name + '：出発' : 'ストーリー：ステージ' + storyS.id + '：出発'); // クリア率を出すため（結果の ☆ の数と比べる）
    if (storyS) { addToast((storyS.id > 100 ? '🎉 ' + storyS.icon + ' ' + storyS.name : '📖 ステージ' + storyS.id + '「' + storyS.name + '」') + '：' + storyS.intro, 'good'); setTimeout(() => { if (G && G.story === storyS.id && state === 'play') addToast('🎯 お題：' + storyS.odai.label + '　🏁 目標 ' + storyS.score + ' 点　💡 ' + storyS.how, 'info'); }, 3500); showAnn(G.ann); return; }
    if (practice) addToast('🔰 練習乗車：体力・精神は減りません。操作やボタンの位置を試すのにも（ランキングには載りません）', 'good');
    else if (mode !== 'tutorial') addToast(mode === 'daily' ? '📅 今日のダイヤ：今日はみんな同じ乗客・同じ揺れ' : 'たちっぱ線へようこそ。降りそうな人の前に立て！', 'good');
    showAnn(G.ann);
  }
  // ================================================================ オンラインの待合室（ランダムマッチ・レート戦）
  // suwaritai/mm/q/{uid} に並ぶ。いちばん長く待っている人（リーダー）が相手を選んで部屋を作り、相手の q に room（合言葉）を書く。
  // 書かれた人はその部屋に入る。ホストは人がそろうか 12 秒たったら自動で始める。レート戦はオンライン対戦のレート（suwaritai/mm/r）が動く
  const MM = { on: false, kind: null, t0: 0, pollT: 0, hbT: 0, count: 0 };
  const mmRateNow = () => (profile.mmr && profile.mmr.s === rkSeason() ? profile.mmr.r : RK_START);
  async function mmJoin(kind) {
    if (!profile.name) { olNote('タイトルの「乗客名」から名前を引いてください'); return; }
    if (MP.code) return;
    try {
      const N = await net();
      MM.on = true; MM.kind = kind; MM.t0 = Date.now(); MM.pollT = 0; MM.hbT = 10;
      await N.set('suwaritai/mm/q/' + N.uid, { n: rankName(), r: mmRateNow(), k: kind, t: N.TS, s: SW.STATS.map((d) => SW.capStats(profile.st, SW.STAT_CAP_FAIR)[d.key]).join(',') });
      N.onDisconnectRemove('suwaritai/mm/q/' + N.uid);
      mmRender(); track('オンライン：' + (kind === 'rate' ? 'レート戦' : 'ランダムマッチ') + 'で待った');
    } catch (e) { MM.on = false; olNote('待合室に入れませんでした（' + (e && e.message || e) + '）'); mmRender(); }
  }
  async function mmCancel(silent) {
    MM.on = false; mmRender();
    try { const N = await net(); await N.remove('suwaritai/mm/q/' + N.uid); } catch (e) { }
    if (!silent) olNote('');
  }
  function mmRender() {
    if (!$('mmNote')) return;
    const sec = MM.on ? Math.floor((Date.now() - MM.t0) / 1000) : 0;
    $('mmAny').classList.toggle('hidden', MM.on); $('mmRate').classList.toggle('hidden', MM.on); $('mmCancel').classList.toggle('hidden', !MM.on);
    $('mmNote').innerHTML = (MM.on ? `🔎 ${MM.kind === 'rate' ? '🏅 レートの近い人（レート戦 β）' : '🎲 だれか'}をさがしています…（${sec} 秒）<br>` : '') + `待合室：<b>${MM.count}</b> 人　あなたの対戦レート ${rkBadge(mmRateNow())} ${mmRateNow()}`;
  }
  async function mmCreateRoom(N) {
    for (let k = 0; k < 8; k++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const ex = await N.get(roomP(code)); if (ex) continue;
      await N.update(roomP(code), { host: N.uid, created: N.TS, state: { s: 'lobby', cpu: false, mode: 'vs' } });
      return code;
    }
    return null;
  }
  async function mmTick(dt) {
    if (DB || !onlineAvailable()) return;
    // ホスト：人がそろうか 12 秒たったら始める。20 秒たっても 1 人なら待合室にもどる
    if (MP.code && MP.isHost && MP.mmExpect && !MP.active && MP.state && MP.state.s === 'lobby') {
      const n = mpSortedMembers().length, w = Date.now() - MP.mmT0;
      if (n >= MP.mmExpect || (n >= 2 && w > 12000)) { MP.mmExpect = 0; $('olCpu').checked = false; MP.modeSel = 'vs'; mpStart(); }
      else if (w > 20000 && n < 2) { const kind = MP.mmRated ? 'rate' : 'any'; MP.mmExpect = 0; await mpLeave(true); olNote('相手が来なかったので、もう一度さがします'); mmJoin(kind); }
      return;
    }
    if (!MM.on && !MP.code && !$('online').classList.contains('hidden')) { // オンラインの画面を開いているあいだは、待合室の人数を 5 秒ごとに見る
      MM.pollT -= dt; if (MM.pollT > 0) return; MM.pollT = 5;
      const N = await net(); const q = (await N.get('suwaritai/mm/q')) || {}, now = Date.now();
      MM.count = Object.values(q).filter((v) => v && now - (v.t || 0) < 30000).length; mmRender(); return;
    }
    if (!MM.on || MP.code) return;
    MM.pollT -= dt; MM.hbT -= dt;
    if (MM.pollT > 0) { if (Math.floor((Date.now() - MM.t0) / 1000) !== MM.lastSec) { MM.lastSec = Math.floor((Date.now() - MM.t0) / 1000); mmRender(); } return; }
    MM.pollT = 2;
    const N = await net(), me0 = N.uid;
    if (MM.hbT <= 0) { MM.hbT = 10; N.update('suwaritai/mm/q/' + me0, { t: N.TS }).catch(() => { }); }
    const q = (await N.get('suwaritai/mm/q')) || {};
    const now = Date.now(), fresh = Object.entries(q).filter(([, v]) => v && now - (v.t || 0) < 30000);
    MM.count = fresh.length; mmRender();
    const me = q[me0];
    if (!MM.on) return;
    if (me && me.room) { // 誘われた
      const code = me.room, rated = MM.kind === 'rate';
      MM.on = false; await N.remove('suwaritai/mm/q/' + me0).catch(() => { });
      MP.isHost = false; await mpEnter(code); MP.mmRated = rated; track('オンライン：マッチした（参加）');
      return;
    }
    if (!me) { MM.on = false; mmRender(); return; }
    // リーダー（同じ種類で、いちばん前から待っている人）だけが組み合わせを決める
    const same = fresh.filter(([, v]) => v.k === MM.kind && !v.room).sort((a, b) => a[1].t - b[1].t);
    if (!same.length || same[0][0] !== me0) return;
    const waited = (now - MM.t0) / 1000, myR = me.r;
    let others = same.slice(1);
    if (MM.kind === 'rate') others = others.filter(([, v]) => Math.abs(v.r - myR) <= 150 + 15 * waited).sort((a, b) => Math.abs(a[1].r - myR) - Math.abs(b[1].r - myR));
    others = others.slice(0, 3);
    if (!(others.length >= 3 || (others.length >= 1 && waited >= 8))) return;
    const code = await mmCreateRoom(N); if (!code) return;
    MM.on = false; await N.remove('suwaritai/mm/q/' + me0).catch(() => { });
    for (const [u] of others) await N.set('suwaritai/mm/q/' + u + '/room', code).catch(() => { });
    MP.isHost = true; await mpEnter(code);
    MP.pubSel = false; MP.openSel = false; $('olCpu').checked = false; MP.modeSel = 'vs';
    MP.mmRated = MM.kind === 'rate'; MP.mmExpect = others.length + 1; MP.mmT0 = Date.now();
    track('オンライン：マッチした（ホスト・' + (others.length + 1) + '人）');
  }
  $('mmAny').addEventListener('click', () => mmJoin('any'));
  $('mmRate').addEventListener('click', () => mmJoin('rate'));
  $('mmCancel').addEventListener('click', () => mmCancel());
  // 対戦が終わったら、オンライン対戦のレートを動かす（人間どうしのとき。自分の分だけ書く）
  // 🏅 レート戦の途中で抜けたら負け（2026-11-13・本人）：試合の始めに、自分のレートを「全員に負けた」値で読んでおき、
  //   通信が切れたら（アプリを閉じた・抜けた）Firebase がその値を書く（onDisconnect）。ふつうに終わったら取り消して、本当の順位で書く。
  //   「部屋を出る」で抜けたときは、その場で負けの値を書く。ホストがいなくなって試合が止まったときは、何も書かない（その人のせいではないので）
  //   データベースの決まり（1 回で ±60 まで・g は 1 つずつ）に合わせて、負けの値も ±60 におさめる
  async function mmRatePre(players) {
    try {
      const humans = players.filter((p) => !p.cpu); if (humans.length < 2) return;
      const N = await net(); const season = rkSeason(), path = 'suwaritai/mm/r/' + season + '/' + N.uid;
      const meDoc = await N.get(path); const R0 = meDoc ? meDoc.r : RK_START, games = meDoc ? meDoc.g : 0;
      const opp = {};
      for (const o of humans) { if (o.uid === N.uid) continue; const od = await N.get('suwaritai/mm/r/' + season + '/' + o.uid).catch(() => null); opp[o.uid] = od ? od.r : RK_START; }
      const rate = { path, season, R0, games, exists: !!meDoc, opp, done: false };
      rate.Rloss = mmNewR(rate, Object.keys(opp).map(() => 0));
      MP.rate = rate;
      if (N.onDisconnectSet) await N.onDisconnectSet(path, { r: rate.Rloss, n: rankName(), g: games + 1, t: N.TS });
    } catch (e) { }
  }
  function mmNewR(rate, results) { // results：相手ごとの勝ち 1・引き分け 0.5・負け 0（相手の順は opp と同じ）
    const R0 = rate.R0, us = Object.keys(rate.opp); let sum = 0;
    us.forEach((u, k) => { sum += results[k] - 1 / (1 + Math.pow(10, (rate.opp[u] - R0) / 400)); });
    const n = us.length || 1, delta = Math.max(-60, Math.min(60, Math.round((rate.games < 10 ? 40 : 24) * sum / n * Math.min(1, (n + 1) / 3))));
    return rate.exists ? Math.max(0, R0 + delta) : Math.max(1440, Math.min(1560, R0 + delta));
  }
  // 部屋を出る（途中で抜ける）とき：負けの値をその場で書く
  async function mmRateForfeit() {
    const rate = MP.rate; if (!rate || rate.done) return '';
    rate.done = true;
    try {
      const N = await net(); if (N.onDisconnectCancel) await N.onDisconnectCancel(rate.path);
      const cur = await N.get(rate.path);
      if (!cur || cur.g === rate.games) await N.set(rate.path, { r: rate.Rloss, n: rankName(), g: rate.games + 1, t: N.TS });
      profile.mmr = { r: rate.Rloss, s: rate.season }; saveProfile(); track('オンライン：レート戦を途中で抜けた');
      return '🏅 レート戦を途中で抜けたので負けあつかい（' + rate.R0 + ' → ' + rate.Rloss + '）';
    } catch (e) { return ''; }
  }
  async function mmRateCancel() { const rate = MP.rate; if (!rate || rate.done) return; rate.done = true; try { const N = await net(); if (N.onDisconnectCancel) await N.onDisconnectCancel(rate.path); } catch (e) { } }
  // 結果（相手ごとの勝ち 1・引き分け 0.5・負け 0）でレートを書く。予約（onDisconnect）は取り消す
  async function mmRateWrite(rate, results) {
    const N = await net();
    const R1t = mmNewR(rate, results);
    if (N.onDisconnectCancel) await N.onDisconnectCancel(rate.path);
    const cur = await N.get(rate.path);
    let R1 = R1t;
    if (cur && cur.g !== rate.games) R1 = Math.max(cur.r - 60, Math.min(cur.r + 60, R1t)); // 通信が切れて負けがもう書かれていたら、そこから直せる分だけ直す
    await N.set(rate.path, { r: R1, n: rankName(), g: (cur ? cur.g : 0) + 1, t: N.TS });
    profile.mmr = { r: R1, s: rate.season }; saveProfile();
    track('オンライン：レート戦の結果（' + rkTier(R1)[2] + '）');
    rate.msg = `🏅 対戦レート ${rate.R0} → <b>${R1}</b>（${R1 - rate.R0 >= 0 ? '+' : ''}${R1 - rate.R0}）${rkBadge(R1)}`;
    return rate.msg;
  }
  // 生き残り（レート戦）で自分が脱落したとき：その時点で順位が決まる（先に脱落した人には勝ち・まだ生き残っている人には負け）ので、すぐ書く。
  //   そのあと観戦をやめて部屋を出ても、このレートのまま（2026-11-13・本人）
  async function mmRateOnOut() {
    const rate = MP.rate; if (!rate || rate.done || !G) return;
    rate.done = true;
    try {
      const res = Object.keys(rate.opp).map((u) => { const k = MP.players.findIndex((p) => p.uid === u), P = k >= 0 ? G.players[k] : null; return !P || (P.out && !(P.result && P.result.cause === 'clear')) ? 1 : 0; });
      const t = await mmRateWrite(rate, res);
      if (t) addToast(t.replace(/<[^>]+>/g, ''), 'info');
    } catch (e) { }
  }
  async function mmRateUpdate(res) {
    try {
      const humans = res.filter((r) => !r.cpu); if (humans.length < 2) return '';
      const N = await net(); const rate = MP.rate;
      if (!rate) return '';
      if (rate.done) return rate.msg || ''; // 脱落したときにもう書いた
      rate.done = true;
      if (!humans.some((r) => r.uid === N.uid)) return '';
      const pos = (u) => res.findIndex((r) => r.uid === u), mp = pos(N.uid); // 順位でくらべる（生き残り：生き残った人が上・脱落は遅いほど上）
      return await mmRateWrite(rate, Object.keys(rate.opp).map((u) => pos(u) < 0 ? 1 : mp < pos(u) ? 1 : mp > pos(u) ? 0 : 0.5));
    } catch (e) { return ''; }
  }
  // ================================================================ 一人プレイの途中保存と、募集中のオンライン部屋のお知らせ
  // 一人で遊んでいるときに「だれでも入れる」部屋が募集中なら、上にお知らせを出す。参加すると、今の一人プレイは保存して、あとで「▶ 続きから」で再開できる
  const SAVE_KEY = BETA ? 'suwaritai.beta.save' : 'suwaritai.save';
  function loadSave() { try { const v = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return v && Date.now() - v.at < 86400000 ? v : null; } catch (e) { return null; } }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
  function saveSolo() {
    const g = G; if (!g || g.multi || g.over || RP.active) return false;
    const d = SW.saveGame(g); if (!d) return false;
    const desc = (MODE_JA[g.modeName] || g.modeName) + '・' + SW.stationName(g, Math.min(g.station + (g.phase === 'travel' ? 1 : 0), SW.lastStation(g))) + (g.phase === 'travel' ? 'の手前' : '');
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ d, at: Date.now(), desc, meta: { modeName: g.modeName, rkTrain: g.rkTrain, rkWeek: g.rkWeek, rookie: !!g.rookie, rule: g.rule ? g.rule.key : null } })); } catch (e) { return false; }
    track('一人プレイを保存した');
    return true;
  }
  function resumeSolo() {
    const v = loadSave(); if (!v) return;
    clearSave();
    const m = v.meta, mode = m.modeName === 'ranked' ? 'ranked:' + m.rkTrain : m.modeName === 'ruletest' && m.rule ? 'ruletest:' + m.rule : m.modeName;
    startGame(mode, v);
  }
  $('bSaveResume').addEventListener('click', () => resumeSolo());
  function showResume() {
    const v = loadSave();
    $('bSaveResume').classList.toggle('hidden', !v); $('bLand').classList.toggle('hidden', !!v || !isTouch || !isPortrait());
    if (v) $('bSaveResume').textContent = '▶ 続きから（' + v.desc + '）';
  }
  // 募集中の部屋：ホストは 20 秒ごとに suwaritai/lobby/{合言葉} を書く。ひとりの人は 45 秒ごとに読む
  const LOBBY = { pubT: 0, pub: null, pollT: 5, shown: null, dismissed: {} };
  function lobbyTick(dt) {
    if (DB || !fbAllowed) return;
    // ホスト側
    const pubOn = MP.code && MP.isHost && !MP.active && MP.openSel && MP.state && MP.state.s === 'lobby'; // 🌐 だれでも入れる部屋だけ募集を出す
    if (pubOn) {
      LOBBY.pubT -= dt;
      if (LOBBY.pubT <= 0) {
        LOBBY.pubT = 20; const code = MP.code, c = Math.max(1, mpSortedMembers().length);
        net().then((N) => { N.set('suwaritai/lobby/' + code, { h: N.uid, n: rankName(), m: MP.modeSel || 'vs', c, t: N.TS }).catch(() => { }); N.onDisconnectRemove('suwaritai/lobby/' + code); LOBBY.pub = code; });
      }
    } else if (LOBBY.pub) { const code = LOBBY.pub; LOBBY.pub = null; LOBBY.pubT = 0; net().then((N) => N.remove('suwaritai/lobby/' + code)).catch(() => { }); }
    // ひとりの人の側（遊んでいる最中か、タイトル）
    const solo = (state === 'play' && G && !G.multi && !RP.active && !MP.code) || (state === 'title' && !MP.code);
    if (!solo) { if (LOBBY.shown) lobbyHide(); return; }
    LOBBY.pollT -= dt;
    if (LOBBY.pollT > 0) return;
    LOBBY.pollT = 45;
    firebaseReady().then(async (F) => {
      if (!F) return;
      const v = (await withTimeout(F.db.ref('suwaritai/lobby').orderByChild('t').limitToLast(6).get(), 8000)).val() || {};
      const now = Date.now();
      const room = Object.entries(v).map(([code, x]) => Object.assign({ code }, x)).filter((x) => x.h !== F.uid && x.c < 4 && now - x.t < 75000 && !LOBBY.dismissed[x.code]).sort((a, b) => b.t - a.t)[0];
      if (room) { lobbyShow(room); return; }
      // 待合室（ランダムマッチ・レート戦）で相手を待っている人がいれば知らせる
      const q = (await withTimeout(F.db.ref('suwaritai/mm/q').orderByChild('t').limitToLast(8).get(), 8000)).val() || {};
      const w = Object.entries(q).filter(([u, x]) => u !== F.uid && x && !x.room && now - x.t < 30000);
      if (w.length && !LOBBY.dismissed.mm) lobbyShow({ mm: true, n: w[0][1].n, k: w.some(([, x]) => x.k === 'any') ? 'any' : 'rate', c: w.length }); else lobbyHide();
    }).catch(() => { });
  }
  function lobbyShow(room) {
    LOBBY.shown = room;
    const el = $('lobbyBan');
    el.innerHTML = room.mm ? `<span>${room.k === 'any' ? '🎲 ランダムマッチ' : '🏅 レート戦'}で ${room.c} 人が相手を待っています</span><button id="lbGo">参加する</button><button id="lbX">✕</button>`
      : `<span>🌐 ${nameHtml(dispName(room.n), 1)} さんが${room.m === 'coop' ? '🤝 共闘' : '⚔ 対戦'}の仲間を募集中（${room.c}/4人）</span><button id="lbGo">参加する</button><button id="lbX">✕</button>`;
    el.classList.remove('hidden');
    $('lbX').onclick = () => { LOBBY.dismissed[room.mm ? 'mm' : room.code] = 1; lobbyHide(); };
    $('lbGo').onclick = () => {
      const playing = state === 'play' || state === 'pause';
      if (playing && !confirm('今の一人プレイを保存して、オンラインの部屋に参加しますか？（あとでタイトルの「▶ 続きから」で再開できます）')) return;
      if (playing) { saveSolo(); if (document.pointerLockElement) document.exitPointerLock(); G = null; clearWorld(); }
      lobbyHide(); track('募集中の部屋に参加した（' + (playing ? '一人プレイから' : 'タイトルから') + '）');
      titleScreen(); openOnline();
      if (room.mm) mmJoin(room.k); else { $('olCode').value = room.code; mpJoin(); }
    };
    if (state === 'play') sfx('chime');
  }
  function lobbyHide() { LOBBY.shown = null; $('lobbyBan').classList.add('hidden'); }
  // ================================================================ 新しい版のお知らせ
  // 公開するとき version.json に版の番号を書く（package.sh）。タイトル・結果のときに見に行って、ちがっていたら「更新する」を出す
  let verCheckT = 0;
  function verCheck() {
    if (!window.SW_VER || Date.now() - verCheckT < 60000) return;
    verCheckT = Date.now();
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json()).then((j) => {
      if (!j || !j.v || j.v === window.SW_VER) return;
      newVer = j.v;
      if ($('updBan')) return;
      const el = document.createElement('div'); el.id = 'updBan';
      el.innerHTML = '<span>🆕 新しい版が出ています</span><button id="verGo">更新する</button><button id="verX">✕</button>';
      document.body.appendChild(el);
      // 大型アップデートのカードの #updGo と名前がかぶって押せなかった（2026-11-16）ので、この中のボタンを直接さがす
      el.querySelector('#verX').onclick = () => el.remove();
      el.querySelector('#verGo').onclick = () => { track('新しい版に更新した'); const u = new URL(location.href); u.searchParams.set('u', j.v); location.replace(u.toString()); };
      track('新しい版のお知らせを出した');
    }).catch(() => { });
  }
  setInterval(() => { if (state === 'title' || state === 'result') verCheck(); }, 60000);
  // タイトル画面で 30 秒さわっていなければ、新しい版に自動で読み直す（遊んでいる最中・ほかの画面では読み直さない）
  // 同じ版への自動の読み直しは 1 回だけ（キャッシュで古いまま返ってきても、くり返さないように）
  let newVer = null, lastAct = Date.now();
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true });
  function verReload(v) {
    try { if (sessionStorage.getItem('suwaritai.autoUpd') === v) return; sessionStorage.setItem('suwaritai.autoUpd', v); } catch (e) { return; }
    track('新しい版に自動で更新した');
    const u = new URL(location.href); u.searchParams.set('u', v); location.replace(u.toString());
  }
  setInterval(() => {
    if (!newVer || state !== 'title' || $('title').classList.contains('hidden')) return;
    if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (Date.now() - lastAct > 30000) verReload(newVer);
  }, 5000);
  // しばらく裏にあって戻ってきたときは、すぐに見に行く
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (state === 'title' || state === 'result')) { verCheckT = 0; verCheck(); } });
  // ================================================================ 全画面（デストロイ碁と同じ仕組み）
  const fsTarget = document.documentElement;
  const fsSupported = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  let EMBEDDED = false; try { EMBEDDED = window.self !== window.top; } catch (e) { EMBEDDED = true; }
  // ホーム画面のアイコンから開いているとき（もう画面いっぱい）
  const standalone = !!(navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches));
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(navigator.userAgent);
  function fsToast(msg) { if (state === 'play') addToast(msg, 'bad'); else titleToast(msg); }
  function toggleFullscreen(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const req = fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      const r = fsElement() ? exit.call(document) : req.call(fsTarget);
      if (r && r.catch) r.catch(() => fsToast('この画面では全画面にできません'));
    } catch (err) { fsToast('この画面では全画面にできません'); }
  }
  function updateFsButtons() {
    const on = !!fsElement();
    $('fsBtn').textContent = on ? '✕' : '⛶';
    $('bFs').textContent = on ? '全画面を終了' : '⛶ 全画面';
    $('bFs2').textContent = on ? '全画面を終了' : '⛶ 全画面';
  }
  // X・Instagram・LINE などのアプリの中のブラウザ（ホーム画面に追加・全画面ができない）
  const INAPP = /FBAN|FBAV|Instagram|Line\/|Twitter|TikTok|musical_ly|BytedanceWebview|Discord|Threads|; wv\)/i.test(navigator.userAgent);
  const MENU_KEY = isIOS ? '「…」' : '「⋮」';
  const OPEN_IN_BROWSER = (isIOS ? '右下（または右上）の<b>「…」</b>' : '右上の<b>「⋮」</b>') + 'から「<b>ブラウザで開く</b>」を選ぶ（アプリが用意しているボタンです）';
  $('a2hsSteps').innerHTML = (INAPP ? ['いまは <b>アプリの中のブラウザ</b>で開いています。' + OPEN_IN_BROWSER + '。見つからないときは、下の「URL をコピー」で <b>robit-devworks.github.io/suwaritai</b> をコピーして、ブラウザに貼りつけて開く（同じページです）'] : []).concat(isIOS ? [
    'アドレスバーの右にある<b>共有ボタン</b>（□に↑のマーク）を押す。見つからなければ右下の「…」→「共有」',
    '「<b>表示を増やす</b>」を押して、「<b>ホーム画面に追加</b>」を選ぶ',
    'ホーム画面にできた<b>スワリタイのアイコン</b>から開く',
  ] : isAndroid ? [
    'Chrome の右上の<b>「⋮」</b>を押す',
    '「<b>ホーム画面に追加</b>」（または「アプリをインストール」）を選ぶ',
    'ホーム画面にできた<b>スワリタイのアイコン</b>から開く',
  ] : [
    'Chrome / Edge のアドレスバーの右にある<b>インストールのマーク</b>を押す（なければ右上の「⋮」→「キャスト、保存、共有」→「ページをアプリとしてインストール」）',
    'できた<b>スワリタイのアイコン</b>から開く',
  ]).map(t => `<li>${t}</li>`).join('');
  $('a2hsCopy').classList.toggle('hidden', !INAPP);
  function openA2hs(e) { if (e) { e.preventDefault(); e.stopPropagation(); } if (state === 'play') pause(); $('a2hs').classList.remove('hidden'); }
  $('a2hsClose').addEventListener('click', () => $('a2hs').classList.add('hidden'));
  const copyUrl = (el) => { const u = SHARE_URL.split('?')[0]; try { const p = navigator.clipboard.writeText(u); if (p && p.then) p.then(() => { el.textContent = 'コピーしました'; }, () => { el.textContent = u; }); } catch (e) { el.textContent = u; } };
  $('a2hsCopy').addEventListener('click', () => copyUrl($('a2hsCopy')));
  // タイトルに「ブラウザで開いてね」の帯を出す（アプリの中のとき）
  const APP_NAME = /Twitter/i.test(navigator.userAgent) ? 'X' : /Instagram/i.test(navigator.userAgent) ? 'Instagram' : /Line\//.test(navigator.userAgent) ? 'LINE' : /TikTok|musical_ly|Bytedance/i.test(navigator.userAgent) ? 'TikTok' : 'アプリ';
  $('inappText').innerHTML = '📱 ' + (APP_NAME === 'アプリ' ? 'アプリ' : APP_NAME + ' ') + 'の中のブラウザで開いています（<b>このままでも遊べます</b>）。<br><small>全画面やホーム画面に追加したいときは、' + MENU_KEY + '→「ブラウザで開く」がおすすめ</small>';
  $('inappClose').addEventListener('click', () => { $('inapp').classList.add('hidden'); try { localStorage.setItem('sw-inapp-closed', '1'); } catch (e) { } });
  function showInapp(on) { let closed = false; try { closed = localStorage.getItem('sw-inapp-closed') === '1'; } catch (e) { } const v = on && INAPP && !closed; $('inapp').classList.toggle('hidden', !v); document.body.classList.toggle('inapp', v); }
  document.querySelectorAll('.fs-btn').forEach(b => {
    b.addEventListener('touchstart', ev => ev.stopPropagation(), { passive: true });
    if (fsSupported) { b.addEventListener('click', toggleFullscreen); return; } // パソコンや Android
    b.classList.toggle('hidden', standalone || !isIOS || EMBEDDED); // iPhone は「ホーム画面に追加」の案内
    b.addEventListener('click', openA2hs);
  });
  document.addEventListener('fullscreenchange', () => { updateFsButtons(); resize(); escLock(); });
  document.addEventListener('webkitfullscreenchange', () => { updateFsButtons(); resize(); escLock(); });
  // PC の全画面：Esc を押すと全画面が解ける（ブラウザの決まり）。Chrome・Edge は Esc をゲームが受け取れるようにする（Keyboard Lock）。
  // そうすると Esc でメニューが開き、全画面をやめるときは Esc を長押し。ほかのブラウザは P か Tab でメニュー
  let fsTold = false;
  function escLock() {
    if (isTouch) return;
    const kb = navigator.keyboard;
    if (fsElement()) {
      let ok = false;
      if (kb && kb.lock) { try { const r = kb.lock(['Escape']); ok = true; if (r && r.catch) r.catch(() => { }); } catch (e) { ok = false; } }
      if (!fsTold && state === 'play') { fsTold = true; addToast(ok ? '全画面中は Esc でメニュー（全画面をやめるときは Esc を長押し）' : '全画面のままメニューを開くには P キー', 'good'); }
    } else if (kb && kb.unlock) { try { kb.unlock(); } catch (e) { } }
  }

  // ---------------------------------------------------------------- 横向き・全画面で遊ぶ
  const isPortrait = () => !pland && realPortrait();
  let wantLand = false;
  function updateLand() {
    const fsOn = !!fsElement() || standalone;
    $('bPort').classList.toggle('hidden', !pland); $('bPort2').classList.toggle('hidden', !pland);
    $('bLand').classList.toggle('landed', pland || (!isPortrait() && (fsOn || !fsSupported))); // iPhone は全画面にできないので、横になっていれば十分
    if (wantLand && !isPortrait()) { $('rotate').classList.add('hidden'); wantLand = false; }
  }
  async function playLandscape(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    initAudio();
    // 1) 全画面（できる端末だけ）
    if (fsSupported && !fsElement()) {
      try { const req = fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen; await req.call(fsTarget, { navigationUI: 'hide' }); } catch (err) { /* できなくても続ける */ }
    }
    // 2) 横に固定（Android の Chrome など。全画面のときだけできる）
    try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (err) { /* iPhone などはできない */ }
    // 3) まだ縦なら、画面を回して横長にする（疑似横向き）
    setTimeout(() => {
      if (realPortrait()) {
        pseudoWant = true; resize();
        titleToast('📱 スマホを横にして持ってね（画面の上が右側になるように）');
        track('疑似横向きになった');
      }
      updateLand();
    }, 350);
    track('横向き・全画面で遊ぶを押した');
  }
  $('bLand').addEventListener('click', playLandscape);
  $('inappLand').addEventListener('click', (e) => { track('アプリの中から横画面にした'); playLandscape(e); });
  const backPortrait = () => { pseudoWant = false; resize(); updateLand(); };
  $('bPort').addEventListener('click', backPortrait); $('bPort2').addEventListener('click', backPortrait);
  $('rotClose').addEventListener('click', () => { wantLand = false; $('rotate').classList.add('hidden'); });
  window.addEventListener('resize', updateLand);
  window.addEventListener('orientationchange', () => setTimeout(updateLand, 300));
  document.addEventListener('fullscreenchange', updateLand);
  document.addEventListener('webkitfullscreenchange', updateLand);

  function pause() {
    if (state !== 'play') return;
    state = 'pause'; backTo = 'pause'; show('pause');
    $('bRookieOff').classList.toggle('hidden', !(G && G.rookie && G.modeName === 'normal'));
  }
  // 🔒 環状線はむずかしいので、はじめての人は乗れない（2026-11-15・本人）：たちっぱ線などを LOOP_UNLOCK 回遊ぶと乗れる。それまではたちっぱ線をおすすめ（上に・オレンジ）
  const LOOP_UNLOCK = 3;
  const loopLeft = () => (profile.name === DEV_NAME || (typeof inClaude !== 'undefined' && inClaude)) ? 0 : Math.max(0, LOOP_UNLOCK - (profile.plays || 0));
  // 🟢 いま環状線に乗っている人数（2026-11-17・本人：だれかが乗っていると分かるように・環状線も育てる）：ホームにいるあいだ 20 秒ごとに
  //   suwaritai/loopq（走っている環状線の一覧・ホストが 8 秒ごとに書く。一人で乗っていても書く）を読み、今日の・40 秒以内の電車の人間の数（c）を足す
  const LN = { t: 0, n: 0 };
  const LOOP_HOME = false, CLASSIC_HOME = false; // 環状線・旧ダイヤをホームに出すか（2026-11-21・本人：あまり遊ばれていないので一旦かくす。もどすときは true にして index.html の .sbLoop・.sbClassic・.howLoop の display:none を消す）
  function loopNowTick(dt) {
    if (state !== 'title' || !LOOP_HOME || !loopOnline() || loopLeft() > 0) return;
    LN.t -= dt; if (LN.t > 0) return; LN.t = 20;
    net().then((N) => N.get(LOOPQ)).then((v) => {
      const now = Date.now(), day = todayKey();
      const n = Object.values(v || {}).filter((x) => x && x.d === day && now - (x.t || 0) < 40000).reduce((a, x) => a + Math.max(1, x.c || 1), 0);
      if (n !== LN.n) { LN.n = n; if (state === 'title') loopLockUI(); }
    }).catch(() => { });
  }
  function loopLockUI() {
    const n = loopLeft(), L = n > 0;
    $('startBox').classList.toggle('lk', L);
    $('bLoop').classList.toggle('main', !L); $('bLoop').classList.toggle('locked', L); // たちっぱ線はいつも緑の大きなボタン（mainG）
    $('bLoop').innerHTML = L ? '🔒 環状線<span class="beta">β 調整中</span><small class="md">（あと ' + n + ' 回で解放）</small>' : LN.n > 0 ? '🔄 環状線<span class="beta">β 調整中</span><small class="md lnow">🟢 いま ' + LN.n + ' 人が乗っています</small>' : '🔄 環状線<span class="beta">β 調整中</span><small class="md">' + (LOOP_JOIN_ON ? '（CPU・プレイヤー乱入モード）' : '（たいせん：CPU・友だちと）') + '</small>'; // 2026-11-16・本人：たちっぱ線（一人モード）と形をそろえる
    $('bStart').innerHTML = '🚃 たちっぱ線';
    $('storyPill').textContent = evOpenList().length ? '🎉 ' + evOpenList()[0].icon + ' ' + evOpenList()[0].name : '★' + storyTotal() + ' / ' + SW.STORY.length * 3; // イベント中はイベントの名前 // 2026-11-22・本人：たちっぱ線だけになったので「（一人モード）」「おすすめ」はいらない
  }
  $('bLoop').addEventListener('click', () => {
    const n = loopLeft();
    if (n <= 0 && LN.n > 0) track('環状線：乗っている人がいるときに押した');
    if (n > 0) { // まだ乗れない：理由とおすすめ
      ruleMode = 'normal'; $('ruleT').textContent = '🔒 環状線 β は、まだ乗れません';
      $('ruleL').innerHTML = ['🔄 環状線は、ライバル（ほかのプレイヤー・CPU）と席を取り合う、むずかしめのモード', '🚃 まずは「たちっぱ線（一人モード）」で、降りる人の見分け方と座り方に慣れよう', '🔓 たちっぱ線などを、あと ' + n + ' 回遊ぶと乗れるようになる'].map((t) => '<li>' + esc(t) + '</li>').join('');
      $('ruleGo').textContent = '🚃 たちっぱ線で出発'; $('ruleGo2').classList.add('hidden'); $('ruleGo3').classList.add('hidden'); $('ruleGo4').classList.add('hidden'); $('ruleGo5').classList.add('hidden'); $('ruleBox').classList.remove('hidden'); track('環状線：まだ乗れない（あと' + n + '回）');
      return;
    }
    track('ホーム：環状線'); vsPick();
  });
  // 🆚 環状線＝たいせん（2026-12-16・本人：対戦版をスワリタイの環状線（β 調整中）にそのまま入れた）。押すと「4 人・2 人・フレンド戦」をえらぶ
  function vsPick() {
    ruleMode = 'vs4'; $('ruleT').textContent = '🆚 たいせん（β 調整中）';
    $('ruleL').innerHTML = ['🕵 乗客にまぎれたライバルと 6 駅で点数を争う。良いことも悪いこと（財布をスる・殴る）もできる。くわしくは下の「？ たいせんのルール」', '🆕 区間イベント（💡 停電・📹 防犯カメラ・💸 給料日・🙏 善行キャンペーン）・📰 指名手配・新スキル 📸 スマホで撮る・🕶 気配を消す', '👥 4 人：CPU 3 人と。見ている人が多いので、悪いことは見られやすい', '🆚 2 人：CPU 1 人と。証拠がないと通報が当たらない', '👫 フレンド戦：合言葉の部屋で友だちと（2〜4 人・空いた席は CPU）'].map((t) => '<li>' + esc(t) + '</li>').join('');
    $('ruleGo').textContent = '👥 4 人で出発'; $('ruleGo2').classList.remove('hidden'); $('ruleGo3').classList.remove('hidden'); $('ruleGo4').classList.toggle('hidden', !onlineAvailable()); $('ruleGo5').classList.remove('hidden'); $('ruleBox').classList.remove('hidden');
  }
  const vsGo = (n) => { $('ruleBox').classList.add('hidden'); VS_N = n; track('たいせん：' + n + ' 人で出発'); loopRideStart(); }; // 🔄 環状線（CPU が乗ってくる）がいちばん上・たちっぱ線は一人モード（2026-11-15・本人）
  $('bStart').addEventListener('click', () => startGame('normal'));
  $('ruleGo2').addEventListener('click', () => vsGo(2)); // 🆚 2 人対戦
  $('ruleGo3').addEventListener('click', () => { $('ruleBox').classList.add('hidden'); if (!onlineAvailable()) { addToast('👫 フレンド戦は、公開しているサイトで遊べます', 'warn'); return; } track('たいせん：フレンド戦をひらいた'); vsRoomSet(true); OLSET.m = 'vs'; $('olSetPub').checked = false; openOnline(); }); // 🆚 フレンド戦
  $('bClassic').addEventListener('click', () => { track('ホーム：旧ダイヤ'); startGame('classic'); }); // 🕰 旧ダイヤ（大型アップデート前の遊び方・上級） // 最初はまず体験してもらう（チュートリアルは聞かない）
  // ？ルール（2026-11-15・本人）：ホームの環状線・たちっぱ線のボタンの右はしから、そのモードのルールを読める
  const RULES = {
    loop: ['🆚 たいせん（β 調整中）のルール', [
      '🧪 2026-12-16 から、環状線は「たいせん」になりました。まだβ版で、バランスや遊び方がよく変わります',
      '🆚 満員電車の乗客にまぎれたライバル（CPU・フレンド戦なら友だち）と、6 駅で点数を争う。4 人・2 人・フレンド戦（2〜4 人）',
      '🕵 ライバルの見た目はふつうの乗客と同じで、名前も出ない。動きで見破ろう',
      '🪑 降りそうな人のしぐさ（荷物・掲示板・時計）はカードに出る。席を取り合おう。座ると体力が戻る',
      '🙏 良いこと（席を譲る・落とし物を届ける）も、😈 悪いこと（財布をスる・ライバルを殴る）も、どちらでも点になる',
      '🫳 財布をスったら、次の駅を出るまで持っていれば +' + SW.VS.STEAL + '。終点で持っていると −' + SW.VS.STEAL + '。👛 近くの人のかばんにこっそり入れて、なすりつけもできる',
      '🚨 停車中に 1 回、右の 🚨（R キー）でねらった人を通報。当たれば +' + SW.VS.REP_OK + '・やった人は −' + SW.VS.CAUGHT + '。外れたら −' + SW.VS.REP_NG,
      '🔎 駅に着くと、財布をスられた乗客が犯人の見た目を 1 つ言う（ときどき覚えちがい）。👀 キョロキョロしている人はあやしい…かも',
      '👊 ライバルを殴れる。体力 ' + SW.VS.KO_AT + ' 以下でもう一発で KO：相手の点の 20% をうばう。KO されても 5 秒で起き上がる。☂ 落とし物の傘は剣のように振れる',
      '👴 変装中の悪いことは「お年寄りがやった」になる。変装しているお年寄りを通報すれば当たり',
      '🚃 2〜5 駅目へ向かう区間には、毎回ちがう順番でイベントがある：💡 停電（' + SW.VS.DARK_T + ' 秒だれにも見られない）・📹 防犯カメラ（悪いことが写ると次の駅でばれる）・💸 給料日（スった財布 2 倍）・🙏 善行キャンペーン（良いこと 2 倍）',
      '📰 出発のとき 2 位に ' + SW.VS.BOUNTY_GAP + ' 点以上の差をつけたトップは指名手配。見た目の特徴が 1 つ知らされ、通報を当てるか KO すると賞金 +' + SW.VS.BOUNTY,
      '📸 スマホで撮る（たいせんだけのスキル・' + SW.SKILLS.find((s) => s.key === 'cam').cost + ' 徳）：12 秒、まわりの悪いことを撮る。変装・気配を消していても写り、正体が分かる。写真で当てると +' + SW.VS.PHOTO,
      '🕶 気配を消す（たいせんだけのスキル・' + SW.SKILLS.find((s) => s.key === 'shadow').cost + ' 徳）：8 秒、だれにも見られない。📸 と 📹 には写る',
      '🏢 5 駅目は最終のボス駅',
      '🏆 ランキングは調整中のためお休み',
    ]],
    classic: ['🕰 旧ダイヤ（前の遊び方）のルール', [
      '🕰 大型アップデート（2026-11-16）の前の遊び方。落とし物がいっぱい落ちて、拾って届けると徳とスコア',
      '👀 降りる合図（荷物をまとめる・掲示板チラ見・時計）は乗客のカードに出る',
      '😵 1 駅目から体力がふつうに減る（慣らしなし）。座ったときの回復も前のまま。読み的中・答え合わせはなし',
      '🙏 席を譲る・落とし物を届ける・悪者をこらしめると徳とスコア。徳はスキルに使える',
      '🏢 ボス駅あり。🏆 ランキングはなし（自己ベストだけ）',
    ]],
    normal: ['🚃 たちっぱ線のルール', [
      '🚃 各駅停車で、終点「やっと座れ橋」をめざす。乗っているのは自分だけ',
      '🧍 立っていると体力が減る。降りそうな人（掲示板チラ見・時計・荷物をまとめる）を見極めて前に立ち、空いたら座る',
      '👀 降りる合図（荷物をまとめる・掲示板チラ見・時計）はカードに出ない。乗客のしぐさを見て読もう（はじめての 3 回と 👓 メガネのあいだは、カードにも出る）',
      '🎯 降りる人の前で 1.5 秒以上待ってから座れたら「読み的中」でスコア +30（続けて当てるほど +60・+90…）。座れただけでも +15。ドアが閉まると「答え合わせ」が出る',
      '🔰 1〜2 駅目は慣らし（立っていても体力があまり減らない）',
      '😵 体力か精神が 0 で終わり。後半ほど混んでくる',
      '🙏 席を譲る・落とし物を届ける・悪者をこらしめると徳とスコア。徳はスキルに使える（座る・読み的中はスコアだけで、徳は増えない）',
      '⚠ 関係ない人を殴るとカルマがたまる。いっぱいになると連行',
      '🏢 ボス駅では「困った人たち」が乗ってくる。次の駅までに片付けるとボーナス',
      '🏆 ランキング：今日・今週・歴代（上位 10 人はリプレイが見られる）',
    ]],
  };
  let ruleMode = '';
  function ruleShow(k) { const R = RULES[k]; if (!R) return; ruleMode = k; $('ruleGo2').classList.add('hidden'); $('ruleGo3').classList.add('hidden'); $('ruleGo4').classList.add('hidden'); $('ruleGo5').classList.add('hidden'); $('ruleGo').textContent = k === 'loop' && loopLeft() > 0 ? '🚃 先にたちっぱ線で練習' : '出発する'; if (k === 'loop' && loopLeft() > 0) ruleMode = 'normal'; $('ruleT').textContent = R[0]; $('ruleL').innerHTML = R[1].map((t) => '<li>' + esc(t) + '</li>').join(''); $('ruleBox').classList.remove('hidden'); track('ルールを見た：' + k); }
  document.querySelectorAll('#startBox .rq').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); ruleShow(b.dataset.rule); }));
  $('ruleBox').addEventListener('click', (e) => { if (e.target === $('ruleBox') || e.target.closest('.rbx')) $('ruleBox').classList.add('hidden'); });
  $('ruleGo').addEventListener('click', () => { $('ruleBox').classList.add('hidden'); if (ruleMode === 'vs4') { vsGo(4); return; } if (ruleMode === 'loop') { track('ルールから環状線'); vsPick(); return; } else startGame('normal'); });
  // ---- チュートリアル
  const I = SW._internal;
  const TUT_STEPS = [
    { t: '① 歩いて、見回してみよう', d: () => isTouch ? '左下のスティックで歩く。画面の右側をなぞると見回せる' : 'W A S D で歩く。マウスで見回す（画面をクリックするとマウスで操作）',
      start(g) { TUT.x0 = g.player.x; TUT.z0 = g.player.z; }, done(g) { return Math.hypot(g.player.x - TUT.x0, g.player.z - TUT.z0) > 1.2; } },
    { t: '② 座っている人の「様子」を見よう', d: () => '座っている人に照準（＋）を合わせると、様子のメモが出る。<b>掲示板をチラ見・時計を見る・荷物をまとめる</b>人は、もうすぐ降りる',
      start() { TUT.aimT = 0; }, done(g, dt) { const p = g.aim >= 0 ? SW.person(g, g.aim) : null; if (p && p.state === 'seated') TUT.aimT += dt; return TUT.aimT > 1.2; } },
    { t: '③ 空いた席に座ろう', d: () => '目の前の席が空いた！ 光っている席の前で「' + (isTouch ? '✋ アクション' : 'E') + '」で座る。座ると体力が回復する',
      start(g) {
        const pl = g.player; let best = null, bd = 1e9;
        for (const s of g.seats) { const q = s.occ > 0 ? SW.person(g, s.occ) : null; if (!q || q.role) continue; const d = Math.hypot(s.x - pl.x, s.fz - pl.z); if (d < bd) { bd = d; best = s; } }
        if (!best) return;
        const q = SW.person(g, best.occ); I.freeSeat(g, best, q.id); q.seat = -1; q.state = 'stand'; q.z = best.fz; q.wantSeat = false; q.dest = 99; q.bubble = 'あ、どうぞ'; q.bubbleT = 2; I.placeStanding(g, q, false);
        TUT.seat = best.id;
      }, done(g) { return g.player.seat >= 0; },
      retry(g) { if (g.player.seat >= 0) I.playerStand(g); this.start(g); } },
    { t: '④ 席を譲ろう', d: () => 'お年寄りが前に来た。「' + (isTouch ? '✋ アクション' : 'E') + '」で席を譲ると<b>徳</b>（スコア）がもらえる。無視するとカルマがたまる',
      start(g) {
        const pl = g.player; if (pl.seat < 0) return;
        const s = g.seats[pl.seat], p = I.spawn(g, 'elderly', g.station, g.station + 6);
        p.x = s.x + 0.25; p.z = s.fz; p.state = 'stand'; p.targetPlayer = true; p.targetSeat = s.id; p.wantSeat = false; g.people.push(p); TUT.eld = p.id; TUT.spawned.push(p.id);
      }, done(g) { return g.stats.gives > 0; },
      retry(g) { if (g.player.seat < 0) { TUT.i -= 2; tutNext(g); return; } this.start(g); },
      tick(g) { if (g.player.seat < 0 && !g.stats.gives) { const e = SW.person(g, TUT.eld); if (e) { g.people = g.people.filter((p) => p !== e); } addToast('もう一回座ってから、席を譲ろう', 'warn'); TUT.i -= 2; tutNext(g); } } },
    { t: '⑤ 揺れに踏ん張ろう', d: () => '立っていると電車が揺れる。「⚠ 揺れるぞ！」が出たら' + (isTouch ? '「🛡 踏ん張る」' : '<b>Space</b>') + 'で踏ん張る',
      start() { TUT.lurch = null; TUT.failed = false; }, done(g) { return g.stats.braces > 0; },
      tick(g) {
        if (g.player.seat >= 0 || TUT.failed) return; // 失敗したら「↺ やり直す」を押すまで待つ（揺れはくり返さない）
        const L = TUT.lurch;
        if (L && L.done) { if (!g.stats.braces) tutFail(isTouch ? '「⚠ 揺れるぞ！」が出たら、右下の 🛡 を押そう' : '「⚠ 揺れるぞ！」が出たら Space を押そう'); return; }
        if (g.phase !== 'travel' || g.phaseT > 19) return;
        if (L) { if (!g.lurchPlan.includes(L)) g.lurchPlan = [L]; return; }
        TUT.lurch = { t: g.phaseT + 2.5, done: false, warned: false }; g.lurchPlan = [TUT.lurch];
      } },
    { t: '⑥ スリをつかまえよう', d: () => 'スリが乗客のポケットに手を入れる瞬間を見て、<b>抜いたあとに' + (isTouch ? '「👊 パンチ」' : 'F（パンチ）') + '</b>。抜く前に殴ると冤罪でカルマ！',
      start(g) {
        const pl = g.player; const dx = pl.x < 5 ? 1 : -1;
        const v = I.spawn(g, 'ol', g.station, 99); [v.x, v.z] = I.aisleClamp(pl.x + dx * 1.3, 0); v.state = 'stand'; v.wantSeat = false; g.people.push(v);
        const su = I.spawnVillain(g, 'suri', ...I.aisleClamp(pl.x + dx * 2.6, 0)); su.suri.ph = 'approach'; su.suri.target = { kind: 'npc', id: v.id }; su.suri.t = 20; su.dest = 99;
        TUT.suri = su.id; TUT.vic = v.id; TUT.spawned.push(su.id, v.id);
      }, done(g) { return g.stats.suriKO > 0; },
      tick(g) {
        const su = SW.person(g, TUT.suri), v = SW.person(g, TUT.vic);
        if (v && v.state === 'stand') v.wantSeat = false;
        if (TUT.failed) return;
        if (!su || su.state === 'gone' || su.state === 'exit' || su.state === 'ko' && !g.stats.suriKO) { tutFail('スリに逃げられた…'); return; }
        if (su.suri && su.suri.ph === 'roam' && !su.loot && v) { su.suri.ph = 'approach'; su.suri.target = { kind: 'npc', id: v.id }; su.suri.t = 20; }
        if (su.loot && g.phase === 'stop' && g.phaseT > 0.7) g.phaseT = 0.7; // 練習なので、逃げる前に追いつけるよう少し待つ
      } },
  ];
  function tutBegin(after) {
    startGame('tutorial');
    TUT = { i: -1, after: after || 'title', spawned: [] };
    $('tut').classList.remove('hidden'); $('tutBtns').classList.add('hidden'); $('tutSkip').classList.remove('hidden');
    track('チュートリアルを始めた');
    tutNext(G);
  }
  function tutNext(g) {
    TUT.i++; TUT.failed = false;
    if (TUT.i >= TUT_STEPS.length) {
      $('tutT').textContent = '🎉 チュートリアル完了！'; $('tutD').innerHTML = 'あとは降りる人を見極めて、終点まで座って帰ろう。悪者はほかにもいるよ';
      $('tutBtns').classList.remove('hidden'); $('tutSkip').classList.add('hidden');
      profile.tutDone = true; saveProfile(); track('チュートリアルを完了した'); sfx('clear');
      tutLayout(); return;
    }
    const S = TUT_STEPS[TUT.i];
    $('tutT').textContent = S.t; $('tutD').innerHTML = S.d();
    if (S.start) S.start(g);
    if (TUT.i > 0) sfx('coin');
    tutLayout();
  }
  // 失敗：「ブー」を 1 回だけ鳴らして、3 秒後に自動でもう一回
  function tutFail(msg) {
    if (!TUT || TUT.failed) return;
    TUT.failed = true; TUT.failAt = G ? G.t + 3 : 0; sfx('buzzer');
    $('tutD').innerHTML = '❌ 失敗… ' + msg + '<br><b>3 秒後にもう一回</b>';
    tutLayout();
  }
  // いまのステップをやり直す（出した人を消して、最初から）
  function tutRetry(g) {
    TUT && (TUT.failed = false);
    if (!TUT || TUT.i >= TUT_STEPS.length || !g) return;
    g.people = g.people.filter((p) => { if (TUT.spawned.includes(p.id)) { I.releaseSlot(g, p); return false; } return true; });
    TUT.spawned = []; g.player.carrying = null; g.player.mode = null;
    const S = TUT_STEPS[TUT.i];
    if (S.retry) S.retry(g); else if (S.start) S.start(g);
    if (TUT.i < TUT_STEPS.length && TUT_STEPS[TUT.i] === S) { $('tutT').textContent = S.t; $('tutD').innerHTML = S.d(); }
    tutLayout();
  }
  function tutLayout() { $('toasts').style.marginTop = TUT ? ($('tut').offsetHeight + 6) + 'px' : ''; }
  function tutTick(g, dt) {
    if (!TUT || TUT.i >= TUT_STEPS.length) return;
    if (TUT.failed && g.t > TUT.failAt) tutRetry(g);
    const S = TUT_STEPS[TUT.i];
    if (S.tick) S.tick(g, dt);
    if (TUT.i < TUT_STEPS.length && TUT_STEPS[TUT.i] === S && S.done(g, dt)) tutNext(g);
  }
  function tutClose() { TUT = null; $('tut').classList.add('hidden'); tutLayout(); }
  $('tutSkip').addEventListener('click', () => { profile.tutDone = true; saveProfile(); track('チュートリアルをスキップした（' + (TUT ? TUT.i + 1 : 0) + '）'); const after = TUT && TUT.after; tutClose(); if (after === 'normal') startGame('normal'); else { state = 'title'; titleScreen(); } });
  $('tutGo').addEventListener('click', () => { tutClose(); startGame('normal'); });
  $('tutEnd').addEventListener('click', () => { tutClose(); state = 'title'; titleScreen(); });
  $('tutYes').addEventListener('click', () => tutBegin('normal'));
  $('tutNo').addEventListener('click', () => { profile.tutDone = true; saveProfile(); track('チュートリアルをスキップした（最初）'); startGame('normal'); });
  $('bTut').addEventListener('click', () => tutBegin('title'));
  // 動画で見る（1 分版・3 分版）。URL は YouTube に上げたら入れる
  const VIDEO_1MIN = 'https://youtu.be/ErsstCp5flw', VIDEO_3MIN = 'https://youtu.be/OGOFh99BOPc';
  // 開発者のプレイ動画（実況）。YouTube に上げたら URL を入れる（空のあいだはボタンを出さない）
  const VIDEO_PLAY = 'https://youtu.be/HlIpZ3c2qOo'; // 2026-11-12 公開：【開発2日目】の版を作った本人が遊んだ動画
  // 結果画面のシェアの横：作者の実況動画（前は「🔔 フォロー」だった。フォローはタイトル・遊び方・オンラインの結果に残す）
  if (VIDEO_PLAY) { $('bPlayVid').href = VIDEO_PLAY; $('bPlayVid').addEventListener('click', () => track('開発者のプレイ動画を見た（結果）')); } else $('bPlayVid').classList.add('hidden');
  document.querySelectorAll('.vidP').forEach((a) => { if (VIDEO_PLAY) { a.href = VIDEO_PLAY; a.addEventListener('click', () => track('開発者のプレイ動画を見た')); } else a.classList.add('hidden'); });
  // URL がまだないものは「準備中」と出して押せないようにする
  $('bVideo').classList.remove('hidden');
  for (const [cls, url, nm] of [['.vid1', VIDEO_1MIN, '1分'], ['.vid3', VIDEO_3MIN, '3分']]) {
    document.querySelectorAll(cls).forEach((a) => {
      if (url) { a.href = url; a.addEventListener('click', () => track('動画を見た（' + nm + '）')); }
      else { a.removeAttribute('href'); a.classList.add('soon'); a.textContent += '　準備中'; }
    });
  }
  // ---- 📰 お知らせ：アップデートを日付ごとにまとめて出す（新しいものが上）。まだ読んでいない日があればボタンに赤い点
  // 小さな直し（ボタンの位置など）は書かない。遊ぶ人が「やってみよう」と思えることだけ。1 日 1 つにまとめる
  const NEWS = [
    { d: '2026-12-20', t: '🚓 新しいボス駅「刑務所前」「商店街前」と 🦾 マジックハンド', items: [
      '🚓 刑務所前：脱獄犯が 2 人、乗客にまぎれた！ キョロキョロしている人を 📋 手配書と見くらべて取り押さえろ（かならず立ち向かってくる）',
      '🥕 商店街前：おばちゃんの袋がやぶれて、野菜 8 個が車内を転がる。次の駅までに全部拾え',
      '🦾 新しいスキル「マジックハンド」：照準を合わせると、6m 先の落とし物をつかめる（Lv の画面の「🎒 スキルのセット」で入れてね）',
      '🎆 花火大会前・女性専用車両の乗換駅はお休みにしました（アンケートの声から）',
    ] },
    { d: '2026-12-15', t: '🚉 アンケートで名前ガチャチケット 10 枚！', items: [
      '🚉 楽しい・微妙なボス駅、スキル、モードと、追加してほしいボス駅・スキル・スキンを教えてください（5 回以上遊んだ人の結果の画面に出ます）',
      '🎫 答えると、名前ガチャチケットを 10 枚プレゼント',
    ] },
    { d: '2026-12-12', t: '🃏 作者の新作「メクリタイ！」', items: [
      '🃏 天使か死神か。カードをじわじわめくるだけの運ゲー「メクリタイ！」を出しました。遊び方の下・別のゲーム・結果の画面から遊べます',
    ] },
    { d: '2026-12-11', t: '📖 ストーリーにお話とエンディング！', items: [
      '📖 ストーリーがお話になった。毎朝座れない会社員が、いつのまにか「あの車両のヒーロー」に…？ ☆の数でクリア後のお話が変わる',
      '👑 最終ステージ「魔王城前」で魔王を倒すと、エンディングと称号「車両の英雄」',
      '🪟 窓の外の景色は、そちらを向いてしばらく見ると「見た」に（眺めるボタンはなくなった）',
    ] },
    { d: '2026-12-09', t: '📖 ストーリーが 10 ステージに！', items: [
      '📖 ストーリーに 7 ステージ追加：落とし物の多い路線・にらみの車両・絡み屋の路線・お年寄りの多い路線・海ぞいの各駅停車・不良高校前・最終ステージ「魔王城前」',
      '☆3 をそろえて、魔王城前までたどり着こう',
    ] },
    { d: '2026-12-08', t: '💬 乗客がよくしゃべるように・🙇 席を譲ってもらえることも', items: [
      '💬 乗客のセリフが増えた。近くの人がときどきひとりごと（「今日も残業か…」「ガチャ爆死…」）',
      '🙇 体力が少ないとき、優しそうな人の前に立っていると「顔色悪いですよ、どうぞ」と席を譲ってもらえることも（いい人ほど譲ってもらいやすい）',
    ] },
    { d: '2026-12-03', t: '🪟 景色は「眺める」でじっくり・🦵 足かけしやすく', items: [
      '🪟 窓の外に景色が出ると「眺める」ボタン。押すと UFO・ロケット・富士山などに寄って、5 秒じっくり見られる（PC は G キー）',
      '🦵 盗んだ泥棒・スリが走って逃げるように。座っていても、前を通ったら足をかけて倒せる（届く範囲も広くなった）',
    ] },
    { d: '2026-12-02', t: '🪟 窓の外の景色が本物に！ レアな景色も', items: [
      '🌊 海・🗻 富士山・🌸 桜並木などが、窓の外にほんとうに流れてくる。景色の出ている窓のほうを見るだけで心が回復（立っていても OK）',
      '✨ めったに見られないレアな景色が 6 つ（🚀 ロケット・🐋 クジラ・🚄 新幹線・🏯 お城・🌕 満月・🛸 UFO）',
      '📷 🎖 実績の画面に「🪟 景色図鑑」。全部そろえると実績「車窓マスター」',
      '💡 画面がきれいに：天井の明かりや夜の街の窓あかりがふわっと光る。夕方は車内もオレンジ色に',
    ] },
    { d: '2026-12-01', t: '❄ 冬のアップデート：ストーリー・年末イベント・座ってできること', items: [
      '🍻 年末イベント「忘年会の終電」（12/31 まで）。ホームの「📖 ストーリー」から',
      '📖 ストーリーモード：短いステージで ☆3 をめざす。☆1 でも次へ進める',
      '🪑 座っているあいだに：🦵 走って逃げる泥棒に足をかける・🎒 荷物を持ってあげる・😪 もたれかかる隣の人・💬 話しかけてくる人・🪟 窓の外の景色',
      '👴 変装すると、本当にお年寄りの姿に（杖つき）。🎥 右上のボタンで 3人称にも',
      '👀 じっと見てくる人・😤 イライラの人・🗣 愚痴る 2 人組が乗ってくるように',
      '🎯 落とし物を悪者に投げると一撃（落とし物はこわれる）。🥤 エナドリは飲むたびに値段が倍・30 秒休み',
      '🫸 人を押しのけても精神が減らなくなった。窓の外は遊ぶ時刻で朝・昼・夕方・夜に',
      '💪 能力値は全部 10（合計 60）まで。たちっぱ線・ストーリー・イベントでは全部効く（今日のダイヤ・見極め線・オンラインは 20 まで）',
      '🔰 遊びはじめ（10 回目まで）は体力が減りにくい・🐒 サルにも照準が合う・🚶 立っている人にぶつかりにくく',
    ] },
    { d: '2026-11-24', t: '作者の新作「オイコシタイ！」も遊べます', items: [
      '🌙 夜道で前を歩く人を、怖がらせずに追いこすバカゲー。結果画面の下と遊び方の「作者の別ゲーム」から遊びに行けます',
    ] },
    { d: '2026-11-21', t: '観察力を上げると、カードに降りる合図が出る！', items: [
      '👀 観察力 2 で「🎒 荷物をまとめている」、4 で「🪧 掲示板をチラ見」、6 で「⌚ 時計を見た」が乗客のカードに出るように。しぐさを読むのが苦手な人は、観察力に振ってみよう',
      '🙈 環状線と旧ダイヤは、しばらくお休みします（ホームから外しました）',
    ] },
    { d: '2026-11-20', t: 'アンケートの声から：パンチが当たりやすく・音が消えるのを直した', items: [
      '👊 パンチが当たりやすく。ケンカ中の悪者には、照準が少しずれていても当たる（関係ない人には当たらない）',
      '🔇 iPhone で通知やアプリの切りかえのあと、音が出なくなることがあったのを直した',
      '🙏 アンケートに答えてくれた人、ありがとう！ これからも少しずつ直していきます',
    ] },
    { d: '2026-11-18', t: '環状線 β：乱入しやすく', items: [
      '⏳ 乗っている人の電車が少し遠くても（次がボス駅など）、ホームで待って乱入できるように。「🚃 待たずに出発」もできる',
      '🔁 乗せてくれた人が降りても、次の駅で自分の電車に乗りかえて続けられるように（点数・体力はそのまま）',
      '🚉 ホームで待っていると、乗りこむ電車がちゃんと走ってきて止まるように',
      '👥 乗りこんだ人が何人いても、乗りかえるときは同じ電車にまとまる',
      '🔄 振り向くボタンは、はじめは片手モードのときだけ。「🎛 感度・ボタン調整」で出せる',
      '📝 10 回以上遊んだ人は、結果の画面のアンケートに答えると 🎫 名前ガチャチケット 3 枚（いいところ・いやなところ・こうなったらいいなを教えてね）',
    ] },
    { d: '2026-11-17', t: 'パリィと一撃！ 悪者を倒すのが気持ちよく', items: [
      '🛡 絡み屋や帝王の一味のパンチが当たる直前にガードすると「パリィ」！ ダメージなしで、相手がよろめく',
      '💥 パリィのあとのパンチは、下から突き上げる「一撃」。どんな相手も一撃で倒せる',
      '✨ 悪者を倒した瞬間に、ヒットストップ・火花・「K.O.!」が出るように。オンラインのライバルどうしでもパリィできる',
      '🟢 ホームの環状線のボタンに「いま N 人が乗っています」。だれかが乗っていたら、乱入しに行こう',
      '📱 X などのアプリの中で開いても、上の帯の「📱 横画面」から横向きで遊べるように',
    ] },
    { d: '2026-11-16', t: '大型アップデート：降りる人を見極めて座るゲームに！', items: [
      '🎯 「降りる人を見極めて座る」が、いちばんスコアになるように！ 降りそうな人の前で待ってから座れたら「読み的中」。続けて当てるほど +30 → +60 → +90…と大きくなる（たちっぱ線・今日のダイヤ・環状線）',
      '👀 降りる合図（荷物をまとめる・掲示板をチラ見・時計）は、乗客のカードに出なくなりました。しぐさを見て読もう（👓 メガネのあいだと、はじめての 3 回は見える）',
      '📝 ドアが閉まると「答え合わせ」。だれが、どんな合図で降りたかが分かる',
      '🚃 新ダイヤは後半ほど混んで、席の取り合いがきつく。たまった徳で 👓 メガネや 🌀 洗脳ビームを使いどき',
      '🐛 立って座ってをくり返すと点が増える不具合を直しました（その点で載った記録はランキングから消しました）',
      '🚉 環状線の乱入は、駅のホームで電車を待って、ドアが開いたらホームから乗りこむように。PC で環状線のときマウスで見回せなかったのも直しました',
      '👫 フレンド戦は、部屋をつくる前にルール（⚔ 対戦／🤝 共闘・🔒 友だちだけ／🌐 だれでも）を決めるように。友だちだけの部屋には知らない人が入ってきません',
      '👜 落とし物は減らして脇役に（落とし物拾いのゲームにならないように）。座る・読み的中で増えるのはスコアだけ（徳は良いことをしたときだけ）',
      '🔰 1〜2 駅目は慣らし。立っていても体力があまり減らない。座ったときの回復も大きく',
      '🚉 環状線に、ほかのプレイヤーが乱入できるように！ 走っているだれかの電車に、次の駅から乗りこむ（なければ自分の電車で乱入を待つ）',
      '🕰 前の遊び方（落とし物いっぱい・合図がカードに出る）も「🕰 旧ダイヤ（前の遊び方）」としてホームから遊べます。新ダイヤと旧ダイヤ、両方遊んだら結果画面のアンケートで教えてね',
      '🏆 ランキングは今日から新しい版（緑の「新」がつく記録）。📣 結果画面の「ツッコミの一言」と「𝕏 でシェア」ワンタップも',
    ] },
    { d: '2026-11-15', t: '大型アップデート：環状線・だれがライバルか分からない席取りバトル', items: [
      '🏆 環状線のランキング（今日・歴代）！ 上位 10 人はリプレイも。ランキングの画面も見やすくしました（上で種類を選ぶ）',
      '🔄 ホームのいちばん上が「環状線 β」に（テスト中）！ ホームから来た電車に乗りこんで、ドアが開いた瞬間から席の取り合い。本物のプレイヤーの遊び方をまねた CPU が駅ごとに乗ってくる（たちっぱ線は「一人モード」でそのまま遊べます）',
      '🕵 対戦では、だれがライバルか分からない！ プレイヤーも CPU も、ふつうの乗客と同じ見た目。動きで見極めよう（人狼みたいに）',
      '🎭 しぐさ：掲示板チラ見・時計・荷物をまとめる「ふり」。座って降りるふりをすると、ライバルが前で待ちぼうけ',
      '👊 ライバルを倒すとスコア +150。🚨 殴られたら 20 秒以内にドア横の非常通報ボタンで、殴った人を連行！ 🎥 倒されたらキルカメラ・倒した相手の視点で見続けられる',
      '👶 12 駅に 1 回、ベビーカーが乗ってくる。赤ちゃんをいちばん先に笑わせた人はカルマ全回復',
      '😇 良い人度：善行を積むほど、お年寄りが寄ってくる（譲れば徳）。🫸 立っている人は押しのけて進める',
      '🎬 フレンド戦・共闘・レート戦の試合は、ランキングの「🎬 みんなの試合」でリプレイが見られる。フレンド戦は倒れてもスコア半分からやり直し',
      '🕵 変装した駅員に強制どかしを見られたら、その場で連行（メガネで見破れる）。まわりの人数でカルマが増えるのはやめました',
      '🐧 動物園前のペンギンが子連れに！ 人の足が生えていたのを直しました（座ると赤ちゃんはお母さんの膝の上）',
      '🐘 子ゾウも 4 本足に！ 大きな耳と、くるんと曲がる鼻',
      '🏅 レート戦で上位 10 人に入ると、その試合のリプレイがランキングの ▶ で見られる',
    ] },
    { d: '2026-11-14', t: '隠しモードのランキング ほか', items: [
      '🔥 隠しモード（満員地獄・敬老の日）にもランキングとリプレイ。開けた人だけに見える秘密のランキング。開け方は…今週のランキングで上位 30 位に入ると、こっそり教えてもらえるかも？',
      '🎛 「感度・ボタン調整」が横向きでも使いやすく（パネルが小さくなって、「▾ 小さく」でたためる）',
    ] },
    { d: '2026-11-13', t: 'CPU 戦・タップで移動・落とし物を投げる ほか', items: [
      '🏆 1 回目からランキングに載るように（見習い乗車は「路線・練習」からいつでも遊べる）',
      '🤖 CPU 戦（生き残り）！ 初級・中級・上級の CPU 3 人と勝負。倒れたら即脱落（「路線・練習・感度調整」から）',
      '🏅 レート戦は生き残りに。倒れたら脱落・脱落した順で順位が決まる（途中で抜けたら負け）',
      '🎯 落とし物を頭に当てるとヘッドショット（1.5 倍）',
      '👆 床をタップすると、黄色い輪のところまで自動で歩く。人をタップするとその人の正面まで（スマホ）',
      '🎛 「感度・ボタン調整」：ボタンの位置・大きさを自分で決められる。感度は 5 倍まで（一時停止・「路線・練習・感度調整」から）',
      '🔄 振り向くボタン：押すと車両の反対の端をまっすぐ向く（PC は R キー）。はじめは片手モードのときだけ出る。「🎛 感度・ボタン調整」の「👀 感度・操作」で出す・出さないを変えられる',
      '🚀 速くなぞるほど大きく回る「視点の加速」・画面のどこでも 2 回タップでアクション（どちらも選べる）',
      '🚃 練習乗車は体力・精神が減らない。ボタンの設定を試すのにどうぞ',
      '🎯 落とし物を投げつけられる！ パンチ長押しでためるほど遠くへ。悪者にはパンチ 1 発分・入れ歯は 3 発分・謎の巻物は 5 発分',
      '🪑 オンライン：座っている人には、パンチも投げた物も効かない',
      '🫳 オンライン（対戦）：落とし物を持っているプレイヤーからスれる。だれかが拾うとみんなに知らされる',
      '🎒 スキルの並び順を入れかえられる（「Lv」→「スキルのセット」）',
    ] },
    { d: '2026-11-12', t: '新スキル 3 つ・見習い乗車 3 回 ほか', items: [
      '🆕 新スキル「👴 変装」「🗣 ひとこと注意」「📱 乗換案内」',
      '🎒 スキルは 7 つまで選んで付けかえ（「Lv」→「スキルのセット」）',
      '🔰 見習い乗車がはじめの 3 回に。「路線・練習」からいつでも遊べる',
      '🕹 移動スティックを左下・右下に固定できる（一時停止の画面）',
      '🎬 作者の実況プレイ動画を公開（結果画面の「作者の実況」・ホームの「動画で見る」）',
      '🎬 リプレイ：バーで好きな場面へ・動画にする範囲を [ ] で選べる',
      '🤝 オンラインの試合もリプレイで見られる',
      '⚠ ボス駅の難しさをそろえた（あと何人か出る・1 人までなら残してもクリア）',
      '📅 今日のダイヤに、毎日ちがう特別ルール',
      '#ABCD 名前の横にプレイヤー ID（名前を変えても同じ人だと分かる）',
      '🐛 スマホでスキルのボタンが押せなかったのを直しました',
    ] },
    { d: '2026-11-11', t: '大型アップデート', items: [
      '👀 見極め線（しぐさだけで降りる人を読む）',
      '⚠ ボス駅と、ボス駅ラッシュ・🔰 練習乗車',
      '🤝 フレンドと共闘・⚔ 対戦・ランダムマッチ・レート戦',
      '🎬 自分のリプレイを動画にしてシェア',
      '🎟 シェアから友だちが遊ぶと、2 人とも名前ガチャのチケット',
      '🏆 今週のランキング上位に、毎週ごほうび',
    ] },
    { d: '2026-11-08', t: 'スワリタイ！公開', items: ['🚃 公開しました！ その後、ランキング・名前ガチャ・横向きにも対応'] },
  ];
  // 片手のお知らせのカード：2026-11-13 に一旦やめた（本人）。また出すときは true に
  var OH_ON = false;
  // 🗳 新ダイヤ・旧ダイヤのアンケート（2026-11-16・本人：どっちがいいか聞く）：両方を 1 回以上遊んだ人に、結果画面で 1 回だけ。答えは GoatCounter
  document.querySelectorAll('#ePoll [data-ep]').forEach((b) => b.addEventListener('click', () => {
    profile.ePoll = b.dataset.ep; saveProfile(); track('アンケート：観察力のカード：' + b.textContent.trim() + '（観察力 ' + ((profile.st || {}).eye || 0) + '）');
    $('ePoll').innerHTML = '<b>🙏 ありがとう！ 参考にします</b>';
  }));
  document.querySelectorAll('#qPoll [data-qp]').forEach((b) => b.addEventListener('click', () => {
    profile.qPoll = b.dataset.qp; saveProfile(); track('アンケート：どうだった：' + b.textContent.trim() + '（' + (profile.plays || 0) + '回目）');
    $('qPoll').innerHTML = '<b>🙏 ありがとう！ 参考にします</b>';
  }));
  document.querySelectorAll('#dPoll [data-dp]').forEach((b) => b.addEventListener('click', () => {
    profile.dPoll = b.dataset.dp; saveProfile(); track('アンケート：ダイヤ：' + b.textContent.trim());
    $('dPoll').innerHTML = '<b>🙏 ありがとう！ 参考にします</b>';
  }));
  const updClose = (go) => { profile.upd1116 = 1; saveProfile(); $('updCard').classList.add('hidden'); if (go) { track('大型アップデートのお知らせからたちっぱ線へ'); startGame('normal'); } };
  $('updGo').addEventListener('click', () => updClose(true)); $('updNo').addEventListener('click', () => updClose(false));
  const ohPick = (v) => { profile.joyFix = v; saveProfile(); applyJoy(); $('oneHand').classList.add('hidden'); if (v) titleToast(v === 'r' ? '✋ 右手で遊ぶ設定にしました' : '🤚 左手で遊ぶ設定にしました'); track('片手のお知らせ：' + (v === 'r' ? '右手' : v === 'L' ? '左手' : 'あとで')); };
  $('ohR').addEventListener('click', () => ohPick('r')); $('ohL').addEventListener('click', () => ohPick('L')); $('ohNo').addEventListener('click', () => ohPick(profile.joyFix || null));
  function newsDot() { $('newsDot').classList.toggle('hidden', !NEWS.length || (profile.newsSeen || '') >= NEWS[0].d); }
  function renderNews() {
    const seen = profile.newsSeen || '';
    $('newsList').innerHTML = NEWS.map((n) => `<div class="nw ${n.d > seen ? 'new' : ''}"><h4>${n.d.slice(5).replace('-', '/')}　${esc(n.t)}${n.d > seen ? '<span class="pill">NEW</span>' : ''}</h4><ul>${n.items.map((x) => '<li>' + esc(x) + '</li>').join('')}</ul></div>`).join('');
  }
  newsDot();
  $('bNews').addEventListener('click', () => { renderNews(); profile.newsSeen = NEWS[0].d; saveProfile(); newsDot(); backTo = 'title'; show('news'); track('お知らせを開いた'); });
  $('bVideo').addEventListener('click', () => { backTo = 'title'; show('videos'); track('動画で見るを開いた'); });
  $('bOthers').addEventListener('click', () => { backTo = 'title'; show('others'); track('作者の別のゲームを開いた'); }); // 2026-11-24・本人
  $('bDaily').addEventListener('click', () => startGame('daily'));
  $('bMiki').addEventListener('click', () => startGame('mikiwame'));
  // 📖 ストーリー（2026-12-01・本人）：ステージを選ぶ画面。前のステージを ☆1 以上でクリアすると次が開く
  function storyStarsTxt(n) { return '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i>'; }
  function storyTotal() { const P = profile.story || {}; return SW.STORY.reduce((a, S) => a + (P[S.id] || 0), 0); }
  // 🎉 期間限定のイベントステージ：期間中だけ出す（claude.ai のお試し版と ?event=all は全部）
  function evOpen(S, d) { const md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return S.from <= S.to ? md >= S.from && md <= S.to : md >= S.from || md <= S.to; }
  function evOpenList() { const all = BETA || /[?&]event=all\b/.test(location.search) || (window.claude && window.claude.use); return SW.STORY_EV.filter((S) => all || evOpen(S, new Date())); }
  // 🎬 ストーリーのエンディング（2026-12-11・本人：案 2）。ステージ 10 をはじめてクリアしたら自動で、そのあとは結果の画面のボタンから
  function storyEnding(first, best) { // best：☆3 でクリアしたら 1 行ふえる
    const L = SW.STORY_END.slice(); if (best) L.splice(L.length - 1, 0, SW.STORY_END_BEST);
    let el = $('storyEnd'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'storyEnd';
    el.innerHTML = '<div class="seBox">' + L.map((t, i) => `<p style="animation-delay:${0.4 + i * 1.6}s">${esc(t)}</p>`).join('')
      + `<div class="seRoll" style="animation-delay:${0.6 + L.length * 1.6}s"><h2>スワリタイ！</h2><b>🏅 称号「車両の英雄」</b><span>つくった人　ROBIT</span><span>あそんでくれて ありがとう</span><button class="btn main" id="seClose">とじる</button></div></div>`;
    document.body.appendChild(el);
    const close = () => el.remove();
    $('seClose').onclick = close;
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.seBox') && !e.target.closest('button')) el.classList.add('fast'); });
    if (first) sfx('clear');
    track(first ? 'ストーリー：エンディング' : 'ストーリー：エンディングをもう一度');
  }
  function storyScreen() {
    const P = profile.story || {}, evs = evOpenList();
    const evHtml = evs.length ? '<h3 style="margin:4px 0 6px;color:#ffd447">🎉 期間限定イベント</h3>' + evs.map((S) => { const n = P[S.id] || 0; return `<button class="btn sub2 stg ev" data-st="${S.id}"><b>${S.icon} ${S.name}</b><span class="sts">${n ? storyStarsTxt(n) : 'NEW'}</span><small>${S.intro}</small><small>🎯 お題：${S.odai.label}　🏁 目標 ${S.score} 点　📅 ${+S.to.slice(0, 2)}/${+S.to.slice(3)} まで</small></button>`; }).join('') + '<h3 style="margin:10px 0 6px">📖 ストーリー</h3>' : '';
    $('storyList').innerHTML = evHtml + SW.STORY.map((S, i) => {
      const open = i === 0 || BETA || (P[SW.STORY[i - 1].id] || 0) >= 1, n = P[S.id] || 0; // テスト版は全部選べる
      return open ? `<button class="btn sub2 stg" data-st="${S.id}"><b>${S.icon} ステージ${S.id}「${S.name}」</b><span class="sts">${n ? storyStarsTxt(n) : 'NEW'}</span><small>${S.intro}</small><small>🎯 お題：${S.odai.label}　🏁 目標 ${S.score} 点</small></button>`
        : `<button class="btn sub2 stg lock" disabled><b>🔒 ステージ${S.id}</b><small>前のステージをクリアすると開く</small></button>`;
    }).join('') + (SW.STORY.length < 10 ? '<p class="small" style="color:var(--sub)">🚧 続きのステージは準備中</p>' : '');
    $('storyList').querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => startGame('story:' + b.dataset.st)));
    backTo = 'title'; show('story'); track('ストーリー：ステージを選ぶ画面');
  }
  $('bStory').addEventListener('click', storyScreen);
  if (BETA) { const t = document.createElement('div'); t.textContent = '🧪 テスト版（ランキング・オンラインなし／記録は本番と別）'; t.style.cssText = 'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:60;font-size:11px;font-weight:800;color:#3a2600;background:#ffd447;border-radius:8px;padding:2px 8px;pointer-events:none;white-space:nowrap'; document.body.appendChild(t); }
  // ひとりのレート戦（ランク線）は 2026-11-11 にホームから外した（startRanked などのしくみは残してある）
  $('bModes').addEventListener('click', () => { backTo = 'title'; renderModes(); show('modes'); });
  $('bHow').addEventListener('click', () => { backTo = 'title'; show('howto'); track('遊び方を開いた'); });
  $('bHow2').addEventListener('click', () => { backTo = 'pause'; show('howto'); });
  $('bAch').addEventListener('click', () => { backTo = 'title'; renderAch(); show('ach'); });
  // ---- レベルとステータス
  function myLevel() { return SW.levelOf(profile.xp || 0); }
  let statSel = 'hp';
  function myStats() { return SW.capStats(profile.st, SW.statPoints(myLevel().lv)); }
  function freePoints() { return SW.statPoints(myLevel().lv) - SW.statSum(myStats()); }
  function updateLvBadge() { $('lvTxt').textContent = myLevel().lv; $('lvDot').classList.toggle('hidden', freePoints() <= 0); }
  function drawHex() {
    const c = $('stHex'), x = c.getContext('2d'), W = c.width, H = c.height, cx = W / 2, cy = H / 2 + 6, R = 130;
    x.clearRect(0, 0, W, H);
    const st = myStats(), fair = SW.capStats(st, SW.STAT_CAP_FAIR), n = SW.STATS.length;
    const pt = (i, r) => [cx + Math.sin(i / n * Math.PI * 2) * r, cy - Math.cos(i / n * Math.PI * 2) * r];
    x.strokeStyle = 'rgba(255,255,255,.15)'; x.lineWidth = 2;
    for (let k = 1; k <= 5; k++) { x.beginPath(); for (let i = 0; i <= n; i++) { const [a, b] = pt(i % n, R * k / 5); i ? x.lineTo(a, b) : x.moveTo(a, b); } x.stroke(); }
    for (let i = 0; i < n; i++) { const [a, b] = pt(i, R); x.beginPath(); x.moveTo(cx, cy); x.lineTo(a, b); x.stroke(); }
    const poly = (o, fill, stroke, dash) => { x.beginPath(); SW.STATS.forEach((d, i) => { const [a, b] = pt(i, R * Math.max(0.04, o[d.key] / SW.STAT_MAX)); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath(); x.setLineDash(dash || []); if (fill) { x.fillStyle = fill; x.fill(); } x.strokeStyle = stroke; x.lineWidth = 4; x.stroke(); x.setLineDash([]); };
    poly(st, 'rgba(255,196,64,.35)', '#ffc440');
    if (SW.statSum(st) > SW.STAT_CAP_FAIR) poly(fair, null, '#7ad7ff', [10, 8]);
    x.font = 'bold 26px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    SW.STATS.forEach((d, i) => { const [a, b] = pt(i, R + 30); x.fillText(d.icon + st[d.key], a, b); });
  }
  // スキルのセット：押すとつけはずし（7 つまで・1 つは残す）
  function renderLoadout() {
    const cur = loadout();
    $('loadList').innerHTML = SK_NORM().map((sk) => { const n = cur.indexOf(sk.key); return `<button data-lk="${sk.key}" class="${n >= 0 ? 'on' : ''}" title="${esc(sk.desc)}">${n >= 0 ? '<b>' + (n + 1) + '</b>' : ''}${sk.icon} ${sk.name}</button>`; }).join('');    $('loadOrder').innerHTML = cur.map((k, i) => { const sk = SW.SKILLS.find((x) => x.key === k); return `<span class="lo"><button data-mv="-1" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="左へ">◀</button><b>${i + 1}</b>${sk.icon}<button data-mv="1" data-i="${i}" ${i === cur.length - 1 ? 'disabled' : ''} title="右へ">▶</button></span>`; }).join('');
  }
  // スキルの並び順を入れかえる（スキルのバー・1〜7 キーの順）
  $('loadOrder').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mv]'); if (!b) return;
    const cur = loadout().slice(), i = +b.dataset.i, j = i + +b.dataset.mv; if (j < 0 || j >= cur.length) return;
    [cur[i], cur[j]] = [cur[j], cur[i]]; profile.loadout = cur; saveProfile(); buildSkillBar(); renderLoadout(); track('スキルの並び順を変えた');
  });
  $('loadList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lk]'); if (!b) return;
    const k = b.dataset.lk; let cur = loadout().slice();
    if (cur.includes(k)) { if (cur.length <= 1) return; cur = cur.filter((x) => x !== k); }
    else { if (cur.length >= SK_MAX) { titleToast('スキルは 7 つまで。どれかを外してね'); return; } cur.push(k); }
    profile.loadout = cur; saveProfile(); buildSkillBar(); renderLoadout();
    track('スキルのセットを変えた：' + (cur.includes(k) ? '＋' : '−') + (SW.SKILLS.find((x) => x.key === k) || {}).name);
  });
  function renderStat() {
    renderLoadout();
    const L = myLevel(), st = myStats(), free = freePoints();
    $('stLv').textContent = 'Lv.' + L.lv;
    $('stXp').style.width = (L.into / L.need * 100).toFixed(1) + '%';
    $('stXpTxt').textContent = '経験値 ' + L.into + ' / ' + L.need + '　レベルが上がるごとに 1 ポイント（最大 ' + SW.STAT_CAP_TOTAL + '・全部 10 まで）';
    $('stFree').textContent = (free > 0 ? '🎁 のこり ' + free + ' ポイント' : '合計 ' + SW.statSum(st)) + '　※🚃 たちっぱ線・📖 ストーリー・🎉 イベントなどは全部効く（やり込みが強さに）。📅 今日のダイヤ・👀 見極め線・🌐 オンラインなどは、みんな同じ条件で腕の勝負なので合計 ' + SW.STAT_CAP_FAIR + ' まで';
    const sel = SW.STATS.find((d) => d.key === statSel) || SW.STATS[0];
    $('stDesc').textContent = sel.icon + ' ' + sel.name + '：' + sel.desc;
    $('stList').innerHTML = SW.STATS.map((d) => `<div class="strow${d === sel ? ' sel' : ''}" data-s="${d.key}"><span>${d.icon} ${d.name}</span><button data-k="${d.key}" data-d="-1" ${st[d.key] <= 0 ? 'disabled' : ''}>−</button><b>${st[d.key]}</b><button data-k="${d.key}" data-d="1" ${st[d.key] >= SW.STAT_MAX || free <= 0 ? 'disabled' : ''}>＋</button></div>`).join('');
    drawHex(); updateLvBadge();
  }
  $('stList').addEventListener('click', (e) => {
    const row = e.target.closest('[data-s]'); if (row) statSel = row.dataset.s;
    const b = e.target.closest('button[data-k]'); if (!b) { renderStat(); return; }
    const st = myStats(), k = b.dataset.k, d = +b.dataset.d;
    if (d > 0 && freePoints() <= 0) return;
    st[k] = Math.max(0, Math.min(SW.STAT_MAX, st[k] + d)); profile.st = st; saveProfile(); renderStat();
  });
  $('stReset').addEventListener('click', () => { profile.st = SW.normStats(null); saveProfile(); renderStat(); track('ステータスを振り直した'); });
  $('rLv').addEventListener('click', () => { backTo = 'result'; renderStat(); show('stat'); track('結果からステータスを開いた'); });
  $('bStat').addEventListener('click', () => { backTo = 'title'; renderStat(); show('stat'); track('ステータスを開いた'); });
  updateLvBadge();
  $('bRank').addEventListener('click', () => { backTo = 'title'; show('rank'); setRankTab(rankTab); track('ランキングを開いた'); });
  $('tpvBtn').addEventListener('click', () => { const VS = G && SW.vsOn(G), nv = !tpvPlay(); if (VS) profile.tpvVs = nv ? 1 : 0; else { TPVP = nv; profile.tpvP = nv ? 1 : 0; } saveProfile(); camYaw = null; $('tpvBtn').textContent = nv ? '👁' : '🎥'; addToast(nv ? '🎥 3人称にした（もう一度押すと 1人称）' : '👁 1人称にもどした', 'info'); track(nv ? '遊ぶとき3人称にした' : '遊ぶとき1人称にもどした'); });
  $('tpvBtn').addEventListener('touchstart', e => { e.stopPropagation(); }, { passive: true });
  $('tpvBtn').textContent = profile.tpvP ? '👁' : '🎥';
  $('pauseBtn').addEventListener('click', () => pause());
  $('pauseBtn').addEventListener('touchstart', e => { e.stopPropagation(); }, { passive: true });
  // 片手モードは 2026-11-11 にやめた（本人：微妙）。前に選んでいた人の設定も消す
  if (profile.hand) { delete profile.hand; saveProfile(); }
  function showSens() { const v = profile.sens || SENS0; $('sensR').value = v; $('sensV').textContent = v.toFixed(1) + '倍'; }
  $('sensR').addEventListener('input', () => { profile.sens = Math.round(+$('sensR').value * 10) / 10; showSens(); });
  $('sensR').addEventListener('change', () => { saveProfile(); track('感度を変えた：' + (profile.sens || 1).toFixed(1)); });
  showSens();
  $('bResume').addEventListener('click', () => { state = 'play'; show(null); if (!isTouch && !noLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } } });
  $('bQuit').addEventListener('click', () => { if (MP.active || MP.code) mpLeave(false); else titleScreen(); });
  $('bRookieTry').addEventListener('click', () => { track('見習い乗車をすすめて押された'); startGame('rookie'); });
  $('bRetry').addEventListener('click', () => { if (G && G.modeName === 'ranked') { startRanked(); return; } startGame(G && G.modeName && G.modeName !== 'practice' ? G.modeName : 'normal'); }); // 練習のあとは本番へ・ランク線は別の電車へ
  $('bToTitle').addEventListener('click', () => titleScreen());

  function renderAch() {
    const got = profile.ach || {};
    const n = SW.ACHIEVEMENTS.filter(a => got[a.id]).length;
    $('achCount').textContent = n + ' / ' + SW.ACHIEVEMENTS.length;
    $('achList').innerHTML = SW.ACHIEVEMENTS.map(a => got[a.id]
      ? `<div class="ach"><b>🎖 ${a.name}</b>${a.desc}</div>`
      : `<div class="ach lock"><b>🔒 ${a.hidden ? '？？？' : a.name}</b>${a.hidden ? 'ひみつ' : a.desc}</div>`).join('');
    // 🪟 景色図鑑（2026-12-02・本人）：見た景色と、まだの景色のヒント
    { const vs = profile.views || {}, n = SW.VIEWS.filter((v) => vs[v.k]).length;
      $('achList').innerHTML += `<h3 style="grid-column:1/-1;margin:10px 0 2px">🪟 景色図鑑 <span class="pill">${n} / ${SW.VIEWS.length}</span></h3>` + SW.VIEWS.map((v) => vs[v.k]
        ? `<div class="ach"><b>${v.icon} ${v.name}${v.rare ? ' ✨' : ''}</b>${v.text}</div>`
        : `<div class="ach lock"><b>❔ ${v.rare ? '？？？ ✨レア' : '？？？'}</b>${v.rare ? 'めったに見られない' : ''}${v.day ? (v.rare ? '・' : '') + '昼に見られる' : v.night ? (v.rare ? '・' : '') + '夜に見られる' : v.rare ? '' : '電車の窓から見られる'}</div>`).join(''); }
    // 乗客タイプ図鑑
    const ty = profile.types || {}, tn = SW.PTYPES.filter((d) => ty[d.key]).length;
    $('achList').innerHTML += `<h3 style="grid-column:1/-1;margin:10px 0 2px">🪪 乗客タイプ図鑑 <span class="pill">${tn} / ${SW.PTYPES.length}</span></h3>` + SW.PTYPES.map((d) => ty[d.key]
      ? `<div class="ach"><b>${d.icon} ${d.name}</b>${d.desc}</div>`
      : `<div class="ach lock"><b>❔ ？？？</b>まだ診断されていない</div>`).join('');
  }

  // ================================================================ 結果
  let lastResult = null;
  function finishGame() {
    if (G && G.modeName === 'tutorial') { titleScreen(); return; }
    const g = G; state = 'result'; backTo = 'result';
    $('lowFx').style.boxShadow = 'none'; $('hitFlash').style.opacity = 0; $('sleepFx').style.opacity = 0;
    if (document.pointerLockElement) document.exitPointerLock();
    $('touch').classList.add('hidden');
    const sc = SW.finalScore(g), r = g.result, s = g.stats;
    const newAch = g.modeName === 'practice' || g.modeName === 'mikiwame' ? [] : SW.checkAchievements(g, profile); // 練習・見極め線では実績なし
    profile.plays = (profile.plays || 0) + 1;
    profile.chikanTotal = (profile.chikanTotal || 0) + s.chikanKO;
    for (const a of newAch) profile.ach[a] = Date.now();
    const mode = g.modeName;
    // 2026-11-16 の夜に直した：前は mode を決める前にここを書いていて、結果画面がエラーで止まっていた
    if (mode === 'normal' || mode === 'daily') { // 続けて 3 駅目までに倒れた回数（2 回で、次の回をこっそりやさしく：logic.js の WARMUP）
      if (g.ease) track('こっそりやさしく：' + (r.cause === 'clear' ? '終点到着' : (s.stations || 0) + 1 + '駅目で終わった'));
      if (r.cause !== 'clear' && (s.stations || 0) <= 2) profile.earlyFail = (profile.earlyFail || 0) + 1; else if ((s.stations || 0) >= 4 || r.cause === 'clear') profile.earlyFail = 0;
    }
    let newBest = false;
    if (mode === 'normal' || mode === 'daily') {
      if (sc.total > (profile.best || 0)) { profile.best = sc.total; profile.bestTitle = sc.title; newBest = true; }
      if (mode === 'daily') { const dk = todayKey(); if (!profile.daily || profile.daily.date !== dk || sc.total > profile.daily.score) profile.daily = { date: dk, score: sc.total, title: sc.title }; }
    } else if (mode !== 'practice') { if (sc.total > (profile.bests[mode] || 0)) { profile.bests[mode] = sc.total; newBest = true; } }
    let unlockMsg = '';
    if (r.cause === 'clear' && mode !== 'practice' && mode !== 'mikiwame' && !profile.unlock.endless) { profile.unlock.endless = true; unlockMsg = '♾ 終点なしモードが開放された！'; }
    const xpGot = Math.round(SW.xpGain(g) * (mode === 'practice' ? 0.3 : 1)), lv0 = SW.levelOf(profile.xp || 0).lv;
    profile.xp = (profile.xp || 0) + xpGot;
    const lv1 = SW.levelOf(profile.xp).lv;
    const xpMsg = lv1 > lv0 ? `⬆ Lv.${lv1} に上がった！ タイトルの「📊」でステータスを割り振ろう` : `経験値 +${xpGot}（Lv.${lv1}）`;
    if (lv1 > lv0) track('レベルアップ：Lv' + lv1);
    const dg = SW.diagnose(g);
    profile.types = profile.types || {};
    const dgNew = !profile.types[dg.key]; profile.types[dg.key] = profile.types[dg.key] || Date.now();
    track('診断：' + dg.name);
    profile.history = (profile.history || []).concat([{ s: sc.total, t: sc.title, m: mode, d: Date.now() }]).sort((a, b) => b.s - a.s).slice(0, 20);
    if (g.rookie) profile.rookieDone = true;
    saveProfile();
    const causeTxt = { clear: g.loop ? '🔄 1 周した！' : '🎉 終点到着！', collapse: '🦵 膝が笑った…', ko: '💥 KO負け', arrest: '🚨 駅員に連行', broken: '🧠 心が折れた…' }[r.cause];
    const stName = SW.stationName(g, Math.min(g.station + (g.phase === 'travel' ? 1 : 0), SW.lastStation(g)));
    $('rCause').textContent = causeTxt; $('rCause').className = 'res-cause ' + (r.cause === 'clear' ? 'good' : 'bad');
    $('rText').innerHTML = `<b class="dg">${dg.icon} あなたは「${dg.name}」タイプ${dgNew ? ' <span class="pill">NEW</span>' : ''}</b><br><span style="color:var(--sub)" title="${dg.desc}">${dg.why}${g.endless ? '（' + s.stations + '駅）' : ''}</span>${g.practice ? `<br><b style="color:#ff8a5e">🔰 練習乗車：本番なら ${s.saves ? s.saves + ' 回終わってた' : '一度も倒れなかった！'}</b>` : ''}${g.bossRush ? `<br><b style="color:#ffb35e">⚠ ボス駅ラッシュ：クリア ${s.bossClear || 0} 駅 / 挑戦 ${(s.bossLog || []).length} 駅</b><br><span class="small" style="color:var(--sub)">${(s.bossLog || []).map(([k, ok]) => (ok ? '○' : '×') + esc(SW.BOSS[k].name)).join('　')}</span>` : ''}${g.mikiwame ? `<br><b style="color:#7fd1ff">👀 見極め線：座れた ${s.mkSits} 回・🎯 読み的中 ${s.mkHits} 回（最大 ${s.mkBest} 連続）</b>` : ''}`;
    $('rScore').textContent = sc.total;
    $('rTitle').textContent = '称号「' + sc.title + '」' + (newBest ? ' 🆕自己ベスト！' : '');
    $('rBrk').innerHTML = `<span>集めた徳</span><span>${sc.earned}</span><span>駅ボーナス（${s.stations}駅）</span><span>+${sc.stationBonus}</span><span>完走ボーナス</span><span>+${sc.clearBonus}</span><span>カルマ</span><span>−${sc.karmaPen}</span>`;
    const statsArr = [['🪑', '譲った席', s.gives], ['👊', '撃退した悪者', s.chikanKO + s.thiefKO + (s.suriKO || 0) + (s.henchKO || 0) + (s.emperorKO || 0) + (s.brawlKO || 0)], ['👛', '届けた落とし物', s.delivered], ['💺', '座れた回数', s.sits], g.readOn && !g.mikiwame ? ['🎯', '読み的中（最大 ' + (s.mkBest || 0) + ' 連続）', s.mkHits || 0] : ['💥', 'カウンター', s.counters], ['😈', '洗脳・どかし', s.brainwash + s.force]];
    $('rStats').innerHTML = statsArr.map(([i, n, v]) => `<div><b>${i} ${v}</b>${n}</div>`).join('');
    const achNames = newAch.map(id => (SW.ACHIEVEMENTS.find(a => a.id === id) || {}).name).filter(Boolean);
    $('rAch').innerHTML = (achNames.length ? '🎖 実績：' + achNames.join('、') : '') + (unlockMsg ? '<br>' + unlockMsg : '') + (s.bestDeed ? `<br><span style="color:var(--sub)">最大の善行：${s.bestDeed.label}（+${s.bestDeed.pts}）</span>` : '');
    $('rLv').textContent = lv1 > lv0 ? '⬆ Lv.' + lv1 + ' にアップ！' : 'Lv.' + lv1 + '　経験値 +' + xpGot;
    $('rLv').classList.toggle('up', lv1 > lv0); $('rLv').title = xpMsg;
    updateLvBadge();
    $('rRank').textContent = ''; $('rMiniBox').classList.add('hidden'); $('rMini').innerHTML = '';
    lastResult = { sc, cause: r.cause, causeTxt, stats: s, mode, stName, endless: g.endless, koText: r.text, dg, rookie: !!g.rookie, rule: g.rule || null, rkTrain: g.rkTrain, rkWeek: g.rkWeek };
    if (g.rule) { $('rText').innerHTML += `<br><b style="color:#ffd447">📅 今日のルール：${g.rule.icon} ${esc(g.rule.name)}</b>`; track('今日のルール：' + g.rule.name + '：' + ({ clear: '終点到着', collapse: '膝が笑った', ko: 'KO負け', arrest: '連行', broken: '心が折れた' }[r.cause] || r.cause)); }
    {
      const causeJa = { clear: '終点到着', collapse: '膝が笑った', ko: 'KO負け', arrest: '連行', broken: '心が折れた' }[r.cause] || r.cause;
      const band = sc.total >= 2000 ? '2000〜' : sc.total >= 1000 ? '1000〜1999' : sc.total >= 500 ? '500〜999' : sc.total >= 200 ? '200〜499' : '0〜199';
      track('結果：' + (MODE_JA[mode] || mode) + '：' + causeJa);
      if (g.boss && r.cause !== 'clear' && SW.BOSS[g.boss.key]) track('ボス駅：' + SW.BOSS[g.boss.key].name + '：倒れた' + (mode === 'bossrush' ? '（ラッシュ）' : '')); // どのボス駅でつまずいたか
      if (mode === 'bossrush') track('ボス駅ラッシュ：クリア ' + Math.min(20, g.stats.bossClear || 0) + ' 駅');
      track('スコア：' + band);
      if (!g.endless) track('終わった駅：' + Math.min(g.stats.stations, SW.lastStation(g)) + '駅目');
      if (g.rookie) { track('見習い乗車：' + causeJa); track('見習い乗車：終わった駅：' + Math.min(g.stats.stations, SW.lastStation(g)) + '駅目'); }
      for (const a of newAch) { const ach = SW.ACHIEVEMENTS.find(x => x.id === a); if (ach) track('実績：' + ach.name); }
    }
    if (mode === 'classic') profile.dN = Object.assign({ o: 0, n: 0 }, profile.dN, { o: ((profile.dN || {}).o || 0) + 1 });
    else if (mode === 'normal') profile.dN = Object.assign({ o: 0, n: 0 }, profile.dN, { n: ((profile.dN || {}).n || 0) + 1 });
    const askPoll = CLASSIC_HOME && (mode === 'classic' || mode === 'normal') && profile.dN && profile.dN.o >= 1 && profile.dN.n >= 1 && !profile.dPoll;
    lastResult.moment = momentText(g);
    lastResult.punch = punchLine({ s, cause: r.cause, koText: r.text, loop: !!g.loop, st: s.stations, mode }); lastResult.photo = SHOT.raw || rawShot(); // 📣 ツッコミの一言と写真（2026-11-16）
    setShareHref(); showNudge(g);
    $('dPoll').classList.toggle('hidden', !askPoll); if (askPoll) track('アンケート：ダイヤ：出した');
    if (s.bossLog && s.bossLog.length && !RP.active) { profile.bossSeen = profile.bossSeen || {}; for (const [k] of s.bossLog) profile.bossSeen[k] = 1; saveProfile(); } // 🚉 会ったボス駅（ボス駅アンケート）
    svShow($('svAsk')); bsShow();
    // 🗳 はじめのころの人のワンタップのアンケート（2026-11-18・本人：やめた理由を知りたい）：遊んだ回数 2〜9 回の人に、結果の画面で 1 回だけ。GoatCounter で数える（文は書かない）
    const askQ = !askPoll && (profile.plays || 0) >= 2 && (profile.plays || 0) <= 9 && !profile.qPoll && !RP.active;
    $('qPoll').classList.toggle('hidden', !askQ); if (askQ) track('アンケート：どうだった：出した（' + profile.plays + '回目）');
    // 🗳 観察力でカードに合図が出るのはどう？（2026-11-21・本人）：観察力で合図を見た回（g.eyeSeen）の結果で 1 回だけ。GoatCounter で数える
    const askE = !askPoll && !askQ && !!g.eyeSeen && !profile.ePoll && !RP.active;
    $('ePoll').classList.toggle('hidden', !askE); if (askE) track('アンケート：観察力のカード：出した');
    $('bRetry').textContent = mode === 'practice' ? '🚃 本番に挑戦！' : 'もう一回乗る';
    if (g.story) { // 📖 ストーリー：☆ と次のステージ
      const S = SW.storyDef(g.story), st = SW.storyStars(g), P = profile.story = profile.story || {}, was = P[S.id] || 0;
      if (st.n > was) P[S.id] = st.n; saveProfile();
      const nx = SW.STORY.indexOf(S) >= 0 ? SW.STORY[SW.STORY.indexOf(S) + 1] : null; // イベントステージには「次」はない
      $('rText').innerHTML = `<b>${S.id > 100 ? '🎉 ' + S.icon + ' ' + esc(S.name) : '📖 ステージ' + S.id + '「' + esc(S.name) + '」'}</b><div class="stStars">${storyStarsTxt(st.n)}</div>`
        + `<span class="stChk">${st.clear ? '✅' : '⬜'} ☆1 クリア（倒れずに着く）<br>${st.odai && st.clear ? '✅' : '⬜'} ☆2 お題：${esc(S.odai.label)}<br>${st.score && st.clear ? '✅' : '⬜'} ☆3 目標 ${S.score} 点</span>`
        + (st.n > was && was ? '<br><b style="color:#ffd447">☆ 記録更新！</b>' : '')
        + ((t) => st.n >= 1 && t ? `<span class="stAfter">📖 ${esc(t)}</span>` : '')(st.n >= 3 && S.afterBest || (st.odai ? S.after : S.afterNo))
        + (S.id > 100 ? '' : st.n >= 1 && nx ? `<br><button class="btn main" id="bStoryNext" style="margin-top:8px">▶ 次のステージ「${esc(nx.name)}」へ</button>` : profile.storyEnd ? '<br><button class="btn main" id="bStoryEnd" style="margin-top:8px">🎬 エンディングを見る</button>' : st.n >= 1 ? '<br><b style="color:#ffd447">👑 車両の魔王を倒すと、エンディング</b>' : '<br><span class="small" style="color:var(--sub)">☆1（倒れずに着く）で次のステージが開きます</span>');
      const nb = $('bStoryNext'); if (nb) nb.onclick = () => startGame('story:' + nx.id);
      const eb = $('bStoryEnd'); if (eb) eb.onclick = () => storyEnding(false, (P[10] || 0) >= 3);
      if (S.id === 10 && st.clear && st.odai && !profile.storyEnd) { profile.storyEnd = 1; saveProfile(); setTimeout(() => storyEnding(true, st.n >= 3), 900); }
      $('bRetry').textContent = 'もう一回このステージ';
      track(S.id > 100 ? 'イベント：' + S.name + '：☆' + st.n : 'ストーリー：ステージ' + S.id + '：☆' + st.n);
    }
    // すぐ倒れた（3 駅目まで）はじめのころの人にだけ、見習い乗車をすすめる（2026-11-13：はじめの 3 回の見習い乗車をやめたかわり）
    const rkTip = mode === 'normal' && !g.rookie && r.cause !== 'clear' && Math.min(s.stations, SW.lastStation(g)) <= 3 && (profile.plays || 0) <= 10;
    $('rkRow').classList.toggle('hidden', !rkTip);
    if (rkTip) track('見習い乗車をすすめた');
    show('result');
    myRpKeep(g);
    if (g.modeName !== 'tutorial') invRedeem();
    submitScore(lastResult);
    styleSave(g, sc); // 遊び方のくせ（環状線の CPU 用）
  }
  // ---- シェアのきっかけ：見せ場（大きな善行・ボス駅クリア・めずらしいこと・新記録）をためて、結果画面で「自慢しよう」と出す
  const SHOT = { url: null, p: 0, pending: null, label: '' };
  function addMoment(p, text) {
    if (!G || RP.active || (MP.active && !MP.isHost)) return;
    G.moments = G.moments || []; G.moments.push({ p, t: text });
    if (p > SHOT.p && state === 'play') { SHOT.pending = text; SHOT.pp = p; } // その瞬間の画面を写真に
  }
  function takeShot() {
    try {
      const src = renderer.domElement, k = 720 / Math.max(src.width, src.height), cv = document.createElement('canvas');
      cv.width = Math.round(src.width * k); cv.height = Math.round(src.height * k);
      const c = cv.getContext('2d'); c.drawImage(src, 0, 0, cv.width, cv.height);
      SHOT.raw = cv.toDataURL('image/jpeg', 0.85); // 文字なしの写真（シェアの画像に使う）
      const fs = Math.round(cv.width * 0.05); c.font = 'bold ' + fs + 'px ' + FONT; c.textAlign = 'center';
      c.lineWidth = fs * 0.22; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(SHOT.pending, cv.width / 2, fs * 1.6); c.fillStyle = '#ffd447'; c.fillText(SHOT.pending, cv.width / 2, fs * 1.6);
      const f2 = Math.round(fs * 0.6); c.font = 'bold ' + f2 + 'px ' + FONT; c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, cv.height - f2 * 1.8, cv.width, f2 * 1.8);
      c.fillStyle = '#fff'; c.fillText('スワリタイ！　#スワリタイ', cv.width / 2, cv.height - f2 * 0.6);
      SHOT.url = cv.toDataURL('image/jpeg', 0.85); SHOT.p = SHOT.pp; SHOT.label = SHOT.pending;
    } catch (e) { }
    SHOT.pending = null;
  }
  function momentText(g) {
    const m = (g.moments || []).slice(), s = g.stats, R = lastResult;
    if (R && /自己ベスト/.test($('rTitle').textContent) && R.sc.total >= 300) m.push({ p: 260, t: '🆕 自己ベスト ' + R.sc.total + ' 点' });
    if (s.ceo) m.push({ p: 350, t: '🎩 謎の紳士に席を譲った' });
    if (s.alien) m.push({ p: 380, t: '👽 宇宙人に席を譲った' });
    if (g.mikiwame && s.mkBest >= 5) m.push({ p: 300 + s.mkBest, t: '🎯 見極め線で ' + s.mkBest + ' 連続で読み的中' });
    if (g.bossRush && (s.bossClear || 0) >= 3) m.push({ p: 250 + s.bossClear * 10, t: '⚠ ボス駅ラッシュで ' + s.bossClear + ' 駅クリア' });
    m.sort((a, b) => b.p - a.p);
    return m.length && m[0].p >= 150 ? m[0].t : '';
  }
  function setShareHref() { if (lastResult) $('bShareX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText(lastResult)); }
  // シェアのお礼：1 日 1 回、名前ガチャ +1
  function shareReward() {
    if (profile.shareDay === todayKey()) return;
    profile.shareDay = todayKey(); profile.nameTickets = ticketsLeft() + 1; saveProfile();
    setTimeout(() => addToast('🎟 シェアのお礼：名前ガチャが 1 回ふえた！（1 日 1 回）', 'good'), 600);
    track('シェアのお礼をもらった');
  }
  // 結果画面の「自慢しよう」：見せ場があればそれを、なければ今回の結果（タイプと点数）を出す
  // 2026-11-16・本人：シェアは「𝕏 でシェア」1 つだけ（前は 📣 シェアする → 文／画像／動画 と押す回数が多かった）。
  //   上にその回の「ツッコミの一言」（punchLine）。スマホは画像（一言・写真・点数）つきで共有シート、PC は 𝕏 の投稿画面
  function showNudge(g, extra) {
    const R = lastResult; if (!R) return;
    if (extra) { R.moment = extra; R.punch = '🏅 ' + extra; setShareHref(); }
    shareBox($('rNudge'), R, '結果');
  }
  function shareBox(el, R, from) {
    const reward = profile.shareDay === todayKey() ? '' : '<small>シェアすると名前ガチャ +1（1 日 1 回）</small>';
    el.innerHTML = `<b class="pl">${esc(R.punch || '')}</b>${reward}<div><a class="btn main" target="_blank" rel="noopener" style="text-decoration:none">𝕏 でシェア</a></div>`;
    const a = el.querySelector('a'), href = () => 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText(R));
    a.href = href(); R.file = null; shareFile(R);
    a.onclick = (e) => {
      a.href = href(); track('シェア（' + from + '）'); shareReward();
      const f = R.file;
      if (isTouch && f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })) { // スマホ：画像つきで共有シート（𝕏 などを選ぶ）
        e.preventDefault();
        navigator.share({ files: [f], text: shareText(R) }).then(() => track('シェア：画像つきで送った')).catch(() => { });
        return;
      }
      try { const p = navigator.clipboard && navigator.clipboard.writeText(shareText(R)); if (p && p.catch) p.catch(() => { }); } catch (e2) { }
    };
    el.classList.remove('hidden');
  }
  // シェアの画像は結果が出たときに先に作っておく（押してから作ると、スマホの共有が「押した直後」でなくなって止められるため）
  async function shareFile(R) {
    try {
      const cv = await drawShareImage(R), blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
      if (blob) R.file = new File([blob], 'suwaritai-' + R.sc.total + '.jpg', { type: 'image/jpeg' });
    } catch (e) { }
  }
  // いまの 3D の画面を写真に（文字なし）。結果を出すときに、見せ場の写真がなければこれを使う
  function rawShot() {
    try {
      draw();
      const src = renderer.domElement, k = 960 / Math.max(src.width, src.height), cv = document.createElement('canvas');
      cv.width = Math.round(src.width * k); cv.height = Math.round(src.height * k);
      cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
      return cv.toDataURL('image/jpeg', 0.85);
    } catch (e) { return null; }
  }
  // ---- 📣 ツッコミの一言（2026-11-16・本人：もっとシェアしたくなるように）。その回の出来事から、知らない人が読んでも笑える一言を 1 つ選ぶ
  //   c：{ s: stats, cause, by: 倒した相手の名前, pko: トドメの数, koText, loop, st: 駅数 }。点数の高いものから 1 つ
  function punchLine(c) {
    const s = c.s || {}, st = s.stations || 0, wp = s.wrongPunch || 0, vk = SW.villainKO(s), gv = s.gives || 0, sits = s.sits || 0, by = c.by || '', pko = c.pko || 0, L = [];
    const add = (p, t) => L.push([p, t]);
    const evil = (s.brainwash || 0) + (s.force || 0), sitR = (s.sitTime || 0) / Math.max(1, (s.sitTime || 0) + (s.standTime || 0));
    if (by && wp) add(96, `🥊 ライバルを探して関係ない人を${wp}人殴った。本物には背後から沈められた`);
    if (by && gv) add(95, `😇 席を${gv}回ゆずった善人なのに、背後から${by}に沈められた`);
    if (pko >= 2) add(93, `🕵 乗客のふりをして、ライバルを${pko}人沈めた。電車でやることじゃない`);
    if ((s.mkBest || 0) >= 3) add(92, `🎯 降りる人を${s.mkBest}連続で当てた。もう見えてる`);
    else if ((s.mkHits || 0) >= 3) add(71, `🎯 降りる人を${s.mkHits}回見破って座った`);
    if (s.alien) add(91, '👽 宇宙人に席をゆずった。地球はたぶん守られた');
    if (s.babySmile) add(90, '👶 赤ちゃんを笑わせたら、カルマが全部消えた。人生やり直せた');
    if (wp >= 3 && !vk) add(89, `🤦 関係ない乗客を${wp}人殴った。悪者はひとりも倒せてない`);
    if ((s.disguiseSits || 0) >= 2) add(88, `👴 お年寄りに変装して、${s.disguiseSits}回も席をゆずってもらった。最低`);
    if (s.ceo) add(87, '🎩 席をゆずったおじさんが、謎の紳士だった');
    if (s.reports) add(86, '🚨 殴ってきたライバルを、駅員に突き出した。スッキリ');
    if (s.disguiseCaught) add(85, '👴 お年寄りに変装したら、一瞬でバレた');
    if (by) add(84, `🕵 ふつうの乗客だと思ってたら、${by}だった。床に沈んだ`);
    if (s.falseAccuse) add(83, '😰 病人を仮病だと疑ったら、本物だった。気まずすぎる');
    if (!sits && st >= 5) add(82, `🧍 ${st}駅乗って、座れたのは0回。ずっと立ってた`);
    if (s.emperorKO) add(81, '👑 車内の帝王をたおした。今日からこの車両の王');
    if (evil >= 3) add(80, `😈 洗脳ビームと強制どかしで${evil}回席をうばった。カルマは見ないで`);
    if (gv >= 2 && gv >= sits) add(78, `🙏 座れた${sits}回、ゆずった${gv}回。座るゲームなのに`);
    if (c.cause === 'collapse' && st <= 1) add(77, `🦵 ${st + 1}駅目の手前で膝が笑った。体力がなさすぎる`);
    if (c.cause === 'arrest') add(76, '🚔 駅員に連行された。電車で何してたんだ');
    if (pko === 1) add(75, '🕵 乗客にまぎれて、背後からライバルを1人沈めた');
    if (vk >= 3) add(74, `💪 電車の悪者を${vk}人たおした。もう車掌になれる`);
    if ((s.hitByP || 0) >= 3 && !by) add(73, `🤕 だれかに${s.hitByP}回殴られた。犯人はまだ車内にいる`);
    if (wp >= 2) add(72, `🤦 関係ない人を${wp}人殴った。ごめんなさい`);
    if ((s.fooled || 0) >= 2) add(70, `🤧 仮病にだまされて、${s.fooled}回も席をゆずった`);
    if ((s.quickSits || 0) >= 3) add(69, `⚡ 席が空いた瞬間に${s.quickSits}回座った。読みが神`);
    if ((s.delivered || 0) >= 3) add(66, `👛 落とし物を${s.delivered}個とどけた。座るより拾ってた`);
    if (c.cause === 'ko' && c.koText) add(65, '💥 ' + c.koText);
    if (s.tanuki) add(64, '😴 狸寝入りで、お年寄りから逃げた');
    if ((s.gestures || 0) >= 5) add(63, '🪧 掲示板を見るふりをして、ずっとライバルを探してた');
    if (c.cause === 'broken') add(62, '🧠 心が折れて途中下車。電車はこわいところ');
    if (!sits && st >= 2) add(60, `🧍 ${st}駅乗って、一度も座れなかった`);
    if ((s.braceFail || 0) >= 4) add(58, `🌀 揺れで${s.braceFail}回よろけた。足腰がよわすぎる`);
    if ((s.shoves || 0) >= 15) add(55, `🫸 人を${s.shoves}回押しのけた。朝のラッシュの本気`);
    if (c.cause === 'clear' && sitR >= 0.7) add(50, '💺 ほとんど座ったまま' + (c.loop ? '1周した' : '終点に着いた') + '。勝ち組');
    if (c.cause === 'clear' || c.cause === 'alive') add(40, c.loop ? '🔄 環状線を1周して、生き残った' : '🏁 最後までたどり着いた。それだけで偉い');
    add(0, '🚃 電車で座るだけなのに、なぜか疲れた');
    L.sort((a, b) => b[0] - a[0]);
    return L[0][1];
  }
  async function shareShot() {
    if (!SHOT.url) return;
    track('見せ場の写真をシェア・保存した');
    const blob = await (await fetch(SHOT.url)).blob(), file = 'suwaritai-mise.jpg';
    try { if (isTouch && navigator.canShare && navigator.canShare({ files: [new File([blob], file, { type: 'image/jpeg' })] })) { await navigator.share({ files: [new File([blob], file, { type: 'image/jpeg' })], text: shareText(lastResult) }); shareReward(); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { if (window.claude && window.claude.use) { const dl = await window.claude.use('downloads'); if (dl) { await dl.save({ filename: file, data: blob }); return; } } } catch (e) { }
    const a = document.createElement('a'); a.href = SHOT.url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
  }
  // ---- シェア：今日のダイヤは Wordle のような絵文字の結果（1 駅 1 マス）。見せ場があれば先頭に
  // 見せ場がなかった回の一言：今回の結果（乗客タイプと点数）
  function nudgeLine(R) { return (R.dg ? 'あなたは「' + R.dg.icon + R.dg.name + '」タイプ・' : '') + R.sc.total + '点でした'; }
  // X の文字数：ブルーバッジでない人は 280（日本語・絵文字は 1 文字 2、URL はどれも 23）。超えたら、大事でないところから順にけずる
  const X_MAX = 280;
  function xLen(t) {
    let n = 0;
    t = t.replace(/https?:\/\/\S+/g, () => { n += 23; return ''; });
    for (const ch of t) { const c = ch.codePointAt(0); if (c === 0xFE0F || c === 0x200D || (c >= 0x1F3FB && c <= 0x1F3FF)) continue; n += (c <= 0x10FF || (c >= 0x2000 && c <= 0x200D) || (c >= 0x2010 && c <= 0x201F) || (c >= 0x2032 && c <= 0x2037)) ? 1 : 2; }
    return n;
  }
  // parts：[文, けずる順番（大きいほど先にけずる・0 はけずらない）]。けずっても入らなければ、最後に見せ場の文を短くする
  function xFit(parts) {
    const make = () => parts.filter((p) => p[0]).map((p) => p[0]).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    let t = make();
    const order = parts.map((p, i) => [p[1], i]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]);
    for (const [, i] of order) { if (xLen(t) <= X_MAX) break; parts[i][0] = ''; t = make(); }
    return t;
  }
  function shareText(R) {
    const s = R.stats, gl = s.stLog || [], grid = gl.length > 20 ? '…' + gl.slice(-20).join('') : gl.join(''); // 長い路線は最後の 20 駅だけ
    const mom = R.punch || (R.moment ? (xLen(R.moment) > 60 ? [...R.moment].slice(0, 28).join('') + '…' : R.moment) : '');
    if (R.multi) return xFit([[mom + '\n', 0], [R.modeTxt + 'スワリタイ！で ' + R.sc.total + '点・' + R.causeTxt + (R.rankTxt ? '（' + R.rankTxt + '）' : ''), 0], ['\n▶ ブラウザですぐ遊べます（無料）', 2], [shareUrl() + '\n', 0], ['#スワリタイ', 0], [' #バカゲー', 7]]).replace('\n#スワリタイ\n #バカ', '\n#スワリタイ #バカ');
    if (R.mode === 'daily') { // 今日のダイヤ：ネタバレなしで、くらべたくなる形
      const top = R.rk && R.rk.rank && R.rk.total ? Math.max(1, Math.ceil(R.rk.rank / R.rk.total * 100)) : 0;
      const pct = top && top <= 50 ? '（上位' + top + '%）' : R.rk && R.rk.rank && R.rk.rank <= 100 ? '（' + R.rk.rank + '位）' : '';
      return xFit([[mom ? mom + '\n' : '', 4], ['スワリタイ！ 今日のダイヤ ' + todayKey().slice(5).replace('-', '/').replace(/^0/, ''), 0], [R.rule ? R.rule.icon + R.rule.name : '', 3], [grid, 2], [R.sc.total + '点' + pct + '\n', 0], ['あなたは何点？', 1], [shareUrl() + '\n', 0], ['#スワリタイ', 0]]);
    }
    const modeTxt = R.mode === 'normal' ? '' : '【' + ({ endless: '終点なし', hard: '満員地獄', jiji: '敬老の日', practice: '練習乗車', mikiwame: '見極め線', ranked: 'ランク線', bossrush: 'ボス駅ラッシュ' }[R.mode] || '') + '】';
    const how = R.cause === 'clear' ? (R.mode === 'loop' ? '環状線を 1 周した！' : '終点に到着！') : R.cause === 'collapse' ? R.stName + 'の手前で膝が笑った…' : R.cause === 'ko' ? (R.koText || '絡み屋に返り討ちにされた…') : R.cause === 'broken' ? '心が折れて途中下車…' : '駅員に連行された…';
    const stats = R.mode === 'mikiwame' ? '座れた' + s.mkSits + '回・🎯読み的中' + s.mkHits + '回（最大' + s.mkBest + '連続）' : `💺座れた${s.sits}・🎯読み的中${s.mkHits || 0}${s.mkBest > 1 ? '（最大' + s.mkBest + '連続）' : ''}・譲った席${s.gives}${s.brainwash + s.force ? '・悪事' + (s.brainwash + s.force) : ''}`;
    return xFit([ // 2026-11-16：いちばん上にツッコミの一言（タイプ診断の文はやめた。画像の下に小さく残す）
      [mom ? mom + '\n' : '', 3],
      [`${modeTxt}スワリタイ！で ${R.sc.total}点・${how}`, 0],
      [grid, 4],
      [stats + '\n', 6],
      ['\n▶ ブラウザですぐ遊べます（無料）', 2],
      [shareUrl() + '\n', 0],
      ['#スワリタイ', 0],
      [' #バカゲー', 7],
    ]).replace('\n#スワリタイ\n #バカ', '\n#スワリタイ #バカ');
  }
  $('bShareX').addEventListener('click', () => {
    track('X でシェアを押した');
    shareReward();
    if (!lastResult) return;
    try { const p = navigator.clipboard && navigator.clipboard.writeText(shareText(lastResult)); if (p && p.catch) p.catch(() => { }); } catch (e) { }
  });
  document.querySelectorAll('.dg-link').forEach((a) => a.addEventListener('click', () => track('デストロイ碁へ（' + a.dataset.from + '）')));
  document.querySelectorAll('.oi-link').forEach((a) => a.addEventListener('click', () => track('オイコシタイへ（' + a.dataset.from + '）'))); // 2026-11-24・本人
  document.querySelectorAll('.mk-link').forEach((a) => a.addEventListener('click', () => track('メクリタイへ（' + a.dataset.from + '）'))); // 2026-12-12・本人
  document.querySelectorAll('.fb-x').forEach((a) => a.addEventListener('click', () => track('#スワリタイ でつぶやくを押した（' + (a.closest('.fbx').dataset.from || '') + '）')));
  document.querySelectorAll('.follow-yt').forEach((a) => a.addEventListener('click', () => track('作者の YouTube を押した（タイトル）')));
  document.querySelectorAll('.follow-x').forEach((a) => a.addEventListener('click', () => track('作者をフォローを押した（' + (a.id === 'bFollow' ? '結果' : a.closest('#title') ? 'タイトル' : a.closest('#mpres') ? 'オンライン結果' : '遊び方') + '）')));
  $('bShareImg').addEventListener('click', async () => {
    track('結果の画像を作った');
    if (!lastResult) return;
    const cv = await drawShareImage(lastResult);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const file = 'suwaritai-' + lastResult.sc.total + '.png';
    try {
      if (isTouch && navigator.canShare && navigator.canShare({ files: [new File([blob], file, { type: 'image/png' })] })) {
        await navigator.share({ files: [new File([blob], file, { type: 'image/png' })], text: shareText(lastResult) }); return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try {
      if (window.claude && window.claude.use) { const dl = await window.claude.use('downloads'); if (dl) { await dl.save({ filename: file, data: blob }); return; } }
    } catch (e) { }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); a.remove();
  });
  // シェアの画像（1200×630）：写真（見せ場か、終わった瞬間）の上に、ツッコミの一言を大きく・点数・タイプ（2026-11-16）
  async function drawShareImage(R) {
    const W = 1200, H = 630, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    let img = null;
    if (R.photo) img = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = R.photo; });
    if (img) { const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k; c.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); }
    else {
      const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#f3efe6'); gr.addColorStop(1, '#cfc7b8'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      c.fillStyle = '#9ec9e8'; for (let i = 0; i < 4; i++) c.fillRect(60 + i * 290, 70, 230, 170);
      c.fillStyle = '#3f6aa8'; c.fillRect(0, 420, W, 70); c.fillStyle = '#2f5590'; c.fillRect(0, 390, W, 34);
    }
    const sh = c.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(8,10,16,.35)'); sh.addColorStop(0.45, 'rgba(8,10,16,.72)'); sh.addColorStop(1, 'rgba(8,10,16,.92)'); c.fillStyle = sh; c.fillRect(0, 0, W, H);
    const fit = (txt, size, maxW) => { let fs = size; c.font = 'bold ' + fs + 'px ' + FONT; while (c.measureText(txt).width > maxW && fs > 22) { fs -= 2; c.font = 'bold ' + fs + 'px ' + FONT; } return fs; };
    // 左上：ゲーム名とモード
    c.textAlign = 'left'; c.font = 'bold 34px ' + FONT; c.fillStyle = '#ff8a3d'; c.fillText('スワリタイ！', 48, 70);
    const ml = R.modeLabel || MODE_JA[R.mode] || ''; if (ml) { c.font = 'bold 26px ' + FONT; c.fillStyle = '#fff'; c.fillText(ml, 48 + c.measureText('スワリタイ！').width * 34 / 26 + 18, 68); }
    // まん中：ツッコミの一言（「。」で 2 行に）
    c.textAlign = 'center'; c.lineJoin = 'round';
    const pl = R.punch || '', k = pl.indexOf('。'), lines = k > 0 && k < pl.length - 1 ? [pl.slice(0, k + 1), pl.slice(k + 1)] : [pl];
    let fs = 76; for (const ln of lines) fs = Math.min(fs, fit(ln, 76, W - 110));
    c.font = 'bold ' + fs + 'px ' + FONT;
    const y0 = 300 - (lines.length - 1) * fs * 0.62;
    lines.forEach((ln, n) => { const y = y0 + n * fs * 1.25; c.lineWidth = fs * 0.16; c.strokeStyle = 'rgba(0,0,0,.9)'; c.strokeText(ln, W / 2, y); c.fillStyle = n ? '#fff' : '#ffd447'; c.fillText(ln, W / 2, y); });
    // 点数と終わり方
    c.font = 'bold 44px ' + FONT; c.fillStyle = R.cause === 'clear' || R.cause === 'alive' ? '#5fe08a' : '#ff8f84';
    const sl = R.sc.total + '点　' + (R.causeTxt || '') + (R.rankTxt ? '　' + R.rankTxt : ''); fit(sl, 44, W - 120); c.fillText(sl, W / 2, 470);
    if (R.dg) { c.font = 'bold 26px ' + FONT; c.fillStyle = '#c9ceda'; c.fillText('乗客タイプ：' + R.dg.icon + R.dg.name, W / 2, 520); }
    c.font = 'bold 26px ' + FONT; c.fillStyle = '#fff'; c.fillText('ブラウザですぐ遊べる（無料）　#スワリタイ', W / 2, 590);
    return cv;
  }


  // ================================================================ ランキング（オンライン）
  // claude.ai の中では Artifact の保存場所（db）、公開サイトでは Firebase（デストロイ碁と同じプロジェクトの suwaritai の下）を使う
  const FB_CONFIG = {
    apiKey: 'AIzaSyDFyXeLsfvOTFrJhPFBFuSbk5_GcDffR9k',
    authDomain: 'destroy-go.firebaseapp.com',
    databaseURL: 'https://destroy-go-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'destroy-go',
    storageBucket: 'destroy-go.firebasestorage.app',
  };
  const FB_VER = '10.12.2';
  const inClaude = !!(window.claude && window.claude.use);
  const fbAllowed = !inClaude && !BETA && /^https?:$/.test(location.protocol) && !/[?&]rank=off/.test(location.search);
  let DB = null, myId = null, rankTab = 'nday', fbWait = null;
  (async function initClaude() {
    try {
      if (!inClaude) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      DB = db;
      if (user) { try { myId = await user.id(); } catch (e) { myId = null; } }
    } catch (e) { DB = null; }
  })();
  function withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]); }
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); }); }
  // Firebase は、ランキングを見る・記録するときに初めて読み込む（匿名ログイン）
  // つなぎっぱなしにしない：使い終わって 30 秒たったら切る（無料枠の「同時接続 100」をすぐ使い切らないように）
  // オンライン対戦の部屋にいるあいだは切らない
  let fbIdleT = 0, fbOff = false;
  function fbTouch(F) {
    if (!F) return F;
    if (fbOff) { try { F.db.goOnline(); } catch (e) { } fbOff = false; }
    clearTimeout(fbIdleT);
    fbIdleT = setTimeout(function idle() {
      if (MP.code || MP.active) { fbIdleT = setTimeout(idle, 30000); return; }
      try { F.db.goOffline(); fbOff = true; } catch (e) { }
    }, 30000);
    return F;
  }
  function firebaseReady() {
    if (!fbAllowed) return Promise.resolve(null);
    if (fbWait) return fbWait.then(fbTouch);
    if (!fbWait) fbWait = withTimeout((async () => {
      if (!window.firebase) for (const m of ['app', 'auth', 'database']) await loadScript(`https://cdn.jsdelivr.net/npm/firebase@${FB_VER}/firebase-${m}-compat.js`);
      const fb = window.firebase;
      const app = fb.apps.length ? fb.app() : fb.initializeApp(FB_CONFIG);
      const auth = app.auth();
      if (/[?&]emu\b/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !app.__emu) { app.__emu = 1; auth.useEmulator('http://127.0.0.1:9099'); app.database().useEmulator('127.0.0.1', 9000); } // 手元の Firebase エミュレーターで試す
      const prev = await new Promise(res => { const off = auth.onAuthStateChanged(u => { off(); res(u); }); });
      const user = prev || (await auth.signInAnonymously()).user;
      if (profile.fbUid !== user.uid) { profile.fbUid = user.uid; saveProfile(); if (lastResult) setShareHref(); } // シェアの招待の印に使う
      return { db: app.database(), uid: user.uid, TS: fb.database.ServerValue.TIMESTAMP };
    })(), 12000).catch(e => { fbWait = null; throw e; });
    return fbWait.then(fbTouch);
  }
  // 📝 常連さんへのアンケート（2026-11-18・本人：ランキングの上位勢や常連に、いいところ・いやなところ・こうなったらいいなを聞きたい）：
  //   10 回以上遊んだ人に、結果の画面でいつも「📝 アンケートに答えて」（答えるまで）。答えは suwaritai/survey/{uid}（本人は書くだけ・読むのは Actions の「アンケートを見る」）
  //   お礼に名前ガチャチケット 3 枚（この端末で 1 回だけ）
  const SV_MIN = 10, SV_GIFT = 3;
  const svCan = () => fbAllowed && (profile.plays || 0) >= SV_MIN && !profile.survey;
  function svShow(el) { const on = svCan(); el.classList.toggle('hidden', !on); if (on && !svShow.told) { svShow.told = 1; track('アンケート：常連：出した'); } }
  function svOpen() { $('svE').textContent = ''; $('svGo').disabled = false; $('svBox').classList.remove('hidden'); track('アンケート：常連：開いた'); }
  document.body.appendChild($('svBox')); // どの画面（結果・オンラインの結果）からでも出るように、いちばん外へ
  document.querySelectorAll('.svAsk').forEach((b) => b.addEventListener('click', svOpen));
  $('svX').addEventListener('click', () => $('svBox').classList.add('hidden'));
  $('svGo').addEventListener('click', async () => {
    const g = $('svG').value.trim().slice(0, 300), b = $('svB').value.trim().slice(0, 300), w = $('svW').value.trim().slice(0, 300);
    if (!g && !b && !w) { $('svE').textContent = 'どれか 1 つ書いてね'; return; }
    $('svGo').disabled = true; $('svE').textContent = '送っています…';
    try {
      const F = await firebaseReady(); if (!F) throw new Error('オンラインにつながりません');
      await withTimeout(F.db.ref('suwaritai/survey/' + F.uid).set({ g, b, w, n: rankName().slice(0, 12), s: Math.max(0, Math.min(99999, Math.round(profile.best || 0))), p: Math.min(99999, profile.plays || 0), v: String(window.SW_VER || '').slice(0, 20), t: F.TS }), 10000);
      profile.survey = todayKey(); profile.nameTickets = ticketsLeft() + SV_GIFT; saveProfile();
      track('アンケート：常連：答えた');
      $('svBox').classList.add('hidden'); document.querySelectorAll('.svAsk').forEach((e) => e.classList.add('hidden'));
      addToast('🙏 ありがとう！ 🎫 名前ガチャチケットを ' + SV_GIFT + ' 枚プレゼント', 'good');
    } catch (e) { $('svGo').disabled = false; $('svE').textContent = '送れませんでした。電波のいいところで、もう一度押してね'; }
  });
  // 🚉 ボス駅・スキル・モードのアンケート（2026-12-15・本人：微妙・楽しいボス駅と追加してほしいボス駅。同じ日に「スキルやモード、スキンも」）：
  //   5 回以上遊んだ人か、ボス駅に 2 種類以上会った人（profile.bossSeen）に、結果の画面で「🚉 …アンケート」（答えるまで・#bsAsk）。
  //   ボス駅（会った駅だけえらべる）・スキル・モードを 😆 楽しい／😐 微妙に分け、追加してほしいボス駅・スキル・モード・スキン（自分の見た目）を書く。
  //   答えは suwaritai/bossv/{uid} = { f: 楽しい, m: 微妙（「b:zoo,s:drink,o:story」の形）, w: ボス駅, ws: スキル, wo: モード, wk: スキン, p, v, t }。読むのは Actions の「スワリタイのアンケートを見る」。お礼は名前ガチャチケット 1 枚
  const BS_GIFT = 10; // 2026-12-15・本人：10 枚
  const BS_MODES = [['normal', '🚃 たちっぱ線'], ['story', '📖 ストーリー'], ['mikiwame', '👀 見極め線'], ['daily', '📅 今日のダイヤ'], ['online', '🌐 オンライン（対戦・レート戦）'], ['endless', '♾ 終点なし']];
  const bsCats = () => [
    { c: 'b', h: '🚉 ボス駅', items: Object.keys(SW.BOSS).filter((k) => !SW.BOSS[k].off && !SW.BOSS[k].event).map((k) => [k, SW.BOSS[k].name]), seen: profile.bossSeen || {}, w: 'w', wl: '🆕 追加してほしいボス駅（駅の名前と、どんなことが起きるか）' },
    { c: 's', h: '✨ スキル', items: SK_NORM().map((s) => [s.key, s.name]), w: 'ws', wl: '🆕 ほしいスキル' },
    { c: 'o', h: '🎮 モード', items: BS_MODES, w: 'wo', wl: '🆕 ほしいモード・遊び方' },
    { c: 'k', h: '👕 スキン（自分の見た目）', items: [], w: 'wk', wl: '🆕 ほしいスキン・着せかえ（例：スーツ・制服・着ぐるみ…）' },
  ];
  const bsCan = () => fbAllowed && !profile.bossPoll && ((profile.plays || 0) >= 5 || Object.keys(profile.bossSeen || {}).filter((k) => SW.BOSS[k]).length >= 2);
  function bsShow() { const on = bsCan() && !RP.active; $('bsAsk').classList.toggle('hidden', !on); if (on && !bsShow.told) { bsShow.told = 1; track('アンケート：ボス駅など：出した'); } }
  const bsPick = {}, bsName = {};
  function bsOpen() {
    $('bsList').innerHTML = bsCats().map((C) => {
      const its = C.items.slice().sort((a, b) => C.seen ? (C.seen[b[0]] ? 1 : 0) - (C.seen[a[0]] ? 1 : 0) : 0);
      return `<h4>${C.h}</h4>` + its.map(([k, n]) => { bsName[C.c + ':' + k] = n; return !C.seen || C.seen[k] ? `<div class="bsR" data-k="${C.c}:${k}"><span>${esc(n)}</span><button data-v="f">😆 楽しい</button><button data-v="m">😐 微妙</button></div>` : `<div class="bsR no"><span>${esc(n)}</span><small>まだ会っていない</small></div>`; }).join('')
        + `<label>${C.wl}<textarea id="bsT_${C.w}" maxlength="150" rows="2"></textarea></label>`;
    }).join('');
    $('bsList').querySelectorAll('.bsR[data-k] button').forEach((b) => b.addEventListener('click', () => {
      const k = b.parentNode.dataset.k, v = bsPick[k] === b.dataset.v ? '' : b.dataset.v; bsPick[k] = v;
      b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === v));
    }));
    $('bsE').textContent = ''; $('bsGo').disabled = false; $('bsBox').classList.remove('hidden'); track('アンケート：ボス駅など：開いた');
  }
  document.body.appendChild($('bsBox'));
  $('bsAsk').addEventListener('click', bsOpen);
  $('bsX').addEventListener('click', () => $('bsBox').classList.add('hidden'));
  $('bsGo').addEventListener('click', async () => {
    const f = Object.keys(bsPick).filter((k) => bsPick[k] === 'f'), m = Object.keys(bsPick).filter((k) => bsPick[k] === 'm');
    const W = {}; for (const w of ['w', 'ws', 'wo', 'wk']) W[w] = ($('bsT_' + w).value || '').trim().slice(0, 150);
    if (!f.length && !m.length && !Object.values(W).some(Boolean)) { $('bsE').textContent = 'どれか 1 つえらぶか、書いてね'; return; }
    $('bsGo').disabled = true; $('bsE').textContent = '送っています…';
    try {
      const F = await firebaseReady(); if (!F) throw new Error('オンラインにつながりません');
      await withTimeout(F.db.ref('suwaritai/bossv/' + F.uid).set(Object.assign({ f: f.join(','), m: m.join(','), p: Math.min(99999, profile.plays || 0), v: String(window.SW_VER || '').slice(0, 20), t: F.TS }, W)), 10000);
      profile.bossPoll = todayKey(); profile.nameTickets = ticketsLeft() + BS_GIFT; saveProfile();
      for (const k of f) track('アンケート：楽しい：' + bsName[k]);
      for (const k of m) track('アンケート：微妙：' + bsName[k]);
      track('アンケート：ボス駅など：答えた');
      $('bsBox').classList.add('hidden'); $('bsAsk').classList.add('hidden');
      addToast('🙏 ありがとう！ 🎫 名前ガチャチケットを ' + BS_GIFT + ' 枚プレゼント', 'good');
    } catch (e) { $('bsGo').disabled = false; $('bsE').textContent = '送れませんでした。電波のいいところで、もう一度押してね'; }
  });
  function rankName() {
    return validName(profile.name) ? String(profile.name).slice(0, 12) : '名無しの乗客';
  }
  // 「ROBIT」「開発」が入った名前は、決まりで開発者の端末しか書けない。断られたら名無しで書き直す
  let nameRefused = false;
  async function fbSet(ref, data) {
    try { await withTimeout(ref.set(data), 10000); nameRefused = false; return data.n; }
    catch (e) {
      if (!/ROBIT|開発/.test(data.n)) throw e;
      nameRefused = true;
      await withTimeout(ref.set(Object.assign({}, data, { n: '名無しの乗客' })), 10000);
      return '名無しの乗客';
    }
  }
  function nameNote(text) { const el = $('nameNote'); if (!el) return; el.textContent = text || ''; }
  // 名前を変えたら、もう載っている記録の名前も変える
  let nameSync = Promise.resolve();
  function syncName() {
    nameSync = nameSync.then(async () => {
      const name = rankName();
      try {
        if (DB && myId) {
          const ref = DB.doc('scores/' + myId);
          const snap = await withTimeout(ref.get(), 10000);
          const od = snap && snap.exists ? (typeof snap.data === 'function' ? snap.data() : snap.data) : null;
          if (od && od.name !== name) { await withTimeout(ref.set(Object.assign({}, od, { name })), 10000); nameNote('ランキングの名前も「' + name + '」に変えました'); }
          return;
        }
        if (!fbAllowed) return;
        const F = await firebaseReady(); if (!F) return;
        let changed = false, used = name;
        for (const path of ['suwaritai/best/' + F.uid, 'suwaritai/daily/' + todayKey() + '/' + F.uid, 'suwaritai/day/' + todayKey() + '/' + F.uid, 'suwaritai/week/' + weekKey() + '/' + F.uid]) {
          const ref = F.db.ref(path);
          const old = (await withTimeout(ref.get(), 10000)).val();
          if (old && old.n !== name) { used = await fbSet(ref, Object.assign({ n: name, s: old.s, ti: old.ti || '', t: F.TS }, old.v ? { v: old.v } : {})); changed = true; }
        }
        if (nameRefused) nameNote('「ROBIT」「開発」が入った名前はランキングでは使えません（名無しの乗客になります）');
        else if (changed) nameNote('ランキングの名前も「' + used + '」に変えました');
        else nameNote('');
      } catch (e) { nameNote('ランキングの名前を変えられませんでした（次に遊んだときにもう一度送ります）'); }
    });
  }
  // 1 件ずつ順番に書く（同じ場所への書きこみを重ねない）
  let submitting = Promise.resolve();
  // 遊び方のくせを送る（2026-11-15・本人：環状線に、実際のプレイヤーの名前と遊び方をまねた CPU を乗せるため。いちばん新しい 1 回分を上書き）
  async function styleSave(g, sc) {
    try {
      if (DB || !fbAllowed || g.multi || g.rookie || BAL2 || !['normal', 'daily', 'loop', 'hard', 'jiji'].includes(g.modeName) || (g.stats.stations || 0) < 2) return;
      const F = await firebaseReady(); if (!F) return;
      await withTimeout(F.db.ref('suwaritai/style/' + F.uid).set({ n: rankName(), s: Math.max(0, Math.min(30000, Math.round(sc.total))), y: SW.styleOf(g).slice(0, 200), m: g.modeName, t: F.TS }), 10000);
    } catch (e) { /* 送れなくても遊ぶのには困らない */ }
  }
  function submitScore(R) {
    if (BAL2) { $('rRank').textContent = '🧪 新バランスのお試し版なので、ランキングには載りません'; return; }
    if (R.rookie) {
      const left = profile.rookieOff ? 0 : ROOKIE_N - (profile.plays || 0);
      $('rRank').innerHTML = '🔰 見習い乗車なので、ランキングには載りません。' + (R.mode === 'rookie' ? '慣れたら「出発する」で本番へ！' : left > 0 ? 'あと ' + left + ' 回は見習い乗車。<br><button class="btn sub2" id="rookieOff" style="margin-top:6px;padding:6px 10px;width:auto">🚃 もう慣れた！次から本番にする</button>' : '次から本番！');
      const b = $('rookieOff'); if (b) b.onclick = () => { profile.rookieOff = true; saveProfile(); b.outerHTML = '<b>次から本番（ランキングに載ります）！</b>'; track('見習い乗車をやめた'); };
      return;
    }
    if (/^story:/.test(R.mode)) { $('rRank').textContent = '📖 ストーリーはランキングには載りません'; return; }
    if (R.mode === 'mikiwame') { const rec = REC && REC.done ? REC : null; REC = null; if (!DB && fbAllowed) submitMk(R, rec); return; }
    if (R.mode === 'ranked') { const rec = REC && REC.done ? REC : null; REC = null; if (!DB && fbAllowed) submitRanked(R, rec); return; } // 見極め線は自分のランキング（今週・歴代）
    const hid = R.mode === 'hard' || R.mode === 'jiji'; // 隠しモード（🔥 満員地獄・👴 敬老の日）：歴代だけのランキング
    if (hid && DB) return; // 隠しモードのランキングは遊ぶサイトだけ
    if (R.mode === 'classic' && DB) return; // 旧ダイヤのランキングは遊ぶサイトだけ
    if (R.mode !== 'normal' && R.mode !== 'daily' && R.mode !== 'classic' && !hid) return;
    if (!DB && !fbAllowed) return;
    if (DB && !myId) return;
    $('rRank').textContent = 'ランキングに記録中…';
    submitting = submitting.then(async () => {
      try {
        const rec = REC && REC.done ? REC : null; REC = null;
        const res = DB ? await submitClaude(R) : await submitFirebase(R);
        if (!DB) recUpload(R, res, rec);
        const rk = (x) => x ? (x.rank ? x.rank + '位' : '100位より下') : '-';
        const hk = res && (res.hard ? 'hard' : res.jiji ? 'jiji' : null);
        if (hk) { const h = res[hk]; if (state === 'result') { $('rRank').textContent = (hk === 'hard' ? '🔥 満員地獄' : '👴 敬老の日') + 'ランキング（歴代） ' + rankTxt(h) + (h.improved ? '（自己ベスト更新！）' : ''); showMiniBoard(hk); } claimGifts(); return; }
        const main = res && (R.mode === 'daily' ? res.daily : res.day);
        if (main && R === lastResult) { R.rk = { rank: main.rank, total: main.total }; setShareHref(); }
        if (state === 'result' && main) $('rRank').textContent = `🏆 ${R.mode === 'daily' ? '今日のダイヤ' : '今日'} ${rankTxt(main)}・今週 ${rk(res.week)}・歴代 ${rk(res.best)}${res.best && res.best.improved ? '（自己ベスト更新！）' : ''}` + (nameRefused ? '　※「ROBIT」「開発」が入った名前は使えないため、名無しの乗客で載せました' : '');
        else if (state === 'result') $('rRank').textContent = '';
        if (state === 'result' && main) showMiniBoard(R.mode === 'daily' ? 'daily' : R.mode === 'classic' || DB ? 'day' : 'nday');
        if (!DB) claimGifts();
        if (!DB && res) hardTip(res.week);
      } catch (e) {
        if (state === 'result') $('rRank').textContent = 'ランキングに記録できませんでした（記録はこの端末に残っています）';
      }
    });
  }
  // ---- 順位と人数：50 点ごとの人数（suwaritai/hist/{種類}/{日付など}/b{点数÷50}）で出す
  // 自分より上のかたまりの人数を足し、同じかたまりの中だけ実際に数える。分布は 1 時間ごとに作り直している（Actions の suwaritai-hist）
  const HIST_W = 50;
  const histB = (s) => 'b' + Math.floor(Math.max(0, s) / HIST_W);
  function histPath(parent) { const a = parent.split('/'); return 'suwaritai/hist/' + a[1] + '/' + (a[2] || 'all'); }
  async function histAdd(F, hp, b, d) { try { await withTimeout(F.db.ref(hp + '/' + b).transaction((v) => Math.max(0, (v || 0) + d)), 8000); } catch (e) { } }
  async function rankOf(F, parent, myS) {
    try {
      if (/\/mk\//.test(parent)) throw new Error('mk'); // 見極め線は点数の分布がないので、上の人を数える
      const hist = (await withTimeout(F.db.ref(histPath(parent)).get(), 8000)).val() || {};
      const myB = Math.floor(Math.max(0, myS) / HIST_W);
      let above = 0, total = 0;
      for (const k in hist) { const n = +hist[k] || 0, b = +k.slice(1); total += n; if (b > myB) above += n; }
      const top = (myB + 1) * HIST_W - 0.001;
      const inB = (await withTimeout(F.db.ref(parent).orderByChild('s').startAt(myS + 0.5).endAt(top).get(), 8000)).numChildren();
      const rank = above + inB + 1;
      return { rank, total: Math.max(total, rank) };
    } catch (e) {
      const above = (await withTimeout(F.db.ref(parent).orderByChild('s').startAt(myS + 0.5).limitToFirst(TOP_N).get(), 10000)).numChildren();
      return { rank: above < TOP_N ? above + 1 : null, total: null };
    }
  }
  const rankTxt = (x) => x && x.rank ? x.rank + '位' + (x.total ? '/' + x.total.toLocaleString() + '人（上位' + Math.max(1, Math.ceil(x.rank / x.total * 100)) + '%）' : '') : x ? '100位より下' : '-';
  // ランキングの記録に「どの版で出した点か」の印 v をつける（1 = 印なし＝2026-11-11 のアップデート前。ボス駅などを入れた版が 2）
  const SCORE_VER = 4; // 3：ボス駅の調整（2026-11-12）・4：1〜2 駅目の慣らし・座ったときの回復を大きく・座る／読み的中でスコア・落とし物を減らす（2026-11-16）
  const verTag = (x) => x && x.v >= SCORE_VER ? '<span class="vtag" title="いちばん新しい版（ボス駅の調整後）の記録">新</span>' : '';
  async function submitFirebase(R) {
    const F = await firebaseReady(); if (!F) return null;
    const dk = todayKey(), name = rankName();
    const put = async (path) => {
      const ref = F.db.ref(path);
      const old = (await withTimeout(ref.get(), 10000)).val();
      const better = !old || R.sc.total > old.s;
      if (better || old.n !== name) await fbSet(ref, Object.assign({ n: name, s: better ? R.sc.total : old.s, ti: better ? R.sc.title : old.ti, t: F.TS }, better ? { v: SCORE_VER } : old.v ? { v: old.v } : {}));
      const myS = better ? R.sc.total : old.s;
      const parent = path.slice(0, path.lastIndexOf('/'));
      // 点数の分布（50 点ごとの人数）を足し引きしておく（順位と人数を、全員分を読まずに出すため）
      const hp = histPath(parent);
      if (better) {
        const nb = histB(R.sc.total), ob = old ? histB(old.s) : null;
        if (ob !== nb) { await histAdd(F, hp, nb, 1); if (ob != null) await histAdd(F, hp, ob, -1); }
      }
      const rt = await rankOf(F, parent, myS);
      return { rank: rt.rank, total: rt.total, improved: better && !!old, mine: better };
    };
    if (R.mode === 'hard' || R.mode === 'jiji') return { [R.mode]: await put('suwaritai/' + R.mode + '/' + F.uid) }; // 隠しモード（🔥 満員地獄・👴 敬老の日）：歴代だけ（2026-11-14）
    // 🕰 旧ダイヤは前のたちっぱ線のランキング（best・day・week）を引きつぐ。🚃 新ダイヤ・今日のダイヤは新しいランキング（nbest・nday・nweek）（2026-11-16・本人）
    const pre = R.mode === 'classic' ? '' : 'n';
    const best = await put('suwaritai/' + pre + 'best/' + F.uid);
    const day = await put('suwaritai/' + pre + 'day/' + dk + '/' + F.uid);
    const week = await put('suwaritai/' + pre + 'week/' + weekKey() + '/' + F.uid);
    const daily = R.mode === 'daily' ? await put('suwaritai/daily/' + dk + '/' + F.uid) : null;
    return { best, day, week, daily, pre };
  }
  // ================================================================ ランク線（一人用のレート）
  // 今週の電車を RK_TRAINS 本用意する（週と番号で決まる＝みんな同じ電車）。遊び終わったら、同じ電車を走ったレートの近い人と点数で比べて、イロレートを上げ下げする
  // Firebase：suwaritai/rk/r/{シーズン}/{uid}＝レート、rk/s/{週}/{番号}/{uid}＝点数、rk/c/{週}/{番号}＝人数、rk/rp/{週}/{番号}/{uid}＝リプレイ
  const RK_TRAINS = 30, RK_START = 1500;
  // どの電車にするか：まだ走っていない電車で、ほかの人が 3〜300 人走っているものを優先（比べる相手がいるように）
  async function startRanked() {
    if (!fbAllowed || DB) { addToast('ランク線は遊ぶサイトのオンラインで遊べます', 'warn'); return; }
    const wk = weekKey();
    profile.rkPlayed = profile.rkPlayed && profile.rkPlayed.w === wk ? profile.rkPlayed : { w: wk, l: [] };
    let counts = {};
    try { const F = await firebaseReady(); if (F) counts = (await withTimeout(F.db.ref('suwaritai/rk/c/' + wk).get(), 8000)).val() || {}; } catch (e) { counts = {}; }
    const free = [...Array(RK_TRAINS).keys()].filter((i) => !profile.rkPlayed.l.includes(i));
    if (!free.length) { addToast('今週の電車は全部走りました！ 来週の月曜に新しい電車が来ます', 'warn'); return; }
    const good = free.filter((i) => (counts[i] || 0) >= 3 && (counts[i] || 0) <= 300);
    const pool = good.length ? good : free;
    const i = pool[Math.floor(Math.random() * pool.length)];
    profile.rkPlayed.l.push(i); saveProfile(); // 同じ電車で何回もやり直せないように、始めた時点で走ったことにする
    startGame('ranked:' + i);
  }
  async function submitRanked(R, rec) {
    $('rRank').textContent = 'レートを計算中…';
    try {
      const F = await firebaseReady(); if (!F) { $('rRank').textContent = ''; return; }
      const wk = R.rkWeek, i = R.rkTrain, season = rkSeason(), name = rankName(), score = R.sc.total;
      const myRef = F.db.ref('suwaritai/rk/r/' + season + '/' + F.uid);
      const me = (await withTimeout(myRef.get(), 10000)).val();
      const R0 = me ? me.r : RK_START, games = me ? me.g : 0;
      const sPath = 'suwaritai/rk/s/' + wk + '/' + i;
      const all = (await withTimeout(F.db.ref(sPath).orderByChild('r').startAt(R0 - 400).endAt(R0 + 400).get(), 10000)).val() || {};
      const opps = Object.entries(all).filter(([u]) => u !== F.uid).map(([u, v]) => ({ uid: u, s: v.s, r: v.r, n: v.n }))
        .sort((a, b) => Math.abs(a.r - R0) - Math.abs(b.r - R0)).slice(0, 10);
      // 人が足りないときは CPU で補う（いつも自分＋3 人以上で比べる）。CPU は同じ電車を実際に走らせた点数をもとに、弱・普通・強の 3 段
      if (opps.length < 3) {
        await new Promise((r) => setTimeout(r, 30));
        const base = rkCpuScore(rkSeed(wk, i));
        const cpus = [['CPU（弱）', 0.75, 1300], ['CPU（普通）', 1, 1500], ['CPU（強）', 1.3, 1700]].sort((a, b) => Math.abs(a[2] - R0) - Math.abs(b[2] - R0));
        for (const [n, k, r] of cpus.slice(0, 3 - opps.length)) opps.push({ uid: 'cpu', s: Math.round(base * k), r, n, cpu: true });
      }
      let delta = 0, held = false;
      if (opps.length) {
        const K = games < 10 ? 40 : 24;
        let sum = 0; for (const o of opps) { const E = 1 / (1 + Math.pow(10, (o.r - R0) / 400)); sum += (score > o.s ? 1 : score === o.s ? 0.5 : 0) - E; }
        delta = Math.round(K * sum / opps.length * Math.min(1, opps.length / 3));
        const hum = opps.filter((o) => !o.cpu);
        if (score > Math.max(...opps.map((o) => o.s)) * 1.6 + 400 && (hum.length >= 3 || score > 6000)) { held = true; delta = 0; } // ありえないほど高い点は保留
      }
      delta = Math.max(-60, Math.min(60, delta));
      const R1 = Math.max(0, R0 + delta);
      await withTimeout(F.db.ref(sPath + '/' + F.uid).set({ s: score, r: R0, n: name, t: F.TS }), 10000).catch(() => { });
      await withTimeout(myRef.set({ r: me ? R1 : Math.max(1440, Math.min(1560, R1)), n: name, g: games + 1, t: F.TS }), 10000);
      F.db.ref('suwaritai/rk/c/' + wk + '/' + i).transaction((v) => (v || 0) + 1).catch(() => { });
      profile.rk = { r: R1, s: season }; saveProfile();
      const place = opps.filter((o) => o.s > score).length + 1;
      const t0 = rkTier(R0), t1 = rkTier(R1);
      let txt = `🏅 レート ${R0} → <b>${R1}</b>（${delta >= 0 ? '+' : ''}${delta}）　${rkBadge(R1)}`;
      const nCpu = opps.filter((o) => o.cpu).length;
      txt += `<br>同じ電車の ${opps.length + 1} 人中 ${place} 位` + (nCpu ? `（うち CPU ${nCpu}）` : '');
      if (held) txt += '<br>⚠ 点数が高すぎるので、レートは保留にしました';
      if (t1[0] > t0[0]) { txt += `<br>🎉 段位が上がった！ ${t1[1]} ${t1[2]}`; sfx('clear'); showNudge(G, t1[1] + ' ランク線で「' + t1[2] + '」に昇格'); }
      if (state === 'result') { $('rRank').innerHTML = txt; }
      // リプレイを載せる（同じ電車の人がいつでも見られるように）
      if (rec && rec.done) { try { const d = await gz(JSON.stringify({ v: 1, seed: rec.seed, mode: 'normal', fr: rec.fr })); if (d.length < 900000) await withTimeout(F.db.ref('suwaritai/rk/rp/' + wk + '/' + i + '/' + F.uid).set({ n: name, s: score, d, t: F.TS }), 20000); } catch (e) { } }
      // 同じ電車のリプレイを、ボタンで切りかえて見られるように
      const list = [{ uid: F.uid, n: name, s: score }].concat(opps.filter((o) => !o.cpu).map((o) => ({ uid: o.uid, n: o.n, s: o.s }))).sort((a, b) => b.s - a.s);
      if (state === 'result') $('rRank').insertAdjacentHTML('beforeend', '<div class="rkOpp">' + [{ n: name, s: score, me: 1 }].concat(opps).sort((a, b) => b.s - a.s).map((o, k) => `<span class="${o.me ? 'me' : ''}">${k + 1}. ${o.cpu ? '🤖 ' + o.n : esc(dispName(o.n))} ${o.s}</span>`).join('') + '</div>');
      RK_LIST = { wk, i, list };
      if (state === 'result') $('rRank').insertAdjacentHTML('beforeend', `<br><button class="btn sub2" id="rkWatch" style="margin-top:6px">▶ 同じ電車のリプレイを見る（${list.length} 人）</button>`);
      const wb = $('rkWatch'); if (wb) wb.addEventListener('click', () => playReplayList(RK_LIST, 0));
      track('ランク線：結果（' + t1[2] + '）');
    } catch (e) { if (state === 'result') $('rRank').textContent = 'レートを記録できませんでした'; }
  }
  let RK_LIST = null;
  // CPU の点数：同じ電車（シード）を CPU に走らせる（毎回同じ結果になる）
  const rkCpuCache = {};
  function rkCpuScore(seed) {
    if (rkCpuCache[seed] != null) return rkCpuCache[seed];
    const g = SW.create({ seed, mode: 'normal', players: [{ name: 'CPU', cpu: true }] });
    for (let n = 0; !g.over && n < 15 * 60 * 15; n++) { SW.updateMulti(g, 1 / 15, [null]); for (const P of g.players) P.events.length = 0; }
    return (rkCpuCache[seed] = Math.max(100, SW.finalScoreOf(g, 0).total));
  }
  function playReplayList(L, k) {
    if (!L || !L.list.length) return;
    k = ((k % L.list.length) + L.list.length) % L.list.length;
    const x = L.list[k];
    playReplay('rk', x.uid, { path: 'suwaritai/rk/rp/' + L.wk + '/' + L.i + '/' + x.uid, list: L, k });
  }
  // 見極め線のランキング：suwaritai/mk/best・suwaritai/mk/week/{週}。人数が少ないうちは点数の分布は使わず、上の人を数える
  // 見極め線の殿堂入り（suwaritai/mk/hof/{週}）：ランキングを作り直したとき、その週の 1 位をお礼として残す。出すのはその週だけ（次の週からはまっさら）
  let mkHofCache = null;
  async function mkHof() {
    try {
      if (mkHofCache == null) { const F = await firebaseReady(); if (!F) return ''; mkHofCache = (await withTimeout(F.db.ref('suwaritai/mk/hof').get(), 8000)).val() || {}; }
      return Object.entries(mkHofCache).filter(([wk]) => wk === weekKey()).map(([wk, h]) => `<div class="rk hof"><span class="n">🏛</span><span class="nm">${nameHtml(dispName(h.n, h.uid))}${tagHtml(h.uid)}<div class="ttl">殿堂入り（${esc(wk.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/'))} の週）<br>${esc(h.why || '')}</div></span><span class="sc">${h.s}</span></div>`).join('');
    } catch (e) { return ''; }
  }
  async function submitMk(R, rec) {
    $('rRank').textContent = 'ランキングに記録中…';
    try {
      const F = await firebaseReady(); if (!F) { $('rRank').textContent = ''; return; }
      const name = rankName(), out = [], rpKinds = [];
      for (const [lab, path, kind, key] of [['今週', 'suwaritai/mk/week/' + weekKey(), 'mkweek', weekKey()], ['歴代', 'suwaritai/mk/best', 'mkbest', 'all']]) {
        const ref = F.db.ref(path + '/' + F.uid);
        const old = (await withTimeout(ref.get(), 10000)).val();
        const better = !old || R.sc.total > old.s;
        if (better || old.n !== name) await fbSet(ref, Object.assign({ n: name, s: better ? R.sc.total : old.s, ti: better ? R.sc.title : old.ti, t: F.TS }, better ? { v: SCORE_VER } : old.v ? { v: old.v } : {}));
        const myS = better ? R.sc.total : old.s;
        const above = (await withTimeout(F.db.ref(path).orderByChild('s').startAt(myS + 0.5).limitToFirst(TOP_N).get(), 10000)).numChildren();
        out.push(lab + ' ' + (above < TOP_N ? (above + 1) + '位' : '100位より下') + (better && old ? '（更新！）' : ''));
        if (better && above < RP_TOP) rpKinds.push([kind, key]); // 記録を更新して上位 10 位に入ったら、リプレイを載せる
      }
      if (state === 'result') $('rRank').textContent = '🏆 見極め線 ' + out.join('・');
      if (rpKinds.length) rpPut(R, rec, rpKinds);
    } catch (e) { if (state === 'result') $('rRank').textContent = 'ランキングに記録できませんでした'; }
  }
  async function submitClaude(R) {
    const ref = DB.doc('scores/' + myId);
    const snap = await withTimeout(ref.get(), 10000);
    const od = snap && snap.exists ? (typeof snap.data === 'function' ? snap.data() : snap.data) : null;
    const cur = Object.assign({ name: '', best: 0, title: '', dailyDate: '', dailyScore: 0, dailyTitle: '', dayDate: '', dayScore: 0, dayTitle: '', weekKey: '', weekScore: 0, weekTitle: '', plays: 0 }, od || {});
    const dk = todayKey(), wk = weekKey();
    const name = rankName();
    let improved = false;
    cur.name = name;
    if (R.sc.total > cur.best) { cur.best = R.sc.total; cur.title = R.sc.title; improved = true; }
    if (R.mode === 'daily' && (cur.dailyDate !== dk || R.sc.total > cur.dailyScore)) { cur.dailyDate = dk; cur.dailyScore = R.sc.total; cur.dailyTitle = R.sc.title; }
    if (cur.dayDate !== dk || R.sc.total > cur.dayScore) { cur.dayDate = dk; cur.dayScore = R.sc.total; cur.dayTitle = R.sc.title; }
    if (cur.weekKey !== wk || R.sc.total > cur.weekScore) { cur.weekKey = wk; cur.weekScore = R.sc.total; cur.weekTitle = R.sc.title; }
    cur.plays = (cur.plays || 0) + 1; cur.updated = Date.now();
    await withTimeout(ref.set(cur), 10000);
    const out = {};
    for (const tab of ['normal', 'day', 'week'].concat(R.mode === 'daily' ? ['daily'] : [])) {
      const b = await fetchBoard(tab);
      out[tab === 'normal' ? 'best' : tab] = b && b.mine ? { rank: b.mine.rank, total: b.total, improved: tab === 'normal' && improved } : null;
    }
    return out;
  }
  async function fetchClaude() {
    const snap = await withTimeout(DB.collection('scores').limit(1000).get(), 10000);
    return snap.docs.map(d => { const v = typeof d.data === 'function' ? d.data() : d.data; return Object.assign({ id: d.id }, v || {}); });
  }
  // 表に出す形 [{id, name, score, title}]
  // 表に出す形 { list:[{id, name, score, title}]（上位）, me:自分の id, mine:{rank, score, name, title} | null, total }
  const TOP_N = 100;
  // ---- 自分の点数のまわり（100 位より下のとき）：自分のすぐ上と下を NEAR_N 人ずつ読む（全員分は読まない）
  const NEAR_N = 5;
  // 並べた人に順位をつける：自分の順位 myRank をもとに、上下の人は 1 つずつずらす（同じ点数は同じ順位）
  function withRanks(list, myId, myRank) {
    const m = list.findIndex((x) => x.id === myId); if (m < 0) return null;
    let prev = null, prevRank = 0;
    return list.map((x, i) => {
      const r = typeof myRank === 'number' ? (x.score === list[m].score ? myRank : myRank + (i - m)) : x.id === myId ? myRank : null;
      const rank = x.score === prev ? prevRank : r; prev = x.score; prevRank = rank;
      return Object.assign({}, x, { rank });
    });
  }
  async function fetchNear(F, path, mine) {
    const ref = () => F.db.ref(path); // 問い合わせごとに作る
    const [up, down] = await Promise.all([
      withTimeout(ref().orderByChild('s').startAt(mine.score).limitToFirst(NEAR_N + 1).get(), 8000),
      withTimeout(ref().orderByChild('s').endAt(mine.score).limitToLast(NEAR_N + 1).get(), 8000),
    ]);
    const seen = new Set(), arr = [];
    for (const snap of [up, down]) snap.forEach((c) => { if (seen.has(c.key)) return; seen.add(c.key); const v = c.val() || {}; arr.push({ id: c.key, name: dispName(v.n, c.key), score: v.s || 0, title: v.ti, v: v.v || 1 }); });
    if (!seen.has(mine.id)) arr.push(mine);
    // 点数の高い順。同じ点数なら自分をいちばん上に（自分の順位＝同じ点数の人の順位）
    arr.sort((a, b) => b.score - a.score || (a.id === mine.id ? -1 : b.id === mine.id ? 1 : 0));
    const m = arr.findIndex((x) => x.id === mine.id);
    return withRanks(arr.slice(Math.max(0, m - NEAR_N), m + NEAR_N + 1), mine.id, mine.rank);
  }
  // ---- ランキングのごほうび（Actions の suwaritai-gifts が置く）：名前ガチャチケットと、先週 1 位の 👑
  let crownCache = null, giftChecked = false;
  async function fetchCrown(F) {
    if (crownCache) return crownCache;
    try { crownCache = (await withTimeout(F.db.ref('suwaritai/crown').get(), 8000)).val() || {}; } catch (e) { crownCache = {}; }
    return crownCache;
  }
  const crownOf = (b, id) => { const c = b && b.crown && b.crown[id]; return c && c.until >= todayKey() ? '<span class="crown" title="先週の今週ランキング 1 位">👑</span>' : ''; };
  // ---- 招待：来た人は 1 回遊び終わったら suwaritai/inv/r/{自分} に { by: 招待した人 } を書く（1 回だけ。自分で自分はだめ）→ チケット 3 枚
  //      招待した人は、自分が by になっている記録を数えて、まだもらっていない分だけ 1 人 2 枚（1 週間に 5 人まで）
  const INV_NEW = 3, INV_PER = 2, INV_WEEK = 5;
  function invBanner(title, text) {
    const bn = document.createElement('div'); bn.id = 'giftBanner';
    bn.innerHTML = `<b>${title}</b><span>${text}</span><div><button class="btn main" id="giftGo">🎲 名前ガチャを引く</button><button class="btn sub2" id="giftX">あとで</button></div>`;
    document.body.appendChild(bn); sfx('clear');
    $('giftX').addEventListener('click', () => bn.remove());
    $('giftGo').addEventListener('click', () => { bn.remove(); if (state === 'play') return; backTo = state === 'result' ? 'result' : 'title'; renderNameGacha(); show('namegacha'); });
  }
  // ---- 今週のランキング 30 位以内の人にだけ、満員地獄の隠しコマンドを教える（2026-11-14・本人。週に 1 回まで・開けた人には出さない）
  const HARD_TIP_RANK = 30;
  function hardTip(wk) {
    if (!wk || !wk.rank || wk.rank > HARD_TIP_RANK || profile.unlock.hard || profile.hardTip === weekKey()) return;
    profile.hardTip = weekKey(); saveProfile(); track('満員地獄のヒントを出した');
    let n = 0;
    const open = () => {
      if (state !== 'result') return;
      if (document.getElementById('giftBanner') && n++ < 30) { setTimeout(open, 1000); return; } // ごほうびのお知らせが出ていたら、閉じるのを待つ
      const bn = document.createElement('div'); bn.id = 'hardTip';
      bn.innerHTML = `<b>🤫 今週 ${wk.rank} 位のあなたにだけ</b><span>タイトル画面で <b class="cmd">↑↑↓↓←→←→BA</b>（スマホは 上上下下左右左右 の順にスワイプ）。隠しの「🔥 満員地獄モード」が開きます</span><div><button class="btn main" id="hardGo">タイトルへ</button><button class="btn sub2" id="hardX">とじる</button></div>`;
      document.body.appendChild(bn); sfx('clear');
      $('hardX').addEventListener('click', () => bn.remove());
      $('hardGo').addEventListener('click', () => { bn.remove(); track('満員地獄のヒントからタイトルへ'); titleScreen(); });
    };
    setTimeout(open, 1500);
  }
  async function invRedeem() {
    if (!profile.invBy || profile.invDone || DB || !fbAllowed) return;
    try {
      const F = await firebaseReady(); if (!F) return;
      if (F.uid === profile.invBy) { profile.invDone = 1; saveProfile(); return; } // 自分の招待リンクは数えない
      await withTimeout(F.db.ref('suwaritai/inv/r/' + F.uid).set({ by: profile.invBy, t: F.TS }), 10000);
      profile.invDone = 1; profile.nameTickets = ticketsLeft() + INV_NEW; saveProfile();
      track('招待で遊び終わった' + (profile.invBy === 'robit' ? '（作者の投稿）' : ''));
      invBanner('🎟 ようこそ！ 招待のお礼', '名前ガチャチケット 🎟×' + INV_NEW + ' をプレゼント！ あなたもシェアして友だちを呼ぶと、1 人ごとに 🎟×' + INV_PER);
    } catch (e) { profile.invDone = 1; saveProfile(); } // もう書いてあった（2 回目）など
  }
  let invChecked = false;
  async function invCheck() {
    if (invChecked || DB || !fbAllowed) return; invChecked = true;
    try {
      const F = await firebaseReady(); if (!F) return;
      const v = (await withTimeout(F.db.ref('suwaritai/inv/r').orderByChild('by').equalTo(F.uid).get(), 8000)).val() || {};
      const got = profile.invGot || [], wk = weekKey();
      if (!profile.invWk || profile.invWk.wk !== wk) profile.invWk = { wk, n: 0 };
      let n = 0;
      for (const uid of Object.keys(v)) { if (got.includes(uid) || uid === F.uid) continue; if (profile.invWk.n >= INV_WEEK) break; got.push(uid); profile.invWk.n++; n++; }
      if (!n) return;
      profile.invGot = got.slice(-500); profile.nameTickets = ticketsLeft() + n * INV_PER; saveProfile();
      track('招待のお礼を受け取った（' + n + '人）');
      invBanner('🎉 あなたのシェアから ' + n + ' 人が遊びに来ました！', 'お礼に名前ガチャチケット 🎟×' + n * INV_PER + '（1 週間に ' + INV_WEEK + ' 人まで）');
    } catch (e) { invChecked = false; }
  }
  async function claimGifts() {
    invCheck();
    if (giftChecked || DB || !fbAllowed) return; giftChecked = true;
    try {
      const F = await firebaseReady(); if (!F) return;
      const ref = F.db.ref('suwaritai/gifts/' + F.uid);
      const v = (await withTimeout(ref.get(), 8000)).val();
      if (!v || !(v.t > 0)) return;
      await withTimeout(ref.remove(), 8000); // 先に消す（消せなかったら受け取らない＝2 回もらえないように）
      profile.nameTickets = ticketsLeft() + Math.min(20, v.t); saveProfile();
      track('ランキングのごほうびを受け取った');
      const bn = document.createElement('div'); bn.id = 'giftBanner';
      bn.innerHTML = `<b>🎁 ${esc(v.msg || 'ランキングのお礼')}</b><span>名前ガチャチケット 🎟×${Math.min(20, v.t)} をプレゼント！ 遊んでくれてありがとう</span><div><button class="btn main" id="giftGo">🎲 名前ガチャを引く</button><button class="btn sub2" id="giftX">あとで</button></div>`;
      document.body.appendChild(bn);
      sfx('clear');
      $('giftX').addEventListener('click', () => bn.remove());
      $('giftGo').addEventListener('click', () => { bn.remove(); if (state === 'play') return; backTo = state === 'result' ? 'result' : 'title'; renderNameGacha(); show('namegacha'); });
    } catch (e) { giftChecked = false; }
  }
  async function fetchBoard(tab) {
    const dk = todayKey();
    if (DB) {
      tab = { nday: 'day', nweek: 'week', nbest: 'normal' }[tab] || tab; // Claude 版は前からのしくみのまま（新旧で分けない）
      if (/^mk/.test(tab) || tab === 'hard' || tab === 'jiji' || /^loop/.test(tab)) return { list: [], me: myId, mine: null, total: 0 }; // Claude 版では見極め線・満員地獄のランキングは記録しない
      const all = await fetchClaude();
      const wk = weekKey();
      const arr = (tab === 'daily' ? all.filter(x => x.dailyDate === dk && x.dailyScore > 0).map(x => ({ id: x.id, name: x.name, score: x.dailyScore, title: x.dailyTitle }))
        : tab === 'day' ? all.filter(x => x.dayDate === dk && x.dayScore > 0).map(x => ({ id: x.id, name: x.name, score: x.dayScore, title: x.dayTitle }))
        : tab === 'week' ? all.filter(x => x.weekKey === wk && x.weekScore > 0).map(x => ({ id: x.id, name: x.name, score: x.weekScore, title: x.weekTitle }))
        : all.filter(x => x.best > 0).map(x => ({ id: x.id, name: x.name, score: x.best, title: x.title }))).sort((a, b) => b.score - a.score);
      arr.forEach((x) => { x.name = dispName(x.name, x.id); });
      const i = arr.findIndex(x => x.id === myId);
      const near = i >= TOP_N ? withRanks(arr.slice(Math.max(0, i - NEAR_N), i + NEAR_N + 1), myId, i + 1) : null;
      return { list: arr.slice(0, TOP_N), me: myId, mine: i >= 0 ? Object.assign({ rank: i + 1 }, arr[i]) : null, total: arr.length, near };
    }
    const F = await firebaseReady(); if (!F) return null;
    const path = tab === 'hard' || tab === 'jiji' || tab === 'loop' ? 'suwaritai/' + tab : tab === 'loopd' ? 'suwaritai/loopd/' + dk : tab === 'mkweek' ? 'suwaritai/mk/week/' + weekKey() : tab === 'mkbest' ? 'suwaritai/mk/best' : tab === 'daily' ? 'suwaritai/daily/' + dk : tab === 'day' ? 'suwaritai/day/' + dk : tab === 'week' ? 'suwaritai/week/' + weekKey() : tab === 'nday' ? 'suwaritai/nday/' + dk : tab === 'nweek' ? 'suwaritai/nweek/' + weekKey() : tab === 'nbest' ? 'suwaritai/nbest' : 'suwaritai/best';
    const snap = await withTimeout(F.db.ref(path).orderByChild('s').limitToLast(TOP_N).get(), 10000);
    const arr = [];
    snap.forEach(c => { const v = c.val() || {}; arr.push({ id: c.key, name: dispName(v.n, c.key), score: v.s || 0, title: v.ti, v: v.v || 1 }); });
    arr.sort((a, b) => b.score - a.score);
    let mine = null, total = arr.length, near = null;
    const own = (await withTimeout(F.db.ref(path + '/' + F.uid).get(), 10000)).val();
    if (own) {
      const inTop = arr.findIndex((x) => x.id === F.uid);
      let rank = inTop >= 0 ? inTop + 1 : null; // 上位にいるときも順位を入れる（「あなたの順位へ」に出す）
      if (inTop < 0) { const rt = await rankOf(F, path, own.s); rank = rt.rank || '100+'; if (rt.total) total = rt.total; }
      mine = { id: F.uid, rank, score: own.s, name: dispName(own.n, F.uid), title: own.ti, v: own.v || 1 };
      if (inTop < 0) { try { near = await fetchNear(F, path, mine); } catch (e) { near = null; } }
    }
    if (arr.length >= TOP_N && total === arr.length && !/^mk/.test(tab)) {
      // 全員の人数は、点数の分布から数える（全員分は読まない）
      try { const h = (await withTimeout(F.db.ref(histPath(path)).get(), 8000)).val() || {}; let t = 0; for (const k in h) t += +h[k] || 0; total = t >= arr.length ? t : null; } catch (e) { total = null; }
    }
    const rp = await fetchRpInfo(F, tab).catch(() => null);
    const crown = await fetchCrown(F);
    claimGifts();
    return { list: arr, me: F.uid, mine, total, rp, near, crown };
  }
  // ランキングの画面（2026-11-15・本人：項目が増えて見づらい）：上に「どのランキング」をアイコンで横に並べ（横にすべる）、下にその中の「今日・今週・歴代」などを出す
  const RANK_MODES = [
    { k: 'tachi', ic: '🚃', l: 'たちっぱ線', subs: [['nday', '今日'], ['nweek', '今週'], ['nbest', '歴代']] },
    { k: 'old', ic: '🕰', l: '旧ダイヤ', subs: [['day', '今日'], ['week', '今週'], ['normal', '歴代']], off: !CLASSIC_HOME }, // 今はないモードはランキングにも出さない（2026-11-24・本人）
    { k: 'loop', ic: '🔄', l: '環状線', subs: [['loopd', '今日'], ['loop', '歴代']], off: !LOOP_HOME },
    { k: 'daily', ic: '📅', l: '今日のダイヤ', subs: [['daily', '']] },
    { k: 'mk', ic: '👀', l: '見極め線', subs: [['mkweek', '今週'], ['mkbest', '歴代']] },
    { k: 'rate', ic: '🏅', l: '対戦レート', subs: [['rkon', '']] },
    { k: 'coop', ic: '🤝', l: '共闘', subs: [['coop2', '2人'], ['coop3', '3人'], ['coop4', '4人']] },
    { k: 'games', ic: '🎬', l: 'みんなの試合', subs: [['games', '']] },
    { k: 'hard', ic: '🔥', l: '満員地獄', subs: [['hard', '']], need: 'hard' },
    { k: 'jiji', ic: '👴', l: '敬老の日', subs: [['jiji', '']], need: 'jiji' },
  ];
  const rankModeOf = (tab) => RANK_MODES.find((m) => m.subs.some((x) => x[0] === tab)) || RANK_MODES[0];
  function setRankTab(tab) {
    if (tab === 'rk') tab = 'rkon';
    if ((tab === 'hard' || tab === 'jiji') && !profile.unlock[tab]) tab = 'nday';
    if (!RANK_MODES.some((m) => !m.off && m.subs.some((x) => x[0] === tab))) tab = 'nday';
    rankTab = tab;
    const M = rankModeOf(tab), modes = RANK_MODES.filter((m) => !m.off && (!m.need || profile.unlock[m.need]));
    $('rankModes').innerHTML = modes.map((m) => `<button data-rm="${m.k}" class="${m === M ? 'on' : ''}"><i>${m.ic}</i>${m.l}</button>`).join('');
    $('rankPick').innerHTML = `<i>${M.ic}</i>${M.l}<b>種類をえらぶ ▾</b>`; // リストは開きっぱなし（2026-11-15・本人：切りかえるたびに開くのはめんどう。#rankPick は隠してある）
    $('rankSub').innerHTML = M.subs.length > 1 ? M.subs.map((x) => `<button data-rs="${x[0]}" class="${x[0] === tab ? 'on' : ''}">${x[1]}</button>`).join('') : '';
    loadRanking(tab);
  }
  $('rankPick').addEventListener('click', () => { const h = $('rankModes').classList.toggle('hidden'); $('rankPick').querySelector('b').textContent = h ? '種類をえらぶ ▾' : 'とじる ▴'; });
  $('rankModes').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; const M = RANK_MODES.find((m) => m.k === b.dataset.rm); if (M) setRankTab(M.subs[0][0]); });
  $('rankSub').addEventListener('click', (e) => { const b = e.target.closest('[data-rs]'); if (b) setRankTab(b.dataset.rs); });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  // 同じ点数は同じ順位にする
  function rankRows(b, limit) {
    let html = '', prev = null, rank = 0, meShown = false;
    b.list.slice(0, limit).forEach((x, i) => {
      if (x.score !== prev) { rank = i + 1; prev = x.score; }
      const me = x.id === b.me; if (me) meShown = true;
      const rp = b.rp && rank <= RP_TOP && b.rp.has[x.id] === x.score ? b.rp : null;
      html += `<div class="rk ${me ? 'me' : ''}"><span class="n">${rank}</span><span class="nm">${crownOf(b, x.id)}${nameHtml(x.name || '名無しの乗客')}${tagHtml(x.id)}${me ? ' <span class="pill">あなた</span>' : ''}<div class="ttl">${verTag(x)}${esc(x.title)}${rpStats(rp, x.id)}</div></span><span class="sc">${x.score}</span>${rp ? `<button class="rpb" data-rp="${esc(x.id)}" data-kind="${rp.kind}" title="リプレイを見る">▶</button>` : ''}</div>`;
    });
    if (b.mine && !meShown) {
      // 100 位より下：自分の点数のまわり（上と下の数人）を出す。結果画面の小さい表では上下 1 人ずつ
      const near = b.near && b.near.length ? b.near : [b.mine];
      const m = near.findIndex((x) => x.id === b.me), k = limit <= 5 ? 1 : NEAR_N;
      html += `<div class="rk" style="justify-content:center;color:var(--sub)">⋮ あなたのまわり ⋮</div>`;
      const inList = new Set(b.list.slice(0, limit).map((x) => x.id));
      near.slice(Math.max(0, m - k), m + k + 1).filter((x) => !inList.has(x.id)).forEach((x) => {
        const me = x.id === b.me;
        html += `<div class="rk ${me ? 'me' : ''}"><span class="n">${x.rank == null ? '-' : x.rank}</span><span class="nm">${crownOf(b, x.id)}${nameHtml(x.name || '名無しの乗客')}${tagHtml(x.id)}${me ? ' <span class="pill">あなた</span>' : ''}<div class="ttl">${verTag(x)}${esc(x.title)}</div></span><span class="sc">${x.score}</span></div>`;
      });
    }
    return html;
  }
  // 共闘ランキング（人数ごと）
  // ランク線のレートのランキング（今のシーズン）
  async function loadRk(listEl, tab) {
    const online = tab === 'rkon'; // rk：ひとり（ランク線）、rkon：オンライン対戦のレート
    try {
      if (DB) { $('rankNote').textContent = 'ランク線は遊ぶサイトで'; listEl.innerHTML = '<p class="small">Claude 版ではランク線は遊べません</p>'; return; }
      const F = await firebaseReady(); if (!F) throw new Error('none');
      const season = rkSeason();
      const snap = await withTimeout(F.db.ref('suwaritai/' + (online ? 'mm' : 'rk') + '/r/' + season).orderByChild('r').limitToLast(TOP_N).get(), 10000);
      if (rankTab !== tab) return;
      const arr = []; snap.forEach((c) => { const v = c.val() || {}; arr.push({ id: c.key, name: dispName(v.n, c.key), r: v.r || 0, g: v.g || 0 }); });
      arr.sort((a, b) => b.r - a.r);
      const rpi = online ? ((await withTimeout(F.db.ref('suwaritai/rpri/' + season).get(), 8000).catch(() => null))?.val() || {}) : {}; // 🏅 対戦レートの上位 10 人のレート戦のリプレイ（2026-11-14）
      if (rankTab !== tab) return;
      $('rankNote').textContent = (online ? '🌐 オンライン対戦のレート（レート戦）' : '🏅 ランク線のレート（ひとり）') + '・' + season.replace('-', '年') + '月のシーズン・' + arr.length + '人';
      let prev = null, rank = 0;
      listEl.innerHTML = arr.length ? arr.map((x, i) => { if (x.r !== prev) { rank = i + 1; prev = x.r; } const me = x.id === F.uid; return `<div class="rk ${me ? 'me' : ''}"><span class="n">${rank}</span><span class="nm">${nameHtml(x.name)}${tagHtml(x.id)}${me ? ' <span class="pill">あなた</span>' : ''}<div class="ttl">${rkBadge(x.r)}・${x.g} 回</div></span><span class="sc">${x.r}</span>${rpi[x.id] && rank <= RP_TOP ? `<button class="rpb" data-rpr="${esc(x.id)}" data-season="${season}" title="最近のレート戦のリプレイを見る">▶</button>` : ''}</div>`; }).join('') : '<p class="small">まだだれもいません。ランク線で一番乗りしよう！</p>';
    } catch (e) { $('rankNote').textContent = 'ランク線のランキングを読めませんでした'; }
  }
  async function loadCoop(tab, listEl) {
    const n = tab.slice(4);
    try {
      if (DB) { $('rankNote').textContent = '共闘ランキングは遊ぶサイトのオンラインで'; listEl.innerHTML = '<p class="small">Claude 版ではオンライン対戦ができないので、共闘ランキングはありません</p>'; return; }
      const F = await firebaseReady(); if (!F) throw new Error('none');
      const snap = await withTimeout(F.db.ref('suwaritai/coop/' + n).orderByChild('s').limitToLast(TOP_N).get(), 10000);
      if (rankTab !== tab) return;
      const arr = []; snap.forEach((c) => { const v = c.val() || {}; arr.push({ id: c.key, names: String(v.n || '').split('・'), score: v.s || 0, rv: v.rv || 0, rp: !!v.rp, mine: c.key.split('_').includes(F.uid) }); });
      arr.sort((a, b) => b.score - a.score);
      $('rankNote').textContent = '🤝 共闘ランキング（' + n + '人・歴代）・オンラインの「共闘」を CPU なしで遊ぶと載る';
      let prev = null, rank = 0;
      listEl.innerHTML = arr.length ? arr.map((x, i) => { if (x.score !== prev) { rank = i + 1; prev = x.score; } return `<div class="rk ${x.mine ? 'me' : ''}"><span class="n">${rank}</span><span class="nm">${x.names.map((m) => nameHtml(dispName(m))).join('<br>')}${x.mine ? ' <span class="pill">あなたのチーム</span>' : ''}<div class="ttl">復活 ${x.rv} 回</div></span><span class="sc">${x.score}</span>${x.rp && i < RP_TOP ? `<button class="rpb" data-rpc="${esc(x.id)}" data-n="${n}" title="リプレイを見る">▶</button>` : ''}</div>`; }).join('') : '<p class="small">まだだれもいません。友だちと一番乗りしよう！</p>';
    } catch (e) { $('rankNote').textContent = '共闘ランキングを読めませんでした'; }
  }
  async function loadRanking(tab) {
    const dk = todayKey();
    const listEl = $('rankList');
    const local = () => {
      const wk0 = new Date(weekKey() + 'T00:00:00').getTime(), today = new Date().toDateString();
      const h = (profile.history || []).filter(x => tab === 'daily' ? x.m === 'daily' && new Date(x.d).toDateString() === today : tab === 'hard' || tab === 'jiji' ? x.m === tab : (x.m === 'normal' || x.m === 'daily') && (tab === 'day' ? new Date(x.d).toDateString() === today : tab === 'week' ? x.d >= wk0 : true)).slice(0, 10);
      listEl.innerHTML = h.length ? h.map((x, i) => `<div class="rk"><span class="n">${i + 1}</span><span class="nm">${nameHtml(profile.name || 'あなた')}<div class="ttl">${esc(x.t)}・${new Date(x.d).toLocaleDateString()}</div></span><span class="sc">${x.s}</span></div>`).join('') : '<p class="small">まだ記録がありません</p>';
    };
    if (!DB && !fbAllowed) { $('rankNote').textContent = 'この端末の記録'; local(); return; }
    $('rankNote').textContent = '読み込み中…'; listEl.innerHTML = '';
    if (/^coop/.test(tab)) { loadCoop(tab, listEl); return; }
    if (tab === 'games') { loadGames(listEl); return; }
    if (tab === 'rk' || tab === 'rkon') { loadRk(listEl, tab); return; }
    try {
      const b = await fetchBoard(tab);
      if (!b) throw new Error('none');
      if (rankTab !== tab) return;
      const wk = weekKey().slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/');
      $('rankNote').textContent = ({ daily: '今日のダイヤ（' + dk + '）・全員同じ電車', nday: '🚃 たちっぱ線（新ダイヤ）・今日（' + dk + '）・毎日 0 時にリセット', nweek: '🚃 たちっぱ線（新ダイヤ）・今週（' + wk + '〜）・毎週月曜にリセット', nbest: '🚃 たちっぱ線（新ダイヤ）・歴代', day: '🕰 旧ダイヤ・今日（' + dk + '）', week: '🕰 旧ダイヤ・今週（' + wk + '〜）', normal: '🕰 旧ダイヤ・歴代（前のたちっぱ線の記録を引きつぎ）', mkweek: '👀 見極め線・今週（' + wk + '〜）', mkbest: '👀 見極め線・歴代', hard: '🔥 満員地獄・歴代（隠しモードを開けた人だけ）', jiji: '👴 敬老の日・歴代（隠しモードを開けた人だけ）' }[tab] || '歴代ランキング（みんなの自己ベスト）') + (b.total == null ? '・上位' + TOP_N + '人' : '・' + b.total + '人');
      listEl.innerHTML = b.list.length ? rankRows(b, TOP_N) : '<p class="small">まだだれもいません。一番乗りしよう！</p>';
      if (/^mk/.test(tab)) mkHof().then((h) => { if (h && rankTab === tab) listEl.insertAdjacentHTML('afterbegin', h); });
      // 自分が下のほうにいるときは「あなたの順位へ」ボタン（押すと自分の行まで動く）
      const meRow = listEl.querySelector('.rk.me');
      if (meRow && b.mine && (typeof b.mine.rank !== 'number' || b.mine.rank > 8)) {
        const jb = document.createElement('button'); jb.className = 'btn sub2 jumpMe'; jb.textContent = '⬇ あなたの順位へ（' + b.mine.rank + (typeof b.mine.rank === 'number' ? '位' : '') + '）';
        jb.addEventListener('click', () => { meRow.scrollIntoView({ block: 'center', behavior: 'smooth' }); track('ランキングで自分の順位へ'); });
        listEl.prepend(jb);
      }
    } catch (e) { $('rankNote').textContent = 'オンラインのランキングを読めませんでした。この端末の記録：'; local(); }
  }
  // 結果画面の小さい順位表（上位 5 人と自分）
  async function showMiniBoard(tab) {
    try {
      const b = await fetchBoard(tab);
      if (!b || state !== 'result' || !b.list.length) return;
      $('rMini').innerHTML = rankRows(b, 5);
      $('rMiniBox').classList.remove('hidden');
    } catch (e) { /* 出さない */ }
  }
  $('bRankR').addEventListener('click', () => { backTo = 'result'; show('rank'); setRankTab(lastResult && lastResult.mode === 'ranked' ? 'rkon' : lastResult && lastResult.mode === 'mikiwame' ? 'mkweek' : lastResult && (lastResult.mode === 'hard' || lastResult.mode === 'jiji') ? lastResult.mode : lastResult && lastResult.mode === 'daily' ? 'daily' : 'day'); track('結果からランキングを開いた'); });

  // ================================================================ リプレイ（ランキング上位 10 位）
  // 遊んでいるあいだ 0.2 秒ごとに様子（オンライン対戦と同じ形）を記録しておき、上位 10 位に入ったら gzip して Firebase に送る
  // suwaritai/rp/{種類}/{uid}：中身　rpi/{種類}/{uid}：目次（点数・日付）　rpv/{uid}：見られた数　rpl/{uid}/{見た人}：いいね
  const RP_TOP = 10, RP_MAXF = 6000; // 6000 コマ＝20 分まで
  const RP_KIND = { nday: 'nday', nweek: 'nweek', nbest: 'nbest', day: 'day', week: 'week', normal: 'best', daily: 'daily', mkweek: 'mkweek', mkbest: 'mkbest', hard: 'hard', jiji: 'jiji', loop: 'loop', loopd: 'loopd' };
  let REC = null;
  const RP = { active: false };
  function recStart(mode) {
    REC = null;
    if (mode === 'tutorial') return; // 自分のリプレイはどのモードでも残す（ランキングに載せるのは上位 10 位のときだけ）
    REC = { T: { k: 0, sentMax: G.nextId - 1, newIds: [] }, fr: [], acc: 1, ev: [], seed: G.seed, mode: mode === 'ranked' || mode === 'mikiwame' ? 'normal' : mode, mk: mode === 'mikiwame', done: false, ranked: mode === 'ranked' };
  }
  function recTick(g, dt) {
    if (!REC || REC.done) return;
    for (const e of g.events) REC.ev.push(e);
    REC.acc += dt;
    if (REC.acc < 0.2 && !g.over) return;
    REC.acc = 0; REC.T.k++;
    const snap = worldSnap(g, REC.T);
    let obs = 0; if (g.aim >= 0 && g.aim < SW.PID) { const q = SW.person(g, g.aim); if (q) obs = SW.observe(g, q); }
    snap.pl = [plArr(g, { pl: g.player, aim: g.aim, prompt: g.prompt, out: g.over, ghost: false, result: g.result, tricks: 0 }, obs)];
    snap.ev = REC.ev.slice(-40); REC.ev = [];
    REC.fr.push(snap);
    if (g.over || REC.fr.length >= RP_MAXF) REC.done = true;
  }
  async function gz(str) {
    const buf = await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    let bin = ''; const u = new Uint8Array(buf);
    for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function gunz(b64) {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  // 上位 10 位に入ったランキングの種類ぶんだけ送る（res は submitFirebase の結果）
  async function recUpload(R, res, rec) {
    if (!rec || !rec.done || !res) return;
    const pre = res.pre || '';
    const kinds = [[pre + 'best', res.best, 'all'], [pre + 'day', res.day, todayKey()], [pre + 'week', res.week, weekKey()], ['daily', res.daily, todayKey()], ['hard', res.hard, 'all'], ['jiji', res.jiji, 'all']]
      .filter(([, r]) => r && r.mine && r.rank != null && r.rank <= RP_TOP);
    if (!kinds.length) return;
    return rpPut(R, rec, kinds.map(([kind, , k]) => [kind, k]));
  }
  // リプレイを載せる（kinds は [種類, いつの分] の並び）
  async function rpPut(R, rec, kinds) {
    if (!rec || !rec.done || typeof CompressionStream === 'undefined') return;
    try {
      const F = await firebaseReady(); if (!F) return;
      const d = await gz(JSON.stringify(Object.assign({ v: 1, seed: rec.seed, mode: rec.mode, fr: rec.fr }, rec.mk ? { mk: 1 } : {})));
      if (d.length > 900000) return;
      const name = rankName();
      for (const [kind, k] of kinds) {
        await withTimeout(F.db.ref('suwaritai/rp/' + kind + '/' + F.uid).set({ n: name, s: R.sc.total, k, d, t: F.TS }), 20000);
        await withTimeout(F.db.ref('suwaritai/rpi/' + kind + '/' + F.uid).set({ n: name, s: R.sc.total, k, t: F.TS }), 10000);
      }
      if (state === 'result') addToast('🎬 上位 ' + RP_TOP + ' 位に入ったので、リプレイを載せました', 'good');
      track('リプレイを載せた');
    } catch (e) { /* 載せられなくても遊ぶのには困らない */ }
  }
  // ランキングの表に出す：リプレイがある行（目次と点数・日付が合う）と、見られた数・いいね
  async function fetchRpInfo(F, tab) {
    const kind = RP_KIND[tab]; if (!kind) return null;
    const key = kind === 'best' || kind === 'nbest' || kind === 'mkbest' || kind === 'hard' || kind === 'jiji' || kind === 'loop' ? 'all' : kind === 'week' || kind === 'nweek' || kind === 'mkweek' ? weekKey() : todayKey();
    const [idx, views, likes] = await Promise.all(['suwaritai/rpi/' + kind, 'suwaritai/rpv', 'suwaritai/rpl'].map((p) => withTimeout(F.db.ref(p).get(), 10000).then((s) => s.val() || {}).catch(() => ({}))));
    const out = { kind, has: {}, v: {}, l: {} };
    for (const uid in idx) if (idx[uid] && idx[uid].k === key) out.has[uid] = idx[uid].s;
    for (const uid in views) out.v[uid] = +views[uid] || 0;
    for (const uid in likes) out.l[uid] = Object.keys(likes[uid] || {}).length;
    return out;
  }
  const rpStats = (rp, id) => rp ? `<span class="rpst">👁 ${rp.v[id] || 0}　❤️ ${rp.l[id] || 0}</span>` : '';
  async function playReplay(kind, uid, opt) {
    opt = opt || {};
    const F = await firebaseReady().catch(() => null); if (!F) return;
    $('rankNote').textContent = 'リプレイを読み込み中…';
    let data = null, meta = null;
    try {
      meta = (await withTimeout(F.db.ref(opt.path || ('suwaritai/rp/' + kind + '/' + uid)).get(), 20000)).val();
      if (meta && meta.d) data = JSON.parse(await gunz(meta.d));
    } catch (e) { data = null; }
    if (!data || !data.fr || !data.fr.length) {
      $('rankNote').textContent = 'リプレイを読めませんでした';
      if (opt.list) addToast('この人のリプレイはまだありません（ほかの人を見てね）', 'warn');
      return;
    }
    // 見られた数（自分のは数えない）
    if (uid !== F.uid && kind !== 'game') F.db.ref('suwaritai/rpv/' + uid).transaction((v) => (v || 0) + 1).catch(() => { });
    track('リプレイを見た');
    rpBegin(data, { name: dispName(meta.n, uid), score: meta.s, uid, kind, me: F.uid, list: opt.list || null, k: opt.k || 0 });
    // いいね済みか
    if (kind === 'game') return;
    F.db.ref('suwaritai/rpl/' + uid + '/' + F.uid).get().then((s) => { RP.liked = !!s.val(); rpButtons(); }).catch(() => { });
    F.db.ref('suwaritai/rpl/' + uid).get().then((s) => { RP.likes = s.numChildren(); rpButtons(); }).catch(() => { });
  }
  // リプレイを始める（data：記録　o：だれの・何点か。own は自分の手もとのリプレイ）
  function rpBegin(data, o) {
    initAudio(); clearWorld();
    rpAvClear();
    G = data.mp ? SW.create({ seed: data.seed, mode: 'online', coop: !!data.mp.coop, players: data.mp.pl.map((p) => ({ name: p.n, cpu: false, stats: {} })) }) : SW.create({ seed: data.seed, mode: data.mode, mikiwame: !!data.mk });
    G.modeName = data.mk ? 'mikiwame' : data.mode;
    if (data.mp) SW.setCtx(G, data.mp.me);
    const looks = {};
    for (const f of data.fr) if (f.nw) Object.assign(looks, f.nw);
    Object.assign(RP, { active: true, nextI: -2, np: null, fr: data.fr, i: -1, t: 0, t0: data.fr[0].t, speed: 1, paused: false, ended: false, looks, uid: o.uid, kind: o.kind, name: o.name, score: o.score, obs: null, liked: false, likes: null, me: o.me, P: data.mp ? G.players[data.mp.me] : { pl: G.player, out: false, ghost: false, prompt: null, aim: -1, result: null, tricks: 0 }, mp: data.mp ? { me: data.mp.me, coop: !!data.mp.coop, sc: [], av: {} } : null, list: o.list || null, k: o.k || 0, own: !!o.own, data, dg: null });
    $('rpPrevP').classList.toggle('hidden', !RP.list || RP.list.list.length < 2); $('rpNextP').classList.toggle('hidden', !RP.list || RP.list.list.length < 2);
    if (RP.list) $('rpName').dataset.k = (RP.k + 1) + '/' + RP.list.list.length;
    G.player.yaw = 0; endT = 0; pendingResult = false; eyeH = 1.6;
    state = 'play'; show(null);
    $('hud').classList.remove('hidden'); $('touch').classList.add('hidden');
    hud.st = hud.sub = hud.prompt = hud.target = hud.buffs = ''; hud.stam = hud.karma = hud.toku = hud.wallet = hud.mind = -1;
    $('toasts').innerHTML = ''; $('pops').innerHTML = '';
    $('rpName').innerHTML = (RP.list ? `<small>${RP.k + 1}/${RP.list.list.length}</small> ` : '') + nameHtml(RP.name) + ` <b>${RP.score}</b>点`;
    $('rpBar').classList.remove('hidden'); $('rpEnd').classList.add('hidden'); document.body.classList.add('replay');
    $('mpBoard').classList.toggle('hidden', !RP.mp); MP.boardHtml = ''; $('rpWho').classList.toggle('hidden', !RP.mp); if (RP.mp) rpWhoText();
    $('rpLike').classList.toggle('hidden', !!o.own); $('rpLike2').classList.toggle('hidden', !!o.own); $('rpVid').classList.toggle('hidden', !o.own || !vidType()); $('rpClip').classList.toggle('hidden', !o.own || !vidType()); clipClose();
    $('rpBack').textContent = o.own ? 'もどる' : 'ランキングにもどる';
    rpButtons();
  }
  // ================================================================ 自分のリプレイ（手もとに残す）とダイジェスト動画
  // 遊び終わるたびに、その回の記録を残す（ランキングに載らなくても見られる）。前回の分はこの端末に 1 つだけ保存（suwaritai.myrp）
  let MYRP = null;
  const MYRP_KEY = BETA ? 'suwaritai.beta.myrp' : 'suwaritai.myrp';
  function myRpKeep(g) {
    if (!REC || REC.fr.length < 10 || !lastResult) { $('bMyRp').classList.add('hidden'); return; }
    REC.done = true;
    MYRP = { seed: REC.seed, mode: REC.mode, mk: REC.mk ? 1 : 0, fr: REC.fr, n: rankName(), s: lastResult.sc.total, m: lastResult.mode, rt: g.result && g.result.title ? (g.result.cause === 'clear' ? '🏁 ' : '💀 ') + g.result.title : '', at: Date.now() };
    $('bMyRp').classList.remove('hidden');
    if (typeof CompressionStream !== 'undefined') {
      const keep = MYRP;
      gz(JSON.stringify(keep)).then((d) => { if (MYRP !== keep) return; try { localStorage.setItem(MYRP_KEY, d); } catch (e) { try { localStorage.removeItem(MYRP_KEY); } catch (e2) { } } }).catch(() => { });
    }
  }
  async function myRpLoad() {
    if (MYRP) return MYRP;
    try { const d = localStorage.getItem(MYRP_KEY); if (d && typeof DecompressionStream !== 'undefined') MYRP = JSON.parse(await gunz(d)); } catch (e) { MYRP = null; }
    return MYRP;
  }
  async function playMyRp(from) {
    const d = await myRpLoad(); if (!d || !d.fr || !d.fr.length) { addToast('まだ自分のリプレイがありません（1 回遊ぶと見られます）', 'warn'); return false; }
    track('自分のリプレイを見た');
    rpBegin(d, { name: d.n || rankName(), score: d.s, uid: 'me', me: 'me', own: true });
    RP.from = from;
    return true;
  }
  // ---- 結果画面の「📣 シェアする」：文だけ／スコアカード／動画（おまかせ・自分で選ぶ）
  function smShow(sub) { $('smTop').classList.toggle('hidden', !!sub); $('smVidBox').classList.toggle('hidden', !sub); }
  $('bShare').addEventListener('click', () => {
    track('シェアするを開いた');
    $('smText').href = $('bShareX').href;
    const canVid = !!vidType(), hasRp = !!MYRP && !$('bMyRp').classList.contains('hidden');
    $('smVid').disabled = !canVid || !hasRp;
    $('smVidNote').textContent = !canVid ? 'この端末・ブラウザでは動画にできません' : !hasRp ? 'この回は動画にできません' : '';
    smShow(false); $('shareMenu').classList.remove('hidden');
  });
  $('smText').addEventListener('click', () => { $('bShareX').dispatchEvent(new Event('click')); track('シェア：文だけ'); $('shareMenu').classList.add('hidden'); });
  $('smCard').addEventListener('click', () => { track('シェア：スコアカード'); $('shareMenu').classList.add('hidden'); $('bShareImg').click(); });
  $('smVid').addEventListener('click', () => { track('シェア：動画'); smShow(true); });
  $('smBack').addEventListener('click', () => smShow(false));
  $('smClose').addEventListener('click', () => $('shareMenu').classList.add('hidden'));
  $('smAuto').addEventListener('click', async () => {
    $('shareMenu').classList.add('hidden');
    if (await playMyRp('result')) vrStart();
  });
  $('smClip').addEventListener('click', async () => {
    $('shareMenu').classList.add('hidden');
    if (await playMyRp('result')) { clipOpen(); addToast('✂ バーをドラッグして場面を探し、赤い [ ] で始まりと終わりを決めてね（最大 1 分）', 'good'); }
  });
  // ---- ダイジェスト動画（おまかせ）：いちばん大きな出来事の前後 14 秒を切らずに流して、最後に点数のカード。✂ 選ぶ：自分で場面を選ぶ（最大 1 分）
  // 3D の画面にスコアや見せ場の文字を重ねて、MediaRecorder で録る（ボタンを押したときだけ。ふだんは重くならない）
  let VR = null;
  const VIDEO_ON = false; // 🎬 動画にする機能は一旦お休み（2026-11-16・本人：「動画は一旦なしでいい。後で復活させるかも」）。true でボタンがもどる
  function vidType() {
    if (!VIDEO_ON) return null;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
    const ok = (t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } };
    const h264 = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1'].find(ok);
    if (h264) return { type: h264, x: true };
    if (ok('video/mp4') && !ok('video/webm')) return { type: 'video/mp4', x: true }; // Safari
    const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(ok);
    return webm ? { type: webm, x: false } : null;
  }
  // 出来事を「大きな」「面白い」「かなしい」に分けて点をつける（いちばん点の高いものを 1 つずつ選ぶ）
  const DG_SKIP = /徳が足りない|今日は「/;
  function dgKind(e) {
    if (e.type === 'bossResult') return e.ok ? ['big', 260] : ['sad', 200];
    if (e.type === 'points') return /撃退|KO|成敗|ぶっ飛|除霊|見破|退治|天誅/.test(e.text || '') ? ['fun', 80 + e.amount] : ['big', e.amount];
    if (e.type === 'rare') return ['fun', 300];
    if (e.type === 'crit') return ['fun', 140];
    if (e.type === 'counter') return ['fun', 110];
    if (e.type === 'speakerHit' || e.type === 'bagThrow') return ['fun', 70];
    if (e.type === 'sit') return ['big', 25];
    if (e.type === 'suriSteal' || e.type === 'thiefSteal') return ['sad', 220];
    if (e.type === 'mind' && e.amount <= -6) return ['sad', -e.amount * 8];
    if (e.type === 'karma' && e.amount >= 10) return ['sad', e.amount * 5];
    if (e.type === 'toast' && e.kind === 'bad' && !DG_SKIP.test(e.text || '')) return ['sad', 90];
    return null;
  }
  const DG_LABEL = { big: '😲 大きな出来事', fun: '🤣 面白い出来事', sad: '😢 かなしい出来事', end: '' };
  // おまかせ：いちばん大きな出来事を 1 つ選んで、その 8 秒前から 6 秒後までを切らずに流す（大きな出来事がなければ面白い・かなしい出来事から）
  function dgPlan(fr) {
    const T0 = fr[0].t, Te = fr[fr.length - 1].t, best = {};
    for (const f of fr) for (const e of f.ev || []) { const k = dgKind(e); if (k && (!best[k[0]] || k[1] > best[k[0]].sc)) best[k[0]] = { t: f.t, sc: k[1], kind: k[0] }; }
    const p = best.big || best.fun || best.sad;
    if (!p) return { wins: [[Math.max(T0, Te - 14), Te + 1, '🏁 さいご']] }; // 何もなかったときは最後の 14 秒
    return { wins: [[Math.max(T0, p.t - 8), Math.min(Te + 1, p.t + 6), p.kind === 'big' ? '😲 いちばんの見せ場' : DG_LABEL[p.kind]]] };
  }
  // 見せ場の外にいたら、次の見せ場の 3 秒前まで飛ぶ（なければ最後へ）。飛んだぶんの出来事は出さない
  function dgCut() {
    const now = RP.t0 + RP.t, w = RP.dg.wins;
    if (w.some((x) => now >= x[0] && now < x[1])) return false;
    const nx = w.find((x) => x[0] > now);
    RP.t = (nx ? nx[0] : RP.fr[RP.fr.length - 1].t) - RP.t0;
    if (VR) VR.cutAt = performance.now();
    return true;
  }
  function vrPop(e) {
    const t = e.type === 'toast' && e.kind !== 'info' && !DG_SKIP.test(e.text || '') ? e.text : e.type === 'mind' && e.amount <= -6 ? e.amount + ' 精神　' + (e.text || '') : e.type === 'sit' ? '🪑 座れた！' : e.type === 'points' && e.amount >= 10 ? '+' + e.amount + ' 徳　' + (e.text || '') : e.type === 'ko' ? '👊 KO！' : e.type === 'bossResult' ? (e.ok ? '🏆 ボス駅「' + e.name + '」クリア！' : '💀 ボス駅「' + e.name + '」失敗…') : '';
    if (t) VR.pops.push({ t, at: performance.now() });
  }
  function vrStart(range) {
    const vt = vidType(); if (!vt || !RP.active || !RP.own) return;
    track(range ? '場面を選んで動画を作った' : 'ダイジェスト動画を作った');
    clipClose();
    // 最初から、見せ場だけをつないで流す
    const keep = { fr: RP.fr, looks: RP.looks }; rpNewG();
    Object.assign(RP, { i: -1, t: 0, ended: false, paused: false, nextI: -2, np: null, speed: 1 }, keep); RP.P.out = false; RP.P.result = null; // 動画はいつも 1 倍（早送りなし）
    RP.dg = range ? { wins: [[range[0], range[1], '']] } : dgPlan(RP.fr);
    $('rpEnd').classList.add('hidden');
    const src = renderer.domElement, k = 960 / Math.max(src.width, src.height);
    const out = document.createElement('canvas'); out.width = Math.round(src.width * k / 2) * 2; out.height = Math.round(src.height * k / 2) * 2;
    const stream = out.captureStream(30);
    initAudio();
    let dest = null, keepS = null;
    if (AU.ctx && AU.master && AU.ctx.createMediaStreamDestination) {
      dest = AU.ctx.createMediaStreamDestination(); AU.master.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      if (AU.ctx.createConstantSource) { keepS = AU.ctx.createConstantSource(); keepS.offset.value = 0.0003; keepS.connect(dest); keepS.start(); } // 音が途切れて詰められないように
    }
    const chunks = [], mr = new MediaRecorder(stream, { mimeType: vt.type, videoBitsPerSecond: 2500000 });
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    VR = { mr, out, c: out.getContext('2d'), chunks, vt, dest, keepS, t0: performance.now(), endAt: 0, pops: [] };
    mr.start(500);
    { const Te = RP.fr[RP.fr.length - 1].t; VR.total = RP.dg.wins.reduce((a, x) => a + Math.max(0, Math.min(x[1], Te) - x[0]), 0) * 1000 + 3200; } // 見せ場の長さ＋最後のカード（だいたい）
    vrBusy('rec');
    $('rpVid').textContent = '■ 録画をやめる'; document.body.classList.add('vrec');
    addToast(range ? '🎬 選んだ場面を動画にしています' : '🎬 いちばん大きな出来事を動画にしています', 'good');
  }
  // 🎬 動画を作っているあいだの表示（2026-11-15・本人：アニメーションがなくて分かりにくい）。録画中は赤い点の点滅＋進み具合、止めたあとは「仕上げ中」のくるくる
  function vrBusy(st, pct) {
    const el = $('vrBusy'); if (!el) return;
    if (!st) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden'); el.classList.toggle('fin', st === 'fin');
    if (st === 'rec') { $('vrMsg').textContent = '🎬 動画を作成中…'; $('vrSub').textContent = '終わるまでこのまま待ってね（画面を閉じないで）'; $('vrPct').textContent = Math.round(pct || 0) + '%'; $('vrBarI').style.width = Math.round(pct || 0) + '%'; }
    else { $('vrMsg').textContent = '✨ 仕上げ中…'; $('vrSub').textContent = 'もうすぐできます'; $('vrPct').textContent = ''; }
  }
  function vrFrame() {
    const v = VR, c = v.c, W = v.out.width, H = v.out.height, now = performance.now();
    if (v.total) { const p = v.endAt ? 92 + 8 * Math.min(1, 1 - (v.endAt - now) / 3200) : Math.min(92, (now - v.t0) / v.total * 100); if (Math.abs(p - (v.lastP || -9)) >= 1) { v.lastP = p; vrBusy('rec', p); } }
    if (!RP.active) { vrStop(true); return; }
    c.drawImage(renderer.domElement, 0, 0, W, H);
    const fs = Math.round(Math.min(W, H) * 0.05), g = G;
    c.textAlign = 'left'; c.textBaseline = 'middle';
    // 上：ロゴ・駅・積んだ徳
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, 0, W, fs * 2.2);
    c.font = 'bold ' + fs + 'px ' + FONT; c.fillStyle = '#ffd447'; c.fillText('スワリタイ！', fs * 0.5, fs * 1.1);
    c.textAlign = 'right'; c.fillStyle = '#fff';
    const st = g ? SW.stationName(g, Math.min(g.station + (g.phase === 'travel' ? 1 : 0), SW.lastStation(g))) : '';
    c.fillText((st ? '🚃 ' + st + '　' : '') + '🙏 ' + (g ? g.player.earned : 0), W - fs * 0.5, fs * 1.1);
    // いまの場面の名前（大きな出来事・面白い出来事…）
    const cw = RP.dg && RP.dg.wins.find((x) => { const tn = RP.t0 + RP.t; return tn >= x[0] && tn < x[1]; });
    if (cw && cw[2] && !v.endAt) { const f3 = Math.round(fs * 0.85); c.font = 'bold ' + f3 + 'px ' + FONT; c.textAlign = 'left'; const tw = c.measureText(cw[2]).width; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(fs * 0.4, fs * 2.6, tw + fs * 0.8, f3 * 1.6); c.fillStyle = '#fff'; c.fillText(cw[2], fs * 0.8, fs * 2.6 + f3 * 0.8); }
    // カットのつなぎ目は一瞬だけ暗くする
    if (v.cutAt && now - v.cutAt < 300) { c.fillStyle = 'rgba(0,0,0,' + (0.85 * (1 - (now - v.cutAt) / 300)).toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
    // 見せ場の文字
    v.pops = v.endAt ? [] : v.pops.filter((p) => now - p.at < 2200); // 最後のカードでは見せ場の文字を消す
    v.pops.slice(-2).forEach((p, i, a) => { // 一度に 2 行まで。長い文字は小さくして画面に収める
      const y = H * 0.38 + (i - a.length + 1) * fs * 1.5, al = Math.min(1, (2200 - (now - p.at)) / 400);
      let pf = Math.round(fs * 1.15); c.font = 'bold ' + pf + 'px ' + FONT;
      const tw = c.measureText(p.t).width; if (tw > W * 0.92) { pf = Math.max(10, Math.floor(pf * W * 0.92 / tw)); }
      c.globalAlpha = al; c.textAlign = 'center'; c.font = 'bold ' + pf + 'px ' + FONT;
      c.lineWidth = fs * 0.25; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(p.t, W / 2, y); c.fillStyle = '#ffd447'; c.fillText(p.t, W / 2, y); c.globalAlpha = 1;
    });
    // 下：URL
    const f2 = Math.round(fs * 0.7); c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, H - f2 * 2, W, f2 * 2);
    c.textAlign = 'center'; c.font = 'bold ' + f2 + 'px ' + FONT; c.fillStyle = '#fff'; c.fillText('ブラウザで無料　robit-devworks.github.io/suwaritai　#スワリタイ', W / 2, H - f2);
    // はじめ（1.6 秒）と終わりのカード
    const card = (a, l1, l2, l3) => {
      c.globalAlpha = a; c.fillStyle = 'rgba(10,12,18,.82)'; c.fillRect(0, 0, W, H); c.textAlign = 'center';
      c.font = 'bold ' + Math.round(fs * 1.9) + 'px ' + FONT; c.fillStyle = '#ffd447'; c.fillText(l1, W / 2, H * 0.4);
      c.font = 'bold ' + Math.round(fs * 1.1) + 'px ' + FONT; c.fillStyle = '#fff'; c.fillText(l2, W / 2, H * 0.4 + fs * 2.4);
      c.font = 'bold ' + Math.round(fs * 0.85) + 'px ' + FONT; c.fillStyle = '#bfe7ff'; c.fillText(l3, W / 2, H * 0.4 + fs * 4.2); c.globalAlpha = 1;
    };
    const el = now - v.t0;
    if (el < 1600) card(Math.min(1, (1600 - el) / 400), 'スワリタイ！', (MODE_JA[RP.data.mk ? 'mikiwame' : RP.data.m || RP.data.mode] || '') + '　ダイジェスト', RP.name + '　' + RP.score + '点');
    if (v.endAt) card(Math.min(1, (now - (v.endAt - 3200)) / 500), RP.score + '点', RP.data.rt ? RP.data.rt : 'あなたは座れる？', RP.data.rt ? 'あなたは座れる？　#スワリタイ' : 'ブラウザで無料　#スワリタイ');
    if (!v.endAt && now - v.t0 > 72000) { v.endAt = now + 3200; RP.paused = true; } // 長くなりすぎたら最後のカードへ（1 分ちょっとまで）
    if (v.endAt && now >= v.endAt) vrStop(false);
  }
  function vrStop(cancel) {
    const v = VR; if (!v) return; VR = null;
    if (RP.dg) { RP.dg = null; RP.speed = 1; }
    $('rpVid').textContent = '📹 おまかせ'; document.body.classList.remove('vrec');
    vrBusy(cancel ? null : 'fin');
    v.mr.onstop = () => {
      vrBusy(null);
      if (v.dest) try { AU.master.disconnect(v.dest); } catch (e) { }
      if (v.keepS) try { v.keepS.stop(); v.keepS.disconnect(); } catch (e) { }
      if (cancel || !v.chunks.length) return;
      const blob = new Blob(v.chunks, { type: v.vt.type.split(';')[0] });
      vidShow(blob, 'suwaritai-digest.' + (/mp4/.test(v.vt.type) ? 'mp4' : 'webm'), v.vt.x);
    };
    try { v.mr.stop(); } catch (e) { }
    if (!cancel && RP.active) { RP.paused = true; rpButtons(); }
  }
  let vidUrl = null;
  function vidShow(blob, name, xOk) {
    if (vidUrl) URL.revokeObjectURL(vidUrl);
    vidUrl = URL.createObjectURL(blob);
    const file = new File([blob], name, { type: blob.type });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const R = { sc: { total: RP.score } };
    const text = 'スワリタイ！で ' + RP.score + '点のダイジェスト🚃\nあなたは座れる？\n\n▶ ブラウザですぐ遊べます（無料）\n' + shareUrl() + '\n\n#スワリタイ #バカゲー';
    $('vidBox').innerHTML = `<div class="card"><button class="vx" id="vidX2" title="とじる">✕</button><h3>📹 動画ができました</h3><video src="${vidUrl}" controls playsinline loop></video>
      <p class="small" style="margin:6px 0">${(blob.size / 1048576).toFixed(1)}MB${xOk ? '' : '・このブラウザでは WebM 形式なので、X に載せるときは Chrome / Edge / Safari がおすすめ'}</p>
      ${canShare ? '<button class="btn main" id="vidShare">📤 共有する（X など）</button>' : ''}
      <a class="btn ${canShare ? '' : 'main'}" id="vidSave" href="${vidUrl}" download="${name}" style="text-decoration:none">💾 保存する</a>
      <a class="btn" id="vidX" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}" style="text-decoration:none">𝕏 に投稿（保存した動画をつける）</a>
      <button class="btn sub2" id="vidClose">とじる</button></div>`;
    $('vidBox').classList.remove('hidden');
    if ($('vidShare')) $('vidShare').onclick = () => { navigator.share({ files: [file], text }).then(() => { track('ダイジェスト動画を共有した'); shareReward(); }).catch(() => { }); };
    $('vidSave').onclick = () => track('ダイジェスト動画を保存した');
    $('vidX').onclick = () => { track('ダイジェスト動画からXへ'); shareReward(); };
    $('vidBox').onclick = (e) => { if (e.target === $('vidBox')) $('vidClose').onclick(); }; // 外をタップしても閉じる
    $('vidX2').onclick = () => $('vidClose').onclick();
    $('vidClose').onclick = () => { $('vidBox').classList.add('hidden'); if (RP.active && RP.ended) { $('rpEnd').classList.remove('hidden'); $('rpEndT').innerHTML = nameHtml(RP.name) + ' のリプレイ　<b>' + RP.score + '</b>点'; } };
  }
  $('rpVid').addEventListener('click', () => { if (VR) { vrStop(true); addToast('録画をやめました', 'warn'); } else vrStart(); });
  // 場面を自分で選ぶ：1 回目で始まり、2 回目で終わり（最大 1 分。1 分たったら自動で終わり）
  const CLIP_MAX = 60;

  $('rpClip').addEventListener('click', () => { if (VR || !RP.active) return; if (RP.cb) clipClose(); else clipOpen(); });
  // ---- 再生バー：ドラッグで好きなところへ（記録はそのときの様子がまるごと入っているので、そのコマへ飛べる）
  const rpLen = () => RP.fr[RP.fr.length - 1].t - RP.t0;
  const fmtT = (x) => Math.floor(x / 60) + ':' + String(Math.floor(x % 60)).padStart(2, '0');
  function rpSeekTo(sec) {
    if (!RP.active || VR) return;
    const fr = RP.fr, want = RP.t0 + Math.max(0, Math.min(rpLen(), sec));
    let j = 0; while (j + 1 < fr.length && fr[j + 1].t <= want) j++;
    RP.i = j - 1; RP.t = fr[j].t - RP.t0; RP.nextI = -2; RP.np = null; RP.seekSkip = true; // 飛んだ先のコマは出来事（お知らせ・音）を出さない
    viewCut = 0; viewShowT = 0; // 窓の外の景色の演出は持ちこさない
    if (RP.ended) { RP.ended = false; $('rpEnd').classList.add('hidden'); }
    $('toasts').innerHTML = ''; $('pops').innerHTML = '';
  }
  function rpSeekUI() {
    if (!RP.fr) return;
    const L = rpLen() || 1, cur = Math.min(L, RP.t), f = (x) => Math.max(0, Math.min(100, x / L * 100)) + '%';
    $('rpProg').style.width = f(cur); $('rpHead').style.left = f(cur);
    let tx = fmtT(cur) + ' / ' + fmtT(L);
    if (RP.cb) {
      const a = RP.cb.a, b = RP.cb.b;
      $('rpHA').style.left = f(a); $('rpHB').style.left = f(b); $('rpClipR').style.left = f(a); $('rpClipR').style.width = Math.max(0, (b - a) / L * 100) + '%';
      const len = b - a; $('cbGo').textContent = '🎬 動画にする（' + Math.round(len) + '秒）'; $('cbGo').disabled = len < 1;
      $('cbNote').textContent = '赤い [ ] が動画にする範囲（' + fmtT(a) + '〜' + fmtT(b) + '・最大 1 分）。[ ] はドラッグでも動かせます';
      if (RP.cb.play && RP.t >= b) { RP.paused = true; RP.cb.play = false; rpButtons(); }
    }
    $('rpTime').textContent = tx;
  }
  (function seekDrag() {
    const el = $('rpSeek'); let drag = null;
    const secAt = (e) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * rpLen(); };
    el.addEventListener('pointerdown', (e) => {
      if (!RP.active || VR) return; e.preventDefault(); e.stopPropagation();
      drag = e.target.id === 'rpHA' ? 'a' : e.target.id === 'rpHB' ? 'b' : 'seek'; el.setPointerCapture(e.pointerId); move(e);
    });
    const move = (e) => {
      if (!drag) return; const t = secAt(e);
      if (drag === 'seek') rpSeekTo(t);
      else clipSet(drag, t);
      rpSeekUI();
    };
    el.addEventListener('pointermove', move);
    const up = () => { if (drag === 'seek') track('リプレイの再生バーを動かした'); drag = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  })();
  // ---- 動画にする範囲を選ぶ：開始と終了の [ ] を、ボタン（今の場所）かドラッグで決める
  function clipSet(k, t) {
    const L = rpLen(), c = RP.cb; if (!c) return;
    t = Math.max(0, Math.min(L, t));
    if (k === 'a') { c.a = t; if (c.b < c.a + 1) c.b = Math.min(L, c.a + 1); if (c.b - c.a > CLIP_MAX) c.b = c.a + CLIP_MAX; }
    else { c.b = t; if (c.b < c.a + 1) c.a = Math.max(0, c.b - 1); if (c.b - c.a > CLIP_MAX) c.a = c.b - CLIP_MAX; }
  }
  function clipOpen() {
    const L = rpLen(), a = Math.max(0, Math.min(RP.t, L - 1));
    RP.cb = { a, b: Math.min(L, a + 15), play: false };
    $('clipBox').classList.remove('hidden'); $('rpBar').classList.add('clip'); $('rpClip').classList.add('pulse'); $('rpClip').textContent = '✂ 選び中';
    if (!RP.paused) { RP.paused = true; rpButtons(); }
    rpSeekUI(); track('動画の範囲を選ぶを開いた');
  }
  function clipClose() { RP.cb = null; $('clipBox').classList.add('hidden'); $('rpBar').classList.remove('clip'); $('rpClip').classList.remove('pulse'); $('rpClip').textContent = '✂ 選ぶ'; }
  $('cbA').addEventListener('click', () => { clipSet('a', RP.t); rpSeekUI(); });
  $('cbB').addEventListener('click', () => { clipSet('b', RP.t); rpSeekUI(); });
  $('cbPlay').addEventListener('click', () => { if (!RP.cb) return; rpSeekTo(RP.cb.a); RP.cb.play = true; RP.paused = false; rpButtons(); });
  $('cbX').addEventListener('click', clipClose);
  $('cbGo').addEventListener('click', () => { const c = RP.cb; if (!c || c.b - c.a < 1) return; const r = [RP.t0 + c.a, RP.t0 + c.b]; clipClose(); vrStart(r); });
  // ---- 操作のバーをかくす／出す（画面を広く見たいとき）
  $('rpHide').addEventListener('click', () => { const m = !$('rpBar').classList.contains('mini'); $('rpBar').classList.toggle('mini', m); $('rpHide').textContent = m ? '▴ 出す' : '▾ かくす'; });
  $('bMyRp').addEventListener('click', () => playMyRp('result'));
  $('bMyRp2').addEventListener('click', () => playMyRp('rank'));
  $('bRookieOff').addEventListener('click', () => { profile.rookieOff = true; saveProfile(); track('見習い乗車をやめた（一時停止）'); startGame('normal'); }); // 見習い乗車（はじめの 3 回）をやめて本番へ
  $('mpMyRp').addEventListener('click', () => playMyRp('mpres'));
  function rpButtons() {
    $('rpPlay').textContent = RP.paused ? '▶' : '⏸';
    $('rpSpeed').textContent = RP.speed + '×';
    const self = RP.uid === RP.me || RP.own;
    for (const id of ['rpLike', 'rpLike2']) {
      const b = $(id); b.disabled = RP.liked || self;
      b.textContent = (RP.liked ? '❤️ いいね済み' : self ? '❤️ 自分のリプレイ' : '🤍 いいね') + (RP.likes != null ? ' ' + RP.likes : '');
    }
  }
  function rpTick(dt) {
    const g = G, fr = RP.fr;
    const cut = RP.dg && !RP.ended ? dgCut() : false;
    if (!RP.paused && !RP.ended && state === 'play' && !cut) RP.t += dt * RP.speed;
    const now = RP.t0 + RP.t;
    while (RP.i + 1 < fr.length && fr[RP.i + 1].t <= now) {
      RP.i++;
      const f = fr[RP.i], a = f.pl[RP.mp ? RP.mp.me : 0], b = g.player;
      applyWorld(g, f, RP.looks);
      if (RP.mp) { // オンラインの試合：ほかのプレイヤーも写す
        f.pl.forEach((x, j) => { const P = g.players[j]; if (!P || j === RP.mp.me) return; const q = P.pl; q._tx = x[0] / 100; q._tz = x[1] / 100; q.yaw = x[2] / 100; if (q._init == null || Math.hypot(q.x - q._tx, q.z - q._tz) > 1.5) { q.x = q._tx; q.z = q._tz; q._init = 1; } applyPl(g, P, x); });
        if (f.sc) RP.mp.sc = f.sc;
        if (f.co) { if (g.coop) { g.coopRev = f.co[0]; g.coopPen = f.co[1]; } g.players.forEach((P, j) => { P.down = !!(f.co[2] & (1 << j)); }); }
      }
      b._tx = a[0] / 100; b._tz = a[1] / 100; b._tyaw = a[2] / 100; b._tpitch = a[3] / 100;
      applyPl(g, RP.P, a);
      g.aim = RP.P.aim; g.prompt = RP.P.prompt; RP.obs = a[27] || null;
      if (RP.speed <= 2 && !cut && !RP.seekSkip) for (const e of f.ev || []) g.events.push(e);
      if (VR && !cut) for (const e of f.ev || []) vrPop(e);
      RP.seekSkip = false;
    }
    // なめらかに動かす：今のコマ（i）と次のコマ（i+1）のあいだを、時間でまっすぐつなぐ（0.2 秒ごとの記録でもカクカクしない）
    if (RP.nextI !== RP.i) { RP.nextI = RP.i; rpPrepNext(g); }
    const f0 = fr[RP.i], f1 = fr[RP.i + 1];
    const al = f0 && f1 && f1.t > f0.t ? Math.max(0, Math.min(1, (now - f0.t) / (f1.t - f0.t))) : 1;
    const lerpA = (x, y) => { let d = y - x; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return x + d * al; };
    for (const p of g.people) {
      if (p._tx == null) continue;
      const bx = p._nx != null ? p._nx : p._tx, bz = p._nz != null ? p._nz : p._tz, br = p._nry != null ? p._nry : p._try;
      const nx = p._tx + (bx - p._tx) * al, nz = p._tz + (bz - p._tz) * al;
      const d = Math.hypot(nx - p.x, nz - p.z);
      if (d > 1.5) { p.x = nx; p.z = nz; } // ワープ（乗ってきた・座った）はそのまま
      else { if (d > 0.002 && p.state !== 'seated') p.walkPhase += d * 18; p.x = nx; p.z = nz; }
      p.ry = lerpA(p._try, br);
      if (p.bubble) p.bubbleT = 1;
    }
    const b = g.player;
    if (b._tx != null) {
      const n = RP.np;
      b.x = n ? b._tx + (n[0] - b._tx) * al : b._tx; b.z = n ? b._tz + (n[1] - b._tz) * al : b._tz;
      b.yaw = n ? lerpA(b._tyaw, n[2]) : b._tyaw; b.pitch = n ? b._tpitch + (n[3] - b._tpitch) * al : b._tpitch;
    }
    b.punchAnim = Math.max(0, b.punchAnim - dt);
    if (RP.mp) { const k = Math.min(1, dt * 9); g.players.forEach((P, j) => { if (j === RP.mp.me || P.pl._tx == null) return; P.pl.x += (P.pl._tx - P.pl.x) * k; P.pl.z += (P.pl._tz - P.pl.z) * k; P.pl.punchAnim = Math.max(0, P.pl.punchAnim - dt); }); }
    rpSeekUI();
    if (!RP.ended && RP.i >= fr.length - 1) {
      RP.ended = true;
      if (VR) { VR.endAt = performance.now() + 3200; return; } // 動画のときは最後のカードを出してから止める
      setTimeout(() => { if (RP.active && RP.ended) { $('rpEnd').classList.remove('hidden'); $('rpEndT').innerHTML = nameHtml(RP.name) + ' のリプレイ　<b>' + RP.score + '</b>点'; rpButtons(); } }, 1500);
    }
  }
  // 次のコマの場所を、乗客ごとに覚えておく（座っている人は座席の場所）
  function rpPrepNext(g) {
    const f1 = RP.fr[RP.i + 1];
    for (const p of g.people) { p._nx = p._nz = p._nry = null; }
    RP.np = null;
    if (!f1) return;
    const map = new Map(g.people.map((p) => [p.id, p]));
    for (const a of f1.pe || []) {
      const p = map.get(a[0]); if (!p) continue;
      if (STC[a[4]] === 'seated' && a[5] >= 0 && g.seats[a[5]]) { p._nx = g.seats[a[5]].x; p._nz = g.seats[a[5]].z; }
      else { p._nx = a[1] / 100; p._nz = a[2] / 100; }
      p._nry = a[3] / 100;
      // 座る・立つ・乗り降りの切りかわりは、まっすぐつながない
      if (STC[a[4]] !== p.state && (STC[a[4]] === 'seated' || p.state === 'seated')) { p._nx = p._nz = p._nry = null; }
    }
    const a = f1.pl && f1.pl[RP.mp ? RP.mp.me : 0];
    if (a && a[4] === g.player.seat) RP.np = [a[0] / 100, a[1] / 100, a[2] / 100, a[3] / 100];
  }
  function rpStop(toRank) {
    if (VR) vrStop(true);
    const own = RP.own, from = RP.from;
    rpAvClear(); RP.mp = null;
    RP.active = false; RP.fr = null; RP.dg = null; RP.own = false;
    $('rpBar').classList.add('hidden'); $('rpEnd').classList.add('hidden');
    titleScreen();
    if (own) { if (from === 'mpres') { state = 'result'; backTo = 'mpres'; show('mpres'); return; } if (from === 'result' && lastResult) { state = 'result'; backTo = 'title'; show('result'); } else if (from === 'rank') { backTo = 'title'; show('rank'); setRankTab(rankTab); } return; }
    if (toRank) { backTo = 'title'; show('rank'); setRankTab(rankTab); }
  }
  $('rpPlay').addEventListener('click', () => { RP.paused = !RP.paused; rpButtons(); });
  // 同じ電車のリプレイ（ランク線）：見る人を切りかえる
  $('rpPrevP').addEventListener('click', () => { if (RP.list) playReplayList(RP.list, RP.k - 1); });
  $('rpNextP').addEventListener('click', () => { if (RP.list) playReplayList(RP.list, RP.k + 1); });
  for (const id of ['rpTpv', 'spTpv']) $(id).addEventListener('click', () => setTpv(!TPV));
  for (const id of ['rpTpv', 'spTpv']) $(id).textContent = profile.tpv ? '👁 1人称' : '🎥 3人称'; // TPV はこのあとで宣言するので profile を見る
  $('rpSpeed').addEventListener('click', () => { RP.speed = RP.speed >= 4 ? 1 : RP.speed * 2; rpButtons(); });
  $('rpClose').addEventListener('click', () => rpStop(true));
  // オンラインの試合のリプレイ：見る人（視点）を切りかえる（記録した人の出来事のお知らせだけは、その人のまま）
  function rpWhoText() { const P = G && RP.mp && G.players[RP.mp.me]; if (P) $('rpWho').innerHTML = '👤 <i style="background:' + MPCOL[RP.mp.me] + '"></i>' + esc(P.name.slice(0, 8)); }
  $('rpWho').addEventListener('click', () => { if (RP.mp && G) { rpWhoSet((RP.mp.me + 1) % G.players.length); track('オンラインのリプレイで視点を切りかえた'); } });
  function rpWhoSet(who) {
    if (!RP.mp || !G) return;
    RP.mp.me = who;
    SW.setCtx(G, RP.mp.me); RP.P = G.players[RP.mp.me];
    const f = RP.fr[Math.max(0, RP.i)], a = f && f.pl[RP.mp.me], b = G.player;
    if (a) { b._tx = b.x = a[0] / 100; b._tz = b.z = a[1] / 100; b._tyaw = b.yaw = a[2] / 100; b._tpitch = a[3] / 100; applyPl(G, RP.P, a); }
    RP.np = null; RP.nextI = -2; camYaw = null; rpWhoText(); hud.st = hud.sub = ''; hud.stam = hud.karma = hud.toku = hud.wallet = hud.mind = -1;
  }
  // 🎥 キルカメラ（2026-11-15・本人）：倒された（トドメを刺された）とき、結果画面から、やられる 10 秒前〜3 秒後を相手の視点で見られる
  async function killCam() {
    const kc = MP.lastKc; if (!kc) return;
    if (!(await playMyRp('mpres'))) return;
    track('キルカメラを見た');
    RP.dg = { wins: [[Math.max(RP.t0, kc.t - 10), kc.t + 3, '🎥 キルカメラ']] }; // やられる 10 秒前から 3 秒後までだけ流す（2026-11-15・本人：前は最後まで全部流れていた。dgCut が外を飛ばす）
    rpSeekTo(Math.max(0, kc.t - 10 - RP.t0));
    if (RP.mp && kc.by >= 0 && kc.by < G.players.length) rpWhoSet(kc.by);
    addToast('🎥 キルカメラ：' + kc.name + ' の視点（「👤」で切りかえ）', 'warn');
  }
  $('mpKc').addEventListener('click', killCam);
  function rpAvClear() { const av = RP.mp && RP.mp.av; if (av) for (const k in av) { scene.remove(av[k].H.root); if (av[k].tag) scene.remove(av[k].tag); if (av[k].HD) scene.remove(av[k].HD.root); } if (RP.mp) RP.mp.av = {}; $('mpBoard').classList.add('hidden'); }
  $('rpBack').addEventListener('click', () => rpStop(true));
  // リプレイを最初からやり直すための、まっさらな世界（オンラインの試合なら、プレイヤーも作る）
  function rpNewG() {
    const d = RP.data, dm = d && d.mp; rpAvClear(); clearWorld();
    G = dm ? SW.create({ seed: d.seed, mode: 'online', coop: !!dm.coop, players: dm.pl.map((p) => ({ name: p.n, cpu: false, stats: {} })) }) : SW.create({ seed: d.seed, mode: d.mode, mikiwame: !!d.mk });
    G.modeName = d.mk ? 'mikiwame' : d.mode;
    if (dm) { SW.setCtx(G, RP.mp.me); RP.P = G.players[RP.mp.me]; $('mpBoard').classList.remove('hidden'); } else RP.P.pl = G.player;
  }
  $('rpAgain').addEventListener('click', () => { const keep = { fr: RP.fr, looks: RP.looks }; rpNewG(); Object.assign(RP, { i: -1, t: 0, ended: false, paused: false, nextI: -2, np: null }, keep); RP.P.out = false; RP.P.result = null; $('rpEnd').classList.add('hidden'); });
  for (const id of ['rpLike', 'rpLike2']) $(id).addEventListener('click', async () => {
    if (RP.liked || RP.uid === RP.me) return;
    RP.liked = true; RP.likes = (RP.likes || 0) + 1; rpButtons(); sfx('combo');
    try { const F = await firebaseReady(); await withTimeout(F.db.ref('suwaritai/rpl/' + RP.uid + '/' + F.uid).set(true), 10000); track('リプレイにいいね'); } catch (e) { }
  });
  $('rankList').addEventListener('click', (e) => {
    const q = e.target.closest('[data-rpr]'); if (q) { playReplay('rate', q.dataset.rpr, { path: 'suwaritai/rpr/' + q.dataset.season + '/' + q.dataset.rpr }); return; }
    const f = e.target.closest('[data-rpf]'); if (f) { track('みんなの試合を見た'); playReplay('game', 'rpf' + f.dataset.rpf, { path: 'suwaritai/rpf/' + f.dataset.rpf }); return; }
    const c = e.target.closest('[data-rpc]'); if (c) { playReplay('coop', c.dataset.rpc, { path: 'suwaritai/rpc/' + c.dataset.n + '/' + c.dataset.rpc }); return; }
    const b = e.target.closest('[data-rp]'); if (!b) return;
    playReplay(b.dataset.kind, b.dataset.rp);
  });

  // ================================================================ オンライン対戦（β・フレンド戦）
  // 部屋を作った人（ホスト）の端末がゲームを進め、ほかの人は操作を送って、様子（スナップショット）を受け取る。
  // 通信は Firebase（suwaritai/rooms/合言葉）。?online=local をつけると、同じブラウザの別タブどうしでつながる（試す用）
  const NET_LOCAL = /[?&]online=local\b/.test(location.search);
  const MPCOL = ['#e85d75', '#3d8bfd', '#2fbf71', '#f2a33a'];
  const CPU_NAMES = ['CPUのたなか', 'CPUのすずき', 'CPUのさとう', 'CPUのやまだ'];
  const roomP = (c) => 'suwaritai/rooms/' + c;
  let NET = null;
  function localNet(memOnly) {
    const ch = memOnly ? { postMessage() { } } : new BroadcastChannel('suwaritai-net');
    let store = {};
    const subs = [], disc = [];
    let uid = memOnly ? 'me' : null; if (!memOnly) try { uid = sessionStorage.getItem('sw-uid'); } catch (e) { }
    if (!uid) { uid = 'L' + Math.random().toString(36).slice(2, 8); try { sessionStorage.setItem('sw-uid', uid); } catch (e) { } }
    const segs = (p) => p.split('/').filter(Boolean);
    const clone = (v) => v == null ? null : JSON.parse(JSON.stringify(v));
    const getP = (p) => { const v = segs(p).reduce((o, k) => o == null ? undefined : o[k], store); return v === undefined ? null : v; };
    const setP = (p, v) => {
      const ks = segs(p); if (!ks.length) { store = v || {}; return; }
      let o = store; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
      if (v == null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = clone(v);
    };
    const notify = (p) => { for (const s of subs.slice()) if (s.path.startsWith(p) || p.startsWith(s.path)) s.cb(clone(getP(s.path))); };
    const ts = (v) => { if (v && typeof v === 'object') { if (v['.sv']) return Date.now(); const o = Array.isArray(v) ? [] : {}; for (const k in v) o[k] = ts(v[k]); return o; } return v; };
    const apply = (op, p, v) => { if (op === 'set') setP(p, v); else if (op === 'update') { for (const k in v) setP(p + '/' + k, v[k]); } else setP(p, null); notify(p); };
    ch.onmessage = (e) => { const m = e.data; if (m.t === 'op') apply(m.op, m.p, m.v); else if (m.t === 'hello') ch.postMessage({ t: 'store', s: store }); else if (m.t === 'store' && !Object.keys(store).length && m.s) { store = m.s; notify(''); } };
    ch.postMessage({ t: 'hello' });
    const discSet = {};
    window.addEventListener('pagehide', () => { for (const p of disc) ch.postMessage({ t: 'op', op: 'remove', p }); for (const p in discSet) ch.postMessage({ t: 'op', op: 'set', p, v: discSet[p] }); });
    const write = (op, p, v) => { v = ts(v); apply(op, p, v); ch.postMessage({ t: 'op', op, p, v }); return Promise.resolve(); };
    return {
      uid, TS: { '.sv': 'timestamp' },
      get: (p) => Promise.resolve(clone(getP(p))),
      set: (p, v) => write('set', p, v), update: (p, v) => write('update', p, v), remove: (p) => write('remove', p),
      on: (p, cb) => { const s = { path: p, cb }; subs.push(s); setTimeout(() => cb(clone(getP(p)))); return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); }; },
      onDisconnectRemove: (p) => { disc.push(p); },
      onDisconnectSet: (p, v) => { discSet[p] = ts(v); return Promise.resolve(); }, onDisconnectCancel: (p) => { delete discSet[p]; return Promise.resolve(); },
    };
  }
  async function fbNet() {
    const F = await firebaseReady(); if (!F) throw new Error('オンラインが使えない環境です');
    const db = F.db;
    return {
      uid: F.uid, TS: F.TS,
      get: async (p) => (await withTimeout(db.ref(p).get(), 10000)).val(),
      set: (p, v) => withTimeout(db.ref(p).set(v), 10000), update: (p, v) => withTimeout(db.ref(p).update(v), 10000), remove: (p) => db.ref(p).remove(),
      on: (p, cb) => { const r = db.ref(p); const h = (s) => cb(s.val()); r.on('value', h); return () => r.off('value', h); },
      onDisconnectRemove: (p) => { try { db.ref(p).onDisconnect().remove(); } catch (e) { } },
      onDisconnectSet: (p, v) => db.ref(p).onDisconnect().set(v), onDisconnectCancel: (p) => db.ref(p).onDisconnect().cancel(),
    };
  }
  let netWait = null, MEMNET = null, cpuNet = false; // cpuNet：CPU 戦のあいだ（MP より先に読まれるので、MP.cpuMode ではなくこちらを見る）
  function net() {
    if (cpuNet) return Promise.resolve(MEMNET || (MEMNET = localNet(true))); // CPU 戦：通信しない（この端末のメモリの中だけで部屋を作る）
    if (!netWait) netWait = NET_LOCAL ? new Promise((res) => { const n = localNet(); setTimeout(() => { NET = n; res(n); }, 250); }) // ほかのタブから中身を受け取るのを少し待つ
      : fbNet().then((n) => (NET = n)).catch((e) => { netWait = null; throw e; });
    return netWait;
  }
  if (NET_LOCAL) net();
  const MP = {};
  // 🤖 CPU 戦（生き残り・2026-11-13・本人）：オンライン対戦のしくみを、通信なし（メモリの中の部屋）で動かす。CPU 3 人（初級・中級・上級）
  const CPU_LVJ = ['', '初級', '中級', '上級'];
  async function cpuStart(lv) {
    if (MP.active) return;
    mpReset(); MP.cpuMode = true; MP.cpuLv = lv; cpuNet = true;
    const N = await net(); MP.isHost = true; MP.code = 'CPU'; MP.uid = N.uid; MP.hostUid = N.uid;
    MP.offs.push(N.on(roomP('CPU') + '/state', (v) => mpOnState(v)));
    const st = SW.STATS.map((d) => SW.capStats(profile.st, SW.STAT_CAP_FAIR)[d.key]).join(',');
    const players = [{ uid: N.uid, name: rankName().slice(0, 12), cpu: false, st }].concat([0, 1, 2].map((k) => ({ uid: 'cpu' + k, name: CPU_NAMES[k] + '（' + CPU_LVJ[lv] + '）', cpu: true, lv, st: '' })));
    await N.update(roomP('CPU'), { host: N.uid, state: { s: 'play', seed: (Math.random() * 1e9) | 0, players, cpu: true, mode: 'vs', survival: 1, lv, rated: false, t: Date.now() } });
    track('CPU 戦：' + CPU_LVJ[lv] + '：出発');
  }
  // 🔄 環状線（CPU が乗ってくる・2026-11-15）：CPU 戦のしくみで動かす。CPU は本物のプレイヤーの名前と遊び方のくせ（suwaritai/style）をまねる
  async function stylePool() {
    const out = [];
    try {
      const F = await withTimeout(firebaseReady(), 5000);
      if (F) {
        const v = (await withTimeout(F.db.ref('suwaritai/style').orderByChild('t').limitToLast(40).get(), 6000)).val() || {};
        for (const u in v) { const x = v[u]; if (u !== F.uid && x && typeof x.n === 'string' && validName(x.n) && typeof x.y === 'string') out.push({ n: x.n.slice(0, 14), y: x.y.slice(0, 200), u }); }
      }
    } catch (e) { }
    for (let i = out.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [out[i], out[j]] = [out[j], out[i]]; }
    if (out.length < 6) CPU_NAMES.forEach((n) => out.push({ n, y: '' }));
    return out;
  }
  // 🚉 環状線（CPU・プレイヤー乱入・2026-11-16・本人：オンラインになっていなかった。すぐ乱入できるように）：
  //   乗るとき、いま走っている環状線（suwaritai/loopq に出ている電車）をさがす。見つかれば次の駅で乱入（CPU の席と入れかわる）。
  //   なければ自分がホストになって走り出し、loopq に「乗れます」を出す（8 秒ごと・終わりの手前で消す）。オンラインが使えないときは今までどおり CPU だけ
  // 乱入を待つ時間（2026-11-16・本人）：ホストが loopq に「次に乗れる駅でドアが開くまでの秒数」（e）を書くので、それ＋ゆとり 15 秒だけ待つ
  //   （前は 45 秒で決め打ち：次がボス駅だと 2 駅先まで約 60 秒かかり、乗れる電車をあきらめていた）。e を書かない古い版のホストは 45 秒・どんなときも 2 分まで
  const LOOPQ = 'suwaritai/loopq', LOOP_JOIN_WAIT = 45000, LOOP_JOIN_PAD = 15000, LOOP_JOIN_MAX = 120000;
  // ⏸ 乱入は一旦止める（2026-11-18・本人：ホームで待っていると電車がいきなり目の前に出る・ホストが降りると乗りこんだ人まで終わる）。
  //   止めているあいだは、いつも自分の電車で CPU だけと乗る（loopq にも書かない）。電車が来る見た目とホストの引きつぎを作ったら true にもどす
  const LOOP_JOIN_ON = false; // 2026-12-16：環状線をたいせん（始発から 4 人そろって乗る）にしたので、乱入は止めた。前は true // 2026-11-18：電車が走ってきて止まる見た目・ホストが降りたら乗りかえる、を作ったのでもどした
  const loopOnline = () => LOOP_JOIN_ON && !inClaude && (NET_LOCAL || fbAllowed);
  const fairStr = () => SW.STATS.map((d) => SW.capStats(profile.st, SW.STAT_CAP_FAIR)[d.key]).join(',');
  let VS_N = 4; // 🆚 何人で対戦するか（2 か 4・2026-12-15・本人）
  async function loopRideStart() {
    if (MP.active || MP.joining) return;
    if (loopOnline()) {
      try {
        const N = await withTimeout(net(), 8000), f = await loopFind(N);
        if (f && await loopJoin(N, f.code, f.long)) return;
      } catch (e) { }
    }
    return loopHost(loopOnline());
  }
  // 待ちが長い電車には乱入しない（2026-11-16 の夜・本人：60 秒もホームで待ってくれない）：次に乗れる駅まで LOOP_JOIN_MAXETA 秒より長い電車（次がボス駅など）は選ばない
  //   e は書いた時点の秒数なので、書いてからたった分を引く（端末の時計のずれは気にしない）。e がない古い版のホストの電車は、e のある電車のあと
  const LOOP_JOIN_MAXETA = 35, LOOP_JOIN_FARETA = 100; // FARETA：これより長い電車は待たない（ホームで待てるのは最大 LOOP_JOIN_MAX まで）
  async function loopFind(N) {
    const v = (await N.get(LOOPQ)) || {}, now = Date.now(), day = todayKey();
    const eNow = (x) => (typeof x.e === 'number' ? x.e - Math.max(0, now - (x.t || now)) / 1000 : null);
    const all = Object.entries(v).filter(([c, x]) => x && x.h !== N.uid && x.d === day && (x.c || 1) < 4 && now - (x.t || 0) < 40000 && /^[0-9]{4}$/.test(c));
    const list = all.filter(([c, x]) => { const e = eNow(x); return e === null || (e >= -2 && e <= LOOP_JOIN_MAXETA); });
    const k = (x) => { const e = eNow(x); return e === null ? 999 : Math.max(0, e); };
    const by = (a, b) => k(a[1]) - k(b[1]) || (b[1].c || 1) - (a[1].c || 1); // 早く乗れる電車から（同じくらいなら人の多い電車）
    if (list.length) return { code: list.sort(by)[0][0], long: false };
    // 待ちが長い電車しかない（次がボス駅など）：すぐ出発せず、ホームで待つか「待たずに出発」かを選んでもらう（2026-11-17・本人）
    const far = all.filter(([c, x]) => { const e = eNow(x); return e !== null && e > LOOP_JOIN_MAXETA && e <= LOOP_JOIN_FARETA; });
    if (far.length) { track('環状線：待ちが長い電車をホームで待つ'); return { code: far.sort(by)[0][0], long: true }; }
    if (all.length) track('環状線：待ちが長いので乱入しなかった');
    return null;
  }
  const waitSec = () => { const s = (Date.now() - (MP.joinT0 || Date.now())) / 1000; return s < 10 ? '〜10秒' : s < 20 ? '10〜20秒' : s < 30 ? '20〜30秒' : s < 40 ? '30〜40秒' : '40秒〜'; };
  async function loopHost(online, cont) {
    const riders = await stylePool();
    mpReset(); MP.cont = cont || null; MP.cpuMode = true; MP.loopRide = true; MP.cpuLv = 2; cpuNet = !online;
    let N = await net(), code = 'CPU';
    if (online) {
      code = null;
      try {
        for (let k = 0; k < 8 && !code; k++) {
          const c = String(1000 + Math.floor(Math.random() * 9000)), ex = await N.get(roomP(c));
          if (ex && !(ex.created && ex.created < Date.now() - 3600000)) continue;
          if (ex) { try { await N.remove(roomP(c)); } catch (e) { continue; } }
          code = c;
        }
      } catch (e) { code = null; }
      if (!code) { mpReset(); MP.cont = cont || null; MP.cpuMode = true; MP.loopRide = true; MP.cpuLv = 2; cpuNet = true; N = await net(); code = 'CPU'; online = false; } // つながらないときは CPU だけで
    }
    MP.isHost = true; MP.code = code; MP.uid = N.uid; MP.hostUid = N.uid; MP.loopNet = online;
    MP.offs.push(N.on(roomP(code) + '/state', (v) => mpOnState(v)));
    const players = [{ uid: N.uid, name: rankName().slice(0, 12), cpu: false, st: fairStr() }].concat([0, 1, 2].slice(0, VS_N - 1).map((k) => ({ uid: 'cpu' + k, name: '…', cpu: true, lv: 2, st: '' })));
    const state0 = { s: 'play', seed: (Math.random() * 1e9) | 0, players, cpu: true, mode: 'vs', survival: 0, lv: 2, rated: false, loop: cont ? { day: todayKey(), start: cont.start, len: cont.len } : { day: todayKey() }, riders, platStart: 1, t: Date.now() };
    try { await N.update(roomP(code), online ? { host: N.uid, created: N.TS, state: state0 } : { host: N.uid, state: state0 }); }
    catch (e) { if (online) return loopHost(false, cont); throw e; }
    if (online) {
      N.onDisconnectRemove(roomP(code)); N.onDisconnectRemove(LOOPQ + '/' + code);
      MP.offs.push(N.on(roomP(code) + '/join', (v) => { MP.joinReq = v || {}; }));
      MP.offs.push(N.on(roomP(code) + '/members', (v) => { MP.members = v || {}; mpMembersChanged(); }));
      MP.lqT = 0;
    }
    track('環状線（CPU あり）：出発（くせ ' + riders.filter((r) => r.y).length + '人分）' + (online ? '・乱入を待つ' : ''));
  }
  // 乱入する側：走っている電車の部屋に「乗せて」を出し、次の駅でホストが席をくれるのを待つ（来なければ自分がホストに）
  async function loopJoin(N, code, long, cont) {
    mpReset(); Object.assign(MP, { cpuMode: true, loopRide: true, cpuLv: 2, loopNet: true, code, uid: N.uid, isHost: false, joining: true, joinDl: 0, joinEta: 0, joinLong: !!long, brakeS: 0, joinCont: cont || null });
    const me = { n: rankName().slice(0, 12), t: N.TS, s: fairStr() };
    if (cont) me.c = { earned: cont.earned, toku: cont.toku, karma: cont.karma, stamina: cont.stamina, mind: cont.mind }; // 🔁 乗りかえ：前の電車の数字
    try { await N.set(roomP(code) + '/members/' + N.uid, me); await N.set(roomP(code) + '/join/' + N.uid, me); }
    catch (e) { mpReset(); return false; }
    N.onDisconnectRemove(roomP(code) + '/members/' + N.uid); N.onDisconnectRemove(roomP(code) + '/inputs/' + N.uid); N.onDisconnectRemove(roomP(code) + '/join/' + N.uid);
    loopPlatWait(); joinWaitShow(true);
    MP.offs.push(N.on(roomP(code) + '/members', (v) => { MP.members = v || {}; }));
    MP.offs.push(N.on(roomP(code) + '/state', (v) => mpOnState(v)));
    MP.offs.push(N.on(roomP(code) + '/host', (v) => { MP.hostUid = v; if (!v && MP.code === code) { if (MP.active) loopHostLost('降りた'); else if (MP.joining) loopJoinGiveUp(); } }));
    MP.joinT0 = Date.now(); MP.joinEta = 0; loopJoinArm(Date.now() + LOOP_JOIN_WAIT);
    MP.offs.push(N.on(LOOPQ + '/' + code, (v) => { // ホストの「次に乗れる駅まで あと e 秒」
      if (!MP.joining || MP.code !== code) return;
      if (!v || (typeof v.e === 'number' && v.e < 0)) { loopJoinArm(Date.now() + 4000); return; } // 満員（自分が乗れた知らせが先に届くことがあるので少し待つ）・終わりの手前・終わった：もう乗れない
      if (typeof v.e === 'number') { MP.joinEta = Date.now() + v.e * 1000; loopJoinArm(MP.joinEta + LOOP_JOIN_PAD); }
    }));
    track('環状線：乱入しに行った');
    return true;
  }
  function loopJoinArm(at) { // この時刻までに乗れなければ、自分の電車で出発
    const code = MP.code; MP.joinDl = Math.min(at, MP.joinT0 + LOOP_JOIN_MAX);
    clearTimeout(MP.joinTO); MP.joinTO = setTimeout(() => { if (MP.joining && !MP.active && MP.code === code) loopJoinGiveUp(); }, Math.max(0, MP.joinDl - Date.now()));
  }
  async function loopJoinLeave() {
    const code = MP.code, uid = MP.uid; clearTimeout(MP.joinTO);
    for (const off of (MP.offs || [])) { try { off(); } catch (e) { } } MP.offs = [];
    try { const N = await net(); await N.remove(roomP(code) + '/join/' + uid); await N.remove(roomP(code) + '/members/' + uid); await N.remove(roomP(code) + '/inputs/' + uid); } catch (e) { }
  }
  async function loopJoinGiveUp(self) { // 乗せてもらえなかった（self：「待たずに出発」を押した）：自分で走り出す
    if (!MP.joining) return; MP.joining = false; joinWaitShow(false);
    await loopJoinLeave();
    if (self) track('環状線：待たずに出発した：' + waitSec() + (MP.joinLong ? '（待ちが長い電車）' : ''));
    else { track('環状線：乱入できなかったので自分で出発'); track('環状線：乱入をあきらめるまで待った：' + waitSec()); }
    loopHost(true, MP.joinCont || null);
  }
  // 🚉 乱入を待つあいだは、駅のホームで電車を待つ（2026-11-16・本人：ホーム画面で待つのではなく、駅のホームで）
  // PC：クリックしないとマウスが固定されないとき（電車をさがしてから始まるモード）は、案内を出す
  function pcClickHint() {
    if (isTouch) return;
    setTimeout(() => { if (state === 'play' && !locked && !noLock) { $('pcHint').innerHTML = '<b>画面をクリック</b>するとマウスで見回せます（Esc でメニュー）'; $('pcHint').classList.remove('hidden'); setTimeout(() => $('pcHint').classList.add('hidden'), 6000); } }, 300);
  }
  function loopPlatWait() {
    G = SW.create({ seed: (Math.random() * 1e9) | 0, mode: 'normal', loop: { day: todayKey() }, platStart: true, stats: profile.st, statCap: SW.STAT_CAP_FAIR });
    G.people = []; G.platWait = true; G.modeName = 'loopwait'; G.moments = [];
    for (const s of G.seats) { s.occ = -1; s.res = -1; }
    REC = null; inp.yaw = G.player.yaw; inp.pitch = 0; endT = 0; pendingResult = false; eyeH = 1.6;
    state = 'play'; show(null); showInapp(false);
    $('hud').classList.remove('hidden'); if (isTouch) $('touch').classList.remove('hidden');
    hud.st = hud.sub = hud.prompt = hud.target = hud.buffs = ''; hud.stam = hud.karma = hud.toku = hud.wallet = hud.mind = -1;
    $('toasts').innerHTML = ''; $('pops').innerHTML = ''; $('ruleTag').classList.add('hidden');
    showAnn('まもなく、電車がまいります。黄色い線の内側でお待ちください。');
    pcClickHint();
  }
  function joinWaitShow(on) {
    let el = $('joinWait');
    clearInterval(MP.jwIv);
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'joinWait'; document.body.appendChild(el); }
    el.className = 'plat';
    el.innerHTML = '<div class="jwc"><b>🚉 走っている電車がこの駅に来ます</b><p>' + (MP.joinLong ? '次の駅がボス駅などで、少し待ちます。待たずに一人で出発もできます' : 'ドアが開いたら乗りこもう（だれがライバルか分からない）') + '<br><small id="jwT"></small></p><div class="jwb"><button class="btn sub2" id="jwGo">🚃 待たずに出発</button><button class="btn sub2" id="jwX">やめる</button></div></div>';
    const tick = () => {
      const e = $('jwT'); if (!e) return;
      const now = Date.now(), n = Math.max(0, Math.ceil(((MP.joinDl || now) - now) / 1000)), a = MP.joinEta ? Math.ceil((MP.joinEta - now) / 1000) : -1;
      e.textContent = a > 0 ? '電車が来るまで あと約 ' + a + ' 秒' : a > -6 && MP.joinEta ? 'まもなく電車が来ます…' : '来なければ ' + n + ' 秒後に、自分の電車で出発します';
    };
    tick(); MP.jwIv = setInterval(tick, 500);
    $('jwGo').onclick = () => loopJoinGiveUp(true); // 2026-11-17・本人：待つか選べるように
    $('jwX').onclick = async () => { track('環状線：乱入を待つのをやめた：' + waitSec()); MP.joining = false; joinWaitShow(false); await loopJoinLeave(); mpReset(); titleScreen(); };
  }
  // ホスト：8 秒ごとに「乗れます」を出す・駅に着いてドアが開いたら、待っている人を CPU の席と入れかえて乗せる・席の顔ぶれをみんなに知らせる
  function loopHostTick(dt) {
    const g = G, last = SW.lastStation(g), canBoard = !g.over && g.station < last - 1;
    const humans = MP.players.filter((p) => !p.cpu).length;
    MP.lqT -= dt;
    if (MP.lqT <= 0) {
      MP.lqT = 8;
      net().then((N) => (canBoard && humans < 4 ? N.set(LOOPQ + '/' + MP.code, { h: MP.uid, n: rankName().slice(0, 12), t: N.TS, d: todayKey(), c: humans, st: g.station, e: Math.round(SW.boardEta(g) * 10) / 10 }) : N.remove(LOOPQ + '/' + MP.code))).catch(() => { });
    }
    const req = MP.joinReq || {};
    if (g.phase === 'stop' && g.doorsOpen && canBoard && !(g.bossAt && g.bossAt[g.station]) && g.phaseT > 0.6) {
      for (const uid of Object.keys(req)) {
        if (MP.players.some((p) => p.uid === uid)) { net().then((N) => N.remove(roomP(MP.code) + '/join/' + uid)).catch(() => { }); delete req[uid]; continue; }
        let slot = g.players.findIndex((P, i) => i !== MP.me && P.rider && P.away);
        if (slot < 0) slot = g.players.findIndex((P, i) => i !== MP.me && P.rider && P.cpu);
        if (slot < 0) break;
        const r = req[uid] || {}, a = String(r.s || '').split(','), stats = {}; SW.STATS.forEach((d, k) => { stats[d.key] = +a[k] || 0; });
        const name = dispName(r.n).slice(0, 12);
        if (SW.guestOn(g, slot, { name, uid, stats, carry: r.c || null })) {
          MP.players[slot] = { uid, name, cpu: false, st: String(r.s || '') }; delete MP.last[uid]; delete req[uid];
          net().then((N) => N.remove(roomP(MP.code) + '/join/' + uid)).catch(() => { });
          track('環状線：乱入を受け入れた');
        }
      }
      SW.setCtx(g, MP.me);
    }
    const sig = g.players.map((P) => (P.cpu ? 'c' : 'h') + P.name + (P.away ? '_' : '')).join('|');
    if (sig !== MP.rosterSig) {
      MP.rosterSig = sig;
      MP.players = g.players.map((P, i) => (i === MP.me ? MP.players[i] : P.cpu ? { uid: 'cpu' + i, name: P.name, cpu: true, lv: 2, st: '' } : { uid: P.uid, name: P.name, cpu: false, st: (MP.players[i] && MP.players[i].st) || '' }));
      net().then((N) => N.update(roomP(MP.code) + '/state', { players: MP.players })).catch(() => { });
    }
  }
  // 乱入した側：席の顔ぶれが変わった（CPU が乗った・ほかのプレイヤーが乱入した）
  function loopRoster(pl) {
    MP.players = pl;
    pl.forEach((p, i) => { const P = G && G.players[i]; if (P && i !== MP.me) { P.name = p.name; P.cpu = !!p.cpu; } });
  }
  // 乱入した側：倒れて「結果へ」・ホストがいなくなった：いま分かっている点数で結果を出して、部屋を出る
  // 🔁 ホストが降りても続ける（2026-11-18・本人：ホストが降りたら強制終了で、環状線にした意味がない）：乗りこんだ人は、同じ環状線の
  //   次の駅（止まっているならその駅）から自分の電車に乗りかえる。点数・徳・体力・精神・カルマはそのまま、残りの駅の数もそのまま（loop.len）
  //   乗りこんだ人が 2 人以上いたら、残った人の uid がいちばん小さい人が新しい電車を出し、ほかの人はその電車をさがして乗りこむ（loopFollow）。
  //   ホストのアプリが裏に回って止まったとき（今の様子が LOOP_STALL 秒届かない）も、降りたのと同じにする
  const LOOP_STALL = 10000, LOOP_FOLLOW_WAIT = 15000;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && MP.snapAt) MP.snapAt = Date.now(); }); // 自分のアプリが裏から戻ったときは、少し待ってから見る
  function loopCont() {
    const g = G, me = g && g.players[MP.me];
    if (!g || !me || me.out || g.over || !g.loop || MP.spect || SW.vsOn(g)) return null; // 🆚 たいせんは乗りかえなし
    const at = g.phase === 'stop' ? g.station : g.station + 1, len = SW.lastStation(g) - at;
    if (len < 1) return null; // 1 駅でも残っていれば乗りかえる（2026-11-18・本人）
    const pl = me.pl;
    return { start: (g.loop.start + at) % 12, len, earned: Math.max(0, (MP.scores[MP.me] || 0) + Math.round(pl.karma || 0)), toku: pl.toku, karma: pl.karma, stamina: pl.stamina, mind: pl.mind, buffs: Object.assign({}, pl.buffs || {}) };
  }
  async function loopHostLost(why) {
    if (!MP.active || MP.isHost || !MP.loopNet || MP.lostOnce) return; MP.lostOnce = true;
    const g = G, alive = (MP.players || []).map((p, i) => ({ p, i })).filter(({ p, i }) => i !== 0 && p && !p.cpu && p.uid && g.players[i] && !g.players[i].out && !g.players[i].away);
    track('環状線：ホストが' + why);
    const lead = alive.map((a) => a.p.uid).sort()[0];
    if (!lead || lead === MP.uid) return loopTransfer();
    return loopFollow(lead);
  }
  async function loopFollow(lead) { // 一緒に乗っていた人（lead）の新しい電車をさがして乗りこむ。見つからなければ自分の電車で
    const cont = loopCont();
    if (!cont) return loopGuestEnd('🚃 ホストが電車を降りたので、ここで終わりです');
    await loopJoinLeave(); MP.active = false;
    loopPlatWait(); addToast('🔁 ホストが電車を降りた！ 一緒に乗っていた人の電車に乗りかえ…（点数・体力はそのまま）', 'warn');
    try {
      const N = await net(), t0 = Date.now();
      while (Date.now() - t0 < LOOP_FOLLOW_WAIT && state === 'play' && G && G.platWait) {
        const v = (await N.get(LOOPQ)) || {}, now = Date.now();
        const e = Object.entries(v).find(([c, x]) => x && x.h === lead && x.d === todayKey() && now - (x.t || 0) < 40000 && /^[0-9]{4}$/.test(c));
        if (e) { track('環状線：乗りかえで一緒の電車にまとまった'); if (await loopJoin(N, e[0], false, cont)) return; break; }
        await new Promise((r) => setTimeout(r, 1500));
      }
    } catch (e) { }
    if (!(state === 'play' && G && G.platWait)) return; // 待っているあいだにやめた
    track('環状線：乗りかえ先が見つからず自分の電車');
    loopHost(loopOnline(), cont);
  }
  async function loopTransfer() {
    const cont = loopCont();
    if (!cont) return loopGuestEnd('🚃 ホストが電車を降りたので、ここで終わりです');
    await loopJoinLeave(); MP.active = false;
    loopPlatWait(); addToast('🔁 ホストが電車を降りた！ この駅で次の電車に乗りかえ（点数・体力はそのまま）', 'warn'); // 乗りかえるあいだは、ホームで待つ
    track('環状線：ホストが降りたので自分の電車に乗りかえた');
    loopHost(loopOnline(), cont);
  }
  async function loopGuestEnd(msg) {
    if (!G || !MP.loopNet || MP.isHost) return;
    const res = G.players.map((P, i) => ({ i, name: P.name, cpu: !!P.cpu, uid: i === MP.me ? MP.uid : P.cpu ? 'cpu' : (MP.players[i] || {}).uid, score: MP.scores[i] || 0, cause: P.result ? P.result.cause : P.out ? '' : 'alive', ride: '', st: G.station - (MP.joinSt || 0) }))
      .filter((r) => r.i === MP.me || !G.players[r.i].away).sort((a, b) => b.score - a.score);
    await loopJoinLeave();
    mpShowResult(res, {});
    if (msg) $('mpResNote').insertAdjacentHTML('afterbegin', esc(msg) + '<br>');
  }
  function mpReset() {
    cpuNet = false;
    for (const off of (MP.offs || [])) { try { off(); } catch (e) { } }
    Object.assign(MP, {
      active: false, code: null, isHost: false, uid: null, hostUid: null, me: -1, offs: [], members: {}, state: null, players: [],
      remote: {}, last: {}, evRing: [], seq: 0, k: 0, lastK: -1, snapT: 0, sendT: 0, cnt: { a: 0, p: 0, bp: 0, fs: 0, sk: 0 }, skIdx: -1,
      cpuMode: false, loopRide: false, loopNet: false, joining: false, joinReq: {}, rosterSig: '', lqT: 0, joinSt: 0, cpuLv: 0, seen: 0, looks: {}, newIds: [], sentMax: 0, base: 0, modeSel: 'vs', openSel: false, pubSel: true, mmRated: false, mmExpect: 0, mmT0: 0, spect: false, ghost: false, watching: false, outShown: false, resSent: false, scoreT: 0, scores: [], myObs: null, avatars: {},
    });
  }
  mpReset();
  const onlineAvailable = () => NET_LOCAL || fbAllowed;
  function olNote(t) { $('olNote').textContent = t || ''; }
  function openOnline() {
    backTo = 'title'; show('online'); olNote(''); mmRender(); MM.pollT = 0;
    showName();
    $('olMenu').classList.toggle('hidden', !!MP.code); $('olSetup').classList.add('hidden'); $('olRoom').classList.toggle('hidden', !MP.code);
    track('オンライン：画面を開いた');
  }
  $('bOnline').classList.remove('hidden'); // 🆚 たいせんは CPU とならどこでも遊べる
  $('bOnline').addEventListener('click', () => { track('ホーム：たいせん'); vsPick(); }); // 🆚 2026-12-16・本人：「オンライン（β 調整中）」をたいせんにした。前のオンラインは、えらぶ画面のいちばん下から
  $('ruleGo5').addEventListener('click', () => { ruleShow('loop'); ruleMode = 'vs4'; $('ruleGo').textContent = '👥 4 人で出発'; });
  $('ruleGo4').addEventListener('click', () => { $('ruleBox').classList.add('hidden'); track('たいせん：前のオンラインをひらいた'); vsRoomSet(false); openOnline(); });
  let VSROOM = false; // 🆚 環状線（たいせん）のフレンド戦の部屋を作るか
  function vsRoomSet(on) { VSROOM = !!on; document.body.classList.toggle('vsRoom', VSROOM); }
  // 🚪 部屋をつくる前にルールを決める（2026-11-16・本人：部屋を作ってから変えるのではなく、先に決めてから作る）
  const OLSET = { m: 'vs', o: 0 };
  function olSetRender() {
    document.querySelectorAll('[data-olsm]').forEach((b) => b.classList.toggle('on', b.dataset.olsm === OLSET.m));
    document.querySelectorAll('[data-olso]').forEach((b) => b.classList.toggle('on', +b.dataset.olso === OLSET.o));
    $('olSmNote').textContent = OLSET.m === 'coop' ? '🤝 みんなの合計がチームのスコア。倒れた仲間は徳で復活。人数ごとのランキングに載ります' : '⚔ いちばんスコアが高い人の勝ち。倒れたらスコア半分からやり直し';
    $('olSoNote').textContent = OLSET.o ? '🌐 合言葉を知らない人にも「募集中」が届いて、だれでも入れます' : '🔒 合言葉を知っている人だけ入れます（募集は出しません）';
  }
  function olSetOpen(on) { $('olSetup').classList.toggle('hidden', !on); $('olMenu').classList.toggle('hidden', on); if (on) { olNote(''); olSetRender(); } }
  $('olCreate').addEventListener('click', () => { if (!profile.name) { olNote('タイトルの「乗客名」から名前を引いてください'); return; } olSetOpen(true); });
  document.querySelectorAll('[data-olsm]').forEach((b) => b.addEventListener('click', () => { OLSET.m = b.dataset.olsm; olSetRender(); }));
  document.querySelectorAll('[data-olso]').forEach((b) => b.addEventListener('click', () => { OLSET.o = +b.dataset.olso; olSetRender(); }));
  $('olSetBack').addEventListener('click', () => olSetOpen(false));
  $('olSetGo').addEventListener('click', async () => { $('olSetGo').disabled = true; await mpCreate({ mode: OLSET.m, open: !!OLSET.o, pub: $('olSetPub').checked }); $('olSetGo').disabled = false; });
  $('olJoin').addEventListener('click', () => mpJoin());
  $('olWatch').addEventListener('click', () => mpSpectate());
  $('spNext').addEventListener('click', () => {
    if (!MP.active || !G) return;
    if (MP.follow >= 0) { const n = G.players.length; for (let k = 1; k <= n; k++) { const j = (MP.follow + k) % n; if (followable(j)) { followSet(j); break; } } return; }
    MP.me = (MP.me + 1) % G.players.length; SW.setCtx(G, MP.me);
    const b = G.player; if (b._tx != null) { b.x = b._tx; b.z = b._tz; } spName();
  });
  $('spQuit').addEventListener('click', async () => { if (MP.follow >= 0 && MP.loopRide) { followEnd(); return; } MP.follow = -1; await mpLeave(false); openOnline(); });
  function spName() { const P = G && G.players[MP.me]; if (P) $('spName').innerHTML = '<i style="background:' + MPCOL[MP.me] + '"></i>' + nameHtml(P.name) + (P.cpu ? ' 🤖' : ''); }
  // 観戦：合言葉の部屋の様子を見るだけ（メンバーには入らない・何も送らない）
  async function mpSpectate() {
    const code = ($('olCode').value || '').replace(/\D/g, '');
    if (code.length !== 4) { olNote('合言葉は 4 けたの数字です'); return; }
    try {
      const N = await net(); olNote('さがしています…');
      const r = await N.get(roomP(code));
      if (!r || !r.host) { olNote('その合言葉の部屋はありません'); return; }
      MP.spect = true; MP.isHost = false; MP.code = code; MP.uid = N.uid;
      $('olMenu').classList.add('hidden'); $('olRoom').classList.remove('hidden'); $('olCodeShow').textContent = code; olNote('');
      MP.offs.push(N.on(roomP(code) + '/members', (v) => { MP.members = v || {}; mpRenderRoom(); }));
      MP.offs.push(N.on(roomP(code) + '/state', (v) => mpOnState(v)));
      MP.offs.push(N.on(roomP(code) + '/host', (v) => { MP.hostUid = v; if (!v && MP.code) mpAbort('部屋がなくなりました'); }));
      track('オンライン：観戦で部屋に入った');
    } catch (e) { olNote('見られませんでした（' + (e && e.message || e) + '）'); }
  }
  $('olCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') mpJoin(); });
  $('olBack').addEventListener('click', () => { if (MP.code) mpLeave(true); else { if (MM.on) mmCancel(true); titleScreen(); } });
  $('olStart').addEventListener('click', () => mpStart());
  $('olCopy').addEventListener('click', () => { try { const p = navigator.clipboard.writeText('スワリタイ！のオンライン対戦で遊ぼう。合言葉は ' + MP.code + '\n' + SHARE_URL.split('?')[0]); if (p && p.catch) p.catch(() => { }); olNote('合言葉をコピーしました'); } catch (e) { } });
  $('olCpu').addEventListener('change', () => { if (MP.isHost && MP.code) net().then((N) => N.update(roomP(MP.code) + '/state', { cpu: $('olCpu').checked })); mpRenderRoom(); });
  $('mpGhost').addEventListener('click', () => { MP.ghost = true; MP.watching = false; $('mpOut').classList.add('hidden'); if (MP.isHost) G.players[MP.me].ghost = true; addToast('👻 ニセ乗客になった。座っている人を狙ってアクション', 'good'); track('オンライン：ニセ乗客になった'); });
  $('mpWatch').addEventListener('click', () => { if (G && G.loopRide && MP.active) { track('環状線：倒れたあと見続けた'); followSet(MP.outBy >= 0 ? MP.outBy : -1); return; } MP.watching = true; $('mpOut').classList.add('hidden'); });
  // 🎭 しぐさのボタン（だれがプレイヤーか分からないモードだけ）
  $('bGest').addEventListener('click', (e) => { e.stopPropagation(); $('gestPop').classList.toggle('hidden'); });
  $('gestPop').querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); initAudio(); if (state === 'play') { inp.gesture = b.dataset.g; track('しぐさ：' + b.dataset.g); } $('gestPop').classList.add('hidden'); }));
  for (const ev of ['touchstart', 'touchend', 'mousedown']) $('vsRepB').addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  $('vsRepB').addEventListener('click', (e) => { e.stopPropagation(); if (state === 'play') inp.vsRep = true; });
  for (const ev of ['touchstart', 'touchend', 'mousedown']) $('gestW').addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  $('mpToRes').addEventListener('click', () => { $('mpOut').classList.add('hidden'); if (MP.loopNet && !MP.isHost) { followEnd(); loopGuestEnd(); return; } followEnd(); });
  $('mpQuit').addEventListener('click', () => mpLeave(false));
  $('mpAgain').addEventListener('click', () => mpAgain());
  $('mpLeave').addEventListener('click', () => mpLeave(false));

  async function mpCreate(o) {
    o = o || {};
    if (!profile.name) { olNote('タイトルの「乗客名」から名前を引いてください'); return; }
    try {
      const N = await net(); olNote('部屋をつくっています…');
      for (let k = 0; k < 8; k++) {
        const code = String(1000 + Math.floor(Math.random() * 9000));
        const ex = await N.get(roomP(code));
        if (ex) {
          if (ex.created && ex.created < Date.now() - 3600000) { try { await N.remove(roomP(code)); } catch (e) { continue; } }
          else continue;
        }
        MP.modeSel = o.mode === 'coop' ? 'coop' : 'vs'; MP.openSel = !!o.open; MP.pubSel = o.pub !== false;
        await N.update(roomP(code), { host: N.uid, created: N.TS, state: { s: 'lobby', cpu: false, mode: MP.modeSel, open: MP.openSel ? 1 : 0, pub: MP.pubSel ? 1 : 0 } }); // オンラインは CPU なし（人間だけ）
        MP.isHost = true;
        await mpEnter(code);
        $('olSetup').classList.add('hidden');
        track('オンライン：部屋をつくった（' + (MP.modeSel === 'coop' ? '共闘' : '対戦') + '・' + (MP.openSel ? 'だれでも' : '友だちだけ') + '）');
        return;
      }
      olNote('部屋をつくれませんでした。もう一度ためしてください');
    } catch (e) { olNote('オンラインにつなげませんでした（' + (e && e.message || e) + '）'); }
  }
  async function mpJoin() {
    const code = ($('olCode').value || '').replace(/\D/g, '');
    if (code.length !== 4) { olNote('合言葉は 4 けたの数字です'); return; }
    if (!profile.name) { olNote('タイトルの「乗客名」から名前を引いてください'); return; }
    try {
      const N = await net(); olNote('さがしています…');
      const r = await N.get(roomP(code));
      if (!r || !r.host) { olNote('その合言葉の部屋はありません'); return; }
      if (r.state && r.state.s === 'play') { olNote('その部屋はもう始まっています'); return; }
      const mem = r.members || {};
      if (Object.keys(mem).length >= 4 && !mem[N.uid]) { olNote('その部屋は満員です（4 人まで）'); return; }
      MP.isHost = r.host === N.uid;
      await mpEnter(code);
      track('オンライン：部屋に入った');
    } catch (e) { olNote('入れませんでした（' + (e && e.message || e) + '）'); }
  }
  async function mpEnter(code) {
    const N = await net();
    MP.code = code; MP.uid = N.uid;
    try { await N.set(roomP(code) + '/members/' + N.uid, { n: rankName(), t: N.TS, s: SW.STATS.map((d) => SW.capStats(profile.st, SW.STAT_CAP_FAIR)[d.key]).join(',') }); }
    catch (e) { olNote('この乗客名は使えません。名前を変えてください'); MP.code = null; return; }
    N.onDisconnectRemove(roomP(code) + '/members/' + N.uid);
    N.onDisconnectRemove(roomP(code) + '/inputs/' + N.uid);
    $('olMenu').classList.add('hidden'); $('olSetup').classList.add('hidden'); $('olRoom').classList.remove('hidden'); $('olCodeShow').textContent = code; olNote('');
    MP.offs.push(N.on(roomP(code) + '/members', (v) => { MP.members = v || {}; mpRenderRoom(); mpMembersChanged(); }));
    MP.offs.push(N.on(roomP(code) + '/state', (v) => mpOnState(v)));
    MP.offs.push(N.on(roomP(code) + '/host', (v) => { MP.hostUid = v; if (!v && MP.code) mpAbort('部屋がなくなりました'); }));
  }
  function mpSortedMembers() { return Object.entries(MP.members || {}).sort((a, b) => (a[1].t || 0) - (b[1].t || 0)).slice(0, 4); }
  function mpRenderRoom() {
    if (!MP.code) return;
    const mem = mpSortedMembers(), cpu = MP.isHost ? $('olCpu').checked : !!(MP.state && MP.state.cpu);
    let html = '';
    for (let i = 0; i < 4; i++) {
      const m = mem[i];
      if (m) html += `<div class="olm"><i style="background:${MPCOL[i]}"></i>${nameHtml(dispName(m[1].n, m[0]))}${tagHtml(m[0])}${m[0] === MP.hostUid ? ' <span class="pill">ホスト</span>' : ''}${m[0] === MP.uid ? ' <span class="pill">あなた</span>' : ''}</div>`;
      else html += `<div class="olm empty"><i style="background:${MPCOL[i]}"></i>${cpu ? '🤖 ' + CPU_NAMES[i] : '（あき）'}</div>`;
    }
    $('olMembers').innerHTML = html;
    $('olCpu').disabled = !MP.isHost; $('olCpu').checked = cpu;
    const md = MP.modeSel || 'vs';
    const st0 = MP.state || {}, opn = MP.isHost ? MP.openSel : !!st0.open, pb = MP.isHost ? MP.pubSel : st0.pub !== 0;
    $('olRule').textContent = (md === 'coop' ? '🤝 共闘' : '⚔ 対戦') + '・' + (opn ? '🌐 だれでも入れる' : '🔒 友だちだけ') + (pb ? '・🎬 公開' : '');
    $('olModeNote').textContent = md === 'coop' ? '🤝 共闘：みんなの合計がチームのスコア。倒れた仲間は徳で復活。人数ごとのランキングに載ります' : '⚔ 対戦：いちばんスコアが高い人の勝ち（脱落なし・倒れたらスコア半分からやり直し）';
    if (VSROOM) { $('olRule').textContent = '🆚 たいせん・🔒 友だちだけ'; $('olModeNote').textContent = '🆚 6 駅で、いちばん点数が高い人の勝ち（KO されても 5 秒で起き上がる）'; }
    $('olStart').classList.toggle('hidden', !MP.isHost);
    $('olWait').textContent = MP.spect ? '👀 観戦で入っています。試合が始まると見られます' : MP.isHost ? (mem.length < 2 ? 'ほかの人が入るのを待っています（合言葉を送ってね）' : '') : 'ホストがスタートするのを待っています…';
  }
  function mpMembersChanged() {
    if (!MP.active || !G) return;
    // ホスト：抜けた人は脱落あつかい
    if (MP.isHost) {
      MP.players.forEach((p, i) => { if (!p.cpu && i !== MP.me && !MP.members[p.uid] && !G.players[i].out) { SW.dropPlayer(G, i, 'leave'); SW.setCtx(G, MP.me); } });
    } else if (MP.hostUid && !MP.members[MP.hostUid]) mpAbort('ホストが抜けたので、試合は終わりです');
  }
  function mpOnState(v) {
    MP.state = v;
    if (!v) return;
    if (!MP.isHost && typeof v.cpu === 'boolean') $('olCpu').checked = v.cpu;
    if (!MP.isHost && v.mode) MP.modeSel = v.mode;
    if (v.s === 'play' && !MP.active) { if (MP.loopNet && !MP.isHost && !(v.players || []).some((p) => p.uid === MP.uid)) return; mpBegin(v); } // 乱入：席をもらえるまで待つ
    else if (v.s === 'play' && MP.active && MP.loopNet && !MP.isHost && v.players) loopRoster(v.players);
    else if (v.s === 'done' && MP.active) mpShowResult(v.res || [], v);
    else if (v.s === 'lobby') { if (state === 'result' && $('mpres').classList.contains('hidden') === false || MP.active) { MP.active = false; openOnline(); } mpRenderRoom(); }
  }
  async function mpStart() {
    const N = await net();
    const mem = mpSortedMembers();
    const players = mem.map(([uid, m]) => ({ uid, name: dispName(m.n, uid).slice(0, 12), cpu: false, st: String(m.s || '') }));
    if (VSROOM) { // 🆚 環状線（たいせん）のフレンド戦
    // 🆚 対戦版のフレンド戦（2026-12-15・本人）：環状線の対戦ルール（6 駅・通報・KO・変装）で。「空いた席は CPU で埋める」なら 4 人になるまで CPU
      const vsCpu = $('olCpu').checked;
      track('たいせん：フレンド戦を始めた（' + players.length + ' 人' + (vsCpu ? '・CPU で埋める' : '') + '）');
      if (vsCpu) for (let k = 0; players.length < 4; k++) players.push({ uid: 'cpu' + k, name: CPU_NAMES[k], cpu: true, lv: 2, st: '' });
      if (players.filter((p) => !p.cpu).length < 2) { olNote('2 人そろったら始められます（合言葉を友だちに送ってね）'); return; }
      try {
        await N.remove(roomP(MP.code) + '/snap');
        await N.update(roomP(MP.code), { state: { s: 'play', seed: (Math.random() * 1e9) | 0, players, cpu: vsCpu, mode: 'vs', loop: { day: todayKey() }, riders: CPU_NAMES.map((n) => ({ n, y: '' })), rated: false, survival: 0, platStart: 1, pub: 0 && MP.pubSel ? 1 : 0, t: N.TS } }); // 🚉 オンラインもホームスタート（2026-11-15・本人）・🎬 みんなの試合に公開するか // レート戦は生き残り（倒れたら即脱落・2026-11-13・本人）。フレンド戦は今までどおり何度でもやり直し
    } catch (e) { olNote('スタートできませんでした（' + (e && e.message || e) + '）'); }
    return; }
    $('olCpu').checked = false; // オンラインは CPU なし（2026-11-11 本人：フレンド戦・ランダムマッチ・レート戦どれもいらない）
    if (players.length < 2) { olNote('2 人そろったら始められます（合言葉を友だちに送ってね）'); return; }
    try {
      await N.remove(roomP(MP.code) + '/snap');
      await N.update(roomP(MP.code), { state: { s: 'play', seed: (Math.random() * 1e9) | 0, players, cpu: $('olCpu').checked, mode: MP.modeSel || 'vs', rated: !!MP.mmRated, survival: MP.mmRated && MP.modeSel !== 'coop' ? 1 : 0, platStart: 1, pub: MP.pubSel ? 1 : 0, t: N.TS } }); // 🚉 オンラインもホームスタート（2026-11-15・本人）・🎬 みんなの試合に公開するか // レート戦は生き残り（倒れたら即脱落・2026-11-13・本人）。フレンド戦は今までどおり何度でもやり直し
    } catch (e) { olNote('スタートできませんでした（' + (e && e.message || e) + '）'); }
  }
  function mpBegin(st) {
    if (G && G.platWait && MP.loopNet) { addToast('🚃 電車が来た！ ドアが開いている…乗りこめ！（だれがライバルか分からない）', 'good'); sfx('whoosh'); }
    let idx = (st.players || []).findIndex((p) => p.uid === MP.uid);
    if (MP.spect) idx = Math.max(0, (st.players || []).findIndex((p) => !p.cpu)); // 観戦：まず人間のプレイヤーを追いかける
    if (idx < 0) { olNote('始まった試合に入れませんでした'); return; }
    Object.assign(MP, { active: true, me: idx, players: st.players, base: 0, remote: {}, last: {}, evRing: [], seq: 0, k: 0, lastK: -1, snapT: 0, sendT: 0, seen: 0, newIds: [], ghost: false, watching: false, outShown: false, resSent: false, scores: [], myObs: null, kc: null, follow: -1 });
    MP.cnt = { a: 0, p: 0, bp: 0, fs: 0, sk: 0 }; MP.lostOnce = false; MP.snapAt = Date.now();
    for (const k in MP.avatars) { scene.remove(MP.avatars[k].H.root); if (MP.avatars[k].tag) scene.remove(MP.avatars[k].tag); if (MP.avatars[k].HD) scene.remove(MP.avatars[k].HD.root); } MP.avatars = {};
    if (RP.active) { if (VR) vrStop(true); rpAvClear(); RP.active = false; RP.fr = null; RP.mp = null; $('rpBar').classList.add('hidden'); $('rpEnd').classList.add('hidden'); document.body.classList.remove('replay'); }
    initAudio(); clearWorld();
    MP.modeSel = st.mode || 'vs';
    MP.rec = MP.spect ? null : { seed: st.seed, mp: { me: idx, coop: st.mode === 'coop' ? 1 : 0, pl: st.players.map((p) => ({ n: p.name })) }, fr: [] }; MP.recEv = [];
    G = SW.create({ seed: st.seed, mode: st.loop ? 'normal' : 'online', loop: st.loop || null, riders: st.loop ? st.riders || [] : null, platStart: !!st.platStart, coop: st.mode === 'coop', survival: !!st.survival, players: st.players.map((p) => { const a = String(p.st || '').split(','), o = {}; SW.STATS.forEach((d, k) => { o[d.key] = +a[k] || 0; }); return { name: p.name, cpu: p.cpu, lv: p.lv || 0, stats: o }; }) });
    G.modeName = st.loop ? 'loopcpu' : 'online';
    MP.pub = st.pub !== 0 && !st.loop && !st.cpu; // 🎬 みんなの試合に載せる（ホストが送る）
    if (st.loop && !MP.spect) G.keepWatch = true; // 環状線：倒れても、見続けるか結果へ行くかを選ぶまで終わらない
    MP.sentMax = G.nextId - 1; MP.base = MP.isHost ? G.nextId - 1 : 0;
    SW.setCtx(G, MP.me);
    const cont = MP.isHost && st.loop && MP.cont; MP.cont = null;
    if (cont) { const pl = G.player; Object.assign(pl, { earned: cont.earned, toku: cont.toku, karma: cont.karma, stamina: cont.stamina, mind: cont.mind, buffs: cont.buffs || {} }); } // 🔁 乗りかえ：前の電車の数字のまま
    SHOT.url = null; SHOT.raw = null; SHOT.p = 0; SHOT.pending = null; inp.yaw = G.player.yaw; inp.pitch = 0; endT = 0; pendingResult = false; eyeH = 1.6;
    state = 'play'; show(null);
    $('hud').classList.remove('hidden'); $('mpBoard').classList.remove('hidden');
    if (isTouch && !MP.spect) $('touch').classList.remove('hidden');
    hud.st = hud.sub = hud.prompt = hud.target = hud.buffs = ''; hud.stam = hud.karma = hud.toku = hud.wallet = hud.mind = -1;
    $('toasts').innerHTML = ''; $('pops').innerHTML = '';
    if (MP.spect) { document.body.classList.add('replay'); $('spBar').classList.remove('hidden'); spName(); addToast('👀 観戦中。「次の人」で見る人を切りかえ', 'good'); track('オンライン：観戦をはじめた'); }
    else if (!isTouch && !noLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } pcClickHint(); }
    if (MP.joining) { MP.joining = false; MP.joinSt = -1; clearTimeout(MP.joinTO); joinWaitShow(false); track('環状線：乱入した'); track('環状線：乱入まで待った：' + waitSec()); }
    else if (cont) addToast('🔁 ホストが降りたので、次の電車に乗りかえ！ 点数・体力はそのまま、あと ' + SW.lastStation(G) + ' 駅で 1 周', 'good');
    else if (st.loop) addToast('🚉 電車が来た！ ドアが開いたら乗りこんで、空いている席を取り合え（12 駅で 1 周・倒れたら終わり）' + (MP.loopNet ? '　途中の駅から、ほかのプレイヤーが乱入してくるかも…' : ''), 'good');
    else if (!MP.spect && G.survival) addToast(MP.cpuMode ? '🤖 CPU 戦（' + CPU_LVJ[st.lv || 0] + '）スタート！ 倒れたら即脱落。最後まで生き残れ' : '🏅 レート戦スタート！ 倒れたら即脱落。最後まで生き残った人の勝ち', 'good');
    else if (!MP.spect) addToast(G.coop ? '🤝 共闘スタート！ みんなの合計で勝負。倒れた仲間はそばで「復活させる」' : '🌐 オンライン対戦（β）スタート！ 7 駅でいちばん徳を積んだ人の勝ち', 'good');
    net().then((N) => {
      if (MP.isHost) MP.offs.push(N.on(roomP(MP.code) + '/inputs', (v) => { MP.remote = v || {}; }));
      else MP.offs.push(N.on(roomP(MP.code) + '/snap', (v) => { if (v) mpApply(v); }));
    });
    MP.rate = null; if (st.rated && !MP.spect && !MP.cpuMode) mmRatePre(st.players);
    if (!MP.cpuMode) track('オンライン：' + (G.coop ? '共闘' : '対戦') + '開始（人間' + st.players.filter((p) => !p.cpu).length + '人）');
  }
  // ---- ホスト：ほかの人の操作を受け取る
  function mpRemoteInput(i) {
    const p = MP.players[i], v = MP.remote[p.uid], P = G.players[i];
    if (!v) return {};
    let L = MP.last[p.uid];
    if (!L) L = MP.last[p.uid] = { a: v.a || 0, p: v.p || 0, bp: v.bp || 0, fs: v.fs || 0, sk: v.sk ? v.sk[0] : 0, th: v.th ? v.th[0] : 0, ge: v.ge ? v.ge[0] : 0, rp: v.rp || 0 };
    const r = { yaw: v.yaw, pitch: v.pitch, brace: !!v.b, pos: v.pos, mv: !!v.mv };
    if ((v.a || 0) > L.a) { r.action = true; L.a = v.a; }
    if ((v.p || 0) > L.p) { r.punch = true; L.p = v.p; }
    if ((v.bp || 0) > L.bp) { r.bracePressed = true; L.bp = v.bp; }
    if ((v.fs || 0) > L.fs) { r.fakeSleep = true; L.fs = v.fs; }
    if (v.sk && v.sk[0] > L.sk) { r.skill = v.sk[1]; L.sk = v.sk[0]; }
    if (v.ge && v.ge[0] > (L.ge || 0)) { if (L.ge != null) r.gesture = String(v.ge[1] || ''); L.ge = v.ge[0]; }
    if (v.th && v.th[0] > (L.th || 0)) { r.throwPow = Math.max(0, Math.min(1, +v.th[1] || 0)); L.th = v.th[0]; }
    if ((v.rp || 0) > (L.rp || 0)) { r.vsRep = true; L.rp = v.rp; } // 🆚 通報（照準はホストが計算）
    if (v.gh && P.out) P.ghost = true;
    return r;
  }
  const r2 = (v) => Math.round(v * 100);
  const STC = ['seated', 'stand', 'walk', 'exit', 'gone', 'fight', 'ko'];
  // 🕵 プレイヤーはふつうの乗客にまぎれている（2026-11-15・本人：だれがプレイヤーか分からないドキドキ）。⚔ 対戦・レート戦・CPU 戦・環状線のとき：
  //   頭の上の名札は出さず、服もふつうの乗客と同じ。狙っても「サラリーマン」などにしか見えない（近くでも・メガネでも分からない。本人：動きで見極めるのが人狼みたいで楽しい）。共闘・観戦・リプレイはいつもどおり
  const plHidden = (g) => !!(g && g.multi && !g.coop && MP.active && !MP.spect && MP.follow < 0 && !(RP.active && RP.mp)); // 脱落して相手を見ているあいだは、答え合わせで名札を出す
  function plLook(i, P) { // ふつうの乗客と同じような見た目（その試合・その席の人で決まる）。🔎 手がかり（logic.js の vsClue）と同じものを使う
    return SW.vsLookGen(((G ? G.seed : 1) ^ ((P.rid || 0) * 7919 + i * 104729)) >>> 0);
  }
  function playerObs(g, j, V) {
    const P = g.players[j], s = P.pl.stamina; V = V || g.player;
    if (plHidden(g) && !(P.pl.buffs && P.pl.buffs.disguise)) { const L = plLook(j, P), n = SW.gestureNotes(g, P.pl); return { name: L.female ? 'OL' : 'サラリーマン', notes: n.length ? n : ['…特に変わった様子はない'] }; } // ふつうの乗客にしか見えない（しぐさは乗客と同じように見える）
    if (P.pl.buffs && P.pl.buffs.disguise) return { name: 'お年寄り', notes: ['🦯 足もとがおぼつかない…', '🙏 席を譲ってあげたい'] }; // 変装中：見た目はお年寄り
    return { name: P.name + '（ライバル）', notes: [s <= 20 ? '🤢 具合が悪そう…（トドメのチャンス？）' : s < 45 ? '😓 ちょっと疲れている' : '💪 まだ元気そう', P.pl.seat >= 0 ? '💺 座っている' : '🧍 立っている'] };
  }
  // 世界の様子（乗客・座席・アイテムなど）を小さな配列にする。オンライン対戦とリプレイで同じ形を使う
  // T = { k, sentMax, newIds }：新しく出てきた乗客の見た目（nw）を何コマか続けて入れるための記録
  function worldSnap(g, T) {
    const pe = g.people.map((p) => [p.id, r2(p.x), r2(p.z), r2(p.ry), STC.indexOf(p.state), p.seat, p.anim === 'board' ? 1 : p.anim === 'watch' ? 2 : 0, p.sleep, p.expr, p.bubble || '',
      (p.packing ? 1 : 0) | (p.leaving ? 2 : 0) | (p.targetPlayer ? 4 : 0) | (p.priority ? 8 : 0) | (p.stunned > 0 ? 16 : 0) | (p.fleeing ? 32 : 0) | (p.pickT > 0 ? 64 : 0) | (p.sleep && p.oversleep ? 128 : 0) | (p.undercover ? 256 : 0) | (p.anim === 'reach' ? 512 : 0) | (p.bfs === 'windup' ? 1024 : 0) | (p.fake ? 2048 : 0) | (p.hogKind === 'bag' ? 4096 : 0) | (p.state === 'fight' && p.brute ? 8192 : 0),
      p.slot, p.idle, p.dest, p.role || '', Math.round((p.speed || 1) * 10)]);
    for (const p of g.people) if (p.id > T.sentMax) { T.newIds.push([p.id, T.k]); T.sentMax = Math.max(T.sentMax, p.id); }
    T.newIds = T.newIds.filter((a) => a[1] > T.k - 20);
    const nw = {};
    for (const [id] of T.newIds) { const p = SW.person(g, id); if (p) nw[id] = [p.type, p.female, Math.round(p.h * 100), p.look]; }
    // 途中から観戦に来た人のために、ときどき（5 秒ごと）途中で乗ってきた人みんなの見た目も入れる
    if (T.base && T.k % 25 === 0) for (const p of g.people) if (p.id > T.base && !nw[p.id]) nw[p.id] = [p.type, p.female, Math.round(p.h * 100), p.look];
    return {
      k: T.k, t: Math.round(g.t * 100) / 100, ph: g.phase === 'stop' ? 's' : 't', pt: Math.round(g.phaseT * 100) / 100, st: g.station, ds: g.doorSide, nds: g.nextDoorSide || 1, do: g.doorsOpen ? 1 : 0, ann: g.ann || '',
      se: g.seats.map((s) => s.occ === 0 ? 'p' : s.hog ? ((SW.person(g, s.hog) || {}).hogKind === 'bag' ? 'b' : 's') : s.occ > 0 ? 'n' : s.res >= 0 ? 'r' : '-').join(''),
      pe, nw, it: g.items.map((it) => [it.id, it.key, r2(it.x), r2(it.z), it.name]),
      sp: g.speaker && g.speaker.on ? [r2(g.speaker.x), r2(g.speaker.z), g.speaker.broken ? 1 : 0] : 0,
      ch: g.chikan ? [g.chikan.stage, g.chikan.fstate, Math.round(g.chikan.ft * 100), g.chikan.chikanId, g.chikan.victimId] : 0,
      ru: g.runner ? [g.runner.door, g.runner.held ? 1 : 0] : 0,
    };
  }
  // プレイヤー 1 人ぶん（P = { pl, aim, prompt, out, ghost, result, tricks }）
  function plArr(g, P, obs) {
    const b = P.pl, aim = P.aim;
    return [r2(b.x), r2(b.z), r2(b.yaw), r2(b.pitch), b.seat, Math.round(b.stamina * 10) / 10, Math.round(b.karma), b.toku, b.earned, b.combo, Math.round((g.t - b.lastDeedT) * 10),
        P.out ? 1 : 0, P.ghost ? 1 : 0, b.carrying ? [b.carrying.key, b.carrying.name, b.carrying.hint || '', b.carrying.owner == null ? -1 : b.carrying.owner, (b.carrying.ownerLeaving ? 1 : 0) | (b.carrying.ownerGone ? 2 : 0)] : 0, b.buffs, b.mode || '', Math.round(b.modeT * 10), Math.round(b.punchAnim * 100), b.braceHeld ? 1 : 0, b.fakeSleep ? 1 : 0,
        Math.round(b.stagger * 10), Math.round(b.hitFlash * 10), P.prompt ? P.prompt.label : '', P.prompt ? P.prompt.act : '', aim, P.result ? P.result.cause : '', P.tricks, obs, P.result ? (P.result.text || '') : '', b.drinkCount, Math.round(b.confessCD * 10), Math.round(b.mind), b.nav == null ? -1 : b.nav,
        b.ganimT > 0 ? (b.ganim === 'watch' ? 2 : 1) : 0, Math.round((b.ganimT || 0) * 10), b.gpack > g.t ? 1 : 0, b.plat ? 1 : 0, (b.vsBag || []).filter((w) => w.known).map((w) => w.by === g.players.indexOf(P) ? 1 : 0)];
  }
  function mpSendSnap() {
    const g = G; MP.k++;
    const snap = worldSnap(g, MP);
    snap.pl = g.players.map((P, i) => {
      let obs = 0;
      if (!MP.players[i].cpu && i !== MP.me) {
        if (P.aim >= SW.PID) obs = playerObs(g, P.aim - SW.PID, P.pl);
        else if (P.aim >= 0) { const q = SW.person(g, P.aim); if (q) { SW.setCtx(g, i); obs = SW.observe(g, q); SW.setCtx(g, MP.me); } } // その人のメガネ・場所で見る
      }
      return plArr(g, P, obs);
    });
    snap.ev = MP.evRing.slice(-60); snap.sc = MP.scores;
    snap.co = [g.coopRev || 0, g.coopPen || 0, g.players.reduce((m, P, i) => m | (P.down ? 1 << i : 0), 0)]; // 倒れている人（共闘・対戦とも） // 共闘：復活の回数・引かれた点・倒れている人
    if (!MP.loopNet || MP.players.some((p, i) => i !== MP.me && !p.cpu)) net().then((N) => N.set(roomP(MP.code) + '/snap', snap)).catch(() => { }); // 環状線：乱入した人がいるときだけ送る
    mpRecPush(snap, g);
  }
  // ---- オンラインの試合を記録する（共闘・対戦とも。自分の見た様子を 0.2 秒ごと。終わったら「自分のリプレイ」になる）
  function mpRecPush(snap, g) {
    const R = MP.rec; if (!R || MP.spect || R.fr.length >= RP_MAXF) return;
    const f = Object.assign({}, snap); f.ev = MP.recEv.slice(-40); MP.recEv = [];
    if (MP.isHost) { // ホストの自分の様子のカード（送る分には入れていない）
      const P = g.players[MP.me]; let obs = 0;
      if (P.aim >= SW.PID) obs = playerObs(g, P.aim - SW.PID); else if (P.aim >= 0) { const q = SW.person(g, P.aim); if (q) obs = SW.observe(g, q); }
      f.pl = snap.pl.slice(); f.pl[MP.me] = f.pl[MP.me].slice(); f.pl[MP.me][27] = obs;
    }
    R.fr.push(f);
  }
  function mpRecKeep(res, v) {
    const R = MP.rec; MP.rec = null;
    $('mpMyRp').classList.add('hidden'); $('mpKc').classList.add('hidden'); MP.lastKc = null;
    if (!R || R.fr.length < 10) return;
    const mine = res.find((r) => r.uid === MP.uid);
    MYRP = { seed: R.seed, mode: 'online', mp: R.mp, fr: R.fr, n: rankName(), s: v.coop ? v.team : mine ? mine.score : 0, m: 'online', rt: v.coop ? '🤝 共闘・チームのスコア' : mine ? '🌐 オンライン対戦 ' + (res.indexOf(mine) + 1) + '位' : '', at: Date.now() };
    $('mpMyRp').classList.remove('hidden');
    if (G && G.players && R.mp && R.mp.pl) R.mp.pl.forEach((q, i) => { const P = G.players[i]; if (P && P.name && P.name !== '…') q.n = P.name; }); // 環状線：乗ってきた CPU の名前に（はじめは「…」）
    if (MP.kc && R.mp && R.mp.pl && R.mp.pl[MP.kc.by]) R.mp.pl[MP.kc.by].n = MP.kc.name;
    if (MP.kc && R.fr[0] && MP.kc.t >= R.fr[0].t) { MP.lastKc = MP.kc; $('mpKc').textContent = '🎥 キルカメラ：' + MP.kc.name + ' にやられた瞬間を見る'; $('mpKc').classList.remove('hidden'); }
    MP.kc = null;
    if (typeof CompressionStream !== 'undefined') {
      const keep = MYRP;
      gz(JSON.stringify(keep)).then((d) => { if (MYRP !== keep) return; try { localStorage.setItem(MYRP_KEY, d); } catch (e) { try { localStorage.removeItem(MYRP_KEY); } catch (e2) { } } }).catch(() => { });
    }
    return R;
  }
  // ---- 参加者：受け取った様子を手元に写す
  function mkMirrorPerson(id, lk) {
    const L = lk || ['salaryman', 0, 172, { top: '#6c7078', bottom: '#1b1b1d', skin: '#e8b88f', hair: '#2b2018', hairStyle: 'short', glasses: false, mask: false, bag: false, tie: null, topName: '灰色' }];
    return { id, type: L[0], female: L[1], h: L[2] / 100, look: L[3], x: 0, z: 0, ry: 0, state: 'stand', seat: -1, slot: -1, anim: 'none', animT: 0, sleep: 0, expr: 'neutral', bubble: null, idle: 'none', dest: 0, role: null, speed: 1, walkPhase: 0, blink: Math.random() * 4, looks: [], watches: [], priority: 0, _new: true };
  }
  function applyWorld(g, snap, looks, strict) {
    g.t = snap.t; g.phase = snap.ph === 's' ? 'stop' : 'travel'; g.phaseT = snap.pt; g.station = snap.st; g.doorSide = snap.ds; g.nextDoorSide = snap.nds; g.doorsOpen = !!snap.do; g.ann = snap.ann;
    for (let k = 0; k < g.seats.length; k++) { const c = snap.se[k]; g.seats[k].occ = c === 'p' ? 0 : c === 'n' || c === 'b' || c === 's' ? 1 : -1; g.seats[k].res = c === 'r' ? 1 : -1; g.seats[k].hog = c === 'b' || c === 's' ? 1 : 0; g.seats[k].hogBag = c === 'b'; }
    if (snap.nw) for (const id in snap.nw) looks[id] = snap.nw[id];
    const map = new Map(g.people.map((p) => [p.id, p])), next = [];
    for (const a of snap.pe || []) {
      let p = map.get(a[0]);
      if (!p && strict && !looks[a[0]]) continue; // 見た目がまだ届いていない人は、届くまで出さない（観戦の途中参加）
      if (!p) { p = mkMirrorPerson(a[0], looks[a[0]]); p.x = a[1] / 100; p.z = a[2] / 100; p.ry = a[3] / 100; }
      p._tx = a[1] / 100; p._tz = a[2] / 100; p._try = a[3] / 100;
      p.state = STC[a[4]] || 'stand'; p.seat = a[5]; p.anim = a[6] === 1 ? 'board' : a[6] === 2 ? 'watch' : 'none'; p.sleep = a[7]; p.expr = a[8]; p.bubble = a[9] || null;
      const f = a[10]; p.packing = !!(f & 1); p.leaving = !!(f & 2); p.targetPlayer = !!(f & 4); p.priority = f & 8 ? 1 : 0; p.stunned = f & 16 ? 0.2 : 0; p.fleeing = !!(f & 32); p.pickT = f & 64 ? 1 : 0; p.oversleep = !!(f & 128); p.undercover = !!(f & 256); if (f & 512) { p.anim = 'reach'; } p.fake = !!(f & 2048); p.hogKind = f & 4096 ? 'bag' : 'spread'; p.bfs = f & 8192 ? (f & 1024 ? 'windup' : 'idle') : null;
      p.slot = a[11]; p.idle = a[12]; p.dest = a[13]; p.role = a[14] || null; p.speed = a[15] / 10;
      if (p.state === 'seated' && p.seat >= 0) { const s = g.seats[p.seat]; p._tx = s.x; p._tz = s.z; }
      next.push(p);
    }
    g.people = next;
    g.items = (snap.it || []).map((a) => ({ id: a[0], key: a[1], x: a[2] / 100, z: a[3] / 100, name: a[4] }));
    g.chikan = snap.ch ? { stage: snap.ch[0], fstate: snap.ch[1], ft: snap.ch[2] / 100, chikanId: snap.ch[3], victimId: snap.ch[4] } : null;
    g.runner = snap.ru ? { active: true, door: snap.ru[0], held: !!snap.ru[1] } : null;
    g.speaker = snap.sp ? { on: true, x: snap.sp[0] / 100, z: snap.sp[1] / 100, broken: !!snap.sp[2] } : null;
  }
  // プレイヤーの数字（体力・徳など）を写す。場所と向きは呼ぶ側で決める
  function applyPl(g, P, a) {
    const b = P.pl;
    b.seat = a[4]; b.stamina = a[5]; b.karma = a[6]; b.toku = a[7]; b.earned = a[8]; b.combo = a[9]; b.lastDeedT = g.t - a[10] / 10;
    P.out = !!a[11]; P.ghost = !!a[12];
    b.carrying = a[13] ? { key: a[13][0], name: a[13][1], hint: a[13][2] || '', owner: a[13][3] >= 0 ? a[13][3] : null, ownerLeaving: !!(a[13][4] & 1), ownerGone: !!(a[13][4] & 2), weapon: a[13][0] === 'umbrella' ? 3 : 0 } : null; // ☂ 傘は武器
    b.buffs = a[14] || {}; b.mode = a[15] || null; b.modeT = a[16] / 10; b.punchAnim = a[17] / 100; // （2026-12-16：傘を足したときにコメントの中に入っていて、友だちの画面に変装などが届いていなかった）
    b.braceHeld = !!a[18]; b.fakeSleep = !!a[19]; b.stagger = a[20] / 10; b.hitFlash = a[21] / 10;
    P.prompt = a[22] ? { label: a[22], act: a[23] } : null; P.aim = a[24]; P.tricks = a[26];
    if (a[25]) P.result = { cause: a[25], text: a[28] || '' }; b.drinkCount = a[29] || 0; b.confessCD = (a[30] || 0) / 10; b.mind = a[31] == null ? 100 : a[31]; b.nav = a[32] == null ? -1 : a[32];
    if (b.plat && !a[36]) { b.plat = false; b.x = a[0] / 100; b.z = a[1] / 100; } else b.plat = !!a[36]; // 🚉 ホームから車内へ（ドアが閉まって駆け込んだときもホストに合わせる）
    b.ganim = a[33] === 2 ? 'watch' : 'board'; b.ganimT = (a[34] || 0) / 10; b.gpack = a[35] ? g.t + 1 : 0; // 🎭 しぐさ（見た目だけ）
    b.vsBag = (a[37] || []).map((m) => ({ known: true, by: m ? g.players.indexOf(P) : -1 })); // 👛 自分のかばんの財布（見た目だけ）
  }
  function mpApply(snap) {
    if (MP.joinSt === -1 && G && snap.st != null) MP.joinSt = snap.st; // 乱入した駅（結果の駅数に使う）
    if (!G || RP.active || snap.k <= MP.lastK) return;
    MP.lastK = snap.k; MP.snapAt = Date.now();
    const g = G;
    applyWorld(g, snap, MP.looks, MP.spect);
    (snap.pl || []).forEach((a, i) => {
      const P = g.players[i]; if (!P) return;
      const b = P.pl, mine = i === MP.me && !MP.spect;
      const prevSeat = b.seat;
      if (!mine || a[4] >= 0 || prevSeat >= 0 || a[11]) {
        if (mine && (a[4] >= 0 || prevSeat >= 0)) {
          if (a[4] >= 0 || prevSeat !== a[4]) { b.x = a[0] / 100; b.z = a[1] / 100; }
          if (prevSeat !== a[4]) { inp.yaw = a[2] / 100; inp.pitch = 0; }
        } else if (!mine) { b._tx = a[0] / 100; b._tz = a[1] / 100; b._tyaw = a[2] / 100; if (b._init == null || a[4] !== prevSeat) { b.x = b._tx; b.z = b._tz; b.yaw = b._tyaw; b._init = 1; } b.pitch = a[3] / 100; }
      }
      const wasOut = P.out;
      applyPl(g, P, a);
      if (mine) { g.prompt = P.prompt; g.aim = P.aim; MP.myObs = a[27] || null; if (!wasOut && P.out) mpOnOut(); }
      else if (MP.spect && i === MP.me) { g.prompt = P.prompt; g.aim = P.aim; MP.myObs = null; }
    });
    for (const [seq, i, e] of (snap.ev || [])) { if (seq > MP.seen) { MP.seen = seq; if (i === MP.me) G.events.push(e); } }
    MP.scores = snap.sc || MP.scores;
    if (snap.co) { if (g.coop) { g.coopRev = snap.co[0]; g.coopPen = snap.co[1]; } g.players.forEach((P, i) => { P.down = !!(snap.co[2] & (1 << i)); }); }
    mpRecPush(snap, g);
  }
  // ---- 1 コマ
  // 👀 脱落したあと、ほかの人（はじめは倒した相手）の視点で見続ける（2026-11-15・本人）。MP.follow：見ている人。描くときだけその人の体にする
  function mpFrame(dt, t, li) {
    if (MP.follow >= 0 && G) SW.setCtx(G, MP.me);
    mpFrame0(dt, t, li);
    if (MP.follow >= 0 && G && MP.active) { followCheck(); if (MP.follow >= 0) SW.setCtx(G, MP.follow); }
  }
  const followable = (i) => { const P = G && G.players[i]; return !!P && i !== MP.me && !P.out && !P.away; };
  function followSet(i, why) {
    if (!followable(i)) { const k = G.players.findIndex((P, j) => followable(j)); if (k < 0) { followEnd(); return; } i = k; }
    MP.follow = i; MP.watching = true;
    $('mpOut').classList.add('hidden'); $('touch').classList.add('hidden'); document.body.classList.add('replay'); $('spBar').classList.remove('hidden');
    $('spQuit').textContent = MP.loopRide ? '結果へ' : '部屋を出る';
    followName(); if (why) addToast(why, 'warn');
    hud.st = hud.sub = ''; hud.stam = hud.karma = hud.toku = hud.wallet = hud.mind = -1;
  }
  function followName() { const P = G && G.players[MP.follow]; if (P) $('spName').innerHTML = '<i style="background:' + MPCOL[MP.follow] + '"></i>' + nameHtml(P.name); }
  function followCheck() { if (!followable(MP.follow)) { const was = G.players[MP.follow]; const k = G.players.findIndex((P, j) => followable(j)); if (k < 0) followEnd(); else followSet(k, was ? '👀 ' + was.name + (was.away ? ' が降りたので' : ' が脱落したので') + '、ほかの人を見ます' : ''); } }
  function followEnd() { MP.follow = -1; if (G) { SW.setCtx(G, MP.me); G.keepWatch = false; } }
  function mpFrame0(dt, t, li) {
    const g = G, paused = state === 'pause';
    if (paused) li = { yaw: li.yaw, pitch: li.pitch };
    const meP = g.players[MP.me];
    if (MP.isHost) {
      const inputs = MP.players.map((p, i) => p.cpu ? null : i === MP.me ? li : mpRemoteInput(i));
      if (!g.over) SW.updateMulti(g, dt, inputs);
      if (MP.loopNet) loopHostTick(dt); // 🚉 乱入の受け入れ
      g.players.forEach((P, i) => { if (i !== MP.me && P.events.length) { for (const e of P.events) MP.evRing.push([++MP.seq, i, e]); P.events.length = 0; } });
      if (MP.evRing.length > 120) MP.evRing.splice(0, MP.evRing.length - 120);
      SW.setCtx(g, MP.me);
      MP.scoreT -= dt;
      if (MP.scoreT <= 0) { MP.scoreT = 0.5; MP.scores = g.players.map((P, i) => SW.finalScoreOf(g, i).total); SW.setCtx(g, MP.me); }
      MP.snapT -= dt;
      if (MP.snapT <= 0) { MP.snapT = 0.2; mpSendSnap(); }
      if (meP.out && !MP.outShown) mpOnOut();
      if (!meP.out && MP.outShown) mpRevived();
      if (g.over && !MP.resSent) {
        MP.resSent = true; mpSendSnap();
        const res = SW.standings(g).map((r) => Object.assign(r, { uid: r.uid || (r.cpu ? 'cpu' : MP.players[r.i].uid) }));
        if (MP.loopNet) net().then((N) => N.remove(LOOPQ + '/' + MP.code)).catch(() => { });
        net().then((N) => N.update(roomP(MP.code) + '/state', Object.assign({ s: 'done', res }, SW.vsOn(g) ? { vsLog: SW.vsLog(g) } : {}, g.coop ? { coop: 1, team: SW.teamScore(g), rv: g.coopRev, pen: g.coopPen } : {})));
      }
    } else {
      g.t += dt; g.phaseT += dt;
      const b = g.player;
      if (MP.spect) li = {};
      else { b.yaw = inp.yaw; b.pitch = inp.pitch; }
      // 自分の体は手元で動かす（場所だけ送る）
      let mv = false;
      if (MP.spect) { /* 観戦：動かさない */ }
      else if (meP.out) { if (MP.ghost || MP.watching) SW.ghostMove(b, li, dt); }
      else if (meP.down) { /* 倒れているあいだは動かない */ }
      else if (b.seat < 0) { b.braceHeld = !!li.brace; mv = SW.movePlayer(g, b, li, dt); }
      if (li.throwPow != null) { MP.cnt.th = (MP.cnt.th || 0) + 1; MP.thPow = li.throwPow; } if (li.action) MP.cnt.a++; if (li.punch) MP.cnt.p++; if (li.bracePressed) MP.cnt.bp++; if (li.fakeSleep) MP.cnt.fs++;
      if (li.skill != null && li.skill >= 0) { MP.cnt.sk++; MP.skIdx = li.skill; }
      if (li.gesture) { MP.cnt.ge = (MP.cnt.ge || 0) + 1; MP.geK = li.gesture; }
      if (li.vsRep) MP.cnt.rp = (MP.cnt.rp || 0) + 1;
      const edge = !!li.vsRep || !!li.gesture || li.throwPow != null || li.action || li.punch || li.bracePressed || li.fakeSleep || (li.skill != null && li.skill >= 0);
      MP.sendT -= dt;
      if (!MP.spect && (MP.sendT <= 0 || edge)) {
        MP.sendT = 0.1;
        const v = { rp: MP.cnt.rp || 0, pos: [r2(b.x) / 100, r2(b.z) / 100], mv: mv ? 1 : 0, yaw: r2(b.yaw) / 100, pitch: r2(b.pitch) / 100, b: li.brace ? 1 : 0, a: MP.cnt.a, p: MP.cnt.p, bp: MP.cnt.bp, fs: MP.cnt.fs, sk: [MP.cnt.sk, MP.skIdx], th: [MP.cnt.th || 0, Math.round((MP.thPow || 0) * 100) / 100], gh: MP.ghost ? 1 : 0, ge: [MP.cnt.ge || 0, MP.geK || ''] };
        net().then((N) => N.set(roomP(MP.code) + '/inputs/' + MP.uid, v)).catch(() => { });
      }
      // ほかの人・乗客をなめらかに動かす
      const k = Math.min(1, dt * 9);
      for (const p of g.people) {
        if (p._tx == null) continue;
        const dx = p._tx - p.x, dz = p._tz - p.z;
        const d = Math.hypot(dx, dz);
        p.x += dx * k; p.z += dz * k;
        if (d > 0.02 && p.state !== 'seated') p.walkPhase += d * k * 6 * 3;
        let dr = p._try - p.ry; while (dr > Math.PI) dr -= TAU; while (dr < -Math.PI) dr += TAU; p.ry += dr * k;
        if (p.bubble) p.bubbleT = 1;
      }
      g.players.forEach((P, i) => {
        if ((i === MP.me && !MP.spect) || P.pl._tx == null) return;
        P.pl.x += (P.pl._tx - P.pl.x) * k; P.pl.z += (P.pl._tz - P.pl.z) * k;
        if (P.pl._tyaw != null) { let dr = P.pl._tyaw - P.pl.yaw; while (dr > Math.PI) dr -= TAU; while (dr < -Math.PI) dr += TAU; P.pl.yaw += dr * k; }
      });
      for (const P of g.players) P.pl.punchAnim = Math.max(0, P.pl.punchAnim - dt);
      if (meP.out && !MP.outShown && !MP.spect) mpOnOut();
      if (!meP.out && MP.outShown && !MP.spect) mpRevived();
    }
  }
  function mpRevived() { MP.outShown = false; const d = $('downTag'); if (d) d.remove(); $('mpOut').classList.add('hidden'); sfx('clear'); }
  function mpOnOut() {
    MP.outShown = true;
    const P = G.players[MP.me], r = P.result || {};
    if (G.survival && r.cause !== 'clear' && MP.rate) mmRateOnOut(); // レート戦：脱落した時点でレートを書く
    if (r.cause === 'clear') return;
    if (G.coop && r.cause !== 'leave') { // 共闘：倒れて、仲間の復活を待つ
      if (!$('downTag')) { const d = document.createElement('div'); d.id = 'downTag'; d.innerHTML = '🆘 倒れた…<br><small>仲間がそばで「復活させる」を押すのを待とう</small>'; document.body.appendChild(d); }
      return;
    }
    const T = { collapse: '🦵 膝が笑った…', ko: '💥 KO負け', arrest: '🚨 駅員に連行', pko: '👊 トドメを刺された', leave: '途中で降りた', broken: '🧠 心が折れた' }[r.cause] || '脱落…';
    if (G.survival && r.cause === 'pko' && r.byI >= 0 && followable(r.byI)) { followSet(r.byI, '👊 ' + r.by + ' にやられた！ そのまま相手の視点で見ています（「次の人」で切りかえ）'); return; } // 生き残り：倒した相手の視点に自動で切りかえ
    if (G.loopRide && r.cause !== 'leave') { // 環状線：相手（だれかに倒されたらその人・ほかは乗っている CPU）を見続けるか、結果へ
      MP.outBy = r.byI >= 0 ? r.byI : -1;
      $('mpOutT').textContent = T; $('mpOutS').textContent = (r.text || '') + (r.byI >= 0 ? ' ' + r.by + ' の視点で、このまま見続けられます。' : ' ほかの乗客（CPU）の視点で、このまま見続けられます。');
      $('mpGhost').classList.add('hidden'); $('mpGhost').nextElementSibling.classList.add('hidden');
      $('mpWatch').textContent = r.byI >= 0 ? '👀 ' + r.by + ' を見続ける' : '👀 ほかの乗客を見続ける'; $('mpToRes').classList.remove('hidden');
      $('mpOut').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock();
      return;
    }
    $('mpWatch').textContent = '👀 見ているだけ'; $('mpToRes').classList.add('hidden');
    $('mpOutT').textContent = T;
    $('mpOutS').textContent = (r.text || '') + (G.survival ? ' レート戦は倒れたら脱落。順位は脱落した順で決まり、レートはもう書きました。部屋を出ても大丈夫です。' : ' ここまでの徳は記録に残ります。');
    $('mpGhost').classList.toggle('hidden', !!G.survival); $('mpGhost').nextElementSibling.classList.toggle('hidden', !!G.survival); // 生き残り（レート戦）ではニセ乗客なし（勝ち負けに関わるので）
    $('mpOut').classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function mpShowResult(res, v) {
    v = v || {}; { const d = $('downTag'); if (d) d.remove(); }
    MP.active = false; MP.follow = -1; $('spBar').classList.add('hidden'); document.body.classList.remove('replay');
    $('mpOut').classList.add('hidden'); $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); $('mpBoard').classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    state = 'result'; backTo = 'mpres';
    svShow($('svAsk2')); // 📝 常連さんへのアンケート
    const causeJa = { alive: '生き残り', clear: MP.loopRide ? '1 周した' : '終点到着', collapse: '膝が笑った', ko: 'KO負け', arrest: '連行', pko: 'トドメ', leave: '途中で降りた', broken: '心が折れた' };
    let myRank = 0;
    $('mpResList').innerHTML = res.map((r, k) => {
      const me = r.uid === MP.uid; if (me) myRank = k + 1;
      const extra = [r.ride || '', causeJa[r.cause] || '', r.pko ? 'トドメ×' + r.pko : '', r.tricks ? 'いたずら×' + r.tricks : ''].filter(Boolean).join('・');
      return `<div class="mpr ${me ? 'me' : ''}"><span class="n">${k + 1}</span><i style="background:${MPCOL[r.i]}"></i><span class="nm">${nameHtml(r.name)}${r.cpu ? ' 🤖' : tagHtml(r.uid)}${me ? ' <span class="pill">あなた</span>' : ''}<small>${esc(extra)}</small></span><span class="sc">${r.score}</span></div>`;
    }).join('');
    $('mpResNote').textContent = myRank === 1 ? '🎉 あなたの勝ち！' : myRank ? 'あなたは ' + myRank + ' 位' : '';
    $('mpResT').textContent = v.coop ? '🤝 共闘の結果' : G && SW.vsOn(G) && !MP.loopRide ? '🆚 たいせん（フレンド戦）の結果' : MP.loopRide ? '🆚 たいせんの結果' : MP.cpuMode ? '🤖 CPU 戦（' + CPU_LVJ[MP.cpuLv] + '）の結果' : '🏁 オンライン対戦の結果';
    $('mpAgain').textContent = MP.loopRide ? 'もう一回（' + VS_N + ' 人）' : MP.cpuMode ? 'もう一回（' + CPU_LVJ[MP.cpuLv] + '）' : 'もう一回（同じ部屋で）'; $('mpLeave').textContent = MP.cpuMode ? 'タイトルへ' : '部屋を出る';
    if (MP.loopRide) {
      const meR = res.find((r) => r.uid === MP.uid) || {};
      $('mpResNote').innerHTML = (meR.cause === 'clear' ? (G && SW.vsOn(G) ? '🏁 最後まで乗った！ ' : '🏁 1 周した！ ') : '💀 ' + (causeJa[meR.cause] || '脱落') + '… ') + '<b>' + (meR.score || 0) + ' 点</b><br>一緒に乗った ' + (res.length - 1) + ' 人（🤖 CPU ' + res.filter((r) => r.cpu).length + '・👤 プレイヤー ' + res.filter((r) => !r.cpu && r.uid !== MP.uid).length + '）の中で ' + myRank + ' 位';
      track((G && SW.vsOn(G) ? 'たいせん（' + res.length + '人）：' : '環状線（CPU あり）：') + (meR.cause === 'clear' ? '1 周' : '脱落') + '・' + myRank + '位');
    } else if (MP.cpuMode) {
      const meR = res.find((r) => r.uid === MP.uid) || {}, alive = res.filter((r) => r.alive).length;
      $('mpResNote').textContent = myRank === 1 ? '🎉 生き残って勝利！' + (alive === 1 ? '（最後の 1 人）' : '') : meR.alive ? '終点までは生き残った！ でも徳で負けた… ' + myRank + ' 位' : '💀 脱落… ' + myRank + ' 位';
      if (myRank === 1) { profile.cpuWin = profile.cpuWin || {}; profile.cpuWin[MP.cpuLv] = (profile.cpuWin[MP.cpuLv] || 0) + 1; saveProfile(); }
      track('CPU 戦：' + CPU_LVJ[MP.cpuLv] + '：' + myRank + '位');
    }
    { // 🕵 ネタばらし（たいせん）：だれが何をしていたか
      const box = $('vsRecap'), log = v.vsLog || (G && SW.vsOn(G) ? SW.vsLog(G) : null);
      if (log && log.length && G) {
        const L = SW.vsRecap(log, MP.me, G.players.map((P) => P.name)), nMe = L.filter((x) => x.me && !x.mine).length, nHid = log.filter((c) => c.by !== MP.me && !c.nw && !c.caught).length;
        box.querySelector('summary').textContent = '🕵 ネタばらし：この試合の悪いこと ' + L.length + ' 件' + (nHid ? '（だれにも見られなかった ' + nHid + ' 件）' : '') + (nMe ? '・あなたがねらわれた ' + nMe + ' 件' : '');
        box.querySelector('.vsRc').innerHTML = L.map((x) => '<div class="' + (x.mine ? 'mine' : x.me ? 'me' : '') + '"><small>' + esc(x.when) + '</small>' + esc(x.t) + '</div>').join('');
        box.open = false; box.classList.remove('hidden');
      } else box.classList.add('hidden');
    }
    const rec = mpRecKeep(res, v);
    { // 📣 シェア（2026-11-16）：環状線・CPU 戦・オンラインの結果にも、ツッコミの一言と「𝕏 でシェア」
      const P = MP.me >= 0 && G && G.players[MP.me], meR = res.find((r) => r.uid === MP.uid);
      if (P && meR) {
        const ct = meR.cause === 'clear' ? (MP.loopRide ? '🔄 1 周した！' : '🏁 終点まで生き残った！') : meR.cause === 'alive' ? '🏁 最後まで生き残った！' : meR.cause === 'pko' ? '👊 ライバルに沈められた…' : '💀 ' + (causeJa[meR.cause] || '脱落') + '…';
        const R = { multi: true, sc: { total: v.coop ? v.team || 0 : meR.score || 0 }, cause: meR.cause, causeTxt: ct, stats: P.stats, rankTxt: v.coop ? 'チーム' + MP.players.length + '人' : myRank + '位/' + res.length + '人',
          modeTxt: MP.loopRide ? '【環状線】' : MP.cpuMode ? '【CPU 戦・' + CPU_LVJ[MP.cpuLv] + '】' : v.coop ? '【共闘】' : v.rated ? '【レート戦】' : '【フレンド戦】',
          modeLabel: MP.loopRide ? '🔄 環状線' : MP.cpuMode ? '🤖 CPU 戦' : v.coop ? '🤝 共闘' : '⚔ オンライン対戦',
          punch: punchLine({ s: P.stats, cause: meR.cause, by: P.result && P.result.by, pko: meR.pko, koText: P.result && P.result.text, loop: MP.loopRide }), photo: SHOT.raw || rawShot() };
        shareBox($('mpNudge'), R, MP.loopRide ? '環状線の結果' : MP.cpuMode ? 'CPU 戦の結果' : 'オンライン結果');
      } else $('mpNudge').classList.add('hidden');
    }
    if (MP.loopRide && !(G && SW.vsOn(G))) loopSubmit(res.find((r) => r.uid === MP.uid) || {}, rec); // 🏆 環状線のランキング（rec を作ったあとで。前は先に呼んでいてエラーで止まっていた）
    if (MP.isHost && MP.pub && !MP.cpuMode) rpfUpload(rec, res, v);
    if (v.coop) { // 共闘：チームのスコア。人間だけ（CPU なし）なら人数ごとのランキングに載せる（ホストが送る）
      const humans = MP.players.filter((p) => !p.cpu), ok = humans.length === MP.players.length && humans.length >= 2;
      $('mpResNote').innerHTML = `<b style="font-size:20px;color:#ffd447">🤝 チームのスコア ${v.team} 点</b><br>復活 ${v.rv || 0} 回${v.pen ? '（スコアから −' + v.pen + '）' : ''}` + (ok ? '' : '<br>※ CPU がいるので、共闘ランキングには載りません');
      if (ok && MP.isHost && !NET_LOCAL) submitCoop(humans, v.team, v.rv || 0, rec).then((t) => { if (t && state === 'result') $('mpResNote').innerHTML += '<br>' + t; });
      track('オンライン：共闘の結果（' + MP.players.length + '人・' + (v.team >= 2000 ? '2000〜' : v.team >= 1000 ? '1000〜' : '〜999') + '）');
    }
    $('mpAgain').classList.toggle('hidden', !MP.isHost && !MP.loopRide);
    if (!MP.isHost && !MP.loopRide) $('mpResNote').insertAdjacentHTML('beforeend', '<br>（ホストが「もう一回」を押すと、同じ部屋で始まります）');
    if (v.rated) mmRateUpdate(res).then((t) => { if (t && state === 'result') $('mpResNote').insertAdjacentHTML('beforeend', '<br>' + t); return rateRpUpload(rec, res); }).then((t) => { if (t && state === 'result') $('mpResNote').insertAdjacentHTML('beforeend', '<br>' + t); });
    show('mpres');
    sfx(myRank === 1 || v.coop ? 'clear' : 'over');
    if (!v.coop && !MP.cpuMode) track('オンライン：結果 ' + myRank + '位');
  }
  // 🔄 環状線のランキング（2026-11-15・本人）：今日（suwaritai/loopd/{日付}）と歴代（suwaritai/loop）。上位 10 位に入ったらリプレイも（rp の loop・loopd）
  //   環状線は駅の並びがその日みんな同じなので「今日」で比べると公平。遊び方のくせ（style）もここで送る
  async function loopSubmit(meR, rec) {
    if (DB || !fbAllowed || !G || NET_LOCAL) return;
    const sc = Math.max(0, Math.min(30000, Math.round(meR.score || 0))), st = meR.st != null ? meR.st : G.players[MP.me] ? G.players[MP.me].stats.stations || 0 : 0;
    try {
      const F = await firebaseReady(); if (!F) return;
      SW.setCtx(G, MP.me); const y = SW.styleOf(G).slice(0, 200);
      if (st >= 2 && MP.isHost) withTimeout(F.db.ref('suwaritai/style/' + F.uid).set({ n: rankName(), s: sc, y, m: 'loop', t: F.TS }), 10000).catch(() => { });
      if (st < 1) { $('mpResNote').insertAdjacentHTML('beforeend', '<br>（1 駅も進まなかったので、ランキングには載りません）'); return; }
      const R = { sc: { total: sc, title: SW.titleFor(sc, G.player.karma) } };
      const dk = todayKey(), name = rankName();
      const put = async (path) => {
        const ref = F.db.ref(path), old = (await withTimeout(ref.get(), 10000)).val(), better = !old || sc > old.s;
        if (better || old.n !== name) await fbSet(ref, Object.assign({ n: name, s: better ? sc : old.s, ti: better ? R.sc.title : old.ti, t: F.TS }, better ? { v: SCORE_VER } : old.v ? { v: old.v } : {}));
        const myS = better ? sc : old.s, parent = path.slice(0, path.lastIndexOf('/')), hp = histPath(parent);
        if (better) { const nb = histB(sc), ob = old ? histB(old.s) : null; if (ob !== nb) { await histAdd(F, hp, nb, 1); if (ob != null) await histAdd(F, hp, ob, -1); } }
        const rt = await rankOf(F, parent, myS);
        return { rank: rt.rank, total: rt.total, improved: better && !!old, mine: better };
      };
      const day = await put('suwaritai/loopd/' + dk + '/' + F.uid), all = await put('suwaritai/loop/' + F.uid);
      if (state === 'result') $('mpResNote').insertAdjacentHTML('beforeend', '<br>🏆 今日の環状線 ' + rankTxt(day) + '・歴代 ' + (all.rank ? all.rank + '位' : '100位より下') + (all.improved ? '（自己ベスト更新！）' : ''));
      const kinds = [['loopd', day, dk], ['loop', all, 'all']].filter(([, r]) => r.mine && r.rank != null && r.rank <= RP_TOP);
      if (kinds.length && rec && rec.fr && typeof CompressionStream !== 'undefined') {
        const d = await gz(JSON.stringify({ v: 1, seed: rec.seed, mode: 'online', mp: rec.mp, fr: rec.fr }));
        if (d.length <= 900000) {
          for (const [kind, , k] of kinds) {
            await withTimeout(F.db.ref('suwaritai/rp/' + kind + '/' + F.uid).set({ n: name, s: sc, k, d, t: F.TS }), 20000);
            await withTimeout(F.db.ref('suwaritai/rpi/' + kind + '/' + F.uid).set({ n: name, s: sc, k, t: F.TS }), 10000);
          }
          if (state === 'result') $('mpResNote').insertAdjacentHTML('beforeend', '<br>🎬 上位 ' + RP_TOP + ' 位に入ったので、リプレイを載せました');
        }
      }
      track('環状線：ランキングに記録');
    } catch (e) { if (state === 'result') $('mpResNote').insertAdjacentHTML('beforeend', '<br>ランキングに記録できませんでした'); }
  }
  // 🎬 みんなの試合（2026-11-15・本人：フレンド戦などがどう遊ばれているか見たい。名前はガチャの名前だけなので最初から公開）
  //   人間 2 人以上・2 駅以上の試合を、ホストが suwaritai/rpf/{0〜29}（いちばん古い枠に上書き）に送る。一覧は rpfi（小さい目次）
  const RPF_N = 30;
  async function rpfUpload(rec, res, v) {
    try {
      if (!rec || NET_LOCAL || typeof CompressionStream === 'undefined') return;
      const humans = MP.players.filter((p) => !p.cpu); if (humans.length < 2 || !G || (G.station | 0) < 2) return;
      const F = await firebaseReady(); if (!F) return;
      const idx = (await withTimeout(F.db.ref('suwaritai/rpfi').get(), 8000)).val() || {};
      let slot = 0, old = Infinity; for (let k = 0; k < RPF_N; k++) { const t = idx[k] ? idx[k].t || 0 : 0; if (t < old) { old = t; slot = k; } }
      const d = await gz(JSON.stringify({ v: 1, seed: rec.seed, mode: 'online', mp: rec.mp, fr: rec.fr })); if (d.length > 900000) return;
      const meta = { n: humans.map((p) => p.name).join('・').slice(0, 60), s: Math.max(0, Math.min(60000, v.coop ? v.team || 0 : res[0] ? res[0].score : 0)), t: F.TS, m: v.coop ? 'coop' : v.rated ? 'rate' : 'vs', st: Math.min(99, G.station | 0) };
      await withTimeout(F.db.ref('suwaritai/rpf/' + slot).set(Object.assign({ d }, meta)), 20000);
      await withTimeout(F.db.ref('suwaritai/rpfi/' + slot).set(meta), 8000);
      track('みんなの試合に載せた（' + meta.m + '）');
    } catch (e) { }
  }
  async function loadGames(listEl) {
    try {
      const F = await firebaseReady(); if (!F) throw new Error('no');
      const v = (await withTimeout(F.db.ref('suwaritai/rpfi').get(), 8000)).val() || {};
      const arr = Object.keys(v).map((k) => Object.assign({ k }, v[k])).filter((x) => x && x.t).sort((a, b) => b.t - a.t);
      const MJ = { vs: '⚔ 対戦', coop: '🤝 共闘', rate: '🏅 レート戦' };
      const when = (t) => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
      $('rankNote').textContent = '🎬 みんなの試合（新しい ' + RPF_N + ' 試合）。▶ でリプレイ。「👤」で見る人を切りかえ';
      listEl.innerHTML = arr.length ? arr.map((x) => `<div class="rk"><span class="n" style="font-size:11px;width:auto;min-width:44px">${when(x.t)}</span><span class="nm">${String(x.n).split('・').map((m) => nameHtml(dispName(m))).join('<br>')}<div class="ttl">${MJ[x.m] || ''}・${x.st} 駅</div></span><span class="sc">${x.s}</span><button class="rpb" data-rpf="${esc(x.k)}" title="リプレイを見る">▶</button></div>`).join('') : '<p class="small">まだ試合がありません。友だちとフレンド戦をすると、ここに載ります</p>';
    } catch (e) { $('rankNote').textContent = '読み込めませんでした'; }
  }
  // 🏅 対戦レートのリプレイ（2026-11-14・本人）：レート戦が終わって、自分の対戦レートがシーズンの上位 10 人に入っていたら、
  //   自分の見た試合を suwaritai/rpr/{シーズン}/{uid} に載せる（いちばん新しい 1 試合だけ・目次は rpri）。ランキングの 🏅 対戦レートの ▶ で見られる
  async function rateRpUpload(rec, res) {
    try {
      if (!rec || NET_LOCAL || MP.cpuMode || typeof CompressionStream === 'undefined' || !profile.mmr) return '';
      const F = await firebaseReady(); if (!F) return '';
      const season = profile.mmr.s, r = profile.mmr.r;
      const above = (await withTimeout(F.db.ref('suwaritai/mm/r/' + season).orderByChild('r').startAt(r + 0.5).limitToFirst(RP_TOP).get(), 10000)).numChildren();
      if (above >= RP_TOP) return '';
      const d = await gz(JSON.stringify({ v: 1, seed: rec.seed, mode: 'online', mp: rec.mp, fr: rec.fr }));
      if (d.length > 900000) return '';
      const mine = res.find((x) => x.uid === MP.uid), s = Math.max(0, Math.min(30000, Math.round(mine ? mine.score : 0))), n = rankName();
      await withTimeout(F.db.ref('suwaritai/rpr/' + season + '/' + F.uid).set({ n, s, r, d, t: F.TS }), 20000);
      await withTimeout(F.db.ref('suwaritai/rpri/' + season + '/' + F.uid).set({ n, s, r, t: F.TS }), 10000);
      track('レート戦のリプレイを載せた');
      return '🎬 対戦レートの上位 ' + RP_TOP + ' 人に入ったので、この試合のリプレイを載せました';
    } catch (e) { return ''; }
  }
  // 共闘ランキング：suwaritai/coop/{人数}/{メンバーの uid を並べて _ でつなぐ}。前より高いときだけ書く
  async function submitCoop(humans, score, rv, rec) {
    try {
      const F = await firebaseReady(); if (!F) return '';
      const n = humans.length, key = humans.map((p) => p.uid).sort().join('_');
      const ref = F.db.ref('suwaritai/coop/' + n + '/' + key);
      const old = (await withTimeout(ref.get(), 10000)).val();
      if (old && old.s >= score) return '🏆 共闘ランキング（' + n + '人）：前の記録 ' + old.s + ' 点のほうが上';
      await withTimeout(ref.set({ n: humans.map((p) => p.name).join('・').slice(0, 60), s: score, rv, t: F.TS, v: SCORE_VER }), 10000);
      const above = (await withTimeout(F.db.ref('suwaritai/coop/' + n).orderByChild('s').startAt(score + 0.5).limitToFirst(TOP_N).get(), 10000)).numChildren();
      // 上位 10 位ならリプレイも載せる（ホストの見た試合。ランキングの ▶ で見られる）
      if (rec && above < RP_TOP && typeof CompressionStream !== 'undefined') {
        try {
          const d = await gz(JSON.stringify({ v: 1, seed: rec.seed, mode: 'online', mp: rec.mp, fr: rec.fr }));
          if (d.length <= 900000) {
            await withTimeout(F.db.ref('suwaritai/rpc/' + n + '/' + key).set({ n: humans.map((p) => p.name).join('・').slice(0, 60), s: score, d, t: F.TS }), 20000);
            await withTimeout(ref.update({ rp: true }), 10000);
            track('共闘のリプレイを載せた');
          }
        } catch (e) { }
      }
      return '🏆 共闘ランキング（' + n + '人）：' + (above < TOP_N ? (above + 1) + '位' : '100位より下') + (old ? '（チームの記録更新！）' : '') + (rec && above < RP_TOP ? '・🎬 リプレイも載せました' : '');
    } catch (e) { return ''; }
  }
  async function mpAgain() {
    if (MP.loopRide) { await mpLeave(false); loopRideStart(); return; } // 環状線：乱入した人も「もう一回」
    if (!MP.isHost) return;
    if (MP.cpuMode) { const lv = MP.cpuLv; await mpLeave(false); cpuStart(lv); return; }
    const N = await net();
    await N.update(roomP(MP.code), { state: { s: 'lobby', cpu: $('olCpu').checked, mode: MP.modeSel || 'vs', open: MP.openSel ? 1 : 0, pub: MP.pubSel ? 1 : 0 } }); // 操作の記録は残っていても、次の試合で最初の値を基準にするので問題ない
  }
  async function mpLeave(toMenu) {
    const code = MP.code, host = MP.isHost;
    const fm = MP.rate && !MP.rate.done && state !== 'result' ? await mmRateForfeit() : ''; // レート戦を途中で抜けたら負け
    if (MP.rate && !MP.rate.done) await mmRateCancel();
    try {
      const N = await net();
      if (code) {
        if (host) { await N.remove(roomP(code)); if (MP.loopNet) await N.remove(LOOPQ + '/' + code); }
        else if (!MP.spect) { await N.remove(roomP(code) + '/members/' + MP.uid); await N.remove(roomP(code) + '/inputs/' + MP.uid); if (MP.loopNet) await N.remove(roomP(code) + '/join/' + MP.uid); }
      }
    } catch (e) { }
    for (const k in MP.avatars) { scene.remove(MP.avatars[k].H.root); if (MP.avatars[k].tag) scene.remove(MP.avatars[k].tag); if (MP.avatars[k].HD) scene.remove(MP.avatars[k].HD.root); }
    mpReset(); { const d = $('downTag'); if (d) d.remove(); }
    $('mpOut').classList.add('hidden'); $('mpBoard').classList.add('hidden'); $('spBar').classList.add('hidden'); document.body.classList.remove('replay');
    if (toMenu) openOnline(); else titleScreen();
    if (fm) titleToast(fm);
  }
  function mpAbort(msg) {
    const wasActive = MP.active;
    mmRateCancel(); // 試合が止まった（ホストがいなくなった）ときは、負けにしない
    for (const k in MP.avatars) { scene.remove(MP.avatars[k].H.root); if (MP.avatars[k].tag) scene.remove(MP.avatars[k].tag); if (MP.avatars[k].HD) scene.remove(MP.avatars[k].HD.root); }
    mpReset(); { const d = $('downTag'); if (d) d.remove(); }
    $('mpOut').classList.add('hidden'); $('mpBoard').classList.add('hidden'); $('spBar').classList.add('hidden'); document.body.classList.remove('replay');
    titleScreen();
    titleToast(msg);
    if (wasActive) track('オンライン：試合が中断した');
  }
  // ---- 3 人称視点（リプレイと観戦だけ）：見ている人の体を出して、カメラをうしろ上に置く
  let TPV = !!profile.tpv, selfH = null, selfHD = null, camYaw = null;
  const tpvWatch = () => (TPV && (RP.active || (MP.active && MP.spect))) || !!window.__tpvForce;
  let TPVP = !!profile.tpvP; // 遊ぶときの 3 人称（リプレイ・観戦の TPV とは別に覚える）
  const tpvPlay = () => G && SW.vsOn(G) ? profile.tpvVs == null || !!profile.tpvVs : TPVP; // 🆚 たいせんは、はじめから肩ごしの 3 人称（ふだんの遊びとは別に覚える・2026-12-16）
  const tpvOn = () => tpvWatch() || (tpvPlay() && state === 'play' && !RP.active && !(MP.active && MP.spect)); // 🎥 遊んでいるときも 3 人称にできる（2026-12-01・本人）。画面右上の 🎥／キーボードの V // __tpvForce：見た目を確かめる用
  function setTpv(on) {
    TPV = on; profile.tpv = on ? 1 : 0; saveProfile(); camYaw = null;
    document.body.classList.toggle('tpv', tpvWatch());
    for (const id of ['rpTpv', 'spTpv']) if ($(id)) $(id).textContent = on ? '👁 1人称' : '🎥 3人称';
    track(on ? '3人称で見た' : '1人称にもどした');
  }
  // 👴 変装の姿（2026-12-01・本人：本当におじいさん・おばあさんに見えるように）。腰を曲げて杖をつく（poseHuman の H.disg）
  function buildDisg(id, fem, top) {
    const H = buildHuman(fakePerson(id, { type: 'elderly', female: fem, h: 1.52, look: { top, bottom: fem ? '#5a4a52' : '#4a4a4a', skin: '#e9c3a3', hair: '#f4f4f4', hairStyle: fem ? 'bob' : 'short', glasses: true, mask: false, bag: false, tie: null, topName: '' } }));
    const h = H.h, wood = lam('#6b4a2b');
    const cane = new T3.Mesh(new T3.CylinderGeometry(0.014, 0.014, 0.78, 6), wood); cane.position.y = -h * 0.155 - 0.36; H.armR.el.add(cane);
    const crook = new T3.Mesh(new T3.CylinderGeometry(0.014, 0.014, 0.1, 6), wood); crook.rotation.x = Math.PI / 2; crook.position.set(0, -h * 0.155 + 0.02, 0.04); H.armR.el.add(crook);
    H.disg = true; return H;
  }
  function updateSelfFig(g, dt, now) {
    const on = tpvOn() || disgCut > 0; document.body.classList.toggle('tpv', tpvWatch() || disgCut > 0 || (on && g.player.seat >= 0)); // 座っているときの 3 人称は通路から映すので、照準は出さない // 照準を消すのは見ているときだけ（遊ぶときは照準を出す）
    if (!on) { if (selfH) selfH.root.visible = false; if (selfHD) selfHD.root.visible = false; return; }
    if (!selfH && SW.vsOn(g) && g.players[MP.me]) selfH = buildHuman(fakePerson(-99, plLook(MP.me, g.players[MP.me]))); // 🆚 自分も、ほかの人から見える姿（乗客と同じ）で映す
    if (!selfH) selfH = buildHuman(fakePerson(-99, { h: 1.72, look: { top: '#e0703a', bottom: '#22252c', skin: '#f1c9a5', hair: '#1d1612', hairStyle: 'short', topName: 'オレンジ' } }));
    const b = g.player;
    // 変装（👴）しているあいだは、お年寄りの姿で映す
    const dis = !!(b.buffs && b.buffs.disguise);
    if (dis && (!selfHD || selfHD.fem !== disgFem)) { if (selfHD) scene.remove(selfHD.root); selfHD = buildDisg(-98, disgFem, disgFem ? '#b0628a' : '#8a5a34'); selfHD.fem = disgFem; } // おじいさん・おばあさんは変装するたびにランダム
    const H = dis ? selfHD : selfH, fp = H.p;
    selfH.root.visible = false; if (selfHD) selfHD.root.visible = false;
    H.root.visible = !g.over || (g.result && g.result.cause === 'clear');
    const moved = Math.hypot(b.x - fp.x, b.z - fp.z);
    if (b.seat >= 0) { const s = g.seats[b.seat]; fp.state = 'seated'; fp.x = s.x; fp.z = s.z; fp.ry = s.side > 0 ? Math.PI : 0; fp.sleep = b.fakeSleep ? 2 : 0; }
    else { fp.state = moved > 0.004 ? 'walk' : 'stand'; fp.x = b.x; fp.z = b.z; fp.ry = b.yaw + Math.PI; fp.sleep = 0; if (moved > 0.004) fp.walkPhase += moved * 18; fp.speed = 1.6; }
    fp.expr = b.stamina <= 20 ? 'sick' : b.stamina < 45 ? 'worried' : b.punchAnim > 0 ? 'angry' : 'neutral'; fp.exprT = 1;
    poseHuman(H, g, dt, now);
    if (b.punchAnim > 0 && b.seat < 0) { H.armR.sh.rotation.set(-1.55, 0, 0); H.armR.el.rotation.x = -0.1; }
    if (b.vsPick > 0 && b.seat < 0) { H.armR.sh.rotation.set(-0.8, 0, 0.2); H.armR.el.rotation.x = -0.6; } // 🆚 スる手
    umbPose(H, b); // ☂
    if (b.braceHeld && b.seat < 0) { H.armR.sh.rotation.set(-2.85, 0, 0.12); H.armL.sh.rotation.set(-2.85, 0, -0.12); }
    faceState(H, g, now);
  }
  // 3 人称のカメラ：立っているときはうしろ上、座っているときは通路から。車両の外や天井に出ないようにする
  function tpvCamera(g, dt) {
    const pl = g.player;
    if (camYaw == null) camYaw = pl.yaw;
    camYaw += angDiff(camYaw, pl.yaw) * Math.min(1, dt * 3);
    let cx, cz, cy, ty;
    if (!tpvWatch() && pl.seat < 0) { // 遊んでいるとき（立っている）：右肩のうしろから、照準と同じ向きを見る（照準・ボタンがそのまま使える）
      const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw), cp = Math.cos(pl.pitch);
      cx = pl.x - fx * 1.9 * cp + rx * 0.42; cz = pl.z - fz * 1.9 * cp + rz * 0.42; cy = Math.min(1.92, eyeH + 0.3 - Math.sin(pl.pitch) * 1.9);
      cz = Math.max(-1.2, Math.min(1.2, cz)); cx = Math.max(CAR_X0 + 0.4, Math.min(CAR_X1 - 0.4, cx));
      camera.position.set(cx, cy, cz); camera.rotation.set(pl.pitch, pl.yaw, 0); return;
    }
    if (pl.seat >= 0) { const s = g.seats[pl.seat]; cx = s.x + 0.9; cz = -Math.sign(s.z) * 0.35; cy = 1.75; ty = 1.05; }
    else { cx = pl.x + Math.sin(camYaw) * 1.55; cz = pl.z + Math.cos(camYaw) * 1.55; cy = 1.85; ty = 1.4; } // 手すり（高さ 1.98）より下
    cz = Math.max(-1.2, Math.min(1.2, cz)); cx = Math.max(CAR_X0 + 0.4, Math.min(CAR_X1 - 0.4, cx));
    camera.position.set(cx, cy, cz);
    camera.lookAt(pl.seat >= 0 ? g.seats[pl.seat].x : pl.x, ty, pl.seat >= 0 ? g.seats[pl.seat].z : pl.z);
  }
  // ---- ほかのプレイヤーの体（色つきの名札）
  // いま見ている人の番号と体の置き場（オンライン中は MP、オンラインの試合のリプレイ中は RP.mp）
  const avMe = () => RP.active && RP.mp ? RP.mp.me : MP.active && MP.follow >= 0 ? MP.follow : MP.me;
  function updateAvatars(g, dt, now) {
    const rpm = RP.active && RP.mp;
    if (!g.multi || !(MP.active || rpm)) return;
    const AV = rpm ? RP.mp.av : MP.avatars, ME = avMe();
    g.players.forEach((P, i) => {
      let A = AV[i];
      if (A && P.rid && A.rid !== P.rid) { if (A.eye) scene.remove(A.eye); scene.remove(A.H.root); if (A.tag) scene.remove(A.tag); if (A.HD) scene.remove(A.HD.root); A = AV[i] = null; } // 環状線：別の CPU が乗ってきた
      const show = i !== ME && (!P.out || P.down); // 共闘で倒れている仲間も見せる（床に倒れた姿）
      if (!show) { if (A) { if (A.eye) A.eye.visible = false; A.H.root.visible = false; if (A.tag) A.tag.visible = false; if (A.gl) A.gl.visible = false; if (A.HD) A.HD.root.visible = false; } return; }
      const hid = plHidden(g);
      if (A && A.hid !== hid) { scene.remove(A.H.root); if (A.tag) scene.remove(A.tag); if (A.HD) scene.remove(A.HD.root); A = AV[i] = null; }
      if (!A) {
        const fp = hid ? fakePerson(-10 - i, plLook(i, P)) : fakePerson(-10 - i, { female: i % 2, h: i % 2 ? 1.62 : 1.74, look: { top: MPCOL[i], bottom: '#22252c', skin: ['#f1c9a5', '#e8b88f', '#d9a27a', '#f5d6bc'][i], hair: ['#1d1612', '#3a2a1e', '#5a3d25', '#2b2018'][i], hairStyle: ['short', 'bob', 'side', 'pony'][i], glasses: i === 2, mask: false, bag: true, tie: null, topName: '' } });
        A = AV[i] = { hid, rid: P.rid, H: buildHuman(fp), tag: makeSpriteText(P.name + (P.rid ? ' 🤖' : ''), { bg: MPCOL[i], fg: '#fff', noTail: true }) };
        A.tag.scale.set(0.62, 0.155, 1); scene.add(A.tag);
      }
      const b = P.pl;
      { // 👓 メガネで見ても、プレイヤーにはふつうの乗客と同じ「あと N 駅」を出す（ウソの数字・駅ごとに変わる。「次で降りる」は出さない）。ラベルがないとプレイヤーだとばれるので（2026-11-15・本人）
        let gl = '', n = 0;
        if (hid && g.player.buffs.glasses > 0 && !P.down && Math.hypot(b.x - g.player.x, b.z - g.player.z) < 12) { n = 2 + ((((P.rid || 0) * 31 + i * 17 + g.station * 7) >>> 0) % 5); gl = 'あと' + n + '駅'; }
        if (gl !== A.glKey) {
          A.glKey = gl;
          if (A.gl) { scene.remove(A.gl); A.gl.material.map.dispose(); A.gl.material.dispose(); A.gl = null; }
          if (gl) { A.gl = makeSpriteText(gl, { bg: n === 2 ? '#e6c229' : '#5aa9ff', fg: '#fff', noTail: true }); A.gl.scale.set(0.5, 0.125, 1); scene.add(A.gl); }
        }
        if (A.gl) { A.gl.visible = true; A.gl.position.set(b.x, (b.seat >= 0 ? SW.C.EYE_SIT : 1.62) + 0.42, b.z); }
      }
      // 変装（👴）しているあいだは、お年寄りの姿にして名札も消す（ほかの乗客と見分けがつかない）
      const dis = !!(b.buffs && b.buffs.disguise) && !P.down;
      if (dis && !A.HD) A.HD = buildDisg(-30 - i, i % 2, ['#8a5a34', '#b0628a', '#6b7d4a', '#7a5a8a'][i]); // ライバルの変装も、腰を曲げて杖をつく
      if (A.HD) A.HD.root.visible = dis;
      if (dis) { A.H.root.visible = false; A.tag.visible = false; const fd = A.HD.p; const k = Math.min(1, dt * 12); fd.x += (b.x - fd.x) * k; fd.z += (b.z - fd.z) * k; fd.ry = b.yaw + Math.PI; fd.state = b.seat >= 0 ? 'seated' : 'stand'; if (b.seat >= 0) { const s = g.seats[b.seat]; fd.x = s.x; fd.z = s.z; fd.ry = s.side > 0 ? Math.PI : 0; } poseHuman(A.HD, g, dt, now); return; }
      const fp = A.H.p;
      A.H.root.visible = true; A.tag.visible = !hid; // 名札なし（だれがプレイヤーか分からない）
      const moved = Math.hypot(b.x - fp.x, b.z - fp.z);
      if (P.down) { fp.state = 'ko'; fp.x = b.x; fp.z = b.z; }
      else if (b.seat >= 0) { const s = g.seats[b.seat]; fp.state = 'seated'; fp.x = s.x; fp.z = s.z; fp.ry = s.side > 0 ? Math.PI : 0; fp.sleep = b.fakeSleep ? 2 : 0; }
      else {
        // なめらかに動かす（ホストには 0.1 秒ごとにしか位置が届かないので、そのまま置くとカクカクする）
        const k = moved > 1.5 ? 1 : Math.min(1, dt * 12);
        const ox = fp.x, oz = fp.z; fp.x += (b.x - fp.x) * k; fp.z += (b.z - fp.z) * k;
        const st = Math.hypot(fp.x - ox, fp.z - oz);
        let dy = b.yaw + Math.PI - fp.ry; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; fp.ry += dy * Math.min(1, dt * 12);
        fp.state = moved > 0.03 || st > 0.002 ? 'walk' : 'stand'; fp.sleep = 0; if (st > 0.002) fp.walkPhase += st * 18; fp.speed = 1.6;
      }
      fp.anim = b.ganimT > 0 ? b.ganim : 'none'; fp.animT = b.ganimT || 0; fp.packing = b.gpack > g.t && b.seat >= 0; // 🎭 しぐさ
      fp.expr = P.down ? 'dazed' : b.stamina <= 20 ? 'sick' : b.stamina < 45 ? 'worried' : b.punchAnim > 0 ? 'angry' : 'neutral'; fp.exprT = 1;
      poseHuman(A.H, g, dt, now);
      if (b.punchAnim > 0 && b.seat < 0) { A.H.armR.sh.rotation.set(-1.55, 0, 0); A.H.armR.el.rotation.x = -0.1; }
      if (b.vsPick > 0 && b.seat < 0) { A.H.armR.sh.rotation.set(-0.8, 0, 0.2); A.H.armR.el.rotation.x = -0.6; } // 🆚 スる手
      umbPose(A.H, b); // ☂
      { const mp = g.players[ME] && g.players[ME].pl, on = !!(mp && mp.vsSeen && mp.vsSeen[i] > g.t) && !P.down; // 🆚 スるのを見た人の頭の上に 👀
        if (on && !A.eye) { A.eye = makeSpriteText('👀 スった！', { bg: '#c0392b', fg: '#fff', noTail: true }); A.eye.scale.set(0.62, 0.155, 1); scene.add(A.eye); }
        if (A.eye) { A.eye.visible = on; if (on) A.eye.position.set(fp.x, (b.seat >= 0 ? 1.0 : fp.h * 0.93) + 0.55, fp.z); } }
      if (Math.hypot(b.x - g.player.x, b.z - g.player.z) < 11) faceState(A.H, g, now);
      A.tag.position.set(fp.x, P.down ? 0.75 : (b.seat >= 0 ? 1.0 : fp.h * 0.93) + 0.38, fp.z);
    });
  }
  // HUD：みんなのいまの徳
  function updateMpBoard(g) {
    const rpm = RP.active && RP.mp;
    if (!g.multi || !(MP.active || rpm)) return;
    const SC = rpm ? RP.mp.sc : MP.scores, ME = avMe();
    const rows = g.players.map((P, i) => ({ i, P, sc: SC[i] != null ? SC[i] : P.pl.earned })).filter((r) => !r.P.away).sort((a, b) => b.sc - a.sc);
    let html = rows.map((r) => `<div class="${r.P.out && !r.P.down ? 'out' : ''} ${r.i === ME ? 'me' : ''}"><i style="background:${MPCOL[r.i]}"></i>${r.P.down ? (g.coop ? '🆘' : '💫') : ''}${esc(r.P.name.slice(0, 7))}${r.P.pl.good >= 1 ? '<small style="opacity:.8;margin-left:3px">😇' + Math.round(r.P.pl.good) + '</small>' : ''}<b>${r.sc}</b></div>`).join('');
    if (g.coop) html = `<div class="me">🤝 チーム<b>${Math.max(0, rows.reduce((t, r) => t + r.sc, 0) - (g.coopPen || 0))}</b></div>` + html;
    if (html !== MP.boardHtml) { MP.boardHtml = html; $('mpBoard').innerHTML = html; }
  }

  // ================================================================ メインループ
  let lastT = performance.now(), ledT = 0, demoCam = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    try { lobbyTick(dt); } catch (e) { }
    try { loopNowTick(dt); } catch (e) { }
    mmTick(dt).catch(() => { });
    const t = now / 1000;
    if (RP.active && G && (state === 'play' || state === 'pause')) {
      rpTick(dt);
      handleEvents(G); if (hitStop > 0) hitStop -= dt; // リプレイは止めない（演出だけ）
      if (RP.mp) updateMpBoard(G);
      updateHUD(G, dt);
      updateWorld(G, dt, t);
      updateCamera(G, dt, t);
      updateAudio(G, dt);
    } else if (MP.active && G && (state === 'play' || state === 'pause')) {
      faceTick(dt);
      const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + inp.joyX;
      const mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - inp.joyY;
      const li = { mx, mz, yaw: inp.yaw, pitch: inp.pitch, action: inp.action, punch: inp.punch, brace: !!keys.Space || inp.braceTouch, bracePressed: inp.bracePressed, fakeSleep: inp.fakeSleep, skill: inp.skill, throwPow: inp.throwPow, gesture: inp.gesture, gaze: inp.gaze, vsRep: inp.vsRep };
      inp.action = inp.punch = inp.bracePressed = inp.fakeSleep = inp.gaze = false; inp.skill = -1; inp.throwPow = null; inp.gesture = null; inp.vsRep = false;
      mpFrame(dt, t, li);
      if (MP.active && MP.loopNet && !MP.isHost && !MP.spect && !document.hidden && MP.snapAt && Date.now() - MP.snapAt > LOOP_STALL) loopHostLost('止まった'); // ホストのアプリが裏に回った など
      if (MP.active && G) {
        if (MP.rec) for (const e of G.events) MP.recEv.push(e);
        handleEvents(G);
        if (MP.isHost) inp.pitch = G.player.pitch;
        if (state === 'play') updateHUD(G, dt);
        updateMpBoard(G);
        const stop = hitStop > 0; if (stop) hitStop -= dt; else frozenT = t; // 💥 オンラインは見た目だけ止める
        updateWorld(G, stop ? 0 : dt, frozenT);
        updateCamera(G, dt, t);
        updateAudio(G, dt);
      }
    } else if (state === 'play' && G) {
      faceTick(dt);
      const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + inp.joyX;
      const mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - inp.joyY;
      const li = { mx, mz, yaw: inp.yaw, pitch: inp.pitch, action: inp.action, punch: inp.punch, brace: !!keys.Space || inp.braceTouch, bracePressed: inp.bracePressed, fakeSleep: inp.fakeSleep, skill: inp.skill, throwPow: inp.throwPow, gesture: inp.gesture, gaze: inp.gaze, vsRep: inp.vsRep };
      const stop = hitStop > 0; // 💥 ヒットストップ：止めているあいだは決まりを進めない（押したボタンはとっておく）
      if (stop) hitStop -= dt;
      else {
        inp.action = inp.punch = inp.bracePressed = inp.fakeSleep = inp.gaze = false; inp.skill = -1; inp.throwPow = null; inp.gesture = null; inp.vsRep = false;
        const sd = slowT > 0 ? (slowT -= dt, dt * 0.35) : dt;
        if (!G.over) SW.update(G, sd, li);
      }
      if (REC) recTick(G, dt);
      if (G.tutorial) tutTick(G, dt);
      handleEvents(G);
      inp.pitch = G.player.pitch;
      updateHUD(G, dt);
      if (!stop) frozenT = t;
      updateWorld(G, stop ? 0 : dt, frozenT);
      updateCamera(G, dt, t);
      updateAudio(G, dt);
      if (G.over && !pendingResult) { pendingResult = true; setTimeout(finishGame, 2200); $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); }
    } else if (state === 'pause' || state === 'result') {
      if (G) { updateWorld(G, 0, t); if (state === 'result') updateCamera(G, dt, t); }
      updateAudio(null, dt);
    } else if (demo) {
      // タイトル：デモ運転
      SW.update(demo, dt, {}); demo.player.stamina = 100; demo.player.karma = 0; demo.events.length = 0;
      if (demo.over) demo = SW.create({ seed: (Math.random() * 1e9) | 0 });
      updateWorld(demo, dt, t);
      demoCam += dt;
      camera.position.set(Math.sin(demoCam * 0.07) * 5.5 + 0.5, 1.62, Math.sin(demoCam * 0.11) * 0.25);
      camera.rotation.set(-0.05, Math.PI / 2 + Math.sin(demoCam * 0.13) * 0.9, 0);
      fpR.visible = fpL.visible = false;
      updateAudio(demo, dt);
    }
    const lg = G || demo;
    if (lg) {
      ledT -= dt;
      if (ledT <= 0) {
        ledT = 1 / 15;
        const txt = lg.phase === 'travel' ? (Math.floor(t / 5) % 2 ? '次は ' + SW.stationName(lg, lg.station + 1) + ' です' : 'Next ' + (lg.station + 1 < SW.LINE.length ? SW.LINE[lg.station + 1].kana : SW.stationName(lg, lg.station + 1))) : SW.stationName(lg, lg.station) + '　ドアが開きます';
        drawLED(txt, t);
      }
    }
    draw();
    if (SHOT.pending) takeShot();
    if (VR) vrFrame();
  }
  // 起動
  function boot() {
    $('loading').remove();
    titleScreen();
    requestAnimationFrame(frame);
  }
  if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]).then(boot); else boot();
  // テスト用
  window.__SW = { hq: (on) => HQ.set(on), hqInfo: () => HQ.info(), tpvOn: () => [tpvOn(), TPVP, tpvWatch()], rpBegin: (d, o) => rpBegin(d, o), rpSeekTo: (t) => rpSeekTo(t), get RP() { return RP; }, viewNow: (k) => { VW.k = null; if (G) { viewSetup(G, k); VW.tr = 1; } }, setTod: (k) => { todForce = k; todKey = ''; applyTod(); }, get VW() { return VW; }, loopRideStart: () => loopRideStart(), get AW() { return AW; }, get humans() { return humans; }, hardTip, avatarUrl, makeName, camera, tapFace, mpTick: (dt) => { if (MP.active && G) { mpFrame(dt, performance.now() / 1000, { yaw: inp.yaw, pitch: inp.pitch }); handleEvents(G); } }, get MP() { return MP; }, playLandscape, toggleFullscreen, inp, AU, sfx, trainSpeed, VMAX, get G() { return G; }, get state() { return state; }, startGame, titleScreen, humans, profile, finishGame: () => finishGame(), get TUT() { return TUT; }, shareImg: async () => (await drawShareImage(lastResult)).toDataURL('image/jpeg', 0.9), shareText: () => shareText(lastResult), punchLine, get lastResult() { return lastResult; } };
})();
