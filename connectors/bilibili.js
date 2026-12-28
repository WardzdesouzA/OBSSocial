// Conector de chat (danmaku) da Bilibili — EXPERIMENTAL.
// Usa o WebSocket publico das salas de live da Bilibili. Sem login, a Bilibili
// pode abreviar os nomes dos usuarios ou recusar a conexao; um cookie SESSDATA
// opcional melhora o resultado.
const zlib = require('zlib');
const { criarCaminhos, horaDaRede } = require('./caminhos');
const { presente, quantia, umaLinha, criarSequencias } = require('./moedas');
const { resposta, selo, comMarcas } = require('./marcas');
const { ligar, novaEspera, passageiro, criarRetomada } = require('./retomada');

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  'Referer': 'https://live.bilibili.com/',
  'Accept': 'application/json',
};

// 🔒 v0.127.1: teto do pacote descompactado — um frame "bomba" não pode
// estourar a memória (o chat real fica na casa dos KB)
const LIMITE_INFLADO = 4 * 1024 * 1024;
// 🔒 v0.179: o teto acima é POR pacote; um frame com 200 pacotes «bomba» de
// 14 bytes cada inflava 800 MB e prendia o programa por segundos. Agora cada
// frame tem um orçamento TOTAL de descompressão e uma profundidade máxima de
// pacote dentro de pacote (o chat real usa um nível)
const LIMITE_FRAME = 8 * 1024 * 1024;
const PROFUNDIDADE_MAX = 2;
// Teto do frame WebSocket vindo do servidor de danmaku (o padrão da biblioteca
// é 100 MB; o chat real fica na casa dos KB)
const WS_MAX_PAYLOAD = 16 * 1024 * 1024;

// 🛡️ v0.172: as consultas à API da Bilibili (sala, acesso ao chat, histórico,
// audiência) passam pelos caminhos de reserva do Kick — Node → Node com a
// assinatura do Chrome → curl → PowerShell — quando o site barra o programa
// (a Bilibili já barrou o TLS de programas que não são navegador).
// Gancho de teste: OBS_TESTE_BILIBILI_BASE troca a api.live.bilibili.com.
const BILI_BASE = (process.env.OBS_TESTE_BILIBILI_BASE || 'https://api.live.bilibili.com/').replace(/\/?$/, '/');
const caminhos = criarCaminhos({ rede: 'bilibili', rotulo: 'Bilibili', artigo: 'A', headers: BROWSER_HEADERS, referer: 'https://live.bilibili.com/', tempoMs: 15000 });
// bilibiliPedir(caminho, { headers, extra }) → { status, ok, texto, json, via }
function bilibiliPedir(caminho, opcoes = {}) {
  const url = /^https?:\/\//.test(caminho) ? caminho : BILI_BASE + caminho.replace(/^\//, '');
  return caminhos.pedir(url, opcoes);
}

const OP_HEARTBEAT = 2;
const OP_MESSAGE = 5;
const OP_AUTH = 7;
const OP_AUTH_REPLY = 8;

function packet(op, bodyStr) {
  const body = Buffer.from(bodyStr, 'utf8');
  const header = Buffer.alloc(16);
  header.writeUInt32BE(16 + body.length, 0);
  header.writeUInt16BE(16, 4);
  header.writeUInt16BE(1, 6);
  header.writeUInt32BE(op, 8);
  header.writeUInt32BE(1, 12);
  return Buffer.concat([header, body]);
}

// `orcamento` é um só para o frame inteiro (compartilhado pela recursão)
function* parsePackets(buffer, orcamento = { restante: LIMITE_FRAME }, profundidade = 0) {
  let offset = 0;
  while (offset + 16 <= buffer.length) {
    const packLen = buffer.readUInt32BE(offset);
    if (packLen < 16 || offset + packLen > buffer.length) return;
    const protoVer = buffer.readUInt16BE(offset + 6);
    const op = buffer.readUInt32BE(offset + 8);
    const body = buffer.subarray(offset + 16, offset + packLen);
    if (op === OP_MESSAGE && (protoVer === 2 || protoVer === 3)) {
      // 🔒 v0.179: orçamento do frame esgotado ou pacote aninhado demais — o
      // resto do frame é descartado
      if (orcamento.restante <= 0 || profundidade >= PROFUNDIDADE_MAX) return;
      const teto = Math.min(LIMITE_INFLADO, orcamento.restante);
      let dentro = null;
      try {
        dentro = protoVer === 2
          ? zlib.inflateSync(body, { maxOutputLength: teto })
          : zlib.brotliDecompressSync(body, { maxOutputLength: teto });
      } catch { dentro = null; orcamento.restante -= teto; /* passou do teto ou veio corrompido: o trabalho gasto conta no orçamento */ }
      if (dentro) {
        orcamento.restante -= dentro.length;
        yield* parsePackets(dentro, orcamento, profundidade + 1);
      }
    } else {
      yield { op, body };
    }
    offset += packLen;
  }
}

