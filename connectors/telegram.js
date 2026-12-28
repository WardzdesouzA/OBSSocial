// Conector de chat do Telegram (Labs v0.65) — 100% pela Bot API OFICIAL.
// O streamer cria um bot no @BotFather, coloca o bot no grupo da live e cola
// aqui o token + o grupo. O conector busca as mensagens por LONG POLLING
// (getUpdates com espera de ~25s): atualizações chegam na hora e nada de
// endereço público — o mesmo modelo local dos outros chats do OBS Social.
//
// Mídia dos inscritos (foto, áudio, vídeo, documento) é baixada pela própria
// Bot API (até 20 MB por arquivo) e guardada em quarentena local pelo
// servidor (handlers.salvarMidia) — as telas só a veem quando o apresentador
// manda. Timeout e banimento usam os recursos NATIVOS do grupo
// (restrictChatMember / banChatMember): o bot precisa ser admin do grupo.
'use strict';

const https = require('https');
const http = require('http');
const { presente, quantia } = require('./moedas');
const { feito, pessoa } = require('./moderacao');
const { marca, resposta, selo, seloAdmin, seloDonoDoGrupo, comMarcas, criarAdmins } = require('./marcas');
const { GRANDE_DEMAIS, NAO_GUARDOU, tipoDoMime, naoVeio, doAnexo, rotuloDoAnexo } = require('./anexo');
const { novaEspera } = require('./retomada');
const { medirRelogio } = require('./caminhos');
// ✍️ v0.145: a formatação — as «entities» que o Telegram manda ao lado do
// texto na entrada, e os marcadores do painel virando HTML na saída
const formato = require('./formato.js');
const { semNumero } = require('../public/nome-publico');

const LIMITE_ARQUIVO = 20 * 1024 * 1024; // o teto de download da própria Bot API
const LIMITE_TEXTO_MSG = 4000;           // sendMessage aceita 4096; folga para a assinatura

function requisicao(urlTexto, { method = 'GET', body = null, timeoutMs = 35000, contentType = '' } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(urlTexto); } catch { reject(new Error('endereço inválido')); return; }
    const mod = u.protocol === 'http:' ? http : https;
    const headers = {};
    // 📎 v0.75: corpo cru (Buffer) para multipart de arquivos; JSON no resto
    const cru = Buffer.isBuffer(body);
    if (body) headers['Content-Type'] = cru ? (contentType || 'application/octet-stream') : 'application/json';
    if (cru) headers['Content-Length'] = body.length;
    const saida = Date.now();
    const req = mod.request(u, { method, headers, timeout: timeoutMs }, (res) => {
      medirRelogio(saida, res.headers.date, res.headers.age); // ⏱️ v0.195
      const partes = [];
      let total = 0;
      res.on('data', (c) => {
        total += c.length;
        // 🔒 v0.127.1: passou do teto? Derruba a resposta na hora, em vez de
        // continuar recebendo (e descartando) bytes até o fim
        if (total > LIMITE_ARQUIVO + 1024) { res.destroy(new Error(GRANDE_DEMAIS)); return; }
        partes.push(c);
      });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, corpo: Buffer.concat(partes) }));
    });
    req.on('timeout', () => req.destroy(new Error('o Telegram demorou demais para responder')));
    req.on('error', reject);
    if (body) req.write(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    req.end();
  });
}

