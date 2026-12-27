'use strict';
// 💬 v0.195 — Todos os comentários, sempre: a conexão que cai no meio da live volta
// sozinha, e o que foi escrito nesse intervalo entra assim que ela volta.
const WebSocket = require('ws');
const { medirRelogio } = require('./caminhos');

// Uma conexão pode morrer calada (o roteador reinicia, o computador dorme): o «close»
// não chega, e o chat parava sem aviso. Sem nada por 15 s, pergunta «está aí?»; sem
// resposta em mais 8 s, derruba, e o «close» que vem daí reconecta. A tentativa feita
// ainda sem internet também desiste em 8 s, em vez de ficar pendurada.
const SILENCIO_MS = Number(process.env.OBS_TESTE_SILENCIO_MS) || 15000;
function ligar(url, opcoes) {
  const ws = new WebSocket(url, opcoes);
  let ultimo = Date.now();
  ws.on('upgrade', (res) => medirRelogio(ultimo, res.headers.date, res.headers.age));
  for (const sinal of ['open', 'message', 'ping', 'pong']) ws.on(sinal, () => { ultimo = Date.now(); });
  const relogio = setInterval(() => {
    ultimo = Math.min(ultimo, Date.now()); // (o relógio deste computador pode ter sido acertado para trás)
    const quieta = Date.now() - ultimo;
    const teto = ws.readyState === WebSocket.CONNECTING ? SILENCIO_MS / 2 : SILENCIO_MS * 1.5;
    if (quieta > teto) ws.terminate();
    else if (quieta > SILENCIO_MS && ws.readyState === WebSocket.OPEN) ws.ping();
  }, SILENCIO_MS / 15);
  relogio.unref();
  ws.on('close', () => clearInterval(relogio));
  return ws;
}

// Quanto esperar antes de tentar de novo. O site que barrou pede paciência (de 30 s a
// 5 min); internet fora ou erro do outro lado, não (de 5 a 15 s), para voltar logo
const BASE_MS = Number(process.env.OBS_TESTE_ESPERA_MS) || 15000;
function novaEspera(anterior, barrado) {
  const [primeira, teto] = barrado ? [BASE_MS * 2, BASE_MS * 20] : [BASE_MS / 3, BASE_MS];
  return Math.min(Math.max((anterior || 0) * 2, primeira), teto);
}

// Passa sozinho? O site barrou, a internet caiu, demorou demais ou deu erro do lado de lá
const passageiro = (err) => !!(err && (err.barrado || err.redeFora || err.status === 0 || err.status >= 500));

// O histórico da rede interessa a partir de que hora? De tudo (0), na primeira leitura
// com «Recuperar mensagens perdidas» (Labs) ligado; senão, do último comentário que
// entrou ou, sem nenhum ainda, do clique em conectar
const doBuraco = (handlers) => (handlers.desde ? handlers.desde() : Infinity);
function desdeQuando(handlers, jaLeu) {
  const tudo = !handlers.recoverEnabled || handlers.recoverEnabled();
  return tudo && !(jaLeu && handlers.desde) ? 0 : doBuraco(handlers);
}

// O histórico não respondeu: insiste por uns 20 minutos (5 s, 10 s, 20 s… até 5 min)
const TENTATIVAS = 10;
const esperaDaBusca = (n) => Math.min(BASE_MS / 3 * 2 ** n, BASE_MS * 20);

// Chamada a cada (re)conexão, antes do primeiro comentário novo. `buscar(desde, pausa, buraco)`
// lê o histórico e devolve true (ou a hora até onde leu) se conseguiu; o que ainda faltar
// fica para a próxima conexão. São duas leituras: o histórico chega alguns segundos
// atrasado, e o que foi escrito logo antes de a conexão voltar só vem na segunda.
// (`desde` 0 = tudo o que a rede tiver; `buraco`: de que hora em diante não pode faltar nada)
function criarRetomada(leitor, buscar) {
  let falta = Infinity;  // espera a vez
  let lendo = Infinity;  // a busca de agora ainda não trouxe tudo
  let tudo = false;
  let jaLeu = false;
  let buscando = false;
  let acordar = () => {};
  const pausa = (ms) => new Promise((r) => { acordar = r; setTimeout(r, ms).unref(); });
  // O servidor guarda desde quando falta: reconectar, ou fechar o programa, no meio da busca
  // não perde a queda
  const contar = () => leitor.handlers.falta?.(Math.min(falta, lendo));
  const insistir = async () => {
    let boas = 0;
    for (let falhas = 0; falhas < TENTATIVAS && !leitor.stopped;) {
      const leu = await buscar(tudo ? 0 : lendo, pausa, lendo).catch(() => false);
      if (leu && (boas++ || (lendo === Infinity && !tudo))) break;
      if (typeof leu === 'number') { lendo = leu; tudo = false; contar(); }
      await pausa(leu ? BASE_MS : esperaDaBusca(falhas++));
    }
    if (!boas) falta = Math.min(falta, lendo);
    else tudo = false;
    lendo = Infinity;
    contar();
    return boas > 0;
  };
  return async () => {
    falta = Math.min(falta, doBuraco(leitor.handlers));
    tudo = tudo || desdeQuando(leitor.handlers, jaLeu) === 0;
    jaLeu = true;
    contar();
    if (buscando) { acordar(); return; } // caiu de novo no meio da busca: ela recomeça no fim
    buscando = true;
    do {
      lendo = falta;
      falta = Infinity;
    } while (await insistir() && falta !== Infinity);
    buscando = false;
  };
}

module.exports = { ligar, novaEspera, passageiro, desdeQuando, criarRetomada, esperaDaBusca, TENTATIVAS };
