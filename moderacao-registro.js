'use strict';
// 🔨 v0.197 — O que a moderação fez no chat (os «atos»), e qual deles tirou cada comentário.
//
// Aqui só há contas e memória: quem grava é o registro do dia, e quem manda para a tela é o
// servidor. Um ato: { id, hora, platform, acao, quem, como, alvo, segundos, motivo, modo,
// quantas, semChegar }. `quem` e `alvo` são só o nome, já pronto para a tela.
const { ACOES, COMOS, MODOS } = require('./connectors/moderacao');

const JUNTAR_MS = 10 * 60 * 1000;   // os que nem chegaram aqui viram uma linha só
const OUTRO_DIA_MS = 6 * 60 * 60 * 1000;

const texto = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const conta = (v) => Math.max(0, Math.round(Number(v)) || 0);

// O ato, do aviso da rede ou da linha do registro (que pode ser de antes da v0.197, sem dizer
// nada além de quais comentários saíram). `nome` deixa o nome pronto para a tela (telefone nunca)
function atoDe({ platform, feito, hora, autor, tudo, quantas, semChegar, saiu }, id, nome = (x) => x) {
  const f = feito && typeof feito === 'object' ? feito : {};
  const limpo = (v) => (v && typeof v === 'string' ? texto(nome(v.slice(0, 200), platform), 80) : '');
  return {
    id, hora: conta(f.em) || conta(hora), platform: texto(platform, 20),
    acao: ACOES.has(f.acao) ? f.acao : tudo ? 'limpou' : autor ? 'calou' : 'apagou',
    quem: limpo(f.quem), como: COMOS.has(f.como) ? f.como : '', alvo: limpo(f.alvo),
    segundos: conta(f.segundos), motivo: texto(f.motivo, 160),
    modo: f.modo && MODOS.has(f.modo.qual) ? { qual: f.modo.qual, ligado: f.modo.ligado === true, valor: conta(f.modo.valor) } : null,
    quantas: conta(quantas), semChegar: conta(semChegar),
    ...(saiu === true ? { saiu } : {}), // (saiu também da tela de quem assiste)
  };
}

// O que vai na marca de cada comentário apagado
const resumo = (a) => ({ ato: a.id ?? a.ato ?? 0, acao: a.acao || 'apagou', quem: a.quem || '', como: a.como || '', hora: conta(a.hora), segundos: conta(a.segundos) });

// A lista dos atos da live, do mais antigo para o mais novo. O número de cada um é o lugar dele na
// linha do tempo, que está no registro: é o mesmo a cada leitura, e a marca de um comentário achado
// pela busca chega ao cartão certo
function criarAtos(nome) {
  let lista = [];
  const fim = (a) => a.ate || a.id;
  return {
    novo: (linha) => atoDe(linha, conta(linha.ordem ?? linha.at), nome),
    // Devolve o ato que ficou na lista: os comentários que a rede tirou antes de chegarem aqui
    // (o YouTube segura muitos) se juntam numa linha só, que vai do número `id` ao `ate`
    guardar(ato) {
      const ultimo = lista.at(-1);
      const soFora = (a) => a.semChegar > 0 && !a.quantas;
      if (ultimo && ato.id <= fim(ultimo)) ato.id = fim(ultimo) + 1; // (o registro de antes da v0.197 pode repetir)
      if (ultimo && soFora(ato) && soFora(ultimo) && ['platform', 'acao', 'como', 'quem', 'saiu'].every((c) => ultimo[c] === ato[c])
          && Math.abs(ato.hora - ultimo.hora) < JUNTAR_MS) {
        ultimo.semChegar += ato.semChegar;
        ultimo.hora = Math.max(ultimo.hora, ato.hora);
        ultimo.ate = ato.id;
        for (const c of ['alvo', 'motivo']) if (ultimo[c] !== ato[c]) ultimo[c] = ''; // (são de mais de uma pessoa)
        return ultimo;
      }
      lista.push(ato);
      return ato;
    },
    // Os de antes da meia-noite, quando a live já vinha de lá
    antes(atos) { lista = [...atos, ...lista]; },
    primeiro: () => lista[0]?.id || 0,
    // Os `n` últimos antes do ato `antesDe` (sem ele, os últimos), e se ainda há mais
    pagina(n, antesDe) {
      const ate = antesDe ? lista.findIndex((a) => a.id >= antesDe) : -1;
      const pare = ate === -1 ? lista.length : ate;
      return { atos: lista.slice(Math.max(0, pare - n), pare), mais: pare > n };
    },
    total: () => lista.length,
    zerar() { lista = []; },
  };
}

// O que já saiu do chat, e por qual ato: «rede:id» → ato; «rede:pessoa» e a rede inteira →
// [{ ordem, hora, dia, ato }], em ordem (quem levou dois castigos perdeu comentários em cada um)
function criarTiradas(veioDepois) {
  const ids = new Map(), autores = new Map(), tudo = new Map();
  const marcar = (mapa, chave, x) => {
    const l = mapa.get(chave);
    if (!l) { mapa.set(chave, [x]); return; }
    if (l.some((y) => y.ordem === x.ordem)) return; // (a mesma linha do registro, lida de novo)
    l.push(x);
    if (l.at(-2).ordem > x.ordem) l.sort((a, b) => a.ordem - b.ordem);
  };
  return {
    porId: (platform, id) => ids.get(`${platform}:${id}`) || null,
    // Este só chegou depois de apagado: nunca esteve na tela, e não entra mais nela. O ato que o
    // tirou pelo número passa a contar com ele
    chegou(m, ato) {
      const chave = `${m.platform}:${m.id}`;
      if (ato.semChegar > 0 && ids.get(chave) === ato) { ato.semChegar--; ato.quantas++; }
      ids.set(chave, { ...ato, nunca: true });
    },
    anotar({ platform, ids: dela, autor, tudo: todas }, { ordem, hora }, ato, dia = '') {
      for (const id of dela || []) if (!ids.has(`${platform}:${id}`)) ids.set(`${platform}:${id}`, ato);
      if (autor) marcar(autores, `${platform}:${autor}`, { ordem, hora, dia, ato });
      if (todas) marcar(tudo, String(platform), { ordem, hora, dia, ato });
    },
    // `dia`: o arquivo em que a mensagem está. O ato de outro dia só vale para ela se a live
    // passou da meia-noite: quem foi banido hoje não perdeu o que escreveu na semana passada
    quemTirou(m, dia = '') {
      const direto = ids.get(`${m.platform}:${m.id}`);
      if (direto) return direto;
      let achado = null;
      for (const l of [tudo.get(m.platform), ...[m.authorLogin, m.authorId, m.author].map((x) => x && autores.get(`${m.platform}:${String(x).toLowerCase()}`))]) {
        if (!l || veioDepois(m, l.at(-1))) continue;
        const x = l.find((y) => !veioDepois(m, y) && (y.dia === dia || y.hora - Number(m.timestamp) < OUTRO_DIA_MS));
        if (x && !(achado?.ordem <= x.ordem)) achado = x;
      }
      return achado && achado.ato;
    },
  };
}

module.exports = { atoDe, resumo, criarAtos, criarTiradas, OUTRO_DIA_MS };