// O texto pode vir com entidades (negrito, links...) — para o painel basta o
// texto puro; emojis chegam prontos no próprio texto.
// ✍️ v0.145: o Telegram manda o texto puro e, ao lado, a lista de trechos
// formatados (negrito, itálico, sublinhado, tachado, código). Sem ela, tudo
// chegava sem formatação nenhuma ao painel.
function runsDaMensagem(m) {
  const { texto, entidades } = semNumeroNasMencoes(String(m.text || m.caption || ''), m.entities || m.caption_entities);
  return formato.runsDeEntidades(texto, entidades);
}
// ☎️ v0.194: a menção a quem não tem @usuário leva o nome da pessoa dentro do texto. O número
// escrito no meio dele sai daqui, como sai do nome dela
function semNumeroNasMencoes(texto, entidades) {
  if (!Array.isArray(entidades)) return { texto, entidades };
  const fimDe = (e) => Number(e.offset) + Number(e.length);
  const mencoes = entidades.filter((e) => e && e.type === 'text_mention' && Number(e.offset) >= 0 && Number(e.length) > 0 && fimDe(e) <= texto.length);
  // (da última para a primeira: o que muda de tamanho não desloca as que faltam)
  for (const { de, ate } of mencoes.map((e) => ({ de: Number(e.offset), ate: fimDe(e) })).sort((a, b) => b.de - a.de)) {
    const nome = texto.slice(de, ate), fica = semNumero(nome), muda = fica.length - nome.length;
    if (fica === nome) continue;
    texto = texto.slice(0, de) + fica + texto.slice(ate);
    entidades = entidades.map((e) => (!e || fimDe(e) <= de ? e : Number(e.offset) >= ate ? { ...e, offset: Number(e.offset) + muda } : { ...e, length: Number(e.length) + muda }));
  }
  return { texto, entidades };
}

function runsDoTexto(texto) {
  return [{ type: 'text', text: String(texto || '') }];
}

class TelegramConnector {
  constructor(channel, handlers, options = {}) {
    // O "canal" é o grupo: @nomedogrupo, o id numérico (-100...), ou vazio =
    // aceitar qualquer conversa em que o bot esteja (grupos e privados)
    this.grupo = String(channel || '').trim().replace(/^\*$/, '');
    this.handlers = handlers || {};
    this.token = String(options.token || '').trim();
    // Nos testes, a API pode ser um Telegram de mentira na própria máquina.
    // 🔒 v0.127.1: só pela variável de ambiente (gancho de teste) — nunca
    // pelas opções, que chegam do painel (o token iria para outro servidor)
    this.apiBase = String(process.env.OBS_TESTE_API_BASE || 'https://api.telegram.org').replace(/\/$/, '');
    this.parado = false;
    this.offset = 0;
    this.botUsername = '';
    // chat_id do grupo por autor (para moderar/responder sem redescobrir)
    this.chatDoAutor = new Map();
    // 🖼️ v0.72: foto de perfil por autor — buscada UMA vez por pessoa.
    // undefined = nunca buscado · string = achada · null = sem foto/privada
    this.avatares = new Map();
    this.avataresPend = new Set();
    this.botId = '';
    this.adminEm = new Map(); // 🔨 v0.197: em que grupos o bot é administrador
    // 🏷️ v0.198: quem administra cada grupo (o bot não precisa ser administrador para perguntar)
    this.admins = criarAdmins(async (chatId) => new Map(((await this.api('getChatAdministrators', { chat_id: chatId })) || []).map((c) => [String(c.user?.id || ''), c.status])));
  }

  async api(metodo, params) {
    const r = await requisicao(`${this.apiBase}/bot${this.token}/${metodo}`, {
      method: 'POST', body: params || {},
      timeoutMs: metodo === 'getUpdates' ? 40000 : 20000,
    });
    let json;
    try { json = JSON.parse(r.corpo.toString('utf8')); } catch { throw new Error(`resposta estranha do Telegram (HTTP ${r.status})`); }
    if (!json.ok) throw new Error(json.description || `o Telegram recusou ${metodo} (HTTP ${r.status})`);
    return json.result;
  }

  aceitaChat(chat) {
    if (!chat) return false;
    // 💬 v0.65.1: conversa DIRETA com o bot (chat privado) entra SEMPRE —
    // quem procurou o bot quer falar com a live. O filtro de grupo abaixo
    // vale só para grupos/canais: dá para ter grupo E privado juntos.
    if (chat.type === 'private') return true;
    // 👥 v0.141: grupo, supergrupo e canal ficam de fora quando o streamer
    // só quer conversa direta (seletor no card do Telegram, em Conexões)
    if (this.handlers.aceitaGrupos && this.handlers.aceitaGrupos() === false) return false;
    if (!this.grupo) return true; // sem grupo definido: tudo em que o bot está
    const alvo = this.grupo.toLowerCase();
    if (alvo.startsWith('@')) return ('@' + String(chat.username || '').toLowerCase()) === alvo;
    return String(chat.id) === this.grupo;
  }

