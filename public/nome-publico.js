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
  // espaço, traço, ponto, barra, emoji, o que não aparece. Quatro letras entram porque fazem
  // papel de traço (ー, a estreita dela, ㅡ e 一) e quatro porque são um vazio.
  const NUMERO = /[(\uff08]?[+\uff0b]?[\p{Nd}\p{No}](?:[^\p{L}\p{N}]|[\u30fc\uff70\u3161\u4e00\u115f\u1160\u3164\uffa0]|[\p{Nd}\p{No}])*[\p{Nd}\p{No}]\p{M}*/gu;
  const DATA = /^(?:\d{2}([/.-])\d{2}\1(?:19|20)\d{2}|(?:19|20)\d{2}([/.-])\d{2}\2\d{2})$/; // 10/12/2005, 2005-12-10
  const digitos = (t) => (t.normalize('NFKC').match(/[\p{Nd}\p{No}]/gu) || []).length;

  // Some a sequência de 8 dígitos ou mais, a não ser que seja uma data
  function semNumero(texto) {
    return String(texto).replace(NUMERO, (achado) => {
      const abre = /^[(\uff08]/.test(achado) && !/[)\uff09]/.test(achado) ? achado[0] : ''; // em «(11 98765-4321)» os parênteses ficam
      return digitos(achado) < 8 || DATA.test(achado.slice(abre.length)) ? achado : abre + '📱';
    });
  }
  const doNome = (nome, rede) => (typeof nome === 'string' && REDES.has(rede) ? semNumero(nome) : nome);

  return { REDES, semNumero, doNome };
});
