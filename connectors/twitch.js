// Conector de chat da Twitch.
// Usa a conexao IRC anonima (justinfan) via WebSocket — nao precisa de login nem API key.

const { criarCaminhos } = require('./caminhos');
const { presente, quantia, umaLinha, corDosBits } = require('./moedas');
const { ligar, criarRetomada } = require('./retomada');
const { feito, pessoa, modosQueMudaram } = require('./moderacao');
const { marca, resposta, comMarcas } = require('./marcas');

const IRC_URL = process.env.OBS_TESTE_TWITCH_IRC || 'wss://irc-ws.chat.twitch.tv:443';
// 🛡️ v0.172: as consultas HTTP da Twitch (catálogo de selos, histórico,
// audiência) passam pelos caminhos de reserva do Kick — Node → Node com a
// assinatura do Chrome → curl → PowerShell — quando o site barra o programa.
// Ganchos de teste: OBS_TESTE_TWITCH_GQL e OBS_TESTE_TWITCH_HISTORICO.
const TWITCH_GQL = process.env.OBS_TESTE_TWITCH_GQL || 'https://gql.twitch.tv/gql';
const TWITCH_HISTORICO = (process.env.OBS_TESTE_TWITCH_HISTORICO || 'https://recent-messages.robotty.de/api/v2/recent-messages/').replace(/\/?$/, '/');
const caminhos = criarCaminhos({ rede: 'twitch', rotulo: 'Twitch', headers: { Accept: 'application/json' }, referer: 'https://www.twitch.tv/', tempoMs: 15000 });
// twitchPedir(url, { method, headers, body, extra }) → { status, ok, texto, json, via }
const twitchPedir = (url, opcoes) => caminhos.pedir(url, opcoes);

// ---------------------------------------------------------------------------
// 🏷️ Catálogo de distintivos da Twitch
//
// O chat manda só "moderator/1", "subscriber/12", "bits/1000"... A imagem e o
// nome de cada um vêm da mesma consulta pública que o site da Twitch usa (sem
// login). Buscamos uma vez por canal e guardamos por 1 hora: são os selos
// globais (moderador, VIP, Prime, Turbo, bits, presentes...) MAIS os do canal
// (as artes próprias de cada nível de assinatura).
const TWITCH_CLIENT_ID_PUBLICO = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const BADGES_QUERY = `query Selos($login: String!) {
  badges { setID version title image1x: imageURL(size: NORMAL) image2x: imageURL(size: DOUBLE) }
  user(login: $login) {
    broadcastBadges { setID version title image1x: imageURL(size: NORMAL) image2x: imageURL(size: DOUBLE) }
  }
}`;

const catalogoSelos = new Map(); // canal -> { em, mapa }
const buscandoSelos = new Map();

async function catalogoDeSelos(canal, clientId) {
  const guardado = catalogoSelos.get(canal);
  if (guardado && Date.now() - guardado.em < 60 * 60 * 1000) return guardado.mapa;
  if (buscandoSelos.has(canal)) return buscandoSelos.get(canal);
  const promessa = (async () => {
    const mapa = new Map();
    try {
      const res = await twitchPedir(TWITCH_GQL, {
        method: 'POST',
        headers: { 'Client-ID': clientId || TWITCH_CLIENT_ID_PUBLICO, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: BADGES_QUERY, variables: { login: canal } }),
        extra: true,
      });
      if (res.ok && res.json) {
        const data = res.json;
        const bloco = data?.data || {};
        // Os do canal entram DEPOIS para sobrescrever os globais do mesmo nível
        for (const lista of [bloco.badges, bloco.user?.broadcastBadges]) {
          for (const b of lista || []) {
            if (!b?.setID) continue;
            mapa.set(`${b.setID}/${b.version}`, {
              titulo: b.title || b.setID,
              img: typeof b.image2x === 'string' && b.image2x.startsWith('https://') ? b.image2x : null,
            });
          }
        }
      }
    } catch { /* sem catálogo: os selos aparecem só com o nome */ }
    catalogoSelos.set(canal, { em: Date.now(), mapa });
    return mapa;
  })();
  buscandoSelos.set(canal, promessa);
  try { return await promessa; } finally { buscandoSelos.delete(canal); }
}

