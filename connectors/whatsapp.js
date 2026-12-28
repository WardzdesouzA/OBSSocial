// Conector de chat do WhatsApp (Labs v0.68) — via gateway Whapi.Cloud.
// ⚠️ IMPORTANTE: o Whapi NÃO é oficial da Meta (é engenharia reversa do
// protocolo). Funciona muito bem — grupos, mídia, respostas — mas existe
// risco real de banimento do número usado. O card do Labs avisa com todas
// as letras: usar um número SECUNDÁRIO dedicado à live, nunca o pessoal.
//
// Como funciona: o streamer cria um canal no Whapi, escaneia o QR com o
// número da live e cola aqui o token. O conector CONSULTA as mensagens por
// polling (GET /messages/list) — sem webhook e sem endereço público, no
// mesmo espírito local dos outros chats do OBS Social. Mídia é baixada do
// gateway e guardada em quarentena local (handlers.salvarMidia).
//
// Moderação: o WhatsApp não tem timeout nativo — o ⏳ castigo vale pelo
// filtro do próprio OBS Social (silenciar aqui é um no-op de propósito).
// O 🚫 banimento tenta também a blacklist do número no gateway (bloqueia a
// pessoa de falar com o número da live), além do filtro local de sempre.
'use strict';

// ✍️ v0.145: os marcadores de formatação do WhatsApp viram estilo de verdade
const formato = require('./formato.js');

const https = require('https');
const http = require('http');
const { GRANDE_DEMAIS, NAO_GUARDOU, tipoDoMime, naoVeio, doAnexo, rotuloDoAnexo } = require('./anexo');
const { novaEspera } = require('./retomada');
const { medirRelogio, horaDaRede } = require('./caminhos');
const { feito, pessoa } = require('./moderacao');
const { marca, resposta, seloAdmin, comMarcas, criarAdmins } = require('./marcas');

const LIMITE_ARQUIVO = 20 * 1024 * 1024; // mesmo teto de mídia do Telegram
const digitosDe = (v) => String(v || '').replace(/@.*$/, '').replace(/:.*$/, '').replace(/\D/g, '');
const LIMITE_TEXTO_MSG = 60000;          // WhatsApp aceita ~65 mil; folga
const JANELA_SOBREPOSICAO_S = 90;        // relê um pouquinho do passado (dedupe pelo id)

