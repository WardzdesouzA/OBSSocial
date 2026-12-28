// Conector de chat do Kick.
// O chat do Kick e distribuido por um servico publico (Pusher). Para entrar na sala
// precisamos do numero interno do chat (chatroom id), que buscamos na API do site.
const WebSocket = require('ws');
const crypto = require('crypto');
const { criarCaminhos, UA_CHROME } = require('./caminhos');
const { presente, quantia, umaLinha } = require('./moedas');
const { ligar, novaEspera, criarRetomada, esperaDaBusca, TENTATIVAS } = require('./retomada');
const { feito, pessoa, modosQueMudaram } = require('./moderacao');
const { resposta, comMarcas, textoDosRuns } = require('./marcas');

// Chaves publicas do Pusher usadas pelo site do Kick (a mais nova primeiro).
// 🟢 v0.182: a Kick DESLIGOU as duas em outubro de 2026 («App key … not in
// this cluster»); ficam só como reserva, caso o descritor de tempo real volte
// a apontar um Pusher (com a chave e o cluster que ele mandar).
const PUSHER_KEYS = ['32cbd69e4b950bf97679', 'eb1d5f283081a78b932c'];
const PUSHER_CLUSTER = 'us2';
// Gancho de teste: um Pusher de mentira (ws://127.0.0.1:...) no lugar do real
// — com ele ligado, o conector fala o Pusher antigo (os testes 1693/1720 vivem aí)
const PUSHER_BASE = process.env.OBS_TESTE_KICK_PUSHER || `wss://ws-${PUSHER_CLUSTER}.pusher.com`;
const SO_PUSHER_DE_TESTE = !!process.env.OBS_TESTE_KICK_PUSHER;

// ---------------------------------------------------------------------------
// 🟢 v0.182: o chat da Kick saiu do Pusher e foi para um servidor Centrifugo
// da própria Kick. O site faz assim, e o programa faz igual:
//   1. POST web.kick.com/api/v1/realtime/connection  → o descritor: provedor
//      ('centrifugo') e o endereço do servidor (wss://realtime….kick.com/…)
//   2. POST web.kick.com/api/v1/realtime/auth/connection { client_id } → um
//      token JWT de conexão (~45 min), renovado por «refresh» antes de vencer
//   3. no socket: { connect: { token } } → { subscribe: { channel:
//      'chatrooms.<id>.v2' } }; o servidor manda {} de ping, o cliente devolve {}
// Cada publicação traz o MESMO envelope de antes ({ event: 'App\\Events\\…',
// data: '<json>' }) — o parser das mensagens não mudou nada.
// ---------------------------------------------------------------------------
const KICK_WEB_API = process.env.OBS_SOCIAL_KICK_WEB_API || 'https://web.kick.com/api/';
// Se o descritor não vier (API barrada, formato novo), o endereço que o site usava
// em outubro de 2026 — melhor tentar do que ficar sem chat
const KICK_REALTIME_PADRAO = process.env.OBS_TESTE_KICK_REALTIME || 'wss://realtime.us-west-2.platform.kick.com/connection/websocket';

// Quantas páginas de histórico buscar (o Kick devolve 25 por página): 200 comentários ao
// abrir o programa e, depois de uma queda, até 10 mil (v0.195: eram 200 também, e num chat
// movimentado isso é meio minuto)
const PAGINAS_AO_ABRIR = 8;
const PAGINAS_DA_QUEDA = 400;

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  'Accept': 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
};

// ---------------------------------------------------------------------------
// 🟢 v0.169.3 → 🛡️ v0.172: como falar com a API do site do Kick (kick.com/api/...)
//
// O Cloudflare do Kick barra pedidos pela «assinatura» do TLS/HTTP de quem
// pergunta, não pelo que se pergunta: o fetch do Node levava 403 de vez em
// quando — e passou a levar quase sempre. Os caminhos de reserva (Node com a
// assinatura do Chrome → curl → PowerShell → navegador aberto) moram agora em
// connectors/caminhos.js, compartilhados com as outras redes; o Kick é a
// única com o caminho 5 (o site aceita a consulta feita por uma página).
// ---------------------------------------------------------------------------
const KICK_API = process.env.OBS_SOCIAL_KICK_API || 'https://kick.com/api/';
const caminhos = criarCaminhos({
  rede: 'kick', rotulo: 'Kick', bloqueador: 'o Cloudflare', navegador: true,
  headers: BROWSER_HEADERS, referer: 'https://kick.com/',
});
const kickApiConfigurar = caminhos.configurar;
const kickApiEstado = caminhos.estado;

// Devolve { status, ok, texto, json, via } (ver caminhos.js). `extra: true` =
// pedido que não é essencial (avatar, audiência): quando tudo acabou de ser
// barrado, desiste na hora em vez de insistir.
function kickApi(caminho, opcoes = {}) {
  const url = /^https?:\/\//.test(caminho) ? caminho : KICK_API + caminho;
  return caminhos.pedir(url, opcoes);
}

// A frase para o apresentador quando o Cloudflare barrou todos os caminhos
function explicacaoBarrado(err) {
  if (err.navegadorBarrado) {
    return 'O Cloudflare do Kick barrou até o navegador deste computador. Abra kick.com neste mesmo navegador, passe pela verificação «sou humano» e clique em 🔄 aqui.';
  }
  return 'O Cloudflare do Kick barrou o programa. Abra o painel ou as configurações num navegador deste computador e deixe aberto: a consulta passa a ser feita por ele.';
}

