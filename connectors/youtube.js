// Conector de chat ao vivo do YouTube.
// Le o chat da mesma forma que o navegador: abre a pagina publica do chat da live
// e fica consultando as mensagens novas. Nao precisa de chave de API.

const { criarCaminhos } = require('./caminhos');
const { presente, quantia, umaLinha, criarSequencias } = require('./moedas');
const { novaEspera, passageiro, desdeQuando } = require('./retomada');
const { feito, pessoa, modosQueMudaram } = require('./moderacao');
const { marca, selo, comMarcas } = require('./marcas');

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  // Evita a tela de consentimento em algumas regioes
  Cookie: 'CONSENT=YES+cb; SOCS=CAI',
};

// 🛡️ v0.172: as consultas ao site do YouTube (página do canal, página do
// chat, o poll das mensagens, audiência) passam pelos mesmos caminhos de
// reserva do Kick — Node → Node com a assinatura do Chrome → curl →
// PowerShell — quando o site barra o programa (403/429/503). Gancho de teste:
// OBS_TESTE_YOUTUBE_BASE troca o www.youtube.com por um de mentira.
const YT_BASE = (process.env.OBS_TESTE_YOUTUBE_BASE || 'https://www.youtube.com/').replace(/\/?$/, '/');
const caminhos = criarCaminhos({ rede: 'youtube', rotulo: 'YouTube', headers: BROWSER_HEADERS, referer: 'https://www.youtube.com/', tempoMs: 15000 });
// youtubePedir(caminho, { method, headers, body, extra, sinal, tempoMs }) → { status, ok, texto, json, via }
function youtubePedir(caminho, opcoes = {}) {
  const url = /^https?:\/\//.test(caminho) ? caminho : YT_BASE + caminho.replace(/^\//, '');
  return caminhos.pedir(url, opcoes);
}
// A base das esperas entre as tentativas (gancho de teste: OBS_TESTE_ESPERA_MS)
const ESPERA_BASE_MS = Number(process.env.OBS_TESTE_ESPERA_MS) || 15000;

// Versao de reserva quando a pagina nao traz a versao do cliente.
// O YouTube aceita versoes antigas sem problema.
const FALLBACK_CLIENT_VERSION = '2.20250101.00.00';

// Extrai o objeto JSON que comeca logo depois do marcador, contando chaves.
// Bem mais resistente a mudancas de formato do que uma expressao regular.
function extractJsonAfter(html, markers) {
  for (const marker of markers) {
    const at = html.indexOf(marker);
    if (at === -1) continue;
    const start = html.indexOf('{', at + marker.length);
    if (start === -1) continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(html.slice(start, i + 1)); } catch { break; }
        }
      }
    }
  }
  return null;
}

function extractVideoId(input) {
  const value = input.trim();
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /\/live\/([A-Za-z0-9_-]{11})/,
    /\/shorts\/([A-Za-z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match) return match[1];
  }
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  return null;
}

async function resolveHandleToVideoId(input) {
  let handle = input.trim();
  const urlMatch = handle.match(/youtube\.com\/(@[\w.-]+|c\/[\w.-]+|channel\/[\w-]+)/);
  if (urlMatch) handle = urlMatch[1];
  if (!handle.startsWith('@') && !handle.startsWith('c/') && !handle.startsWith('channel/')) {
    handle = '@' + handle;
  }
  const res = await youtubePedir(`${handle}/live`);
  if (res.status === 404) { const e = new Error(`Não achei o canal "${handle}" no YouTube (erro 404).`); e.definitivo = true; throw e; }
  if (!res.ok) throw Object.assign(new Error(`O YouTube respondeu com erro ${res.status} ao abrir o canal "${handle}".`), { status: res.status });
  const html = res.texto;
  const canonical = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})"/);
  if (canonical) return canonical[1];
  const anyId = html.match(/"videoId":"([A-Za-z0-9_-]{11})"/);
  if (anyId) return anyId[1];
  throw Object.assign(new Error(`O canal "${handle}" não parece estar ao vivo agora.`), { live: 'fora' });
}

function findFirstContinuation(obj) {
  const continuations = obj?.continuationContents?.liveChatContinuation?.continuations
    || obj?.contents?.liveChatRenderer?.continuations;
  if (!continuations) return null;
  for (const cont of continuations) {
    const data = cont.invalidationContinuationData || cont.timedContinuationData || cont.reloadContinuationData;
    if (data?.continuation) {
      return { continuation: data.continuation, timeoutMs: data.timeoutMs || 2000 };
    }
  }
  return null;
}

// 🚦 v0.195: como está a live deste vídeo? Quem responde é a consulta leve dos números
// (com hl 'en'), e não a página do vídeo, que o YouTube às vezes troca por um pedido de
// login. 'no-ar', 'programada', 'encerrada', 'fora' (nunca foi live) ou null (não disse)
function situacaoDoVideo(json) {
  const acoes = Array.isArray(json?.actions) ? json.actions : [];
  const texto = (o) => String(o?.simpleText || (o?.runs || []).map((r) => r.text).join('') || '');
  const v = acoes.find((a) => a.updateViewershipAction)?.updateViewershipAction.viewCount?.videoViewCountRenderer;
  const data = texto(acoes.find((a) => a.updateDateTextAction)?.updateDateTextAction.dateText);
  if (!v && !data) return null;
  if (/waiting/i.test(texto(v?.viewCount)) || /^(scheduled|premieres)\b/i.test(data)) return 'programada';
  if (v?.isLive || /^(started|premiere in)\b/i.test(data)) return 'no-ar';
  return /^(streamed|premiered)\b/i.test(data) ? 'encerrada' : 'fora';
}
function numerosDoVideo(videoId, clientVersion = FALLBACK_CLIENT_VERSION, chave = '') {
  return youtubePedir(`youtubei/v1/updated_metadata?${chave ? `key=${chave}&` : ''}prettyPrint=false`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion, hl: 'en', gl: 'US' } }, videoId }),
    extra: true,
  });
}