// ---------------------------------------------------------------------------
// 🎁 Catálogo de recompensas (pontos do canal)
//
// O chat anônimo só avisa o resgate de uma recompensa QUE PEDE TEXTO: a
// mensagem chega com a etiqueta custom-reward-id (um UUID). O nome, o custo e a
// cor vêm da mesma consulta pública que o site usa para desenhar a lista de
// recompensas para qualquer visitante. Resgates sem texto («Beba água!» sem
// campo) não passam pelo chat anônimo — precisariam de login do dono do canal,
// e o programa não pede login. Por isso a consulta também pergunta quais
// recompensas pedem texto: as outras são listadas no cartão da Twitch, em
// Conexões, com o caminho para mudar isso lá na Twitch (v0.195).
const recompensasQuery = (doCanal, daRecompensa) => `query Recompensas($login: String!) {
  user(login: $login) { channel { communityPointsSettings { ${doCanal} customRewards { id title cost backgroundColor ${daRecompensa} } } } }
}`;
const RECOMPENSAS_QUERIES = [
  recompensasQuery('isEnabled name automaticRewards { type cost defaultCost bitsCost defaultBitsCost }', 'isEnabled isUserInputRequired'),
  // Se a Twitch deixar de aceitar algum desses campos, o nome e o custo continuam vindo
  recompensasQuery('', ''),
];
const catalogoRecompensas = new Map(); // canal -> { em, mapa, pontos }
const buscandoRecompensas = new Map();

// O que os Pontos do Canal dizem a qualquer visitante: se estão ligados, o nome
// que o canal deu a eles, o preço das recompensas da própria Twitch e quais
// recompensas do canal o chat aberto não avisa. null = a consulta não disse.
function lerPontos(conf) {
  if (!conf || typeof conf.isEnabled !== 'boolean') return null;
  const minhas = (Array.isArray(conf.customRewards) ? conf.customRewards : []).filter((r) => r && r.isEnabled !== false && typeof r.isUserInputRequired === 'boolean');
  const daTwitch = {};
  for (const r of Array.isArray(conf.automaticRewards) ? conf.automaticRewards : []) {
    if (r && typeof r.type === 'string') daTwitch[r.type] = { custo: quantia(r.cost) || quantia(r.defaultCost), bits: quantia(r.bitsCost) || quantia(r.defaultBitsCost) };
  }
  return {
    ligados: conf.isEnabled,
    nome: umaLinha(conf.name, 40) || null,
    semTexto: minhas.filter((r) => !r.isUserInputRequired).map((r) => umaLinha(r.title, 80)).filter(Boolean).slice(0, 60),
    comTexto: minhas.filter((r) => r.isUserInputRequired).length,
    daTwitch,
  };
}

async function catalogoDeRecompensas(canal, clientId, forcar) {
  const guardado = catalogoRecompensas.get(canal);
  if (!forcar && guardado && Date.now() - guardado.em < 60 * 60 * 1000) return guardado;
  if (buscandoRecompensas.has(canal)) return buscandoRecompensas.get(canal);
  const promessa = (async () => {
    const mapa = new Map();
    let ok = false;
    let pontos = null;
    try {
      let conf = null;
      for (const query of RECOMPENSAS_QUERIES) {
        const res = await twitchPedir(TWITCH_GQL, {
          method: 'POST',
          headers: { 'Client-ID': clientId || TWITCH_CLIENT_ID_PUBLICO, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, variables: { login: canal } }),
          extra: true,
        });
        ok = !!(res.ok && res.json);
        conf = (ok && res.json.data?.user?.channel?.communityPointsSettings) || null;
        if (conf || !ok || !Array.isArray(res.json.errors)) break;
      }
      pontos = lerPontos(conf);
      const lista = conf ? conf.customRewards : null;
      for (const r of Array.isArray(lista) ? lista : []) {
        if (!r || typeof r.id !== 'string') continue;
        const custo = Number(r.cost);
        mapa.set(r.id, {
          titulo: String(r.title || 'Resgate').slice(0, 80),
          custo: Number.isFinite(custo) && custo > 0 ? custo : null,
          cor: /^#[0-9a-f]{6}$/i.test(String(r.backgroundColor || '')) ? String(r.backgroundColor) : null,
          pedeTexto: typeof r.isUserInputRequired === 'boolean' ? r.isUserInputRequired : null,
        });
      }
    } catch { /* sem catálogo: o resgate aparece só como «Resgate» */ }
    // 🎁 v0.179: uma consulta que falhou não vale por 1 hora — a próxima tentativa
    // (ao ver um resgate) busca de novo
    const novo = ok || !guardado ? { em: ok ? Date.now() : 0, mapa, pontos } : { ...guardado, em: 0 };
    catalogoRecompensas.set(canal, novo);
    return novo;
  })();
  buscandoRecompensas.set(canal, promessa);
  try { return await promessa; } finally { buscandoRecompensas.delete(canal); }
}

