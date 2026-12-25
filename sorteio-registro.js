// 📜 v0.194 — Registro dos sorteios: quem participou e o pódio de cada rodada.
//
// Um arquivo por dia de live em data/sorteios/ (sorteio-AAAA-MM-DD.jsonl), separado do
// log do chat: apagar os comentários não apaga os sorteios.
//
// · só acrescenta: nenhuma linha é reescrita;
// · cada linha leva o resumo (SHA-256) da linha de cima. Mudar, tirar ou trocar uma de
//   lugar quebra a corrente, e a conferência diz qual;
// · a lista fica na ordem do sorteio, com as fichas de cada um e o bilhete sorteado:
//   dá para refazer a conta e chegar ao mesmo pódio;
// · cada linha vai também para a cópia automática, na pasta dos backups; o dia que ficou para
//   trás (a pasta sumiu, mudou, ou o programa fechou no meio) vai assim que der;
// · telefone não entra: quem chega já vem com o nome tapado e um código no lugar do número
//   (quem chama é que prepara a lista).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const RE_ARQUIVO = /^sorteio-(\d{4}-\d{2}-\d{2})\.jsonl$/;
const RE_LINHA = /^(\{.*),"hash":"([0-9a-f]{64})"\}$/s; // (o «s»: U+2028 num nome não é fim de linha)
const PASTA_DA_COPIA = 'copia-automatica';
const nomeDoArquivo = (dia) => `sorteio-${dia}.jsonl`;
const resumir = (texto) => crypto.createHash('sha256').update(texto).digest('hex');
// o código da rodada: o começo do resumo da linha dela (64 bits: com menos, um computador
// forte acharia outra lista com o mesmo código)
const codigoDe = (hash) => hash.slice(0, 16).match(/.{4}/g).join('-');
// duas trocas no mesmo segundo não ficam com o mesmo nome (a segunda apagaria a primeira)
const nomeLivre = (existem, base) => { let nome = `${base}.jsonl`; for (let i = 2; existem.includes(nome); i++) nome = `${base}-${i}.jsonl`; return nome; };
const p2 = (n) => String(n).padStart(2, '0');
const diaDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const marcaDe = (ms) => { const d = new Date(ms); return `${diaDe(ms)}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}`; };

// ---------- os bilhetes ----------
// Cada ficha é um bilhete, numerado na ordem da lista. Quem já ganhou sai da conta do
// próximo lugar. Ficha quebrada (1,5) vale em milésimos: a escala fica gravada.
function bilhetesDe(fichas, escala) { return fichas.map((f) => Math.max(1, Math.round(f * escala))); }
function donoDoBilhete(bilhetes, fora, numero) {
  let resta = numero;
  for (let i = 0; i < bilhetes.length; i++) {
    if (fora.has(i)) continue;
    if (resta <= bilhetes[i]) return i;
    resta -= bilhetes[i];
  }
  return -1;
}
// → { escala, podio: [{ i: lugar na lista, bilhete, de: quantos bilhetes havia na vez }] }
function sortear(fichas, quantos, acaso = (n) => crypto.randomInt(n)) {
  const escala = fichas.every((f) => Number.isInteger(f)) ? 1 : 1000;
  const bilhetes = bilhetesDe(fichas, escala), fora = new Set(), podio = [];
  let de = bilhetes.reduce((s, n) => s + n, 0);
  while (podio.length < quantos && fora.size < bilhetes.length) {
    const bilhete = acaso(de) + 1, i = donoDoBilhete(bilhetes, fora, bilhete);
    podio.push({ i, bilhete, de });
    fora.add(i);
    de -= bilhetes[i];
  }
  return { escala, podio };
}
// do bilhete tal ao tal, para cada um da lista (sem os que já saíram)
function faixas(bilhetes, fora = new Set()) {
  let ate = 0;
  return bilhetes.map((n, i) => { if (fora.has(i)) return null; const de = ate + 1; ate += n; return [de, ate]; });
}

// ---------- uma linha ----------
function fecharLinha(dados, anterior) {
  const corpo = JSON.stringify({ ...dados, anterior }).slice(0, -1);
  const hash = resumir(corpo);
  return { hash, texto: `${corpo},"hash":"${hash}"}` };
}
function abrirLinha(texto) {
  const m = RE_LINHA.exec(texto);
  if (!m) return null;
  try {
    const dados = JSON.parse(texto);
    return dados && typeof dados === 'object' && typeof dados.t === 'string' ? { dados, inteira: resumir(m[1]) === m[2], hash: m[2] } : null;
  } catch { return null; }
}

