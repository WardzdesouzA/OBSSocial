// ☎️ v0.194 — O número que a pessoa escreveu no meio do nome (um telefone; no Pix, o CPF que
// alguns bancos mandam junto do nome de quem paga) não vai para a live nem para quem só
// assiste: some só ele, o nome fica.
//
// Uma regra só, para todo mundo: o servidor carrega este arquivo com require() e as páginas
// com <script>. Com uma lista de separadores em cada lugar, o número escrito com um que só o
// servidor conhecia aparecia na tela.
(function (raiz, fabrica) {
  const mod = fabrica();
  if (typeof module === 'object' && module && module.exports) module.exports = mod;
  else raiz.OBS_NOME_PUBLICO = mod;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // Nestas redes o nome é o da pessoa. Nas outras é um apelido público, com os números que
  // ela quis.
  const REDES = new Set(['whatsapp', 'telegram', 'pix', 'doacao']);

  // Dígitos de qualquer escrita (e ①, ², ½) com qualquer coisa que não seja letra entre eles:
  // espaço, traço, ponto, barra, emoji, o que não aparece. Oito letras entram porque fazem papel
  // de traço, de ponto ou de barra (ー e a estreita dela, ㅡ, 一, ㆍ, ᆞ, ㅣ e 丨) e quatro porque
  // são um vazio.
  const NUMERO = /[(\uff08]?[+\uff0b]?[\p{Nd}\p{No}](?:[^\p{L}\p{N}]|[\u30fc\uff70\u3161\u4e00\u318d\u119e\u3163\u4e28\u115f\u1160\u3164\uffa0]|[\p{Nd}\p{No}])*[\p{Nd}\p{No}]\p{M}*/gu;
  const digitos = (t) => (t.normalize('NFKC').match(/[\p{Nd}\p{No}]/gu) || []).length;

  // Só datas e anos? 10/12/2005 · 12/06/19 💍 20/10/22 · 2005-12-10 · 15/03 · 1998 ⚽ 2010 ·
  // 2001-2004 · 2024/25. Se sobra um dígito, não: «11 98765-2019» termina num ano e é telefone.
  const ANO = '(?:19\\d\\d|20[0-4]\\d)';
  const DATA = new RegExp(`(^|\\D)(?:(\\d{1,2})([/.-])(\\d{1,2})\\3(?:${ANO}|\\d\\d)|${ANO}([/.-])(\\d{1,2})\\5(\\d{1,2})|(\\d{1,2})/(\\d{1,2})|(${ANO}(?:[/.–-]${ANO})*)(?:/\\d\\d)?)(?![/.-]?\\d)`, 'gu');
  const DATA_SOLTA = new RegExp(`^\\D*(\\d{1,2})([^\\p{L}\\p{N}]{1,6})(\\d{1,2})\\2${ANO}\\D*$`, 'u'); // «10 12 2005», «07 ⭐ 11 ⭐ 2004»: só ela, sem mais nada
  const diaEMes = (a, b) => Math.min(a, b) >= 1 && Math.min(a, b) <= 12 && Math.max(a, b) <= 31;
  function soDatas(texto) {
    const t = texto.normalize('NFKC'), solta = DATA_SOLTA.exec(t);
    if (solta) return diaEMes(Number(solta[1]), Number(solta[3]));
    let ano = 0; // (os anos vêm em ordem: «2044-1971» é telefone)
    return digitos(t.replace(DATA, (achado, antes, a1, _1, b1, _2, a2, b2, a3, b3, anos) => {
      const vale = anos ? anos.match(/\d{4}/g).every((x) => { const vem = Number(x) >= ano; ano = Number(x); return vem; }) : diaEMes(Number(a1 || a2 || a3), Number(b1 || b2 || b3));
      return vale ? antes : achado;
    })) === 0;
  }

  // Some a sequência de 8 dígitos ou mais, a não ser que nela só haja datas e anos
  function semNumero(texto) {
    return String(texto).replace(NUMERO, (achado) => {
      const abre = /^[(\uff08]/.test(achado) && !/[)\uff09]/.test(achado) ? achado[0] : ''; // em «(11 98765-4321)» os parênteses ficam
      return digitos(achado) < 8 || soDatas(achado) ? achado : abre + '📱';
    });
  }
  const doNome = (nome, rede) => (typeof nome === 'string' && REDES.has(rede) ? semNumero(nome) : nome);

  return { REDES, semNumero, doNome };
});