// 👁️ v0.195: a página abre na visão «Principais mensagens», que esconde o que o YouTube
// acha que pode ser spam. A outra do menu é a que traz TODAS, e é ela que o programa lê.
function continuacaoDeTodas(initialData) {
  const visoes = initialData?.contents?.liveChatRenderer?.header?.liveChatHeaderRenderer
    ?.viewSelector?.sortFilterSubMenuRenderer?.subMenuItems;
  return (Array.isArray(visoes) && visoes[1]?.continuation?.reloadContinuationData?.continuation) || null;
}

// 🎁 v0.195: presente com joias. Chega como mensagem («sent Gold coin») e como um aviso por
// cima do chat; quem toca de novo só aumenta a conta do aviso. O preço em joias só vem
// quando o YouTube escreve («comboed x2 Gold coin for 20 Jewels»).
const TEXTO_DO_PRESENTE = /^(?:comboed x([\d,.]+)|sent) (.+?)(?: for ([\d,.]+) Jewels?)?$/i;
const avisoDePresente = (a) => (a?.updateOrAddInteractivityWidgetAction || a?.addInteractivityWidgetAction)
  ?.widgetRenderer?.interactivityWidgetRenderer?.content || null;
const maiorImagem = (img) => String((img?.sources || []).at(-1)?.url || '').replace(/^\/\//, 'https://');
// «gold_coin_v2_320x320.png»: o mesmo arquivo na mensagem e no aviso, em tamanhos diferentes
const arquivoDaImagem = (img) => maiorImagem(img).split('/').pop().split('=')[0];

// 🔨 v0.197: o texto de um aviso do próprio YouTube (as consultas pedem em inglês)
const textoDe = (t) => String(t?.simpleText || (Array.isArray(t?.runs) ? t.runs.map((r) => r?.text || '').join('') : ''));
// «Slow mode is on», «@fulano turned off subscribers-only mode»: qual regra, e quem mudou
function modoDoAviso(r) {
  const texto = textoDe(r.text);
  const sub = textoDe(r.subtext);
  const m = /^(.+?) turned (on|off)\b/i.exec(texto) || /^()(?:.+) is (on|off)\b/i.exec(texto);
  const qual = /members-only/i.test(texto) ? 'membros' : /subscribers-only/i.test(texto) ? 'inscritos' : /slow mode/i.test(texto) ? 'lento' : null;
  if (!m || !qual) return null;
  const espera = /(\d+)\s*(second|minute)/i.exec(sub);
  return { qual, ligado: m[2].toLowerCase() === 'on', valor: qual === 'lento' && espera ? Number(espera[1]) * (/minute/i.test(espera[2]) ? 60 : 1) : 0, quem: pessoa(m[1]) };
}

// A hora em que o comentário foi escrito, em ms (0: a mensagem de presente não diz)
function horaDaAcao(action) {
  const item = action?.addChatItemAction?.item || action?.replaceChatItemAction?.replacementItem || {};
  return Math.max(0, ...Object.values(item).map((r) => Number(r?.timestampUsec) / 1000 || 0));
}

// O YouTube manda as cores do Super Chat como um inteiro ARGB.
function argbToHex(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return '#' + (n & 0xffffff).toString(16).padStart(6, '0');
}

// 🕒 v0.118: quantos MESES de membro a dica do selo diz? "New member" → 0,
// "Member (6 months)" → 6, "Member (1 year)" → 12, "Membro (2 anos)" → 24,
// "Member (1 year, 6 months)" → 18. Sem número reconhecível → null.
function mesesDeMembro(dica) {
  const s = String(dica || '').toLowerCase();
  if (!s) return null;
  if (/\bnew\b|\bnovo\b|\bnova\b|\bnuevo\b|\bneu\b|\bnouveau\b|新/.test(s) && !/\d/.test(s)) return 0;
  let meses = 0;
  let achou = false;
  const anos = s.match(/(\d+)\s*(?:years?|anos?|años?|ans?|jahre?|年)/);
  if (anos) { meses += Number(anos[1]) * 12; achou = true; }
  const ms = s.match(/(\d+)\s*(?:months?|mes(?:es)?|mês|mois|monate?|个月|ヶ月|か月)/);
  if (ms) { meses += Number(ms[1]); achou = true; }
  return achou ? meses : null;
}

// 🎟️ v0.119: a figurinha do Super Sticker vai para a quarentena local do
// servidor (handlers.salvarMidia), como as figurinhas do Telegram/WhatsApp —
// é assim que ela aparece GRANDE na tela pelo bloco 📎 Mídia do inscrito
// (escala, tela cheia) e com prévia/zoom no painel. A extensão vem do
// content-type (webp/gif/png/jpg); animada ou não, o <img> toca sozinho.
async function baixarFigurinha(url, salvarMidia) {
  if (typeof salvarMidia !== 'function' || !/^https?:\/\//i.test(String(url || ''))) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(url, { headers: BROWSER_HEADERS, redirect: 'follow', signal: ctl.signal });
    if (!res.ok) return null;
    // 🔒 v0.127.1: tamanho anunciado acima do teto? Nem começa a baixar
    const anunciado = Number(res.headers.get('content-length')) || 0;
    if (anunciado > 8 * 1024 * 1024) return null;
    const tipo = String(res.headers.get('content-type') || '').toLowerCase();
    const daUrl = ((String(url).match(/\.(webp|gif|png|jpe?g)(?:[?#]|$)/i) || [])[1] || '').toLowerCase();
    const ext = tipo.includes('webp') ? 'webp' : tipo.includes('gif') ? 'gif' : tipo.includes('png') ? 'png'
      : (tipo.includes('jpeg') || tipo.includes('jpg')) ? 'jpg' : (daUrl === 'jpeg' ? 'jpg' : daUrl || 'webp');
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 8 * 1024 * 1024) return null;
    const salvo = salvarMidia(buf, ext, 'super-sticker.' + ext);
    return salvo ? { tipo: 'imagem', url: salvo, nome: 'Super Sticker', figurinha: true } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function runsFromMessage(message) {
  const runs = [];
  for (const run of message?.runs || []) {
    if (typeof run.text === 'string') {
      runs.push({ type: 'text', text: run.text });
    } else if (run.emoji) {
      const emoji = run.emoji;
      if (emoji.isCustomEmoji) {
        const thumbs = emoji.image?.thumbnails || [];
        const url = thumbs[thumbs.length - 1]?.url;
        if (url) runs.push({ type: 'emote', alt: emoji.shortcuts?.[0] || 'emoji', url });
      } else {
        runs.push({ type: 'text', text: emoji.emojiId || emoji.shortcuts?.[0] || '' });
      }
    }
  }
  return runs.length ? runs : [{ type: 'text', text: '' }];
}

class YouTubeConnector {
  constructor(input, handlers) {
    this.input = input;
    this.handlers = handlers;
    this.stopped = false;
    this.videoId = null;
    this.apiKey = null;
    this.clientVersion = null;
    this.continuation = null;
    this.timer = null;
    this.seen = new Set();
    this.intervaloMs = 2000;
    this.falhas = 0;     // 🔁 v0.195: consultas seguidas que deram errado
    this.faltaDesde = Infinity; // ...e de que hora em diante pode ter ficado algo para trás
    this.folgaMs = 0;    // o YouTube barrou: o mínimo entre as consultas sobe por um tempo
    this.barradoEm = 0;
    this.desde = 0;      // do histórico, interessa o que veio depois desta hora
    this.lendoHistorico = false;
    this.ultimaHora = 0; // a da última mensagem comum: o presente não traz a dele
    this.combos = []; // presentes recentes, do mais novo para o mais velho
    this.modos = null;    // 🔨 v0.197: as regras do chat e o comentário fixado, como o YouTube disse por último
    this.fixada = null;
    this.presentes = criarSequencias((combo, vezes) => this.entregarPresente(combo, vezes));
    this.emErro = false; // 🔁 v0.179: avisou «Perdi a conexão…» e ainda não voltou
    // 🔒 v0.127.1: o stop() aborta a consulta em andamento — um conector
    // trocado não pode continuar consultando o YouTube (o sinal viaja com
    // cada pedido pelos caminhos, v0.172)
    this.abortCtl = new AbortController();
  }

  async start() {
    if (!this.esperandoLive) this.handlers.onStatus('connecting', 'Procurando a live no YouTube...');
    const link = extractVideoId(this.input);
    try {
      this.videoId = link || await resolveHandleToVideoId(this.input);
      await this.initChat();
      this.connectRetryMs = 0; // conectou: zera a espera
      this.esperandoLive = false;
    } catch (err) {
      if (this.stopped) return;
      // 🛡️ v0.172: canal inexistente é definitivo; o resto (site barrado, rede
      // fora, canal ainda fora do ar) é passageiro — insiste sozinho, com
      // espera crescente, sem o apresentador precisar clicar em 🔄. «insiste»
      // avisa o servidor para não desligar este conector.
      if (err.definitivo) { this.handlers.onStatus('error', err.message); return; }
      // 🚦 v0.195: não há live para ler, e isso não é falha. Pelo canal, olha de novo a
      // cada minuto (ela pode começar a qualquer momento); a do link que acabou não volta
      if (err.live === 'encerrada' || err.live === 'fora') {
        if (link && err.live === 'fora') { this.handlers.onStatus('error', 'Este vídeo não é uma live. Cole o link da live ou o @ do canal.'); return; }
        if (link) { this.handlers.onStatus('disconnected', 'Cole o link da próxima live, ou use o @ do canal: assim o programa acha cada live nova sozinho.', { live: 'encerrada', fim: true }); return; }
        this.esperandoLive = true;
        this.videoId = null;
        this.handlers.onStatus('connecting', 'Confiro de novo a cada minuto e entro no chat assim que a live começar.', { live: 'fora', espera: true });
        this.connectTimer = setTimeout(() => { this.connectTimer = null; if (!this.stopped) this.start(); }, ESPERA_BASE_MS * 4);
        return;
      }
      this.esperandoLive = err.live === 'programada';
      if (this.esperandoLive) {
        this.handlers.onStatus('connecting', 'O chat desta live ainda não abriu. Confiro de novo a cada minuto.', { live: err.live, espera: true });
        this.connectTimer = setTimeout(() => { this.connectTimer = null; if (!this.stopped) this.start(); }, ESPERA_BASE_MS * 4);
        return;
      }
      if (!passageiro(err) && !err.insiste) { this.handlers.onStatus('error', err.message); return; }
      // Chat fechado: 5 s, 10 s... até 1 minuto; barrado: espera crescente até 5 minutos
      this.connectRetryMs = err.insiste ? Math.min((this.connectRetryMs || ESPERA_BASE_MS / 6) * 2, ESPERA_BASE_MS * 4) : novaEspera(this.connectRetryMs, err.barrado);
      const s = Math.round(this.connectRetryMs / 1000);
      const explicacao = err.barrado ? ' ' + caminhos.explicacaoBarrado(err) : '';
      this.handlers.onStatus('error', `${err.message}${explicacao} Nova tentativa sozinha em ${s}s.`, { insiste: true, live: err.live, motivo: err.motivo });
      this.connectTimer = setTimeout(() => { this.connectTimer = null; if (!this.stopped) this.start(); }, this.connectRetryMs);
      return;
    }
    if (this.stopped) return;
    this.handlers.onStatus('connected', `Lendo o chat da live ${this.videoId}`);
    this.poll();
  }

  async initChat() {
    const res = await youtubePedir(`live_chat?is_popout=1&v=${this.videoId}`, { sinal: this.abortCtl.signal });
    if (!res.ok) throw Object.assign(new Error(`O YouTube respondeu com erro ${res.status} ao abrir o chat.`), { status: res.status });
    const html = res.texto;

    // A chave interna sumiu de algumas paginas do YouTube — os endpoints
    // internos funcionam sem ela, entao ela agora e opcional.
    const keyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
    const versionMatch = html.match(/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/)
      || html.match(/"clientVersion":"(2\.[^"]+)"/);
    this.apiKey = keyMatch ? keyMatch[1] : null;
    this.clientVersion = versionMatch ? versionMatch[1] : FALLBACK_CLIENT_VERSION;

    const initialData = extractJsonAfter(html, ['window["ytInitialData"]', 'var ytInitialData', 'ytInitialData =']);
    const cont = findFirstContinuation(initialData);
    if (!cont) throw await this.semChat();
    const todas = continuacaoDeTodas(initialData);
    this.continuation = todas || cont.continuation;
    // A primeira resposta da visão «todas» repete as últimas mensagens da live
    this.primeiraDeTodas = !!todas;

    // A pagina inicial do chat ja traz as ultimas dezenas de mensagens — e o
    // que o YouTube disponibiliza do que foi enviado enquanto estavamos fora.
    // O conjunto "seen" garante que nada entre duas vezes nas reconexoes.
    // (v0.195: na primeira conexao, o que falta e o que vier depois da mais nova delas)
    // (e, desta live ainda não lida, falta tudo o que veio desde que o canal foi ligado)
    const acoes = initialData.contents?.liveChatRenderer?.actions || [];
    if (this.lida !== this.videoId && this.handlers.desde) this.faltar(this.handlers.desde(true));
    this.desde = Math.min(desdeQuando(this.handlers, this.lida === this.videoId), this.faltaDesde, Math.max(0, ...acoes.map(horaDaAcao)));
    this.lida = this.videoId;
    this.lerHistorico(acoes);
  }

  // Desta hora em diante pode ter ficado algo para trás. O servidor também guarda: reconectar,
  // ou fechar o programa, antes de a leitura voltar não perde a queda
  faltar(hora) {
    this.faltaDesde = Math.min(this.faltaDesde, hora);
    this.handlers.falta?.(this.faltaDesde);
  }

  // 🚦 v0.195: a página veio sem chat. Não há live, ou é só o chat dela que está fechado?
  async semChat() {
    const res = await numerosDoVideo(this.videoId, this.clientVersion, this.apiKey).catch(() => null);
    const live = situacaoDoVideo(res?.json);
    return Object.assign(new Error(live === 'no-ar'
      ? 'A live está no ar, mas o YouTube não está liberando o chat dela (desativado, só para membros ou com restrição de idade).'
      : 'Não consegui ler os dados do chat. O vídeo está ao vivo e com chat ativado?'), { live, insiste: true });
  }

  // 🚦 v0.195: pelo canal, a live lida pode ser uma programada (a sala de espera dela já tem
  // chat) ou uma que acabou de acabar. Se o canal abrir outra, o programa passa para ela
  async passarParaOutra() {
    this.procurouEm = Date.now();
    const id = await resolveHandleToVideoId(this.input).catch(() => null);
    if (this.stopped || !id || id === this.videoId) return;
    const res = await numerosDoVideo(id, this.clientVersion, this.apiKey).catch(() => null);
    if (this.stopped || situacaoDoVideo(res?.json) !== 'no-ar') return;
    this.videoId = id;
    await this.initChat().catch((err) => { throw Object.assign(err, { outraLive: true }); });
    if (!this.stopped) this.handlers.onStatus('connected', `Lendo o chat da live ${this.videoId}`);
  }

  // Só entra o que falta. Sem hora própria (presente), vale a da mensagem de antes
  lerHistorico(acoes) {
    this.lendoHistorico = true;
    for (const bruta of acoes) {
      const action = bruta.replayChatItemAction?.actions?.[0] || bruta;
      this.ultimaHora = horaDaAcao(action) || this.ultimaHora;
      const troca = action.replaceChatItemAction;
      const comentario = action.addChatItemAction || (troca && !troca.replacementItem?.liveChatPlaceholderItemRenderer);
      if (comentario && this.desde && !(this.ultimaHora > this.desde)) continue;
      try { this.handleAction(action); } catch { /* item fora do padrao */ }
    }
    this.lendoHistorico = false;
  }

  async poll() {
    if (this.stopped) return;
    let timeoutMs;
    // 🔁 v0.195: internet «pendurada» não dá erro, só não responde: a tela avisa mesmo assim
    const calado = setTimeout(() => {
      if (this.stopped || this.emErro) return;
      this.emErro = true;
      this.handlers.onStatus('connecting', 'Conexão caiu, reconectando...');
    }, ESPERA_BASE_MS);
    try {
      const keyParam = this.apiKey ? `key=${this.apiKey}&` : '';
      const res = await youtubePedir(`youtubei/v1/live_chat/get_live_chat?${keyParam}prettyPrint=false`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: this.clientVersion, hl: 'en', gl: 'US' } },
          continuation: this.continuation,
        }),
        sinal: this.abortCtl.signal,
        tempoMs: this.falhas ? 0 : 8000, // a resposta normal leva menos de 1 s; se falhou, espera o tempo de sempre
      });
      if (this.stopped) return;
      if (!res.ok) throw new Error(`erro ${res.status}`);
      const data = res.json;
      if (!data) throw new Error('resposta fora do padrão');
      const chat = data?.continuationContents?.liveChatContinuation;
      // 🔁 v0.195: sem o chat na resposta, a página confere se a live acabou mesmo
      if (!chat) throw Object.assign(new Error('sem chat'), { semChat: true });
      this.falhas = 0;
      const voltou = this.emErro;
      if (this.folgaMs && Date.now() - this.barradoEm > ESPERA_BASE_MS * 20) this.folgaMs = 0; // 5 min sem reclamar
      // 🔁 v0.179: depois de um bloqueio passageiro o status ficava em «erro» para
      // sempre — as mensagens voltavam (a continuation guardada volta a responder)
      // sem passar pelo initChat, e ninguém recolocava «connected»
      this.reconectou();
      const cont = findFirstContinuation(data);
      if (cont) this.continuation = cont.continuation;
      // Piso de 1s: mais rapido que isso o YouTube pode bloquear o acesso.
      // ⏱️ v0.195: o YouTube passou a pedir 10 s entre as consultas, porque avisa a
      // página dele quando há novidade. Aqui esse aviso não chega, e o comentário
      // aparecia até 10 s atrasado: agora são 3 s com o chat andando e 5 s parado
      timeoutMs = Math.max(1000, this.folgaMs, Math.min(cont?.timeoutMs || 2000, (chat.actions || []).length ? 3000 : 5000));
      this.intervaloMs = timeoutMs;
      // Os avisos por cima do chat vêm antes da mensagem do presente que eles contam
      const acoes = chat.actions || [];
      const emOrdem = [...acoes.filter((a) => !avisoDePresente(a)), ...acoes.filter(avisoDePresente)];
      const primeira = this.primeiraDeTodas;
      this.primeiraDeTodas = false;
      if (primeira) this.lerHistorico(emOrdem);
      else for (const action of emOrdem) {
        // 🔒 v0.127.1: um item fora do padrão não derruba a consulta inteira
        try { this.handleAction(action); } catch { /* item fora do padrao */ }
      }
      if (!cont) throw Object.assign(new Error('sem chat'), { semChat: true }); // foi a última resposta desta live
      // O ponto guardado pode não trazer tudo o que foi escrito numa queda longa: a página completa
      if (voltou) await this.initChat();
      this.faltaDesde = Infinity;
      this.handlers.falta?.(Infinity);
      const live = this.handlers.liveAtual && this.handlers.liveAtual();
      if (live && live !== 'no-ar' && !extractVideoId(this.input) && Math.abs(Date.now() - (this.procurouEm || 0)) > ESPERA_BASE_MS * 4) await this.passarParaOutra();
    } catch (err) {
      if (this.stopped) return;
      timeoutMs = await this.recuperar(err);
    } finally {
      clearTimeout(calado);
    }
    if (!this.stopped && timeoutMs) this.timer = setTimeout(() => this.poll(), timeoutMs);
  }

  // 🔁 v0.195: a consulta falhou. Nas duas primeiras vezes ela se repete do mesmo ponto, e
  // nada se perde; depois o chat é reaberto do zero, e o que faltou vem pelo histórico.
  // Devolve a espera até a próxima consulta (0: a leitura desta live parou)
  async recuperar(err) {
    // 🚦 O chat da outra live do canal não abriu: a partida diz por quê, e insiste nela
    if (err.outraLive) { this.start(); return 0; }
    this.falhas += 1;
    if (this.handlers.desde) this.faltar(this.handlers.desde());
    if (err.barrado) {
      // O ritmo de 3 s incomodou? Passa a 6 s e, se ainda assim barrar, a 10 s
      this.folgaMs = this.folgaMs ? 10000 : 6000;
      this.barradoEm = Date.now();
    } else if (!err.semChat && this.falhas <= 2) return this.falhas * ESPERA_BASE_MS / 10;
    try {
      await this.initChat();
      this.reconectou(); // 🔁 v0.179: o chat reaberto do zero também volta a «connected»
      return Math.max(1000, this.folgaMs, Math.min(this.falhas, 10) * ESPERA_BASE_MS / 10);
    } catch (reinitErr) {
      if (this.stopped) return 0;
      // 🚦 Esta live não tem mais chat: volta à partida, que diz por quê e procura a próxima
      if (reinitErr.insiste) { this.start(); return 0; }
      // 🛡️ v0.172: «insiste» — o conector continua vivo e tenta de novo
      // sozinho (antes o servidor o desligava aqui e o poll seguinte nunca vinha)
      const explicacao = reinitErr.barrado ? ' ' + caminhos.explicacaoBarrado(reinitErr) : '';
      this.emErro = true; // 🔁 v0.179: o próximo poll que der certo avisa que voltou
      this.handlers.onStatus('error', `${reinitErr.message}${explicacao} Nova tentativa sozinha em 15s.`, { insiste: true, motivo: reinitErr.motivo });
      return ESPERA_BASE_MS;
    }
  }

  // 🔁 v0.179: o chat voltou depois de um erro avisado — o status volta a
  // «connected» (o servidor aceita repetir e o painel repinta o chip)
  reconectou() {
    if (!this.emErro) return;
    this.emErro = false;
    this.handlers.onStatus('connected', `Lendo o chat da live ${this.videoId}`);
  }

  // 🔨 v0.197: o que a moderação faz sem apagar nada. O YouTube repete a faixa do comentário
  // fixado e a regra do chat a cada entrada: só o que mudou é acontecimento
  verModeracao(action) {
    const contar = (acao, dados) => this.handlers.onModeracao?.({ platform: 'youtube', feito: feito(acao, dados) });
    const aviso = action?.addChatItemAction?.item?.liveChatModeChangeMessageRenderer;
    if (aviso) {
      const modo = modoDoAviso(aviso);
      if (!modo) return true;
      const { quem, ...m } = modo;
      const agora = { [m.qual]: { ligado: m.ligado, valor: m.valor } };
      // (a regra que nunca foi mudada nesta live não vem na entrada: ligar é novidade)
      const antes = this.lendoHistorico ? this.modos : { [m.qual]: { ligado: !m.ligado, valor: 0 }, ...this.modos };
      for (const mudou of modosQueMudaram(antes, agora)) contar('modo', { quem, modo: mudou, em: horaDaAcao(action) });
      this.modos = { ...this.modos, ...agora };
      return true;
    }
    const faixa = action?.addBannerToLiveChatCommand?.bannerRenderer?.liveChatBannerRenderer;
    if (faixa) {
      if (faixa.bannerType !== 'LIVE_CHAT_BANNER_TYPE_PINNED_MESSAGE') return true;
      const id = String(faixa.actionId || faixa.targetId || '');
      const nova = id !== this.fixada && (this.fixada !== null || !this.lendoHistorico);
      this.fixada = id;
      if (nova) {
        const quem = textoDe(faixa.header?.liveChatBannerHeaderRenderer?.text).replace(/^Pinned by\s*/i, '');
        const dele = Object.values(faixa.contents || {})[0];
        contar('fixou', { quem: pessoa(quem), alvo: pessoa(dele?.authorName?.simpleText, dele?.authorExternalChannelId) });
      }
      return true;
    }
    const tirada = action?.removeBannerForLiveChatCommand;
    if (tirada && this.fixada && String(tirada.targetActionId || '') === this.fixada) { this.fixada = ''; contar('soltou'); }
    return !!tirada;
  }

  handleAction(action) {
    // 🗑️ Moderação: sem isto, o que o mod apagou continuava na tela da live.
    // (v0.195: o YouTube usa também os nomes «remove…», e troca por um lugar vazio
    // a mensagem que segurou para revisar)
    const troca = action?.replaceChatItemAction;
    if (this.handlers.onRemove) {
      const segurada = troca?.replacementItem?.liveChatPlaceholderItemRenderer && troca;
      const marcada = action?.markChatItemAsDeletedAction;
      const apagada = (marcada || action?.removeChatItemAction || segurada)?.targetItemId;
      if (apagada) {
        // 🔨 v0.197: o YouTube não conta quem foi (e quase nunca se foi a própria pessoa)
        const como = segurada ? 'automatica' : /retract/i.test(textoDe(marcada?.deletedStateMessage)) ? 'propria' : 'duvida';
        this.handlers.onRemove({ platform: 'youtube', ids: [String(apagada)], feito: feito(segurada ? 'segurou' : 'apagou', { como }) });
        return;
      }
      const doAutor = (action?.markChatItemsByAuthorAsDeletedAction || action?.removeChatItemByAuthorAction)?.externalChannelId;
      if (doAutor) {
        this.handlers.onRemove({ platform: 'youtube', autor: String(doAutor), feito: feito('calou') });
        return;
      }
    }
    if (this.verModeracao(action)) return;
    const aviso = avisoDePresente(action);
    if (aviso) { this.contarPresente(aviso); return; }
    // 💬 v0.195: a mensagem que o YouTube segurou e depois liberou chega como troca
    const item = action?.addChatItemAction?.item || troca?.replacementItem;
    if (!item) return;
    if (item.giftMessageViewModel) { this.receberPresente(item.giftMessageViewModel); return; }
    // 🎟️ v0.118: o Super Sticker (figurinha paga, estática ou animada) entra
    // como um Super Chat cujo "texto" é a imagem da figurinha
    const figurinha = item.liveChatPaidStickerRenderer || null;
    // 💬 v0.195: e o que a pessoa escreveu ao comemorar os meses de membro
    const marco = item.liveChatMembershipItemRenderer?.message ? item.liveChatMembershipItemRenderer : null;
    const renderer = item.liveChatTextMessageRenderer || item.liveChatPaidMessageRenderer || figurinha || marco;
    if (!renderer) return;
    const id = renderer.id;
    if (id && this.jaVi(id)) return;

    const badges = [];
    const selos = [];
    let memberLevel = null;
    let membroMeses = null;
    // 🏷️ v0.198: a coroa de quem está no ranking do chat («#1», «#2»…)
    for (const b of renderer.beforeContentButtons || []) {
      const v = b?.buttonViewModel;
      const n = /^CROWN/.test(v?.iconName || '') && quantia(/^#(\d{1,4})$/.exec(v.title || '')?.[1]);
      if (n) selos.push(selo('youtube:ranking', { nome: 'Posição no ranking do chat', rotulo: `👑 #${n}` }));
    }
    for (const badge of renderer.authorBadges || []) {
      const r = badge.liveChatAuthorBadgeRenderer;
      if (!r) continue;
      const icon = r.icon?.iconType;
      const dica = typeof r.tooltip === 'string' ? r.tooltip : (r.accessibility?.accessibilityData?.label || '');
      if (icon === 'OWNER') {
        badges.push('dono');
        selos.push({ id: 'youtube:dono', cargo: 'dono', nome: dica || 'Dono do canal', img: null });
      } else if (icon === 'MODERATOR') {
        badges.push('mod');
        selos.push({ id: 'youtube:mod', cargo: 'mod', nome: dica || 'Moderador', img: null });
      } else if (icon === 'VERIFIED') {
        badges.push('verificado');
        selos.push({ id: 'youtube:verificado', cargo: 'verificado', nome: dica || 'Verificado', img: null });
      } else if (r.customThumbnail) {
        badges.push('membro');
        // O nome do nivel de membro (que o canal cria a vontade) vem na
        // dica do selo — usado pelas fichas do sorteio por nivel.
        if (dica) memberLevel = dica.slice(0, 80);
        // 🕒 v0.118: o TEMPO de membro tambem mora na dica ("Member (6 months)",
        // "New member", "Membro (1 ano)") — vira meses para o 🎭 automatico
        const meses = mesesDeMembro(dica);
        if (meses !== null) membroMeses = meses;
        // 🏷️ A arte do nível de membro é do próprio canal: vem aqui dentro
        const miniaturas = r.customThumbnail.thumbnails || [];
        const url = miniaturas[miniaturas.length - 1]?.url;
        selos.push({
          id: 'youtube:membro',
          cargo: 'membro',
          nome: dica || 'Membro do canal',
          img: typeof url === 'string' && url.startsWith('https://') ? url : null,
          ...(meses ? { meses } : {}),
        });
      } else if (icon) {
        // Qualquer selo novo que o YouTube inventar entra assim mesmo
        selos.push({ id: 'youtube:' + String(icon).toLowerCase(), cargo: null, nome: dica || String(icon), img: null });
      }
    }

    let runs = runsFromMessage(renderer.message);
    let superchat = null;
    if (figurinha) {
      // 🎟️ Super Sticker: a figurinha vira uma "emote" grande no lugar do
      // texto (o endereço costuma vir sem protocolo: //lh3.googleusercontent...)
      const thumbs = figurinha.sticker?.thumbnails || [];
      let url = thumbs[thumbs.length - 1]?.url || '';
      if (url.startsWith('//')) url = 'https:' + url;
      const rotulo = figurinha.sticker?.accessibility?.accessibilityData?.label || 'Super Sticker';
      runs = /^https?:\/\//i.test(url) ? [{ type: 'emote', alt: rotulo, url, figurinha: true }] : [{ type: 'text', text: rotulo }];
      const amount = figurinha.purchaseAmountText?.simpleText || '';
      superchat = {
        amount,
        color: argbToHex(figurinha.backgroundColor) || argbToHex(figurinha.moneyChipBackgroundColor) || '#ffb300',
        headerColor: argbToHex(figurinha.moneyChipBackgroundColor) || argbToHex(figurinha.backgroundColor) || '#ffb300',
        textColor: argbToHex(figurinha.moneyChipTextColor) || '#000000',
        figurinha: true,
      };
      badges.push(amount ? `superchat ${amount}` : 'superchat');
    } else if (item.liveChatPaidMessageRenderer) {
      const amount = renderer.purchaseAmountText?.simpleText || '';
      superchat = {
        amount,
        color: argbToHex(renderer.bodyBackgroundColor) || '#ffb300',
        headerColor: argbToHex(renderer.headerBackgroundColor) || argbToHex(renderer.bodyBackgroundColor) || '#ffb300',
        textColor: argbToHex(renderer.bodyTextColor) || '#000000',
      };
      badges.push(amount ? `superchat ${amount}` : 'superchat');
    }

    const photos = renderer.authorPhoto?.thumbnails || [];
    const mensagem = {
      platform: 'youtube',
      channel: this.videoId,
      id: id || `yt-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      author: renderer.authorName?.simpleText || 'anônimo',
      authorColor: null,
      // Emite o endereço ORIGINAL da foto (o maior que o chat oferece).
      // A versão ampliada/nítida é tentada no navegador, com volta garantida
      // para este endereço se o CDN recusar o tamanho maior.
      avatar: photos[photos.length - 1]?.url || null,
      // Id do canal de quem falou: é por ele que o YouTube avisa "apaguei
      // tudo desta pessoa" (o nome de exibição não serve para isso)
      authorId: renderer.authorExternalChannelId || null,
      badges,
      selos,
      subTier: badges.includes('membro') ? 'member' : null,
      memberLevel,
      membroMeses,
      superchat,
      ...comMarcas({ marcas: [marco && marca('marco', { meses: mesesDeMembro(textoDe(marco.headerPrimaryText)) })] }),
      runs,
      timestamp: Math.floor(Number(renderer.timestampUsec) / 1000) || 0, // (sem ela, o servidor põe a da chegada)
      ...(this.lendoHistorico ? { fromHistory: true } : {}),
    };
    this.ultimaHora = mensagem.timestamp || this.ultimaHora;
    // 🎟️ v0.119: Super Sticker — baixa a figurinha para a quarentena local e
    // só então entrega a mensagem, já com a mídia (como uma figurinha do
    // Telegram). Se o download falhar, ela segue com a figurinha em linha.
    if (figurinha && runs[0] && runs[0].figurinha === true) {
      baixarFigurinha(runs[0].url, this.handlers.salvarMidia).then((midia) => {
        if (midia) {
          mensagem.midia = midia;
          mensagem.runs = [{ type: 'text', text: '' }];
        }
        this.handlers.onMessage(mensagem);
      });
      return;
    }
    this.handlers.onMessage(mensagem);
  }

  // Cada item entra uma vez só, mesmo com o chat relido do zero
  jaVi(id) {
    if (this.seen.has(id)) return true;
    this.seen.add(id);
    // Evita crescer sem limite em lives longas.
    if (this.seen.size > 3000) this.seen = new Set(Array.from(this.seen).slice(-1500));
    return false;
  }

  // 🎁 v0.195 (Labs): o presente espera a sequência de toques acabar e vira um cartão só
  receberPresente(g) {
    const id = String(g.id || '');
    if (!id || !this.handlers.moeda?.('joias') || this.jaVi(id)) return;
    const [, conta, nome, joias] = TEXTO_DO_PRESENTE.exec(umaLinha(g.text?.content, 200)) || [];
    const vezes = quantia(conta) || 1;
    const combo = {
      id,
      autor: umaLinha(g.authorName?.content, 100) || 'anônimo',
      canal: null,
      avatar: maiorImagem(g.authorAvatar?.avatarViewModel?.image) || null,
      nome: nome || umaLinha(String(g.giftImageA11yLabel || '').split('sent a gift, ')[1], 80) || 'Presente',
      imagem: maiorImagem(g.giftImage),
      arquivo: arquivoDaImagem(g.giftImage),
      joiasDeUm: (quantia(joias) || 0) / vezes,
      entregues: 0,
      aviso: null,
      hora: this.lendoHistorico ? this.ultimaHora : 0,
      historico: this.lendoHistorico && !!this.ultimaHora,
    };
    this.combos = [combo, ...this.combos].slice(0, 100);
    if (this.lendoHistorico) this.entregarPresente(combo, vezes);
    else this.presentes.somar(id, combo, vezes, this.intervaloMs + 1500, true);
  }

  // O aviso por cima do chat: diz quantos já foram e o canal de quem mandou
  contarPresente(aviso) {
    const p = aviso.giftAttributionItemViewModel;
    if (!p?.id) return;
    const autor = umaLinha(p.authorName?.content, 100);
    const arquivo = arquivoDaImagem(p.attributionImage);
    const combo = this.combos.find((c) => c.aviso === p.id)
      || this.combos.find((c) => !c.aviso && c.autor === autor && c.arquivo === arquivo);
    if (!combo) return;
    combo.aviso = p.id;
    combo.canal = aviso.elementRenderer?.compatibilityOptions?.liveChatAuthorExternalChannelId || combo.canal;
    const novos = (quantia(p.comboCount) || 1) - combo.entregues;
    if (novos > 0) this.presentes.somar(combo.id, combo, novos, this.intervaloMs + 1500, true);
  }

  entregarPresente(combo, vezes) {
    const antes = combo.entregues;
    combo.entregues += vezes;
    this.handlers.onMessage({
      presente: presente('joias', { nome: combo.nome, vezes, quantidade: combo.joiasDeUm * vezes }),
      platform: 'youtube',
      channel: this.videoId,
      id: antes ? `${combo.id}-${antes}` : combo.id,
      author: combo.autor,
      authorColor: null,
      avatar: combo.avatar,
      authorId: combo.canal,
      badges: ['presente joias'],
      selos: [],
      subTier: null,
      superchat: null,
      runs: combo.imagem ? [{ type: 'emote', alt: combo.nome, url: combo.imagem, figurinha: true }] : [],
      timestamp: combo.hora,
      ...(combo.historico ? { fromHistory: true } : {}),
    });
  }

  // O programa vai desligar este leitor: o que ainda esperava a sequência entra agora
  entregarPendentes() {
    this.presentes.soltarTudo();
  }

  // 🛡️ v0.172: apareceu um jeito novo de consultar (ou o apresentador clicou
  // em 🔄): se está só esperando a próxima tentativa, tenta agora
  acordar() {
    if (this.stopped || !this.connectTimer) return;
    clearTimeout(this.connectTimer);
    this.connectTimer = null;
    this.start();
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.connectTimer) clearTimeout(this.connectTimer);
    try { this.abortCtl.abort(); } catch {}
  }
}

module.exports = { YouTubeConnector, mesesDeMembro, baixarFigurinha, youtubePedir, situacaoDoVideo, youtubeCaminhos: caminhos, YT_BASE };