// Emotes do Kick vem no texto como [emote:12345:nomeDoEmote]
function buildRuns(content) {
  const runs = [];
  const regex = /\[emote:(\d+):([^\]]*)\]/g;
  let cursor = 0;
  let match;
  while ((match = regex.exec(content)) !== null) {
    if (match.index > cursor) runs.push({ type: 'text', text: content.slice(cursor, match.index) });
    runs.push({
      type: 'emote',
      alt: match[2] || 'emote',
      url: `https://files.kick.com/emotes/${match[1]}/fullsize`,
    });
    cursor = match.index + match[0].length;
  }
  if (cursor < content.length) runs.push({ type: 'text', text: content.slice(cursor) });
  return runs.length ? runs : [{ type: 'text', text: content }];
}

// Cargos que o painel já desenha bonito por conta própria
const CARGOS_KICK = {
  broadcaster: 'dono', moderator: 'mod', subscriber: 'sub',
  vip: 'vip', og: 'og', founder: 'founder', verified: 'verificado',
  bot: 'bot', // a Kick marca os robôs oficiais do chat (Botrix...)
};

// Endereço de imagem só entra se for https (nada de javascript: e afins)
const soHttps = (url) => (typeof url === 'string' && url.startsWith('https://') ? url : null);

// A Kick já mudou o nome dessa chave mais de uma vez ("type" e "name"),
// então aceitamos as duas — o distintivo aparece de qualquer jeito.
const chaveDoSelo = (b) => String(b?.type || b?.name || '');

// A arte que a Kick manda no distintivo pode vir em nomes diferentes
const arteDoSelo = (b) => soHttps(b?.image_url) || soHttps(b?.src)
  || soHttps(b?.image?.src) || soHttps(b?.badge_image?.src);

// Junta os dois formatos de distintivo da Kick num só, com imagem quando existe.
// `arteDoCanal` são os desenhos de assinante que o próprio canal desenhou
// (1 mês, 3 meses, 6 meses...), buscados uma vez ao conectar.
// Os meses do assinante, e quantas inscrições a pessoa já deu de presente
function quantosDaKick(chave, count) {
  const n = quantia(count);
  if (!n) return {};
  if (chave === 'subscriber') return { meses: n };
  return chave === 'sub_gifter' ? { rotulo: `🎁 ${n}`, dica: n === 1 ? 'Deu 1 inscrição de presente' : `Deu ${n} inscrições de presente` } : {};
}
// A quem a mensagem responde
function respostaDaKick(data) {
  let m = data.metadata;
  if (typeof m === 'string') { try { m = JSON.parse(m); } catch { m = null; } }
  const quem = objeto(objeto(m).original_sender), qual = objeto(objeto(m).original_message);
  if (data.type !== 'reply' || !qual.id) return null;
  return resposta({ id: qual.id, para: quem.username, login: loginDoKick(quem.slug, quem.username), texto: textoDosRuns(buildRuns(String(qual.content || ''))) });
}
function selosDaKick(badges, badgesV2, arteDoCanal) {
  const imagens = new Map();
  for (const b of badgesV2 || []) {
    const chave = chaveDoSelo(b);
    const url = arteDoSelo(b);
    if (chave && url) imagens.set(chave, url);
  }
  const selos = [];
  const jaTem = new Set();
  const entrar = (b) => {
    const chave = chaveDoSelo(b);
    if (!chave || jaTem.has(chave)) return;
    jaTem.add(chave);
    let img = imagens.get(chave) || arteDoSelo(b);
    // Assinante: usa o desenho que o canal fez para aquele tempo de assinatura
    if (!img && chave === 'subscriber' && arteDoCanal) img = arteDoCanal(Number(b?.count) || 0);
    selos.push({
      id: 'kick:' + chave,
      cargo: (Object.hasOwn(CARGOS_KICK, chave) && CARGOS_KICK[chave]) || null,
      nome: b?.text || chave.replace(/[-_]/g, ' '),
      img: img || null,
      ...quantosDaKick(chave, b?.count), // 🏷️ v0.198
    });
  };
  for (const b of badges || []) entrar(b);
  // Os que só existem na versão nova (nível, eventos) entram também
  for (const b of badgesV2 || []) entrar(b);
  return selos;
}

// Monta a busca "quantos meses de assinatura -> qual desenho" a partir da
// lista que o canal publica. Escolhe sempre o maior nível já alcançado.
function arteDeAssinante(lista) {
  const niveis = (Array.isArray(lista) ? lista : [])
    .map((b) => ({ meses: Number(b?.months) || 0, img: arteDoSelo(b) }))
    .filter((n) => n.img)
    .sort((a, b) => a.meses - b.meses);
  if (!niveis.length) return null;
  return (meses) => {
    let escolhido = niveis[0].img;
    for (const n of niveis) { if (n.meses <= meses) escolhido = n.img; }
    return escolhido;
  };
}

// Id curto e sempre igual para o mesmo texto (para o histórico sem id próprio)
function idEstavel(texto) {
  let hash = 0;
  for (const ch of String(texto)) hash = ((hash * 31) + ch.codePointAt(0)) >>> 0;
  return hash.toString(36);
}