  // Nome para o painel: nome > @usuário > "Telegram" (a preferência pedida)
  autorDe(from) {
    const nome = [from?.first_name, from?.last_name].filter(Boolean).join(' ').trim();
    if (nome) return nome;
    if (from?.username) return '@' + from.username;
    return 'Telegram';
  }

  // Guarda o arquivo na quarentena local e devolve o endereço dele aqui; sem dar certo, diz o motivo
  async trazer(arquivo, nomeSugerido) {
    if ((arquivo.file_size || 0) > LIMITE_ARQUIVO) throw new Error(GRANDE_DEMAIS);
    const info = await this.api('getFile', { file_id: arquivo.file_id })
      .catch((err) => { throw /too big/i.test(err.message) ? new Error(GRANDE_DEMAIS) : err; });
    if (!info?.file_path) throw new Error('a mensagem chegou sem o endereço do arquivo');
    if ((info.file_size || 0) > LIMITE_ARQUIVO) throw new Error(GRANDE_DEMAIS);
    const r = await requisicao(`${this.apiBase}/file/bot${this.token}/${info.file_path}`, { timeoutMs: 60000 });
    if (r.status !== 200) throw new Error(`o servidor respondeu ${r.status}`);
    if (!r.corpo.length) throw new Error('veio vazio');
    if (r.corpo.length > LIMITE_ARQUIVO) throw new Error(GRANDE_DEMAIS);
    const ext = (info.file_path.match(/\.([A-Za-z0-9]{1,8})$/) || [])[1]
      || (nomeSugerido.match(/\.([A-Za-z0-9]{1,8})$/) || [])[1] || 'bin';
    const url = this.handlers.salvarMidia?.(r.corpo, ext.toLowerCase(), nomeSugerido);
    if (!url) throw new Error(NAO_GUARDOU);
    return url;
  }

  // (para a foto de perfil e a miniatura, que não fazem falta)
  async baixar(arquivo, nomeSugerido) {
    try { return await this.trazer(arquivo, nomeSugerido); } catch { return null; }
  }

  // O que veio anexado: [o arquivo, o nome para guardar, como as telas o mostram]
  anexoDe(m) {
    if (Array.isArray(m.photo) && m.photo.length) return [m.photo[m.photo.length - 1], 'foto.jpg', { tipo: 'imagem', nome: 'foto' }];
    if (m.voice) return [m.voice, 'audio.ogg', { tipo: 'audio', nome: 'mensagem de voz', duracao: m.voice.duration }];
    if (m.audio) return [m.audio, m.audio.file_name || 'audio.mp3', { tipo: 'audio', nome: m.audio.title || m.audio.file_name || 'áudio', duracao: m.audio.duration }];
    if (m.video) return [m.video, m.video.file_name || 'video.mp4', { tipo: 'video', nome: m.video.file_name || 'vídeo', duracao: m.video.duration }];
    if (m.video_note) return [m.video_note, 'video.mp4', { tipo: 'video', nome: 'vídeo curto', duracao: m.video_note.duration }];
    if (m.animation) { // 🎞️ v0.198: o GIF (quase sempre um mp4 sem som); o `document` vem junto, por compatibilidade
      const imagem = String(m.animation.mime_type || '').startsWith('image/');
      return [m.animation, m.animation.file_name || (imagem ? 'gif.gif' : 'gif.mp4'), { tipo: imagem ? 'imagem' : 'video', nome: 'GIF', gif: true, duracao: m.animation.duration }];
    }
    if (m.document) return [m.document, m.document.file_name || 'arquivo.bin', { tipo: tipoDoMime(m.document.mime_type), nome: m.document.file_name || 'arquivo' }];
    // 🩹 v0.70: figurinhas — estáticas (.webp) e de vídeo (.webm) entram
    // inteiras. 🌀 v0.74: as ANIMADAS (.tgs, Lottie compactado) agora entram
    // de verdade — as telas reproduzem a animação; a miniatura vira reserva.
    if (m.sticker?.is_animated) return [m.sticker, 'figurinha.tgs', { tipo: 'lottie', nome: 'figurinha' }];
    if (m.sticker) return [m.sticker, m.sticker.is_video ? 'figurinha.webm' : 'figurinha.webp', { tipo: m.sticker.is_video ? 'video' : 'imagem', nome: 'figurinha' }];
    return null;
  }

