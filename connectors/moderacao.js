'use strict';
// 🔨 v0.197 — O que a moderação fez no chat, com os mesmos campos em todas as redes.
//
// Cada rede conta do seu jeito, e nem todas dizem QUEM fez. O que a rede não conta fica em
// branco aqui, e a tela diz que ela não conta: nunca se adivinha um nome.
const { umaLinha } = require('./moedas');

const ACOES = new Set([
  'apagou',  // um comentário
  'castigo', // a pessoa fica sem falar por um tempo (`segundos`)
  'baniu', 'liberou',
  'calou',   // castigo ou banimento: a rede não diz qual dos dois
  'removeu', // tirada do grupo
  'limpou',  // o chat inteiro
  'segurou', // a rede segurou o comentário para alguém conferir
  'fixou', 'soltou',
  'modo',    // mudou uma regra do chat (`modo`)
]);
// `como`, quando não há um nome: a moderação automática da rede, a própria pessoa, uma das
// duas (a rede não diz se foi a pessoa ou a moderação), alguém da moderação ou este programa
const COMOS = new Set(['automatica', 'propria', 'duvida', 'admin', 'painel']);
const MODOS = new Set(['lento', 'seguidores', 'inscritos', 'membros', 'emotes', 'unicos', 'conta', 'robos', 'silencio']);

const numero = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };

function pessoa(nome, id) {
  const n = umaLinha(nome, 80);
  const i = umaLinha(id, 80);
  return n || i ? { nome: n || i, id: i || null } : null;
}

function feito(acao, { quem, como, alvo, segundos, motivo, modo, em } = {}) {
  if (!ACOES.has(acao)) return null;
  return {
    acao,
    quem: quem || null,
    como: !quem && COMOS.has(como) ? como : '',
    alvo: alvo || null,
    segundos: numero(segundos),
    motivo: umaLinha(motivo, 160),
    modo: modo && MODOS.has(modo.qual) ? { qual: modo.qual, ligado: !!modo.ligado, valor: modo.ligado ? numero(modo.valor) : 0 } : null,
    em: numero(em),
  };
}

// Os modos do chat mudaram? `antes` e `agora` são { lento: { ligado, valor }, … }. O que ainda
// não se conhecia é o ponto de partida, e não um acontecimento
function modosQueMudaram(antes, agora) {
  return Object.entries(agora)
    .filter(([qual, m]) => antes?.[qual] && (antes[qual].ligado !== m.ligado || (m.ligado && antes[qual].valor !== m.valor)))
    .map(([qual, m]) => ({ qual, ...m }));
}

module.exports = { feito, pessoa, modosQueMudaram, ACOES, COMOS, MODOS };