// Cargos que o painel já desenha bonito por conta própria
// As cores do /announce («PRIMARY» é a cor do canal, que a Twitch não diz)
const CORES_DO_ANUNCIO = { BLUE: '#00d6d6', GREEN: '#00db84', ORANGE: '#ffb31a', PURPLE: '#9146ff' };
const CARGOS_TWITCH = {
  broadcaster: 'dono',
  moderator: 'mod',
  vip: 'vip',
  subscriber: 'sub',
  founder: 'founder',
  partner: 'verificado',
};

function parseTags(raw) {
  const tags = {};
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) { tags[part] = ''; continue; }
    const key = part.slice(0, eq);
    const value = part.slice(eq + 1)
      .replace(/\\s/g, ' ')
      .replace(/\\:/g, ';')
      .replace(/\\\\/g, '\\');
    tags[key] = value;
  }
  return tags;
}

// 🎞️ v0.176.2: GIFs no chat (GIPHY, set/2026). A Twitch manda a tag «gifs»:
// lista separada por vírgula de «início-fim|idDoGif|urlDoGif», com as posições
// (baseadas em zero, como as dos emotes) do trecho do texto que o GIF substitui
// — o texto vem como a legenda entre colchetes, ex.: «[Y A Y Yes GIF by ...]».
// A documentação exige usar a URL COMPLETA, sem modificar: ela vai como veio
// (só https). A vírgula separa GIFs, mas uma URL também pode ter vírgula — o
// próximo GIF só começa onde aparece «,número-número|».
function parseGifs(gifsTag) {
  const lista = [];
  if (!gifsTag) return lista;
  for (const item of String(gifsTag).split(/,(?=\d+-\d+\|)/)) {
    const m = item.match(/^(\d+)-(\d+)\|([^|]*)\|(.+)$/);
    if (!m) continue;
    let url = null;
    try { const u = new URL(m[4]); if (u.protocol === 'https:') url = m[4]; } catch { /* URL inválida: fica a legenda */ }
    if (!url) continue;
    lista.push({ start: Number(m[1]), end: Number(m[2]), gifId: m[3], url });
  }
  return lista;
}

// A tag "emotes" da Twitch usa offsets em code points, nao em unidades UTF-16.
function buildRuns(text, emotesTag, gifsTag) {
  const chars = Array.from(text);
  const spots = [];
  for (const group of (emotesTag || '').split('/')) {
    const [id, ranges] = group.split(':');
    if (!id || !ranges) continue;
    for (const range of ranges.split(',')) {
      const [start, end] = range.split('-').map(Number);
      if (Number.isFinite(start) && Number.isFinite(end)) spots.push({ id, start, end });
    }
  }
  for (const g of parseGifs(gifsTag)) spots.push({ ...g, gif: true });
  if (!spots.length) return [{ type: 'text', text }];
  spots.sort((a, b) => a.start - b.start);
  const runs = [];
  let cursor = 0;
  for (const spot of spots) {
    if (spot.start < cursor || spot.end < spot.start || spot.start >= chars.length) continue; // sobreposto ou fora do texto
    if (spot.start > cursor) runs.push({ type: 'text', text: chars.slice(cursor, spot.start).join('') });
    const name = chars.slice(spot.start, spot.end + 1).join('');
    if (spot.gif) {
      // A legenda (sem os colchetes) é o texto alternativo e o que a busca acha
      runs.push({ type: 'emote', gif: true, gifId: spot.gifId, alt: name.replace(/^\[|\]$/g, '').trim() || 'GIF', url: spot.url });
    } else {
      runs.push({
        type: 'emote',
        alt: name,
        url: `https://static-cdn.jtvnw.net/emoticons/v2/${spot.id}/default/dark/2.0`,
      });
    }
    cursor = spot.end + 1;
  }
  if (cursor < chars.length) runs.push({ type: 'text', text: chars.slice(cursor).join('') });
  return runs;
}

