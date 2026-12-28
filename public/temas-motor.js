// ---------------------------------------------------------------------------
// 🎬 O motor do fundo animado dos temas (v0.193) — o mesmo no painel, nas configurações e no mini Mesa do celular.
// Os overlays da live NÃO carregam este arquivo: o tema é a cara do programa, não da transmissão.
//
// O que mora aqui:
//  • os efeitos soltos (aurora, estrelas, neve, bolhas, grade, confete, fogos, bandeirinhas) e as CENAS (manhã de sol,
//    noite polar, fundo do mar, sala de radar, virada na praia, noite de desfile, jardim da Páscoa, arraial, caixa de
//    brinquedos, mansão mal-assombrada), cada uma com o seu cenário; e a vila do Natal, que é só cenário;
//  • o CENÁRIO (o que fica parado) é desenhado uma vez só, em dois canvas próprios: a cada quadro, custo zero. Dá para pôr
//    o cenário de uma cena atrás de qualquer efeito, ou nenhum;
//  • os números DESLIZAM até o pedido: mexer num controle não dá tranco. Devagar é calmo de verdade, não câmera lenta (a
//    velocidade muda o quanto as coisas andam; o balanço, o giro e o brilho seguem num ritmo natural);
//  • a FLUIDEZ: «leve» (de fábrica) desenha só os quadros que o movimento pede, no máximo 30 por segundo — nunca mais do
//    que o motor antigo desenhava; «auto» vai até o máximo da tela; «manual» é o número escolhido. Se desenhar ficar caro
//    ou a tela perder quadros, ele se segura sozinho;
//  • para com a aba escondida, com ♿ «reduzir animações» e com o «reduzir movimento» do sistema (o cenário fica, parado).
// As opções (temaAnimOpcoes), as cores e a lista dos temas moram no render.js, que carrega antes.

// os Hz de uma tela, arredondados para as taxas de sempre (59,94 → 60; 143,9 → 144). Sem teto
const TAXAS_TELA = [24, 25, 30, 48, 50, 60, 72, 75, 85, 90, 100, 120, 144, 160, 165, 170, 175, 180, 200, 240, 280, 300, 360, 480, 500, 540, 600, 720, 750, 1000, 1500];
function hzArredondado(h) { for (const x of TAXAS_TELA) if (Math.abs(h - x) <= x * 0.025) return x; return Math.max(1, Math.round(h)); }
// os Hz pelos intervalos entre os quadros que o navegador deu: o quartil de baixo (os que vieram na hora; quadro atrasado
// não conta)
function hzDosIntervalos(iv) { const s = iv.filter((d) => d > 0.25 && d < 120).sort((a, b) => a - b); return s.length ? hzArredondado(1000 / s[Math.floor(s.length * 0.25)]) : 60; }

// o que os canvas do cenário e as luzes da vila precisam de CSS (uma vez por página)
function garantirCssDoMotor() {
  if (document.getElementById('obs-motor-css')) return;
  const st = document.createElement('style');
  st.id = 'obs-motor-css';
  // (as luzes e a fumaça andam em passos de 1/15 s, todos juntos: lisas no olho, e a tela não é composta a 60+ por segundo)
  st.textContent = `
    .obs-anim-tela { transition: opacity 0.6s; }
    #obs-tema-ceu, #obs-tema-chao { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; display: block; }
    #obs-tema-luzes { position: fixed; inset: 0; pointer-events: none; overflow: hidden; contain: strict; }
    #obs-tema-luzes i { position: absolute; width: 7px; height: 7px; margin: -3px; border-radius: 50%; background: var(--c); box-shadow: 0 0 9px 3px var(--c); animation: obsVilaLuz 2.8s steps(21) infinite; will-change: opacity; }
    #obs-tema-luzes b { position: absolute; width: 12px; height: 12px; border-radius: 50%; background: radial-gradient(circle, rgba(230,240,250,.55), rgba(230,240,250,0) 70%); opacity: 0; animation: obsVilaFumaca 8s steps(96) infinite; }
    @keyframes obsVilaLuz { 0%, 100% { opacity: 1; } 50% { opacity: .12; } }
    @keyframes obsVilaFumaca { 0% { transform: translate(-6px, 0) scale(.6); opacity: 0; animation-timing-function: steps(24); } 20% { transform: translate(0, -18px) scale(1.3); opacity: .8; } 100% { transform: translate(26px, -90px) scale(4.2); opacity: 0; } }
    body.a11y-sem-animacao #obs-tema-luzes :is(i, b) { animation: none; }
    @media (prefers-reduced-motion: reduce) { #obs-tema-luzes :is(i, b) { animation: none; } .obs-anim-tela { transition: none; } }
    @media print { #obs-tema-ceu, #obs-tema-chao, #obs-tema-luzes, .obs-anim-tela { display: none !important; } }
  `;
  (document.head || document.documentElement).appendChild(st);
}

function criarAnimadorFundo(canvas) {
  garantirCssDoMotor();
  canvas.classList.add('obs-anim-tela');
  const ctx2d = (c) => c.getContext('2d');
  const ctx = ctx2d(canvas);
  // as placas dos cenários (QUENTÃO, PAMONHA…) saem no idioma escolhido
  const placa = (t) => (window.OBS_I18N ? OBS_I18N.t(t) : t);
  // o letreiro no meio da placa, na cor da vez: a palavra traduzida que não cabe encolhe
  function letreiro(c, texto, x, y, larg, px, peso) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = peso + ' ' + px + 'px Georgia, serif';
    const w = c.measureText(texto).width;
    if (w > larg) c.font = peso + ' ' + (px * larg / w) + 'px Georgia, serif';
    c.fillText(texto, x, y);
  }
  let efeito = 'nenhuma';
  let forca = 0.6, forcaAlvo = 0.6; // a força na tela desliza até a pedida
  let alvo = temaAnimOpcoes({});    // o que foi pedido
  let op = { ...alvo };             // o que está na tela agora (os números deslizam até o pedido)
  let cores = { destaque: '#7c4dff', texto: '#ffffff', fundo: '#14161c', particula: '#ffffff' };
  let claro = false; // fundo claro: partículas na cor de destaque, aurora escurecendo
  let itens = [];
  let extras = { poeira: [], nebulosa: [], cadentes: [], estouros: [] };
  let rodando = false;
  let ultimo = 0;
  let W = 0, H = 0, escala = 1;
  // 🌬 quanto tempo (ms) cada número leva para andar ~63% do caminho até o pedido
  const SUAVES = { tamanho: 350, brilho: 450, cintilacao: 600, cadentes: 600, nebulosa: 700, rastro: 400, horizonte: 500, vento: 900 };
  const TAU_VELOCIDADE = 700, TAU_FORCA = 500;
  let lv = 0;                         // ln(velocidade na tela ÷ 100%)
  let relogio = 0, relogioVida = 0;   // ms de caminho (anda com a velocidade) e de vida (balanço, giro, brilho)
  let rolagem = 0, listras = 0;       // grade: as linhas correndo para a pessoa e as listras do sol subindo
  let restoRastro = 1;                // rastro: quanto do quadro anterior ainda falta apagar
  // 🎞 a tela (Hz medidos), o compasso (de quantos em quantos quadros da tela desenhar), o movimento (quantos
  // quadros ele pede) e o governador (o quanto desenhar custa; quadros que a tela perdeu)
  let custo = 0, desdeTroca = 0, quadros = 0, capCusto = Infinity;
  let quadroTela = 1000 / 60, hzTela = 60, hzEntregue = 60, tMelhor = 0, medida = false, tTela = 0, intervalos = [], contaMedida = 0;
  let pulados = 0, proximo = 0, nAgora = 1, qpsAgora = 60, forcar = true;
  let mudanca = 0, necessidade = 30, deslizando = false, geracao = 0;
  // 🌨 parando devagar (a neve para de cair: ninguém nasce lá em cima) e, depois de parar assim, voltar entrando
  let terminando = false, tTerminar = 0, aoTerminar = null, entrar = false;
  let chamadas = 0, perdidos = 0, tJanela = 0, perdaPct = 0, desenhosJanela = 0, qpsMedido = 0;
  const PASSO_PX = 0.6, BRILHO_PX = 10; // cada quadro anda no máximo ~0,6 px; 6% de brilho = 0,6 px
  // 👮 o teto que a página põe (o Guarda da Live, quando a transmissão aperta): quadros por segundo (qps), fração dos Hz da
  // tela (fracao: 0,5 = metade), resolução (1 = a da tela, sem a ampliação; 0,5 = metade) e pausa. Tudo null = sem teto
  let teto = { qps: null, fracao: null, res: null, pausar: false };
  const QPS_LEVE = 30;                // o teto da fluidez «leve»
  let ensaioVirada = 0;               // 🎆 até quando vale o ensaio do show da virada (performance.now)
  const reduzido = () => document.body.classList.contains('a11y-sem-animacao')
    || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hexRgb = corHexRgb;
  const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`; };
  const rnd = Math.random;
  // as cores da vez: do tema (destaque + irmãs) ou as três personalizadas
  function paleta() {
    if (op.cores === 'personalizadas') return [op.cor1, op.cor2, op.cor3];
    return [cores.particula, cores.destaque, corGirar(cores.destaque, 40, 0.1, 0.1)];
  }
  // ✨ as cores das estrelas: brancas, azuladas, douradas e alaranjadas (como
  // nas fotos do James Webb), com a cor de destaque do tema entre elas
  function paletaEstrelas() {
    if (op.cores === 'personalizadas') return [op.cor1, op.cor1, op.cor2, op.cor3, op.cor1];
    return ['#ffffff', '#bcd2ff', '#fff3c4', '#ffc98a', claro ? cores.destaque : corGirar(cores.destaque, 0, 0, 0.2)];
  }
  // 💡 halos: um sprite por cor (gradiente radial), desenhado escalado — muito
  // mais barato que shadowBlur a cada quadro
  const sprites = new Map();
  function halo(cor) {
    let s = sprites.get(cor);
    if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = 64;
    const c = ctx2d(s);
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, rgba('#ffffff', 1)); g.addColorStop(0.18, rgba(cor, 0.9)); g.addColorStop(0.45, rgba(cor, 0.25)); g.addColorStop(1, rgba(cor, 0));
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    sprites.set(cor, s);
    return s;
  }
  const desenharHalo = (x, y, r, cor, a) => { if (r < 0.5 || a <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(halo(cor), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; };
  const TAU = Math.PI * 2;
  // cantos arredondados também onde o navegador não tem roundRect (antes do Chrome 99 e do Safari 16): um tablet antigo na Mini Mesa
  const cantos = (c, x, y, w, h, r) => {
    if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
    r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  };
  const corDe = (i, padrao) => (op.cores === 'personalizadas' ? [op.cor1, op.cor2, op.cor3][i % 3] : padrao);
  const sorte = (s) => { let x = s >>> 0 || 1; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; };
  // as figuras prontas (desenhadas uma vez por cor e tamanho; depois é só carimbar)
  const artes = new Map();
  function arte(chave, w, h, desenho) {
    let s = artes.get(chave);
    if (s) return s;
    s = document.createElement('canvas'); s.width = Math.max(1, Math.ceil(w)); s.height = Math.max(1, Math.ceil(h));
    desenho(ctx2d(s), s.width, s.height);
    artes.set(chave, s);
    return s;
  }
  const carimbar = (img, x, y, rot = 0, sx = 1, sy = sx, a = 1) => {
    if (a <= 0.004) return;
    const c = Math.cos(rot), s = Math.sin(rot);
    ctx.globalAlpha = Math.min(1, a); ctx.setTransform(c * sx, s * sx, -s * sy, c * sy, x, y);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
  };
  const soltar = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; };
  const grad = (c, x0, y0, x1, y1, ...p) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i < p.length; i += 2) g.addColorStop(p[i], p[i + 1]); return g; };
  const gradR = (c, x, y, r, ...p) => { const g = c.createRadialGradient(x, y, 0, x, y, r); for (let i = 0; i < p.length; i += 2) g.addColorStop(p[i], p[i + 1]); return g; };
  const bola = (c, x, y, r, cor) => { if (cor) c.fillStyle = cor; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fill(); };
  const oval = (c, x, y, rx, ry, rot, cor) => { if (cor) c.fillStyle = cor; c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU); c.fill(); };
  const poli = (c, pts, cor) => { if (cor) c.fillStyle = cor; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); };
  // um morro: a linha é uma soma de ondas (semente fixa: redimensionar não muda a paisagem)
  const morro = (c, W, H, base, alt, sem, cor, dentes) => {
    const r = sorte(sem), a = r() * 9, b = r() * 9, d = r() * 9;
    c.fillStyle = cor; c.beginPath(); c.moveTo(0, H);
    for (let i = 0; i <= 160; i++) { const u = (i / 160) * (W / H); c.lineTo((i / 160) * W, base - alt * (0.5 + 0.3 * Math.sin(u * 2.1 + a) + 0.2 * Math.sin(u * 4.7 + b) + (dentes || 0) * Math.sin(u * 23 + d))); }
    c.lineTo(W, H); c.closePath(); c.fill();
  };
  const alturaMorro = (u, sem, dentes) => { const r = sorte(sem), a = r() * 9, b = r() * 9, d = r() * 9; return 0.5 + 0.3 * Math.sin(u * 2.1 + a) + 0.2 * Math.sin(u * 4.7 + b) + (dentes || 0) * Math.sin(u * 23 + d); };
  const nuvem = (chave, w, corA, corB) => arte(chave, w, w * 0.5, (c, x, y) => {
    c.fillStyle = grad(c, 0, y * 0.1, 0, y * 0.95, 0, corA, 1, corB);
    c.beginPath(); c.arc(x * 0.24, y * 0.66, y * 0.24, 0, TAU); c.arc(x * 0.42, y * 0.44, y * 0.36, 0, TAU); c.arc(x * 0.62, y * 0.52, y * 0.3, 0, TAU); c.arc(x * 0.8, y * 0.7, y * 0.2, 0, TAU);
    c.rect(x * 0.24, y * 0.62, x * 0.56, y * 0.28); c.fill();
  });

  // onde a página deixa ver o fundo: os retângulos dos cartões e das teclas (conferidos a cada 3 s) — os fogos
  // estouram de preferência fora deles
  let cartoes = [], cartoesT = 0;
  function coberto(x, y) {
    const n = performance.now();
    if (n - cartoesT > 3000) { cartoesT = n; cartoes = [...document.querySelectorAll('.card,.chat-item,.trilha-tecla')].slice(0, 60).map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left / innerWidth, r.top / innerHeight, r.right / innerWidth, r.bottom / innerHeight]); }
    return cartoes.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
  }

  const CENAS = {};

  // ☀️ MANHÃ DE SOL: o sol com os raios girando, nuvens passando, passarinhos em bando, colinas e sementes de dente-de-leão
  CENAS.manha = {
    ceu(c, W, H) {
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#a9d5f7', 0.45, '#d9edfb', 0.75, '#fff6e2', 1, '#fff1d6'); c.fillRect(0, 0, W, H);
      c.fillStyle = gradR(c, W * 0.86, H * 0.16, H * 0.7, 0, 'rgba(255,244,196,.95)', 0.25, 'rgba(255,232,160,.45)', 1, 'rgba(255,232,160,0)'); c.fillRect(0, 0, W, H);
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(5);
      morro(c, W, H, H * 0.93, H * 0.24, 11, '#c4dfe6'); morro(c, W, H, H * 0.96, H * 0.2, 23, '#a9d6b4');
      morro(c, W, H, H * 0.99, H * 0.15, 37, '#86c589');
      // árvores redondas, uma casinha com chaminé e o caminho
      for (let i = 0; i < 22; i++) { const u = r(), x = u * W, y = H * 0.99 - H * 0.15 * alturaMorro(u * W / H, 37) + U, s = U * (1.6 + r() * 2.2);
        c.fillStyle = '#7b5b3e'; c.fillRect(x - s * 0.1, y - s * 0.7, s * 0.2, s * 0.9); bola(c, x, y - s * 1.3, s * 0.8, ['#5fae6c', '#6fbb74', '#4f9f62'][i % 3]); bola(c, x - s * 0.25, y - s * 1.55, s * 0.32, 'rgba(255,255,220,.25)'); }
      const cx = W * 0.2, cy = H * 0.99 - H * 0.15 * alturaMorro(0.2 * W / H, 37) + U * 1.4;
      c.fillStyle = '#fff7ea'; c.fillRect(cx - U * 3, cy - U * 4, U * 6, U * 4.4); poli(c, [[cx - U * 3.8, cy - U * 3.8], [cx, cy - U * 7.4], [cx + U * 3.8, cy - U * 3.8]], '#d9694a');
      c.fillStyle = '#b85238'; c.fillRect(cx + U * 1.4, cy - U * 7.6, U * 1, U * 2.4); c.fillStyle = '#7aa8c4'; c.fillRect(cx - U * 2, cy - U * 2.9, U * 1.4, U * 1.4); c.fillStyle = '#8a5a3c'; c.fillRect(cx + U * 0.4, cy - U * 2.6, U * 1.5, U * 3);
      morro(c, W, H, H * 1.01, H * 0.1, 53, '#6cb673');
      for (let i = 0; i < 90; i++) { const u = r(), x = u * W, y = H * 1.01 - H * 0.1 * alturaMorro(u * W / H, 53) + r() * U * 5; bola(c, x, y, U * (0.16 + r() * 0.2), ['#fff', '#ffe066', '#ffb3c6', '#fff'][i % 4]); }
    },
    semear(n) {
      for (let i = 0; i < 5; i++) itens.push({ t: 'nuvem', x: rnd() * 1.2 - 0.1, y: 0.05 + rnd() * 0.32, s: 0.6 + rnd() * 0.9, v: 0.5 + rnd() * 0.7, k: i % 2 });
      for (let i = 0; i < n * 0.4; i++) itens.push({ t: 'semente', x: rnd(), y: rnd(), p: rnd(), f: rnd() * TAU, v: 0.6 + rnd() * 0.8 });
      extras.aves = { x: -0.2, y: 0.18, prox: 2500, n: 0, dir: 1 }; extras.fumaca = [];
    },
    quadro(q) {
      const { U } = q, b = op.brilho / 100;
      const raios = arte('raios', H * 1.3, H * 1.3, (c, w) => { c.translate(w / 2, w / 2); for (let i = 0; i < 14; i++) { c.rotate(TAU / 14); c.fillStyle = grad(c, 0, 0, w / 2, 0, 0.1, 'rgba(255,240,170,.55)', 1, 'rgba(255,240,170,0)'); c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, -w * (i % 2 ? 0.032 : 0.05)); c.lineTo(w / 2, w * (i % 2 ? 0.032 : 0.05)); c.fill(); } });
      const sx = W * 0.86, sy = H * 0.16, giro = q.R * 0.03;
      carimbar(raios, sx, sy, giro, 1 + 0.03 * Math.sin(q.RV * 0.7), undefined, (0.25 + 0.75 * b) * (0.35 + forca * 0.65)); mudou(H * 0.4 / escala * 0.03 * q.dt / 1000 * q.v);
      soltar(); if (q.solo) { bola(ctx, sx, sy, U * 5.2 * q.k, 'rgba(255,226,120,.55)'); bola(ctx, sx, sy, U * 4.4 * q.k, corDe(0, '#ffd34d')); }
      const nv = [nuvem('nuvemA', U * 30, 'rgba(255,255,255,.96)', 'rgba(214,231,246,.85)'), nuvem('nuvemB', U * 24, 'rgba(255,255,255,.9)', 'rgba(255,238,222,.8)')];
      const sem = arte('semente' + corDe(1, ''), 34, 46, (c) => { c.strokeStyle = corDe(1, '#7fa3bd'); c.lineWidth = 1.2; c.beginPath(); c.moveTo(17, 40); c.lineTo(17, 18); c.stroke(); for (let i = 0; i < 11; i++) { const a = -Math.PI + (i / 10) * Math.PI; c.beginPath(); c.moveTo(17, 18); c.lineTo(17 + Math.cos(a) * 13, 18 + Math.sin(a) * 13); c.stroke(); bola(c, 17 + Math.cos(a) * 13, 18 + Math.sin(a) * 13, 1.7, '#fff'); } oval(c, 17, 41, 1.8, 3.6, 0, '#8a6a4a'); });
      for (const i of itens) {
        if (i.t === 'nuvem') { i.x += (0.0000045 * i.v * q.v + q.vento * 0.12) * q.dt; if (i.x > 1.25) i.x = -0.25; if (i.x < -0.25) i.x = 1.25; andou(i, i.x * W, i.y * H); carimbar(nv[i.k], i.x * W, i.y * H, 0, i.s, i.s, 0.45 + forca * 0.5); }
        else { i.f += q.dt * 0.0011 * q.vV; i.x += (0.000012 * i.v * q.v + q.vento * 0.6 * (0.5 + i.p)) * q.dt; i.y += (0.000006 * Math.sin(i.f * 0.7) - 0.000004) * q.dt * q.v * 2; if (i.x > 1.04) { i.x = -0.04; i.y = rnd(); } if (i.x < -0.04) i.x = 1.04; if (i.y < -0.05) i.y = 1.03; if (i.y > 1.06) i.y = -0.04;
          const x = i.x * W, y = (i.y + 0.012 * Math.sin(i.f)) * H; andou(i, x, y); carimbar(sem, x, y, 0.35 * Math.sin(i.f * 0.8) + 0.25, (0.35 + i.p * 0.55) * escala * q.k, undefined, 0.35 + forca * 0.5); }
      }
      soltar();
      const av = extras.aves; av.prox -= q.dt * q.vV;   // o bando passa de vez em quando, em V
      if (av.prox < 0 && !av.n) { av.n = 5 + Math.floor(rnd() * 5); av.dir = rnd() < 0.5 ? 1 : -1; av.x = av.dir > 0 ? -0.15 : 1.15; av.y = 0.08 + rnd() * 0.25; }
      if (av.n) { av.x += av.dir * 0.00005 * q.dt * q.rap; mudou(2); ctx.strokeStyle = corDe(2, '#3b5a78'); ctx.lineWidth = Math.max(1.1, U * 0.18); ctx.lineCap = 'round';
        for (let i = 0; i < av.n; i++) { const lado = i % 2 ? 1 : -1, j = Math.ceil(i / 2), x = (av.x - av.dir * j * 0.018) * W, y = av.y * H + lado * j * U * 1.6 + U * Math.sin(q.RV * 1.4 + i), b2 = Math.sin(q.RV * 9 + i * 1.3) * U * 0.7, s = U * 1.1 * q.k; ctx.beginPath(); ctx.moveTo(x - s, y - b2); ctx.quadraticCurveTo(x - s * 0.4, y - b2 * 0.4 - s * 0.3, x, y); ctx.quadraticCurveTo(x + s * 0.4, y - b2 * 0.4 - s * 0.3, x + s, y - b2); ctx.stroke(); }
        if (av.x > 1.25 || av.x < -0.25) { av.n = 0; av.prox = 14000 + rnd() * 16000; } }
      if (q.solo) {   // a fumacinha da chaminé
        const cx = W * 0.2 + U * 1.9, cy = H * 0.99 - H * 0.15 * alturaMorro(0.2 * W / H, 37) - U * 6.4;
        if (rnd() < q.dt * 0.0011 * q.vV) extras.fumaca.push({ v: 0, f: rnd() * TAU });
        extras.fumaca = extras.fumaca.filter((o) => (o.v += q.dt * 0.00022 * q.vV) < 1);
        for (const o of extras.fumaca) { mudou(0.4); bola(ctx, cx + Math.sin(o.v * 5 + o.f) * U + o.v * U * 4, cy - o.v * U * 8, U * (0.5 + o.v * 1.6), 'rgba(255,255,255,' + (0.6 * (1 - o.v)).toFixed(3) + ')'); }
      }
    },
  };

  // 🌌 NOITE POLAR (tema Aurora): as cortinas ondulam por trás das montanhas nevadas e aparecem de cabeça para baixo no lago
  CENAS.boreal = {
    naFrente: true, horizonte: 0.86,
    ceu(c, W, H) {
      const r = sorte(9), h = H * this.horizonte;
      c.fillStyle = grad(c, 0, 0, 0, h, 0, '#030716', 0.6, '#081a33', 1, '#0f3550'); c.fillRect(0, 0, W, h);
      c.fillStyle = grad(c, 0, h, 0, H, 0, '#0d3048', 0.5, '#071b30', 1, '#040c1a'); c.fillRect(0, h, W, H - h);
      for (let i = 0; i < 260; i++) { const y = Math.pow(r(), 1.4) * h, a = 0.25 + r() * 0.7; c.fillStyle = 'rgba(225,240,255,' + a.toFixed(2) + ')'; const s = 0.5 + r() * r() * 1.7; c.fillRect(r() * W, y, s, s); }
    },
    chao(c, W, H) {
      const h = H * this.horizonte, r = sorte(31), U = H / 100;
      const serra = (n, alt, cor, neve, sem) => { const q = sorte(sem), p = []; for (let i = 0; i <= n; i++) p.push([(i / n) * W * 1.1 - W * 0.05, h - alt * H * (i % 2 ? 0.55 + q() * 0.45 : 0.12 + q() * 0.2)]);
        poli(c, [[-W * 0.1, h], ...p, [W * 1.1, h]], cor);
        for (let i = 1; i < n; i += 2) { const [x, y] = p[i], e = p[i - 1], d = p[i + 1], f = 0.34, a = [x + (e[0] - x) * f, y + (e[1] - y) * f], b = [x + (d[0] - x) * f, y + (d[1] - y) * f];
          poli(c, [[x, y], b, [x + (b[0] - x) * 0.55, y + (b[1] - y) * 0.8], [x + (b[0] - x) * 0.25, b[1] + U], [x, y + (b[1] - y) * 0.7], [x + (a[0] - x) * 0.4, a[1] + U * 0.8], [x + (a[0] - x) * 0.6, y + (a[1] - y) * 0.75], a], neve); } };
      serra(13, 0.26, '#12304a', 'rgba(190,230,245,.5)', 3); serra(10, 0.19, '#0b2136', 'rgba(205,240,250,.62)', 8);
      // a margem com os pinheiros (e o reflexo deles na água)
      const pinho = (x, s, dir, cor) => { c.fillStyle = cor; for (let k = 0; k < 4; k++) { const y0 = h - dir * s * (0.12 + k * 0.22), lw = s * (0.26 - k * 0.055); poli(c, [[x - lw, y0], [x + lw, y0], [x, y0 - dir * s * 0.36]], cor); } c.fillRect(x - s * 0.02, Math.min(h, h - dir * s * 0.14), s * 0.04, s * 0.14); };
      for (let i = 0; i < W / H * 46; i++) { const x = r() * W, d = Math.abs(x / W - 0.5) * 2, s = U * (3 + r() * 5) * (0.5 + d * 1.1); pinho(x, s * 0.8, -1, 'rgba(3,12,22,.5)'); pinho(x, s, 1, i % 3 ? '#04101d' : '#061726'); }
      c.fillStyle = grad(c, 0, h, W, h, 0, 'rgba(180,240,255,.05)', 0.5, 'rgba(200,250,255,.5)', 1, 'rgba(180,240,255,.05)'); c.fillRect(0, h - 0.7, W, 1.6);
      // placas de gelo na beira
      for (let i = 0; i < 26; i++) { const y = h + U * (2 + r() * 22), x = r() * W, l = U * (3 + r() * 9) * ((y - h) / (H - h) + 0.35); oval(c, x, y, l, l * 0.1, 0, 'rgba(190,235,250,.13)'); oval(c, x, y - l * 0.02, l * 0.9, l * 0.06, 0, 'rgba(230,250,255,.16)'); }
    },
    semear() {
      for (let i = 0; i < alvo.faixas; i++) itens.push({ f: rnd() * TAU, f2: rnd() * TAU, f3: rnd() * TAU, k: 0.7 + rnd() * 1.1, k2: 2.2 + rnd() * 2.6, y: 0.06 + (i / Math.max(1, alvo.faixas)) * 0.26, alt: 0.3 + rnd() * 0.18, c: i % 3 });
      extras.brilhos = Array.from({ length: 26 }, () => ({ x: rnd(), y: rnd(), f: rnd() * TAU, v: 0.6 + rnd() * 1.6 })); extras.cad = null; extras.proxCad = 5000;
    },
    quadro(q) {
      const d = cores.destaque, cs = [corDe(0, d), corDe(1, corGirar(d, 45, 0.1, 0)), corDe(2, corGirar(d, 125, 0.1, 0.08))], h = H * this.horizonte, passo = Math.max(4, Math.round(9 * escala));
      const tira = (i, inv) => arte('tira' + i + cs[i] + inv, 2, 256, (c, w, y) => { c.fillStyle = inv ? grad(c, 0, y, 0, 0, 0, rgba(cs[i], 0), 0.3, rgba(cs[i], 0.25), 0.82, rgba(cs[i], 0.8), 1, rgba(cs[i], 0)) : grad(c, 0, 0, 0, y, 0, rgba(cs[i], 0), 0.3, rgba(cs[(i + 2) % 3], 0.16), 0.7, rgba(cs[i], 0.45), 0.9, rgba('#eafff6', 0.75), 1, rgba(cs[i], 0)); c.fillRect(0, 0, w, y); });
      ctx.save(); if (q.solo) { ctx.globalCompositeOperation = 'lighter'; } else ctx.globalCompositeOperation = 'lighter';
      const A = (0.22 + 0.5 * forca) * (0.5 + op.brilho / 100 * 0.7);
      itens.forEach((a, i) => {
        const im = tira(a.c, 0), re = tira(a.c, 1), alt0 = a.alt * H * q.k * (0.86 + 0.14 * Math.sin(q.RV * 0.35 + a.f3));
        for (let x = 0, j = 0; x <= W; x += passo, j++) {
          const u = x / H, onda = Math.sin(u * a.k * 2.4 + q.R * 0.22 + a.f) * 0.55 + Math.sin(u * a.k2 * 2.1 - q.R * 0.37 + a.f2) * 0.22;
          // a dobra da cortina: onde ela vira de lado fica mais clara e mais comprida
          const dobra = 0.5 + 0.5 * Math.sin(u * 7 + Math.sin(u * 3 + q.R * 0.2 + a.f2) * 2.6 + q.RV * 0.5 + i), y0 = (a.y + onda * 0.075) * H, alt = alt0 * (0.75 + 0.45 * dobra);
          const al = A * (0.2 + 0.8 * dobra * dobra) * (0.75 + 0.25 * Math.sin(u * 26 + q.RV * 2.2 + a.f));
          if (!(j & 15)) { const z = j >> 4; a._v = a._v || []; if (a._v[z] !== undefined && a._g === geracao) mudou(Math.abs(y0 - a._v[z]) / escala + 0.12); a._v[z] = y0; }
          ctx.globalAlpha = Math.min(1, al); ctx.drawImage(im, x, y0, passo, alt);
          if (q.solo) { const base = y0 + alt, ry = h + (h - Math.min(h, base)) * 0.1 + Math.sin(q.RV * 1.7 + x * 0.05) * escala; ctx.globalAlpha = Math.min(1, al * 0.42); ctx.drawImage(re, x, ry, passo, alt * 0.3); }
        }
        a._g = geracao;
      });
      ctx.globalAlpha = 1;
      for (const s of extras.brilhos) { s.f += s.v * q.dt * 0.001 * q.vV; const a = Math.pow(0.5 + 0.5 * Math.sin(s.f), 4); desenharHalo(s.x * W, q.solo ? s.y * h * 0.7 : s.y * H, H * 0.006 * q.k, '#dff6ff', a * 0.8); if (q.solo) desenharHalo(((s.x * 7) % 1) * W, h + s.y * (H - h), H * 0.004, cs[0], a * 0.6); }
      extras.proxCad -= q.dt * q.vV; if (extras.proxCad < 0 && !extras.cad) { extras.cad = { x: rnd() * 0.7, y: 0.03 + rnd() * 0.2, v: 0 }; extras.proxCad = 11000 + rnd() * 20000; }
      const m = extras.cad; if (m) { m.v += q.dt * 0.0013 * q.rap; mudou(6); const x = (m.x + m.v * 0.22) * W, y = (m.y + m.v * 0.12) * H, a = Math.sin(Math.min(1, m.v) * Math.PI); ctx.strokeStyle = grad(ctx, x, y, x - W * 0.07, y - H * 0.065, 0, rgba('#ffffff', a), 1, rgba('#9fe8ff', 0)); ctx.lineWidth = Math.max(1, 1.8 * escala); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - W * 0.07, y - H * 0.065); ctx.stroke(); if (m.v >= 1) extras.cad = null; }
      ctx.restore();
    },
  };

  // 🌊 FUNDO DO MAR: raios de sol, cardumes que viram juntos, águas-vivas, algas, bolhas e uma tartaruga de vez em quando
  CENAS.mar = {
    ceu(c, W, H) {
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#0d7fa8', 0.25, '#07587f', 0.65, '#04324f', 1, '#021a2c'); c.fillRect(0, 0, W, H);
      c.fillStyle = gradR(c, W * 0.42, -H * 0.1, H * 0.9, 0, 'rgba(170,245,255,.55)', 0.5, 'rgba(90,210,235,.14)', 1, 'rgba(90,210,235,0)'); c.fillRect(0, 0, W, H);
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(4);
      morro(c, W, H, H * 0.95, H * 0.17, 61, '#043049'); morro(c, W, H, H * 0.98, H * 0.1, 71, '#0a4055');
      // corais: galhos, leques e esponjas
      const galho = (x, y, s, a, n, cor) => { if (!n) { bola(c, x, y, s * 0.12, cor); return; } const x2 = x + Math.cos(a) * s, y2 = y + Math.sin(a) * s; c.strokeStyle = cor; c.lineWidth = s * 0.26; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); galho(x2, y2, s * 0.74, a - 0.25 - r() * 0.4, n - 1, cor); galho(x2, y2, s * 0.74, a + 0.25 + r() * 0.4, n - 1, cor); };
      const cs = ['#b8506e', '#c97a4a', '#7a5fb0', '#3d9a93', '#c9a24a'];
      for (let i = 0; i < W / H * 9; i++) { const x = r() * W, y = H * 0.98 - H * 0.1 * alturaMorro(x / H, 71) + U; if (i % 3 === 0) galho(x, y, U * (1.8 + r() * 1.4), -Math.PI / 2, 4, cs[i % 5]);
        else if (i % 3 === 1) { for (let k = 0; k < 4; k++) { const w = U * (0.8 + r() * 0.8), al = U * (2 + r() * 4), x2 = x + (k - 1.5) * U * 1.5; c.fillStyle = cs[i % 5]; c.beginPath(); cantos(c, x2 - w / 2, y - al, w, al + U, w / 2); c.fill(); oval(c, x2, y - al + w * 0.35, w * 0.32, w * 0.2, 0, 'rgba(0,20,30,.6)'); } }
        else { const s = U * (1.6 + r() * 2.4); c.fillStyle = '#0d3547'; c.beginPath(); c.ellipse(x, y + s * 0.2, s * 1.6, s, 0, Math.PI, 0); c.fill(); c.fillStyle = 'rgba(120,220,235,.08)'; c.beginPath(); c.ellipse(x - s * 0.3, y - s * 0.1, s * 0.9, s * 0.5, 0, Math.PI, 0); c.fill(); } }
      c.fillStyle = grad(c, 0, H * 0.92, 0, H, 0, '#1c5a68', 1, '#0d3a4a'); c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 80; i++) c.lineTo(i / 80 * W, H * 0.965 - Math.sin(i * 0.31) * U * 0.7 - Math.sin(i * 0.13) * U); c.lineTo(W, H); c.fill();
      for (let i = 0; i < 9; i++) { const x = r() * W, y = H * 0.975 + r() * U * 1.4, s = U * (0.6 + r() * 0.5); c.fillStyle = ['#e07a5f', '#f2b15a', '#d9728f'][i % 3]; c.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + i, q = k % 2 ? s * 0.42 : s; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.55); } c.fill(); }
    },
    semear(n) {
      const f = n / 74;
      for (let g = 0; g < Math.max(1, Math.round(2.4 * f)); g++) { const c = { t: 'cardume', x: rnd(), y: 0.2 + rnd() * 0.5, d: rnd() < 0.5 ? 1 : -1, v: 0.6 + rnd() * 0.6, f: rnd() * TAU, c: g % 3, p: [] }; for (let i = 0; i < 9 + rnd() * 9; i++) c.p.push([(rnd() - 0.5) * 24, (rnd() - 0.5) * 12, rnd() * TAU, 0.7 + rnd() * 0.5]); itens.push(c); }
      for (let i = 0; i < Math.max(1, Math.round(3 * f)); i++) itens.push({ t: 'medusa', x: 0.08 + rnd() * 0.84, y: rnd(), f: rnd() * TAU, s: 0.7 + rnd() * 0.8, c: i % 3 });
      for (let i = 0; i < n * 0.45; i++) itens.push({ t: 'bolha', x: rnd() < 0.6 ? [0.13, 0.52, 0.88][i % 3] + (rnd() - 0.5) * 0.03 : rnd(), y: rnd(), r: 0.15 + rnd() * rnd() * 0.9, f: rnd() * TAU, v: 0.6 + rnd() });
      extras.algas = Array.from({ length: Math.round(W / H * 13) }, () => ({ x: rnd() < 0.5 ? rnd() * 0.22 : 0.78 + rnd() * 0.22, h: 10 + rnd() * 20, f: rnd() * TAU, c: rnd() })); extras.tart = { x: -0.3, y: 0.4, d: 1, on: 0, prox: 9000 };
    },
    quadro(q) {
      const { U } = q, P2 = [corDe(0, '#ffc56b'), corDe(1, '#7be0ff'), corDe(2, '#ff9fb2')], MD = [corDe(0, '#ff9fe0'), corDe(1, '#9fd8ff'), corDe(2, '#c6a6ff')], b = op.brilho / 100;
      const raio = arte('raioMar', 64, 256, (c, w, h) => { c.fillStyle = grad(c, 0, 0, 0, h, 0, 'rgba(190,250,255,.5)', 0.6, 'rgba(150,235,250,.14)', 1, 'rgba(150,235,250,0)'); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-in'; c.fillStyle = grad(c, 0, 0, w, 0, 0, 'rgba(0,0,0,0)', 0.5, '#000', 1, 'rgba(0,0,0,0)'); c.fillRect(0, 0, w, h); });
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) { const a = 0.5 + 0.5 * Math.sin(q.RV * (0.35 + i * 0.07) + i * 2.1), x = (0.1 + i * 0.16 + 0.03 * Math.sin(q.R * 0.13 + i)) * W; ctx.globalAlpha = a * (0.15 + 0.6 * b) * (0.3 + 0.5 * forca); ctx.setTransform(1, 0, -0.3 + i * 0.05, 1, x, 0); ctx.drawImage(raio, 0, -H * 0.03, U * (9 + i % 3 * 6), H * (0.72 + 0.12 * (i % 2))); } mudou(0.35);
      soltar(); ctx.globalCompositeOperation = 'source-over';
      if (q.solo) { ctx.lineCap = 'round';   // as algas: fitas presas no chão, a ponta balança mais
        for (const a of extras.algas) { const x0 = a.x * W, y0 = H * 0.985, n = 7, al = a.h * U; ctx.strokeStyle = a.c < 0.5 ? 'rgba(38,140,104,.85)' : 'rgba(86,150,70,.8)'; ctx.lineWidth = U * 0.75; ctx.beginPath(); ctx.moveTo(x0, y0); for (let k = 1; k <= n; k++) { const f = k / n; ctx.lineTo(x0 + Math.sin(q.RV * 0.8 + a.f - f * 2.4) * U * 3 * f * f + Math.sin(f * 9 + a.f) * U * 0.7, y0 - al * f); } ctx.stroke(); } mudou(0.5); }
      const peixe = (i, cor) => arte('peixe' + i + cor, 44, 24, (c) => { c.fillStyle = grad(c, 0, 4, 0, 20, 0, cor, 0.55, corGirar(cor, -14, 0, -0.12), 1, '#ffffff'); c.beginPath(); c.moveTo(40, 12); c.quadraticCurveTo(28, 1, 13, 11); c.lineTo(3, 4); c.quadraticCurveTo(8, 12, 3, 20); c.lineTo(13, 13); c.quadraticCurveTo(28, 23, 40, 12); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(26, 5, 2, 14); c.fillRect(20, 7, 1.6, 10); bola(c, 34, 10.4, 2.5, '#fff'); bola(c, 34.6, 10.4, 1.4, '#0a1a26'); });
      for (const i of itens) {
        if (i.t === 'cardume') {
          i.x += i.d * 0.00003 * i.v * q.dt * q.v; i.f += q.dt * 0.0006 * q.vV; if (i.x > 1.3 || i.x < -0.3) { i.d = -i.d; i.y = 0.15 + rnd() * 0.55; }
          const im = peixe(i.c, P2[i.c]), dy = Math.cos(i.f) * 0.3; i.n = 0;
          for (const p of i.p) { const x = i.x * W + (p[0] + Math.sin(i.f * 2 + p[2]) * 1.5) * U * q.k, y = (i.y + 0.05 * Math.sin(i.f)) * H + (p[1] + Math.sin(i.f * 3 + p[2])) * U * q.k; if (!i.n++) andou(i, x, y); const s = U * 0.055 * p[3] * q.k; carimbar(im, x, y, dy * 0.35 * i.d, s * i.d * (0.92 + 0.1 * Math.sin(q.RV * 11 + p[2])), s, 0.55 + 0.45 * forca); }
        } else if (i.t === 'medusa') {
          const c0 = Math.sin(i.f), puxa = Math.max(0, Math.cos(i.f)); i.f += q.dt * 0.0019 * q.vV * (0.7 + 0.5 * puxa); i.y -= (0.000012 + 0.00005 * puxa) * q.dt * q.v * 0.7; i.x += Math.sin(i.f * 0.13) * 0.000008 * q.dt; if (i.y < -0.25) { i.y = 1.2; i.x = 0.08 + rnd() * 0.84; }
          const s = U * 3.6 * i.s * q.k, x = i.x * W, y = i.y * H, w = s * (1 - 0.16 * c0), h = s * (0.86 + 0.18 * c0), cor = MD[i.c]; andou(i, x, y, 0.4);
          desenharHalo(x, y, s * 2.4, cor, 0.2 + 0.25 * b); ctx.lineCap = 'round';
          for (let k = -3; k <= 3; k++) { ctx.strokeStyle = rgba(cor, 0.5); ctx.lineWidth = Math.max(0.8, s * (k % 2 ? 0.045 : 0.09)); ctx.beginPath(); ctx.moveTo(x + k * w * 0.26, y); for (let j = 1; j <= 5; j++) ctx.lineTo(x + k * w * 0.24 + Math.sin(q.RV * 1.7 + k + j * 0.9) * s * 0.13 * j * 0.6, y + j * s * (k % 2 ? 0.62 : 0.42)); ctx.stroke(); }
          ctx.fillStyle = rgba(cor, 0.55); ctx.beginPath(); ctx.moveTo(x - w, y); ctx.bezierCurveTo(x - w, y - h * 1.5, x + w, y - h * 1.5, x + w, y); for (let k = 0; k < 6; k++) ctx.quadraticCurveTo(x + w - (k + 0.5) * w / 3, y + s * 0.26, x + w - (k + 1) * w / 3, y); ctx.fill();
          oval(ctx, x - w * 0.3, y - h * 0.62, w * 0.3, h * 0.17, -0.5, 'rgba(255,255,255,.5)'); for (let k = 0; k < 3; k++) bola(ctx, x + (k - 1) * w * 0.42, y - h * 0.32, s * 0.13, rgba('#ffffff', 0.3));
        } else {
          i.f += q.dt * 0.0035 * q.vV; i.y -= (0.00003 + 0.00004 * i.r) * i.v * q.dt * q.v; if (i.y < -0.03) { i.y = 1.02; } const x = i.x * W + Math.sin(i.f) * U * 0.5, y = i.y * H, r = i.r * U * q.k; andou(i, x, y);
          ctx.strokeStyle = 'rgba(200,248,255,' + (0.25 + 0.5 * forca).toFixed(2) + ')'; ctx.lineWidth = Math.max(0.7, r * 0.16); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); if (r > 2) bola(ctx, x - r * 0.35, y - r * 0.35, r * 0.2, 'rgba(255,255,255,.75)');
        }
      }
      soltar();
      const t = extras.tart; if (!t.on) { t.prox -= q.dt * q.vV; if (t.prox < 0) { t.on = 1; t.d = rnd() < 0.5 ? 1 : -1; t.x = t.d > 0 ? -0.12 : 1.12; t.y = 0.25 + rnd() * 0.4; } }
      else { t.x += t.d * 0.000022 * q.dt * q.v; mudou(0.8); const s = U * 4.4 * q.k, n = Math.sin(q.RV * 1.6), x = t.x * W, y = (t.y + 0.03 * Math.sin(q.RV * 0.4)) * H; ctx.save(); ctx.translate(x, y); ctx.scale(t.d, 1); ctx.rotate(-0.08 + 0.05 * n);
        const nad = (nx, ny, a, w, h) => { ctx.save(); ctx.translate(nx, ny); ctx.rotate(a); oval(ctx, -w * 0.7, 0, w, h, 0, '#5d9a6a'); ctx.restore(); };
        nad(s * 0.55, s * 0.2, -0.9 - n * 0.7, s * 0.62, s * 0.18); nad(-s * 0.75, s * 0.15, -0.4 - n * 0.3, s * 0.34, s * 0.13); oval(ctx, s * 1.18, -s * 0.12, s * 0.34, s * 0.24, 0, '#74b37e'); bola(ctx, s * 1.3, -s * 0.18, s * 0.055, '#0a1a14');
        ctx.fillStyle = '#3c6b46'; ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.62, 0, Math.PI, 0); ctx.quadraticCurveTo(0, s * 0.42, -s, 0); ctx.fill(); ctx.strokeStyle = '#8fc98f'; ctx.lineWidth = s * 0.05; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * s * 0.34, -s * 0.05); ctx.lineTo(k * s * 0.22, -s * 0.5 + Math.abs(k) * s * 0.09); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(-s * 0.85, -s * 0.24); ctx.quadraticCurveTo(0, -s * 0.36, s * 0.85, -s * 0.24); ctx.stroke(); ctx.restore();
        if (t.x > 1.2 || t.x < -0.2) { t.on = 0; t.prox = 25000 + rnd() * 30000; } }
    },
  };

  // ⚡ SALA DE RADAR: anéis, graus e mira parados; a varredura gira e acende os alvos por onde passa
  CENAS.radar = {
    centro: (W, H) => [W * 0.76, H * 0.62, H * 0.56],
    ceu(c, W, H) {
      const [x, y, r] = this.centro(W, H), a = corDe(0, cores.destaque), U = H / 100;
      c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i <= W; i += U * 5) { c.moveTo(i, 0); c.lineTo(i, H); } for (let i = 0; i <= H; i += U * 5) { c.moveTo(0, i); c.lineTo(W, i); } c.stroke();
      c.strokeStyle = rgba(a, 0.5); c.lineWidth = Math.max(1.5, U * 0.22); for (let i = 1; i <= 4; i++) { c.beginPath(); c.arc(x, y, r * i / 4, 0, TAU); c.stroke(); }
      c.beginPath(); c.moveTo(x - r * 1.05, y); c.lineTo(x + r * 1.05, y); c.moveTo(x, y - r * 1.05); c.lineTo(x, y + r * 1.05); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '700 ' + (U * 1.7) + 'px Consolas,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let g = 0; g < 360; g += 5) { const an = g * Math.PI / 180 - Math.PI / 2, m = g % 30 === 0, r2 = r * (m ? 1.035 : 1.018); c.beginPath(); c.moveTo(x + Math.cos(an) * r, y + Math.sin(an) * r); c.lineTo(x + Math.cos(an) * r2, y + Math.sin(an) * r2); c.stroke(); if (m) c.fillText(String(g).padStart(3, '0'), x + Math.cos(an) * r * 1.085, y + Math.sin(an) * r * 1.085); }
      c.save(); c.beginPath(); c.moveTo(0, H); c.lineTo(U * 34, H); c.lineTo(0, H - U * 34); c.clip(); c.fillStyle = rgba(a, 0.6); c.fillRect(0, H - U * 34, U * 34, U * 34); c.fillStyle = '#000'; for (let i = -10; i < 20; i++) { c.save(); c.translate(i * U * 5, H); c.rotate(Math.PI / 4 + Math.PI / 2); c.restore(); poli(c, [[i * U * 5, H], [i * U * 5 + U * 2.5, H], [i * U * 5 + U * 36.5, H - U * 34], [i * U * 5 + U * 34, H - U * 34]]); } c.restore();
    },
    semear(n) { for (let i = 0; i < Math.max(4, n * 0.16); i++) itens.push({ a: rnd() * TAU, d: 0.15 + rnd() * 0.8, va: (rnd() - 0.5) * 0.02, f: Math.floor(rnd() * 3), luz: 0 }); extras.giro = rnd() * TAU; },
    quadro(q) {
      const [x, y, r] = this.centro(W, H), cor = corDe(0, cores.destaque), dg = q.dt * 0.0009 * q.v, U = q.U;
      const leque = arte('leque' + cor + H, r * 2, r * 2, (c, w) => { c.translate(w / 2, w / 2); for (let i = 0; i < 46; i++) { c.fillStyle = rgba(cor, 0.5 * Math.pow(1 - i / 46, 2)); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, w / 2, -(i + 1) * 0.024, -i * 0.024 + 0.002); c.fill(); } c.fillStyle = cor; c.fillRect(0, -w * 0.0018, w / 2, w * 0.0036); });
      const g0 = extras.giro; extras.giro = (g0 + dg) % TAU; mudou(r * dg / escala * 0.35);
      carimbar(leque, x, y, extras.giro, 1, 1, 0.35 + 0.6 * forca); soltar();
      for (const i of itens) {
        i.a = (i.a + i.va * q.dt * 0.001 * q.v + TAU) % TAU; const dif = (extras.giro - i.a + TAU) % TAU; if (dif < dg + 0.03) { i.luz = 1; i.on = 0; } i.luz = Math.max(0, i.luz - q.dt * 0.00026 * q.vV); if (i.luz <= 0) continue;
        const px = x + Math.cos(i.a) * r * i.d, py = y + Math.sin(i.a) * r * i.d, s = U * 1.1 * q.k; ctx.globalAlpha = i.luz; ctx.fillStyle = i.f === 1 ? '#ffffff' : cor;
        if (i.f === 0) bola(ctx, px, py, s * 0.8); else if (i.f === 1) ctx.fillRect(px - s * 0.7, py - s * 0.7, s * 1.4, s * 1.4); else poli(ctx, [[px, py - s], [px + s, py + s * 0.8], [px - s, py + s * 0.8]]);
        const e = 1 - i.luz; ctx.strokeStyle = cor; ctx.lineWidth = Math.max(1.4, U * 0.24); ctx.beginPath(); ctx.arc(px, py, s * (1.4 + e * 3.4), 0, TAU); ctx.stroke();
        if (i.luz > 0.45) { const c2 = s * 2.1; ctx.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(px + a * c2, py + b * c2 * 0.5); ctx.lineTo(px + a * c2, py + b * c2); ctx.lineTo(px + a * c2 * 0.5, py + b * c2); } ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    },
  };

  // 🎆 RÉVEILLON — a praia na virada: fogos de vários tipos sobre a cidade acesa, o reflexo no mar e as borbulhas de champanhe.
  // Na meia-noite do dia 31 (de 23:59:50 a 00:12) o céu enche e o ano novo aparece escrito em faíscas
  const FOGOS = ['peonia', 'salgueiro', 'anel', 'palmeira', 'coracao', 'duplo', 'crepitante', 'estrela'];
  function pontosDoAno() {
    const d = new Date(), ano = String(d.getMonth() === 0 ? d.getFullYear() : d.getFullYear() + 1);
    if (extras.ano && extras.ano.t === ano) return extras.ano.p;
    const c = document.createElement('canvas'); c.width = 120; c.height = 40; const x = c.getContext('2d', { willReadFrequently: true });
    x.font = '900 40px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(ano, 60, 22);
    const im = x.getImageData(0, 0, 120, 40).data, p = []; for (let j = 0; j < 40; j += 3) for (let i = 0; i < 120; i += 3) if (im[(j * 120 + i) * 4 + 3] > 120) p.push([(i - 60) / 60, (j - 20) / 60]);
    extras.ano = { t: ano, p }; return p;
  }
  const viradaAgora = () => { if (performance.now() < ensaioVirada) return true; const d = new Date(); return (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() >= 50) || (d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0 && d.getMinutes() < 12); };
  CENAS.virada = {
    horizonte: 0.9,
    ceu(c, W, H) {
      const h = H * this.horizonte, r = sorte(12), U = H / 100;
      c.fillStyle = grad(c, 0, 0, 0, h, 0, '#02030c', 0.6, '#0a0f28', 0.9, '#2a1d38', 1, '#5a3a35'); c.fillRect(0, 0, W, h);
      c.fillStyle = grad(c, 0, h, 0, H, 0, '#2b2131', 0.25, '#0c1226', 1, '#04060f'); c.fillRect(0, h, W, H - h);
      for (let i = 0; i < 170; i++) { c.fillStyle = 'rgba(255,248,225,' + (0.15 + r() * 0.6).toFixed(2) + ')'; const s = 0.5 + r() * 1.2; c.fillRect(r() * W, r() * h * 0.8, s, s); }
      // os morros (com o Pão de Açúcar e o bondinho) e os prédios da orla com as janelas acesas
      c.fillStyle = '#0a0c1c'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h - U * 9); c.bezierCurveTo(W * 0.08, h - U * 18, W * 0.14, h - U * 13, W * 0.2, h - U * 6); c.bezierCurveTo(W * 0.24, h - U * 2, W * 0.26, h - U * 1, W * 0.28, h); c.fill();
      c.beginPath(); c.moveTo(W * 0.72, h); c.bezierCurveTo(W * 0.74, h - U * 9, W * 0.755, h - U * 10, W * 0.785, h - U * 9); c.bezierCurveTo(W * 0.8, h - U * 8, W * 0.815, h - U * 9, W * 0.825, h - U * 15); c.bezierCurveTo(W * 0.835, h - U * 24, W * 0.875, h - U * 25, W * 0.89, h - U * 15); c.bezierCurveTo(W * 0.9, h - U * 7, W * 0.93, h - U * 5, W, h - U * 7); c.lineTo(W, h); c.fill();
      c.strokeStyle = 'rgba(255,230,170,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(W * 0.77, h - U * 9.4); c.quadraticCurveTo(W * 0.805, h - U * 13, W * 0.845, h - U * 21.6); c.stroke(); c.fillStyle = '#ffd98a'; c.fillRect(W * 0.803, h - U * 13.6, U * 0.9, U * 0.55);
      for (let x = W * 0.13; x < W * 0.76;) { const w = U * (2 + r() * 3.4), a = U * (4 + r() * 11) * (0.6 + 0.4 * Math.sin((x / W - 0.13) * 5)); c.fillStyle = ['#0d1022', '#11152c', '#0a0d1d'][Math.floor(r() * 3)]; c.fillRect(x, h - a, w, a);
        for (let j = h - a + U * 0.7; j < h - U * 0.6; j += U * 0.95) for (let i = x + U * 0.4; i < x + w - U * 0.5; i += U * 0.8) if (r() < 0.42) { c.fillStyle = ['rgba(255,214,130,.9)', 'rgba(255,236,190,.75)', 'rgba(170,205,255,.6)'][Math.floor(r() * 3)]; c.fillRect(i, j, U * 0.34, U * 0.42); }
        if (r() < 0.2) { c.fillStyle = '#ff4d5a'; c.fillRect(x + w / 2, h - a - U * 0.9, U * 0.22, U * 0.22); } x += w + U * r() * 0.8; }
      // a fila de postes da orla e o brilho deles na água
      for (let x = 0; x < W; x += U * 3.4) { c.fillStyle = gradR(c, x, h - U * 0.4, U * 1.7, 0, 'rgba(255,220,150,.8)', 1, 'rgba(255,220,150,0)'); c.fillRect(x - U * 2, h - U * 2.4, U * 4, U * 4); for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(255,214,140,' + (0.22 - k * 0.032).toFixed(3) + ')'; c.fillRect(x - U * (0.3 + r() * 0.5), h + U * (0.5 + k * 1.1), U * (0.6 + r()), U * 0.2); } }
      // a areia e o calçadão de ondas
      const y = H * 0.975; c.fillStyle = '#2a2130'; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 60; i++) c.lineTo(i / 60 * W, y - Math.sin(i * 0.33) * U * 0.6); c.lineTo(W, H); c.fill();
      c.save(); c.beginPath(); c.rect(0, H - U * 1.9, W, U * 1.9); c.clip(); c.fillStyle = '#d9d2c4'; c.fillRect(0, H - U * 1.9, W, U * 2); c.fillStyle = '#17131f'; for (let x = -U * 3; x < W; x += U * 3.2) { c.beginPath(); c.moveTo(x, H); c.bezierCurveTo(x + U * 2.2, H - U * 0.7, x - U * 0.8, H - U * 1.3, x + U * 1.4, H - U * 2); c.lineTo(x + U * 3, H - U * 2); c.bezierCurveTo(x + U * 0.8, H - U * 1.3, x + U * 3.8, H - U * 0.7, x + U * 1.6, H); c.fill(); } c.restore();
    },
    semear(n) { extras.fg = { prox: 200, clar: [], refl: [] }; for (let i = 0; i < n * 0.36; i++) itens.push({ t: 'b', x: rnd() < 0.5 ? rnd() * 0.16 : 0.84 + rnd() * 0.16, y: rnd(), r: 0.12 + rnd() * rnd() * 0.5, f: rnd() * TAU, v: 0.5 + rnd() }); },
    estourar(p, novos) {
      const f = extras.fg, S = H * (0.00021 + 0.0002 * forca) * op.tamanho / 100, dourado = '#ffd97a', c1 = p.cor, c2 = p.cor2, tipo = p.tipo;
      const pr = (vx, vy, o) => novos.push({ t: 'c', x: p.x * W, y: p.y * H, vx, vy, vida: 1, dur: 1500, g: 1, a: 1.0022, cor: c1, r: 1, ...o });
      if (tipo === 'ano') for (const [i, j] of pontosDoAno()) pr(i * S * 1.35, j * S * 1.35, { dur: 3600, g: 0.1, cor: rnd() < 0.75 ? dourado : '#ffffff', cint: 1, r: 1.1 });
      else if (tipo === 'coracao') for (let i = 0; i < 46; i++) { const a = i / 46 * TAU; pr(16 * Math.pow(Math.sin(a), 3) / 17 * S, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * S, { cor: '#ff5c7a', g: 0.45, dur: 2000 }); }
      else if (tipo === 'estrela') for (let i = 0; i < 50; i++) { const a = i / 50 * TAU - Math.PI / 2, k = (i % 10) / 10, q2 = 0.45 + 0.55 * Math.abs(1 - 2 * k); pr(Math.cos(a) * S * q2, Math.sin(a) * S * q2, { g: 0.5, dur: 1900 }); }
      else if (tipo === 'anel') for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, x = Math.cos(a), y = Math.sin(a) * 0.36; pr((x * 0.94 - y * 0.34) * S, (x * 0.34 + y * 0.94) * S, { cor: c1, g: 0.55 }); if (i % 3 === 0) pr(Math.cos(a) * S * 0.42, Math.sin(a) * S * 0.42, { cor: c2 }); }
      else if (tipo === 'palmeira') for (let i = 0; i < 11; i++) { const a = -Math.PI / 2 + (i / 10 - 0.5) * 4.4; for (let k = 0; k < 5; k++) pr(Math.cos(a) * S * (0.78 + k * 0.055), Math.sin(a) * S * (0.78 + k * 0.055), { cor: dourado, dur: 2300, g: 1.25, rastro: 5, r: 1.2 - k * 0.12 }); }
      else { const n = Math.round((tipo === 'salgueiro' ? 58 : 74) * (0.7 + 0.5 * forca)); for (let i = 0; i < n; i++) { const a = rnd() * TAU, z = Math.sqrt(1 - Math.pow(rnd(), 2) * 0.9), s = S * z; pr(Math.cos(a) * s, Math.sin(a) * s, tipo === 'salgueiro' ? { cor: dourado, dur: 3200 + rnd() * 900, g: 0.95, rastro: 7, cint: 1 } : tipo === 'crepitante' ? { cor: '#fff6d8', dur: 1500 + rnd() * 900, cint: 2, g: 0.7 } : { cor: tipo === 'duplo' ? (z < 0.8 ? c2 : c1) : c1, dur: 1500 + rnd() * 700, muda: tipo === 'peonia' ? c2 : null }); } }
      f.clar.push({ x: p.x, y: p.y, cor: tipo === 'salgueiro' || tipo === 'palmeira' ? dourado : c1, v: 1 });
    },
    quadro(q) {
      const f = extras.fg, U = q.U, show = viradaAgora(), dt = Math.min(q.dt, 60) * q.v, cs = op.cores === 'personalizadas' ? [op.cor1, op.cor2, op.cor3] : ['#ffd54f', '#ff5a5f', '#4fc3f7', '#7cf5b0', '#e58bff', '#ffffff'];
      f.prox -= dt;
      if (!terminando && f.prox <= 0 && itens.length < (show ? 1500 : 760)) { const cor = cs[Math.floor(rnd() * cs.length)]; const ano = rnd() < (show ? 0.12 : 0.05); let fx = 0.5, fy = 0.4; for (let k = 0; k < 9; k++) { fx = ano ? 0.25 + rnd() * 0.5 : 0.05 + rnd() * 0.9; fy = (ano ? 0.2 : 0.12) + rnd() * (ano ? 0.55 : 0.64); if (!coberto(fx, fy)) break; }
        itens.push({ t: 'f', tipo: ano ? 'ano' : FOGOS[Math.floor(rnd() * FOGOS.length)], x: fx, y: q.solo ? this.horizonte : 1.02, vy: -(0.00042 + rnd() * 0.0002), alvoY: fy, cor, cor2: cs[Math.floor(rnd() * cs.length)], f: rnd() * TAU }); f.prox = (show ? 260 : 2500 - 1450 * forca) / Math.max(0.2, alvo.quantidade / 100) * (0.4 + rnd() * 1.1); }
      ctx.globalCompositeOperation = 'lighter';
      f.clar = f.clar.filter((o) => (o.v -= q.dt * 0.0016 * q.rap) > 0);
      for (const o of f.clar) { desenharHalo(o.x * W, o.y * H, U * 34 * q.k * (0.6 + 0.4 * op.brilho / 100), o.cor, o.v * o.v * 0.5 * op.brilho / 100);
        if (q.solo) { const h = H * this.horizonte; ctx.fillStyle = rgba(o.cor, o.v * 0.4); for (let k = 0; k < 11; k++) { const l = U * (2 + k * 0.8) * (0.7 + 0.3 * Math.sin(q.RV * 6 + k * 2)); ctx.fillRect(o.x * W - l / 2 + Math.sin(q.RV * 2.2 + k * 1.7) * U * 1.1, h + U * (0.6 + k * 1.35), l, U * 0.32); } } }
      const novos = [], ar = Math.exp(-0.0017 * dt), g0 = H * 0.00000019, esp = Math.max(1, U * 0.2 * q.k);
      ctx.lineCap = 'round';
      for (const p of itens) {
        if (p.t === 'b') { p.y -= 0.00004 * p.v * q.dt * q.v; p.f += q.dt * 0.004 * q.vV; if (p.y < 0.35 || (p.y < 0.7 && rnd() < 0.0003 * q.dt)) { p.y = 1.02; } const x = p.x * W + Math.sin(p.f) * U * 0.35, y = p.y * H, a = Math.min(1, (p.y - 0.32) * 3); andou(p, x, y); ctx.strokeStyle = 'rgba(255,220,130,' + (0.65 * a).toFixed(2) + ')'; ctx.lineWidth = Math.max(0.7, U * 0.08); ctx.beginPath(); ctx.arc(x, y, p.r * U * q.k, 0, TAU); ctx.stroke(); continue; }
        if (p.t === 'f') { p.y += p.vy * dt; const x = p.x * W + Math.sin(q.RV * 14 + p.f) * U * 0.12, y = p.y * H; mudou(-p.vy * dt * H / escala * 0.5); ctx.strokeStyle = grad(ctx, x, y, x, y + U * 6, 0, 'rgba(255,240,200,.9)', 1, 'rgba(255,190,90,0)'); ctx.lineWidth = esp; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + U * 6); ctx.stroke(); if (p.y <= p.alvoY) { p.fora = 1; this.estourar(p, novos); } continue; }
        p.vida -= dt / p.dur; if (p.vida <= 0) { p.fora = 1; continue; }
        const ox = p.x, oy = p.y; p.vx *= ar; p.vy = p.vy * ar + g0 * p.g * dt; p.x += p.vx * dt + q.vento * 0.15 * W * q.dt; p.y += p.vy * dt;
        const an = Math.hypot(p.x - ox, p.y - oy); if (an / escala > mudanca) mudou(Math.min(4, an / escala * 0.6));
        let a = Math.min(1, p.vida * 1.8); if (p.cint) a *= p.cint === 2 ? (rnd() < 0.5 ? 1 : 0.12) : 0.55 + 0.45 * Math.sin(q.RV * 21 + ox); if (a < 0.03) continue;
        const l = (p.rastro || 2.2) * (16.7 / Math.max(8, dt)); ctx.strokeStyle = rgba(p.muda && p.vida < 0.55 ? p.muda : p.cor, a); ctx.lineWidth = esp * p.r * (0.5 + p.vida * 0.7); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - (p.x - ox) * l - 0.1, p.y - (p.y - oy) * l); ctx.stroke();
      }
      itens = itens.filter((p) => !p.fora).concat(novos);
      ctx.globalCompositeOperation = 'source-over';
    },
  };

  // 🎭 CARNAVAL — a avenida: holofotes varrendo, arcos de luzes batendo no surdo, a arquibancada pulando, serpentinas que se
  // desenrolam, máscaras e plumas rodando e confete
  CENAS.folia = {
    naFrente: true,
    ceu(c, W, H) {
      const U = H / 100; c.fillStyle = grad(c, 0, 0, 0, H, 0, '#150428', 0.5, '#3b0a5e', 0.85, '#8a1a72', 1, '#d8407a'); c.fillRect(0, 0, W, H);
      // losangos do arlequim, quase apagados
      const cs = ['rgba(255,210,63,.05)', 'rgba(40,220,150,.05)', 'rgba(255,80,160,.06)', 'rgba(80,180,255,.05)']; let k = 0;
      for (let y = 0; y < H; y += U * 9) for (let x = (y / (U * 9)) % 2 ? 0 : U * 5; x < W + U * 5; x += U * 10) poli(c, [[x, y - U * 9], [x + U * 5, y], [x, y + U * 9], [x - U * 5, y]], cs[k++ % 4]);
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(44);
      // a multidão com os braços para cima, em três fileiras
      for (let f = 0; f < 3; f++) { const cor = ['#4a0d5c', '#330846', '#1f0430'][f]; c.fillStyle = cor; c.strokeStyle = cor; c.lineCap = 'round'; const y = H - U * (7.5 - f * 3); for (let x = -U; x < W + U; x += U * (1.9 + r() * 0.9)) { const s = U * (1 + r() * 0.3), dy = r() * U * 1.4; bola(c, x, y - dy, s * 0.8); c.fillRect(x - s, y - dy + s * 0.5, s * 2, H); if (r() < 0.55) { c.lineWidth = s * 0.5; c.beginPath(); c.moveTo(x - s * 0.7, y - dy + s); c.lineTo(x - s * (1.2 + r()), y - dy - s * (1.5 + r() * 1.5)); c.moveTo(x + s * 0.7, y - dy + s); c.lineTo(x + s * (1.2 + r()), y - dy - s * (1.5 + r() * 1.5)); c.stroke(); } if (r() < 0.12) { c.save(); c.translate(x, y - dy - s * 0.6); poli(c, [[-s * 0.7, 0], [0, -s * 1.7], [s * 0.7, 0]]); c.restore(); } } }
    },
    semear(n) {
      const f = n / 77; extras.luz = Array.from({ length: 5 }, (_, i) => ({ x: (i + 0.5) / 5, f: rnd() * TAU, v: 0.4 + rnd() * 0.5, c: i }));
      for (let i = 0; i < Math.round(5 * f); i++) itens.push({ t: 'mask', x: rnd(), y: rnd(), f: rnd() * TAU, c: i % 4, s: 0.75 + rnd() * 0.6, v: 0.7 + rnd() * 0.5 });
      for (let i = 0; i < Math.round(9 * f); i++) itens.push({ t: 'pluma', x: rnd(), y: rnd(), f: rnd() * TAU, c: i % 5, s: 0.6 + rnd() * 0.7, v: 0.7 + rnd() * 0.6 });
      for (let i = 0; i < Math.round(8 * f); i++) itens.push({ t: 'serp', x: rnd(), y: rnd() * 1.4 - 0.4, f: rnd() * TAU, c: i % 5, l: 22 + rnd() * 26, v: 0.8 + rnd() * 0.7 });
      for (let i = 0; i < n * 0.9; i++) itens.push({ t: 'conf', x: rnd(), y: rnd(), f: rnd() * TAU, b: rnd() * TAU, c: i % 5, s: 0.4 + rnd() * 0.5, v: 0.7 + rnd() });
    },
    quadro(q) {
      const { U } = q, cs = [corDe(0, '#ffd23f'), corDe(1, '#22d18b'), corDe(2, '#ff4f9a'), corDe(0, '#46b8ff'), corDe(1, '#ff7a3c')], b = op.brilho / 100;
      // o surdo: bate forte no 2, mais leve no 1 (a uns 130 por minuto)
      const bat = (q.RV * 2.17) % 2, som = Math.exp(-((bat % 1) * 5)) * (bat >= 1 ? 1 : 0.5); mudou(0.5);
      ctx.globalCompositeOperation = 'lighter';
      const feixe = (i) => arte('feixe' + i + cs[i], 128, 512, (c, w, h) => { c.fillStyle = grad(c, 0, h, 0, 0, 0, rgba(cs[i], 0.75), 0.5, rgba(cs[i], 0.22), 1, rgba(cs[i], 0)); c.beginPath(); c.moveTo(w * 0.47, h); c.lineTo(0, 0); c.lineTo(w, 0); c.lineTo(w * 0.53, h); c.fill(); });
      if (q.solo) for (const l of extras.luz) { const a = Math.sin(q.R * 0.5 * l.v + l.f) * 0.62, im = feixe(l.c); ctx.globalAlpha = (0.16 + 0.42 * b) * (0.7 + 0.45 * som) * (0.4 + 0.6 * forca); ctx.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), l.x * W, H * 0.97); ctx.drawImage(im, -U * 13, -H * 1.02, U * 26, H * 1.02); mudou(1.2); }
      soltar();
      if (q.solo) for (let k = 0; k < 3; k++) { const n = 34, r0 = W * 0.23, cx = W * (0.17 + k * 0.33); for (let i = 0; i <= n; i++) { const a = Math.PI + i / n * Math.PI, on = (i + Math.floor(q.RV * 4)) % 3 === 0; desenharHalo(cx + Math.cos(a) * r0 * 0.72, H * 0.93 + Math.sin(a) * H * 0.42, U * (on ? 1.15 + som * 0.5 : 0.5), cs[(i + k) % 5], on ? 0.95 : 0.4); } }
      ctx.globalCompositeOperation = 'source-over';
      const mask = (i) => arte('mask' + i + cs[i], 150, 120, (c) => { const d = cs[(i + 1) % 5], e = cs[(i + 2) % 5];
        for (let k = -3; k <= 3; k++) { c.save(); c.translate(75, 62); c.rotate(k * 0.24); const a = 54 - Math.abs(k) * 5; c.fillStyle = grad(c, 0, -a, 0, 0, 0, k % 2 ? d : e, 1, cs[i]); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-11, -a * 0.6, 0, -a); c.quadraticCurveTo(11, -a * 0.6, 0, 0); c.fill(); bola(c, 0, -a * 0.82, 3.6, '#fff'); bola(c, 0, -a * 0.82, 2, '#2b0b4a'); c.restore(); }
        c.fillStyle = grad(c, 10, 50, 140, 100, 0, cs[i], 0.5, '#fff3c4', 1, cs[i]); c.beginPath(); c.moveTo(75, 66); c.bezierCurveTo(98, 46, 130, 44, 143, 50); c.bezierCurveTo(146, 82, 122, 102, 98, 97); c.bezierCurveTo(86, 95, 80, 86, 75, 82); c.bezierCurveTo(70, 86, 64, 95, 52, 97); c.bezierCurveTo(28, 102, 4, 82, 7, 50); c.bezierCurveTo(20, 44, 52, 46, 75, 66); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.stroke();
        c.globalCompositeOperation = 'destination-out'; oval(c, 46, 73, 15, 8, 0.22); oval(c, 104, 73, 15, 8, -0.22); c.globalCompositeOperation = 'source-over'; bola(c, 75, 71, 4.4, e); for (const x of [18, 28, 122, 132]) bola(c, x, 60 + (x === 28 || x === 122 ? 1 : 0), 2.2, '#fff'); });
      const pluma = (i) => arte('pluma' + i + cs[i], 40, 110, (c) => { c.strokeStyle = rgba(cs[i], 0.85); c.lineWidth = 1.5; for (let k = 0; k < 44; k++) { const y = 98 - k * 2.1, l = 16 * Math.sin((k + 4) / 48 * Math.PI); c.beginPath(); c.moveTo(20, y); c.quadraticCurveTo(20 - l * 0.6, y - 3, 20 - l, y - 9); c.moveTo(20, y); c.quadraticCurveTo(20 + l * 0.6, y - 3, 20 + l, y - 9); c.stroke(); } c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(20, 108); c.lineTo(20, 10); c.stroke(); bola(c, 20, 15, 5, rgba('#ffffff', 0.7)); bola(c, 20, 15, 2.6, cs[(i + 2) % 5]); });
      for (const i of itens) {
        const vq = { mask: 0.000016, pluma: 0.00002, serp: 0.00005, conf: 0.00005 }[i.t]; i.f += q.dt * 0.0016 * q.vV; i.y += vq * i.v * q.dt * q.v * (0.5 + forca); i.x += q.vento * 0.7 * q.dt;
        if (i.x > 1.05) i.x -= 1.1; if (i.x < -0.05) i.x += 1.1; if (i.y > (i.t === 'serp' ? 1.5 : 1.12)) { i.y = -0.12; i.x = rnd(); i._x = undefined; }
        const x = (i.x + Math.sin(i.f) * (i.t === 'conf' ? 0.008 : 0.018)) * W, y = i.y * H; andou(i, x, y);
        if (i.t === 'mask') carimbar(mask(i.c), x, y, Math.sin(i.f * 0.9) * 0.32, U * 0.088 * i.s * q.k * (0.55 + 0.45 * Math.abs(Math.cos(i.f * 0.5))), U * 0.088 * i.s * q.k, 0.55 + 0.45 * forca);
        else if (i.t === 'pluma') carimbar(pluma(i.c), x, y, 1.1 * Math.sin(i.f) + 0.6, U * 0.07 * i.s * q.k, undefined, 0.5 + 0.4 * forca);
        else if (i.t === 'conf') { i.b += q.dt * 0.006 * q.vV; const s = U * i.s * q.k; ctx.setTransform(Math.cos(i.f), Math.sin(i.f), -Math.sin(i.f), Math.cos(i.f), x, y); ctx.globalAlpha = 0.55 + 0.45 * forca; ctx.fillStyle = cs[i.c]; ctx.fillRect(-s, -s * 0.6 * Math.abs(Math.cos(i.b)), s * 2, s * 1.2 * Math.abs(Math.cos(i.b)) + 0.5); }
        else { soltar(); const cor = cs[i.c], n = Math.round(i.l), esp = U * 0.62 * q.k; ctx.lineWidth = Math.max(1.4, U * 0.42 * q.k); ctx.lineCap = 'butt';   // a serpentina: uma mola de papel — a frente clara, o verso escuro
          for (let m = 0; m < 2; m++) { ctx.strokeStyle = m ? cor : corGirar(cor, 0, -0.1, -0.2); ctx.beginPath(); for (let k = m; k < n; k += 2) { const ab = 1 + k * 0.05, y0 = y - k * esp, y1 = y - (k + 1) * esp, a0 = Math.sin(i.f * 1.3 + k * 0.17) * U * 1.6, w = U * 1.5 * ab * (m ? 1 : -1) * 0.8; ctx.moveTo(x + a0 - w, y0); ctx.quadraticCurveTo(x + a0, y0 - esp * 0.1 + (m ? U * 0.5 : -U * 0.5), x + a0 + w, y1); } ctx.stroke(); } }
      }
      soltar();
    },
  };

  // 🐣 PÁSCOA — o jardim: coelhos pulando de um lado para o outro (param, olham, mexem o focinho), ovos pintados na grama, um que
  // racha e sai o pintinho, borboletas, flores balançando e pétalas
  const pintarOvo = (c, x, y, s, cor, cor2, tipo) => { c.save(); c.translate(x, y); c.beginPath(); c.moveTo(0, -s * 1.3); c.bezierCurveTo(s * 0.8, -s * 1.2, s * 1.05, s * 0.9, 0, s); c.bezierCurveTo(-s * 1.05, s * 0.9, -s * 0.8, -s * 1.2, 0, -s * 1.3); c.fillStyle = cor; c.fill(); c.clip();
    if (tipo === 0) for (let k = -2; k < 3; k++) { c.strokeStyle = cor2; c.lineWidth = s * 0.16; c.beginPath(); for (let i = -6; i <= 6; i++) c.lineTo(i * s * 0.18, k * s * 0.5 + (i % 2 ? s * 0.12 : -s * 0.12)); c.stroke(); }
    else if (tipo === 1) for (let k = 0; k < 14; k++) bola(c, ((k * 7) % 5 - 2) * s * 0.4, ((k * 3) % 7 - 3.4) * s * 0.34, s * 0.13, cor2);
    else if (tipo === 2) { c.fillStyle = cor2; c.fillRect(-s, -s * 0.35, s * 2, s * 0.5); for (let k = -2; k < 3; k++) bola(c, k * s * 0.38, -s * 0.1, s * 0.13, '#fff'); }
    else for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; bola(c, Math.cos(a) * s * 0.3, -s * 0.1 + Math.sin(a) * s * 0.3, s * 0.2, cor2); if (k === 4) bola(c, 0, -s * 0.1, s * 0.17, '#ffe066'); }
    oval(c, -s * 0.34, -s * 0.6, s * 0.16, s * 0.36, 0.35, 'rgba(255,255,255,.55)'); c.restore(); };
  CENAS.jardim = {
    linha: (u) => 0.965 - 0.07 * alturaMorro(u * innerWidth / innerHeight, 83),
    ceu(c, W, H) {
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#cfe6ff', 0.4, '#f3e3fb', 0.75, '#ffe6ea', 1, '#fff3dc'); c.fillRect(0, 0, W, H);
      const cs = ['255,150,160', '255,196,130', '255,240,150', '165,230,175', '150,205,250', '200,170,245']; cs.forEach((k, i) => { c.strokeStyle = 'rgba(' + k + ',.32)'; c.lineWidth = H * 0.022; c.beginPath(); c.arc(W * 0.3, H * 1.05, H * (0.92 - i * 0.0215), Math.PI, 0); c.stroke(); });
      for (const [x, y, s] of [[0.12, 0.2, 26], [0.55, 0.12, 20], [0.86, 0.26, 30]]) c.drawImage(nuvem('nuvemP' + s, H / 100 * s, 'rgba(255,255,255,.95)', 'rgba(255,226,238,.85)'), x * W - H / 200 * s, y * H);
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(21), cs = ['#ff9fc0', '#9fd8c4', '#b9a5f0', '#ffd27a', '#8fc7f2', '#ffb59a'];
      morro(c, W, H, H * 0.92, H * 0.17, 13, '#d3ecd0'); morro(c, W, H, H * 0.95, H * 0.12, 29, '#b8e2b4'); morro(c, W, H, H * 0.965, H * 0.07, 83, '#97d39a');
      // a cerquinha branca
      for (let x = W * 0.03; x < W * 0.33; x += U * 3) { const y = this.linha(x / W) * H + U; c.fillStyle = '#fffafc'; poli(c, [[x, y], [x, y - U * 6], [x + U * 0.85, y - U * 7.2], [x + U * 1.7, y - U * 6], [x + U * 1.7, y]]); c.fillRect(x - U * 0.7, y - U * 4.9, U * 3.2, U * 0.8); c.fillRect(x - U * 0.7, y - U * 2.4, U * 3.2, U * 0.8); }
      for (let i = 0; i < W / H * 7; i++) { const u = r(); pintarOvo(c, u * W, this.linha(u) * H + U * (1 + r() * 2), U * (1.3 + r()), cs[i % 6], cs[(i + 2 + i % 3) % 6], i % 4); }
      // o ninho com três ovos
      const nx = W * 0.72, ny = this.linha(0.72) * H + U * 1.4; pintarOvo(c, nx - U * 2, ny - U * 1.6, U * 2, cs[0], '#fff', 0); pintarOvo(c, nx + U * 2.2, ny - U * 1.5, U * 1.9, cs[4], '#ffe9f1', 2); pintarOvo(c, nx, ny - U * 2.2, U * 2.2, cs[3], cs[2], 3);
      c.strokeStyle = '#b98a55'; c.lineWidth = U * 0.24; for (let i = 0; i < 70; i++) { c.beginPath(); c.moveTo(nx + (r() - 0.5) * U * 10, ny + (r() - 0.6) * U * 1.6); c.lineTo(nx + (r() - 0.5) * U * 11, ny + (r() - 0.3) * U * 1.8); c.stroke(); }
      c.strokeStyle = '#74bd7c'; c.lineWidth = U * 0.17; c.beginPath(); for (let i = 0; i < W / H * 260; i++) { const u = r(), x = u * W, y = this.linha(u) * H + r() * U * 5; c.moveTo(x, y); c.quadraticCurveTo(x, y - U * 0.8, x + (r() - 0.5) * U, y - U * (0.9 + r())); } c.stroke();
    },
    semear(n) {
      const f = n / 78, g = [];
      for (let i = 0; i < Math.max(1, Math.round(3 * f)); i++) g.push({ t: 'coelho', x: rnd(), y: 0, d: rnd() < 0.5 ? 1 : -1, f: 0, pula: 0, esp: rnd() * 3000, c: i % 3, s: 0.8 + rnd() * 0.45, z: 0.3 + i * 0.4 });
      itens = g.concat(Array.from({ length: Math.round(7 * f) }, (_, i) => ({ t: 'borb', x: rnd(), y: 0.15 + rnd() * 0.6, f: rnd() * TAU, a: rnd() * TAU, c: i % 5, s: 0.7 + rnd() * 0.6 })), Array.from({ length: Math.round(n * 0.34) }, (_, i) => ({ t: 'petala', x: rnd(), y: rnd(), f: rnd() * TAU, c: i % 3, s: 0.5 + rnd() * 0.6, v: 0.6 + rnd() * 0.8 })));
      extras.flores = Array.from({ length: Math.round(W / H * 14) }, (_, i) => ({ x: rnd(), h: 4 + rnd() * 6, f: rnd() * TAU, c: i % 5, s: 0.8 + rnd() * 0.7 })).sort((a, b) => a.h - b.h); extras.pinto = { v: 0, prox: 6000, x: 0.5 };
    },
    quadro(q) {
      const { U } = q, cs = [corDe(0, '#ff8fb8'), corDe(1, '#b48cf2'), corDe(2, '#ffb84d'), corDe(0, '#7cc4f5'), corDe(1, '#ff7f7f')];
      if (q.solo) {
        const flor = (i) => arte('flor' + i + cs[i], 40, 40, (c) => { for (let k = 0; k < (i % 2 ? 6 : 5); k++) { const a = k / (i % 2 ? 6 : 5) * TAU; oval(c, 20 + Math.cos(a) * 9, 20 + Math.sin(a) * 9, 8.4, 5.6, a, cs[i]); oval(c, 20 + Math.cos(a) * 8, 20 + Math.sin(a) * 8, 3.4, 2, a, 'rgba(255,255,255,.5)'); } bola(c, 20, 20, 5.4, i === 2 ? '#fff4d0' : '#ffd84d'); });
        ctx.lineCap = 'round'; for (const o of extras.flores) { const x = o.x * W, y = this.linha(o.x) * H + U * 1.6, b = Math.sin(q.RV * 0.9 + o.f + o.x * 6) * U * 0.9 + op.vento / 100 * U * 2, h = o.h * U; ctx.strokeStyle = '#69b374'; ctx.lineWidth = U * 0.28; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x, y - h * 0.6, x + b, y - h); ctx.stroke(); oval(ctx, x + U * 0.7 + b * 0.2, y - h * 0.4, U * 0.9, U * 0.32, -0.6, '#7fc68a'); carimbar(flor(o.c), x + b, y - h, b * 0.06, U * 0.085 * o.s * q.k); soltar(); } mudou(0.35);
        // o ovo que racha: treme, abre, o pintinho espia e volta
        const p = extras.pinto; p.prox -= q.dt * q.vV; if (p.prox < 0) { p.v += q.dt * 0.00016 * q.vV; if (p.v >= 1) { p.v = 0; p.prox = 9000 + rnd() * 14000; p.x = 0.38 + rnd() * 0.5; } }
        const ex = p.x * W, ey = this.linha(p.x) * H + U * 0.6, s = U * 2.6, ab = p.v < 0.2 ? 0 : p.v < 0.3 ? (p.v - 0.2) * 10 : p.v < 0.85 ? 1 : Math.max(0, (1 - p.v) / 0.15), tr = p.v > 0.04 && p.v < 0.22 ? Math.sin(q.RV * 34) * 0.09 : 0; if (p.v) mudou(1);
        if (ab > 0) { const py = ey - s * 0.5 - ab * s * 0.95 + Math.sin(q.RV * 5) * U * 0.12; bola(ctx, ex, py, s * 0.74, '#ffe27a'); const ol = Math.sin(q.RV * 0.9) * s * 0.09; bola(ctx, ex - s * 0.26 + ol, py - s * 0.12, s * 0.1, '#3b2a20'); bola(ctx, ex + s * 0.26 + ol, py - s * 0.12, s * 0.1, '#3b2a20'); poli(ctx, [[ex - s * 0.13 + ol, py + s * 0.06], [ex + s * 0.13 + ol, py + s * 0.06], [ex + ol, py + s * 0.26]], '#ff9d3c'); }
        const meio = (cima) => { ctx.save(); ctx.translate(ex, ey - (cima ? ab * s * 1.75 : 0)); ctx.rotate(tr + (cima ? ab * 0.35 : 0)); ctx.beginPath(); ctx.moveTo(-s * 1.2, cima ? -s * 1.6 : s * 1.2); ctx.lineTo(-s * 1.2, -s * 0.15); for (let k = 0; k <= 8; k++) ctx.lineTo(-s * 0.9 + k * s * 0.225, -s * 0.15 + (k % 2 ? s * 0.18 : -s * 0.12)); ctx.lineTo(s * 1.2, -s * 0.15); ctx.lineTo(s * 1.2, cima ? -s * 1.6 : s * 1.2); ctx.clip(); pintarOvo(ctx, 0, 0, s, '#c9b4ff', '#fff3a8', 1); ctx.restore(); }; meio(0); meio(1);
      }
      for (const i of itens) {
        if (i.t === 'coelho') { if (!q.solo) continue;
          if (i.pula > 0) { i.pula -= q.dt * 0.0024 * q.rap; const k = 1 - Math.max(0, i.pula); i.x += i.d * 0.00011 * q.dt * q.rap * i.s; i.y = Math.sin(k * Math.PI) * 5.2 * i.s; mudou(4); if (i.pula <= 0) { i.y = 0; if (i.n-- > 0) i.pula = 1; else i.esp = 900 + rnd() * 4200; } }
          else { i.esp -= q.dt * q.vV; mudou(0.2); if (i.esp <= 0) { i.pula = 1; i.n = 1 + Math.floor(rnd() * 5); if (rnd() < 0.25) i.d = -i.d; if (i.x < 0.04) i.d = 1; if (i.x > 0.96) i.d = -1; } }
          const s = U * 3.1 * i.s * q.k, no = i.pula > 0, x = i.x * W, y = this.linha(Math.max(0, Math.min(1, i.x))) * H + U * (0.6 + i.z * 2) - i.y * U, cor = ['#fffdf8', '#e9d3c0', '#cfc7d6'][i.c], so = ['#e8dfe6', '#d3b69f', '#b3a9bd'][i.c]; oval(ctx, x, y + i.y * U + U * 0.3, s * 1.1, s * 0.16, 0, 'rgba(70,120,80,.25)');
          ctx.save(); ctx.translate(x, y); ctx.scale(i.d, 1); if (no) ctx.rotate(-0.3 + (1 - i.pula) * 0.6);
          bola(ctx, -s * 1.02, -s * 0.62, s * 0.27, '#fff'); oval(ctx, -s * 0.12, -s * 0.66, s * (no ? 1.05 : 0.9), s * (no ? 0.54 : 0.66), no ? 0 : -0.12, cor); oval(ctx, -s * 0.5, -s * 0.36, s * 0.46, s * 0.4, 0, so); oval(ctx, no ? -s * 0.95 : -s * 0.36, -s * 0.1, s * 0.46, s * 0.13, no ? 0.5 : 0, cor); oval(ctx, no ? s * 0.8 : s * 0.46, -s * 0.12, s * 0.22, s * 0.12, no ? -0.5 : 0, cor);
          const or = no ? -0.9 : -0.12 + (Math.sin(q.RV * 2.3 + i.z * 9) > 0.93 ? 0.3 : 0); for (const k of [0, 1]) { ctx.save(); ctx.translate(s * (0.62 + k * 0.16), -s * 1.5); ctx.rotate(or + k * 0.26); oval(ctx, 0, -s * 0.5, s * 0.17, s * 0.58, 0, k ? cor : so); if (k) oval(ctx, 0, -s * 0.48, s * 0.08, s * 0.42, 0, '#ffb9cc'); ctx.restore(); }
          bola(ctx, s * 0.74, -s * 1.16, s * 0.46, cor); const pi = Math.sin(q.RV * 0.7 + i.z * 20) > 0.985; if (pi) { ctx.strokeStyle = '#3b2a3c'; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(s * 0.8, -s * 1.24); ctx.lineTo(s * 0.95, -s * 1.24); ctx.stroke(); } else { bola(ctx, s * 0.88, -s * 1.24, s * 0.09, '#3b2a3c'); bola(ctx, s * 0.91, -s * 1.28, s * 0.03, '#fff'); } bola(ctx, s * 1.18, -s * 1.1 + (no ? 0 : Math.sin(q.RV * 13) * s * 0.02), s * 0.07, '#ff8fae'); oval(ctx, s * 0.78, -s * 1.02, s * 0.12, s * 0.07, 0, 'rgba(255,150,180,.4)'); ctx.restore();
        } else if (i.t === 'borb') { i.f += q.dt * 0.012 * q.vV; i.a += (rnd() - 0.5) * 0.004 * q.dt; i.x += Math.cos(i.a) * 0.00004 * q.dt * q.v; i.y += (Math.sin(i.a) * 0.00004 + Math.sin(i.f * 0.21) * 0.00005) * q.dt * q.v; if (i.x < 0.02) i.a = 0; if (i.x > 0.98) i.a = Math.PI; if (i.y < 0.08) i.a = Math.PI / 2; if (i.y > 0.88) i.a = -Math.PI / 2;
          const as = arte('asa' + i.c + cs[i.c], 44, 60, (c) => { c.fillStyle = grad(c, 0, 0, 44, 60, 0, cs[i.c], 1, corGirar(cs[i.c], 35)); c.beginPath(); c.moveTo(2, 32); c.bezierCurveTo(10, -6, 48, -4, 40, 22); c.bezierCurveTo(36, 32, 18, 32, 2, 32); c.bezierCurveTo(30, 30, 36, 46, 24, 56); c.bezierCurveTo(10, 60, 4, 44, 2, 32); c.fill(); c.strokeStyle = 'rgba(70,35,80,.65)'; c.lineWidth = 2; c.stroke(); bola(c, 29, 14, 4.6, 'rgba(255,255,255,.8)'); bola(c, 19, 46, 3.4, 'rgba(255,255,255,.7)'); });
          const x = i.x * W, y = i.y * H, s = U * 0.062 * i.s * q.k, ab = 0.25 + 0.75 * Math.abs(Math.sin(i.f)); andou(i, x, y, 1); const g = Math.cos(i.a) * 0.4; ctx.globalAlpha = 0.6 + 0.4 * forca; for (const d of [1, -1]) { ctx.setTransform(d * ab * s * Math.cos(g), d * ab * s * Math.sin(g), -s * Math.sin(g), s * Math.cos(g), x, y); ctx.drawImage(as, 0, -32); } ctx.setTransform(s, 0, 0, s, x, y); oval(ctx, 0, 0, 2.8, 14, g, '#4a2f4f'); soltar();
        } else { i.f += q.dt * 0.0013 * q.vV; i.y += 0.000022 * i.v * q.dt * q.v; i.x += q.vento * 0.7 * q.dt; if (i.y > 1.04) { i.y = -0.04; i.x = rnd(); } if (i.x > 1.03) i.x -= 1.06; if (i.x < -0.03) i.x += 1.06; const x = (i.x + 0.02 * Math.sin(i.f)) * W, y = i.y * H; andou(i, x, y); ctx.globalAlpha = 0.45 + 0.45 * forca; oval(ctx, x, y, U * 0.75 * i.s * q.k, U * 0.42 * i.s * q.k * (0.35 + 0.65 * Math.abs(Math.cos(i.f * 1.7))), i.f, ['#ffc3d8', '#ffe0ea', '#f7b0cd'][i.c]); ctx.globalAlpha = 1; }
      }
    },
  };

  // 🌽 FESTA JUNINA — o arraial: a fogueira de verdade (labaredas, fagulhas e o clarão tremendo no chão), balões acesos subindo,
  // barraquinhas de palha, milharal e o varal de lâmpadas
  CENAS.arraial = {
    ceu(c, W, H) {
      const U = H / 100, r = sorte(6); c.fillStyle = grad(c, 0, 0, 0, H, 0, '#0b0a24', 0.5, '#26123a', 0.8, '#5a2234', 1, '#9a4320'); c.fillRect(0, 0, W, H);
      for (let i = 0; i < 200; i++) { c.fillStyle = 'rgba(255,240,205,' + (0.2 + r() * 0.7).toFixed(2) + ')'; const s = 0.5 + r() * 1.4; c.fillRect(r() * W, r() * H * 0.7, s, s); }
      c.fillStyle = gradR(c, W * 0.88, H * 0.17, U * 12, 0, 'rgba(255,240,200,.35)', 1, 'rgba(255,240,200,0)'); c.fillRect(0, 0, W, H); bola(c, W * 0.88, H * 0.17, U * 4, '#fff0c9'); bola(c, W * 0.88 + U * 1.5, H * 0.17 - U * 0.8, U * 3.6, '#1c1030');
      morro(c, W, H, H * 0.94, H * 0.13, 19, '#2b1226');
      const tab = (x, w, cs, nome) => { const y = H * 0.955, a = w * 0.95; c.fillStyle = '#5a3216'; c.fillRect(x - w * 0.46, y - a, w * 0.05, a); c.fillRect(x + w * 0.41, y - a, w * 0.05, a); c.fillStyle = 'rgba(255,190,90,.24)'; c.fillRect(x - w * 0.42, y - a, w * 0.84, a * 0.6);
        for (let k = 0; k < 10; k++) { c.fillStyle = cs[k % 2]; c.fillRect(x - w * 0.5 + k * w * 0.1, y - a * 0.42, w * 0.1, a * 0.42); } c.fillStyle = '#7a4520'; c.fillRect(x - w * 0.54, y - a * 0.47, w * 1.08, a * 0.07);
        c.fillStyle = '#c99a4a'; poli(c, [[x - w * 0.66, y - a * 0.88], [x - w * 0.36, y - a * 1.34], [x + w * 0.36, y - a * 1.34], [x + w * 0.66, y - a * 0.88]]); c.strokeStyle = 'rgba(110,70,25,.7)'; c.lineWidth = Math.max(1, w * 0.012); for (let k = 0; k < 42; k++) { const f = k / 41; c.beginPath(); c.moveTo(x - w * 0.36 + f * w * 0.72, y - a * 1.34); c.lineTo(x - w * 0.67 + f * w * 1.34, y - a * (0.82 + r() * 0.05)); c.stroke(); }
        c.fillStyle = '#fff1cf'; c.fillRect(x - w * 0.3, y - a * 0.8, w * 0.6, a * 0.17); c.fillStyle = '#8c2f1b'; letreiro(c, nome, x, y - a * 0.71, w * 0.56, w * 0.115, 800); };
      tab(W * 0.13, U * 20, ['#d6372f', '#fff1dc'], placa('QUENTÃO')); if (W > H) tab(W * 0.68, U * 19, ['#2f74c0', '#fff1dc'], placa('PAMONHA')); tab(W * 0.86, U * 17, ['#3a9a4c', '#ffe9a8'], placa('PESCARIA'));
      for (let x = W * 0.26; x < W * 0.36; x += U * 1.9) { const y = H * 0.96, al = U * (12 + r() * 6); c.strokeStyle = '#4d6b2a'; c.lineWidth = U * 0.42; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - al); c.stroke(); for (let k = 0; k < 6; k++) { const d = k % 2 ? 1 : -1, yy = y - al * (0.16 + k * 0.14); c.lineWidth = U * 0.38; c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + d * U * 2.2, yy - U * 3, x + d * U * 3.6, yy + U * 0.4); c.stroke(); } oval(c, x + U * 0.7, y - al * 0.55, U * 0.62, U * 1.5, 0.25, '#ffcf3f'); }
      morro(c, W, H, H * 0.985, H * 0.035, 91, '#1c0a10');
    },
    semear(n) {
      const f = n / 87; for (let i = 0; i < Math.max(2, Math.round(6 * f)); i++) itens.push({ t: 'balao', x: rnd(), y: rnd(), f: rnd() * TAU, c: i % 4, s: 0.6 + rnd() * 0.7, v: 0.6 + rnd() * 0.6 });
      for (let i = 0; i < n * 0.8; i++) itens.push({ t: 'fag', x: 0, y: 0, v: rnd(), f: rnd() * TAU, d: 0.00022 + rnd() * 0.0003, a: rnd() - 0.5, s: 0.4 + rnd() * 0.7 });
      extras.cham = Array.from({ length: 26 }, (_, i) => ({ v: i / 26, x: rnd() - 0.5, s: 0.7 + rnd() * 0.6, d: 0.0011 + rnd() * 0.0007 }));
    },
    quadro(q) {
      const { U } = q, b = op.brilho / 100, fx = W * 0.47, fy = H * 0.965, treme = 0.8 + 0.12 * Math.sin(q.RV * 9) + 0.08 * Math.sin(q.RV * 23 + 1);
      const cs = [['#e53935', '#ffd23f', '#1e7fd6'], ['#ffb300', '#d81b60', '#ffffff'], ['#2e9e5b', '#ffe066', '#e53935'], ['#7a3fc0', '#ff8f3c', '#fff1cf']];
      if (q.solo) {
        ctx.globalCompositeOperation = 'lighter'; desenharHalo(fx, fy - U * 6, U * (44 + 14 * b) * treme, '#ff7a1a', (0.16 + 0.3 * b) * treme); ctx.setTransform(1, 0, 0, 0.16, 0, fy * 0.84); desenharHalo(fx, fy, U * 44 * treme, '#ff9a3c', 0.55 * treme); soltar(); ctx.globalCompositeOperation = 'source-over';
        for (const [a, l] of [[0.26, 1], [-0.26, 1], [0.05, 0.86]]) { ctx.save(); ctx.translate(fx, fy - U * 0.8); ctx.rotate(a); ctx.fillStyle = '#4a2512'; ctx.beginPath(); cantos(ctx, -U * 7 * l, -U * 0.95, U * 14 * l, U * 1.9, U * 0.9); ctx.fill(); oval(ctx, -U * 6.6 * l, 0, U * 0.45, U * 0.9, 0, '#c98a4a'); oval(ctx, U * 6.6 * l, 0, U * 0.45, U * 0.9, 0, '#c98a4a'); ctx.restore(); }
        const lab = (i) => arte('lab' + i, 64, 96, (c, w, h) => { const p = [['#ff3d00', '#ff7a1a'], ['#ff8f1a', '#ffc23f'], ['#ffe27a', '#fffbe0']][i]; c.fillStyle = gradR(c, 32, 64, 46, 0, p[1], 0.5, rgba(p[0], 0.75), 1, rgba(p[0], 0)); c.beginPath(); c.moveTo(32, 2); c.bezierCurveTo(44, 34, 62, 48, 56, 72); c.bezierCurveTo(50, 98, 14, 98, 8, 72); c.bezierCurveTo(2, 48, 26, 38, 32, 2); c.fill(); });
        ctx.globalCompositeOperation = 'lighter'; mudou(3);
        for (const c of extras.cham) { c.v += c.d * q.dt * q.vV; if (c.v >= 1) { c.v -= 1; c.x = rnd() - 0.5; c.s = 0.7 + rnd() * 0.6; } const k = c.v, i = k < 0.22 ? 2 : k < 0.55 ? 1 : 0, s = U * 0.15 * c.s * (1.05 - k * 0.72) * q.k, x = fx + c.x * U * 9 * (1 - k * 0.7) + Math.sin(q.RV * 6 + c.x * 20) * U * 0.7 * k + op.vento / 100 * U * 9 * k * k; carimbar(lab(i), x, fy - U * (2.4 + k * 17 * c.s), Math.sin(q.RV * 5 + c.x * 30) * 0.16 + op.vento / 100 * k * 0.6, s * 0.85, s * 1.15, Math.sin(Math.min(1, k * 1.25 + 0.12) * Math.PI) * 0.75); }
        soltar();
        // o varal de lâmpadas entre as barracas
        ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(20,8,14,.9)'; ctx.lineWidth = Math.max(1, U * 0.16); ctx.beginPath(); ctx.moveTo(0, H * 0.66); const vy = (u) => H * (0.66 + 0.055 * Math.abs(Math.sin(u * Math.PI * 4))); for (let i = 0; i <= 80; i++) ctx.lineTo(i / 80 * W, vy(i / 80)); ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 44; i++) { const u = (i + 0.5) / 44; desenharHalo(u * W, vy(u) + U * 0.9, U * 1.5, ['#ffd76a', '#ff8a5c', '#9be27a', '#7cc7ff'][i % 4], 0.5 + 0.35 * Math.sin(q.RV * 2.4 + i * 1.9)); }
      }
      ctx.globalCompositeOperation = 'source-over';
      const bal = (i) => arte('balaoJ' + i, 120, 170, (c) => { const p = cs[i], G = 6; for (let k = 0; k < G; k++) { const x0 = 60 + (k / G - 0.5) * 2 * 52, x1 = 60 + ((k + 1) / G - 0.5) * 2 * 52, m0 = 60 + (x0 - 60) * 0.3, m1 = 60 + (x1 - 60) * 0.3; c.fillStyle = p[k % 3]; c.beginPath(); c.moveTo(60, 4); c.quadraticCurveTo(x0, 34, x0, 66); c.quadraticCurveTo(x0, 104, m0, 138); c.lineTo(m1, 138); c.quadraticCurveTo(x1, 104, x1, 66); c.quadraticCurveTo(x1, 34, 60, 4); c.fill(); }
        c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = gradR(c, 60, 124, 92, 0, 'rgba(255,250,190,.95)', 0.5, 'rgba(255,190,80,.42)', 1, 'rgba(60,10,20,.42)'); c.fillRect(0, 0, 120, 170); c.restore(); c.fillStyle = '#4a2512'; c.fillRect(43, 137, 34, 5); c.strokeStyle = p[1]; c.lineWidth = 2; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(46 + k * 6, 142); c.lineTo(44 + k * 6.6, 160); c.stroke(); } });
      for (const i of itens) {
        if (i.t === 'balao') { i.f += q.dt * 0.0008 * q.vV; i.y -= 0.000011 * i.v * q.dt * q.v; i.x += q.vento * 0.4 * q.dt; if (i.y < -0.18) { i.y = 1.1; i.x = rnd(); } if (i.x > 1.06) i.x -= 1.12; if (i.x < -0.06) i.x += 1.12; const x = (i.x + 0.012 * Math.sin(i.f)) * W, y = i.y * H, s = U * 0.075 * i.s * q.k, p = 0.75 + 0.25 * Math.sin(q.RV * 7 + i.f * 9); andou(i, x, y, 0.2); ctx.globalCompositeOperation = 'lighter'; desenharHalo(x, y + s * 40, s * 150, '#ffa53c', 0.4 * b * p); ctx.globalCompositeOperation = 'source-over'; carimbar(bal(i.c), x, y, 0.1 * Math.sin(i.f * 1.3), s, s, 0.6 + 0.4 * forca); soltar(); ctx.globalCompositeOperation = 'lighter'; desenharHalo(x, y + s * 56, s * 20, '#fff2a8', p); ctx.globalCompositeOperation = 'source-over'; }
        else { i.v += i.d * q.dt * q.v; if (i.v > 1) { i.v = 0; i.a = rnd() - 0.5; i.x0 = q.solo ? 0 : rnd() - 0.5; } const k = i.v, x = fx + (i.x0 || 0) * W * 0.9 + i.a * U * (10 + 34 * k) + Math.sin(q.RV * 2.6 + i.f + k * 9) * U * 2 * k + op.vento / 100 * W * 0.24 * k, y = fy - U * 9 - k * H * (0.35 + i.s * 0.55); ctx.globalCompositeOperation = 'lighter'; andou(i, x, y); desenharHalo(x, y, U * 0.62 * i.s * q.k * (1.2 - k * 0.6), k < 0.4 ? '#ffd76a' : '#ff6a1a', (1 - k) * (0.6 + 0.4 * Math.sin(q.RV * 12 + i.f)) * (0.5 + forca * 0.5)); ctx.globalCompositeOperation = 'source-over'; }
      }
    },
  };

  // 🎈 DIA DAS CRIANÇAS — a caixa de brinquedos: trenzinho nos trilhos soltando fumaça, balões, pipas, aviãozinho de papel com o
  // tracinho das voltas, cata-ventos e a bola quicando
  CENAS.brinquedos = {
    ceu(c, W, H) {
      const U = H / 100; c.fillStyle = grad(c, 0, 0, 0, H, 0, '#1f62c4', 0.55, '#3f8fe8', 1, '#8fcdf8'); c.fillRect(0, 0, W, H);
      // nuvens de papel recortado, com a linha da costura
      for (const [x, y, s] of [[0.1, 0.14, 24], [0.36, 0.3, 18], [0.62, 0.1, 22], [0.88, 0.28, 27]]) { c.drawImage(nuvem('nuvemB2' + s, U * s, '#ffffff', '#dcecff'), x * W - U * s / 2, y * H); c.setLineDash([U * 0.9, U * 0.7]); c.strokeStyle = 'rgba(70,130,210,.55)'; c.lineWidth = U * 0.2; c.beginPath(); c.moveTo(x * W - U * s * 0.24, y * H + U * s * 0.4); c.lineTo(x * W + U * s * 0.28, y * H + U * s * 0.4); c.stroke(); c.setLineDash([]); }
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(15), cs = ['#ff4b55', '#ffd02e', '#33b864', '#2f7fea', '#ff8a2b', '#a05be0'];
      morro(c, W, H, H * 0.95, H * 0.17, 17, '#57b9e0'); morro(c, W, H, H * 0.96, H * 0.13, 41, '#4cc27a'); morro(c, W, H, H * 0.985, H * 0.07, 7, '#37a862');
      // torres de blocos de montar
      const bloco = (x, y, n, cor) => { const w = U * 2.6 * n, h = U * 2.7; c.fillStyle = cor; c.fillRect(x, y - h, w, h); c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x, y - h, w, h * 0.16); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, y - h * 0.16, w, h * 0.16); for (let k = 0; k < n; k++) { c.fillStyle = cor; c.fillRect(x + U * 2.6 * k + U * 0.55, y - h - U * 0.55, U * 1.5, U * 0.6); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + U * 2.6 * k + U * 0.55, y - h - U * 0.55, U * 1.5, U * 0.2); } };
      for (const [x0, torre] of [[0.05, [4, 3, 3, 2, 1]], [0.3, [3, 2, 1]], [0.74, [2, 2]], [0.9, [4, 4, 3, 1]]]) { let y = H * 0.957; torre.forEach((n, i) => { bloco(x0 * W + (i % 2 ? U * 1.3 : 0) + (torre[0] - n) * U * 0.7, y, n, cs[Math.floor(r() * 6)]); y -= U * 2.7; }); }
      // os trilhos
      const y = H * 0.975; c.fillStyle = '#8a5a34'; for (let x = 0; x < W; x += U * 2.2) c.fillRect(x, y - U * 0.25, U * 1.1, U * 1.3); c.fillStyle = '#e8edf5'; c.fillRect(0, y - U * 0.45, W, U * 0.4); c.fillRect(0, y + U * 0.55, W, U * 0.4);
    },
    semear(n) {
      const f = n / 83; for (let i = 0; i < Math.round(9 * f); i++) itens.push({ t: 'balao', x: rnd(), y: rnd() * 1.2, f: rnd() * TAU, c: i % 6, s: 0.7 + rnd() * 0.6, v: 0.7 + rnd() * 0.6, tp: i % 5 === 4 });
      for (let i = 0; i < Math.max(1, Math.round(2.6 * f)); i++) itens.push({ t: 'pipa', x: 0.15 + rnd() * 0.7, y: 0.12 + rnd() * 0.35, f: rnd() * TAU, c: i % 6, s: 0.8 + rnd() * 0.5 });
      for (let i = 0; i < Math.max(1, Math.round(1.5 * f)); i++) itens.push({ t: 'aviao', x: rnd(), y: 0.2 + rnd() * 0.4, a: rnd() < 0.5 ? 0 : Math.PI, g: 0, r: [], prox: 3000 + rnd() * 4000 });
      extras.cata = Array.from({ length: Math.round(W / H * 3) }, (_, i) => ({ x: 0.16 + rnd() * 0.7, h: 9 + rnd() * 6, f: rnd() * TAU, c: i })); extras.trem = { x: -0.5, d: 1, prox: 1500, fum: [] }; extras.bola = { x: 0.5, y: 0, vy: 0.05, d: 1, f: 0 };
    },
    quadro(q) {
      const { U } = q, cs = [corDe(0, '#ff4b55'), corDe(1, '#ffd02e'), corDe(2, '#33c46a'), corDe(0, '#3a9bff'), corDe(1, '#ff8a2b'), corDe(2, '#b06bf0')], lin = Math.max(1, U * 0.14);
      if (q.solo) {
        const cv = (i) => arte('cata' + i + cs[i % 6], 90, 90, (c) => { c.translate(45, 45); for (let k = 0; k < 4; k++) { c.rotate(TAU / 4); const x = cs[(i + k) % 6]; poli(c, [[0, 0], [0, -42], [30, -30]], x); poli(c, [[0, 0], [30, -30], [21, -7]], corGirar(x, 0, 0, -0.14)); } bola(c, 0, 0, 5, '#fff'); });
        for (const o of extras.cata) { const x = o.x * W, y = H * 0.955 - H * 0.03, h = o.h * U; o.f += q.dt * 0.0016 * q.v * (0.7 + Math.abs(op.vento) / 25 + 0.5 * Math.sin(q.RV * 0.3 + o.x * 9)); ctx.strokeStyle = '#fff'; ctx.lineWidth = U * 0.42; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke(); carimbar(cv(o.c % 6), x, y - h, o.f, U * 0.085 * q.k); soltar(); mudou(1.5); }
        const bo = extras.bola; bo.vy -= 0.00011 * q.dt * q.rap; bo.y += bo.vy * q.dt * 0.06 * q.rap; if (bo.y <= 0) { bo.y = 0; bo.vy = 0.05; } bo.x += bo.d * 0.00002 * q.dt * q.v; bo.f += bo.d * 0.003 * q.dt * q.vV; if (bo.x > 0.96) bo.d = -1; if (bo.x < 0.04) bo.d = 1; mudou(2.4);
        const br = U * 2.2, bx = bo.x * W, by = H * 0.952 - br - bo.y * U * 1.15, am = bo.y < 0.6 ? 0.86 : 1; oval(ctx, bx, H * 0.956, br * (1 - Math.min(0.6, bo.y * 0.05)), U * 0.35, 0, 'rgba(0,40,20,.25)'); ctx.save(); ctx.translate(bx, by + br * (1 - am)); ctx.scale(2 - am, am); ctx.rotate(bo.f); for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? '#fff' : cs[(k / 2) % 3 === 1 ? 1 : (k / 2) % 3 === 2 ? 3 : 0]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, br, k * TAU / 6, (k + 1) * TAU / 6); ctx.fill(); } bola(ctx, 0, 0, br * 0.22, '#fff'); ctx.restore(); bola(ctx, bx - br * 0.35, by - br * 0.4, br * 0.2, 'rgba(255,255,255,.6)');
        // o trenzinho: maria-fumaça e três vagões com brinquedos
        const t = extras.trem; if (t.prox > 0) { t.prox -= q.dt * q.vV; if (t.prox <= 0) { t.d = rnd() < 0.5 ? 1 : -1; t.x = t.d > 0 ? -0.05 : 1.05; } }
        else { t.x += t.d * 0.000045 * q.dt * q.v; mudou(1.6); const y = H * 0.973, X = t.x * W, sac = Math.sin(q.RV * 12) * U * 0.1, roda = (x, r2) => { bola(ctx, x, y - r2, r2, '#22304a'); bola(ctx, x, y - r2, r2 * 0.6, cs[1]); ctx.strokeStyle = '#22304a'; ctx.lineWidth = U * 0.18; for (let k = 0; k < 3; k++) { const a = X / (U * 1.6) + k * Math.PI / 3; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * r2 * 0.55, y - r2 - Math.sin(a) * r2 * 0.55); ctx.lineTo(x + Math.cos(a) * r2 * 0.55, y - r2 + Math.sin(a) * r2 * 0.55); ctx.stroke(); } };
          ctx.save(); ctx.translate(X, sac); ctx.scale(t.d, 1); ctx.translate(-X, 0); const L = X; const rr = (x, y2, w, h, r2, cor) => { ctx.fillStyle = cor; ctx.beginPath(); cantos(ctx, x, y2, w, h, r2); ctx.fill(); };
          rr(L - U * 9, y - U * 9.6, U * 4.6, U * 7.6, U * 0.5, cs[0]); rr(L - U * 9.8, y - U * 10.4, U * 6.2, U * 1.1, U * 0.5, cs[3]); rr(L - U * 8.1, y - U * 8.7, U * 2.8, U * 2.7, U * 0.4, '#d8f0ff'); rr(L - U * 5, y - U * 6.6, U * 7, U * 4.6, U * 2, cs[3]); rr(L - U * 0.6, y - U * 6.6, U * 0.5, U * 4.6, 0, cs[1]); rr(L - U * 0.2, y - U * 9.2, U * 1.3, U * 3, U * 0.2, '#22304a'); poli(ctx, [[L - U * 0.8, y - U * 10.4], [L + U * 1.7, y - U * 10.4], [L + U * 1.1, y - U * 9], [L - U * 0.2, y - U * 9]], cs[0]); bola(ctx, L - U * 3, y - U * 6.8, U * 0.8, cs[1]); bola(ctx, L + U * 2, y - U * 4.4, U * 0.8, '#fff6c4'); poli(ctx, [[L + U * 1.6, y - U * 2], [L + U * 3.8, y - U * 0.2], [L + U * 1.6, y - U * 0.2]], cs[0]);
          for (let v = 0; v < 3; v++) { const x0 = L - U * (18.6 + v * 9.4); ctx.fillStyle = '#22304a'; ctx.fillRect(x0 + U * 7.8, y - U * 2.2, U * 2, U * 0.5); if (v === 0) { for (let k = 0; k < 3; k++) bola(ctx, x0 + U * (1.6 + k * 2.4), y - U * 6.3, U * 1.5, cs[(k + 1) % 6]); } else if (v === 1) { bola(ctx, x0 + U * 4, y - U * 8.4, U * 1.9, '#c98a4f'); bola(ctx, x0 + U * 2.6, y - U * 10, U * 0.8, '#c98a4f'); bola(ctx, x0 + U * 5.4, y - U * 10, U * 0.8, '#c98a4f'); oval(ctx, x0 + U * 4, y - U * 7.9, U * 0.9, U * 0.7, 0, '#f1d2a8'); bola(ctx, x0 + U * 3.3, y - U * 8.8, U * 0.23, '#22304a'); bola(ctx, x0 + U * 4.7, y - U * 8.8, U * 0.23, '#22304a'); bola(ctx, x0 + U * 4, y - U * 8.2, U * 0.27, '#22304a'); } else { rr(x0 + U * 1.4, y - U * 8.8, U * 5, U * 4, U * 0.3, cs[5]); ctx.fillStyle = cs[1]; ctx.fillRect(x0 + U * 3.5, y - U * 8.8, U * 0.8, U * 4); oval(ctx, x0 + U * 3.1, y - U * 9.3, U * 0.9, U * 0.5, 0.5, cs[1]); oval(ctx, x0 + U * 4.7, y - U * 9.3, U * 0.9, U * 0.5, -0.5, cs[1]); } rr(x0, y - U * 6, U * 7.8, U * 4.2, U * 0.6, cs[[2, 4, 1][v]]); rr(x0, y - U * 4.4, U * 7.8, U * 0.6, 0, 'rgba(255,255,255,.5)'); }
          roda(L - U * 7, U * 1.7); roda(L - U * 3, U * 1.3); roda(L + U * 0.2, U * 1.3); for (let v = 0; v < 3; v++) { roda(L - U * (16.8 + v * 9.4), U * 1.15); roda(L - U * (12.6 + v * 9.4), U * 1.15); } ctx.restore();
          if (rnd() < q.dt * 0.005 * q.vV) t.fum.push({ x: X + t.d * U * 0.4, y: y - U * 10.8, v: 0, s: 0.8 + rnd() * 0.5 }); if (t.x > 1.55 || t.x < -0.55) t.prox = 9000 + rnd() * 12000; }
        t.fum = t.fum.filter((o) => (o.v += q.dt * 0.0005 * q.vV) < 1); for (const o of t.fum) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; bola(ctx, o.x - t.d * o.v * U * 7, o.y - o.v * U * 8, U * (0.8 + o.v * 2.2) * o.s, 'rgba(255,255,255,' + (0.85 * (1 - o.v)).toFixed(2) + ')'); }
      }
      const bl = (i, tp) => arte('bal' + i + tp + cs[i], 80, 100, (c) => { c.fillStyle = gradR(c, 30, 30, 66, 0, corGirar(cs[i], 0, 0, 0.22), 0.5, cs[i], 1, corGirar(cs[i], 0, 0, -0.16)); c.beginPath(); if (tp) { c.moveTo(40, 88); c.bezierCurveTo(-18, 46, 14, 4, 40, 28); c.bezierCurveTo(66, 4, 98, 46, 40, 88); } else { c.moveTo(40, 90); c.bezierCurveTo(6, 66, 4, 6, 40, 6); c.bezierCurveTo(76, 6, 74, 66, 40, 90); } c.fill(); poli(c, [[40, 87], [34, 96], [46, 96]], corGirar(cs[i], 0, 0, -0.12)); oval(c, 26, 28, 5.5, 11, 0.5, 'rgba(255,255,255,.6)'); });
      const pp = (i) => arte('pipa' + i + cs[i], 90, 110, (c) => { const p = [[45, 4], [84, 42], [45, 106], [6, 42]], m = [45, 42]; for (let k = 0; k < 4; k++) poli(c, [m, p[k], p[(k + 1) % 4]], k % 2 ? cs[i] : cs[(i + 2) % 6]); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(45, 4); c.lineTo(45, 106); c.moveTo(6, 42); c.lineTo(84, 42); c.stroke(); });
      const av = arte('aviao', 90, 60, (c) => { poli(c, [[88, 30], [4, 6], [26, 30]], '#ffffff'); poli(c, [[88, 30], [26, 30], [14, 54]], '#cfe0f5'); poli(c, [[88, 30], [26, 30], [30, 44]], '#9fbbe0'); });
      for (const i of itens) {
        if (i.t === 'balao') { i.f += q.dt * 0.001 * q.vV; i.y -= 0.000022 * i.v * q.dt * q.v; i.x += q.vento * 0.5 * q.dt; if (i.y < -0.16) { i.y = 1.14; i.x = rnd(); i._x = undefined; } if (i.x > 1.05) i.x -= 1.1; if (i.x < -0.05) i.x += 1.1; const x = (i.x + 0.014 * Math.sin(i.f)) * W, y = i.y * H, s = U * 0.082 * i.s * q.k; andou(i, x, y); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = lin; ctx.beginPath(); ctx.moveTo(x, y + s * 46); ctx.bezierCurveTo(x + Math.sin(i.f * 2) * s * 18, y + s * 80, x - Math.sin(i.f * 2 + 1) * s * 18, y + s * 110, x + Math.sin(i.f * 1.6) * s * 10, y + s * 145); ctx.stroke(); carimbar(bl(i.c, i.tp ? 1 : 0), x, y, 0.09 * Math.sin(i.f * 1.2), s, s, 0.65 + 0.35 * forca); soltar(); }
        else if (i.t === 'pipa') { i.f += q.dt * 0.0011 * q.vV; const x = (i.x + 0.05 * Math.sin(i.f * 0.7)) * W, y = (i.y + 0.04 * Math.sin(i.f)) * H, s = U * 0.1 * i.s * q.k, r = 0.25 * Math.sin(i.f * 1.1) + 0.2; andou(i, x, y); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = lin; if (q.solo) { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + W * 0.02, H * 0.75, i.x * W - W * 0.06, H * 0.95); ctx.stroke(); } const cx = x - Math.sin(r) * s * 60, cy = y + Math.cos(r) * s * 60; ctx.strokeStyle = cs[(i.c + 1) % 6]; ctx.lineWidth = lin * 1.8; ctx.beginPath(); ctx.moveTo(cx, cy); const pt = (k) => [cx + Math.sin(q.RV * 3.2 + i.f - k * 0.7) * s * 9 * k * 0.5, cy + k * s * 17]; for (let k = 1; k < 8; k++) ctx.lineTo(...pt(k)); ctx.stroke(); for (let k = 2; k < 8; k += 2) { const [a, b2] = pt(k); poli(ctx, [[a, b2], [a - s * 9, b2 - s * 6], [a - s * 9, b2 + s * 6]], cs[(i.c + k) % 6]); poli(ctx, [[a, b2], [a + s * 9, b2 - s * 6], [a + s * 9, b2 + s * 6]], cs[(i.c + k) % 6]); } carimbar(pp(i.c), x, y, r, s); soltar(); }
        else { i.prox -= q.dt * q.vV; if (i.prox < 0 && !i.g) i.g = (rnd() < 0.5 ? 1 : -1) * TAU; const vira = 0.0022 * q.dt * q.rap; if (i.g) { const d = Math.sign(i.g) * Math.min(Math.abs(i.g), vira); i.a += d; i.g -= d; if (!i.g) i.prox = 5000 + rnd() * 8000; } else i.a += Math.sin(q.RV * 0.8 + i.x * 5) * 0.0003 * q.dt; const v = H * 0.00016 * q.dt * q.v; i.x += Math.cos(i.a) * v / W; i.y += Math.sin(i.a) * v / H; if (i.x > 1.08 || i.x < -0.08) { i.x = i.x > 1 ? -0.07 : 1.07; i.y = 0.15 + rnd() * 0.45; i.r = []; i.a = i.x < 0 ? 0 : Math.PI; } if (i.y < 0.05) i.a += Math.cos(i.a) > 0 ? 0.03 : -0.03; if (i.y > 0.75) i.a -= Math.cos(i.a) > 0 ? 0.03 : -0.03;
          const x = i.x * W, y = i.y * H, u = i.r[i.r.length - 1]; andou(i, x, y); if (!u || Math.hypot(u[0] - x, u[1] - y) > U * 1.3) i.r.push([x, y]); if (i.r.length > 46) i.r.shift(); for (let k = 0; k < i.r.length - 1; k += 2) { ctx.strokeStyle = 'rgba(255,255,255,' + (k / i.r.length * 0.75).toFixed(2) + ')'; ctx.lineWidth = lin * 1.4; ctx.beginPath(); ctx.moveTo(...i.r[k]); ctx.lineTo(...i.r[k + 1]); ctx.stroke(); } const s = U * 0.08 * q.k, esq = Math.cos(i.a) < 0; carimbar(av, x, y, i.a, s, esq ? -s : s); soltar(); }
      }
    },
  };

  // 🎃 DIA DAS BRUXAS — a noite mal-assombrada: a mansão no morro com janelas que acendem e apagam (às vezes passa um vulto), a lua
  // enorme, morcegos em bando, névoa rasteira, abóboras acesas, olhos no escuro, raios e a bruxa cruzando a lua. 
  CENAS.assombracao = {
    lua: (W, H) => [W * 0.74, H * 0.74, H * 0.17],
    casa: (W, H) => ({ x: W * 0.76, y: H * 0.93, u: H / 100 * 0.62 }),
    janelas: [[-9.5, -9, 2, 3.2], [-5.6, -9, 2, 3.2], [3.4, -9, 2, 3.2], [7.4, -9, 2, 3.2], [-7.6, -16.4, 2, 3.4], [5.4, -16.4, 2, 3.4], [-1, -24.5, 2, 3], [-12.2, -20.5, 1.5, 2.6]],
    pedras: [[0.05, 5.2], [0.1, 4], [0.17, 5.8], [0.235, 4.4], [0.3, 5]], abob: [[0.13, 1], [0.27, 0.72], [0.345, 1.15], [0.56, 0.9], [0.93, 1.2]],
    solo: (u) => 0.965 - 0.045 * alturaMorro(u * innerWidth / innerHeight, 97),
    ceu(c, W, H) {
      const U = H / 100, r = sorte(13), [lx, ly, lr] = this.lua(W, H), k0 = this.casa(W, H);
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#0a0316', 0.4, '#24093c', 0.75, '#5c1a4a', 1, '#c1501f'); c.fillRect(0, 0, W, H);
      for (let i = 0; i < 130; i++) { c.fillStyle = 'rgba(235,215,255,' + (0.15 + r() * 0.55).toFixed(2) + ')'; const s = 0.6 + r() * 1.1; c.fillRect(r() * W, r() * H * 0.6, s, s); }
      c.fillStyle = gradR(c, lx, ly, lr * 3, 0, 'rgba(255,200,120,.6)', 0.33, 'rgba(255,150,70,.3)', 1, 'rgba(255,120,40,0)'); c.fillRect(0, 0, W, H);
      c.fillStyle = gradR(c, lx - lr * 0.3, ly - lr * 0.3, lr * 1.5, 0, '#fff6d8', 0.6, '#ffdc94', 1, '#f0a550'); c.beginPath(); c.arc(lx, ly, lr, 0, TAU); c.fill();
      for (const [a, b, s] of [[-0.4, -0.2, 0.2], [0.25, -0.45, 0.13], [0.42, 0.2, 0.22], [-0.1, 0.42, 0.16], [-0.55, 0.3, 0.09], [0.05, -0.05, 0.1]]) { bola(c, lx + a * lr, ly + b * lr, s * lr, 'rgba(196,128,60,.28)'); bola(c, lx + a * lr + lr * 0.02, ly + b * lr + lr * 0.025, s * lr * 0.84, 'rgba(255,226,160,.4)'); }
      for (const [x, y, s, a] of [[0.55, 0.36, 40, 0.5], [0.88, 0.2, 34, 0.42], [0.2, 0.16, 46, 0.38]]) { c.globalAlpha = a; const n = nuvem('nuvemH' + s, U * s, 'rgba(70,30,95,.9)', 'rgba(25,8,45,.9)'); c.drawImage(n, x * W - U * s / 2, y * H, U * s, U * s * 0.24); } c.globalAlpha = 1;
      morro(c, W, H, H * 0.93, H * 0.18, 27, '#2a0d3c', 0.02);
      // o morro da mansão
      const k = this.casa(W, H); c.fillStyle = '#12051f'; c.beginPath(); c.moveTo(k.x - U * 50, H); c.bezierCurveTo(k.x - U * 28, H * 0.975, k.x - U * 20, k.y + U * 0.5, k.x - U * 10, k.y); c.lineTo(k.x + U * 10, k.y); c.bezierCurveTo(k.x + U * 20, k.y + U * 0.5, k.x + U * 28, H * 0.975, k.x + U * 50, H); c.fill();
      c.save(); c.translate(k.x, k.y); c.scale(k0.u, k0.u); c.fillStyle = '#0c0316'; const R = (x, y, w, h) => c.fillRect(x, y, w, h), T = (...p) => poli(c, p);
      R(-11, -13, 22, 13.4); T([-12.4, -12.6], [-9, -17], [9, -17], [12.4, -12.6]); R(-9, -20.5, 5, 8); T([-10, -20], [-6.5, -26], [-3, -20]); R(4, -20.5, 5, 8); T([3, -20], [6.5, -27], [10, -20]); R(-2.6, -28.5, 5.2, 16); T([-3.8, -28], [0, -37], [3.8, -28]); R(-14, -23.5, 4.4, 24); T([-15, -23], [-11.8, -31], [-8.8, -23]); R(7.6, -21, 1.7, 6); R(-0.12, -40.5, 0.24, 4); R(-1.1, -39.6, 2.2, 0.24); R(-3.4, -1.6, 6.8, 2);
      c.fillStyle = '#1d0a30'; for (let y = -12; y < 0; y += 1.6) R(-11, y, 22, 0.14); c.fillStyle = '#28103f'; c.beginPath(); c.moveTo(-1.9, 0); c.lineTo(-1.9, -4.4); c.arc(0, -4.4, 1.9, Math.PI, 0); c.lineTo(1.9, 0); c.fill(); bola(c, 1.1, -2.6, 0.24, '#ffb347'); c.restore();
      // a cerca de ferro torta
      c.strokeStyle = '#0a0214'; c.lineWidth = U * 0.42; for (let x = k.x - U * 50; x < W; x += U * 2.1) { const y = H * 0.955, a = (r() - 0.5) * 0.18; c.beginPath(); c.moveTo(x, y); c.lineTo(x + a * U * 8, y - U * 6.6); c.stroke(); poli(c, [[x + a * U * 8 - U * 0.55, y - U * 6.4], [x + a * U * 8, y - U * 8], [x + a * U * 8 + U * 0.55, y - U * 6.4]], '#0a0214'); } c.beginPath(); c.moveTo(k.x - U * 51, H * 0.955 - U * 5); c.lineTo(W, H * 0.955 - U * 5); c.moveTo(k.x - U * 51, H * 0.955 - U * 1.6); c.lineTo(W, H * 0.955 - U * 1.6); c.stroke();
      // árvores secas
      const galho = (x, y, s, a, n) => { const x2 = x + Math.cos(a) * s, y2 = y + Math.sin(a) * s; c.lineWidth = Math.max(0.8, s * 0.2); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.3) * s * 0.5, y + Math.sin(a + 0.3) * s * 0.5, x2, y2); c.stroke(); if (n) { galho(x2, y2, s * 0.72, a - 0.3 - r() * 0.5, n - 1); galho(x2, y2, s * 0.68, a + 0.25 + r() * 0.5, n - 1); if (r() < 0.4) galho(x2, y2, s * 0.5, a + (r() - 0.5), n - 1); } };
      c.strokeStyle = '#0a0214'; c.lineCap = 'round'; galho(W * 0.02, H * 0.97, U * 17, -1.35, 6); galho(W * 0.41, H * 0.96, U * 11, -1.75, 5); galho(W * 0.985, H * 0.97, U * 13, -1.8, 5);
      morro(c, W, H, H * 0.965, H * 0.045, 97, '#0b0217');
      for (const [u, h] of this.pedras) { const x = u * W, y = this.solo2(u, W, H) * H + U, w = h * U * 0.62, a = (r() - 0.5) * 0.18; c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = grad(c, -w, 0, w, 0, 0, '#5a4a70', 1, '#2b1d40'); c.beginPath(); if (r() < 0.35) { c.rect(-w * 0.18, -h * U * 1.2, w * 0.36, h * U * 1.2); c.rect(-w * 0.6, -h * U * 0.9, w * 1.2, w * 0.36); } else { c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h * U * 0.6); c.arc(0, -h * U * 0.6, w / 2, Math.PI, 0); c.lineTo(w / 2, 0); } c.fill(); c.fillStyle = 'rgba(10,2,20,.7)'; c.font = '700 ' + w * 0.3 + 'px Georgia,serif'; c.textAlign = 'center'; if (h > 4.2) c.fillText('R.I.P.', 0, -h * U * 0.55); c.restore(); }
      for (const [u, s] of this.abob) this.abobora(c, u * W, this.solo2(u, W, H) * H + U * 0.8, U * 3 * s);
    },
    solo2: (u, W, H) => 0.965 - 0.045 * alturaMorro(u * W / H, 97),
    abobora(c, x, y, s) { for (const [dx, w, cor] of [[-0.62, 0.52, '#b84a0c'], [0.62, 0.52, '#b84a0c'], [-0.32, 0.6, '#d9600f'], [0.32, 0.6, '#d9600f'], [0, 0.56, '#f07818']]) oval(c, x + dx * s, y - s * 0.74, w * s, s * 0.78, 0, cor); c.fillStyle = '#4d6b26'; c.beginPath(); c.moveTo(x - s * 0.12, y - s * 1.42); c.quadraticCurveTo(x, y - s * 1.8, x + s * 0.3, y - s * 1.86); c.lineTo(x + s * 0.34, y - s * 1.72); c.quadraticCurveTo(x + s * 0.14, y - s * 1.7, x + s * 0.14, y - s * 1.42); c.fill(); this.cara(c, x, y, s, '#2a0d02'); },
    cara(c, x, y, s, cor) { poli(c, [[x - s * 0.6, y - s * 0.86], [x - s * 0.2, y - s * 0.86], [x - s * 0.36, y - s * 1.2]], cor); poli(c, [[x + s * 0.6, y - s * 0.86], [x + s * 0.2, y - s * 0.86], [x + s * 0.36, y - s * 1.2]], cor); poli(c, [[x, y - s * 0.84], [x - s * 0.1, y - s * 0.64], [x + s * 0.1, y - s * 0.64]], cor); poli(c, [[x - s * 0.72, y - s * 0.56], [x - s * 0.42, y - s * 0.44], [x - s * 0.3, y - s * 0.54], [x - s * 0.12, y - s * 0.4], [x + s * 0.08, y - s * 0.52], [x + s * 0.28, y - s * 0.4], [x + s * 0.44, y - s * 0.52], [x + s * 0.72, y - s * 0.56], [x + s * 0.42, y - s * 0.18], [x, y - s * 0.1], [x - s * 0.42, y - s * 0.18]], cor); },
    semear(n) {
      const f = n / 87; for (let i = 0; i < Math.round(13 * f); i++) itens.push({ t: 'morc', x: rnd(), y: rnd() * 0.5, f: rnd() * TAU, a: rnd() * TAU, s: 0.5 + rnd() * 0.9, v: 0.7 + rnd() * 0.7 });
      for (let i = 0; i < Math.round(9 * f); i++) itens.push({ t: 'nev', x: rnd() * 1.3 - 0.15, y: 0.8 + rnd() * 0.17, s: 0.7 + rnd() * 0.9, v: (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), f: rnd() * TAU });
      for (let i = 0; i < Math.round(26 * f); i++) itens.push({ t: 'folha', x: rnd(), y: rnd(), f: rnd() * TAU, s: 0.5 + rnd() * 0.6, v: 0.6 + rnd() * 0.8, c: i % 4 });
      extras.jan = this.janelas.map(() => ({ on: rnd() < 0.6 ? 1 : 0, a: 0, prox: rnd() * 5000, vulto: 0 })); extras.olhos = []; extras.bruxa = { on: 0, prox: 7000 }; extras.raio = { v: 0, prox: 16000 };
    },
    quadro(q) {
      const { U } = q, b = op.brilho / 100, lar = corDe(0, '#ffa53c'), k = this.casa(W, H);
      const ra = extras.raio; ra.prox -= q.dt * q.vV;   // o raio: dois clarões e o risco no céu
      if (ra.prox < 0) { ra.prox = 24000 + rnd() * 40000; ra.v = 1; let x = W * (0.1 + rnd() * 0.45), y = 0; ra.p = [[x, y]]; while (y < H * 0.62) { x += (rnd() - 0.5) * U * 9; y += U * (3 + rnd() * 5); ra.p.push([x, y]); } }
      if (ra.v > 0) { ra.v -= q.dt * 0.0026 * q.rap; mudou(3); const a = Math.max(0, ra.v > 0.7 ? 1 : ra.v > 0.6 ? 0.1 : ra.v * 1.3); if (q.solo) { ctx.fillStyle = 'rgba(205,180,255,' + (a * 0.2 * b).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); } ctx.strokeStyle = 'rgba(240,225,255,' + a.toFixed(2) + ')'; ctx.lineWidth = U * 0.3; ctx.lineJoin = 'round'; ctx.beginPath(); ra.p.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke(); }
      if (q.solo) {
        extras.jan.forEach((j, i) => { j.prox -= q.dt * q.vV; if (j.prox < 0) { j.prox = 2500 + rnd() * 9000; if (j.on && rnd() < 0.3) j.vulto = 1; else j.on = j.on ? 0 : 1; } j.a += ((j.on ? 1 : 0) - j.a) * Math.min(1, q.dt * 0.004); if (j.a < 0.02) return; const U = k.u, [x, y, w, h] = this.janelas[i], X = k.x + x * U, Y = k.y + y * U, tr = j.a * (0.8 + 0.2 * Math.sin(q.RV * 8 + i * 3) * Math.sin(q.RV * 3.1 + i)); desenharHalo(X + w * U / 2, Y + h * U / 2, U * 5 * b, lar, tr * 0.5); ctx.globalAlpha = tr; ctx.fillStyle = lar; ctx.beginPath(); ctx.moveTo(X, Y + h * U); ctx.lineTo(X, Y + w * U / 2); ctx.arc(X + w * U / 2, Y + w * U / 2, w * U / 2, Math.PI, 0); ctx.lineTo(X + w * U, Y + h * U); ctx.fill();
          if (j.vulto > 0) { j.vulto -= q.dt * 0.0005 * q.vV; mudou(0.6); const vx = X + (1 - j.vulto) * w * U; ctx.save(); ctx.beginPath(); ctx.rect(X, Y, w * U, h * U); ctx.clip(); bola(ctx, vx, Y + h * U * 0.45, U * 0.5, '#12051f'); ctx.fillRect(vx - U * 0.6, Y + h * U * 0.55, U * 1.2, h * U); ctx.restore(); } ctx.fillStyle = '#0c0316'; ctx.fillRect(X + w * U / 2 - U * 0.1, Y, U * 0.2, h * U); ctx.fillRect(X, Y + h * U * 0.55, w * U, U * 0.2); ctx.globalAlpha = 1; });
        this.abob.forEach(([u, s], i) => { const x = u * W, y = this.solo(u) * H + U * 0.8, tr = 0.7 + 0.2 * Math.sin(q.RV * 9 + i * 2) + 0.1 * Math.sin(q.RV * 21 + i); desenharHalo(x, y - U * 1.8 * s, U * 8 * s * tr, lar, 0.42 * b * tr); ctx.globalAlpha = tr; this.cara(ctx, x, y, U * 3 * s, '#ffd45c'); ctx.globalAlpha = 1; }); mudou(0.5);
        // olhos no escuro: abrem, piscam e somem
        if (extras.olhos.length < 4 && rnd() < q.dt * 0.0004) extras.olhos.push({ x: rnd() * 0.5, y: 0.8 + rnd() * 0.1, v: 0, s: 0.6 + rnd() * 0.7, c: rnd() < 0.5 ? '#ffe15c' : '#ff5a3c' }); extras.olhos = extras.olhos.filter((o) => (o.v += q.dt * 0.00022 * q.vV) < 1);
        for (const o of extras.olhos) { const ab = Math.min(1, Math.sin(o.v * Math.PI) * 4) * (Math.abs(o.v - 0.5) < 0.012 ? 0.05 : 1), x = o.x * W, y = o.y * H; for (const d of [-1, 1]) { desenharHalo(x + d * U * 1.1 * o.s, y, U * 1.6 * o.s, o.c, 0.3 * ab); oval(ctx, x + d * U * 1.1 * o.s, y, U * 0.75 * o.s, U * 0.5 * o.s * ab, d * 0.25, o.c); oval(ctx, x + d * U * 1.1 * o.s, y, U * 0.16 * o.s, U * 0.45 * o.s * ab, 0, '#12051f'); } }
      }
      const morc = (ab) => arte('morc' + ab, 80, 50, (c) => { const y = [4, 20, 38][ab]; c.fillStyle = '#0d0417'; c.beginPath(); c.moveTo(40, 18); c.quadraticCurveTo(28, 14, 2, y); c.quadraticCurveTo(12, y + 3, 15, y + 11); c.quadraticCurveTo(23, y * 0.4 + 17, 28, 30); c.quadraticCurveTo(34, 26, 40, 37); c.quadraticCurveTo(46, 26, 52, 30); c.quadraticCurveTo(57, y * 0.4 + 17, 65, y + 11); c.quadraticCurveTo(68, y + 3, 78, y); c.quadraticCurveTo(52, 14, 40, 18); c.fill(); poli(c, [[35, 18], [35.5, 9], [39, 16], [41, 16], [44.5, 9], [45, 18]]); oval(c, 40, 22, 5.4, 7); bola(c, 37.8, 19, 1.1, '#ff5a3c'); bola(c, 42.2, 19, 1.1, '#ff5a3c'); });
      const nev = arte('nevoa', 256, 128, (c, w, h) => { const r = sorte(3); for (let i = 0; i < 26; i++) { const x = w * (0.2 + r() * 0.6), y = h * (0.35 + r() * 0.3), s = h * (0.18 + r() * 0.17); c.fillStyle = gradR(c, x, y, s, 0, 'rgba(200,170,230,.16)', 1, 'rgba(200,170,230,0)'); c.fillRect(x - s, y - s, s * 2, s * 2); } });
      const br = extras.bruxa; br.prox -= q.dt * q.vV; if (!br.on && br.prox < 0) { br.on = 1; br.d = rnd() < 0.5 ? 1 : -1; br.x = br.d > 0 ? -0.1 : 1.1; br.y = rnd() < 0.65 ? 0.66 + rnd() * 0.12 : 0.1 + rnd() * 0.2; }
      if (br.on) { br.x += br.d * 0.000085 * q.dt * q.rap; mudou(2.5); const x = br.x * W, y = (br.y + 0.025 * Math.sin(br.x * 14)) * H, im = arte('bruxaVoa', 150, 110, (c) => { c.fillStyle = '#0d0417'; c.strokeStyle = '#0d0417'; c.lineCap = 'round'; c.lineWidth = 4; c.beginPath(); c.moveTo(16, 84); c.lineTo(136, 70); c.stroke(); for (let i = 0; i < 9; i++) { c.lineWidth = 2.4; c.beginPath(); c.moveTo(30, 82); c.lineTo(2, 72 + i * 3.4); c.stroke(); } poli(c, [[52, 80], [60, 50], [78, 42], [90, 56], [96, 74]]); c.beginPath(); c.moveTo(62, 48); c.quadraticCurveTo(30, 44, 14, 60); c.quadraticCurveTo(34, 62, 52, 76); c.fill(); c.lineWidth = 6; c.beginPath(); c.moveTo(82, 54); c.lineTo(108, 70); c.stroke(); c.beginPath(); c.moveTo(74, 76); c.lineTo(84, 96); c.lineTo(94, 95); c.stroke(); bola(c, 84, 36, 10); poli(c, [[92, 34], [103, 39], [92, 41]]); poli(c, [[64, 32], [104, 26], [104, 30], [66, 37]]); poli(c, [[72, 31], [80, 4], [66, -2], [94, 27]]); }); const s = U * 0.13 * q.k; carimbar(im, x, y, 0.05 * Math.sin(q.RV * 2), s * br.d, s); soltar(); if (br.x > 1.12 || br.x < -0.12) { br.on = 0; br.prox = 26000 + rnd() * 34000; } }
      for (const i of itens) {
        if (i.t === 'morc') { i.f += q.dt * 0.013 * q.vV * i.v; i.a += Math.sin(q.RV * 0.7 + i.s * 40) * 0.0012 * q.dt; i.x += Math.cos(i.a) * 0.00006 * i.v * q.dt * q.v; i.y += Math.sin(i.a) * 0.00005 * i.v * q.dt * q.v; if (i.x > 1.06) i.x = -0.05; if (i.x < -0.06) i.x = 1.05; if (i.y < 0.03) i.a = Math.abs(i.a % Math.PI) || 0.6; if (i.y > 0.62) i.a = -Math.abs(i.a % Math.PI) || -0.6; const x = i.x * W, y = i.y * H + Math.sin(i.f) * U * 0.5; andou(i, x, y, 0.8); const w = Math.sin(i.f); carimbar(morc(w > 0.35 ? 0 : w < -0.35 ? 2 : 1), x, y, Math.cos(i.a) * 0.2, U * 0.058 * i.s * q.k); }
        else if (i.t === 'nev') { if (!q.solo) continue; i.x += i.v * 0.000008 * q.dt * q.v + q.vento * 0.2 * q.dt; i.f += q.dt * 0.0003 * q.vV; if (i.x > 1.3) i.x = -0.28; if (i.x < -0.3) i.x = 1.28; andou(i, i.x * W, i.y * H); carimbar(nev, i.x * W, i.y * H, 0, U * 0.36 * i.s, U * 0.2 * i.s, (0.5 + 0.5 * Math.sin(i.f)) * 0.3 + 0.16 * forca); }
        else { i.f += q.dt * 0.0016 * q.vV; i.y += 0.00003 * i.v * q.dt * q.v; i.x += (q.vento + Math.sin(i.f) * 0.00002) * q.dt; if (i.y > 1.04) { i.y = -0.04; i.x = rnd(); } if (i.x > 1.03) i.x -= 1.06; if (i.x < -0.03) i.x += 1.06; const im = arte('folhaH' + i.c, 34, 34, (c) => { const cor = [corDe(0, '#ff7a1a'), corDe(1, '#c23b1e'), corDe(2, '#ffb52e'), '#7a3a8c'][i.c]; c.fillStyle = cor; c.beginPath(); c.moveTo(17, 2); for (const [x, y] of [[21, 9], [28, 6], [26, 14], [33, 17], [25, 21], [26, 28], [19, 25], [17, 32], [15, 25], [8, 28], [9, 21], [1, 17], [8, 14], [6, 6], [13, 9]]) c.lineTo(x, y); c.fill(); c.strokeStyle = 'rgba(60,15,10,.6)'; c.beginPath(); c.moveTo(17, 5); c.lineTo(17, 32); c.stroke(); }); const x = (i.x + 0.02 * Math.sin(i.f)) * W, y = i.y * H; andou(i, x, y); carimbar(im, x, y, i.f * 1.4, U * 0.05 * i.s * q.k * Math.max(0.25, Math.abs(Math.cos(i.f * 1.2))), U * 0.05 * i.s * q.k, 0.5 + 0.4 * forca); }
      }
      soltar();
    },
  };

  // 🎄 A VILA DO NATAL: só o cenário (parado); quem se mexe é o efeito escolhido, as luzes da árvore e a fumaça das casas
  CENAS.vila = {
    solo: 0.9,
    arvore: (W, H) => ({ x: W * 0.5, y: H * 0.955, h: H * 0.34 }),
    casas: [[0.045, 0.93, 1.25, '#7a2f2b', 0], [0.15, 0.905, 0.95, '#2f5a4a', 1], [0.235, 0.9, 0.8, '#8a5a2c', 0], [0.335, 0.915, 1, '#3d4f7a', 1], [0.665, 0.915, 1.05, '#7a4a2f', 0], [0.76, 0.9, 0.82, '#5a2f52', 1], [0.93, 0.93, 1.35, '#a3322c', 0]],
    igreja: [0.845, 0.905, 1.1],
    semear() {}, quadro() {},
    ceu(c, W, H) {
      const U = H / 100, r = sorte(2412);
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#050d22', 0.45, '#0d2440', 0.78, '#1e4a5e', 1, '#3a6a72'); c.fillRect(0, 0, W, H);
      // a aurora fraquinha do norte
      for (const [y, a, cor] of [[0.16, 0.2, '70,230,160'], [0.27, 0.13, '90,170,255']]) { c.fillStyle = grad(c, 0, H * (y - 0.12), 0, H * (y + 0.14), 0, 'rgba(' + cor + ',0)', 0.7, 'rgba(' + cor + ',' + a + ')', 1, 'rgba(' + cor + ',0)'); c.beginPath(); c.moveTo(0, H * (y - 0.12)); for (let x = 0; x <= W; x += W / 40) c.lineTo(x, H * (y - 0.12 + 0.035 * Math.sin(x / W * 9 + y * 20))); for (let x = W; x >= 0; x -= W / 40) c.lineTo(x, H * (y + 0.12 + 0.045 * Math.sin(x / W * 7 + y * 31))); c.fill(); }
      for (let i = 0; i < 190; i++) { c.fillStyle = 'rgba(235,245,255,' + (0.15 + r() * 0.65).toFixed(2) + ')'; const s = 0.6 + r() * 1.3; c.fillRect(r() * W, r() * H * 0.62, s, s); }
      // a estrela de Belém
      const ex = W * 0.5, ey = H * 0.29; c.fillStyle = gradR(c, ex, ey, U * 9, 0, 'rgba(255,244,200,.6)', 0.3, 'rgba(255,230,160,.16)', 1, 'rgba(255,230,160,0)'); c.fillRect(ex - U * 9, ey - U * 9, U * 18, U * 18);
      for (const [l, g, a] of [[4.6, 0.34, 0], [2.4, 0.3, Math.PI / 4]]) for (let i = 0; i < 4; i++) { const t = a + i * Math.PI / 2, k = i === 1 && !a ? 1.7 : 1; poli(c, [[ex + Math.cos(t) * U * l * k, ey + Math.sin(t) * U * l * k], [ex + Math.cos(t + Math.PI / 2) * U * g, ey + Math.sin(t + Math.PI / 2) * U * g], [ex - Math.cos(t + Math.PI / 2) * U * g, ey - Math.sin(t + Math.PI / 2) * U * g]], '#fff6d2'); }
      const lx = W * 0.9, ly = H * 0.22, lr = U * 5.4; c.fillStyle = gradR(c, lx, ly, lr * 4, 0, 'rgba(210,230,255,.34)', 1, 'rgba(210,230,255,0)'); c.fillRect(lx - lr * 4, ly - lr * 4, lr * 8, lr * 8); bola(c, lx, ly, lr, '#eef4ff'); for (const [a, b, s] of [[-0.3, -0.2, 0.2], [0.3, 0.25, 0.26], [0.1, -0.5, 0.12]]) bola(c, lx + a * lr, ly + b * lr, s * lr, 'rgba(160,180,215,.35)');
      // montanhas com neve no alto
      const serra = (base, alt, n, seed, pedra, neve) => { const q = sorte(seed), L = W / n; for (let i = -1; i <= n; i++) { const x = (i + 0.5 + (q() - 0.5) * 0.5) * L, h = alt * (0.65 + q() * 0.5), w = L * (0.8 + q() * 0.35), y = base; poli(c, [[x - w, y], [x, y - h], [x + w, y]], pedra); poli(c, [[x - w * 0.36, y - h * 0.64], [x, y - h], [x + w * 0.36, y - h * 0.64], [x + w * 0.19, y - h * 0.7], [x + w * 0.07, y - h * 0.57], [x - w * 0.09, y - h * 0.7], [x - w * 0.2, y - h * 0.58]], neve); } };
      serra(H * 0.84, H * 0.3, 6, 5, '#20415c', '#a9c6dc'); serra(H * 0.86, H * 0.2, 9, 9, '#1a3a50', '#86a9c2');
      morro(c, W, H, H * 0.88, H * 0.1, 31, '#8fb2c6', 0.02);
      // a mata de pinheiros, com neve nos galhos
      const pinho = (x, y, h, cor, neve) => { c.fillStyle = '#2b1d16'; c.fillRect(x - h * 0.03, y - h * 0.1, h * 0.06, h * 0.12); for (let i = 0; i < 4; i++) { const t = y - h * (0.1 + i * 0.2), w = h * (0.3 - i * 0.06), a = h * 0.34; poli(c, [[x - w, t], [x, t - a], [x + w, t]], cor); poli(c, [[x - w * 0.62, t - a * 0.38], [x, t - a], [x + w * 0.62, t - a * 0.38], [x + w * 0.28, t - a * 0.3], [x, t - a * 0.42], [x - w * 0.3, t - a * 0.28]], neve); } }; this.pinho = pinho;
      for (let i = 0; i < 46; i++) { const x = (i + r() * 0.9) / 46 * W; pinho(x, H * (0.885 + r() * 0.02), U * (9 + r() * 9), i % 2 ? '#123c35' : '#0e322f', '#b9d3df'); }
      morro(c, W, H, H * 0.93, H * 0.05, 71, '#c3dae6', 0.02);
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(77), jan = (x, y, w, h) => { c.fillStyle = gradR(c, x + w / 2, y + h / 2, w * 3.2, 0, 'rgba(255,205,110,.42)', 1, 'rgba(255,190,90,0)'); c.fillRect(x - w * 3, y - h * 2.4, w * 7, h * 5.8); c.fillStyle = '#ffd983'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(70,35,15,.85)'; c.fillRect(x + w * 0.46, y, w * 0.08, h); c.fillRect(x, y + h * 0.46, w, h * 0.08); };
      const pisca = (x0, y0, x1, y1, n) => { for (let i = 0; i <= n; i++) { const t = i / n; bola(c, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * U * 0.5, U * 0.24, ['#ff5b4d', '#ffd54f', '#5ad07a', '#5ab0ff'][i % 4]); } };
      const casa = (u, v, s, cor, lado) => { const x = u * W, y = v * H, w = U * 11 * s, h = U * 7 * s, t = U * 6 * s; c.fillStyle = grad(c, x - w / 2, 0, x + w / 2, 0, 0, cor, 1, 'rgba(20,12,20,1)'); c.fillRect(x - w / 2, y - h, w, h); c.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 1; i < 6; i++) c.fillRect(x - w / 2, y - h + h * i / 6, w, U * 0.12);
        const cx = x + (lado ? -1 : 1) * w * 0.27; c.fillStyle = '#5a2c22'; c.fillRect(cx - U * 0.8 * s, y - h - t * 0.95, U * 1.6 * s, t * 0.8); c.fillStyle = '#f4faff'; c.fillRect(cx - U * s, y - h - t * 1.02, U * 2 * s, U * 0.7 * s);
        poli(c, [[x - w * 0.62, y - h + U * 0.4], [x, y - h - t], [x + w * 0.62, y - h + U * 0.4]], '#e9f3fa'); poli(c, [[x - w * 0.5, y - h + U * 0.3], [x, y - h - t * 0.74], [x + w * 0.5, y - h + U * 0.3]], cor); c.fillStyle = '#f4faff'; for (let i = 0; i < 7; i++) { const a = -0.6 + i * 0.2; c.beginPath(); c.ellipse(x + a * w, y - h + U * 0.4, w * 0.11, U * (0.7 + (i % 3) * 0.35) * s, 0, 0, TAU); c.fill(); }
        jan(x - w * 0.36, y - h * 0.66, w * 0.17, h * 0.3); jan(x + w * 0.19, y - h * 0.66, w * 0.17, h * 0.3); jan(x - w * 0.06, y - h - t * 0.42, w * 0.12, t * 0.24);
        c.fillStyle = '#3a1d14'; c.beginPath(); c.moveTo(x - w * 0.09, y); c.lineTo(x - w * 0.09, y - h * 0.4); c.arc(x, y - h * 0.4, w * 0.09, Math.PI, 0); c.lineTo(x + w * 0.09, y); c.fill(); c.strokeStyle = '#2f8a4c'; c.lineWidth = U * 0.45 * s; c.beginPath(); c.arc(x, y - h * 0.38, U * 0.75 * s, 0, TAU); c.stroke(); bola(c, x, y - h * 0.38 + U * 0.75 * s, U * 0.3 * s, '#e53935'); pisca(x - w * 0.58, y - h + U * 1.4, x + w * 0.58, y - h + U * 1.4, 12); };
      { const [u, v, s] = this.igreja, x = u * W, y = v * H, k = U * s; c.fillStyle = '#d7dfe8'; c.fillRect(x - k * 5, y - k * 9, k * 12, k * 9); poli(c, [[x - k * 6, y - k * 8.8], [x + k, y - k * 14], [x + k * 8, y - k * 8.8]], '#f4faff'); c.fillStyle = '#c5cfdb'; c.fillRect(x - k * 8.4, y - k * 17, k * 5, k * 17); poli(c, [[x - k * 9.2, y - k * 16.8], [x - k * 5.9, y - k * 28], [x - k * 2.6, y - k * 16.8]], '#48617a'); poli(c, [[x - k * 7.6, y - k * 22.2], [x - k * 5.9, y - k * 28], [x - k * 4.2, y - k * 22.2], [x - k * 5.9, y - k * 21.4]], '#f4faff'); c.fillStyle = '#ffe29a'; c.fillRect(x - k * 6.05, y - k * 31, k * 0.3, k * 3); c.fillRect(x - k * 6.8, y - k * 30.2, k * 1.8, k * 0.3); jan(x - k * 6.7, y - k * 14.6, k * 1.6, k * 2.6); for (const d of [-2.4, 1, 4.4]) jan(x + d * k, y - k * 6.6, k * 1.3, k * 3); }
      for (const q of this.casas) casa(...q);
      // a oficina do Papai Noel é a casa grande da direita: a placa
      { const x = 0.93 * W, y = 0.93 * H; c.fillStyle = '#5b3520'; c.fillRect(x - U * 4.4, y - U * 7.6, U * 8.8, U * 1.7); c.fillStyle = '#ffe9b0'; letreiro(c, placa('OFICINA'), x, y - U * 6.7, U * 8.2, U * 1.2, 700); }
      morro(c, W, H, H * 0.965, H * 0.045, 53, '#e6f1f8', 0.02);
      // o lago gelado, a cerca, os postes
      c.fillStyle = grad(c, 0, H * 0.95, 0, H, 0, '#a7d3ea', 1, '#6fa9cc'); c.beginPath(); c.ellipse(W * 0.27, H * 0.975, U * 22, U * 1.9, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = U * 0.16; for (let i = 0; i < 6; i++) { const x = W * 0.27 + (r() - 0.5) * U * 30; c.beginPath(); c.arc(x, H * 0.972, U * (1.6 + r() * 2), 0.3, 1.3 + r()); c.stroke(); }
      for (const u of [0.1, 0.4, 0.6, 0.8]) { const x = u * W, y = H * 0.965; c.fillStyle = gradR(c, x, y - U * 9.6, U * 8, 0, 'rgba(255,215,130,.5)', 1, 'rgba(255,215,130,0)'); c.fillRect(x - U * 8, y - U * 17.6, U * 16, U * 16); c.fillStyle = '#141c2a'; c.fillRect(x - U * 0.25, y - U * 8.4, U * 0.5, U * 9); poli(c, [[x - U * 0.9, y - U * 8.4], [x - U * 1.2, y - U * 10.4], [x + U * 1.2, y - U * 10.4], [x + U * 0.9, y - U * 8.4]], '#ffe7a6'); poli(c, [[x - U * 1.5, y - U * 10.3], [x, y - U * 11.9], [x + U * 1.5, y - U * 10.3]], '#f4faff'); c.strokeStyle = '#2f8a4c'; c.lineWidth = U * 0.4; c.beginPath(); c.arc(x, y - U * 6.6, U * 0.9, 0, TAU); c.stroke(); bola(c, x, y - U * 5.7, U * 0.32, '#e53935'); }
      // a árvore da praça
      const a = this.arvore(W, H); c.fillStyle = '#4a2c1a'; c.fillRect(a.x - U * 1.1, a.y - U * 3, U * 2.2, U * 3.6);
      for (let i = 0; i < 6; i++) { const y = a.y - U * 2 - i * a.h * 0.145, w = a.h * (0.34 - i * 0.05), h = a.h * 0.25; c.fillStyle = grad(c, a.x - w, 0, a.x + w, 0, 0, '#1f7a46', 0.5, '#17653a', 1, '#0c4027'); c.beginPath(); c.moveTo(a.x, y - h); c.quadraticCurveTo(a.x + w * 0.35, y - h * 0.35, a.x + w, y); c.quadraticCurveTo(a.x, y + U * 1.5, a.x - w, y); c.quadraticCurveTo(a.x - w * 0.35, y - h * 0.35, a.x, y - h); c.fill(); c.strokeStyle = 'rgba(255,217,110,.8)'; c.lineWidth = U * 0.22; c.beginPath(); c.moveTo(a.x - w * 0.8, y - U * 0.7); c.quadraticCurveTo(a.x, y + U * 0.9, a.x + w * 0.8, y - U * 0.7); c.stroke(); for (let j = 0; j < 5 - Math.floor(i / 2); j++) { const k = (j + 0.5) / (5 - Math.floor(i / 2)) * 2 - 1; bola(c, a.x + k * w * 0.72, y - U * 0.1 - Math.abs(k) * U * 0.6, U * 0.62, ['#e53935', '#ffd54f', '#5ab0ff', '#ec5fa8'][(i + j) % 4]); } }
      const ty = a.y - U * 2 - 5 * a.h * 0.145 - a.h * 0.25; c.fillStyle = gradR(c, a.x, ty, U * 6, 0, 'rgba(255,235,150,.65)', 1, 'rgba(255,235,150,0)'); c.fillRect(a.x - U * 6, ty - U * 6, U * 12, U * 12); poli(c, Array.from({ length: 10 }, (_, i) => { const t = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 0.8 : 1.9; return [a.x + Math.cos(t) * U * q, ty + Math.sin(t) * U * q]; }), '#ffe36b');
      for (const [d, w, h, cor, fita] of [[-6.5, 3.4, 2.8, '#c62828', '#ffe082'], [-3.2, 2.4, 3.6, '#2e7d32', '#fff'], [3, 3, 2.4, '#1565c0', '#ffe082'], [6, 3.6, 3.3, '#8e24aa', '#fff']]) { const x = a.x + d * U, y = a.y + U * 0.7; c.fillStyle = cor; c.fillRect(x - w * U / 2, y - h * U, w * U, h * U); c.fillStyle = fita; c.fillRect(x - U * 0.22, y - h * U, U * 0.44, h * U); c.beginPath(); c.ellipse(x - U * 0.55, y - h * U - U * 0.25, U * 0.6, U * 0.3, 0.4, 0, TAU); c.ellipse(x + U * 0.55, y - h * U - U * 0.25, U * 0.6, U * 0.3, -0.4, 0, TAU); c.fill(); }
      this.pinho(W * 0.005, H * 0.99, U * 30, '#0d3a30', '#d8e8f0'); this.pinho(W * 0.995, H * 0.99, U * 27, '#0d3a30', '#d8e8f0');
      morro(c, W, H, H * 0.988, H * 0.018, 19, '#f7fcff');
    },
    // o que pisca e a fumaça: elementos de verdade (só opacidade e posição: a placa de vídeo faz sozinha)
    luzes(liga, z) {
      let e = document.getElementById('obs-tema-luzes'); if (!liga) { if (e) e.remove(); return; }
      const W = innerWidth, H = innerHeight, ch = W + 'x' + H; if (e) { e.style.zIndex = z; e.style.opacity = String(op.opacidade / 100); if (e._ch === ch) return; } if (!e) { e = document.createElement('div'); e.id = 'obs-tema-luzes'; e.setAttribute('aria-hidden', 'true'); canvas.parentNode.insertBefore(e, canvas); } e._ch = ch; e.style.zIndex = z;
      const U = H / 100, a = this.arvore(W, H), r = sorte(9); let h = '';
      for (let i = 0; i < 18; i++) { const n = r() * 5.2, w = a.h * (0.34 - n * 0.05) * 0.72, x = a.x + (r() * 2 - 1) * w, y = a.y - U * 2.6 - n * a.h * 0.145; h += '<i style="left:' + (x / W * 100).toFixed(2) + '%;top:' + (y / H * 100).toFixed(2) + '%;--c:' + ['#fff3b0', '#ff8a80', '#a5d6ff', '#b9f6ca'][i % 4] + ';animation-delay:-' + (Math.floor(r() * 42) / 15).toFixed(3) + 's"></i>'; }
      for (const [u, v, s, , lado] of this.casas) { const x = u * W + (lado ? -1 : 1) * U * 11 * s * 0.27, y = v * H - U * 13.4 * s; for (let k = 0; k < 2; k++) h += '<b style="left:' + (x / W * 100).toFixed(2) + '%;top:' + (y / H * 100).toFixed(2) + '%;animation-delay:-' + ((k * 60 + Math.floor(r() * 30)) / 15).toFixed(3) + 's"></b>'; }
      e.innerHTML = h;
    },
  };
  // >>> cenas da v0.198
  // 💎 GRUTA DE CRISTAIS (tema Roxo profundo): ametistas gigantes em volta de um lago; as pontas cintilam, a poeira brilha no
  // ar e de vez em quando uma gota cai do teto e abre um anel na água
  CENAS.gruta = {
    cristal(c, x, y, h, w, g, cor) {
      c.save(); c.translate(x, y); c.rotate(g);
      poli(c, [[-w / 2, 0], [-w / 2, -h * 0.74], [-w * 0.1, -h], [-w * 0.04, -h * 0.7], [-w * 0.04, 0]], cor[0]);
      poli(c, [[-w * 0.05, 0], [-w * 0.05, -h * 0.7], [-w * 0.1, -h], [w * 0.24, -h * 0.66], [w * 0.24, 0]], cor[1]);
      poli(c, [[w * 0.23, 0], [w * 0.23, -h * 0.66], [-w * 0.1, -h], [w / 2, -h * 0.7], [w / 2, 0]], cor[2]);
      c.restore();
    },
    // as moitas de cristal (semente fixa: o desenho parado e as faíscas usam a mesma lista)
    pedras(W, H) {
      const U = H / 100, r = sorte(88), l = [];
      for (const [u, v, s, n] of [[0.5, 0.86, 0.42, 7], [0.29, 0.875, 0.62, 7], [0.72, 0.875, 0.68, 7], [0.055, 0.96, 1.5, 9], [0.945, 0.96, 1.65, 9]]) for (let i = 0; i < n; i++) {
        const d = (i - (n - 1) / 2) / ((n - 1) / 2), h = U * s * (30 - Math.abs(d) * 17 + r() * 6);
        l.push({ x: u * W + d * U * s * 11, y: v * H + U * s * 2, h, w: h * (0.2 + r() * 0.07), g: d * 0.6 + (r() - 0.5) * 0.12, k: Math.abs(d) > 0.55 ? 2 : i % 2, o: Math.abs(d) });
      }
      return l;
    },
    ceu(c, W, H) {
      const r = sorte(19);
      c.fillStyle = gradR(c, W * 0.5, H * 0.56, Math.max(W, H) * 0.62, 0, '#8a52d8', 0.24, '#5a2ba3', 0.55, '#2b1157', 1, '#0d0420'); c.fillRect(0, 0, W, H);
      // as paredes, em duas camadas: estalactites em cima, a boca da gruta no meio
      for (const [cor, alt, n, lado] of [['#251048', 0.3, 15, 0.13], ['#150829', 0.2, 11, 0.07]]) {
        c.fillStyle = cor; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, H);
        for (let i = 0; i <= 10; i++) c.lineTo(W * (1 - lado * (0.55 + 0.7 * Math.pow(Math.abs(i / 10 - 0.5) * 2, 2) + r() * 0.22)), H * (1 - i / 10));
        for (let i = 0; i < n; i++) { const x = W * (1 - lado * 0.8 - (1 - lado * 1.6) * (i + 0.5) / n), h = H * alt * (0.3 + r() * 0.7) * (0.55 + 0.9 * Math.abs((i + 0.5) / n - 0.5)), w = W / n * 0.52; c.lineTo(x + w, H * alt * 0.16); c.quadraticCurveTo(x + w * 0.2, h * 0.6, x, h); c.quadraticCurveTo(x - w * 0.2, h * 0.6, x - w, H * alt * 0.16); }
        for (let i = 0; i <= 10; i++) c.lineTo(W * lado * (0.55 + 0.7 * Math.pow(Math.abs(i / 10 - 0.5) * 2, 2) + r() * 0.22), H * i / 10);
        c.lineTo(0, H); c.closePath(); c.fill();
      }
    },
    lago: (W, H) => ({ x: W * 0.5, y: H * 0.915, rx: W * 0.33, ry: H * 0.045 }),
    chao(c, W, H) {
      const U = H / 100, l = this.lago(W, H);
      morro(c, W, H, H * 0.9, H * 0.05, 14, '#2c1254', 0.03);
      c.fillStyle = grad(c, 0, l.y - l.ry, 0, l.y + l.ry, 0, '#b98bf5', 0.4, '#7440c4', 1, '#341469'); c.beginPath(); c.ellipse(l.x, l.y, l.rx, l.ry, 0, 0, TAU); c.fill();
      const TONS = [['#efdcff', '#b57bf5', '#7c3fcf'], ['#d8b4ff', '#9a58e8', '#6630b4'], ['#b98be8', '#7a42c4', '#4a2190']];
      const ped = this.pedras(W, H).sort((a, b) => b.o - a.o);
      for (const p of ped) { c.fillStyle = gradR(c, p.x, p.y - p.h * 0.5, p.h * 0.8, 0, 'rgba(190,130,255,.13)', 1, 'rgba(190,130,255,0)'); c.fillRect(p.x - p.h, p.y - p.h * 1.4, p.h * 2, p.h * 1.8); }
      // o reflexo dos cristais do meio, dentro do lago
      c.save(); c.beginPath(); c.ellipse(l.x, l.y, l.rx, l.ry, 0, 0, TAU); c.clip(); c.globalAlpha = 0.28; for (const p of ped.slice()) if (p.y < H * 0.92) this.cristal(c, p.x, p.y, -p.h * 0.6, p.w, -p.g, TONS[p.k]); c.restore();
      for (const p of ped) this.cristal(c, p.x, p.y, p.h, p.w, p.g, TONS[p.k]);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = U * 0.14; for (const [dx, dy, w] of [[-0.5, 0.1, 0.16], [0.3, -0.35, 0.2], [0.08, 0.45, 0.12]]) { c.beginPath(); c.moveTo(l.x + l.rx * (dx - w), l.y + l.ry * dy); c.lineTo(l.x + l.rx * (dx + w), l.y + l.ry * dy); c.stroke(); }
      morro(c, W, H, H * 1.0, H * 0.055, 61, '#0f0520', 0.05);
    },
    semear(n) {
      for (let i = 0; i < n * 0.45; i++) itens.push({ x: rnd(), y: rnd(), p: rnd(), f: rnd() * TAU, v: 0.5 + rnd() });
      extras.brilhos = Array.from({ length: Math.max(4, Math.round(n * 0.14)) }, () => ({ i: rnd(), f: rnd() * TAU, v: 0.6 + rnd() * 0.7 })); extras.gota = null; extras.prox = 1500; extras.aneis = [];
    },
    quadro(q) {
      const { U } = q, b = op.brilho / 100, luz = corDe(0, '#e2c4ff');
      for (const i of itens) {
        i.f += q.dt * 0.0009 * q.vV * i.v; i.y -= 0.0000075 * (0.4 + i.p) * q.dt * q.v; i.x += (q.vento * 0.5 + 0.000006 * Math.sin(i.f)) * q.dt; if (i.y < -0.03) { i.y = 1.03; i.x = rnd(); } if (i.x > 1.03) i.x = -0.03; if (i.x < -0.03) i.x = 1.03;
        const x = i.x * W, y = i.y * H, a = 0.5 + 0.5 * Math.sin(i.f * 1.7); andou(i, x, y); desenharHalo(x, y, U * (0.5 + i.p * 1.1) * q.k, i.p > 0.6 ? corDe(1, '#ff9cf2') : luz, (0.15 + a * 0.6) * (0.3 + 0.7 * b) * (0.4 + forca * 0.6));
      }
      if (!q.solo) return;
      const ch = W + 'x' + H; if (this._ch !== ch) { this._ch = ch; this._p = this.pedras(W, H).filter((p) => p.k < 2); }
      for (const s of extras.brilhos) {   // a faísca acende na ponta de um cristal, apaga e vai para outro
        s.f += q.dt * 0.0013 * q.vV * s.v; if (s.f > TAU) { s.f -= TAU; s.i = rnd(); }
        const p = this._p[Math.floor(s.i * this._p.length)], a = Math.max(0, Math.sin(s.f)) ** 3; if (!p || a < 0.02) continue;
        const x = p.x + Math.sin(p.g) * p.h * 0.98 - Math.cos(p.g) * p.w * 0.1, y = p.y - Math.cos(p.g) * p.h * 0.98, t = U * (1.4 + p.h / U * 0.07) * (0.5 + a) * q.k; mudou(a * 2);
        desenharHalo(x, y, t * 1.6, luz, a * (0.4 + 0.6 * b)); ctx.globalAlpha = a; ctx.fillStyle = '#fff';
        ctx.beginPath(); for (let k = 0; k < 8; k++) { const g = k * TAU / 8, d = k % 2 ? t * 0.14 : t * (k % 4 ? 0.8 : 1.15); ctx.lineTo(x + Math.sin(g) * d, y - Math.cos(g) * d); } ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      }
      const l = this.lago(W, H); extras.prox -= q.dt * q.vV;
      if (!extras.gota && extras.prox < 0) extras.gota = { x: l.x + (rnd() - 0.5) * l.rx * 1.2, y: H * 0.14, v: 0 };
      const g = extras.gota; if (g) { g.v += 0.0009 * q.dt * q.rap; g.y += g.v * q.dt * U * 0.06 * q.rap; mudou(3); oval(ctx, g.x, g.y, U * 0.17, U * 0.17 + g.v * U * 0.14, 0, '#f0e2ff'); if (g.y > l.y) { extras.aneis.push({ x: g.x, v: 0 }); extras.gota = null; extras.prox = 5000 + rnd() * 9000; } }
      extras.aneis = extras.aneis.filter((o) => (o.v += q.dt * 0.0006 * q.vV) < 1);
      for (const o of extras.aneis) { mudou(1); ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - o.v)).toFixed(3) + ')'; ctx.lineWidth = U * 0.16; for (const k of [1, 0.55]) { ctx.beginPath(); ctx.ellipse(o.x, l.y, U * 9 * o.v * k, U * 1.5 * o.v * k, 0, 0, TAU); ctx.stroke(); } }
    },
  };

  // 🗼 FAROL (tema Oceano): noite de lua no mar aberto; o facho do farol dá a volta, as ondas passam e um veleiro balança
  CENAS.farol = {
    hor: 0.66,
    luz: (W, H) => ({ x: W * 0.865, y: H * 0.352 }),
    ceu(c, W, H) {
      const U = H / 100, r = sorte(301), hy = H * this.hor;
      c.fillStyle = grad(c, 0, 0, 0, hy, 0, '#040d1f', 0.45, '#0a2647', 0.8, '#1a5478', 1, '#4d8fa8'); c.fillRect(0, 0, W, hy + 1);
      for (let i = 0; i < 170; i++) { const y = Math.pow(r(), 1.5) * hy * 0.85; c.fillStyle = 'rgba(225,240,255,' + (0.2 + r() * 0.6).toFixed(2) + ')'; const s = U * (0.1 + r() * 0.16); c.fillRect(r() * W, y, s, s); }
      const lx = W * 0.24, ly = H * 0.23, lr = U * 6.2; c.fillStyle = gradR(c, lx, ly, lr * 6, 0, 'rgba(206,232,255,.42)', 0.35, 'rgba(150,200,240,.14)', 1, 'rgba(150,200,240,0)'); c.fillRect(0, 0, W, hy); bola(c, lx, ly, lr, '#f3f8ff'); for (const [dx, dy, s] of [[-0.35, -0.2, 0.2], [0.25, 0.3, 0.26], [0.32, -0.38, 0.13], [-0.15, 0.45, 0.12]]) bola(c, lx + lr * dx, ly + lr * dy, lr * s, 'rgba(168,190,214,.5)');
      for (let i = 0; i < 9; i++) { const x = r() * W, y = hy * (0.55 + r() * 0.38), w = U * (18 + r() * 34); for (let k = 0; k < 4; k++) oval(c, x + (k - 1.5) * w * 0.34, y + (k % 2) * U * 0.7, w * 0.3, U * (0.7 + r() * 1), 0, 'rgba(18,58,92,.5)'); }
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(44), hy = H * this.hor, lx = W * 0.24;
      c.fillStyle = grad(c, 0, hy, 0, H, 0, '#2f7793', 0.12, '#1a5679', 0.5, '#0c3356', 1, '#041a33'); c.fillRect(0, hy, W, H - hy);
      for (let i = 0; i < 46; i++) { const t = r(), y = hy + t * t * (H - hy) * 0.95, w = U * (1.5 + t * 10) * (0.5 + r()); c.fillStyle = 'rgba(226,243,255,' + (0.5 - t * 0.34).toFixed(2) + ')'; c.fillRect(lx + (r() - 0.5) * U * (6 + t * 16) - w / 2, y, w, U * (0.12 + t * 0.26)); }
      // o rochedo e a casa do faroleiro
      const px = W * 0.865, by = H * 0.665;
      poli(c, [[px - U * 34, H * 0.79], [px - U * 27, H * 0.735], [px - U * 19, H * 0.722], [px - U * 13, by + U * 1.5], [px + U * 9, by], [px + U * 20, H * 0.69], [W + U * 6, H * 0.7], [W + U * 6, H * 0.84], [px - U * 8, H * 0.83]], '#0b2233');
      poli(c, [[px - U * 34, H * 0.79], [px - U * 27, H * 0.735], [px - U * 19, H * 0.722], [px - U * 13, by + U * 1.5], [px + U * 9, by], [px - U * 3, H * 0.72], [px - U * 12, H * 0.76]], '#1b4258');
      c.fillStyle = '#cfdae2'; c.fillRect(px + U * 8, by - U * 5.4, U * 9.4, U * 6.6); poli(c, [[px + U * 7, by - U * 5.2], [px + U * 12.7, by - U * 9.6], [px + U * 18.4, by - U * 5.2]], '#8f3430'); c.fillStyle = '#ffd67a'; c.fillRect(px + U * 10, by - U * 3.6, U * 1.9, U * 1.9); c.fillRect(px + U * 13.6, by - U * 3.6, U * 1.9, U * 1.9);
      // a torre
      const T = by - this.luz(W, H).y * 1 - U * 1.6, ty = by - T;
      const lado = (v) => U * (4.3 - 1.7 * v); for (let i = 0; i < 6; i++) { const a = i / 6, d = (i + 1) / 6; poli(c, [[px - lado(a), by - T * a], [px + lado(a), by - T * a], [px + lado(d), by - T * d], [px - lado(d), by - T * d]], i % 2 ? '#c63a34' : '#eef3f7'); }
      c.fillStyle = grad(c, px - U * 4, 0, px + U * 4.4, 0, 0, 'rgba(10,26,44,0)', 0.45, 'rgba(10,26,44,.08)', 1, 'rgba(6,18,34,.62)'); c.fillRect(px - U * 4.4, ty, U * 8.8, T);
      c.fillStyle = '#182c3f'; c.fillRect(px - U * 3.6, ty - U * 0.9, U * 7.2, U * 1.1); c.fillRect(px - U * 2.1, ty - U * 4.1, U * 4.2, U * 3.3); c.fillStyle = '#ffeebc'; c.fillRect(px - U * 1.6, ty - U * 3.7, U * 3.2, U * 2.7); poli(c, [[px - U * 2.6, ty - U * 4], [px, ty - U * 7], [px + U * 2.6, ty - U * 4]], '#b2302b'); c.fillStyle = '#182c3f'; c.fillRect(px - U * 0.7, by - U * 3, U * 1.4, U * 3);
      for (const v of [0.35, 0.62]) { c.fillStyle = '#ffd67a'; c.fillRect(px - U * 0.45, by - T * v, U * 0.9, U * 1.3); }
    },
    semear() { for (let k = 0; k < 4; k++) for (let i = 0; i < 9 + k * 2; i++) itens.push({ k, u: rnd(), f: rnd() * TAU, y: rnd() }); extras.barco = { x: 0.42, d: 1 }; },
    quadro(q) {
      const { U } = q, hy = H * this.hor, b = op.brilho / 100;
      const crista = arte('cristaFarol' + corDe(1, ''), 90, 14, (c) => { c.strokeStyle = corDe(1, '#cfefff'); c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(4, 10); c.quadraticCurveTo(24, 1, 45, 7); c.quadraticCurveTo(66, 13, 86, 6); c.stroke(); });
      for (const i of itens) {   // as ondas: mais longe, menores e mais lentas
        const p = (i.k + 1) / 4; i.f += q.dt * 0.0011 * q.vV; i.u += (0.0000065 * (0.4 + p) * q.v + q.vento * 0.25 * p) * q.dt; if (i.u > 1.1) i.u = -0.1; if (i.u < -0.1) i.u = 1.1;
        const x = i.u * W, y = hy + (H - hy) * (0.06 + p * 0.8 + (i.y - 0.5) * 0.18) + Math.sin(i.f) * U * 0.4 * p; andou(i, x, y); carimbar(crista, x, y, 0, U * (0.05 + p * 0.1) * q.k, U * (0.05 + p * 0.09) * q.k, (0.14 + 0.3 * p) * (0.55 + 0.45 * Math.sin(i.f * 0.8)) * (0.4 + forca * 0.6));
      }
      const bc = extras.barco; bc.x += bc.d * 0.0000024 * q.v * q.dt; if (bc.x > 0.7) bc.d = -1; if (bc.x < 0.1) bc.d = 1;
      const vela = arte('veleiro' + corDe(2, ''), 120, 130, (c) => { poli(c, [[58, 8], [58, 92], [14, 92]], corDe(2, '#f4f7fb')); poli(c, [[64, 22], [64, 92], [100, 92]], '#c9d8e6'); c.fillStyle = '#3a2a20'; c.fillRect(59, 4, 4, 96); poli(c, [[8, 98], [112, 98], [94, 122], [28, 122]], '#a8362f'); c.fillStyle = '#f4f7fb'; c.fillRect(10, 98, 101, 4); bola(c, 100, 92, 4, '#ffd67a'); });
      const bx = bc.x * W, by = hy + U * 5.6 + Math.sin(q.RV * 0.9) * U * 0.45; andou(bc, bx, by); carimbar(vela, bx, by - U * 3, Math.sin(q.RV * 0.7) * 0.05, bc.d * U * 0.085 * q.k, U * 0.085 * q.k, 1); soltar();
      if (!q.solo) return;
      // o facho: dois cones opostos; de frente para nós, o clarão
      const l = this.luz(W, H), y = l.y - U * 0.4, a = q.RV * 0.55, forte = (0.4 + 0.6 * b) * (0.35 + forca * 0.65), cor = corDe(0, '#fff2b8'); mudou(Math.abs(Math.sin(a)) * 5);
      for (const s of [0, Math.PI]) {
        const cx = Math.cos(a + s), z = Math.sin(a + s), L = W * 1.05 * Math.abs(cx), ab = U * (1.2 + 13 * Math.abs(cx)) * q.k; if (L < U * 3) continue;
        const d = Math.sign(cx), g = ctx.createLinearGradient(l.x, y, l.x + d * L, y); g.addColorStop(0, rgba(cor, 0.62 * forte * (0.7 + 0.3 * z))); g.addColorStop(0.35, rgba(cor, 0.24 * forte * (0.7 + 0.3 * z))); g.addColorStop(1, rgba(cor, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(l.x + d * U * 1.4, y - U * 0.9); ctx.lineTo(l.x + d * L, y - ab); ctx.lineTo(l.x + d * L, y + ab); ctx.lineTo(l.x + d * U * 1.4, y + U * 0.9); ctx.closePath(); ctx.fill();
      }
      const fr = Math.max(0, Math.sin(a), Math.sin(a + Math.PI)) ** 6; desenharHalo(l.x, y, U * (5 + 15 * fr) * q.k, cor, (0.45 + 0.5 * fr) * forte);
    },
  };

  // 🌲 MATA (tema Floresta): troncos em três distâncias, a neblina passando entre eles, vaga-lumes e folhas caindo
  CENAS.mata = {
    ceu(c, W, H) {
      const U = H / 100, r = sorte(77);
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#0f3a30', 0.4, '#2b7a5b', 0.7, '#7db98a', 1, '#2d6b4c'); c.fillRect(0, 0, W, H);
      c.fillStyle = gradR(c, W * 0.56, H * 0.34, H * 0.62, 0, 'rgba(236,255,204,.62)', 0.4, 'rgba(190,235,170,.24)', 1, 'rgba(160,220,160,0)'); c.fillRect(0, 0, W, H);
      const tronco = (x, w, cor, base) => { c.fillStyle = cor; c.beginPath(); c.moveTo(x - w * 0.9, base); c.quadraticCurveTo(x - w * 0.45, base - H * 0.1, x - w * 0.42, base - H * 0.4); c.lineTo(x - w * 0.34, -5); c.lineTo(x + w * 0.34, -5); c.lineTo(x + w * 0.42, base - H * 0.4); c.quadraticCurveTo(x + w * 0.45, base - H * 0.1, x + w * 0.95, base); c.fill(); };
      const galho = (x, y, L, w, d, cor) => { c.strokeStyle = cor; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + d * L * 0.5, y - L * 0.1, x + d * L, y - L * 0.5); c.stroke(); c.lineWidth = w * 0.55; c.beginPath(); c.moveTo(x + d * L * 0.5, y - L * 0.17); c.quadraticCurveTo(x + d * L * 0.7, y - L * 0.1, x + d * L * 0.95, y - L * 0.08); c.stroke(); };
      const copa = (n, alto, cor, s) => { for (let i = 0; i < n; i++) bola(c, r() * W, alto * (r() * 0.9), U * (5 + r() * 8) * s, cor); };
      for (let i = 0; i < 26; i++) tronco((i + r()) / 26 * W, U * (1 + r() * 1.1), '#4c9a77', H * 0.86);
      copa(60, H * 0.12, '#2f7d5c', 1); morro(c, W, H, H * 0.87, H * 0.05, 4, '#3f8a66', 0.03);
      // os raios de luz entre as copas
      for (let i = 0; i < 6; i++) { const x = W * (0.3 + i * 0.1 + r() * 0.05), w = U * (3 + r() * 6); c.fillStyle = grad(c, 0, 0, 0, H * 0.85, 0, 'rgba(244,255,214,.34)', 1, 'rgba(244,255,214,0)'); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w * 2.4 - U * 22, H * 0.86); c.lineTo(x - U * 24, H * 0.86); c.fill(); }
      for (let i = 0; i < 13; i++) { const x = (i + 0.15 + r() * 0.7) / 13 * W, w = U * (2.4 + r() * 1.8); tronco(x, w, '#1f5d46', H * 0.91); if (r() > 0.3) galho(x, H * (0.24 + r() * 0.24), U * (8 + r() * 8), w * 0.24, r() < 0.5 ? -1 : 1, '#1f5d46'); }
      copa(52, H * 0.13, '#17503c', 1.15); morro(c, W, H, H * 0.93, H * 0.055, 21, '#1a5640', 0.04);
    },
    cogu: [[0.105, 0.955, 1], [0.135, 0.965, 0.6], [0.655, 0.962, 0.8], [0.9, 0.95, 1.1], [0.873, 0.962, 0.65]],
    chao(c, W, H) {
      const U = H / 100, r = sorte(6), escuro = '#0b2b20';
      const tr = (x, w, sup) => { c.fillStyle = grad(c, x - w, 0, x + w, 0, 0, '#071c15', 0.35, '#123d2d', 1, '#061811'); c.beginPath(); c.moveTo(x - w * 1.5, H); c.quadraticCurveTo(x - w * 0.62, H * 0.86, x - w * 0.55, H * 0.5); c.lineTo(x - w * 0.5, sup); c.lineTo(x + w * 0.5, sup); c.lineTo(x + w * 0.55, H * 0.5); c.quadraticCurveTo(x + w * 0.62, H * 0.86, x + w * 1.6, H); c.fill(); };
      tr(W * 0.03, U * 8, -5); tr(W * 0.235, U * 5, -5); tr(W * 0.785, U * 5.6, -5); tr(W * 0.985, U * 9, -5);
      for (let i = 0; i < 80; i++) { const u = r(); bola(c, u * W, H * (r() * 0.1) * (0.5 + Math.abs(u - 0.5) * 1.6), U * (4 + r() * 7), i % 3 ? escuro : '#0f3a2a'); }
      morro(c, W, H, H * 0.985, H * 0.05, 90, escuro, 0.05);
      // samambaias
      for (let i = 0; i < 34; i++) { const x = r() * W, y = H * (0.955 + r() * 0.04), h = U * (5 + r() * 8); c.strokeStyle = ['#1c6a49', '#15553b', '#2a8259'][i % 3]; c.lineWidth = U * 0.3; c.lineCap = 'round'; for (let k = 0; k < 5; k++) { const d = (k - 2) * 0.42; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.sin(d) * h * 0.5, y - h * 0.9, x + Math.sin(d) * h * 1.15, y - h * (0.95 - Math.abs(d) * 0.55)); c.stroke(); } }
      for (const [u, v, s] of this.cogu) { const x = u * W, y = v * H, k = U * 2.6 * s; c.fillStyle = gradR(c, x, y - k * 1.4, k * 5, 0, 'rgba(120,255,214,.42)', 1, 'rgba(120,255,214,0)'); c.fillRect(x - k * 5, y - k * 6.4, k * 10, k * 10); c.fillStyle = '#dff8ec'; c.beginPath(); c.moveTo(x - k * 0.3, y); c.quadraticCurveTo(x - k * 0.16, y - k, x - k * 0.22, y - k * 1.5); c.lineTo(x + k * 0.22, y - k * 1.5); c.quadraticCurveTo(x + k * 0.2, y - k, x + k * 0.34, y); c.fill(); c.fillStyle = grad(c, 0, y - k * 2.7, 0, y - k * 1.3, 0, '#b8fff0', 1, '#3fc4a6'); c.beginPath(); c.ellipse(x, y - k * 1.4, k * 1.25, k * 1.25, 0, Math.PI, 0); c.closePath(); c.fill(); for (const [dx, dy, t] of [[-0.55, -1.75, 0.16], [0.1, -2.2, 0.2], [0.6, -1.8, 0.14]]) bola(c, x + k * dx, y + k * dy, k * t, '#f4fffb'); }
    },
    semear(n) {
      for (let i = 0; i < 6; i++) itens.push({ t: 'nevoa', x: rnd() * 1.4 - 0.2, y: 0.62 + i * 0.055, s: 0.8 + rnd() * 0.8, v: (0.4 + rnd() * 0.5) * (i % 2 ? -1 : 1), a: 0.4 + rnd() * 0.4 });
      for (let i = 0; i < n * 0.4; i++) itens.push({ t: 'lume', x: rnd(), y: 0.3 + rnd() * 0.66, f: rnd() * TAU, g: rnd() * TAU, v: 0.5 + rnd(), p: rnd() });
      for (let i = 0; i < Math.max(3, n * 0.1); i++) itens.push({ t: 'folha', x: rnd(), y: rnd(), f: rnd() * TAU, v: 0.6 + rnd() * 0.7, c: i % 3 });
    },
    quadro(q) {
      const { U } = q, b = op.brilho / 100;
      const nev = arte('nevoaMata', 260, 70, (c, w, h) => { c.scale(1, h / w); c.fillStyle = gradR(c, w / 2, w / 2, w / 2, 0, 'rgba(224,250,232,.55)', 0.5, 'rgba(214,244,224,.24)', 1, 'rgba(214,244,224,0)'); c.fillRect(0, 0, w, w); });
      const folhas = ['#c9a63c', '#d98236', '#8fb84a'].map((cor, i) => arte('folhaMata' + corDe(i, cor), 26, 14, (c) => { c.fillStyle = corDe(i, cor); c.beginPath(); c.moveTo(1, 7); c.quadraticCurveTo(12, -3, 25, 7); c.quadraticCurveTo(12, 17, 1, 7); c.fill(); c.strokeStyle = 'rgba(60,40,10,.5)'; c.beginPath(); c.moveTo(1, 7); c.lineTo(22, 7); c.stroke(); }));
      for (const i of itens) {
        if (i.t === 'nevoa') { i.x += (0.0000042 * i.v * q.v + q.vento * 0.3) * q.dt; if (i.x > 1.35) i.x = -0.35; if (i.x < -0.35) i.x = 1.35; andou(i, i.x * W, i.y * H); carimbar(nev, i.x * W, i.y * H, 0, U * 0.34 * i.s, U * 0.24 * i.s, i.a * (0.35 + forca * 0.6)); soltar(); continue; }
        if (i.t === 'folha') { i.f += q.dt * 0.0012 * q.vV * i.v; i.y += 0.000022 * i.v * q.v * q.dt; i.x += (0.00003 * Math.sin(i.f) * q.v + q.vento * 0.6) * q.dt; if (i.y > 1.04) { i.y = -0.04; i.x = rnd(); } if (i.x > 1.05) i.x = -0.05; if (i.x < -0.05) i.x = 1.05; const x = i.x * W, y = i.y * H; andou(i, x, y); carimbar(folhas[i.c], x, y, Math.sin(i.f) * 1.1, U * 0.085 * q.k, U * 0.085 * q.k * (0.35 + 0.65 * Math.abs(Math.cos(i.f * 0.8))), 0.9); soltar(); continue; }
        i.f += q.dt * 0.0007 * q.vV * i.v; i.g += q.dt * 0.0016 * q.vV * i.v; i.x += Math.sin(i.f * 1.3) * 0.000018 * q.v * q.dt; i.y += Math.cos(i.f) * 0.000014 * q.v * q.dt; if (i.y < 0.2) i.y = 0.2; if (i.y > 0.99) i.y = 0.99; if (i.x > 1.02) i.x = -0.02; if (i.x < -0.02) i.x = 1.02;
        const x = i.x * W, y = i.y * H, a = Math.max(0, Math.sin(i.g)) ** 1.6; andou(i, x, y, Math.abs(a - (i._l || 0)) * 3); i._l = a; if (a > 0.02) { desenharHalo(x, y, U * (1.4 + i.p * 1.5) * q.k, corDe(0, '#e6ff66'), a * (0.45 + 0.5 * b)); bola(ctx, x, y, U * 0.22 * q.k, 'rgba(252,255,214,' + a.toFixed(2) + ')'); }
      }
    },
  };

  // 🔥 BRASAS (tema Brasa): um leito de carvão aceso que respira, labaredas baixas e fagulhas subindo em espiral
  CENAS.brasas = {
    naFrente: true, // o carvão fica na frente das labaredas, que nascem de trás dele
    mini(c, W, H) { const U = H / 100, r = sorte(6); for (const [n, alt, larg, cs] of [[13, 34, 9, ['#ff5a1f', '#ff8a2a']], [11, 21, 6, ['#ffb03a', '#ffe08a']]]) for (let i = 0; i < n; i++) { const x = (i + 0.2 + r() * 0.6) / n * W, a = U * alt * (0.55 + r() * 0.6), l = U * larg, y = H * 0.93; c.fillStyle = grad(c, 0, y - a, 0, y, 0, cs[0], 1, cs[1]); c.beginPath(); c.moveTo(x - l, y); c.quadraticCurveTo(x - l * 0.9, y - a * 0.45, x + (r() - 0.5) * l, y - a); c.quadraticCurveTo(x + l * 1.1, y - a * 0.4, x + l, y); c.closePath(); c.fill(); } },
    carvoes(W, H) { const U = H / 100, r = sorte(12), l = []; for (let f = 0; f < 4; f++) for (let i = -1; i < 17 - f * 2; i++) { const n = 16 - f * 2, s = U * (5 + f * 1.7) * (0.85 + r() * 0.4), x = (i + 0.5 + (r() - 0.5) * 0.5) / n * W, y = H * (0.82 + f * 0.055) + r() * U * 2, m = 6 + Math.floor(r() * 3), p = []; for (let k = 0; k < m; k++) { const a = k / m * TAU + r() * 0.35, d = s * (0.78 + r() * 0.34); p.push([x + Math.cos(a) * d * 1.18, y + Math.sin(a) * d * 0.82]); } l.push({ x, y, s, p, f, q: r() }); } return l; },
    ceu(c, W, H) {
      const U = H / 100, r = sorte(3);
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#0d0504', 0.45, '#210b06', 0.74, '#5a1c0a', 0.86, '#c2460f', 1, '#ff8a2b'); c.fillRect(0, 0, W, H);
      c.fillStyle = gradR(c, W * 0.5, H * 0.95, Math.max(W * 0.55, H * 0.6), 0, 'rgba(255,150,60,.55)', 0.5, 'rgba(220,70,20,.24)', 1, 'rgba(120,30,10,0)'); c.fillRect(0, 0, W, H);
      // as pedras da lareira, quase no escuro
      for (let f = 0; f < 9; f++) for (let i = -1; i < 12; i++) { const w = W / 11, h = H * 0.085, x = i * w + (f % 2) * w / 2, y = f * h, t = 10 + r() * 14 + f * 2.6; c.fillStyle = 'rgba(' + Math.round(t * 2.3) + ',' + Math.round(t) + ',' + Math.round(t * 0.7) + ',.55)'; c.beginPath(); cantos(c, x + U * 0.4, y + U * 0.4, w - U * 0.8, h - U * 0.8, U * 1.2); c.fill(); }
    },
    chao(c, W, H) {
      const U = H / 100;
      for (const o of this.carvoes(W, H)) {
        c.fillStyle = grad(c, o.x, o.y - o.s, o.x, o.y + o.s, 0, ['#3a2620', '#33201b', '#2b1a16', '#241512'][o.f], 0.55, '#190d0a', 1, o.q > 0.45 ? '#d2470f' : '#5e1c0a'); c.beginPath(); o.p.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill();
        c.strokeStyle = o.q > 0.45 ? 'rgba(255,146,58,.85)' : 'rgba(255,96,32,.45)'; c.lineWidth = U * 0.34; c.lineJoin = 'round'; c.stroke();
        c.strokeStyle = 'rgba(255,190,110,.6)'; c.lineWidth = U * 0.2; c.beginPath(); c.moveTo(o.x - o.s * 0.5, o.y + o.s * 0.1); c.lineTo(o.x - o.s * 0.1, o.y + o.s * (0.35 - o.q * 0.5)); c.lineTo(o.x + o.s * 0.35, o.y + o.s * 0.2); if (o.q > 0.3) c.stroke();
        c.strokeStyle = 'rgba(210,190,180,.16)'; c.lineWidth = U * 0.5; c.beginPath(); c.moveTo(o.p[0][0], o.y - o.s * 0.5); c.lineTo(o.x, o.y - o.s * 0.66); c.stroke();
      }
    },
    semear(n) {
      for (let i = 0; i < n * 0.75; i++) itens.push({ x: rnd(), v: rnd(), f: rnd() * TAU, r: rnd(), s: 0.6 + rnd() * 0.8, c: i % 3 });
      extras.linguas = Array.from({ length: 26 }, (_, i) => ({ u: (i + 0.1 + rnd() * 0.8) / 26, f: rnd() * TAU, s: 0.85 + rnd() * 1.05, w: 0.8 + rnd() * 0.5 })); extras.calor = Array.from({ length: 12 }, (_, i) => ({ u: (i + rnd()) / 12, y: rnd(), f: rnd() * TAU, v: 0.5 + rnd() * 0.6 }));
    },
    quadro(q) {
      const { U } = q, b = op.brilho / 100, CORES = [corDe(0, '#ffd27a'), corDe(1, '#ff9a3c'), corDe(2, '#ff5f2a')], forte = 0.4 + forca * 0.6;
      ctx.globalCompositeOperation = claro ? 'source-over' : 'lighter';
      for (const o of extras.calor) { o.f += q.dt * 0.0011 * q.vV * o.v; const a = 0.5 + 0.5 * Math.sin(o.f); mudou(Math.abs(a - (o._a || 0)) * BRILHO_PX); o._a = a; desenharHalo(o.u * W, H * (0.86 + o.y * 0.12), U * (13 + o.v * 9), CORES[2], (0.1 + a * 0.34) * b * forte); }
      const ling = arte('lingua' + CORES.join(''), 60, 110, (c, w, h) => { for (const [cor, e, a] of [[CORES[2], 1, 0.85], [CORES[1], 0.7, 0.95], [CORES[0], 0.42, 1]]) { c.globalAlpha = a; c.fillStyle = cor; c.beginPath(); c.moveTo(w / 2 - w * 0.42 * e, h); c.bezierCurveTo(w / 2 - w * 0.6 * e, h - h * 0.4 * e, w / 2 + w * 0.08 * e, h - h * 0.5 * e, w / 2 - w * 0.04 * e, h - h * 0.98 * e); c.bezierCurveTo(w / 2 + w * 0.42 * e, h - h * 0.6 * e, w / 2 + w * 0.56 * e, h - h * 0.34 * e, w / 2 + w * 0.42 * e, h); c.closePath(); c.fill(); } });
      if (q.solo) for (const o of extras.linguas) { o.f += q.dt * 0.0052 * q.vV * o.w; const alt = (0.72 + 0.28 * Math.sin(o.f) + 0.14 * Math.sin(o.f * 2.3)) * o.s; mudou(1.4); carimbar(ling, o.u * W + Math.sin(o.f * 0.7) * U * 0.5, H * 0.865 - U * 8.4 * alt * q.k, 0.09 * Math.sin(o.f * 0.9), U * 0.15 * o.s * q.k, U * 0.165 * alt * q.k, 0.5 * forte + 0.3); }
      soltar(); ctx.globalCompositeOperation = claro ? 'source-over' : 'lighter';
      for (const i of itens) {   // as fagulhas nascem no carvão, sobem girando e apagam
        i.v += 0.00011 * i.s * q.v * q.dt; i.f += q.dt * 0.002 * q.vV * i.s; if (i.v > 1) { i.v = 0; i.x = rnd(); i.r = rnd(); }
        const y = H * (0.9 - i.v * (0.45 + i.r * 0.5)), x = i.x * W + Math.sin(i.f) * U * (1.2 + i.v * 5) + q.vento / 0.00012 * i.v * U * 26, a = (1 - i.v) * Math.min(1, i.v * 9); andou(i, x, y); desenharHalo(x, y, U * (0.55 + i.r * 0.75) * (1 - i.v * 0.55) * q.k, CORES[i.c], a * (0.55 + 0.45 * b)); bola(ctx, x, y, U * 0.16 * (1 - i.v * 0.5) * q.k, 'rgba(255,240,205,' + (a * 0.95).toFixed(2) + ')');
      }
    },
  };

  // 🌸 RUA DE NEON (tema Rosa neon): letreiros acesos numa rua molhada; uns falham de vez em quando, a garoa cai e o chão reflete
  CENAS.letreiros = {
    chaoY: 0.8,
    mini(c, W, H) { const U = H / 100; for (const [u, v, s, fig, cor, cor2] of this.placas) { const k = U * 0.3 * s; c.fillStyle = gradR(c, u * W, v * H, U * 24 * s, 0, rgba(cor, 0.4), 1, rgba(cor, 0)); c.fillRect(u * W - U * 24 * s, v * H - U * 24 * s, U * 48 * s, U * 48 * s); c.save(); c.translate(u * W - 50 * k, v * H - 50 * k); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; this.tubo(c, k, cor, () => this.traco(c, fig), true); this.tubo(c, k, cor2, () => this.dentro(c, fig), true); c.restore(); } },
    // [x, y, tamanho, figura, cor de fora, cor de dentro]
    placas: [[0.12, 0.33, 1.25, 'coracao', '#ff2d95', '#35e6ff'], [0.3, 0.5, 0.8, 'raio', '#ffd23f', '#ff8a3c'], [0.43, 0.25, 0.85, 'estrela', '#35e6ff', '#ff2d95'], [0.6, 0.44, 0.95, 'nota', '#b56bff', '#ff7cc0'], [0.735, 0.24, 0.9, 'lua', '#ffd23f', '#35e6ff'], [0.885, 0.42, 1.15, 'flamingo', '#ff2d95', '#ffd23f']],
    // as figuras são só traço, numa caixa de 100 x 100
    traco(c, fig) {
      const L = (...p) => { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); };
      c.beginPath();
      if (fig === 'coracao') { c.moveTo(50, 84); c.bezierCurveTo(8, 56, 12, 20, 34, 20); c.bezierCurveTo(44, 20, 50, 30, 50, 34); c.bezierCurveTo(50, 30, 56, 20, 66, 20); c.bezierCurveTo(88, 20, 92, 56, 50, 84); }
      else if (fig === 'raio') { L(58, 10, 28, 54, 48, 54, 40, 90, 74, 42, 53, 42, 58, 10); }
      else if (fig === 'estrela') { for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 17 : 39; c.lineTo(50 + Math.cos(a) * r, 52 + Math.sin(a) * r); } c.closePath(); }
      else if (fig === 'nota') { L(38, 74, 38, 22, 76, 14, 76, 66); c.moveTo(38, 74); c.ellipse(28, 76, 10, 8, -0.3, 0, TAU); c.moveTo(76, 66); c.ellipse(66, 68, 10, 8, -0.3, 0, TAU); L(38, 36, 76, 28); }
      else if (fig === 'lua') { c.arc(46, 50, 34, -0.9, 0.9, true); c.quadraticCurveTo(50, 50, 46 + 34 * Math.cos(0.9), 50 - 34 * Math.sin(0.9)); }
      else { c.moveTo(56, 92); c.lineTo(52, 60); c.moveTo(70, 66); c.bezierCurveTo(40, 78, 26, 56, 44, 48); c.bezierCurveTo(62, 40, 74, 50, 86, 44); c.bezierCurveTo(86, 58, 80, 64, 70, 66); c.moveTo(42, 49); c.bezierCurveTo(18, 40, 40, 30, 36, 18); c.bezierCurveTo(33, 8, 18, 10, 18, 20); c.lineTo(24, 27); }
      c.stroke();
    },
    dentro(c, fig) {
      c.beginPath();
      if (fig === 'coracao') { c.moveTo(28, 44); c.quadraticCurveTo(26, 32, 36, 30); c.moveTo(60, 62); c.quadraticCurveTo(72, 52, 73, 42); }
      else if (fig === 'raio') { c.moveTo(84, 26); c.lineTo(92, 20); c.moveTo(86, 42); c.lineTo(96, 42); c.moveTo(18, 62); c.lineTo(8, 66); }
      else if (fig === 'estrela') { c.arc(50, 52, 10, 0, TAU); }
      else if (fig === 'nota') { c.moveTo(12, 40); c.quadraticCurveTo(18, 34, 24, 40); c.moveTo(88, 40); c.quadraticCurveTo(92, 34, 97, 40); }
      else if (fig === 'lua') { for (const [x, y, r] of [[76, 34, 9], [86, 62, 6]]) { c.moveTo(x, y - r); c.lineTo(x, y + r); c.moveTo(x - r, y); c.lineTo(x + r, y); } }
      else { c.moveTo(20, 94); c.lineTo(84, 94); c.moveTo(56, 58); c.quadraticCurveTo(68, 60, 76, 52); }
      c.stroke();
    },
    tubo(c, k, cor, fn, acesa) { for (const [w, cc, a] of acesa ? [[11, cor, 0.16], [7, cor, 0.38], [3.2, cor, 1], [1.5, '#fff', 0.9]] : [[3.2, '#5a4358', 0.9]]) { c.strokeStyle = cc; c.globalAlpha = a; c.lineWidth = w; fn(); } c.globalAlpha = 1; },
    ceu(c, W, H) {
      const U = H / 100, r = sorte(909), cy = H * this.chaoY;
      c.fillStyle = grad(c, 0, 0, 0, cy, 0, '#0d0418', 0.5, '#2a0b3a', 0.82, '#5c1a58', 1, '#a3336f'); c.fillRect(0, 0, W, cy + 1);
      // dois planos de prédios, com janelas
      for (const [cor, n, a0, a1, jan] of [['#2b0f3c', 15, 0.24, 0.5, 0.5], ['#170822', 9, 0.36, 0.72, 0.75]]) for (let i = 0; i < n; i++) {
        const w = W / n * 1.08, x = i * W / n, h = H * (a0 + r() * (a1 - a0)), y = cy - h; c.fillStyle = cor; c.fillRect(x, y, w, h); if (r() > 0.5) c.fillRect(x + w * 0.3, y - U * 3, U * 0.5, U * 3); if (r() > 0.6) c.fillRect(x + w * 0.55, y - U * 1.8, w * 0.2, U * 1.8);
        for (let jy = y + U * 2.2; jy < cy - U * 5; jy += U * 3.4) for (let jx = x + U * 1.6; jx < x + w - U * 2.4; jx += U * 2.9) if (r() < 0.24) { c.fillStyle = r() < 0.5 ? 'rgba(255,196,120,' + (jan * (0.35 + r() * 0.5)).toFixed(2) + ')' : 'rgba(130,220,255,' + (jan * (0.2 + r() * 0.45)).toFixed(2) + ')'; c.fillRect(jx, jy, U * 1.2, U * 1.6); }
      }
    },
    chao(c, W, H) {
      const U = H / 100, cy = H * this.chaoY, r = sorte(31);
      c.fillStyle = grad(c, 0, cy, 0, H, 0, '#2c1038', 0.25, '#1a0a26', 1, '#0a0412'); c.fillRect(0, cy, W, H - cy); c.fillStyle = 'rgba(255,170,220,.32)'; c.fillRect(0, cy, W, U * 0.22);
      for (const [u, v, s, fig, cor, cor2] of this.placas) {
        const x = u * W, y = v * H, k = U * 0.24 * s;
        // o poste e o tubo apagado; o reflexo comprido no chão molhado
        c.fillStyle = '#0f0618'; c.fillRect(x - U * 0.35, y + 46 * k, U * 0.7, cy - y - 46 * k); c.fillRect(x - U * 1.6, cy - U * 0.5, U * 3.2, U * 0.7);
        c.save(); c.translate(x - 50 * k, y - 50 * k); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; this.tubo(c, k, cor, () => this.traco(c, fig), false); this.tubo(c, k, cor2, () => this.dentro(c, fig), false); c.restore();
        for (let i = 0; i < 26; i++) { const t = r(), yy = cy + U * 0.6 + t * (H - cy), w = U * (3 + r() * 10) * s; c.fillStyle = rgba(r() < 0.72 ? cor : cor2, 0.3 * (1 - t) + 0.05); c.fillRect(x - w / 2 + (r() - 0.5) * U * 5, yy, w, U * (0.14 + r() * 0.3)); }
      }
      for (let i = 0; i < 7; i++) oval(c, r() * W, cy + (0.25 + r() * 0.65) * (H - cy), U * (7 + r() * 12), U * (0.7 + r() * 0.9), 0, 'rgba(150,120,200,.10)');
    },
    semear(n) {
      for (let i = 0; i < n * 1.1; i++) itens.push({ x: rnd(), y: rnd(), v: 0.8 + rnd() * 0.6, p: rnd() });
      extras.luz = this.placas.map(() => ({ a: 1, prox: 3000 + rnd() * 16000, falha: 0 })); extras.aneis = [];
    },
    quadro(q) {
      const { U } = q, b = op.brilho / 100, cy = H * this.chaoY, forte = (0.45 + 0.55 * b) * (0.5 + forca * 0.5);
      if (q.solo) this.placas.forEach(([u, v, s, fig, cor, cor2], n) => {
        const o = extras.luz[n], c1 = corDe(n, cor), c2 = corDe(n + 1, cor2); o.prox -= q.dt * q.vV; if (o.prox < 0 && !o.falha) o.falha = 900 + rnd() * 700;
        if (o.falha > 0) { o.falha -= q.dt; if (o.falha <= 0) { o.falha = 0; o.prox = 9000 + rnd() * 22000; } }
        const a = o.falha ? (Math.floor(o.falha / 90) % 3 ? 1 : 0.12) : 0.93 + 0.07 * Math.sin(q.RV * 3 + n); if (Math.abs(a - o.a) > 0.05) mudou(4); o.a = a;
        const img = arte('placaNeon' + n + c1 + c2, 260, 260, (c) => { c.scale(2.6, 2.6); c.lineJoin = c.lineCap = 'round'; this.tubo(c, 1, c1, () => this.traco(c, fig), true); this.tubo(c, 1, c2, () => this.dentro(c, fig), true); }), x = u * W, y = v * H, e = U * 0.24 * s / 2.6 * q.k;
        desenharHalo(x, y, U * 21 * s * q.k, c1, 0.34 * a * forte); carimbar(img, x, y, 0, e, e, a);
        carimbar(img, x, cy + (cy - y) * 0.16 + U * 9 * s, 0, e * 0.9, -e * 0.62, a * 0.17); soltar(); desenharHalo(x, cy + U * 5, U * 15 * s, c1, 0.2 * a * forte);
      });
      ctx.strokeStyle = 'rgba(200,220,255,' + (0.1 + forca * 0.24).toFixed(2) + ')'; ctx.lineWidth = Math.max(0.8, U * 0.12); ctx.beginPath(); const cai = q.vento / 0.00012 * U * 3;
      for (const i of itens) { i.y += 0.00072 * i.v * q.rap * q.dt; i.x += q.vento * 2.2 * q.dt; if (i.y > this.chaoY + 0.02 + i.p * 0.18) { if (extras.aneis.length < 26 && rnd() < 0.5) extras.aneis.push({ x: i.x, y: i.y, v: 0 }); i.y = -0.05; i.x = rnd(); } if (i.x > 1.03) i.x = -0.03; if (i.x < -0.03) i.x = 1.03; mudou(5); const x = i.x * W, y = i.y * H; ctx.moveTo(x, y); ctx.lineTo(x - cai * 0.12, y - U * (1.6 + i.p * 1.8)); }
      ctx.stroke(); extras.aneis = extras.aneis.filter((o) => (o.v += q.dt * 0.0022 * q.vV) < 1);
      for (const o of extras.aneis) { ctx.strokeStyle = 'rgba(230,220,255,' + (0.42 * (1 - o.v)).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(o.x * W, o.y * H, U * 1.9 * o.v, U * 0.42 * o.v, 0, 0, TAU); ctx.stroke(); }
    },
  };

  // ☁️ NUVENS DE PAPEL (tema Claro suave): tudo recortado em papel, com a sombra de uma camada na outra; o aviãozinho passa
  CENAS.nuvens = {
    recorte(c, cor, desenho, sombra = 1) { c.save(); c.shadowColor = 'rgba(70,80,150,.26)'; c.shadowBlur = c.canvas.height * 0.014 * sombra; c.shadowOffsetY = c.canvas.height * 0.007 * sombra; c.fillStyle = cor; c.beginPath(); desenho(); c.fill(); c.restore(); },
    fofo(c, x, y, s) { c.moveTo(x - s * 1.5, y); c.arc(x - s * 1.05, y - s * 0.32, s * 0.45, Math.PI * 0.75, Math.PI * 1.55); c.arc(x - s * 0.35, y - s * 0.72, s * 0.62, Math.PI * 1.1, Math.PI * 1.85); c.arc(x + s * 0.5, y - s * 0.55, s * 0.5, Math.PI * 1.25, Math.PI * 1.95); c.arc(x + s * 1.08, y - s * 0.26, s * 0.36, Math.PI * 1.35, Math.PI * 0.35); c.closePath(); },
    ceu(c, W, H) {
      const U = H / 100;
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#cfd9ff', 0.45, '#e6e9ff', 0.8, '#fff1ea', 1, '#ffe6dc'); c.fillRect(0, 0, W, H);
      const x = W * 0.8, y = H * 0.25; for (const [r, cor] of [[19, '#fff4dc'], [14.5, '#ffe9b8'], [10, '#ffd98a'], [6, '#ffc861']]) this.recorte(c, cor, () => c.arc(x, y, U * r, 0, TAU), 1.3);
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(17);
      const serra = (cor, base, alt, sem) => this.recorte(c, cor, () => { const q = sorte(sem), a = q() * 9, b = q() * 9; c.moveTo(-9, H + 30); for (let i = 0; i <= 120; i++) { const u = i / 120 * W / H; c.lineTo(i / 120 * W * 1.02 - W * 0.01, base - alt * (0.5 + 0.34 * Math.sin(u * 2.6 + a) + 0.16 * Math.sin(u * 5.9 + b))); } c.lineTo(W + 9, H + 30); c.closePath(); }, 1.6);
      serra('#c3ccfb', H * 0.86, H * 0.2, 8); serra('#a9dbe6', H * 0.92, H * 0.17, 15); serra('#9fdcc4', H * 0.98, H * 0.14, 27);
      // árvores de papel: triângulos em camadas
      for (let i = 0; i < 15; i++) { const u = (i + r() * 0.8) / 15, x = u * W, q = sorte(27), a = q() * 9, b = q() * 9, t = u * W / H, y = H * 0.98 - H * 0.14 * (0.5 + 0.34 * Math.sin(t * 2.6 + a) + 0.16 * Math.sin(t * 5.9 + b)) + U * 1.2, s = U * (2.4 + r() * 2.6); for (let k = 0; k < 3; k++) this.recorte(c, ['#5fbf9a', '#74cba8', '#8dd8b9'][k], () => { const yy = y - s * k * 0.85; c.moveTo(x - s * (1 - k * 0.22), yy); c.lineTo(x, yy - s * 1.35); c.lineTo(x + s * (1 - k * 0.22), yy); c.closePath(); }, 0.6); }
      serra('#7ecfae', H * 1.03, H * 0.1, 41);
    },
    semear() {
      for (let i = 0; i < 7; i++) itens.push({ x: rnd() * 1.3 - 0.15, y: 0.09 + i * 0.075 + rnd() * 0.05, s: 0.55 + rnd() * 0.8, v: 0.5 + rnd() * 0.7, k: i % 3 }); itens.sort((a, b) => a.s - b.s);
      extras.baloes = [{ x: 0.2, y: 0.36, f: 0, k: 0 }, { x: 0.6, y: 0.52, f: 2, k: 1 }]; extras.aviao = { u: -1, prox: 2500 };
    },
    quadro(q) {
      const { U } = q, nv = ['#ffffff', '#f3f4ff', '#fff6f0'].map((cor, i) => arte('nuvemPapel' + i + cor, 300, 150, (c) => { this.recorte(c, 'rgba(203,212,250,.95)', () => this.fofo(c, 158, 118, 76), 6); this.recorte(c, corDe(i, cor), () => this.fofo(c, 146, 108, 72), 5); }));
      for (const i of itens) { i.x += (0.0000052 * i.v * q.v + q.vento * 0.2) * q.dt; if (i.x > 1.2) i.x = -0.2; if (i.x < -0.2) i.x = 1.2; andou(i, i.x * W, i.y * H); carimbar(nv[i.k], i.x * W, i.y * H, 0, U * 0.105 * i.s * q.k, U * 0.105 * i.s * q.k, 0.55 + forca * 0.45); }
      const CB = [['#ff8fa3', '#ffd166', '#fff'], ['#6c8cff', '#a5e1ff', '#fff']];
      for (const o of extras.baloes) { o.f += q.dt * 0.0005 * q.vV; o.x += (0.0000022 * q.v + q.vento * 0.1) * q.dt; if (o.x > 1.12) o.x = -0.12; if (o.x < -0.12) o.x = 1.12;
        const img = arte('balaoPapel' + o.k, 150, 220, (c) => { const C = CB[o.k]; this.recorte(c, C[0], () => { c.arc(75, 74, 58, Math.PI * 0.86, Math.PI * 0.14); c.quadraticCurveTo(112, 132, 90, 160); c.lineTo(60, 160); c.quadraticCurveTo(38, 132, 75 + 58 * Math.cos(Math.PI * 0.86), 74 + 58 * Math.sin(Math.PI * 0.86)); }, 4); this.recorte(c, C[1], () => { c.ellipse(75, 82, 26, 66, 0, 0, TAU); }, 2); this.recorte(c, C[2], () => { c.ellipse(75, 84, 8, 66, 0, 0, TAU); }, 1); c.strokeStyle = '#8a7a90'; c.lineWidth = 2; c.beginPath(); c.moveTo(62, 160); c.lineTo(64, 182); c.moveTo(88, 160); c.lineTo(86, 182); c.stroke(); this.recorte(c, '#c08a5a', () => c.rect(61, 182, 28, 20), 2); });
        const x = o.x * W, y = o.y * H + Math.sin(o.f) * U * 2; andou(o, x, y); carimbar(img, x, y, Math.sin(o.f * 0.8) * 0.04, U * 0.082 * q.k, U * 0.082 * q.k, 0.98); }
      soltar();
      // o aviãozinho faz uma volta no ar e deixa o rastro pontilhado
      const a = extras.aviao; if (a.u < 0) { a.prox -= q.dt * q.vV; if (a.prox < 0) { a.u = 0; a.y = 0.3 + rnd() * 0.34; a.d = rnd() < 0.5 ? 1 : -1; } } else {
        a.u += q.dt * 0.000105 * q.v; const pos = (u) => { const t = u * 1.3 - 0.15, l = Math.max(0, Math.min(1, (u - 0.42) / 0.2)), g = l * TAU; return [(a.d > 0 ? t : 1 - t) * W + a.d * Math.sin(g) * U * 11, (a.y - 0.05 * Math.sin(u * 5)) * H - (1 - Math.cos(g)) * U * 8]; };
        ctx.fillStyle = corDe(1, '#8f8bea'); for (let k = 1; k < 26; k++) { const u = a.u - k * 0.0085; if (u <= 0) break; const [x, y] = pos(u); ctx.globalAlpha = 0.75 * (1 - k / 26); bola(ctx, x, y, U * 0.26); } ctx.globalAlpha = 1;
        const [x, y] = pos(a.u), [x2, y2] = pos(a.u + 0.002), rot = Math.atan2(y2 - y, x2 - x); mudou(3); const img = arte('aviaoPapel' + corDe(0, ''), 130, 80, (c) => { this.recorte(c, corDe(0, '#ffffff'), () => { c.moveTo(8, 14); c.lineTo(122, 42); c.lineTo(8, 54); c.lineTo(24, 38); c.closePath(); }, 5); this.recorte(c, '#cfd7ff', () => { c.moveTo(122, 42); c.lineTo(24, 38); c.lineTo(30, 70); c.lineTo(44, 48); c.closePath(); }, 0); });
        carimbar(img, x, y, rot, U * 0.075 * q.k, U * 0.075 * q.k * (Math.abs(rot) > Math.PI / 2 ? -1 : 1), 1); soltar(); if (a.u > 1.25) { a.u = -1; a.prox = 9000 + rnd() * 14000; } }
    },
  };

  // 🗺️ MAPA DO TESOURO (tema Papel): um pergaminho com ilhas a bico de pena; o naviozinho segue a rota pontilhada até o X
  CENAS.mapa = {
    rota: [[-0.06, 0.8], [0.1, 0.72], [0.24, 0.79], [0.37, 0.66], [0.47, 0.5], [0.6, 0.47], [0.7, 0.6], [0.78, 0.72], [0.875, 0.715]],
    ilhas: [[0.13, 0.31, 0.115, 5], [0.52, 0.8, 0.12, 9], [0.885, 0.735, 0.15, 14], [0.39, 0.19, 0.07, 21], [0.665, 0.29, 0.055, 33]],
    ponto(u, W, H) { const p = this.rota, t = Math.max(0, Math.min(p.length - 1.001, u * (p.length - 1))), i = Math.floor(t), f = t - i, g = (k) => p[Math.max(0, Math.min(p.length - 1, k))], [a, b, d, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)], c = (k) => 0.5 * (2 * b[k] + (d[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * f * f + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * f * f * f); return [c(0) * W, c(1) * H]; },
    ceu(c, W, H) {
      const U = H / 100, r = sorte(52), G = Math.max(W, H);
      c.fillStyle = gradR(c, W * 0.5, H * 0.46, G * 0.7, 0, '#fdf4dd', 0.5, '#f3e3bd', 0.82, '#e0c48d', 1, '#b98f55'); c.fillRect(0, 0, W, H);
      for (let i = 0; i < 12; i++) { const x = r() * W, y = r() * H, s = U * (6 + r() * 16); c.fillStyle = gradR(c, x, y, s, 0, 'rgba(168,118,52,.13)', 0.75, 'rgba(168,118,52,.09)', 1, 'rgba(168,118,52,0)'); c.fillRect(x - s, y - s, s * 2, s * 2); }
      c.strokeStyle = 'rgba(122,82,34,.17)'; c.lineWidth = U * 0.12; for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(i / 12 * W, 0); c.lineTo(i / 12 * W, H); c.stroke(); } for (let i = 1; i < 7; i++) { c.beginPath(); c.moveTo(0, i / 7 * H); c.lineTo(W, i / 7 * H); c.stroke(); }
      // os rumos que saem da rosa dos ventos
      const rx = W * 0.845, ry = H * 0.255; c.strokeStyle = 'rgba(122,82,34,.2)'; for (let i = 0; i < 16; i++) { const a = i * TAU / 16; c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(a) * G * 1.3, ry + Math.sin(a) * G * 1.3); c.stroke(); }
      // a dobra do papel
      for (const x of [W / 3, W * 2 / 3]) { c.fillStyle = grad(c, x - U * 2, 0, x + U * 2, 0, 0, 'rgba(120,80,30,0)', 0.5, 'rgba(120,80,30,.13)', 0.52, 'rgba(255,250,235,.32)', 1, 'rgba(255,250,235,0)'); c.fillRect(x - U * 2, 0, U * 4, H); }
    },
    chao(c, W, H) {
      const U = H / 100, tinta = '#5d3f1c';
      const costa = (x, y, s, sem, k) => { const r = sorte(sem), f = [r() * 9, r() * 9, r() * 9]; c.beginPath(); for (let i = 0; i <= 70; i++) { const a = i / 70 * TAU, d = s * k * (0.78 + 0.16 * Math.sin(a * 2 + f[0]) + 0.1 * Math.sin(a * 5 + f[1]) + 0.05 * Math.sin(a * 11 + f[2])); c.lineTo(x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d * 0.8); } c.closePath(); };
      for (const [u, v, t, sem] of this.ilhas) {
        const x = u * W, y = v * H, s = t * H, r = sorte(sem + 1); c.lineJoin = 'round';
        for (const [k, a] of [[1.34, 0.16], [1.22, 0.26], [1.11, 0.4]]) { costa(x, y, s, sem, k); c.strokeStyle = 'rgba(64,112,132,' + a + ')'; c.lineWidth = U * 0.18; c.stroke(); }
        costa(x, y, s, sem, 1); c.fillStyle = grad(c, 0, y - s, 0, y + s, 0, '#e9d9a4', 1, '#d3bd7c'); c.fill(); c.strokeStyle = tinta; c.lineWidth = U * 0.3; c.stroke();
        for (let i = 0; i < 3 + t * 22; i++) { const px = x + (r() - 0.5) * s * 1.45, py = y + (r() - 0.45) * s * 0.7, m = U * (1.4 + r() * 1.5); c.strokeStyle = tinta; c.lineWidth = U * 0.17; c.fillStyle = '#f0e3b8';
          if (i % 2) { c.beginPath(); c.moveTo(px - m, py); c.lineTo(px, py - m * 1.5); c.lineTo(px + m, py); c.fill(); c.stroke(); c.beginPath(); c.moveTo(px, py - m * 1.5); c.lineTo(px + m * 0.2, py - m * 0.5); c.moveTo(px + m * 0.3, py - m); c.lineTo(px + m * 0.5, py - m * 0.3); c.stroke(); }
          else { c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + m * 0.2, py - m * 0.7, px + m * 0.5, py - m * 1.2); c.stroke(); for (let k = 0; k < 5; k++) { const a = -2.9 + k * 0.62; c.beginPath(); c.moveTo(px + m * 0.5, py - m * 1.2); c.quadraticCurveTo(px + m * 0.5 + Math.cos(a) * m * 0.5, py - m * 1.6 + Math.sin(a) * m * 0.2, px + m * 0.5 + Math.cos(a) * m * 0.95, py - m * 1.1 + Math.sin(a) * m * 0.3); c.stroke(); } } }
      }
      // a rota, o X e a serpente do mar
      c.fillStyle = '#9c3226'; for (let u = 0.02; u < 0.965; u += 0.0125) { const p = this.ponto(u, W, H); bola(c, p[0], p[1], U * 0.27); }
      const [xx, xy] = [W * 0.905, H * 0.715]; c.strokeStyle = '#9c3226'; c.lineWidth = U * 1; c.lineCap = 'round'; c.beginPath(); c.moveTo(xx - U * 2, xy - U * 1.8); c.quadraticCurveTo(xx, xy, xx + U * 1.9, xy + U * 2); c.moveTo(xx + U * 2, xy - U * 2); c.quadraticCurveTo(xx + U * 0.2, xy, xx - U * 2, xy + U * 1.8); c.stroke();
      const mx = W * 0.255, my = H * 0.54; c.strokeStyle = tinta; c.lineWidth = U * 0.26; c.fillStyle = '#e6d5a4'; for (const [d, h] of [[0, 1], [6.4, 0.75], [11.8, 0.5]]) { c.beginPath(); c.moveTo(mx + U * (d - 2.6 * h), my); c.bezierCurveTo(mx + U * (d - 2.4 * h), my - U * 6 * h, mx + U * (d + 2.4 * h), my - U * 6 * h, mx + U * (d + 2.6 * h), my); c.lineTo(mx + U * (d + 1.2 * h), my); c.bezierCurveTo(mx + U * (d + 1.1 * h), my - U * 3.6 * h, mx + U * (d - 1.1 * h), my - U * 3.6 * h, mx + U * (d - 1.2 * h), my); c.closePath(); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(mx - U * 6.4, my); c.bezierCurveTo(mx - U * 5.8, my - U * 4, mx - U * 6.4, my - U * 6.4, mx - U * 8.6, my - U * 6.6); c.lineTo(mx - U * 10.6, my - U * 5.4); c.lineTo(mx - U * 8.4, my - U * 5); c.bezierCurveTo(mx - U * 7.4, my - U * 4, mx - U * 8, my - U * 2, mx - U * 8, my); c.closePath(); c.fill(); c.stroke(); bola(c, mx - U * 8.7, my - U * 5.9, U * 0.26, tinta);
      // a rosa dos ventos (a agulha se mexe por cima)
      const rx = W * 0.845, ry = H * 0.255, R = U * 11; c.strokeStyle = tinta; c.lineWidth = U * 0.22; c.fillStyle = 'rgba(253,244,221,.86)'; c.beginPath(); c.arc(rx, ry, R, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.arc(rx, ry, R * 0.86, 0, TAU); c.stroke(); for (let i = 0; i < 32; i++) { const a = i * TAU / 32; c.beginPath(); c.moveTo(rx + Math.cos(a) * R * 0.86, ry + Math.sin(a) * R * 0.86); c.lineTo(rx + Math.cos(a) * R * (i % 4 ? 0.92 : 1), ry + Math.sin(a) * R * (i % 4 ? 0.92 : 1)); c.stroke(); }
      for (const [n, l, g] of [[4, 0.52, Math.PI / 4], [4, 1.28, 0]]) for (let i = 0; i < n; i++) { const a = g + i * TAU / n - Math.PI / 2, lado = R * (l > 1 ? 0.2 : 0.14); for (const s of [-1, 1]) { poli(c, [[rx, ry], [rx + Math.cos(a + s * Math.PI / 4) * lado, ry + Math.sin(a + s * Math.PI / 4) * lado], [rx + Math.cos(a) * R * l, ry + Math.sin(a) * R * l]], s > 0 ? tinta : '#f3e3bd'); c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(a + s * Math.PI / 4) * lado, ry + Math.sin(a + s * Math.PI / 4) * lado); c.lineTo(rx + Math.cos(a) * R * l, ry + Math.sin(a) * R * l); c.stroke(); } }
      // a moldura
      c.strokeStyle = 'rgba(93,63,28,.62)'; c.lineWidth = U * 0.34; c.strokeRect(U * 1.8, U * 1.8, W - U * 3.6, H - U * 3.6); c.lineWidth = U * 0.14; c.strokeRect(U * 2.7, U * 2.7, W - U * 5.4, H - U * 5.4);
    },
    semear(n) { for (let i = 0; i < Math.max(8, n * 0.24); i++) itens.push({ x: rnd(), y: rnd(), f: rnd() * TAU, v: 0.5 + rnd() * 0.6 }); extras.nau = { u: 0.25, espera: 0 }; },
    quadro(q) {
      const { U } = q, tinta = corDe(0, '#6a4a22');
      const mar = arte('marMapa' + tinta, 70, 24, (c) => { c.strokeStyle = tinta; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(4, 15); c.quadraticCurveTo(14, 3, 24, 13); c.quadraticCurveTo(34, 3, 45, 13); c.quadraticCurveTo(55, 4, 65, 13); c.stroke(); });
      for (const i of itens) { i.f += q.dt * 0.00075 * q.vV * i.v; if (i.f > TAU) { i.f -= TAU; i.x = rnd(); i.y = rnd(); } const a = Math.max(0, Math.sin(i.f / 2)); mudou(Math.abs(a - (i._a || 0)) * BRILHO_PX); i._a = a; if (this.ilhas.some(([u, v, t]) => Math.hypot((i.x - u) * W / H / 1.35, (i.y - v) / 0.8) < t * 1.4)) continue; carimbar(mar, i.x * W, i.y * H + Math.sin(i.f * 2) * U * 0.3, 0, U * 0.05 * q.k, U * 0.05 * q.k, a * (0.24 + forca * 0.3)); }
      soltar(); if (!q.solo) return;
      const o = extras.nau; if (o.espera > 0) { o.espera -= q.dt * q.vV; if (o.espera <= 0) o.u = 0; } else { o.u += 0.0000088 * q.v * q.dt; if (o.u > 0.95) o.espera = 7000; }
      const [x, y] = this.ponto(Math.min(o.u, 0.95), W, H), [x2] = this.ponto(Math.min(o.u + 0.01, 0.96), W, H), d = x2 < x ? -1 : 1, so = o.espera > 0 ? Math.min(1, o.espera / 1500) : Math.min(1, o.u * 14);
      const nau = arte('nauMapa' + corDe(1, ''), 130, 130, (c) => { c.strokeStyle = '#4a3014'; c.lineWidth = 3; c.lineJoin = 'round'; poliT(c, [[12, 88], [118, 88], [104, 114], [30, 114]], '#8a5a2b'); c.beginPath(); c.moveTo(48, 88); c.lineTo(48, 14); c.moveTo(82, 88); c.lineTo(82, 24); c.stroke(); for (const [px, py, w, h] of [[48, 20, 25, 26], [48, 50, 29, 30], [82, 30, 21, 22], [82, 56, 25, 25]]) { c.fillStyle = corDe(1, '#fff8e6'); c.beginPath(); c.moveTo(px - w * 0.6, py); c.quadraticCurveTo(px - w * 0.2, py + h / 2, px - w * 0.7, py + h); c.lineTo(px + w * 0.7, py + h); c.quadraticCurveTo(px + w * 1.15, py + h / 2, px + w * 0.6, py); c.closePath(); c.fill(); c.stroke(); } poliT(c, [[48, 14], [48, 4], [66, 9]], '#9c3226'); function poliT(g, p, cor) { g.fillStyle = cor; g.beginPath(); p.forEach((k, i) => (i ? g.lineTo(k[0], k[1]) : g.moveTo(k[0], k[1]))); g.closePath(); g.fill(); g.stroke(); } });
      andou(o, x, y); carimbar(nau, x, y - U * 3 + Math.sin(q.RV * 1.1) * U * 0.3, Math.sin(q.RV * 0.9) * 0.05, d * U * 0.078 * q.k, U * 0.078 * q.k, so); soltar();
      // a agulha da bússola, que nunca sossega
      const rx = W * 0.845, ry = H * 0.255, a = 0.32 * Math.sin(q.RV * 0.6) + 0.1 * Math.sin(q.RV * 1.9) - 0.4, L = U * 8.4; mudou(0.7); ctx.save(); ctx.translate(rx, ry); ctx.rotate(a); poli(ctx, [[-U * 1, 0], [0, -L], [U * 1, 0]], corDe(2, '#b3392c')); poli(ctx, [[-U * 1, 0], [0, L], [U * 1, 0]], '#3c5a6a'); bola(ctx, 0, 0, U * 0.7, '#f6e8c4'); bola(ctx, 0, 0, U * 0.36, '#5d3f1c'); ctx.restore();
    },
  };

  // 👾 FASE DE FLIPERAMA (tema Retrô): tudo em pixels grandes — morros, pinheiros, moedas girando e uma nave de passagem
  CENAS.fliperama = {
    px: (H) => Math.max(1, Math.round(H / 180)),
    // um desenho em letras: cada letra é uma cor
    letras(chave, linhas, cores, e) { return arte('px' + chave + e, linhas[0].length * e, linhas.length * e, (c) => linhas.forEach((l, y) => [...l].forEach((k, x) => { if (cores[k]) { c.fillStyle = cores[k]; c.fillRect(x * e, y * e, e, e); } }))); },
    alt: (x, sem, base, amp) => { const r = sorte(sem), a = r() * 9, b = r() * 9; return Math.round(base + amp * (0.6 * Math.sin(x * 0.024 + a) + 0.4 * Math.sin(x * 0.061 + b))); },
    fundo(c, W, H) {
      const e = this.px(H), w = Math.ceil(W / e), h = Math.ceil(H / e), t = document.createElement('canvas'); t.width = w; t.height = h; const g = ctx2d(t), r = sorte(8);
      ['#030a0c', '#04110f', '#061a14', '#0a261a', '#0f3521', '#17492a'].forEach((cor, i) => { g.fillStyle = cor; g.fillRect(0, Math.floor(h * 0.8 * i / 6), w, h); if (i) for (let x = 0; x < w; x += 2) g.fillRect(x + (i % 2), Math.floor(h * 0.8 * i / 6) - 1, 1, 1); });
      for (let i = 0; i < 90; i++) { g.fillStyle = ['#b8ff5c', '#e9ffe4', '#39ff14'][i % 3]; g.globalAlpha = 0.35 + r() * 0.6; g.fillRect(Math.floor(r() * w), Math.floor(r() * h * 0.55), 1, 1); } g.globalAlpha = 1;
      const lx = Math.floor(w * 0.82), ly = Math.floor(h * 0.22), R = Math.floor(h * 0.1); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y <= R * R) { g.fillStyle = (x + R * 0.4) ** 2 + (y + R * 0.2) ** 2 < R * R * 0.8 ? '#eaffc9' : '#b7e07a'; g.fillRect(lx + x, ly + y, 1, 1); } g.fillStyle = '#9ccc62'; for (const [x, y, s] of [[-6, -4, 4], [3, 5, 3], [5, -7, 2], [-2, 8, 2]]) g.fillRect(lx + x, ly + y, s, s);
      const camada = (cor, luz, sem, base, amp) => { for (let x = 0; x < w; x++) { const y = this.alt(x, sem, base, amp); g.fillStyle = cor; g.fillRect(x, y, 1, h - y); g.fillStyle = luz; g.fillRect(x, y, 1, 1); if ((x + y) % 3 === 0) g.fillRect(x, y + 2, 1, 1); } };
      camada('#0f3d2c', '#1c6a45', 3, h * 0.62, h * 0.09); camada('#125232', '#2a9450', 7, h * 0.73, h * 0.06);
      for (let i = 0; i < 26; i++) { const x = Math.floor(r() * w), y = this.alt(x, 7, h * 0.73, h * 0.06) + 1, s = 3 + Math.floor(r() * 3); g.fillStyle = '#3a2413'; g.fillRect(x, y - 2, 1, 3); for (let k = 0; k < s; k++) { g.fillStyle = k % 2 ? '#1f8a3c' : '#2cb84d'; g.fillRect(x - (s - 1 - k), y - 3 - k * 2, (s - 1 - k) * 2 + 1, 2); } }
      // o chão: grama em degraus e terra em blocos
      const cy = Math.floor(h * 0.87); g.fillStyle = '#4a2c17'; g.fillRect(0, cy, w, h); for (let y = cy + 3; y < h; y += 6) for (let x = (Math.floor((y - cy) / 6) % 2) * 6 - 6; x < w; x += 12) { g.fillStyle = '#6a4123'; g.fillRect(x, y, 11, 5); g.fillStyle = '#87552e'; g.fillRect(x, y, 11, 1); } g.fillStyle = '#39ff14'; g.fillRect(0, cy - 1, w, 2); g.fillStyle = '#1fa80f'; for (let x = 0; x < w; x++) g.fillRect(x, cy + 1, 1, 1 + ((x * 7) % 5 < 2 ? 1 : 0) + (x % 4 === 0 ? 1 : 0));
      c.imageSmoothingEnabled = false; c.drawImage(t, 0, 0, w * e, h * e);
    },
    ceu(c, W, H) { this.fundo(c, W, H); },
    semear(n) {
      for (let i = 0; i < Math.max(6, n * 0.3); i++) itens.push({ x: rnd(), y: rnd() * 0.5, f: rnd() * TAU, v: 0.5 + rnd(), c: i % 3 });
      extras.moedas = [0.16, 0.19, 0.22, 0.47, 0.5, 0.53, 0.56, 0.83, 0.86].map((u, i) => ({ u, y: i < 3 ? 0.76 : i < 7 ? 0.7 : 0.78, f: i * 0.35 })); extras.nave = { x: -0.2, prox: 3000, n: 0, d: 1 }; extras.robo = { x: 0.1, d: 1 };
    },
    quadro(q) {
      const e = Math.max(1, Math.round(this.px(H) * q.k)), reto = (v) => Math.round(v / e) * e, C = [corDe(0, '#b8ff5c'), corDe(1, '#e9ffe4'), corDe(2, '#39ff14')]; ctx.imageSmoothingEnabled = false;
      for (const i of itens) { i.f += q.dt * 0.0016 * q.vV * i.v; const a = Math.sin(i.f) > 0.2 ? 1 : 0.15; if (a !== i._a) mudou(1.2); i._a = a; ctx.globalAlpha = a * (0.4 + forca * 0.5); ctx.fillStyle = C[i.c]; const x = reto(i.x * W), y = reto(i.y * H); ctx.fillRect(x, y - e, e, e * 3); ctx.fillRect(x - e, y, e * 3, e); } ctx.globalAlpha = 1;
      if (q.solo) {
        const Q = [['..oooo..', '.oyyyyo.', 'oywyyydo', 'oywyyydo', 'oywyyydo', 'oywyyydo', '.oyyyyo.', '..oooo..'], ['...oo...', '..oyyo..', '.oywydo.', '.oywydo.', '.oywydo.', '.oywydo.', '..oyyo..', '...oo...'], ['...oo...', '...yo...', '...yo...', '...yo...', '...yo...', '...yo...', '...yo...', '...oo...'], ['...oo...', '..oyyo..', '.odywyo.', '.odywyo.', '.odywyo.', '.odywyo.', '..oyyo..', '...oo...']];
        for (const m of extras.moedas) { const k = Math.floor((q.RV * 5 + m.f * 4) % 4); if (k !== m._k) mudou(2); m._k = k; const img = this.letras('moeda' + k, Q[k], { o: '#a86400', y: '#ffd21f', w: '#fff6c2', d: '#d99000' }, e); ctx.drawImage(img, reto(m.u * W), reto(m.y * H)); }
        const R = [['...a...', '.ggggg.', '.gkgkg.', '.ggggg.', 'g.ggg.g', 'gggcggg', '..ggg..', '.gg.gg.'], ['...a...', '.ggggg.', '.gkgkg.', '.ggggg.', 'ggggggg', '..gcg..', '..ggg..', '..g.gg.']], o = extras.robo; o.x += o.d * 0.0000125 * q.v * q.dt; if (o.x > 0.93) o.d = -1; if (o.x < 0.04) o.d = 1;
        const k = Math.floor(q.RV * 4) % 2, img = this.letras('robo' + k, R[k], { g: '#4be36a', a: '#ff5c9d', k: '#06210c', c: '#b8ff5c' }, e), cy = Math.floor(Math.ceil(H / this.px(H)) * 0.87) * this.px(H) - this.px(H); andou(o, reto(o.x * W), 0); ctx.drawImage(img, reto(o.x * W), cy - img.height);
      }
      const n = extras.nave; if (!n.n) { n.prox -= q.dt * q.vV; if (n.prox < 0) { n.n = 1; n.d = rnd() < 0.5 ? 1 : -1; n.x = n.d > 0 ? -0.1 : 1.1; n.y = 0.12 + rnd() * 0.3; } } else {
        n.x += n.d * 0.00007 * q.rap * q.dt; mudou(3); const g = Math.floor(q.RV * 9) % 2, N = ['....pp......', 'f..pppp.....', '.fppwwppp...', 'f.pppppppppl', '.fppppppp...', 'f..pppp.....', '....pp......'].map((l) => (g ? l.replace(/f/g, (m, i) => (i ? '.' : 'h')) : l)), img = this.letras('nave' + g, N, { p: '#19c7ff', w: '#eaffff', l: '#ff5c9d', f: '#ffd21f', h: '#ff8a1f' }, e); ctx.save(); ctx.translate(reto(n.x * W), reto(n.y * H + Math.sin(q.RV * 2) * e * 3)); ctx.scale(n.d, 1); ctx.drawImage(img, -img.width / 2, 0); ctx.restore(); if (n.x > 1.15 || n.x < -0.15) { n.n = 0; n.prox = 9000 + rnd() * 13000; } }
      ctx.imageSmoothingEnabled = true;
    },
  };

  // 🔭 OBSERVATÓRIO (tema Céu estrelado; paisagem parada, para pôr atrás das estrelas): a Via Láctea sobre a serra, a cúpula
  // aberta com o telescópio e uma barraca com a lanterna acesa
  CENAS.observatorio = {
    mini(c, W, H) { const r = sorte(5); for (let i = 0; i < 16; i++) { const x = r() * W, y = r() * H * 0.7, s = H * (0.02 + r() * 0.05); c.fillStyle = i % 3 ? '#ffffff' : cores.destaque; c.beginPath(); for (let k = 0; k < 8; k++) { const a = k * TAU / 8, d = k % 2 ? s * 0.16 : s; c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); } c.fill(); } },
    semear() {}, quadro() {},
    ceu(c, W, H) {
      const U = H / 100, r = sorte(1610);
      c.fillStyle = grad(c, 0, 0, 0, H, 0, '#03050f', 0.4, '#0a1136', 0.7, '#2a2360', 0.86, '#6a3f78', 1, '#c0708a'); c.fillRect(0, 0, W, H);
      // a Via Láctea: manchas de luz numa diagonal, com um rio escuro no meio
      c.save(); c.translate(W * 0.42, H * 0.36); c.rotate(-0.62); const L = Math.hypot(W, H);
      for (let i = 0; i < 74; i++) { const x = (r() - 0.5) * L, y = (r() + r() - 1) * U * 11, s = U * (7 + r() * 15); c.fillStyle = gradR(c, x, y, s, 0, ['rgba(150,165,255,.12)', 'rgba(215,160,255,.10)', 'rgba(255,205,175,.09)'][i % 3], 1, 'rgba(120,130,255,0)'); c.fillRect(x - s, y - s, s * 2, s * 2); }
      for (let i = 0; i < 30; i++) { const x = (r() - 0.5) * L, y = (r() - 0.5) * U * 5, s = U * (3 + r() * 7); c.fillStyle = gradR(c, x, y, s, 0, 'rgba(6,8,32,.36)', 1, 'rgba(6,8,32,0)'); c.fillRect(x - s, y - s, s * 2, s * 2); }
      for (let i = 0; i < 620; i++) { const x = (r() - 0.5) * L, y = (r() + r() + r() - 1.5) * U * 17, s = U * (0.07 + r() * 0.13); c.fillStyle = 'rgba(' + ['255,255,255', '205,216,255', '255,230,200'][i % 3] + ',' + (0.25 + r() * 0.6).toFixed(2) + ')'; c.fillRect(x, y, s, s); }
      c.restore(); for (let i = 0; i < 150; i++) { const s = U * (0.08 + r() * 0.14); c.fillStyle = 'rgba(235,240,255,' + (0.2 + r() * 0.5).toFixed(2) + ')'; c.fillRect(r() * W, r() * H * 0.8, s, s); }
    },
    chao(c, W, H) {
      const U = H / 100;
      const serra = (cor, base, alt, sem) => { const r = sorte(sem); c.fillStyle = cor; c.beginPath(); c.moveTo(0, H); let x = 0; c.lineTo(0, base - alt * 0.4); while (x < W + U * 20) { const p = U * (7 + r() * 12); c.lineTo(x + p * 0.5, base - alt * (0.45 + r() * 0.55)); c.lineTo(x + p, base - alt * (0.1 + r() * 0.3)); x += p; } c.lineTo(W, H); c.closePath(); c.fill(); };
      serra('#4a3468', H * 0.87, H * 0.15, 4); serra('#2a2150', H * 0.91, H * 0.14, 18); morro(c, W, H, H * 0.955, H * 0.09, 26, '#141234', 0.02);
      // o morro do observatório
      const x = W * 0.81, y = H * 0.865; c.fillStyle = '#0a0a22'; c.beginPath(); c.moveTo(x - U * 46, H); c.quadraticCurveTo(x - U * 20, y + U * 0.6, x - U * 9, y); c.lineTo(x + U * 11, y); c.quadraticCurveTo(x + U * 24, y + U * 2, W + U * 8, H * 0.94); c.lineTo(W + U * 8, H); c.closePath(); c.fill();
      c.fillStyle = grad(c, x - U * 8, 0, x + U * 8, 0, 0, '#aab4da', 0.5, '#dfe5ff', 1, '#6d76a8'); c.fillRect(x - U * 7.6, y - U * 7, U * 15.2, U * 7.4); c.fillStyle = '#4d5688'; c.fillRect(x - U * 8.2, y - U * 7.7, U * 16.4, U * 1);
      c.fillStyle = grad(c, x - U * 8, 0, x + U * 8, 0, 0, '#c3cbee', 0.42, '#f6f8ff', 1, '#7a83b6'); c.beginPath(); c.arc(x, y - U * 7.6, U * 7.7, Math.PI, 0); c.closePath(); c.fill();
      c.save(); c.beginPath(); c.arc(x, y - U * 7.6, U * 7.7, Math.PI, 0); c.closePath(); c.clip(); c.fillStyle = '#1a1b3e'; c.beginPath(); c.moveTo(x - U * 5, y - U * 15.6); c.lineTo(x - U * 1.8, y - U * 16); c.lineTo(x + U * 0.4, y - U * 7.6); c.lineTo(x - U * 3, y - U * 7.6); c.closePath(); c.fill(); c.fillStyle = 'rgba(255,190,96,.75)'; c.fillRect(x - U * 3, y - U * 9.4, U * 3.4, U * 2); c.restore();
      c.save(); c.translate(x - U * 2.4, y - U * 11); c.rotate(-0.42); c.fillStyle = '#e9edff'; c.fillRect(-U * 0.95, -U * 7.6, U * 1.9, U * 8); c.fillStyle = '#5c66a0'; c.fillRect(-U * 1.25, -U * 8.1, U * 2.5, U * 1.3); c.restore();
      c.fillStyle = '#20224a'; c.fillRect(x + U * 2.6, y - U * 4.8, U * 2.3, U * 5.2); for (const d of [-5.6, -2.4]) { c.fillStyle = gradR(c, x + U * (d + 0.8), y - U * 3.7, U * 3.4, 0, 'rgba(255,205,120,.7)', 1, 'rgba(255,205,120,0)'); c.fillRect(x + U * (d - 2.6), y - U * 7.1, U * 6.8, U * 6.8); c.fillStyle = '#ffd98a'; c.fillRect(x + U * d, y - U * 4.6, U * 1.6, U * 1.8); }
      // a barraca
      const bx = W * 0.2, by = H * 0.935; morro(c, W, H, H * 0.985, H * 0.06, 71, '#07071a', 0.03); c.fillStyle = gradR(c, bx, by - U * 2, U * 15, 0, 'rgba(255,190,100,.42)', 1, 'rgba(255,190,100,0)'); c.fillRect(bx - U * 15, by - U * 17, U * 30, U * 22); poli(c, [[bx - U * 7, by], [bx, by - U * 8], [bx + U * 7, by]], '#ffb65c'); poli(c, [[bx + U * 7, by], [bx, by - U * 8], [bx + U * 10.4, by - U * 1.6]], '#c9703a'); poli(c, [[bx - U * 1.9, by], [bx, by - U * 6.4], [bx + U * 1.9, by]], '#fff0c4');
      for (let i = 0; i < 9; i++) { const px = W * [0.02, 0.055, 0.09, 0.3, 0.335, 0.39, 0.955, 0.985, 0.6][i], h = U * [15, 20, 12, 9, 12, 8, 13, 18, 8][i], py = H * 0.985; for (let k = 0; k < 4; k++) poli(c, [[px - h * (0.21 - k * 0.04), py - h * k * 0.2], [px, py - h * (0.42 + k * 0.2)], [px + h * (0.21 - k * 0.04), py - h * k * 0.2]], '#07071a'); }
    },
  };

  // 🛁 BANHO DE ESPUMA (tema Bolhas; paisagem parada, para pôr atrás das bolhas): azulejos, a banheira transbordando e o patinho
  CENAS.banho = {
    mini(c, W, H) { const r = sorte(12); for (let i = 0; i < 15; i++) { const x = r() * W, y = r() * H, s = H * (0.02 + r() * 0.045); c.strokeStyle = 'rgba(235,252,255,.85)'; c.lineWidth = Math.max(0.8, H / 160); c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(x - s * 0.36, y - s * 0.36, s * 0.2, 0, TAU); c.fill(); } },
    semear() {}, quadro() {},
    ceu(c, W, H) {
      const U = H / 100, L = U * 9, r = sorte(64); c.fillStyle = grad(c, 0, 0, 0, H, 0, '#0b4a64', 0.6, '#0f6283', 1, '#0a4058'); c.fillRect(0, 0, W, H);
      for (let y = 0; y < H * 0.8; y += L) for (let x = 0; x < W; x += L) { const t = r(); c.fillStyle = t < 0.08 ? 'rgba(255,175,225,.20)' : t < 0.2 ? 'rgba(170,240,255,.20)' : 'rgba(120,215,240,' + (0.05 + t * 0.07).toFixed(3) + ')'; c.beginPath(); cantos(c, x + U * 0.28, y + U * 0.28, L - U * 0.56, L - U * 0.56, U * 0.9); c.fill(); c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(x + U * 1.1, y + U * 0.9, L * 0.42, U * 0.4); }
      // a janela redonda com a lua
      const x = W * 0.16, y = H * 0.27; bola(c, x, y, U * 13.4, '#9fd3e6'); c.fillStyle = grad(c, 0, y - U * 12, 0, y + U * 12, 0, '#123067', 1, '#4a7fc0'); c.beginPath(); c.arc(x, y, U * 11.8, 0, TAU); c.fill(); c.fillStyle = gradR(c, x + U * 3.6, y - U * 3.6, U * 8, 0, 'rgba(255,248,214,.5)', 1, 'rgba(255,248,214,0)'); c.beginPath(); c.arc(x, y, U * 11.8, 0, TAU); c.fill(); bola(c, x + U * 3.6, y - U * 3.6, U * 3.1, '#fff6d6'); for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * U * 10; bola(c, x + Math.cos(a) * d, y + Math.sin(a) * d, U * 0.17, 'rgba(255,255,255,.85)'); } c.fillStyle = '#9fd3e6'; c.fillRect(x - U * 0.6, y - U * 12, U * 1.2, U * 24); c.fillRect(x - U * 12, y - U * 0.6, U * 24, U * 1.2);
      // a prateleira com os vidros
      const px = W * 0.7, py = H * 0.4; c.fillStyle = '#c9b08c'; c.fillRect(px, py, W * 0.23, U * 1.5); c.fillStyle = '#b8946a'; c.fillRect(px, py + U * 1.5, W * 0.23, U * 0.5); for (const [d, w, h, cor, tampa] of [[0.02, 5, 10, '#ff9ad2', '#fff'], [0.07, 4, 13, '#8ee8c4', '#ffd166'], [0.115, 6, 8, '#ffd98a', '#c98a4a'], [0.165, 4.4, 11, '#c5b0ff', '#fff']]) { const vx = px + W * d; c.fillStyle = cor; c.beginPath(); cantos(c, vx, py - U * h, U * w, U * h, U * 1.2); c.fill(); c.fillStyle = tampa; c.fillRect(vx + U * w * 0.28, py - U * (h + 1.9), U * w * 0.44, U * 2.1); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(vx + U * 0.8, py - U * (h - 1.3), U * 0.7, U * (h - 3)); }
    },
    chao(c, W, H) {
      const U = H / 100, r = sorte(23), x0 = W * 0.24, x1 = W * 0.8, y = H * 0.71;
      c.fillStyle = grad(c, 0, H * 0.86, 0, H, 0, '#2f7f9e', 1, '#17536d'); c.fillRect(0, H * 0.86, W, H * 0.14); oval(c, (x0 + x1) / 2, H * 0.955, (x1 - x0) * 0.47, U * 2.4, 0, 'rgba(4,40,58,.38)');
      c.fillStyle = '#ffd166'; for (const x of [x0 + U * 13, x1 - U * 13]) { c.beginPath(); c.moveTo(x - U * 3, H * 0.9); c.quadraticCurveTo(x - U * 3.4, H * 0.94, x - U * 5, H * 0.955); c.lineTo(x + U * 3.6, H * 0.955); c.quadraticCurveTo(x + U * 1.6, H * 0.94, x + U * 3, H * 0.9); c.fill(); }
      c.fillStyle = grad(c, 0, y, 0, H * 0.93, 0, '#a8d6e6', 0.55, '#78b6cd', 1, '#3f86a3'); c.beginPath(); c.moveTo(x0, y); c.bezierCurveTo(x0 + U * 1, H * 0.86, x0 + U * 7, H * 0.93, x0 + U * 18, H * 0.93); c.lineTo(x1 - U * 18, H * 0.93); c.bezierCurveTo(x1 - U * 7, H * 0.93, x1 - U * 1, H * 0.86, x1, y); c.closePath(); c.fill(); c.fillStyle = '#c3e6f1'; c.beginPath(); cantos(c, x0 - U * 2, y - U * 1.3, x1 - x0 + U * 4, U * 3.4, U * 1.7); c.fill(); c.fillStyle = 'rgba(20,90,120,.3)'; c.fillRect(x0 + U * 1, y + U * 2.1, x1 - x0 - U * 2, U * 0.4);
      // a torneira
      const tx = x1 - U * 9; c.strokeStyle = '#ffd166'; c.lineWidth = U * 1.7; c.lineCap = 'round'; c.beginPath(); c.moveTo(tx, y - U * 1); c.lineTo(tx, y - U * 10); c.quadraticCurveTo(tx, y - U * 14.4, tx - U * 5, y - U * 14.4); c.quadraticCurveTo(tx - U * 8.4, y - U * 14.4, tx - U * 8.4, y - U * 11); c.stroke(); bola(c, tx + U * 3.6, y - U * 4, U * 1.5, '#ff8fb8'); bola(c, tx - U * 3.6, y - U * 4, U * 1.5, '#6fdcff');
      // o patinho e a espuma
      const dx = x0 + (x1 - x0) * 0.36, dy = y - U * 7; oval(c, dx, dy + U * 3, U * 8.6, U * 5.6, 0, '#ffd43b'); poli(c, [[dx - U * 8, dy + U * 2.4], [dx - U * 11, dy - U * 2.4], [dx - U * 4, dy - U * 0.6]], '#ffd43b'); bola(c, dx + U * 5, dy - U * 4.4, U * 4.7, '#ffd43b'); c.fillStyle = '#ff8a1f'; c.beginPath(); c.ellipse(dx + U * 10, dy - U * 3.8, U * 2.7, U * 1.3, 0.1, 0, TAU); c.fill(); bola(c, dx + U * 6.5, dy - U * 5.7, U * 0.85, '#23303d'); bola(c, dx + U * 6.8, dy - U * 6, U * 0.3, '#fff'); oval(c, dx - U * 1.8, dy + U * 2.4, U * 4.2, U * 2.6, -0.2, '#f2b51e');
      for (const [cor, sobe, tam] of [['#86c2d8', 0.6, 1.12], ['#cdebf5', 0, 1]]) for (let i = 0; i < 40; i++) { const u = i / 39, x = x0 + U * 1 + u * (x1 - x0 - U * 2), s = U * (2.4 + r() * 2.5) * tam; bola(c, x, y - U * (1.6 + r() * 3.4) - U * sobe, s, cor); }
      for (const [x, y2, s] of [[x0 + U * 3, y + U * 5, 3.2], [x0 + U * 6, y + U * 9, 2.4], [x1 - U * 4, y + U * 4, 3], [x0 - U * 7, H * 0.94, 4], [x0 - U * 1, H * 0.95, 3], [x1 + U * 5, H * 0.945, 3.6], [x1 + U * 10, H * 0.955, 2.4]]) { bola(c, x, y2, U * s, '#9fd0e2'); bola(c, x - U * s * 0.2, y2 - U * s * 0.25, U * s * 0.72, '#d3eef7'); }
      // a toalha
      c.fillStyle = '#d873ab'; c.beginPath(); cantos(c, W * 0.035, H * 0.6, U * 15, U * 27, U * 1); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(W * 0.035, H * 0.6 + U * 19, U * 15, U * 1.4); c.fillRect(W * 0.035, H * 0.6 + U * 21.6, U * 15, U * 0.7); c.fillStyle = '#ffd166'; c.fillRect(W * 0.035 - U * 2, H * 0.6 - U * 1.2, U * 19, U * 1.3);
    },
  };

  // 🌴 PALMEIRAS AO ENTARDECER (tema Anos 80; paisagem parada, para pôr em volta da grade): o céu listrado atrás e, na frente
  // de tudo, as palmeiras no contraluz
  CENAS.palmeiras = {
    mini(c, W, H) {
      const hy = H * alvo.horizonte / 100, R = H * 0.24, d = cores.destaque; c.save(); c.beginPath(); c.rect(0, 0, W, hy); c.clip(); c.fillStyle = gradR(c, W / 2, hy, R * 2.1, 0, rgba(d, 0.5), 1, rgba(d, 0)); c.fillRect(0, 0, W, hy); c.fillStyle = grad(c, 0, hy - R, 0, hy, 0, '#c77dff', 1, '#ff9a86'); c.beginPath(); c.arc(W / 2, hy, R, Math.PI, 0); c.fill(); c.fillStyle = '#5a0f74'; for (let i = 1; i < 6; i++) c.fillRect(W / 2 - R, hy - R * (1 - (i / 6) * (i / 6)), R * 2, R * 0.05 * (0.6 + i / 6)); c.restore();
      c.strokeStyle = rgba(d, 0.85); c.lineWidth = Math.max(0.8, H / 190); c.beginPath(); for (let i = 1; i < 9; i++) { const y = hy + (H - hy) * (i / 9) * (i / 9); c.moveTo(0, y); c.lineTo(W, y); } for (let i = -9; i <= 9; i++) { c.moveTo(W / 2 + i * W * 0.035, hy); c.lineTo(W / 2 + i * W * 0.2, H); } c.moveTo(0, hy); c.lineTo(W, hy); c.stroke();
    },
    naFrente: true, segueHorizonte: true, // o céu e a serra acompanham a linha do horizonte escolhida na grade
    semear() {}, quadro() {},
    ceu(c, W, H) {
      const U = H / 100, r = sorte(1986), hy = Math.round(H * alvo.horizonte / 100);
      c.fillStyle = grad(c, 0, 0, 0, hy, 0, '#0b0120', 0.48, '#2a0750', 0.78, '#7a1184', 0.96, '#ff4f9a', 1, '#ffb05c'); c.fillRect(0, 0, W, hy);
      c.fillStyle = grad(c, 0, hy, 0, H, 0, '#2a0848', 1, '#0d0118'); c.fillRect(0, hy, W, H - hy);
      for (let i = 0; i < 130; i++) { const s = U * (0.1 + r() * 0.17); c.fillStyle = 'rgba(' + (i % 4 ? '255,235,255' : '120,235,255') + ',' + (0.25 + r() * 0.65).toFixed(2) + ')'; c.fillRect(r() * W, Math.pow(r(), 1.4) * hy * 0.74, s, s); }
      // a serra de arame no horizonte
      for (const [sem, alt, a] of [[7, 0.12, 0.45], [31, 0.08, 0.85]]) { const q = sorte(sem), p = []; let x = -U * 5; while (x < W + U * 12) { p.push([x, hy - H * alt * (0.15 + q() * 0.85)]); x += U * (6 + q() * 9); } c.beginPath(); c.moveTo(p[0][0], hy); p.forEach((k) => c.lineTo(k[0], k[1])); c.lineTo(p[p.length - 1][0], hy); c.closePath(); c.fillStyle = 'rgba(24,4,52,.92)'; c.fill(); c.strokeStyle = 'rgba(34,230,255,' + a * 0.75 + ')'; c.lineWidth = U * 0.17; c.stroke(); c.beginPath(); p.forEach((k, i) => { c.moveTo(k[0], k[1]); c.lineTo(k[0] + (i % 2 ? 1 : -1) * U * 3, hy); }); c.stroke(); }
    },
    chao(c, W, H) {
      const U = H / 100, rim = '#22e6ff';
      const palma = (x, y, alt, curva, e) => {
        const tx = x + curva, ty = y - alt; c.lineCap = 'round'; const tr = (w, cor, d) => { c.strokeStyle = cor; c.lineWidth = w; c.beginPath(); c.moveTo(x + d, y); c.quadraticCurveTo(x + curva * 0.12 + d, y - alt * 0.55, tx + d, ty); c.stroke(); };
        tr(U * 2.5 * e, rim, -U * 0.2); tr(U * 2.3 * e, '#0a0116', 0);
        for (let i = 0; i < 11; i++) { const a = -Math.PI * 1.08 + i / 10 * Math.PI * 1.16, L = U * (17 + (i % 3) * 3) * e, ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.55 + U * 6.4 * e, mx = tx + Math.cos(a) * L * 0.55, my = ty + Math.sin(a) * L * 0.85 - U * 2 * e;
          for (const [cor, d] of [[rim, -U * 0.22], ['#0a0116', 0]]) { c.fillStyle = cor; c.beginPath(); c.moveTo(tx, ty + d); c.quadraticCurveTo(mx, my + d, ex, ey + d); const n = 9; for (let k = n; k >= 0; k--) { const t = k / n, px = (1 - t) * (1 - t) * tx + 2 * (1 - t) * t * mx + t * t * ex, py = (1 - t) * (1 - t) * ty + 2 * (1 - t) * t * my + t * t * ey, s = U * 4.4 * e * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)); c.lineTo(px + (k % 2 ? U * 0.5 * e * Math.sign(Math.cos(a)) : 0), py + (k % 2 ? s : s * 0.3) + d); } c.closePath(); c.fill(); } }
        for (const [dx, dy] of [[-1.1, 1.2], [0.9, 1.5], [0, 0.4]]) bola(c, tx + U * dx * e, ty + U * dy * e, U * 0.95 * e, '#0a0116');
      };
      palma(W * 0.055, H * 1.02, H * 0.6, U * 9, 1.15); palma(W * 0.005, H * 1.02, H * 0.42, -U * 2, 0.95); palma(W * 0.95, H * 1.02, H * 0.66, -U * 10, 1.2); palma(W * 0.995, H * 1.02, H * 0.44, U * 1, 0.9);
      for (const [x, w] of [[0, 17], [W, 20]]) { c.fillStyle = '#0a0116'; c.beginPath(); c.ellipse(x, H * 1.01, U * w, U * 5, 0, 0, TAU); c.fill(); c.strokeStyle = rim; c.lineWidth = U * 0.16; c.beginPath(); c.ellipse(x, H * 1.01, U * w, U * 5, 0, Math.PI, TAU); c.stroke(); }
    },
  };

  // 🕺 PISTA DE DANÇA (tema Festa; paisagem parada, para pôr atrás do confete): refletores, o globo e a pista de quadrados acesos
  CENAS.pista = {
    mini(c, W, H) { const r = sorte(19), q = ['#ffb300', '#ff4f8b', '#3ddcff', '#7ae582', '#b56bff']; for (let i = 0; i < 46; i++) { c.save(); c.translate(r() * W, r() * H * 0.94); c.rotate(r() * TAU); c.fillStyle = q[i % 5]; const s = H * (0.012 + r() * 0.012); c.fillRect(-s, -s * 0.5, s * 2, s); c.restore(); } },
    semear() {}, quadro() {},
    ceu(c, W, H) {
      const U = H / 100, hy = H * 0.72; c.fillStyle = grad(c, 0, 0, 0, hy, 0, '#120a1c', 0.6, '#2a1740', 1, '#5a2a6a'); c.fillRect(0, 0, W, H);
      // a treliça e os refletores
      const CORES = ['255,179,0', '255,79,139', '61,220,255', '181,107,255']; for (let i = 0; i < 8; i++) { const x = (i + 0.5) / 8 * W, alvo = W * (0.5 + (i - 3.5) * 0.045 + (i % 2 ? 0.18 : -0.18)), cor = CORES[i % 4]; c.fillStyle = grad(c, x, U * 6, alvo, H * 0.92, 0, 'rgba(' + cor + ',.42)', 0.6, 'rgba(' + cor + ',.12)', 1, 'rgba(' + cor + ',0)'); c.beginPath(); c.moveTo(x - U * 0.8, U * 6); c.lineTo(x + U * 0.8, U * 6); c.lineTo(alvo + U * 15, H * 0.95); c.lineTo(alvo - U * 15, H * 0.95); c.closePath(); c.fill(); }
      c.strokeStyle = '#4a3a62'; c.lineWidth = U * 0.4; c.beginPath(); c.moveTo(0, U * 2.4); c.lineTo(W, U * 2.4); c.moveTo(0, U * 5.2); c.lineTo(W, U * 5.2); for (let x = 0; x < W; x += U * 4) { c.moveTo(x, U * 2.4); c.lineTo(x + U * 2, U * 5.2); c.lineTo(x + U * 4, U * 2.4); } c.stroke();
      for (let i = 0; i < 8; i++) { const x = (i + 0.5) / 8 * W; c.fillStyle = '#241634'; c.fillRect(x - U * 1.5, U * 3.4, U * 3, U * 3); c.fillStyle = 'rgb(' + CORES[i % 4] + ')'; c.fillRect(x - U * 1.1, U * 6, U * 2.2, U * 0.9); }
      // o globo de espelhos
      const x = W * 0.5, y = H * 0.27, R = U * 9.6; c.fillStyle = gradR(c, x, y, R * 3.4, 0, 'rgba(255,240,255,.34)', 1, 'rgba(255,240,255,0)'); c.fillRect(x - R * 3.4, y - R * 3.4, R * 6.8, R * 6.8); c.strokeStyle = '#c9b8dd'; c.lineWidth = U * 0.36; c.beginPath(); c.moveTo(x, U * 5.2); c.lineTo(x, y - R); c.stroke(); bola(c, x, y, R, '#5c4a7a');
      const r = sorte(70); for (let l = -5; l <= 5; l++) { const a0 = Math.PI * (l - 0.5) / 11.4, a1 = Math.PI * (l + 0.5) / 11.4, w = R * Math.cos(Math.PI * l / 11.4); for (let k = 0; k < 13; k++) { const t0 = Math.sin((-1 + 2 * k / 13) * Math.PI / 2), t1 = Math.sin((-1 + 2 * (k + 1) / 13) * Math.PI / 2); c.fillStyle = ['#f6efff', '#c3afe6', '#9a86c4', '#ffd98a', '#7d69a6', '#9fe9ff', '#ff9fc4', '#dccff6'][Math.floor(r() * 8)]; c.fillRect(x + w * t0 + U * 0.07, y + R * Math.sin(a0) + U * 0.07, w * (t1 - t0) - U * 0.14, R * (Math.sin(a1) - Math.sin(a0)) - U * 0.14); } }
      for (const [dx, dy, s] of [[-0.35, -0.4, 1], [0.42, 0.1, 0.7]]) { const px = x + R * dx, py = y + R * dy; c.fillStyle = '#fff'; c.beginPath(); for (let k = 0; k < 8; k++) { const g = k * TAU / 8, d = U * 3.4 * s * (k % 2 ? 0.14 : 1); c.lineTo(px + Math.sin(g) * d, py - Math.cos(g) * d); } c.fill(); }
      for (let i = 0; i < 46; i++) { const a = r() * TAU, d = R * (1.7 + r() * 6), px = x + Math.cos(a) * d * 1.5, py = y + Math.sin(a) * d * 0.7; if (py < U * 7 || py > hy) continue; c.fillStyle = 'rgba(' + CORES[i % 4] + ',' + (0.14 + r() * 0.3).toFixed(2) + ')'; c.beginPath(); c.ellipse(px, py, U * (0.8 + r() * 0.9), U * (0.5 + r() * 0.5), a, 0, TAU); c.fill(); }
    },
    chao(c, W, H) {
      const U = H / 100, hy = H * 0.72, r = sorte(55), CORES = ['#ffb300', '#ff4f8b', '#3ddcff', '#b56bff', '#7ae582'], N = 16, F = 7, fy = (i) => hy + (H - hy) * Math.pow(i / F, 1.7), fx = (k, y) => W * 0.5 + (k - N / 2) * W / N * (0.92 + 1.5 * (y - hy) / (H - hy));
      c.fillStyle = '#150c20'; c.fillRect(0, hy, W, H - hy);
      for (let i = 0; i < F; i++) for (let k = -8; k < N + 8; k++) { const y0 = fy(i), y1 = fy(i + 1), t = r(); c.fillStyle = CORES[Math.floor(r() * 5)]; c.globalAlpha = t < 0.4 ? 0.12 : 0.3 + t * 0.55; const f = 0.07; c.beginPath(); c.moveTo(fx(k + f, y0), y0 + U * 0.1); c.lineTo(fx(k + 1 - f, y0), y0 + U * 0.1); c.lineTo(fx(k + 1 - f, y1), y1 - U * 0.1); c.lineTo(fx(k + f, y1), y1 - U * 0.1); c.closePath(); c.fill(); } c.globalAlpha = 1;
      c.fillStyle = grad(c, 0, hy, 0, H, 0, 'rgba(18,10,28,.72)', 0.35, 'rgba(18,10,28,.1)', 1, 'rgba(18,10,28,.35)'); c.fillRect(0, hy, W, H - hy);
      // o público no contraluz: cabeças, ombros e braços para cima
      for (let i = 0; i < 27; i++) { const x = (i + 0.2 + r() * 0.6) / 27 * W, s = U * (2 + r() * 0.8), y = H - s * (1.5 + r() * 1.7); c.fillStyle = c.strokeStyle = i % 2 ? '#0c0614' : '#130a1f'; bola(c, x, y, s); c.beginPath(); c.ellipse(x, y + s * 3, s * 2, s * 2.2, 0, 0, TAU); c.fill(); c.lineWidth = s * 0.72; c.lineCap = 'round'; for (const d of [-1, 1]) if (r() > 0.42) { c.beginPath(); c.moveTo(x + d * s * 1.5, y + s * 1.8); c.quadraticCurveTo(x + d * s * 2.5, y + s * 0.2, x + d * s * (1.5 + r()), y - s * (1.6 + r() * 1.4)); c.stroke(); } }
    },
  };

  // <<< cenas da v0.198
  // 🏞️ o que fica parado do cenário mora num canvas próprio, atrás do que se mexe (e o chão em outro, quando a cena o quer
  // na frente), desenhado só quando a cena, as cores, o idioma ou o tamanho da janela mudam — a cada quadro, custo zero.
  // Qual vale: 'efeito' = o do próprio efeito (só na camada «atrás»); 'nenhum'; ou o de outra cena, sempre atrás de tudo
  let ceuCv = null, chaoCv = null, cenaNaTela = '';
  const cenaDaVez = () => (op.cenario === 'nenhum' ? '' : op.cenario !== 'efeito' ? (CENAS[op.cenario] ? op.cenario : '')
    : (CENAS[efeito] && op.camada === 'atras' ? efeito : ''));
  const cenarioDoEfeito = () => op.camada === 'atras' && cenaDaVez() === efeito;
  function camadaParada(c, id, depois) {
    if (!c) { c = document.createElement('canvas'); c.id = id; c.setAttribute('aria-hidden', 'true'); }
    if (canvas.parentNode) { if (depois) canvas.parentNode.insertBefore(c, canvas.nextSibling); else canvas.parentNode.insertBefore(c, canvas); }
    return c;
  }
  // a parte de trás é opaca (a placa de vídeo nem precisa misturar): a cor de fundo do tema, o céu e, se nada passa atrás dele,
  // o chão. Uma cena com defeito não derruba a página
  function pintarFundo(c, cena, w, h) {
    c.width = w; c.height = h;
    const g = c.getContext('2d', { alpha: false });
    g.fillStyle = cores.fundo; g.fillRect(0, 0, w, h);
    pintar(cena.ceu, cena, g, w, h);
    if (!cena.naFrente) pintar(cena.chao, cena, g, w, h);
  }
  function pintar(parte, cena, g, w, h) { if (parte) { try { parte.call(cena, g, w, h); } catch (e) { setTimeout(() => { throw e; }); } } }
  function cenario() {
    const id = cenaDaVez(), cena = id ? CENAS[id] : null;
    // com a animação por cima de tudo, o cenário continua atrás da página
    const z = op.camada === 'frente' ? '-1' : (getComputedStyle(canvas).zIndex || '-1');
    CENAS.vila.luzes(id === 'vila', z);
    if (!cena) { for (const c of [ceuCv, chaoCv]) if (c) c.remove(); ceuCv = chaoCv = null; cenaNaTela = ''; return; }
    const k = Math.min(1.25, window.devicePixelRatio || 1), w = Math.max(1, Math.round(innerWidth * k)), h = Math.max(1, Math.round(innerHeight * k));
    const chave = [id, w, h, op.cores, op.cor1, op.cor2, op.cor3, cores.destaque, cores.fundo, window.OBS_I18N ? OBS_I18N.atual : '', cena.segueHorizonte ? alvo.horizonte : ''].join();
    if (chave !== cenaNaTela || !ceuCv.isConnected) {
      ceuCv = camadaParada(ceuCv, 'obs-tema-ceu', false);
      pintarFundo(ceuCv, cena, w, h);
      if (cena.naFrente) {
        chaoCv = camadaParada(chaoCv, 'obs-tema-chao', true);
        chaoCv.width = w; chaoCv.height = h;
        pintar(cena.chao, cena, ctx2d(chaoCv), w, h);
      } else if (chaoCv) { chaoCv.remove(); chaoCv = null; }
      cenaNaTela = chave;
    }
    for (const c of [ceuCv, chaoCv]) if (c) { c.style.opacity = String(op.opacidade / 100); c.style.zIndex = z; }
  }
  // 🏞️ a paisagem de uma cena num canvas qualquer, parada e com as cores do tema dela (a galeria dos temas)
  function miniatura(c, id, coresDoTema) {
    const cena = CENAS[id];
    if (!cena) return;
    const { horizonte, ...soCores } = coresDoTema;
    cores = { ...cores, ...soCores };
    if (horizonte) alvo = { ...alvo, horizonte };
    artes.clear();
    const k = Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(c.clientWidth * k)), h = Math.max(1, Math.round(c.clientHeight * k));
    pintarFundo(c, cena, w, h);
    pintar(cena.mini, cena, ctx2d(c), w, h); // um instante do efeito que anda na frente dela (só as que são feitas para isso)
    if (cena.naFrente) pintar(cena.chao, cena, ctx2d(c), w, h);
  }
  function medirCanvas() {
    artes.clear();
    escala = teto.res ? Math.min(1, window.devicePixelRatio || 1) * teto.res : Math.min(1.5, window.devicePixelRatio || 1);
    // os efeitos pesados desenham em meia resolução: barato na bateria
    if (efeito === 'aurora') escala = Math.min(escala, 0.5);
    W = Math.max(1, Math.round(innerWidth * escala));
    H = Math.max(1, Math.round(innerHeight * escala));
    canvas.width = W; canvas.height = H;
    restoRastro = 1; geracao++;
    // o canvas é fixo em inset:0 — em % ele acompanha até o 🔍 zoom do painel
    // (body.style.zoom), em que um tamanho em px cobriria só parte da tela
    canvas.style.width = '100%'; canvas.style.height = '100%';
  }
  const tam = () => op.tamanho / 100;
  const vel = () => Math.exp(lv);
  // 🌬 o ritmo da «vida» (balanço, giro, cintilação, tremular) e o do que é rápido por natureza (cadente, estouro):
  // acompanham a velocidade só de leve — devagar fica calmo, não congelado
  // (menos nos efeitos que já existiam antes da v0.193, quando não há um cenário atrás: quem os usa não vê diferença nenhuma)
  const vida = (v) => Math.pow(v, 0.35);
  const rapido = (v) => Math.pow(v, 0.2);
  const ANTIGOS = { aurora: 1, estrelas: 1, neve: 1, bolhas: 1, grade: 1, confete: 1 };
  // 🎞 a taxa variável: o quanto a coisa que mais mudou andou desde o desenho anterior, em px da tela (o brilho e o
  // giro contam em «px» também). andou(o, x, y, extra): o objeto o foi desenhado em x,y (px do canvas); mudou(px): direto
  // (geracao: o canvas mudou de tamanho — as posições antigas não valem para medir)
  const andou = (o, x, y, extra) => {
    if (o._x !== undefined && o._g === geracao) {
      const dx = Math.abs(x - o._x), dy = Math.abs(y - o._y);
      if (dx < W * 0.3 && dy < H * 0.3) { const d = Math.max(dx, dy) / escala + (extra || 0); if (d > mudanca) mudanca = d; }
    }
    o._x = x; o._y = y; o._g = geracao;
  };
  const mudou = (d) => { if (d > mudanca) mudanca = d; };
  function semear() {
    itens = [];
    extras = { poeira: [], nebulosa: [], cadentes: [], estouros: [] };
    const n = Math.round((20 + forcaAlvo * 90) * (alvo.quantidade / 100));
    if (efeito === 'estrelas') {
      for (let i = 0; i < n; i++) itens.push({ x: rnd(), y: rnd(), r: 0.7 + Math.pow(rnd(), 2.2) * 2.6, f: rnd() * 6.28, v: 0.5 + rnd() * 1.6, c: Math.floor(rnd() * 5), fl: 0, dx: (rnd() - 0.5) });
      for (let i = 0; i < n * 3; i++) extras.poeira.push({ x: rnd(), y: rnd(), r: 0.3 + rnd() * 0.6, f: rnd() * 6.28, v: 0.3 + rnd() * 0.8 });
      for (let i = 0; i < 3; i++) extras.nebulosa.push({ x: rnd(), y: rnd(), r: 0.25 + rnd() * 0.3, f: rnd() * 6.28, f2: rnd() * 6.28, c: i });
    }
    // ❄️ cada floco: profundidade p (os de perto são maiores, caem mais rápido e balançam mais largo), o seu ritmo de
    // balanço w (um a dois segundos por ida e volta, como floco de verdade) e a amplitude a
    if (efeito === 'neve') for (let i = 0; i < n; i++) { const p = rnd(); itens.push({ x: rnd(), y: rnd(), r: 1 + p * 3.2, v: 0.02 + p * 0.05, s: rnd() * 6.28, rot: rnd() * 6.28, vr: (rnd() - 0.5) * 2, p, w: (0.0042 - p * 0.0014) * (0.85 + rnd() * 0.3), a: 0.012 + p * 0.014 }); }
    if (efeito === 'bolhas') for (let i = 0; i < n * 0.5; i++) itens.push({ x: rnd(), y: rnd(), r: 3 + rnd() * 16, v: 0.02 + rnd() * 0.05, s: rnd() * 6.28, w: rnd() * 6.28, c: i % 3 });
    if (efeito === 'confete') {
      const formas = alvo.formas === 'mistas' ? ['ret', 'circ', 'estrela', 'fita'] : [{ retangulos: 'ret', circulos: 'circ', estrelas: 'estrela', fitas: 'fita' }[alvo.formas]];
      for (let i = 0; i < n; i++) itens.push({ x: rnd(), y: rnd(), w: 4 + rnd() * 7, h: 2 + rnd() * 5, v: 0.04 + rnd() * 0.08, a: rnd() * 6.28, va: (rnd() - 0.5) * 5, b: rnd() * 6.28, vb: 2 + rnd() * 4, c: i % 5, forma: formas[i % formas.length], brilha: rnd() < 0.25 });
    }
    // 🎆 os fogos nascem no desenho — itens = foguetes subindo e faíscas do estouro
    if (efeito === 'fogos') extras.fogos = { prox: 300 };
    // 🎏 2 a 4 cordões de bandeirinhas no alto, cada bandeirinha balançando no seu ritmo
    if (efeito === 'bandeirinhas') {
      const nc = Math.max(2, Math.min(4, Math.round(1 + 2 * (alvo.quantidade / 100))));
      for (let k = 0; k < nc; k++) {
        const nb = Math.round(14 + 10 * (alvo.quantidade / 100)), cd = { x0: -0.04 + rnd() * 0.06, x1: 1.04 - rnd() * 0.06, y0: 0.012 + k * 0.05 + rnd() * 0.015, y1: 0.012 + k * 0.055 + rnd() * 0.015, flecha: 0.04 + rnd() * 0.05, b: [] };
        for (let i = 0; i < nb; i++) cd.b.push({ u: (i + 0.5) / nb, c: Math.floor(rnd() * 6), f: rnd() * 6.28, w: 0.7 + rnd() * 0.6 });
        itens.push(cd);
      }
    }
    if (efeito === 'aurora') {
      for (let i = 0; i < alvo.faixas; i++) itens.push({ f: rnd() * 6.28, f2: rnd() * 6.28, f3: rnd() * 6.28, k: 1.5 + rnd() * 2.5, k2: 3 + rnd() * 4, y: 0.08 + (i / Math.max(1, alvo.faixas)) * 0.45 + rnd() * 0.08, alt: 0.28 + rnd() * 0.25, c: i % 3 });
      for (let i = 0; i < 60; i++) extras.poeira.push({ x: rnd(), y: rnd() * 0.7, r: 0.3 + rnd() * 0.7, f: rnd() * 6.28, v: 0.3 + rnd() * 0.8 });
    }
    if (CENAS[efeito]) CENAS[efeito].semear(n);
    if (efeito === 'grade') for (let i = 0; i < 70; i++) extras.poeira.push({ x: rnd(), y: rnd(), r: 0.3 + rnd() * 0.8, f: rnd() * 6.28, v: 0.3 + rnd() * 0.8 });
  }
  const PALETA_CONFETE = ['#ff5c5c', '#ffb300', '#4da3ff', '#43a047', '#ec407a'];
  function poeira(dt, ritmo, cor, base, limiteY) {
    // as estrelinhas de fundo (bem pequenas, piscando devagar — cada uma com a sua fase, que só anda)
    const k = dt * 0.001 * (0.5 + op.cintilacao / 100) * ritmo;
    for (const p of extras.poeira) {
      p.f += p.v * k;
      if (limiteY !== undefined && p.y > limiteY) continue;
      const a = base * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.f)));
      if (p._a !== undefined) mudou(Math.abs(a - p._a) * BRILHO_PX);
      p._a = a;
      ctx.fillStyle = rgba(cor, a);
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r * escala * tam(), 0, 6.28); ctx.fill();
    }
  }
  // ✨ uma estrela do James Webb: núcleo, halo e as pontas de difração (6
  // grandes em hexágono + 2 curtas na horizontal — a assinatura do telescópio)
  function estrelaWebb(x, y, r, cor, a, brilhoExtra) {
    const b = op.brilho / 100;
    desenharHalo(x, y, r * (4 + b * 9) * (1 + brilhoExtra), cor, a * (0.35 + b * 0.5));
    ctx.fillStyle = rgba('#ffffff', Math.min(1, a));
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill();
    if (!op.pontas || r < 1.1 * escala) return;
    const L = r * (6 + b * 16) * (1 + brilhoExtra * 1.6);
    const desenharPonta = (ang, comp, largura) => {
      const g = ctx.createLinearGradient(x, y, x + Math.cos(ang) * comp, y + Math.sin(ang) * comp);
      g.addColorStop(0, rgba('#ffffff', a * 0.9)); g.addColorStop(0.25, rgba(cor, a * 0.55)); g.addColorStop(1, rgba(cor, 0));
      ctx.strokeStyle = g; ctx.lineWidth = largura;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * comp, y + Math.sin(ang) * comp); ctx.stroke();
    };
    const n = op.pontas;
    const base = n === 6 ? -Math.PI / 2 : n === 4 ? 0 : -Math.PI / 8;
    for (let i = 0; i < n; i++) desenharPonta(base + (i * 2 * Math.PI) / n, L, Math.max(0.6, r * 0.35));
    if (n === 6) { desenharPonta(0, L * 0.45, Math.max(0.5, r * 0.25)); desenharPonta(Math.PI, L * 0.45, Math.max(0.5, r * 0.25)); }
  }
  // 🌬 a cada quadro, os números na tela andam um pouco na direção do pedido (por tempo, igual a 30 ou a 60 quadros)
  function deslizar(dt) {
    const passo = (tau) => 1 - Math.exp(-dt / tau);
    deslizando = Math.abs(Math.log(alvo.velocidade / 100) - lv) > 0.0005 || Math.abs(forcaAlvo - forca) > 0.0005;
    for (const k in SUAVES) {
      const a = alvo[k], b = op[k];
      if (a === b || typeof a !== 'number') continue;
      deslizando = true;
      const n = b + (a - b) * passo(SUAVES[k]);
      op[k] = Math.abs(a - n) < 0.02 ? a : n;
    }
    const lAlvo = Math.log(alvo.velocidade / 100);
    lv += (lAlvo - lv) * passo(TAU_VELOCIDADE);
    if (Math.abs(lAlvo - lv) < 0.0005) lv = lAlvo;
    op.velocidade = Math.exp(lv) * 100;
    forca += (forcaAlvo - forca) * passo(TAU_FORCA);
    if (Math.abs(forcaAlvo - forca) < 0.0005) forca = forcaAlvo;
    op.intensidade = forca * 100;
  }
  let quebrou = '';
  function desenhar(t, dt) {
    deslizar(dt);
    const v = vel(), antigo = !!ANTIGOS[efeito] && !cenaDaVez(), vV = antigo ? v : vida(v), rap = antigo ? v : rapido(v);
    relogio += dt * v; relogioVida += dt * vV;
    const R = relogio / 1000, RV = relogioVida / 1000;
    // rastro: em vez de limpar, apaga só um pouco do quadro anterior — por TEMPO (o mesmo rastro a 30 ou a 60 quadros)
    // e de uma vez quando junta o bastante (apagar 4% por quadro deixava, pelo arredondamento de 8 bits, uma
    // sombra que nunca sumia)
    const reter = (op.rastro / 100) * 0.92;
    if (reter > 0.004 && efeito !== 'aurora' && efeito !== 'grade' && !CENAS[efeito]) {
      restoRastro *= Math.pow(reter, dt / 33.333);
      const apagar = 1 - restoRastro;
      if (apagar >= 0.08 || reter < 0.5) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = `rgba(0,0,0,${Math.min(1, apagar)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
        restoRastro = 1;
      }
    } else { ctx.clearRect(0, 0, W, H); restoRastro = 1; }
    const P = paleta();
    // 🌬 o vento vem em rajadas suaves (±22%, sem ritmo fixo), como lá fora
    const rajada = op.vento && !antigo ? 1 + 0.22 * Math.sin(RV * 0.41) * Math.sin(RV * 0.13 + 1.3) : 1;
    const vento = (op.vento / 100) * 0.00012 * v * rajada;
    if (CENAS[efeito]) {
      // uma cena com defeito não derruba a página nem enche o registro: avisa uma vez, limpa o canvas e tenta de novo no próximo quadro
      try { CENAS[efeito].quadro({ dt, t, v, vV, rap, R, RV, P, vento, U: H / 100, k: tam(), solo: cenarioDoEfeito() }); } catch (e) {
        canvas.width = W;
        if (quebrou !== efeito) { quebrou = efeito; setTimeout(() => { throw e; }); }
      }
      soltar(); ctx.globalCompositeOperation = 'source-over';
    } else if (efeito === 'aurora') {
      // 🌌 cortinas de luz ondulando (cada faixa numa cor irmã), com
      // estrelinhas atrás e um brilho respirando
      ctx.globalCompositeOperation = claro ? 'multiply' : 'lighter';
      poeira(dt, antigo ? 1 : vV, cores.particula, 0.7 * forca, 0.75);
      const passo = Math.max(2, Math.round(4 * escala));
      const coresAurora = op.cores === 'personalizadas' ? P : [corGirar(cores.destaque, -40, 0.15, 0.05), cores.destaque, corGirar(cores.destaque, 60, 0.1, 0.1)];
      itens.forEach((a, i) => {
        const cor = coresAurora[a.c % coresAurora.length];
        // as ondas andam com o caminho; o respirar e o tremular, com a vida
        const alt = a.alt * H * tam() * (0.85 + 0.15 * Math.sin(RV * 0.4 + a.f3));
        const alfa = (0.14 + 0.32 * forca) * (0.6 + op.brilho / 100 * 0.6);
        if (!a._y) { a._y = []; a._b = []; }
        for (let x = 0, j = 0; x <= W; x += passo, j++) {
          const u = x / W;
          const onda = Math.sin(u * a.k * 6.28 + R * 0.35 + a.f) * 0.5 + Math.sin(u * a.k2 * 6.28 - R * 0.6 + a.f2) * 0.25;
          const y0 = (a.y + onda * 0.08) * H;
          const brilhoCol = 0.55 + 0.45 * Math.sin(u * 9 + RV * 1.3 + a.f2 + i);
          if (!(j & 7)) { const q = j >> 3; if (a._y[q] !== undefined && a._g === geracao) mudou(Math.abs(y0 - a._y[q]) / escala + Math.abs(brilhoCol - a._b[q]) * alfa * BRILHO_PX); a._y[q] = y0; a._b[q] = brilhoCol; a._g = geracao; }
          const g = ctx.createLinearGradient(0, y0, 0, y0 + alt);
          g.addColorStop(0, rgba(cor, 0)); g.addColorStop(0.18, rgba(cor, alfa * brilhoCol)); g.addColorStop(0.5, rgba(cor, alfa * 0.6 * brilhoCol)); g.addColorStop(1, rgba(cor, 0));
          ctx.fillStyle = g;
          ctx.fillRect(x, y0, passo, alt);
        }
      });
      ctx.globalCompositeOperation = 'source-over';
    } else if (efeito === 'estrelas') {
      ctx.globalCompositeOperation = claro ? 'source-over' : 'lighter';
      const PE = paletaEstrelas();
      // nebulosa: nuvens coloridas bem suaves, à deriva
      if (op.nebulosa > 0) {
        for (const nb of extras.nebulosa) {
          const cx = (nb.x + 0.06 * Math.sin(R * 0.05 + nb.f)) * W, cy = (nb.y + 0.05 * Math.cos(R * 0.04 + nb.f2)) * H;
          const r = nb.r * Math.max(W, H) * tam();
          andou(nb, cx, cy);
          const cor = op.cores === 'personalizadas' ? P[nb.c % 3] : [cores.destaque, corGirar(cores.destaque, 120, 0.1, 0), corGirar(cores.destaque, -100, 0.1, 0)][nb.c];
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          g.addColorStop(0, rgba(cor, (op.nebulosa / 100) * (claro ? 0.12 : 0.22) * forca)); g.addColorStop(1, rgba(cor, 0));
          ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
      }
      poeira(dt, antigo ? 1 : vV, claro ? cores.destaque : '#ffffff', (0.25 + forca * 0.5), undefined);
      const cint = op.cintilacao / 100;
      const kTw = dt * 0.001 * (0.4 + cint * 2.6) * (antigo ? 1 : vV);
      for (const s of itens) {
        // deriva lenta (paralaxe: as maiores andam mais) e a cintilação (cada estrela com a sua fase, que só anda)
        s.x += s.dx * 0.000004 * dt * v * s.r + vento * 0.2 * dt;
        if (s.x > 1.02) s.x -= 1.04; if (s.x < -0.02) s.x += 1.04;
        if (s.fl > 0) s.fl = Math.max(0, s.fl - dt * 0.0012 * rap); else if (rnd() < 0.00025 * dt * vV * (0.3 + cint)) s.fl = 1;
        s.f += s.v * kTw;
        const tw = 0.55 + 0.45 * Math.sin(s.f);
        const a = tw * (0.45 + forca * 0.55);
        // (o clarão acende de uma vez — nenhum compasso deixa isso macio —, então só o apagar dele conta)
        andou(s, s.x * W, s.y * H, ((s._a !== undefined ? Math.abs(a - s._a) : 0) + (s._fl !== undefined && s.fl < s._fl ? s._fl - s.fl : 0)) * BRILHO_PX);
        s._a = a; s._fl = s.fl;
        estrelaWebb(s.x * W, s.y * H, s.r * escala * tam(), PE[s.c % PE.length], claro ? a * 0.9 : a, s.fl * (0.5 + cint));
      }
      // ☄️ estrelas cadentes: devagar elas aparecem menos, mas passam rápidas como de verdade
      if (op.cadentes > 0 && !terminando && rnd() < (op.cadentes / 100) * 0.0008 * dt * vV) {
        const dir = op.vento < -30 ? -1 : 1;
        extras.cadentes.push({ x: dir > 0 ? rnd() * 0.7 : 0.3 + rnd() * 0.7, y: rnd() * 0.4, vx: dir * (0.00055 + rnd() * 0.0004), vy: 0.00035 + rnd() * 0.0003, vida: 0, c: Math.floor(rnd() * PE.length) });
        // uma cadente nasceu: o compasso sobe já neste quadro (ela é rápida)
        const m0 = extras.cadentes[extras.cadentes.length - 1];
        mudou((Math.hypot(m0.vx * W, m0.vy * H) / escala) * dt * rap);
      }
      extras.cadentes = extras.cadentes.filter((m) => m.vida < 1);
      for (const m of extras.cadentes) {
        m.x += m.vx * dt * rap; m.y += m.vy * dt * rap; m.vida += dt * 0.0011 * rap;
        const a = Math.sin(m.vida * Math.PI) * (0.5 + forca * 0.5);
        const comp = 90 * escala * tam() * (0.8 + op.brilho / 100);
        const x = m.x * W, y = m.y * H, nx = m.vx / Math.hypot(m.vx, m.vy), ny = m.vy / Math.hypot(m.vx, m.vy);
        andou(m, x, y);
        const g = ctx.createLinearGradient(x, y, x - nx * comp, y - ny * comp);
        g.addColorStop(0, rgba('#ffffff', a)); g.addColorStop(0.3, rgba(PE[m.c], a * 0.6)); g.addColorStop(1, rgba(PE[m.c], 0));
        ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, 1.6 * escala * tam());
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - nx * comp, y - ny * comp); ctx.stroke();
        desenharHalo(x, y, 7 * escala * tam(), PE[m.c], a);
      }
      ctx.globalCompositeOperation = 'source-over';
    } else if (efeito === 'neve') {
      // ❄️ três profundidades (os flocos grandes caem mais rápido e giram), cristais de seis braços, vento em rajadas
      // e um halo suave. 🌬 Cada floco balança no seu ritmo natural (a velocidade quase não mexe nele), freia
      // de leve nas pontas do balanço (como folha caindo) e, com a queda lenta, fica mais solto no ar.
      // Sem cenário, a neve cai como sempre caiu
      const cor = op.cores === 'personalizadas' ? op.cor1 : cores.particula;
      const ritmo = 0.75 + 0.25 * vV;
      const solto = 1 + 0.35 * Math.max(0, 1 - v);
      const balanco = (f) => (antigo ? 0.001 * v : f.w * ritmo), largo = (f) => (antigo ? 0.02 : f.a * solto);
      for (const f of itens) {
        const freio = antigo ? 1 : 1 + 0.16 * Math.cos(2 * f.s);
        f.y += f.v * dt * (0.5 + forca) * 0.06 * v * freio; f.s += dt * balanco(f); f.rot += f.vr * dt * 0.0006 * vV;
        f.x += vento * dt * (0.5 + f.p);
        if (f.y > 1.05) { if (terminando) { f.fora = 1; continue; } f.y = -0.05; f.x = rnd(); }
        if (f.x > 1.03) f.x -= 1.06; if (f.x < -0.03) f.x += 1.06;
        const x = (f.x + Math.sin(f.s) * largo(f)) * W, y = f.y * H;
        const r = f.r * escala * tam();
        andou(f, x, y, op.flocos === 'cristais' && f.p > 0.45 ? f.r * tam() * 1.6 * Math.abs(f.vr * dt * 0.0006 * vV) : 0);
        const a = (0.45 + forca * 0.45) * (0.5 + f.p * 0.5);
        if (op.brilho > 0) desenharHalo(x, y, r * (1.5 + op.brilho / 100 * 2.5), cor, a * 0.35 * (op.brilho / 100 + 0.2));
        if (op.flocos === 'cristais' && f.p > 0.45) {
          ctx.strokeStyle = rgba(cor, a); ctx.lineWidth = Math.max(0.8, r * 0.28);
          ctx.save(); ctx.translate(x, y); ctx.rotate(f.rot);
          for (let k = 0; k < 6; k++) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 1.6); ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.45, -r * 1.25); ctx.moveTo(0, -r * 0.9); ctx.lineTo(-r * 0.45, -r * 1.25); ctx.stroke();
          }
          ctx.restore();
        } else {
          ctx.fillStyle = rgba(cor, a);
          ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, 6.28); ctx.fill();
        }
      }
    } else if (efeito === 'bolhas') {
      // 🫧 bolhas com borda iridescente, reflexo de luz, balanço e estouro (o balanço e o tremor no ritmo da vida;
      // o estouro, rápido como é)
      const [c1, c2, c3] = P;
      ctx.lineWidth = 1.3 * escala;
      for (const b of itens) {
        b.y -= b.v * dt * (0.5 + forca) * 0.05 * v; b.s += dt * 0.0015 * vV; b.w += dt * 0.004 * vV;
        b.x += vento * dt;
        if (b.x > 1.05) b.x -= 1.1; if (b.x < -0.05) b.x += 1.1;
        if (b.y < -0.08 || (b.y < 0.25 && rnd() < 0.0004 * dt * v)) {
          if (b.y >= -0.08) extras.estouros.push({ x: b.x, y: b.y, r: b.r, vida: 0, c: b.c });
          if (terminando) { b.fora = 1; continue; }
          b.y = 1.08; b.x = rnd();
        }
        const x = (b.x + Math.sin(b.s) * 0.015) * W, y = b.y * H;
        const r = b.r * escala * tam();
        andou(b, x, y, b.r * tam() * 0.06 * dt * 0.004 * vV);
        const sx = 1 + 0.06 * Math.sin(b.w), sy = 1 - 0.06 * Math.sin(b.w);
        ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy);
        const cor = [c2, c1, c3][b.c % 3];
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        g.addColorStop(0, rgba(cor, 0.02 + forca * 0.05)); g.addColorStop(0.85, rgba(cor, 0.06 + forca * 0.12)); g.addColorStop(1, rgba(cor, 0.3 + forca * 0.4));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.fill();
        if (op.reflexo) {
          const anel = ctx.createLinearGradient(-r, -r, r, r);
          anel.addColorStop(0, rgba(c1, 0.55 + forca * 0.35)); anel.addColorStop(0.5, rgba(cor, 0.35 + forca * 0.4)); anel.addColorStop(1, rgba(c3, 0.55 + forca * 0.35));
          ctx.strokeStyle = anel; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.stroke();
          ctx.fillStyle = rgba('#ffffff', 0.35 + forca * 0.45);
          ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.22, r * 0.12, -0.7, 0, 6.28); ctx.fill();
          if (op.brilho > 0) desenharHalo(0, 0, r * (1.2 + op.brilho / 100), cor, 0.12 * (op.brilho / 100) * forca);
        } else {
          ctx.strokeStyle = rgba(cor, 0.3 + forca * 0.5); ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.stroke();
        }
        ctx.restore();
      }
      extras.estouros = extras.estouros.filter((e) => e.vida < 1);
      for (const e of extras.estouros) {
        e.vida += dt * 0.004 * rap;
        mudou(e.r * tam() * 0.96 * dt * 0.004 * rap);
        const r = e.r * escala * tam() * (1 + e.vida * 0.8);
        ctx.strokeStyle = rgba([c2, c1, c3][e.c % 3], (1 - e.vida) * 0.7); ctx.lineWidth = 1.5 * escala;
        ctx.beginPath(); ctx.arc(e.x * W, e.y * H, r, 0, 6.28); ctx.stroke();
        for (let k = 0; k < 6; k++) { const ang = (k / 6) * 6.28; ctx.beginPath(); ctx.arc(e.x * W + Math.cos(ang) * r * 1.2, e.y * H + Math.sin(ang) * r * 1.2, Math.max(0, 1.2 * escala * (1 - e.vida)), 0, 6.28); ctx.fillStyle = rgba(c1, 1 - e.vida); ctx.fill(); }
      }
    } else if (efeito === 'grade') {
      // 🕹️ sintetizador anos 80: sol listrado no horizonte, grade neon
      // correndo para a pessoa, estrelas em cima e o brilho do horizonte
      const horizonte = H * (op.horizonte / 100);
      const [c1, c2, c3] = op.cores === 'personalizadas' ? P : [cores.destaque, corGirar(cores.destaque, 45, 0.15, 0.1), corGirar(cores.destaque, -50, 0.1, 0.05)];
      poeira(dt, antigo ? 1 : vV, cores.particula, 0.5 + forca * 0.4, op.horizonte / 100 - 0.02);
      // as linhas e as listras andam acumulando: trocar a velocidade (ou a força) não as faz pular de lugar
      const dRol = (dt / 1000) * (0.3 + forca * 0.8) * v, dLis = (dt / 1000) * 0.08 * v;
      rolagem = (rolagem + dRol) % 1;
      listras = (listras + dLis) % 1;
      // o que anda mais rápido: a linha lá embaixo (perto da pessoa) e as listras do sol
      mudou(Math.max((2 * (H - horizonte) * dRol) / Math.round(12 * Math.max(0.5, alvo.quantidade / 100)), op.sol ? (2 * H * 0.22 * tam() * dLis) / 7 : 0) / escala);
      if (op.sol) {
        const Rs = H * 0.22 * tam();
        const cx = W / 2, cy = horizonte;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, horizonte); ctx.clip();
        desenharHalo(cx, cy, Rs * (1.6 + op.brilho / 100), c2, 0.35 * forca + 0.1);
        const g = ctx.createLinearGradient(0, cy - Rs, 0, cy);
        g.addColorStop(0, rgba(c3, 0.95)); g.addColorStop(1, rgba(c2, 0.95));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rs, Math.PI, 0); ctx.fill();
        // as listras do sol sobem devagar
        ctx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 7; i++) {
          const f = ((i + listras) / 7);
          const yy = cy - Rs * (1 - f * f);
          const alt = Rs * 0.035 * (0.4 + f);
          ctx.fillRect(cx - Rs, yy, Rs * 2, alt);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
      }
      const brilhoH = ctx.createLinearGradient(0, horizonte - H * 0.08, 0, horizonte + H * 0.12);
      brilhoH.addColorStop(0, rgba(c1, 0)); brilhoH.addColorStop(0.4, rgba(c1, 0.18 * forca + 0.05)); brilhoH.addColorStop(1, rgba(c1, 0));
      ctx.fillStyle = brilhoH; ctx.fillRect(0, horizonte - H * 0.08, W, H * 0.2);
      const chao = ctx.createLinearGradient(0, horizonte, 0, H);
      chao.addColorStop(0, rgba(c1, 0.03)); chao.addColorStop(1, rgba(c1, 0.14 * forca + 0.04));
      ctx.fillStyle = chao; ctx.fillRect(0, horizonte, W, H - horizonte);
      ctx.globalCompositeOperation = claro ? 'source-over' : 'lighter';
      const linha = (x1, y1, x2, y2, a) => {
        if (op.brilho > 0) { ctx.strokeStyle = rgba(c1, a * 0.35 * (op.brilho / 100)); ctx.lineWidth = 5 * escala; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
        ctx.strokeStyle = rgba(c1, a); ctx.lineWidth = 1.2 * escala; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      };
      const nLinhas = Math.round(12 * Math.max(0.5, alvo.quantidade / 100));
      for (let i = 0; i < nLinhas; i++) {
        const f = ((i + rolagem) / nLinhas);
        const y = horizonte + (H - horizonte) * f * f;
        linha(0, y, W, y, (0.2 + f * 0.8) * (0.3 + forca * 0.6));
      }
      const nCol = Math.round(8 * Math.max(0.5, alvo.quantidade / 100));
      for (let i = -nCol; i <= nCol; i++) linha(W / 2 + i * W * 0.04, horizonte, W / 2 + i * W * (0.28 * (8 / nCol)), H, 0.25 + forca * 0.5);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba(cores.particula, 0.3); ctx.lineWidth = 1 * escala;
      ctx.beginPath(); ctx.moveTo(0, horizonte); ctx.lineTo(W, horizonte); ctx.stroke();
    } else if (efeito === 'confete') {
      // 🎉 formas variadas girando em dois eixos, fitas ondulando, brilhinhos (o giro no ritmo da vida)
      const paletaC = op.cores === 'personalizadas' ? [op.cor1, op.cor2, op.cor3, corGirar(op.cor2, 40), corGirar(op.cor3, -40)] : PALETA_CONFETE;
      for (const c of itens) {
        c.y += c.v * dt * (0.4 + forca) * 0.05 * v; c.a += c.va * dt * 0.001 * vV; c.b += c.vb * dt * 0.001 * vV;
        c.x += vento * dt + Math.sin(c.b) * 0.00004 * dt * (antigo ? 1 : 0.6 + 0.4 * vV);
        if (c.y > 1.06) { if (terminando) { c.fora = 1; continue; } c.y = -0.06; c.x = rnd(); }
        if (c.x > 1.03) c.x -= 1.06; if (c.x < -0.03) c.x += 1.06;
        const cor = paletaC[c.c % paletaC.length];
        const x = (c.x + Math.sin(c.a) * 0.01) * W, y = c.y * H;
        const w = c.w * escala * tam(), h = c.h * escala * tam();
        andou(c, x, y, c.w * tam() * 0.5 * (Math.abs(c.va) + Math.abs(c.vb)) * dt * 0.001 * vV);
        const a = 0.6 + forca * 0.4;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(c.a);
        ctx.scale(Math.max(0.15, Math.abs(Math.cos(c.b))), 1); // o giro no outro eixo
        ctx.fillStyle = rgba(cor, a);
        if (c.forma === 'circ') { ctx.beginPath(); ctx.arc(0, 0, w / 2, 0, 6.28); ctx.fill(); }
        else if (c.forma === 'estrela') {
          ctx.beginPath();
          for (let k = 0; k < 10; k++) { const rr = k % 2 ? w * 0.28 : w * 0.6; const ang = (k / 10) * 6.28 - Math.PI / 2; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
          ctx.closePath(); ctx.fill();
        } else if (c.forma === 'fita') {
          ctx.strokeStyle = rgba(cor, a); ctx.lineWidth = Math.max(1, h * 0.6);
          ctx.beginPath();
          for (let k = -3; k <= 3; k++) ctx.lineTo(k * w * 0.5, Math.sin(k * 1.3 + c.b) * h * 0.9);
          ctx.stroke();
        } else ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        if (c.brilha && op.brilho > 0) { ctx.globalCompositeOperation = 'lighter'; desenharHalo(x, y, w * (0.8 + op.brilho / 100), cor, 0.25 * (op.brilho / 100) * (0.5 + 0.5 * Math.sin(c.b * 2))); ctx.globalCompositeOperation = 'source-over'; }
      }
    } else if (efeito === 'fogos') {
      // 🎆 o foguete sobe com um rastro e estoura numa esfera de faíscas que se abrem, caem com o peso e apagam
      // (algumas piscando); quantidade = quantos por vez, intensidade = o tamanho dos estouros, brilho = o clarão
      const F = extras.fogos || (extras.fogos = { prox: 300 });
      const paletaF = op.cores === 'personalizadas' ? [op.cor1, op.cor2, op.cor3] : ['#ffd54f', '#ff5252', '#40c4ff', '#69f0ae', '#ea80fc', '#ffffff', cores.destaque];
      F.prox -= dt * v;
      if (!terminando && F.prox <= 0) {
        const cor = paletaF[Math.floor(rnd() * paletaF.length)];
        itens.push({ t: 'f', x: 0.1 + rnd() * 0.8, y: 1.02, vy: -(0.00045 + rnd() * 0.00025), alvoY: 0.12 + rnd() * 0.33, cor, cor2: rnd() < 0.35 ? paletaF[Math.floor(rnd() * paletaF.length)] : cor });
        F.prox = (2600 - 1600 * forca) / Math.max(0.2, alvo.quantidade / 100) * (0.5 + rnd());
      }
      ctx.globalCompositeOperation = claro ? 'source-over' : 'lighter';
      const novos = [], freio = Math.exp(-0.0021 * dt * v), g = 0.00000033;
      for (const p of itens) {
        if (p.t === 'f') {
          p.y += p.vy * dt * v; p.x += vento * dt * 0.3;
          const x = p.x * W, y = p.y * H; andou(p, x, y);
          ctx.strokeStyle = rgba(p.cor, 0.35); ctx.lineWidth = Math.max(1, 1.2 * escala);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 18 * escala); ctx.stroke();
          ctx.fillStyle = rgba(p.cor, 0.95); ctx.beginPath(); ctx.arc(x, y, 1.7 * escala, 0, 6.28); ctx.fill();
          if (p.y <= p.alvoY) {
            p.fora = 1;
            const n = Math.round((40 + 60 * forca) * (0.6 + rnd() * 0.6)), v0 = (0.00025 + 0.00035 * forca) * tam();
            for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + rnd() * 0.25, s = v0 * (0.55 + rnd() * 0.55);
              novos.push({ t: 'c', x: p.x, y: p.y, vx: Math.cos(a) * s * (H / W), vy: Math.sin(a) * s, vida: 1, dur: 1300 + rnd() * 1000, cor: i % 3 ? p.cor : p.cor2, pisca: rnd() < 0.4 }); }
            if (op.brilho > 0) desenharHalo(x, y, 70 * escala * tam() * (0.5 + forca), p.cor, 0.4 * (op.brilho / 100));
          }
        } else {
          p.vida -= dt * v / p.dur; if (p.vida <= 0) { p.fora = 1; continue; }
          p.vx *= freio; p.vy = p.vy * freio + g * dt * v;
          p.x += (p.vx + vento * 0.2) * dt * v; p.y += p.vy * dt * v;
          const x = p.x * W, y = p.y * H; andou(p, x, y);
          const piscou = p.pisca ? 0.55 + 0.45 * Math.sin(RV * 25 + p.x * 50) : 1, a = Math.max(0, p.vida) * piscou * (0.6 + 0.4 * forca);
          ctx.fillStyle = rgba(p.cor, a); ctx.beginPath(); ctx.arc(x, y, (0.9 + 1.4 * p.vida) * escala * tam(), 0, 6.28); ctx.fill();
        }
      }
      itens = itens.filter((p) => !p.fora).concat(novos);
      ctx.globalCompositeOperation = 'source-over';
    } else if (efeito === 'bandeirinhas') {
      // 🎏 os cordões fazem barriga e cada bandeirinha (o recorte de rabo de andorinha) balança com o vento, no seu ritmo
      const paletaB = op.cores === 'personalizadas' ? [op.cor1, op.cor2, op.cor3, corGirar(op.cor1, 60), corGirar(op.cor2, -60), corGirar(op.cor3, 120)] : ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#d81b60'];
      const bal = (0.25 + 0.75 * forca) * (0.6 + Math.abs(op.vento) / 100), lw = 14 * escala * tam(), lh = 18 * escala * tam();
      for (const cd of itens) {
        if (!cd.b) continue;
        const pt = (u) => [(cd.x0 + (cd.x1 - cd.x0) * u) * W, (cd.y0 + (cd.y1 - cd.y0) * u + cd.flecha * 4 * u * (1 - u)) * H];
        ctx.strokeStyle = rgba('#d8c7a2', 0.6); ctx.lineWidth = Math.max(1, 1.1 * escala);
        ctx.beginPath(); for (let k = 0; k <= 24; k++) { const [x, y] = pt(k / 24); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke();
        for (const b of cd.b) {
          const [x, y] = pt(b.u), ang = Math.sin(RV * (1.1 + b.w) + b.f) * 0.22 * bal + (op.vento / 100) * 0.15;
          mudou(Math.abs(ang - (b._a || 0)) * lh / escala); b._a = ang;
          ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
          ctx.fillStyle = rgba(paletaB[b.c % paletaB.length], 0.82 + 0.18 * forca);
          ctx.beginPath(); ctx.moveTo(-lw / 2, 0); ctx.lineTo(lw / 2, 0); ctx.lineTo(lw / 2, lh); ctx.lineTo(0, lh * 0.7); ctx.lineTo(-lw / 2, lh); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
    }
  }
  // 🖥 a tela: os intervalos entre os quadros que o navegador dá (60, 144, 240… até 1500 Hz ou mais — sem teto); o
  // quartil de baixo é o compasso dela (quadro atrasado não conta). E quantos quadros ela perdeu (para o governador)
  function medirTela(t) {
    if (tTela) {
      const d = t - tTela;
      if (d > 0.25 && d < 120) { intervalos.push(d); if (intervalos.length > 120) intervalos.shift(); }
      chamadas++;
      if (medida && d > quadroTela * 1.6 && d < 250) perdidos += Math.round(d / quadroTela) - 1;
    }
    tTela = t;
    if (intervalos.length >= 24 && (!medida || ++contaMedida >= 30)) {
      contaMedida = 0;
      const s = intervalos.slice().sort((a, b) => a - b);
      hzEntregue = hzArredondado(1000 / s[Math.floor(s.length * 0.25)]);
      // a tela é a MELHOR medida: com a página ocupada o navegador entrega menos quadros, mas a tela continua a mesma
      // (e aí os quadros que faltam contam como perdidos). Menor por 1 min seguido (a janela foi para outro monitor, ou
      // o navegador passou a economizar): vale a nova
      if (!medida || hzEntregue >= hzTela || t - tMelhor > 60000) { hzTela = hzEntregue; quadroTela = 1000 / hzTela; }
      if (hzEntregue >= hzTela) tMelhor = t;
      medida = true;
    }
  }
  // o teto da página (o Guarda da Live), em quadros por segundo
  const tetoQps = () => Math.min(teto.qps || Infinity, teto.fracao ? hzTela * teto.fracao : Infinity);
  // 🎞 o compasso de agora (sem mexer em nada — o painel e os testes leem na hora): de quantos em quantos quadros da tela
  // desenhar (n; 0 = espalhado por tempo) e quantos quadros por segundo isso dá. Sempre um N certinho (144 Hz a 72 = um
  // sim, um não — liso); só um número manual que não divide a tela (100 numa de 144 Hz) é espalhado por tempo, na média
  function decidir() {
    const hz = hzTela, cap = Math.min(tetoQps(), alvo.fluidez === 'manual' ? Infinity : capCusto, alvo.fluidez === 'leve' ? QPS_LEVE : Infinity, hz);
    if (alvo.fluidez === 'manual') {
      const q = Math.max(1, Math.min(alvo.qps, cap));
      if (alvo.qps <= cap) {           // o número escolhido é quem manda
        const n = Math.max(1, Math.round(hz / q));
        return Math.abs(hz / n - q) > q * 0.05 ? { n: 0, q } : { n, q: hz / n };
      }
      const n = Math.max(1, Math.ceil(hz / q - 0.03));   // o teto da página manda: nunca acima dele
      return { n, q: hz / n };
    }
    // leve e automática: o menor compasso que dá conta do movimento (nunca acima do teto, nunca abaixo de 1 por segundo)
    const precisa = Math.max(1, Math.min(necessidade, hz));
    const n = Math.min(Math.max(1, Math.floor(hz / precisa + 0.03), Math.ceil(hz / Math.max(1, cap) - 0.03)), Math.max(1, Math.round(hz)));
    return { n, q: hz / n };
  }
  // é a vez de desenhar?
  function vez(t) {
    const d = decidir();
    nAgora = d.n; qpsAgora = d.q;
    if (!d.n) {
      const periodo = 1000 / d.q;
      if (forcar || !proximo || t - proximo > periodo * 2) proximo = t;
      if (!forcar && t < proximo - quadroTela / 2) return false;
      proximo += periodo; forcar = false; pulados = 0;
      return true;
    }
    proximo = 0;
    if (forcar) { forcar = false; pulados = 0; return true; }
    if (++pulados < d.n) return false;
    pulados = 0;
    return true;
  }
  // 🎞 o governador (a cada 2 s): o quanto desenhar custa e quantos quadros a tela perdeu. Caro demais (mais de 45% do
  // tempo entre dois desenhos) ou a tela perdendo quadros: segura o máximo; leve de novo por 8 s, solta 25% (até sumir
  // o limite). Se o peso não é dela, não adianta parar: vai até 30 na automática e até 15 na leve. Na manual, nada
  // disso: vale o número da pessoa
  function governar(gasto, t) {
    custo = custo ? custo + (gasto - custo) * 0.06 : gasto;
    desenhosJanela++;
    if (!tJanela) { tJanela = t; return; }
    const janela = t - tJanela;
    if (janela < 2000) return;
    perdaPct = Math.round((perdidos / Math.max(1, chamadas + perdidos)) * 1000) / 10;
    qpsMedido = Math.round(((desenhosJanela - 1) * 1000 / janela) * 10) / 10;
    chamadas = 0; perdidos = 0; desenhosJanela = 1; tJanela = t;
    if (alvo.fluidez === 'manual' || !medida) return;
    const perda = perdaPct / 100, orcamento = 1000 / Math.max(1, qpsAgora);
    const cara = custo > orcamento * 0.45, piso = alvo.fluidez === 'leve' ? 15 : 30;
    if (cara || (perda > 0.1 && qpsAgora > piso)) {
      capCusto = Math.max(cara ? 1 : 15, Math.min(qpsAgora * 0.8, 450 / Math.max(0.01, custo)));
      desdeTroca = t;
    } else if (capCusto < Infinity && t - desdeTroca > 8000 && perda < 0.02 && custo < (1000 / (capCusto * 1.25)) * 0.3) {
      capCusto *= 1.25;
      if (capCusto >= hzTela) capCusto = Infinity;
      desdeTroca = t;
    }
  }
  let corDasArtes = '';
  let raf = 0; // o quadro pendente — desligar cancela de verdade (sem dois laços ao mesmo tempo)
  function laco(t) {
    if (!rodando) return;
    raf = requestAnimationFrame(laco);
    medirTela(t);
    if (!vez(t)) return;
    // o tempo desde o desenho anterior — com teto, para um engasgo da página não virar salto; o teto acompanha o
    // compasso (a 1 quadro por segundo, 1 s entre desenhos é o normal)
    const dt = ultimo ? Math.min(Math.max(100, 2200 / Math.max(1, qpsAgora)), t - ultimo) : Math.min(50, 1000 / Math.max(1, qpsAgora));
    ultimo = t;
    const t0 = performance.now();
    desenhar(t, dt);
    quadros++;
    governar(performance.now() - t0, t);
    if (terminando) {
      if (CAEM[efeito]) itens = itens.filter((x) => !x.fora);
      const passou = performance.now() - tTerminar;
      if (CAEM[efeito] ? (!itens.length && !extras.estouros.length) || passou > 6700 : passou > 700) { fimTerminar(); return; }
      if (CAEM[efeito] && passou > 6000 && canvas.style.opacity !== '0') canvas.style.opacity = '0';   // o que sobrou some devagar
    }
    // 🎞 taxa variável: quantos quadros por segundo o movimento pede (cada quadro andando no máximo ~0,6 px); um
    // controle deslizando pede no mínimo 30 (a troca macia). Sobe na hora; desce devagar (1,5 s)
    let pede = (mudanca / PASSO_PX) * (1000 / Math.max(1, dt));
    if (deslizando) pede = Math.max(pede, 30);
    mudanca = 0;
    necessidade = pede >= necessidade ? pede : necessidade + (pede - necessidade) * (1 - Math.exp(-dt / 1500));
  }
  // 🌨 parar devagar, como se a neve tivesse parado de cair: ninguém novo nasce lá em cima, os flocos que estão no
  // ar terminam de cair e saem por baixo (o confete também; as bolhas sobem e saem por cima; estrela cadente nova não
  // aparece); estrelas, aurora e grade, que não caem, vão sumindo (0,6 s). No máximo 6 s: o que sobrar some devagar.
  // E ao voltar (o Guarda soltou, a animação foi religada) volta a nevar de cima — os flocos entram aos poucos.
  const CAEM = { neve: 1, confete: 1, bolhas: 1 };
  function terminar(fim) {
    if (!rodando || efeito === 'nenhuma') { desligar(); if (fim) fim(); return; }
    aoTerminar = fim || aoTerminar;
    if (terminando) return;
    terminando = true; tTerminar = performance.now();
    if (!CAEM[efeito]) canvas.style.opacity = '0';
  }
  const fimTerminar = () => desligar();   // (desligar, no meio de um «parar devagar», marca «voltar entrando» e chama o fim)
  // as partículas novas entram de fora da tela: a neve e o confete por cima (até uma tela de altura acima — vão chegando
  // aos poucos), as bolhas por baixo; o que não cai aparece devagar
  function posicionarEntrada(lista) {
    if (efeito === 'neve') for (const f of lista) f.y = -0.05 - rnd();
    else if (efeito === 'confete') for (const c of lista) c.y = -0.06 - rnd();
    else if (efeito === 'bolhas') for (const b of lista) b.y = 1.08 + rnd();
  }
  function aparecerDevagar() {
    if (CAEM[efeito]) return;
    canvas.style.transition = 'none'; canvas.style.opacity = '0';
    void canvas.offsetWidth;   // o 0 vale já; a volta ao normal é que anima (a transição do CSS, 0,6 s)
    canvas.style.transition = '';
    requestAnimationFrame(() => { canvas.style.opacity = String(alvo.opacidade / 100); });
  }
  // voltou antes de terminar de parar: completa com partículas novas entrando (as que estavam no ar continuam)
  function cancelarTermino() {
    terminando = false; aoTerminar = null;
    if (CAEM[efeito]) { const velhos = itens; semear(); const novos = itens.slice(velhos.length); posicionarEntrada(novos); itens = velhos.concat(novos); }
    canvas.style.opacity = String(alvo.opacidade / 100);
  }
  function ligar() {
    if (efeito === 'nenhuma' || reduzido() || document.hidden || teto.pausar) return;
    if (terminando) { cancelarTermino(); return; }
    if (rodando) return;
    if (entrar) { entrar = false; if (!itens.length) semear(); posicionarEntrada(itens); aparecerDevagar(); }
    rodando = true;
    ultimo = 0; tTela = 0; pulados = 0; proximo = 0; forcar = true;
    tJanela = 0; chamadas = 0; perdidos = 0; desenhosJanela = 0;
    raf = requestAnimationFrame(laco);
  }
  function desligar() {
    rodando = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    ctx.clearRect(0, 0, W, H);
    restoRastro = 1;
    if (terminando) {         // parava devagar e foi desligada de vez (aba escondida, fim do tempo): na volta, entra devagar
      terminando = false; entrar = true; itens = [];
      canvas.style.opacity = String(alvo.opacidade / 100);
      const f = aoTerminar; aoTerminar = null; if (f) setTimeout(f, 0);
    }
  }
  // 👮 o Guarda da Live limita a animação (qps, res, pausar) — muda na hora, sem re-sortear nada
  function limitar(o) {
    const pausar = !!(o && o.pausar);
    // (na pausa a resolução fica como está: trocar o tamanho do canvas apagaria a neve de uma vez)
    const novo = { qps: (o && o.qps) || null, fracao: (o && o.fracao) || null, res: (o && o.res) || (pausar ? teto.res : null), pausar };
    const mudouRes = novo.res !== teto.res;
    teto = novo; forcar = true;
    if (mudouRes && efeito !== 'nenhuma') medirCanvas();
    if (teto.pausar) { terminar(); return; }   // 🌨 pausa devagar (a neve para de cair)
    ligar();
  }
  function aplicar(novoEfeito, intensidade, novasCores, opcoes) {
    // o servidor manda «settings» por qualquer ajuste do painel: só um efeito
    // NOVO (ou uma quantidade/forma nova) re-sorteia as partículas — o resto
    // muda no que já está na tela, deslizando até o pedido (sem tranco)
    const mudou = (novoEfeito || 'nenhuma') !== efeito;
    efeito = novoEfeito || 'nenhuma';
    forcaAlvo = Math.max(0.1, Math.min(1, (Number(intensidade) || 60) / 100));
    const novaOp = { ...(opcoes && opcoes.velocidade !== undefined ? opcoes : temaAnimOpcoes({ ...(opcoes || {}), animIntensidade: intensidade })) };
    novaOp.intensidade = Math.round(forcaAlvo * 100);
    const resemear = novaOp.quantidade !== alvo.quantidade || novaOp.formas !== alvo.formas || novaOp.faixas !== alvo.faixas;
    const primeira = mudou || !itens.length;
    const naTela = op;
    const fluidezAntes = alvo.fluidez;
    alvo = novaOp;
    // o que não desliza (cores, pontas, flocos, formas, camada…) vale na hora; os números continuam de onde estão
    op = { ...novaOp };
    if (primeira) { lv = Math.log(novaOp.velocidade / 100); forca = forcaAlvo; }
    else for (const k in SUAVES) if (typeof naTela[k] === 'number') op[k] = naTela[k];
    op.velocidade = Math.exp(lv) * 100;
    op.intensidade = forca * 100;
    // 🎞 trocou a fluidez: o governador recomeça solto; e qualquer ajuste já sai no próximo quadro da tela
    if (novaOp.fluidez !== fluidezAntes) { capCusto = Infinity; desdeTroca = 0; }
    forcar = true; proximo = 0;
    cores = { ...cores, ...(novasCores || {}) };
    // 🎨 v0.164: num tema CLARO (Papel, Claro suave) a neve e as estrelas na
    // cor do texto viravam sujeira preta — nesses, as partículas usam a cor
    // de destaque e a aurora escurece em vez de clarear
    {
      const [r, g, b] = hexRgb(cores.fundo);
      claro = 0.299 * r + 0.587 * g + 0.114 * b >= 140;
      cores.particula = claro ? cores.destaque : cores.texto;
    }
    if (mudou && terminando) { terminando = false; aoTerminar = null; entrar = true; }
    const outraCor = [op.cores, op.cor1, op.cor2, op.cor3, cores.destaque, cores.fundo].join();
    if (outraCor !== corDasArtes) { corDasArtes = outraCor; artes.clear(); sprites.clear(); }
    cenario();
    if (mudou || resemear || !itens.length) { medirCanvas(); semear(); if (entrar && efeito !== 'nenhuma' && !reduzido()) { entrar = false; posicionarEntrada(itens); aparecerDevagar(); } }
    if (mudou) necessidade = 30;   // efeito novo: o movimento do anterior não vale (sobe na hora se precisar; desce devagar)
    if (!terminando) canvas.style.opacity = String(novaOp.opacidade / 100);
    if (efeito === 'nenhuma' || reduzido()) { desligar(); return; }
    if (mudou) { rodando = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } ctx.clearRect(0, 0, W, H); }
    ligar();
  }
  // o cenário é redesenhado só quando a janela para de mudar de tamanho (a cada passo do arrasto pesaria)
  let tRedesenho = 0;
  const redesenharCenario = () => { clearTimeout(tRedesenho); tRedesenho = setTimeout(() => { if (cenaNaTela) cenario(); }, 160); };
  window.addEventListener('resize', () => { if (efeito !== 'nenhuma') medirCanvas(); redesenharCenario(); });
  // 🌐 trocou o idioma: as placas do cenário são desenhadas de novo
  if (window.OBS_I18N && OBS_I18N.aoMudar) OBS_I18N.aoMudar(() => { artes.clear(); redesenharCenario(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) desligar(); else ligar(); });
  // ♿ o «reduzir movimento» do sistema mudou com a página aberta: obedece na hora
  try { const mq = matchMedia('(prefers-reduced-motion: reduce)'); if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (reduzido()) desligar(); else ligar(); }); } catch { /* sem matchMedia */ }
  return {
    aplicar, ligar, desligar, limitar, terminar, miniatura,
    // 🎆 mostra o show da virada agora, por um tempo (só a cena «Virada na praia» tem)
    ensaiarVirada(ms) { ensaioVirada = performance.now() + (Number(ms) || 30000); forcar = true; },
    get cenario() { return cenaNaTela ? cenaDaVez() : ''; },
    get efeito() { return efeito; }, get rodando() { return rodando; }, get terminando() { return terminando; }, get opcoes() { return alvo; }, get naTela() { return op; },
    get itens() { return itens.length; },
    // onde estão as partículas (altura de 0 = topo a 1 = base) — para conferir o «parar de cima para baixo»
    get alturas() { return itens.map((x) => Math.round(x.y * 1000) / 1000); },
    // para conferir de fora (testes, o painel 🎨 e o ⚙ diagnóstico): a tela (Hz), o modo, quantos quadros por segundo
    // agora (e de quantos em quantos quadros da tela), o que o movimento pede, o custo, os limites e a velocidade na tela
    get estado() {
      const tq = tetoQps(), d = decidir();
      return { efeito, rodando, terminando, fluidez: alvo.fluidez, qpsPedido: alvo.fluidez === 'manual' ? alvo.qps : null,
        hzTela, hzEntregue, telaMedida: medida, qps: Math.round(d.q * 10) / 10, compasso: d.n, qpsMedido,
        necessidade: Math.round(necessidade * 10) / 10, limiteCusto: Number.isFinite(capCusto) ? Math.round(capCusto * 10) / 10 : null,
        perdidosPct: perdaPct, teto: { ...teto }, tetoQps: Number.isFinite(tq) ? Math.round(tq * 10) / 10 : null,
        resolucao: Math.round(escala * 100) / 100, quadroTelaMs: Math.round(quadroTela * 1000) / 1000, custoMs: Math.round(custo * 100) / 100,
        quadros, velocidade: Math.round(vel() * 1000) / 10, velocidadePedida: alvo.velocidade, forca: Math.round(forca * 1000) / 1000,
        relogio: Math.round(relogio), relogioVida: Math.round(relogioVida), vento: Math.round(op.vento * 10) / 10 };
    },
  };
}
