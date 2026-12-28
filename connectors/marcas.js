'use strict';
// 🏷️ v0.198 — O que a plataforma diz de um comentário além do texto: a quem ele responde, se é o
// primeiro da pessoa no canal, há quantos meses ela é inscrita, se foi encaminhado… e os selos que
// só existem em algumas redes (administrador do grupo, posição no ranking, medalha do canal).
// As telas desenham só os tipos e os campos daqui.
const { umaLinha, quantia } = require('./moedas');

const COR = /^#[0-9a-f]{6}$/i;
const TIPOS = {
  primeira: [],                    // o primeiro comentário da pessoa neste canal (Twitch)
  voltou: [],                      // chegou há pouco e voltou (Twitch)
  anuncio: ['cor'],                // /announce (Twitch)
  inscricao: ['meses', 'nova'],    // o que a pessoa escreveu ao se inscrever ou renovar (Twitch)
  marco: ['meses'],                // o que o membro escreveu ao comemorar os meses (YouTube)
  sequencia: ['quantas'],          // lives seguidas (Twitch)
  outroCanal: [],                  // chat compartilhado: veio do chat de outro canal (Twitch)
  canal: [],                       // publicado em nome de um canal (Telegram)
  encaminhada: ['muitas'],         // Telegram e WhatsApp
};
const ANEXOS = ['imagem', 'gif', 'video', 'audio', 'figurinha', 'arquivo'];

function marca(tipo, dados = {}) {
  const m = { tipo };
  for (const campo of TIPOS[tipo]) {
    const v = dados[campo];
    if (campo === 'cor') { if (COR.test(String(v || ''))) m.cor = String(v); }
    else if (campo === 'meses' || campo === 'quantas') { if (quantia(v)) m[campo] = Math.min(quantia(v), 99999); }
    else if (v === true) m[campo] = true;
  }
  return m;
}

// A quem o comentário responde. O texto é um lembrete do que foi respondido, e sai junto quando a
// moderação apaga o original (o servidor acha pelo id e pelo login)
function resposta({ id, para, login, texto, anexo }) {
  const r = { id: umaLinha(id, 160), para: umaLinha(para, 80), login: umaLinha(login, 160), texto: umaLinha(texto, 200) };
  if (ANEXOS.includes(anexo)) r.anexo = anexo;
  return r.id || r.para ? r : null;
}

// Um selo da própria rede. `rotulo` é o que aparece na pílula, `dica` é o que o mouse mostra, e
// `proprio` diz que o texto foi escrito pelo canal ou pelo grupo (não se traduz)
function selo(id, { cargo = null, nome, rotulo, dica, img = null, proprio = false }) {
  return {
    id, cargo, nome: umaLinha(nome, 80), img,
    ...(rotulo ? { rotulo: umaLinha(rotulo, 40) } : {}), ...(dica ? { dica: umaLinha(dica, 120) } : {}), ...(proprio ? { proprio: true } : {}),
  };
}
const seloAdmin = (rede) => selo(`${rede}:admin`, { cargo: 'mod', nome: 'Administrador do grupo', rotulo: '🛡️ ADMIN', dica: 'Administrador do grupo' });
const seloDonoDoGrupo = (rede) => selo(`${rede}:dono`, { cargo: 'dono', nome: 'Dono do grupo', dica: 'Dono do grupo' });

// O texto corrido de um comentário já repartido em pedaços (o emote vira o nome dele)
const textoDosRuns = (runs) => (runs || []).map((r) => (r.type === 'text' ? r.text : r.alt || '')).join('');

// Junta o que houver numa mensagem, sem deixar campo vazio nela
function comMarcas({ marcas = [], resposta: r = null, acao = false, selos = null }) {
  const m = marcas.filter(Boolean), s = (selos || []).filter(Boolean);
  return { ...(m.length ? { marcas: m } : {}), ...(r ? { resposta: r } : {}), ...(acao ? { acao: true } : {}), ...(s.length ? { selos: s } : {}) };
}

// Quem administra cada grupo (Telegram e WhatsApp). Pergunta à rede de 10 em 10 minutos, e a
// primeira resposta segura o comentário por 1,5 s no máximo: sem ela, ele entra sem o selo
function criarAdmins(buscar, validadeMs = 600000, esperaMs = 1500) {
  const grupos = new Map();
  return {
    async de(grupo, pessoa) {
      let g = grupos.get(grupo);
      if (!g || Date.now() - g.em > validadeMs) {
        const novo = { em: Date.now(), ids: g ? g.ids : null }; // (enquanto a nova não chega, vale a de antes)
        novo.pedido = Promise.resolve().then(() => buscar(grupo)).then((ids) => { novo.ids = ids; }, () => { /* sem resposta: sem o selo */ }).finally(() => { novo.pedido = null; });
        grupos.set(grupo, novo);
        g = novo;
      }
      const falta = g.em + esperaMs - Date.now();
      if (!g.ids && g.pedido && falta > 0) {
        let relogio;
        await Promise.race([g.pedido, new Promise((ok) => { relogio = setTimeout(ok, falta); })]);
        clearTimeout(relogio);
      }
      return (g.ids && g.ids.get(String(pessoa))) || null;
    },
    esquecer(grupo) { grupos.delete(grupo); },
  };
}

module.exports = { marca, resposta, selo, seloAdmin, seloDonoDoGrupo, comMarcas, textoDosRuns, criarAdmins };