  // A mídia da mensagem, já baixada para a quarentena local (ou o motivo de não ter vindo)
  async midiaDe(m) {
    const [arquivo, guardarComo, como] = this.anexoDe(m) || [];
    if (!arquivo) return null;
    try {
      return { tipo: como.tipo, url: await this.trazer(arquivo, guardarComo), ...como };
    } catch (err) {
      const capa = como.tipo === 'lottie' && arquivo.thumbnail && await this.baixar(arquivo.thumbnail, 'figurinha.jpg');
      if (capa) return { tipo: 'imagem', url: capa, nome: como.nome };
      return naoVeio('Telegram', como, err, [como.tipo, arquivo.mime_type || 'sem mimetype', `${arquivo.file_size || 0}B`].join(' · '));
    }
  }

  // 🖼️ v0.72: foto de perfil do autor pela própria Bot API. Quem esconde a
  // foto nas privacidades do Telegram fica com as iniciais (photos vem vazio).
  // A foto é baixada para a quarentena local; quando chega DEPOIS da primeira
  // mensagem, o servidor espalha retroativamente (handlers.onAvatar).
  async buscarAvatar(from) {
    const id = String(from?.id || '');
    if (!id || this.avatares.has(id) || this.avataresPend.has(id)) return;
    this.avataresPend.add(id);
    try {
      const r = await this.api('getUserProfilePhotos', { user_id: from.id, limit: 1 });
      const tamanhos = (r && Array.isArray(r.photos) && r.photos[0]) || [];
      const foto = tamanhos[tamanhos.length - 1]; // o maior tamanho disponível
      const url = foto ? await this.baixar(foto, 'avatar.jpg') : null;
      this.avatares.set(id, url || null);
      if (url) this.handlers.onAvatar?.(from.username ? '@' + from.username : this.autorDe(from), url);
    } catch { this.avatares.set(id, null); } finally { this.avataresPend.delete(id); }
  }

  // 📍 v0.70: localização/lugar vira texto no cartão (nome, endereço e as
  // coordenadas) — o apresentador pode mandar para a tela como comentário
  textoDeLocal(m) {
    const loc = m.venue?.location || m.location;
    if (!loc || !Number.isFinite(Number(loc.latitude))) return '';
    const partes = [m.venue?.title, m.venue?.address].filter(Boolean);
    const coords = `${Number(loc.latitude).toFixed(5)}, ${Number(loc.longitude).toFixed(5)}`;
    return '📍 ' + (partes.length ? partes.join(' — ') + ` (${coords})` : `Localização: ${coords}`);
  }

  // 💬 v0.143: os cartões especiais do Telegram que caíam no vazio — a
  // enquete, o contato e o dadinho. Sem texto e sem anexo, a mensagem inteira
  // era descartada e o apresentador nunca sabia que alguém tinha mandado algo.
  //
  // ☎️ Regra da casa desde a v0.64: o telefone do cartão de contato NÃO entra
  // — do contato sai só o nome.
  textoEspecial(m) {
    if (m.poll) {
      const pergunta = String(m.poll.question || '').trim() || 'sem pergunta';
      const opcoes = (m.poll.options || []).map((o) => String(o.text || '').trim()).filter(Boolean);
      return `📊 Enquete: ${pergunta}${opcoes.length ? ` — ${opcoes.join(' · ')}` : ''}`;
    }
    if (m.contact) {
      const nome = formato.nomeDeContato([m.contact.first_name, m.contact.last_name].filter(Boolean).join(' '));
      return `👤 Contato: ${nome || 'sem nome'}`;
    }
    if (m.dice) return `🎲 ${String(m.dice.emoji || '🎲')} tirou ${Number(m.dice.value) || '?'}`;
    if (m.game) return `🎮 Jogo: ${String(m.game.title || '').trim() || 'sem nome'}`;
    return '';
  }

  // 🔨 v0.197: o que os administradores fazem no grupo. O Telegram só conta ao bot que também
  // é administrador, e nunca avisa que uma mensagem foi apagada
  contar(acao, dados) {
    this.handlers.onModeracao?.({ platform: 'telegram', feito: feito(acao, dados) });
  }

