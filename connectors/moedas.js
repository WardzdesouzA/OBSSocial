'use strict';
// 🪙 v0.195 — O que o público manda na moeda da própria plataforma: Bits e Power-ups da
// Twitch, presentes com joias do YouTube, KICKs, presentes do Bilibili, estrelas do Telegram.
//
// Todos viram o mesmo bloco `presente` { tipo, nome, quantidade, vezes, cor }, e as telas
// desenham um cartão só (o do resgate de pontos). Não é dinheiro: essas moedas não têm
// cotação oficial em reais, então nada disso entra na aba 💰 nem no arrecadado.
const CORES = {
  bits: '#9147ff', powerup: '#9147ff', // Twitch
  joias: '#a900ff',                    // o roxo do cartão de presente do YouTube
  kicks: '#53fc18',                    // Kick
  bilibili: '#00a1d6',
  estrelas: '#ffb300',                 // Telegram
};
const COR = /^#[0-9a-f]{6}$/i;

const umaLinha = (v, teto) => String(v ?? '').replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, teto);
// Quantidade de moedas: inteiro positivo ou nada — quando a plataforma não diz, o cartão
// aparece sem o número (nunca um número inventado)
function quantia(v) {
  const n = typeof v === 'string' ? Number(v.replace(/[.,\s](?=\d{3}(\D|$))/g, '')) : Number(v);
  return Number.isFinite(n) && n > 0 && n <= 1e12 ? Math.round(n) : null;
}

// As cores que a própria Twitch usa para cada faixa de Bits
function corDosBits(n) {
  return n >= 10000 ? '#f43021' : n >= 5000 ? '#0099fe' : n >= 1000 ? '#1db2a5' : n >= 100 ? '#9c3ee8' : '#979797';
}

function presente(tipo, { nome, quantidade, vezes, cor } = {}) {
  return {
    tipo,
    nome: umaLinha(nome, 80),
    quantidade: quantia(quantidade),
    vezes: Math.max(1, quantia(vezes) || 1),
    cor: COR.test(String(cor || '')) ? String(cor) : CORES[tipo] || '#9147ff',
  };
}

// Quem toca várias vezes seguidas no mesmo presente ganha UM cartão com o total, e não
// uma fila de cartões iguais: espera a sequência parar (ou durar 15 s) e então entrega.
const SEQUENCIA_MAX_MS = 15000;
function criarSequencias(entregar) {
  const abertas = new Map(); // chave -> { item, vezes, desde, relogio }
  function soltar(chave) {
    const s = abertas.get(chave);
    if (!s) return;
    abertas.delete(chave);
    clearTimeout(s.relogio);
    entregar(s.item, s.vezes);
  }
  return {
    // `total` diz que `vezes` já é a conta inteira da sequência, e não mais alguns
    somar(chave, item, vezes, esperaMs, total = false) {
      const s = abertas.get(chave) || { item, vezes: 0, desde: Date.now(), relogio: null };
      s.vezes = total ? Math.max(s.vezes, vezes) : s.vezes + vezes;
      abertas.set(chave, s);
      clearTimeout(s.relogio);
      s.relogio = setTimeout(() => soltar(chave), Math.max(0, Math.min(esperaMs, s.desde + SEQUENCIA_MAX_MS - Date.now())));
    },
    tem: (chave) => abertas.has(chave),
    soltarTudo() { for (const chave of [...abertas.keys()]) soltar(chave); },
  };
}

module.exports = { presente, quantia, umaLinha, corDosBits, criarSequencias };
