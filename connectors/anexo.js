'use strict';
// 📦 v0.198 — O arquivo que vem na mensagem. Quando ele não chega, a mensagem entra do mesmo jeito:
// as telas dizem o que a pessoa mandou, e o painel, por que o arquivo não veio.
const GRANDE_DEMAIS = 'passa do tamanho máximo';
const NAO_GUARDOU = 'não deu para guardar no disco';
const CAIU = 'a conexão caiu no meio do download'; // (o nome que o sistema dá à queda fica só no terminal)

// Nem o painel nem o terminal mostram o endereço do arquivo, que pode levar a chave da conexão
const semEndereco = (err) => String(err && err.message ? err.message : err)
  .replace(/https?:\/\/([^/\s]+)\S*/g, '$1')
  .slice(0, 160);

const tipoDoMime = (mime) => ({ image: 'imagem', video: 'video', audio: 'audio' }[String(mime || '').split('/')[0]] || 'arquivo');

// `como`: { tipo, nome, gif } do anexo; `ficha`: o retrato técnico dele, sem nada da pessoa
function naoVeio(rede, como, err, ficha) {
  const detalhe = semEndereco(err), motivo = err?.code ? CAIU : detalhe, tipo = como.gif ? 'gif' : como.nome === 'figurinha' ? 'figurinha' : como.tipo || 'arquivo';
  console.error(`  ⚠️ ${rede}: não consegui baixar «${como.nome}» de uma mensagem — ${detalhe}. [${ficha}]`);
  return { tipo, nome: como.nome, falhou: motivo, ficha };
}

// O que a mensagem leva: a mídia já guardada, ou o aviso de que ela não veio
function doAnexo(anexo) {
  if (!anexo) return {};
  if (!anexo.falhou) return { midia: anexo };
  const { tipo, nome, falhou: motivo, ficha } = anexo;
  return { anexoErro: { tipo, nome, motivo, ficha } };
}

// O que o programa escreve no lugar do comentário de quem mandou só o arquivo
const rotuloDoAnexo = (m) => (m.midia ? `[${m.midia.nome}]` : m.anexoErro ? `[${m.anexoErro.nome} que não chegou]` : '');

module.exports = { GRANDE_DEMAIS, NAO_GUARDOU, tipoDoMime, naoVeio, doAnexo, rotuloDoAnexo };