  // (o administrador anônimo fala em nome do grupo: o Telegram não diz quem é)
  quemFez(from, chat) {
    const semNome = !from || chat || /^GroupAnonymousBot$/i.test(from.username || '');
    return { quem: semNome ? null : pessoa(this.autorDe(from), from.id), como: 'admin' };
  }

  verMembro(u) {
    const era = u?.old_chat_member || {}, ficou = u?.new_chat_member || {}, alvo = ficou.user || era.user;
    const fez = String(u?.from?.id || '');
    // (quem saiu ou voltou sozinho não é moderação; o que este programa fez já foi contado)
    if (!alvo || !fez || fez === String(alvo.id) || fez === this.botId || !this.aceitaChat(u.chat)) return;
    const calado = (c) => c.status === 'restricted' && c.can_send_messages === false;
    const prazo = (c) => Math.max(0, (Number(c.until_date) || 0) - (Number(u.date) || 0));
    let acao = '';
    if (ficou.status === 'kicked') acao = 'baniu';
    else if (calado(ficou)) acao = calado(era) && era.until_date === ficou.until_date ? '' : 'castigo';
    else if (era.status === 'kicked' || (calado(era) && ficou.status !== 'left')) acao = 'liberou';
    else if (ficou.status === 'left' && era.status !== 'left') acao = 'removeu';
    if (acao) this.contar(acao, { ...this.quemFez(u.from), alvo: pessoa(this.autorDe(alvo), alvo.id), segundos: acao === 'baniu' || acao === 'castigo' ? prazo(ficou) : 0, em: (Number(u.date) || 0) * 1000 });
  }

  // O bot administrador recebe o aviso completo (verMembro); o que não é só vê o recado
  // «Fulano removeu Beltrano», que aparece no grupo
  async souAdmin(chatId) {
    const visto = this.adminEm.get(chatId);
    if (visto && Date.now() - visto.em < 600000) return visto.sim;
    let sim = false;
    try { sim = /^(administrator|creator)$/.test((await this.api('getChatMember', { chat_id: chatId, user_id: Number(this.botId) }))?.status || ''); } catch { /* sem resposta: vale o recado */ }
    this.adminEm.set(chatId, { sim, em: Date.now() });
    return sim;
  }

  async verRecado(m) {
    const fez = this.quemFez(m.from, m.sender_chat);
    const em = (Number(m.date) || 0) * 1000;
    if (m.pinned_message) {
      const dele = m.pinned_message.sender_chat ? { first_name: m.pinned_message.sender_chat.title } : m.pinned_message.from;
      this.contar('fixou', { ...fez, alvo: dele ? pessoa(this.autorDe(dele), dele.id) : null, em });
    } else if (m.left_chat_member && String(m.left_chat_member.id) !== String(m.from?.id) && !(await this.souAdmin(m.chat.id))) {
      this.contar('removeu', { ...fez, alvo: pessoa(this.autorDe(m.left_chat_member), m.left_chat_member.id), em });
    }
  }

  // 🏷️ v0.198 — O que o Telegram diz do comentário e de quem escreveu
  idDe(m) {
    // (a publicação do canal que o Telegram repete no grupo ligado a ele é a mesma)
    return m.is_automatic_forward && m.forward_origin?.chat
      ? `tg-${m.forward_origin.chat.id}-${m.forward_origin.message_id}` : `tg-${m.chat.id}-${m.message_id}`;
  }

  respostaDe(m) {
    const r = m.reply_to_message, fora = m.external_reply;
    // (num grupo com tópicos, toda mensagem «responde» ao aviso que criou o tópico)
    if (r && !r.forum_topic_created) {
      const quem = r.sender_chat ? { id: r.sender_chat.id, first_name: r.sender_chat.title } : r.from || {};
      const anexo = r.photo ? 'imagem' : r.animation ? 'gif' : r.sticker ? 'figurinha' : r.video || r.video_note ? 'video' : r.voice || r.audio ? 'audio' : r.document ? 'arquivo' : '';
      return resposta({ id: this.idDe({ chat: m.chat, ...r }), para: this.autorDe(quem), login: quem.id, texto: m.quote?.text || r.text || r.caption, anexo });
    }
    const o = !r && fora?.origin;
    if (!o) return null;
    const para = o.sender_user ? this.autorDe(o.sender_user) : o.sender_user_name || (o.sender_chat || o.chat)?.title;
    return resposta({ para, texto: m.quote?.text });
  }