// 💬 v0.195: a marca { ts, ct } que a Bilibili dá a cada mensagem é a mesma ao vivo e no histórico
// 🏷️ v0.198: quem modera a sala, a assinatura do canal («guarda») e a medalha do fã-clube
// A quem o comentário responde (a Bilibili diz só o nome, dentro de um texto em JSON)
function respostaDaBilibili(extra) {
  try { const e = JSON.parse(extra); return e.show_reply && e.reply_uname ? resposta({ para: e.reply_uname, login: Number(e.reply_mid) > 0 ? e.reply_mid : '' }) : null; } catch { return null; }
}
const GUARDAS = { 1: 'Governador', 2: 'Almirante', 3: 'Capitão' };
function selosDaBilibili({ admin, guarda, medalha, nivel }) {
  const g = GUARDAS[guarda], n = quantia(nivel), nome = umaLinha(medalha, 40);
  return [
    admin && selo('bilibili:admin', { cargo: 'mod', nome: 'Administrador da sala' }),
    g && selo('bilibili:guarda', { nome: g, rotulo: `⚓ ${g}`, dica: `${g}: assinatura do canal na Bilibili` }),
    nome && n && selo('bilibili:medalha', { nome: `${nome} ${n}`, proprio: true }),
  ];
}
const idDaMarca = (m) => (m && m.ct ? `bili-m-${m.ts}-${umaLinha(m.ct, 40)}` : null);

class BilibiliConnector {
  constructor(roomInput, handlers, options = {}) {
    this.roomInput = roomInput.trim();
    this.handlers = handlers;
    // Quebra de linha num cookie viraria outro cabeçalho na requisição
    this.cookie = String(options.cookie || '').replace(/[\r\n]/g, '').trim().slice(0, 4000);
    this.ws = null;
    this.stopped = false;
    this.heartbeat = null;
    this.retryMs = 3000;
    this.roomId = null;
    this.uid = 0;
    // 🎁 v0.195: a Bilibili manda um aviso por toque; os seguidos viram um cartão só
    this.retomar = criarRetomada(this, (desde) => this.fetchHistory(desde));
    this.quedas = 0; // 🔁 v0.195: tentativas seguidas sem conseguir entrar
    this.presentes = criarSequencias((d, vezes) => this.emit(d.autor, '', ['presente Bilibili'], null, {
      login: d.login, id: d.id, presente: presente('bilibili', { nome: d.nome, vezes }),
    }));
  }

  async start() {
    this.handlers.onStatus('connecting', 'Buscando a sala na Bilibili...');
    const idMatch = this.roomInput.match(/live\.bilibili\.com\/(\d+)/) || this.roomInput.match(/^(\d+)$/);
    if (!idMatch) {
      this.handlers.onStatus('error', 'Informe o número da sala da Bilibili (ex.: 21452505) ou o link da live.');
      return;
    }
    try {
      await this.resolveRoom(Number(idMatch[1]));
      this.connectRetryMs = 0;
    } catch (err) {
      if (this.stopped) return;
      // 🛡️ v0.172: sala inexistente é definitivo; site barrado, rede fora ou o
      // «controle de risco» da Bilibili são passageiros — insiste sozinho
      if (!passageiro(err) && !err.controleDeRisco) { this.handlers.onStatus('error', err.message); return; }
      this.connectRetryMs = novaEspera(this.connectRetryMs, err.barrado || err.controleDeRisco);
      const s = Math.round(this.connectRetryMs / 1000);
      const explicacao = err.barrado ? ' ' + caminhos.explicacaoBarrado(err) : '';
      this.handlers.onStatus('error', `${err.message}${explicacao} Nova tentativa sozinha em ${s}s.`, { insiste: true, motivo: err.motivo });
      this.connectTimer = setTimeout(() => { this.connectTimer = null; if (!this.stopped) this.start(); }, this.connectRetryMs);
      return;
    }
    if (this.stopped) return;
    this.open();
  }

  acordar() {
    if (this.stopped || !this.connectTimer) return;
    clearTimeout(this.connectTimer);
    this.connectTimer = null;
    this.start();
  }

  // Só o cookie (os cabeçalhos de sempre já vão pelos caminhos)
  headers() {
    const headers = {};
    if (this.cookie) headers.Cookie = this.cookie.includes('=') ? this.cookie : `SESSDATA=${this.cookie}`;
    return headers;
  }

