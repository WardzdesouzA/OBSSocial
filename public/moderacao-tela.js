// 🔨 v0.197 — A moderação no painel: o cartão de cada ato e a faixa do comentário apagado.
//
// Cada pedaço do texto é um elemento à parte (o que foi feito, com quem, por quanto tempo, por
// quem): a ordem das palavras muda de um idioma para outro. Nome de pessoa e motivo não traduzem.
(function () {
  'use strict';
  const el = (tag, classe, texto) => {
    const x = document.createElement(tag);
    if (classe) x.className = classe;
    if (texto !== undefined) x.textContent = texto;
    return x;
  };
  const cru = (tag, classe, texto) => { const x = el(tag, classe, texto); x.dataset.noI18n = '1'; return x; };

  // [ícone, um só, vários] — e a que grupo do filtro pertence
  const ACOES = {
    apagou: ['🗑️', 'Comentário apagado', 'Comentários apagados', 'comentarios'],
    segurou: ['✋', 'Comentário segurado para revisão', 'Comentários segurados para revisão', 'comentarios'],
    castigo: ['⏳', 'Timeout', '', 'pessoas'],
    baniu: ['🚫', 'Banimento', '', 'pessoas'],
    calou: ['🔇', 'Timeout ou banimento', '', 'pessoas'],
    liberou: ['✅', 'Timeout ou banimento retirado', '', 'pessoas'],
    removeu: ['🚪', 'Removido do grupo', '', 'pessoas'],
    limpou: ['🧹', 'O chat foi limpo', '', 'comentarios'],
    fixou: ['📌', 'Comentário fixado', '', 'chat'],
    soltou: ['📌', 'Comentário desafixado', '', 'chat'],
    modo: ['⚙️', 'Regra do chat', '', 'chat'],
  };
  // Por que o comentário saiu, na faixa dele
  const MOTIVOS = {
    apagou: 'Comentário apagado',
    segurou: 'Comentário segurado para revisão',
    castigo: 'Apagado: a pessoa levou timeout',
    baniu: 'Apagado: a pessoa foi banida',
    calou: 'Apagado: a pessoa levou timeout ou foi banida',
    removeu: 'Apagado: a pessoa foi removida do grupo',
    limpou: 'Apagado: o chat foi limpo',
  };
  const MODOS = {
    lento: '🐢 Modo lento', seguidores: '💚 Só seguidores', inscritos: '⭐ Só inscritos', membros: '⭐ Só membros do canal',
    emotes: '😀 Só emotes', unicos: '🔁 Sem mensagens repetidas', conta: '🎂 Idade mínima da conta',
    robos: '🤖 Proteção contra robôs', silencio: '🔕 Só administradores escrevem',
  };
  const COMOS = {
    automatica: '🤖 a moderação automática da rede',
    propria: '👤 a própria pessoa',
    duvida: '🤷 a própria pessoa ou a moderação (a rede não diz qual)',
    admin: '🔨 alguém da moderação (sem nome)',
    painel: '🎛️ pelo painel do OBS Social',
  };
  const NAO_DIZ = '🤷 a rede não diz quem foi';

  // «10 minutos», no idioma da tela
  function tempo(segundos) {
    const s = Math.round(segundos);
    // (a maior unidade que diz a verdade: 90 segundos não são «2 minutos»)
    const [unidade, n] = [['day', 86400], ['hour', 3600], ['minute', 60]].map(([u, k]) => [u, Math.round(s / k), k])
      .find(([, quantos, k]) => quantos && Math.abs(quantos * k - s) <= s / 100) || ['second', s];
    const idioma = window.OBS_I18N?.atual || 'pt';
    try { return new Intl.NumberFormat(idioma === 'pt' ? 'pt-BR' : idioma, { style: 'unit', unit: unidade, unitDisplay: 'long' }).format(n); } catch { return s + ' s'; }
  }
  function quemFez(a) {
    if (!a.quem) return el('span', 'mod-quem', COMOS[a.como] || NAO_DIZ);
    const x = el('span', 'mod-quem');
    x.append('🔨 ', cru('b', '', a.quem));
    x.title = 'Quem fez';
    return x;
  }

  // Um ato. `icone(rede)` desenha o ícone da rede; `deles` são os comentários que ele tirou e que
  // o painel tem; `abrir(ato, caixa)` mostra esses comentários na caixa
  function cartao(ato, { icone, deles = 0, abrir }) {
    const [emoji, um, varios, grupo] = ACOES[ato.acao] || ACOES.apagou;
    const total = ato.quantas + ato.semChegar;
    const x = el('div', 'mod-ato');
    x.dataset.id = ato.id;
    x.dataset.acao = ato.acao;
    x.dataset.grupo = grupo;
    x.dataset.platform = ato.platform;
    x.appendChild(cru('span', 'mod-icone', emoji));

    const corpo = el('div', 'mod-corpo');
    const titulo = el('div', 'mod-titulo');
    titulo.appendChild(el('b', '', total > 1 && varios ? varios : um));
    if (total > 1 && varios) titulo.appendChild(cru('span', 'mod-conta', String(total)));
    if (ato.modo) {
      titulo.appendChild(el('span', 'mod-pedaco', MODOS[ato.modo.qual] || ato.modo.qual));
      titulo.appendChild(el('span', 'mod-pedaco ' + (ato.modo.ligado ? 'sim' : 'nao'), ato.modo.ligado ? 'ligado' : 'desligado'));
      if (ato.modo.valor) titulo.appendChild(cru('span', 'mod-pedaco', tempo(ato.modo.valor)));
    }
    if (ato.alvo) titulo.appendChild(cru('span', 'mod-alvo', ato.alvo));
    if (ato.segundos) titulo.appendChild(cru('span', 'mod-pedaco', tempo(ato.segundos)));
    corpo.appendChild(titulo);

    const linha = el('div', 'mod-linha');
    linha.appendChild(quemFez(ato));
    if (ato.motivo) {
      const m = el('span', 'mod-motivo');
      m.append(el('span', '', 'Motivo:'), ' ', cru('span', '', ato.motivo));
      linha.appendChild(m);
    }
    // O YouTube, principalmente, tira muita coisa antes de mostrar a quem assiste
    if (ato.semChegar) linha.appendChild(el('span', 'mod-fora', ato.quantas ? 'Alguns saíram antes de chegar aqui' : ato.semChegar > 1 ? 'Saíram do chat antes de chegar aqui' : 'Saiu do chat antes de chegar aqui'));
    corpo.appendChild(linha);
    x.appendChild(corpo);

    const lado = el('div', 'mod-lado');
    if (deles && abrir) {
      const ver = el('button', 'mod-ver', 'Ver');
      ver.type = 'button';
      ver.title = 'Ver os comentários que saíram do chat';
      ver.setAttribute('aria-expanded', 'false');
      ver.onclick = () => {
        const caixa = x.querySelector('.mod-deles');
        if (caixa) { caixa.remove(); ver.textContent = 'Ver'; ver.setAttribute('aria-expanded', 'false'); return; }
        const nova = el('div', 'mod-deles');
        abrir(ato, nova);
        x.appendChild(nova);
        ver.textContent = 'Fechar';
        ver.setAttribute('aria-expanded', 'true');
      };
      lado.appendChild(ver);
    }
    if (icone) lado.appendChild(icone(ato.platform));
    const quando = new Date(ato.hora);
    const hoje = quando.toDateString() === new Date().toDateString();
    lado.appendChild(cru('span', 'mod-hora', hoje ? quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : quando.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })));
    x.appendChild(lado);
    return x;
  }

  // A faixa do comentário apagado: por que saiu, por quanto tempo a pessoa ficou fora e quem tirou
  function faixa(tirada) {
    const x = el('div', 'apagada-faixa');
    if (tirada.hora) x.title = new Date(tirada.hora).toLocaleString('pt-BR');
    x.append(cru('span', 'mod-icone', tirada.acao === 'segurou' ? '✋' : '🗑️'), el('span', 'apagada-motivo', MOTIVOS[tirada.acao] || MOTIVOS.apagou));
    if (tirada.segundos) x.appendChild(cru('span', 'mod-pedaco', tempo(tirada.segundos)));
    x.appendChild(quemFez(tirada));
    if (tirada.fica) x.appendChild(el('span', 'apagada-aviso', '👁️ continua na tela de quem assiste'));
    else {
      const ver = el('button', 'mod-ver apagada-ver', 'Ver');
      ver.type = 'button';
      ver.setAttribute('aria-expanded', 'false');
      x.appendChild(ver);
    }
    return x;
  }
  // «Ver» abre o que o comentário dizia; de novo, fecha (vale também para cópias do cartão)
  document.addEventListener('click', (e) => {
    const ver = e.target.closest('.apagada-ver');
    if (!ver) return;
    const aberta = ver.closest('.chat-item').classList.toggle('aberta');
    ver.textContent = aberta ? 'Esconder' : 'Ver';
    ver.setAttribute('aria-expanded', String(aberta));
  });

  const grupo = (ato) => (ACOES[ato.acao] || ACOES.apagou)[3];
  window.OBS_MODERACAO = { cartao, faixa, tempo, grupo };
})();