function requisicao(urlTexto, { method = 'GET', body = null, token = '', timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(urlTexto); } catch { reject(new Error('endereço inválido')); return; }
    const mod = u.protocol === 'http:' ? http : https;
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`; // 🔒 v0.127.1: sem token, sem cabeçalho
    if (body) headers['Content-Type'] = 'application/json';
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
    req.on('timeout', () => req.destroy(new Error('o WhatsApp (gateway) demorou demais para responder')));
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function runsDoTexto(texto) {
  return formato.runsDoTexto(texto);
}

const EXT_POR_MIME = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm',
  'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'm4a', 'audio/wav': 'wav',
  'application/pdf': 'pdf', 'text/plain': 'txt',
};

class WhatsAppConnector {
  constructor(channel, handlers, options = {}) {
    // O "canal" é o grupo da live: id (…@g.us) ou nome exato do grupo.
    // Vazio = aceitar tudo (conversas diretas E qualquer grupo do número).
    // Conversa DIRETA (privada) entra SEMPRE, como no Telegram.
    this.grupo = String(channel || '').trim().replace(/^\*$/, '');
    this.handlers = handlers || {};
    this.token = String(options.token || '').trim();
    // Nos testes, o gateway pode ser um Whapi de mentira na própria máquina.
    // 🔒 v0.127.1: só pela variável de ambiente (gancho de teste) — nunca
    // pelas opções, que chegam do painel (o token iria para outro servidor)
    this.apiBase = String(process.env.OBS_TESTE_API_BASE || 'https://gate.whapi.cloud').replace(/\/$/, '');
    // Intervalo do polling: piso de 1s; só o gancho de teste passa por baixo
    const intervaloTeste = Number(process.env.OBS_TESTE_INTERVALO_MS) || 0;
    this.intervaloMs = intervaloTeste > 0 ? intervaloTeste : Math.max(1000, Number(options.intervaloMs) || 6000);
    this.parado = false;
    this.vistos = new Map(); // o id da mensagem → { quem escreveu, o nome }
    // 🏷️ v0.198: quem administra cada grupo
    this.admins = criarAdmins(async (grupo) => new Map(((await this.api(`/groups/${encodeURIComponent(grupo)}`))?.participants || [])
      .filter((p) => p && /^(admin|creator)$/.test(p.rank)).map((p) => [digitosDe(p.id), true])));
    // Só mensagens NOVAS interessam: começa do agora (menos a sobreposição) ou,
    // se o programa caiu no meio da live, do último comentário que entrou (v0.195)
    this.desde = null; // decidido no start(), quando o gateway já disse que horas são
    // chat de cada autor (para responder/moderar sem redescobrir)
    this.chatDoAutor = new Map();
    // 🖼️ v0.72: foto de perfil por autor — buscada UMA vez por pessoa.
    // undefined = nunca buscado · string = achada · null = sem foto/privada
    this.avatares = new Map();
    this.avataresPend = new Set();
  }

  async api(caminho, { method = 'GET', body = null, timeoutMs = 25000 } = {}) {
    const r = await requisicao(`${this.apiBase}${caminho}`, { method, body, token: this.token, timeoutMs });
    if (r.status === 401) throw new Error('TOKEN_RECUSADO');
    let json = null;
    try { json = JSON.parse(r.corpo.toString('utf8')); } catch { /* algumas rotas devolvem bytes */ }
    if (r.status < 200 || r.status >= 300) {
      throw new Error((json && (json.error?.message || json.message)) || `o gateway recusou ${caminho} (HTTP ${r.status})`);
    }
    return json;
  }

  // 👥 v0.141: grupo e comunidade são «@g.us», canal é «@newsletter» e lista
  // de transmissão é «@broadcast» — nenhum deles é conversa direta.
  ehPrivado(chatId) { return !/@(g\.us|newsletter|broadcast)$/i.test(String(chatId || '')); }

  aceitaChat(m) {
    const chatId = String(m.chat_id || '');
    if (!chatId) return false;
    // Conversa direta com o número da live entra SEMPRE
    if (this.ehPrivado(chatId)) return true;
    // 👥 v0.141: quem só quer conversa direta desliga isso nas Conexões
    if (this.handlers.aceitaGrupos && this.handlers.aceitaGrupos() === false) return false;
    if (!this.grupo) return true; // sem grupo definido: qualquer grupo do número
    const alvo = this.grupo.toLowerCase();
    return chatId.toLowerCase() === alvo
      || String(m.chat_name || '').trim().toLowerCase() === alvo;
  }

  // Nome para o painel: nome (pushname) > telefone. A máscara no overlay é
  // aplicada pelas telas (pareceTelefone), como sempre.
  autorDe(m) {
    const nome = String(m.from_name || '').trim();
    if (nome) return nome;
    const fone = String(m.phone || m.from || '').replace(/@.*$/, '');
    return fone ? '+' + fone.replace(/^\+/, '') : 'WhatsApp';
  }

  // 📱 v0.190: a @menção chega no texto como «@<número>» (ou «@<lid>» nos
  // grupos novos) — o aplicativo mostra o nome, mas o texto cru traz o número
  // de quem foi mencionado. A lista vem em context.mentions: cada item é o id
  // («5511…@s.whatsapp.net», «…@lid») ou, conforme o modo de dados do gateway,
  // um objeto { id, phone, username }. Só os dígitos (e o nome de usuário)
  // seguem para o servidor, que troca a menção (taparMencoesWa) e descarta a
  // lista antes de gravar ou mandar para qualquer tela
  mencoesDe(m) {
    const lista = m && m.context && Array.isArray(m.context.mentions) ? m.context.mentions : [];
    const out = [];
    for (const item of lista.slice(0, 50)) {
      const obj = item && typeof item === 'object';
      // um grupo da comunidade também pode ser mencionado: não é pessoa
      const grupo = /@g\.us$/i.test(String((obj ? item.id : item) || '').trim());
      const ids = [];
      // o telefone vem primeiro: é ele que o autorDe usa para o nome da pessoa
      for (const v of obj ? [item.phone, item.id] : [item]) {
        const d = digitosDe(v);
        if (d.length >= 5 && !ids.includes(d)) ids.push(d);
      }
      if (!ids.length) continue;
      const nome = obj ? String(item.username || '').trim().replace(/^@+/, '') : '';
      out.push({ ids, ...(nome ? { nome } : {}), ...(grupo ? { grupo: true } : {}) });
    }
    return out;
  }

  // Guarda o arquivo na quarentena local e devolve o endereço dele aqui; sem dar certo, diz o motivo
  async trazer(arquivo, nomeSugerido) {
    if ((arquivo.file_size || 0) > LIMITE_ARQUIVO) throw new Error(GRANDE_DEMAIS);
    if (!arquivo.link && !arquivo.id) throw new Error('a mensagem chegou sem o endereço do arquivo');
    // O gateway costuma mandar o link direto; sem ele, busca pelo id
    const url = arquivo.link
      ? String(arquivo.link)
      : `${this.apiBase}/media/${encodeURIComponent(String(arquivo.id || ''))}`;
    // 🔒 v0.127.1: o Bearer só vai junto quando o arquivo mora no próprio
    // gateway (como em buscarAvatar) — um link externo não pode ver o token
    const token = url.startsWith(this.apiBase + '/') ? this.token : '';
    const r = await requisicao(url, { token, timeoutMs: 60000 });
    if (r.status !== 200) throw new Error(`o servidor respondeu ${r.status}`);
    if (!r.corpo.length) throw new Error('veio vazio');
    if (r.corpo.length > LIMITE_ARQUIVO) throw new Error(GRANDE_DEMAIS);
    const ext = EXT_POR_MIME[String(arquivo.mime_type || '').split(';')[0]]
      || (String(arquivo.file_name || nomeSugerido || '').match(/\.([A-Za-z0-9]{1,8})$/) || [])[1] || 'bin';
    const guardado = this.handlers.salvarMidia?.(r.corpo, ext.toLowerCase(), arquivo.file_name || nomeSugerido);
    if (!guardado) throw new Error(NAO_GUARDOU);
    return guardado;
  }

  // 🖼️ v0.72: foto de perfil do autor pelo gateway (GET /contacts/{id}/profile
  // devolve o campo icon com a URL da foto). Quem esconde a foto fica com as
  // iniciais. A foto é baixada para a quarentena local; quando chega DEPOIS
  // da primeira mensagem, o servidor espalha retroativamente (onAvatar).
  async buscarAvatar(m) {
    const id = String(m.from || m.phone || '').replace(/@.*$/, '').trim();
    if (!id || this.avatares.has(id) || this.avataresPend.has(id)) return;
    this.avataresPend.add(id);
    try {
      const perfil = await this.api(`/contacts/${encodeURIComponent(id)}/profile`);
      const link = String(perfil?.icon_full || perfil?.icon || '');
      let url = null;
      if (/^https?:\/\//.test(link) && typeof this.handlers.salvarMidia === 'function') {
        // O Bearer só vai junto quando a foto mora no próprio gateway
        const token = link.startsWith(this.apiBase + '/') ? this.token : '';
        const r = await requisicao(link, { token, timeoutMs: 30000 });
        if (r.status === 200 && r.corpo.length && r.corpo.length <= LIMITE_ARQUIVO) {
          url = this.handlers.salvarMidia(r.corpo, 'jpg', 'avatar.jpg');
        }
      }
      this.avatares.set(id, url || null);
      if (url) this.handlers.onAvatar?.(String(m.phone || '').replace(/@.*$/, '') || this.autorDe(m), url);
    } catch { this.avatares.set(id, null); } finally { this.avataresPend.delete(id); }
  }

  // O que veio anexado: [o arquivo, o nome para guardar, como as telas o mostram]
  anexoDe(m) {
    const video = m.video || m.short || m.gif; // (`short`: o recado em vídeo, redondo)
    if (m.image) return [m.image, 'foto.jpg', { tipo: 'imagem', nome: m.image.file_name || 'foto' }];
    if (m.sticker) return [m.sticker, 'figurinha.webp', { tipo: 'imagem', nome: 'figurinha' }];
    if (m.voice) return [m.voice, 'voz.ogg', { tipo: 'audio', nome: 'mensagem de voz', duracao: m.voice.seconds }];
    if (m.audio) return [m.audio, m.audio.file_name || 'audio.mp3', { tipo: 'audio', nome: m.audio.file_name || 'áudio', duracao: m.audio.seconds }];
    if (video) return [video, video.file_name || 'video.mp4', { tipo: 'video', nome: video === m.gif ? 'GIF' : video.file_name || 'vídeo', ...(video === m.gif ? { gif: true } : {}), duracao: video.seconds }]; // 🎞️ v0.198
    if (m.document) return [m.document, m.document.file_name || 'arquivo.bin', { tipo: tipoDoMime(m.document.mime_type), nome: m.document.file_name || 'arquivo' }];
    return null;
  }

  // A mídia da mensagem, já baixada para a quarentena local (ou o motivo de não ter vindo)
  async midiaDe(m) {
    const [arquivo, guardarComo, como] = this.anexoDe(m) || [];
    if (!arquivo) return null;
    try {
      return { tipo: como.tipo, url: await this.trazer(arquivo, guardarComo), ...como };
    } catch (err) {
      return naoVeio('WhatsApp', como, err, [m.type || como.tipo, arquivo.mime_type || 'sem mimetype', `${arquivo.file_size || 0}B`, arquivo.link ? 'link' : 'sem link'].join(' · '));
    }
  }

  // 💬 v0.143: os cartões especiais (enquete, contato, evento, produto do
  // catálogo, pedido) que o gateway entrega num bloco com o nome do tipo.
  // Cada gateway nomeia os campos do seu jeito, então aqui se lê o que houver
  // e, no pior caso, o cartão ao menos ANUNCIA o que chegou — em vez de a
  // mensagem sumir sem deixar rastro, que era o que acontecia.
  //
  // ☎️ Regra da casa desde a v0.64: do contato sai só o nome, nunca o número.
  textoEspecial(m) {
    const tipo = String(m.type || '').toLowerCase();
    const corpo = (tipo && m[tipo] && typeof m[tipo] === 'object') ? m[tipo] : {};
    const lista = (v) => (Array.isArray(v) ? v : []).map((o) => String(o?.name || o?.title || o?.text || o || '').trim()).filter(Boolean);
    if (tipo === 'poll' || corpo.options) {
      const pergunta = String(corpo.title || corpo.name || corpo.question || '').trim() || 'sem pergunta';
      const opcoes = lista(corpo.options);
      return `📊 Enquete: ${pergunta}${opcoes.length ? ` — ${opcoes.join(' · ')}` : ''}`;
    }
    if (tipo === 'contact' || tipo === 'contact_list' || tipo === 'contacts') {
      const nomes = lista(corpo.contacts || corpo.list).map((n) => formato.nomeDeContato(n) || 'sem nome');
      const nome = formato.nomeDeContato(corpo.name || corpo.display_name);
      if (nomes.length) return `👤 Contatos: ${nomes.slice(0, 5).join(', ')}${nomes.length > 5 ? ` e mais ${nomes.length - 5}` : ''}`;
      return `👤 Contato: ${nome || 'sem nome'}`;
    }
    if (tipo === 'event') {
      const nome = String(corpo.name || corpo.title || '').trim() || 'sem nome';
      const desc = String(corpo.description || '').trim();
      return `📅 Evento: ${nome}${desc ? ` — ${desc}` : ''}`;
    }
    if (tipo === 'product' || tipo === 'catalog' || tipo === 'order') {
      const nome = String(corpo.title || corpo.name || corpo.order_title || '').trim();
      const preco = String(corpo.price || corpo.total || '').trim();
      const rotulo = tipo === 'order' ? '🧾 Pedido' : '🛍️ Produto';
      return `${rotulo}: ${nome || 'sem título'}${preco ? ` — ${preco}` : ''}`;
    }
    if (tipo === 'live_location') return '📍 Localização ao vivo';
    if (tipo === 'group_invite') return `👥 Convite de grupo${corpo.name ? `: ${String(corpo.name).trim()}` : ''}`;
    // Tipo que este conector ainda não sabe desenhar: anuncia em vez de sumir
    if (tipo && !['text', 'image', 'video', 'audio', 'voice', 'document', 'sticker', 'gif', 'short', 'location', 'system', 'action'].includes(tipo)) {
      return `[mensagem do tipo «${tipo}»]`;
    }
    return '';
  }

  // 🔨 v0.197: apagar, fixar e soltar chegam como uma mensagem do tipo «action». ☎️ Do
  // WhatsApp sai só o nome: sem ele, a tela diz «um administrador», e nunca o número
  verAcao(m) {
    const a = m.action || {};
    const id = String(a.target || '');
    const dela = this.vistos.get(id);
    const em = (Number(m.timestamp) || 0) * 1000;
    const quem = pessoa(m.from_name), alvo = pessoa(dela?.nome);
    if (a.type === 'pin' || a.type === 'unpin') {
      this.handlers.onModeracao?.({ platform: 'whatsapp', feito: feito(a.type === 'pin' ? 'fixou' : 'soltou', { quem, como: 'admin', alvo, em }) });
    } else if (a.type === 'delete' && id && (dela || !m.from_me)) {
      const propria = !!dela && !m.from_me && dela.autor === String(m.from || m.phone || '').trim();
      this.handlers.onRemove?.({
        platform: 'whatsapp', ids: ['wa-' + id.replace(/[^A-Za-z0-9._-]/g, '')],
        feito: feito('apagou', { quem: propria ? null : quem, como: propria ? 'propria' : dela ? 'admin' : 'duvida', alvo, em }),
      });
    }
  }

  // 🏷️ v0.198 — A quem a mensagem responde e se foi encaminhada. Só cita o que também passou por
  // aqui: nada de antes da live, nem o que o próprio número da live escreveu
  doContexto(m) {
    const c = m.context;
    if (!c || typeof c !== 'object') return {};
    const vezes = Number(c.forwarding_score) || 0;
    const out = { marcas: [(c.forwarded === true || vezes > 0) && marca('encaminhada', { muitas: vezes >= 5 })] };
    const dela = this.vistos.get(String(c.quoted_id || ''));
    if (dela) {
      const q = c.quoted_content && typeof c.quoted_content === 'object' ? c.quoted_content : {};
      const anexo = { image: 'imagem', gif: 'gif', video: 'video', short: 'video', audio: 'audio', voice: 'audio', sticker: 'figurinha', document: 'arquivo' }[c.quoted_type];
      out.resposta = resposta({ id: 'wa-' + String(c.quoted_id).replace(/[^A-Za-z0-9._-]/g, ''), para: dela.nome, login: dela.autor, texto: q.body || q.caption, anexo });
    }
    return out;
  }

  async processar(m) {
    const acao = m?.type === 'action';
    if (!m || !m.id || (m.from_me && !acao)) return;
    if (this.vistos.has(m.id)) return;
    this.vistos.set(m.id, { autor: String(m.from || m.phone || '').trim(), nome: String(m.from_name || '').trim() });
    if (this.vistos.size > 2000) {
      for (const v of this.vistos.keys()) { this.vistos.delete(v); if (this.vistos.size <= 1500) break; }
    }
    if (!this.aceitaChat(m)) return;
    if (acao) { this.verAcao(m); return; }
    // 🔒 v0.179: o texto recebido tem o mesmo teto do texto enviado
    let texto = String(
      m.text?.body
      || m.image?.caption || m.video?.caption || m.gif?.caption || m.document?.caption
      || '',
    ).slice(0, LIMITE_TEXTO_MSG);
    // 📍 v0.70: localização vira texto no cartão
    if (!texto && m.location && Number.isFinite(Number(m.location.latitude))) {
      const partes = [m.location.name, m.location.address].filter(Boolean);
      const coords = `${Number(m.location.latitude).toFixed(5)}, ${Number(m.location.longitude).toFixed(5)}`;
      texto = '📍 ' + (partes.length ? partes.join(' — ') + ` (${coords})` : `Localização: ${coords}`);
    }
    if (!texto) texto = this.textoEspecial(m); // 💬 v0.143
    const anexo = doAnexo(await this.midiaDe(m)), rotulo = rotuloDoAnexo(anexo);
    if (!texto && !rotulo) return; // avisos de sistema do próprio WhatsApp
    const autorId = String(m.from || m.phone || '').trim();
    if (autorId) this.chatDoAutor.set(autorId, { id: m.chat_id, privado: this.ehPrivado(m.chat_id) });
    // 🖼️ v0.72: foto já conhecida entra junto; desconhecida é buscada em
    // paralelo (sem atrasar a mensagem) e chega depois via onAvatar
    const avatarPronto = this.avatares.get(autorId.replace(/@.*$/, ''));
    if (avatarPronto === undefined) this.buscarAvatar(m);
    const mencoes = this.mencoesDe(m);
    const grupo = String(m.chat_id || '');
    this.handlers.onMessage({
      platform: 'whatsapp',
      channel: String(m.chat_name || m.chat_id || ''),
      id: 'wa-' + String(m.id).replace(/[^A-Za-z0-9._-]/g, ''),
      author: this.autorDe(m),
      authorId: autorId,
      authorLogin: String(m.phone || '').replace(/@.*$/, ''),
      authorColor: null,
      avatar: typeof avatarPronto === 'string' ? avatarPronto : null,
      badges: [],
      ...comMarcas({ ...this.doContexto(m), selos: [grupo.endsWith('@g.us') && await this.admins.de(grupo, digitosDe(m.from)) && seloAdmin('whatsapp')] }),
      runs: texto ? runsDoTexto(texto) : [{ type: 'text', text: rotulo }],
      ...anexo,
      // 📱 v0.190: quem foi mencionado — o servidor usa e descarta (não grava)
      ...(mencoes.length ? { mencoes } : {}),
      // para responder e moderar direto do painel
      waChatId: m.chat_id,
      waMessageId: m.id,
      timestamp: (Number(m.timestamp) || 0) * 1000,
    });
  }

  async loop() {
    while (!this.parado) {
      try {
        // (v0.195: depois de uma queda pode haver mais de uma página)
        const mensagens = [];
        const juntas = new Set();
        for (let pulo = 0; pulo < 2000 && !this.parado; pulo += 100) {
          const lista = await this.api(`/messages/list?count=100&time_from=${this.desde}${pulo ? `&offset=${pulo}` : ''}`);
          const pagina = Array.isArray(lista?.messages) ? lista.messages : [];
          const novas = pagina.filter((m) => m && !juntas.has(m.id));
          for (const m of novas) { juntas.add(m.id); mensagens.push(m); }
          if (pagina.length < 100 || !novas.length) break;
        }
        // A lista vem do mais novo para o mais velho: processa em ordem real
        mensagens.sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
        let maisNova = this.desde;
        for (const m of mensagens) {
          maisNova = Math.max(maisNova, Number(m.timestamp) || 0);
          if (!this.parado) await this.processar(m);
        }
        // Avança com sobreposição: repetidas caem no dedupe por id
        this.desde = Math.max(this.desde, maisNova - JANELA_SOBREPOSICAO_S);
        if (!this.parado) this.handlers.falta?.(Infinity);
        if (this.errou) { this.errou = false; this.handlers.onStatus?.('connected', ''); }
      } catch (err) {
        if (this.parado) return;
        const texto = String(err.message || err);
        if (texto === 'TOKEN_RECUSADO') {
          this.handlers.onStatus?.('error', 'O gateway recusou o token — confira o token do canal no painel do Whapi.');
          return;
        }
        this.errou = true;
        this.handlers.onStatus?.('connecting', 'Conexão caiu, reconectando...', { motivo: texto.slice(0, 80) });
      }
      // Polling educado: uma consulta a cada poucos segundos
      await new Promise((r) => setTimeout(r, this.intervaloMs));
    }
  }

  async start() {
    if (!this.token) {
      this.handlers.onStatus?.('error', 'Cole o token do canal do Whapi (o painel do Whapi entrega ao criar o canal).');
      return;
    }
    try {
      await this.api('/health?wakeup=true');
      this.desde = Math.floor(Math.min(horaDaRede(), this.handlers.desde ? this.handlers.desde() : Infinity) / 1000) - 5;
      this.handlers.falta?.(this.desde * 1000); // 🛟 v0.195: até a primeira leitura dar certo
      this.handlers.onStatus?.('connected', '');
    } catch (err) {
      if (this.parado) return;
      const texto = String(err.message || err);
      if (texto === 'TOKEN_RECUSADO') { this.handlers.onStatus?.('error', 'O gateway recusou o token — confira o token do canal no painel do Whapi.'); return; }
      // 🔁 v0.195: internet fora (o computador acabou de ligar?) passa — insiste sozinho
      this.esperaMs = novaEspera(this.esperaMs);
      this.handlers.onStatus?.('error', `O gateway do WhatsApp não respondeu. Confira a internet deste computador. Nova tentativa sozinha em ${Math.round(this.esperaMs / 1000)}s.`, { insiste: true, motivo: texto.slice(0, 120) });
      setTimeout(() => { if (!this.parado) this.start(); }, this.esperaMs);
      return;
    }
    this.loop();
  }

  stop() { this.parado = true; }

  infoDoAutor(autorId) { return this.chatDoAutor.get(String(autorId)) ?? null; }

  // ⏳ Timeout: o WhatsApp não tem castigo nativo com prazo — o filtro local
  // do OBS Social já segura tudo, então aqui é um silêncio de propósito
  // (sem tentativa falha e sem aviso de erro no painel).
  async silenciar() { /* filtro local resolve */ }

  // 🚫 Banimento: além do filtro local, coloca o número na blacklist do
  // gateway (a pessoa não consegue mais falar com o número da live).
  async banir(autorId) {
    const id = String(autorId || '').trim();
    if (!id) return;
    await this.api(`/blacklist/${encodeURIComponent(id)}`, { method: 'PUT' });
  }

  async liberar(autorId) {
    const id = String(autorId || '').trim();
    if (!id) return;
    try { await this.api(`/blacklist/${encodeURIComponent(id)}`, { method: 'DELETE' }); } catch {}
  }

  // 📎 v0.75: resposta com arquivo — o gateway aceita a mídia em base64
  // (foto/áudio/vídeo têm rota própria; o resto vai como documento)
  async responderMidia(chatId, arq) {
    const rota = { imagem: '/messages/image', audio: '/messages/audio', video: '/messages/video' }[arq.tipo] || '/messages/document';
    const nome = String(arq.nome || 'arquivo').replace(/[^\w.\- À-ÿ]+/g, '_');
    const media = `data:${arq.mime || 'application/octet-stream'};name=${encodeURIComponent(nome)};base64,${arq.buffer.toString('base64')}`;
    await this.api(rota, { method: 'POST', body: { to: String(chatId), media }, timeoutMs: 120000 });
  }

  // 💬 Resposta do apresentador (texto sem limite: dividimos em blocos).
  // A primeira parte vai citando a mensagem original (quoted), quando o id
  // tem a cara que o gateway aceita.
  async responder(chatId, texto, replyTo) {
    const inteiro = String(texto || '');
    const quoted = /^[A-Za-z0-9._-]{4,120}$/.test(String(replyTo || '')) ? String(replyTo) : null;
    for (let i = 0; i < inteiro.length; i += LIMITE_TEXTO_MSG) {
      await this.api('/messages/text', {
        method: 'POST',
        body: {
          to: String(chatId),
          body: inteiro.slice(i, i + LIMITE_TEXTO_MSG),
          ...(i === 0 && quoted ? { quoted } : {}),
        },
      });
    }
  }
}

module.exports = { WhatsAppConnector };