// 🎁 Recompensas da própria Twitch que passam pelo chat aberto. O preço é o que
// o canal cobra, lido na mesma consulta das recompensas dele.
const RESGATES_DA_TWITCH = {
  'highlighted-message': { titulo: 'Destacar mensagem', tipo: 'SEND_HIGHLIGHTED_MESSAGE' },
  'skip-subs-mode-message': { titulo: 'Mensagem no modo só inscritos', tipo: 'SINGLE_MESSAGE_BYPASS_SUB_MODE' },
};
const POWERUPS = {
  'gigantified-emote-message': { nome: 'Emote gigante', tipo: 'SEND_GIGANTIFIED_EMOTE' },
  'animated-message': { nome: 'Mensagem animada', tipo: 'SEND_ANIMATED_MESSAGE' },
};

// Quem manda Bits escreve «Cheer100» no meio do texto. A etiqueta já mostra o
// total: essas marcas saem do texto, mas só quando somam exatamente os Bits da
// mensagem (em «Cheer100 bora de gta5» a conta não fecha, e nada é mexido)
const MARCA_DE_BITS = /(^|\s)[a-z0-9]*[a-z]([1-9]\d*)(?=\s|$)/gi;
function semCheers(runs, bits) {
  let soma = 0;
  for (const r of runs) if (r.type === 'text') for (const m of r.text.matchAll(MARCA_DE_BITS)) soma += Number(m[2]);
  if (soma !== bits) return runs;
  const limpos = runs.map((r) => (r.type === 'text' ? { ...r, text: r.text.replace(MARCA_DE_BITS, '$1').replace(/\s{2,}/g, ' ') } : r));
  if (limpos[0].type === 'text') limpos[0].text = limpos[0].text.trimStart();
  return limpos;
}

// Id curto e sempre igual para o mesmo texto (para histórico sem id próprio)
function idEstavel(texto) {
  let hash = 0;
  for (const ch of String(texto)) hash = ((hash * 31) + ch.codePointAt(0)) >>> 0;
  return hash.toString(36);
}