  async selosDe(m, chatQueFala) {
    const doGrupo = m.chat.type === 'group' || m.chat.type === 'supergroup';
    let cargo = '';
    if (doGrupo && chatQueFala) cargo = String(chatQueFala.id) === String(m.chat.id) ? 'administrator' : ''; // (o administrador anônimo fala pelo grupo)
    else if (doGrupo && m.from) cargo = (await this.admins.de(m.chat.id, m.from.id)) || '';
    const impulsos = quantia(m.sender_boost_count);
    return [
      cargo === 'creator' && seloDonoDoGrupo('telegram'),
      cargo === 'administrator' && seloAdmin('telegram'),
      m.sender_tag && selo('telegram:etiqueta', { nome: m.sender_tag, proprio: true }),
      !chatQueFala && m.from?.is_premium && selo('telegram:premium', { nome: 'Telegram Premium', rotulo: '⭐ Premium' }),
      impulsos && selo('telegram:impulsos', { nome: 'Impulsionou este grupo', rotulo: `🚀 ${impulsos}` }),
    ];
  }

  async processar(m) {
    if (!m || !m.chat || !this.aceitaChat(m.chat)) return;
    if (m.pinned_message || m.left_chat_member) { if (this.handlers.moderacao?.()) await this.verRecado(m); return; } // 🔨 v0.197
    // 💬 v0.195: administrador anônimo e quem fala em nome de um canal chegam com um
    // robô do Telegram no lugar da pessoa; quem fala de verdade vem em sender_chat
    const chatQueFala = m.sender_chat || null;
    if (m.from?.is_bot && !chatQueFala) return; // bots (inclusive o nosso) não entram no painel
    let texto = String(m.text || m.caption || '');
    if (!texto && (m.location || m.venue)) texto = this.textoDeLocal(m); // 📍 v0.70
    if (!texto) texto = this.textoEspecial(m); // 💬 v0.143: enquete, contato...
    const anexo = doAnexo(await this.midiaDe(m)), rotulo = rotuloDoAnexo(anexo);
    if (!texto && !rotulo) return; // entradas/saídas de membros, pins etc.
    const from = chatQueFala ? { id: chatQueFala.id, first_name: chatQueFala.title, username: chatQueFala.username } : m.from || {};
    this.chatDoAutor.set(String(from.id), { id: m.chat.id, privado: m.chat.type === 'private' });
    // 🖼️ v0.72: foto já conhecida entra junto; desconhecida é buscada em
    // paralelo (sem atrasar a mensagem) e chega depois via onAvatar
    const avatarPronto = this.avatares.get(String(from.id));
    if (from.id && !chatQueFala && avatarPronto === undefined) this.buscarAvatar(from);
    // ⭐ v0.195 (Labs): estrelas que a pessoa pagou para mandar esta mensagem
    const estrelas = quantia(m.paid_star_count);
    const mimo = estrelas && this.handlers.moeda?.('estrelas') ? presente('estrelas', { quantidade: estrelas }) : null;
    this.handlers.onMessage({
      ...(mimo ? { presente: mimo } : {}),
      platform: 'telegram',
      channel: String(m.chat.title || m.chat.username || m.chat.id),
      id: this.idDe(m),
      author: this.autorDe(from),
      authorId: String(from.id || ''),
      authorLogin: from.username ? '@' + from.username : '',
      authorColor: null,
      avatar: typeof avatarPronto === 'string' ? avatarPronto : null,
      badges: mimo ? ['presente estrelas'] : [],
      ...comMarcas({
        marcas: [
          chatQueFala && String(chatQueFala.id) !== String(m.chat.type === 'channel' ? '' : m.chat.id) && marca('canal'),
          m.forward_origin && !m.is_automatic_forward && marca('encaminhada'),
        ],
        resposta: this.respostaDe(m),
        selos: await this.selosDe(m, chatQueFala),
      }),
      // ✍️ v0.145: o que a pessoa escreveu vai com a formatação dela; o
      // rótulo do anexo é texto simples nosso
      runs: (m.text || m.caption) ? runsDaMensagem(m) : texto ? runsDoTexto(texto) : [{ type: 'text', text: rotulo }],
      ...anexo,
      // para responder e moderar direto do painel
      tgChatId: m.chat.id,
      tgMessageId: m.message_id,
      timestamp: (Number(m.date) || 0) * 1000,
    });
  }