async function fetchChannelInfo(slug) {
  const caminhos = [
    `v2/channels/${encodeURIComponent(slug)}`,
    `v1/channels/${encodeURIComponent(slug)}`,
  ];
  let lastError = null;
  for (const caminho of caminhos) {
    try {
      const res = await kickApi(caminho);
      if (res.status === 404) throw new Error(`Canal "${slug}" não encontrado no Kick.`);
      if (!res.ok) { lastError = new Error(`Kick respondeu com erro ${res.status}.`); continue; }
      const data = res.json;
      const chatroomId = data?.chatroom?.id;
      // O id numerico do canal e necessario para o historico de mensagens
      // (o endpoint /messages nao aceita o slug)
      // O id numérico do canal é o que o histórico aceita. Vem em data.id e,
      // como reserva, dentro do próprio chatroom (channel_id).
      if (chatroomId) {
        return {
          chatroomId,
          channelId: data?.id || data?.chatroom?.channel_id || null,
          // Os desenhos de assinante do canal (1 mês, 3 meses, 6 meses...)
          arteAssinante: arteDeAssinante(data?.subscriber_badges),
          modos: modosDaSala(data.chatroom),
        };
      }
      lastError = new Error('Resposta do Kick não trouxe o id do chat.');
    } catch (err) {
      lastError = err;
      if (String(err.message).includes('não encontrado')) throw err;
      // 🟢 v0.169.3: todos os caminhos barrados pelo Cloudflare — o v1 levaria
      // o mesmo 403, e cada rodada custa (curl, PowerShell, navegador)
      if (err.barrado) break;
      if (err.status === 0) throw err; // 🚦 v0.195: ninguém respondeu, e aí não é bloqueio
    }
  }
  if (lastError && lastError.barrado) {
    throw Object.assign(new Error(`${lastError.message} ${explicacaoBarrado(lastError)}`), { barrado: true });
  }
  throw new Error(
    (lastError ? lastError.message + ' ' : '') +
    'O Kick pode estar bloqueando consultas automáticas (proteção Cloudflare). Tente de novo em instantes.'
  );
}

const objeto = (v) => (v && typeof v === 'object' ? v : {});
// Nas mensagens do chat a pessoa vem com o nome de endereço («slug»); nos resgates
// e nos KICKs, só com o nome. O endereço é o nome em minúsculas, com «-» no lugar
// de «_» — sem isto, quem tem «_» no nome contaria como duas pessoas no sorteio
function loginDoKick(slug, nome) {
  return (slug ? String(slug) : String(nome || '').replace(/_/g, '-')).toLowerCase() || null;
}

// 🔨 v0.197: os modos do chat, do jeito que a página do canal conta e do jeito que o aviso
// de mudança conta (o lento é em segundos; os outros, em minutos)
function modosDaSala(s) {
  const modos = {};
  const por = (qual, ligado, valor) => { if (typeof ligado === 'boolean') modos[qual] = { ligado, valor: ligado ? Number(valor) || 0 : 0 }; };
  por('lento', s.slow_mode, s.message_interval);
  por('seguidores', s.followers_mode, s.following_min_duration * 60);
  por('inscritos', s.subscribers_mode);
  por('emotes', s.emotes_mode);
  return modos;
}
function modosDoAviso(d) {
  const modos = {};
  const por = (qual, campo, valor) => { if (typeof d[campo]?.enabled === 'boolean') modos[qual] = { ligado: d[campo].enabled, valor: d[campo].enabled ? Number(valor) || 0 : 0 }; };
  por('lento', 'slow_mode', objeto(d.slow_mode).message_interval);
  por('seguidores', 'followers_mode', objeto(d.followers_mode).min_duration * 60);
  por('inscritos', 'subscribers_mode');
  por('emotes', 'emotes_mode');
  por('conta', 'account_age', objeto(d.account_age).min_duration * 60);
  por('robos', 'advanced_bot_protection');
  return modos;
}
// (o número de quem fez vem como 0, mas o nome vem certo)
const daKick = (u) => pessoa(objeto(u).username, objeto(u).slug);

class KickConnector {
  constructor(channel, handlers) {
    this.channel = channel.trim().toLowerCase().replace(/^@/, '');
    this.handlers = handlers;
    this.ws = null;
    this.stopped = false;
    this.retryMs = 2000;
    this.keyIndex = 0;
    this.chatroomId = null;
    this.channelId = null;
    this.arteAssinante = null;  // desenhos de assinante do canal
    this.retomar = criarRetomada(this, (...quando) => this.fetchHistory(...quando));
    // 🟢 v0.182: a identidade desta conexão de tempo real (o token é dela)
    this.clientId = crypto.randomUUID();
    this.geracao = 0;               // cada open() é uma geração: a anterior, se ainda rodando, desiste
    this.refreshTimer = null;
    this.avisosRecentes = new Map(); // 🎁 v0.195: resgates e KICKs dos últimos segundos
    this.modos = null;              // 🔨 v0.197: os modos do chat, como a Kick disse por último
  }

  verModos(agora) {
    for (const modo of modosQueMudaram(this.modos, agora)) this.contar('modo', { modo });
    this.modos = { ...this.modos, ...agora };
  }

  // 🔨 v0.197: o que a moderação fez sem apagar nada
  contar(acao, dados) {
    this.handlers.onModeracao?.({ platform: 'kick', feito: feito(acao, dados) });
  }