class TwitchConnector {
  constructor(channel, handlers) {
    // O nome vai dentro de um comando do chat (JOIN #canal), que é um
    // protocolo de linhas: quebra de linha ali viraria outro comando.
    // 🔀 v0.179: URL colada (twitch.tv/nome?x=y) vira só o nome; o que ainda
    // sobrar fora de [a-z0-9_] (espaço, barra...) NÃO é apagado às cegas — o
    // start() recusa com erro claro, em vez de «conectar» num canal que não existe
    let nome = String(channel || '').trim().toLowerCase();
    const daUrl = nome.match(/twitch\.tv\/([^/?#\s]+)/);
    if (daUrl) nome = daUrl[1];
    nome = nome.replace(/^[#@]+/, '');
    this.invalido = !/^[a-z0-9_]{1,25}$/.test(nome);
    this.channel = nome.replace(/[^a-z0-9_]/g, '').slice(0, 40);
    this.handlers = handlers;
    this.ws = null;
    this.stopped = false;
    this.retryMs = 2000;
    this.selos = new Map(); // catálogo de distintivos deste canal
    this.recompensas = new Map(); // 🎁 catálogo de recompensas (pontos do canal)
    this.recompensasEm = 0;
    this.leuRecompensas = false;
    this.pontos = null; // 🎁 v0.195: o que os Pontos do Canal dizem (lerPontos)
    this.modos = null; // 🔨 v0.197: os modos do chat, como a Twitch disse por último
    this.retomar = criarRetomada(this, (desde) => this.fetchHistory(desde));
  }

  // 🔨 v0.197: ao entrar, a Twitch manda todos os modos do chat; quando a moderação muda
  // um, manda só ele (seguidores: -1 é desligado; 0, qualquer seguidor; o número é em minutos)
  verModos(tags) {
    const agora = {};
    for (const [tag, qual] of [['slow', 'lento'], ['followers-only', 'seguidores'], ['subs-only', 'inscritos'], ['emote-only', 'emotes'], ['r9k', 'unicos']]) {
      if (!/^-?\d+$/.test(tags[tag] || '')) continue;
      const v = Number(tags[tag]);
      agora[qual] = qual === 'seguidores' ? { ligado: v >= 0, valor: v * 60 } : { ligado: v > 0, valor: qual === 'lento' ? v : 0 };
    }
    for (const modo of modosQueMudaram(this.modos, agora)) this.handlers.onModeracao?.({ platform: 'twitch', feito: feito('modo', { modo }) });
    this.modos = { ...this.modos, ...agora };
  }

  async carregarSelos() {
    try {
      const clientId = this.handlers.twitchClientId ? await this.handlers.twitchClientId() : null;
      // Conectou agora (ou clicou no 🔄 do cartão): as recompensas são lidas de
      // novo, para quem acabou de mudar uma na Twitch ver o aviso certo
      const forcar = !this.leuRecompensas;
      this.leuRecompensas = true;
      const [selos, catalogo] = await Promise.all([catalogoDeSelos(this.channel, clientId), catalogoDeRecompensas(this.channel, clientId, forcar)]);
      this.selos = selos;
      this.usarRecompensas(catalogo);
    } catch { /* sem catálogo, os selos aparecem só com o nome */ }
  }

  usarRecompensas({ mapa, pontos }) {
    this.recompensas = mapa;
    this.pontos = pontos;
    if (this.stopped || !this.handlers.onDados) return;
    this.handlers.onDados('twitch', pontos && { ligados: pontos.ligados, semTexto: pontos.semTexto, comTexto: pontos.comTexto });
  }

  // 🎁 Recompensa desconhecida (criada depois do catálogo), ou que passou a pedir
  // texto: busca de novo, no máximo uma vez a cada 5 minutos
  recarregarRecompensas() {
    if (Date.now() - this.recompensasEm < 5 * 60 * 1000) return;
    this.recompensasEm = Date.now();
    (async () => {
      try {
        const clientId = this.handlers.twitchClientId ? await this.handlers.twitchClientId() : null;
        this.usarRecompensas(await catalogoDeRecompensas(this.channel, clientId, true));
      } catch { /* fica o que tinha */ }
    })();
  }

  start() {
    // 🔀 v0.179: nome que não é de canal da Twitch = erro definitivo, sem JOIN
    if (this.invalido) {
      this.handlers.onStatus('error', 'Digite só o nome do canal (o que aparece em twitch.tv/nome).');
      return;
    }
    this.handlers.onStatus('connecting', `Conectando ao chat de ${this.channel}...`);
    this.open();
  }

  open() {
    if (this.stopped) return;
    const ws = ligar(IRC_URL);
    this.ws = ws;

    ws.on('open', () => {
      // "commands" traz os avisos de moderação (CLEARMSG / CLEARCHAT)
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      const nick = 'justinfan' + Math.floor(10000 + Math.random() * 80000);
      ws.send(`NICK ${nick}`);
      ws.send(`JOIN #${this.channel}`);
    });

    ws.on('message', (data) => {
      for (const line of data.toString().split('\r\n')) {
        if (line) this.handleLine(line);
      }
    });

    // Só o socket ATUAL manda reconectar: um socket antigo caindo depois
    // não pode disparar uma segunda conexão em paralelo
    ws.on('close', () => { if (this.ws === ws) this.scheduleReconnect(); });
    ws.on('error', () => { /* o evento close cuida da reconexao */ });
  }

  scheduleReconnect() {
    if (this.stopped) return;
    this.handlers.onStatus('connecting', 'Conexão caiu, reconectando...');
    setTimeout(() => this.open(), this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, 5000);
  }

  // Recupera mensagens enviadas enquanto estavamos fora do ar, pelo servico
  // publico recent-messages (o mesmo usado por apps como o Chatterino).
  // Sem login: so o nome do canal e consultado. As linhas vem no formato IRC
  // original, entao passam pelo mesmo parser do tempo real.
  // (v0.195: a consulta e feita sempre, porque o servico so passa a guardar o chat
  // de um canal depois do primeiro pedido; `desde` diz o que interessa dela)
  async fetchHistory(desde) {
    const selos = this.carregarSelos();
    if (!this.selos.size) await selos; // na volta de uma queda eles já estão aqui
    const res = await twitchPedir(
      `${TWITCH_HISTORICO}${encodeURIComponent(this.channel)}?limit=800&hide_moderation_messages=true`,
      { extra: true }
    );
    if (!res.ok || !res.json) return false;
    // 🔒 v0.127.1: só linhas que SÃO um PRIVMSG (não basta conter a palavra)
    // (v0.195: ou um aviso, que só entra se a pessoa escreveu alguma coisa)
    const linhas = (Array.isArray(res.json.messages) ? res.json.messages : [])
      .filter((l) => typeof l === 'string' && /^(@\S+ )?:\S+ (PRIVMSG|USERNOTICE) /.test(l));
    // 🛡️ v0.195: o que a moderação já apagou não volta pelo histórico, e o que ela apagou
    // enquanto a conexão estava fora sai da tela
    // (🔒 v0.197: só nas etiquetas, que vêm antes do primeiro espaço; o resto é o que a pessoa escreveu)
    const etiqueta = (l, nome) => (l.startsWith('@') ? parseTags(l.slice(1, l.indexOf(' ')))[nome] : undefined);
    const apagada = (l) => etiqueta(l, 'rm-deleted') === '1';
    const nova = (l) => (Number(etiqueta(l, 'tmi-sent-ts')) || 0) >= desde;
    // 🔨 v0.197: com a moderação no painel, os apagados deste meio-tempo também vêm, já marcados.
    // Os de antes, só se passaram por aqui
    const mostra = this.handlers.moderacao?.() === true;
    const ids = linhas.filter(apagada).map((l) => ({ id: etiqueta(l, 'id'), l }))
      .filter((x) => x.id && ((mostra && nova(x.l)) || !this.handlers.conhece || this.handlers.conhece(x.id))).map((x) => x.id);
    if (ids.length && !this.stopped) this.handlers.onRemove?.({ platform: 'twitch', ids, feito: feito('apagou') });
    for (const line of linhas) {
      if (this.stopped) return true;
      if (!nova(line) || (apagada(line) && !mostra)) continue;
      this.handleLine(line, true, apagada(line));
    }
    return true;
  }

  handleLine(line, fromHistory = false, jaApagada = false) {
    if (line.startsWith('PING')) {
      this.ws.send('PONG :tmi.twitch.tv');
      return;
    }
    // 🔁 v0.195: a Twitch avisa antes de reiniciar o servidor do chat: sai já e volta
    if (/^:tmi\.twitch\.tv RECONNECT\b/.test(line)) { this.ws.close(); return; }

    let tags = {};
    let rest = line;
    if (rest.startsWith('@')) {
      const space = rest.indexOf(' ');
      tags = parseTags(rest.slice(1, space));
      rest = rest.slice(space + 1);
    }
    // 🔒 v0.127.1: o histórico vem de um serviço de terceiros — os cargos
    // com poder (dono, mod, VIP, fundador, assinante) só valem ao vivo, direto
    // da Twitch; do histórico entra a mensagem, sem privilégio
    if (fromHistory) {
      tags.badges = String(tags.badges || '').split(',')
        .filter((b) => b && !/^(broadcaster|moderator|vip|founder|subscriber)\//.test(b)).join(',');
      if (tags.mod === '1') tags.mod = '0';
    }

    // 🔒 v0.197: o comando é a palavra logo depois de quem mandou. Procurado na linha inteira, ele
    // valia também quando era alguém do chat que o escrevia
    const comando = /^(?::\S+ )?(\S+)/.exec(rest)?.[1] || '';
    if (comando === 'JOIN' && rest.includes('justinfan')) {
      this.retryMs = 2000;
      this.handlers.onStatus('connected', `Lendo o chat de ${this.channel}`);
      this.retomar();
      return;
    }

    // 🗑️ Moderação: sem isto, o que o mod apagou continuava na tela da live.
    if (this.handlers.onRemove) {
      const em = Number(tags['tmi-sent-ts']) || 0; // 🔨 v0.197: (a Twitch não conta quem fez a quem não entrou na conta)
      // CLEARMSG: uma mensagem específica foi apagada
      if (comando === 'CLEARMSG') {
        const alvo = tags['target-msg-id'];
        if (alvo) this.handlers.onRemove({ platform: 'twitch', ids: [String(alvo)], feito: feito('apagou', { alvo: pessoa(tags.login), em }) });
        return;
      }
      // CLEARCHAT: com nome = pessoa banida/silenciada; sem nome = chat limpo
      if (comando === 'CLEARCHAT') {
        const quem = /^\S+ CLEARCHAT #\S+ :?(\S+)/.exec(rest)?.[1];
        const segundos = Number(tags['ban-duration']) || 0; // (sem ele, é banimento)
        if (quem) this.handlers.onRemove({ platform: 'twitch', autor: quem, feito: feito(segundos ? 'castigo' : 'baniu', { alvo: pessoa(quem, tags['target-user-id']), segundos, em }) });
        else this.handlers.onRemove({ platform: 'twitch', tudo: true, feito: feito('limpou', { em }) });
        return;
      }
    }
    if (comando === 'ROOMSTATE') { this.verModos(tags); return; } // 🔨 v0.197

    // 💬 v0.195: o que a pessoa escreve ao renovar a inscrição, num anúncio ou ao mostrar
    // a sequência dela vem num aviso (USERNOTICE): é comentário como os outros. No
    // histórico, o texto de uma palavra só vem sem os dois-pontos, e ficava de fora
    const match = rest.match(/^:(\S+)!\S+ PRIVMSG #\S+ :?(.*)$/) || rest.match(/^:(\S+) USERNOTICE #\S+ :?(.+)$/);
    if (!match) return;
    const login = match[1].includes('.') ? tags.login : match[1]; // o aviso vem em nome de tmi.twitch.tv
    if (!login) return;
    let text = match[2];
    // Mensagens de /me chegam embrulhadas em \x01ACTION ...\x01
    const action = text.match(/^ACTION (.*)$/);
    if (action) text = action[1];

    const badgesTag = tags.badges || '';
    const badges = [];
    if (badgesTag.includes('broadcaster')) badges.push('dono');
    if (tags.mod === '1') badges.push('mod');
    if (badgesTag.includes('subscriber')) badges.push('sub');
    if (badgesTag.includes('vip')) badges.push('vip');

    // 🏷️ TODOS os distintivos que a Twitch manda, com a imagem original de
    // cada um (moderador, VIP, Prime, Turbo, bits, presentes, eventos, artes
    // próprias do canal...). Os cargos principais o painel desenha do seu
    // jeito; o resto aparece com a arte da própria Twitch.
    const selos = [];
    const meses = quantia(/(?:^|,)(?:subscriber|founder)\/(\d+)/.exec(tags['badge-info'] || '')?.[1]); // 🏷️ v0.198
    for (const parte of badgesTag.split(',')) {
      if (!parte) continue;
      const barra = parte.lastIndexOf('/');
      const conjunto = barra === -1 ? parte : parte.slice(0, barra);
      const versao = barra === -1 ? '1' : parte.slice(barra + 1);
      const info = this.selos.get(`${conjunto}/${versao}`) || this.selos.get(`${conjunto}/1`) || null;
      selos.push({
        id: 'twitch:' + conjunto,
        cargo: (Object.hasOwn(CARGOS_TWITCH, conjunto) && CARGOS_TWITCH[conjunto]) || null,
        nome: info?.titulo || conjunto.replace(/[-_]/g, ' '),
        img: info?.img || null,
        ...(meses && /^(subscriber|founder)$/.test(conjunto) ? { meses } : {}),
      });
    }

    // Nivel do sub pelo selo publico: a versao do selo "subscriber" carrega o
    // tier (3000+ = Tier 3, 2000+ = Tier 2, resto = Tier 1); "premium" = Prime.
    let subTier = null;
    const subBadge = badgesTag.match(/subscriber\/(\d+)/);
    if (subBadge) {
      const version = Number(subBadge[1]);
      subTier = version >= 3000 ? 't3' : version >= 2000 ? 't2' : 't1';
    }
    if (badgesTag.includes('premium') && (subTier === null || subTier === 't1')) {
      subTier = 'prime';
    }
    // Fundador: os primeiros assinantes trocam o selo "subscriber" pelo
    // "founder" — sem isto, fundador valia 1 ficha no sorteio
    if (badgesTag.includes('founder/')) {
      subTier = 'twitchFounder';
    }

    const sentTs = Number(tags['tmi-sent-ts']) || 0; // (sem ela, o servidor põe a da chegada)

    // 🎁 v0.178: resgate de pontos do canal. A recompensa própria do canal
    // chega com custom-reward-id; a «Destacar minha mensagem» (recompensa
    // padrão da Twitch) chega com msg-id=highlighted-message.
    // 🙋 v0.192: o resgate leva o id da recompensa (o título muda quando o
    // streamer renomeia; o id, não) — os Pedidos aceitam a recompensa por ele
    // 🤝 v0.195: no chat compartilhado, a mensagem que veio de OUTRO canal entra
    // como comentário comum: o resgate e os Bits dela ficaram com o outro canal
    const daqui = !tags['source-room-id'] || tags['source-room-id'] === tags['room-id'];
    const tipoMsg = daqui ? String(tags['msg-id'] || '') : '';
    const precos = (this.pontos && this.pontos.daTwitch) || {};
    let resgate = null;
    const recompensaId = daqui ? tags['custom-reward-id'] : '';
    if (recompensaId) {
      const r = this.recompensas.get(recompensaId) || null;
      if (!r || r.pedeTexto === false) this.recarregarRecompensas();
      resgate = { id: String(recompensaId).slice(0, 100), titulo: r ? r.titulo : 'Resgate', custo: r ? r.custo : null, cor: r ? r.cor : null, entrada: true };
    } else if (Object.hasOwn(RESGATES_DA_TWITCH, tipoMsg)) {
      const r = RESGATES_DA_TWITCH[tipoMsg];
      resgate = { id: tipoMsg, titulo: r.titulo, custo: precos[r.tipo]?.custo || null, cor: '#755ebc', entrada: true };
    }
    if (resgate) {
      badges.push('resgate ' + resgate.titulo);
      if (this.pontos && this.pontos.nome) resgate.moeda = this.pontos.nome; // «300 Urubus»: o nome que o canal deu aos pontos
    }

    // 🪙 v0.195 (Labs): Bits, e os Power-ups, que também são pagos com Bits
    let mimo = null;
    if (daqui && !resgate && this.handlers.moeda && this.handlers.moeda('bits')) {
      const bits = quantia(tags.bits);
      if (Object.hasOwn(POWERUPS, tipoMsg)) mimo = presente('powerup', { nome: POWERUPS[tipoMsg].nome, quantidade: bits || precos[POWERUPS[tipoMsg].tipo]?.bits });
      else if (bits) mimo = presente('bits', { quantidade: bits, cor: corDosBits(bits) });
    }
    if (mimo) badges.push('presente Bits');
    let runs = buildRuns(text, tags.emotes, tags.gifs); // 🎞️ v0.176.2: + GIFs do chat
    if (mimo && mimo.tipo === 'bits') runs = semCheers(runs, mimo.quantidade);
    // No «Emote gigante» quem cresce é o último emote da mensagem
    const gigante = mimo && tipoMsg === 'gigantified-emote-message' ? runs.findLast((r) => r.type === 'emote' && !r.gif) : null;
    if (gigante) { gigante.figurinha = true; gigante.url = gigante.url.replace(/\/2\.0$/, '/3.0'); }
    // 🏷️ v0.198: o que a Twitch diz do comentário, além dos selos (no chat compartilhado, o aviso
    // de outro canal traz o nome verdadeiro dele em source-msg-id)
    const aviso = comando === 'USERNOTICE' ? String(tags['source-msg-id'] || tags['msg-id'] || '') : '';
    const extras = comMarcas({
      marcas: [
        !daqui && marca('outroCanal'),
        daqui && tags['first-msg'] === '1' && marca('primeira'),
        daqui && tags['returning-chatter'] === '1' && marca('voltou'),
        aviso === 'announcement' && marca('anuncio', { cor: CORES_DO_ANUNCIO[tags['msg-param-color']] }),
        (aviso === 'sub' || aviso === 'resub') && marca('inscricao', { meses: tags['msg-param-cumulative-months'], nova: aviso === 'sub' }),
        aviso === 'viewermilestone' && tags['msg-param-category'] === 'watch-streak' && marca('sequencia', { quantas: tags['msg-param-value'] }),
      ],
      resposta: tags['reply-parent-msg-id'] ? resposta({
        id: tags['reply-parent-msg-id'], para: tags['reply-parent-display-name'] || tags['reply-parent-user-login'],
        login: tags['reply-parent-user-login'], texto: tags['reply-parent-msg-body'],
      }) : null,
      acao: !!action,
    });
    // ATENÇÃO: aqui existia "do histórico, só o que for mais novo que a última
    // já emitida". Como o histórico É o passado recente, isso descartava tudo
    // depois de qualquer reconexão. Quem barra repetição é o servidor, pelo id.

    this.handlers.onMessage({
      ...(resgate ? { resgate } : {}),
      ...(mimo ? { presente: mimo } : {}),
      platform: 'twitch',
      channel: this.channel,
      // Sem id próprio, um id estável pelo conteúdo evita repetir o histórico
      id: tags.id || (fromHistory
        ? `tw-h-${sentTs}-${idEstavel(`${login}|${text}`)}`
        : `tw-${Date.now()}-${Math.random().toString(36).slice(2)}`),
      author: tags['display-name'] || login,
      authorLogin: login,
      authorColor: tags.color || null,
      avatar: null,
      badges,
      selos,
      subTier,
      ...extras,
      runs,
      timestamp: sentTs,
      ...(fromHistory ? { fromHistory: true } : {}),
      ...(jaApagada ? { jaApagada: true } : {}),
    });
  }

  stop() {
    this.stopped = true;
    if (this.ws) try { this.ws.close(); } catch {}
  }
}

module.exports = { TwitchConnector, twitchPedir, twitchCaminhos: caminhos, TWITCH_GQL, buildRuns, parseGifs };