// A conta da rodada, refeita a partir da lista e dos bilhetes gravados
function contaConfere(r) {
  const lista = Array.isArray(r.lista) ? r.lista : null, podio = Array.isArray(r.podio) ? r.podio : null;
  if (!lista || !podio || r.pessoas !== lista.length) return false;
  const bilhetes = bilhetesDe(lista.map((p) => Number(p && p.fichas) || 0), Number(r.escala) || 1), fora = new Set();
  let de = bilhetes.reduce((s, n) => s + n, 0);
  for (const x of podio) {
    if (!x || x.de !== de || donoDoBilhete(bilhetes, fora, x.bilhete) !== x.i) return false;
    fora.add(x.i);
    de -= bilhetes[x.i];
  }
  return true;
}

// Nível a nível, sem «recursive»: num pseudo-sistema de arquivos ele entra em laço infinito
async function criarPasta(destino) {
  const faltam = [];
  let alvo = path.resolve(destino);
  for (let i = 0; i < 64; i++) {
    try { await fs.promises.stat(alvo); break; } catch { faltam.unshift(alvo); }
    const pai = path.dirname(alvo);
    if (pai === alvo) break;
    alvo = pai;
  }
  for (const p of faltam) { try { await fs.promises.mkdir(p); } catch (err) { if (err.code !== 'EEXIST') throw err; } }
}

