/*
 * 🪗 v0.196: abrir e fechar, um por vez.
 *
 * Tudo o que abre e fecha nas configurações passa por aqui: os grupos do menu, os cartões de uma
 * página, os blocos de um cartão, os itens do 🧪 Labs, as perguntas do FAQ e as caixas <details>.
 * A regra é uma só: abriu um, o irmão que estava aberto fecha sozinho. A tela não pula: o título
 * clicado fica onde estava. O que ficou aberto é lembrado neste navegador, um por família.
 */
(function (raiz) {
  'use strict';
  const MEMORIA = 'obsAberto:';
  const familias = new Map(); // nome da família → itens, na ordem da página

  const ler = (chave) => { try { return localStorage.getItem(chave); } catch { return null; } };
  const gravar = (chave, valor) => { try { localStorage.setItem(chave, valor); } catch { /* sem memória, sem problema */ } };

  function pintar(item, aberto) {
    if (item.aberto === aberto) return;
    item.aberto = aberto;
    item.caixa.classList.toggle('aberto', aberto);
    item.caixa.classList.toggle('recolhido', !aberto);
    item.botao.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    if (item.ao) { try { item.ao(aberto); } catch (e) { console.error('🪗', e); } }
  }

  /* Quem rola para o título ficar no lugar: a página ou, no menu, só ele mesmo. O menu fica
     preso na tela: rolar a página por causa dele tiraria do lugar o que a pessoa está lendo. */
  function quemRola(el) {
    for (let x = el.parentElement; x && x !== document.body; x = x.parentElement) {
      const c = getComputedStyle(x);
      if (/auto|scroll/.test(c.overflowY) && x.scrollHeight > x.clientHeight) return x;
      if (c.position === 'sticky' || c.position === 'fixed') return null;
    }
    return raiz;
  }

  /* Segura o título no lugar enquanto o de cima encolhe e, se o que abriu nasceu escondido
     embaixo da tela, traz o começo dele para a vista. */
  function segurando(botao, fazer, mostrar) {
    const visivel = () => botao.getClientRects().length > 0;
    const antes = visivel() ? botao.getBoundingClientRect().top : null;
    fazer();
    if (antes === null || !visivel()) return;
    const quem = quemRola(botao);
    if (!quem) return;
    const dif = botao.getBoundingClientRect().top - antes;
    if (Math.abs(dif) > 0.5) quem.scrollBy(0, dif);
    if (!mostrar) return;
    const caixa = botao.closest('.aberto, details[open]');
    if (!caixa) return;
    const r = caixa.getBoundingClientRect(), b = botao.getBoundingClientRect();
    const borda = quem === raiz ? { top: 90, bottom: raiz.innerHeight } : quem.getBoundingClientRect();
    const falta = Math.min(r.bottom, b.top + 260) - borda.bottom + 12;
    if (falta > 0) quem.scrollBy(0, Math.min(falta, Math.max(0, b.top - borda.top)));
  }

  function abrir(item, { lembrar = true, segurar = true } = {}) {
    if (!item.aberto) {
      const fazer = () => {
        for (const outro of familias.get(item.familia)) if (outro !== item) pintar(outro, false);
        pintar(item, true);
      };
      if (segurar) segurando(item.botao, fazer, true); else fazer();
      noLugar.delete(item.familia);
    }
    if (lembrar) gravar(MEMORIA + item.familia, item.id);
  }
  function fechar(item, { lembrar = true } = {}) {
    if (!item.aberto) return;
    pintar(item, false);
    if (lembrar) gravar(MEMORIA + item.familia, '');
  }

  /**
   * Põe um item na família dele.
   * { familia, id, caixa, botao, ao(aberto) } → o próprio item, com abrir/fechar/alternar.
   */
  function por(dados) {
    const item = { aberto: null, ...dados };
    if (!familias.has(item.familia)) familias.set(item.familia, []);
    familias.get(item.familia).push(item);
    item.abrir = (como) => abrir(item, como);
    item.fechar = (como) => fechar(item, como);
    item.alternar = () => (item.aberto ? fechar(item) : abrir(item));
    pintar(item, false);
    item.botao.addEventListener('click', item.alternar);
    item.caixa.sanfona = item;
    return item;
  }

  /**
   * Abre o que ficou aberto da última vez. Sem memória, vale o que a versão antiga lembrava
   * («antigas»: item → chave antiga) e, sem nada, o «primeiro» (ou nenhum).
   */
  const regras = new Map();  // família → { primeiro, antigas }
  const noLugar = new Set(); // famílias em que abriu outro porque o da vez não está à vista
  function lembrado(familia) {
    const itens = familias.get(familia) || [], { primeiro, antigas } = regras.get(familia) || {};
    const guardado = ler(MEMORIA + familia), achado = guardado && itens.find((x) => x.id === guardado);
    if (guardado === '' || achado) return achado || null; // ('' = a pessoa deixou tudo fechado)
    return (antigas && itens.find((x) => [].concat(antigas(x) || []).some((chave) => ler(chave) === '0'))) || (primeiro && itens[0]) || null;
  }
  function lembrar(familia, { primeiro = false, antigas = null } = {}) {
    regras.set(familia, { primeiro, antigas });
    const quem = lembrado(familia);
    if (quem) abrir(quem, { lembrar: false, segurar: false });
  }

  /* A pessoa já abriu ou fechou alguma coisa aqui, nesta versão ou na antiga? */
  const jaEscolheu = (familia) => ler(MEMORIA + familia) !== null || !!lembrado(familia);

  /* O item aberto pode sumir da tela: a função dele foi desligada no Labs, ou o widget escolhido não
     tem aquela parte. Abre então o primeiro à vista e, quando o lembrado volta, ele de novo. Nada
     disso é gravado como escolha da pessoa. */
  const some = (item) => item.caixa.hidden || item.caixa.matches('.cardOculto, .rede-off');
  function arrumar(familia) {
    const itens = familias.get(familia) || [], aberto = itens.find((x) => x.aberto);
    if (!aberto || (!some(aberto) && !noLugar.has(familia))) return;
    const quer = lembrado(familia), outro = quer && !some(quer) ? quer : some(aberto) ? itens.find((x) => !some(x)) : null;
    if (!outro) return;
    abrir(outro, { lembrar: false, segurar: false });
    if (outro !== quer) noLugar.add(familia);
  }

  /* As caixas <details>: abriu uma, fecha a outra do mesmo bloco (ou do mesmo cartão), onde quer que ela more nele.
     A caixa de fora continua aberta quando se abre uma de dentro. */
  function irmas(caixa) {
    const dono = caixa.closest('.bloco-corpo, .card') || caixa.parentElement;
    return [...dono.querySelectorAll('details[open]')].filter((x) => x !== caixa && !x.contains(caixa) && !caixa.contains(x));
  }
  document.addEventListener('click', (e) => {
    const s = e.target.closest && e.target.closest('summary');
    const caixa = s && s.parentElement;
    if (!caixa || caixa.tagName !== 'DETAILS' || caixa.open || e.defaultPrevented) return;
    // o navegador abre a caixa logo depois deste clique: fecha a irmã agora e segura o título
    const abertas = irmas(caixa);
    if (abertas.length) segurando(s, () => { for (const x of abertas) x.open = false; }, false);
  });
  document.addEventListener('toggle', (e) => { // e quando quem abre é o teclado ou o próprio programa
    const caixa = e.target;
    if (!caixa || caixa.tagName !== 'DETAILS' || !caixa.open || !caixa.parentElement) return;
    for (const x of irmas(caixa)) x.open = false;
  }, true);

  /* Abre tudo o que esconde um elemento (de fora para dentro), sem gravar como escolha da pessoa. */
  function mostrar(el, como = { lembrar: false, segurar: false }) {
    const fechados = [];
    for (let x = el; x && x !== document.body; x = x.parentElement) {
      if (x.sanfona && !x.sanfona.aberto && !(x === el && el.dataset.semAbrir)) fechados.unshift(x.sanfona);
      if (x.tagName === 'DETAILS' && !x.open) fechados.unshift({ abrir: () => { x.open = true; } });
    }
    for (const f of fechados) f.abrir(como);
  }

  raiz.OBS_SANFONA = { por, lembrar, arrumar, jaEscolheu, mostrar, familia: (nome) => familias.get(nome) || [] };
})(window);