  async start() {
    this.handlers.onStatus('connecting', `Buscando o chat de ${this.channel} no Kick...`);
    try {
      const info = await fetchChannelInfo(this.channel);
      this.chatroomId = info.chatroomId;
      this.channelId = info.channelId;
      this.arteAssinante = info.arteAssinante || null;
      this.verModos(info.modos);
      this.connectRetryMs = 0; // conectou: zera a espera
    } catch (err) {
      if (this.stopped) return;
      // Canal inexistente e permanente; o resto (Cloudflare 403 etc.) e
      // passageiro: insiste sozinho com espera crescente, sem o streamer
      // precisar clicar em reconectar no meio da live
      if (String(err.message).includes('não encontrado')) {
        this.handlers.onStatus('error', err.message);
        return;
      }
      this.connectRetryMs = novaEspera(this.connectRetryMs, err.barrado);
      const s = Math.round(this.connectRetryMs / 1000);
      // 🟢 v0.169.3: «insiste» avisa o servidor para NÃO desligar este
      // conector — antes ele era desligado no erro, e a nova tentativa
      // prometida nunca acontecia (só clicando em 🔄)
      this.handlers.onStatus('error', `${err.message} Nova tentativa sozinha em ${s}s.`, { insiste: true, barrado: err.barrado, motivo: err.motivo });
      this.connectTimer = setTimeout(() => { this.connectTimer = null; if (!this.stopped) this.start(); }, this.connectRetryMs);
      return;
    }
    if (this.stopped) return;
    this.open();
  }

  // 🟢 v0.169.3: apareceu um jeito novo de consultar o Kick (uma página
  // abriu neste computador): se está só esperando a próxima tentativa,
  // tenta agora em vez de esperar os minutos combinados.
  acordar() {
    if (this.stopped || !this.connectTimer) return;
    clearTimeout(this.connectTimer);
    this.connectTimer = null;
    this.start();
  }

  open() {
    if (this.stopped) return;
    if (SO_PUSHER_DE_TESTE) { this.abrirPusher(PUSHER_KEYS[this.keyIndex % PUSHER_KEYS.length], PUSHER_BASE); return; }
    this.abrirRealtime();
  }