  async loop() {
    while (!this.parado) {
      try {
        const updates = await this.api('getUpdates', {
          offset: this.offset, timeout: 25,
          allowed_updates: ['message', 'channel_post', ...(this.handlers.moderacao?.() ? ['chat_member'] : [])],
        });
        for (const up of updates || []) {
          this.offset = Math.max(this.offset, (up.update_id || 0) + 1);
          const m = up.message || up.channel_post; // v0.195: + o que é publicado num canal
          if (!this.parado && m) await this.processar(m);
          if (!this.parado && up.chat_member) this.verMembro(up.chat_member); // 🔨 v0.197
        }
        if (this.errou) { this.errou = false; this.handlers.onStatus?.('connected', ''); }
      } catch (err) {
        if (this.parado) return;
        // Token inválido = erro de verdade (derruba); resto = tenta de novo
        const texto = String(err.message || err);
        if (/unauthorized|not found/i.test(texto)) {
          this.handlers.onStatus?.('error', 'O Telegram recusou o token do bot — confira no @BotFather.');
          return;
        }
        this.errou = true;
        this.handlers.onStatus?.('connecting', 'Conexão caiu, reconectando...', { motivo: texto.slice(0, 80) });
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }

  async start() {
    if (!this.token) {
      this.handlers.onStatus?.('error', 'Cole o token do bot (o @BotFather entrega ao criar o bot).');
      return;
    }
    try {
      const eu = await this.api('getMe', {});
      this.botUsername = eu?.username || '';
      this.botId = String(eu?.id || '');
      this.handlers.onStatus?.('connected', '');
    } catch (err) {
      if (this.parado) return;
      const texto = String(err.message || err).slice(0, 120);
      if (/unauthorized|not found/i.test(texto)) { this.handlers.onStatus?.('error', 'O Telegram recusou o token do bot — confira no @BotFather.'); return; }
      // 🔁 v0.195: internet fora (o computador acabou de ligar?) passa — insiste sozinho
      this.esperaMs = novaEspera(this.esperaMs);
      this.handlers.onStatus?.('error', `O Telegram não respondeu. Confira a internet deste computador. Nova tentativa sozinha em ${Math.round(this.esperaMs / 1000)}s.`, { insiste: true, motivo: texto });
      setTimeout(() => { if (!this.parado) this.start(); }, this.esperaMs);
      return;
    }
    this.loop();
  }

  stop() { this.parado = true; }

  infoDoAutor(autorId) {
    return this.chatDoAutor.get(String(autorId))
      ?? (this.grupo && !this.grupo.startsWith('@') ? { id: this.grupo, privado: false } : null);
  }

  // 🛡️ Moderação nativa do grupo (o bot precisa ser admin). No chat PRIVADO
  // não existe castigo nativo do Telegram — e nem precisa: o filtro local do
  // OBS Social já segura tudo. Então no privado a gente sai calado.
  async silenciar(autorId, ateSegundos) {
    const alvo = this.infoDoAutor(autorId);
    if (!alvo) throw new Error('ainda não vi mensagem dessa pessoa nesta sessão');
    if (alvo.privado) return;
    await this.api('restrictChatMember', {
      chat_id: alvo.id, user_id: Number(autorId),
      permissions: { can_send_messages: false, can_send_audios: false, can_send_photos: false, can_send_videos: false, can_send_other_messages: false },
      until_date: ateSegundos,
    });
  }

  async banir(autorId) {
    const alvo = this.infoDoAutor(autorId);
    if (!alvo) throw new Error('ainda não vi mensagem dessa pessoa nesta sessão');
    if (alvo.privado) return;
    await this.api('banChatMember', { chat_id: alvo.id, user_id: Number(autorId) });
  }

  async liberar(autorId) {
    const alvo = this.infoDoAutor(autorId);
    if (!alvo || alvo.privado) return;
    try { await this.api('unbanChatMember', { chat_id: alvo.id, user_id: Number(autorId), only_if_banned: true }); } catch {}
    try {
      await this.api('restrictChatMember', {
        chat_id: alvo.id, user_id: Number(autorId),
        permissions: { can_send_messages: true, can_send_audios: true, can_send_photos: true, can_send_videos: true, can_send_other_messages: true, can_add_web_page_previews: true },
      });
    } catch {}
  }

  // 📎 v0.75: envia um arquivo pela Bot API (multipart montado à mão) —
  // respostas com foto/áudio/vídeo/documento
  async apiArquivo(metodo, campos, campoArquivo, arq) {
    const divisa = '----obsSocial' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    const partes = [];
    for (const [k, v] of Object.entries(campos)) {
      partes.push(Buffer.from(`--${divisa}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${String(v)}\r\n`));
    }
    const nome = String(arq.nome || 'arquivo').replace(/["\r\n]/g, '');
    partes.push(Buffer.from(`--${divisa}\r\nContent-Disposition: form-data; name="${campoArquivo}"; filename="${nome}"\r\nContent-Type: ${arq.mime || 'application/octet-stream'}\r\n\r\n`));
    partes.push(arq.buffer, Buffer.from(`\r\n--${divisa}--\r\n`));
    const r = await requisicao(`${this.apiBase}/bot${this.token}/${metodo}`, {
      method: 'POST', body: Buffer.concat(partes), timeoutMs: 120000,
      contentType: 'multipart/form-data; boundary=' + divisa,
    });
    let json;
    try { json = JSON.parse(r.corpo.toString('utf8')); } catch { throw new Error(`resposta estranha do Telegram (HTTP ${r.status})`); }
    if (!json.ok) throw new Error(json.description || `o Telegram recusou ${metodo} (HTTP ${r.status})`);
    return json.result;
  }

  // 📎 v0.75: resposta com arquivo — foto/áudio/vídeo têm método próprio;
  // se o Telegram recusar (foto grande demais etc.), vai como documento
  async responderMidia(chatId, arq, replyTo) {
    const campos = { chat_id: chatId };
    if (replyTo) campos.reply_parameters = JSON.stringify({ message_id: Number(replyTo), allow_sending_without_reply: true });
    const porTipo = { imagem: ['sendPhoto', 'photo'], audio: ['sendAudio', 'audio'], video: ['sendVideo', 'video'] };
    const [metodo, campo] = porTipo[arq.tipo] || ['sendDocument', 'document'];
    try {
      await this.apiArquivo(metodo, campos, campo, arq);
    } catch (err) {
      if (metodo === 'sendDocument') throw err;
      await this.apiArquivo('sendDocument', campos, 'document', arq);
    }
  }

  // 💬 Resposta do apresentador (texto sem limite: dividimos em blocos)
  // ✍️ v0.145: a resposta sai do painel com os marcadores do WhatsApp
  // (*negrito*, _itálico_, ~tachado~, `mono`), que é o que a barra de
  // formatação insere. O WhatsApp entende esses marcadores sozinho; o
  // Telegram não — lá vai HTML, com tudo escapado antes para nada do que foi
  // escrito virar marcação por acidente. Sem formatação, vai texto puro,
  // exatamente como antes.
  async responder(chatId, texto, replyTo) {
    const inteiro = String(texto || '');
    const comFormato = formato.temFormatacao(inteiro);
    for (let i = 0; i < inteiro.length; i += LIMITE_TEXTO_MSG) {
      const pedaco = inteiro.slice(i, i + LIMITE_TEXTO_MSG);
      await this.api('sendMessage', {
        chat_id: chatId,
        text: comFormato ? formato.paraHtmlTelegram(pedaco) : pedaco,
        ...(comFormato ? { parse_mode: 'HTML' } : {}),
        ...(i === 0 && replyTo ? { reply_parameters: { message_id: Number(replyTo), allow_sending_without_reply: true } } : {}),
      });
    }
  }
}

module.exports = { TelegramConnector };