  async resolveRoom(shortId) {
    const initRes = await bilibiliPedir(`room/v1/Room/room_init?id=${shortId}`, { headers: this.headers() });
    if (!initRes.ok || !initRes.json) throw Object.assign(new Error(`Bilibili respondeu com erro ${initRes.status}.`), { status: initRes.status });
    const init = initRes.json;
    if (init.code !== 0 || !init.data?.room_id) throw new Error(`Sala ${shortId} não encontrada na Bilibili.`);
    this.roomId = init.data.room_id;

    if (this.cookie) {
      const uidMatch = this.cookie.match(/DedeUserID=(\d+)/);
      if (uidMatch) this.uid = Number(uidMatch[1]);
    }

    const danmuRes = await bilibiliPedir(`xlive/web-room/v1/index/getDanmuInfo?id=${this.roomId}&type=0`, { headers: this.headers() });
    if (!danmuRes.ok || !danmuRes.json) throw Object.assign(new Error(`Bilibili respondeu com erro ${danmuRes.status}.`), { status: danmuRes.status });
    const danmu = danmuRes.json;
    if (danmu.code !== 0 || !danmu.data?.token) {
      const e = new Error('A Bilibili recusou a conexão anônima (controle de risco deles).');
      e.controleDeRisco = true;
      throw e;
    }
    this.token = danmu.data.token;
    const host = danmu.data.host_list?.[0];
    this.wsUrl = host ? `wss://${host.host}:${host.wss_port}/sub` : 'wss://broadcastlv.chat.bilibili.com:443/sub';
  }

  open() {
    if (this.stopped) return;
    const ws = ligar(this.wsUrl, { headers: { Origin: 'https://live.bilibili.com' }, maxPayload: WS_MAX_PAYLOAD });
    this.ws = ws;

    ws.on('open', () => {
      ws.send(packet(OP_AUTH, JSON.stringify({
        uid: this.uid,
        roomid: this.roomId,
        protover: 3,
        platform: 'web',
        type: 2,
        key: this.token,
      })));
    });

    ws.on('message', (raw) => {
      let buffer = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
      try {
        for (const { op, body } of parsePackets(buffer)) {
          if (op === OP_AUTH_REPLY) {
            this.retryMs = 3000;
            this.quedas = 0;
            this.handlers.onStatus('connected', `Lendo o chat da sala ${this.roomId} (experimental)`);
            this.retomar();
            if (this.heartbeat) clearInterval(this.heartbeat); // 🔒 v0.127.1: nunca dois relógios
            this.heartbeat = setInterval(() => {
              try { ws.send(packet(OP_HEARTBEAT, '')); } catch {}
            }, 30000);
            try { ws.send(packet(OP_HEARTBEAT, '')); } catch {}
          } else if (op === OP_MESSAGE) {
            this.handleMessage(body);
          }
        }
      } catch { /* pacote malformado: ignora */ }
    });

    ws.on('close', () => {
      if (this.heartbeat) clearInterval(this.heartbeat);
      // Só o socket ATUAL manda reconectar (um antigo caindo depois não pode
      // abrir uma segunda conexão em paralelo)
      if (this.ws !== ws) return;
      this.scheduleReconnect();
    });
    ws.on('error', () => { /* o evento close cuida da reconexao */ });
  }

  scheduleReconnect() {
    if (this.stopped) return;
    this.handlers.onStatus('connecting', 'Conexão caiu, reconectando...');
    // 🔁 v0.195: o acesso à sala tem validade; sem conseguir entrar, pede outro
    this.quedas += 1;
    const deNovo = this.quedas % 3 === 0;
    setTimeout(() => { if (!this.stopped) (deNovo ? this.start() : this.open()); }, this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, 5000);
  }