  // ---------- 🟢 v0.182: o caminho de hoje (descritor → token → Centrifugo) ----------
  async realtimePost(caminho, corpo) {
    return kickApi(KICK_WEB_API + caminho, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://kick.com' },
      body: JSON.stringify(corpo),
    });
  }
  // O descritor: { provedor: 'centrifugo', url } ou { provedor: 'pusher', key, base }
  async descritorRealtime() {
    try {
      const res = await this.realtimePost('v1/realtime/connection', {
        client: { id: this.clientId, type: 'web' },
        capabilities: { accepted_providers: [{ provider: 'centrifugo' }, { provider: 'pusher' }] },
      });
      const lista = res.ok && res.json && res.json.data && Array.isArray(res.json.data.connections) ? res.json.data.connections : [];
      const cf = lista.find((c) => c && c.provider === 'centrifugo' && c.credentials && /^wss?:\/\/[A-Za-z0-9._\-]+(:\d+)?\/[A-Za-z0-9._\-\/]*$/.test(String(c.credentials.url || '')));
      if (cf) return { provedor: 'centrifugo', url: String(cf.credentials.url) };
      const pu = lista.find((c) => c && c.provider === 'pusher' && c.credentials && /^[a-f0-9]{20}$/i.test(String(c.credentials.app_key || c.credentials.key || '')));
      if (pu) {
        const cluster = String(pu.credentials.cluster || PUSHER_CLUSTER).replace(/[^a-z0-9-]/gi, '') || PUSHER_CLUSTER;
        return { provedor: 'pusher', key: String(pu.credentials.app_key || pu.credentials.key), base: `wss://ws-${cluster}.pusher.com` };
      }
    } catch (err) {
      if (err && err.barrado) throw err; // barrado é barrado: o token também não viria
    }
    return { provedor: 'centrifugo', url: KICK_REALTIME_PADRAO, adivinhado: true };
  }
  async tokenRealtime() {
    const res = await this.realtimePost('v1/realtime/auth/connection', { client_id: this.clientId });
    const token = res.ok && res.json && res.json.data ? res.json.data.token : null;
    if (typeof token !== 'string' || !token) {
      throw new Error(res.ok ? 'O Kick não devolveu o token do chat.' : `Kick respondeu com erro ${res.status}.`);
    }
    return token;
  }
  async abrirRealtime() {
    const geracao = ++this.geracao;
    let desc, token;
    try {
      desc = await this.descritorRealtime();
      if (this.stopped || geracao !== this.geracao) return;
      if (desc.provedor === 'pusher') { this.abrirPusher(desc.key, desc.base); return; }
      token = await this.tokenRealtime();
    } catch (err) {
      if (this.stopped || geracao !== this.geracao) return;
      this.falhaRealtime(err);
      return;
    }
    if (this.stopped || geracao !== this.geracao) return;
    this.abrirCentrifugo(desc.url, token);
  }
  // Sem descritor/token (API barrada, rede fora): espera crescente e tenta de
  // novo sozinho — o mesmo jeito do start(), sem o streamer clicar em 🔄
  falhaRealtime(err) {
    this.connectRetryMs = novaEspera(this.connectRetryMs, err && err.barrado);
    const s = Math.round(this.connectRetryMs / 1000);
    const texto = err && err.barrado ? `${err.message} ${explicacaoBarrado(err)}` : ((err && err.message) || 'Não consegui abrir o chat do Kick.');
    this.handlers.onStatus('error', `${texto} Nova tentativa sozinha em ${s}s.`, { insiste: true, barrado: err && err.barrado, motivo: err && err.motivo });
    this.connectTimer = setTimeout(() => { this.connectTimer = null; if (!this.stopped) this.open(); }, this.connectRetryMs);
  }
  abrirCentrifugo(url, token) {
    if (this.stopped) return;
    const ws = ligar(url, { headers: { Origin: 'https://kick.com', 'User-Agent': UA_CHROME } });
    this.ws = ws;
    let established = false;
    let seq = 0;
    const idConnect = ++seq;
    let idSub = 0;
    const idsExtras = new Set(); // 🎁 v0.195: os pedidos dos canais de resgates e KICKs
    const limparRefresh = () => { if (this.refreshTimer) { clearTimeout(this.refreshTimer); this.refreshTimer = null; } };
    // O token vence (ttl em segundos): pede outro e manda «refresh» um minuto antes
    const agendarRefresh = (ttl) => {
      limparRefresh();
      const segundos = Math.max(5, Math.min(Number(ttl) || 2700, 86400) - 60);
      this.refreshTimer = setTimeout(async () => {
        this.refreshTimer = null;
        if (this.ws !== ws || ws.readyState !== WebSocket.OPEN) return;
        try {
          const novo = await this.tokenRealtime();
          if (this.ws !== ws || ws.readyState !== WebSocket.OPEN) return;
          ws.send(JSON.stringify({ refresh: { token: novo }, id: ++seq }));
        } catch {
          try { ws.close(); } catch {} // sem token novo: reconecta do zero (o close cuida)
        }
      }, segundos * 1000);
    };
    const tratar = (m) => {
      if (!m || typeof m !== 'object') return;
      if (m.id === idConnect && m.connect) {
        this.retryMs = 2000;
        this.connectRetryMs = 0;
        if (m.connect.expires !== false) agendarRefresh(m.connect.ttl);
        idSub = ++seq;
        ws.send(JSON.stringify({ subscribe: { channel: `chatrooms.${this.chatroomId}.v2` }, id: idSub }));
        return;
      }
      if (idSub && m.id === idSub && m.subscribe) {
        established = true;
        this.handlers.onStatus('connected', `Lendo o chat de ${this.channel}`);
        this.retomar();
        for (const canal of this.canaisExtras()) {
          const id = ++seq;
          idsExtras.add(id);
          ws.send(JSON.stringify({ subscribe: { channel: canal }, id }));
        }
        return;
      }
      // Um canal extra recusado não mexe no chat (só ficam faltando os resgates dele)
      if (idsExtras.has(m.id)) return;
      if (m.refresh) { if (m.refresh.expires !== false) agendarRefresh(m.refresh.ttl); return; }
      if (m.error) {
        const e = m.error || {};
        console.log(`  ⚠️ Kick: o servidor do chat recusou (${e.code || '?'}${e.message ? ': ' + String(e.message).slice(0, 80) : ''}).`);
        if (!established) { try { ws.close(); } catch {} }
        return;
      }
      if (m.disconnect) { try { ws.close(); } catch {} return; }
      // a publicação: o envelope { event, data } de sempre
      if (m.push && m.push.pub && m.push.pub.data && typeof m.push.pub.data === 'object') {
        this.handlePusher(JSON.stringify(m.push.pub.data), String(m.push.channel || ''));
      }
    };
    ws.on('open', () => { try { ws.send(JSON.stringify({ connect: { token, name: 'js' }, id: idConnect })); } catch {} });
    ws.on('message', (raw) => {
      try {
        // várias respostas podem vir no mesmo quadro, uma por linha
        for (const linha of raw.toString().split('\n')) {
          const texto = linha.trim();
          if (!texto) continue;
          if (texto === '{}') { ws.send('{}'); continue; } // ping do servidor → pong
          let m; try { m = JSON.parse(texto); } catch { continue; }
          tratar(m);
        }
      } catch (err) {
        if (!this.avisouPacote) {
          this.avisouPacote = true;
          console.log('  ⚠️ Kick: pacote fora do padrão ignorado (' + String(err && err.message || err).slice(0, 80) + ').');
        }
      }
    });
    ws.on('close', () => { limparRefresh(); if (this.ws === ws) this.scheduleReconnect(); });
    ws.on('error', () => { /* o evento close cuida da reconexao */ });
  }

  // ---------- o caminho antigo (Pusher), para o teste e para o caso de a Kick voltar a ele ----------
  abrirPusher(key, base) {
    if (this.stopped) return;
    const url = `${base}/app/${key}?protocol=7&client=js&version=8.4.0&flash=false`;
    const ws = ligar(url, { headers: { Origin: 'https://kick.com' } });
    this.ws = ws;
    let established = false;

    ws.on('message', (raw) => {
      // 🔒 v0.127.1: um pacote fora do padrão não pode derrubar o programa —
      // avisa uma vez no console e segue
      try {
        const acao = this.handlePusher(raw);
        if (acao === 'estabelecida') {
          established = true;
          this.retryMs = 2000;
          ws.send(JSON.stringify({
            event: 'pusher:subscribe',
            data: { auth: '', channel: `chatrooms.${this.chatroomId}.v2` },
          }));
          for (const canal of this.canaisExtras()) ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { auth: '', channel: canal } }));
          this.handlers.onStatus('connected', `Lendo o chat de ${this.channel}`);
          this.retomar();
        } else if (acao === 'ping') {
          ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
        } else if (acao === 'erro' && !established) {
          // Chave do app pode ter mudado; tenta a proxima.
          this.keyIndex++;
          try { ws.close(); } catch {}
        }
      } catch (err) {
        if (!this.avisouPacote) {
          this.avisouPacote = true;
          console.log('  ⚠️ Kick: pacote fora do padrão ignorado (' + String(err && err.message || err).slice(0, 80) + ').');
        }
      }
    });

    // Só o socket ATUAL manda reconectar: um socket antigo caindo depois
    // não pode disparar uma segunda conexão em paralelo
    ws.on('close', () => { if (this.ws === ws) this.scheduleReconnect(); });
    ws.on('error', () => { /* o evento close cuida da reconexao */ });
  }

  // 🎁 v0.195: a Kick publica as mensagens em «chatrooms.<sala>.v2», mas os
  // resgates de pontos saem em «chatroom_<sala>» e os KICKs em «channel_<canal>».
  // O programa só assinava o primeiro: nenhum resgate da Kick chegava ao painel.
  canaisExtras() {
    return [`chatroom_${this.chatroomId}`, ...(this.channelId ? [`channel_${this.channelId}`, `channel.${this.channelId}`] : [])];
  }

  // O mesmo aviso publicado em dois canais entra uma vez só. Dois resgates iguais
  // da mesma pessoa são dois avisos no MESMO canal, e entram os dois: por isso a
  // conta é por canal (o 2º de um canal só é repetido se outro já trouxe dois)
  jaVeioPorOutroCanal(aviso, d, canal) {
    const quem = objeto(d.user).username || objeto(d.sender).username || d.username || '';
    const oque = d.reward_title || objeto(d.reward).title || d.gift_transaction_id || objeto(d.gift).gift_id || '';
    const chave = [aviso, quem, oque, d.user_input || d.message || ''].join('|');
    const agora = Date.now();
    for (const [k, v] of this.avisosRecentes) if (agora - v.em > 10000) this.avisosRecentes.delete(k);
    const visto = this.avisosRecentes.get(chave) || { porCanal: {} };
    visto.em = agora;
    this.avisosRecentes.set(chave, visto);
    const vez = visto.porCanal[canal] = (visto.porCanal[canal] || 0) + 1;
    return Object.entries(visto.porCanal).some(([outro, n]) => outro !== canal && n >= vez);
  }

  // Um pacote do Pusher. Devolve o que o socket precisa fazer em seguida
  // ('estabelecida', 'ping', 'erro') ou null quando ja foi tudo tratado aqui.
  handlePusher(raw, canal) {
    let packet;
    try { packet = JSON.parse(raw.toString()); } catch { return null; }
    if (!packet || typeof packet !== 'object') return null;
    if (canal === undefined) canal = String(packet.channel || '');

    if (packet.event === 'pusher:connection_established') return 'estabelecida';
    if (packet.event === 'pusher:ping') return 'ping';
    if (packet.event === 'pusher:error') return 'erro';
    // 🚦 v0.195: a própria Kick avisa a hora em que a live começa e a hora em que acaba
    if (packet.event === 'App\\Events\\StreamerIsLive') { this.handlers.onLive?.('no-ar'); return null; }
    if (packet.event === 'App\\Events\\StopStreamBroadcast') { this.handlers.onLive?.('fora'); return null; }
    if (packet.event === 'App\\Events\\ChatMessageEvent') {
      let data;
      try { data = JSON.parse(packet.data); } catch { return null; }
      if (!data || typeof data !== 'object') return null;
      this.emitChat(data, false);
      return null;
    }
    // 🎁 v0.178: resgate de recompensa do canal (pontos), com o nome da
    // recompensa e o texto que a pessoa digitou (se a recompensa pedir texto).
    // 🪙 v0.195: e os KICKs. Os dois chegam com ou sem o prefixo «App\\Events\\».
    const aviso = String(packet.event || '').replace(/^.*\\/, '');
    if (aviso === 'RewardRedeemedEvent' || aviso === 'KicksGifted' || aviso === 'KicksGiftedEvent') {
      let d = packet.data;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return null; } }
      if (!d || typeof d !== 'object' || this.jaVeioPorOutroCanal(aviso, d, canal)) return null;
      if (aviso === 'RewardRedeemedEvent') this.emitResgate(d);
      else this.emitKicks(d);
      return null;
    }
    // 🗑️ Moderação: mensagem apagada, pessoa banida/silenciada, chat limpo.
    // Sem isto, o que o mod tirou do chat continuava na tela da live.
    if (!this.handlers.onRemove) return null;
    let dados = null;
    try { dados = JSON.parse(packet.data); } catch { return null; }
    if (!dados || typeof dados !== 'object') return null;
    if (packet.event === 'App\\Events\\MessageDeletedEvent') {
      const id = dados.message?.id || dados.id;
      const regras = (Array.isArray(dados.violatedRules) ? dados.violatedRules : []).filter((r) => typeof r === 'string').join(', ');
      if (id) this.handlers.onRemove({ platform: 'kick', ids: [String(id)], feito: feito('apagou', { como: dados.aiModerated === true ? 'automatica' : '', motivo: regras }) });
    } else if (packet.event === 'App\\Events\\UserBannedEvent') {
      const quem = dados.user?.slug || dados.user?.username;
      const porTempo = dados.permanent === false; // (a duração vem em minutos)
      if (quem) this.handlers.onRemove({ platform: 'kick', autor: String(quem), feito: feito(porTempo ? 'castigo' : 'baniu', { quem: daKick(dados.banned_by), alvo: daKick(dados.user), segundos: porTempo ? dados.duration * 60 : 0 }) });
    } else if (packet.event === 'App\\Events\\ChatroomClearEvent') {
      this.handlers.onRemove({ platform: 'kick', tudo: true, feito: feito('limpou') });
    } else if (aviso === 'UserUnbannedEvent' && dados.user) this.contar('liberou', { quem: daKick(dados.unbanned_by), alvo: daKick(dados.user) });
    else if (aviso === 'PinnedMessageCreatedEvent') this.contar('fixou', { quem: daKick(dados.pinnedBy), alvo: daKick(objeto(dados.message).sender) });
    else if (aviso === 'PinnedMessageDeletedEvent') this.contar('soltou');
    else if (aviso === 'ChatroomUpdatedEvent') this.verModos(modosDoAviso(dados));
    return null;
  }

  emitChat(data, fromHistory) {
    if (!data || typeof data !== 'object') return; // 🔒 v0.127.1
    const ts = Date.parse(data.created_at) || 0; // (sem ela, o servidor põe a da chegada)
    // ATENÇÃO: aqui existia "do histórico, só o que for mais novo que a última
    // mensagem já emitida". Como o histórico do Kick é justamente o passado
    // recente, isso jogava fora TODAS as mensagens sempre que a conexão caía e
    // voltava — o buraco nunca era recuperado. Quem barra repetição é o
    // servidor, pelo id da mensagem, que o Kick fornece.
    const sender = (data.sender && typeof data.sender === 'object') ? data.sender : {};
    // 🔒 v0.127.1: formas conferidas — a Kick já mudou o formato mais de uma vez
    const brutos = Array.isArray(sender.identity?.badges) ? sender.identity.badges : [];
    const brutosV2 = Array.isArray(sender.identity?.badges_v2) ? sender.identity.badges_v2 : [];
    const badges = brutos
      .map((b) => (b && typeof b === 'object' ? b.type : null))
      .filter((t) => typeof t === 'string' && t)
      .map((t) => (Object.hasOwn(CARGOS_KICK, t) ? CARGOS_KICK[t] : t));
    this.handlers.onMessage({
      platform: 'kick',
      channel: this.channel,
      // Sem id próprio (raro), monta um id estável a partir do conteúdo: assim
      // a mesma mensagem do histórico não entra duas vezes
      id: data.id || (fromHistory
        ? `kick-h-${ts}-${idEstavel(`${(data.sender || {}).username}|${data.content}`)}`
        : `kick-${Date.now()}-${Math.random().toString(36).slice(2)}`),
      author: sender.username || 'anônimo',
      authorLogin: String(sender.slug || sender.username || '').toLowerCase() || null,
      authorColor: sender.identity?.color || null,
      avatar: null,
      badges,
      // Kick: founder (fundador, primeiros assinantes) tem nivel proprio;
      // os demais subs entram como 'kick'
      subTier: badges.includes('founder') ? 'kickFounder'
        : badges.includes('sub') ? 'kick' : null,
      // 🏷️ Distintivos com a arte da própria Kick. Os "badges_v2" trazem a
      // imagem (nível do canal, assinatura, eventos); os "badges" trazem o
      // cargo e o nome curto. Juntamos os dois pelo nome.
      selos: selosDaKick(brutos, brutosV2, this.arteAssinante),
      ...comMarcas({ resposta: respostaDaKick(data) }),
      runs: buildRuns(String(data.content || '')),
      timestamp: ts,
      ...(fromHistory ? { fromHistory: true } : {}),
    });
  }

  // 🎁 v0.178: um resgate vira um comentário com o bloco `resgate` (o painel,
  // o chat fixo e a tela desenham o cartão especial a partir dele)
  emitResgate(d) {
    const recompensa = objeto(d.reward);
    const titulo = umaLinha(d.reward_title || d.title || recompensa.title, 80) || 'Resgate';
    const quem = objeto(d.user);
    const autor = String(d.username || quem.username || 'anônimo').slice(0, 80);
    const entrada = String(d.user_input || '').slice(0, 500);
    const custoBruto = Number(d.reward_cost ?? d.cost ?? recompensa.cost);
    const cor = String(d.reward_background_color || d.background_color || recompensa.background_color || '');
    // 🙋 v0.192: o id da recompensa (e o do resgate), quando o pacote traz. O
    // nome do campo ainda não foi visto num resgate de verdade: só valem os nomes
    // sem ambiguidade (reward_id ou reward.id; redemption_id). Sem o id, os
    // Pedidos casam a recompensa pelo título.
    const idTexto = (v) => (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)) ? String(v).trim().slice(0, 100) : '');
    const idRecompensa = idTexto(d.reward_id) || idTexto(recompensa.id);
    const idResgate = idTexto(d.redemption_id);
    this.handlers.onMessage({
      platform: 'kick',
      channel: this.channel,
      // com o id do resgate, a mesma entrega repetida não entra duas vezes
      id: idResgate ? `kick-r-${idResgate}` : `kick-r-${Date.now()}-${idEstavel(`${autor}|${titulo}|${entrada}`)}`,
      author: autor,
      authorLogin: loginDoKick(quem.slug, d.username || quem.username),
      authorColor: null,
      avatar: null,
      badges: ['resgate ' + titulo],
      subTier: null,
      resgate: {
        ...(idRecompensa ? { id: idRecompensa } : {}),
        titulo,
        custo: Number.isFinite(custoBruto) && custoBruto > 0 ? custoBruto : null,
        cor: /^#[0-9a-f]{6}$/i.test(cor) ? cor : null,
        entrada: !!entrada,
      },
      runs: buildRuns(entrada),
      timestamp: 0, // o aviso não traz a hora
    });
  }

  // 🪙 v0.195: KICKs, a moeda da Kick. O presente (com a mensagem, quando a pessoa
  // escreve uma) vira um comentário com o bloco `presente`
  emitKicks(d) {
    if (!(this.handlers.moeda && this.handlers.moeda('kicks'))) return;
    const quem = objeto(d.sender);
    const brinde = objeto(d.gift);
    const mimo = presente('kicks', { nome: brinde.name, quantidade: brinde.amount ?? d.amount });
    if (!mimo.nome && !mimo.quantidade) return;
    const autor = umaLinha(quem.username || d.username, 80) || 'anônimo';
    const recado = String(d.message || '').slice(0, 500);
    const cor = String(quem.username_color || '');
    this.handlers.onMessage({
      platform: 'kick',
      channel: this.channel,
      id: 'kick-k-' + (umaLinha(d.gift_transaction_id, 100) || `${Date.now()}-${idEstavel(`${autor}|${mimo.nome}|${recado}`)}`),
      author: autor,
      authorLogin: loginDoKick(quem.slug, quem.username || d.username),
      authorColor: /^#[0-9a-f]{6}$/i.test(cor) ? cor : null,
      avatar: null,
      badges: ['presente KICKs'],
      subTier: null,
      presente: mimo,
      runs: buildRuns(recado),
      timestamp: Date.parse(d.created_at) || 0,
    });
  }

  // Recupera as mensagens que o proprio site do Kick ainda guarda.
  //
  // O endpoint devolve 25 por vez E um "cursor" para continuar mais para tras.
  // Antes so a primeira pagina era lida, entao o maximo que voltava eram 25
  // comentarios, por mais longo que fosse o buraco. Agora seguimos o cursor.
  // (v0.195: so o que veio de `desde` para ca; devolve a hora do mais novo. Com `desde` 0,
  // «Recuperar mensagens perdidas», sao umas paginas a mais, e nunca menos do que o buraco)
  async fetchHistory(desde, pausa = (ms) => new Promise((r) => setTimeout(r, ms)), buraco = desde) {
    if (desde === Infinity) return true;
    // (a hora das mensagens vem só em segundos)
    [desde, buraco] = [desde, buraco].map((hora) => Math.floor(hora / 1000) * 1000);
    // O endpoint de mensagens usa o ID NUMERICO do canal (com o slug ele
    // responde erro e o historico nunca vinha). Tentamos o id primeiro e o
    // slug como reserva, caso o formato mude de novo.
    const alvos = [];
    if (this.channelId) alvos.push(String(this.channelId));
    alvos.push(encodeURIComponent(this.channel));
    for (const alvo of alvos) {
      const leu = await this.lerHistorico(alvo, desde, pausa, buraco || Infinity);
      if (leu) return leu;
    }
    return false;
  }

  // Segue o cursor, do mais novo para trás, até o último comentário que já tinha entrado.
  // Devolve false se o endereco nem respondeu (para o chamador tentar o outro formato)
  async lerHistorico(alvo, desde, pausa, buraco) {
    const vistas = new Set();
    let lote = [];
    let maisNovo = 0;
    let cursor = '';
    let falhas = 0;
    const entregar = (fim) => {
      // A hora vem só em segundos: virar a lista mantém a ordem das do mesmo segundo, e o
      // segundo mais antigo espera o próximo lote, que pode ter mais dele
      const lista = lote.reverse().filter((m) => !(Date.parse(m.created_at) < desde));
      lista.sort((a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0));
      lote = fim ? [] : lista.filter((m) => m.created_at === lista[0].created_at).reverse();
      const prontas = lista.slice(lote.length);
      for (const m of prontas) {
        if (this.stopped) return;
        maisNovo = Math.max(maisNovo, Date.parse(m.created_at) || 0);
        this.emitChat(m, true);
      }
      if (prontas.length) console.log(`  🕘 Kick: histórico com ${prontas.length} mensagens (o servidor descarta as repetidas).`);
    };
    for (let pagina = 0; pagina < PAGINAS_DA_QUEDA && !this.stopped;) {
      const res = await kickApi(`v2/channels/${alvo}/messages${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, { extra: true }).catch(() => null);
      const dados = res && res.ok && res.json && (res.json.data || res.json);
      if (!dados) {
        if (!pagina) return false;
        // Barrou ou falhou no meio: a leitura segue deste ponto (se for demorar, o que já
        // veio entra agora)
        if (falhas) entregar();
        if (falhas >= TENTATIVAS) break;
        await pausa(esperaDaBusca(falhas++));
        continue;
      }
      pagina++;
      falhas = 0;
      const lista = Array.isArray(dados.messages) ? dados.messages : [];
      const novas = lista.filter((m) => m && !vistas.has(m.id || m));
      for (const m of novas) vistas.add(m.id || m);
      // "reply" é uma resposta a outra mensagem e "celebration", o que a pessoa
      // escreve ao comemorar a inscrição (v0.195): são comentários também. Só
      // ficam de fora os avisos que não têm texto.
      lote.push(...novas.filter((m) => m.content));
      if (pagina % 40 === 0) entregar();
      const proximo = String(dados.cursor || '');
      // Fim: a mesma página de novo, ou chegou no que já tinha entrado
      if (!proximo || proximo === cursor || !novas.length) break;
      if ((desde || pagina >= PAGINAS_AO_ABRIR) && lista.some((m) => Date.parse(m?.created_at) < buraco)) break;
      cursor = proximo;
      // Um respiro entre as páginas para não parecer robô apressado
      await pausa(pagina < 20 ? 250 : 1000);
    }
    entregar(true);
    return maisNovo || true;
  }

  scheduleReconnect() {
    if (this.stopped) return;
    this.handlers.onStatus('connecting', 'Conexão caiu, reconectando...');
    setTimeout(() => this.open(), this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, 15000);
  }

  stop() {
    this.stopped = true;
    if (this.connectTimer) clearTimeout(this.connectTimer);
    if (this.refreshTimer) { clearTimeout(this.refreshTimer); this.refreshTimer = null; } // 🟢 v0.182
    if (this.ws) try { this.ws.close(); } catch {}
  }
}

module.exports = { KickConnector, kickApi, kickApiConfigurar, kickApiEstado };
