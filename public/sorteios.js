// 📜 v0.194 — Os sorteios de um dia, dentro do «📅 Rever um dia de live»: o pódio de cada
// rodada, as regras que valiam, quem participou, os arquivos para baixar e a conferência
// do registro. Os textos vão em português: o motor de idiomas traduz a página e acompanha
// a troca. Nome, identificador e resposta são dos espectadores: nunca viram HTML nem são
// traduzidos.
const SorteiosDoDia = (() => {
  const POR_VEZ = 200;
  const MEDALHAS = ['🥇', '🥈', '🥉'];
  // as fichas por nível, com os nomes que o 🎁 do painel usa
  const FICHAS_POR_NIVEL = [['prime', 'Twitch Prime'], ['subT1', 'Twitch Tier 1'], ['subT2', 'Twitch Tier 2'], ['subT3', 'Twitch Tier 3'], ['twitchFounder', 'Fundador da Twitch'], ['kickSub', 'Sub da Kick'], ['kickFounder', 'Founder da Kick'], ['ytMember', 'Membro do YouTube']];
  const NIVEIS = { prime: 'Twitch Prime', t1: 'Twitch Tier 1', t2: 'Twitch Tier 2', t3: 'Twitch Tier 3', twitchFounder: 'Fundador da Twitch', kick: 'Sub da Kick', kickFounder: 'Founder da Kick', member: 'Membro do YouTube' };
  const PROBLEMAS = {
    mexida: 'A linha desta rodada foi mexida depois de gravada.',
    'fora-do-lugar': 'Falta, sobra ou mudou de lugar alguma linha antes desta rodada.',
    podio: 'Refazendo a conta com a lista e os números gravados, o pódio seria outro.',
    ilegivel: 'Não dá para ler esta linha do arquivo.',
  };
  const COPIA = {
    igual: ['💾', 'A cópia automática está igual.'],
    atras: ['💾', 'A cópia automática ainda não tem as últimas linhas.'],
    sem: ['💾', 'Este dia ainda não tem cópia automática.'],
    'na-frente': ['⚠️', 'A cópia automática tem linhas que faltam neste registro. Para trazer de volta: Configurações → 🗄️ Logs e dados → 📜 Registro dos sorteios.'],
    outra: ['⚠️', 'A cópia automática é diferente deste registro: um dos dois foi mexido.'],
    'nao-leu': ['⚠️', 'A pasta dos backups não respondeu: não deu para conferir a cópia automática. Abra este dia de novo para tentar outra vez.'],
  };
  // a lista mexida à mão antes da rodada
  const LISTA_MEXIDA = (z) => (z.backup ? '📦 Lista trazida de um backup antes desta rodada' : '↺ Lista zerada antes desta rodada');
  const QUEM_MANDOU = { painel: 'Sorteado neste computador', rede: 'Sorteado por um aparelho da rede', controle: 'Sorteado pelo controle externo' };

  const t = (x) => OBS_I18N.t(x);
  const idioma = () => ({ pt: 'pt-BR', zh: 'zh-CN' }[OBS_I18N.atual] || OBS_I18N.atual);
  const numero = (n) => Number(n || 0).toLocaleString(idioma(), { maximumFractionDigits: 3 });
  const hora = (ms) => (ms ? new Date(ms).toLocaleTimeString(idioma()) : '—');
  const rede = (r) => (r === 'doacao' ? 'Pix' : (PLATFORMS[r] || { name: r }).name);
  const nivel = (p) => (p.memberLevel ? limpo(p.memberLevel) : p.subTier ? t(NIVEIS[p.subTier] || p.subTier) : '');
  const pix = (p) => p.platform === 'pix' || p.platform === 'doacao';
  // «1,5 ficha» vale em milésimos: os números voltam para a conta em fichas só na chance
  const chance = (p, r) => (p.total ? (Math.max(1, Math.round(p.fichas * r.escala)) / p.total).toLocaleString(idioma(), { style: 'percent', maximumFractionDigits: 2 }) : '');
  const segundos = (ms) => numero(Math.max(0, Math.round(ms / 1000))) + ' s';

  const el = (tag, classe, ...filhos) => { const e = document.createElement(tag); if (classe) e.className = classe; e.append(...filhos); return e; };
  // o que não se traduz: número, hora e tudo o que veio de um espectador
  const cru = (tag, texto, classe) => { const e = el(tag, classe, String(texto)); e.setAttribute('data-no-i18n', ''); return e; };
  const dado = (rotulo, valor, dica) => { const e = el('span', 'so-dado', el('span', '', rotulo), ' ', cru('b', valor)); if (dica) e.title = dica; return e; };
  const botao = (texto, aoClicar) => { const b = el('button', 'icon-btn so-botao', texto); b.type = 'button'; b.onclick = aoClicar; return b; };

  function baixar(nome, conteudo, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo + ';charset=utf-8' }));
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- os arquivos: na ordem do sorteio, com os números, para a conta poder ser refeita ----------
  // (quebra de linha ou texto de trás para a frente num nome não pode forjar uma linha do arquivo)
  const limpo = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim();
  const nomeNoArquivo = (p, inteiro) => limpo(inteiro || !p.nomeCurto ? p.author : p.nomeCurto);
  const lugarDe = (r) => { const m = new Map(); r.podio.forEach((g, i) => m.set(g.platform + g.id + g.author, { lugar: i + 1, g })); return (p) => m.get(p.platform + p.id + p.author); };
  // célula que começa com = + - @ vira fórmula no Excel e afins
  const celula = (v) => { let s = String(v ?? ''); if (/^'*[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",;\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  // onde a vírgula separa os decimais, o Excel separa as colunas com «;»
  const conta = (n) => Number(n || 0).toLocaleString(idioma(), { useGrouping: false, maximumFractionDigits: 3 });
  function planilha(dia, r, lista, inteiro) {
    const lugar = lugarDe(r), data = new Date(r.em).toLocaleDateString(idioma());
    const linhas = [['Dia', 'Rodada', 'Hora', 'Código da rodada', 'Lugar no pódio', 'Nome', 'Rede', 'Identificador', 'Nível', 'Fichas', 'Primeiro número', 'Último número', 'Entrou às', 'Número sorteado', 'Números em jogo'].map(t)];
    for (const p of lista) {
      const g = lugar(p);
      linhas.push([data, r.n, hora(r.em), r.codigo, g ? g.lugar : '', nomeNoArquivo(p, inteiro), rede(p.platform), p.id, nivel(p), conta(p.fichas), p.de, p.ate, p.entrou ? hora(p.entrou) : '', g ? g.g.bilhete : '', g ? g.g.total : '']);
    }
    const separador = conta(1.5).includes(',') ? ';' : ',';
    return '\ufeff' + linhas.map((l) => l.map(celula).join(separador)).join('\r\n') + '\r\n';
  }
  // as regras que valiam, como [frase, valor]: servem à tela e ao arquivo
  function regrasDe(r) {
    const g = r.regras || {}, l = [];
    if (g.fichasExtras) {
      l.push(['🎟️ Fichas extras para subs e membros']);
      for (const [k, n] of FICHAS_POR_NIVEL) if (g.pesos && g.pesos[k]) l.push([n, numero(g.pesos[k])]);
      if (g.niveisYoutube) l.push(['Níveis nomeados do YouTube', g.niveisYoutube.split('\n').filter(Boolean).join(' · ')]);
    } else l.push(['🎟️ Uma ficha para cada pessoa']);
    if ((g.palavras || []).length) l.push(['🔑 Só entrou quem digitou uma destas palavras', g.palavras.join(', ')]);
    if (g.telegram) l.push(['📨 Fichas por pessoa do Telegram', numero(g.telegram)]);
    if (g.whatsapp) l.push(['💬 Fichas por pessoa do WhatsApp', numero(g.whatsapp)]);
    if (g.resposta) l.push(['⏱ Tempo de resposta', numero(g.resposta.segundos) + ' s'], [MODOS[g.resposta.modo] || MODOS.um]);
    return l;
  }
  const MODOS = { um: '🥇 Um premiado (a chance desce a fila)', varios: '🏆 Todos premiados (um de cada vez)' };
  function documento(r, lista, inteiro) {
    const quando = (ms) => new Date(ms).toLocaleString(idioma()), par = (frase, valor) => t(frase) + (valor ? ': ' + valor : ''), titulo = (frase) => l.push('', `== ${t(frase)} ==`), l = [];
    l.push('OBS Social — ' + t('Registro do sorteio'), '', `${t('Rodada')} ${r.n} · ${quando(r.em)}`, par('Código da rodada', r.codigo), par('👥 Participantes', numero(r.pessoas)), par('🎟️ Fichas', numero(r.fichas)));
    if (QUEM_MANDOU[r.por]) l.push(t(QUEM_MANDOU[r.por]));
    if (r.zerada) l.push(par(LISTA_MEXIDA(r.zerada), `${quando(r.zerada.em)} (${numero(r.zerada.pessoas)})`));
    titulo('Pódio');
    r.podio.forEach((g, i) => {
      l.push(`${i + 1}. ${nomeNoArquivo(g, inteiro)} (${rede(g.platform)}) ${g.id}`, `   ${par('Fichas', numero(g.fichas))} · ${par('Chance', chance(g, r))} · ${par('Número sorteado', `${g.bilhete} / ${g.total}`)} · ${par('Números desta pessoa', `${g.de}–${g.ate}`)}`);
      if (g.resposta) l.push(`   ${par('💬 Respondeu em', segundos(g.resposta.em - r.em))}${g.resposta.texto ? ` «${limpo(g.resposta.texto)}»` : ''}`);
      else if (g.expirou) l.push('   ' + t('⌛ Não respondeu a tempo'));
    });
    titulo('Regras que valiam');
    l.push(...regrasDe(r).map(([frase, valor]) => par(frase, valor)));
    titulo('Quem participou, na ordem do sorteio');
    lista.forEach((p, i) => l.push([`${i + 1}. ${nomeNoArquivo(p, inteiro)} (${rede(p.platform)}) ${p.id}`, nivel(p), par('Fichas', numero(p.fichas)), par('Números', `${p.de}–${p.ate}`), p.entrou ? `${t('Entrou às')} ${hora(p.entrou)}` : '', p.teste ? t('🧪 teste') : ''].filter(Boolean).join(' · ')));
    titulo('Como refazer a conta');
    l.push(t('Cada ficha recebe um número, na ordem da lista. O 1º lugar é de quem tem o número sorteado. Para o 2º, tire as fichas de quem já ganhou, numere de novo as que sobraram, na mesma ordem, e procure o número sorteado. Para o 3º, repita.'));
    if (r.escala > 1) l.push(t('Nesta rodada havia ficha quebrada (como 1,5), então cada ficha vale mil números.'));
    return l.join('\r\n') + '\r\n';
  }

  // caixa: onde desenhar · pedir(mensagem): manda ao servidor · aoContar(n): quantos sorteios o dia tem
  return function montar(caixa, pedir, aoContar = () => {}) {
    let dia = null, dados = null, irPara = 0;
    const abertas = new Map(); // nº da rodada → { lista, erro, busca, mostradas, inteiro }
    const regrasAbertas = new Set();

    function pessoa(p, grande) {
      const nome = cru('span', p.author || '—', 'so-nome'), foto = avatarElement({ author: p.author, avatar: p.avatar || null, platform: p.platform });
      const icone = platformIcon(p.platform, 14);
      icone.setAttribute('data-no-i18n', '');
      const quem = el('span', 'so-quem', ...(grande ? [foto] : []), nome, icone, cru('span', rede(p.platform), 'so-fraco'));
      if (p.id) quem.append(cru('span', p.id, 'so-fraco so-id'));
      if (p.memberLevel) quem.append(cru('span', p.memberLevel, 'so-nivel')); else if (p.subTier) quem.append(el('span', 'so-nivel', NIVEIS[p.subTier] || p.subTier));
      if (p.teste) quem.append(el('span', 'so-nivel', '🧪 teste'));
      return quem;
    }
    function ganhador(g, i, r) {
      const dados = el('div', 'so-dados', dado('Fichas', numero(g.fichas)));
      if (r && g.total) dados.append(dado('Chance', chance(g, r)), dado('Número sorteado', `${numero(g.bilhete)} / ${numero(g.total)}`, 'O número que saiu e quantos estavam em jogo nesta vez'), dado('Números desta pessoa', `${numero(g.de)}–${numero(g.ate)}`));
      const linha = el('div', 'so-ganhador', cru('span', MEDALHAS[i] || '🏅', 'so-medalha'), el('div', '', pessoa(g, true), dados));
      if (g.resposta) {
        const r2 = el('div', 'so-dados', dado('💬 Respondeu em', segundos(g.resposta.em - r.em)));
        if (g.resposta.texto) r2.append(cru('span', `«${g.resposta.texto}»`, 'so-resposta'));
        linha.lastChild.append(r2);
      } else if (g.expirou) linha.lastChild.append(el('div', 'so-dados', el('span', 'so-perdeu', '⌛ Não respondeu a tempo')));
      return linha;
    }
    function regras(r) {
      const c = el('div', 'so-dados', ...regrasDe(r).map(([frase, valor]) => (valor ? dado(frase, valor) : el('span', 'so-dado', frase))));
      const d = el('details', 'so-regras', el('summary', '', 'Regras que valiam'), c);
      d.open = regrasAbertas.has(r.n);
      d.ontoggle = () => { if (d.open) regrasAbertas.add(r.n); else regrasAbertas.delete(r.n); };
      return d;
    }

    // ---------- quem participou ----------
    function pintarLista(r, a, onde) {
      onde.replaceChildren();
      if (!a.lista) { onde.append(el('div', 'hint', a.erro ? '⚠️ Não consegui ler a lista desta rodada.' : '⏳ Carregando a lista…')); return; }
      const busca = el('input'), linhas = el('div', 'so-linhas'), lugar = lugarDe(r);
      busca.type = 'search'; busca.placeholder = 'Procurar na lista (nome ou identificador)'; busca.value = a.busca;
      const arquivo = (como) => {
        const nome = `sorteio-${dia}-${r.n}`;
        if (como === 'csv') baixar(nome + '.csv', planilha(dia, r, a.lista, a.inteiro), 'text/csv');
        else baixar(nome + '.txt', '\ufeff' + documento(r, a.lista, a.inteiro), 'text/plain');
      };
      const acoes = el('div', 'so-acoes', botao('⬇ Baixar planilha (CSV)', () => arquivo('csv')), botao('⬇ Baixar texto', () => arquivo('txt')));
      if (a.lista.some((p) => pix(p) && p.nomeCurto && p.nomeCurto !== p.author)) {
        const marca = el('input'); marca.type = 'checkbox'; marca.checked = a.inteiro; marca.onchange = () => { a.inteiro = marca.checked; };
        const rotulo = el('label', 'check', marca, ' ', el('span', '', 'Incluir o nome completo de quem pagou pelo Pix do banco'));
        rotulo.title = 'Desligado, o arquivo leva só o primeiro nome de quem pagou pelo Pix do banco.';
        acoes.append(rotulo);
      }
      const mais = botao('Mostrar mais', () => encher(false)), nada = el('div', 'hint', 'Ninguém com esse nome nesta rodada.');
      const achar = () => { const q = normText(a.busca.trim()); return q ? a.lista.filter((p) => normText(`${p.author} ${p.id} ${rede(p.platform)}`).includes(q)) : a.lista; };
      function encher(doZero) {
        const achadas = achar();
        if (doZero) { linhas.replaceChildren(); a.mostradas = Math.max(POR_VEZ, doZero === 'busca' ? 0 : a.mostradas); } else a.mostradas += POR_VEZ;
        for (const p of achadas.slice(linhas.children.length, a.mostradas)) {
          const g = lugar(p), quem = pessoa(p);
          if (g) quem.prepend(cru('span', MEDALHAS[g.lugar - 1] || '🏅'));
          linhas.append(el('div', 'so-linha', quem, el('div', 'so-dados', dado('Fichas', numero(p.fichas)), dado('Números', `${numero(p.de)}–${numero(p.ate)}`), ...(p.entrou ? [dado('Entrou às', hora(p.entrou))] : []))));
        }
        mais.style.display = achadas.length > linhas.children.length ? '' : 'none';
        nada.style.display = achadas.length ? 'none' : '';
      }
      busca.oninput = () => { a.busca = busca.value; encher('busca'); };
      onde.append(busca, acoes, linhas, nada, mais);
      encher(true);
    }

    // ---------- as rodadas ----------
    function rodada(r) {
      const cartao = el('section', 'so-rodada');
      cartao.dataset.n = r.n;
      const topo = el('div', 'so-topo', el('span', 'so-titulo', '🎲 ', el('span', '', 'Rodada'), ' ', cru('b', r.n)), cru('span', hora(r.em), 'so-hora'), dado('Código da rodada', r.codigo, 'Vem do conteúdo da rodada e das anteriores: mudando qualquer coisa, o código muda'));
      topo.append(el('span', r.confere ? 'so-certo' : 'so-perdeu', r.confere ? '✅ a conta bate' : '⚠️ a conta não bate'));
      const resumo = el('div', 'so-dados', dado('👥 Participantes', numero(r.pessoas)), dado('🎟️ Fichas', numero(r.fichas)));
      if (r.fora) resumo.append(dado('Na lista sem ficha, fora do sorteio', numero(r.fora)));
      if (QUEM_MANDOU[r.por]) resumo.append(el('span', 'so-dado', QUEM_MANDOU[r.por]));
      if (r.zerada) resumo.append(dado(LISTA_MEXIDA(r.zerada), `${hora(r.zerada.em)} · ${numero(r.zerada.pessoas)} 👥`));
      const lista = el('div', 'so-lista'), a = abertas.get(r.n);
      const ver = botao(a ? 'Esconder a lista' : '👥 Quem participou · ⬇ baixar', () => {
        if (abertas.has(r.n)) abertas.delete(r.n);
        else { abertas.set(r.n, { codigo: r.codigo, lista: null, busca: '', mostradas: POR_VEZ, inteiro: false }); pedir({ type: 'sorteioLista', dia, n: r.n }); }
        pintar();
      });
      cartao.append(topo, resumo, ...r.podio.map((g, i) => ganhador(g, i, r)), regras(r), ver);
      if (a) { cartao.append(lista); pintarLista(r, a, lista); }
      return cartao;
    }
    const antigo = (r) => el('section', 'so-rodada', el('div', 'so-topo', el('span', 'so-titulo', '🎲 ', el('span', '', 'Sorteio')), cru('span', hora(r.em), 'so-hora')),
      ...r.podio.map((g, i) => ganhador(g, i, null)), el('div', 'hint', 'Este sorteio não tem registro: só o pódio ficou guardado, no log de comentários.'));

    function conferencia(c) {
      const caixinha = el('div', 'so-conferencia');
      if (c.problemas.length) {
        caixinha.classList.add('ruim');
        caixinha.append(el('b', '', '⚠️ A conferência achou problema no registro deste dia:'));
        for (const p of c.problemas) caixinha.append(el('div', '', cru('span', p.n ? `🎲 ${p.n} — ` : `#${p.linha} — `), el('span', '', PROBLEMAS[p.tipo] || p.tipo)));
      } else caixinha.append(el('b', '', '✅ Registro conferido: nenhuma linha mexida ou faltando no meio e, refazendo a conta de cada rodada, dá o mesmo pódio.'));
      if (COPIA[c.copia]) caixinha.append(el('div', '', cru('span', COPIA[c.copia][0] + ' '), el('span', '', COPIA[c.copia][1])));
      const outros = c.outros || {};
      if (outros.naCopia) caixinha.append(el('div', '', cru('span', '📁 '), el('span', '', 'Este dia já teve outro registro, apagado ou trocado. O antigo está guardado junto da cópia automática.')));
      if (outros.aqui) caixinha.append(el('div', '', cru('span', '📁 '), el('span', '', 'O registro deste dia foi trocado por um backup. O de antes está guardado na pasta de dados do programa (data/sorteios).')));
      caixinha.append(el('div', 'so-dado', 'Para provar a alguém que nada mudou depois, anote ou mostre na hora o código da rodada: outra lista daria outro código.'));
      return caixinha;
    }

    function pintar() {
      // quem está lendo ou digitando não perde o lugar quando chega novidade
      const rolagem = caixa.scrollTop, onde = new Map([...caixa.querySelectorAll('.so-linhas')].map((l) => [l.closest('[data-n]').dataset.n, l.scrollTop]));
      const foco = document.activeElement, digitando = caixa.contains(foco) && foco.type === 'search' && { n: foco.closest('[data-n]').dataset.n, de: foco.selectionStart, ate: foco.selectionEnd };
      caixa.replaceChildren();
      if (!dados) { caixa.append(el('div', 'hint', '⏳ Carregando os sorteios do dia…')); return; }
      if (dados.semPermissao) { caixa.append(el('div', 'hint', cru('span', '🔒 '), el('span', '', 'O streamer não liberou os logs para quem entra pela rede (Configurações → 🔗 URLs para o OBS → seletor 🗄️ Mexer nos logs).'))); return; }
      if (dados.erro) { caixa.append(el('div', 'hint', '⚠️ Não consegui ler os sorteios deste dia.')); return; }
      const antigos = dados.antigos || [], tudo = [...dados.rodadas.map((r) => ({ em: r.em, cartao: () => rodada(r) })), ...antigos.map((r) => ({ em: r.em, cartao: () => antigo(r) }))].sort((x, y) => x.em - y.em);
      if (!tudo.length) caixa.append(el('div', 'hint', 'Nenhum sorteio neste dia.'));
      const c = dados.conferencia || {};
      if (c.linhas) caixa.append(conferencia(c));
      else if (c.copia === 'na-frente') caixa.append(el('div', 'so-conferencia ruim', cru('span', COPIA[c.copia][0] + ' '), el('span', '', COPIA[c.copia][1]))); // (o arquivo do dia sumiu daqui)
      for (const r of tudo) caixa.append(r.cartao());
      caixa.scrollTop = rolagem;
      for (const [n, topo] of onde) { const l = caixa.querySelector(`[data-n="${n}"] .so-linhas`); if (l) l.scrollTop = topo; }
      if (digitando) { const b = caixa.querySelector(`[data-n="${digitando.n}"] input[type="search"]`); if (b) { b.focus({ preventScroll: true }); b.setSelectionRange(digitando.de, digitando.ate); } }
      const alvo = irPara && caixa.querySelector(`[data-n="${irPara}"]`);
      if (alvo) { irPara = 0; alvo.scrollIntoView({ block: 'nearest' }); alvo.classList.add('so-agora'); }
    }
    // o registro do dia foi apagado ou trocado: a lista que estava aberta era de outra rodada
    function conferirAbertas() {
      if (dados.erro) return;
      for (const [n, a] of abertas) {
        const r = dados.rodadas.find((x) => x.n === n);
        if (!r) abertas.delete(n);
        else if (r.codigo !== a.codigo) { Object.assign(a, { codigo: r.codigo, lista: null }); pedir({ type: 'sorteioLista', dia, n }); }
      }
    }
    OBS_I18N.aoMudar(() => { if (dia) pintar(); }); // números e horas seguem o idioma

    return {
      // n: a rodada que deve aparecer à vista
      abrir(qual, n = 0) {
        irPara = n;
        if (qual !== dia) { dia = qual; dados = null; abertas.clear(); regrasAbertas.clear(); aoContar(null); pintar(); }
        pedir({ type: 'sorteiosDia', dia });
      },
      // saiu sorteio, resposta ou prazo no dia que está aberto
      mudou(qual) { if (dia && qual === dia) pedir({ type: 'sorteiosDia', dia }); },
      receber(e) {
        if (e.dia !== dia) return;
        if (e.type === 'sorteioLista') { const a = abertas.get(e.n); if (!a) return; a.lista = e.lista || null; a.erro = !e.lista; } else { const antes = JSON.stringify(dados); dados = { rodadas: [], ...e }; if (antes === JSON.stringify(dados) && !irPara) return; conferirAbertas(); aoContar(dados.semPermissao || dados.erro ? null : dados.rodadas.length + (dados.antigos || []).length); }
        pintar();
      },
    };
  };
})();
const SORTEIOS_CSS = `
  .so-caixa { flex: 1; overflow-y: auto; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding-right: 4px; }
  .so-caixa > * { flex: none; }
  .so-conferencia { border: 1px solid var(--border); border-left: 4px solid #2ecc71; border-radius: 10px; padding: 8px 12px; font-size: 13px; }
  .so-conferencia b { font-weight: 600; }
  .so-conferencia.ruim { border-left-color: #ff5c5c; }
  .so-rodada { border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; background: var(--panel); display: flex; flex-direction: column; gap: 8px; }
  .so-rodada.so-agora { border-color: var(--accent); }
  .so-topo, .so-dados, .so-acoes, .so-quem { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  .so-quem { gap: 4px 6px; min-width: 0; }
  .so-titulo { font-weight: 800; font-size: 15px; }
  .so-hora { color: var(--muted); }
  .so-dados, .so-dado { font-size: 12.5px; color: var(--muted); }
  .so-dado b { color: var(--text); font-weight: 700; overflow-wrap: anywhere; }
  .so-ganhador { display: flex; align-items: flex-start; gap: 10px; }
  .so-ganhador > div { flex: 1; min-width: 0; }
  .so-ganhador .avatar { width: 34px; height: 34px; border-radius: 50%; object-fit: cover; }
  .so-medalha { font-size: 24px; line-height: 34px; }
  .so-nome { font-weight: 700; overflow-wrap: anywhere; }
  .so-nome, .so-id, .so-nivel, .so-resposta, .so-dado b { unicode-bidi: isolate; }
  .so-fraco { color: var(--muted); font-size: 12px; }
  .so-id { font-family: ui-monospace, Consolas, monospace; overflow-wrap: anywhere; }
  .so-nivel { font-size: 11px; border: 1px solid var(--border); border-radius: 6px; padding: 1px 6px; }
  .so-resposta { color: var(--text); overflow-wrap: anywhere; }
  .so-certo { font-size: 12px; color: #2ecc71; }
  .so-perdeu { font-size: 12px; color: #ff5c5c; font-weight: 700; }
  .so-regras summary { cursor: pointer; font-size: 12.5px; }
  .so-regras .so-dados { margin-top: 6px; }
  .icon-btn.so-botao { width: auto; padding: 0 12px; font-size: 13px; align-self: flex-start; }
  .so-lista { display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--border); padding-top: 8px; }
  .so-linhas { max-height: 46vh; overflow-y: auto; }
  /* no celular, tudo rola junto com o calendário */
  @media (max-width: 760px) { #revisaoModal .so-caixa { overflow: visible; flex: none; padding-right: 0; } .so-linhas { max-height: none; } }
  .so-linha { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 14px; padding: 5px 4px; border-bottom: 1px solid var(--border); font-size: 13px; }
`;
