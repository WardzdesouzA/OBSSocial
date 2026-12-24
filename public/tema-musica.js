// 🎵 v0.193: a música dos temas de festa (Natal e Dia das Bruxas), no painel. De onde vem o som:
//  • a música do tema: Snowy no Natal e Demon Hill no Dia das Bruxas, do jogo SuperTuxKart (autores e licença em musicas/LICENCA.txt);
//  • a caixinha de música: melodias de domínio público (e uma feita aqui), tocadas nota por nota — nenhum arquivo de som;
//  • um arquivo da própria pessoa, guardado só neste navegador. Nada é enviado a lugar nenhum.
// Nasce desligada, toca numa aba de cada vez e só começa depois do primeiro clique na página (regra dos navegadores).
window.OBS_MUSICA = (() => {
  // ganho: o jogo toca a segunda um pouco mais baixo
  const MUSICAS = {
    natal: { id: 'snowy', nome: 'Snowy', autor: 'Chris Leutwyler', arquivo: '/musicas/snowy.ogg', ganho: 1 },
    bruxas: { id: 'demonhill', nome: 'Demon Hill', autor: '0zone0ne', arquivo: '/musicas/demonhill.ogg', ganho: 0.75 },
  };
  // nota:tempos — «-» é silêncio; os acordes são um por compasso
  const MELODIAS = {
    noite: { nome: 'Noite Feliz', autor: 'Franz Gruber, 1818', elenco: 'natal', compasso: 3, bpm: 92,
      acordes: 'C C C C G G C C F F C C F F C C G G C C C G C C',
      notas: 'G5:1.5 A5:.5 G5:1 E5:3 G5:1.5 A5:.5 G5:1 E5:3 D6:2 D6:1 B5:3 C6:2 C6:1 G5:3 A5:2 A5:1 C6:1.5 B5:.5 A5:1 G5:1.5 A5:.5 G5:1 E5:3 A5:2 A5:1 C6:1.5 B5:.5 A5:1 G5:1.5 A5:.5 G5:1 E5:3 D6:2 D6:1 F6:1.5 D6:.5 B5:1 C6:3 E6:3 C6:1 G5:1 E5:1 G5:1.5 F5:.5 D5:1 C5:3 -:3' },
    sinos: { nome: 'Jingle Bells', autor: 'James Pierpont, 1857', elenco: 'natal', compasso: 4, bpm: 164,
      acordes: 'C C C F F G G C C C C F F G G C C C C C F C D G C C C C F C G C',
      notas: 'G4:1 E5:1 D5:1 C5:1 G4:3 G4:.5 G4:.5 G4:1 E5:1 D5:1 C5:1 A4:4 A4:1 F5:1 E5:1 D5:1 B4:4 G5:1 G5:1 F5:1 D5:1 E5:4 G4:1 E5:1 D5:1 C5:1 G4:4 G4:1 E5:1 D5:1 C5:1 A4:3 A4:1 A4:1 F5:1 E5:1 D5:1 G5:1 G5:1 G5:1 G5:1 A5:1 G5:1 F5:1 D5:1 C5:3 G5:1 '
        + 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1 F5:1 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:3 -:1' },
    pinheiro: { nome: 'O Tannenbaum', autor: 'canção popular alemã, 1824', elenco: 'natal', compasso: 3, bpm: 96, antes: 1,
      acordes: 'F F C7 F F C7 C7 F F F C7 F',
      notas: 'C5:1 F5:.75 F5:.25 F5:1.5 G5:.5 A5:.75 A5:.25 A5:1.5 A5:.5 G5:.5 A5:.5 Bb5:1 E5:1 G5:1 F5:1 -:.5 C6:.5 C6:.5 A5:.5 D6:1.5 C6:.5 C6:.75 Bb5:.25 Bb5:1.5 Bb5:.5 Bb5:.5 G5:.5 C6:1.5 Bb5:.5 Bb5:.75 A5:.25 A5:1 C5:1 F5:.75 F5:.25 F5:1.5 G5:.5 A5:.75 A5:.25 A5:1.5 A5:.5 G5:.5 A5:.5 Bb5:1 E5:1 G5:1 F5:1' },
    gruta: { nome: 'Na Gruta do Rei da Montanha', autor: 'Edvard Grieg, 1875', elenco: 'bruxas', compasso: 4, bpm: 104, corre: 1.5, rapido: true,
      acordes: 'Am Am Am Am E E E E Am Am Am Am E E E Am',
      notas: 'A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:1 Eb5:.5 B4:.5 Eb5:1 D5:.5 Bb4:.5 D5:1 A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:.5 A5:.5 G5:.5 E5:.5 C5:.5 E5:.5 G5:2 '
        + 'E4:.5 F#4:.5 G#4:.5 A4:.5 B4:.5 G#4:.5 B4:1 C5:.5 G#4:.5 C5:1 B4:.5 G#4:.5 B4:1 E4:.5 F#4:.5 G#4:.5 A4:.5 B4:.5 G#4:.5 B4:1 C5:.5 G#4:.5 C5:1 B4:2 '
        + 'A5:.5 B5:.5 C6:.5 D6:.5 E6:.5 C6:.5 E6:1 Eb6:.5 B5:.5 Eb6:1 D6:.5 Bb5:.5 D6:1 A5:.5 B5:.5 C6:.5 D6:.5 E6:.5 C6:.5 E6:.5 A6:.5 G6:.5 E6:.5 C6:.5 E6:.5 G6:2 '
        + 'E5:.5 F#5:.5 G#5:.5 A5:.5 B5:.5 G#5:.5 B5:1 C6:.5 G#5:.5 C6:1 B5:.5 G#5:.5 B5:1 E5:.5 F#5:.5 G#5:.5 A5:.5 B5:.5 G#5:.5 B5:1 A5:1 E5:1 A4:2' },
    tocata: { nome: 'Tocata em Ré menor', autor: 'J. S. Bach', elenco: 'bruxas', compasso: 4, bpm: 76, acordes: '',
      notas: 'A5:.17 G5:.17 A5:1.9 -:.5 G5:.17 F5:.17 E5:.17 D5:.17 C#5:.6 D5:1.9 -:.8 A4:.17 G4:.17 A4:1.4 -:.4 E4:.4 F4:.4 C#4:.5 D4:1.9 -:.8 A3:.17 G3:.17 A3:1.9 -:.5 G3:.17 F3:.17 E3:.17 D3:.17 C#3:.6 D3:2.2 -:.6 '
        + 'D3:.5 C#4:.5 E4:.5 G4:.5 Bb4:.5 C#5:2 D5:.5 F#4:.5 A4:.5 D5:3 -:1' },
    valsa: { nome: 'Valsa do Sótão', autor: 'feita para o OBS Social', elenco: 'bruxas', compasso: 3, bpm: 126,
      acordes: 'Am Am E E E E Am Am Dm Dm Am Am E E Am Am C C G G Dm Dm E E Dm Dm Am Am E E Am Am',
      notas: 'E5:2 C5:1 A4:2 C5:1 E5:2 D#5:1 E5:3 D5:2 B4:1 G#4:2 B4:1 D5:2 C5:1 C5:3 F5:2 D5:1 A4:2 D5:1 E5:2 C5:1 A4:3 B4:1 C5:1 D5:1 F5:1 E5:1 D#5:1 E5:2 C5:1 A4:3 '
        + 'G5:2 E5:1 C5:2 E5:1 D5:2 B4:1 G4:3 F5:2 D5:1 A4:2 F5:1 E5:1 D#5:1 E5:1 G#5:3 A5:2 F5:1 D5:2 F5:1 E5:2 C5:1 A4:2 C5:1 B4:1 C5:1 D5:1 G#4:1 A4:1 B4:1 A4:3 -:3' },
  };
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = (n) => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
  // a partitura de uma melodia: [{ t (tempos), n (nota), d (tempos), f (força), grave }]
  function partitura(id) {
    const m = MELODIAS[id], r = [];
    let t = 0;
    for (const x of m.notas.trim().split(/\s+/)) {
      const [n, d] = x.split(':');
      if (n !== '-') r.push({ t, n: midi(n), d: +d, f: 1 });
      t += +d;
    }
    const fim = t, antes = m.antes || 0;
    m.acordes.split(' ').filter(Boolean).forEach((a, i) => {
      const [, raiz, tipo] = /^([A-G][#b]?)(m|7)?$/.exec(a), b = midi(raiz + '3'), t0 = antes + i * m.compasso;
      const terca = b + (tipo === 'm' ? 3 : 4), quinta = b + 7, grave = b > 55 ? b - 12 : b;
      if (m.rapido) for (let k = 0; k < m.compasso; k++) r.push({ t: t0 + k, n: k % 2 ? quinta - 12 : grave, d: 0.8, f: 0.55, grave: true });
      else if (m.compasso === 3) r.push({ t: t0, n: grave, d: 2, f: 0.55, grave: true }, ...[1, 2].flatMap((k) => [{ t: t0 + k, n: terca, d: 1, f: 0.28, grave: true }, { t: t0 + k, n: quinta, d: 1, f: 0.28, grave: true }]));
      else r.push({ t: t0, n: grave, d: 2, f: 0.5, grave: true }, { t: t0 + 1, n: quinta, d: 1, f: 0.26, grave: true }, { t: t0 + 2, n: terca + (tipo === 'm' ? 0 : 0), d: 2, f: 0.34, grave: true }, { t: t0 + 3, n: quinta, d: 1, f: 0.26, grave: true });
    });
    return { notas: r.filter((x) => x.t < fim).sort((a, b) => a.t - b.t), fim };
  }

  // ---- o instrumento: a lâmina da caixinha (um som puro, um parcial agudo que some logo) e um eco curto
  function instrumento(ctx) {
    const geral = ctx.createGain(), eco = ctx.createDelay(1), volta = ctx.createGain(), molhado = ctx.createGain(), filtro = ctx.createBiquadFilter(), limite = ctx.createDynamicsCompressor();
    eco.delayTime.value = 0.31; volta.gain.value = 0.3; molhado.gain.value = 0.26; filtro.type = 'lowpass'; filtro.frequency.value = 3200;
    limite.threshold.value = -10; limite.ratio.value = 6;
    geral.connect(limite); limite.connect(ctx.destination);
    eco.connect(filtro); filtro.connect(volta); volta.connect(eco); filtro.connect(molhado); molhado.connect(geral);
    const seco = ctx.createGain();
    seco.connect(geral); seco.connect(eco);
    const parcial = (t, f, forca, dura, onda) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = onda || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(forca, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      o.connect(g); g.connect(seco);
      o.start(t); o.stop(t + dura + 0.03);
    };
    return {
      geral,
      toca(t, n, forca, dura, sombrio) {
        const f = 440 * 2 ** ((n - 69) / 12), v = 0.2 * forca, d = Math.max(0.5, Math.min(2.6, 0.7 + dura));
        parcial(t, f, v, d, sombrio ? 'triangle' : 'sine');
        parcial(t, f * 4, v * 0.16, d * 0.3);
        if (sombrio) parcial(t, f * 1.004, v * 0.5, d * 0.9); // levemente desafinada: caixinha velha
        else parcial(t, f * 6.3, v * 0.05, 0.09);
      },
    };
  }

  // ---- a caixinha tocando sem parar: agenda um pouco à frente e emenda uma melodia na outra
  let ctx = null, inst = null, relogio = 0, lista = [], vez = 0, atual = null, t0 = 0, i = 0;
  function proximaMelodia() {
    const id = lista[vez++ % lista.length], m = MELODIAS[id], p = partitura(id);
    // «corre»: a melodia acelera do começo ao fim, como a do Grieg
    const seg = (b) => (m.corre ? (60 / m.bpm) * (b - ((1 - 1 / m.corre) * b * b) / (2 * p.fim)) : (60 / m.bpm) * b);
    atual = { id, m, p, seg };
    t0 = Math.max(ctx.currentTime + 0.25, t0 ? t0 : 0);
    i = 0;
  }
  function agendar() {
    if (!ctx || ctx.state !== 'running') return;
    if (!atual) proximaMelodia();
    for (let n = 0; n < 400; n++) {
      if (i >= atual.p.notas.length) {
        const fim = t0 + atual.seg(atual.p.fim) + 2.4;
        if (fim > ctx.currentTime + 2.6) return;
        t0 = fim; proximaMelodia();
      }
      const k = atual.p.notas[i], t = t0 + atual.seg(k.t);
      if (t > ctx.currentTime + 2.6) return;
      i++;
      // a aba dormiu e a nota ficou para trás: pula, em vez de despejar tudo de uma vez
      if (t < ctx.currentTime - 0.05) continue;
      inst.toca(Math.max(t, ctx.currentTime), k.n, k.f, (k.d * 60) / atual.m.bpm, atual.m.elenco === 'bruxas');
    }
  }

  // ---- o arquivo da pessoa: fica no IndexedDB deste navegador
  const banco = () => new Promise((ok, erro) => { const r = indexedDB.open('obsSocial', 1); r.onupgradeneeded = () => r.result.createObjectStore('musica'); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
  const noBanco = async (modo, fn) => { const b = await banco(); try { return await new Promise((ok, erro) => { const t = b.transaction('musica', modo), r = fn(t.objectStore('musica')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => erro(t.error); }); } finally { b.close(); } };
  const guardar = (f) => noBanco('readwrite', (s) => s.put({ nome: f.name, blob: f }, 'arquivo'));
  const tirar = () => noBanco('readwrite', (s) => s.delete('arquivo'));
  let som = null, somDe = null, ganho = 1;
  function trocaSom(endereco, marca, g) {
    if (som) { som.pause(); URL.revokeObjectURL(som.src); } // (só solta a memória dos arquivos da pessoa; num endereço comum não faz nada)
    const a = (som = new Audio(endereco));
    a.loop = true; somDe = marca; ganho = g;
    // solta a vez: o próximo clique tenta de novo (se já tinham mandado parar, ninguém precisa saber)
    a.addEventListener('error', () => { if (som !== a) return; const valia = tocando; calar(); if (valia) mudou('erro'); });
    return a;
  }
  const serve = (marca) => som && somDe === marca && !som.error; // um que falhou não serve mais: começa outro
  async function porArquivo(marca, passou) {
    if (serve(marca)) return som;
    const a = await noBanco('readonly', (s) => s.get('arquivo')).catch(() => null);
    return a && a.blob && !passou() ? trocaSom(URL.createObjectURL(a.blob), marca, 1) : null;
  }

  // ---- a música do tema: cada festa com a sua; em outro tema («em qualquer tema»), as duas se revezam
  let rodizio = 0;
  function porDoTema() {
    const l = Object.values(MUSICAS), m = MUSICAS[elenco] || l[rodizio % l.length], marca = 'tema:' + m.id;
    const a = serve(marca) ? som : trocaSom(m.arquivo, marca, m.ganho);
    a.loop = !!MUSICAS[elenco];
    a.onended = () => { if (som === a && tocando) { rodizio++; trocar(); } };
    return a;
  }
  // o formato delas (OGG) não toca em todo navegador: num Safari antigo, por exemplo, entra a caixinha no lugar
  const tocaOgg = (() => { try { return !!new Audio().canPlayType('audio/ogg; codecs="vorbis"'); } catch { return false; } })();
  const modo = () => (conf.modo === 'tema' && !tocaOgg ? 'caixinha' : conf.modo);

  // ---- quando toca
  let conf = null, elenco = '', estado = 'parada', desde = 0, gesto = false, soltar = null, pedido = 0, aoMudar = null, forcada = false;
  const mudou = (e) => { if (e === estado) return; estado = e; desde = performance.now(); if (aoMudar) try { aoMudar(e); } catch { /* a página que se vire */ } };
  const minutos = (h) => { const m = /^(\d\d):(\d\d)$/.exec(h || ''); return m ? m[1] * 60 + +m[2] : null; };
  function emSilencio(c) {
    if (!c.silencio) return false;
    const a = minutos(c.silencioDe), b = minutos(c.silencioAte), d = new Date(), n = d.getHours() * 60 + d.getMinutes();
    return a !== null && b !== null && a !== b && (a < b ? n >= a && n < b : n >= a || n < b);
  }
  // as melodias do tema de agora (num tema sem festa, com «sempre», qualquer uma), menos as que a pessoa tirou
  const escolhidas = (e) => Object.keys(MELODIAS).filter((k) => (!e || MELODIAS[k].elenco === e) && !(conf.fora || []).includes(k));
  const temMusica = () => !!conf && conf.modo !== 'nao' && (conf.quando === 'sempre' || !!elenco) && (conf.modo !== 'caixinha' || escolhidas(elenco).length > 0);
  const quer = () => temMusica() && !conf.pausada && !(conf.soVisivel && document.hidden) && !emSilencio(conf);
  function abrirContexto() {
    if (!ctx) { ctx = new AudioContext(); ctx.onstatechange = () => { if (ctx.state === 'running' && estado === 'clique') conferir(); }; }
    return ctx;
  }
  async function conferir() {
    const eu = ++pedido;
    if (!conf || (!forcada && !quer())) { calar(); mudou(!temMusica() ? 'parada' : conf.pausada ? 'pausada' : 'silencio'); return; }
    if (soltar) { volume(); trocarSePreciso(); return; }
    // o navegador só deixa tocar depois de um gesto (no painel dentro do OBS costuma deixar logo)
    if (!gesto && !(navigator.userActivation && navigator.userActivation.hasBeenActive)) {
      if (abrirContexto().state !== 'running') { mudou('clique'); return; }
    }
    const vai = async () => {
      if (eu !== pedido && !quer() && !forcada) return;
      const fim = new Promise((ok) => { soltar = ok; });
      if (!(await comecar())) soltarVez();
      await fim;
    };
    // uma aba de cada vez: quem chega depois espera a vez (sem a trava, em endereço de rede, cada um cuida de si)
    if (navigator.locks && navigator.locks.request) {
      if (conferir.naFila) return;
      conferir.naFila = true;
      if (!forcada) navigator.locks.query().then((q) => { if (!soltar && (q.held || []).some((x) => x.name === 'obsSocialMusica')) mudou('outra'); }).catch(() => {});
      navigator.locks.request('obsSocialMusica', { steal: forcada }, async () => { conferir.naFila = false; if (forcada || quer()) await vai(); }).catch(() => { conferir.naFila = false; forcada = false; calar(); mudou('outra'); setTimeout(conferir, 1500); }); // (▶ Ouvir noutra aba tomou a vez: volta para a fila, sem tomar de volta)
    } else vai();
  }
  const forca = () => ((conf && conf.volume) ?? 35) / 100;
  function volume() {
    if (som) som.volume = forca() * ganho;
    if (inst) inst.geral.gain.setTargetAtTime(forca() * 1.5, ctx.currentTime, 0.08);
  }
  let tocando = '';
  const oQue = () => ({ arquivo: 'arquivo:' + (conf.arquivoEm || 0), tema: 'tema:' + elenco }[modo()] || 'caixinha:' + elenco + ':' + (conf.fora || []));
  let vezDe = 0; // cada começo vale até o próximo, ou até alguém mandar calar: o que ainda estava carregando desiste
  const soltarVez = () => { if (soltar) { const s = soltar; soltar = null; s(); } };
  const trocar = () => comecar().then((deu) => { if (!deu) soltarVez(); });
  function trocarSePreciso() { if (tocando && tocando !== oQue()) { calarSom(); trocar(); } }
  // true = está tocando (ou já é outro que cuida disso); false = não deu
  async function comecar() {
    const eu = ++vezDe, passou = () => eu !== vezDe;
    tocando = oQue();
    if (modo() !== 'caixinha') {
      const a = modo() === 'tema' ? porDoTema() : await porArquivo(conf.arquivoEm || 0, passou);
      if (passou()) return true;
      if (!a) { mudou('sem-arquivo'); return false; }
      volume();
      try { await a.play(); } catch (e) { // «não permitido» = o navegador espera um clique; «interrompido» = pararam no meio; o resto é o arquivo que não toca
        if (passou()) return true;
        if (e.name === 'NotAllowedError') { mudou('clique'); gesto = false; } else if (e.name !== 'AbortError') mudou('erro');
        return false;
      }
      if (passou()) return true;
    } else {
      // sem um gesto que valha, o navegador deixa este pedido esperando para sempre, e a vez ficaria presa: 400 ms e espera o próximo
      await Promise.race([abrirContexto().resume().catch(() => {}), new Promise((ok) => setTimeout(ok, 400))]);
      if (passou()) return true;
      if (ctx.state !== 'running') { mudou('clique'); gesto = false; return false; }
      inst = inst || instrumento(ctx);
      lista = escolhidas(elenco);
      // tudo desmarcado: só no ▶ Ouvir, ou quando a caixinha entra no lugar da música do tema
      if (!lista.length) lista = Object.keys(MELODIAS).filter((k) => !elenco || MELODIAS[k].elenco === elenco);
      vez = Math.floor(Math.random() * lista.length); atual = null; t0 = 0;
      volume();
      clearInterval(relogio);
      relogio = setInterval(agendar, 500);
      agendar();
    }
    mudou('tocando');
    return true;
  }
  function calarSom() {
    vezDe++;
    if (som) som.pause();
    clearInterval(relogio);
    if (inst) { // o que já estava agendado some junto: um instrumento novo na próxima vez
      const velho = inst; inst = null; atual = null;
      velho.geral.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      setTimeout(() => { velho.geral.disconnect(); if (!inst && ctx) ctx.suspend().catch(() => {}); }, 700);
    }
    tocando = '';
  }
  function calar() {
    calarSom();
    soltarVez();
  }
  // (Ctrl, Shift, Esc e o começo de um toque na tela ainda não contam para o navegador)
  const pegouGesto = () => { if (gesto || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; gesto = true; if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); if (estado === 'clique') conferir(); };
  for (const e of ['pointerdown', 'pointerup', 'click', 'keydown']) document.addEventListener(e, pegouGesto, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (conf && conf.soVisivel) conferir(); });
  setInterval(() => { if (conf && conf.silencio) conferir(); }, 30000);
  return {
    MELODIAS, MUSICAS, tocaOgg, partitura, instrumento, guardar, tirar,
    // conf = musicaLer(); el = de quem são os personagens do tema de agora ('natal', 'bruxas' ou '')
    aplicar(c, el) { conf = { ...c }; elenco = el || ''; if (c.modo === 'nao') forcada = false; conferir(); },
    // ▶ Ouvir aqui (configurações): toca já, mesmo pausada ou no horário de silêncio
    ouvir(sim) { forcada = !!sim; gesto = true; conferir(); },
    get estado() { return estado; }, get desde() { return performance.now() - desde; }, get melodia() { return atual ? atual.id : ''; }, get contexto() { return ctx; }, get som() { return som; }, // (para os testes)
    set aoMudar(f) { aoMudar = f; },
  };
})();