  handleMessage(body) {
    let data;
    try { data = JSON.parse(body.toString('utf8')); } catch { return; }
    const cmd = String(data.cmd || '');

    if (cmd.startsWith('DANMU_MSG')) {
      const info = data.info || [];
      const text = info[1];
      const user = info[2] || [];
      if (typeof text !== 'string') return;
      // 💬 v0.195: a hora e a marca que a própria Bilibili dá à mensagem — com elas, o
      // histórico de depois de uma queda não repete o que já tinha entrado
      const hora = Number(info[0]?.[4]);
      this.emit(user[1] || 'anônimo', text, [], null, {
        login: user[0] ? String(user[0]) : null, id: idDaMarca(info[9]), timestamp: Math.abs(hora - horaDaRede()) < 864e5 ? hora : 0,
        selos: selosDaBilibili({ admin: Number(user[2]) === 1, guarda: info[7], medalha: info[3]?.[1], nivel: info[3]?.[0] }),
        resposta: respostaDaBilibili(info[0]?.[15]?.extra),
      });
    } else if (cmd === 'SUPER_CHAT_MESSAGE') {
      const d = data.data || {};
      const amount = `CN¥ ${d.price || ''}`;
      this.emit(d.user_info?.uname || 'anônimo', d.message || '', [`superchat ${amount}`], {
        amount,
        color: d.background_bottom_color || '#00a1d6',
        headerColor: d.background_color || '#00a1d6',
        textColor: '#000000',
      }, { selos: selosDaBilibili({ admin: Number(d.user_info?.manager) === 1, guarda: d.user_info?.guard_level, medalha: d.medal_info?.medal_name, nivel: d.medal_info?.medal_level }) });
    } else if (cmd === 'SEND_GIFT' && this.handlers.moeda?.('bilibili')) {
      // 🎁 v0.195 (Labs): nome e quantidade, sem valor (COMBO_SEND só repete estes)
      const d = data.data || {};
      const nome = umaLinha(d.giftName, 80);
      if (!nome) return;
      const autor = umaLinha(d.uname, 80) || 'anônimo';
      const login = Number(d.uid) > 0 ? String(d.uid) : null;
      this.presentes.somar(`${login || autor}|${d.giftId}`, {
        autor, login, nome, id: d.tid ? `bili-g-${umaLinha(d.tid, 60)}` : null,
      }, quantia(d.num) || 1, 3000);
    }
  }

  emit(author, text, badges = [], superchat = null, extra = {}) {
    this.handlers.onMessage({
      ...(extra.presente ? { presente: extra.presente } : {}),
      platform: 'bilibili',
      channel: String(this.roomId),
      id: extra.id || `bili-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      author,
      authorLogin: extra.login || null,
      authorColor: null,
      avatar: null,
      badges,
      superchat,
      ...comMarcas(extra),
      runs: [{ type: 'text', text }],
      timestamp: extra.timestamp || 0, // (sem ela, o servidor põe a da chegada)
      ...(extra.historico ? { fromHistory: true } : {}),
    });
  }

  // Recupera as ultimas mensagens que a propria Bilibili disponibiliza
  // (poucas — e o limite publico deles), enviadas enquanto estavamos fora.
  // (v0.195: so o que veio de `desde` para ca, contado em segundos, como a hora daqui;
  // devolve true quando a Bilibili respondeu)
  async fetchHistory(desde) {
    if (desde === Infinity) return true;
    const res = await bilibiliPedir(`xlive/web-room/v1/dM/gethistory?roomid=${this.roomId}`, { headers: this.headers(), extra: true });
    if (!res.ok || !res.json) return false;
    for (const item of res.json.data?.room || []) {
      if (this.stopped) return true;
      if (!item || typeof item.text !== 'string') continue;
      // check_info.ts vem em segundos; timeline vem no fuso da China (UTC+8)
      let ts = Number(item.check_info?.ts) || 0;
      if (ts && ts < 1e12) ts *= 1000;
      if (!ts) ts = Date.parse(String(item.timeline || '').replace(' ', 'T') + '+08:00') || 0;
      if (!ts || ts < Math.floor(desde / 1000) * 1000) continue;
      const uid = item.uid ? String(item.uid) : null;
      // Sem a marca da Bilibili: um id estavel (tempo + autor + texto) evita
      // duplicar caso o historico seja consultado de novo
      let hash = 0;
      for (const ch of `${item.nickname}|${item.text}`) hash = ((hash * 31) + ch.codePointAt(0)) >>> 0;
      this.emit(item.nickname || 'anônimo', item.text, [], null, {
        id: idDaMarca(item.check_info) || `bili-h-${ts}-${hash}`, timestamp: ts, login: uid, historico: true,
        selos: selosDaBilibili({ admin: Number(item.isadmin) === 1, guarda: item.guard_level, medalha: item.medal?.[1], nivel: item.medal?.[0] }),
      });
    }
    return true;
  }

  // O programa vai desligar este leitor: o que ainda esperava a sequência entra agora
  entregarPendentes() {
    this.presentes.soltarTudo();
  }

  stop() {
    this.stopped = true;
    if (this.connectTimer) clearTimeout(this.connectTimer);
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.ws) try { this.ws.close(); } catch {}
  }
}

module.exports = { BilibiliConnector, bilibiliPedir, bilibiliCaminhos: caminhos, parsePackets, LIMITE_INFLADO, LIMITE_FRAME };