// ---------- o registro ----------
// pasta: data/sorteios · backup(): a pasta dos backups deste item (ou uma promessa dela)
// qualPasta(): a pasta que a pessoa escolheu, sem ir ao disco (para saber que ela trocou)
// avisar(oque, erro): 'gravar' ou 'copia', uma vez de cada; erro null = voltou a dar certo
function criarRegistroSorteios({ pasta, backup, qualPasta = () => '', avisar = () => {}, agora = Date.now, tentarDeNovoMs = 60000, esperaMs = 3000, prazoMs = 30000 }) {
  const pontas = new Map(); // dia → { hash, n, codigos, bytes, cortada }: onde a próxima linha se prende
  const falhou = new Set();
  const arquivo = (dia) => path.join(pasta, nomeDoArquivo(dia));
  const deuCerto = (oque) => { if (falhou.delete(oque)) avisar(oque, null); };
  const deuErrado = (oque, err) => { if (!falhou.has(oque)) { falhou.add(oque); avisar(oque, err); } };
  const doDia = (dir) => { try { return fs.readdirSync(dir).filter((f) => RE_ARQUIVO.test(f)).sort(); } catch { return []; } };
  const tamanho = (p) => { try { return fs.statSync(p).size; } catch { return 0; } };

  function ponta(dia) {
    const bytes = tamanho(arquivo(dia)), tem = pontas.get(dia);
    if (tem && tem.bytes === bytes) return tem;
    const nova = { hash: '', n: 0, codigos: new Map(), bytes, cortada: false };
    if (bytes) {
      const texto = fs.readFileSync(arquivo(dia), 'utf8');
      nova.cortada = !texto.endsWith('\n'); // (o computador desligou no meio da gravação)
      for (const linha of texto.split('\n')) {
        const l = linha && abrirLinha(linha);
        if (!l) continue;
        nova.hash = l.hash;
        if (l.dados.t === 'rodada') { nova.n = Math.max(nova.n, Number(l.dados.n) || 0); nova.codigos.set(l.dados.n, codigoDe(l.hash)); }
      }
    }
    pontas.clear(); // (só o dia em uso fica na memória)
    pontas.set(dia, nova);
    return nova;
  }

  function acrescentar(dia, montar) {
    try {
      const p = ponta(dia), dados = montar(p);
      if (!dados) return null;
      const l = fecharLinha(dados, p.hash), texto = `${p.cortada ? '\n' : ''}${l.texto}\n`;
      fs.mkdirSync(pasta, { recursive: true });
      fs.appendFileSync(arquivo(dia), texto, { mode: 0o600 });
      Object.assign(p, { hash: l.hash, cortada: false, bytes: p.bytes + Buffer.byteLength(texto) });
      if (dados.t === 'rodada') { p.n = dados.n; p.codigos.set(dados.n, codigoDe(l.hash)); }
      deuCerto('gravar');
      copiarDia(dia);
      return { dados, hash: l.hash };
    } catch (err) {
      pontas.delete(dia);
      deuErrado('gravar', err);
      return null;
    }
  }

  // ---------- a cópia automática ----------
  // Anda atrás do registro. Tudo o que mexe na pasta dos backups passa por uma fila, uma coisa de
  // cada vez e fora da linha principal: um disco lento não segura a live. Se a pasta para de
  // responder, sai o aviso; e quando a pessoa escolhe outra, começa outra fila. A de antes fica
  // para trás, uma só: cada leitura presa ocupa um dos quatro lugares do Node para falar com o disco.
  const novaFila = () => ({ fim: Promise.resolve(), parou: null, completa: null, presa: false });
  let fila = novaFila(), deixada = false;
  let relogio = null; // a próxima vez que os dias que faltam vão para a cópia
  function filaDeAgora() {
    if (fila.parou !== null && fila.parou !== qualPasta() && !deixada) {
      deixada = true;
      fila.fim.then(() => { deixada = false; });
      fila = novaFila();
    }
    return fila;
  }
  // andou(): mais um arquivo foi, e o prazo recomeça
  function naFila(faz, esta = filaDeAgora()) {
    const feito = esta.fim.then(async () => {
      if (esta !== fila) throw new Error('a pasta dos backups é outra');
      const qual = qualPasta();
      let prazo = null;
      const andou = () => { clearTimeout(prazo); prazo = setTimeout(naoRespondeu, prazoMs, esta, qual); if (prazo.unref) prazo.unref(); };
      andou();
      try { return await faz(andou, esta); } finally { clearTimeout(prazo); esta.parou = null; }
    });
    esta.fim = feito.then(() => {}, () => {});
    return { esta, feito };
  }
  function naoRespondeu(esta, qual) {
    if (esta !== fila) return;
    esta.parou = qual;
    deuErrado('copia', Object.assign(new Error('a pasta dos backups não respondeu'), { code: 'nao-respondeu' }));
    if (!relogio) completarDaqui(tentarDeNovoMs);
  }
  const pastaDaCopia = async () => path.join(await backup(), PASTA_DA_COPIA);
  const lerSeHouver = async (p) => { try { return await fs.promises.readFile(p); } catch (err) { if (err.code === 'ENOENT') return null; throw err; } };
  const comecaCom = (inteiro, comeco) => comeco.length <= inteiro.length && inteiro.subarray(0, comeco.length).equals(comeco);
  // a hora da última linha inteira (0 = nenhuma dá para ler)
  function ultimaHora(bytes) {
    const linhas = bytes.toString('utf8').split('\n');
    for (let i = linhas.length - 1; i >= 0; i--) {
      const l = linhas[i] ? abrirLinha(linhas[i]) : null;
      if (l && l.inteira) return Number(l.dados.em) || 0;
    }
    return 0;
  }
  // O mesmo tamanho e o mesmo fim: a última linha leva o resumo de todas as de cima
  async function fimDe(p) {
    const f = await fs.promises.open(p, 'r');
    try {
      const { size } = await f.stat(), fim = Buffer.alloc(Math.min(size, 256));
      if (size) await f.read(fim, 0, fim.length, size - fim.length);
      return { size, fim };
    } finally { await f.close(); }
  }
  async function terminamIgual(a, b) {
    try { const x = await fimDe(a), y = await fimDe(b); return x.size === y.size && x.fim.equals(y.fim); } catch { return false; }
  }

  // Escreve o que falta no lugar certo, e não «no fim»: uma escrita que ficou presa e só agora saiu
  // pode ter levado as mesmas linhas, e elas não podem aparecer repetidas
  async function continuar(alvo, inteiro, desde) {
    const f = await fs.promises.open(alvo, 'r+');
    try {
      let de = Math.min(desde, (await f.stat()).size);
      while (de < inteiro.length) de += (await f.write(inteiro, de, inteiro.length - de, de)).bytesWritten;
    } finally { await f.close(); }
  }

  // A cópia conta outra história? Se o registro seguiu em frente (foi apagado e recomeçou, por
  // exemplo), ela muda de nome, sem se perder, e começa outra. Se não há rodada mais nova do que
  // as dela, alguém pode ter mexido no registro: fica como está, e a conferência mostra.
  async function copiar(dia, dir, temRodadaNova, esta) {
    const novo = await lerSeHouver(arquivo(dia)), alvo = path.join(dir, nomeDoArquivo(dia));
    if (!novo) return; // (o registro foi apagado enquanto esperava a vez)
    let velho = await lerSeHouver(alvo);
    if (esta !== fila) throw new Error('a pasta dos backups é outra'); // (a leitura demorou, e outra fila já cuida disto)
    if (velho && !comecaCom(novo, velho)) {
      if (!temRodadaNova && ultimaHora(novo) <= ultimaHora(velho)) return;
      await fs.promises.rename(alvo, path.join(dir, nomeLivre(await fs.promises.readdir(dir), `sorteio-${dia}.outra-${marcaDe(agora())}`)));
      velho = null;
    }
    if (!velho) await fs.promises.writeFile(alvo, novo, { mode: 0o600 });
    else if (velho.length < novo.length) await continuar(alvo, novo, velho.length);
  }
  async function copiarOsQueFaltam(dir, andou, esta) {
    let erro = null;
    for (const dia of dias()) {
      andou();
      try {
        if (!await terminamIgual(arquivo(dia), path.join(dir, nomeDoArquivo(dia)))) await copiar(dia, dir, false, esta);
      } catch (err) { erro = erro || err; }
    }
    if (erro) throw erro;
    esta.completa = dir;
  }
  // (o aviso de falha só sai quando não falta mais nenhum dia)
  const copiou = ({ esta, feito }) => feito.then(() => { if (esta === fila) deuCerto('copia'); }, (err) => {
    if (esta !== fila) return; // (ficou para trás: quem cuida é a fila nova)
    esta.completa = null;
    deuErrado('copia', err);
    if (!relogio) completarDaqui(tentarDeNovoMs);
  });
  const copiarDia = (dia) => copiou(naFila(async (andou, esta) => {
    const dir = await pastaDaCopia();
    await criarPasta(dir);
    await copiar(dia, dir, true, esta);
    // A primeira cópia nesta pasta, ou a pasta foi esvaziada: os outros dias vão junto
    const la = new Set(await fs.promises.readdir(dir));
    if (esta.completa !== dir || dias().some((d) => !la.has(nomeDoArquivo(d)))) await copiarOsQueFaltam(dir, andou, esta);
  }));
  const completar = () => copiou(naFila(async (andou, esta) => {
    if (!dias().length) return;
    const dir = await pastaDaCopia();
    await criarPasta(dir);
    await copiarOsQueFaltam(dir, andou, esta);
  }));
  function completarDaqui(ms) {
    clearTimeout(relogio);
    relogio = setTimeout(() => {
      relogio = null;
      if (filaDeAgora().parou === null) completar();
      else completarDaqui(tentarDeNovoMs); // (a mesma pasta, ainda presa: o que espera por ela vai quando ela voltar)
    }, ms);
    if (relogio.unref) relogio.unref();
  }

  // O registro do dia e a cópia dele, lado a lado: 'igual' · 'atras' (a cópia ainda não tem
  // tudo) · 'na-frente' (falta linha no registro) · 'outra' · 'sem' (não há cópia deste dia)
  async function comparar(dia) {
    const dir = await pastaDaCopia(), copia = await lerSeHouver(path.join(dir, nomeDoArquivo(dia)));
    const registro = await lerSeHouver(arquivo(dia)) || Buffer.alloc(0);
    return {
      copia: !copia ? 'sem' : copia.equals(registro) ? 'igual' : comecaCom(registro, copia) ? 'atras' : comecaCom(copia, registro) ? 'na-frente' : 'outra',
      naCopia: await guardados(dir, dia, 'outra'),
    };
  }
  // Entra na fila atrás das cópias que estão a caminho, mas não espera para sempre: 'nao-leu'
  async function conferirCopia(dia) {
    const NAO_LEU = { copia: 'nao-leu', naCopia: 0 }, esta = filaDeAgora();
    if (esta.presa) return NAO_LEU; // (uma conferência que não voltou: não põe outra atrás dela)
    let prazo;
    const feita = naFila(() => comparar(dia), esta).feito.catch(() => NAO_LEU);
    const r = await Promise.race([feita, new Promise((ok) => { prazo = setTimeout(ok, esperaMs, null); })]);
    clearTimeout(prazo);
    if (r) return r;
    esta.presa = true;
    feita.then(() => { esta.presa = false; });
    return NAO_LEU;
  }

  // ---------- gravar ----------
  // rodada({ em, por, versao, regras, zerada, fora, escala, podio: [{ i, bilhete, de, foto }],
  //   lista: [{ nome, rede, id, nivel, membro, fichas, entrou, teste }] }) → { dia, n, codigo } ou null
  function rodada(r) {
    const dia = diaDe(r.em);
    const feita = acrescentar(dia, (p) => ({
      t: 'rodada', n: p.n + 1, em: r.em, por: r.por, versao: r.versao, regras: r.regras, ...(r.zerada ? { zerada: r.zerada } : {}),
      pessoas: r.lista.length, fora: r.fora || 0, escala: r.escala,
      podio: r.podio.map((x) => ({ i: x.i, bilhete: x.bilhete, de: x.de, ...(x.foto ? { foto: x.foto } : {}) })), lista: r.lista,
    }));
    return feita ? { dia, n: feita.dados.n, codigo: codigoDe(feita.hash) } : null;
  }
  // o que aconteceu depois com alguém do pódio: { t: 'resposta', lugar, texto } ou { t: 'expirou', lugar }
  function depois(qual, evento) {
    // (o registro pode ter sido apagado ou trocado no meio da rodada: aí não há a que prender)
    return !!qual && qual.n > 0 && !!acrescentar(qual.dia, (p) => (p.codigos.get(qual.n) === qual.codigo ? { ...evento, n: qual.n, em: agora() } : null));
  }

  // ---------- ler ----------
  async function textoDoDia(dia) {
    if (!RE_DIA.test(dia)) return null;
    try { return await fs.promises.readFile(arquivo(dia), 'utf8'); } catch { return null; }
  }
  const pessoa = (p) => ({ author: String(p.nome || ''), platform: String(p.rede || ''), id: String(p.id || ''), subTier: p.nivel || null, memberLevel: p.membro || null, fichas: Number(p.fichas) || 0, entrou: Number(p.entrou) || 0, ...(p.teste ? { teste: true } : {}) });

  // quantos registros deste dia já foram trocados, numa pasta
  const guardados = async (dir, dia, marca) => { try { return (await fs.promises.readdir(dir)).filter((f) => f.startsWith(`sorteio-${dia}.${marca}-`)).length; } catch { return 0; } };

  // As rodadas do dia (sem a lista de quem participou, que vai à parte) e a conferência
  async function lerDia(dia) {
    const tudo = await textoDoDia(dia), rodadas = [], problemas = [];
    let anterior = '', lidas = 0;
    (tudo || '').split('\n').forEach((texto, i) => {
      if (!texto) return;
      lidas += 1;
      const l = abrirLinha(texto);
      if (!l) { problemas.push({ linha: i + 1, tipo: 'ilegivel' }); return; }
      const d = l.dados;
      if (!l.inteira) problemas.push({ linha: i + 1, tipo: 'mexida', n: Number(d.n) || 0 });
      else if (d.anterior !== anterior) problemas.push({ linha: i + 1, tipo: 'fora-do-lugar', n: Number(d.n) || 0 });
      anterior = l.hash;
      if (d.t === 'rodada') {
        const lista = Array.isArray(d.lista) ? d.lista : [], bilhetes = bilhetesDe(lista.map((p) => Number(p && p.fichas) || 0), Number(d.escala) || 1), fora = new Set();
        const confere = contaConfere(d);
        if (!confere) problemas.push({ linha: i + 1, tipo: 'podio', n: Number(d.n) || 0 });
        const podio = (Array.isArray(d.podio) ? d.podio : []).filter((x) => x && lista[x.i]).map((x) => {
          const f = faixas(bilhetes, fora)[x.i];
          fora.add(x.i);
          return { ...pessoa(lista[x.i]), avatar: typeof x.foto === 'string' ? x.foto : null, bilhete: x.bilhete, total: x.de, de: f ? f[0] : 0, ate: f ? f[1] : 0, resposta: null, expirou: null };
        });
        rodadas.push({ n: Number(d.n) || 0, codigo: codigoDe(l.hash), em: Number(d.em) || 0, por: String(d.por || ''), versao: String(d.versao || ''), regras: d.regras || {}, zerada: d.zerada || null, escala: Number(d.escala) || 1,
          pessoas: lista.length, fichas: lista.reduce((s, p) => s + (Number(p && p.fichas) || 0), 0), fora: Number(d.fora) || 0, podio, confere });
      } else {
        const r = rodadas.find((x) => x.n === d.n), quem = r && r.podio[d.lugar];
        if (quem && d.t === 'resposta') quem.resposta = { texto: String(d.texto || ''), em: Number(d.em) || 0 };
        else if (quem && d.t === 'expirou') quem.expirou = Number(d.em) || 0;
      }
    });
    let c = { copia: 'sem', naCopia: 0 }, aqui = 0;
    if (RE_DIA.test(dia)) {
      c = await conferirCopia(dia);
      if (c.copia === 'atras') c = await conferirCopia(dia); // (entrou uma linha no meio da leitura: a cópia dela vem logo atrás)
      aqui = await guardados(pasta, dia, 'antes');
    }
    return { rodadas, conferencia: { linhas: lidas, problemas: problemas.slice(0, 50), copia: c.copia, outros: { naCopia: c.naCopia, aqui } } };
  }
  // Quem participou de uma rodada, com os bilhetes de cada um
  async function lerLista(dia, n) {
    for (const texto of (await textoDoDia(dia) || '').split('\n')) {
      const l = texto.includes('"t":"rodada"') ? abrirLinha(texto) : null;
      if (!l || l.dados.t !== 'rodada' || l.dados.n !== n) continue;
      const lista = Array.isArray(l.dados.lista) ? l.dados.lista : [];
      const f = faixas(bilhetesDe(lista.map((p) => Number(p && p.fichas) || 0), Number(l.dados.escala) || 1));
      return lista.map((p, i) => ({ ...pessoa(p || {}), de: f[i][0], ate: f[i][1] }));
    }
    return null;
  }
  const dias = () => doDia(pasta).map((f) => RE_ARQUIVO.exec(f)[1]);
  const guardado = () => { const l = doDia(pasta); return { dias: l.length, bytes: l.reduce((s, f) => s + tamanho(path.join(pasta, f)), 0) }; };

  // ---------- backup, restauração e limpeza ----------
  const assinatura = () => doDia(pasta).map((f) => `${f}:${tamanho(path.join(pasta, f))}`).join('|');
  function copiarPara(destino) {
    const l = doDia(pasta);
    for (const f of l) fs.copyFileSync(path.join(pasta, f), path.join(destino, f));
    return l.length > 0;
  }
  // Só entra o que falta: se o registro daqui já tem tudo o que o backup tem, fica o
  // daqui. Se os dois contam histórias diferentes, o daqui muda de nome antes da troca.
  function restaurar(origem) {
    fs.mkdirSync(pasta, { recursive: true });
    for (const f of doDia(origem)) {
      const alvo = path.join(pasta, f), novo = fs.readFileSync(path.join(origem, f));
      let atual = null;
      try { atual = fs.readFileSync(alvo); } catch { /* o dia não existe aqui */ }
      if (atual && atual.length >= novo.length && atual.subarray(0, novo.length).equals(novo)) continue;
      if (atual && !novo.subarray(0, atual.length).equals(atual)) fs.renameSync(alvo, path.join(pasta, nomeLivre(fs.readdirSync(pasta), f.replace(/\.jsonl$/, `.antes-${marcaDe(agora())}`))));
      fs.writeFileSync(alvo, novo, { mode: 0o600 });
      copiarDia(RE_ARQUIVO.exec(f)[1]); // (a cópia automática acompanha o que voltou)
    }
    pontas.clear();
  }
  function apagar() {
    try { for (const f of fs.readdirSync(pasta)) if (/^sorteio-.*\.jsonl$/.test(f)) { try { fs.unlinkSync(path.join(pasta, f)); } catch { /* em uso */ } } } catch { /* nunca houve sorteio */ }
    pontas.clear();
  }
  // (na pasta dos backups deste item, que quem chama já conferiu)
  const temCopia = (pastaDoBackup) => doDia(path.join(pastaDoBackup, PASTA_DA_COPIA)).length > 0;

  return { rodada, depois, lerDia, lerLista, dias, guardado, assinatura, copiarPara, restaurar, apagar, temCopia, completar, completarDaqui, esperar: () => fila.fim };
}

module.exports = { criarRegistroSorteios, sortear, contaConfere, PASTA_DA_COPIA };
