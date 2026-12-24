// 🎃🎄 v0.193: os personagens dos temas de Dia das Bruxas e de Natal: 72 figuras do folclore do mundo todo, mais o 👮 Guarda da Live.
// Desenho próprio, em SVG, com partes que se mexem (cab, corpo, be/bd braços, pe/pd pernas, olho, extras…). Cada um chega, passa o
// tempo, reage e vai embora do jeito da lenda dele; um acervo comum (E, S, O, Rz) cobre o resto.
//
// Três telas usam este arquivo, carregado só quando há personagem ligado:
//  • o painel e as configurações: andam ATRÁS de tudo (nunca tapam comentário nem botão), no chão da página e em cima dos cartões;
//    o clique só é deles onde a página está vazia;
//  • os overlays da live: trazem, levam e brincam com o que está na tela, sempre por trás, e pedem like, sininho, inscrição…
//
// Regras de sempre: nada aqui grava ajuste, nada segura a página, a cena que falha termina sozinha e tudo volta para o lugar.
'use strict';
window.OBS_PERSONAGENS = (() => {
const D = document, R = D.documentElement, TAU = Math.PI * 2, rnd = Math.random;
const sorteia = (a) => a[Math.floor(rnd() * a.length)];
const entre = (a, b) => a + rnd() * (b - a);
const escapa = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PAROU = { parou: 1 }; // uma cena interrompida termina por aqui (não é erro)
const ERROS = [];
const errou = (onde, e) => {
  ERROS.push(onde + ': ' + ((e && e.message) || e));
  if (ERROS.length < 6) console.warn('Personagens:', onde, e);
};

// ------------------------------------------------------------------ o que a página escolheu
const PADRAO = {
  pagina: 'painel', // painel | config | overlay
  ligado: false,
  parado: false, // a pessoa pediu menos animação (♿): ninguém aparece, mas os avisos do Guarda vêm escritos
  elenco: null, // bruxas | natal | guarda (só ele: para quem quer o Guarda nos outros temas)
  quantos: 4, // de 0 (ninguém) até o elenco inteiro (999 = todos); o Guarda conta, e o número nunca é passado
  falas: true,
  reunioes: true, // de vez em quando uma turma se junta (nunca passa do «quantos»)
  mexer: false, // travessos mexem nos botões e nos títulos (só no desenho)
  camada: 'atras', // atras | frente
  chao: false, // no painel: a página deixa uma faixa livre embaixo, para eles aparecerem
  tamanho: 100, // em %, de 0 (invisíveis: ninguém entra) até 800 (a tela inteira)
  fora: [],
  guarda: { ligado: true, protege: true, ordem: true, avisos: { conexao: true, microfone: true, som: true, destaque: true, internet: true } },
  // ---- só na live
  passear: true, // andam pela tela entre um serviço e outro (senão, só aparecem para trabalhar)
  trazer: true, // põem e tiram os overlays da tela
  onde: { destaque: true, widgets: true },
  brincar: 20, // a parte do tempo (em %) que cada um passa mexendo no que está na tela: 0 = nunca, 100 = sempre
  engajar: true, // pedem like, sininho, inscrição…
  engajarMin: 10, // 0 = um atrás do outro
  pedir: { like: true, sino: true, inscrever: true, seguir: true, geral: true },
  frases: [], // as da própria pessoa
};
let conf = { ...PADRAO };
const naLive = () => conf.pagina === 'overlay';
const guardaLigado = () => !!(conf.guarda && conf.guarda.ligado);

// ------------------------------------------------------------------ as falas no idioma de cada um
// A chave é a frase em português; uma fala pode ser um texto ou [modelo, { marcador: valor }]
let FALAS = null, falasProntas = true;
function traduz(f) {
  const [m, v] = Array.isArray(f) ? f : [f, null];
  let s = (FALAS && FALAS[m]) || m;
  if (v) for (const k of Object.keys(v)) s = s.split('{' + k + '}').join(v[k]);
  return s;
}
// quanto se lê, em «letras do português»: um ideograma vale por duas e pouco
const letras = (f) => {
  const s = traduz(f);
  let n = 0;
  for (const c of s) n += /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(c) ? 2.2 : 1;
  return Math.round(n);
};
const nomeCurto = (d) => traduz(d.nome).split(/[,，、]/)[0].trim();
const terraDe = (d) => traduz(d.de).split(/[,:，、：]/)[0].trim();

// ------------------------------------------------------------------ medidas
let pe = 0; // o que a página tem colado embaixo (as faixas dos Pedidos): o chão deles fica por cima
const W = () => innerWidth, H = () => innerHeight - pe;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// o zoom que vale em cima de um elemento: o dele vezes o dos pais
function zoomDe(e) {
  if (typeof e.currentCSSZoom === 'number') return e.currentCSSZoom || 1;
  let z = 1;
  for (let p = e; p && p.nodeType === 1; p = p.parentElement) z *= parseFloat(getComputedStyle(p).zoom) || 1;
  return z || 1;
}
// o retângulo do elemento como ele aparece na tela. O navegador embutido dos OBS mais antigos devolve as medidas divididas pelo zoom
// do próprio elemento; os novos já devolvem o que se vê. Uma prova na primeira medida decide.
let zoomDivide = null;
function caixa(e) {
  if (zoomDivide === null) {
    const p = D.createElement('div');
    p.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;zoom:2;visibility:hidden;pointer-events:none';
    R.appendChild(p);
    zoomDivide = p.getBoundingClientRect().width < 15;
    p.remove();
  }
  const q = e.getBoundingClientRect();
  if (!zoomDivide) return q;
  const z = zoomDe(e);
  return z === 1 ? q : new DOMRect(q.left * z, q.top * z, q.width * z, q.height * z);
}
const bate = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

// ------------------------------------------------------------------ desenho: cada um numa folha de 100×120, os pés em y=118
const el=(x,y,rx,ry,f,m='')=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry==null?rx:ry}" fill="${f}" ${m}/>`;
const re=(x,y,w,h,r,f,m='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${m}/>`;
const ca=(d,f,m='')=>`<path d="${d}" fill="${f}" ${m}/>`;
const li=(d,s,w=3,m='')=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${m}/>`;
const pt=(n,ox,oy,c)=>`<g class="p-${n}" style="transform-origin:${ox}px ${oy}px">${c}</g>`;
// olhos que seguem o mouse: a pupila é a parte «olho»; a pálpebra (piscar) é a parte «palp»
const olhos=(x1,x2,y,r,o={})=>{const b=o.b||'#fff',p=o.p||'#1a1022',rp=o.rp||r*.5;return pt('olhos',50,y,el(x1,y,r,o.ry||r,b)+(x2==null?'':el(x2,y,r,o.ry||r,b))+pt('olho',50,y,el(x1,y,rp,rp,p)+(x2==null?'':el(x2,y,rp,rp,p))+(o.luz===0?'':el(x1-rp*.35,y-rp*.35,rp*.32,null,'#fff')+(x2==null?'':el(x2-rp*.35,y-rp*.35,rp*.32,null,'#fff')))))};
const perna=(n,x,y,h,w,f,pe,lp=6)=>pt(n,x,y,re(x-w/2,y,w,h,w/2,f)+el(x+1.5,y+h,lp,3.6,pe));
const braco=(n,x,y,h,w,f,m,ang=0)=>pt(n,x,y,`<g transform="rotate(${ang} ${x} ${y})">`+re(x-w/2,y-2,w,h,w/2,f)+el(x,y+h,w*.62,w*.62,m)+'</g>');
const sombra=el(50,118,24,3,'rgba(0,0,0,.35)','class="pers-somb"');
const folha=c=>`<svg viewBox="0 0 100 120" aria-hidden="true">${c}</svg>`;

// ------------------------------------------------------------------ o elenco: arte
const ARTE={
 saci:()=>pt('pe',50,86,re(45.5,84,9,30,4.5,'#4a2c1a')+el(53,115,8,3.6,'#3a2113'))+
  pt('corpo',50,88,re(37,54,26,24,10,'#5b3820')+ca('M35 72h30l2 16q-17 6-34 0z','#c62828')+li('M37 78h26','#a11f1f',1.5)+
   braco('be',38,58,20,7,'#5b3820','#5b3820',28)+braco('bd',62,58,20,7,'#5b3820','#5b3820',-28)+
   pt('cab',50,54,el(50,40,16.5,16,'#5b3820')+el(34,41,3.6,4.6,'#5b3820')+el(66,41,3.6,4.6,'#5b3820')+olhos(44,57,39,4.2)+li('M43 47q7 6 14 0','#fff',2.4)+
    pt('gorro',50,30,ca('M32 34q0-22 20-22 22 0 24 14-8-6-12 0 4 4 4 8-18 6-36 0z','#d32f2f')+el(76,27,4,4,'#d32f2f')+re(31,31,38,5,2.5,'#b71c1c'))+
    pt('cachimbo',58,47,li('M58 47h13','#8d6e63',2.4)+re(69,40,7,9,2,'#4e342e')+pt('brasa',72,40,el(72.5,40,3,1.4,'#ff9800'))))),
 curupira:()=>pt('pe',42,90,re(38.5,88,7,24,3.5,'#8d5a2b')+el(35,114,8,3.8,'#7a4a20'))+pt('pd',58,90,re(54.5,88,7,24,3.5,'#8d5a2b')+el(51,114,8,3.8,'#7a4a20'))+
  pt('corpo',50,92,re(36,58,28,34,11,'#9c6633')+ca('M34 80q16 8 32 0l3 14-6-3-4 6-5-5-4 6-4-6-5 5-4-6-6 3z','#2e7d32')+braco('be',37,64,22,7,'#9c6633','#9c6633',24)+braco('bd',63,64,22,7,'#9c6633','#9c6633',-24)+
   pt('cab',50,58,pt('cabelo',50,50,ca('M50 4q6 10 14 6-2 8 10 10-6 6 4 14-8 0-6 12-10 6-44 0 2-12-6-12 10-8 4-14 12-2 10-10 8 4 14-6z','#ff5722')+ca('M50 14q4 8 9 6 0 8 6 10-3 6 0 12-15 4-30 0 3-6 0-12 6-2 6-10 5 2 9-6z','#ff9800'))+el(50,46,15,14,'#9c6633')+olhos(44,56,45,4.2,{p:'#1b5e20'})+li('M44 53q6 4 12 0','#4e2a10',2)+ca('M46 53l2 3 2-3zM51 53l2 3 2-3z','#fff'))),
 caipora:()=>pt('javali',50,104,el(50,96,30,13,'#4e342e')+el(80,93,11,9.5,'#5d4037')+el(90,95,4,4.6,'#8d6e63')+ca('M84 99q5 3 7-3','#fffde7')+el(81,90,1.8,null,'#fff3e0')+ca('M74 84l3-8 6 7z','#4e342e')+li('M20 92q-7-4-5-10','#4e342e',3)+ca('M30 84l3-6 4 5 4-6 4 5 4-6 4 6 4-5 3 6z','#3e2723')+pt('pe',36,104,re(33,102,6,14,2,'#3e2723')+re(42,102,6,14,2,'#33201b'))+pt('pd',64,104,re(58,102,6,14,2,'#3e2723')+re(67,102,6,14,2,'#33201b')))+
  pt('corpo',48,84,re(38,54,21,30,9,'#a0522d')+li('M40 64h17M40 70h17','#e53935',2)+braco('be',40,58,20,6,'#a0522d','#a0522d',26)+pt('bd',58,60,re(55,57,20,6,3,'#a0522d')+pt('lanca',74,60,li('M74 82V22','#6d4c41',3)+ca('M74 10l5 13h-10z','#cfd8dc')+li('M70 26h8','#e53935',3)))+
   pt('cab',48,54,ca('M30 46q-6-30 18-32 24 2 18 32-3 8-6 4-12 6-24 0-3 4-6-4z','#bf360c')+el(48,40,13,13,'#a0522d')+olhos(43,54,39,3.8,{p:'#3e2723'})+li('M43 47q5 3 10 0','#5d2a12',2)+li('M37 43l5 1M59 43l-5 1','#e53935',1.8)+el(56,30,5,2.4,'#43a047','transform="rotate(-50 56 30)"')))+pt('cigarro',54,48,''),
 mula:()=>pt('pt1',26,84,re(22,82,7,33,3,'#4e2f1c')+re(21,111,9,6,2,'#bdbdbd'))+pt('pt2',36,84,re(33,82,7,33,3,'#5d3a24')+re(32,111,9,6,2,'#9e9e9e'))+pt('pt3',64,84,re(60,82,7,33,3,'#4e2f1c')+re(59,111,9,6,2,'#bdbdbd'))+pt('pt4',73,84,re(70,82,7,33,3,'#5d3a24')+re(69,111,9,6,2,'#9e9e9e'))+
  pt('corpo',50,80,pt('rabo',22,70,ca('M24 66q-16 0-14 24 6-4 6-10 4 0 4 8 6-6 6-20z','#ff6f00')+ca('M22 70q-8 2-7 12 6-2 8-10z','#ffca28'))+el(48,74,29,16,'#6d4428')+ca('M62 72Q70 56 72 44l14 4q0 18-10 34z','#6d4428')+re(68,43,20,6,3,'#c0a060')+
   pt('fogo',79,46,ca('M66 46q-8-14 2-24 0 8 5 8-2-14 9-24-2 12 6 18 2-4 1-9 9 12 3 22-2 7-6 9z','#ff5722')+ca('M71 46q-4-9 3-15 1 5 4 5 0-8 5-13 0 9 4 13 3 5-1 10z','#ffb300')+ca('M75 46q-2-6 4-11 5 5 4 11z','#fff59d'))),
 cuca:()=>pt('cauda',30,100,ca('M40 90Q10 96 8 116q20 2 38-10z','#558b2f')+li('M14 110l4-6M22 106l3-6M30 100l2-6','#33691e',3))+perna('pe',42,96,18,9,'#558b2f','#33691e')+perna('pd',58,96,18,9,'#558b2f','#33691e')+
  pt('corpo',50,98,ca('M34 62q16-8 32 0l6 40q-22 8-44 0z','#6a1b9a')+ca('M42 62q8-3 16 0l3 40q-11 3-22 0z','#c5e1a5')+braco('be',36,66,22,8,'#689f38','#689f38',26)+braco('bd',64,66,22,8,'#689f38','#689f38',-26)+
   pt('cab',50,60,ca('M28 42q-6-30 24-30 26 2 24 28 2 16-4 24-4-10-6-20l-30 0q-2 12-6 18-4-8-2-20z','#fdd835')+el(48,40,17,14,'#689f38')+ca('M52 40h30q6 1 5 7-1 5-7 5H48z','#7cb342')+pt('boca',52,50,ca('M50 50h32q3 6-4 7H52z','#558b2f')+ca('M56 51l2.5 4 2.5-4zM63 51l2.5 4 2.5-4zM70 51l2.5 4 2.5-4z','#fff'))+el(82,42,1.5,null,'#33691e')+olhos(44,57,34,5,{b:'#fff59d',p:'#b71c1c',rp:2})+li('M38 28l8 2M63 28l-7 2','#33691e',2.4))),
 boitata:()=>pt('c4',18,108,el(16,108,8,7,'#ff8f00')+ca('M10 104l-8 4 8 5z','#ffca28')+el(16,104,2,null,'#fff'))+pt('c3',34,106,el(32,104,11,10,'#fb8c00')+el(30,100,2.4,null,'#fff')+el(30,100,1.1,null,'#000'))+pt('c2',52,104,el(50,103,13,12,'#f57c00')+el(47,98,2.6,null,'#fff')+el(47,98,1.2,null,'#000')+el(54,102,2.2,null,'#fff')+el(54,102,1,null,'#000'))+
  pt('corpo',64,104,pt('chama',72,60,ca('M56 76q-10-22 4-38 1 10 6 9 0-16 12-25-2 14 7 20 3 12 3 34z','#ff5722','opacity=".9"')+ca('M62 74q-5-14 4-24 2 7 6 6 0-10 7-15 0 10 5 14 2 8 0 19z','#ffca28'))+ca('M52 104q0-14 10-20 2-20 14-20 16 2 16 18-1 16-14 18-4 14-14 14-12 0-12-10z','#ef6c00')+
   pt('cab',74,82,el(77,80,16,13,'#fb8c00')+olhos(73,85,77,5.6,{b:'#fffde7',p:'#b71c1c',ry:6})+li('M72 87q8 4 16 0','#bf360c',2.2)+pt('lingua',88,87,li('M88 87h8l3-3M96 87l3 3','#d50000',1.8)))),
 lobisomem:()=>pt('rabo',36,92,ca('M38 90q-18 0-20 16 12 2 24-10z','#5d4a3e'))+perna('pe',42,92,21,10,'#5d4a3e','#4a3a30',8)+perna('pd',59,92,21,10,'#5d4a3e','#4a3a30',8)+
  pt('corpo',50,92,ca('M30 62q20-14 40 0l-4 32q-16 6-32 0z','#6f5a4c')+ca('M34 72l-2 16 6-4 4 8 8-6 8 6 4-8 6 4-2-18z','#546e7a')+ca('M44 60q6 10 12 0l-2 14q-4 3-8 0z','#a1887f')+braco('be',33,64,28,10,'#6f5a4c','#4a3a30',18)+braco('bd',67,64,28,10,'#6f5a4c','#4a3a30',-18)+
   pt('cab',50,60,ca('M30 34L28 10l14 12zM70 34l2-24-14 12z','#5d4a3e')+ca('M34 28L32 17l7 6zM66 28l2-11-7 6z','#d7a99a')+ca('M30 36q0-18 20-18t20 18l4 10-8 2q-4 14-16 14T34 48l-8-2z','#6f5a4c')+el(52,48,11,8.5,'#8d7565')+el(56,43,4,3,'#1a1022')+olhos(42,59,35,4,{b:'#fff176',p:'#1a1022',rp:1.9})+li('M36 29l8 3M66 29l-8 3','#3e2d24',2.6)+pt('boca',52,52,li('M44 52q8 5 17 0','#2b1c15',2)+ca('M46 53l2 4 2-4zM55 53l2 4 2-4z','#fff')))),
 papao:()=>perna('pe',38,98,15,13,'#4527a0','#311b92',9)+perna('pd',62,98,15,13,'#4527a0','#311b92',9)+
  pt('corpo',50,104,ca('M16 66q0-42 34-44 34 2 34 44l3 34-7-4-5 8-7-6-6 8-6-7-6 7-6-7-6 7-6-8-7 6-5-8-7 4z','#5e35b1')+ca('M28 26l-6-14 14 7zM72 26l6-14-14 7z','#ffe082')+el(50,80,20,18,'#7e57c2')+braco('be',20,62,30,12,'#5e35b1','#4527a0',22)+braco('bd',80,62,30,12,'#5e35b1','#4527a0',-22)+
   pt('cab',50,56,olhos(38,62,44,8.5,{b:'#fffde7',p:'#1a1022',rp:3.8})+pt('boca',50,62,ca('M28 58q22 9 44 0-1 19-22 19T28 58z','#1a0f33')+ca('M32 60l4 7 4-5zM42 62l4 7 4-6zM52 63l4 6 4-7zM62 62l3 5 4-7z','#fff')+el(50,73,9,3.4,'#e57373')))),
 vampiro:()=>pt('capa',50,56,ca('M34 56Q18 84 20 112q30 8 60 0 2-28-14-56z','#7f0000')+ca('M36 56Q24 84 24 110q26 6 52 0 0-26-12-54z','#1c1326'))+perna('pe',44,92,20,8,'#1c1326','#0d0812')+perna('pd',57,92,20,8,'#1c1326','#0d0812')+
  pt('corpo',50,92,re(38,56,24,38,7,'#2a1c38')+ca('M43 56h14l-7 18z','#fff')+ca('M46 58h8l-2 3 2 14-4 4-4-4 2-14z','#b71c1c')+braco('be',38,60,26,7,'#2a1c38','#e8dff0',16)+braco('bd',62,60,26,7,'#2a1c38','#e8dff0',-16)+ca('M34 60l-4-18 16 12zM66 60l4-18-16 12z','#7f0000')+
   pt('cab',50,56,el(50,38,15,17,'#e8dff0')+el(34.5,39,3,5,'#e8dff0')+el(65.5,39,3,5,'#e8dff0')+ca('M34 36q-2-20 16-20t16 20q-4-9-10-10l-6 7-6-7q-6 1-10 10z','#140c1c')+olhos(44,56,38,3.8,{p:'#b71c1c'})+li('M39 32l7 2M61 32l-7 2','#140c1c',2)+pt('boca',50,47,li('M44 47q6 3 12 0','#7f0000',2)+ca('M45 47l1.8 5 1.8-5zM51.4 47l1.8 5 1.8-5z','#fff'))))+
  pt('morcego',50,60,`<g opacity="0">`+ca('M50 52q-6-12-10-4-14-12-34 0 12 0 14 10 8-6 12 2 6-6 18 6 12-12 18-6 4-8 12-2 2-10 14-10-20-12-34 0-4-8-10 4z','#1c1326')+el(50,58,8,9,'#2a1c38')+ca('M44 51l1-8 5 6zM56 51l-1-8-5 6z','#2a1c38')+el(47,57,1.8,null,'#ff5252')+el(53,57,1.8,null,'#ff5252')+ca('M47.5 62l1 3 1-3zM50.5 62l1 3 1-3z','#fff')+'</g>'),
 bruxa:()=>pt('vassoura',50,94,li('M10 98L82 92','#8d6e63',3.6)+ca('M10 98q-10-10-14 0 2 14 14 10l12-6-2-8z','#ffb74d')+li('M12 94l1 10','#e65100',2.6))+
  pt('corpo',50,92,ca('M38 60q12-6 24 0l8 38q-20 6-40 0z','#4a148c')+re(38,78,26,5,2,'#212121')+re(48,77,7,7,1,'#ffca28')+perna('pe',44,96,14,6,'#7cb342','#212121',7)+perna('pd',56,96,14,6,'#7cb342','#212121',7)+braco('be',39,64,22,7,'#4a148c','#8bc34a',28)+braco('bd',61,64,24,7,'#4a148c','#8bc34a',-34)+
   pt('cab',50,60,ca('M32 40q-4 18 0 26l8-4V40zM68 40q4 18 0 26l-8-4V40z','#ff7043')+el(50,46,14,14,'#8bc34a')+ca('M54 46q12 0 14 8-10 0-14-3z','#7cb342')+el(60,51,1.4,null,'#33691e')+olhos(45,56,42,3.8,{p:'#4a148c'})+li('M43 54q6 5 13 1','#33691e',2)+pt('chapeu',50,34,ca('M22 36q28-10 56 0-28 9-56 0z','#1c1024')+ca('M34 34Q46 20 50 2q8-4 14 4-8 0-6 10 2 10 8 18-16 5-32 0z','#2a1836')+ca('M35 31q15 5 30 0l1 3q-16 5-32 0z','#ff9800')))),
 baba:()=>pt('pilao',50,112,ca('M24 74h52l-6 40q-20 6-40 0z','#6d4c41')+el(50,74,26,6,'#4e342e')+li('M28 90q22 7 44 0','#3e2723',2)+el(38,100,2.6,null,'#ffcc80')+el(50,103,2.6,null,'#ffcc80')+el(62,100,2.6,null,'#ffcc80'))+
  pt('corpo',50,76,ca('M34 56q16-9 32 0l4 20q-20 7-40 0z','#8e2430')+el(41,64,2,null,'#ffca28')+el(50,67,2,null,'#ffca28')+el(59,64,2,null,'#ffca28')+braco('be',36,60,18,7,'#8e2430','#cfb59b',24)+pt('bd',64,60,`<g transform="rotate(-46 64 60)">`+re(60.5,58,7,20,3.5,'#8e2430')+el(64,79,4.4,null,'#cfb59b')+'</g>'+pt('pistilo',80,72,li('M82 46l-6 58','#a1887f',4)+el(76,104,5,4,'#8d6e63')))+
   pt('cab',50,56,ca('M28 44q0-28 22-28t22 28q0 10-7 16-15 6-30 0-7-6-7-16z','#c62828')+el(38,24,2.4,null,'#ffca28')+el(50,20,2.4,null,'#ffca28')+el(62,24,2.4,null,'#ffca28')+el(50,43,14,14,'#cfb59b')+ca('M36 36q14-8 28 0-4-10-14-10t-14 10z','#eceff1')+ca('M50 42q12-2 16 10-9 2-14-4z','#bc9c80')+olhos(44,57,39,3.6,{p:'#37474f'})+li('M43 53q6-3 11 1','#5d4037',2)+re(47,53,3,4,.6,'#b0bec5')+ca('M44 60l6 3 6-3 3 8-9-4-9 4z','#c62828'))),
 fantasma:()=>pt('corpo',50,70,ca('M22 64q0-44 28-44t28 44v40q-5 9-10 0-5-8-9 0-5 9-9 0-5-8-9 0-5 9-9 0-5-8-10 0z','#eef2ff','opacity=".92"')+ca('M66 30q9 12 8 34v38q-4 6-7 2 4-40-1-74z','#c5cdf5','opacity=".7"')+braco('be',24,62,18,10,'#eef2ff','#eef2ff',42)+braco('bd',76,62,18,10,'#eef2ff','#eef2ff',-42)+
   pt('cab',50,54,olhos(41,59,48,5.6,{b:'#20193a',p:'#fff',rp:2,ry:7.5,luz:0})+pt('boca',50,62,el(50,64,5,6,'#20193a'))+el(33,58,4,2.6,'#f8bbd0','opacity=".8"')+el(67,58,4,2.6,'#f8bbd0','opacity=".8"'))),
 mumia:()=>perna('pe',42,92,21,10,'#d7ccb2','#c0b494')+perna('pd',58,92,21,10,'#d7ccb2','#c0b494')+
  pt('corpo',50,92,re(35,56,30,40,9,'#e6dcc3')+li('M36 64l28-4M36 72l28 3M36 81l28-4M36 89l28 2','#b8aa86',2)+pt('bd',64,62,re(62,59,26,9,4.5,'#e6dcc3')+li('M69 59l2 9M77 59l1 9','#b8aa86',1.8)+pt('faixa',84,66,li('M84 66q3 8-1 14t2 12','#d7ccb2',4)))+pt('be',36,64,re(34,62,28,9,4.5,'#efe6d0')+li('M42 62l2 9M51 62l1 9','#b8aa86',1.8))+
   pt('cab',50,56,re(33,20,34,36,15,'#e6dcc3')+re(36,34,28,10,4,'#2b2118')+olhos(43,57,39,4,{b:'#fff59d',p:'#1a1022'})+li('M34 28l32-5M35 48l30 3M38 54l24-3','#b8aa86',2)+li('M46 21l-2-6','#d7ccb2',4))),
 esqueleto:()=>perna('pe',44,88,26,4.4,'#f5f2e6','#e0dcc8')+perna('pd',56,88,26,4.4,'#f5f2e6','#e0dcc8')+
  pt('corpo',50,88,li('M50 52v32','#f5f2e6',4)+li('M39 60q11 5 22 0M40 67q10 5 20 0M42 74q8 4 16 0','#f5f2e6',3.4)+ca('M40 83q10 7 20 0l-3 7q-7-3-14 0z','#f5f2e6')+braco('be',38,58,26,4.4,'#f5f2e6','#e0dcc8',14)+braco('bd',62,58,26,4.4,'#f5f2e6','#e0dcc8',-14)+
   pt('cab',50,52,el(50,32,17,16,'#f5f2e6')+el(43,33,5,5.6,'#1a1022')+el(57,33,5,5.6,'#1a1022')+pt('olho',50,33,el(43,33,1.8,null,'#7df9ff')+el(57,33,1.8,null,'#7df9ff'))+ca('M48.5 42l1.5-4 1.5 4z','#1a1022')+pt('boca',50,46,re(41,45,18,8,3,'#f5f2e6')+li('M45 46v5M49 46v5M53 46v5M57 46v5','#1a1022',1.2)))),
 zumbi:()=>perna('pe',42,92,21,9,'#455a64','#37474f')+perna('pd',58,92,21,9,'#455a64','#6d8f5a')+
  pt('corpo',50,92,ca('M35 58h30l1 34-6-3-4 5-6-4-6 4-4-5-6 3z','#8d5a4a')+ca('M44 66l5 9 4-9z','#6d8f5a')+pt('bd',64,63,re(62,60,28,8,4,'#7fa468')+el(90,64,5,4.6,'#6d8f5a'))+pt('be',37,65,re(36,63,30,8,4,'#8bb372')+el(66,67,5,4.6,'#7fa468'))+
   pt('cab',50,58,el(50,38,16,17,'#8bb372')+ca('M36 30q4-14 18-12 12 2 11 10-8-5-13-1-8-3-16 3z','#3e2723')+olhos(43,58,37,5,{p:'#263238',rp:1.7})+ca('M58 22q8 1 8 8l-6 1z','#e57373')+li('M57 24l4 4M61 22l3 4','#b71c1c',1.4)+pt('boca',50,48,ca('M42 47q8-3 16 1-2 7-8 6-6 0-8-7z','#3b1f1f')+re(46,47,3,3,.6,'#fff9c4')+re(53,50,3,3,.6,'#fff9c4')))),
 frank:()=>perna('pe',41,92,19,12,'#455a64','#212121',10)+perna('pd',60,92,19,12,'#546e7a','#212121',10)+
  pt('corpo',50,92,re(30,56,40,38,10,'#5d4037')+ca('M42 56h16l-4 36h-8z','#b0bec5')+re(33,71,10,9,1.5,'#8d6e63')+li('M33 71h10v9h-10z','#3e2723',1,'stroke-dasharray="2 2"')+braco('be',31,62,30,11,'#5d4037','#b9a7c9',14)+braco('bd',69,62,30,11,'#5d4037','#a9b7c6',-14)+
   pt('cab',50,56,re(44,49,12,9,3,'#a693b8')+pt('raio',50,52,'')+el(50,36,18,18.5,'#b9a7c9')+ca('M50 18q18 0 18 19-8 1-14-4-5-6-4-15z','#a9b7c6')+li('M50 18q0 10 5 15 6 5 13 4','#5e4b70',1.4,'stroke-dasharray="1.5 2.5"')+ca('M31 41q-4-27 19-28 23 1 19 28-2-13-9-18-10 5-20 0-7 5-9 18z','#2b2233')+ca('M31 37q-4 12-1 21 5-4 5-15zM69 37q4 12 1 21-5-4-5-15z','#2b2233')+olhos(43,57.5,38,4.2,{p:'#3a2b4a'})+li('M43 47q7 3 14-1','#5e4b70',2.2)+li('M39 30l6 2M42 28l1 6','#5e4b70',1.2))),
 catrina:()=>pt('corpo',50,114,ca('M42 58q8-4 16 0 4 14 2 22 18 14 22 36-32 6-64 0 4-22 22-36-2-8 2-22z','#ad1457')+ca('M36 92q14 6 28 0M28 106q22 8 44 0','none','stroke="#ffca28" stroke-width="3"')+ca('M43 60h14l-2 16h-10z','#6a0f3a')+braco('be',42,62,22,5,'#fafafa','#fafafa',34)+pt('bd',58,62,`<g transform="rotate(-60 58 62)">`+re(55.5,60,5,20,2.5,'#fafafa')+'</g>'+pt('leque',76,72,ca('M76 74l-8-20q14-6 22 4zM76 74l14-16 4 10z','#ff7043')+li('M76 74l-4-20M76 74l4-21M76 74l10-14','#ffe082',1.2)))+
   pt('cab',50,58,el(50,42,13.5,15,'#fafafa')+el(44,41,5,5.4,'#4a148c')+el(56,41,5,5.4,'#4a148c')+pt('olho',50,41,el(44,41,2,null,'#ffd54f')+el(56,41,2,null,'#ffd54f'))+ca('M48.6 48l1.4-3 1.4 3z','#4a148c')+li('M42 52q8 5 16 0','#ad1457',1.8)+li('M45 51v3M48 52v3M52 52v3M55 51v3','#ad1457',1)+el(50,33,2,null,'#e91e63')+
    pt('chapeu',50,30,el(50,28,34,6.5,'#4a0d2b')+ca('M36 28q0-14 14-14t14 14q-14 5-28 0z','#6a0f3a')+el(38,24,5.5,null,'#ff5252')+el(47,21,5,null,'#ffb300')+el(56,22,5.4,null,'#e040fb')+el(38,24,2,null,'#fff59d')+el(47,21,1.8,null,'#fff')+el(56,22,2,null,'#fff59d')+ca('M62 24q14-16 20-6-8 0-14 9z','#26c6da')))),
 chorona:()=>pt('corpo',50,80,ca('M34 60q16-10 32 0 2 26 12 46-6 10-12 2-6 10-14 2-6 10-14 0-6 8-14-4 10-20 10-46z','#e1f1f7','opacity=".9"')+ca('M42 62q8-4 16 0l4 40q-12 4-24 0z','#c3dde8','opacity=".8"')+braco('be',36,64,20,6,'#e1f1f7','#cfe3ea',20)+braco('bd',64,64,20,6,'#e1f1f7','#cfe3ea',-20)+
   pt('cab',50,58,ca('M30 40q-2-28 20-28t20 28q4 20 0 44-6 2-8-6V44H38v34q-2 8-8 6-4-24 0-44z','#1b1b2f')+el(50,42,13,15,'#dcebf0')+ca('M36 38q2-18 14-20 12 2 14 20-8-12-14-12t-14 12z','#1b1b2f')+olhos(44.5,55.5,42,4,{b:'#90a4ae',p:'#102027'})+li('M44 47v8M56 47v8','#4fc3f7',2.2)+pt('boca',50,54,el(50,53,3,2.6,'#37474f')))),
 banshee:()=>pt('corpo',50,80,ca('M36 58q14-8 28 0 0 24 10 50-6 8-10 0-6 9-14 0-8 9-14 0-4 8-10 0 10-26 10-50z','#9ccc9c','opacity=".88"')+braco('be',37,62,24,6,'#b7ddb7','#d8efd8',50)+braco('bd',63,62,24,6,'#b7ddb7','#d8efd8',-50)+
   pt('cab',50,56,pt('cabelo',50,40,ca('M50 10q18 0 22 14 12-2 20-10-4 14-16 18 10 2 16 10-14 4-24-2 2 14 8 22-14-2-20-16H44q-6 14-20 16 6-8 8-22-10 6-24 2 6-8 16-10Q12 28 8 14q8 8 20 10 4-14 22-14z','#cfd8dc'))+el(50,38,12.5,15,'#e3f3e3')+olhos(45,55.5,35,3.8,{b:'#1b2e1b',p:'#76ff03',rp:1.6,luz:0})+pt('boca',50,42,el(50,46,4,5,'#14281a')))),
 dullahan:()=>pt('pe',43,92,re(38.5,90,9,22,3,'#212121')+re(37,106,14,10,4,'#111'))+pt('pd',58,92,re(53.5,90,9,22,3,'#212121')+re(52,106,14,10,4,'#111'))+
  pt('corpo',50,92,ca('M34 48Q20 80 24 108q12 4 20 0V52zM66 48q14 32 10 60-12 4-20 0V52z','#1a237e')+re(36,48,28,46,6,'#263238')+li('M50 52v38','#ffca28',2,'stroke-dasharray="1 7"')+ca('M36 50l14 10 14-10-4-8H40z','#3949ab')+el(50,43,9,3,'#7f0000')+pt('toco',50,43,ca('M44 43q6-14 5-18 8 8 7 18z','#69f0ae','opacity=".8"'))+braco('be',37,54,26,8,'#263238','#111',12)+
   pt('bd',64,56,`<g transform="rotate(-38 64 56)">`+re(60,54,8,22,4,'#263238')+'</g>')+pt('cab',78,82,el(79,74,13,12.5,'#ff9800')+li('M79 62v24M71 64q-6 10 0 20M87 64q6 10 0 20','#e65100',1.8)+re(77.5,57,3.6,6,1,'#558b2f')+ca('M72 73l3-6 3 6zM81 73l3-6 3 6z','#fff59d')+pt('olho',79,71,'')+pt('boca',79,79,ca('M70 77l4 2 3-2 3 2 3-2 4 2 2-3q-1 8-10 8t-10-8z','#fff59d')))),
 gargula:()=>pt('asae',38,60,ca('M40 62Q18 34 6 40q6 6 2 12 8 0 8 10 8-2 10 8 8-4 14 4z','#607d8b'))+pt('asad',62,60,ca('M60 62q22-28 34-22-6 6-2 12-8 0-8 10-8-2-10 8-8-4-14 4z','#607d8b'))+pt('pe',38,96,el(36,104,11,12,'#78909c')+el(38,115,9,3.6,'#546e7a'))+pt('pd',62,96,el(64,104,11,12,'#78909c')+el(62,115,9,3.6,'#546e7a'))+
  pt('corpo',50,104,ca('M32 100q-2-40 18-42 20 2 18 42-18 8-36 0z','#90a4ae')+li('M42 74q8 4 16 0M41 84q9 4 18 0','#607d8b',2)+braco('be',36,72,28,8,'#90a4ae','#78909c',6)+braco('bd',64,72,28,8,'#90a4ae','#78909c',-6)+
   pt('cab',50,60,ca('M34 34Q26 22 32 12q4 10 12 14zM66 34q8-12 2-22-4 10-12 14z','#b0bec5')+ca('M32 40q0-16 18-16t18 16q2 20-18 22-20-2-18-22z','#90a4ae')+ca('M30 40l-9-6 10-1zM70 40l9-6-10-1z','#78909c')+olhos(43,57,40,4,{b:'#ffb74d',p:'#263238',rp:1.8})+li('M37 34l9 3M63 34l-9 3','#546e7a',3)+li('M41 52q9 4 18 0','#455a64',2)+ca('M43 53l2-6 2 6zM53 53l2-6 2 6z','#eceff1'))+el(34,94,5,3,'#7cb342','opacity=".7"')+el(60,66,4,2.4,'#7cb342','opacity=".7"')),
 kappa:()=>perna('pe',42,94,18,8,'#66bb6a','#ffa726',9)+perna('pd',58,94,18,8,'#66bb6a','#ffa726',9)+
  pt('corpo',50,94,el(44,78,22,20,'#6d4c41')+li('M28 70l12 4M26 82l14-2M34 92l8-8','#4e342e',2)+el(53,78,16,19,'#c5e1a5')+li('M41 72h24M40 81h26M44 90h19','#9ccc65',1.6)+braco('be',37,66,22,7,'#66bb6a','#ffa726',22)+braco('bd',65,66,22,7,'#66bb6a','#ffa726',-26)+
   pt('cab',50,60,ca('M28 34q0-12 22-12t22 12l3 10-6-3-3 6-4-6H38l-4 6-3-6-6 3z','#263238')+el(50,42,17,15,'#66bb6a')+pt('prato',50,24,el(50,25,16,5.4,'#b0bec5')+pt('agua',50,25,el(50,24.4,13,3.8,'#29b6f6')+el(45,23.6,4,1,'#e1f5fe')))+olhos(42,58,40,4.6,{p:'#1b5e20'})+ca('M42 47q8-5 20 1-8 7-20-1z','#ffb300')+li('M43 48q9 2 18 0','#e65100',1.4))),
 jiangshi:()=>pt('pernas',50,92,re(40,90,9,22,3,'#1a237e')+re(51,90,9,22,3,'#1a237e')+el(45,114,7,4,'#111')+el(57,114,7,4,'#111'))+
  pt('corpo',50,92,ca('M34 56h32l5 44q-21 6-42 0z','#283593')+re(40,64,20,18,2,'#ffb300')+li('M44 69h12M44 73h12M44 77h12','#b71c1c',1.8)+pt('bd',64,63,re(62,59,28,9,3,'#303f9f')+re(86,59,7,9,3,'#a5d6a7')+li('M92 61h5M92 64h5M92 67h5','#eceff1',1.4))+pt('be',36,66,re(36,63,30,9,3,'#3949ab')+re(64,63,7,9,3,'#b9e0bb')+li('M70 65h5M70 68h5M70 71h5','#eceff1',1.4))+
   pt('cab',50,56,el(50,40,14,16,'#b9d8bb')+olhos(44,57,40,3.8,{p:'#4a148c',rp:1.6})+el(39,47,3,2,'#ef9a9a','opacity=".8"')+el(62,47,3,2,'#ef9a9a','opacity=".8"')+li('M45 50h11','#37474f',1.8)+ca('M34 28q16 7 32 0l-3-10q-13-6-26 0z','#1a1a2e')+ca('M30 28q20 8 40 0 0 5-3 6-17 6-34 0-3-1-3-6z','#b71c1c')+el(50,14,3,null,'#e53935')+pt('talisma',51,28,re(46,27,11,24,1,'#ffeb3b')+li('M51.5 30v4M48.5 36h6M51.5 36v5M48.5 44l6 3M54.5 44l-6 3','#c62828',1.5)))),
 kasa:()=>pt('pe',50,86,re(46.5,84,7,24,3,'#ffcc9c')+re(40,108,22,4,1.5,'#6d4c41')+re(43,112,3.6,5,0,'#4e342e')+re(55,112,3.6,5,0,'#4e342e')+li('M48 108l3-4 4 4','#c62828',2))+
  pt('corpo',50,88,braco('be',34,62,18,5,'#ffcc9c','#ffcc9c',36)+braco('bd',66,62,18,5,'#ffcc9c','#ffcc9c',-36)+pt('guarda',50,12,ca('M50 10L22 82q7 7 13 1 6 7 15 1 8 7 15 0 7 6 13-2z','#7b1fa2')+ca('M50 10L36 84q7 5 14 0zM50 10l15 74q7 5 13-2z','#9c27b0')+li('M50 10L36 82M50 10v74M50 10l15 73','#4a0072',1.4)+re(48,4,4,9,2,'#ffca28'))+
   pt('cab',50,52,olhos(50,null,46,9.5,{p:'#b71c1c',rp:4.4})+pt('palp',50,38,'')+li('M40 34q10-6 20 0','#4a0072',2.4)+pt('boca',50,62,ca('M38 60q12 6 24 0-2 9-12 9t-12-9z','#3b0a45')+pt('lingua',52,64,ca('M47 63q5 3 10 0l1 17q-6 6-12 0z','#ff5c7a')+li('M52 66v11','#d81b60',1.4))))),
 anansi:()=>pt('pernas',50,78,pt('pe',36,80,li('M38 76Q18 58 12 86l-4 30','#4e342e',4)+li('M38 82Q24 74 22 96l-2 20','#5d4037',4)+li('M40 88q-8 4-6 28','#4e342e',4))+pt('pd',64,80,li('M62 76q20-18 26 10l4 30','#4e342e',4)+li('M62 82q14-8 16 14l2 20','#5d4037',4)+li('M60 88q8 4 6 28','#4e342e',4)))+
  pt('corpo',50,90,el(50,86,19,17,'#3e2723')+ca('M36 80l7 6 7-8 7 8 7-6v10l-7 6-7-7-7 7-7-6z','#ffb300')+ca('M36 92l7 5 7-6 7 6 7-5q-4 10-14 10t-14-10z','#d32f2f')+pt('be',36,70,li('M38 70Q22 62 20 48','#5d4037',4.4)+el(20,46,4,null,'#5d4037'))+pt('bd',64,70,li('M62 70q16-8 18-22','#5d4037',4.4)+el(80,46,4,null,'#5d4037'))+
   pt('cab',50,66,el(50,50,16,14,'#5d4037')+olhos(43,57,48,4.8)+el(37,41,2.2,null,'#fff')+el(37,41,1,null,'#000')+el(63,41,2.2,null,'#fff')+el(63,41,1,null,'#000')+li('M43 57q7 5 14 0','#fff',2.2)+pt('chapeu',50,38,re(37,24,26,13,3,'#2e7d32')+re(37,31,26,4,0,'#ffca28')+el(50,37,16,2.6,'#1b5e20')))),
 chupacabra:()=>pt('cauda',30,96,li('M34 94Q12 96 12 78','#7a8f6a',4))+pt('pe',40,96,ca('M36 86q-8 8-2 16l-4 12h12l2-12 4-14z','#7a8f6a'))+pt('pd',58,96,ca('M54 86q-8 8-2 16l-4 12h12l2-12 4-14z','#8aa079'))+
  pt('corpo',50,92,ca('M34 70l-10-8 9-1-7-9 10 3-3-11 10 7 1-10 9 12z','#c62828')+ca('M34 88q0-30 20-32 16 2 14 24 0 14-14 16-18 2-20-8z','#8aa079')+braco('be',44,68,18,5.4,'#7a8f6a','#59694c',10)+braco('bd',62,68,18,5.4,'#8aa079','#59694c',-24)+
   pt('cab',58,58,ca('M38 42q2-20 24-20 22 2 22 18 0 12-14 16-10 4-20 0-12-4-12-14z','#8aa079')+ca('M50 40q0-9 9-10 5 6 0 13-6 3-9-3zM66 32q9-1 13 6-3 7-10 4-5-4-3-10z','#b71c1c')+pt('olho',62,38,el(56,36,1.8,null,'#fff')+el(72,36,1.8,null,'#fff'))+pt('boca',66,48,li('M56 50q10 4 22-3','#3d4a33',2)+ca('M60 50l1.6 8 2-7zM71 49l2 7 2-9z','#fff')))),
 guarda:()=>perna('pe',43,92,20,9,'#1a237e','#111',8)+perna('pd',58,92,20,9,'#1a237e','#111',8)+
  pt('corpo',50,92,re(34,56,32,38,8,'#283593')+li('M50 58v28','#ffca28',2,'stroke-dasharray="1 6"')+re(33,85,34,5,1,'#111')+re(46,84,8,7,1,'#ffca28')+ca('M38 64l2.4 4.6 5 .6-3.7 3.4 1 5-4.7-2.4-4.6 2.4 1-5-3.7-3.4 5-.6z','#ffca28','transform="translate(3 -2) scale(.95)"')+braco('be',36,62,24,8,'#283593','#f0c7a0',14)+
   pt('bd',64,63,re(62,59,20,8,4,'#283593')+el(83,63,4.6,null,'#f0c7a0')+pt('lanterna',84,62,ca('M97 58l70-26v64L97 68z','url(#pers-feixe)','class="pers-feixe"')+re(82,59,12,8,2,'#424242')+re(93,57,5,12,1.5,'#757575')))+
   pt('cab',50,56,el(50,41,14.5,15,'#f0c7a0')+el(35.5,42,3,4,'#e3b48a')+el(64.5,42,3,4,'#e3b48a')+olhos(44.5,56.5,40,3.6)+ca('M40 48q5-4 10-1 5-3 11 1-5 4-11 2-5 2-10-2z','#5d4037')+pt('boca',50,53,li('M46 53q4 2 8 0','#8d4f35',1.8))+pt('quepe',50,30,NAT()?ca('M33 31q0-19 19-20 16 0 23 13-9-5-10 7z','#d32f2f')+ca('M52 11q14 2 23 13-9-5-10 7-2-12-13-20z','#a31515')+el(75,26,4.6,null,'#fff')+re(30,27,40,8,4,'#fff')+el(50,24,3.4,null,'#ffca28'):ca('M32 32q-3-16 18-16t18 16z','#1a237e')+re(33,28,34,6,2,'#111')+ca('M38 34q14-5 32 1-14 5-32-1z','#0d0d0d')+el(50,23,3.6,null,'#ffca28')+pt('luz',50,16,el(50,16,3,null,'#ff1744')+el(49,15,1,null,'#fff'))))),
};
// ---- mais 19 do Dia das Bruxas
Object.assign(ARTE,{
 boto:()=>perna('pe',44,92,20,9,'#f4f1ea','#5d4037')+perna('pd',57,92,20,9,'#f4f1ea','#5d4037')+
  pt('corpo',50,92,ca('M35 60q15-8 30 0l3 34q-18 5-36 0z','#fbf8f1')+ca('M44 57h12l-6 18z','#f48fb1')+ca('M47 60h6l-1.6 4 1.6 12-3 4-3-4 1.6-12z','#26a69a')+li('M50 80v12','#d7d0c0',1.4)+el(50,84,1.2,null,'#c9b98f')+el(50,89,1.2,null,'#c9b98f')+ca('M61 68l5-3 1 5z','#ec407a')+braco('be',37,62,23,8,'#fbf8f1','#f8a5c2',18)+braco('bd',63,62,23,8,'#fbf8f1','#f8a5c2',-18)+
   pt('cab',50,58,el(50,43,14.5,15,'#f8a5c2')+ca('M56 48q11-1 13 4-6 3-13 2z','#f591b2')+li('M57 52q6 2 11 0','#c2527d',1.4)+olhos(45,57,41,3.8,{p:'#37474f'})+li('M40 35l7-1M61 35l-6-1','#c2527d',1.6)+el(41,49,3,2,'#ef6f9b','opacity=".6"')+
    pt('chapeu',50,30,el(50,31,25,5.5,'#efe6d2')+ca('M36 30q-1-16 14-16t14 16q-14 5-28 0z','#fffaf0')+ca('M36 27q14 5 28 0v4q-14 5-28 0z','#212121'))))+
  pt('morcego',50,90,'<g opacity="0">'+ca('M8 92q8-24 38-26 6-12 14-14-2 9 2 15 18 4 24 16 10 0 12 5-6 6-14 5-10 12-34 12-24 0-32-8-8 10-16 8 4-6 2-10-4-4-8-6 7-3 12 3z','#f48fb1')+ca('M34 100q22 8 44-6-8 14-30 14-10 0-14-8z','#fbd0df')+el(74,84,2,null,'#37474f')+li('M80 91q7 2 14-1','#c2527d',1.6)+ca('M52 100q-2 10-10 14 0-8 2-14z','#ec7ba3')+'</g>'),
 iara:()=>pt('cauda',50,84,ca('M38 78q12 6 24 0 6 18-6 28-10 8-24 6-12 2-16-6 8-2 16-6 8-6 6-22z','#00897b')+ca('M24 108q-16-14-20-6 4 4 6 8-6 2-6 8 10 2 22-6z','#26c6a2')+li('M42 88q8 4 16 0M40 95q9 4 16 0M36 101q10 4 16-1','#4db6ac',1.6))+
  pt('corpo',50,84,re(40,58,20,24,8,'#a9683f')+ca('M39 64q11 7 22 0v9q-11 5-22 0z','#2e7d32')+el(45,68,3.4,null,'#66bb6a')+el(55,68,3.4,null,'#66bb6a')+braco('be',40,61,20,5.6,'#a9683f','#a9683f',30)+pt('bd',60,61,`<g transform="rotate(-128 60 61)">`+re(57,59,5.8,20,2.9,'#a9683f')+el(60,80,3.6,null,'#a9683f')+'</g>'+pt('pente',74,46,re(70,38,4,13,1.4,'#ffca28')+li('M74 40h5M74 43h5M74 46h5M74 49h5','#ffca28',1.4)))+
   pt('cab',50,58,pt('cabelo',50,40,ca('M50 16q22 0 23 24 0 20 6 40-10 6-16-4V44H37v32q-4 14-14 8 4-22 4-44 1-24 23-24z','#12301f')+li('M29 46q-2 16-3 34M71 46q2 14 4 30','#1f5135',1.6))+el(50,42,13.5,14.5,'#a9683f')+ca('M36 40q0-18 14-19 14 1 14 19-6-10-14-11-8 1-14 11z','#12301f')+olhos(44.5,56,42,3.9,{p:'#1b5e20'})+li('M46 50q4 3 9 0','#6d2f1a',2)+el(38,31,4.4,null,'#ec407a')+el(38,31,1.6,null,'#fff59d')+el(32,35,3.2,null,'#ffb300'))),
 mapinguari:()=>perna('pe',36,96,18,15,'#6d4120','#4e2c14',10)+perna('pd',64,96,18,15,'#6d4120','#4e2c14',10)+
  pt('corpo',50,104,ca('M14 74q-2-46 36-48 38 2 36 48l4 30-7-4-5 9-7-6-7 8-7-6-7 7-7-7-7 6-7-8-7 6-5-9-7 4z','#7a4a26')+li('M24 48l4 6M34 40l3 6M66 42l-3 6M76 50l-4 6M28 92l4 6M70 92l-3 6','#5b3417',2.4)+braco('be',18,58,42,13,'#7a4a26','#4e2c14',14)+braco('bd',82,58,42,13,'#7a4a26','#4e2c14',-14)+li('M12 100l-2 6M17 101v6M83 101v6M88 100l2 6','#ffe0b2',2.2)+
   pt('boca',50,82,ca('M27 72q23-10 46 0 2 24-23 25T27 72z','#4a0d12')+ca('M31 72l4 9 4-10zM41 69l4 9 4-9zM51 69l4 9 4-9zM61 70l3 9 4-7zM36 91l3-8 4 10zM47 95l3-9 4 9zM58 93l3-9 4 6z','#fff8e1')+el(50,88,9,4,'#d85a5a'))+
   pt('cab',50,40,olhos(50,null,41,10,{b:'#fff59d',p:'#7f1d1d',rp:4.6})+li('M38 30q12-7 24 0','#4e2c14',4))),
 corposeco:()=>perna('pe',44,88,26,4.6,'#7b5a3c','#5a3f28',7)+perna('pd',56,88,26,4.6,'#7b5a3c','#5a3f28',7)+
  pt('corpo',50,88,ca('M38 56q12-5 24 0l-3 16 4 18-13-3-13 3 4-18z','#8a6846')+li('M41 62q9 4 18 0M42 68q8 4 16 0M43 74q7 3 14 0','#5a3f28',1.8)+ca('M36 82l28 0 2 14-6-4-3 7-6-6-5 6-4-7-7 5z','#a1887f')+braco('be',38,58,30,4.4,'#8a6846','#5a3f28',20)+braco('bd',62,58,30,4.4,'#8a6846','#5a3f28',-20)+li('M27 86l-3 7M29 87l-1 8M73 86l3 7M71 87l1 8','#d7ccc8',1.5)+pt('galho',62,56,li('M62 57l9-12M67 50l6-1M69 47l-1-6','#6d8b3a',2)+el(73,48,3,1.8,'#8bc34a')+el(68,40,1.8,3,'#8bc34a'))+
   pt('cab',50,54,ca('M36 34q0-18 14-18t14 18l-2 12-6 10h-12l-6-10z','#8a6846')+ca('M37 24q-6 10-3 22M63 24q6 10 3 22','none','stroke="#3e2723" stroke-width="2.4"')+li('M42 18l-4-7M50 16V8M57 18l5-7','#3e2723',2.2)+el(44,37,4.6,5.2,'#1c120a')+el(56,37,4.6,5.2,'#1c120a')+pt('olho',50,37,el(44,37,1.7,null,'#d4ff7a')+el(56,37,1.7,null,'#d4ff7a'))+pt('boca',50,49,ca('M43 47q7-3 14 0-1 8-7 8t-7-8z','#1c120a')+re(45,46.6,2.4,3,.5,'#e8dcc0')+re(52,46.6,2.4,3.4,.5,'#e8dcc0')))),
 loira:()=>pt('corpo',50,90,ca('M36 58q14-7 28 0l7 48q-21 8-42 0z','#f5f7fa')+ca('M42 74l16 0M38 96q12 5 24 0','none','stroke="#cfd8dc" stroke-width="1.6"')+ca('M56 84q4 2 3 8-4 0-3-8z','#c62828','opacity=".6"')+perna('pe',44,104,10,6,'#dfe6ea','#b0bec5',6)+perna('pd',56,104,10,6,'#dfe6ea','#b0bec5',6)+braco('be',37,62,24,6,'#eef2f5','#dfe6ea',16)+braco('bd',63,62,24,6,'#eef2f5','#dfe6ea',-16)+
   pt('cab',50,58,pt('cabelo',50,34,ca('M50 14q21 0 22 24 0 18 4 36-10 5-15-3V44H39v27q-5 8-15 3 4-18 4-36 1-24 22-24z','#f9d65c')+li('M30 44q0 14-2 28M70 44q0 14 2 28M66 40q2 14 2 30','#d9ac2f',1.5))+el(50,41,13,15,'#e4ebee')+ca('M37 38q1-17 13-18 12 1 13 18-5-9-13-10-8 1-13 10z','#f9d65c')+el(44.5,41,4.6,4.4,'#90a4ae')+el(55.5,41,4.6,4.4,'#90a4ae')+olhos(44.5,55.5,41,3.4,{p:'#263238'})+el(48,48,2,1.7,'#fff')+el(52.4,48,2,1.7,'#fff')+pt('boca',50,53,li('M46 53q4-2 8 0','#7b1f2b',1.8)))),
 ceifador:()=>pt('foice',74,70,li('M76 112L70 20','#6d4c41',3.6)+ca('M70 22Q48 4 24 24q22-8 46 6z','#cfd8dc')+li('M27 22q20-10 42 4','#fff',1.4))+
  pt('corpo',50,92,ca('M34 56q16-10 32 0 2 24 12 56-6 5-10 0-5 6-9 0-5 6-9 0-5 6-9 0-5 5-9 0-5 4-10-1 10-32 12-55z','#1b1b26')+ca('M44 60q6 3 12 0l4 46q-10 4-20 0z','#262635')+braco('be',36,62,24,9,'#1b1b26','#eceff1',18)+pt('bd',64,62,`<g transform="rotate(-40 64 62)">`+re(59.5,60,9,18,4,'#1b1b26')+el(64,79,4.2,null,'#eceff1')+'</g>')+
   pt('cab',50,58,ca('M29 56Q24 14 52 12q24 4 19 44-20 9-42 0z','#14141d')+el(50,40,13.5,15.5,'#0a0a10')+el(50,41,11.5,13,'#f2efe2')+el(45,40,3.8,4.2,'#14141d')+el(55,40,3.8,4.2,'#14141d')+pt('olho',50,40,el(45,40,1.5,null,'#80d8ff')+el(55,40,1.5,null,'#80d8ff'))+ca('M48.8 47l1.2-3 1.2 3z','#14141d')+pt('boca',50,50,li('M44 50.5h12M46.5 49v3M50 49v3M53.5 49v3','#14141d',1.1)))),
 krampus:()=>pt('cauda',34,92,li('M36 92Q14 98 14 78l-4-4M14 78l5-5','#3a2a22',3.4))+perna('pe',42,92,20,11,'#4a342a','#1c1310',7)+perna('pd',59,92,20,11,'#4a342a','#1c1310',7)+
  pt('corpo',50,92,pt('cesto',30,60,ca('M12 52h22l-3 32H15z','#8d6e63')+li('M13 60h20M14 68h18M15 76h16M20 52v32M27 52v32','#5d4037',1.6)+el(23,49,10,4,'#4e342e'))+ca('M31 62q19-12 38 0l-2 34-6-3-5 5-6-5-6 5-5-5-6 3z','#4a342a')+li('M36 74l5 4M50 70l4 5M60 76l-4 5M42 86l4 4','#2e1f18',2)+li('M33 70q16 12 34 2','#9e9e9e',3,'stroke-dasharray="1 5"')+braco('be',34,64,26,9,'#4a342a','#2e1f18',18)+pt('bd',66,64,`<g transform="rotate(-52 66 64)">`+re(61.5,62,9,22,4.5,'#4a342a')+el(66,85,5,null,'#2e1f18')+'</g>'+pt('varas',84,78,li('M84 78l10-26M84 78l4-28M84 78l16-20M84 78l-3-26','#8d6e63',1.8)+li('M82 73l6 3','#c62828',3)))+
   pt('cab',50,60,ca('M37 28Q22 22 24 2q8 12 20 20zM63 28q15-6 13-26-8 12-20 20z','#d7ccc8')+li('M28 14l5-3M31 19l5-4M72 14l-5-3M69 19l-5-4','#8d7b74',1.6)+ca('M31 38q0-18 19-18t19 18q1 14-7 20-12 8-24 0-8-6-7-20z','#5d4236')+ca('M31 40l-9-3 8-6zM69 40l9-3-8-6z','#5d4236')+olhos(42.5,57.5,37,4.2,{b:'#ffeb3b',p:'#b71c1c',rp:1.8})+li('M36 30l9 4M64 30l-9 4','#1c1310',3)+el(50,45,4.4,3,'#2e1f18')+pt('boca',50,52,ca('M39 50q11 5 22 0-2 10-11 10t-11-10z','#2a0b0b')+ca('M41 51l2 5 2-4zM55 52l2 4 2-5z','#fff')+pt('lingua',50,54,ca('M46 54h8q3 14-2 24-3 4-5-1 2-12-1-23z','#e53950')+li('M50 56q2 10 0 20','#b71c36',1.2))))),
 medusa:()=>pt('corpo',50,92,ca('M36 58q14-7 28 0 0 16 4 30 6 18 2 26-20 6-40 0-4-8 2-26 4-14 4-30z','#f3ead2')+li('M44 62l-6 48M50 64v48M56 62l6 48','#d6c79d',1.4)+re(38,80,24,4,1.5,'#c9a227')+braco('be',37,62,22,6.4,'#8bbf6a','#8bbf6a',24)+braco('bd',63,62,22,6.4,'#8bbf6a','#8bbf6a',-24)+
   pt('cab',50,58,pt('cobras',50,34,['M40 32Q22 34 24 20q2-8-6-8','M44 27Q34 12 40 6q4-3 0-6','M50 25q-2-12 4-18 3-3 0-6','M56 27q10-10 6-20 0-4 4-6','M60 32q16 0 14-14 0-6 6-6','M38 40q-14 6-20-2-3-4-8-1','M62 40q14 6 20-2 3-4 8-1'].map((d,i)=>li(d,i%2?'#558b2f':'#689f38',5.4)).join('')+[[18,12],[40,1],[54,1],[66,1],[80,12],[10,37],[90,37]].map(([x,y])=>el(x,y,4.2,3.2,'#7cb342')+el(x-1,y-.6,.9,null,'#ffeb3b')+el(x+1.4,y-.6,.9,null,'#ffeb3b')).join(''))+el(50,42,14,15,'#9ccc65')+olhos(44,56,40,4.4,{b:'#fff59d',p:'#c62828',rp:1.6})+li('M38 34l8 2M62 34l-8 2','#33691e',2)+pt('boca',50,50,li('M44 50q6 4 12 0','#33691e',2)+ca('M46 51l1.4 3.4 1.4-3zM51.4 51.4l1.4 3.4 1.4-3.6z','#fff')))),
 kelpie:()=>pt('pt1',28,86,re(24,84,8,30,3,'#0d3b3a')+el(29,115,6,3,'#062423'))+pt('pt2',40,86,re(36,84,8,30,3,'#125250')+el(41,115,6,3,'#062423'))+pt('pt3',64,86,re(60,84,8,30,3,'#0d3b3a')+el(65,115,6,3,'#062423'))+pt('pt4',74,86,re(70,84,8,30,3,'#125250')+el(75,115,6,3,'#062423'))+
  pt('corpo',50,84,pt('rabo',22,72,ca('M24 68q-18 0-18 22 0 12-4 18 12-2 14-14 2-10 10-14z','#2e7d5b')+li('M18 76q-8 8-8 22','#66bb9a',1.6))+el(48,76,28,16,'#176662')+ca('M60 78Q66 54 70 36l16 4q2 24-12 44z','#176662')+
   pt('cab',74,42,ca('M66 40q0-14 12-16 8-2 12 6l8 14q1 7-6 7-10-1-14-4-6 6-12 2z','#1b7a75')+ca('M70 27l1-11 7 9z','#176662')+olhos(80,null,33,3.4,{b:'#b2ff9e',p:'#0a2d2b',rp:1.6})+el(94,45,1.4,null,'#062423')+li('M86 49q5 1 9-1','#062423',1.4)+pt('cabelo',68,34,ca('M72 22q-14 0-16 16-6 10-4 26 8-2 8-14 0 10 6 12 0-12 2-20 4-10 4-20z','#2e7d5b')+li('M64 32q-6 10-6 24M68 34q-4 8-3 22','#66bb9a',1.6)))+li('M30 90q0 6-3 10M44 92q0 8-2 12M58 91q1 6-1 11','#4fc3f7',2,'opacity=".8"')),
 nuckelavee:()=>pt('pt1',26,88,re(22,86,8,28,3,'#7c1f1f')+el(27,115,6,3,'#2b0c0c'))+pt('pt2',38,88,re(34,86,8,28,3,'#96302b')+el(39,115,6,3,'#2b0c0c'))+pt('pt3',64,88,re(60,86,8,28,3,'#7c1f1f')+el(65,115,6,3,'#2b0c0c'))+pt('pt4',74,88,re(70,86,8,28,3,'#96302b')+el(75,115,6,3,'#2b0c0c'))+
  pt('corpo',50,86,el(48,80,29,14,'#a63a33')+li('M24 78q12-8 24-2t26 0M30 86q14 4 34-1','#f4c542',1.6)+ca('M66 80q6-12 14-20l14 6q-2 12-16 22z','#a63a33')+el(90,64,10,7,'#96302b')+olhos(91,null,61,4,{b:'#ff5252',p:'#3b0000',rp:1.6})+pt('boca2',94,68,ca('M88 67q7 3 12-1-2 7-8 7z','#2b0c0c'))+
   pt('torso',46,70,ca('M36 46q10-5 20 0l2 26q-12 5-24 0z','#b5473f')+li('M40 52l6 18M52 50l-4 20','#f4c542',1.5)+braco('be',36,50,44,6,'#b5473f','#7c1f1f',30)+braco('bd',57,50,44,6,'#b5473f','#7c1f1f',-30)+
    pt('cab',46,46,el(46,32,15,14,'#a63a33')+olhos(40,52,31,3.6,{b:'#ffd54f',p:'#3b0000',rp:1.6})+li('M36 24q8 5 20 0','#f4c542',1.4)+pt('boca',46,40,ca('M35 38q11 5 22 0-2 8-11 8t-11-8z','#2b0c0c')+ca('M38 39l2 4 2-3zM50 40l2 3 2-4z','#fff'))))),
 tengu:()=>pt('asae',40,64,ca('M40 64Q18 42 4 50q6 4 4 10 7 0 8 8 7-1 10 7 6-4 14 0z','#212121')+li('M10 56l24 10M18 66l18 4','#424242',1.6))+pt('asad',60,64,ca('M60 64q22-22 36-14-6 4-4 10-7 0-8 8-7-1-10 7-6-4-14 0z','#212121')+li('M90 56L66 66M82 66l-18 4','#424242',1.6))+perna('pe',43,94,16,9,'#eceff1','#5d4037',8)+perna('pd',58,94,16,9,'#eceff1','#5d4037',8)+re(37,114,14,3,1,'#5d4037')+re(52,114,14,3,1,'#5d4037')+
  pt('corpo',50,94,ca('M35 58q15-8 30 0l3 38q-18 6-36 0z','#f5f0e1')+ca('M44 56l6 12 6-12z','#1a237e')+re(34,80,32,6,2,'#c62828')+el(41,68,3.6,null,'#ff7043')+el(59,68,3.6,null,'#ff7043')+braco('be',37,62,22,8,'#f5f0e1','#e53935',22)+pt('bd',63,62,`<g transform="rotate(-44 63 62)">`+re(59,60,8,20,4,'#f5f0e1')+el(63,81,4.2,null,'#e53935')+'</g>'+pt('leque',78,76,ca('M78 78q-12-8-12-20 6 2 8 6 0-8 4-12 5 4 5 12 3-4 9-5-1 12-14 19z','#43a047')+li('M78 78v-22M78 78l-8-16M78 78l9-15','#1b5e20',1.2)))+
   pt('cab',50,58,ca('M34 40q-4 14 2 22l6-6zM66 40q4 14-2 22l-6-6z','#eceff1')+el(50,40,15.5,16,'#e53935')+pt('nariz',56,43,re(54,40,30,6.4,3.2,'#ff5a4e')+el(84,43.2,3.6,3.4,'#ff8a80'))+olhos(44,58,37,4,{b:'#fff59d',p:'#1a1022',rp:1.7})+ca('M36 32q8-6 13 1-7-1-13-1zM64 32q-8-6-13 1 7-1 13-1z','#fafafa')+li('M43 51q8 4 15 0','#7f0000',2)+ca('M42 54q8 6 16 0-2 12-8 14-6-2-8-14z','#eceff1')+re(44,17,12,9,2,'#111')+li('M44 24l-8 6M56 24l8 6','#111',1.4))),
 leprechaun:()=>perna('pe',44,94,16,7,'#fafafa','#212121',8)+perna('pd',57,94,16,7,'#fafafa','#212121',8)+re(41,113,7,3,.8,'#ffca28')+re(55,113,7,3,.8,'#ffca28')+
  pt('corpo',50,94,ca('M35 62q15-8 30 0l2 34q-17 6-34 0z','#2e7d32')+re(34,82,32,5,1,'#1b1b1b')+re(46,80.6,8,8,1.4,'#ffca28')+re(48,82.6,4,4,.6,'#1b1b1b')+el(50,70,1.4,null,'#ffca28')+el(50,76,1.4,null,'#ffca28')+braco('be',37,65,20,7.6,'#388e3c','#f3c19d',26)+braco('bd',63,65,20,7.6,'#388e3c','#f3c19d',-26)+
   pt('cab',50,62,ca('M33 44q-4 24 17 30 21-6 17-30-4 8-17 8t-17-8z','#e8622a')+el(50,46,14,13,'#f3c19d')+ca('M37 50q13 8 26 0-2 16-13 20-11-4-13-20z','#f0702e')+el(50,50,3.4,2.8,'#e8a07e')+olhos(44.5,55.5,43,3.7,{p:'#1b5e20'})+li('M40 37q4-3 8-1M60 37q-4-3-8-1','#e8622a',2.2)+pt('boca',50,56,li('M45 56q5 4 10 0','#7a2a12',2))+
    pt('chapeu',50,34,el(50,34,24,4.6,'#1b5e20')+re(36,12,28,22,3,'#2e7d32')+re(36,26,28,6,0,'#1b1b1b')+re(45,24.6,10,9,1.2,'#ffca28')+re(47.6,27,4.8,4.4,.6,'#1b1b1b')+[[59,15],[56,18],[62,18]].map(([x,y])=>el(x,y,2.6,null,'#66bb6a')).join('')+li('M59 18v5','#66bb6a',1.2)))),
 pegrande:()=>perna('pe',39,92,20,14,'#4e3524','#3a2618',12)+perna('pd',61,92,20,14,'#4e3524','#3a2618',12)+
  pt('corpo',50,96,ca('M24 66q-2-26 26-28 28 2 26 28l3 34-6-3-5 6-6-5-6 5-6-5-6 5-6-5-6 5-5-6-6 3z','#5f422e')+ca('M38 62q12-6 24 0l2 26q-14 8-28 0z','#7a5a42')+braco('be',26,56,42,11,'#5f422e','#3a2618',12)+braco('bd',74,56,42,11,'#5f422e','#3a2618',-12)+
   pt('cab',50,48,ca('M32 34q0-22 18-22t18 22q3 16-6 22-12 6-24 0-9-6-6-22z','#5f422e')+el(50,37,12.5,12,'#8a6a50')+olhos(44.5,55.5,33,3.4,{p:'#1b120b'})+li('M38 26q12-6 24 0','#3a2618',3.6)+el(50,40,3.6,2.4,'#3a2618')+pt('boca',50,46,li('M44 46q6 3 12 0','#3a2618',2)))),
 gatopreto:()=>pt('rabo',26,96,ca('M28 100Q6 96 10 72q2-10 10-8 4 4-2 8-4 14 12 18z','#17141d'))+pt('pe',36,100,re(32,98,7,18,3,'#17141d')+re(41,98,7,18,3,'#221d2b')+el(37,116,5,2.6,'#17141d')+el(46,116,5,2.6,'#221d2b'))+pt('pd',62,100,re(58,98,7,18,3,'#17141d')+re(67,98,7,18,3,'#221d2b')+el(63,116,5,2.6,'#17141d')+el(72,116,5,2.6,'#221d2b'))+
  pt('corpo',50,104,ca('M24 98q-2-22 24-22 24 0 28 14 2 14-4 18-24 5-44 0-4-4-4-10z','#17141d')+
   pt('cab',72,82,ca('M57 66l-1-18 12 9zM87 66l1-18-12 9z','#17141d')+ca('M60 60l0-7 5 4zM84 60l0-7-5 4z','#f48fb1')+el(72,69,17,14.5,'#1d1925')+olhos(65,79,67,4.8,{b:'#ffeb3b',p:'#17141d',rp:1.5,ry:5.4})+ca('M70 73.6h4l-2 2.4z','#f48fb1')+pt('boca',72,77,li('M68 78q2 2 4-1 2 3 4 1','#8b8397',1.4))+li('M56 72l-9-2M56 76l-9 2M88 72l9-2M88 76l9 2','#8b8397',1))+el(66,84,2.6,null,'#ffca28')+li('M58 80q8 6 18 4','#c62828',2.4)),
 corvo:()=>pt('pe',46,100,li('M46 98v14M46 112l-6 4M46 112l1 5M46 112l7 3','#ffb300',2.2))+pt('pd',56,100,li('M56 98v14M56 112l-6 4M56 112l1 5M56 112l7 3','#ffb300',2.2))+
  pt('corpo',50,100,ca('M22 104L10 114l16 0 12-6z','#15151f')+ca('M22 100q4-26 30-30 22 2 20 18-2 16-22 18-18 2-28-6z','#1d1d2b')+
   pt('cab',66,74,el(66,66,14,13,'#1d1d2b')+ca('M78 60q14 2 17 9-10 2-18 2z','#37474f')+pt('boca',78,70,ca('M77 69q8 2 15 2-6 5-14 4z','#263238'))+olhos(69,null,62,3.8,{b:'#fff59d',p:'#15151f',rp:1.7})+li('M58 54l-4-5M62 52l-1-6M66 52l2-6','#1d1d2b',2.6))+
   pt('asae',44,80,ca('M56 78Q32 74 20 98q8 0 10-2 2 4 8 2 2 4 8 0 14-6 10-20z','#2a2a3d')+li('M28 94q10-10 24-10M36 97q8-8 18-8','#45455f',1.4))+pt('asad',44,80,''))+el(50,118,0,0,'none'),
 krasue:()=>pt('visceras',50,66,ca('M46 60q-10 16 2 26 10 8 0 18-6 6-2 12','none','stroke="#e35d6a" stroke-width="5" stroke-linecap="round"')+ca('M54 60q10 14 0 26-10 10 2 18 6 6 0 10','none','stroke="#f28b82" stroke-width="4" stroke-linecap="round"')+ca('M50 74q-9-10-1-13 5 0 5 4 4-4 7 0 2 6-11 9z','#ff5a6e')+el(41,70,5,7,'#ff9aa2')+el(60,72,5,7,'#ff9aa2')+pt('brilho',50,84,el(50,84,20,26,'#ff6f61','opacity=".22"')+el(50,84,10,18,'#ffca80','opacity=".28"')))+
  pt('corpo',50,60,pt('cab',50,58,ca('M50 12q23 0 24 26 1 18 8 28-14 4-20-10V44H38v12q-6 14-20 10 7-10 8-28 1-26 24-26z','#17131f')+el(50,40,14.5,17,'#f2dcc0')+ca('M35 36q2-18 15-19 13 1 15 19-7-9-15-10-8 1-15 10z','#17131f')+olhos(43.5,56.5,40,4,{p:'#b71c1c',rp:1.8})+li('M39 34l7-1M61 34l-7-1','#17131f',1.6)+el(40,47,3,2,'#ef9a9a','opacity=".7"')+el(60,47,3,2,'#ef9a9a','opacity=".7"')+pt('boca',50,50,ca('M43 49q7 3 14 0-1 6-7 6t-7-6z','#a3182c')+ca('M45 50l1.2 3.4 1.4-3zM52.6 50.4l1.2 3 1.4-3.6z','#fff'))+re(46,56,8,5,2,'#f2dcc0'))),
 holandes:()=>perna('pe',43,92,22,9,'#37575a','#1d3336',8)+pt('pd',58,92,li('M58 92v22','#8d6e63',4.6)+el(58,115,4.4,2.6,'#5d4037'))+
  pt('corpo',50,94,ca('M32 60q18-9 36 0 2 24 8 44-6 4-9-1-4 6-8 0h-18q-4 6-8 0-3 5-9 1 6-20 8-44z','#1f4a4f')+ca('M42 58h16l2 36H40z','#c9d7c5')+li('M50 60v32','#93a894',1.4)+[66,74,82].map(y=>el(39,y,1.9,null,'#ffca28')+el(61,y,1.9,null,'#ffca28')).join('')+re(37,86,26,4.6,1,'#4e342e')+re(47,85,7,7,1.2,'#ffca28')+li('M36 98q4 5 2 12M64 96q-3 6 0 12','#4db6a0',2.4)+el(35,72,2.6,2.2,'#d7ccc8')+el(66,80,2.6,2.2,'#d7ccc8')+braco('be',35,63,24,8.6,'#1f4a4f','#8fc4b4',18)+
   pt('bd',65,63,`<g transform="rotate(-58 65 63)">`+re(60.7,61,8.6,20,4,'#1f4a4f')+el(65,82,4.4,null,'#8fc4b4')+'</g>'+pt('lanterna',83,73,li('M83 73v5','#5d4037',1.8)+re(77,78,12,3,1,'#5d4037')+re(78,81,10,12,2,'#b2ff59','opacity=".85"')+el(83,87,3.4,4.6,'#f4ff81')+re(77,93,12,3,1,'#5d4037')+el(83,87,13,null,'#b2ff59','opacity=".18"')))+
   pt('cab',50,60,ca('M35 44q-3 18 4 26 2-4 4-2 1 8 6 10 2-6 4-6 4 2 5 6 5-6 5-12 4 0 5-4 2-8-1-18z','#cfe0d6')+li('M42 62q0 8 3 12M50 64v12M58 62q0 6-2 11','#8fb0a3',1.6)+el(50,43,14.5,14,'#8fc4b4')+el(44,41,4.4,null,'#12292b')+olhos(56.5,null,41,4,{b:'#e6ff8a',p:'#12292b',rp:1.6})+li('M31 35L48 39','#12292b',1.8)+ca('M47 46q3-3 6 0l-1 4h-4z','#74ab9b')+pt('boca',50,54,ca('M43 53q7 3 14 0-1 6-7 6t-7-6z','#12292b')+re(46,53.6,2.4,2.4,.4,'#ffca28'))+
    pt('chapeu',50,32,ca('M20 34q8-22 30-22t30 22q-14-8-30-8t-30 8z','#17343a')+ca('M22 33q12-9 28-9t28 9','none','stroke="#ffca28" stroke-width="2"')+el(50,19.5,3.8,3.6,'#eceff1')+el(48.6,19.4,.9,null,'#17343a')+el(51.4,19.4,.9,null,'#17343a')+li('M45 25l10-3M45 22l10 3','#eceff1',1.6)))),
});
// ---- o Natal do mundo todo
const barba=(d,f='#fafafa',s='#dfe5ea')=>ca(d,f)+'';
Object.assign(ARTE,{
 noel:()=>perna('pe',42,92,20,11,'#c62828','#1b1b1b',9)+perna('pd',59,92,20,11,'#c62828','#1b1b1b',9)+
  pt('corpo',50,94,pt('saco',24,66,ca('M10 96Q0 62 22 54q18-2 18 20l-2 24q-16 6-28-2z','#8d5a2b')+li('M20 56q6 4 12 0','#ffd54f',2.6))+ca('M29 66q21-16 42 0 6 20 1 32-22 7-44 0-5-12 1-32z','#d32f2f')+re(46.5,60,7,40,2,'#fff')+ca('M27 94q23 8 46 0v7q-23 8-46 0z','#fff')+re(27,82,46,7,2,'#1b1b1b')+re(44.5,80.5,11,10,2,'#ffca28')+re(47.5,83.5,5,4,1,'#1b1b1b')+braco('be',31,66,23,9.4,'#d32f2f','#2e7d32',26)+braco('bd',69,66,23,9.4,'#d32f2f','#2e7d32',-26)+
   pt('cab',50,60,el(50,44,15,14,'#f6c9a6')+ca('M34 46q-4 26 16 32 20-6 16-32-4 8-16 7-12 1-16-7z','#fff')+li('M42 62q2 8 5 11M58 62q-2 8-5 11','#dfe5ea',1.6)+ca('M40 52q5-4 10 0 5-4 10 0-2 6-10 3-8 3-10-3z','#fff')+el(50,48.6,3.6,2.8,'#ef9a80')+el(39.5,48,3,2,'#ef9a80','opacity=".7"')+el(60.5,48,3,2,'#ef9a80','opacity=".7"')+olhos(44.6,55.4,42.6,3.3,{p:'#1e4e79'})+li('M40 37q4-3 8-1M60 37q-4-3-8-1','#fff',2.6)+pt('boca',50,57,el(50,57,3,1.8,'#a33b2a'))+
    pt('gorro',50,32,ca('M34 33Q36 10 56 11q18 2 22 20-7-6-13-4l1 7z','#d32f2f')+re(32,29,36,8,4,'#fff')+el(78,33,4.6,null,'#fff')))),
 mamae:()=>perna('pe',44,100,13,7,'#fff','#5d2030',7)+perna('pd',57,100,13,7,'#fff','#5d2030',7)+
  pt('corpo',50,94,ca('M35 62q15-9 30 0l10 42q-25 8-50 0z','#b71c3a')+ca('M40 68q10 5 20 0l5 32q-15 5-30 0z','#fff')+li('M38 92q12 5 24 0','#e53935',2)+el(50,80,3,null,'#e53935')+el(46,77,3,2,'#43a047')+el(54,77,3,2,'#43a047')+ca('M36 62q14 8 28 0l-3 8q-11 5-22 0z','#fff')+braco('be',36,65,21,8,'#b71c3a','#f3c4a4',24)+pt('bd',64,65,`<g transform="rotate(-54 64 65)">`+re(60,63,8,19,4,'#b71c3a')+el(64,84,4,null,'#f3c4a4')+'</g>'+pt('bandeja',84,76,el(85,76,13,3,'#90a4ae')+[78,85,92].map(x=>el(x,72.6,3.6,2.8,'#c98a4b')+el(x,71.6,.9,null,'#fff')).join('')))+
   pt('cab',50,60,el(50,30,13,10,'#eceff1')+el(50,44,15,14.5,'#f3c4a4')+ca('M34 44q0-20 16-20t16 20q-4-11-16-11t-16 11z','#eceff1')+olhos(44.4,55.6,43,3.2,{p:'#5d4037'})+ca('M38.6 43a5.6 5 0 1 0 11.2 0a5.6 5 0 1 0-11.2 0M50.2 43a5.6 5 0 1 0 11.2 0a5.6 5 0 1 0-11.2 0','none','stroke="#c9a227" stroke-width="1.5"')+el(40,50,3,2,'#ef8f8f','opacity=".7"')+el(60,50,3,2,'#ef8f8f','opacity=".7"')+pt('boca',50,53,li('M45 52.6q5 4 10 0','#a0303a',2))+ca('M58 25q8-6 9 1-3 5-9-1zM58 25q-7-5-7 2 3 4 7-2z','#d32f2f'))),
 rena:()=>pt('pt1',30,84,re(26,82,7,32,3,'#7a4d2a')+re(25.5,110,8,8,2,'#3b2414'))+pt('pt2',40,84,re(36,82,7,32,3,'#8d5c35')+re(35.5,110,8,8,2,'#3b2414'))+pt('pt3',62,84,re(58,82,7,32,3,'#7a4d2a')+re(57.5,110,8,8,2,'#3b2414'))+pt('pt4',72,84,re(68,82,7,32,3,'#8d5c35')+re(67.5,110,8,8,2,'#3b2414'))+
  pt('corpo',50,84,pt('rabo',23,68,ca('M25 70q-10-4-10-12 8 0 12 6z','#f3e6d3'))+el(48,74,27,15,'#8d5c35')+el(48,82,18,6,'#c99b6d')+ca('M60 76Q64 54 68 42l15 4q0 22-10 36z','#8d5c35')+ca('M58 66q10 8 20 2l1 6q-11 6-23-2z','#1565c0')+[62,68,74].map(x=>el(x,73+(x===68?1:0),2.6,null,'#ffca28')).join('')+
   pt('cab',74,46,pt('chifres',72,28,li('M70 30Q58 20 58 4M62 18l-9-3M59 10l-6-5M76 28Q84 18 82 3M83 16l9-4M83 9l6-6','#d9b88a',3.6))+ca('M64 34q-10-2-12-8 10-2 14 4z','#7a4d2a')+ca('M62 40q0-14 14-14 8 0 12 8l8 9q3 8-6 10-14 2-22-2-6-4-6-11z','#9a6840')+el(90,46,8,6.6,'#c99b6d')+el(95,42,3,2.4,'#3b2414')+olhos(76,null,37,3.6,{p:'#2b1a0e'})+pt('boca',90,50,li('M84 51q6 3 11-1','#3b2414',1.6))+el(80,45,3,2,'#e9967a','opacity=".5"'))),
 elfo:()=>perna('pe',44,94,18,6.4,'#fff','#c62828',7)+perna('pd',57,94,18,6.4,'#fff','#c62828',7)+li('M41 98h6M41 103h6M54 98h6M54 103h6','#2e7d32',2)+ca('M36 116q-6 0-7-6M65 116q6 0 7-6','none','stroke="#c62828" stroke-width="3" stroke-linecap="round"')+el(28.6,109,2.2,null,'#ffca28')+el(72.4,109,2.2,null,'#ffca28')+
  pt('corpo',50,94,ca('M37 62q13-7 26 0l5 30-6-3-4 6-4-5-4 6-4-6-4 5-4-6-6 3z','#43a047')+re(37,78,26,4.6,1,'#5d4037')+re(46.6,76.6,7,7.4,1,'#ffca28')+ca('M38 62l5 7 7-5 7 5 5-7q-12-6-24 0z','#ffee58')+braco('be',38,64,19,6.6,'#43a047','#f4cfae',22)+braco('bd',62,64,19,6.6,'#43a047','#f4cfae',-22)+
   pt('cab',50,60,ca('M36 42L22 34q2 14 14 15zM64 42l14-8q-2 14-14 15z','#f4cfae')+el(50,44,14.5,14,'#f4cfae')+olhos(44.4,55.6,42,4,{p:'#00695c'})+el(39.6,49,3,2,'#f08a7a','opacity=".7"')+el(60.4,49,3,2,'#f08a7a','opacity=".7"')+pt('boca',50,51,ca('M44 50q6 3 12 0-1 6-6 6t-6-6z','#8d2f2f'))+ca('M36 40q2-8 8-9l12 0q6 1 8 9-6-5-14-5t-14 5z','#b5651d')+
    pt('gorro',50,32,ca('M34 34Q40 8 66 6q-4 6 0 8-4 10 0 20z','#2e7d32')+re(33,30,34,6,3,'#c62828')+el(67,7,3.4,null,'#ffca28')))),
 neve:()=>pt('corpo',50,112,el(50,96,27,21,'#f7fbff')+el(50,97,20,15,'#e6f0fa','opacity=".6"')+el(50,68,19,16,'#f7fbff')+el(50,64,1.9,null,'#263238')+el(50,72,1.9,null,'#263238')+el(50,90,1.9,null,'#263238')+pt('be',33,64,li('M33 64L15 50M21 55l-7 1M19 53l-1-8','#6d4c41',3))+pt('bd',67,64,li('M67 64l18-14M79 55l7 1M81 53l1-8','#6d4c41',3))+ca('M36 54q14 8 28 0l2 6q-16 8-32 0z','#3949ab')+ca('M58 58l8 18 7-3-8-16z','#3949ab')+li('M66 70l6-3M65 65l5-2','#fff',1.6)+
   pt('cab',50,56,el(50,42,15.5,14.5,'#f7fbff')+el(44,39,2.4,2.8,'#263238')+el(56,39,2.4,2.8,'#263238')+pt('olhos',50,39,el(44.8,38,.8,null,'#fff')+el(56.8,38,.8,null,'#fff'))+pt('nariz',50,44,ca('M49 42l20 4-20 3z','#ff8f00')+li('M56 43.4v2M61 44.6v1.6','#e65100',1))+pt('boca',50,50,[[42,49],[45.5,52],[50,53],[54.5,52],[58,49]].map(([x,y])=>el(x,y,1.2,null,'#263238')).join(''))+pt('gorro',50,30,ca('M36 32q0-16 14-16t14 16z','#ec407a')+re(34,28,32,6,3,'#ad1457')+el(50,14,5,null,'#f8bbd0')+li('M42 22l4 5M52 19l4 6','#f8bbd0',2)))),
 nozes:()=>perna('pe',43,92,22,9,'#fafafa','#1b1b1b',9)+perna('pd',58,92,22,9,'#fafafa','#1b1b1b',9)+
  pt('corpo',50,92,re(34,58,32,34,4,'#1565c0')+[64,71,78].map(y=>li(`M39 ${y}h22`,'#ffca28',2.4)).join('')+re(34,86,32,5,1,'#fff')+re(30,56,11,5,2,'#ffca28')+re(59,56,11,5,2,'#ffca28')+braco('be',34,60,25,7.6,'#1565c0','#fff',10)+pt('bd',66,60,re(62,58,7.6,25,3.8,'#1565c0')+el(66,85,4,null,'#fff')+pt('espada',66,84,li('M66 86V48','#dfe7ec',3)+li('M61 82h10','#ffca28',3)))+
   pt('cab',50,56,re(36,30,28,26,6,'#f0b98d')+re(36,30,5,26,2,'#eceff1')+re(59,30,5,26,2,'#eceff1')+olhos(45,55,39,3.6,{p:'#0d3a66'})+li('M41 34h7M52 34h7','#5d4037',2.2)+el(41,46,2.8,2,'#e57368')+el(59,46,2.8,2,'#e57368')+re(48,41,4,5,2,'#e0a274')+re(42,47,16,3,1,'#eceff1')+pt('boca',50,50,re(42,50,16,9,2,'#e8a577')+re(43,49.6,14,3.4,.6,'#fff')+li('M46.5 50v3M50 50v3M53.5 50v3','#90a4ae',.9)+ca('M43 58h14l-3 8h-8z','#eceff1'))+re(35,8,30,22,3,'#1b1b1b')+re(34,25,32,5,1,'#ffca28')+re(47,11,6,10,1,'#ffca28')+ca('M50 8q-2-8 4-8 4 4-2 8z','#e53935'))),
 ratorei:()=>pt('cauda',32,100,li('M34 102Q10 108 10 88q0-10 8-10','#d98a96',3.6))+perna('pe',43,98,14,8,'#6e6480','#d98a96',9)+perna('pd',58,98,14,8,'#6e6480','#d98a96',9)+
  pt('corpo',50,96,ca('M30 62q20-10 40 0l8 44q-28 8-56 0z','#6a1b9a')+ca('M24 100q26 8 52 0l1 6q-27 8-54 0z','#fff')+ca('M38 62q12 6 24 0l2 36q-14 5-28 0z','#7d738f')+el(50,84,11,13,'#b8afc8')+ca('M32 60q18-8 36 0l-2 7q-16-6-32 0z','#fff')+braco('be',35,65,20,7,'#7d738f','#d98a96',22)+pt('bd',65,65,`<g transform="rotate(-52 65 65)">`+re(61.6,63,7,18,3.5,'#7d738f')+el(65,83,3.8,null,'#d98a96')+'</g>'+pt('espada',82,76,ca('M80 78Q100 60 94 36q-2 22-18 36z','#cfd8dc')+li('M75 72l10 8','#ffca28',3)))+
   pt('cab',50,58,el(36,30,9,9,'#7d738f')+el(64,30,9,9,'#7d738f')+el(36,30,5,5,'#d98a96')+el(64,30,5,5,'#d98a96')+el(50,42,15.5,14.5,'#7d738f')+ca('M42 46q8-4 16 0l-4 12q-4 3-8 0z','#b8afc8')+olhos(43.6,56.4,39,3.6,{b:'#ffeb3b',p:'#7f1d1d',rp:1.5})+el(50,49,2.8,2.2,'#e57390')+pt('boca',50,54,re(47,54,2.8,5,.6,'#fff')+re(50.4,54,2.8,5,.6,'#fff'))+li('M40 50l-14-3M40 53l-13 3M60 50l14-3M60 53l13 3','#cfc7dc',1)+
    pt('gorro',50,28,ca('M36 28l-3-16 8 7 4-12 5 10 5-10 4 12 8-7-3 16q-14 5-28 0z','#ffca28')+[33,45,55,67].map((x,i)=>el(x,[12,7,7,12][i],2,null,'#e53935')).join('')))),
 befana:()=>perna('pe',44,100,13,6,'#5d4037','#3e2723',7)+perna('pd',57,100,13,6,'#5d4037','#3e2723',7)+
  pt('corpo',50,96,ca('M33 64q17-9 34 0l9 38q-26 8-52 0z','#6d4c41')+ca('M31 62q19-12 38 0l6 20q-12-5-25-3t-25 3z','#8e4585')+li('M30 76q20-8 40 0M33 68q17-7 34 0','#c08bb9',1.8)+[[34,94,'#e53935'],[60,97,'#43a047'],[46,101,'#1e88e5']].map(([x,y,f])=>re(x,y-6,8,8,1,f,'opacity=".85"')).join('')+braco('be',34,66,20,7,'#8e4585','#e5b996',24)+pt('bd',66,66,`<g transform="rotate(-44 66 66)">`+re(62.4,64,7,19,3.5,'#8e4585')+el(66,85,4,null,'#e5b996')+'</g>'+pt('vassoura',80,82,li('M80 116V40','#a1764a',3.4)+ca('M74 100h12l5 18H69z','#d9b45a')+li('M75 102h10','#8d5a2b',2)))+
   pt('cab',50,60,ca('M32 60Q28 20 50 20t18 40l-6 4q-12 4-24 0z','#8e4585')+el(50,44,13.5,14,'#e5b996')+ca('M38 38q6-9 12-9t12 9q-6-4-12-4t-12 4z','#cfd8dc')+olhos(44.6,55.6,41.6,3.4,{p:'#4e342e'})+pt('nariz',52,46,ca('M50 43q8 2 9 8-6 1-9-1z','#d69f7a')+el(57,48,1.2,null,'#8d5a3b'))+pt('boca',50,54,li('M44 54q6 4 11 1','#8d4a3a',2))+li('M40 48l3 1M60 53l-2 1','#c08a66',1)+ca('M44 64q6 5 12 0l2 6q-8 4-16 0z','#ffca28'))),
 reis:()=>pt('corpo',50,116,[[24,'#1565c0','#0d47a1','#f3c9a5','#fafafa'],[76,'#c62828','#8e1b1b','#7a4a2c','#1d120b'],[50,'#6a1b9a','#4a148c','#c98f62','#4e2f1b']].map(([x,f,g,p,b],i)=>pt(['r1','r3','r2'][i],x,116,ca(`M${x-13} 66q13-8 26 0l5 50q-18 5-36 0z`,f)+ca(`M${x-3} 64h6l3 53h-12z`,'#ffca28')+li(`M${x-16} 112q16 5 32 0`,g,3)+el(x,48,10.5,11.5,p)+ca(`M${x-10} 50q-1 16 10 18 11-2 10-18-3 6-10 6t-10-6z`,b)+el(x-3.8,46,1.5,null,'#111')+el(x+3.8,46,1.5,null,'#111')+ca(`M${x-10.5} 40l-2-14 6 6 6.5-10 6.5 10 6-6-2 14q-10 4-21 0z`,'#ffd54f')+el(x,24,1.8,null,['#29b6f6','#e53935','#ab47bc'][i])+el(x-7,82,3.6,null,p)+el(x+7,82,3.6,null,p)+(i===0?re(x-6,74,12,9,1,'#ffb300')+re(x-6,72,12,4,1,'#ffe082'):i===1?el(x,79,6,5,'#8d6e63')+re(x-3,70,6,6,1,'#a1887f'):li(`M${x-8} 68l8 8 8-8`,'#ffca28',1.4)+el(x,79,6,4.6,'#ffca28')))).join('')+pt('cab',50,40,'')+pt('estrela',50,6,ca('M50-4l2.6 6.6 7 .6-5.4 4.6 1.8 7L50 11l-6 3.8 1.8-7-5.4-4.6 7-.6z','#fff176'))),
 moroz:()=>perna('pe',43,102,12,9,'#e3f2fd','#90caf9',8)+perna('pd',58,102,12,9,'#e3f2fd','#90caf9',8)+
  pt('corpo',50,98,ca('M31 62q19-10 38 0l9 42q-28 9-56 0z','#1e5fb3')+ca('M23 98q27 9 54 0l1 7q-28 9-56 0z','#f5fbff')+re(46.4,58,7,46,2,'#f5fbff')+[[36,80],[64,84],[38,94],[62,72]].map(([x,y])=>li(`M${x-3} ${y}h6M${x} ${y-3}v6M${x-2} ${y-2}l4 4M${x+2} ${y-2}l-4 4`,'#bbdefb',1.1)).join('')+re(30,84,40,5,2,'#cfd8dc')+braco('be',32,65,24,9,'#1e5fb3','#e3f2fd',22)+pt('bd',68,65,`<g transform="rotate(-34 68 65)">`+re(63.5,63,9,22,4.5,'#1e5fb3')+el(68,87,4.6,null,'#e3f2fd')+'</g>'+pt('cajado',81,84,li('M81 118V22','#b3e5fc',3.4)+ca('M81 6l3 9 9-1-6 7 6 7-9-1-3 9-3-9-9 1 6-7-6-7 9 1z','#e1f5fe')))+
   pt('cab',50,60,el(50,43,14,13.5,'#f6c9a6')+ca('M35 45q-4 30 15 48 19-18 15-48-4 8-15 7-11 1-15-7z','#fafdff')+li('M43 62q2 12 5 20M57 62q-2 12-5 20','#d7e6f0',1.6)+ca('M40 51q5-4 10 0 5-4 10 0-2 6-10 3-8 3-10-3z','#fff')+el(50,47.6,3.4,2.7,'#f0937c')+olhos(44.6,55.4,41.6,3.2,{p:'#0d47a1'})+li('M40 36q4-3 8-1M60 36q-4-3-8-1','#fff',2.6)+pt('boca',50,56,el(50,56,2.6,1.6,'#a33b2a'))+pt('gorro',50,30,ca('M35 30q0-17 15-17t15 17z','#1e5fb3')+re(32,26,36,8,4,'#f5fbff')+li('M50 15v9M46 19h8','#bbdefb',1.6)))),
 snegur:()=>perna('pe',45,104,10,7,'#fff','#90caf9',7)+perna('pd',56,104,10,7,'#fff','#90caf9',7)+
  pt('corpo',50,96,ca('M37 60q13-7 26 0l12 46q-25 8-50 0z','#64b5f6')+ca('M25 100q25 8 50 0l1 6q-26 8-52 0z','#fff')+re(47,58,6,46,2,'#fff')+li('M36 88l5 5M41 88l-5 5M59 80l5 5M64 80l-5 5','#e3f2fd',1.6)+braco('be',38,62,21,6.8,'#64b5f6','#fff',26)+braco('bd',62,62,21,6.8,'#64b5f6','#fff',-26)+
   pt('cab',50,58,pt('tranca',38,52,ca('M38 48q-8 10-4 20-6 8-1 20l5-1q-3-10 2-18-3-10 3-20z','#f3d08a')+ca('M31 86l6 1-1 6q-4 1-6-2z','#1e88e5'))+el(50,43,13.5,14,'#fbe3d2')+ca('M36 42q0-14 14-14t14 14q-6-8-14-8t-14 8z','#f3d08a')+olhos(44.6,55.4,42.4,3.7,{p:'#1976d2'})+el(40.4,48,2.8,1.9,'#f48fb1','opacity=".7"')+el(59.6,48,2.8,1.9,'#f48fb1','opacity=".7"')+pt('boca',50,51,li('M46.4 51q3.6 3 7.2 0','#c2527d',1.9))+pt('gorro',50,28,ca('M33 32Q34 12 50 8q16 4 17 24-17-8-34 0z','#42a5f5')+ca('M32 33q18-9 36 0','none','stroke="#fff" stroke-width="5" stroke-linecap="round"')+li('M50 12v10M45.6 15l8.8 5M54.4 15l-8.8 5','#fff',1.5)))),
 jolas:()=>perna('pe',43,96,18,8,'#5a6b3c','#3b2414',8)+perna('pd',58,96,18,8,'#5a6b3c','#3b2414',8)+
  pt('corpo',50,96,ca('M34 62q16-9 32 0l4 32q-20 7-40 0z','#a34a28')+li('M34 70q16 6 32 0M33 78q17 6 34 0M32 86q18 6 36 0','#e8d3a8',2.2,'stroke-dasharray="3 3"')+braco('be',35,65,21,7.6,'#a34a28','#e0ab86',22)+pt('bd',65,65,`<g transform="rotate(-46 65 65)">`+re(61.2,63,7.6,19,3.8,'#a34a28')+el(65,84,4,null,'#e0ab86')+'</g>'+pt('gancho',80,80,li('M80 82V56q0-9 8-9 7 0 7 7','#b0bec5',3)+pt('vela',80,60,'<g opacity="0">'+re(77,56,6,22,1,'#fff8e1')+ca('M80 44q5 6 2 11-2 2-4 0-3-5 2-11z','#ffb300')+'</g>')))+
   pt('cab',50,60,el(50,45,14,13,'#e0ab86')+ca('M36 48q-2 20 14 22 16-2 14-22-3 7-14 7t-14-7z','#9b8f80')+li('M43 60l-2 9M50 62v9M57 60l2 9','#7d7264',1.5)+el(50,47,5,4,'#d1805f')+olhos(43.8,56.2,42,3.4,{p:'#33402a'})+li('M39 37l8 1M61 37l-8 1','#7d7264',2.6)+pt('boca',50,55,ca('M45 54q5 3 10 0-1 5-5 5t-5-5z','#5a1f16')+re(48,54.6,2,2.4,.3,'#fff'))+pt('gorro',50,34,ca('M35 36Q34 14 26 10q24-4 34 8 6 8 5 18z','#8b1e1e')+re(33,31,34,6.4,3,'#5a6b3c')+el(25.6,10,3.4,null,'#e8d3a8')))),
 gryla:()=>pt('cauda',30,92,li('M34 94Q12 100 10 82','#5d5648',4)+el(10,80,4,null,'#5d5648'))+perna('pe',42,100,14,11,'#6b6353','#3a342a',10)+perna('pd',60,100,14,11,'#6b6353','#3a342a',10)+
  pt('corpo',50,98,pt('saco',22,62,ca('M8 92Q0 60 20 54q16 0 16 20l-2 20q-16 6-26-2z','#7b6a4a')+li('M16 58q6 3 12 0M14 74l8 4M22 84l6-4','#5a4c33',2))+ca('M27 64q23-13 46 0l7 36q-30 9-60 0z','#4f5d3a')+ca('M33 74q17 8 34 0l3 26q-20 6-40 0z','#8a7d63')+li('M40 86l6 4M54 92l6-4','#5a4c33',2)+braco('be',30,66,26,9.6,'#4f5d3a','#8f9a6c',22)+pt('bd',70,66,`<g transform="rotate(-46 70 66)">`+re(65,64,9.6,22,4.8,'#4f5d3a')+el(70,88,5,null,'#8f9a6c')+'</g>'+pt('concha',88,80,li('M88 84V50','#8d6e63',3)+el(88,46,7,5,'#a1887f')))+
   pt('cab',50,62,ca('M32 28L22 12l14 8zM68 28l10-16-14 8z','#d7ccb8')+ca('M30 58Q26 18 50 18t20 40q-4-8-6-16H36q-2 8-6 16z','#6d6a60')+el(50,44,16,16,'#8f9a6c')+olhos(43.6,56.8,40,4,{b:'#fff3b0',p:'#4a2c00',rp:1.7})+li('M37 33l9 3M63 33l-9 3','#4a473d',3)+pt('nariz',50,46,ca('M47 41q-2 10-3 12 8 5 14-1-5-3-7-11z','#7b8659')+el(55,49,1.6,null,'#5b6440'))+pt('boca',50,56,ca('M40 55q10 5 20 0-2 7-10 7t-10-7z','#3b1712')+re(44,55.6,3,4,.6,'#e8dcc0')+re(54,55.6,3,4.6,.6,'#e8dcc0'))+el(62,50,1.5,null,'#5b6440'))),
 gatoyule:()=>pt('rabo',20,88,ca('M24 96Q0 92 2 60q2-12 11-10 5 5-1 11-4 18 14 24z','#2f2b3a'))+pt('pe',32,94,re(26,90,11,26,5,'#2f2b3a')+re(40,90,11,26,5,'#3b3649')+el(32,116,8,3.4,'#2f2b3a')+el(46,116,8,3.4,'#3b3649'))+pt('pd',62,94,re(56,90,11,26,5,'#2f2b3a')+re(69,90,11,26,5,'#3b3649')+el(62,116,8,3.4,'#2f2b3a')+el(75,116,8,3.4,'#3b3649'))+
  pt('corpo',50,104,ca('M16 92q-2-34 34-34 34 0 36 26 0 14-8 18-30 8-56 0-5-3-6-10z','#2f2b3a')+li('M30 66l3 10M40 62l2 11M50 61l1 11','#4b455c',3)+el(24,70,1.4,null,'#fff')+el(36,62,1.4,null,'#fff')+el(56,64,1.4,null,'#fff')+
   pt('cab',74,64,ca('M54 40l-3-24 16 12zM94 40l3-24-16 12z','#2f2b3a')+ca('M57 34l-1-10 7 6zM91 34l1-10-7 6z','#7c6f94')+el(74,46,23,19,'#3b3649')+ca('M52 50q-6 4-8 10 8 0 12-4zM96 50q6 4 8 10-8 0-12-4z','#3b3649')+olhos(65,83,43,5.8,{b:'#c6ff00',p:'#17141d',rp:1.7})+ca('M71 51h6l-3 3.4z','#e57390')+pt('boca',74,57,ca('M62 56q12 6 24 0-2 9-12 9t-12-9z','#4a0d12')+ca('M65 57.4l2 5 2.4-4zM78.6 58.4l2.4 4 2-5z','#fff'))+li('M52 50L38 47M52 54l-13 2M96 50l12-3M96 54l12 2','#a79fb8',1.2)+el(68,28,1.4,null,'#fff')+el(82,30,1.4,null,'#fff'))),
 tomte:()=>perna('pe',44,102,12,8,'#5d6b7a','#4e342e',9)+perna('pd',57,102,12,8,'#5d6b7a','#4e342e',9)+
  pt('corpo',50,100,ca('M33 72q17-8 34 0l4 30q-21 7-42 0z','#6d7f90')+braco('be',35,76,17,7,'#6d7f90','#b04a3a',24)+pt('bd',65,76,`<g transform="rotate(-46 65 76)">`+re(61.5,74,7,15,3.5,'#6d7f90')+el(65,90,4,null,'#b04a3a')+'</g>'+pt('tigela',79,86,ca('M70 82h18q-1 10-9 10t-9-10z','#a1764a')+el(79,82,9,2.6,'#fff8e1')+re(77,79.6,4,3,.6,'#ffd54f')))+
   pt('cab',50,72,ca('M34 62q-6 30 16 42 22-12 16-42z','#e9e4da')+li('M42 74q2 14 6 22M58 74q-2 14-6 22M50 76v22','#cfc8ba',1.6)+el(50,64,6.6,5.6,'#e0a383')+pt('olhos',50,60,'')+pt('boca',50,76,'')+pt('gorro',50,60,ca('M28 62Q36 40 46 2q4-4 8 2 10 34 18 58-22-9-44 0z','#b04a3a')+ca('M28 62q22-9 44 0l-1 4q-21-8-42 0z','#8c3527')+li('M44 22l12 3M41 36l17 4','#d98a76',1.8)))),
 cabra:()=>pt('pt1',28,82,li('M28 82v34','#d9a93f',7)+li('M24 98h8','#c62828',3))+pt('pt2',40,82,li('M40 82v34','#e8bd55',7)+li('M36 98h8','#c62828',3))+pt('pt3',62,82,li('M62 82v34','#d9a93f',7)+li('M58 98h8','#c62828',3))+pt('pt4',72,82,li('M72 82v34','#e8bd55',7)+li('M68 98h8','#c62828',3))+
  pt('corpo',50,84,pt('rabo',20,68,li('M24 68L12 58M24 70L10 66','#e8bd55',4))+re(20,60,58,24,9,'#e8bd55')+li('M24 66h50M24 72h50M24 78h50','#c99632',1.4)+re(32,59,5,26,1,'#c62828')+re(60,59,5,26,1,'#c62828')+ca('M64 66L74 36l14 4-10 34z','#e8bd55')+li('M70 58l12 3M73 48l12 3','#c62828',3)+
   pt('cab',78,38,ca('M70 32q0-10 12-10 8 0 16 14 0 6-6 6-14 0-22-10z','#e8bd55')+li('M76 24Q62 6 46 16M80 22Q70-2 48 6','#c99632',5)+li('M62 12l3 6M56 8l3 6','#c62828',2.6)+olhos(82,null,31,3,{p:'#3b2414'})+pt('boca',92,38,li('M88 39h8','#8d5a2b',1.6))+ca('M86 42l2 14 6-13z','#d9a93f')+li('M87 44h6','#c62828',2)))+li('M20 86l-4 4M44 88l3 5','#e8bd55',1.6),
 tio:()=>pt('pe',34,92,li('M34 88l-6 28','#6d4526',6))+pt('pd',62,92,li('M62 88l6 28','#6d4526',6))+
  pt('corpo',50,96,pt('manta',36,70,'')+ca('M12 70q0-14 12-16h52q12 2 12 18t-12 18H24q-12-2-12-20z','#8d5a34')+li('M22 62h40M18 74h48M24 84h38','#6d4526',2)+ca('M14 56h38l4 36q-22 5-44-1-4-18 2-35z','#c62828')+li('M14 66q20 5 40 0M13 78q21 5 42 0','#ffca28',2.4)+ca('M12 90l2 6 4-5 3 6 4-5 4 6 4-6 4 6 4-6 4 6 4-6 3 4z','#c62828')+
   pt('cab',76,72,el(76,72,15,17.5,'#e3bd8f')+el(76,72,11,13,'none','stroke="#cfa06c" stroke-width="1.6"')+olhos(71,81.6,68,3.8,{p:'#3b2414'})+el(76.4,74,2.6,2.2,'#c98a5b')+el(68,77,2.8,2,'#ef8f7a','opacity=".7"')+el(85,77,2.8,2,'#ef8f7a','opacity=".7"')+pt('boca',76,80,ca('M70 78.6q6 3 12 0-1 6-6 6t-6-6z','#7a2a1c'))+pt('gorro',74,56,ca('M61 58q-2-24 10-28 14 0 18 26-14-6-28 2z','#d32f2f')+ca('M61 58q14-8 28-2l0 5q-14-5-28 2z','#1b1b1b')+el(70,30,3,null,'#1b1b1b')))),
 olentzero:()=>perna('pe',42,98,16,11,'#3e4a5a','#4e342e',10)+perna('pd',59,98,16,11,'#3e4a5a','#4e342e',10)+li('M38 104l9 5M38 109l9-5M55 104l9 5M55 109l9-5','#d7ccc8',1.4)+
  pt('corpo',50,98,pt('saco',22,64,ca('M8 94Q2 62 20 58q16 0 16 18l-1 20q-16 5-27-2z','#2b2b2b')+el(16,60,5,4,'#111')+el(24,57,5,4,'#1b1b1b')+el(29,61,4,3,'#111'))+ca('M29 66q21-14 42 0 6 20 1 34-22 6-44 0-5-14 1-34z','#2f4f7f')+ca('M42 62h16l3 38H39z','#eee3cc')+li('M42 70h16M41 80h18M40 90h20','#c9b98f',1.4)+ca('M38 60q12 6 24 0l1 7q-13 6-26 0z','#c62828')+braco('be',31,67,24,9.4,'#2f4f7f','#d99e78',24)+braco('bd',69,67,24,9.4,'#2f4f7f','#d99e78',-24)+
   pt('cab',50,60,el(50,44,15,14.5,'#d99e78')+ca('M35 46q-2 18 15 20 17-2 15-20-5 6-15 6t-15-6z','#4a3426')+el(50,47,4.4,3.4,'#c67a55')+el(40,47,3,2,'#c65a45','opacity=".5"')+el(60,47,3,2,'#c65a45','opacity=".5"')+olhos(44.4,55.8,42,3.4,{p:'#2b1a0e'})+li('M39 37h8M53 37h8','#4a3426',2.6)+pt('boca',50,55,li('M45 55q5 3 10 0','#f0d2bb',1.8)+li('M55 55l12 3M67 58v-5','#6d4526',2.4)+el(67,52,2.6,2,'#8d5a34'))+pt('gorro',50,30,ca('M30 32Q30 16 52 16t20 14q-20 6-42 2z','#1b1b1b')+li('M52 16v-4','#1b1b1b',2.4)))),
 nicolau:()=>pt('corpo',50,112,ca('M33 60q17-9 34 0l10 54q-27 7-54 0z','#fafafa')+ca('M32 60q18-9 36 0l12 44q-10 4-15 2L56 66H44l-9 40q-6 2-15-2z','#a3182c')+li('M44 66l-9 40M56 66l9 40','#ffca28',2.4)+re(47,68,6,42,1,'#ffca28')+li('M50 76v10M46 80h8','#a3182c',2)+braco('be',34,64,23,8.4,'#a3182c','#fff',22)+pt('bd',66,64,`<g transform="rotate(-36 66 64)">`+re(62,62,8.4,21,4,'#a3182c')+el(66,85,4.4,null,'#fff')+'</g>'+pt('cajado',80,82,li('M80 118V30q0-14-10-14-9 0-9 8 0 5 5 5','#ffca28',3.4)))+
   pt('cab',50,58,el(50,44,13.5,13.5,'#f0c5a0')+ca('M36 45q-3 28 14 34 17-6 14-34-4 8-14 7-10 1-14-7z','#fff')+li('M44 62l3 11M56 62l-3 11','#dfe5ea',1.5)+ca('M41 52q4.6-4 9 0 4.6-4 9 0-2 5-9 3-7 2-9-3z','#fff')+olhos(44.8,55.2,42.6,3.1,{p:'#4e342e'})+li('M41 37.6q3-2 7-1M59 37.6q-3-2-7-1','#fff',2.2)+pt('boca',50,56,el(50,56,2.4,1.5,'#a33b2a'))+pt('gorro',50,34,ca('M34 36q-4-20 16-34 20 14 16 34-16-5-32 0z','#a3182c')+ca('M34 36q16-5 32 0l-.6-6q-15-4-30.8 0z','#ffca28')+li('M50 9v18M43 16h14','#ffca28',3)))),
 lucia:()=>perna('pe',45,106,9,5,'#f6d3ba','#fff',6)+perna('pd',56,106,9,5,'#f6d3ba','#fff',6)+
  pt('corpo',50,96,ca('M37 60q13-7 26 0l11 48q-24 7-48 0z','#fffdf8')+li('M42 70l-6 34M58 70l6 34M50 86v20','#e6dfd0',1.5)+ca('M36 78q14 6 28 0l1 6q-6 2-9 2l3 22-6-2-4-20q-8 0-14-2z','#d32f2f')+braco('be',38,62,20,6.4,'#fffdf8','#f6d3ba',20)+braco('bd',62,62,20,6.4,'#fffdf8','#f6d3ba',-20)+
   pt('cab',50,58,ca('M34 38q-2 24 0 36 6 2 8-3l0-26h16v26q2 5 8 3 2-12 0-36z','#f0c75e')+el(50,43,13,13.5,'#f6d3ba')+ca('M37 41q0-14 13-14t13 14q-6-7-13-7t-13 7z','#f0c75e')+olhos(44.8,55.2,42.6,3.5,{p:'#2e6b8a'})+el(40.6,48,2.6,1.8,'#f29a8e','opacity=".7"')+el(59.4,48,2.6,1.8,'#f29a8e','opacity=".7"')+pt('boca',50,50.5,li('M46.4 50.4q3.6 3 7.2 0','#b8505a',1.9))+pt('coroa',50,28,ca('M34 32q16-9 32 0l-.6 5q-15.400-8-30.8 0z','#2e7d32')+el(40,32,1.8,null,'#e53935')+el(60,32,1.8,null,'#e53935')+el(50,29,1.8,null,'#e53935')+[37,45.6,54.4,63].map((x,i)=>re(x-1.5,[17,14,14,17][i],3,13,1,'#fffde7')).join('')+pt('chamas',50,12,[37,45.6,54.4,63].map((x,i)=>ca(`M${x} ${[7,4,4,7][i]}q4 5 1.600 9-1.600 1.500-3.200 0-2.400-4 1.600-9z`,'#ffb300')).join(''))))),
 christkind:()=>pt('asae',42,64,ca('M42 64Q18 38 8 52q-2 12 10 16-4 8 6 12 10 0 18-10z','#fff8e1')+li('M14 58q12 2 24 10M20 72q8-2 18-2','#e8d9a8',1.6))+pt('asad',58,64,ca('M58 64q24-26 34-12 2 12-10 16 4 8-6 12-10 0-18-10z','#fff8e1')+li('M86 58q-12 2-24 10M80 72q-8-2-18-2','#e8d9a8',1.6))+
  pt('corpo',50,96,ca('M37 60q13-7 26 0l12 52q-25 8-50 0z','#fff')+ca('M44 60h12l5 54q-11 2-22 0z','#ffe082')+li('M44 76h12M43 88h14M41 100h18','#ffca28',1.6)+braco('be',38,62,21,7,'#fff','#f8dcc4',24)+pt('bd',62,62,`<g transform="rotate(-58 62 62)">`+re(58.6,60,7,18,3.5,'#fff')+el(62,80,3.6,null,'#f8dcc4')+'</g>'+pt('sino',78,72,ca('M72 82q0-14 6-14t6 14z','#ffca28')+el(78,83,2,null,'#c98f00')+li('M78 68v-4','#c98f00',2)))+
   pt('cab',50,58,ca('M33 40q-6 22 2 32 8 0 8-10l0-16h14v16q0 10 8 10 8-10 2-32z','#f7d774')+el(50,43,13,13.5,'#f8dcc4')+ca('M37 41q0-14 13-14t13 14q-3-6-8-5-6 4-18 5z','#f7d774')+olhos(44.8,55.2,42.6,3.6,{p:'#5c6bc0'})+el(40.6,48,2.6,1.8,'#f29a8e','opacity=".7"')+el(59.4,48,2.6,1.8,'#f29a8e','opacity=".7"')+pt('boca',50,50.6,el(50,51,2,1.6,'#c2527d'))+ca('M36 32l3-11 5 6 6-11 6 11 5-6 3 11q-14-5-28 0z','#ffca28')+el(50,18,1.8,null,'#fff'))),
 marilwyd:()=>pt('corpo',50,112,ca('M30 50q20-14 36 2l14 62q-32 7-64 0z','#f3f0e6')+li('M34 66l-10 46M48 66v50M62 66l10 46','#d5cfbd',1.8)+li('M22 104q28 8 56 0','#cfc9b6',2)+[['#e53935',30],['#1e88e5',38],['#43a047',58],['#ffb300',66]].map(([f,x],i)=>ca(`M${x} 52l${i<2?-6:6} 30 5-3 3-26z`,f)).join('')+perna('pe',44,108,8,6,'#3b2414','#1b1b1b',7)+perna('pd',56,108,8,6,'#3b2414','#1b1b1b',7)+
   pt('cab',56,48,ca('M40 22q14-14 28-6l26 22q6 8-2 12-16 2-26-2-10 8-22 2-8-14-4-28z','#ece5d0')+el(62,28,6.6,6,'#2a2118')+pt('olhos',62,28,el(62,28,3.2,null,'#80deea')+el(62,28,1.400,null,'#fff'))+el(90,40,2.6,1.8,'#2a2118')+pt('boca',70,48,ca('M62 50q14 8 30 1l2 7q-14 8-32-2z','#ddd4ba')+li('M70 51v5M75 52v5M80 52.6v5M85 52v5','#a89c7c',1.4))+li('M70 47v4M75 48v4M80 48v4M85 47.6v4','#a89c7c',1.4)+ca('M40 26l-8-14 14 6zM54 16l0-14 9 11z','#f3f0e6')+[[42,20,'#e53935'],[50,15,'#43a047'],[59,14,'#ffb300']].map(([x,y,f])=>el(x,y,3.4,null,f)).join(''))),
 scrooge:()=>perna('pe',45,96,17,5.6,'#4a4a55','#1b1b1b',7)+perna('pd',56,96,17,5.6,'#4a4a55','#1b1b1b',7)+
  pt('corpo',50,96,ca('M37 60q13-7 26 0l5 36-8 3-10-8-10 8-8-3z','#37474f')+ca('M43 59h14l-2 24q-5 4-10 0z','#8d6e63')+ca('M44 58l6 8 6-8-1 9-5 4-5-4z','#eceff1')+el(50,76,1.2,null,'#ffca28')+el(50,81,1.2,null,'#ffca28')+li('M50 81q8 2 9 6','#ffca28',1.2)+braco('be',38,62,24,6.4,'#37474f','#e8c4a4',16)+pt('bd',62,62,`<g transform="rotate(-44 62 62)">`+re(59,60,6.4,21,3.2,'#37474f')+el(62,83,3.6,null,'#e8c4a4')+'</g>'+pt('bolsa',80,78,ca('M74 78q-4 14 6 14t6-14z','#8d5a2b')+li('M75 78h10','#ffca28',2)+el(80,86,2.600,null,'#ffca28')))+
   pt('cab',50,58,ca('M34 44q-2 12 4 14M66 44q2 12-4 14','none','stroke="#eceff1" stroke-width="5" stroke-linecap="round"')+el(50,43,12,15,'#e8c4a4')+olhos(45,55.4,40.6,3.1,{p:'#455a64'})+li('M39.6 34l8 3M60.4 34l-8 3','#cfd8dc',2.6)+pt('nariz',50,45,ca('M49 41q8 5 6 9-5 1-7-1z','#d9a883'))+li('M41 47l2 2M59 48l-2 2','#c99a78',1)+pt('boca',50,53,li('M45.6 54q4.4-3 8.800 0','#8d4a3a',1.8))+pt('gorro',50,30,re(38,6,24,24,2,'#1b1b26')+re(38,23,24,5,0,'#7f1d1d')+el(50,30.5,19,4,'#1b1b26')))),
 biscoito:()=>pt('pe',42,92,ca('M35 86h14l-2 26q-6 6-12 0z','#b8703a')+li('M35 106q6 3 12 0','#fff',2))+pt('pd',58,92,ca('M51 86h14l0 26q-6 6-12 0z','#b8703a')+li('M53 106q6 3 12 0','#fff',2))+
  pt('corpo',50,92,ca('M34 62q16-8 32 0 4 16 0 32-16 6-32 0-4-16 0-32z','#b8703a')+el(50,70,2.6,null,'#43a047')+el(50,79,2.6,null,'#e53935')+el(50,88,2.6,null,'#43a047')+pt('be',36,66,ca('M36 60Q18 60 14 68q0 8 8 8 8-1 14-4z','#b8703a')+li('M20 64q3 5 1 11','#fff',2))+pt('bd',64,66,ca('M64 60q18 0 22 8 0 8-8 8-8-1-14-4z','#b8703a')+li('M80 64q-3 5-1 11','#fff',2))+
   pt('cab',50,58,el(50,42,19,18,'#b8703a')+ca('M35 34q15-12 30 0','none','stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-dasharray="1 5"')+el(43,40,2.8,null,'#3b2414')+el(57,40,2.8,null,'#3b2414')+pt('olhos',50,40,el(43.800,39.2,.9,null,'#fff')+el(57.800,39.2,.9,null,'#fff'))+pt('boca',50,48,li('M42 47q8 7 16 0','#fff',2.400))+el(38,46,2.600,1.800,'#e57368')+el(62,46,2.600,1.800,'#e57368')+ca('M44 60l-6-3v7zM56 60l6-3v7z','#d32f2f')+el(50,60.5,3,2.400,'#d32f2f'))),
 kalli:()=>pt('cauda',34,92,li('M38 94Q18 98 16 80l-3-4M16 80l5-4','#3d3330',3))+perna('pe',43,94,20,7,'#4b3f3a','#2a211e',8)+perna('pd',58,94,20,7,'#4b3f3a','#2a211e',8)+
  pt('corpo',50,94,ca('M35 64q15-8 30 0l1 28-6-3-4 6-6-5-6 5-4-6-6 3z','#4b3f3a')+el(50,78,9,10,'#7a675d')+braco('be',36,66,24,6.4,'#4b3f3a','#2a211e',24)+pt('bd',64,66,`<g transform="rotate(-60 64 66)">`+re(60.800,64,6.4,20,3.2,'#4b3f3a')+el(64,86,3.600,null,'#2a211e')+'</g>'+pt('serra',82,78,ca('M82 76l34-8 2 7-34 10z','#cfd8dc')+li('M86 84l3 3 3-5 3 4 3-5 3 4 3-5 3 4 3-5','#90a4ae',1.500)+re(76,73,9,13,3,'#c62828')))+
   pt('cab',50,60,ca('M34 40Q16 28 14 44q8 10 20 6zM66 40q18-12 20 4-8 10-20 6z','#4b3f3a')+ca('M32 42q-10-4-12 2 6 6 12 3zM68 42q10-4 12 2-6 6-12 3z','#c98a7a')+el(50,44,16.500,14.500,'#5b4c46')+ca('M42 32l-4-9 8 6zM58 32l4-9-8 6zM50 30l0-10 4 9z','#2a211e')+olhos(43,57,42,5,{b:'#ff7043',p:'#1a1022',rp:1.900})+el(50,48,2.600,1.800,'#2a211e')+pt('boca',50,53,ca('M39 51q11 5 22 0-2 9-11 9t-11-9z','#2b0c0c')+ca('M41 52l1.600 4 2-3.400zM47 53.400l1.600 3.600 1.800-3.400zM53 53l1.600 3.600 2-4z','#fff')))),
 palhaco:()=>perna('pe',43,94,18,10,'#1e88e5','#e53935',12)+perna('pd',58,94,18,10,'#fdd835','#43a047',12)+
  pt('corpo',50,96,ca('M34 60q16-8 32 0l6 38q-22 6-44 0z','#e53935')+[['#fdd835',38],['#1e88e5',46],['#43a047',54],['#fdd835',62]].map(([f,x])=>ca(`M${x-4} 60h8l2 38h-12z`,f,'opacity=".9"')).join('')+[[36,72],[50,82],[64,70],[42,92],[60,93]].map(([x,y])=>el(x,y,2.400,null,'#fff')).join('')+ca('M32 60q18-9 36 0l3 8q-5 0-7 3-4-3-7 1-4-3-7 0-3-3-7 0-3-4-7-1-2-3-7-3z','#fff')+braco('be',35,63,22,9,'#43a047','#8d5a3b',26)+pt('bd',65,63,`<g transform="rotate(-50 65 63)">`+re(60.500,61,9,19,4.500,'#1e88e5')+el(65,83,4.200,null,'#8d5a3b')+'</g>'+pt('espada',82,76,li('M82 80V44','#c9984a',4)+li('M76 72h12','#8d5a2b',4)+ca('M82 44l-8-6 8-4 8 4z','#e53935')))+
   pt('cab',50,58,ca('M30 40q-4 18 4 24 8-2 8-8h16q0 6 8 8 8-6 4-24z','#f5efe0')+el(50,43,15,15.500,'#f3d9b5')+olhos(44,56,41,4,{p:'#1a1022'})+ca('M38 35l9-4M62 35l-9-4','none','stroke="#1a1022" stroke-width="2.400"')+el(50,46,3.400,3,'#e53935')+ca('M34 48q4 4 8 2-1 6-7 5zM66 48q-4 4-8 2 1 6 7 5z','#e53935')+pt('boca',50,53,ca('M42 51q8 4 16 0-1 8-8 8t-8-8z','#5a1f16')+re(47,52.600,6,2.400,.6,'#fff'))+pt('gorro',50,30,ca('M32 34L50 0l18 34q-18-7-36 0z','#8e24aa')+li('M42 18l12 6M38 27l22 2','#fdd835',2.600)+[34,42,50,58,66].map((x,i)=>el(x,33-(i%4?1.600:0),2.800,null,['#fdd835','#1e88e5','#e53935','#43a047','#fdd835'][i])).join('')+el(50,1,3.600,null,'#fdd835')))),
 hotei:()=>perna('pe',42,104,10,10,'#e7b48e','#8d5a34',11)+perna('pd',59,104,10,10,'#e7b48e','#8d5a34',11)+
  pt('corpo',50,104,pt('saco',22,66,ca('M4 100Q-4 60 22 52q22 2 18 28l-3 24q-20 6-33-4z','#f5f0e1')+li('M18 56q6 4 12 0M14 78q10 4 18-2','#d8cfb4',2))+ca('M26 66q24-14 48 0 8 22 0 42-24 6-48 0-8-20 0-42z','#ef6c00')+el(50,86,20,20,'#f0c19c')+el(50,90,1.600,2,'#c98a66')+li('M40 76q10 5 20 0','#dba17c',1.500)+li('M32 62q10 16 4 44M68 62q-10 16-4 44','#bf5300',2.400)+braco('be',29,68,22,9,'#ef6c00','#f0c19c',26)+pt('bd',71,68,`<g transform="rotate(-46 71 68)">`+re(66.500,66,9,19,4.500,'#ef6c00')+el(71,87,4.400,null,'#f0c19c')+'</g>'+pt('leque',86,80,ca('M86 82q-14-8-14-20 14-8 28 0 0 12-14 20z','#fff8e1')+el(86,64,5,null,'#e53935')+li('M86 82l0 8','#8d5a34',3)))+
   pt('cab',50,60,el(50,42,17,16,'#f0c19c')+el(33,46,3.400,7,'#f0c19c')+el(67,46,3.400,7,'#f0c19c')+li('M40 41q4-4 8 0M52 41q4-4 8 0','#3b2414',2.400)+pt('olhos',50,41,'')+el(38,47,3.400,2.400,'#ef8f7a','opacity=".7"')+el(62,47,3.400,2.400,'#ef8f7a','opacity=".7"')+pt('boca',50,50,ca('M41 47q9 4 18 0-1 10-9 10t-9-10z','#8d2f2f')+re(44,48.400,12,2.600,.8,'#fff'))+li('M41 34l6-1M59 34l-6-1','#3b2414',2)+pt('gorro',50,26,ca('M33 32q2-16 17-16t17 16q-17-6-34 0z','#c62828')+re(32,28,36,6,3,'#fff')))),
 kakamotobi:()=>perna('pe',43,92,24,10,'#7cb342','#fff',9)+perna('pd',58,92,24,10,'#ec407a','#fff',9)+
  pt('corpo',50,94,ca('M34 60q16-8 32 0l3 34q-19 6-38 0z','#fdd835')+[[0,'#e53935'],[1,'#1e88e5'],[2,'#43a047'],[3,'#8e24aa']].map(([i,f])=>ca(`M33 ${64+i*8}l4 6 4-6 4 6 4-6 4 6 4-6 4 6 6-6v5H33z`,f)).join('')+pt('be',35,62,`<g transform="rotate(20 35 62)">`+re(30,60,10,24,5,'#ec407a')+li('M30 66h10M30 74h10','#fff',2)+el(35,86,4.400,null,'#fff')+'</g>')+pt('bd',65,62,`<g transform="rotate(-20 65 62)">`+re(60,60,10,24,5,'#7cb342')+li('M60 66h10M60 74h10','#fff',2)+el(65,86,4.400,null,'#fff')+'</g>')+
   pt('cab',50,58,ca('M30 40Q28 8 50 6t20 34q-20 8-40 0z','#1e88e5')+[[34,20],[42,11],[50,8],[58,11],[66,20]].map(([x,y],i)=>li(`M${x} ${y}l${(x-50)*.35} -9`,['#e53935','#fdd835','#43a047','#fdd835','#e53935'][i],4)).join('')+el(50,40,17,18,'#f8c8a0')+ca('M34 34q8-6 14-1M66 34q-8-6-14-1','none','stroke="#5d2a12" stroke-width="2.600"')+el(43.600,39,5,3.600,'#fff')+el(56.400,39,5,3.600,'#fff')+el(43.600,39,2,null,'#1a1022')+el(56.400,39,2,null,'#1a1022')+pt('olhos',50,39,'')+ca('M48 41q-2 6-1 7 3 1.600 6 0 1-1-1-7z','#e3a679')+el(38,47,3,null,'#ef5350')+el(62,47,3,null,'#ef5350')+pt('boca',50,53,ca('M42 51q8 3 16 0-1 6-8 6t-8-6z','#c62828')+re(45,51.600,10,2,.5,'#fff'))+li('M42 49q8-2 16 0','#5d2a12',2.200))),
 jackfrost:()=>perna('pe',45,94,20,5.4,'#90caf9','#e3f2fd',7)+perna('pd',56,94,20,5.4,'#90caf9','#e3f2fd',7)+
  pt('corpo',50,94,ca('M37 60q13-7 26 0l6 34-7-4-5 8-5-6-4 7-5-7-5 6-6-9z','#4dd0e1')+li('M44 66l3 5-3 5M56 66l-3 5 3 5','#e0f7fa',1.800)+ca('M36 60l6-4 8 5 8-5 6 4-6 6-8-4-8 4z','#e0f7fa')+braco('be',38,62,22,5.600,'#4dd0e1','#d8f3fb',26)+pt('bd',62,62,`<g transform="rotate(-52 62 62)">`+re(59.200,60,5.600,20,2.800,'#4dd0e1')+el(62,82,3.400,null,'#d8f3fb')+'</g>'+pt('pincel',79,74,li('M79 80L90 52','#b3e5fc',3)+ca('M90 52l-5-5 7-13 5 14z','#fff')))+
   pt('cab',50,58,ca('M36 42l-10-4 10 10zM64 42l10-4-10 10z','#d8f3fb')+el(50,43,13.500,14.500,'#d8f3fb')+olhos(44.600,55.400,42,3.900,{p:'#0277bd'})+li('M39 35l8 2M61 35l-8 2','#81d4fa',2.200)+pt('boca',50,51,ca('M44 50q7 4 13-2-1 7-6 7t-7-5z','#01579b'))+pt('cabelo',50,30,ca('M34 40l-5-16 8 5 0-15 8 9 5-15 6 14 9-8-1 14 8-4-6 16q-4-9-16-9t-16 9z','#f5fdff')+li('M40 24l3 6M50 18v9M60 24l-3 6','#b3e5fc',1.400)))),
});
// o facho da lanterna do Guarda (o único desenho com id)
const DEFS='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="pers-feixe"><stop offset="0" stop-color="#fff8c4" stop-opacity=".75"/><stop offset="1" stop-color="#fff8c4" stop-opacity="0"/></linearGradient></defs></svg>';
// ------------------------------------------------------------------ objetos de cena
const OBJ={
 lapide:[60,70,ca('M8 70V28q0-24 22-24t22 24v42z','#6f7488')+ca('M12 70V29q0-20 18-20','none','stroke="#8f95aa" stroke-width="2"')+li('M22 30h16M30 24v18','#4c5063',3)+ca('M2 70q8-6 14 0 8-8 14 0 8-7 14 0 6-5 14 0z','#33691e')],
 abobora:[80,70,el(40,42,34,26,'#e65100')+el(24,42,17,25,'#f57c00')+el(56,42,17,25,'#f57c00')+el(40,42,15,26,'#fb8c00')+ca('M36 18q-2-12 8-16l4 5q-6 3-5 11z','#558b2f')+ca('M22 38l7-11 7 11zM44 38l7-11 7 11zM18 46l8 4 5-3 5 4 5-4 5 4 5-3 8-2q-4 16-20 16T18 46z','#fff176')],
 caixao:[60,120,ca('M16 2h28l14 28-10 88H12L2 30z','#3e2723')+ca('M19 7h22l11 23-8 83H16L8 30z','#5d4037')+pt('tampa',4,60,ca('M16 2h28l14 28-10 88H12L2 30z','#4e342e')+li('M30 24v44M18 38h24','#ffca28',4))],
 sarcofago:[64,120,ca('M20 4q12-6 24 0 12 4 14 22l-6 90H12L6 26Q8 8 20 4z','#7a5b1e')+ca('M22 9q10-5 20 0 9 4 10 18l-5 84H17l-5-84Q13 13 22 9z','#1a1208')+pt('tampa',6,60,ca('M20 4q12-6 24 0 12 4 14 22l-6 90H12L6 26Q8 8 20 4z','#d4a017')+ca('M18 30q0-18 14-18t14 18l4 18-8 2V36H22v14l-8-2z','#1565c0')+el(32,32,9,10,'#ffcc80')+el(28.5,31,1.6,null,'#111')+el(35.5,31,1.6,null,'#111')+li('M16 62h32M15 74h34M16 86h32M17 98h30','#1565c0',4))],
 caldeirao:[80,64,ca('M10 22q-8 40 30 40t30-40z','#263238')+el(40,22,32,8,'#37474f')+pt('caldo',40,22,el(40,21,27,5.5,'#76ff03')+el(30,20,4,2.4,'#ccff90')+el(50,22,3,2,'#ccff90'))+li('M18 60l-4 4M62 60l4 4','#263238',5)],
 cama:[150,70,re(4,6,8,62,2,'#5d4037')+re(138,20,8,48,2,'#5d4037')+re(8,44,134,10,2,'#6d4c41')+re(12,28,128,18,6,'#90caf9')+ca('M50 28h92v26q-8 5-14 0-8 5-14 0-8 5-14 0-8 5-14 0-8 5-14 0-8 5-14 0-4 2-8 0z','#5c6bc0')+re(14,20,32,13,6,'#fff')+re(12,54,126,14,0,'#0a0612')],
 armario:[84,128,re(4,2,76,122,4,'#4e342e')+re(9,8,66,110,2,'#120a08')+pt('pte',9,60,re(9,8,33,110,1,'#6d4c41')+re(14,16,23,40,2,'#5d4037')+re(14,64,23,46,2,'#5d4037')+el(38,64,2,null,'#ffca28'))+pt('ptd',75,60,re(42,8,33,110,1,'#6d4c41')+re(47,16,23,40,2,'#5d4037')+re(47,64,23,46,2,'#5d4037')+el(46,64,2,null,'#ffca28'))],
 redemoinho:[80,120,`<g class="p-giro">`+[0,1,2,3,4,5].map(i=>li(`M${40-(34-i*5)} ${14+i*18}a${34-i*5} ${9-i} 0 1 0 ${(34-i*5)*2} 0`,i%2?'#d7ccc8':'#a1887f',5)).join('')+'</g>'+el(20,30,2,null,'#8bc34a')+el(58,58,2,null,'#8bc34a')+el(34,88,1.8,null,'#ff8a65')],
 poca:[120,18,el(60,10,56,7,'#0277bd','opacity=".85"')+el(48,8,30,3,'#4fc3f7','opacity=".8"')],
 cabana:[130,170,pt('pata1',48,104,li('M48 102l-8 26 8 26','#ffb300',6)+li('M48 154l-12 6M48 154l2 9M48 154l11 5','#ffb300',4))+pt('pata2',82,104,li('M82 102l8 26-8 26','#ffa000',6)+li('M82 154l-11 6M82 154l0 9M82 154l12 5','#ffa000',4))+re(22,52,86,52,3,'#6d4c41')+li('M22 64h86M22 77h86M22 90h86','#4e342e',2)+ca('M10 56L65 8l55 48z','#33691e')+ca('M22 54L65 17l43 37z','#558b2f')+re(84,10,11,24,1,'#5d4037')+re(34,62,18,16,2,'#ffd54f')+li('M43 62v16M34 70h18','#4e342e',2)+pt('porta',80,86,re(66,62,24,42,2,'#3e2723')+el(86,84,1.8,null,'#ffca28'))+el(65,38,5,null,'#eceff1')+el(63.4,37,1.1,null,'#111')+el(66.6,37,1.1,null,'#111')],
 cavalo:[150,120,pt('p1',42,80,re(38,78,8,38,3,'#0d0d16'))+pt('p2',54,80,re(50,78,8,38,3,'#1a1a28'))+pt('p3',96,80,re(92,78,8,38,3,'#0d0d16'))+pt('p4',108,80,re(104,78,8,38,3,'#1a1a28'))+ca('M34 60q-22 4-24 34 12-6 16-20z','#311b92')+el(74,66,42,18,'#1a1a28')+ca('M98 66q8-24 16-36l24 14q6 8 0 12-10 2-16-4-2 18-14 26z','#1a1a28')+ca('M112 32l3-12 7 12z','#1a1a28')+el(126,42,2.4,null,'#ff1744')+ca('M112 30q-14 4-16 30 8-4 10-14 4-4 6-16z','#4527a0')],
 sapo:[60,46,el(30,30,24,15,'#66bb6a')+el(18,14,7,null,'#66bb6a')+el(42,14,7,null,'#66bb6a')+el(18,13,4,null,'#fff')+el(42,13,4,null,'#fff')+el(19,13,2,null,'#111')+el(43,13,2,null,'#111')+li('M18 32q12 7 24 0','#2e7d32',2.4)+el(12,42,9,3.4,'#43a047')+el(48,42,9,3.4,'#43a047')],
 meia:[34,40,ca('M8 2h15v18l9 9q3 8-6 9-6 0-10-5l-8-9z','#e53935')+li('M8 8h15M8 14h15','#fff',3)],
 flor:[24,48,li('M12 46V18','#43a047',3)+ca('M12 34q8-6 9 0-4 4-9 3z','#43a047')+[0,72,144,216,288].map(a=>el(12,7,4,6,'#ec407a',`transform="rotate(${a} 12 14)"`)).join('')+el(12,14,3.6,null,'#ffeb3b')],
 pepino:[44,16,re(2,3,40,11,5.5,'#43a047')+li('M8 6h28','#a5d6a7',2)+el(12,10,1,null,'#1b5e20')+el(24,11,1,null,'#1b5e20')+el(34,9,1,null,'#1b5e20')],
 espelho:[60,100,el(30,40,26,36,'#ffb300')+el(30,40,21,31,'#cfd8dc')+li('M18 28l12-12M20 42l20-20','#fff',3)+li('M30 76v14','#ffb300',5)+el(30,94,14,4,'#ff8f00')],
 livro:[70,44,ca('M35 10Q18 0 2 8v32q16-8 33 0 17-8 33 0V8Q52 0 35 10z','#fff3e0')+li('M35 10v30M9 14q10-3 20 2M9 21q10-3 20 2M41 16q10-5 20-2M41 23q10-5 20-2','#8d6e63',2)],
 teia:[90,90,li('M2 2L86 30M2 2l66 62M2 2l28 84M2 2h86M2 2v86','#eceff1',1.4)+li('M22 2q2 6-2 10-4 6-10 6l-8 2M44 2q3 14-4 22-8 12-22 14l-16 4M68 2q4 22-6 34-14 20-36 24l-24 4','#eceff1',1.2)],
 cabra:[90,70,re(22,46,6,22,2,'#e0e0e0')+re(32,46,6,22,2,'#eee')+re(52,46,6,22,2,'#e0e0e0')+re(60,46,6,22,2,'#eee')+el(44,40,26,14,'#fafafa')+el(74,28,11,9,'#fafafa')+ca('M70 20q-4-14-12-14 2 8 6 16z','#bcaaa4')+el(77,26,1.8,null,'#111')+ca('M76 36l2 9 5-8z','#e0e0e0')+el(83,30,3,2,'#f8bbd0')],
 caixinha:[26,40,re(2,10,22,28,2,'#e53935')+re(5,16,16,12,1,'#fff')+el(13,22,4,null,'#e53935')+li('M16 10V2h6','#fff',2.4)],
 cadeira:[60,80,li('M12 4v72M48 44v32M12 44h36M12 58h36','#8d6e63',5)+li('M12 10h2M12 22h2','#6d4c41',5)],
 cafe:[28,28,ca('M3 8h16v12q0 6-8 6t-8-6z','#fff')+li('M19 11q7 0 6 5t-7 4','#fff',2.6)+el(11,8.5,7,2,'#5d4037')],
 sanduiche:[40,24,ca('M3 12Q3 2 20 2t17 10z','#e0a458')+re(2,11,36,4,2,'#7cb342')+re(3,14,34,4,1,'#ef5350')+re(3,17,34,6,3,'#d99544')],
 pente:[34,16,re(1,1,32,5,2,'#cfd8dc')+li('M4 6v8M9 6v8M14 6v8M19 6v8M24 6v8M29 6v8','#cfd8dc',2)],
 pilar:[60,60,re(6,8,48,50,1,'#78909c')+re(0,0,60,10,2,'#90a4ae')+li('M18 14v40M30 14v40M42 14v40','#607d8b',3)],
 portal:[90,120,`<g class="p-giro2">`+el(45,60,40,56,'#4a148c')+el(45,60,31,45,'#7b1fa2')+el(45,60,21,32,'#ab47bc')+el(45,60,11,17,'#f3e5f5')+'</g>'],
 moita:[110,60,el(28,40,26,22,'#1b5e20')+el(60,30,30,28,'#2e7d32')+el(88,42,22,18,'#1b5e20')+el(54,36,3.4,null,'#ff1744')+el(68,36,3.4,null,'#ff1744')],
 altar:[90,60,re(4,30,82,30,2,'#ad1457')+re(14,14,62,18,2,'#d81b60')+[10,28,46,64,80].map(x=>el(x,30,5,null,'#ff9800')).join('')+re(20,2,4,12,1,'#fff')+re(66,2,4,12,1,'#fff')+el(22,0,2.4,4,'#ffd54f')+el(68,0,2.4,4,'#ffd54f')+el(45,8,8,8,'#fafafa')+el(42,7,2,null,'#111')+el(48,7,2,null,'#111')],
 bola:[60,60,el(30,30,28,null,'#ff6f00','opacity=".5"')+el(30,30,20,null,'#ffa000')+el(30,30,11,null,'#fff59d')],
 mao:[24,40,re(8,14,9,26,4,'#8bb372')+re(5,4,4,14,2,'#8bb372')+re(10,1,4,15,2,'#8bb372')+re(15,4,4,14,2,'#8bb372')+re(1,14,9,4,2,'#8bb372')],
 osso:[30,12,re(5,4,20,4,2,'#f5f2e6')+el(5,3.5,3.4,null,'#f5f2e6')+el(5,8.5,3.4,null,'#f5f2e6')+el(25,3.5,3.4,null,'#f5f2e6')+el(25,8.5,3.4,null,'#f5f2e6')],
 gorro:[46,32,ca('M2 26Q2 4 22 4q22 0 22 14-8-6-12 0 4 4 4 8z','#d32f2f')+el(43,20,3.6,null,'#d32f2f')+re(1,24,36,6,3,'#b71c1c')],
 quepe:[46,24,ca('M4 16Q2 2 23 2t19 14z','#1a237e')+re(5,13,36,6,2,'#111')+el(23,8,3.4,null,'#ffca28')+ca('M8 19q15-5 34 1-15 5-34-1z','#0d0d0d')],
 pegada:[22,14,el(8,8,7,4,'#8d6e63')+el(17,4,2,null,'#8d6e63')+el(19,8,1.8,null,'#8d6e63')+el(17,12,1.6,null,'#8d6e63')],
 doce:[40,22,ca('M2 3l10 8-10 8zM38 3l-10 8 10 8z','#ff80ab')+el(20,11,10,8.6,'#f50057')+li('M14 5q6 6 4 13M22 3q6 7 3 16','#fff',2.4)],
 passaro:[36,28,el(16,16,11,8,'#29b6f6')+el(26,10,6,null,'#29b6f6')+ca('M31 9l6 2-6 2z','#ffa000')+el(27,9,1.3,null,'#111')+ca('M4 14l-4-6 8 3z','#0288d1')+ca('M12 14q4-10 12-10-2 10-8 12z','#0288d1')]};
const FORMA={folha:'<path d="M1 6Q6-1 11 6 6 13 1 6z" fill="C"/>',petala:'<ellipse cx="6" cy="6" rx="5" ry="3" fill="C"/>',nota:'<path d="M4 1v7a2.4 2 0 1 0 1.4 1.8V4l4 1V2z" fill="C"/>',fogo:'<path d="M6 0q5 5 3 9-3 4-6 0-2-4 3-9z" fill="C"/>',
 gota:'<path d="M6 0q5 7 3 10-3 3-6 0-2-3 3-10z" fill="C"/>',osso:'<g fill="C"><rect x="2" y="5" width="8" height="2"/><circle cx="2" cy="5" r="1.6"/><circle cx="2" cy="7" r="1.6"/><circle cx="10" cy="5" r="1.6"/><circle cx="10" cy="7" r="1.6"/></g>',
 morc:'<path d="M6 5Q4 2 0 4q2 1 2 4 2-2 4 0 2-2 4 0 0-3 2-4-4-2-6 1z" fill="C"/>',estrela:'<path d="M6 0l1.6 4.2L12 4.6 8.6 7.4 9.8 12 6 9.4 2.2 12l1.2-4.6L0 4.6l4.4-.4z" fill="C"/>',cora:'<path d="M6 11Q-2 5 2 2q3-2 4 1 1-3 4-1 4 3-4 9z" fill="C"/>',
 raio:'<path d="M7 0L2 7h3L4 12l6-7H7z" fill="C"/>',zz:'<path d="M2 2h7L3 10h7" fill="none" stroke="C" stroke-width="2"/>',bola:'<circle cx="6" cy="6" r="5" fill="C"/>'};

// ------------------------------------------------------------------ o palco de cada tela
// vazio = o fundo da página: só ali o clique e o balão são deles (o que não está na lista é coisa da página, mesmo que seja nova);
// beira = onde dá para subir e de onde dá para espiar; cartao = atrás do que dá para sumir; peca = o que os travessos podem mexer
const PALCO = {
  painel: {
    vazio: 'html,body,main,header,.featured-bar,.toolbar,.tabs,.filters,.list,.live-columns,.live-col,.live-col-list,[id^=obs-tema-]',
    beira: '.live-col,.list.active',
    cartao: '.live-col,.chat-item',
    peca: 'header h1,.tabs .tab:not(.active),.toolbar .pop-toggle,.live-col-head',
    texto: '#featuredView,.list.active,.live-col-list', // onde há comentário: ninguém passa na frente
    canto: '#somBloqueado.mostrar', // o que mora no canto de baixo: o Guarda dá o aviso ao lado, não em cima
  },
  config: {
    vazio: 'html,body,.cfg-wrap,.cfg-content,.cfg-header,[id^=obs-tema-]',
    beira: '.card',
    cartao: '.card',
    peca: '.cfg-header h1,.cfg-nav a:not(.active),.cfg-content > .card > h3',
  },
};
const palco = () => PALCO[conf.pagina] || PALCO.painel;
const naTela = (q) => q.width > 0 && q.height > 0 && q.bottom > 0 && q.top < H() && q.right > 0 && q.left < W();
// os overlays que estão na tela agora (quem sabe é a página): [{ e, tipo, q }]
let cacheOv = { t: -1e9, l: [] };
function overlays(ja) {
  const t = performance.now();
  if (!ja && t - cacheOv.t < 180) return cacheOv.l;
  let l = [];
  try {
    l = (API.overlaysNaTela ? API.overlaysNaTela() : []).map((o) => ({ ...o, q: caixa(o.e) })).filter((o) => naTela(o.q));
  } catch (e) { errou('overlays', e); }
  return (cacheOv = { t, l }).l;
}
const seletor = (s) => (s ? [...D.querySelectorAll(s)] : []);
const cartoes = () => (naLive() ? (querBrincar() ? overlays() : []).map((o) => o.q) : seletor(palco().cartao).slice(0, 60).map(caixa)).filter(naTela);
// onde há comentário escrito agora: um retângulo por lista, do primeiro ao último que se vê
function textos() {
  const l = [];
  for (const e of naLive() ? [] : seletor(palco().texto)) {
    if (e.querySelector('.live-col-list')) continue; // com as colunas ligadas, cada uma conta por si
    const q = caixa(e), a = e.firstElementChild, b = e.lastElementChild;
    if (!a || !naTela(q)) continue;
    const qa = caixa(a), qb = caixa(b), top = Math.max(q.top, Math.min(qa.top, qb.top)), bottom = Math.min(q.bottom, Math.max(qa.bottom, qb.bottom));
    if (bottom > top) l.push({ left: q.left, right: q.right, top, bottom });
  }
  return l;
}
// a página está vazia neste ponto?
function livre(x, y) {
  if (x < 2 || y < 2 || x > W() - 2 || y > H() - 2) return false;
  if (naLive()) return !overlays().some(({ q }) => x > q.left && x < q.right && y > q.top && y < q.bottom);
  const e = D.elementFromPoint(x, y);
  return !e || !e.matches || e.matches(palco().vazio);
}
// o balão cabe aqui sem tapar nada? (confere uma malha de pontos)
function cabeAqui(c) {
  if (naLive()) return !overlays().some(({ q }) => bate(c, q));
  const nx = Math.max(2, Math.ceil((c.right - c.left) / 46)), ny = Math.max(2, Math.ceil((c.bottom - c.top) / 22));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) if (!livre(c.left + ((c.right - c.left) * i) / nx, c.top + ((c.bottom - c.top) * j) / ny)) return false;
  return true;
}

let TEMA = 'bruxas';
const NAT = () => TEMA === 'natal';
let raiz = null, meio = null, frente = null, ligado = false, parado = false, atores = [], tam = 92, relogio = 0, proximo = 0, proxRonda = 0, contaFx = 0;
let mouse = { x: -999, y: -999, t: 0 }, expulsoAte = 0, ultimos = [], geral = 0;
let cachePol = { t: -1e9, l: [] };
// O tamanho: 100% é o de fábrica, conforme a altura da tela; o maior (800%) é a tela inteira.
let cheia = 900; // a altura toda: ninguém passa dela
const pedeTam = () => (conf.tamanho == null ? 100 : Math.max(0, +conf.tamanho || 0));
function medir() {
  const live = naLive(), base = live ? Math.min(H(), W() * 1.1) * 0.13 : Math.min(118, Math.max(72, H() * 0.115)), p = pedeTam();
  cheia = Math.max(60, Math.round(live ? Math.min(H(), W() * 1.2) : H()));
  tam = p >= 800 ? cheia : Math.round(Math.max(8, Math.min(cheia, (base * p) / 100)));
  for (const e of [raiz, meio, frente]) if (e) { e.style.setProperty('--pers-tam', tam + 'px'); e.style.setProperty('--pers-k', String(p / 100)); }
  for (const b of frente ? frente.querySelectorAll('.pers-fala') : []) if (b._poe) { b._r = null; b._poe(); } // o balão que está na tela se ajeita já
  // a faixa do chão no painel (até um terço da página); em janela baixa, ou sem ninguém para aparecer, o espaço é dos comentários
  const faixa = ligado && conf.chao && conf.pagina === 'painel' && innerHeight >= 560 && teto() > 0 ? Math.round(Math.min(tam * 0.8, innerHeight * 0.3) / zoomDe(D.body)) + 'px' : '';
  if (R.style.getPropertyValue('--pers-chao') !== faixa) R.style.setProperty('--pers-chao', faixa);
}
const alturaDe = (d) => Math.min(cheia, tam * (d.alt || 1));
// a passada: por menor (ou maior) que alguém fique, atravessa a tela num tempo razoável
const ritmo = () => Math.max(W() / 28, Math.min(tam, Math.max(160, W() / 6)));
const T = (s, x, y) => `translate3d(${(x - s.w / 2).toFixed(1)}px,${(y - s.h).toFixed(1)}px,0)`;
const fundoY = () => Math.min(26, H() * 0.03); // o chão tem fundo: cada um pisa numa altura
const chaoY = () => H() - 3 - rnd() * fundoY();
const noAr = (s) => s.y < H() - Math.max(34, tam * 0.6);
// Na live eles ficam atrás dos overlays: parado ali, ninguém veria quem é desta altura. Os trechos do chão em que a cabeça dele fica tampada
function tampados(h, folga) {
  const y = H() - 3, r = [];
  if (!naLive()) return r;
  const l = overlays().filter(({ q }) => q.top < y - h * 0.72 && q.bottom > y - fundoY() - h * 0.9).map(({ q }) => [q.left - folga, q.right + folga]).filter((t) => t[1] > t[0]);
  for (const t of l.sort((a, b) => a[0] - b[0])) {
    const u = r[r.length - 1];
    if (u && t[0] <= u[1]) u[1] = Math.max(u[1], t[1]);
    else r.push(t);
  }
  return r;
}
// o lugar à vista mais perto de x (com a largura toda tampada, x mesmo); meia = metade da largura do grupo, se forem vários
function aVista(x, h = tam, meia = 0) {
  const l = tampados(h, tam * 0.35 + meia), b = Math.min(W() / 2, tam * 0.5 + meia), vaos = [];
  if (!l.some((t) => x > t[0] && x < t[1])) return x;
  let de = b;
  for (const t of l) {
    if (t[0] >= de) vaos.push([de, t[0]]);
    de = Math.max(de, t[1]);
  }
  if (W() - b >= de) vaos.push([de, W() - b]);
  if (!vaos.length) return x;
  const longe = (v) => (x < v[0] ? v[0] - x : x - v[1]), v = vaos.reduce((m, o) => (longe(o) < longe(m) ? o : m)), k = rnd() * Math.min(v[1] - v[0], tam * 2);
  return x < v[0] ? v[0] + k : v[1] - k;
}
// quem está no chão, atrás de um overlay: para onde ir para aparecer (null = está à vista, ou não há onde aparecer)
function paraAVista(c) {
  const s = c.s, x = s.pol || noAr(s) ? s.x : aVista(s.x, s.h);
  return Math.abs(x - s.x) < 5 ? null : x;
}
// as beiradas onde cabe alguém em pé (alto) ou só espiando (fresta)
function poleiros() {
  const t = performance.now();
  if (t - cachePol.t < (naLive() ? 1500 : 4000)) return cachePol.l;
  const l = [], alto = naLive() ? tam * 0.7 : 90;
  for (const e of naLive() ? (querBrincar() ? overlays() : []).map((o) => o.e) : seletor(palco().beira)) { // (na live, com «Brincam» em 0, ninguém encosta nos overlays)
    const q = caixa(e);
    if (q.width < tam * 1.1 || q.height < 26 || q.top < alto || q.top > H() - 50) continue;
    for (let x = q.left + tam * 0.4; x < q.right - tam * 0.3; x += Math.max(24, tam * 0.58)) {
      l.push({
        x, y: q.top, e,
        alto: q.top > tam && livre(x, q.top - 14) && livre(x, q.top - tam * 0.62) && livre(x - tam * 0.25, q.top - tam * 0.4) && livre(x + tam * 0.25, q.top - tam * 0.4),
        fresta: (!naLive() || q.height > tam * 0.85) && livre(x, q.top - 7) && livre(x, q.top - 24),
      });
    }
    if (l.length > 160) break;
  }
  return (cachePol = { t, l }).l;
}

// a mini língua dos movimentos: 'r-20,y-4,s1.2|…' = quadros separados por |; r graus, x/y pontos do desenho, s/sx/sy escala, k entorta, o opacidade
function quadros(str, k) {
  return str.split('|').map((f) => {
    let tr = '', o;
    for (const q of f.trim().split(',')) {
      const m = /^([a-z]+)(-?[\d.]+)$/.exec(q.trim());
      if (!m) continue;
      const v = +m[2];
      switch (m[1]) {
        case 'r': tr += `rotate(${v}deg) `; break;
        case 'x': tr += `translateX(${(v * k).toFixed(2)}px) `; break;
        case 'y': tr += `translateY(${(v * k).toFixed(2)}px) `; break;
        case 's': tr += `scale(${v}) `; break;
        case 'sx': tr += `scaleX(${v}) `; break;
        case 'sy': tr += `scaleY(${v}) `; break;
        case 'k': tr += `skewX(${v}deg) `; break;
        case 'o': o = v;
      }
    }
    const r = { transform: tr || 'none' };
    if (o !== undefined) r.opacity = o;
    return r;
  });
}
function particula(x, y, forma, cor, o = {}) {
  if (!raiz || contaFx > 70) return;
  contaFx++;
  const k = naLive() ? tam / 100 : Math.max(0.3, pedeTam() / 100), s = (o.t || 10) * k, e = D.createElement('i');
  e.className = 'pers-fx';
  e.style.cssText = `width:${s}px;height:${s}px;left:${x - s / 2}px;top:${y - s / 2}px`;
  e.innerHTML = `<svg viewBox="0 0 12 12">${FORMA[forma].replace(/C/g, cor)}</svg>`;
  raiz.appendChild(e);
  const a = o.ang == null ? rnd() * TAU : o.ang, d = (o.d || 50) * (naLive() ? Math.max(Math.min(1, tam / 70), k * 0.7) : k) * entre(0.5, 1.1), g = o.g || 0, dx = Math.cos(a) * d, dy = Math.sin(a) * d;
  const fim = () => { e.remove(); contaFx = Math.max(0, contaFx - 1); };
  const an = e.animate([
    { transform: 'translate(0,0) scale(.4) rotate(0)', opacity: 1 },
    { transform: `translate(${dx * 0.7}px,${dy * 0.7 + g * 0.35}px) scale(1) rotate(${entre(-160, 160)}deg)`, opacity: 1, offset: 0.6 },
    { transform: `translate(${dx}px,${dy + g}px) scale(${o.fim == null ? 0.6 : o.fim}) rotate(${entre(-320, 320)}deg)`, opacity: 0 },
  ], { duration: (o.ms || 900) * entre(0.7, 1.2), easing: 'ease-out', fill: 'forwards' });
  an.onfinish = fim;
  an.oncancel = fim;
}
function anel(x, y, cor, r = 70, ms = 700) {
  if (!raiz) return;
  const e = D.createElement('i');
  e.className = 'pers-anel';
  e.style.cssText = `left:${x - r}px;top:${y - r}px;width:${r * 2}px;height:${r * 2}px;border-color:${cor}`;
  raiz.appendChild(e);
  e.animate([{ transform: 'scale(.1)', opacity: 0.9 }, { transform: 'scale(1)', opacity: 0 }], { duration: ms, easing: 'ease-out' }).onfinish = () => e.remove();
}

// ------------------------------------------------------------------ cada personagem em cena
class Ator {
  constructor(id, x, y) {
    const d = ELENCO[id], h = alturaDe(d);
    this.id = id;
    this.d = d;
    this._t = { n: 0, ac: new Set() }; // a vez da cena (n) e as esperas que dá para cortar (ac)
    this.fila = [];
    this.cliques = 0;
    this.nasceu = performance.now();
    this.vida = entre(38, 95) * 1000;
    this.s = { x, y, dir: 1, w: (h * 100) / 120, h };
    const e = (this.el = D.createElement('div'));
    e.className = 'pers pers-' + id;
    e.style.width = this.s.w + 'px';
    e.style.height = h + 'px';
    e.innerHTML = `<div class="pers-v"><div class="pers-p"><div class="pers-r" style="animation-delay:-${(rnd() * 3).toFixed(1)}s">${folha(sombra + ARTE[id]())}</div></div></div>`;
    this.v = e.firstChild;
    this.p = this.v.firstChild;
    this.poe(x, y);
    raiz.appendChild(e);
  }
  // a cena desta vez ainda vale? (outra começou = esta para)
  chk() { if (this._tk !== undefined && this._tk !== this._t.n) throw PAROU; }
  poe(x, y) { this.s.x = x; this.s.y = y; this.el.style.transform = T(this.s, x, y); }
  vira(d) {
    this.s.dir = d < 0 ? -1 : 1;
    this.v.style.transform = d < 0 ? 'scaleX(-1)' : '';
    const r = (this._m || this).leva;
    if (r && r.poe) r.poe();
  }
  olha(x) { this.vira(x < this.s.x ? -1 : 1); }
  async esp(ms) {
    this.chk();
    await new Promise((r) => {
      const f = () => { clearTimeout(t); this._t.ac.delete(f); r(); }, t = setTimeout(f, ms);
      this._t.ac.add(f);
    });
    this.chk();
  }
  async fim_(a) {
    try { await a.finished; } catch { throw PAROU; }
    this.chk();
  }
  // mexe uma parte do corpo («eu» = o corpo todo). o: rep repete, vai vai e volta, e suavidade, fica fica no último quadro
  f(parte, str, ms = 500, o = {}) {
    this.chk();
    const eu = parte === 'eu', al = eu ? [this.p] : this.el.querySelectorAll('.p-' + parte);
    let a = null;
    for (const e of al) {
      a = e.animate(quadros(str, eu ? this.s.h / 100 : 1), { duration: ms, iterations: o.rep || 1, direction: o.vai ? 'alternate' : 'normal', easing: o.e || 'ease-in-out', fill: o.fica ? 'forwards' : 'none' });
    }
    return a;
  }
  async t(parte, str, ms, o) {
    const a = this.f(parte, str, ms, o);
    if (a) await this.fim_(a);
  }
  async vai(x, y, ms, e = 'ease-in-out') {
    this.chk();
    const s = this.s, a = this.el.animate([{ transform: T(s, s.x, s.y) }, { transform: T(s, x, y) }], { duration: Math.max(1, ms), easing: e, fill: 'forwards' });
    await this.fim_(a);
    this.acerta();
    this.poe(x, y);
    a.cancel();
  }
  // mudaram o tamanho no meio do passo dele: acerta no fim do passo (quem está com um overlay nas mãos, no fim do serviço)
  acerta() { if (!(naLive() && this.m.ocup === 1)) remedir(this.m); }
  async caminho(ps, ms, e = 'linear') {
    this.chk();
    const s = this.s, a = this.el.animate([[s.x, s.y], ...ps].map((q) => ({ transform: T(s, q[0], q[1]) })), { duration: ms, easing: e, fill: 'forwards' });
    await this.fim_(a);
    const u = ps[ps.length - 1];
    this.acerta();
    this.poe(u[0], u[1]);
    a.cancel();
  }
  async arco(x, y, h, ms) {
    const { x: x0, y: y0 } = this.s, ps = [];
    for (let i = 1; i <= 9; i++) {
      const k = i / 9;
      ps.push([x0 + (x - x0) * k, y0 + (y - y0) * k - 4 * h * k * (1 - k)]);
    }
    await this.caminho(ps, ms);
  }
  // anda até x do jeito dele (passo, pulo, arrasta, flutua, trote, rasteja, voa, oito)
  async anda(x, vel = 1) {
    const s = this.s, b = this.passeando ? Math.min(W() / 2, tam * 0.5) : -tam * 1.2; // (passeando à toa, ninguém sai da tela)
    if (this.passeando && !s.pol) x = aVista(x, s.h); // (nem para atrás de um overlay)
    x = Math.max(b, Math.min(W() - b, x));
    // por trás de um overlay ninguém o vê: passa correndo (menos quando é lá mesmo que ele vai ficar)
    const l = noAr(s) ? [] : tampados(s.h, -tam * 0.2), vai = Math.sign(x - s.x);
    for (const t of vai < 0 ? l.reverse() : l) {
      const de = vai > 0 ? t[0] : t[1], ate = vai > 0 ? Math.min(x, t[1]) : Math.max(x, t[0]);
      if ((ate - s.x) * vai <= 0 || (x - de) * vai <= 0 || (x > t[0] && x < t[1])) continue; // já passou dele, nem chega lá, ou para nele
      if ((de - s.x) * vai > 0) await this.trecho(de, vel);
      await this.trecho(ate, vel, 700);
    }
    await this.trecho(x, vel);
  }
  async trecho(x, vel, max = Infinity) {
    const s = this.s, d = Math.abs(x - s.x), jeito = this.d.anda || 'passo';
    const r = ritmo(), v = r * vel * ({ passo: 0.75, arrasta: vel > 1.15 ? 0.62 : 0.36, flutua: 0.6, trote: 2, rasteja: 0.65, voa: 1.5, oito: 1.1 }[jeito] || 0.7);
    if (d < 4) return;
    this.olha(x);
    if (jeito === 'pulo') {
      const n = Math.max(1, Math.min(max / 350, Math.round(d / (r * 0.5 * Math.max(1, vel))))), dx = (x - s.x) / n;
      for (let i = 0; i < n; i++) {
        this.f('eu', 'sy1|sy.9,sx1.06|sy1.05|sy1', 330);
        await this.arco(s.x + dx, s.y, tam * 0.2, 330 / Math.max(1, vel * 0.8));
        await this.esp(70);
      }
      return;
    }
    this.el.classList.add('a-' + jeito);
    this.el.style.setProperty('--passo', (0.52 / Math.max(0.6, vel)).toFixed(2) + 's');
    try {
      if (jeito === 'voa') {
        const y0 = s.y, x0 = s.x, ps = [], n = 8;
        for (let i = 1; i <= n; i++) ps.push([x0 + ((x - x0) * i) / n, y0 + Math.sin((i / n) * Math.PI * 3) * tam * 0.18]);
        await this.caminho(ps, Math.min(max, (d / v) * 1000));
      } else await this.vai(x, s.y, Math.min(max, (d / v) * 1000), jeito === 'flutua' ? 'ease-in-out' : 'linear');
    } finally {
      this.el.classList.remove('a-' + jeito);
    }
  }
  // o balão: fica onde não tapa nada; sem lugar, espera escondido. o.forca = aviso do Guarda (sem lugar livre, passa na frente); o.icone = marca da rede
  fala(txt, ms, o = {}) {
    if ((!conf.falas && !o.forca) || !frente || !txt || !falasProntas) return false;
    // o francês põe espaço antes de ! ? : ;: aqui ele vira um que não quebra a linha
    const dito = traduz(txt).replace(/ (?=[!?:;»])/g, '\u00a0'), pt = Array.isArray(txt) ? txt[0] : txt;
    if (!dito) return false;
    this.cala();
    const b = D.createElement('div');
    b.className = 'pers-fala' + (o.classe ? ' ' + o.classe : '');
    if (o.icone) b.innerHTML = o.icone;
    b.appendChild(D.createTextNode(dito));
    frente.appendChild(b);
    // o tempo pedido foi pensado para a frase em português: outra língua mais comprida fica mais
    const n = letras(txt);
    ms = ms ? ms * Math.max(1, Math.min(1.7, n / Math.max(1, pt.length))) : 1500 + n * 55;
    if (naLive()) ms = Math.max(ms * 1.15, 1300);
    const vao = naLive() ? Math.max(4, Math.min(34, tam * 0.09)) : 10;
    let ok = false;
    const poe = () => {
      if (!b.isConnected) return;
      const w = b.offsetWidth, h = b.offsetHeight, q = this.el.getBoundingClientRect(), cx = q.left + q.width / 2; // (medido a cada vez: o tamanho pode mudar com o balão na tela)
      if (!o.forca && !this.preso && !livre(cx, q.top + q.height * 0.3) && !livre(cx, q.top + q.height * 0.12)) {
        b.style.visibility = 'hidden';
        b._r = null;
        return;
      }
      const ou = [...frente.querySelectorAll('.pers-fala')].filter((z) => z !== b && z.style.visibility !== 'hidden')
        .flatMap((z) => { const g = z.getBoundingClientRect(), a = z._r; return a ? [g, { left: a[0], top: a[1], right: a[0] + g.width, bottom: a[1] + g.height }] : [g]; });
      let r = null;
      const lugares = [
        [cx - w / 2, q.top - h - vao, 'b'], [q.right + 4, q.top, 'e'], [q.left - w - 4, q.top, 'd'], [cx - w * 0.15, q.top - h - vao * 0.6, 'b'],
        [cx - w * 0.85, q.top - h - vao * 0.6, 'b'], [cx - w / 2, q.top - h * 2 - 18, 'b'], [cx - w / 2, q.top - h * 3 - 26, 'b'],
      ];
      if (o.forca) lugares.push([q.left - w - 4, H() - h - 6, 'd'], [q.right + 4, H() - h - 6, 'e']); // no chão, ao lado dele
      for (const livre_ of o.forca ? [true, false] : [true]) {
        for (const [x, y, l] of lugares) {
          const X = Math.max(6, Math.min(W() - w - 6, x)), Y = Math.max(6, Math.min(H() - h - 6, y)), c = { left: X, top: Y, right: X + w, bottom: Y + h };
          if (!ou.some((z) => bate(c, z)) && (!livre_ || cabeAqui(c))) { r = [X, Y, l]; break; }
        }
        if (r) break;
      }
      if (!r && o.forca) r = [Math.max(6, Math.min(W() - w - 6, cx - w / 2)), Math.max(6, q.top - h - vao), 'b'];
      b.style.visibility = r ? 'visible' : 'hidden';
      if (!r) { b._r = null; return; }
      // desliza só quando o caminho está livre; senão, muda de lugar num pulo
      const v = b._r, u = v && { left: Math.min(v[0], r[0]), top: Math.min(v[1], r[1]), right: Math.max(v[0], r[0]) + w, bottom: Math.max(v[1], r[1]) + h };
      b.style.transition = u && !ou.some((z) => bate(u, z)) && (o.forca || cabeAqui(u)) ? '' : 'none';
      b._r = r;
      b.style.transform = `translate(${r[0].toFixed(0)}px,${r[1].toFixed(0)}px)`;
      b.style.setProperty('--px', Math.max(10, Math.min(w - 14, cx - r[0] - 4)).toFixed(0) + 'px');
      b.dataset.l = r[2];
      ok = true;
    };
    b._poe = poe;
    poe();
    const i = setInterval(poe, 140), T_ = this._t;
    const fim = () => {
      clearInterval(i);
      clearTimeout(t);
      b.classList.add('vai');
      setTimeout(() => b.remove(), 220);
      if (T_.fala === fim) T_.fala = null;
    };
    const t = setTimeout(fim, ms);
    T_.fala = fim;
    return ok;
  }
  cala() { if (this._t.fala) this._t.fala(); }
  diz(k) {
    const l = (this.d.falas || {})[k];
    if (l && l.length) this.fala(sorteia(l));
  }
  fx(forma, cor, n = 8, o = {}) {
    const s = this.s, x = s.x + ((o.x || 0) * s.h * s.dir) / 100, y = s.y - ((o.y == null ? 50 : o.y) * s.h) / 100;
    for (let i = 0; i < n; i++) particula(x + entre(-1, 1) * (o.esp || 8), y + entre(-1, 1) * (o.espy || 4), forma, Array.isArray(cor) ? sorteia(cor) : cor, o);
  }
  // objeto de cena: some sozinho quando a cena acaba (e.tira() tira antes)
  obj(n, larg, x, y, o = {}) {
    this.chk();
    const [w, h, c] = OBJ[n], e = D.createElement('div'), hh = (larg * h) / w;
    e.className = 'pers-obj pers-o-' + n;
    e.style.cssText = `width:${larg}px;height:${hh}px;left:${x - larg / 2}px;top:${y - hh}px`;
    e.innerHTML = `<svg viewBox="0 0 ${w} ${h}">${c}</svg>`;
    if (o.frente) raiz.appendChild(e);
    else raiz.insertBefore(e, raiz.firstChild);
    e.mexe = (str, ms, p = {}) => {
      const a = (p.parte ? e.querySelector('.p-' + p.parte) : e).animate(quadros(str, p.parte ? 1 : hh / 100), { duration: ms, iterations: p.rep || 1, easing: p.e || 'ease-in-out', fill: p.fica === false ? 'none' : 'forwards' });
      const r = this.fim_(a);
      r.catch(() => {});
      return r;
    };
    (this._t.objs = this._t.objs || new Set()).add(e);
    e.tira = (ms = 300) => {
      this._t.objs.delete(e);
      const a = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
      a.onfinish = a.oncancel = () => e.remove();
    };
    return e;
  }
  some() { this.m.fim = true; }
  get m() { return this._m || this; } // o ator de verdade (dentro de uma cena, «c» é uma vez dele)
}

const ehMinha = (a) => !(window.CSSAnimation && a instanceof CSSAnimation);
function limpar(m) {
  for (const a of m.el.getAnimations({ subtree: true })) if (ehMinha(a)) a.cancel();
  m.el.className = 'pers pers-' + m.id;
  for (const o of [...(m._t.objs || [])]) o.tira(250);
  m.el.style.opacity = '';
  if (!m.preso && raiz && m.el.parentNode !== raiz) raiz.appendChild(m.el);
}
// congela o ator onde ele aparece agora (no meio de um passo ou de um pulo)
function fixar(m) {
  try {
    const q = new DOMMatrix(getComputedStyle(m.el).transform);
    m.s.x = q.e + m.s.w / 2;
    m.s.y = q.f + m.s.h;
    m.el.style.transform = T(m.s, m.s.x, m.s.y);
  } catch { /* fica onde estava */ }
}
function interromper(m, f) {
  if (m.fim) return;
  fixar(m);
  m.fila = [f];
  m._t.n++;
  for (const a of m.el.getAnimations({ subtree: true })) if (ehMinha(a)) a.cancel();
  for (const ac of [...m._t.ac]) ac();
}
async function rodar(m, f) {
  const c = Object.create(m);
  c._m = m;
  c._tk = ++m._t.n;
  let mal = false;
  try {
    await f(c);
  } catch (e) {
    if (e !== PAROU) { mal = true; errou(m.id, e); }
  }
  if (!m.fim) limpar(m);
  if (mal) await espera(400);
}
// mudou o tamanho com ele em cena: cresce (ou encolhe) sem sair do lugar
function remedir(m) {
  const h = alturaDe(m.d);
  if (Math.abs(h - m.s.h) < 0.5) return;
  const k = h / m.s.h, { x, y } = m.s;
  for (const { style: e } of m._t.objs || []) { // o que ele tem em cena (o like, a cadeira…) muda junto, a partir dos pés dele; o que está longe, no lugar
    const [l, t, w, a] = [e.left, e.top, e.width, e.height].map((v) => parseFloat(v) || 0), perto = Math.hypot(l + w / 2 - x, t + a - y) < m.s.h * 1.5;
    const X = perto ? x : l + w / 2, Y = perto ? y : t + a;
    Object.assign(e, { left: X + (l - X) * k + 'px', top: Y + (t - Y) * k + 'px', width: w * k + 'px', height: a * k + 'px' });
  }
  m.s.h = h;
  m.s.w = (h * 100) / 120;
  m.el.style.width = m.s.w + 'px';
  m.el.style.height = h + 'px';
  m.poe(m.s.x, m.s.y);
}
async function viver(m, entrada) {
  m.fila = [entrada];
  atores.push(m);
  while (!m.fim && ligado && m.ger === geral) {
    remedir(m);
    m.passeando = 0;
    const t0 = performance.now();
    await rodar(m, m.fila.shift() || decidir(m));
    if (performance.now() - t0 < 3 && !m.fila.length) await espera(50); // não havia o que fazer: um respiro, para a página nunca travar
  }
  m.fim = true;
  m.cala();
  for (const o of [...(m._t.objs || [])]) o.tira(200);
  m.el.remove();
  atores = atores.filter((x) => x !== m);
}

// ------------------------------------------------------------------ o acervo comum
const doLado=c=>{const e=rnd()<.5;c.poe(e?-tam*.7:W()+tam*.7,chaoY());c.vira(e?1:-1)};
const xLivre=(c)=>aVista(entre(tam*.6,W()-tam*.6),c&&c.s?c.s.h:tam);
// quem anda aos passinhos até x: onde termina o próximo (se fosse parar atrás de um overlay, vai direto ao outro lado)
const passinho=(c,x,p)=>{const v=x<c.s.x?-1:1,n=c.s.x+v*p,t=tampados(c.s.h,-tam*.2).find(t=>n>t[0]&&n<t[1]);return !t||x>t[0]&&x<t[1]?n:v>0?t[1]:t[0]};
async function aoChao(c){if(c.s.y<H()-34&&!c.d.voa)await c.vai(c.s.x,chaoY(),Math.max(200,Math.sqrt(H()-c.s.y)*26),'cubic-bezier(.5,0,1,.6)'),await c.t('eu','sy1|sy.8,sx1.15|sy1.05|sy1',260)}
const E={
 async monte(c){const x=xLivre(c),y=chaoY();c.poe(x,y+tam*1.1);const k=c.obj('monteneve',tam*1.2,x,y,{frente:true});await k.mexe('sy0|sy1',400);await k.mexe('r0|r-2|r2|r0',420);await c.vai(x,y,600,'cubic-bezier(.2,1.4,.5,1)');c.fx('bola','#fff',12,{y:30,d:60,g:40});await c.t('eu','x0|x-4|x4|x0',160,{rep:3});await k.mexe('sy1|sy0',500)},
 async caixa(c){const x=xLivre(c),y=chaoY(),a=c.obj('presentao',tam*.95,x,y,{frente:true});c.poe(x,H()+tam*2);await a.mexe('y-200|y0|y-10|y0',560);await a.mexe('r0|r-5|r5|r0',420);a.mexe('y0,r0|y-70,r-50',420,{parte:'tampa'});c.poe(x,y);c.f('eu','s.3|s1',420);c.fx('estrela',['#ffd54f','#e53935','#fff'],12,{y:60,ang:-1.57,d:90,g:50});await c.arco(x+(rnd()<.5?-1:1)*tam*1.05,y,tam*1.1,650);await c.t('eu','sy.8|sy1',160)},
 async tobogan(c){const e=rnd()<.5,y=chaoY(),x=xLivre(c),t=c.obj('trenozinho',tam*.95,e?-tam:W()+tam,y,{frente:true});c.poe(e?-tam:W()+tam,y-tam*.2);c.vira(e?1:-1);const ms=Math.abs(x-c.s.x)/ritmo()*330+300,sg=e?1:-1;t.style.left=(x-tam*.475)+'px';t.animate([{transform:`translateX(${(e?-tam:W()+tam)-x}px) scaleX(${sg})`},{transform:`scaleX(${sg})`}],{duration:ms,easing:'ease-out',fill:'forwards'});c.f('pe','r-80|r-80',ms);c.f('pd','r-74|r-74',ms);await c.vai(x,y-tam*.2,ms,'ease-out');c.fx('bola','#fff',12,{y:4,d:60});await c.arco(x+sg*tam*.7,y,tam*.4,420);t.tira(500)},
 async lado(c){doLado(c);await c.anda(xLivre(c))},
 async tumulo(c){if(NAT())return E.monte(c);const x=xLivre(c),y=chaoY();c.poe(x,y+tam*1.15);const l=c.obj('lapide',tam*.55,x+tam*.5,y);await l.mexe('y40|y0',500);for(let i=0;i<3;i++){c.fx('bola',['#5d4037','#795548'],4,{y:115,g:30,d:30});await c.esp(180)}await c.vai(x,y,1300,'steps(9)');c.fx('bola',['#5d4037','#795548'],8,{y:2,g:24,d:44});await c.t('eu','r-4|r4|r-3|r0',300)},
 async fumaca(c){c.poe(xLivre(c),chaoY());c.fx('bola',['#b39ddb','#7e57c2','#d1c4e9'],16,{y:45,t:20,d:46,ms:800,fim:1.6});await c.t('eu','s0,o0|s1.1,o1|s1',420)},
 async ceu(c){const x=xLivre(c),y=chaoY();c.poe(x,-10);c.f('eu','r0|r360',900);await c.vai(x,y,900,'cubic-bezier(.5,0,1,.7)');c.fx('bola','#a1887f',8,{y:0,d:40});await c.t('eu','sy1|sy.55,sx1.35|sy1.12|sy1',420);await c.esp(300)},
 async espia(c){const l=poleiros().filter(p=>p.fresta);if(!l.length)return E.lado(c);const p=sorteia(l);c.poe(p.x,p.y+tam*1.05);await c.vai(p.x,p.y+tam*.62,900);await c.t('cab','r0|r-9|r9|r0',1100);if(rnd()<.5){await c.vai(p.x,p.y+tam,260);await c.esp(500);await c.vai(p.x,p.y+tam*.5,340)}await c.esp(500);
  if(p.alto){await c.arco(p.x,p.y+1,tam*.3,420);c.s.pol=p;await c.t('eu','sy.85|sy1',200)}else{await c.vai(p.x,p.y+tam*1.1,350);c.poe(p.x,H()+tam);await c.arco(p.x,chaoY(),tam*.5,600)}},
 async abobora(c){if(NAT())return E.caixa(c);const x=xLivre(c),y=chaoY(),a=c.obj('abobora',tam*.9,x,y,{frente:true});c.poe(x,H()+tam*2);a.mexe('s0|s1.1|s1',400);await c.esp(500);await a.mexe('r0|r-7|r7|r-7|r0',500);c.poe(x,y);c.f('eu','s.3|s1',500);await c.arco(x+(rnd()<.5?-1:1)*tam*1.1,y,tam*1.1,650);await c.t('eu','sy.8|sy1',160)},
 async portal(c){const x=xLivre(c),y=chaoY(),p=c.obj('portal',tam*.95,x,y);c.poe(x,y);c.f('eu','o0|o0',500);await p.mexe('sx0|sx1',450);await c.t('eu','s.2,r-200,o0|s1,r0,o1',650);await p.mexe('sx1|sx0',350)},
 async voando(c){const e=rnd()<.5;c.poe(e?-tam:W()+tam,entre(.2,.6)*H());c.vira(e?1:-1);const x=xLivre(c);c.el.classList.add('a-voa');await c.caminho([[x*.5+c.s.x*.5,c.s.y-tam*.6],[x,chaoY()-(c.d.voa?tam*.8:0)]],2100,'ease-in-out')}};
const S={
 async monte(c){await aoChao(c);const k=c.obj('monteneve',tam*1.2,c.s.x,c.s.y,{frente:true});await k.mexe('sy0|sy1',350);await c.arco(c.s.x,c.s.y,tam*.5,420);c.fx('bola','#fff',14,{y:20,d:60,g:40});await c.vai(c.s.x,c.s.y+tam*1.15,380,'ease-in');c.some()},
 async caixa(c){await aoChao(c);const a=c.obj('presentao',tam*.95,c.s.x,c.s.y,{frente:true});a.mexe('y-70,r-40|y-70,r-40',10,{parte:'tampa'});await a.mexe('s0|s1',300);await c.t('eu','s1|s.4,o0',360,{fica:1});await a.mexe('y-70,r-40|y0,r0',320,{parte:'tampa'});await a.mexe('r0|r-4|r4|r0|y-9|y0',500);await a.mexe('s1|s1.1|s0',350);c.some()},
 async lado(c){await aoChao(c);await c.anda(c.s.x<W()/2?-tam*1.1:W()+tam*1.1,1.25);c.some()},
 async afunda(c){await aoChao(c);c.fx('bola',['#5d4037','#795548'],8,{y:2,d:40});await c.vai(c.s.x,H()+tam*1.2,1100,'steps(8)');c.some()},
 async fumaca(c){c.fx('bola',['#b39ddb','#7e57c2','#d1c4e9'],16,{t:20,d:46,ms:800,fim:1.6});await c.t('eu','s1|s1.15|s0,o0',320,{fica:1});c.some()},
 async cartao(c){await aoChao(c);const e=cartoes().filter(q=>q.bottom>H()*.35&&q.bottom<H()-tam*.5);if(!e.length)return S.fumaca(c);const q=sorteia(e),x=entre(q.left+tam,q.right-tam);await c.anda(x,1.2);await c.t('cab','r0|r-14|r14|r0',600);await c.arco(x,q.bottom-4,tam*.35,520);c.some()},
 async portal(c){const p=c.obj('portal',tam*.95,c.s.x,c.s.y);await p.mexe('sx0|sx1',450);await c.t('eu','s1,r0,o1|s.1,r260,o0',600,{fica:1});await p.mexe('sx1|sx0',300);c.some()},
 async voando(c){c.el.classList.add('a-voa');const d=c.s.x<W()/2?-1:1;c.vira(d);await c.caminho([[c.s.x+d*tam,c.s.y-tam*1.4],[d<0?-tam*1.5:W()+tam*1.5,H()*.15]],1700,'ease-in');c.some()},
 async foge(c){c.f('eu','y0|y-12|y0',260);await c.esp(200);await aoChao(c);await c.anda(c.s.x<W()/2?-tam*1.1:W()+tam*1.1,3.2);c.some()}};
const O={
 async olha(c){await c.t('cab','r0|r-10|r-10|r10|r10|r0',2200)},async coca(c){c.f('cab','r0|r8|r8|r0',1300);await c.t('bd','r0|r-130|r-118|r-130|r-118|r-130|r0',1300)},
 async boceja(c){c.f('boca','s1|s1.6|s1.7|s1',1500);c.f('be','r0|r50|r50|r0',1500);await c.t('bd','r0|r-140|r-150|r0',1500)},async pulinho(c){for(let i=0;i<2;i++){c.f('eu','sy1|sy.88|sy1.06|sy1',420);await c.arco(c.s.x,c.s.y,tam*.25,420)}},
 async danca(c){c.f('be','r0|r70|r0|r40|r0',1400,{rep:2});c.f('bd','r0|r-40|r0|r-70|r0',1400,{rep:2});c.fx('nota',['#ffca28','#ab47bc','#4fc3f7'],5,{y:100,d:46,ang:-Math.PI/2});await c.t('eu','r0|r-8,y-4|r0|r8,y-4|r0',700,{rep:4})},
 async acena(c){c.olha(W()/2);await c.t('bd','r0|r-150|r-125|r-155|r-125|r-150|r0',1500)},async espirra(c){await c.t('cab','r0|r-12|r-15',700,{fica:1});c.fx('gota','#b3e5fc',7,{x:22,y:72,ang:c.s.dir>0?0:Math.PI,d:46});c.fala('Atchim!',900);await c.t('eu','r0|r12|x-6|x0',320)},
 async tropeca(c){const d=c.s.dir;await c.t('eu','r0|r28|r74,y4',420,{fica:1});c.fx('estrela','#ffeb3b',5,{y:20,d:34});await c.esp(700);await c.t('eu','r74,y4|r-8|r0',500)},
 async passeia(c){await c.anda(xLivre(c))},async passeinho(c){await c.anda(c.s.x+entre(-1,1)*tam*3)},async senta(c){c.f('pe','r0|r-70|r-70|r0',4200);c.f('pd','r0|r-62|r-62|r0',4200);await c.t('eu','y0|y14|y14|y0',4200)},
 async sobe(c){const l=poleiros().filter(p=>p.alto&&Math.abs(p.x-c.s.x)<tam*7);if(!l.length)return O.passeia(c);const p=sorteia(l);if(c.d.voa)await c.vai(p.x,p.y,1400);else{await aoChao(c);await c.anda(p.x,1.2);await c.t('eu','sy1|sy.75|sy1.1',420);c.poe(p.x,Math.min(c.s.y,H()));await c.vai(p.x,p.y-tam*.25,650,'cubic-bezier(.2,.8,.4,1)');await c.vai(p.x,p.y,170,'ease-in')}c.s.pol=p;await c.t('cab','r0|r-12|r12|r0',1300);await c.t('eu','y0|y5|y0',500,{rep:3});await c.esp(900)}};
const Rz={
 async pulo(c){c.fala(sorteia(['Ui!','Opa!','Ei!','Epa!']),900);c.f('eu','sy1|sy.8|sy1.15|sy1',460);await c.arco(c.s.x,c.s.y,tam*.55,460)},async ri(c){c.f('boca','s1|s1.3|s1',200,{rep:6});await c.t('eu','r0|r-5|r5|r0',240,{rep:5})},
 async gira(c){await c.t('eu','sx1|sx0|sx-1|sx0|sx1',480,{rep:2})},async bu(c){c.fala(NAT()?'SURPRESA!':'BUU!',1000);await c.t('eu','s1|s1.45|s1.4,r-4|s1.4,r4|s1',900)},
 async estatua(c){c.f('eu','s1|s1',1700);await c.esp(1500);await c.t('cab','r0|r8|r0',400)},async corre(c){await aoChao(c);await c.anda(c.s.x+(mouse.x<c.s.x?1:-1)*tam*3.4,2.6)}};
// o susto comum com o guarda; cada personagem tem o dele em «g»
async function medo(c){c.olha(W()/2);c.fala(sorteia(['O guarda!','Sujou!','Corre!','Ih, a lanterna!']),900);await c.t('eu','y0|y-14|y0|y-6|y0',380);await sorteia([S.foge,S.foge,S.cartao,S.afunda])(c)}
// cutuca um botão da página (só balança: ele não sai do lugar e continua funcionando)
O.cutuca = async (c) => {
  const l = naLive() ? [] : pecas().sort((a, b) => Math.hypot(a.q.left - c.s.x, a.q.top - c.s.y) - Math.hypot(b.q.left - c.s.x, b.q.top - c.s.y)).slice(0, 6);
  if (!l.length) return O.olha(c);
  const { e, q } = sorteia(l);
  c.olha(q.left);
  await c.t('bd', 'r0|r-120|r-95|r-120|r0', 700);
  e.animate(['rotate(0)', 'rotate(-2.4deg)', 'rotate(2.4deg)', 'rotate(0)'].map((transform) => ({ transform })), { duration: 160, iterations: 3, composite: 'add' });
  await c.t('eu', 'y0|y-5|y0', 240, { rep: 2 });
  if (rnd() < 0.6) c.fala(sorteia(['O que esse aqui faz?', 'Balancei e não quebrou.', 'Hehehe…', 'Botãozinho bonito.']));
};

// ------------------------------------------------------------------ o elenco: a lenda, as falas e as animações SÓ dele
// e = chegar · s = sair · o = passar o tempo · r = quando você clica · g = quando o guarda aparece (as comuns entram no sorteio junto)
const LOBO=async c=>{c.fala('Auuuuuuu!',1700);c.f('boca','s1|s1.9|s1.9|s1',1800);anel(c.s.x,c.s.y-c.s.h*.7,'#fff176',tam*1.3,1200);await c.t('cab','r0|r-38,y2|r-42,y2|r-38,y2|r0',1900)};
const some_=async(c,n=1)=>{for(const p of c.el.querySelectorAll('svg>g'))p.animate([{opacity:n?1:0},{opacity:n?0:1}],{duration:260,fill:'forwards'});await c.esp(270)};
const virar=(c,b)=>c.el.classList.toggle('virou',b);
const vizinho=(c,max=6)=>atores.filter(a=>a.id!==c.id&&!a.fim&&!a.preso).sort((a,b)=>Math.abs(a.s.x-c.s.x)-Math.abs(b.s.x-c.s.x)).find(a=>Math.abs(a.s.x-c.s.x)<tam*max&&Math.abs(a.s.y-c.s.y)<tam*1.2);
const ELENCO={
 saci:{nome:'Saci-Pererê',trav:1,de:'Brasil',lenda:'Uma perna só, gorro mágico e cachimbo; viaja em redemoinhos e vive de travessuras.',anda:'pulo',alt:.92,
  e:[async c=>{const y=chaoY(),x=xLivre(c),d=rnd()<.5?-1:1;c.poe(x,y);const r=c.obj('redemoinho',tam*.95,x,y,{frente:true});c.f('eu','o0|o0',2100);r.mexe(`x${d*260},r4|x${d*90},r-5|x0,r0`,1700);for(let i=0;i<6;i++){c.fx('folha',['#8bc34a','#ff8a65'],2,{d:60,y:40});await c.esp(270)}c.f('eu','r0,s.4|r1080,s1',900,{e:'ease-out'});r.tira(700);await c.esp(900);c.fala('Cheguei no vento!')},
     async c=>{doLado(c);c.fala('Hi hi hi hi!');await c.anda(xLivre(c),1.6)}],
  s:[async c=>{await aoChao(c);const r=c.obj('redemoinho',tam*.95,c.s.x,c.s.y,{frente:true});r.mexe('s.2|s1',400);await c.t('eu','r0,s1|r1440,s.2,o0',1000,{fica:1,e:'ease-in'});await r.mexe('x0|x90,r6|x420,r-6',1000,{e:'ease-in'});c.some()},
     async c=>{c.fala('Fui pra dentro do gorro!',1200);await c.t('corpo','y0|y-14|y30,o0',600,{fica:1});c.fx('bola','#d32f2f',10,{y:70});await c.t('eu','s1|s.2,o0',350,{fica:1});c.some()}],
  o:[async c=>{for(let i=0;i<3;i++){c.f('brasa','s1|s1.9|s1',600);await c.esp(420);particula(c.s.x+c.s.dir*c.s.h*.2,c.s.y-c.s.h*.68,'bola','rgba(236,239,241,.55)',{ang:-1.5,d:60,t:12,fim:2.6,ms:1700});await c.esp(600)}},
     async c=>{c.fala('Dei nó em tudo! Hi hi!');await O.cutuca(c);await Rz.ri(c)},async c=>{c.fala('Quem precisa de duas?');for(let i=0;i<4;i++)await c.t('eu','r0|r9,y-9|r-9,y-9|r0',420)}],
  r:[async c=>{const g=c.obj('gorro',c.s.h*.4,c.s.x,c.s.y-c.s.h*.7,{frente:true});c.f('gorro','o0|o0',2600);c.fala('Meu gorro! Devolve que eu obedeço!');g.mexe('y0|y-95,r220|y-80,r300|y0,r360',2400);for(let i=0;i<4;i++)await c.arco(c.s.x,c.s.y,tam*.35,560);c.fala('Ufa.',700)},
     async c=>{const x=c.s.x,y=c.s.y;c.fala('Não me pega, não me pega!');for(let i=0;i<4;i++)await c.arco(x+(i%2?-1:1)*tam*.7,y,tam*.3,300)}],
  g:async(c,g)=>{c.fala('Vou levar o seu quepe!');await aoChao(c);await c.anda(g.s.x,2.4);roubarQuepe(g);await ELENCO.saci.s[0](c)},
  falas:{chega:['Quem deixou a porteira aberta?'],ocio:['Troquei o sal pelo açúcar.','Hoje tem redemoinho.','Viu minha outra perna? Nem eu.'],solta:['Uma perna só pra cair em pé!'],doce:['Doce! Agora não faço travessura… por um minuto.']}},
 curupira:{nome:'Curupira',trav:1,de:'Brasil',lenda:'Guardião da floresta, de cabelo de fogo e pés virados para trás, que confunde os caçadores.',alt:.9,
  e:[async c=>{const y=chaoY(),x=xLivre(c),d=rnd()<.5?-1:1;c.poe(x,H()+tam*2);for(let i=6;i>=0;i--){const p=c.obj('pegada',tam*.2,x+d*i*tam*.42,y-(i%2)*6);p.mexe(`sx${d},o0|sx${d},o.9`,160);await c.esp(210)}c.poe(x,y);c.vira(-d);c.fx('folha',['#43a047','#8bc34a'],10,{y:40});c.fala('Seguiu a pegada errada!');await c.t('eu','s0|s1.15|s1',420)},
     async c=>{const x=xLivre(c),y=chaoY(),m=c.obj('moita',tam*1.2,x,y,{frente:true});c.poe(x,y+tam);await m.mexe('r0|r-3|r3|r0',700);await c.vai(x,y,500);await c.esp(300)}],
  s:[async c=>{await aoChao(c);const d=c.s.x<W()/2?-1:1;c.fala('Tô indo. Ou será que tô vindo?');c.el.classList.add('a-passo');c.vira(-d);await c.vai(d<0?-tam:W()+tam,c.s.y,Math.abs((d<0?0:W())-c.s.x)/ritmo()*900);c.some()},
     async c=>{c.fx('folha',['#43a047','#8bc34a','#ff9800'],22,{d:80,t:13});await c.t('eu','r0,s1|r300,s.1,o0',700,{fica:1});c.some()}],
  o:[async c=>{c.fx('nota','#aed581',6,{x:18,y:60,ang:-.8,d:80,ms:1500});c.fala('Fiiiu-fiiiu!',1200);await c.t('cab','r0|r-10|r6|r0',1200)},
     async c=>{c.f('cabelo','s1|s1.25|s1',300,{rep:5});c.fx('fogo',['#ff5722','#ffb300'],9,{y:95,ang:-1.57,d:50});await c.t('corpo','y0|y-2|y0',300,{rep:5})}],
  r:[async c=>{c.fala('Caçador se perde fácil comigo!');c.f('cabelo','s1|s1.5|s1.4|s1',1100);c.fx('fogo',['#ff5722','#ffca28','#ff9800'],20,{y:90,d:70,t:14});await c.t('eu','y0|y-12|y0',360,{rep:3})},
     async c=>{c.fala('Olha pra lá!',800);await c.t('bd','r0|r-95|r-95|r0',900);await some_(c);c.poe(Math.max(tam,Math.min(W()-tam,c.s.x+(rnd()<.5?-1:1)*tam*3)),c.s.y);await some_(c,0);c.fala('Tô aqui!',900)}],
  g:async(c,g)=>{c.fala('Por ali, seu guarda! (hehe)');await c.t('bd','r0|r-95|r-95|r0',900);if(g&&!g.fim)interromper(g,async k=>{k.fala('Pegadas! Por aqui!');await k.anda(k.s.x<W()/2?W()-tam:tam,1.7);k.fala('Ué… estão ao contrário?')});await ELENCO.curupira.s[1](c)},
  falas:{chega:['Quem mexeu na minha mata?'],ocio:['Árvore em pé, eu quieto.','Meus pés vão, eu volto.'],solta:['Cuidado com a floresta!'],doce:['Embalagem no lixo, hein!']}},
 caipora:{nome:'Caipora',trav:1,de:'Brasil',lenda:'Protetora dos bichos, cavalga um porco-do-mato e deixa passar quem oferece fumo.',anda:'trote',alt:.95,
  e:[async c=>{doLado(c);c.fala('Eia!',800);await c.anda(xLivre(c),1.2);c.fx('bola','#a1887f',9,{y:4,d:50});await c.t('eu','r0|r-16|r0',480)}],
  s:[async c=>{await aoChao(c);await c.t('eu','r0|r-26|r-22|r0',620);await c.anda(c.s.x<W()/2?W()+tam*1.2:-tam*1.2,1.7);c.some()}],
  o:[async c=>{c.fala('Tem fumo aí, compadre?');await c.t('lanca','r0|r-14|r0',600,{rep:2})},
     async c=>{c.fala('Vem, bicharada!');const p=[0,1,2].map(i=>c.obj('passaro',tam*.26,c.s.x+(i-1)*tam*.5,c.s.y-c.s.h*1.02,{frente:true}));p.forEach((e,i)=>e.mexe(`x${-300+i*40},y-200|x${-60+i*10},y-90|x0,y0`,900+i*250));await c.esp(1900);p.forEach((e,i)=>e.mexe(`x0,y0|x${200+i*60},y-320`,900));await c.esp(850)}],
  r:[async c=>{c.fala('Aqui não se caça!');c.f('javali','r0|r-9|r0',500,{rep:2});await c.t('bd','x0|x15|x0',240,{rep:4})},async c=>{c.fala('Opa, segura o bicho!');for(let i=0;i<3;i++)await c.t('eu','r0|r-22,y-8|r8|r0',430)}],
  g:async c=>{c.fala('Esse eu respeito: também protege.');await c.t('cab','r0|r18|r0',800);await c.esp(500);await S.lado(c)},
  falas:{ocio:['O mato tem dona.','Ronc ronc, diz o meu cavalo.'],solta:['Ninguém derruba Caipora!'],doce:['Um pra mim, um pro javali.']}},
 mula:{nome:'Mula sem cabeça',de:'Brasil',lenda:'Galopa nas noites de quinta soltando fogo no lugar da cabeça; tirar o freio de ferro quebra o encanto.',anda:'trote',alt:1.05,
  e:[async c=>{doLado(c);const x=xLivre(c),t=setInterval(()=>c.fx('fogo',['#ff5722','#ffb300'],2,{x:-26,y:6,d:20,g:-20,t:13}),90);try{await c.anda(x,1.7)}finally{clearInterval(t)}await c.t('eu','r0|r-30,y-4|r-26,y-4|r0',800)}],
  s:[async c=>{await aoChao(c);const t=setInterval(()=>c.fx('fogo',['#ff5722','#ffb300'],2,{x:-26,y:6,d:20,t:13}),90);try{await c.anda(c.s.x<W()/2?-tam*1.2:W()+tam*1.2,2.1)}finally{clearInterval(t)}c.some()},
     async c=>{await c.t('fogo','s1|s1.6|s.1,o0',700,{fica:1});c.fala('(o encanto se quebrou)',1400);await c.t('eu','o1|o0',1000,{fica:1});c.some()}],
  o:[async c=>{c.f('fogo','s1|s1.9|s1.7|s1',900);c.fx('fogo',['#ff5722','#ffca28','#ff9800'],18,{x:26,y:90,ang:-1.57,d:80,t:15});await c.esp(900)},async c=>{c.fala('(relincho sem boca)',1200);await c.t('eu','r0|r-30|r-24|r-30|r0',1300)},async c=>{for(let i=0;i<4;i++){await c.t('pt4','r0|r-30|r0',240);c.fx('estrela','#ffca28',2,{x:22,y:3,d:26})}}],
  r:[async c=>{c.vira(-c.s.dir);c.f('pt1','r0|r55|r0',420);c.f('pt2','r0|r60|r0',420);c.fala('Coice!',700);await c.t('eu','r0|r22,y-6|r0',430);c.fx('estrela','#ffeb3b',6,{x:-34,y:30})},async c=>{c.fala('Onde foi parar a minha cabeça?');await c.t('eu','y0|y-3|y0',300,{rep:4})}],
  g:async c=>{c.f('fogo','s1|s1.8|s1',500);c.fala('Fogo na pista!');await c.esp(400);await ELENCO.mula.s[0](c)},
  falas:{ocio:['Quinta-feira é dia de correr.','Perdi a cabeça faz tempo.'],doce:['Como é que eu como isso?']}},
 cuca:{nome:'Cuca',de:'Brasil e Portugal',lenda:'Bruxa com cara de jacaré, dorme uma noite a cada sete anos e leva criança que não dorme.',alt:1.05,
  e:[async c=>{const x=xLivre(c),y=chaoY();const k=c.obj('caldeirao',tam*.95,x,y,{frente:true});c.poe(x,y+tam);await k.mexe('s0|s1.1|s1',400);c.fx('bola',['#76ff03','#ccff90'],10,{y:115,ang:-1.57,d:60});await c.vai(x,y-tam*.25,1100,'ease-out');c.fala('Quem não dormiu ainda?');await c.esp(900);await c.arco(x+tam*.9,y,tam*.3,480)}],
  s:[async c=>{await aoChao(c);const k=c.obj('caldeirao',tam*.95,c.s.x,c.s.y,{frente:true});await k.mexe('s0|s1',350);await c.vai(c.s.x,c.s.y+tam*1.1,800,'ease-in');c.fx('bola',['#76ff03','#ccff90'],14,{y:120,ang:-1.57,d:70});await k.mexe('s1|s1.1|s0',400);c.some()}],
  o:[async c=>{c.fala('Nana, neném…',2200);c.fx('nota','#ce93d8',5,{y:80,ang:-1.2,d:70,ms:1700});await c.t('eu','r0|r-6|r6|r0',1100,{rep:2});const v=vizinho(c);if(v&&v.id!=='guarda')interromper(v,dormir)},
     async c=>{const k=c.obj('caldeirao',tam*.7,c.s.x+c.s.dir*tam*.62,c.s.y,{frente:true});k.mexe('s0|s1',300);c.f('bd','r0|r-40|r-20|r-40|r-20|r0',2600);for(let i=0;i<5;i++){particula(c.s.x+c.s.dir*tam*.62,c.s.y-tam*.5,'bola',sorteia(['#76ff03','#ccff90']),{ang:-1.57,d:50});await c.esp(480)}c.fala('Falta uma pitada de sono.')}],
  r:[async c=>{for(let i=0;i<3;i++){c.f('boca','r0|r24|r0',240);await c.t('cab','r0|r-10|r4|r0',250)}c.fala('Nhac! Foi por pouco.')},async c=>{c.fala('Sete anos sem dormir e você me cutuca?');await c.t('cauda','r0|r14|r-10|r0',300,{rep:4})}],
  g:async(c,g)=>{c.fala('Dorme, seu guarda…');if(g&&!g.fim)interromper(g,dormir);await c.esp(900);await ELENCO.cuca.s[0](c)},
  falas:{ocio:['Tá na hora de criança dormir.','Durmo uma noite a cada sete anos.'],solta:['Olha o jacaré voador!'],doce:['Vai pro caldeirão.']}},
 boitata:{nome:'Boitatá',de:'Brasil',lenda:'Cobra de fogo cheia de olhos brilhantes que protege os campos de quem os incendeia.',anda:'rasteja',alt:.95,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);c.f('eu','o0|o0',1700);const b=c.obj('bola',tam*.55,x,y,{frente:true});await b.mexe('x-420,y-260|x-240,y-60|x-90,y-190|x0,y0',1600);c.fx('fogo',['#ff5722','#ffca28'],20,{y:20,d:80,t:15});b.tira(150);await c.t('eu','s.2|s1.15|s1',420)}],
  s:[async c=>{await c.t('chama','s1|s.4|s0',600,{fica:1});await c.t('eu','s1,o1|s.35,o1|s.1,o0',900,{fica:1});c.fx('bola','#ff9800',3,{y:6,d:30});c.some()},async c=>{const b=c.obj('bola',tam*.6,c.s.x,c.s.y,{frente:true});c.f('eu','o1|o0',160,{fica:1});await b.mexe('y0|x120,y-160|x420,y-420',1100,{e:'ease-in'});c.some()}],
  o:[async c=>{for(const p of ['c4','c3','c2','corpo','c2','c3','c4'])await c.t(p,'y0|y-9|y0',150);},async c=>{c.fala('Todos os olhos em você.');anel(c.s.x,c.s.y-c.s.h*.4,'#ffca28',tam);await c.t('olhos','s1|s1.4|s1',500,{rep:2})},async c=>{const y=c.s.y,x=c.s.x;for(let i=0;i<4;i++)particula(x-c.s.dir*i*tam*.3,y-6,'fogo','#ffb300',{d:8,g:-20,ms:2600,t:16});await c.anda(x+c.s.dir*tam*1.6)}],
  r:[async c=>{c.fala('Não olhe direto!');anel(c.s.x,c.s.y-c.s.h*.5,'#fff59d',tam*2,900);c.fx('fogo',['#fff59d','#ffca28'],24,{y:60,d:90,t:14});await c.t('chama','s1|s1.7|s1',900)},async c=>{c.f('lingua','sx1|sx1.8|sx1',160,{rep:5});await c.t('cab','x0|x7|x0',260,{rep:3})}],
  g:async(c,g)=>{if(g&&!g.fim)interromper(g,async k=>{k.fala('Que clarão!');k.f('bd','r0|r-70|r-70|r0',1500);await k.t('cab','r0|r-14|r-14|r0',1500)});await ELENCO.boitata.r[0](c);await ELENCO.boitata.s[1](c)},
  falas:{ocio:['Quem põe fogo no mato presta conta.','Eu sou a lanterna.'],doce:['Virou caramelo.']}},
 lobisomem:{nome:'Lobisomem',de:'Portugal, Brasil e Europa',lenda:'O sétimo filho homem, que vira lobo na lua cheia de sexta-feira.',alt:1.08,
  e:[async c=>{const y=chaoY();c.poe(-tam*.6,y);c.vira(1);const x=entre(tam*2,W()*.7);c.el.classList.add('humano');c.el.classList.add('a-passo');c.fala('Que lua bonita…');await c.vai(x,y,(x+tam)/ritmo()*620,'linear');c.el.classList.remove('a-passo');c.fala('Ih. É cheia.',900);await c.t('eu','x0|x-3|x3|x0',120,{rep:9});c.fx('bola',['#fff176','#90a4ae'],14,{y:50,d:60});c.el.classList.remove('humano');await c.t('eu','s.8|s1.3|s1',500);await LOBO(c)}],
  s:[async c=>{await aoChao(c);const d=c.s.x<W()/2?-1:1;c.vira(d);c.f('corpo','r60,y8|r60,y8',9000,{fica:1});c.el.classList.add('a-trote');await c.vai(d<0?-tam*1.4:W()+tam*1.4,c.s.y,Math.abs((d<0?0:W())-c.s.x)/ritmo()*330+400,'linear');c.some()},
     async c=>{c.fala('Amanheceu? Tenho reunião às oito.');await c.t('eu','x0|x-3|x3|x0',120,{rep:7});c.el.classList.add('humano');c.vira(1);c.el.classList.add('a-passo');await c.vai(W()+tam,c.s.y,(W()-c.s.x)/ritmo()*620+500,'linear');c.some()}],
  o:[LOBO,async c=>{c.fala('Pulga maldita!');await c.t('pd','r0|r-62|r-48|r-62|r-48|r-62|r0',1300);},async c=>{c.f('cab','r0|r10,y6|r10,y6|r0',1800);c.fx('bola','#eceff1',2,{x:24,y:62,d:18});await c.t('eu','x0|x5|x0',300,{rep:5});c.fala('Cheiro de churrasco.')}],
  r:[async c=>{c.fala('Quem é o bom garoto? Eu?');c.f('rabo','r0|r28|r-10|r0',200,{rep:12});c.fx('cora','#ff5c8a',6,{y:90,ang:-1.57,d:50});await c.t('eu','y0|y-7|y0',300,{rep:7})},async c=>{c.fala('Grrrrr…',1000);await c.t('eu','x0|x-2|x2|x0',90,{rep:9});await Rz.bu(c)}],
  g:async c=>{c.fala('Au! Digo… boa noite, seu guarda.');await c.t('corpo','y0|y5|y0',600);await ELENCO.lobisomem.s[0](c)},
  falas:{ocio:['Sétimo filho sofre.','Bala de prata, não, obrigado.'],solta:['Caim, caim!'],doce:['Chocolate não, faz mal pra cachorro.']}},
 papao:{nome:'Bicho-papão',de:'Portugal e Brasil',lenda:'Mora embaixo da cama e dentro do armário de quem não quer dormir.',alt:1.12,
  e:[async c=>{const x=Math.max(tam*1.4,Math.min(W()-tam*1.4,xLivre(c))),y=chaoY(),k=c.obj('cama',tam*1.9,x,y,{frente:true});c.poe(x,y);c.f('eu','o0|o0',1600);await k.mexe('y-260|y0|y-14|y0',700);await c.esp(500);c.fala('Tem alguém acordado?');k.mexe('r0|r-2|r2|r0',300,{rep:2});await c.esp(600);await c.t('eu','sy.12,sx1.3|sy.3,sx1.2|sy1.1|sy1',800);await k.mexe('y0|y300',500)},
     async c=>{const x=xLivre(c),y=chaoY(),k=c.obj('armario',tam*1.05,x,y,{frente:true});c.poe(x,y);c.f('eu','o0|o0',1000);await k.mexe('s0|s1',400);k.mexe('sx1|sx.12',600,{parte:'pte',e:'steps(6)'});await k.mexe('sx1|sx.12',600,{parte:'ptd',e:'steps(6)'});await c.arco(x,y,tam*.2,400);await c.anda(x+tam*1.3)}],
  s:[async c=>{await aoChao(c);const k=c.obj('armario',tam*1.05,c.s.x,c.s.y,{frente:true});k.mexe('sx.12|sx.12',10,{parte:'pte'});k.mexe('sx.12|sx.12',10,{parte:'ptd'});await k.mexe('y-300|y0',450);c.fala('Volto quando apagarem a luz.');await c.esp(700);k.mexe('sx.12|sx1',300,{parte:'pte'});await k.mexe('sx.12|sx1',300,{parte:'ptd'});c.f('eu','o1|o0',60,{fica:1});await k.mexe('r0|r-3|r3|r0',300);await k.mexe('s1|s0',350);c.some()}],
  o:[async c=>{const m=c.obj('meia',tam*.3,c.s.x+c.s.dir*tam*.5,c.s.y-tam*.45,{frente:true});c.fala('Hmm, pé de meia sem par!');await c.esp(700);c.f('boca','s1|s1.4|s.9|s1.2|s1',1100);await m.mexe(`x0,s1|x${-c.s.dir*60},y-20,s.1,o0`,600);await c.esp(500);c.fala('Croc.',700)},async c=>{c.fala('Psiu… embaixo da cama é mais quentinho.');await c.t('olhos','sy1|sy.1|sy1|sy1|sy.1|sy1',1500)}],
  r:[async c=>{c.f('boca','s1|s1.7|s1.6|s1',1200);c.fala('BUUUUUU!',1100);await c.t('eu','s1|s1.75,y4|s1.7,r-3,y4|s1.7,r3,y4|s1',1200)},async c=>{c.fala('Cosquinha não vale!');await Rz.ri(c)}],
  g:async c=>{c.fala('Luz não! Luz não!');c.f('olhos','sy1|sy.1',200,{fica:1});await c.t('eu','x0|x-3|x3|x0',120,{rep:4});await ELENCO.papao.s[0](c)},
  falas:{ocio:['Eu também tenho medo do escuro.','Já escovou os dentes?'],solta:['Eu sou fofo, mas sou pesado!'],doce:['Agora vai ter que escovar os dentes.']}},
 vampiro:{nome:'Vampiro',de:'Leste Europeu',lenda:'Dorme em caixão, vira morcego, não aparece no espelho e detesta alho.',alt:1.05,
  e:[async c=>{const e=rnd()<.5;c.poe(e?-tam:W()+tam,H()*.35);c.vira(e?1:-1);virar(c,true);c.el.classList.add('a-voa');const x=xLivre(c),y=chaoY();await c.caminho([[c.s.x*.6+x*.4,H()*.25],[c.s.x*.3+x*.7,H()*.5],[x,y-tam*.2]],2300);c.el.classList.remove('a-voa');c.fx('bola',['#4a148c','#1c1326'],14,{d:46,t:18});virar(c,false);await c.vai(x,y,120);await ELENCO.vampiro.o[0](c)},
     async c=>{const x=xLivre(c),y=chaoY(),k=c.obj('caixao',tam*.62,x,y+2);c.poe(x,y);c.f('eu','o0|o0',1500);await k.mexe('y140|y0',700);k.mexe('sx1|sx.1',700,{parte:'tampa',e:'steps(7)'});await c.esp(850);c.fala('Que noite maravilhosa.');await c.t('eu','s.9,o0|s1,o1',500);await c.esp(300);await c.anda(x+tam*1.2)}],
  s:[async c=>{c.fx('bola',['#4a148c','#1c1326'],14,{d:46,t:18});virar(c,true);await S.voando(c)},async c=>{await c.t('capa','sx1|sx1.7|sx.2',600);c.fx('morc','#1c1326',12,{d:120,t:18,ms:1400});await c.t('eu','o1|o0',160,{fica:1});c.some()}],
  o:[async c=>{c.f('be','r0|r-60|r-60|r0',1300);await c.t('capa','sx1|sx1.8,r-6|sx1.7,r6|sx1',1300)},async c=>{const k=c.obj('espelho',tam*.45,c.s.x+c.s.dir*tam*.7,c.s.y,{frente:true});await c.esp(700);c.fala('Estou lindo. Imagino.');await c.t('cab','r0|r-8|r8|r0',1200)}],
  r:[async c=>{virar(c,true);c.fx('bola','#1c1326',8,{t:16});const {x,y}=c.s;c.el.classList.add('a-voa');await c.caminho([[x+tam,y-tam],[x,y-tam*1.7],[x-tam,y-tam],[x,y]],1700);c.el.classList.remove('a-voa');virar(c,false);c.fx('bola','#4a148c',8,{t:16})},async c=>{c.fala('Isso é alho?!');c.f('bd','r0|r-110|r-110|r0',1000);c.f('capa','sx1|sx1.4|sx1',1000);await c.t('eu','x0|x-10,r-8|x-10,r-8|x0',1000)}],
  g:async(c,g)=>{c.fala('Olhe nos meus olhos…');if(g&&!g.fim)interromper(g,async k=>{k.fala('Eu… não vi… nada…');await k.t('eu','r0|r-7|r7|r0',900,{rep:3})});c.f('bd','r0|r-95|r-85|r-95|r0',1500);await c.t('olhos','s1|s1.5|s1.5|s1',1500);await ELENCO.vampiro.s[0](c)},
  falas:{ocio:['Só entro se for convidado.','Tipo O negativo, por favor.','Protetor solar fator 5000.'],solta:['Morcego não se arremessa!'],doce:['Recheio vermelho, espero.']}},
 bruxa:{nome:'Bruxa',trav:1,de:'Europa',lenda:'Voa de vassoura, mexe o caldeirão e lança feitiços à meia-noite.',alt:1.05,
  e:[async c=>{const e=rnd()<.5;c.poe(e?-tam:W()+tam,H()*.3);c.vira(e?1:-1);c.el.classList.add('a-voa');const x=xLivre(c),d=e?1:-1,cx=W()/2,cy=H()*.42,r=tam*1.3,ps=[[cx-d*r*2,cy]];for(let i=0;i<=8;i++){const a=Math.PI/2-d*i/8*TAU;ps.push([cx+Math.cos(a)*r*d*d,cy+Math.sin(a)*r])}ps.push([x,chaoY()]);const t=setInterval(()=>c.fx('estrela',['#ffca28','#ce93d8'],1,{x:-40,y:20,d:20,g:26}),110);try{await c.caminho(ps,3400)}finally{clearInterval(t)}c.fala('Iááá-há-há-há!')}],
  s:[async c=>{c.fala('Vassoura, ligar!',900);await c.t('eu','x0|x-2|x2|x0',90,{rep:7});c.fx('bola','#eceff1',10,{x:-40,y:20,d:50});await S.voando(c)}],
  o:[async c=>{const v=vizinho(c);if(!v||v.id==='guarda')return ELENCO.bruxa.o[1](c);c.olha(v.s.x);c.fala('Sapo já!');await c.t('bd','r0|r-70|r-50|r-90|r0',800);for(let i=1;i<6;i++)particula(c.s.x+(v.s.x-c.s.x)*i/6,c.s.y-tam*.5,'estrela',sorteia(['#76ff03','#ce93d8']),{d:14,t:12});interromper(v,virarSapo);await c.t('eu','r0|r-5|r5|r0',240,{rep:4})},
     async c=>{const k=c.obj('caldeirao',tam*.75,c.s.x+c.s.dir*tam*.7,c.s.y,{frente:true});k.mexe('s0|s1',300);c.f('bd','r0|r-35|r-15|r-35|r-15|r0',2400);for(let i=0;i<5;i++){particula(c.s.x+c.s.dir*tam*.7,c.s.y-tam*.55,'bola',sorteia(['#76ff03','#b2ff59']),{ang:-1.57,d:56});await c.esp(450)}c.fala('Asa de morcego, unha de… ops.')},async c=>{c.f('chapeu','y0|y-12,r20|y0',700);await c.t('eu','sx1|sx0|sx-1|sx0|sx1',700)}],
  r:[async c=>{c.fala('Iááá-há-há-há-há!');c.f('chapeu','y0|y-7|y0',220,{rep:6});await c.t('cab','r0|r-14|r6|r0',330,{rep:4})},async c=>{c.fala('Feitiço errado!',900);await virarSapo(c)}],
  g:async(c,g)=>{c.fala('Abracadabra, quepe voador!');await c.t('bd','r0|r-90|r-70|r0',700);roubarQuepe(g);await ELENCO.bruxa.s[0](c)},
  falas:{ocio:['Esta vassoura é flex.','Deixei a poção no fogo!'],solta:['Isso é jeito de tratar uma senhora de 300 anos?'],doce:['Doce ou travessura? Os dois.']}},
 baba:{nome:'Baba Yaga',de:'Rússia e povos eslavos',lenda:'Voa num pilão, apaga o rastro com a vassoura e mora numa cabana com pés de galinha.',anda:'flutua',alt:1.05,
  e:[async c=>{const e=rnd()<.5;c.poe(e?-tam:W()+tam,H()*.4);c.vira(e?1:-1);const x=xLivre(c);c.f('pistilo','r-14|r14|r-14',900,{rep:4});await c.caminho([[(c.s.x+x)/2,H()*.3],[x,chaoY()]],2900,'ease-in-out');c.fx('bola','#a1887f',10,{y:2,d:46});c.fala('Fu, fu! Sinto cheiro de gente!')},
     async c=>{const x=Math.max(tam*2,Math.min(W()-tam*2,xLivre(c))),y=chaoY(),k=c.obj('cabana',tam*1.7,x,y);c.poe(x,y);c.f('eu','o0|o0',2600);await k.mexe('x-420|x-340,y-14,r-3|x-260|x-180,y-14,r3|x-90|x0,y0',2000);k.mexe('sx1|sx.15',500,{parte:'porta'});await c.esp(650);await c.t('eu','s.4,o0|s1,o1',600);c.fala('Cabaninha, fica quietinha.');await k.mexe('x0|x100,y-14|x200|x320,y-14|x460',1500,{e:'ease-in'})}],
  s:[async c=>{await aoChao(c);const k=c.obj('cabana',tam*1.7,c.s.x,c.s.y);c.fala('Cabana, cabaninha, vira pra mim!');await k.mexe('x460|x320,y-14|x200|x100,y-14|x0',1600);await c.t('eu','s1|s.35,o0',600,{fica:1});await k.mexe('x0|x-110,y-14|x-220|x-340,y-14|x-520',1600,{e:'ease-in'});c.some()},S.voando],
  o:[async c=>{const x=c.s.x;c.f('bd','r0|r26|r-16|r26|r-16|r0',2400);for(let i=0;i<5;i++){c.fx('bola','#bcaaa4',3,{x:-20,y:2,d:34});await c.esp(450)}c.fala('Rastro? Que rastro?')},async c=>{c.f('pistilo','y0|y-10|y4|y0',360,{rep:5});c.fx('bola','#d7ccc8',10,{y:40,ang:-1.57,d:40});await c.esp(1800)},async c=>{c.fala('Fu, fu…',900);await c.t('cab','x0,r0|x6,r8|x3|x6,r8|x0,r0',1500)}],
  r:[async c=>{c.fala('Veio por vontade ou obrigado?');c.f('pistilo','r0|r-24|r14|r0',360,{rep:2});await c.t('eu','y0|y-10|y0',340,{rep:2})},async c=>{c.fala('Cuidado que eu vou girar!');await c.t('eu','sx1|sx0|sx-1|sx0|sx1',300,{rep:5})}],
  g:async(c,g)=>{c.fala('Guarda magrinho… não dá nem uma sopa.');await c.t('cab','x0|x6,r8|x6,r8|x0',1000);if(g&&!g.fim)interromper(g,tremer);await S.voando(c)},
  falas:{ocio:['Minha casa anda, e a sua?','Pilão com garantia de mil anos.'],solta:['Mais respeito com os mais velhos!'],doce:['Magrinho, precisa comer mais.']}},
 fantasma:{nome:'Fantasma',trav:1,de:'O mundo inteiro',lenda:'Atravessa parede, some quando quer e arrasta correntes por hábito.',anda:'flutua',voa:true,alt:.95,
  e:[async c=>{const l=cartoes().filter(q=>q.bottom>120&&q.bottom<H()-tam*.6);if(!l.length)return E.fumaca(c);const q=sorteia(l),x=entre(q.left+tam,q.right-tam);c.poe(x,q.bottom-4);await c.vai(x,Math.min(H()-10,q.bottom+tam*1.02),1500,'ease-out');c.fala('Uuuuuh… com licença.')},
     async c=>{const x=xLivre(c),y=chaoY();c.poe(x,-20);c.f('eu','sx1.5,sy.6,r-8|sx1.4,sy.7,r8|sx1.5,sy.6,r-6|sx1.4,sy.5',2000);await c.vai(x,y,2000,'ease-in-out');await c.t('eu','sx1.5,sy.2|sx.9,sy1.15|s1',600)}],
  s:[async c=>{c.fala('Fui… mas fiquei.');await c.t('eu','o1,s1|o0,s1.25,y-30',1300,{fica:1});c.some()},async c=>{const y=c.s.y-tam*2.2;await c.vai(c.s.x,y,1600,'ease-in');c.some()}],
  o:[async c=>{await c.t('eu','o1|o0|o0|o1',1800);c.fala('Ainda tô aqui.')},async c=>{c.fala('Alguém viu minhas correntes?');await c.t('eu','y0|y-9|y0',900,{rep:2})},async c=>{await c.t('eu','r0|r-180|r-180|r-360',1700)}],
  r:[async c=>{c.fala('Passou direto! Hihi.');await c.t('eu','o1,sx1|o.3,sx1.3|o.35,sx.8|o1,sx1',700)},async c=>{c.f('boca','s1|s2.2|s2|s1',1100);await Rz.bu(c)}],
  g:async(c,g)=>{if(g&&!g.fim){await c.vai(g.s.x+tam*.8,c.s.y,900);c.vira(-1);c.f('boca','s1|s2.2|s1',900);c.fala('BUUU!',900);interromper(g,desmaiar);await c.t('eu','s1|s1.4|s1',800)}await ELENCO.fantasma.s[0](c)},
  falas:{ocio:['Morri de rir. Literalmente.','Esse lençol é 400 fios.'],solta:['Não dá pra jogar quem não tem peso!'],doce:['Caiu direto no chão…']}},
 mumia:{nome:'Múmia',de:'Egito',lenda:'Faraó enrolado em linho que guarda o próprio tesouro e a própria maldição.',anda:'arrasta',
  e:[async c=>{const x=xLivre(c),y=chaoY(),k=c.obj('sarcofago',tam*.64,x,y+2);c.poe(x,y);c.f('eu','o0|o0',1700);await k.mexe('y140|y0',900,{e:'steps(9)'});c.fx('bola','#d7ccb2',10,{y:4,d:46});await k.mexe('sx1|sx.1',900,{parte:'tampa',e:'steps(8)'});await c.t('eu','o0,s.95|o1,s1',350);c.fala('Quem acordou o faraó?');await c.anda(x+tam*1.1)}],
  s:[async c=>{c.fala('Do pó viemos…',1200);const t=setInterval(()=>c.fx('bola',['#e6dcc3','#b8aa86'],4,{y:entre(5,90),d:30,g:40,ms:1200}),80);try{await c.t('eu','sy1,o1|sy.7,o.9|sy.05,sx1.3,o.4',1500,{fica:1})}finally{clearInterval(t)}c.some()},async c=>{await aoChao(c);const k=c.obj('sarcofago',tam*.64,c.s.x,c.s.y+2);await k.mexe('y140|y0',600);await c.t('eu','s1|s.94,o0',500,{fica:1});await k.mexe('sx.1|sx1',500,{parte:'tampa'});await k.mexe('y0|y150',700);c.some()}],
  o:[async c=>{c.fala('Tô desenrolando!');c.f('faixa','s1|sx3,sy3,r-20|sx5,sy2,r10|s1',2000);await c.t('eu','sx1|sx0|sx-1|sx0|sx1',500,{rep:4})},async c=>{c.f('faixa','s1|s2.4|s1',1000);await O.tropeca(c);c.fala('Pisei na faixa. De novo.')}],
  r:[async c=>{c.fala('Não puxa! É tudo uma faixa só!');c.f('faixa','s1|sx6,sy1.4,r-30|sx6,sy1.4,r-30|s1',1700);await c.t('eu','sx1|sx0|sx-1|sx0|sx1',260,{rep:6});await c.t('eu','r0|r-12|r12|r-6|r0',900)},async c=>{c.fala('Maldição dos 3 mil anos!');c.fx('bola',['#263238','#1b5e20'],16,{y:20,d:90,t:7});await c.t('be','r0|r-60|r-60|r0',1100)}],
  g:async(c,g)=>{c.fala('Vou te embrulhar pra presente!');if(g&&!g.fim){await c.anda(g.s.x-tam*.7,3);interromper(g,async k=>{k.el.classList.add('enrolado');k.fala('Mmmf! Mmmf!');await k.t('eu','x0|x-4|x4|x0',240,{rep:8});k.el.classList.remove('enrolado');k.fala('Linho egípcio, pelo menos.')})}await ELENCO.mumia.s[0](c)},
  falas:{ocio:['Quatro mil anos e nem um hidratante.','Meu plano funerário era uma pirâmide.'],solta:['Frágil! Este lado para cima!'],doce:['Guardo pra próxima vida.']}},
 esqueleto:{nome:'Esqueleto',de:'Europa medieval, a Dança Macabra',lenda:'Sai da cova para dançar e lembra que, por dentro, todo mundo é igual.',
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);const ps=[['cab',-200,40],['corpo',-260,-60],['pe',-300,80],['pd',-280,-90]];for(const [p,a,b] of ps)c.f(p,`x${b},y${a},r${b*4}|x0,y0,r0`,entre(700,1300),{e:'cubic-bezier(.4,0,.9,.6)'});await c.esp(1350);c.fala('Tudo no lugar. Eu acho.');await c.t('cab','r0|r360|r360',900)},E.tumulo],
  s:[async c=>{c.fala('Desmontei!',800);for(const [p,x,r] of [['cab',26,200],['corpo',0,70],['pe',-24,-90],['pd',22,80]])c.f(p,`y0|y${p==='cab'?74:30},x${x},r${r}`,560,{fica:1,e:'ease-in'});await c.esp(1000);await c.t('eu','o1|o0',500,{fica:1});c.some()}],
  o:[async c=>{for(let i=0;i<8;i++){c.f('bd','r0|r60|r40|r0',220);c.fx('nota',['#fff','#7df9ff'],1,{y:70,ang:-1.3,d:60});await c.esp(230)}c.fala('Costela em dó maior.')},async c=>{c.f('bd','r0|r-150|r-150|r0',1500);await c.t('cab','y0,r0|y-60,r180|y0,r360|y-70,r540|y0,r720',1500);c.fala('Perdi a cabeça por um segundo.')},O.danca],
  r:[async c=>{const ps=[['cab',30,-20],['corpo',4,30],['pe',-26,20],['pd',26,24]];for(const [p,x,y] of ps)c.f(p,`x0,y0,r0|x${x},y${y+34},r${x*6}|x${x},y${y+34},r${x*6}|x0,y0,r0`,2000);c.fx('osso','#f5f2e6',9,{d:60});await c.esp(900);c.fala('Quem pegou minha tíbia?');await c.esp(1150)},async c=>{c.f('boca','y0|y4|y0',110,{rep:12});c.fala('Trec-trec-trec!',1100);await c.t('eu','x0|x-2|x2|x0',110,{rep:11})}],
  g:async c=>{c.fala('Não tenho sangue frio. Nem sangue.');await c.t('eu','x0|x-3|x3|x0',100,{rep:6});const b=[...Array(4)].map((_,i)=>c.obj('osso',tam*.22,c.s.x+(i-1.5)*tam*.3,c.s.y));await ELENCO.esqueleto.s[0](c)},
  falas:{ocio:['Vim só no osso.','Não tenho estômago pra isso.','Dança, que a noite é curta!'],solta:['Vai espalhar tudo!'],doce:['Atravessa e cai no pé.']}},
 zumbi:{nome:'Zumbi',de:'Haiti',lenda:'Morto que anda, lento e insistente, atrás de… companhia.',anda:'arrasta',
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y+tam*1.15);const m=c.obj('mao',tam*.24,x,y,{frente:true});await m.mexe('y60|y0',500);await m.mexe('r0|r-25|r25|r-25|r0',900);c.fala('Miolooos…');m.tira();for(let i=0;i<4;i++){c.fx('bola','#5d4037',4,{y:115,d:34});await c.vai(x,y+tam*(1.15-(i+1)*.2875),360,'ease-out');await c.esp(130)}}],
  s:[async c=>{c.fala('Cansei de ser zumbi…');await c.t('cab','r0|r30',400,{fica:1});await c.t('eu','r0|r86,y4',700,{fica:1});await c.esp(500);await c.t('eu','r86,y4,o1|r86,y14,o0',900,{fica:1});c.some()}],
  o:[async c=>{c.fala('Miolos? Alguém? Miolo de pão serve.');await c.t('cab','r0|r-16|r16|r0',1700)},async c=>{c.f('bd','y0,r0|y42,r70|y42,r70|y42,r70',900,{fica:1});await c.esp(1000);c.fala('Caiu meu braço. Normal.');await c.t('corpo','r0|r34|r34|r0',1200);await c.t('bd','y42,r70|y0,r0',300,{fica:1})}],
  r:[async c=>{c.fala('Mioooolos!');await aoChao(c);await c.anda(Math.max(tam,Math.min(W()-tam,mouse.x)),1.8);c.f('boca','s1|s1.6|s1',240,{rep:4});await c.t('cab','x0|x5|x0',240,{rep:4})},async c=>{await c.t('cab','r0|r-150,x-10,y6|r-150,x-10,y6',500,{fica:1});c.fala('Isso não era pra virar.');await c.esp(900);await c.t('cab','r-150,x-10,y6|r0',350,{fica:1})}],
  g:async(c,g)=>{c.fala('Miolos… de guarda…');if(g&&!g.fim)await c.anda(g.s.x-tam*.8,2.2);if(g&&!g.fim){interromper(g,tremer);c.fala('Tá em falta também.')}await ELENCO.zumbi.s[0](c)},
  falas:{ocio:['Segunda-feira eu também sou assim.','Grrr… café…'],solta:['Vooooando devagaaar…'],doce:['Não é miolo, mas serve.']}},
 frank:{nome:'Criatura de Frankenstein',de:'Romance de Mary Shelley, 1818',lenda:'Costurado e acordado por um raio; assusta por fora e é gentil por dentro.',anda:'arrasta',alt:1.12,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);c.el.classList.add('apagado');await c.t('eu','y-260,r0|y0',500,{e:'ease-in'});await c.esp(400);for(let i=0;i<3;i++){c.fx('raio',['#fff176','#80d8ff'],7,{y:80,d:60,t:18,ms:500});anel(x,y-c.s.h*.6,'#80d8ff',tam*.9,400);c.el.classList.toggle('apagado');await c.esp(230)}c.el.classList.remove('apagado');c.fala('Está vivo!');c.f('be','r0|r-80|r-80|r0',1200);await c.t('bd','r0|r-90|r-90|r0',1200)}],
  s:[async c=>{c.fala('Bateria… fraca…');await c.t('cab','r0|r14,y3',700,{fica:1});c.el.classList.add('apagado');await c.esp(700);await c.t('eu','o1|o0',700,{fica:1});c.some()},S.lado],
  o:[async c=>{for(let i=0;i<3;i++){c.fx('raio','#fff176',4,{y:64,d:36,t:14,ms:420});await c.t('cab','r0|r-9|r9|r0',200);await c.esp(260)}c.fala('Bzzt. Mau contato.')},async c=>{const f=c.obj('flor',tam*.24,c.s.x+c.s.dir*tam*.5,c.s.y-tam*.3,{frente:true});const v=vizinho(c);c.f('bd','r0|r-70|r-70|r0',2400);c.fala(v?'Flor… para você.':'Flor… bonita.');await c.esp(1500);if(v&&!v.fim){c.fx('cora','#ff5c8a',6,{y:90,ang:-1.57,d:50});f.mexe(`x0|x${(v.s.x-c.s.x)*.6}`,600)}await c.esp(700)}],
  r:[async c=>{c.fala('AAARGH! …Desculpa.');c.f('be','r0|r-150|r-150|r0',900);await c.t('bd','r0|r-150|r-150|r0',900);await c.t('cab','r0|r14|r14|r0',900)},async c=>{c.fx('raio',['#fff176','#80d8ff'],14,{y:60,d:80,t:18});await c.t('eu','x0|x-4|x4|x0',80,{rep:9})}],
  g:async c=>{c.fala('Fogo?! …Ah, é lanterna.');await c.t('eu','x0|x-8|x-8|x0',700);await S.lado(c)},
  falas:{ocio:['Amigo… bom.','O nome Frankenstein é do doutor, viu?'],solta:['Voar… bom!'],doce:['Doce… bom!']}},
 catrina:{nome:'La Catrina',de:'México, Dia dos Mortos',lenda:'A dama de chapéu florido que lembra que a morte iguala ricos e pobres, e merece festa.',anda:'flutua',alt:1.08,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);c.f('eu','o0|o0',900);for(let i=0;i<4;i++){for(let k=0;k<6;k++)particula(x+Math.cos(k+i)*tam*.5,y-tam*(.1+i*.25),'petala',sorteia(['#ff9800','#ffb300','#ff7043']),{d:30,t:13,ms:1200});await c.esp(200)}c.fx('petala',['#ff9800','#ffb300'],20,{y:60,d:90,t:13});await c.t('eu','sx0,o1|sx1',450);c.fala('¡Buenas noches!')},
     async c=>{const x=xLivre(c),y=chaoY(),a=c.obj('altar',tam*1.05,x-tam*.95,y);c.poe(x,y);c.f('eu','o0|o0',900);await a.mexe('y70|y0',700);await c.t('eu','o0,y-10|o1,y0',900);await c.t('eu','r0|r8|r0',700)}],
  s:[async c=>{c.fala('A festa continua do outro lado.');const t=setInterval(()=>c.fx('petala',['#ff9800','#ffb300','#ec407a'],4,{y:entre(10,100),d:60,t:12}),90);try{await c.t('eu','r0,s1|sx-1|sx1|sx-1,o.5|s.3,o0',1500,{fica:1})}finally{clearInterval(t)}c.some()}],
  o:[async c=>{c.fx('nota',['#ff7043','#ffca28'],6,{y:100,d:60,ang:-1.57,ms:1500});await c.t('corpo','r0|k9|k-9|r0',620,{rep:4})},async c=>{await c.t('leque','r0|r-32|r0',260,{rep:7})},async c=>{c.fala('Quem morre de velho também dança.');c.f('chapeu','r0|r-7|r0',900);await c.t('cab','r0|r-9|r0',900)}],
  r:[async c=>{c.fala('Encantada.');c.fx('petala',['#ff9800','#ffb300'],12,{y:30,d:60,t:12});await c.t('eu','sy1|sy.88,r6|sy.88,r6|sy1',1200)},async c=>{const v=vizinho(c,9);c.fala('Me concede esta dança?');if(v&&v.id!=='guarda')interromper(v,O.danca);await O.danca(c)}],
  g:async(c,g)=>{c.fala('Relaxa, corazón. Vem dançar!');if(g&&!g.fim){await c.anda(g.s.x-tam*.8,2.4);interromper(g,async k=>{k.fala('Estou… de serviço… olé!');await O.danca(k)});await O.danca(c)}await ELENCO.catrina.s[0](c)},
  falas:{ocio:['A morte é democrática, meu bem.','Este chapéu tem cem anos de moda.'],solta:['¡Ay, mi sombrero!'],doce:['Caveirinha de açúcar? ¡Gracias!']}},
 chorona:{nome:'La Llorona',de:'México e América Latina',lenda:'A mulher de branco que chora à beira dos rios, procurando os filhos.',anda:'flutua',voa:true,
  e:[async c=>{const x=xLivre(c),y=chaoY(),p=c.obj('poca',tam*1.1,x,y+4);c.poe(x,y+tam*1.1);await p.mexe('s0|s1',800);for(let i=0;i<4;i++){particula(x+entre(-20,20),y-8,'gota','#4fc3f7',{ang:-1.57,d:40});await c.esp(90)}await c.vai(x,y,2000,'ease-out')}],
  s:[async c=>{await aoChao(c);const p=c.obj('poca',tam*1.1,c.s.x,c.s.y+4);p.mexe('s0|s1',700);c.fala('Volto pro rio…');await c.t('eu','sy1,o1|sy.5,sx1.1,o.8|sy.03,sx1.5,o0',1700,{fica:1});await p.mexe('s1|s0',500);c.some()}],
  o:[async c=>{c.fala('¡Ay, mis hijos!',2000);const p=c.obj('poca',tam*.9,c.s.x,c.s.y+4);p.mexe('s0|s1',2200);for(let i=0;i<10;i++){particula(c.s.x+(i%2?-1:1)*c.s.h*.05,c.s.y-c.s.h*.6,'gota','#4fc3f7',{ang:1.57,d:46,g:26,t:8});await c.esp(200)}},async c=>{c.f('bd','r0|r-105|r-95|r-105|r0',2200);await c.t('cab','r0|r-12|r12|r0',2200)}],
  r:[async c=>{c.fala('Buáááá!',1500);for(let i=0;i<14;i++){c.fx('gota',['#4fc3f7','#b3e5fc'],2,{y:64,d:70,ang:-Math.PI*rnd(),g:70});await c.esp(80)}},async c=>{c.fala('Ah… um lenço? Que gentil.');await c.t('bd','r0|r-135|r-125|r-135|r0',1400)}],
  g:async(c,g)=>{c.fala('Viu meus filhos, seu guarda?');if(g&&!g.fim)interromper(g,async k=>{k.fala('N-não, senhora… snif.');for(let i=0;i<5;i++){k.fx('gota','#4fc3f7',2,{y:66,ang:1.57,d:30});await k.esp(260)}});await c.esp(1400);await ELENCO.chorona.s[0](c)},
  falas:{ocio:['Não chegue perto do rio à noite…','Snif.'],solta:['Aaaaai!'],doce:['Guardo para eles.']}},
 banshee:{nome:'Banshee',de:'Irlanda',lenda:'Espírito que penteia os longos cabelos e cujo lamento anuncia uma partida.',anda:'flutua',voa:true,alt:1.05,
  e:[async c=>{const x=xLivre(c),y=chaoY();for(let i=0;i<3;i++){anel(x,y-tam*.6,'#b2ff59',tam*(1+i*.5),900);await c.esp(300)}c.poe(x,y);await c.t('eu','o0,s1.6|o.4,s1.3|o1,s1',1300)}],
  s:[async c=>{const d=rnd()<.5?-1:1;c.f('cabelo','k0|k-24',900,{fica:1});for(let i=0;i<7;i++)particula(c.s.x,c.s.y-tam*rnd(),'bola','rgba(200,230,201,.6)',{ang:d<0?Math.PI:0,d:130,t:14,ms:1500});await c.t('eu',`x0,o1|x${d*40},k${-d*20},o.5|x${d*160},k${-d*40},o0`,1300,{fica:1});c.some()}],
  o:[async c=>{const p=c.obj('pente',tam*.3,c.s.x+tam*.3,c.s.y-c.s.h*.62,{frente:true});p.mexe('y-14|y30|y-14|y30|y-14|y30',2600);c.f('bd','r0|r-60|r-20|r-60|r-20|r0',2600);await c.esp(2500);c.fala('Pente de prata: não apanhe do chão.')},async c=>{c.fala('Laaaa-ri-laaaa…',1900);c.f('cabelo','k0|k8|k-8|k0',1900);await c.t('eu','y0|y-10|y0',1900)}],
  r:[async c=>{c.fala('IIIIIIIIAAAAAAH!',1500);c.f('boca','s1|sx1.8,sy2.8|sx1.8,sy2.8|s1',1500);c.f('cabelo','s1|s1.3|s1.3|s1',1500);for(let i=0;i<4;i++){anel(c.s.x,c.s.y-c.s.h*.62,'#b2ff59',tam*2.2,900);await c.esp(260)}for(const a of atores)if(a.id!==c.id&&!a.fim&&Math.abs(a.s.x-c.s.x)<tam*5)interromper(a,tremer);await c.esp(400)},async c=>{c.fala('Shhh. Guardando a voz.');await c.t('bd','r0|r-140|r-140|r0',1400)}],
  g:async(c,g)=>{await ELENCO.banshee.r[0](c);if(g&&!g.fim)interromper(g,async k=>{k.el.classList.add('sem-luz');k.fala('Lá se foi a lâmpada!');await tremer(k);await k.esp(700)});await ELENCO.banshee.s[0](c)},
  falas:{ocio:['Não é pessoal, é profissional.','Aquecimento vocal: iiii…'],solta:['IIIIIH!'],doce:['Bom pra garganta.']}},
 dullahan:{nome:'Dullahan, o cavaleiro sem cabeça',de:'Irlanda',lenda:'Cavalga com a cabeça debaixo do braço, chama um nome e foge do ouro.',alt:1.08,
  e:[async c=>{const e=rnd()<.5,y=chaoY(),x=xLivre(c),d=e?1:-1;c.poe(x,y);const k=c.obj('cavalo',tam*1.35,x,y,{frente:true});c.f('eu','o0|o0',1500);k.classList.add('galopa');await k.mexe(`x${-d*620},sx${d}|x0,sx${d}`,1400,{e:'ease-out'});k.classList.remove('galopa');await c.t('eu','o1,y-50|y0',380,{e:'ease-in'});c.vira(d);await k.mexe(`x0,sx${d}|x${d*700},sx${d}`,1100,{e:'ease-in'})}],
  s:[async c=>{await aoChao(c);const d=rnd()<.5?1:-1,k=c.obj('cavalo',tam*1.35,c.s.x,c.s.y,{frente:true});k.classList.add('galopa');await k.mexe(`x${-d*620},sx${d}|x0,sx${d}`,1000,{e:'ease-out'});c.f('eu','y0,o1|y-50,o0',320,{fica:1});await k.mexe(`x0,sx${d}|x${d*760},sx${d}`,1000,{e:'ease-in'});c.some()}],
  o:[async c=>{await c.t('cab','y0,r0|y-70,r180|y0,r360|y-85,r540|y0,r720',1900);c.fala('Tenho a cabeça nas mãos.')},async c=>{const n=sorteia(['Lag','Spam','Segunda-feira','Internet lenta']);c.f('cab','y0|y-26|y-26|y0',1700);c.fala(['Eu chamo… {nome}!',{nome:n}]);c.f('toco','s1|s1.8|s1',500,{rep:3});await c.esp(1600)}],
  r:[async c=>{const d=c.s.dir;c.fala('Minha cabeça!');c.f('cab',`x0,r0|x70,y20,r360|x130,y20,r720|x130,y20,r720|x0,r0`,2600);await c.esp(700);c.f('eu','r0|r6|r0',300,{rep:5});await c.esp(1900)},async c=>{c.f('toco','s1|s2.4|s1',800);c.fx('fogo',['#69f0ae','#b9f6ca'],16,{y:78,ang:-1.57,d:70});await c.esp(900)}],
  g:async c=>{c.fala('Isso no peito é OURO?! Não!');await c.t('eu','x0|x-12,r-10|x-12,r-10|x0',800);await ELENCO.dullahan.s[0](c)},
  falas:{ocio:['Perco a cabeça, não a elegância.','Alguém viu meu pescoço?'],solta:['Segura a cabeça!'],doce:['Pela boca da abóbora entra fácil.']}},
 gargula:{nome:'Gárgula',de:'Catedrais da França',lenda:'De pedra durante o dia, de guarda à noite; na chuva, cospe água.',voa:true,anda:'voa',
  e:[async c=>{const x=xLivre(c),y=chaoY();c.el.classList.add('pedra');c.poe(x,-10);await c.vai(x,y,560,'cubic-bezier(.6,0,1,.8)');c.fx('bola',['#90a4ae','#607d8b'],16,{y:4,d:70});await c.t('eu','sy1|sy.9|sy1',200);await c.esp(1100);await c.t('eu','x0|x-2|x2|x0',90,{rep:6});c.fx('bola','#b0bec5',14,{y:50,d:60});c.el.classList.remove('pedra');c.f('asae','r0|r-26|r0',500,{rep:2});await c.t('asad','r0|r26|r0',500,{rep:2});c.fala('Já anoiteceu?')}],
  s:[async c=>{c.f('asae','r0|r-34|r0',240,{rep:9});c.f('asad','r0|r34|r0',240,{rep:9});await c.vai(c.s.x+entre(-1,1)*W()*.3,-tam*.3,2000,'ease-in');c.some()},async c=>{c.fala('Sol! Dever cumpri… crec.');c.el.classList.add('pedra');await c.esp(900);c.fx('bola',['#90a4ae','#607d8b'],24,{y:50,d:70,g:40});await c.t('eu','sy1|sy.1,o0',500,{fica:1});c.some()}],
  o:[async c=>{const k=c.obj('pilar',tam*.62,c.s.x,c.s.y);await c.vai(c.s.x,c.s.y-tam*.6,400);c.el.classList.add('pedra');await c.esp(3200);c.el.classList.remove('pedra');c.fala('Vocês nem piscaram? Eu também não.');await c.esp(700);await c.vai(c.s.x,c.s.y+tam*.6,300)},async c=>{c.fala('Glub-glub…',900);for(let i=0;i<12;i++){c.fx('gota','#4fc3f7',2,{x:12,y:58,ang:c.s.dir>0?.15:Math.PI-.15,d:90,g:34,t:9});await c.esp(110)}},async c=>{c.f('asae','r0|r-22|r0',900);await c.t('asad','r0|r22|r0',900)}],
  r:[async c=>{c.el.classList.add('pedra');await c.esp(1800);c.el.classList.remove('pedra');c.fx('bola','#b0bec5',8,{y:60});c.fala('Achou que eu era estátua, né?')},async c=>{c.fala('Tirou lasca!');c.fx('bola','#90a4ae',7,{y:80});await c.t('eu','x0|x-4|x4|x0',130,{rep:3})}],
  g:async c=>{c.fala('(finge que é decoração)',1700);c.el.classList.add('pedra');await c.esp(5200);c.el.classList.remove('pedra');c.fala('Ele já foi?')},
  falas:{ocio:['Emprego de altura.','A vista da catedral era melhor.'],solta:['Pedra que voa não cria limo.'],doce:['Quebro com o dente.']}},
 kappa:{nome:'Kappa',trav:1,de:'Japão',lenda:'Mora nos rios, adora pepino e sumô, e perde a força se derramar a água da cabeça. Por educação, sempre retribui a reverência.',alt:.95,
  e:[async c=>{const x=xLivre(c),y=chaoY(),p=c.obj('poca',tam*1.1,x,y+4);c.poe(x,y+tam*1.1);await p.mexe('s0|s1',500);await c.vai(x,y+tam*.62,500);await c.t('cab','r0|r-16|r16|r0',1000);c.fx('gota',['#4fc3f7','#b3e5fc'],14,{y:70,ang:-1.57,d:70,g:50});await c.arco(x+tam*.8,y,tam*.6,600)}],
  s:[async c=>{await aoChao(c);const x=c.s.x+c.s.dir*tam*.9,p=c.obj('poca',tam*1.1,x,c.s.y+4);await p.mexe('s0|s1',400);c.f('eu','r0|r150',620,{fica:1});await c.arco(x,c.s.y+tam*.9,tam*.8,650);for(let i=0;i<10;i++)particula(x,H()-8,'gota','#4fc3f7',{ang:-1.57+entre(-.6,.6),d:80,g:40});c.some()}],
  o:[async c=>{const k=c.obj('pepino',tam*.34,c.s.x+c.s.dir*tam*.34,c.s.y-c.s.h*.52,{frente:true});c.fala('Pepino!',900);for(let i=1;i<5;i++){await c.t('cab','r0|r9|r0',260);k.mexe(`sx${1-i*.24}|sx${1-i*.25+.01}`,60);c.fx('bola','#a5d6a7',3,{x:24,y:58,d:22,t:6});await c.esp(160)}},async c=>{c.fala('Sumô! Hakkeyoi!');for(let i=0;i<2;i++){await c.t('eu','r0|r-16|r0',600);c.fx('bola','#bcaaa4',5,{y:2,d:36});await c.t('eu','r0|r16|r0',600);c.fx('bola','#bcaaa4',5,{y:2,d:36})}}],
  r:[async c=>{c.fala('Muito prazer. Ah, não… a água!');c.f('agua','o1|o1|o0|o0',2600,{fica:1});c.f('corpo','r0|r46|r46|r0',1500);await c.esp(700);c.fx('gota',['#29b6f6','#b3e5fc'],14,{x:34,y:60,ang:1.2,d:50,g:26});await c.esp(900);await c.t('eu','x0|x-2|x2|x0',120,{rep:8});c.fala('Fraco… preciso de água…');await c.esp(900);for(let i=0;i<8;i++)particula(c.s.x+entre(-9,9),c.s.y-c.s.h*1.3,'gota','#4fc3f7',{ang:1.57,d:36});await c.t('agua','o0|o1',500,{fica:1});c.fala('Obrigado! Devo um favor.')}],
  g:async(c,g)=>{if(g&&!g.fim){c.olha(g.s.x);c.fala('Uma reverência, senhor guarda.');interromper(g,async k=>{k.fala('Ora, igualmente.');await k.t('corpo','r0|r40|r40|r0',1500)});await ELENCO.kappa.r[0](c)}await ELENCO.kappa.s[0](c)},
  falas:{ocio:['A água não pode cair. Nunca.','Troco segredo por pepino.'],solta:['Cuidado com o pratinho!'],doce:['Tem de pepino?']}},
 jiangshi:{nome:'Jiangshi',de:'China',lenda:'O morto que pula de braços esticados; sente a respiração dos vivos e congela com um talismã na testa.',anda:'pulo',
  e:[async c=>{const x=xLivre(c),y=chaoY(),k=c.obj('caixao',tam*.62,x,y+2);c.poe(x,y);c.f('eu','o0|o0',1100);await k.mexe('y140|y0',500);await k.mexe('sx1|sx.1',400,{parte:'tampa'});await c.t('eu','o0|o1',160);for(let i=0;i<3;i++)await c.arco(c.s.x+tam*.5,y,tam*.3,330)},
     async c=>{doLado(c);c.fala('Blém… blém…',1300);c.fx('nota','#ffca28',4,{y:80,d:60});await c.anda(xLivre(c),1.4)}],
  s:[async c=>{await aoChao(c);await c.anda(c.s.x<W()/2?-tam:W()+tam,2);c.some()}],
  o:[async c=>{c.fala('Sinto… respiração.');await c.t('cab','r0|r-14|r14|r0',1300);await c.arco(c.s.x+(mouse.x<c.s.x?-1:1)*tam*.5,c.s.y,tam*.3,340)},async c=>{for(let i=0;i<4;i++){c.vira(i%2?1:-1);await c.arco(c.s.x,c.s.y,tam*.4,360);await c.esp(120)}}],
  r:[async c=>{c.f('talisma','y0|y-3|y0',300);c.fala('…',2200);c.f('pernas','r0|r0',2400);await c.esp(2300);await c.t('talisma','r0,o1|x30,y-40,r200,o0',500,{fica:1});c.fala('SEM O TALISMÃ!');for(let i=0;i<5;i++)await c.arco(Math.max(tam,Math.min(W()-tam,c.s.x+(i%2?-1:1)*tam*1.2)),c.s.y,tam*.6,260);await c.t('talisma','y-60,o0|y0,o1',300,{fica:1});c.fala('Colou de novo. Zzz.')},async c=>{c.fala('Prenda a respiração!');for(let i=0;i<3;i++)await c.arco(c.s.x+c.s.dir*tam*.4,c.s.y,tam*.35,300)}],
  g:async(c,g)=>{if(g&&!g.fim){const lado=g.s.x>c.s.x?-1:1;await aoChao(c);await c.anda(g.s.x+lado*tam*.9,2.6);interromper(g,async k=>{k.fala('(prendendo a respiração)');k.f('cab','s1|s1.18|s1.2|s1.18|s1',3000);await k.esp(3000);k.fala('Pfffffuuu!')});c.fala('Cadê? Sumiu.');await c.t('cab','r0|r-16|r16|r0',1700)}await ELENCO.jiangshi.s[0](c)},
  falas:{ocio:['Joelho não dobra.','Bênção na testa, preguiça no corpo.'],solta:['Bóing!'],doce:['Só mastigo se alguém dobrar meu braço.']}},
 kasa:{nome:'Kasa-obake',trav:1,de:'Japão',lenda:'Guarda-chuva velho que, depois de cem anos esquecido, ganhou um olho, uma perna e uma língua enorme.',anda:'pulo',
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,-10);c.f('eu','r-14|r14|r-14',1700,{rep:2});await c.caminho([[x-tam*.5,H()*.35],[x+tam*.4,H()*.65],[x,y]],2900,'ease-in-out');await c.t('eu','sy.8|sy1.1|sy1',300);c.fala('Alguém esqueceu um guarda-chuva?')}],
  s:[async c=>{c.fala('Ventou! Tchauuu!');c.f('eu','r0|r-20|r30|r-14|r40',2100);await c.caminho([[c.s.x+tam*1.4,c.s.y-tam*1.2],[c.s.x+tam*2.6,c.s.y-tam],[W()+tam*2,H()*.08]],2100,'ease-in');c.some()}],
  o:[async c=>{c.f('guarda','sx1|sx-1|sx1',420,{rep:4});for(let i=0;i<12;i++){c.fx('gota',['#4fc3f7','#b3e5fc'],2,{y:40,d:86,g:26,t:8});await c.esp(130)}},async c=>{c.fala('Lambida!',900);c.f('lingua','sy1|sy2.6|sy2.2|sy1',1300);await c.t('eu','r0|r12|r0',1300);const v=vizinho(c,2);if(v)interromper(v,async k=>{k.fala('Eca!',900);await k.t('eu','x0|x-5|x5|x0',150,{rep:5})})}],
  r:[async c=>{c.f('be','o0|o0',1700);c.f('bd','o0|o0',1700);await c.t('guarda','sx1|sx.34|sx.34|sx1.12|sx1',1700);c.fala('Fechado para manutenção!')},async c=>{c.f('lingua','sy1|sy2|sy1',240,{rep:6});await c.t('cab','r0|r-14|r14|r0',480,{rep:3})}],
  g:async c=>{c.fala('(sou só um guarda-chuva)',2200);c.f('be','o0|o0',4200);c.f('bd','o0|o0',4200);c.f('cab','o0|o0',4200);await c.t('guarda','sx1|sx.34|sx.34|sx.34|sx1',4200)},
  falas:{ocio:['Cem anos no porta-guarda-chuva.','Vai chover. Meu joelho nunca erra.'],solta:['Modo paraquedas!'],doce:['Lambo primeiro, pergunto depois.']}},
 anansi:{nome:'Anansi',trav:1,de:'Gana, povo axânti, e Caribe',lenda:'A aranha esperta que comprou todas as histórias do mundo do deus do céu.',anda:'oito',alt:.92,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,-6);c._m._t.objs=c._t.objs||new Set();const fio=D.createElement('i');fio.className='pers-obj pers-o-fio';fio.style.cssText=`left:${x}px;top:0;height:${y-tam*.8}px`;raiz.appendChild(fio);c._t.objs.add(fio);fio.tira=()=>{c._t.objs.delete(fio);fio.remove()};const a=fio.animate([{transform:'scaleY(0)'},{transform:'scaleY(1)'}],{duration:2300,easing:'ease-in-out',fill:'forwards'});c.f('eu','r-8|r8|r-8',1150,{rep:2});await c.vai(x,y,2300);fio.tira();c.fala('Senta, que lá vem história.')}],
  s:[async c=>{await aoChao(c);const x=c.s.x;const fio=D.createElement('i');fio.className='pers-obj pers-o-fio';fio.style.cssText=`left:${x}px;top:0;height:${H()}px`;raiz.insertBefore(fio,raiz.firstChild);(c._t.objs=c._t.objs||new Set()).add(fio);fio.tira=()=>{c._t.objs.delete(fio);fio.remove()};c.fala('Fim. Por hoje.');await c.esp(500);await c.vai(x,-tam*.2,1700,'ease-in');c.some()}],
  o:[async c=>{const l=c.obj('livro',tam*.5,c.s.x,c.s.y-tam*.06,{frente:true});l.mexe('s0|s1',260);c.fala(sorteia(['Era uma vez um pote com toda a sabedoria…','Um dia, a onça me convidou pra jantar…','Prendi o vento numa cabaça…']),3400);const v=vizinho(c,8);if(v&&v.id!=='guarda')interromper(v,async k=>{k.olha(c.s.x);await O.senta(k)});await c.t('cab','r0|r-6|r6|r0',1100,{rep:3})},
     async c=>{const l=cartoes().filter(q=>q.top>60&&q.top<H()-90&&q.width>200);if(!l.length)return O.danca(c);const q=sorteia(l);c.fala('Uma teiazinha aqui…');teiaNoCanto(q);c.f('be','r0|r-30|r0',260,{rep:6});await c.t('bd','r0|r30|r0',260,{rep:6})}],
  r:[async c=>{c.fala('Você caiu na minha trama!');c.f('be','r0|r-24|r0',260,{rep:4});c.f('bd','r0|r24|r0',260,{rep:4});await Rz.ri(c)},async c=>{const {x,y}=c.s;c.f('eu','r0|r-30|r30|r0',1300);await c.caminho([[x-tam,y-tam*.9],[x,y-tam*.2],[x+tam,y-tam*.9],[x,y]],1500,'ease-in-out')}],
  g:async(c,g)=>{c.fala('Amarrei seus cadarços, viu?');if(g&&!g.fim)interromper(g,async k=>{k.fala('Hã?',600);await k.anda(k.s.x+k.s.dir*tam*.5,2);await O.tropeca(k)});await ELENCO.anansi.s[0](c)},
  falas:{ocio:['Toda história é minha. Pode emprestar.','Oito pernas, zero pressa.'],solta:['Isso daria uma boa história!'],doce:['Troco por um conto.']}},
 chupacabra:{nome:'Chupa-cabra',de:'Porto Rico',lenda:'Fera de espinhos nas costas, olhos vermelhos e fama de sugar cabras desde 1995.',anda:'passo',alt:.95,
  e:[async c=>{const x=xLivre(c),y=chaoY(),m=c.obj('moita',tam*1.2,x,y,{frente:true});c.poe(x,y);c.f('eu','o0|o0',1500);await m.mexe('y70|y0',500);await m.mexe('r0|r-3|r3|r0',300,{rep:3});c.fx('folha',['#2e7d32','#66bb6a'],14,{y:40,d:70});await c.arco(x+(rnd()<.5?-1:1)*tam*1.7,y,tam*.8,560);await c.t('eu','sy.8|sy1',160)}],
  s:[async c=>{await aoChao(c);const d=c.s.x<W()/2?-1:1;c.vira(d);while(c.s.x>-tam&&c.s.x<W()+tam)await c.arco(c.s.x+d*ritmo()*1.7,c.s.y,tam*.7,420);c.some()}],
  o:[async c=>{const d=c.s.dir,k=c.obj('cabra',tam*.8,c.s.x+d*tam*1.2,c.s.y);await k.mexe(`x${d*300},sx${-d}|x0,sx${-d}`,1300);const b=c.obj('caixinha',tam*.2,c.s.x+d*tam*.42,c.s.y-tam*.3,{frente:true});c.fala('Calma, dona cabra: hoje é suco.');await c.t('cab','r0|r8|r8|r0',1700);b.tira();c.fala('Shlurp.',800);await k.mexe(`x0,sx${d}|x${d*320},sx${d}`,900)},async c=>{c.f('cauda','r0|r14|r-14|r0',900);await c.t('cab','r0,y0|r18,y8|r14,y6|r18,y8|r0',1700);c.fala('Cheiro de cabra… ou de queijo.')}],
  r:[async c=>{c.fala('Ksssss!',900);c.f('corpo','r0|r-12|r0',700);c.f('boca','s1|s1.6|s1',700);await c.t('eu','x0|x-6|x9|x0',700)},async c=>{c.fala('É só fama! Eu sou intolerante!');await c.t('cab','r0|r-10|r10|r0',360,{rep:3})}],
  g:async(c,g)=>{if(g&&!g.fim){await aoChao(c);const s=c.obj('sanduiche',tam*.34,g.s.x+tam*.4,g.s.y-tam*.4,{frente:true});await c.anda(g.s.x+tam*.7,3);s.tira(100);c.fala('Peguei seu lanche!');interromper(g,async k=>{k.fala('Meu misto-quente!');await k.t('eu','y0|y-9|y0',260,{rep:4})})}await ELENCO.chupacabra.s[0](c)},
  falas:{ocio:['Anos noventa, que época.','As fotos eram todas tremidas mesmo.'],solta:['Ksss! Me solta!'],doce:['Tem de queijo de cabra?']}},
 guarda:{nome:'Guarda da Live',de:'A sua live',lenda:'O vigia da transmissão. Segura as animações quando o OBS perde quadros, avisa do que passou batido e põe ordem na bagunça dos outros.',alt:1.06,fixo:true,
  e:[async c=>{doLado(c);await c.anda(entre(tam*2,W()-tam*2),1)}],s:[async c=>{await aoChao(c);await c.anda(c.s.x<W()/2?-tam*1.2:W()+tam*1.2,1.1);c.some()}],
  o:[async c=>{c.f('bd','r0|r-34|r-20|r0',2200);c.fala(REDES.length&&!naLive()?['{rede}: tudo tranquilo.',{rede:sorteia(REDES).nome}]:'Tudo tranquilo por aqui.');await c.t('cab','r0|r-14|r0',2200)},
     async c=>{c.obj('cafe',tam*.24,c.s.x+c.s.dir*tam*.4,c.s.y-tam*.42,{frente:true});for(let i=0;i<4;i++){particula(c.s.x+c.s.dir*tam*.4,c.s.y-tam*.68,'bola','rgba(255,255,255,.4)',{ang:-1.57,d:34,fim:2});await c.esp(420)}c.fala('Café: o verdadeiro guarda da noite.')},
     async c=>{for(let i=0;i<2;i++){await c.t('bd','r0|r-30|r12|r0',1500)}},
     async c=>{c.f('luz','s1|s1.7|s1',500,{rep:3});c.fala(SAUDE.ar?'No ar e nos trinques.':'Fora do ar. Dá tempo de um café.');await c.t('quepe','r0|r-6|r0',900)}],
  r:[async c=>{c.fala('Documento, por favor.');await c.t('bd','r0|r-20|r0',700)},async c=>{c.f('quepe','y0|y-9,r-12|y0',700);c.fala('Boa noite, cidadão.');await c.t('corpo','r0|r9|r0',800)},async c=>{c.fala('Eu guardo a live. O susto é por conta deles.');await c.t('cab','r0|r6|r0',900)}],
  falas:{ocio:['Quem anda aí?','Essa mansão não está na planta.','Vi um vulto. Era um vulto mesmo.'],solta:['Desacato! Desacatoooo!'],doce:['Suborno? …É de morango?']}}
};
// ---- mais 19 do Dia das Bruxas
Object.assign(OBJ,{
 pote:[70,60,ca('M8 22q-8 36 27 36t27-36z','#263238')+el(35,22,29,7,'#37474f')+pt('ouro',35,20,[[20,18],[30,14],[41,15],[51,19],[36,20],[26,21],[45,21]].map(([x,y])=>el(x,y,6.4,4.4,'#ffca28')+el(x,y,3.6,2.2,'#ffe082')).join(''))+li('M16 57l-4 3M54 57l4 3','#263238',5)],
 arcoiris:[200,110,['#e53935','#fb8c00','#fdd835','#43a047','#1e88e5','#8e24aa'].map((c,i)=>ca(`M${8+i*7} 110A${92-i*7} ${98-i*7} 0 0 1 ${192-i*7} 110`,'none',`stroke="${c}" stroke-width="7.4" opacity=".8"`)).join('')],
 navio:[190,170,ca('M18 110h150q10 0 14-10l6 4q-8 46-40 52H60Q26 152 18 110z','#33413f')+li('M24 124h140M32 138h122','#22302e',3)+[56,82,108,134].map(x=>el(x,131,4.6,null,'#b2ff59')).join('')+li('M58 110V22M104 110V8M146 108V34','#4e5b52',5)+ca('M34 34q24 10 50 0l-4 34q-22-9-44 0zM74 22q32 12 62 0l-5 46q-26-10-52 0zM126 44q20 8 40 0l-4 34q-16-8-32 0z','#a9c7b4','opacity=".78"')+ca('M46 48l6 8-7 5zM96 36l9 10-11 8 4-9zM144 58l6 7-6 5z','#33413f')+pt('bandeira',104,10,ca('M104 8q14-5 26 1-10 3-9 11-10-4-17 1z','#17343a')+el(113,12,2.4,null,'#eceff1'))+li('M178 100l12-16','#33413f',5)],
 portawc:[76,126,re(2,2,72,122,3,'#cfd8dc')+re(8,8,60,114,2,'#102027')+pt('porta',8,64,re(8,8,60,114,2,'#80cbc4')+re(16,18,44,36,2,'#4db6ac')+re(16,64,44,48,2,'#4db6ac')+el(60,66,3,null,'#ffca28')+el(38,34,6,null,'#fff')+li('M38 40v9M32 44h12','#fff',2.6))],
 espelhowc:[56,70,re(2,2,52,66,6,'#b0bec5')+re(6,6,44,58,4,'#e1f5fe')+li('M14 26l16-16M16 46l28-28','#fff',4)],
 algodao:[14,12,el(7,6,6,5,'#fff')],
 ampulheta:[34,50,re(3,1,28,6,2,'#8d6e63')+re(3,43,28,6,2,'#8d6e63')+ca('M7 7h20q0 12-8 18 8 6 8 18H7q0-12 8-18-8-6-8-18z','#e1f5fe','opacity=".8"')+ca('M11 14h12q-1 6-6 10-5-4-6-10z','#ffca28')+ca('M9 42q8-9 16 0z','#ffca28')],
 arvore:[120,150,ca('M50 150q8-40 0-70L26 52l8-4 20 18-2-36 8-2 4 38 22-24 6 6-24 34q-6 30 6 68z','#4e342e')+li('M60 92q6 6 4 16M58 118q6 4 5 12','#2e1f18',2.4)+el(62,80,5,7,'#1b120b')],
 onda:[150,46,ca('M0 46V26q14-18 30-4 8-20 30-14 16 4 12 16 14-14 30-6 14-16 48 6v22z','#0288d1')+ca('M4 46V34q14-12 28-2 14-14 30-4 16-12 32-2 18-12 52 6v14z','#4fc3f7','opacity=".8"')+li('M34 20q10-8 20-2M106 20q10-6 20 2','#e1f5fe',3)],
 camera:[44,34,re(2,8,40,24,4,'#37474f')+re(14,2,14,8,2,'#546e7a')+el(22,20,8.6,null,'#90a4ae')+el(22,20,5.4,null,'#102027')+re(33,12,5,4,1,'#ffeb3b')],
 foto:[34,40,re(1,1,32,38,1.6,'#fff')+re(4,4,26,26,0,'#7e8f7a')+ca('M12 30q-1-16 5-17t6 17z','#4e3524','opacity=".55"')+li('M6 12l22 5M6 22l22-3','#a8b5a4',3,'opacity=".6"')],
 geta:[20,8,re(1,1,18,3,1,'#8d6e63')+re(4,4,3,4,0,'#5d4037')+re(13,4,3,4,0,'#5d4037')],
});
const bafo=(c,cores,n=10)=>c.fx('bola',cores,n,{x:22,y:66,ang:c.s.dir>0?-.1:Math.PI+.1,d:90,t:15,fim:1.8});
const piscar=async(c,n=3)=>{for(let i=0;i<n;i++){await c.t('eu','o1|o.12|o1',190);await c.esp(entre(80,260))}};
const petrificar=async c=>{c.fala('Não olhei! Não olh—',800);await c.esp(420);c.el.classList.add('pedra');c.fx('bola',['#9e9e9e','#cfd8dc'],12,{d:40});await c.esp(3600);await c.t('eu','x0|x-2|x2|x0',90,{rep:9});c.el.classList.remove('pedra');c.fx('bola',['#9e9e9e','#78909c','#cfd8dc'],20,{d:70,g:50});c.fala('Fiquei duro de susto. Literalmente.')};
const tornado=(c,cor,ms=900)=>{const t=setInterval(()=>c.fx('folha',cor,2,{d:50,y:entre(5,95)}),80);setTimeout(()=>clearInterval(t),ms)};
Object.assign(ELENCO,{
 boto:{nome:'Boto cor-de-rosa',trav:1,de:'Amazônia, Brasil',lenda:'Nas festas do rio vira um moço de branco que dança com todo mundo e nunca tira o chapéu, para esconder o respiradouro.',alt:1.02,
  e:[async c=>{const x=xLivre(c),y=chaoY(),p=c.obj('onda',tam*1.7,x,y,{frente:true});c.el.classList.add('bicho');c.poe(x-tam*1.2,H()+tam);p.mexe('x-10|x10|x-10|x0',1900);await c.arco(x+tam*.2,H()+tam*.7,tam*1.9,950);c.poe(x,y+tam);c.el.classList.remove('bicho');c.fx('gota','#4fc3f7',16,{y:30,g:60,d:70});await c.vai(x,y,600);p.tira(500);await c.t('chapeu','y-26,r-40|y-8,r10|y0,r0',600);c.fala('Boa noite. Me concede esta dança?')},
     async c=>{doLado(c);c.fx('nota','#f48fb1',4,{y:90});await c.anda(xLivre(c),.9);await c.t('corpo','r0|r16|r16|r0',900);c.fala('O chapéu fica. Não pergunte.')}],
  s:[async c=>{await aoChao(c);c.fala('Amanheceu. O rio me chama.',1300);await c.esp(1100);const x=c.s.x,y=c.s.y,p=c.obj('onda',tam*1.7,x+c.s.dir*tam,y,{frente:true});p.mexe('x-10|x10|x-8|x0',1600);c.el.classList.add('bicho');await c.arco(x+c.s.dir*tam,H()+tam,tam*1.5,900);c.some()}],
  o:[async c=>{const v=vizinho(c,8);if(!v||v.id==='guarda')return O.danca(c);await aoChao(c);await c.anda(v.s.x+(c.s.x<v.s.x?-1:1)*tam*.6);c.fala('Dança comigo?');interromper(v,async k=>{k.olha(c.s.x);await O.danca(k);k.fala('Ele cheira a peixe…')});await O.danca(c)},
     async c=>{c.f('chapeu','y0|y-7|y-7|y0',1500);await c.esp(350);c.fx('gota','#81d4fa',9,{y:96,ang:-1.57,d:60});c.fala('Você não viu nada.')},async c=>{c.fala('Quem é o forasteiro? Sou eu.');await c.t('bd','r0|r-120|r-120|r0',1200)}],
  r:[async c=>{c.fala('Ei, o chapéu não!');c.f('be','r0|r150|r150|r0',1100);c.f('bd','r0|r-150|r-150|r0',1100);await c.t('eu','y0|y6|y0',1100)},async c=>{c.el.classList.add('bicho');c.fx('gota','#4fc3f7',12,{d:60});for(let i=0;i<2;i++)await c.arco(c.s.x,c.s.y,tam*.6,600);c.el.classList.remove('bicho');c.fala('Escapou o disfarce.')}],
  g:async(c,g)=>{c.fala('Seu guarda, o senhor dança?');if(g&&!g.fim)interromper(g,async k=>{k.fala('Estou de serviço… só uma.');await O.danca(k)});await O.danca(c);await ELENCO.boto.s[0](c)},
  falas:{chega:['Cadê a festa?'],ocio:['Lua cheia, rio cheio.','Dizem que sou pai de muita gente.'],solta:['Peixe também voa?'],doce:['Obrigado, mas prefiro tucunaré.']}},
 iara:{nome:'Iara',de:'Amazônia, Brasil',lenda:'A mãe-d’água penteia os cabelos à beira do rio e canta; quem escuta entra na água atrás dela.',anda:'rasteja',alt:1.02,
  e:[async c=>{const x=xLivre(c),y=chaoY(),p=c.obj('poca',tam*1.7,x,y+4,{frente:true});c.poe(x,y+tam*1.1);await p.mexe('sx0|sx1',500);for(let i=0;i<3;i++){c.fx('bola','#b3e5fc',2,{y:114,ang:-1.57,d:34,t:7});await c.esp(260)}c.fx('nota','#80cbc4',6,{y:120,ang:-1.57,d:90});await c.vai(x,y,1300,'ease-out');await c.t('cabelo','r-8|r8|r-5|r0',800);c.fala('Vem ver como a água está boa…')}],
  s:[async c=>{await aoChao(c);const p=c.obj('poca',tam*1.7,c.s.x,c.s.y+4,{frente:true});await p.mexe('sx0|sx1',400);c.fala('O rio é logo ali.',1000);await c.vai(c.s.x,c.s.y+tam*1.15,900,'ease-in');c.fx('gota','#4fc3f7',14,{y:110,g:50,ang:-1.57,d:80});await p.mexe('sx1|sx0',500);c.some()}],
  o:[async c=>{c.fala('♪ Ê, rio que leva, rio que traz… ♪',2600);for(let i=0;i<6;i++){c.fx('nota',['#80cbc4','#b2dfdb'],1,{x:16,y:80,ang:-1.1,d:90,ms:1700});await c.esp(330)}const v=vizinho(c,10);if(v&&v.id!=='guarda')interromper(v,async k=>{k.fala('Que voz…');k.f('olhos','s1|s1.3|s1.3|s1',2400);await aoChao(k);await k.anda(c.s.x+(k.s.x<c.s.x?-1:1)*tam*.7,.5);await k.esp(1200);k.fala('Hã? Como vim parar aqui?')});await c.esp(700)},
     async c=>{for(let i=0;i<4;i++){c.f('cabelo','r0|r3|r0',600);await c.t('bd','r0|r26|r0',620)}c.fala('Cem escovadas por noite.')},async c=>{await c.t('cauda','r0|r12|r-10|r0',900,{rep:2});c.fx('gota','#4fc3f7',8,{x:-30,y:10,d:50})}],
  r:[async c=>{c.f('cauda','r0|r-34|r14|r0',520);await c.esp(200);c.fx('gota','#4fc3f7',22,{y:20,ang:-1.57,d:110,g:80,t:12});c.fala('Tchibum!')},async c=>{c.fala('Bonito, você. Sabe nadar?');c.fx('cora','#ec407a',5,{y:90,ang:-1.57,d:50});await c.t('cab','r0|r-12|r10|r0',1100)}],
  g:async(c,g)=>{c.fala('♪ Vem, seu guarda… ♪');c.fx('nota','#80cbc4',8,{d:110});if(g&&!g.fim)interromper(g,async k=>{k.fala('Só vou olhar o rio…');await k.anda(c.s.x,.7);k.fala('Opa! Tenho uma live pra cuidar!')});await c.esp(2600);await ELENCO.iara.s[0](c)},
  falas:{ocio:['Escute… é o rio chamando.','Pente de ouro, cabelo de noite.'],solta:['Fora d’água não!'],doce:['Doce? Eu sou de água doce.']}},
 mapinguari:{nome:'Mapinguari',de:'Amazônia, Brasil',lenda:'Gigante peludo de um olho só e boca na barriga; o cheiro chega antes dele e o berro abre clareira.',alt:1.22,
  e:[async c=>{doLado(c);const x=xLivre(c);for(let i=0;i<4;i++){R.querySelectorAll('#obs-personagens .pers').forEach(e=>e.firstChild.animate([{translate:'0 0'},{translate:'0 -5px'},{translate:'0 0'}],{duration:260}));await c.anda(c.s.x+(x-c.s.x)/(4-i),.8);c.fx('bola','#8d6e63',5,{y:2,d:50})}c.f('boca','s1|s1.25|s1.2|s1',1500);c.fala('UUUUÔÔÔÔ!',1500);anel(c.s.x,c.s.y-c.s.h*.3,'#a5d6a7',tam*2,900);await c.esp(1500)},
     async c=>{const x=xLivre(c),y=chaoY(),a=c.obj('arvore',tam*1.3,x,y,{frente:true});c.poe(x,y);await a.mexe('sy0|sy1',400);await a.mexe('r0|r-4|r4|r0',400,{rep:2});await a.mexe('r0|r86',600,{e:'ease-in'});c.fx('folha',['#558b2f','#8bc34a'],16,{d:90});c.fala('Atalho.')}],
  s:[async c=>{await aoChao(c);c.fala('Volto pra mata fechada.');await c.anda(c.s.x<W()/2?-tam*1.4:W()+tam*1.4,.95);c.some()}],
  o:[async c=>{c.fala('Faz uma semana que não tomo banho. Ou um século.');for(let i=0;i<6;i++){c.fx('bola',['#9ccc65','#c5e1a5'],2,{y:70,d:80,t:14,fim:2.2,ms:1500});await c.esp(260)}const v=vizinho(c,5);if(v)interromper(v,async k=>{k.fala('Que cheiro é esse?!');await k.anda(k.s.x+(k.s.x<c.s.x?-1:1)*tam*2.5,2.4)})},
     async c=>{await c.t('boca','sy1|sy.3|sy1.15|sy.3|sy1',900,{rep:2});c.fala('A barriga está falando sozinha.')},async c=>{await c.t('olho','x0|x5|x-5|x0',1600);await c.t('olhos','sy1|sy.08|sy1',260)}],
  r:[async c=>{c.f('boca','s1|s1.5|s1.45|s1',1100);c.fala('NHAC!',800);await c.t('eu','s1|s1.2|s1',1000)},async c=>{c.fala('Umbigo? Isso aí é a boca!');await Rz.ri(c)}],
  g:async(c,g)=>{bafo(c,['#9ccc65','#c5e1a5'],16);if(g&&!g.fim)interromper(g,async k=>{k.fala('Cof, cof! Máscara, cadê a máscara?');await k.t('cab','r0|r-16|r12|r0',500,{rep:3})});await c.esp(1200);await ELENCO.mapinguari.s[0](c)},
  falas:{ocio:['Um olho, mas vê tudo.','Piso forte porque peso muito.'],solta:['Vai fazer buraco no chão!'],doce:['Direto pra barriga. Sem escala.']}},
 corposeco:{nome:'Corpo-seco',de:'Brasil',lenda:'Foi tão ruim em vida que nem a terra quis: fica encostado nas árvores, seco, esperando alguém passar.',anda:'arrasta',alt:1.04,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y+tam*1.1);c.fx('bola',['#795548','#a1887f'],8,{y:112,d:40});await c.vai(x,y,900,'steps(7)');c.fala('Até a terra me devolveu.');await c.arco(x+(rnd()<.5?-1:1)*tam*.6,y,tam*.5,460);c.fx('bola','#a1887f',8,{y:2,d:50})},
     async c=>{const x=xLivre(c),y=chaoY();c.obj('arvore',tam*1.25,x,y);c.poe(x+4,y);c.f('eu','o0|o0|o1',1800);await c.esp(1500);await c.t('olho','s0|s1.8|s1',500);await c.t('eu','x0|x2|x0',120,{rep:6});await c.anda(x+tam*1.2)}],
  s:[async c=>{await aoChao(c);c.fala('Virei pó.',900);for(let i=0;i<5;i++){c.fx('bola',['#a1887f','#8a6846','#6d5138'],6,{y:80-i*17,d:44,g:30});await c.t('eu',`sy${1-i*.17}|sy${.83-i*.17}`,240,{fica:1})}c.some()}],
  o:[async c=>{await c.t('galho','s1|s1.4|s1',900);c.fx('folha','#8bc34a',2,{x:16,y:62});c.fala('Olha, brotei!')},async c=>{c.fala('Tem creme hidratante?');await O.coca(c);c.fx('bola','#a1887f',6,{y:80,g:40})},async c=>{c.f('eu','r0|r3|r-3|r0',300,{rep:3});await c.t('cab','r0|r40|r40|r0',1500);c.fala('Estala tudo.')}],
  r:[async c=>{c.f('cab','y0|y20|y20|y0',1500);c.fala('Caiu de novo.');await c.t('be','r0|r-70|r-70|r0',1500)},async c=>{c.fala('Não encosta que esfarela!');c.fx('bola',['#a1887f','#8a6846'],14,{d:50,g:50});await c.t('eu','x0|x-2|x2|x0',90,{rep:7})}],
  g:async(c,g)=>{c.fala('Me finjo de árvore.');c.f('be','r0|r130',300,{fica:1});await c.t('bd','r0|r-130',300,{fica:1});await c.esp(2200);if(g&&!g.fim)g._t.fala||interromper(g,async k=>{k.olha(c.s.x);k.fala('Essa árvore estava aí?');await O.coca(k)});await c.esp(2400);c.some()},
  falas:{ocio:['Sede. Quatrocentos anos de sede.','Nem os cupins me querem.'],solta:['Leve como folha seca.'],doce:['Seco com doce seco.']}},
 loira:{nome:'Loira do Banheiro',de:'Escolas do Brasil',lenda:'Aparece no espelho do banheiro da escola para quem chama três vezes e dá descarga; traz algodão no nariz.',anda:'flutua',alt:1.03,
  e:[async c=>{const x=xLivre(c),y=chaoY(),m=c.obj('espelhowc',tam*.75,x,y-tam*.35);c.poe(x,y);c.f('eu','o0|o0',1900);await m.mexe('s0|s1',300);for(const n of ['Uma…','Duas…','TRÊS!']){c.fala(n,560);await c.esp(610)}anel(x,y-tam*.6,'#b2ebf2',tam);await c.t('eu','s.25,y-40,o0|s.6,y-30,o1|s1,y0,o1',800);m.tira(400);c.fala('Quem me chamou?')},
     async c=>{const x=xLivre(c),y=chaoY(),p=c.obj('portawc',tam*.95,x,y);c.poe(x,y);c.f('eu','o0|o0',900);await p.mexe('y40|y0',350);await p.mexe('sx1|sx.15',700,{parte:'porta'});await c.t('eu','o0,s.8|o1,s1',400);await c.anda(x+(rnd()<.5?-1:1)*tam*1.2);c.fala('Tem gente? Agora tem.')}],
  s:[async c=>{await aoChao(c);c.fala('Dá a descarga que eu vou.',1300);await c.esp(1100);const r=c.obj('redemoinho',tam*.9,c.s.x,c.s.y,{frente:true});r.mexe('s1|s.7|s0',1300);c.fx('gota','#4fc3f7',16,{y:20,d:70});await c.t('eu','r0,s1|r1080,s.05',1200,{fica:1,e:'ease-in'});c.some()}],
  o:[async c=>{c.fala('Aluno fora de sala, hein?');await c.t('bd','r0|r-95|r-85|r-95|r0',1100)},async c=>{await piscar(c,4);c.fala('A luz daqui sempre falha.')},async c=>{const a=c.obj('algodao',tam*.14,c.s.x,c.s.y-c.s.h*.6,{frente:true});await a.mexe('y0|y-30,x14|y60,x24',900);c.fala('Ops, meu algodão.');await c.t('corpo','r0|r38|r38|r0',900)}],
  r:[async c=>{c.f('cabelo','sx1|sx1.25|sx1',900);c.f('boca','s1|s2.6|s2.4|s1',900);c.fala('NÃO CORRE NO CORREDOR!',1300);await c.t('eu','s1|s1.4|s1.35|s1',1000)},async c=>{c.fala('Você me chamou três vezes.');for(let i=0;i<3;i++){anel(c.s.x,c.s.y-c.s.h*.6,'#b2ebf2',tam*.8,600);await c.esp(420)}}],
  g:async(c,g)=>{c.fala('Tem autorização pra estar no corredor?');if(g&&!g.fim)interromper(g,async k=>{k.fala('Eu… vou pra sala, tia.');await k.t('corpo','y0|y5|y0',800);await S.lado(k)});await c.esp(2400);await ELENCO.loira.s[0](c)},
  falas:{ocio:['O recreio acabou em 1978.','Banheiro do fundo, terceira porta.'],solta:['Aqui não é aula de educação física!'],doce:['Merenda!']}},
 ceifador:{nome:'Ceifador',de:'Europa',lenda:'De manto e foice, chega na hora marcada, nem um minuto antes.',anda:'flutua',alt:1.14,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);const a=c.obj('ampulheta',tam*.4,x+tam*.6,y);await a.mexe('s0|s1',300);c.f('eu','o0|o0',1500);await a.mexe('r0|r180',900);c.fx('bola',['#263238','#37474f'],18,{y:30,d:60,t:20,fim:2});await c.t('eu','o0,s1.2|o1,s1',900);c.fala('Pontual. Como sempre.')},
     async c=>{doLado(c);c.fala('Com licença, com licença…');await c.anda(xLivre(c),.8);await c.t('foice','r0|r-10|r0',600)}],
  s:[async c=>{c.fala('Tenho outro compromisso.',1200);await c.esp(900);await c.t('foice','r0|r-70|r10',500);anel(c.s.x,c.s.y-c.s.h*.5,'#80d8ff',tam*1.3);await c.t('eu','sx1,o1|sx.04,o1|sx.04,o0',700,{fica:1});c.some()}],
  o:[async c=>{c.fala('Deixa eu ver a agenda…');const l=c.obj('livro',tam*.45,c.s.x+c.s.dir*tam*.4,c.s.y-c.s.h*.42,{frente:true});await c.t('cab','r0|r14|r14|r0',1800);c.fala('Você, não. Hoje não.');l.tira()},async c=>{for(let i=0;i<3;i++){c.fx('folha','#aed581',4,{x:26,y:6,g:20});await c.t('foice','r0|r-16|r6|r0',620)}c.fala('Também faço jardim.')},async c=>{const v=vizinho(c,8);if(!v||v.id==='guarda')return O.olha(c);c.olha(v.s.x);c.fala('Você… já não passou por mim?');interromper(v,async k=>{k.olha(c.s.x);await tremer(k);k.fala('Já fui, já fui!')});await c.esp(1800)}],
  r:[async c=>{c.fala('Calma, é só visita.');await c.t('bd','r0|r-40|r-20|r-40|r0',1200)},async c=>{c.f('olho','s1|s2|s1',800);c.f('boca','y0|y3|y0',160,{rep:5});c.fala('Há. Há. Há.');await c.t('eu','y0|y-3|y0',180,{rep:5})}],
  g:async(c,g)=>{c.fala('Colega de turno da noite.');await c.t('cab','r0|r14|r0',800);if(g&&!g.fim)interromper(g,async k=>{k.fala('N-não é a minha hora, é?');await tremer(k)});await c.esp(1500);c.fala('Só vim ver a live.');await c.esp(1300);await ELENCO.ceifador.s[0](c)},
  falas:{ocio:['O tempo está do meu lado.','Ninguém me convida pra festa.'],solta:['Isso é inédito.'],doce:['Doce mata. Eu sei.']}},
 krampus:{nome:'Krampus',t:'ambos',trav:1,de:'Alpes: Áustria, Baviera',lenda:'O companheiro chifrudo de São Nicolau: na noite de 5 de dezembro sacode correntes e varas atrás de quem se comportou mal.',alt:1.12,
  e:[async c=>{doLado(c);c.fala('Clang! Clang!',1000);await c.anda(xLivre(c),1.3);c.f('varas','r0|r-20|r16|r0',300,{rep:3});await c.t('lingua','sy1|sy1.7|sy1',500,{rep:2});c.fala('Quem foi malcriado este ano?')},
     async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);c.fx('fogo',['#ff5722','#ffca28'],20,{y:6,ang:-1.57,d:90,t:15});await c.t('eu','y60,s.6,o0|y-14,s1.1,o1|y0,s1',650);c.fx('bola','#424242',10,{t:18,d:60,fim:2})}],
  s:[async c=>{await aoChao(c);const v=vizinho(c,7);if(v&&v.id!=='guarda'&&!v.d.voa){c.fala('Você vai na cesta!');await c.anda(v.s.x-(v.s.x>c.s.x?1:-1)*tam*.5,2);interromper(v,async k=>{k.fala('Eu me comportei!');await k.arco(c.s.x-c.s.dir*tam*.3,c.s.y-c.s.h*.4,tam*.7,500);await k.t('eu','s1|s.15,o0',260,{fica:1});k.some()});await c.esp(800)}else c.fala('Ano que vem eu volto.');await c.anda(c.s.x<W()/2?-tam*1.3:W()+tam*1.3,1.5);c.some()}],
  o:[async c=>{const l=c.obj('livro',tam*.45,c.s.x+c.s.dir*tam*.45,c.s.y-c.s.h*.4,{frente:true});c.fala('Lista dos malcriados: página 847…');await c.t('cab','r0|r12|r-4|r12|r0',2000);l.tira()},async c=>{await c.t('varas','r0|r-40|r14|r-40|r14|r0',900);c.fx('raio','#ffca28',4,{x:36,y:60})},async c=>{await c.t('cauda','r0|r16|r-14|r0',600,{rep:3});c.f('lingua','sy1|sy1.5|sy1',500)}],
  r:[async c=>{c.fala('Vara ou carvão? Escolhe.');for(let i=0;i<3;i++){c.fx('bola','#212121',2,{x:26,y:40,g:60});await c.esp(260)}},async c=>{c.f('lingua','sy1|sy2|sy1.9|sy1',1000);c.fala('Bléééé!',1000);await c.t('eu','s1|s1.25|s1',1000)}],
  g:async(c,g)=>{c.fala('Esse aí está na lista dos bons. Que tédio.');await c.t('cab','r0|r-14|r12|r0',900);await c.esp(700);await S.lado(c)},
  falas:{chega:['Adiantei o expediente.'],ocio:['Dezembro é meu mês.','O velho dá presente, eu dou lição.'],solta:['Isso vai pra lista!'],doce:['Suborno? Anotado.']}},
 medusa:{nome:'Medusa',de:'Grécia',lenda:'Tem cobras no lugar dos cabelos e transforma em pedra quem cruza o seu olhar.',alt:1.08,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.obj('pilar',tam*.6,x,y);c.poe(x,y+tam);for(let i=0;i<2;i++){c.f('cobras','r-6|r6|r-6',500);await c.vai(x,y+tam*(.72-i*.1),420)}await c.vai(x,y-tam*.5,600);await c.arco(x+(rnd()<.5?-1:1)*tam*.9,y,tam*.2,450);c.fala('Olhe para mim. Só um pouquinho.')},async c=>{doLado(c);c.f('cobras','r-5|r5|r-5',500,{rep:8});await c.anda(xLivre(c),1.3);c.fala('Tsss… trouxe as meninas.')}],
  s:[async c=>{const m=c.obj('espelho',tam*.6,c.s.x+c.s.dir*tam*.7,c.s.y);await m.mexe('s0|s1',300);c.fala('Que penteado lindo o meu… ai, não!',1500);await c.esp(1200);c.el.classList.add('pedra');await c.esp(1500);c.fx('bola',['#9e9e9e','#cfd8dc'],22,{d:80,g:60});await c.t('eu','o1|o0',200,{fica:1});c.some()},async c=>{c.fala('Vou ao salão. São sete cortes.');await c.anda(c.s.x<W()/2?-tam*1.2:W()+tam*1.2);c.some()}],
  o:[async c=>{const v=vizinho(c,9);if(!v||v.id==='guarda')return ELENCO.medusa.o[1](c);c.olha(v.s.x);c.fala('Ei, você aí.');c.f('olhos','s1|s1.5|s1.5|s1',1100);await c.esp(500);interromper(v,petrificar);await c.esp(1200);c.fala('Mais um pro jardim.')},async c=>{c.fala('Quietas, meninas!');c.f('cobras','r-9|r9|r-9',260,{rep:6});await c.t('bd','r0|r-140|r-120|r-140|r0',1500);c.fala('Tsss!',700)}],
  r:[async c=>{c.fala('Você piscou primeiro.');anel(c.s.x,c.s.y-c.s.h*.65,'#ffeb3b',tam*1.6,800);await c.t('olhos','s1|s1.6|s1.6|s1',1100)},async c=>{c.f('cobras','s1|s1.22|s1',340,{rep:4});c.fala('TSSSSSS!',1100);await c.t('eu','r0|r-4|r4|r0',260,{rep:4})}],
  g:async(c,g)=>{c.fala('Boa noite, seu guarda.');await c.t('olhos','s1|s1.6|s1',800);if(g&&!g.fim)interromper(g,petrificar);await c.esp(2200);await ELENCO.medusa.s[1](c)},
  falas:{ocio:['Tenho um jardim de estátuas ótimo.','Xampu? Sete frascos.'],solta:['As meninas enjoam!'],doce:['Dividam, meninas.']}},
 kelpie:{nome:'Kelpie',de:'Escócia',lenda:'Cavalo-d’água de crina molhada que se oferece como montaria e mergulha no lago com quem sobe.',anda:'trote',alt:1.08,
  e:[async c=>{const x=xLivre(c),y=chaoY(),p=c.obj('onda',tam*2,x,y,{frente:true});c.poe(x,H()+tam);p.mexe('x0|x12|x-12|x0',1800);await c.arco(x+tam*.6,y,tam*.9,900);c.fx('gota','#4fc3f7',18,{y:20,d:90,g:60});p.tira(600);c.f('cabelo','r0|r14|r-12|r0',400,{rep:2});await c.t('eu','x0|x-4|x4|x0',160,{rep:4})}],
  s:[async c=>{await aoChao(c);const d=c.s.x<W()/2?-1:1,p=c.obj('poca',tam*2,c.s.x+d*tam*1.5,c.s.y+4,{frente:true});await p.mexe('sx0|sx1',400);await c.anda(c.s.x+d*tam*.6,1);await c.arco(c.s.x+d*tam,H()+tam*1.1,tam*.8,760);c.fx('gota','#4fc3f7',18,{y:110,ang:-1.57,d:110,g:70});c.some()}],
  o:[async c=>{const v=vizinho(c,8);if(!v||v.id==='guarda'||v.d.alt>1.1)return ELENCO.kelpie.o[1](c);await aoChao(c);c.fala('Quer carona?');await c.anda(v.s.x+(c.s.x<v.s.x?-1:1)*tam*.8,.8);interromper(v,async k=>{k.fala('Oba, cavalinho!');await k.arco(c.s.x,c.s.y-c.s.h*.42,tam*.5,500);for(let i=0;i<24&&!c.m.fim;i++){k.poe(c.s.x,c.s.y-c.s.h*.42);await k.esp(80)}k.fala('Está molhado!');await k.arco(c.s.x-c.s.dir*tam,chaoY(),tam*.6,500)});await c.esp(1100);await O.pulinho(c)},async c=>{await c.t('cab','r0|r26|r24|r0',1300);c.fala('Água fresca não falta.')},async c=>{for(let i=0;i<3;i++){c.fx('gota','#4fc3f7',3,{y:40,g:40});await c.t('rabo','r0|r18|r-8|r0',500)}}],
  r:[async c=>{c.fala('Sobe! Prometo que não mergulho.');await c.t('eu','r0|r-24|r-20|r0',900)},async c=>{c.f('cabelo','r0|r30|r-26|r0',240,{rep:4});c.fx('gota','#81d4fa',24,{y:70,d:100,g:40});await c.t('cab','r0|r-14|r14|r0',240,{rep:4})}],
  g:async(c,g)=>{c.fala('Montaria oficial, seu guarda?');if(g&&!g.fim)interromper(g,async k=>{k.fala('Seus cascos estão pingando. Eu li sobre você.');await k.t('cab','r0|r-12|r12|r0',900)});await c.esp(2000);await ELENCO.kelpie.s[0](c)},
  falas:{ocio:['O lago é fundo, mas a vista é ótima.','Crina seca? Nunca tive.'],solta:['Cavalo-marinho voador!'],doce:['Torrão de açúcar? Derreteu.']}},
 nuckelavee:{nome:'Nuckelavee',de:'Ilhas Órcades, Escócia',lenda:'Cavaleiro e cavalo num corpo só, sem pele; sai do mar com bafo que murcha plantações e foge de água doce.',anda:'trote',alt:1.2,
  e:[async c=>{doLado(c);c.fx('bola',['#78909c','#b0bec5'],12,{d:90,t:22,fim:2});await c.anda(xLivre(c),1.1);c.f('torso','r0|r-14|r0',900);c.fala('Hhhhhaaa…',1300);bafo(c,['#90a4ae','#8d9a4a'],14);await c.t('boca2','s1|s1.8|s1',900)}],
  s:[async c=>{await aoChao(c);c.fx('gota','#4fc3f7',12,{y:120,g:80,d:60});c.fala('Chuva? Água DOCE?! Não!',1400);await c.t('eu','r0|r-18|r0',420,{rep:2});await c.anda(c.s.x<W()/2?-tam*1.4:W()+tam*1.4,2.2);c.some()}],
  o:[async c=>{const f=c.obj('flor',tam*.22,c.s.x+c.s.dir*tam*.95,c.s.y);await f.mexe('sy0|sy1',400);bafo(c,['#90a4ae','#8d9a4a'],12);await c.esp(500);await f.mexe('r0,sy1|r80,sy.7',900);c.fala('Eu só queria cheirar.')},async c=>{c.f('torso','r0|r-10|r0',700);await c.t('cab','r0|r-20|r20|r0',1200);c.fala('Quem dirige: eu ou eu?')}],
  r:[async c=>{c.f('be','r0|r100|r90|r0',900);c.f('bd','r0|r-100|r-90|r0',900);c.f('boca','s1|s1.6|s1',900);c.fala('RAAAAH!',900);await c.t('eu','r0|r-12|r0',900)},async c=>{c.fala('Sem pele, tudo faz cócegas.');await Rz.ri(c)}],
  g:async(c,g)=>{if(g&&!g.fim)interromper(g,async k=>{k.fala('Tenho uma garrafinha d’água!');k.fx('gota','#4fc3f7',12,{x:26,y:50,d:90,ang:k.s.dir>0?0:Math.PI});await k.esp(900)});await c.esp(900);await ELENCO.nuckelavee.s[0](c)},
  falas:{ocio:['O mar me cuspiu.','Duas cabeças, nenhuma ideia boa.'],solta:['Quatro patas pra cair em pé!'],doce:['Doce como água doce? Dispenso!']}},
 tengu:{nome:'Tengu',trav:1,de:'Japão',lenda:'Mestre das montanhas, de nariz comprido e asas de corvo; o leque dele levanta vendavais.',anda:'passo',voa:1,alt:1.06,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(rnd()<.5?-tam:W()+tam,H()*.2);c.olha(x);c.f('asae','r0|r24|r0',240,{rep:8});c.f('asad','r0|r-24|r0',240,{rep:8});await c.caminho([[x,H()*.35],[x,y]],1700,'ease-in-out');tornado(c,['#212121','#43a047'],500);c.fala('A montanha desceu até você.')}],
  s:[async c=>{c.fala('Vento, me leve!',900);await c.t('leque','r0|r-60|r40|r0',600);tornado(c,['#212121','#81c784'],1200);c.f('asae','r0|r24|r0',200,{rep:8});c.f('asad','r0|r-24|r0',200,{rep:8});await c.caminho([[c.s.x+tam,c.s.y-tam*1.5],[c.s.x-tam,-tam]],1500,'ease-in');c.some()}],
  o:[async c=>{await c.t('leque','r0|r-70|r50|r0',700);c.fala('Vendaval!');c.fx('folha',['#81c784','#c5e1a5'],14,{x:30,y:60,ang:c.s.dir>0?-.1:Math.PI+.1,d:220,ms:1300});for(const v of atores)if(v!==c.m&&v.id!=='guarda'&&!v.preso&&(v.s.x-c.s.x)*c.s.dir>0&&Math.abs(v.s.x-c.s.x)<tam*4)interromper(v,async k=>{k.fala('Uooou!',900);k.f('eu','r0|r360',700);await k.arco(Math.max(tam,Math.min(W()-tam,k.s.x+c.s.dir*tam*2)),k.s.y,tam*.6,700)})},async c=>{c.fala('Disciplina!');for(let i=0;i<4;i++){c.f(i%2?'pd':'pe','r0|r-70|r0',360);await c.t(i%2?'bd':'be','r0|r-80|r0',380)}},async c=>{await c.t('nariz','sx1|sx1.6|sx1.5|sx1',1100);c.fala('Cresce quando me gabo. Sou o melhor!')}],
  r:[async c=>{c.fala('Aperte o seu, não o meu!');await c.t('nariz','sx1|sx.5|sx1.9|sx1',800)},async c=>{c.f('asae','r0|r24|r0',220,{rep:5});c.f('asad','r0|r-24|r0',220,{rep:5});c.fx('folha','#212121',8,{d:70});await c.arco(c.s.x,c.s.y,tam*.8,1100)}],
  g:async(c,g)=>{c.fala('Sua postura está errada, guarda.');if(g&&!g.fim)interromper(g,async k=>{k.fala('Assim, mestre?');await k.t('pd','r0|r-60|r-60|r0',1600);await k.t('eu','r0|r12|r-8|r0',500)});await c.esp(2400);await ELENCO.tengu.s[0](c)},
  falas:{ocio:['O orgulho tem nariz comprido.','Já ensinei espada a um general.'],solta:['Eu tenho asas, sabia?'],doce:['Bolinho de arroz seria melhor.']}},
 leprechaun:{nome:'Leprechaun',trav:1,de:'Irlanda',lenda:'Sapateiro das fadas que guarda o pote de ouro no fim do arco-íris; se você piscar, ele some.',alt:.78,
  e:[async c=>{const x=xLivre(c),y=chaoY(),a=c.obj('arcoiris',tam*3.4,x-tam*1.4,y);c.poe(x-tam*2.8,y);c.f('eu','o0|o0',600);await a.mexe('s0|s1',500);const ps=[];for(let i=1;i<=10;i++){const k=Math.PI*(1-i/10);ps.push([x-tam*1.4+Math.cos(k)*tam*1.45,y-Math.sin(k)*tam*1.6])}c.f('eu','r-30|r30',1200);await c.caminho(ps,1200);const p=c.obj('pote',tam*.5,x+tam*.55,y);await p.mexe('s0|s1.1|s1',300);c.fala('Fim do arco-íris! E é tudo meu.');a.tira(900);await c.esp(1200)},
     async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);c.fx('estrela',['#ffca28','#66bb6a'],14,{d:60});await c.t('eu','s0,r-180|s1.1,r10|s1,r0',500);c.fala('Sorte a sua!')}],
  s:[async c=>{c.fala('Olha ali um trevo de cinco folhas!',1300);await c.t('bd','r0|r-90|r-90|r0',1100);c.fx('estrela','#ffca28',12,{d:50});await c.t('eu','s1|s0',120,{fica:1});c.some()},async c=>{await aoChao(c);const p=c.obj('pote',tam*.55,c.s.x+c.s.dir*tam*.5,c.s.y,{frente:true});await p.mexe('s0|s1',300);await c.arco(c.s.x+c.s.dir*tam*.5,c.s.y-4,tam*.6,500);c.f('eu','s1|s.2,o0',250,{fica:1});c.fx('estrela','#ffca28',8,{d:50});await p.mexe('s1|s1.15|s0',400);c.some()}],
  o:[async c=>{const p=c.obj('pote',tam*.5,c.s.x+c.s.dir*tam*.6,c.s.y);await p.mexe('s0|s1',300);for(const n of ['Uma, duas, três…','…quatrocentas e doze…','Perdi a conta!']){c.fx('bola','#ffca28',2,{x:34,y:30,ang:-1.57,d:30});c.fala(n,900);await c.esp(950)}for(const v of atores)if(v.id==='dullahan'&&!v.fim)interromper(v,async k=>{k.fala('OURO NÃO!',1000);await S.foge(k)})},async c=>{c.fala('Toc, toc, toc. Sola nova.');const m=c.obj('geta',tam*.25,c.s.x+c.s.dir*tam*.35,c.s.y);await c.t('bd','r0|r-50|r-10|r-50|r-10|r-50|r0',1500);m.tira()},async c=>{for(let i=0;i<4;i++){c.f('pe','r0|r-50|r0',260);c.fx('nota','#66bb6a',1,{y:90});await c.t('pd','r0|r50|r0',300)}c.f('chapeu','y0|y-10|y0',400)}],
  r:[async c=>{c.fala('Me pegou! Três desejos… um, dois, três, acabou!');await c.t('chapeu','y0|y-18,r20|y0',500,{rep:3})},async c=>{const x=c.s.x,y=c.s.y;for(let i=0;i<3;i++){await c.t('eu','s1|s0',110,{fica:1});c.fx('estrela','#ffca28',5);c.poe(Math.max(tam,Math.min(W()-tam,x+entre(-2.4,2.4)*tam)),y);await c.t('eu','s0|s1',140,{fica:1});await c.esp(260)}c.fala('Piscou, perdeu!')}],
  g:async(c,g)=>{c.fala('Uma moeda pra não me ver?');c.fx('bola','#ffca28',3,{x:20,y:60,ang:-1,d:50});if(g&&!g.fim)interromper(g,async k=>{k.fala('Guarda não aceita moeda. É de chocolate?');await k.t('bd','r0|r-90|r0',700)});await c.esp(2300);await ELENCO.leprechaun.s[0](c)},
  falas:{ocio:['Banco? Confio no arco-íris.','Só faço o pé esquerdo.'],solta:['Sorte que sou leve!'],doce:['Moeda de chocolate? Fraude!']}},
 pegrande:{nome:'Pé-grande',de:'Estados Unidos e Canadá',lenda:'O gigante peludo das florestas do norte, que só aparece em foto tremida.',alt:1.24,
  e:[async c=>{const y=chaoY(),d=rnd()<.5?1:-1,x=xLivre(c);for(let i=5;i>=0;i--){const p=c.obj('pegada',tam*.36,x-d*i*tam*.55,y-(i%2)*8);p.mexe(`sx${d},o0|sx${d},o.9`,150);await c.esp(230)}c.poe(d>0?-tam:W()+tam,y);await c.anda(x,1.1);c.fala('Shhh. Ninguém me viu.')},async c=>{const x=xLivre(c),y=chaoY(),m=c.obj('moita',tam*1.4,x,y,{frente:true});c.poe(x,y+tam*.9);await m.mexe('r0|r-3|r3|r0',500,{rep:2});await c.vai(x,y+tam*.35,500);await c.t('cab','r0|r-10|r10|r0',1100);await c.vai(x,y,400)}],
  s:[async c=>{await aoChao(c);const d=c.s.x<W()/2?-1:1;await c.anda(c.s.x+d*tam,.8);c.fala('(a famosa olhadinha pra trás)',1500);await c.t('cab','sx1|sx-1|sx-1|sx1',1300);await c.anda(d<0?-tam*1.4:W()+tam*1.4,1);c.some()}],
  o:[async c=>{c.fala('Não sou desfocado. A foto é que é ruim.');await O.coca(c)},async c=>{c.f('pe','r0|r-50|r-50|r0',1500);c.fala('Calço 72.');await c.esp(1500)},async c=>{const a=c.obj('arvore',tam*1.2,c.s.x-c.s.dir*tam*.35,c.s.y);await a.mexe('s0|s1',300);await c.t('eu','y0|y-5|y0',420,{rep:5});c.fala('Aaah, aí mesmo.')}],
  r:[async c=>{const f=c.obj('foto',tam*.4,c.s.x+tam*.7,c.s.y-tam*.2,{frente:true});anel(c.s.x,c.s.y-c.s.h*.5,'#fff',tam*1.4,300);await f.mexe('s0,r-20|s1.1,r8|s1,r4',400);c.fala('Saiu tremida. De novo.');await c.esp(1700)},async c=>{c.fala('Sem fotos, por favor.');await c.t('bd','r0|r-150|r-150|r0',1300)}],
  g:async(c,g)=>{if(g&&!g.fim)interromper(g,async k=>{k.fala('É ELE! Parado aí, a foto!');const m=k.obj('camera',tam*.34,k.s.x+k.s.dir*tam*.35,k.s.y-k.s.h*.5,{frente:true});for(let i=0;i<3;i++){anel(m.offsetLeft+10,m.offsetTop+8,'#fff',tam,260);await k.esp(420)}const f=k.obj('foto',tam*.42,k.s.x+k.s.dir*tam*.5,k.s.y-k.s.h*.4,{frente:true});await f.mexe('s0|s1',300);k.fala('Só mancha! Todo ano é isso!');await k.esp(1600)});await c.t('eu','x0|x-4|x4|x0',120,{rep:6});await ELENCO.pegrande.s[0](c)},
  falas:{ocio:['Prefiro perfil baixo.','O primo Yeti manda lembranças.'],solta:['Quem me levantou? Que braço!'],doce:['Troco por uma foto apagada.']}},
 gatopreto:{nome:'Gato preto',trav:1,de:'Europa e Américas',lenda:'Companheiro das bruxas; dizem que dá azar, ele diz que dá sono.',anda:'passo',alt:.68,
  e:[async c=>{const l=poleiros().filter(p=>p.alto);if(!l.length){doLado(c);return c.anda(xLivre(c),1.1)}const p=sorteia(l);c.poe(p.x<W()/2?-tam:W()+tam,chaoY());c.olha(p.x);await c.anda(p.x-(p.x<W()/2?1:-1)*tam*.7,1.5);await c.t('eu','sy1|sy.7|sy1.1',500);await c.arco(p.x,p.y,tam*.5,560);c.s.pol=p;c.fala('Miau.',900);await c.t('rabo','r0|r14|r-10|r0',900)},async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);await c.t('eu','o0|o0',300);for(const e of c.el.querySelectorAll('.p-olhos'))e.animate([{opacity:0},{opacity:1}],{duration:500});await c.t('corpo','o0|o1',900);c.fala('Mrrr?',900)}],
  s:[async c=>{await aoChao(c);c.fala('Passei na sua frente. Azar o seu.');await c.anda(c.s.x<W()/2?W()+tam:-tam,1.7);c.some()}],
  o:[async c=>{c.fala('Zzz… mrrr…',2400);c.f('olhos','sy1|sy.1|sy.1|sy1',4200);c.f('pe','y0|y-12|y-12|y0',4200);c.f('pd','y0|y-12|y-12|y0',4200);c.f('eu','y0|y14|y14|y0',4200);for(let i=0;i<4;i++){c.fx('zz','#b39ddb',1,{x:20,y:70,ang:-1.1,d:50,ms:1500});await c.t('rabo','r0|r8|r0',1000)}},
     async c=>{c.fala('(encarando o cursor)',1000);const f=performance.now()+3600;while(performance.now()<f){c.olha(mouse.x);await c.t('cab','r0|r-5|r0',300)}await aoChao(c);const x=Math.max(tam,Math.min(W()-tam,mouse.x));if(Math.abs(x-c.s.x)<tam*5)await c.arco(x,c.s.y,tam*.7,560);c.fala('Quase!',700)},
     async c=>{for(let i=0;i<4;i++)await c.t('pd','r0|r-70|r-50|r0',340);c.fala('Lambida em dia.')},async c=>{const v=vizinho(c,8);if(!v)return O.passeia(c);await aoChao(c);await c.anda(v.s.x-tam*.3,1);c.fx('cora','#f48fb1',3,{y:70,ang:-1.57,d:40});await c.anda(v.s.x+tam*.3,.6);interromper(v,async k=>{k.fala('Ele gostou de mim!');await O.pulinho(k)})}],
  r:[async c=>{c.f('rabo','s1|s1.5|s1.5|s1',1100);c.f('corpo','sy1|sy1.25|sy1.25|sy1',1100);c.fala('FSSSSS!',900);await c.arco(c.s.x-c.s.dir*tam*.4,c.s.y,tam*.8,520);await c.esp(500)},async c=>{c.fx('cora','#f48fb1',6,{y:80,ang:-1.57,d:50});c.fala('Purrrrr…',1500);await c.t('eu','x0|x-1|x1|x0',80,{rep:16})}],
  g:async(c,g)=>{c.fala('Miau?',800);if(g&&!g.fim)interromper(g,async k=>{k.fala('Você pode ficar, bichano.');await k.t('corpo','r0|r30|r30|r0',1400);k.fx('cora','#f48fb1',5,{y:40})});await c.anda((g?g.s.x:c.s.x)+tam*.4,1);await c.t('rabo','r0|r16|r-12|r0',500,{rep:4})},
  falas:{ocio:['Miau.','Esse cartão é meu.'],solta:['Sempre de pé.'],doce:['Não é sachê.']}},
 corvo:{nome:'Corvo',trav:1,de:'Europa e América do Norte',lenda:'Mensageiro agourento que guarda segredos e tudo o que brilha.',anda:'pulo',voa:1,alt:.56,
  e:[async c=>{const l=poleiros().filter(p=>p.alto),p=l.length?sorteia(l):{x:xLivre(c),y:chaoY()};c.poe(rnd()<.5?-tam:W()+tam,H()*.12);c.olha(p.x);c.el.classList.add('a-voa');c.f('asae','r0|r-50|r10|r0',260,{rep:7});await c.caminho([[(c.s.x+p.x)/2,H()*.25],[p.x,p.y-tam*.4],[p.x,p.y]],1800,'ease-in-out');if(p.e)c.s.pol=p;c.fx('folha','#1d1d2b',5);c.fala('CRÁ!',800)}],
  s:[async c=>{c.fala('Crá. Já vi o bastante.');c.f('asae','r0|r-50|r10|r0',240,{rep:8});c.fx('folha','#1d1d2b',4);await S.voando(c)}],
  o:[async c=>{const f=performance.now()+4200;while(performance.now()<f){c.olha(mouse.x);await c.t('cab','r0|r-14|r8|r0',420)}c.fala('Estou de olho no seu mouse.')},async c=>{const m=c.obj('algodao',tam*.12,c.s.x+c.s.dir*tam*.35,c.s.y,{frente:true});m.style.filter='sepia(1) saturate(9)';c.fala('Brilha! É meu!');await c.t('cab','r0|r40|r40|r0',800);await m.mexe('y0|y-30,o0',300)},async c=>{for(let i=0;i<4;i++){await c.t('boca','r0|r16|r0',200);await c.t('cab','r0|r20|r0',220)}c.fala('Toc, toc, toc.')}],
  r:[async c=>{c.f('asae','r0|r-60|r10|r0',240,{rep:4});c.fx('folha','#1d1d2b',9,{d:70});c.fala('CRÁ! CRÁ!',900);await c.arco(c.s.x+entre(-1,1)*tam,c.s.y,tam*.8,900)},async c=>{c.fala('Sei o que você fez no verão. Nada.');await c.t('cab','r0|r-30|r-30|r0',1300)}],
  g:async(c,g)=>{if(!g||g.fim)return S.voando(c);c.f('asae','r0|r-50|r10|r0',240,{rep:9});await c.vai(g.s.x+tam*.3,g.s.y-g.s.h*.78,900);interromper(g,async k=>{k.fala('Virei poleiro?');await k.t('cab','r0|r10|r-6|r0',1200)});c.fala('Crá. Vista boa.');await c.esp(2000);await ELENCO.corvo.s[0](c)},
  falas:{ocio:['Crá.','Sei de um segredo. Vários.'],solta:['Sei voar, obrigado.'],doce:['Embrulho brilhante! Fico com ele.']}},
 krasue:{nome:'Krasue',de:'Tailândia e Sudeste Asiático',lenda:'De dia, uma mulher comum; de noite a cabeça se solta e sai flutuando, com as entranhas brilhando.',anda:'flutua',voa:1,alt:1.06,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,H()+tam);c.f('brilho','s.6|s1.5|s.6',900,{rep:3});await c.vai(x,y-tam*.7,1500,'ease-out');await c.t('cab','r0|r-16|r16|r0',800);c.fala('Deixei o corpo em casa.')},async c=>{c.poe(rnd()<.5?-tam:W()+tam,H()*.6);const x=xLivre(c);c.olha(x);c.f('visceras','r10|r-10|r10',500,{rep:5});await c.caminho([[(c.s.x+x)/2,H()*.45],[x,chaoY()-tam*.3]],2300,'ease-in-out')}],
  s:[async c=>{c.fala('Já vai clarear! Cadê meu corpo?',1400);c.f('visceras','r12|r-12|r12',300,{rep:6});const x=c.s.x;await c.vai(x-tam,c.s.y,400);await c.vai(x+tam,c.s.y,600);await S.voando(c)}],
  o:[async c=>{for(let i=0;i<3;i++){c.fx('bola',['#ff6f61','#ffca80'],3,{y:20,d:40});await c.t('brilho','s1|s1.6|s1',700)}c.fala('Luz ambiente própria.')},async c=>{const y=c.s.y;c.f('visceras','r8|r-8|r8',500,{rep:5});await c.caminho([[c.s.x+tam*.6,y-tam*.5],[c.s.x+tam*1.2,y],[c.s.x+tam*.6,y+4],[c.s.x,y]].map(([a,b])=>[a,Math.min(b,H())]),2400);c.fala('Estou com um frio na barriga.')}],
  r:[async c=>{c.f('visceras','sy1|sy.4|sy1.2|sy1',700);c.fala('Não pisa, não puxa!');await c.t('eu','y0|y-20|y0',700)},async c=>{c.f('boca','s1|s2|s1.9|s1',900);c.fala('Haaaa!',900);await c.t('cab','s1|s1.35|s1.3|s1',900)}],
  g:async(c,g)=>{c.fala('Viu um corpo por aí? Uns 1,60 m.');if(g&&!g.fim)interromper(g,desmaiar);await c.esp(1800);await ELENCO.krasue.s[0](c)},
  falas:{ocio:['Perdi a cabeça. Ou o resto.','Espinhos no quintal? Que falta de educação.'],solta:['Sem corpo, sem peso.'],doce:['Vai direto… pra onde mesmo?']}},
 holandes:{nome:'Holandês Voador',de:'Mares do Sul, lenda holandesa',lenda:'O capitão que jurou dobrar o Cabo da Boa Esperança nem que levasse a eternidade; o navio nunca mais atracou.',alt:1.1,
  e:[async c=>{const y=chaoY(),x=Math.max(tam*1.6,Math.min(W()-tam*1.6,xLivre(c))),d=rnd()<.5?1:-1,n=c.obj('navio',tam*2.3,x,y,{frente:true});c.poe(x,y);c.f('eu','o0|o0',2900);n.mexe(`x${-d*420},y-90,r-6,sx${d},o0|x${-d*200},y-30,r5,sx${d},o.9|x0,y-10,r-3,sx${d},o.9|x0,y0,r0,sx${d},o.9`,2600);for(let i=0;i<8;i++){c.fx('bola',['#a9c7b4','#78909c'],2,{y:10,d:90,t:22,fim:2.2,ms:1600});await c.esp(320)}c.f('eu','o1|o1',50);await c.arco(x+d*tam*1.1,y,tam*.9,700);c.fala('Terra! …Ah, é só um monitor.');n.tira(1300);await c.esp(900)},
     async c=>{doLado(c);c.f('lanterna','r-14|r14|r-14',900,{rep:4});await c.anda(xLivre(c),.8);await c.t('bd','r0|r-30|r-30|r0',900);c.fala('Que mar é este?')}],
  s:[async c=>{await aoChao(c);const d=c.s.x<W()/2?-1:1,n=c.obj('navio',tam*2.3,c.s.x,c.s.y,{frente:true});await n.mexe(`o0,sx${d}|o.92,sx${d}`,700);c.fala('Mais uma volta ao Cabo!',1200);await c.arco(c.s.x,c.s.y-tam*.6,tam*.5,600);await c.t('eu','o1|o0',250,{fica:1});await n.mexe(`x0,y0,r0,sx${d},o.92|x${d*160},y-40,r${-d*8},sx${d},o.9|x${d*520},y-190,r${d*4},sx${d},o0`,2400,{e:'ease-in'});c.some()}],
  o:[async c=>{c.vira(-c.s.dir);c.fala('Leva uma carta pra Amsterdã?');const l=c.obj('foto',tam*.24,c.s.x+c.s.dir*tam*.5,c.s.y-c.s.h*.4,{frente:true});await c.t('bd','r0|r-30|r-30|r0',1500);await l.mexe('y0,o1|y40,r40,o0',500);c.fala('Destinatário de 1680. Entendo.')},async c=>{for(let i=0;i<3;i++){c.f('lanterna','r-26|r26|r-26',700);anel(c.s.x+c.s.dir*tam*.35,c.s.y-c.s.h*.3,'#b2ff59',tam*.8,700);await c.esp(700)}},async c=>{c.fx('gota','#4db6a0',8,{y:40,g:50});await c.t('eu','r0|r7|r-7|r0',1500,{rep:2});c.fala('Pernas de mar. Uma delas de pau.')}],
  r:[async c=>{c.fala('Todos a bordo!');c.f('chapeu','y0|y-14|y0',400);await c.t('be','r0|r130|r110|r130|r0',1300)},async c=>{await c.t('pd','r0|r-40|r0',220,{rep:4});c.fala('Toc, toc. Madeira de lei.')}],
  g:async(c,g)=>{c.fala('Farol à vista! Finalmente um porto!');await c.t('eu','y0|y-8|y0',300,{rep:3});if(g&&!g.fim)interromper(g,async k=>{k.fala('É uma lanterna, capitão. Aqui não atraca.');await k.t('bd','r0|r-30|r20|r0',900)});await c.esp(2200);c.fala('Mais trezentos anos, então.');await c.esp(900);await ELENCO.holandes.s[0](c)},
  falas:{chega:['Ahoy!'],ocio:['O vento sempre contra.','Nunca pergunte a um capitão se está perdido.'],solta:['Homem ao mar!'],doce:['Contra o escorbuto, serve?']}},
});
// ---- o Natal do mundo todo
Object.assign(OBJ,{
 monteneve:[120,60,ca('M0 60q6-26 28-28 8-26 34-26 24 0 32 24 22 4 26 30z','#f7fbff')+ca('M8 60q8-18 26-18 10-16 30-14 18 2 26 16 16 2 22 16z','#dbe9f6')],
 presentao:[90,86,re(8,32,74,54,3,'#c62828')+re(38,32,14,54,0,'#ffd54f')+pt('tampa',80,34,re(3,20,84,16,3,'#e53935')+re(37,20,16,16,0,'#ffe082')+ca('M45 20Q22 18 22 6q12-6 23 12Q56 0 68 6q0 12-23 14z','#ffd54f'))],
 presente:[34,36,re(3,12,28,23,2,'#1e88e5')+re(14,12,6,23,0,'#ffd54f')+re(1,8,32,7,1.5,'#42a5f5')+ca('M17 8Q6 8 6 2q6-3 11 5Q22-1 28 2q0 6-11 6z','#ffd54f')],
 biscoito:[30,34,el(15,8,7.6,null,'#b8703a')+re(9,13,12,12,4,'#b8703a')+li('M9 16L3 14M21 16l6-2M11 24l-3 8M19 24l3 8','#b8703a',5.4)+el(12.6,7,1.1,null,'#fff')+el(17.400,7,1.1,null,'#fff')+li('M12 10.600q3 2 6 0','#fff',1.300)],
 trenozinho:[90,40,re(8,12,64,8,4,'#c62828')+li('M18 20v12M56 20v12','#8d5a2b',4)+li('M4 34h66q14 0 14-14','#b0bec5',4)],
 treno:[330,120,[0,1].map(i=>`<g transform="translate(${218+i*56} ${26-i*4})">`+re(14,44,5,24,2,'#7a4d2a','transform="rotate(24 16 44)"')+re(34,44,5,24,2,'#7a4d2a','transform="rotate(-28 36 44)"')+el(28,38,18,10,'#8d5c35')+ca('M36 40q4-16 8-22l9 4q-2 14-8 22z','#8d5c35')+el(52,19,8.6,6.6,'#9a6840')+el(59,21,3.600,3,'#3b2414')+el(53,17,1.300,null,'#111')+li('M47 14Q40 6 42-4M44 6l-6-3M50 13q4-8 1-16','#d9b88a',2.600)+li('M36 30q6 6 12 2','#c62828',3)+'</g>').join('')+li('M150 62Q200 50 246 58Q280 52 304 54','#ffca28',2)+ca('M24 46q-18-2-18-18 10-4 16 4 6 12 24 12h60q14 0 20-14 4-8 12-6-2 40-20 54H40q-14-6-16-32z','#b71c1c')+ca('M34 58h92M30 50h100','none','stroke="#ffca28" stroke-width="3"')+li('M44 78l-4 16M108 78l4 16','#ffca28',4)+li('M20 96h108q18 0 20-16','#ffca28',5)+ca('M26 46q-6-34 20-40 26 4 24 40z','#8d5a2b')+[[34,14,'#1e88e5'],[50,8,'#43a047'],[60,18,'#fdd835']].map(([x,y,f])=>re(x,y,12,12,1.500,f)+li(`M${x+6} ${y}v12`,'#fff',1.600)).join('')+ca('M78 48q0-26 18-26t18 26z','#d32f2f')+re(78,42,36,5,1,'#fff')+el(97,18,9.600,9,'#f6c9a6')+ca('M87 19q0 18 11 21 12-4 10-21-3 6-10 5-7 1-11-5z','#fff')+el(94.400,16.400,1.200,null,'#1e4e79')+el(101,16.400,1.200,null,'#1e4e79')+ca('M87 13q-2-14 12-14 12 1 12 12z','#d32f2f')+re(85,10,26,5,2.500,'#fff')+el(84,4,3.400,null,'#fff')+pt('mao',112,32,li('M110 32l16-6','#d32f2f',7)+el(128,25,4,null,'#2e7d32'))],
 poltrona:[100,96,re(16,8,68,70,16,'#2e7d32')+re(6,40,18,42,8,'#388e3c')+re(76,40,18,42,8,'#388e3c')+re(20,54,60,20,6,'#43a047')+re(16,82,7,12,1,'#5d4037')+re(77,82,7,12,1,'#5d4037')],
 chocolate:[26,28,re(3,8,15,17,3,'#e53935')+li('M18 12q7 0 6 5t-6 4','#e53935',2.600)+el(10.500,8.600,7.500,2.600,'#5d4037')+re(6,5,4,4,1,'#fff')+re(11,4.600,4,4,1,'#fff')],
 lista:[36,90,re(4,6,28,78,1,'#fff8e1')+re(1,1,34,8,4,'#d7c08a')+re(1,82,34,8,4,'#d7c08a')+[16,24,32,40,48,56,64,72].map((y,i)=>li(`M14 ${y}h${12+i%3*2}`,'#8d6e63',1.600)+li(`M7 ${y}l1.600 1.800 3-3.600`,i%4===3?'#c62828':'#2e7d32',1.500)).join('')],
 carta:[36,26,re(1,1,34,24,2,'#fffdf5')+li('M2 2l16 13L34 2','#d7c8a0',1.800)+el(18,16,3.600,null,'#e53935')],
 chamine:[80,70,re(12,14,56,56,1,'#8d4a3a')+li('M12 28h56M12 42h56M12 56h56M30 14v14M50 14v14M22 28v14M42 28v14M60 28v14M30 42v14M50 42v14','#6d3428',2)+re(6,6,68,12,2,'#a65a48')+ca('M4 8q8-8 18-4 8-8 18-3 10-6 18 1 12-3 18 6-36 6-72 0z','#fff')],
 pinheiro:[100,140,re(44,118,12,20,1,'#5d4037')+ca('M50 14L74 52H64l20 30H70l22 36H8l22-36H16l20-30H26z','#1b7a3d')+li('M30 54q20 10 40-2M22 84q28 12 56-2M14 112q36 12 70-2','#ffd54f',2.400)+[[42,46,'#e53935'],[58,62,'#42a5f5'],[36,76,'#fdd835'],[62,92,'#e53935'],[42,104,'#ab47bc'],[26,106,'#42a5f5'],[74,108,'#fdd835']].map(([x,y,f])=>el(x,y,4,null,f)).join('')+ca('M50 0l3.600 8 8.600.6-6.600 5.600 2 8.400L50 18l-7.600 4.600 2-8.400-6.600-5.600 8.600-.6z','#ffd54f')],
 bota:[34,40,ca('M9 3h15v18l8 7q3 9-5 9H9z','#5d4037')+re(7,1,19,6,3,'#8d6e63')+re(8,34,24,4,1,'#3e2723')],
 carvao:[26,18,ca('M2 14l5-9 8-3 8 5 1 8-9 3z','#263238')+li('M8 7l5 3 7-2','#546e7a',1.400)],
 noz:[18,18,ca('M9 1q8 4 7 10-3 6-7 6t-7-6Q1 5 9 1z','#a1764a')+li('M9 2v14','#6d4c2a',1.500)],
 lencol:[60,70,ca('M4 6h52l-4 60q-6-6-10 0-6-6-12 0-6-6-12 0-4-6-10 0z','#eceff1','opacity=".85"')+el(23,24,3.600,4.600,'#546e7a')+el(37,24,3.600,4.600,'#546e7a')],
 arvmundo:[80,170,re(26,0,28,170,3,'#6d4c41')+li('M34 10v150M44 6v158','#4e342e',2)],
 sinao:[60,66,ca('M8 54q4-6 4-24Q14 6 30 6t18 24q0 18 4 24z','#ffca28')+el(30,58,6,null,'#c98f00')+re(26,0,8,8,3,'#c98f00')],
 bandeira:[50,120,li('M6 120V6','#8d5a2b',4)+ca('M8 8h38v46q-10 6-19 0-10 6-19 0z','#1e88e5')+ca('M27 14l3.600 8 8.400 1-6.200 6 1.600 8.600-7.400-4.200-7.400 4.200 1.600-8.600-6.200-6 8.400-1z','#fdd835')+[['#e53935',10],['#43a047',22],['#fdd835',34],['#ec407a',44]].map(([f,x])=>li(`M${x} 56v26`,f,3)).join('')],
 guardasol:[130,130,li('M65 128V20','#a1887f',5)+ca('M4 50Q10 6 65 6t61 44q-10-8-20 0-10-8-20 0-10-8-21 0-10-8-21 0-10-8-20 0-10-8-20 0z','#e53935')+ca('M24 50Q30 14 65 6 48 22 44 50q-10-8-20 0zM86 50Q82 22 65 6q35 8 41 44-10-8-20 0z','#fff')],
 floco:[20,20,li('M10 1v18M2 5.500l16 9M18 5.500l-16 9M7 3l3 3 3-3M7 17l3-3 3 3','#e1f5fe',1.800)],
 pau:[10,60,li('M5 58V4','#a1764a',5)],
 tarta:[64,30,ca('M4 14h56l-6 14H10z','#d9a05b')+el(32,14,28,7,'#f6d58a')+el(24,13,3,2,'#c98a4b')+el(38,15,3,2,'#c98a4b')],
});
const neveFx=(c,n=12,o={})=>c.fx('bola',['#fff','#e3f2fd'],n,{y:20,d:60,g:40,...o});
const solta_=async(c,nome,larg,txt)=>{const p=c.obj(nome,larg,c.s.x+c.s.dir*tam*.55,c.s.y,{frente:true});await p.mexe('y-40,s.4|y0,s1.1|y0,s1',420);if(txt)c.fala(txt);return p};
const darPresente=async(c,txt,nome='presente')=>{const v=vizinho(c,9);if(!v||v.id==='guarda'&&v.ocup){await solta_(c,nome,tam*.3,txt||'Para quem achar primeiro.');return c.esp(900)}await aoChao(c);await c.anda(v.s.x+(c.s.x<v.s.x?-1:1)*tam*.8,1.4);c.olha(v.s.x);c.fala(txt||'Isto é para você!');const p=c.obj(nome,tam*.3,c.s.x+c.s.dir*tam*.4,c.s.y-tam*.2,{frente:true});await p.mexe('s0|s1.1|s1',300);if(livreSocial(v))interromper(v,async k=>{k.olha(c.s.x);await k.esp(500);k.fala(sorteia(['Para mim?!','Era o que eu queria!','Obrigado! Meias, de novo!','Feliz Natal!']));k.fx('estrela',['#ffd54f','#e53935'],7,{y:60});await O.pulinho(k)});await c.esp(1500)};
// a travessia do trenó: vem de um lado, passa pelo céu do cenário (atrás dos cartões) soltando presentes, e diz de onde vem e para onde vai
async function trenoPassa(c,pousa){const e=rnd()<.5?1:-1,L=tam*3.2,y0=H()*entre(.42,.62),t=c.obj('treno',L,0,y0,{frente:true});c.f('eu','o0|o0',30000);t.style.left='0px';const n=NA(),x0=e>0?-L*1.1:W()+L*.1,x1=pousa?Math.max(L*.1,Math.min(W()-L*1.1,W()/2-L/2)):e>0?W()+L*.1:-L*1.1,ms=pousa?5200:8600;
 const pts=[];for(let i=0;i<=10;i++){const k=i/10,y=pousa?(chaoY()-y0)*Math.pow(k,2.200):Math.sin(k*Math.PI*2)*H()*.05-k*H()*.06;pts.push({transform:`translate(${(x0+(x1-x0)*k).toFixed(0)}px,${y.toFixed(0)}px) scaleX(${e}) rotate(${(pousa?(1-k)*6:Math.cos(k*6.28)*-4).toFixed(1)}deg)`})}
 t.style.transformOrigin='50% 50%';const a=t.animate(pts,{duration:ms,easing:pousa?'ease-out':'linear',fill:'forwards'});c.poe(x0+L/2,y0);const cai=setInterval(()=>{if(c.m.fim)return clearInterval(cai);const q=t.getBoundingClientRect();particula(q.left+q.width*(e>0?.15:.85),q.top+q.height*.7,'estrela',sorteia(['#ffe082','#fff']),{d:40,g:50,ms:1300});if(rnd()<.3){const p=D.createElement('div');p.className='pers-obj';p.style.cssText=`width:${tam*.26}px;height:${tam*.28}px;left:${q.left+q.width*.4}px;top:0`;p.innerHTML=`<svg viewBox="0 0 34 36">${OBJ.presente[2].replace(/#1e88e5|#42a5f5/g,sorteia(['#e53935','#43a047','#1e88e5','#8e24aa']))}</svg>`;raiz.appendChild(p);const yy=q.top+q.height*.6;p.animate([{transform:`translateY(${yy}px) rotate(0)`},{transform:`translateY(${chaoY()-tam*.28}px) rotate(${entre(-200,200)}deg)`}],{duration:Math.sqrt(Math.max(1,H()-yy))*46,easing:'ease-in',fill:'forwards'});setTimeout(()=>p.remove(),9000)}},300);
 try{c.f('eu','o0|o0',ms);await c.esp(ms*.35);if(n.fala)c.fala(n.fala,5200);else c.fala('Ho, ho, ho!',2200);for(let i=0;i<8;i++){const q=t.getBoundingClientRect();c.poe(q.left+q.width*(e>0?.3:.7),q.top+q.height*.5);await c.esp(ms*.65/8)}if(pousa){const q=t.getBoundingClientRect();neveFx(c,16);c.f('eu','o1|o1',50);c.poe(q.left+q.width/2,chaoY());for(const an of c.p.getAnimations())if(ehMinha(an))an.cancel();await c.arco(c.s.x+e*tam*.9,chaoY(),tam*.5,460);c.fala(n.falaPouso||'Rapidinho, que tem fila!');t.tira(1600);await c.esp(1200)}}finally{clearInterval(cai);a.commitStyles&&0}if(!pousa)c.some()}
const NOEL={
 prepara:[async c=>{c.fala('Deixa eu conferir a lista…');const l=c.obj('lista',tam*.42,c.s.x+c.s.dir*tam*.45,c.s.y-tam*.12,{frente:true});await l.mexe('sy.1|sy1',500);await c.t('cab','r0|r10|r2|r10|r0',2600);c.fala(sorteia(['Conferi duas vezes. Vou conferir a terceira.','Quem pediu uma girafa?','Este aqui pediu paz. Vou caprichar.']));await c.esp(1500)},async c=>{const p=c.obj('presentao',tam*.6,c.s.x+c.s.dir*tam*.7,c.s.y,{frente:true});await p.mexe('s0|s1',300);c.fala('Falta o laço.');c.f('be','r0|r60|r20|r60|r0',1600);await c.t('bd','r0|r-60|r-20|r-60|r0',1600);await p.mexe('s1|s1.1|s1',300)},async c=>{c.fala(NA().contagem||'Está quase na hora!');await c.t('bd','r0|r-100|r-90|r-100|r0',1500)},async c=>{const k=c.obj('carta',tam*.26,c.s.x+c.s.dir*tam*.4,c.s.y-c.s.h*.4,{frente:true});await k.mexe('y-80,r-30,o0|y0,r0,o1',700);c.fala('Mais uma cartinha!');c.fx('cora','#ff80ab',4,{y:80,ang:-1.57,d:50});await c.esp(1300)}],
 voando:[async c=>trenoPassa(c,false),async c=>{c.fala(NA().fala||'Próxima parada, já já!',3600);await c.t('bd','r0|r-110|r-100|r-110|r0',1500);await c.esp(1600);await darPresente(c)},async c=>{const k=c.obj('chamine',tam*.75,c.s.x+c.s.dir*tam*.9,c.s.y,{frente:true});await k.mexe('sy0|sy1',350);const x=c.s.x+c.s.dir*tam*.9;await c.arco(x,c.s.y-tam*.55,tam*.8,560);c.fala('Encolhe a barriga…',900);await c.esp(700);await c.t('eu','y0|y30,s.5,o0',500,{fica:1});c.fx('bola','#424242',8,{y:70,ang:-1.57,d:50});await c.esp(1500);c.fala('Tinha biscoito!');await c.t('eu','y30,s.5,o0|y-10,s1.05,o1|y0,s1',420,{fica:1});await c.arco(x+c.s.dir*tam*.9,chaoY(),tam*.5,520)}],
 confere:[async c=>{c.fala('Vamos ver se deu tudo certo…');const l=c.obj('lista',tam*.42,c.s.x+c.s.dir*tam*.45,c.s.y-tam*.12,{frente:true});await l.mexe('sy.1|sy1',500);for(const t of ['África, certo.','Ásia, certo.','Américas, certo.','Brasil, com calor e tudo, certo!']){c.f('cab','y0|y4|y0',400);c.fala(t,1000);await c.esp(1100)}c.fala(NA().total?['{n} presentes. Nenhum sobrou!',{n:NA().total}]:'Nenhum presente sobrou!');c.fx('estrela','#ffd54f',12,{y:70});await O.danca(c)}],
 descanso:[async c=>{const p=c.obj('poltrona',tam*1.05,c.s.x,c.s.y+2);await p.mexe('s0|s1',300);const h=c.obj('chocolate',tam*.24,c.s.x+c.s.dir*tam*.42,c.s.y-c.s.h*.34,{frente:true});h.mexe('s0|s1',300);c.f('eu','y0|y-14|y-14',7600);c.f('pe','r0|r-72|r-72',7600);c.f('pd','r0|r-64|r-64',7600);c.fala('Aaaah… pés para cima.');for(let i=0;i<4;i++){c.fx('bola','rgba(255,255,255,.6)',1,{x:42,y:52,ang:-1.57,d:30,t:9,fim:2,ms:1500});await c.t('cab','r0|r-3|r0',950)}c.f('olhos','sy1|sy.1|sy.1',3600);c.fala('Zzz… ho… ho… zzz',2600);for(let i=0;i<3;i++){c.fx('zz','#b3e5fc',1,{x:12,y:92,ang:-1.1,d:60,ms:1500,t:12});await c.esp(1100)}},async c=>{c.fala('Este ano eu também ganhei presente: meias!');const m=c.obj('meia',tam*.3,c.s.x+c.s.dir*tam*.5,c.s.y-tam*.3,{frente:true});await m.mexe('s0|s1.2|s1',400);await O.pulinho(c)}],
 ferias:[async c=>{const g=c.obj('guardasol',tam*1.35,c.s.x-c.s.dir*tam*.35,c.s.y);await g.mexe('sy0|sy1',400);c.fala('Praia, sombra e nenhuma chaminé.');c.f('pe','r0|r-70|r-70|r0',5000);c.f('pd','r0|r-62|r-62|r0',5000);await c.t('eu','y0|y12|y12|y0',5000)}]};
const noelFaz=c=>{const f=NA().fase;return f==='voando'?NOEL.voando:f==='confere'?NOEL.confere:f==='descanso'?NOEL.descanso:f==='ferias'?NOEL.ferias:NOEL.prepara};
Object.assign(ELENCO,{
 noel:{nome:'Papai Noel',t:'natal',bom:1,de:'Polo Norte e mundo todo',lenda:'Confere a lista, dá a volta ao mundo na noite de 24 e, no dia 25, vê se deu tudo certo e descansa.',alt:1.12,
  e:[async c=>{const f=NA().fase;if(f==='voando')return trenoPassa(c,rnd()<.45);if(f==='descanso'||f==='confere'){doLado(c);await c.anda(xLivre(c),.7);return c.fala(f==='confere'?'Cheguei. Missão cumprida?':'De pantufas, que hoje é feriado.')}const x=xLivre(c),y=chaoY(),k=c.obj('chamine',tam*.8,x,y,{frente:true});c.poe(x,y+tam*.3);c.f('eu','o0|o0',900);await k.mexe('sy0|sy1',400);await c.esp(500);c.fx('bola','#424242',8,{y:70,ang:-1.57,d:50});await c.vai(x,y-tam*.45,600);c.fala('Ho, ho, ho! Só ensaiando.');await c.arco(x+(rnd()<.5?-1:1)*tam*1.05,y,tam*.4,560)}],
  s:[async c=>{const f=NA().fase;await aoChao(c);if(f==='voando')return trenoPassa(c,false);c.fala(f==='antes'||f==='preparando'?'De volta à oficina!':'Hora da soneca.');await c.anda(c.s.x<W()/2?-tam*1.2:W()+tam*1.2,1);c.some()}],
  o:[async c=>sorteia(noelFaz(c))(c),async c=>sorteia(noelFaz(c))(c),async c=>{c.fala('Ho, ho, ho!');c.f('corpo','s1|s1.05|s1',260,{rep:6});await c.t('eu','y0|y-3|y0',260,{rep:6})}],
  r:[async c=>{c.fala(NA().fala||NA().contagem||'Você se comportou este ano?',3200);await c.t('cab','r0|r-8|r6|r0',1300)},async c=>{await c.t('saco','r0|r-16|r8|r0',500,{rep:2});await solta_(c,'presente',tam*.32,'Este é para você. Não abra antes!')},async c=>{c.fala('Cuidado com a barba, é de verdade!');await c.t('gorro','y0|y-10,r14|y0',700)}],
  g:async(c,g)=>{c.fala('Obrigado por cuidar da live!');if(livreSocial(c.m)&&g)interromper(g,async k=>{k.fala('Boa noite, Papai Noel! Pode passar.');await k.t('bd','r0|r-140|r-140|r0',1300)});await c.t('bd','r0|r-140|r-120|r-140|r0',1500)},
  falas:{chega:['Ho, ho, ho!'],ocio:['As renas estão no aquecimento.','Biscoito é combustível.'],solta:['Já caí de chaminé pior!'],doce:['Mais um para a coleção da barriga.']}},
 mamae:{nome:'Mamãe Noel',t:'natal',bom:1,de:'Polo Norte',lenda:'Quem realmente organiza tudo: assa os biscoitos, costura as roupas e controla o relógio.',alt:1.02,
  e:[async c=>{doLado(c);c.fala('Biscoito quentinho saindo!');await c.anda(xLivre(c),1);c.fx('bola','rgba(255,255,255,.55)',4,{x:36,y:44,ang:-1.57,d:30,fim:2,ms:1400})}],
  s:[async c=>{await aoChao(c);c.fala('O forno! Deixei o forno ligado!');await c.anda(c.s.x<W()/2?-tam*1.1:W()+tam*1.1,2.2);c.some()}],
  o:[async c=>{await darPresente(c,'Come, você está magrinho.','biscoito')},async c=>{c.fala(NA().fase==='voando'?'Ele levou o casaco? Levou o casaco.':'Faltam as meias do 14º elfo.');await c.t('bandeja','r0|r-5|r5|r0',700,{rep:2})},async c=>{const v=vizinho(c,8);if(!v)return O.danca(c);await aoChao(c);await c.anda(v.s.x-tam*.7);c.fala('Essa gola está torta.');if(livreSocial(v))interromper(v,async k=>{await k.t('corpo','r0|r6|r-6|r0',500);k.fala('Obrigado, dona Noel.')});await c.t('bd','r0|r-30|r0',500,{rep:3})}],
  r:[async c=>{c.fala('Quer a receita? Tem canela e segredo.');await c.t('cab','r0|r-9|r7|r0',1000)},async c=>{c.f('bandeja','y0|y-26,r20|y0',700);c.fala('Opa! Nenhum caiu.');await c.t('eu','y0|y-6|y0',420)}],
  g:async(c,g)=>{c.fala('Seu guarda, leve um para o turno.');if(g)interromper(g,async k=>{const b=k.obj('biscoito',tam*.22,k.s.x+k.s.dir*tam*.3,k.s.y-k.s.h*.4,{frente:true});k.fala('Com canela? Meu dia melhorou.');await k.esp(900);await b.mexe('s1|s.5|s0',700)});await c.esp(1800)},
  falas:{ocio:['Lista, casaco, chocolate quente. Confere.','Quem dobra os mapas sou eu.'],solta:['Os biscoitos! Os biscoitos!'],doce:['Hmm, faltou manteiga.']}},
 rena:{nome:'Cometa, a rena',t:'natal',bom:1,de:'Polo Norte e Lapônia',lenda:'Uma das renas do trenó; no resto do ano treina decolagem e come cenoura.',anda:'trote',alt:1.05,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(rnd()<.5?-tam:W()+tam,H()*.35);c.olha(x);c.el.classList.add('a-trote');c.f('eu','r-10|r6',1800);await c.caminho([[(c.s.x+x)/2,H()*.5],[x-c.s.dir*tam,y-tam*.3],[x,y]],1900,'ease-out');c.el.classList.remove('a-trote');neveFx(c);c.fala('Pouso nota 9.')}],
  s:[async c=>{await aoChao(c);const d=c.s.x<W()/2?1:-1;c.vira(d);c.el.classList.add('a-trote');await c.vai(c.s.x+d*tam*1.5,c.s.y,500,'ease-in');c.f('eu','r0|r-16',400,{fica:1});c.fx('estrela','#ffe082',12,{x:-20,y:20});await c.vai(c.s.x+d*tam*5,-tam,1300,'ease-in');c.some()}],
  o:[async c=>{c.fala('Aquecimento: um, dois, um, dois.');for(let i=0;i<4;i++){c.f('pt4','r0|r-46|r0',300);await c.t('pt3','r0|r40|r0',320)}},async c=>{await c.t('cab','r0|r34|r30|r0',1500);c.fala('Musgo gelado, meu favorito.')},async c=>{c.f('chifres','r0|r-8|r8|r0',300,{rep:4});c.fx('nota','#ffca28',5,{x:20,y:66,d:50});c.fala('Blém, blém! Guizo novo.');await c.t('corpo','r0|r-3|r3|r0',300,{rep:4})}],
  r:[async c=>{c.fala('Coça mais atrás da orelha.');c.f('rabo','r0|r30|r-20|r0',200,{rep:6});await c.t('cab','r0|r-14|r-14|r0',1300)},async c=>{c.f('eu','r0|r-22|r0',700);await c.arco(c.s.x+c.s.dir*tam,c.s.y,tam*1.2,900);c.fala('Decolagem curta!')}],
  g:async c=>{c.fala('Vaga para rena? Só até o voo.');await c.t('cab','y0|y6|y0|y6|y0',900)},falas:{ocio:['Cenoura, não. Duas cenouras.','Meu lugar é na segunda fila.'],solta:['Eu decolo sozinha!'],doce:['Tem de cenoura?']}},
 elfo:{nome:'Elfo da oficina',t:'natal',bom:1,trav:1,de:'Polo Norte',lenda:'Monta brinquedos o ano inteiro e, na folga, apronta: troca coisas de lugar só para ver alguém procurar.',alt:.86,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);c.f('eu','o0|o0',500);const p=c.obj('presentao',tam*.7,x,y,{frente:true});await p.mexe('s0|s1',300);p.mexe('y0,r0|y-60,r60',300,{parte:'tampa'});c.f('eu','o1|o1',50);await c.arco(x+tam*.8,y,tam*1.3,700);c.fala('Tcharam!')},async c=>{doLado(c);c.f('eu','r0|r360|r720',1500);await c.anda(xLivre(c),2.2)}],
  s:[async c=>{c.fala('Fim do intervalo!');await S.caixa(c)}],
  o:[async c=>{const p=await solta_(c,'trenozinho',tam*.5);c.fala('Aperta aqui, pinta ali…');for(let i=0;i<5;i++){c.f('eu','r0|r6|r0',260);await c.t('bd','r0|r-70|r-20',280)}c.fala('Controle de qualidade: aprovado.');await p.mexe('x0|x-6|x260,o0',900)},async c=>{{const n=NA().dias;c.fala(n===1?'Falta 1 dia? Ninguém dorme!':n>1?['Faltam {n} dias? Ninguém dorme!',{n}]:'Já é hoje? Ninguém dorme!')};await c.t('eu','x0|x-4|x4|x0',120,{rep:8})},async c=>{await darPresente(c,'Fui eu que embrulhei!')}],
  r:[async c=>{c.f('gorro','r0|r-30|r24|r0',600);c.fala('O guizo não desgruda!');await O.pulinho(c)},async c=>{for(let i=0;i<3;i++){c.f('eu','r0|r360',420);await c.arco(c.s.x+(i%2?-1:1)*tam*.6,c.s.y,tam*.6,420)}c.fala('Estrelinha tripla!')}],
  g:async(c,g)=>{c.fala('Eu não toquei em nada! Ainda.');if(g)interromper(g,async k=>{k.fala('Estou de olho nessas mãos, baixinho.');await k.t('cab','r0|r8|r0',800)});await c.t('eu','y0|y-5|y0',300,{rep:2})},
  falas:{ocio:['Minha altura é regulamentar.','Fiz 412 ioiôs hoje.'],bagunca:['Controle de qualidade!','Vou testar este botão ali.','Isso precisa de um laço.'],solta:['Uiiii!'],doce:['Açúcar! Mais três horas de turno!']}},
 neve:{nome:'Boneco de neve',t:'natal',bom:1,de:'Todo lugar onde neva',lenda:'Alguém fez três bolas, um cachecol e um nariz de cenoura, e ele resolveu ficar.',anda:'pulo',alt:1,
  e:[async c=>{const x=xLivre(c),y=chaoY(),b=c.obj('monteneve',tam*.6,x,y,{frente:true});c.poe(x,y);c.f('eu','o0|o0',1500);b.mexe('x-420,r-900|x0,r0',1300,{e:'ease-out'});await c.esp(1400);neveFx(c,16);await c.t('eu','sy.1|sy1.15|sy1',500);c.fala('Quem me montou?')}],
  s:[async c=>{await aoChao(c);c.fala('Está esquentando ou sou eu?');for(let i=0;i<5;i++){c.fx('gota','#81d4fa',3,{y:60,g:60,d:30});await c.t('eu',`sy${1-i*.18},sx${1+i*.06}|sy${.82-i*.18},sx${1.06+i*.06}`,420,{fica:1})}c.some()}],
  o:[async c=>{await c.t('cab','x0|x16,r40|x16,r40|x0,r0',1800);c.fala('Quase perco a cabeça.')},async c=>{const v=vizinho(c,9);c.f('bd','r0|r60|r-80|r0',700);await c.esp(420);const x=v?v.s.x:c.s.x+c.s.dir*tam*3;c.olha(x);const b=c.obj('algodao',tam*.2,c.s.x,c.s.y-c.s.h*.5,{frente:true});await b.mexe(`x0,y0|x${(x-c.s.x)/2},y-60|x${x-c.s.x},y-10`,600,{e:'linear'});b.tira(100);if(v&&livreSocial(v))interromper(v,async k=>{neveFx(k,14,{y:60});k.fala('Guerra de neve!');await k.t('eu','r0|r12|r0',400);await O.pulinho(k)})},async c=>{await c.t('nariz','sx1|sx1.5|sx1',600,{rep:2});c.fala('Alguém viu um coelho? Ele olhou para o meu nariz.')}],
  r:[async c=>{neveFx(c,20,{y:60});c.f('cab','y0|y-18|y0',500);await c.t('corpo','x0|x-5|x5|x0',200,{rep:3});c.fala('Brrr! Que mão quente!')},async c=>{c.fala('Abraço gelado?');c.f('be','r0|r50|r50|r0',1300);await c.t('bd','r0|r-50|r-50|r0',1300)}],
  g:async(c,g)=>{c.fala('Fico de vigia. Eu não durmo.');await c.t('bd','r0|r-40|r-40|r0',1200)},falas:{ocio:['Zero grau, que delícia.','Ar-condicionado no 5, por favor.'],solta:['Vou virar avalanche!'],doce:['Só se for sorvete.']}},
 nozes:{nome:'Quebra-nozes',t:'natal',bom:1,de:'Alemanha',lenda:'O soldadinho de madeira que ganha vida à meia-noite e enfrenta o Rei dos Ratos.',alt:1.02,
  e:[async c=>{doLado(c);c.fala('Um, dois! Um, dois!');const x=xLivre(c);while(Math.abs(c.s.x-x)>ritmo()*.6){await c.anda(passinho(c,x,ritmo()*.55),1.2);await c.esp(90)}await c.t('bd','r0|r-150|r-150|r0',900)}],
  s:[async c=>{await aoChao(c);c.fala('Meia-volta, volver!');c.vira(-c.s.dir);await c.esp(500);await c.anda(c.s.dir<0?-tam:W()+tam,1.3);c.some()}],
  o:[async c=>{const n=c.obj('noz',tam*.18,c.s.x+c.s.dir*tam*.1,c.s.y-c.s.h*.52,{frente:true});await c.t('boca','y0|y7|y7',500);await c.t('boca','y7|y0',90);n.tira(60);c.fx('bola','#a1764a',10,{x:6,y:54,g:50});c.fala('Crac! Próxima.')},async c=>{const r=atores.find(a=>a.id==='ratorei'&&livreSocial(a));c.fala(r?'Rei dos Ratos! Em guarda!':'Em guarda!');if(r){await c.anda(r.s.x-(r.s.x>c.s.x?1:-1)*tam*.9,2);interromper(r,async k=>{k.olha(c.s.x);for(let i=0;i<4;i++){k.fx('estrela','#fff59d',2,{x:36,y:56});await k.t('bd','r0|r-46|r10',330)}k.fala('Eu volto com sete cabeças!');await S.foge(k)})}for(let i=0;i<4;i++)await c.t('bd','r-60|r-110|r-60',330)}],
  r:[async c=>{for(let i=0;i<4;i++)await c.t('boca','y0|y7|y0',220);c.fala('Tec, tec, tec, tec!')},async c=>{c.fala('Descansar!');await c.t('eu','r0|r5|r-5|r0',800)}],
  g:async(c,g)=>{c.fala('Sentinela apresentando armas!');if(g)interromper(g,async k=>{await k.t('bd','r0|r-150|r-150|r0',1300);k.fala('À vontade, soldado.')});await c.t('bd','r0|r-150|r-150|r0',1400)},falas:{ocio:['Madeira de lei, coração mole.','Os ratos estão quietos demais.'],solta:['Homem ao tapete!'],doce:['Prefiro com casca.']},
  dias:[{de:1224,ate:1225,o:[async c=>{c.fala('É meia-noite no salão! À batalha!');c.fx('estrela','#ffd54f',10,{y:60});await ELENCO.nozes.o[1](c)}]}]},
 ratorei:{nome:'Rei dos Ratos',t:'natal',trav:1,de:'Alemanha',lenda:'Comanda o exército de ratos que ataca os brinquedos na noite de Natal.',alt:.98,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y+tam);c.fx('bola','#5d4037',8,{y:110,d:40});await c.vai(x,y,500,'cubic-bezier(.2,1.4,.5,1)');c.fala('Ajoelhem-se diante do queijo real!');await c.t('gorro','r0|r-8|r8|r0',500)}],
  s:[async c=>{c.fala('Recuar! Estrategicamente!');await S.foge(c)}],
  o:[async c=>{c.fala('Meu exército!');for(let i=0;i<4;i++){const s=c.obj('algodao',tam*.14,c.s.x-c.s.dir*tam*(.6+i*.25),c.s.y,{frente:true});s.style.filter='brightness(.5)';s.mexe(`x0|x${c.s.dir*200}`,1400,{e:'linear'})}await c.t('bd','r0|r-60|r-50|r0',1300)},async c=>{c.f('cauda','r0|r14|r-12|r0',400,{rep:3});c.fala('Esta tela cheira a parmesão.');await c.t('cab','r0|r12|r-6|r0',1000)}],
  r:[async c=>{c.fala('Ninguém toca no rei! Só cócegas não!');await Rz.ri(c)},async c=>{c.f('gorro','y0|y-22,r200|y0,r360',800);c.fala('Minha coroa!');await c.t('be','r0|r140|r0',800)}],
  g:async(c,g)=>{c.fala('A guarda real sou EU quem escolhe!');await c.esp(500);await ELENCO.ratorei.s[0](c)},falas:{ocio:['Sete coroas, uma cabeça. Economia.','Brinquedos me dão alergia.'],bagunca:['Pilhagem!','Isto vai para a toca real!'],solta:['Traição!'],doce:['Era para ser queijo.']},
  dias:[{de:1224,ate:1225,o:[async c=>{c.fala('Esta noite os brinquedos são meus!');await c.t('bd','r0|r-70|r-30|r-70|r0',1300)}]}]},
 befana:{nome:'Befana',t:'natal',bom:1,de:'Itália',lenda:'A velhinha de vassoura que, na noite de 5 para 6 de janeiro, enche as meias: doces para os bons, carvão para os levados.',alt:1,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(rnd()<.5?-tam:W()+tam,H()*.3);c.olha(x);c.f('vassoura','r80|r80',2000);await c.caminho([[(c.s.x+x)/2,H()*.4],[x,y]],2000,'ease-in-out');c.fx('estrela','#ffe082',8);c.fala('Cheguei! Tirem a fuligem do caminho.')}],
  s:[async c=>{await aoChao(c);c.fala('Tenho telhado para varrer.');c.f('vassoura','r0|r80',300,{fica:1});await S.voando(c)}],
  o:[async c=>{for(let i=0;i<4;i++){c.fx('bola','#bcaaa4',3,{x:34,y:4,d:40});await c.t('vassoura','r0|r24|r-10|r0',460)}c.fala('Varro a casa antes de sair. Educação.')},async c=>{const m=await solta_(c,'meia',tam*.32);await c.esp(500);const bom=rnd()<.6,k=c.obj(bom?'doce':'carvao',tam*.22,c.s.x+c.s.dir*tam*.55,c.s.y-tam*.3,{frente:true});await k.mexe('y-50|y0',400);c.fala(bom?'Doce, porque você ajudou.':'Carvão. É de açúcar, mas aprenda.');await c.esp(1200)}],
  r:[async c=>{c.fala('Não se empurra uma senhora de vassoura.');await c.t('vassoura','r0|r-40|r0',420)},async c=>{c.f('nariz','s1|s1.4|s1',700);c.fala('Este nariz já cheirou muita chaminé.');await c.esp(900)}],
  g:async(c,g)=>{c.fala('Deixe a meia na janela, seu guarda.');if(g)interromper(g,async k=>{k.fala('Vale meia furada?');await O.coca(k)});await c.esp(1600)},falas:{ocio:['Janeiro é que é meu.','Os Reis me convidaram. Eu estava varrendo.'],solta:['Sem vassoura não vale!'],doce:['Vai para a meia de alguém.']},
  dias:[{de:105,ate:106,falas:['É hoje a minha noite!'],o:[async c=>{c.fala('Noite da Epifania! Meias a postos!');for(let i=0;i<3;i++){await ELENCO.befana.o[1](c);await c.anda(c.s.x+c.s.dir*tam*1.2)}}]}]},
 reis:{nome:'Reis Magos',t:'natal',bom:1,de:'Oriente, Espanha e América Latina',lenda:'Belchior, Gaspar e Baltasar seguem a estrela e chegam no dia 6 de janeiro com ouro, incenso e mirra.',alt:1.12,
  e:[async c=>{doLado(c);const x=xLivre(c),t=setInterval(()=>c.fx('estrela','#fff59d',1,{y:112,d:30}),260);c.fala('A estrela aponta para lá!');try{await c.anda(x,.8)}finally{clearInterval(t)}}],
  s:[async c=>{await aoChao(c);c.fala('A estrela andou. Vamos!');await c.anda(c.s.x<W()/2?W()+tam*1.2:-tam*1.2,1.1);c.some()}],
  o:[async c=>{c.fala('Ouro!',700);await c.t('r1','y0|y-8|y0',600);c.fala('Incenso!',700);await c.t('r2','y0|y-8|y0',600);c.fala('Mirra! …O que é mirra mesmo?',1700);await c.t('r3','y0|y-8|y0',900)},async c=>{await c.t('estrela','r0|r72|r144',1600);anel(c.s.x,c.s.y-c.s.h*1.02,'#fff59d',tam*.8);c.fala('Recalculando a rota.')},async c=>{c.fala('Quem está com o mapa?');await c.t('r1','r0|r-6|r0',500);await c.t('r3','r0|r6|r0',500);await c.t('r2','r0|r-5|r5|r0',700);c.fala('Que mapa?')}],
  r:[async c=>{c.f('r1','y0|y-10|y0',360);await c.esp(140);c.f('r2','y0|y-10|y0',360);await c.esp(140);await c.t('r3','y0|y-10|y0',360);c.fala('Uma ola real!')},async c=>{c.fx('estrela',['#fff59d','#ffca28'],16,{y:110,d:80});c.fala('Siga você também!');await c.t('estrela','s1|s1.6|s1',800)}],
  g:async(c,g)=>{c.fala('Viemos em paz. E de camelo.');if(g)interromper(g,async k=>{k.fala('Os camelos ficam no estacionamento.');await k.t('bd','r0|r-90|r-90|r0',1100)});await c.t('r2','r0|r8|r0',900)},falas:{ocio:['Chegamos dia 6. Planejamento.','GPS? Temos uma estrela.'],solta:['Um de cada vez!'],doce:['Dividimos em três.']},
  dias:[{de:106,ate:106,falas:['Chegamos! É dia de Reis!'],o:[async c=>{c.fala('Hoje é o nosso dia!');await darPresente(c,'Do Oriente, com carinho.');await c.t('estrela','s1|s1.8|s1',900,{rep:2})}]}]},
 moroz:{nome:'Ded Moroz',t:'natal',bom:1,de:'Rússia e Leste Europeu',lenda:'O Vovô Gelo entrega presentes na virada do ano, de cajado mágico, com a neta Snegurochka.',alt:1.14,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);for(let i=0;i<4;i++){c.fx('estrela',['#e1f5fe','#fff'],6,{d:80,y:entre(10,90)});await c.esp(180)}anel(x,y-tam*.5,'#81d4fa',tam*1.4);await c.t('eu','o0,s1.1|o1,s1',900);c.fala('Está com frio, meu bem?')}],
  s:[async c=>{c.fala('Volto com o ano novo.');await c.t('bd','r0|r-30|r0',500);c.fx('estrela','#e1f5fe',20,{d:90});await c.t('eu','o1|o0',700,{fica:1});c.some()}],
  o:[async c=>{await c.t('bd','r0|r-24|r8|r0',600);anel(c.s.x+c.s.dir*tam*.3,c.s.y,'#b3e5fc',tam*1.2);for(let i=0;i<5;i++){const f=c.obj('floco',tam*.2,c.s.x+entre(-1.6,1.6)*tam,c.s.y-entre(0,.7)*tam,{frente:true});f.mexe('s0,r0|s1,r120|s0,r240',1700)}c.fala('Toque de gelo.');await c.esp(1500)},async c=>{const v=vizinho(c,8);c.fala('Está quente, menina?');if(v&&livreSocial(v))interromper(v,async k=>{k.fala(k.id==='snegur'?'Quentinha, vovô!':'C-c-congelando!');await tremer(k)});await c.esp(1800)}],
  r:[async c=>{c.fala('Bata os pés que esquenta!');await c.t('pe','r0|r-30|r0',260,{rep:3});await c.t('pd','r0|r-30|r0',260,{rep:3})},async c=>{await c.t('cajado','s1|s1.15|s1',600);c.fx('estrela','#e1f5fe',14,{x:32,y:104});}],
  g:async(c,g)=>{c.fala('Guarda de inverno, eu respeito.');await c.t('corpo','r0|r10|r10|r0',1000)},falas:{ocio:['Menos quarenta. Agradável.','Minha neta está por aí?'],solta:['Cuidado, neve!'],doce:['Guardo para a virada.']},
  dias:[{de:1231,ate:101,falas:['É a noite da virada!'],o:[async c=>{c.fala('Feliz ano novo!');c.fx('estrela',['#81d4fa','#ffd54f','#fff'],24,{y:90,ang:-1.57,d:120,g:60});await darPresente(c,'Presente de ano novo!')}]}]},
 snegur:{nome:'Snegurochka',t:'natal',bom:1,de:'Rússia',lenda:'A donzela de neve, neta do Vovô Gelo; derrete se chegar perto do fogo.',alt:.98,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);for(let i=0;i<5;i++){c.fx('bola','#fff',4,{y:100-i*18,d:26,ang:1.57});await c.esp(170)}await c.t('eu','sy0,o0|sy1.05,o1|sy1',900);c.fala('Fui feita agorinha.')}],
  s:[async c=>{await aoChao(c);c.fala('Vovô está chamando.');await c.t('eu','r0|r360',900);c.fx('estrela','#e1f5fe',16);await c.t('eu','o1,s1|o0,s.6',500,{fica:1});c.some()}],
  o:[async c=>{for(let i=0;i<3;i++){c.fx('estrela','#e1f5fe',4,{d:60});await c.t('eu','sx1|sx-1|sx1',800)}c.fala('Valsa dos flocos.')},async c=>{await c.t('tranca','r0|r12|r-8|r0',800,{rep:2});c.fala('Trança de gelo não embaraça.')}],
  r:[async c=>{c.fala('Sua mão é quente demais!');c.fx('gota','#81d4fa',6,{g:50});await c.t('eu','x0|x-6|x0',300)},async c=>{const f=c.obj('floco',tam*.4,c.s.x+c.s.dir*tam*.5,c.s.y-tam*.6,{frente:true});await f.mexe('s0|s1,r90',600);c.fala('Fiz um só para você.');await c.esp(900)}],
  g:async(c,g)=>{c.fala('O senhor aceita um floco?');await c.t('corpo','r0|r14|r0',800)},falas:{ocio:['Fogueira? De longe, obrigada.','Cada floco tem nome.'],solta:['Vou nevar!'],doce:['Gelado, por favor.']},
  dias:[{de:1231,ate:101,o:[async c=>{c.fala('Vovô! Já é ano novo!');await O.danca(c)}]}]},
 jolas:{nome:'Yule Lads',t:'natal',trav:1,de:'Islândia',lenda:'Treze irmãos travessos que descem da montanha, um por noite, de 12 a 24 de dezembro, e vão embora um a um.',alt:.94,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y+tam);const m=c.obj('monteneve',tam,x,y,{frente:true});await m.mexe('sy0|sy1',300);await c.vai(x,y+tam*.5,400);await c.t('cab','r0|r-14|r14|r0',900);await c.vai(x,y,300);c.fala(JOLA().chega)}],
  s:[async c=>{await aoChao(c);c.fala('A mãe está chamando!');await c.anda(c.s.x<W()/2?-tam:W()+tam,2.4);c.some()}],
  o:[async c=>JOLA().faz(c),async c=>JOLA().faz(c),async c=>{c.fala('Somos treze. Você viu os outros doze?');await c.t('cab','r0|r-14|r14|r0',1200)}],
  r:[async c=>{c.fala('Batata no sapato! Quem mandou?');const b=await solta_(c,'bota',tam*.34);await c.esp(400);const p=c.obj('noz',tam*.2,c.s.x+c.s.dir*tam*.55,c.s.y-tam*.36,{frente:true});await p.mexe('y-40|y6,s.6',400);await c.esp(600)},async c=>{c.fala('Não fui eu, foi meu irmão!');await c.t('bd','r0|r-120|r-120|r0',900);await Rz.corre(c)}],
  g:async(c,g)=>{c.fala('Corre que é a lanterna!');await ELENCO.jolas.s[0](c)},falas:{ocio:['Um irmão por noite. Tradição.','Gryla faz uma sopa… suspeita.'],bagunca:['Travessura número treze!','Meu irmão apostou que eu não conseguia!'],solta:['Irmããão!'],doce:['Troco por uma linguiça.']}},
 gryla:{nome:'Grýla',t:'natal',de:'Islândia',lenda:'A ogra das montanhas, mãe dos treze Yule Lads, que procura crianças malcriadas para a sopa.',alt:1.24,
  e:[async c=>{doLado(c);c.fala('Fum, fum… cheiro de malcriação.');for(let i=0;i<3;i++){await c.anda(c.s.x+c.s.dir*tam*1.4,.8);c.fx('bola','#8d6e63',5,{y:2,d:50});await c.t('nariz','s1|s1.25|s1',300)}}],
  s:[async c=>{await aoChao(c);c.fala('A sopa vai queimar!');await c.anda(c.s.x<W()/2?-tam*1.3:W()+tam*1.3,1.2);c.some()}],
  o:[async c=>{const k=c.obj('caldeirao',tam*.85,c.s.x+c.s.dir*tam*.8,c.s.y,{frente:true});await k.mexe('s0|s1',300);for(let i=0;i<4;i++){c.fx('bola','#ccff90',2,{x:60,y:50,ang:-1.57,d:40});await c.t('bd','r0|r-24|r10|r0',620)}c.fala('Está rala. Falta um malcriado.')},async c=>{const f=atores.find(a=>a.id==='jolas'&&livreSocial(a));c.fala('MENINOS! PARA CASA!');anel(c.s.x,c.s.y-c.s.h*.6,'#ffcc80',tam*2,900);if(f)interromper(f,async k=>{await tremer(k);k.fala('Já vou, mãe!');await k.anda(c.s.x-tam,2)});await c.t('bd','r0|r-80|r-60|r-80|r0',1500)}],
  r:[async c=>{c.fala('Você lavou atrás da orelha?');await c.t('cab','r0|r12|r12|r0',1200)},async c=>{c.f('boca','s1|s1.6|s1',900);c.fala('Eu também já fui bonita. Mentira!');await Rz.ri(c)}],
  g:async(c,g)=>{c.fala('Esse guarda daria um bom caldo.');if(g)interromper(g,async k=>{k.fala('Sou só osso e uniforme, minha senhora!');await tremer(k)});await c.esp(1700);await ELENCO.gryla.s[0](c)},falas:{ocio:['Treze filhos. TREZE.','O gato saiu de novo.'],solta:['Isso é jeito de pegar uma mãe?'],doce:['Vai para a sopa.']}},
 gatoyule:{nome:'Gato de Yule',t:'natal',trav:1,de:'Islândia',lenda:'O Jólakötturinn, um gato enorme que ronda a noite de 24 atrás de quem não ganhou roupa nova.',alt:1.26,
  e:[async c=>{const y=chaoY(),x=xLivre(c);c.poe(x,y);await c.t('eu','o0|o0',200);c.f('corpo','o.05|o.05|o1',2000);await c.esp(1300);c.fala('Miau.',900);await c.t('rabo','r0|r12|r-10|r0',900)},async c=>{doLado(c);await c.anda(xLivre(c),.8);c.fala('Roupa nova? Deixa eu cheirar.')}],
  s:[async c=>{await aoChao(c);c.fala('Tudo em dia. Que pena.');await c.anda(c.s.x<W()/2?-tam*1.4:W()+tam*1.4,1.4);c.some()}],
  o:[async c=>{const v=vizinho(c,9);if(!v)return O.senta(c);await aoChao(c);await c.anda(v.s.x+(c.s.x<v.s.x?-1:1)*tam*.95);const nova=rnd()<.6;c.fala('Isso aí é roupa nova?');if(livreSocial(v))interromper(v,async k=>{k.olha(c.s.x);k.fala(nova?'Novinha! Olha a etiqueta!':'É… vintage!');if(!nova){await tremer(k);const m=k.obj('meia',tam*.28,k.s.x+k.s.dir*tam*.3,k.s.y-tam*.3,{frente:true});await m.mexe('s0|s1',300);k.fala('Ganhei meias! Meias contam!')}await k.esp(700)});await c.esp(3200);c.fala('Hmpf. Passou.')},async c=>{for(let i=0;i<4;i++)await c.t('pd','r0|r-26|r0',300);c.fala('Amolando as unhas no seu rodapé.')}],
  r:[async c=>{c.f('boca','s1|s1.5|s1.5|s1',1100);c.fala('MRRRRAAAU!',1100);await c.t('corpo','sy1|sy1.14|sy1.14|sy1',1100)},async c=>{c.fx('cora','#c6ff00',4,{x:24,y:80,ang:-1.57,d:40});c.fala('Prrr… não conta para ninguém.');await c.t('cab','r0|r14|r14|r0',1500)}],
  g:async(c,g)=>{c.fala('Farda nova, guarda?');if(g)interromper(g,async k=>{k.fala('Passada hoje, senhor gato!');await k.t('corpo','r0|r4|r-4|r0',500,{rep:2})});await c.esp(1800);await ELENCO.gatoyule.s[0](c)},falas:{ocio:['Lã é bom. Quem veste, também.','Sou grande porque o inverno é longo.'],bagunca:['Tapinha. Tapinha. Caiu.','Estava na beirada. Pedia.'],solta:['Me põe. No. Chão.'],doce:['Não uso açúcar. Uso preguiçosos.']},
  dias:[{de:1224,ate:1224,falas:['É hoje. Cadê a roupa nova?'],e:[async c=>{const y=chaoY();c.poe(-tam*1.3,y);c.vira(1);c.fala('Fiscalização da véspera de Natal.');await c.anda(xLivre(c),1)}],o:[async c=>ELENCO.gatoyule.o[0](c)]}]},
 tomte:{nome:'Tomte',t:'natal',bom:1,de:'Suécia, Noruega e Dinamarca',lenda:'O duende do celeiro protege a fazenda; em troca, quer mingau com manteiga na véspera de Natal.',alt:.7,
  e:[async c=>{const x=xLivre(c),y=chaoY(),m=c.obj('pinheiro',tam*.9,x,y,{frente:true});c.poe(x,y);await m.mexe('sy0|sy1',400);await c.anda(x+(rnd()<.5?-1:1)*tam*.8,.8);c.fala('A casa está em ordem?')}],
  s:[async c=>{c.fala('Vou ver os cavalos.');await S.lado(c)}],
  o:[async c=>{c.fala('Mingau!');await c.t('tigela','r0|r-24|r-24|r0',1200);c.fala('Cadê a manteiga? CADÊ A MANTEIGA?');await c.t('gorro','r0|r-10|r10|r0',240,{rep:4})},async c=>{for(let i=0;i<3;i++){c.fx('bola','#d9b45a',3,{y:4,d:36});await c.anda(c.s.x+c.s.dir*tam*.6)}c.fala('Varri o celeiro. Ninguém viu.')}],
  r:[async c=>{c.f('gorro','sy1|sy.6|sy1.15|sy1',600);c.fala('Respeito, tenho 400 anos!');await O.pulinho(c)},async c=>{await c.t('gorro','y0|y-16|y-16|y0',1100);c.fala('Não tem nada embaixo. Segredo.')}],
  g:async(c,g)=>{c.fala('Você cuida da live, eu do celeiro.');await c.t('corpo','r0|r10|r0',900)},falas:{ocio:['Quem trata bem os bichos ganha sorte.','Mingau. Com manteiga. Por cima.'],solta:['Isso dá azar por sete invernos!'],doce:['E o mingau?']},
  dias:[{de:1224,ate:1224,falas:['É hoje o mingau!'],o:[async c=>{const v=vizinho(c,9);c.fala('Véspera de Natal: meu mingau!');await c.esp(1100);if(v&&livreSocial(v))interromper(v,async k=>{k.fala('Com bastante manteiga, prontinho.');await k.t('corpo','r0|r20|r0',800)});await c.t('tigela','s1|s1.3|s1',900);c.fala('Agora a fazenda dorme em paz.');c.fx('cora','#ff80ab',6,{y:60})}]}]},
 cabra:{nome:'Cabra de Yule',t:'natal',bom:1,de:'Suécia e países nórdicos',lenda:'A cabra de palha gigante de Gävle: todo ano montam, e todo ano alguém tenta queimar.',anda:'trote',alt:1.1,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);for(let i=1;i<=5;i++){c.fx('folha','#e8bd55',5,{y:i*18,d:50});await c.t('eu',`sy${(i-1)/5}|sy${i/5}`,220,{fica:1})}c.fala('Montada! Escondam os isqueiros.')}],
  s:[async c=>{await aoChao(c);c.fala('Senti cheiro de fósforo!');await c.anda(c.s.x<W()/2?-tam*1.2:W()+tam*1.2,2);c.some()}],
  o:[async c=>{c.fala('Dia sem incêndio: mais um.');await c.t('cab','r0|r-10|r-10|r0',1100)},async c=>{const v=vizinho(c,7);await c.t('cab','r0|r24|r20',500);if(v&&livreSocial(v)){await c.anda(v.s.x-(v.s.x>c.s.x?1:-1)*tam*.7,1.8);interromper(v,async k=>{k.fala('Ei! Chifre não!');await k.arco(k.s.x+(k.s.x>c.s.x?1:-1)*tam*1.3,k.s.y,tam*.5,520)})}c.fala('Béééé!')}],
  r:[async c=>{c.fx('folha','#e8bd55',14,{y:60});c.fala('Não puxa a palha!');await c.t('corpo','r0|r-5|r5|r0',240,{rep:3})},async c=>{c.fala('Isso na sua mão é fogo?!');await c.t('eu','x0|x-4|x4|x0',100,{rep:8})}],
  g:async(c,g)=>{c.fala('Guarda! Fique perto. O tempo todo.');if(g)interromper(g,async k=>{k.fala('Extintor a postos.');await k.t('bd','r0|r-40|r-40|r0',1100)});await c.esp(1500)},falas:{ocio:['Sou inflamável, mas otimista.','Vela? Longe, por favor.'],solta:['Cuidado, palha!'],doce:['Prefiro feno.']}},
 tio:{nome:'Tió de Nadal',t:'natal',bom:1,de:'Catalunha, Espanha',lenda:'Um tronco de carinha e gorro que as crianças alimentam e cobrem com manta; na véspera, levam paus e… ele solta presentes.',alt:.92,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y);await c.t('eu','x-420,r-1080|x0,r0',1500,{e:'ease-out'});c.fala('Cheguei rolando.')}],
  s:[async c=>{await aoChao(c);c.fala('Volto para o bosque.');await c.t('eu','x0,r0|x520,r1080,o0',1400,{fica:1,e:'ease-in'});c.some()}],
  o:[async c=>{const p=c.obj('noz',tam*.18,c.s.x+c.s.dir*tam*.5,c.s.y-tam*.26,{frente:true});c.fala('Nham! Casca de laranja?');await c.t('boca','s1|s1.6|s.8|s1.4|s1',1100);p.tira();},async c=>{await c.t('eu','x0|x-2|x2|x0',120,{rep:6});c.fala('Está frio. Cadê minha manta?');await c.t('corpo','sy1|sy1.05|sy1',600)}],
  r:[async c=>{c.fala('Ai! Ainda não é dia 24!');await c.t('eu','r0|r-10|r8|r0',420)},async c=>{c.f('gorro','r0|r-20|r16|r0',500);c.fala('Quer cantar para mim?');c.fx('nota','#ffca28',5,{x:26,y:50});await c.esp(1100)}],
  g:async(c,g)=>{c.fala('Sou decoração. E convidado.');if(g)interromper(g,async k=>{k.fala('Um tronco falante. Já vi coisa pior em outubro.');await O.coca(k)});await c.esp(1600)},falas:{ocio:['Dou presente por baixo da manta. Não pergunte.','Me alimenta que eu capricho.'],solta:['Lenha não voa!'],doce:['Guardando para a véspera.']},
  dias:[{de:1224,ate:1225,falas:['Pode bater! É hoje!'],o:[async c=>{c.fala('É hoje! Podem bater!');for(let i=0;i<3;i++){const p=c.obj('pau',tam*.09,c.s.x-c.s.dir*tam*.1,c.s.y-tam*.45,{frente:true});await p.mexe('r-70|r40|r-70',420);c.fx('estrela','#ffeb3b',3,{y:50});await c.t('eu','sy1|sy.88|sy1',240);p.tira(60)}c.fala('Lá vai!');for(let i=0;i<3;i++){const g=c.obj(sorteia(['presente','doce','noz']),tam*.24,c.s.x-c.s.dir*tam*(.6+i*.3),c.s.y,{frente:true});await g.mexe(`x${c.s.dir*30},y-20,s.2|x0,y0,s1`,320)}c.fx('estrela',['#ffd54f','#e53935'],14,{x:-34,y:16});await c.esp(1400)}],r_:1}]},
 olentzero:{nome:'Olentzero',t:'natal',bom:1,de:'País Basco e Navarra',lenda:'O carvoeiro comilão que desce das montanhas na noite de 24 para deixar presentes e carvão.',alt:1.1,
  e:[async c=>{doLado(c);c.fala('Desci a montanha a pé!');await c.anda(xLivre(c),.8);c.fx('bola','#424242',8,{x:-28,y:60,d:40});await c.t('corpo','r0|r10|r0',700)}],
  s:[async c=>{await aoChao(c);c.fala('Agora é subir tudo de novo.');await c.anda(c.s.x<W()/2?-tam*1.2:W()+tam*1.2,.9);c.some()}],
  o:[async c=>{const f=c.obj('fogueira',tam*.6,c.s.x+c.s.dir*tam*.8,c.s.y,{frente:true});await f.mexe('s0|s1',400);f.mexe('s1|s1.08|s1',400,{parte:'chama',rep:5});c.fala('Castanha assada, alguém?');await c.t('bd','r0|r-50|r-40|r-50|r0',2000)},async c=>{c.fala('Comi dois bois no almoço. Pequenos.');await c.t('corpo','s1|s1.06|s1',500,{rep:3})},async c=>darPresente(c,sorteia(['Do alto da montanha!','Se for carvão, foi engano.']),rnd()<.7?'presente':'carvao')],
  r:[async c=>{await c.t('saco','r0|r-14|r8|r0',500);c.fx('bola','#212121',12,{x:-28,y:60,d:60,g:40});c.fala('Olha o carvão!')},async c=>{c.fala('Cheiro de queijo? Onde?');await c.t('cab','r0|r-16|r16|r0',1000)}],
  g:async(c,g)=>{c.fala('Quer carvão para o fogareiro, amigo?');await c.t('bd','r0|r-60|r-60|r0',1200)},falas:{ocio:['Carvão bom é o que estala.','A boina não sai nem com vento.'],solta:['Eu peso, viu?'],doce:['Um só?']},
  dias:[{de:1224,ate:1225,falas:['Hoje eu desço com o saco cheio!'],o:[async c=>{await darPresente(c,'Noite de Olentzero!');await darPresente(c,'Mais um!')}]}]},
 nicolau:{nome:'São Nicolau',t:'natal',bom:1,de:'Países Baixos, Alemanha e Europa Central',lenda:'O bispo generoso de Mira: na noite de 5 para 6 de dezembro deixa doces nos sapatos.',alt:1.16,
  e:[async c=>{doLado(c);await c.anda(xLivre(c),1.3);await c.t('cajado','y0|y-6|y0',400,{rep:2});c.fala('Deixaram os sapatos na porta?')}],
  s:[async c=>{await aoChao(c);c.fala('Sejam bons o ano todo.');await c.t('be','r0|r100|r100|r0',1100);await S.lado(c)}],
  o:[async c=>{await solta_(c,'bota',tam*.36);for(let i=0;i<3;i++){const d=c.obj('doce',tam*.18,c.s.x+c.s.dir*tam*.55,c.s.y-tam*.4,{frente:true});await d.mexe('y-50,r0|y14,r200,s.5,o0',420)}c.fala('Um sapato bem cheio.')},async c=>{const l=c.obj('livro',tam*.45,c.s.x+c.s.dir*tam*.4,c.s.y-c.s.h*.4,{frente:true});await c.t('cab','r0|r12|r12|r0',1500);c.fala(sorteia(['Aqui diz que você ajudou alguém. Muito bem.','Hmm. Página do meio: respondão.']));l.tira()}],
  r:[async c=>{c.fala('Guardo um doce para quem pede com educação.');await c.t('corpo','r0|r8|r0',900)},async c=>{c.fx('estrela','#ffd54f',10,{x:28,y:96});await c.t('cajado','r0|r-8|r8|r0',600)}],
  g:async(c,g)=>{c.fala('Bom trabalho, meu filho.');if(g)interromper(g,async k=>{k.t('quepe','y0|y-12|y-12|y0',1300);k.fala('Obrigado, senhor bispo.');await k.esp(1400)});await c.t('be','r0|r110|r110|r0',1300)},falas:{ocio:['Dar escondido vale em dobro.','O chifrudo anda atrás de mim de novo?'],solta:['Um pouco de respeito com a mitra!'],doce:['Direto para um sapato.']},
  dias:[{de:1205,ate:1206,falas:['É a noite dos sapatos!'],o:[async c=>{for(let i=0;i<2;i++){await ELENCO.nicolau.o[0](c);await c.anda(c.s.x+c.s.dir*tam*1.3)}const k=atores.find(a=>a.id==='krampus'&&livreSocial(a));if(k){c.fala('Comporte-se, Krampus.');interromper(k,async z=>{z.fala('Só uma varadinha?');await z.t('cab','y0|y6|y0',700)})}}]}]},
 lucia:{nome:'Santa Luzia',t:'natal',bom:1,de:'Suécia e Itália',lenda:'Na madrugada de 13 de dezembro atravessa o escuro com uma coroa de velas, levando pãezinhos de açafrão.',alt:1,
  e:[async c=>{doLado(c);const t=setInterval(()=>c.fx('bola',['#ffe082','#fff59d'],1,{y:104,ang:-1.57,d:26,t:7}),240);try{await c.anda(xLivre(c),1.2)}finally{clearInterval(t)}anel(c.s.x,c.s.y-c.s.h*.9,'#ffe082',tam*1.5,1100);c.fala('A luz chegou.')}],
  s:[async c=>{await aoChao(c);c.fala('Já amanhece.');await c.t('chamas','s1|s0',700,{fica:1});await S.lado(c)}],
  o:[async c=>{await darPresente(c,'Pãozinho de açafrão?','biscoito')},async c=>{c.f('chamas','sy1|sy1.3|sy.9|sy1',400,{rep:4});for(let i=0;i<3;i++){anel(c.s.x,c.s.y-c.s.h*.95,'#ffe082',tam*(.8+i*.3),900);await c.esp(420)}c.fala('Ninguém fica no escuro.')}],
  r:[async c=>{c.fala('Cuidado, as velas são de verdade!');await c.t('coroa','r0|r-5|r5|r0',500)},async c=>{c.fx('estrela','#fff59d',12,{y:100});await c.t('corpo','r0|r10|r0',900)}],
  g:async(c,g)=>{c.fala('Sua lanterna está fraca. Eu ajudo.');if(g){anel(g.s.x,g.s.y-g.s.h*.5,'#ffe082',tam*1.5,1000);interromper(g,async k=>{k.fala('Agora sim! Dá para ver até o fim da noite.');await k.esp(1300)})}await c.esp(1500)},falas:{ocio:['A noite mais longa também passa.','Equilíbrio é tudo. São quatro velas.'],solta:['As velas!'],doce:['De açafrão, combina.']},
  dias:[{de:1213,ate:1213,falas:['Hoje é o meu dia.'],o:[async c=>{c.fala('É dia de Santa Luzia!');for(const v of atores)if(v!==c.m&&livreSocial(v)&&v.d.bom)interromper(v,async k=>{k.olha(c.s.x);k.fx('estrela','#ffe082',4,{y:90});await k.t('cab','r0|r-6|r6|r0',1600)});await ELENCO.lucia.o[1](c)}]}]},
 christkind:{nome:'Christkind',t:'natal',bom:1,de:'Alemanha, Áustria e Suíça',lenda:'A criança de asas e cachos dourados que traz os presentes na véspera; ninguém a vê, só se ouve o sininho.',anda:'flutua',voa:1,alt:.96,
  e:[async c=>{const x=xLivre(c);c.poe(x,chaoY()-tam*.5);await c.t('eu','o0|o0',100);c.fala('Blim, blim!',900);c.fx('estrela','#ffe082',14,{d:80});c.f('asae','r0|r12|r0',260,{rep:6});await c.t('eu','o0,y-40|o1,y0',1400)}],
  s:[async c=>{c.fala('Você não me viu.');await c.t('sino','r0|r20|r-20|r0',260,{rep:3});c.fx('estrela','#ffe082',16,{d:80});await c.t('eu','o1|o0',700,{fica:1});c.some()}],
  o:[async c=>{const p=c.obj('pinheiro',tam*.95,c.s.x+c.s.dir*tam*.9,chaoY(),{frente:true});await p.mexe('sy0|sy1',500);c.fx('estrela',['#ffd54f','#fff'],12,{x:60,y:70});c.fala('Psiu. Ninguém entra na sala ainda.');await c.esp(1600)},async c=>{for(let i=0;i<3;i++){await c.t('sino','r0|r22|r-22|r0',400);c.fx('nota','#ffca28',2,{x:28,y:40})}}],
  r:[async c=>{c.fala('Ops, me viram!');await c.t('eu','o1|o.1|o1',900)},async c=>{c.f('asae','r0|r20|r0',180,{rep:6});c.f('asad','r0|r-20|r0',180,{rep:6});c.fx('estrela','#fff8e1',12);await c.arco(c.s.x,c.s.y,tam*.8,1100)}],
  g:async(c,g)=>{c.fala('Blim! Só o senhor ouviu.');if(g)interromper(g,async k=>{k.fala('Um sininho? Deve ser o vento.');await k.t('cab','r0|r-12|r12|r0',1100)});await c.esp(1400)},falas:{ocio:['Quando toca o sino, já fui embora.','Deixei uma pena dourada.'],solta:['Eu flutuo, tudo bem.'],doce:['Vou deixar debaixo da árvore.']},
  dias:[{de:1224,ate:1224,falas:['É a noite do sininho.'],o:[async c=>{await ELENCO.christkind.o[0](c);await darPresente(c,'Blim! Já pode abrir.')}]}]},
 marilwyd:{nome:'Mari Lwyd',t:'natal',trav:1,de:'País de Gales',lenda:'A égua de crânio e fitas que bate de porta em porta desafiando para um duelo de rimas: se ganhar, entra.',anda:'flutua',alt:1.12,
  e:[async c=>{const x=xLivre(c),y=chaoY(),p=c.obj('portawc',tam*.9,x,y);p.style.filter='hue-rotate(200deg) saturate(.7)';c.poe(x,y);c.f('eu','o0|o0',1500);for(let i=0;i<3;i++){c.fala('TOC!',360);await p.mexe('r0|r-2|r2|r0',400)}p.mexe('sx1|sx.15',500,{parte:'porta'});await c.t('eu','s.8,o0|s1,o1',500);await c.anda(x+tam,1);c.fala('Quem não rima, abre a porta!')}],
  s:[async c=>{await aoChao(c);c.fala('Perdi na rima. Vou ao vizinho.');await c.anda(c.s.x<W()/2?-tam*1.2:W()+tam*1.2,1.1);c.some()}],
  o:[async c=>{const v=vizinho(c,12),r=sorteia([['Trago fita, trago guizo, trago frio na carroça…','…e eu trago um bom aviso: hoje aqui ninguém almoça!'],['Bato à porta, bato o dente, quem responde ao meu refrão?','Eu respondo, minha gente: não tem vaga no salão!'],['Sou de osso, sou de pano, sou visita de janeiro!','Volte então no fim do ano e me avise em fevereiro!']]);if(!v)return c.fala(r[0],3200);c.olha(v.s.x);c.fala(r[0],3200);c.f('boca','r0|r14|r0',260,{rep:9});await c.esp(3000);if(livreSocial(v))interromper(v,async k=>{k.olha(c.s.x);k.fala(r[1],3200);await k.t('eu','y0|y-4|y0',320,{rep:5});await k.esp(1300)});await c.esp(3000);c.fala(sorteia(['Boa! Empatamos.','Essa eu não tinha.']))},async c=>{await c.t('boca','r0|r18|r0',150,{rep:8});c.fala('Clac clac clac!')}],
  r:[async c=>{c.f('boca','r0|r22|r0',150,{rep:7});await c.t('cab','x0|x14|x-4|x0',500,{rep:2});c.fala('Nhec!')},async c=>{c.fala('Rima com “clique”, se consegue. Chique!');await O.danca(c)}],
  g:async(c,g)=>{c.fala('Ô seu guarda da lanterna, deixe entrar a minha perna!');await c.esp(2200);if(g)interromper(g,async k=>{k.fala('Com essa rima tão moderna… tá, só hoje. Vai, eterna!',3000);await k.esp(2600)});await c.esp(2600)},falas:{ocio:['Rimar é abrir porta.','As fitas são novas.'],bagunca:['Tiro daqui, ponho ali: rima com colibri!'],solta:['No ar não rimo!'],doce:['Doce rima com foi-se.']},
  dias:[{de:1225,ate:106,falas:['É a temporada das portas!'],o:[async c=>ELENCO.marilwyd.o[0](c)]}]},
 scrooge:{nome:'Scrooge',t:'natal',de:'Londres, Inglaterra',lenda:'O avarento do conto de Natal de Dickens, de 1843: na noite de 24 recebe três fantasmas e acorda generoso no dia 25.',alt:1.04,
  e:[async c=>{doLado(c);c.fala(generoso()?'Feliz Natal! Feliz Natal a todos!':'Bobagem! Quanto custa essa neve?');await c.anda(xLivre(c),generoso()?1.8:.8);if(generoso())await O.pulinho(c)}],
  s:[async c=>{await aoChao(c);c.fala(generoso()?'Vou comprar o maior peru da praça!':'Tempo é dinheiro!');await S.lado(c)}],
  o:[async c=>{if(generoso())return darPresente(c,'Fique com o troco!');c.fala('Uma moeda, duas moedas…');for(let i=0;i<3;i++){c.fx('bola','#ffca28',1,{x:32,y:30,ang:-1.57,d:26});await c.t('bolsa','y0|y-4|y0',420)}c.fala('Pisca-pisca gasta luz!')},async c=>{if(generoso())return O.danca(c);c.fala('Férias no Natal? Todo ano isso.');await c.t('cab','r0|r-10|r9|r0',900)}],
  r:[async c=>{c.fala(generoso()?'Um abraço! É de graça!':'Tire a mão da minha bolsa!');await c.t('bd',generoso()?'r0|r-60|r-60|r0':'r0|r40|r40|r0',1000)},async c=>{c.f('gorro','y0|y-14|y0',420);c.fala(generoso()?'Hoje eu pago o carvão!':'Isso amassou. São dois xelins.');await c.esp(900)}],
  g:async(c,g)=>{c.fala(generoso()?'Tome, guarda, um aumento!':'Hora extra? Nem pensar.');if(g)interromper(g,async k=>{k.fala(generoso()?'Pode repetir isso gravando?':'Eu nem trabalho para o senhor.');await k.esp(1300)});await c.esp(1600)},falas:{ocio:['Economia é tudo.','Apague essa vela.'],solta:['Isso vai ser cobrado!'],doce:['Grátis? Então dois.']},
  dias:[{de:1224,ate:1224,o:[async c=>{for(const [n,t,r] of [[1,'Eu sou o Natal passado…','Eu era um menino…'],[2,'Eu sou o Natal presente…','Eles riem sem mim?'],[3,'…','E esse futuro… dá para mudar?']]){const l=c.obj('lencol',tam*.62,c.s.x+c.s.dir*tam*.95,c.s.y-tam*.15,{frente:true});await l.mexe('y40,o0|y0,o.9',500);l.mexe('y0,o.9|y-8,o.9|y0,o.9',900,{rep:2});if(n<3){c.fala(['(fantasma) {fala}',{fala:traduz(t)}],1300);await c.esp(1300)}else{await tremer(c)}c.fala(r,1400);await c.esp(1400);l.tira()}c.fala('Eu vou mudar! Eu juro!');await O.pulinho(c)}]},{de:1225,ate:1226,falas:['Que dia é hoje? É Natal!'],o:[async c=>darPresente(c,'Feliz Natal! Eu pago!')]}]},
 biscoito:{nome:'Biscoito de gengibre',t:'natal',bom:1,trav:1,de:'Alemanha e Inglaterra',lenda:'Saiu do forno correndo e nunca mais parou: todo mundo quer uma mordida.',alt:.72,
  e:[async c=>{doLado(c);c.fala('Não me pegam!');await c.anda(xLivre(c),3);neveFx(c,8);await c.t('eu','r0|r-14|r0',300)}],
  s:[async c=>{await aoChao(c);c.fala('Estão me cheirando! Tchau!');await c.anda(c.s.x<W()/2?-tam:W()+tam,3.4);c.some()}],
  o:[async c=>{const v=vizinho(c,8);c.fala('Você está me olhando com fome?');await tremer(c);if(v&&livreSocial(v))interromper(v,async k=>{k.fala('Eu? Nããão… só um bracinho?');await k.anda(c.s.x,1.4)});await c.anda(c.s.x+(c.s.x<W()/2?1:-1)*tam*4,3)},async c=>{c.fx('bola',['#e53935','#43a047'],4,{y:70,g:50});c.fala('Perdi um botão de confeito!');await c.t('corpo','r0|r40|r40|r0',1200)},async c=>{for(let i=0;i<3;i++)await c.t('eu','r0|r12|r-12|r0',360);c.fala('Alongamento crocante.')}],
  r:[async c=>{c.fx('bola','#b8703a',10,{y:60,g:60});c.fala('Migalha! Você tirou migalha!');await Rz.corre(c)},async c=>{c.fala('Sem mordida, só cócega!');await Rz.ri(c)}],
  g:async(c,g)=>{c.fala('Guarda, tem gente querendo me comer!');if(g)interromper(g,async k=>{k.fala('Proteção a testemunha… humm, cheira bem.');await k.t('cab','r0|r12|r0',900)});await c.esp(1200);await c.anda(c.s.x+c.s.dir*tam*3,3)},falas:{ocio:['Leite? Onde? Não!','Sou crocante por fora e por dentro.'],bagunca:['Correndo com o seu botão!'],solta:['Vou esfarelar!'],doce:['Isso é meu primo!!!']}},
 kalli:{nome:'Kallikantzaros',t:'natal',trav:1,de:'Grécia, Chipre e Bálcãs',lenda:'Duende das profundezas que serra a árvore que segura o mundo; sobe de 25/12 a 6/1 para fazer travessura e, enquanto isso, a árvore se cura.',alt:.84,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(x,y+tam);c.fx('bola','#5d4037',12,{y:110,d:50});await c.vai(x,y,350,'cubic-bezier(.2,1.6,.5,1)');c.fala('Subi! Cadê a chaminé aberta?');await c.arco(x+(rnd()<.5?-1:1)*tam,y,tam*.6,420)}],
  s:[async c=>{await aoChao(c);c.fala('O sol! O sol! Para baixo!');c.fx('bola','#5d4037',12,{y:4,d:50});await c.vai(c.s.x,c.s.y+tam*1.1,500,'ease-in');c.some()}],
  o:[async c=>{const a=c.obj('arvmundo',tam*.6,c.s.x+c.s.dir*tam*.95,c.s.y);await a.mexe('sy0|sy1',400);for(let i=0;i<6;i++){c.fx('bola','#d7b98e',2,{x:50,y:34,g:40});await c.t('serra','x0|x9|x-5|x0',330)}c.fala('Falta só um tequinho para o mundo cair!');await a.mexe('r0|r-2|r2|r0',400)},async c=>{c.fala('Um, dois… não sei contar até três!');for(let i=0;i<2;i++)await c.t('be','r0|r100|r0',520);await O.coca(c)},async c=>{const v=vizinho(c,8);if(!v||!livreSocial(v))return O.pulinho(c);await c.anda(v.s.x-(v.s.x>c.s.x?1:-1)*tam*.6,2);interromper(v,async k=>{k.fala('Quem apagou a lareira?!');await k.t('cab','r0|r-14|r14|r0',800)});c.fala('Hihihi! Fui eu!');await Rz.ri(c)}],
  r:[async c=>{c.fala('Conta os furos da peneira! Um, dois…');await O.coca(c)},async c=>{c.f('boca','s1|s1.5|s1',500);c.fala('Grrr-hihihi!');await c.arco(c.s.x-c.s.dir*tam,c.s.y,tam*.7,460)}],
  g:async(c,g)=>{c.fala('Luz! Queima! Hihihi!');await c.t('eu','x0|x-4|x4|x0',100,{rep:6});await ELENCO.kalli.s[0](c)},falas:{ocio:['Quase derrubei o mundo ano passado.','A árvore sarou de novo. Que raiva.'],bagunca:['Bagunça das profundezas!','Vou serrar este aqui!'],solta:['Pra cima não! Pra baixo!'],doce:['Melado! Gruda na serra!']},
  dias:[{de:1225,ate:106,falas:['Doze noites de bagunça!'],o:[async c=>ELENCO.kalli.o[2](c)]}]},
 palhaco:{nome:'Palhaço da Folia de Reis',t:'natal',bom:1,trav:1,de:'Brasil',lenda:'Mascarado que protege a bandeira e diverte as casas da folia, do Natal ao dia de Reis.',alt:1.08,
  e:[async c=>{doLado(c);const x=xLivre(c);c.fx('nota',['#fdd835','#e53935','#43a047'],5,{y:90});c.fala('Ô de casa! A folia chegou!');while(Math.abs(c.s.x-x)>ritmo()*.9){c.olha(x);await c.arco(passinho(c,x,ritmo()*.9),c.s.y,tam*.3,360)}c.f('eu','r0|r360',500);await c.arco(c.s.x,c.s.y,tam*.8,560)}],
  s:[async c=>{await aoChao(c);c.fala('Obrigado pela oferta! Até a próxima casa!');await c.t('corpo','r0|r28|r28|r0',900);await c.anda(c.s.x<W()/2?-tam*1.1:W()+tam*1.1,1.8);c.some()}],
  o:[async c=>{const b=c.obj('bandeira',tam*.55,c.s.x+c.s.dir*tam*.75,c.s.y);await b.mexe('sy0|sy1',300);c.fala('A bandeira ninguém leva!');for(let i=0;i<3;i++)await c.t('bd','r-40|r-110|r-20|r-40',460);await b.mexe('r0|r-5|r5|r0',500)},async c=>{c.fala(sorteia(['Seu dono da casa, bom coração: me vê uma prosa e um pedaço de pão!','Vim de longe, vim a pé: quem me vê sabe quem é!','Pulo alto, caio em pé, só não danço sem café!']),3400);for(let i=0;i<4;i++){c.f('pe','r0|r-50|r0',340);await c.arco(c.s.x+(i%2?-1:1)*tam*.3,c.s.y,tam*.3,420)}}],
  r:[async c=>{c.f('gorro','r0|r-20|r20|r0',400);c.f('eu','r0|r360',600);await c.arco(c.s.x,c.s.y,tam*.9,640);c.fala('Cambalhota de folião!')},async c=>{c.fala('Tira a mão da máscara, que dá azar!');await c.t('bd','r0|r-60|r20|r0',600)}],
  g:async(c,g)=>{c.fala('Seu guarda, a folia pede licença!');if(g)interromper(g,async k=>{k.fala('Pode entrar! Tem café na guarita.');await O.danca(k)});await O.danca(c)},falas:{ocio:['Sete dias, sete casas, sete cafés.','A máscara é de couro. O riso é meu.'],bagunca:['Palhaço também arruma: do meu jeito!'],solta:['Voei no refrão!'],doce:['Oferta aceita!']},
  dias:[{de:1224,ate:106,falas:['A folia está na rua!'],o:[async c=>ELENCO.palhaco.o[0](c),async c=>ELENCO.palhaco.o[1](c)]}]},
 hotei:{nome:'Hoteiosho',t:'natal',bom:1,de:'Japão',lenda:'O monge risonho da fortuna, de barriga de fora e saco sem fundo; dizem que tem olhos atrás da cabeça para vigiar as crianças.',alt:1.08,
  e:[async c=>{doLado(c);c.fala('Ha, ha, ha!');await c.anda(xLivre(c),.7);await c.t('corpo','s1|s1.06|s1',240,{rep:5})}],
  s:[async c=>{c.fala('O saco me espera. Ha, ha!');await aoChao(c);await c.t('saco','s1|s1.7|s1.7',500,{fica:1});await c.t('eu','s1|s.15,o0',500,{fica:1});c.some()}],
  o:[async c=>{const v=vizinho(c,9);c.vira(-c.s.dir);c.fala('Estou de costas, mas estou vendo…',2200);if(v&&livreSocial(v))interromper(v,async k=>{k.fala('Como ele sabe?!');await tremer(k)});await c.esp(1900);c.vira(-c.s.dir)},async c=>{await c.t('saco','r0|r-10|r10|r0',400,{rep:2});await darPresente(c,'Do saco sem fundo!')},async c=>{for(let i=0;i<4;i++)await c.t('leque','r0|r-20|r16|r0',320);c.fala('Brisa de fortuna.')}],
  r:[async c=>{c.fala('Barriga esfregada, sorte dobrada!');c.fx('estrela','#ffd54f',10,{y:40});await c.t('corpo','s1|s1.08|s1',260,{rep:5})},async c=>{c.f('boca','s1|s1.4|s1',220,{rep:5});c.fala('Ha, ha, ha, ha!');await c.t('eu','y0|y-4|y0',220,{rep:6})}],
  g:async(c,g)=>{c.fala('Você vigia na frente, eu atrás. Ha!');await c.t('leque','r0|r-30|r20|r0',500,{rep:2})},falas:{ocio:['Rir não pesa no saco.','Vejo você. Pelas costas.'],solta:['Ha! Peso de sorte!'],doce:['Cabe na barriga!']}},
 kakamotobi:{nome:'Kakamotobi',t:'natal',bom:1,de:'Gana',lenda:'Os mascarados coloridos do Fancy Dress desfilam pelas ruas do Natal ao dia 1º de janeiro.',alt:1.06,
  e:[async c=>{doLado(c);const x=xLivre(c);c.fx('nota',['#fdd835','#ec407a','#7cb342'],8,{y:90,d:90});c.fala('Abram a rua!');while(Math.abs(c.s.x-x)>ritmo()*.8){c.olha(x);c.f('eu','r0|r-10|r10|r0',420);await c.anda(passinho(c,x,ritmo()*.75),1.5)}await O.danca(c)}],
  s:[async c=>{await aoChao(c);c.fala('O desfile continua!');c.f('eu','r-8|r8|r-8',400,{rep:12});await c.anda(c.s.x<W()/2?-tam*1.1:W()+tam*1.1,1.4);c.some()}],
  o:[async c=>{for(const a of atores)if(a!==c.m&&livreSocial(a)&&Math.abs(a.s.x-c.s.x)<tam*4)interromper(a,async k=>{k.olha(c.s.x);await O.danca(k)});c.fala('Segue o passo!');await O.danca(c)},async c=>{c.f('be','r0|r120|r120|r0',900);c.f('bd','r0|r-120|r-120|r0',900);await c.t('eu','sx1|sx-1|sx1',900);c.fx('estrela',['#fdd835','#1e88e5','#ec407a'],12);c.fala('Quem está por trás da máscara?')}],
  r:[async c=>{c.f('eu','r0|r360',500);await c.arco(c.s.x,c.s.y,tam*.8,560);c.fala('Pirueta!')},async c=>{c.fala('Sem espiar!');await c.t('cab','r0|r-16|r16|r0',700)}],
  g:async(c,g)=>{c.fala('O senhor tem ritmo?');if(g)interromper(g,async k=>{await O.danca(k);k.fala('Ninguém filma isso. Ah, é.')});await O.danca(c)},falas:{ocio:['Cor nunca é demais.','A banda está logo atrás.'],solta:['No ar eu também danço!'],doce:['Energia para o desfile!']},
  dias:[{de:1225,ate:101,falas:['Começou o desfile!'],o:[async c=>ELENCO.kakamotobi.o[0](c)]}]},
 jackfrost:{nome:'Jack Frost',t:'natal',trav:1,de:'Inglaterra e norte da Europa',lenda:'O espírito do gelo que desenha folhas brancas nas janelas e belisca narizes.',alt:.98,
  e:[async c=>{const x=xLivre(c),y=chaoY();c.poe(rnd()<.5?-tam:W()+tam,y);c.olha(x);const t=setInterval(()=>c.fx('estrela','#e1f5fe',1,{x:-20,y:4,d:20}),90);c.f('pe','r-20|r-20',1500);try{await c.vai(x,y,1500,'ease-out')}finally{clearInterval(t)}c.fala('Patinei até aqui.')}],
  s:[async c=>{c.fala('Vento norte, me leva!');c.fx('estrela','#e1f5fe',20,{d:90});await c.t('eu','r0,s1|r720,s.1,o0',900,{fica:1});c.some()}],
  o:[async c=>{await geada(c)},async c=>geada(c),async c=>{const v=vizinho(c,8);if(!v||!livreSocial(v))return O.pulinho(c);await c.anda(v.s.x-(v.s.x>c.s.x?1:-1)*tam*.6,2);interromper(v,async k=>{k.fala('Ai, meu nariz! Gelou!');await tremer(k)});c.fala('Beliscão de gelo!')}],
  r:[async c=>{anel(c.s.x,c.s.y-c.s.h*.5,'#81d4fa',tam*1.4);c.fx('estrela','#e1f5fe',16,{d:80});c.fala('Congelou o mouse?');await c.t('eu','y0|y-10|y0',420)},async c=>{const x=c.s.x;for(let i=0;i<3;i++)await c.vai(x+(i%2?-1:1)*tam*1.2,c.s.y,380,'ease-in-out');c.fala('Gelo liso!')}],
  g:async(c,g)=>{c.fala('Escorrega aí, guarda!');if(g)interromper(g,async k=>{await k.t('eu','r0|r-14|r80,y4',520,{fica:1});k.fala('Quem congelou o corredor?!');await k.esp(900);await k.t('eu','r80,y4|r0',500)});await c.esp(1500);await ELENCO.jackfrost.s[0](c)},falas:{ocio:['Toda janela é uma tela.','Nariz vermelho? Assinatura minha.'],bagunca:['Congelei e soltou!','Desliza que é uma beleza!'],solta:['Vou virar granizo!'],doce:['Congela e guarda.']},
  dias:[{de:1221,ate:1222,falas:['O inverno do norte começou hoje!'],o:[async c=>{await geada(c);await geada(c)}]}]},
});
// Scrooge acorda outro no dia 25 (e fica assim)
const generoso=()=>{const m=hojeMD();return m>=1225||m<=106};
// Jack Frost: folhas de gelo no canto de um cartão (somem sozinhas)
async function geada(c){const l=cartoes().filter(q=>q.top>60&&q.top<H()-80&&q.width>160),vs=videos();const q=l.length&&sorteia(l);await c.t('pincel','r0|r-40|r20|r-40|r0',900);if(!q||emVideo({left:q.left,top:q.top-4,right:q.left+tam*.5,bottom:q.top+tam*.34},vs)){c.fala('Desenhei no ar.');return}
 const e=D.createElement('div');e.className='pers-teia';const s=tam*.5;e.style.cssText=`left:${q.left}px;top:${q.top-s*.3}px;width:${s}px;height:${s}px`;e.innerHTML=`<svg viewBox="0 0 90 90">${li('M2 2Q40 30 84 34M2 2Q30 40 34 84M2 2l60 60M24 18l10-12M40 26l12-10M58 31l14-9M18 24L6 34M27 40L16 52M31 58l-9 14M30 30l14 2M30 30l2 14M46 46l14 1M46 46l1 14','#e1f5fe',3)}</svg>`;raiz.appendChild(e);e.animate([{transform:'scale(0)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:1500,easing:'ease-out'});setTimeout(()=>e.remove(),24000);c.fala('Renda de gelo. Obra-prima.')}
// os 13 irmãos: um chega por noite de 12 a 24/12 e vai embora, na mesma ordem, de 25/12 a 6/1
const IRMAOS=[['Stekkjastaur','Estorva-ovelhas'],['Giljagaur','Espia da ravina'],['Stúfur','Baixinho'],['Þvörusleikir','Lambe-colher'],['Pottaskefill','Raspa-panela'],['Askasleikir','Lambe-tigela'],['Hurðaskellir','Bate-porta'],['Skyrgámur','Devora-coalhada'],['Bjúgnakrækir','Ladrão de linguiça'],['Gluggagægir','Espião de janela'],['Gáttaþefur','Fareja-porta'],['Ketkrókur','Gancho de carne'],['Kertasníkir','Ladrão de velas']];
const JFAZ=[async c=>{c.fala('Cadê as ovelhas? Só tem gente!');await O.olha(c)},async c=>{c.fala('Espuma de leite… onde?');await O.senta(c)},async c=>{await c.t('eu','sy1|sy.7|sy1',500);c.fala('Eu alcanço! Não alcanço.')},async c=>{const p=c.obj('pau',tam*.08,c.s.x+c.s.dir*tam*.3,c.s.y-tam*.4,{frente:true});await c.t('cab','r0|r8|r-4|r8|r0',1100);c.fala('Colher de pau, minha favorita.');p.tira()},async c=>{const k=c.obj('caldeirao',tam*.5,c.s.x+c.s.dir*tam*.5,c.s.y,{frente:true});await k.mexe('r0|r-14|r10|r0',700);c.fala('Raspei o fundo!')},async c=>{c.fala('Deixou a tigela no chão? Obrigado.');await c.t('corpo','r0|r36|r36|r0',1300)},async c=>{const p=c.obj('portawc',tam*.8,c.s.x+c.s.dir*tam*.8,c.s.y);for(let i=0;i<3;i++){await p.mexe('sx.2|sx1',160,{parte:'porta'});c.fala('BLAM!',360);await c.esp(260)}},async c=>{c.fala('Tem coalhada nesta tela?');await O.coca(c)},async c=>{c.fala('Linguiça defumada, vem cá!');await c.t('gancho','r0|r-60|r20|r0',800)},async c=>{c.fala('Estou espiando a sua janela.');c.f('olhos','s1|s1.4|s1.4|s1',1500);await O.olha(c)},async c=>{await c.t('cab','r0|r-14|r-10|r-14|r0',1300);c.fala('Snif… pão folhado!')},
 async c=>{c.fala('Desço o gancho pela chaminé…');await c.t('gancho','y0|y-20,r-30|y30,r20|y0,r0',1500);const m=c.obj('osso',tam*.3,c.s.x+c.s.dir*tam*.5,c.s.y-tam*.3,{frente:true});await m.mexe('y0|y-60',500);c.fala('Peguei o pernil!')},async c=>{c.el.classList.add('vela');c.fala('Uma vela! Que linda. É minha.');await c.t('bd','r0|r-30|r-20|r-30|r0',1500);c.fx('bola','#ffb300',4,{x:30,y:60,ang:-1.57,d:30,t:7});await c.esp(700)}];
function JOLA(){const m=hojeMD();let n;if(m>=1212&&m<=1224)n=m-1212;else if(m>=1225||m<=106)n=Math.min(12,m>=1225?m-1225:m+6);else n=Math.floor(rnd()*13);const [is,pt_]=IRMAOS[n],quem={nome:is,apelido:traduz(pt_)},indo=m>=1225||m<=106;return {n,chega:indo?['Sou {nome}, o {apelido}. Hoje eu volto para a montanha.',quem]:m>=1212&&m<=1224?['Cheguei hoje! {nome}, o {apelido}.',quem]:['{nome}, o {apelido}. Cheguei antes!',quem],faz:rnd()<.6?JFAZ[n]:sorteia(JFAZ)}}

// ------------------------------------------------------------------ cenas de mais de um
async function dormir(c){await aoChao(c);c.f('olhos','sy1|sy.1',500,{fica:1});c.fala('Zzz…',2600);for(let i=0;i<5;i++){c.fx('zz','#b3e5fc',1,{x:12,y:90,ang:-1.1,d:60,ms:1500,t:12});await c.t('eu','r0|r7|r0',900)}}
async function tremer(c){c.f('olhos','s1|s1.25|s1',500);await c.t('eu','x0|x-3|x3|x0',90,{rep:12})}
async function desmaiar(c){c.fala('Aaaah!',800);await c.t('eu','r0|r-10|r-84,y4',620,{fica:1,e:'ease-in'});for(let i=0;i<4;i++){c.fx('estrela','#ffeb3b',2,{y:20,x:-30,d:30});await c.esp(480)}await c.t('eu','r-84,y4|r6|r0',600,{fica:1});c.fala('Isso não vai pro relatório.')}
async function virarSapo(c){c.fx('bola',['#76ff03','#ce93d8'],14,{t:18,d:46});c.f('eu','o0|o0',4600);const k=c.obj('sapo',tam*.5,c.s.x,c.s.y,{frente:true});for(let i=0;i<4;i++){await k.mexe('y0,sy1|sy.8|y-70,sy1.1|y0,sy1',620,{fica:false});if(i===1)c.fala('Croac?!',1200);await c.esp(420)}c.fx('bola',['#76ff03','#ce93d8'],12,{t:18})}
function roubarQuepe(g){if(!g||g.fim)return;interromper(g,async k=>{k.f('quepe','o0|o0',3400);const q=k.obj('quepe',k.s.h*.36,k.s.x,k.s.y-k.s.h*.74,{frente:true});k.fala('Meu quepe!');q.mexe('y0|x60,y-160,r200|x10,y-240,r400|x0,y0,r720',3000);for(let i=0;i<4;i++)await k.arco(k.s.x,k.s.y,tam*.35,700)})}
function teiaNoCanto(q){const e=D.createElement('div');e.className='pers-teia';const s=Math.min(46,q.width*.14);e.style.cssText=`left:${q.left}px;top:${q.top-s*.35}px;width:${s}px;height:${s}px`;e.innerHTML=`<svg viewBox="0 0 90 90">${OBJ.teia[2]}</svg>`;raiz.appendChild(e);e.animate([{transform:'scale(0)'},{transform:'scale(1)'}],{duration:1200,easing:'steps(8)'});setTimeout(()=>e.remove(),25000)}
// conversas próprias de cada dupla (as outras duplas usam as comuns)
const PARES={'curupira+saci':['Meu pé aponta pra lá.','E o meu, só um, pra cá!'],'bruxa+baba':['Vassoura, colega?','Pilão, querida. Mais estável.'],'vampiro+lobisomem':['Nem pense em triângulo amoroso.','Eu só queria um osso.'],'esqueleto+catrina':['Você é de tirar o fôlego.','Nenhum de nós tem fôlego, querido.'],'mumia+zumbi':['Você também acorda tarde?','Mioooolos… bom dia.'],
 'esqueleto+lobisomem':['Por que me olha assim?','Nada… osso do ofício.'],'chorona+banshee':['Buáááá!','IIIIIAAAH! …Dueto lindo.'],'cuca+papao':['A cama é sua, o sono é meu.','Fechado, sócia.'],'mula+dullahan':['(sem comentários)','Te entendo, amiga.'],'boitata+curupira':['A mata está em paz?','Com nós dois? Sempre.'],
 'curupira+caipora':['Prima! E os bichos?','Todos contados.'],'kappa+kasa':['Vai chover?','Tomara! Enche o prato.'],'jiangshi+saci':['Você também só pula?','Eu tenho desculpa, tá?'],'frank+fantasma':['Amigo… cadê corpo?','Você pegou todos, grandão.'],'anansi+bruxa':['Me conta essa receita.','Toda história tem ingrediente secreto.'],
 'gargula+vampiro':['Guardei seu castelo.','E as pombas?'],'chupacabra+lobisomem':['Eu fico com a cabra.','E eu com a fama.'],'vampiro+chupacabra':['Amador.','Eu saí no jornal, tá?'],'jiangshi+zumbi':['Dobre o joelho pra mim.','Nem… sei… o que é… joelho.'],'mumia+frank':['Quem te costurou?','E você, quem embrulhou?']};
Object.assign(PARES,{'boto+iara':['Vai pra festa de novo?','E você, vai cantar de novo?'],'dullahan+leprechaun':['Isso é ouro? AFASTA!','Mais pra mim!'],'pegrande+mapinguari':['Tomou banho este século?','Olha quem fala, borrão.'],});
Object.assign(PARES,{'krampus+nicolau':['Você com os doces, eu com as varas.','Este ano, só os doces.','Nem um sustinho?'],'nozes+ratorei':['Majestade dos esgotos!','Soldadinho de lenha!'],'noel+mamae':['Viu meu outro par de botas?','No seu pé, querido.'],'noel+rena':['Pronta, Cometa?','Nasci pronta. E com fome.'],'noel+nicolau':['Você me parece familiar.','Eu sou você, com mais mil anos de prática.'],'noel+moroz':['Divide o mundo comigo?','Eu fico com a virada, você com a véspera.'],'moroz+snegur':['Está quentinha, minha neta?','Vovô, eu sou de neve!'],'gryla+jolas':['Escovou os dentes?','Só o do meio, mãe.'],'gatoyule+gryla':['Pegou alguém?','Todo mundo ganhou meia. Um horror.'],'befana+reis':['Vocês me chamaram e eu disse não.','E varreu a casa por dois mil anos.'],'olentzero+tio':['Você queima bem?','Nem brinca com isso.'],'biscoito+mamae':['Mãe! Você me assou!','E ficou lindo, meu filho.'],'biscoito+gatoyule':['Eu não sou lã!','Mas é crocante.'],'cabra+tomte':['Vigia a noite toda?','Por um mingau, vigio até o Ano-Novo.'],'kakamotobi+palhaco':['Máscara de Gana!','Máscara de Folia! Bora dançar?'],'neve+snegur':['Você também é de neve?','Prima! De qual nevasca?'],'jackfrost+neve':['Quer um retoque de gelo?','No nariz, por favor.'],'christkind+noel':['Sininho ou chaminé?','Depende do telhado.'],'scrooge+noel':['Quanto você cobra por presente?','Um biscoito.'],'elfo+noel':['Noel, Noel! Acabaram os laços!','Use fita isolante. Vermelha.'],'gryla+krampus':['Vara ou sopa?','Primeiro vara, depois sopa.'],'marilwyd+palhaco':['Bato à porta com meu verso!','E eu respondo no reverso!'],'lucia+tomte':['Trouxe luz para o celeiro.','E pão? Trouxe pão?']});
Object.assign(PARES,{'ceifador+esqueleto':['Você eu já atendi.','E adorei o serviço!'],'corvo+gatopreto':['Crá.','Você parece saboroso.'],'bruxa+gatopreto':['Aí está você! Pro caldeirão… digo, pro colo!','Miau. Atrasada.'],'krasue+dullahan':['Você é o corpo que eu procurava!','E você, a cabeça. Vamos conversar.'],'holandes+kappa':['Marujo, sabe nadar?','Melhor que o seu navio.'],'kelpie+nuckelavee':['Você precisa de um banho.','ÁGUA DOCE NÃO!'],'krampus+papao':['Eu levo na cesta.','Eu espero embaixo da cama.'],'tengu+kasa':['Boa noite, guarda-chuva.','Vai ventar? Por favor, não.'],'corposeco+mumia':['Que creme você usa?','Resina. Três mil anos.'],'medusa+gargula':['Fui eu que fiz você?','Não, sou de fábrica.']});
const PCOM_N=[['Feliz Natal!','Feliz Natal! Guardou rabanada?'],['Já montou a árvore?','Ela é que me montou.'],['Está nevando na tela.','É cenografia. Não conta.'],['O que pediu este ano?','Mais dezembro.'],['Amigo secreto?','Se eu contar, deixa de ser.'],['Vai ter ceia?','Por isso eu vim.']];
const PCOM=[['Fazendo hora extra?','É a semana mais corrida do ano.'],['Você viu o guarda?','Vi. Ele não me viu.'],['Bu.','Bu pra você também.'],['Que fantasia ótima!','Que fantasia?'],['Dividimos o doce?','Dividimos o susto.']];

// ------------------------------------------------------------------ as peças: o que pode ser mexido, e como
// No painel e nas configurações, só o que o palco permite; na live, os overlays que já estão na tela há um tempo (brinquedos).
function pecas() {
  if (naLive()) return brinquedos();
  return seletor(palco().peca)
    .filter((e) => !BAG.has(e) && !e.hasAttribute('data-pers-roubada') && !e.querySelector('video,input,select,textarea,button') && !e.contains(D.activeElement) && !e.matches(':hover'))
    .map((e) => ({ e, q: caixa(e) }))
    .filter(({ q }) => q.width >= 20 && q.width <= 330 && q.height >= 14 && q.height <= 80 && q.top >= 0 && q.bottom < H() - 10 && q.left >= 0 && q.right <= W());
}
// Põe a peça em (x, y, giro) a partir do lugar dela. É uma animação que se SOMA à transformação que ela já tem (posição, zoom, efeito em
// laço…): cancelou, voltou exatamente ao que era.
function poePeca(e, x, y, r, ms = 300, suave = 'ease-in-out') {
  const b = BAG.get(e), z = zoomDe(e), de = b ? b.pos : [0, 0, 0];
  const k = (v) => ({ transform: `translate(${(v[0] / z).toFixed(1)}px,${(v[1] / z).toFixed(1)}px) rotate(${v[2]}deg)` });
  const q = b ? null : caixa(e);
  const a = e.animate([k(de), k([x, y, r])], { duration: Math.max(1, ms), easing: suave, fill: 'forwards', composite: 'add' });
  if (b) {
    if (b.a) b.a.cancel();
    b.a = a;
    b.pos = [x, y, r];
  } else BAG.set(e, { a, pos: [x, y, r], t: performance.now(), q });
  return a.finished.catch(() => {});
}
// no painel, quem vai mexer numa peça passa na frente da barra, mas por TRÁS dos comentários: a camada dele tem um buraco em cada lista
let relRecorte = 0;
function recortarMeio() {
  const b = conf.camada === 'frente' ? '' : textos().map((q) => `M${q.left | 0} ${q.top | 0}V${Math.ceil(q.bottom)}H${Math.ceil(q.right)}V${q.top | 0}Z`).join('');
  const p = b ? `path(evenodd,"M0 0H${W()}V${innerHeight}H0Z${b}")` : '';
  if (meio._corte !== p) meio.style.clipPath = meio._corte = p;
}
function porNoMeio(e) {
  if (!meio) return;
  if (e.parentNode !== meio) meio.appendChild(e);
  recortarMeio();
  if (!relRecorte) relRecorte = setInterval(() => { if (meio && meio.firstChild) recortarMeio(); else { clearInterval(relRecorte); relRecorte = 0; } }, 120);
}
// segurança: nada fica fora do lugar para sempre (o Guarda ou um ajudante arruma antes; se ninguém vier, volta sozinho)
function zelar() {
  if (ROUBO.size) zelarRoubo();
  if (!BAG.size) return;
  const t = performance.now(), lim = naLive() ? (querBrincar() ? 13000 : 0) : guardaLigado() && conf.guarda.ordem ? 120000 : 40000;
  for (const [e, b] of [...BAG]) {
    if (!e.isConnected || !e.getClientRects().length) devolve(e, 0);
    else if (t - b.t > lim) devolve(e, 600);
  }
}

// ------------------------------------------------------------------ a bagunça: os travessos tiram as coisas do lugar e o Guarda (ou um ajudante) põe de volta.
// Só mexe no DESENHO: nada é salvo, o botão continua funcionando onde estiver e tudo volta sozinho. Quem escolhe o que pode ser mexido é
// o palco de cada tela (peca), nunca um campo de digitar, um vídeo ou um botão perigoso.
Object.assign(OBJ, {
  escada: [44, 160, li('M8 158V4M36 158V4', '#a1887f', 5) + li('M8 20h28M8 42h28M8 64h28M8 86h28M8 108h28M8 130h28', '#8d6e63', 4)],
  martelo: [34, 40, li('M17 38V14', '#8d6e63', 5) + re(4, 4, 26, 12, 2, '#78909c') + re(4, 4, 7, 12, 1, '#546e7a')],
  parafuso: [10, 12, el(5, 3, 4.6, 2.6, '#b0bec5') + li('M5 4v7', '#78909c', 2.4)],
  apito: [24, 16, el(9, 9, 7, 6.4, '#ffca28') + re(9, 3, 14, 5, 1.4, '#ffca28') + el(9, 9, 2.4, null, '#6d4c00')],
});
const BAG = new Map();
// ninguém precisa desviar: a camada de quem está mexendo já é recortada onde há comentário (recortarMeio). A PEÇA é que não pode parar em cima de um (textos)
const videos = () => [];
const emVideo = (q, vs) => vs.some((v) => bate(q, v));
const anda_q = (q, dx, dy) => ({ left: q.left + dx, right: q.right + dx, top: q.top + dy, bottom: q.bottom + dy });
// quem corta o que sai dele (overflow): a peça não pode passar da borda
function limites(e) {
  let l = { left: 2, top: 2, right: W() - 2, bottom: H() - 2 };
  for (let p = e.parentElement; p && p !== D.body; p = p.parentElement) {
    const o = getComputedStyle(p);
    if (o.overflowX !== 'visible' || o.overflowY !== 'visible' || o.contain.includes('paint')) {
      const q = caixa(p);
      l = { left: Math.max(l.left, q.left), top: Math.max(l.top, q.top), right: Math.min(l.right, q.right), bottom: Math.min(l.bottom, q.bottom) };
    }
  }
  return l;
}
function cabe(e, q, pts) {
  const l = limites(e),
    vs = textos();
  let [ax, ay] = [0, 0];
  for (const [x, y] of pts) {
    for (let i = 1; i <= 8; i++) {
      const r = anda_q(q, ax + ((x - ax) * i) / 8, ay + ((y - ay) * i) / 8);
      if (r.left < l.left - 1 || r.right > l.right + 1 || r.top < l.top - 1 || r.bottom > l.bottom + 1 || emVideo(r, vs)) return false;
    }
    [ax, ay] = [x, y];
  }
  return true;
}
function devolve(e, ms = 420) {
  const b = BAG.get(e);
  if (!b) return Promise.resolve();
  if (!e.isConnected || !ms) {
    b.a && b.a.cancel();
    BAG.delete(e);
    return Promise.resolve();
  }
  return poePeca(e, 0, 0, 0, ms, 'cubic-bezier(.3,1.4,.5,1)').then(() => {
    const n = BAG.get(e);
    if (n === b) {
      b.a.cancel();
      BAG.delete(e);
    }
  });
}
function devolveTudo(ms = 0) {
  devolveRoubos(ms);
  for (const e of [...BAG.keys()]) devolve(e, ms);
}
// na live eles ficam sempre atrás dos overlays (texto nenhum é tapado)
const naFrente = (c) => {
  if (!naLive()) porNoMeio(c.el);
};
const daPeca = (e) => {
  const b = BAG.get(e),
    q = caixa(e);
  return { x: (q.left + q.right) / 2, y: (q.top + q.bottom) / 2, w: q.width, h: q.height, q, b };
};
const quadroDe = (c, x, y) => ({ left: x - c.s.w * 0.53, right: x + c.s.w * 0.53, top: y - c.s.h * 1.03, bottom: y + 2 });
// chega perto da peça: anda, sobe pela escada/pulo se o caminho não passa por cima de vídeo; senão, aparece lá
async function alcanca(c, e, lado, esc) {
  const p = daPeca(e),
    vs = videos(),
    x = Math.max(tam * 0.5, Math.min(W() - tam * 0.5, p.x + lado * (p.w / 2 + c.s.w * 0.34))),
    y = Math.min(H() - 3, Math.max(c.s.h + 2, p.q.bottom + c.s.h * 0.42));
  if (emVideo(quadroDe(c, x, y), vs)) return null;
  await aoChao(c);
  const y0 = Math.max(c.s.y, y);
  let livreCol = true;
  for (let k = 0; k <= 6; k++) if (emVideo(quadroDe(c, x, y0 + ((y - y0) * k) / 6), vs)) livreCol = false;
  if (livreCol) {
    await c.anda(x, 1.7);
    c.vira(-lado);
    naFrente(c);
    if (y0 - y > tam * 0.35) {
      let o = null;
      if (esc || (naLive() && !c.d.voa)) {
        o = c.obj('escada', tam * 0.42, x, Math.min(H() - 2, y0));
        o.style.height = y0 - y + tam * 0.5 + 'px';
        o.style.top = y - tam * 0.5 + 'px';
        o.firstChild.setAttribute('preserveAspectRatio', 'none');
        c._esc = o;
        await o.mexe('sy0|sy1', 260);
        c.f('eu', 'r-3|r3|r-3', 260, { rep: Math.ceil((y0 - y) / 90) });
        await c.vai(x, y, (y0 - y) * 2.6 + 200, 'linear');
      } else {
        await c.t('eu', 'sy1|sy.7|sy1.12', 300);
        await c.vai(x, y, 260 + (y0 - y) * 0.8, 'cubic-bezier(.2,.8,.4,1)');
      }
    }
  } else {
    c.fx('bola', NAT() ? ['#fff', '#cfe8ff'] : ['#b39ddb', '#7e57c2'], 10, { t: 16 });
    await c.t('eu', 's1|s0,o0', 200, { fica: 1 });
    naFrente(c);
    c.poe(x, y);
    c.vira(-lado);
    c.fx('bola', NAT() ? ['#fff', '#cfe8ff'] : ['#b39ddb', '#7e57c2'], 10, { t: 16 });
    await c.t('eu', 's0,o0|s1,o1', 220, { fica: 1 });
  }
  return { x, y };
}
async function desce(c) {
  if (c._esc) {
    c._esc.tira(400);
    c._esc = null;
  }
  const vs = videos(),
    y = chaoY();
  if (emVideo({ ...quadroDe(c, c.s.x, y), top: c.s.y - c.s.h }, vs)) {
    c.fx('bola', NAT() ? '#fff' : '#7e57c2', 8, { t: 15 });
    await c.t('eu', 's1|s0,o0', 200, { fica: 1 });
    raiz.appendChild(c.el);
    c.poe(c.s.x, y);
    await c.t('eu', 's0,o0|s1,o1', 200, { fica: 1 });
  } else {
    await c.vai(c.s.x, y, Math.max(180, Math.sqrt(Math.max(1, y - c.s.y)) * 22), 'cubic-bezier(.5,0,1,.6)');
    raiz.appendChild(c.el);
    await c.t('eu', 'sy1|sy.8,sx1.15|sy1', 220);
  }
}
const FALA_BAG = () =>
  NAT()
    ? ['Ficava melhor ali!', 'É pra decoração!', 'Só estou ajudando o Noel!', 'Isso é meu presente?']
    : ['Isso ficava melhor ali!', 'Ninguém está vendo…', 'Travessura em andamento!', 'Emprestado, tá?'];
const dizBag = (c) => c.fala(sorteia((c.d.falas || {}).bagunca || FALA_BAG()), 1700);
const acesso = (c, q) => {
  const vs = videos(),
    y = Math.min(H() - 3, Math.max(c.s.h + 2, q.bottom + c.s.h * 0.42)),
    x = (q.left + q.right) / 2;
  return [-1, 1].every((l) => !emVideo(quadroDe(c, Math.max(tam * 0.5, Math.min(W() - tam * 0.5, x + l * (q.width / 2 + c.s.w * 0.34))), y), vs));
};
const perto_ = (c, f) => {
  const l = pecas().filter((a) => acesso(c, a.q) && (!f || f(a.q)));
  if (!l.length) return null;
  l.sort((a, b) => Math.abs((a.q.left + a.q.right) / 2 - c.s.x) - Math.abs((b.q.left + b.q.right) / 2 - c.s.x));
  return sorteia(l.slice(0, Math.min(12, l.length)));
};
// o Guarda já está na página? Metade das vezes ele chega a tempo: cabo de guerra e a peça volta
async function flagra(c, e, lado) {
  const g =
    atores.find((a) => a.id === 'guarda' && !a.fim && !a.saindo && !a.preso && !a.ocup) ||
    atores.find((a) => a !== c.m && ajudante(a) && livreSocial(a) && !a.leva);
  if (!g || rnd() < (g.id === 'guarda' ? 0.35 : 0.6)) return false;
  g.ocup = 1;
  let ok = 0;
  interromper(g, async (k) => {
    try {
      k.fala(g.id === 'guarda' ? 'Larga isso!' : 'Ei! Isso não é seu!', 1100);
      const p = await alcanca(k, e, -lado, false);
      if (!p) return;
      ok = 1;
      for (let i = 0; i < 24 && ok === 1; i++) {
        await k.t('eu', `r${-lado * 0}|r${-lado * 8}|r0`, 220);
      }
      k.fala(
        g.id === 'guarda'
          ? naLive()
            ? 'Cada coisa no seu lugar!'
            : 'Lugar de botão é no lugar do botão!'
          : sorteia(DIZ_AJUDA[g.id] || ['No lugar!']),
        1900,
      );
      await k.esp(700);
      await desce(k);
      k.m.vida += 6000;
    } finally {
      g.ocup = 0;
      ok = ok || -1;
    }
  });
  for (let i = 0; i < 90 && !ok; i++) await c.esp(100);
  if (ok !== 1) return false;
  c.fala('É meu!', 800);
  const [x, y, r] = (BAG.get(e) || { pos: [0, 0, 0] }).pos;
  for (let i = 0; i < 5; i++) {
    poePeca(e, x + (i % 2 ? -1 : 1) * 7, y, r + (i % 2 ? -3 : 3), 150);
    await c.t('eu', `r0|r${lado * 9}|r0`, 230);
  }
  await devolve(e, 300);
  ok = 2;
  c.fx('estrela', '#ffeb3b', 5, { y: 70 });
  c.fala(sorteia(['Tá bom, tá bom…', 'Estraga-prazeres!', 'Eu ia devolver!']), 1200);
  await c.t('eu', 'r0|r70,y4|r0', 560);
  await desce(c);
  await S.foge(c);
  return true;
}
const chamaGuarda = () => {
  proxRonda = Math.min(proxRonda, performance.now() + entre(5, 13) * 1000);
};
const B = {
  // solta um parafuso: a peça fica pendurada torta
  async entorta(c) {
    const a = perto_(c);
    if (!a) return O.cutuca(c);
    const { e } = a,
      l = rnd() < 0.5 ? -1 : 1;
    if (!(await alcanca(c, e, l))) return O.cutuca(c);
    dizBag(c);
    await c.t(l > 0 ? 'be' : 'bd', 'r0|r60|r20|r60|r0', 700);
    const r = l * (naLive() ? entre(2.5, 4.5) : entre(8, 15));
    await poePeca(e, 0, 2, r * 1.6, 200);
    await poePeca(e, 0, 3, r * 0.6, 170);
    await poePeca(e, 0, 3, r, 150);
    const s = c.obj('parafuso', tam * 0.12, c.s.x - l * tam * 0.3, c.s.y - c.s.h * 0.5, { frente: true });
    s.mexe('y0|y40,r300,o0', 800);
    if (await flagra(c, e, l)) return;
    chamaGuarda();
    await c.esp(500);
    await Rz.ri(c);
    await desce(c);
  },
  // empurra para o lado
  async empurra(c) {
    const a = perto_(c);
    if (!a) return O.cutuca(c);
    const { e, q } = a;
    let d = (rnd() < 0.5 ? -1 : 1) * (naLive() ? entre(14, 34) : entre(50, 170));
    if (!cabe(e, q, [[d, 0]])) {
      d = -d;
      if (!cabe(e, q, [[d, 0]])) {
        d = Math.sign(d) * 24;
        if (!cabe(e, q, [[d, 0]])) return B.entorta(c);
      }
    }
    const l = d > 0 ? -1 : 1;
    if (!(await alcanca(c, e, l))) return O.cutuca(c);
    if (emVideo(quadroDe(c, c.s.x + d, c.s.y), videos())) return desce(c);
    dizBag(c);
    const n = 4;
    for (let i = 1; i <= n; i++) {
      c.f('eu', `r0|r${d > 0 ? 12 : -12}|r0`, 420);
      poePeca(e, (d * i) / n, 0, (i % 2 ? 2 : -1) * (i < n), 380);
      await c.vai(c.s.x + d / n, c.s.y, 400);
    }
    if (await flagra(c, e, l)) return;
    chamaGuarda();
    await c.t('cab', 'r0|r-12|r0', 500);
    await desce(c);
  },
  // leva embora na cabeça e larga no chão, longe
  async carrega(c) {
    const l = pecas().filter(({ e, q }) => q.width < 190 && q.height < 56 && acesso(c, q));
    for (let i = 0; i < 7 && l.length; i++) {
      const k = l.splice(Math.floor(rnd() * l.length), 1)[0],
        { e, q } = k,
        cx = (q.left + q.right) / 2,
        cy = (q.top + q.bottom) / 2,
        yc = H() - 6,
        topo = yc - c.s.h * 1.02 - q.height / 2,
        d = (cx < W() / 2 ? 1 : -1) * entre(tam * 2, Math.min(W() * 0.45, tam * 7)),
        X = Math.max(q.width / 2 + 8, Math.min(W() - q.width / 2 - 8, cx + d));
      const vai = cabe(e, q, [
          [0, topo - cy],
          [X - cx, topo - cy],
          [X - cx, yc - q.height / 2 - cy],
        ]),
        fm = anda_q(q, X - cx, yc - q.height / 2 - cy),
        li_ = limites(e);
      if (
        !vai &&
        (emVideo(fm, textos()) ||
          fm.bottom > li_.bottom + 1 ||
          fm.top < li_.top ||
          fm.left < li_.left ||
          fm.right > li_.right ||
          emVideo(quadroDe(c, X, yc), videos()))
      )
        continue;
      const lado = rnd() < 0.5 ? -1 : 1,
        p = await alcanca(c, e, lado);
      if (!p) return O.cutuca(c);
      dizBag(c);
      await c.t('eu', 'y0|y-5|y0', 240, { rep: 2 });
      if (await flagra(c, e, lado)) return;
      if (!vai) {
        const nuv = NAT() ? ['#fff', '#cfe8ff'] : ['#b39ddb', '#7e57c2'];
        c.fx('bola', nuv, 14, { t: 18 });
        const ap = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
        await c.t('eu', 's1|s0,o0', 220, { fica: 1 });
        poePeca(e, X - cx, topo - cy, 0, 1);
        c.poe(X, yc);
        ap.cancel();
        e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
        c.fx('bola', nuv, 14, { t: 18 });
        c.f('be', 'r0|r165', 160, { fica: 1 });
        c.f('bd', 'r0|r-165', 160, { fica: 1 });
        await c.t('eu', 's0,o0|s1,o1', 240, { fica: 1 });
        await c.esp(700);
      } else {
        poePeca(e, 0, topo - cy, 0, 620, 'ease-in');
        await c.vai(cx, yc, 620, 'ease-in');
        c.f('be', 'r0|r165', 160, { fica: 1 });
        c.f('bd', 'r0|r-165', 160, { fica: 1 });
        const v = tam * 1.25,
          ms = (Math.abs(X - cx) / v) * 1000;
        c.olha(X);
        c.el.classList.add('a-passo');
        c.f('eu', 'r-3|r3|r-3', 300, { rep: Math.ceil(ms / 300) });
        poePeca(e, X - cx, topo - cy, 0, ms, 'linear');
        await c.vai(X, yc, ms, 'linear');
        c.el.classList.remove('a-passo');
      }
      c.fala(sorteia(['Pronto. Aqui fica ótimo.', 'Agora é decoração de chão.', 'Quem procurar, acha.']), 1500);
      poePeca(e, X - cx, yc - q.height / 2 - cy, entre(-8, 8), 360, 'ease-in');
      await c.arco(X + (c.s.x < W() / 2 ? 1 : -1) * (q.width / 2 + tam * 0.5), yc, tam * 0.3, 420);
      chamaGuarda();
      raiz.appendChild(c.el);
      await Rz.ri(c);
      return;
    }
    return B.entorta(c);
  },
  // troca duas peças vizinhas de lugar
  async troca(c) {
    const l = pecas().filter((a) => acesso(c, a.q)),
      ps = [];
    for (const a of l)
      for (const b of l)
        if (a !== b && a.e.parentNode === b.e.parentNode && a.q.left < b.q.left && Math.abs(a.q.top - b.q.top) < 8 && b.q.left - a.q.right < 60)
          ps.push([a, b]);
    if (!ps.length) return B.empurra(c);
    const [a, b] = sorteia(ps),
      d = b.q.right - a.q.right,
      f = a.q.left - b.q.left;
    if (!cabe(a.e, a.q, [[d, 0]]) || !cabe(b.e, b.q, [[f, 0]])) return B.entorta(c);
    if (!(await alcanca(c, a.e, -1))) return O.cutuca(c);
    dizBag(c);
    c.f('be', 'r0|r150|r0', 800);
    c.f('bd', 'r0|r-150|r0', 800);
    await Promise.all([poePeca(a.e, d / 2, -12, -8, 330), poePeca(b.e, f / 2, 12, 8, 330)]);
    c.chk();
    await Promise.all([poePeca(a.e, d, 0, 0, 330), poePeca(b.e, f, 0, 0, 330)]);
    c.chk();
    c.fala('Agora adivinha qual é qual.', 1500);
    if (await flagra(c, a.e, -1)) {
      devolve(b.e);
      return;
    }
    chamaGuarda();
    await c.esp(700);
    await desce(c);
  },
  // sobe em cima e pula até a peça balançar
  async gangorra(c) {
    const a = perto_(c, (q) => q.top > c.s.h + 6 && !emVideo(quadroDe(c, (q.left + q.right) / 2, q.top), videos()));
    if (!a) return B.entorta(c);
    const { e, q } = a,
      x = (q.left + q.right) / 2;
    if (q.top < c.s.h + 4 || emVideo(quadroDe(c, x, q.top), videos()) || !(await alcanca(c, e, 1))) return B.entorta(c);
    await c.arco(x, q.top + 2, tam * 0.4, 420);
    c.fala('Uhuuul!', 900);
    for (let i = 0; i < 5; i++) {
      poePeca(e, 0, i % 2 ? 4 : 0, (i % 2 ? 1 : -1) * (naLive() ? 1.2 + i * 0.5 : 3 + i * 1.6), 300);
      await c.arco(x + (i % 2 ? 1 : -1) * q.width * 0.2, q.top + 2, tam * 0.34, 320);
    }
    chamaGuarda();
    if (await flagra(c, e, 1)) return;
    await desce(c);
  },
};
// o Guarda põe tudo no lugar, uma peça de cada vez
async function arrumar(g, max = 9) {
  let n = 0;
  const eu = g.m,
    guarda = eu.id === 'guarda';
  const feitas = new Set();
  while (n < max) {
    for (const e of [...BAG.keys()]) if (!e.isConnected) devolve(e, 0);
    const l = [...BAG.keys()].filter((e) => {
      const d = BAG.get(e).dono;
      return !feitas.has(e) && (!d || d === eu || d.fim || performance.now() - BAG.get(e).dt > 20000);
    });
    if (!l.length) break;
    l.sort((a, b) => Math.abs(daPeca(a).x - g.s.x) - Math.abs(daPeca(b).x - g.s.x));
    const e = l[0];
    feitas.add(e);
    n++;
    const p = daPeca(e),
      b = BAG.get(e);
    b.dono = eu;
    b.dt = performance.now();
    const longe = Math.hypot(b.pos[0], b.pos[1]) > 60;
    if (p.q.bottom < 0 || p.q.top > H()) {
      await devolve(e, 300);
      continue;
    }
    if (!guarda) dizAjuda(g);
    else if (n === 1) g.fala(sorteia(['Quem fez isso?!', 'Eu viro as costas um minuto…', 'De novo? Vamos arrumar.']), 1700);
    const lado = g.s.x < p.x ? -1 : 1,
      ok = await alcanca(g, e, lado, guarda);
    if (!ok && !guarda) {
      await g.t('bd', 'r0|r-140|r0', 500);
      g.fx('estrela', '#fff59d', 6, { x: 18, y: 80, d: 44 });
      await devolve(e, 600);
      g.chk();
      continue;
    }
    if (!ok) {
      const a = g.obj('apito', tam * 0.2, g.s.x + g.s.dir * tam * 0.3, g.s.y - g.s.h * 0.55, { frente: true });
      g.fala('Piiiii! Já pro lugar!', 1300);
      anel(g.s.x, g.s.y - g.s.h * 0.6, '#ffca28', tam);
      await g.t('eu', 'y0|y-4|y0', 260, { rep: 2 });
      a.tira();
      await devolve(e, 600);
      g.chk();
      continue;
    }
    if (longe) {
      if (guarda) g.fala('Isto mora ali.', 1200);
      poePeca(e, b.pos[0], b.pos[1] - 14, 0, 260);
      await g.esp(280);
      const q0 = b.q,
        cx = (q0.left + q0.right) / 2;
      if (g._esc) {
        g._esc.tira(200);
        g._esc = null;
      }
      const alvo = cx + lado * (q0.width / 2 + g.s.w * 0.34),
        yb = Math.min(H() - 3, Math.max(g.s.h + 2, q0.bottom + g.s.h * 0.42)),
        passa = !emVideo(quadroDe(g, alvo, yb), videos());
      if (passa) {
        g.olha(alvo);
        g.el.classList.add('a-passo');
        const ms = Math.max(500, (Math.abs(alvo - g.s.x) / (tam * 1.7)) * 1000);
        const r = devolve(e, ms + 260);
        await g.vai(alvo, g.s.y, ms, 'linear');
        g.el.classList.remove('a-passo');
        await g.vai(alvo, yb, 260);
        await r;
      } else await devolve(e, 700);
    } else {
      const m = g.obj('martelo', tam * 0.24, g.s.x - lado * tam * 0.3, g.s.y - g.s.h * 0.55, { frente: true });
      if (guarda) g.fala('Toc! Toc!', 900);
      for (let i = 0; i < 3; i++) {
        m.mexe('r0|r-50|r8|r0', 230);
        poePeca(e, b.pos[0] * (1 - (i + 1) / 3), b.pos[1] * (1 - (i + 1) / 3), b.pos[2] * (1 - (i + 1) / 3), 180);
        await g.t('bd', 'r0|r-26|r0', 240);
      }
      m.tira(120);
      await devolve(e, 160);
    }
    g.chk();
    g.fx('estrela', '#fff59d', 5, { x: 20, y: 70, d: 36 });
    await desce(g);
  }
  if (n && !guarda) {
    const gd = atores.find((a) => a.id === 'guarda' && !a.fim && !a.saindo);
    if (gd) gd.fala(['Obrigado pela ajuda, {nome}!', { nome: nomeCurto(g.d) }], 1800);
    await Rz.ri(g);
  } else if (n) {
    g.fala(sorteia(['Tudo no lugar. Quase novo.', 'Tela arrumada!', 'E que não se repita!']), 1700);
    await g.t('bd', 'r0|r-140|r-140|r0', 900);
  }
  return n;
}

// ------------------------------------------------------------------ travessos, ladrões e ajudantes. Só travesso (trav) bagunça; quem leva coisas na própria lenda (LADRAO)
// às vezes rouba um botão, e o Guarda vai atrás; os bons ajudam a recuperar e a arrumar. O botão roubado nunca deixa de funcionar: no lugar
// dele fica a marca tracejada, clicável; o que o ladrão carrega é uma cópia do desenho.
Object.assign(OBJ, {
  saco: [
    80,
    80,
    ca('M22 26Q6 44 10 62q3 14 30 14t30-14q4-18-12-36z', '#8d6e63') +
      ca('M20 26q20 8 40 0l-3-8q-17 6-34 0z', '#6d4c41') +
      li('M20 25q20 8 40 0', '#ffd54f', 3) +
      ca('M22 50q4 14 14 18', 'none', 'stroke="#6d4c41" stroke-width="2"'),
  ],
  peneira: [70, 24, el(35, 11, 33, 10, '#c49a6c') + el(35, 9, 28, 7, '#efe0c2') + li('M12 9h46M20 5l30 9M50 5L20 14', '#c49a6c', 1.4)],
});
const ROUBO = new Map();
let proxRoubo = 0;
const AJUDA = new Set(['frank', 'catrina', 'gargula', 'boitata', 'baba', 'ceifador', 'pegrande']);
const ajudante = (m) => m && (AJUDA.has(m.id) || !!(m.d.bom && !m.d.trav));
const DIZ_AJUDA = {
  frank: ['Frank arruma. Frank cuidadoso.', 'Eu… ajudo… amigo guarda.'],
  catrina: ['Elegância é cada coisa em seu lugar.', 'Permita-me, querido.'],
  gargula: ['Quem vigia também arruma.', 'Séculos cuidando de telhado. Isto é fácil.'],
  boitata: ['Quem cuida do campo cuida da tela.', 'Aqui ninguém bagunça.'],
  baba: ['Uma vassourada e pronto.', 'Na minha cabana isto não acontecia.'],
  ceifador: ['Tudo tem seu lugar e sua hora.', 'Ainda não era a hora deste botão.'],
  pegrande: ['Mão grande, jeito delicado.', 'Deixa comigo. Sem fotos.'],
  noel: ['Ho ho! Deixa que eu ponho no lugar.', 'Isto vai para a lista… dos travessos.'],
  mamae: ['Nesta casa cada coisa tem lugar.', 'Eu arrumo, querido. Sempre arrumo.'],
  rena: ['Empurro com o focinho!', 'Um coice de leve resolve.'],
  neve: ['Com cuidado, que a mão é de graveto.', 'Eu ajudo! Só não me ponham perto do fogo.'],
  nozes: ['Missão: botão no lugar!', 'Soldado apresentando-se!'],
  befana: ['Eu varro e arrumo antes de sair.', 'Bagunça merece carvão!'],
  reis: ['Seguimos a estrela e achamos o lugar.', 'Ouro, incenso… e um botão.'],
  moroz: ['Um toque do cajado e pronto.', 'No meu inverno há ordem.'],
  snegur: ['Devagarinho, como neve.', 'Vovô me ensinou a cuidar das coisas.'],
  tomte: ['Celeiro arrumado, mingau garantido.', 'Cuido da fazenda e da tela.'],
  cabra: ['Béé! Já pro lugar!', 'Eu sei o que é mexerem com a gente.'],
  tio: ['Dou um empurrãozinho.', 'Quem guarda, acha.'],
  olentzero: ['Com estes braços? É para já.', 'Carrego carvão, carrego botão.'],
  nicolau: ['Generosidade começa em arrumar.', 'Deixe que eu devolvo.'],
  lucia: ['Com luz a gente acha tudo.', 'Eu ilumino, você confere.'],
  christkind: ['Ninguém vai ver quem arrumou.', 'Plim! No lugar.'],
  hotei: ['Arrumar rindo é mais leve.', 'No meu saco cabe tudo, mas isto fica aqui.'],
  kakamotobi: ['No ritmo a gente arruma!', 'Cor certa, lugar certo.'],
};
const dizAjuda = (c) => c.fala(sorteia(DIZ_AJUDA[c.m.id] || ['Deixa que eu ajudo!', 'Vamos pôr isto no lugar.']), 1700);
// ---- a cópia do botão
const PROPS = [
  'color',
  'background-color',
  'background-image',
  'background-size',
  'background-position',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-left-radius',
  'border-bottom-right-radius',
  'box-shadow',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'text-transform',
  'line-height',
  'white-space',
  'text-shadow',
  'padding',
  'display',
  'align-items',
  'justify-content',
  'gap',
  'box-sizing',
  'width',
  'height',
  'fill',
  'stroke',
  'stroke-width',
  'opacity',
];
function copia(e) {
  const k = e.cloneNode(true),
    a = [e, ...e.querySelectorAll('*')],
    b = [k, ...k.querySelectorAll('*')];
  a.forEach((o, i) => {
    const s = getComputedStyle(o),
      n = b[i];
    for (const p of PROPS) n.style.setProperty(p, s.getPropertyValue(p), 'important');
    for (const x of ['margin', 'translate', 'rotate', 'transform', 'animation', 'transition'])
      n.style.setProperty(x, x === 'margin' ? '0' : 'none', 'important');
    n.removeAttribute('id');
    n.removeAttribute('title');
  });
  const f = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number);
  if ((f[3] === undefined ? 1 : f[3]) < 0.7 && !/^(linear|radial)/.test(getComputedStyle(e).backgroundImage)) {
    k.style.setProperty('background', 'var(--panel,#241433)', 'important');
    k.style.setProperty('border', '1px solid var(--accent)', 'important');
    k.style.setProperty('border-radius', '8px', 'important');
  }
  k.style.setProperty('opacity', '1', 'important');
  k.style.setProperty('zoom', String(zoomDe(e)));
  k.inert = true;
  const w = D.createElement('div');
  w.className = 'pers-saque';
  w.setAttribute('aria-hidden', 'true');
  w.appendChild(k);
  return w;
}
const T_ = (v) => `translate(${v[0].toFixed(1)}px,${v[1].toFixed(1)}px) translate(-50%,-50%) scale(${v[2]}) rotate(${v[3]}deg)`;
function tirar(e, lad) {
  const q = caixa(e),
    k = copia(e),
    r = {
      e,
      k,
      lad,
      m: null,
      t: performance.now(),
      sai: 0,
      w: q.width,
      h: q.height,
      v: [(q.left + q.right) / 2, (q.top + q.bottom) / 2, 1, 0],
      esc: Math.min(1, (tam * 1.15) / q.width),
    };
  k.style.width = q.width + 'px';
  k.style.height = q.height + 'px';
  k.style.transform = T_(r.v);
  porNoMeio(k);
  e.setAttribute('data-pers-roubada', '');
  ROUBO.set(e, r);
  return r;
}
// solta da mão de quem carrega e volta a ser uma peça livre na frente da página, no ponto em que está
function larga(r) {
  if (!r.m) return;
  const q = r.k.getBoundingClientRect(),
    n = r.k.isConnected && q.width > 2;
  if (r.m.leva === r) r.m.leva = null;
  r.m = null;
  if (r.capa) {
    r.capa.remove();
    r.capa = null;
  }
  if (n) {
    r.v = [(q.left + q.right) / 2, (q.top + q.bottom) / 2, r.esc, 0];
    r.k.style.transform = T_(r.v);
    if (meio) porNoMeio(r.k);
  }
}
async function voaPeca(r, ps, ms, suave = 'ease-in-out') {
  const a = r.k.animate(
    [r.v, ...ps].map((v) => ({ transform: T_(v) })),
    { duration: ms, easing: suave, fill: 'forwards' },
  );
  r.v = ps[ps.length - 1];
  try {
    await a.finished;
  } catch (e) {}
  r.k.style.transform = T_(r.v);
  a.cancel();
}
// onde a peça vai no corpo de quem leva
const POS = {
  cabeca: (s, r) => [s.w / 2, (-r.h * r.esc) / 2 + s.h * 0.03],
  bico: (s, r) => [s.w / 2 + s.dir * (s.w * 0.3 + r.w * r.esc * 0.3), s.h * 0.34],
  costas: (s, r) => [s.w / 2 - s.dir * s.w * 0.4, s.h * 0.36],
  mao: (s, r) => [s.w / 2 + s.dir * s.w * 0.34, s.h * 0.52],
};
function prende(r, m) {
  larga(r);
  r.m = m;
  m.leva = r;
  const L = m.id === r.lad ? LADRAO[m.id] : { pos: 'mao' };
  r.poe = () => {
    const p = POS[L.pos](m.s, r);
    r.k.style.transform = T_([p[0], p[1], r.esc, L.pos === 'costas' ? -10 * m.s.dir : 0]);
    if (r.capa) r.capa.style.left = p[0] - tam * 0.3 + 'px';
  };
  if (L.capa) {
    const [w, h, c] = OBJ[L.capa],
      o = (r.capa = D.createElement('div'));
    o.className = 'pers-capa';
    o.style.cssText = `width:${tam * 0.6}px;height:${(tam * 0.6 * h) / w}px;top:${POS[L.pos](m.s, r)[1] - tam * 0.12}px`;
    o.innerHTML = `<svg viewBox="0 0 ${w} ${h}">${c}</svg>`;
  }
  if (L.pos === 'costas') {
    m.el.insertBefore(r.k, m.el.firstChild);
    if (r.capa) m.el.insertBefore(r.capa, r.k.nextSibling);
  } else {
    m.el.appendChild(r.k);
    if (r.capa) m.el.appendChild(r.capa);
  }
  r.poe();
}
// acabou: a peça de verdade reaparece
function soltar_(r, brilho) {
  larga(r);
  ROUBO.delete(r.e);
  r.k.remove();
  r.e.removeAttribute('data-pers-roubada');
  if (brilho && r.e.isConnected && raiz) {
    const q = caixa(r.e);
    if (q.width && q.top > 0 && q.bottom < H()) {
      anel((q.left + q.right) / 2, (q.top + q.bottom) / 2, '#ffd54f', Math.min(70, q.width * 0.6), 520);
      r.e.animate([{ scale: '1.12' }, { scale: '.96' }, { scale: '1' }], { duration: 340 });
    }
  }
}
function devolveRoubos(ms) {
  for (const r of [...ROUBO.values()]) soltar_(r, !!ms);
}
const semVideo = (r, ps) => {
  const vs = textos(),
    w = (r.w * r.esc) / 2,
    h = (r.h * r.esc) / 2;
  return !ps.some((p) => emVideo({ left: p[0] - w, right: p[0] + w, top: p[1] - h, bottom: p[1] + h }, vs));
};
// ---- o jeito de cada ladrão levar (e onde o Guarda acha depois)
const paraMao = (c, r) => {
  const L = LADRAO[c.m.id],
    p = POS[L.pos](c.s, r);
  return [c.s.x - c.s.w / 2 + p[0], c.s.y - c.s.h + p[1], r.esc, 0];
};
const LADRAO = {
  saci: {
    pos: 'cabeca',
    falas: ['Sumiu! Procura no redemoinho!', 'Esconder é a minha especialidade!'],
    gaba: ['Alguém perdeu um botão?', 'Hi hi! Tá comigo!'],
    onde: 'Peguei o redemoinho com a peneira!',
    async pega(c, r) {
      const t = c.obj('redemoinho', tam * 0.9, r.v[0], r.v[1] + tam * 0.45, { frente: true });
      t.mexe('s.2|s1|s1', 420);
      await voaPeca(
        r,
        [
          [r.v[0], r.v[1], 0.9, 360],
          [r.v[0], r.v[1] - 6, 0.6, 1080],
        ],
        720,
        'ease-in',
      );
      c.fx('folha', ['#8bc34a', '#ff8a65'], 6, { y: 70, d: 60 });
      t.tira(300);
      await voaPeca(r, [paraMao(c, r)], 380);
    },
  },
  corvo: {
    pos: 'bico',
    falas: ['CRÁ! Que brilho!', 'Isto brilha. Logo, é meu.'],
    gaba: ['Crá! Vai pro ninho.', 'Coleção particular.'],
    onde: 'Estava no ninho, entre três moedas e uma colher!',
    async pega(c, r) {
      c.f('asae', 'r0|r-50|r10|r0', 240, { rep: 5 });
      for (let i = 0; i < 3; i++)
        await voaPeca(
          r,
          [
            [r.v[0] + c.s.dir * -7, r.v[1] - 3, 1, c.s.dir * -7],
            [r.v[0], r.v[1], 1, 0],
          ],
          190,
        );
      c.fx('folha', '#1d1d2b', 4);
      await voaPeca(r, [paraMao(c, r)], 260, 'ease-out');
    },
  },
  anansi: {
    pos: 'cabeca',
    capa: 'teia',
    falas: ['Enrolo na teia e viro a página!', 'Já roubei todas as histórias. Falta um botão.'],
    gaba: ['Esta história agora é minha.', 'Oito patas, zero testemunhas.'],
    onde: 'Estava dentro do pote de sabedoria!',
    async pega(c, r) {
      const q = [r.v[0], r.v[1]],
        t = c.obj('teia', tam * 0.8, q[0], q[1] + tam * 0.4, { frente: true });
      await t.mexe('s0,r-90|s1,r0', 520);
      await voaPeca(
        r,
        [
          [q[0], q[1] - 8, 0.9, 8],
          [q[0], q[1], 0.85, -8],
        ],
        420,
      );
      t.tira(260);
      await voaPeca(r, [paraMao(c, r)], 460);
    },
  },
  kappa: {
    pos: 'cabeca',
    falas: ['Com licença. Vou levar isto.', 'Perdão. É um roubo.'],
    gaba: ['Parece um pepino quadrado.', 'Obrigado pela preferência.'],
    onde: 'Estava no fundo do rio, ao lado dos pepinos!',
    async pega(c, r) {
      await c.t('cab', 'r0|r26|r26|r0', 900);
      c.fx('gota', ['#4fc3f7', '#b3e5fc'], 7, { y: 92, ang: -1.57, d: 44, g: 50 });
      await voaPeca(r, [[(r.v[0] + c.s.x) / 2, c.s.y - c.s.h * 1.35, r.esc, -20], paraMao(c, r)], 620);
    },
  },
  tengu: {
    pos: 'mao',
    falas: ['Vento, traga!', 'A montanha cobra pedágio.'],
    gaba: ['Levado pelo tengu. Dizem que acontece.', 'Lá em cima vai ficar bem guardado.'],
    onde: 'Estava no alto da montanha!',
    async pega(c, r) {
      await c.t('leque', 'r0|r-60|r40|r0', 480);
      tornado(c, ['#212121', '#81c784'], 700);
      const [x, y] = r.v;
      await voaPeca(r, [[x - c.s.dir * 14, y - 10, 0.95, 200], [x + c.s.dir * 10, y - 20, 0.8, 420], paraMao(c, r)], 760);
    },
  },
  krampus: {
    pos: 'costas',
    capa: 'saco',
    falas: ['Botão malcriado vai na cesta!', 'Este não se comportou.'],
    gaba: ['A cesta está ficando cheia.', 'Clang! Próximo!'],
    onde: 'Estava na cesta, embaixo das varas!',
    async pega(c, r) {
      c.f('varas', 'r0|r-20|r16|r0', 260, { rep: 2 });
      await c.t('eu', 'x0|x-3|x3|x0', 110, { rep: 4 });
      await voaPeca(
        r,
        [
          [c.s.x, c.s.y - c.s.h * 1.2, r.esc, 180],
          [c.s.x - c.s.dir * c.s.w * 0.4, c.s.y - c.s.h * 0.6, r.esc, 360],
        ],
        560,
      );
    },
  },
  jolas: {
    pos: 'costas',
    capa: 'saco',
    falas: ['Psiu… hoje é a noite do Ladrão de Botões!', 'Meus irmãos levam salsicha e vela. Eu, botão!'],
    gaba: ['Treze irmãos, treze botões!', 'A mãe Grýla vai adorar.'],
    onde: 'Estava na caverna, junto das colheres e das velas!',
    async pega(c, r) {
      c.f('eu', 'y0|y-3|y0', 300, { rep: 4 });
      await c.t('cab', 'r0|r-16|r-16|r16|r16|r0', 1200);
      await voaPeca(
        r,
        [
          [c.s.x, c.s.y - c.s.h * 1.05, r.esc, -14],
          [c.s.x - c.s.dir * c.s.w * 0.4, c.s.y - c.s.h * 0.6, r.esc, -10],
        ],
        480,
      );
    },
  },
  ratorei: {
    pos: 'cabeca',
    falas: ['Tributo real! Entregue o botão!', 'Primeiro os doces, agora os botões!'],
    gaba: ['O tesouro da toca aumenta!', 'Sete coroas e um botão.'],
    onde: 'Estava na toca, atrás do queijo!',
    async pega(c, r) {
      await c.t('gorro', 'r0|r-8|r8|r0', 300);
      const [x, y] = r.v;
      for (let i = 0; i < 4; i++) {
        c.fx('bola', '#5d4037', 2, { y: 60, x: 16, d: 20 });
        await voaPeca(r, [[x - c.s.dir * (i % 2 ? 5 : -3), y + 2, 1, i % 2 ? 5 : -5]], 150);
      }
      await voaPeca(r, [paraMao(c, r)], 420, 'cubic-bezier(.3,1.4,.5,1)');
    },
  },
};
const FUGA = ['Quem? Eu?', 'Achado não é roubado!', 'Não me pega!', 'Corre, corre, corre!'],
  PEGO = ['Ai! Me pegou!', 'Tá bom, eu devolvo!', 'Era só uma brincadeira!'],
  PEGA_G = ['Pega ladrão!', 'Parado aí! Solta esse botão!', 'Ei! Isso é daqui!'],
  PEGA_A = ['Devolve isso já!', 'Isso não é seu!', 'Eu vi! Pode devolver.'];
// põe a peça de volta no lugar dela, de perto se der para chegar, ou jogando
async function porDeVolta(c, r) {
  const e = r.e,
    g = c.m.id === 'guarda';
  if (!ROUBO.has(e)) return;
  let q = caixa(e);
  if (!e.isConnected || q.bottom < 0 || q.top > H() || !q.width) {
    soltar_(r, false);
    return;
  }
  const l = c.s.x < (q.left + q.right) / 2 ? -1 : 1,
    ok = await alcanca(c, e, l, g);
  larga(r);
  q = caixa(e);
  const x = (q.left + q.right) / 2,
    y = (q.top + q.bottom) / 2,
    m = [(r.v[0] + x) / 2, Math.min(r.v[1], y) - (ok ? 10 : tam * 0.5), 1, -8];
  c.f('bd', 'r0|r-130|r0', 420);
  if (semVideo(r, [m, [(m[0] + x) / 2, (m[1] + y) / 2]])) await voaPeca(r, [m, [x, y, 1, 0]], ok ? 380 : 760);
  else {
    r.k.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
    await c.esp(190);
  }
  soltar_(r, true);
  c.fx('estrela', '#fff59d', 5, { x: 18, y: 74, d: 36 });
  c.fala(
    sorteia(
      g ? ['Isto mora aqui.', 'Recuperado! Caso encerrado.', 'De volta ao lugar.'] : ['Prontinho, no lugar!', 'Devolvido!', 'Assim está melhor.'],
    ),
    1500,
  );
  if (ok) await desce(c);
}
// persegue o ladrão ou busca o que ele já levou embora
async function recuperar(c) {
  const eu = c.m,
    g = eu.id === 'guarda';
  let n = 0;
  zelarRoubo();
  for (const r of [...ROUBO.values()]) {
    if (!ROUBO.has(r.e) || (r.dono && r.dono !== eu && !r.dono.fim)) continue;
    r.dono = eu;
    try {
      if (g && r.m && r.m !== eu && (r.m.fim || r.m.saindo)) {
        c.fala('Volta aqui!', 1200);
        for (let i = 0; i < 45 && r.m; i++) {
          await c.esp(100);
          zelarRoubo();
        }
        if (!ROUBO.has(r.e)) continue;
      }
      const l = r.m;
      if (l === eu) {
      } else if (l && (l.fim || l.saindo || l.preso || l.id !== r.lad)) {
        continue;
      } else if (l) {
        await aoChao(c);
        c.olha(l.s.x);
        c.fala(sorteia(g ? PEGA_G : PEGA_A), 1300);
        await c.t('eu', 'y0|y-8|y0', 260);
        let voltas = rnd() < 0.5 ? 2 : 3;
        const h = g && atores.find((a) => a !== eu && ajudante(a) && livreSocial(a));
        if (h) {
          voltas = 1;
          h.ocup = 1;
          interromper(h, async (k) => {
            try {
              k.fala(sorteia(['Eu cerco pelo outro lado!', 'Deixa comigo, seu guarda!', 'Por aqui ele não passa!']), 1500);
              await aoChao(k);
              await k.anda(Math.max(tam * 0.6, Math.min(W() - tam * 0.6, l.s.x + (l.s.x > eu.s.x ? 1 : -1) * tam * 2)), 1.9);
              k.olha(l.s.x);
              await k.t('eu', 'y0|y-6|y0', 260, { rep: 4 });
              k.fala(sorteia(['Boa, seu guarda!', 'Trabalho em equipe!']), 1400);
            } finally {
              h.ocup = 0;
            }
          });
        }
        for (let v = 0; v < voltas && r.m === l && !l.fim && !l.preso; v++) {
          const d = l.s.x < c.s.x ? -1 : 1;
          let x = l.s.x + d * entre(2, 3.6) * tam;
          const volta = x < tam * 0.7 || x > W() - tam * 0.7;
          if (volta) x = c.s.x - d * entre(2.4, 4) * tam;
          x = Math.max(tam * 0.7, Math.min(W() - tam * 0.7, x));
          const alto = c.s.x - d * tam * 1.1;
          interromper(l, async (k) => {
            if (!v) k.fala(sorteia(FUGA), 1000);
            await aoChao(k);
            if (volta) {
              k.olha(alto);
              k.f('eu', `r0|r${-d * 360}`, 640);
              await k.arco(Math.max(tam * 0.5, Math.min(W() - tam * 0.5, alto)), k.s.y, tam * 1.15, 640);
            }
            await k.anda(x, 2.3);
            k.olha(c.s.x);
            await k.esp(6000);
          });
          if (volta) await c.esp(420);
          await c.anda(x + (c.s.x < x ? -1 : 1) * tam * 1.2, 2);
        }
        if (r.m !== l || l.fim || l.preso) {
          continue;
        }
        let foi = 0;
        interromper(l, async (k) => {
          k.fala(sorteia(PEGO), 1300);
          k.olha(c.s.x);
          for (let i = 0; i < 70 && !foi; i++) await k.esp(100);
          await k.t('cab', 'r0|r14|r14|r0', 900);
          if (g) await S.foge(k);
          else await Rz.ri(k);
        });
        const d = l.s.x < c.s.x ? -1 : 1;
        await c.anda(l.s.x - d * tam * 0.62, 2);
        c.olha(l.s.x);
        for (let i = 0; i < 3; i++) {
          l.p && l.p.animate([{ rotate: '0deg' }, { rotate: `${d * 6}deg` }, { rotate: '0deg' }], { duration: 220 });
          await c.t('eu', `r0|r${-d * 9}|r0`, 230);
        }
        prende(r, eu);
        foi = 1;
        c.fx('estrela', '#ffeb3b', 5, { y: 70 });
      } else {
        if (!g) {
          chamaGuarda();
          continue;
        }
        c.fala(sorteia(['Levaram um botão! Já volto.', 'Sumiu uma peça. Vou atrás!']), 1500);
        await c.esp(500);
        await aoChao(c);
        const d = c.s.x < W() / 2 ? -1 : 1;
        await c.anda(d < 0 ? -tam * 1.15 : W() + tam * 1.15, 2);
        await c.esp(1700);
        if (!ROUBO.has(r.e)) continue;
        prende(r, eu);
        await c.anda(d < 0 ? tam * 1.4 : W() - tam * 1.4, 1.5);
        c.fala((LADRAO[r.lad] || {}).onde || 'Achei!', 2200);
        await c.esp(900);
      }
      await porDeVolta(c, r);
      n++;
    } finally {
      if (r.dono === eu) r.dono = null;
    }
  }
  return n;
}
B.rouba = async (c) => {
  const L = LADRAO[c.m.id],
    l = pecas().filter(({ e, q }) => q.width < 190 && q.height < 56 && !ROUBO.has(e) && acesso(c, q));
  if (!L || !l.length || ROUBO.size >= (atores.length > 12 ? 2 : 1)) return B.entorta(c);
  l.sort((a, b) => Math.abs(a.q.left - c.s.x) - Math.abs(b.q.left - c.s.x));
  const { e } = sorteia(l.slice(0, 14)),
    lado = rnd() < 0.5 ? -1 : 1;
  if (!(await alcanca(c, e, lado))) return O.olha(c);
  c.fala(sorteia(L.falas), 1900);
  await c.t(lado > 0 ? 'be' : 'bd', 'r0|r60|r20|r60|r0', 700);
  if (await flagra(c, e, lado)) return;
  if (!e.isConnected || BAG.has(e)) return desce(c);
  const r = tirar(e, c.m.id);
  r.dono = c.m;
  try {
    await L.pega(c, r);
    c.chk();
    if (ROUBO.has(e)) prende(r, c.m);
  } finally {
    r.dono = null;
    if (ROUBO.has(e) && !r.m) soltar_(r, true);
  }
  r.sai = performance.now() + entre(16, 28) * 1000;
  proxRonda = Math.min(proxRonda, performance.now() + entre(5, 10) * 1000);
  await desce(c);
  c.fala(sorteia(L.gaba), 1600);
  await Rz.ri(c);
};
// o ladrão com a peça na mão: exibe, corre de um lado para o outro e, se ninguém vier, vai embora com ela
function comSaque(m) {
  const r = m.leva;
  if (m.id !== r.lad) return (c) => porDeVolta(c, r);
  if (performance.now() > r.sai) {
    if (!guardaLigado())
      return async (c) => {
        c.fala('Sem guarda não tem graça. Toma.');
        await porDeVolta(c, r);
      };
    return async (c) => {
      c.fala('Tchau! Este vai comigo!', 1200);
      await S.foge(c);
    };
  }
  return async (c) => {
    await aoChao(c);
    await c.anda(xLivre(c), 1.4);
    if (rnd() < 0.5) c.fala(sorteia(LADRAO[m.id].gaba), 1500);
    await c.t('eu', 'y0|y-6|y0', 300, { rep: 3 });
    await O.olha(c);
  };
}
B.ajuda = async (c) => {
  c.m.ocup = 1;
  try {
    if (ROUBO.size && (await recuperar(c))) return;
    if (BAG.size && (await arrumar(c, 1))) return;
    await O.olha(c);
  } finally {
    c.m.ocup = 0;
  }
};
// os bons dão um trato no botão (só brilho; ele não sai do lugar)
B.lustra = async (c) => {
  const a = perto_(c);
  if (!a || !(await alcanca(c, a.e, rnd() < 0.5 ? -1 : 1))) return O.olha(c);
  const q = a.q;
  await c.t('bd', 'r0|r-110|r-80|r-110|r-80|r0', 900);
  for (let i = 0; i < 5; i++) particula(entre(q.left, q.right), entre(q.top, q.bottom), 'estrela', '#fff59d', { d: 18 });
  c.fala(sorteia(['Brilhando!', 'Agora sim.', 'Novinho.']), 1100);
  await c.esp(500);
  await desce(c);
};
// quem carregava saiu da página? a peça fica com o ladrão lá fora até o Guarda buscar; e nada fica sumido para sempre
function zelarRoubo() {
  const t = performance.now(),
    semG = !guardaLigado();
  for (const r of [...ROUBO.values()]) {
    if (!r.e.isConnected) {
      soltar_(r, false);
      continue;
    }
    if (r.m && (r.m.fim || !atores.includes(r.m))) {
      if (r.m.leva === r) r.m.leva = null;
      const era = r.m.id === r.lad;
      r.m = null;
      if (r.capa) {
        r.capa.remove();
        r.capa = null;
      }
      r.k.remove();
      if (!era || semG) {
        soltar_(r, true);
        continue;
      }
      proxRonda = Math.min(proxRonda, t + entre(3, 7) * 1000);
    }
    if (t - r.t > (semG ? 50000 : 120000) && !(r.dono && !r.dono.fim && t - r.t < 150000)) soltar_(r, true);
  }
}

// ------------------------------------------------------------------ o convívio: quem é da mesma lenda, região ou cultura já se conhece (GRUPOS); quem não se
// conhece se apresenta uma vez, e a página lembra.
Object.assign(OBJ, {
  fogueira: [
    80,
    60,
    li('M14 54L62 42M64 54L18 42', '#6d4c41', 8) +
      pt(
        'chama',
        40,
        48,
        ca('M40 2q22 20 16 38-6 12-16 12t-16-12q-4-16 16-38z', '#ff7043') + ca('M40 18q12 12 9 23-4 8-9 8t-9-8q-2-10 9-23z', '#ffca28'),
      ),
  ],
  mesa: [
    110,
    60,
    el(55, 16, 52, 12, '#6d4c41') +
      el(55, 13, 52, 12, '#8d6e63') +
      re(50, 22, 10, 34, 2, '#5d4037') +
      el(55, 57, 20, 3, '#4e342e') +
      re(30, 8, 9, 6, 1, '#fff', 'transform="rotate(-12 34 11)"') +
      re(66, 8, 9, 6, 1, '#fff', 'transform="rotate(14 70 11)"') +
      re(50, 12, 9, 6, 1, '#e53935'),
  ],
  chaleira: [
    60,
    44,
    ca('M12 16h32q6 22-6 26H18Q6 38 12 16z', '#37474f') +
      ca('M44 22q10 0 14-10l2 2q-2 16-14 18z', '#37474f') +
      li('M16 16q12-18 24 0', '#78909c', 3) +
      el(28, 14, 8, 3, '#546e7a'),
  ],
  xicara: [18, 16, ca('M2 3h12q0 11-6 11T2 3z', '#80cbc4') + el(8, 3.4, 6, 1.8, '#6d4c41')],
  viola: [
    30,
    70,
    re(13, 2, 5, 36, 1, '#5d4037') +
      el(15, 42, 9, 9, '#d08a3e') +
      el(15, 56, 12, 12, '#d08a3e') +
      el(15, 50, 4, null, '#3e2723') +
      li('M15 6v56', '#fff8e1', 1.2),
  ],
  caneca: [24, 26, re(3, 6, 14, 18, 2, '#d08a3e') + el(10, 6, 8, 4, '#fffde7') + li('M17 11q6 0 5 5t-5 4', '#d08a3e', 2.6)],
});
const GRUPOS = {
  mata: ['saci', 'curupira', 'caipora', 'boitata', 'mapinguari', 'iara', 'boto', 'corposeco', 'mula', 'cuca'],
  escola: ['loira', 'cuca', 'papao', 'saci'],
  japao: ['kappa', 'kasa', 'tengu'],
  oriente: ['jiangshi', 'krasue', 'kappa', 'kasa', 'tengu'],
  celtas: ['banshee', 'dullahan', 'kelpie', 'nuckelavee', 'leprechaun', 'corvo'],
  mexico: ['catrina', 'chorona', 'chupacabra', 'esqueleto'],
  castelo: ['vampiro', 'lobisomem', 'frank', 'mumia', 'gargula', 'fantasma', 'esqueleto', 'zumbi', 'ceifador'],
  bruxaria: ['bruxa', 'baba', 'gatopreto', 'corvo', 'cuca'],
  aguas: ['iara', 'boto', 'kelpie', 'kappa', 'holandes', 'chorona', 'nuckelavee'],
  antigas: ['medusa', 'mumia', 'anansi', 'ceifador'],
  polo: ['noel', 'mamae', 'rena', 'elfo', 'neve', 'biscoito'],
  alpes: ['krampus', 'nicolau', 'christkind', 'nozes'],
  islandia: ['jolas', 'gryla', 'gatoyule'],
  russia: ['moroz', 'snegur'],
  nordicos: ['tomte', 'cabra', 'lucia', 'jolas', 'gryla', 'gatoyule', 'jackfrost'],
  reisado: ['reis', 'befana', 'palhaco'],
  iberia: ['tio', 'olentzero', 'reis'],
  doces: ['nozes', 'ratorei', 'biscoito'],
  festa: ['palhaco', 'kakamotobi', 'marilwyd', 'hotei'],
  presentes: ['noel', 'nicolau', 'moroz', 'christkind', 'hotei', 'befana', 'reis', 'olentzero', 'tio', 'scrooge'],
  sustos: ['krampus', 'gryla', 'kalli', 'marilwyd', 'ratorei', 'gatoyule'],
  frio: ['neve', 'jackfrost', 'moroz', 'snegur'],
};
const emComum = (a, b) => Object.keys(GRUPOS).filter((g) => GRUPOS[g].includes(a) && GRUPOS[g].includes(b));
const amigos = (id) =>
  new Set(
    Object.values(GRUPOS)
      .filter((l) => l.includes(id))
      .flat()
      .filter((i) => i !== id),
  );
let JA = new Set();
try {
  JA = new Set(JSON.parse(localStorage.getItem('obsSocialConhecidos') || '[]'));
} catch (e) {}
const par = (a, b) => [a, b].sort().join('+');
const lembra = (a, b) => {
  JA.add(par(a, b));
  try {
    localStorage.setItem('obsSocialConhecidos', JSON.stringify([...JA].slice(-1500)));
  } catch (e) {}
};
// o que cada um diz de si quando se apresenta
const DE_SI = {
  saci: 'Eu viajo de redemoinho.',
  curupira: 'Eu despisto caçador.',
  caipora: 'Eu cuido dos bichos.',
  mula: 'Eu solto fogo. Sem cabeça.',
  cuca: 'Eu durmo a cada sete anos.',
  boitata: 'Eu sou uma cobra de fogo.',
  lobisomem: 'Eu uivo. Às vezes, às sextas.',
  papao: 'Eu moro embaixo da cama.',
  vampiro: 'Eu só saio à noite.',
  bruxa: 'Eu faço poções. E sopa.',
  baba: 'Minha casa tem pés de galinha.',
  fantasma: 'Eu atravesso paredes.',
  mumia: 'Eu descansei três mil anos.',
  esqueleto: 'Eu sou só osso. E charme.',
  zumbi: 'Eu… ando… devagar.',
  frank: 'Eu… muitas partes.',
  catrina: 'Eu celebro quem partiu.',
  chorona: 'Eu choro na beira do rio.',
  banshee: 'Eu grito com antecedência.',
  dullahan: 'Eu carrego a minha cabeça.',
  gargula: 'Eu guardo catedral.',
  kappa: 'Eu guardo água na cabeça.',
  jiangshi: 'Eu só ando pulando.',
  kasa: 'Eu fui um guarda-chuva.',
  anansi: 'Eu coleciono histórias.',
  chupacabra: 'Eu apareço no jornal.',
  boto: 'Eu danço até o sol raiar.',
  iara: 'Eu canto no rio.',
  mapinguari: 'Minha boca fica na barriga.',
  corposeco: 'Nem a terra me quis.',
  loira: 'Eu atendo no espelho.',
  ceifador: 'Eu trabalho com prazos.',
  krampus: 'Eu cuido dos malcriados.',
  medusa: 'Não me olhe nos olhos.',
  kelpie: 'Eu dou carona até o lago.',
  nuckelavee: 'Eu vim do mar. Sem pele.',
  tengu: 'Eu ensino a arte da espada.',
  leprechaun: 'Eu conserto sapatos.',
  pegrande: 'Eu saio tremido em foto.',
  gatopreto: 'Miau.',
  corvo: 'Eu sei segredos.',
  krasue: 'Eu deixei o corpo em casa.',
  holandes: 'Eu navego desde 1680.',
  noel: 'Eu entrego presentes.',
  mamae: 'Eu faço o Natal funcionar.',
  rena: 'Eu puxo o trenó.',
  elfo: 'Eu monto brinquedos.',
  neve: 'Eu derreto fácil.',
  nozes: 'Eu quebro nozes com o queixo.',
  ratorei: 'Eu tenho sete coroas.',
  befana: 'Eu entrego de vassoura.',
  reis: 'Nós seguimos a estrela.',
  moroz: 'Eu trago o inverno na barba.',
  snegur: 'Eu sou feita de neve.',
  jolas: 'Somos treze. Eu sou um deles.',
  gryla: 'Eu tenho treze filhos.',
  gatoyule: 'Eu confiro roupa nova.',
  tomte: 'Eu cuido do celeiro.',
  cabra: 'Eu sou de palha. Sem fogo, por favor.',
  tio: 'Eu sou um tronco que dá presente.',
  olentzero: 'Eu desço a montanha com carvão.',
  nicolau: 'Eu deixo doce no sapato.',
  lucia: 'Eu levo luz no escuro.',
  christkind: 'Eu chego quando toca o sino.',
  marilwyd: 'Eu entro se ganhar na rima.',
  scrooge: 'Eu era pão-duro. Era.',
  biscoito: 'Eu corro muito. Sou de gengibre.',
  kalli: 'Eu serro a árvore do mundo.',
  palhaco: 'Eu defendo a bandeira do reisado.',
  hotei: 'Eu carrego um saco de tesouros.',
  kakamotobi: 'Eu desfilo de máscara.',
  jackfrost: 'Eu desenho gelo na janela.',
};
// roteiro com vários atores: cada linha = [quem, fala, gesto]; todos chegam, esperam uns pelos outros e falam na vez
const GESTO = {
  aceno: (c) => c.t('bd', 'r0|r-150|r-125|r-150|r0', 900),
  mesura: (c) => c.t('corpo', 'r0|r24|r24|r0', 1000),
  ri: (c) => c.t('eu', 'r0|r-5|r5|r0', 240, { rep: 4 }),
  pula: (c) => O.pulinho(c),
  susto: async (c) => {
    c.f('olhos', 's1|s1.3|s1', 500);
    await c.t('eu', 'x0|x-3|x3|x0', 90, { rep: 8 });
  },
  aponta: (c) => c.t('bd', 'r0|r-90|r-90|r0', 1000),
  abraco: async (c) => {
    const x = c.s.x;
    c.f('be', 'r0|r70|r70|r0', 1100);
    c.f('bd', 'r0|r-70|r-70|r0', 1100);
    await c.vai(x + c.s.dir * tam * 0.16, c.s.y, 260);
    c.fx('cora', '#ff80ab', 4, { x: 14, y: 80, ang: -1.57, d: 46 });
    await c.esp(600);
    await c.vai(x, c.s.y, 260);
  },
  aperto: async (c) => {
    await c.t('bd', 'r0|r-72|r-60|r-76|r-60|r-72|r0', 1000);
  },
  danca: (c) => O.danca(c),
  brinde: async (c) => {
    const k = c.obj('caneca', tam * 0.24, c.s.x + c.s.dir * tam * 0.34, c.s.y - c.s.h * 0.36, { frente: true });
    c.f('bd', 'r0|r-80|r-80|r0', 1200);
    await k.mexe('y0|y-14|y-14|y0', 1200);
    c.fx('estrela', '#ffe082', 3, { x: 34, y: 60 });
    k.tira(200);
  },
  orgulho: (c) => c.t('eu', 's1|s1.14|s1.14|s1', 1000),
  nao: (c) => c.t('cab', 'r0|r-13|r12|r-9|r0', 800),
  sim: (c) => c.t('cab', 'y0|y5|y0|y5|y0', 700),
  coca: (c) => O.coca(c),
  bu: async (c) => {
    await c.t('eu', 's1|s1.4|s1.35|s1', 900);
  },
  toca: async (c) => {
    const v = c.obj('viola', tam * 0.36, c.s.x + c.s.dir * tam * 0.2, c.s.y - c.s.h * 0.1, { frente: true });
    c.fx('nota', ['#ffca28', '#4fc3f7', '#f48fb1'], 5, { y: 90, ang: -1.3, d: 80, ms: 1500 });
    await c.t('bd', 'r0|r-30|r-14|r-30|r-14|r0', 1500);
    v.tira(200);
  },
};
function encena(at, linhas, o = {}) {
  const n = at.length,
    meio = Math.max(
      tam * (0.7 * n + 0.4),
      Math.min(
        W() - tam * (0.7 * n + 0.4),
        o.x != null ? o.x : aVista(at.reduce((s, a) => s + a.s.x, 0) / n, tam, tam * (n === 2 ? 0.62 : 0.49 * (n - 1))),
      ),
    ),
    ord = [...at].sort((a, b) => a.s.x - b.s.x),
    vao = o.vao || tam * 0.72,
    st = { ok: new Set(), em: new Map(), fim: false };
  let objs = [];
  at.forEach((m, i) => {
    m.vida += 14000;
    m.social = 1;
    interromper(m, async (c) => {
      let foi = false;
      st.em.set(m, c);
      try {
        const lug = ord.indexOf(m),
          x = meio + (lug - (n - 1) / 2) * (n === 2 ? tam * 1.24 : vao * 1.35);
        await aoChao(c);
        if (c.d.voa && c.s.y < H() - tam) await c.vai(c.s.x, chaoY(), 600);
        await c.anda(x, o.vel || 1.7);
        c.olha(lug === (n - 1) / 2 ? meio + 1 : meio);
        st.ok.add(m);
        for (let k = 0; st.ok.size < n && k < 70; k++) {
          if (st.fim || at.some((a) => a.fim)) return;
          await c.esp(110);
        }
        if (st.ok.size < n) return;
        if (i === 0 && o.obj) c.obj(o.obj, tam * (o.larg || 0.8), meio, Math.min(H() - 1, Math.max(...at.map((a) => a.s.y)) + 4), { frente: true });
        for (const [q, txt, ges] of linhas) {
          const f = txt ? 900 + letras(txt) * 52 : 700;
          if (st.fim || at.some((a) => a.fim)) return;
          if (q === i || q === '*') {
            if (txt && (q !== '*' || i === 0)) c.fala(txt, f);
            const t0 = performance.now();
            if (ges) await GESTO[ges](c);
            const r = f - (performance.now() - t0);
            if (r > 0) await c.esp(r + 120);
          } else {
            if (rnd() < 0.55) c.f('cab', 'r0|r-5|r4|r0', 900);
            await c.esp(ges ? Math.max(f, ges === 'danca' ? 2900 : 1250) : f + 120);
          }
        }
        if (o.fim) await o.fim(c, i, at);
        foi = true;
      } finally {
        m.social = 0;
        if (!foi && !st.fim) {
          st.fim = true;
          for (const [a, k] of st.em) if (a !== m && !a.fim && a._t.n === k._tk) interromper(a, O.olha);
        }
      }
    });
  });
}
// velhos conhecidos: a cena é da terra deles
const CENA = {
  mata: () =>
    sorteia([
      {
        obj: 'fogueira',
        l: [
          [0, 'Senta que lá vem causo.', 'aponta'],
          [1, 'É aquele do caçador perdido?', 'ri'],
          [0, 'Esse mesmo. Ele ainda está perdido.', 'ri'],
        ],
      },
      {
        l: [
          [0, 'Puxa uma moda aí!', 'aceno'],
          [1, '', 'toca'],
          ['*', '', 'danca'],
        ],
      },
    ]),
  escola: () => ({
    l: [
      [0, 'Alguém fez o dever de casa?', 'aponta'],
      [1, 'O cachorro comeu. Digo, eu comi.', 'ri'],
      [0, 'Vai pra diretoria.', 'nao'],
    ],
  }),
  japao: () => ({
    obj: 'chaleira',
    larg: 0.5,
    l: [
      [0, 'O chá está servido.', 'mesura'],
      [1, 'Depois de você.', 'mesura'],
      [0, 'Não, depois de você.', 'mesura'],
      [1, 'Esfriou.', 'ri'],
    ],
  }),
  oriente: () => ({
    l: [
      [0, 'Quanto tempo, vizinho!', 'mesura'],
      [1, 'Desde a última lua cheia.', 'mesura'],
    ],
  }),
  celtas: () =>
    sorteia([
      {
        l: [
          [0, 'Um brinde aos pântanos!', 'brinde'],
          [1, 'E ao nevoeiro!', 'brinde'],
          ['*', '', 'danca'],
        ],
      },
      {
        l: [
          [0, 'Conhece a música do lago?', 'toca'],
          [1, 'Conheço quem se afogou nela.', 'ri'],
        ],
      },
    ]),
  mexico: () => ({
    l: [
      [0, '¡Compadre!', 'abraco'],
      [1, '¡Cuánto tiempo!', 'abraco'],
      [0, '', 'toca'],
      ['*', '', 'danca'],
    ],
  }),
  castelo: () =>
    sorteia([
      {
        obj: 'mesa',
        larg: 1,
        l: [
          [0, 'Eu aposto dois dedos.', 'aponta'],
          [1, 'Seus ou meus?', 'coca'],
          [0, 'De quem estiver solto.', 'ri'],
        ],
      },
      {
        l: [
          [0, 'Lembra do castelo antigo?', 'aponta'],
          [1, 'Aquele com infiltração?', 'sim'],
          [0, 'Era sangue, mas tudo bem.', 'ri'],
        ],
      },
    ]),
  bruxaria: () => ({
    obj: 'caldeirao',
    larg: 0.8,
    l: [
      [0, 'Prova e me diz.', 'aponta'],
      [1, 'Falta sal. E uma perna de aranha.', 'sim'],
      [0, 'Sempre falta perna.', 'coca'],
    ],
  }),
  aguas: () => ({
    l: [
      [0, 'Como está a maré?', 'aceno'],
      [1, 'Molhada.', 'ri'],
      [0, 'Clássica.', 'ri'],
    ],
  }),
  antigas: () => ({
    l: [
      [0, 'No meu tempo é que era bom.', 'orgulho'],
      [1, 'Seu tempo tem calendário de pedra.', 'ri'],
    ],
  }),
  polo: () =>
    sorteia([
      {
        l: [
          [0, 'Quantos dias faltam?', 'coca'],
          [1, 'Poucos! Corre!', 'pula'],
          ['*', '', 'pula'],
        ],
      },
      {
        obj: 'mesa',
        larg: 1,
        l: [
          [0, 'Pausa para o chocolate quente.', 'brinde'],
          [1, 'Com marshmallow?', 'sim'],
          [0, 'Com dois.', 'brinde'],
        ],
      },
    ]),
  alpes: () => ({
    l: [
      [0, 'Este ano a lista está grande.', 'sim'],
      [1, 'Qual delas?', 'coca'],
      [0, 'As duas.', 'ri'],
    ],
  }),
  islandia: () => ({
    l: [
      [0, 'O jantar está pronto?', 'aceno'],
      [1, 'Depende. Quem se comportou mal?', 'aponta'],
      [0, 'Ele! Foi ele!', 'aponta'],
    ],
  }),
  russia: () => ({
    l: [
      [0, 'Vovô, está com frio?', 'abraco'],
      [1, 'Eu sou o frio, minha neta.', 'ri'],
    ],
  }),
  nordicos: () => ({
    obj: 'fogueira',
    l: [
      [0, 'Mingau com manteiga?', 'aceno'],
      [1, 'Por cima. Sempre por cima.', 'sim'],
    ],
  }),
  reisado: () => ({
    l: [
      [0, 'Ô de casa!', 'aceno'],
      [1, 'Ô de fora! Entrem!', 'aceno'],
      [0, '', 'toca'],
      ['*', '', 'danca'],
    ],
  }),
  iberia: () => ({
    obj: 'fogueira',
    l: [
      [0, 'Castanhas assadas?', 'aceno'],
      [1, 'E chocolate para molhar.', 'sim'],
    ],
  }),
  doces: () => ({
    l: [
      [0, 'Você cheira tão bem…', 'coca'],
      [1, 'Nem pense nisso.', 'susto'],
    ],
  }),
  festa: () => ({
    l: [
      [0, 'Quem puxa o cortejo?', 'aponta'],
      [1, 'Quem tiver mais fôlego!', 'pula'],
      ['*', '', 'danca'],
    ],
  }),
  presentes: () =>
    sorteia([
      {
        l: [
          [0, 'Você usa chaminé?', 'coca'],
          [1, 'Só quando a porta está trancada.', 'ri'],
          [0, 'Minhas costas agradeceriam.', 'sim'],
        ],
      },
      {
        l: [
          [0, 'Trocamos de rota este ano?', 'aponta'],
          [1, 'Só se trocar as meias também.', 'ri'],
        ],
      },
    ]),
  sustos: () => ({
    l: [
      [0, 'Assustou muita gente?', 'coca'],
      [1, 'Só quem merecia.', 'orgulho'],
      ['*', '', 'bu'],
    ],
  }),
  frio: () => ({
    l: [
      [0, 'Que calor hoje, hein?', 'coca'],
      [1, 'Zero grau! Um forno.', 'sim'],
    ],
  }),
};
// quem acabou de se conhecer: apresentação e um desfecho sorteado
const DESFECHO = [
  (a, b) => [
    [0, 'Muito prazer!', 'aperto'],
    [1, 'O prazer é meu.', 'aperto'],
    [0, 'Aparece lá em casa.', 'aceno'],
    [1, 'Se tiver porta, eu apareço.', 'ri'],
  ],
  (a, b) => [
    [1, 'Uau. E isso dá dinheiro?', 'coca'],
    [0, 'Dá dor nas costas.', 'ri'],
  ],
  (a, b) => [
    [0, 'Aposto que assusto mais que você.', 'orgulho'],
    [1, 'Ah, é? Olha isto.', 'bu'],
    [0, 'Ui! Empate.', 'susto'],
  ],
  (a, b) => [
    [1, 'Me ensina a dança da sua terra?', 'aceno'],
    [0, 'É só acompanhar.', 'aponta'],
    ['*', '', 'danca'],
  ],
  (a, b) => [
    [0, ['{terra}? Fica longe?', { terra: terraDe(b) }], 'coca'],
    [1, 'De assombração, vinte minutos.', 'ri'],
    [0, 'Então vou visitar!', 'pula'],
  ],
  (a, b) => [
    [1, 'Podia ter avisado antes!', 'susto'],
    [0, 'Calma! Eu sou legal.', 'nao'],
    [1, 'Desculpa. Reflexo.', 'abraco'],
  ],
];
const DESF_N = [
  (a, b) => [
    [0, 'Feliz Natal!', 'abraco'],
    [1, 'Na minha terra a gente diz diferente, mas é isso aí!', 'abraco'],
  ],
  (a, b) => [
    [1, 'E o que se come na sua terra?', 'coca'],
    [0, 'De tudo. Por isso esta barriga.', 'ri'],
  ],
  (a, b) => [
    [0, 'Trouxe uma lembrancinha.', 'mesura'],
    [1, 'Para mim? Obrigado!', 'pula'],
  ],
  (a, b) => [
    [0, ['{terra}! Lá neva?', { terra: terraDe(b) }], 'coca'],
    [1, 'Depende do ano e do humor.', 'ri'],
  ],
  (a, b) => [
    [1, 'Me ensina uma cantiga?', 'aceno'],
    [0, '', 'toca'],
    ['*', '', 'danca'],
  ],
];
function apresenta(a, b) {
  const A = a.d,
    B_ = b.d;
  lembra(a.id, b.id);
  encena(
    [a, b],
    [
      [0, 'Opa. Não te conheço, conheço?', 'coca'],
      [1, 'Acho que não. Você é daqui?', 'nao'],
      [0, ['{nome}. {oi}', { nome: nomeCurto(A), oi: traduz(DE_SI[a.id] || '') }], 'mesura'],
      [1, ['{nome}. {oi}', { nome: nomeCurto(B_), oi: traduz(DE_SI[b.id] || '') }], 'mesura'],
      ...sorteia(NAT() ? [...DESF_N, ...DESFECHO.slice(0, 2)] : DESFECHO)(A, B_),
    ],
    { vel: 1.2 },
  );
}
function reencontro(a, b) {
  encena(
    [a, b],
    sorteia([
      [
        [0, ['{nome}! Lembra de mim?', { nome: nomeCurto(b.d) }], 'aceno'],
        [1, ['{nome}! Claro que lembro.', { nome: nomeCurto(a.d) }], 'aperto'],
        [0, 'Bons tempos. Foi ontem.', 'ri'],
      ],
      [
        [0, 'Olha quem voltou!', 'aponta'],
        [1, 'Eu nem tinha ido.', 'ri'],
        ['*', '', 'danca'],
      ],
      [
        [1, 'E aquela visita que você prometeu?', 'coca'],
        [0, 'Está na agenda!', 'susto'],
      ],
    ]),
  );
}
function conhecidos(a, b) {
  const k = PARES[a.id + '+' + b.id] ? [a, b] : PARES[b.id + '+' + a.id] ? [b, a] : null;
  if (k && rnd() < 0.6) {
    const l = PARES[k[0].id + '+' + k[1].id];
    return encena(
      k,
      l.map((t, i) => [i % 2, t, sorteia(i % 2 ? ['ri', 'sim', 'nao', 'orgulho'] : ['aceno', 'aponta', 'coca'])]),
    );
  }
  const g = emComum(a.id, b.id).filter((x) => CENA[x]);
  if (!g.length)
    return k
      ? encena(
          k,
          PARES[k[0].id + '+' + k[1].id].map((t, i) => [i % 2, t, 'ri']),
        )
      : reencontro(a, b);
  const s = CENA[sorteia(g)]();
  encena(rnd() < 0.5 ? [a, b] : [b, a], s.l, {
    obj: s.obj,
    larg: s.larg,
    fim:
      rnd() < 0.22
        ? async (c, i, at) => {
            if (i === 0) c.fala('Vamos juntos?', 1100);
            await c.esp(1100);
            const d = at[0].s.x < W() / 2 ? -1 : 1;
            await c.anda(d < 0 ? -tam * 1.4 : W() + tam * 1.4, 1);
            c.some();
          }
        : null,
  });
}
function conversa(a, b) {
  if (a.id === 'guarda' || b.id === 'guarda') return;
  if (PARES[par(a.id, b.id)] || PARES[b.id + '+' + a.id] || PARES[a.id + '+' + b.id] || emComum(a.id, b.id).length) return conhecidos(a, b);
  return JA.has(par(a.id, b.id)) ? reencontro(a, b) : apresenta(a, b);
}
// três ou mais da mesma turma na tela: roda
function roda() {
  const vivos = atores.filter((a) => a.id !== 'guarda' && !a.fim && !a.saindo && !a.preso && !a.social && !a.ocup && !(naLive() && naBrincadeira(a)));
  const op = Object.entries(GRUPOS)
    .map(([g, l]) => [g, vivos.filter((a) => l.includes(a.id))])
    .filter((x) => x[1].length >= 3);
  if (!op.length) return false;
  const [g, t] = sorteia(op),
    at = t.sort(() => rnd() - 0.5).slice(0, Math.min(6, Math.floor(W() / (tam * 1.3)))),
    s = CENA[g] ? CENA[g]() : { l: [] };
  if (at.length < 3) return false;
  encena(
    at,
    [
      [0, sorteia(['Turma reunida!', 'Olha a turma toda aqui!', 'Faz tempo que não junta todo mundo!']), 'aceno'],
      ...s.l.map(([q, f, j]) => [q === '*' ? q : q % at.length, f, j]),
      [2, sorteia(['Eu trouxe o lanche!', 'E eu trouxe a fome!', 'Repete essa parte!']), 'pula'],
      ['*', '', 'danca'],
    ],
    { obj: s.obj, larg: s.larg },
  );
  return true;
}
const livreSocial = (a) =>
  a &&
  !foraDaTela(a) &&
  !(naLive() && (paraAVista(a) != null || naBrincadeira(a))) &&
  !a.fim &&
  !a.saindo &&
  !a.preso &&
  !a.social &&
  !a.ocup &&
  a.id !== 'guarda';
function puxaPapo(m) {
  const l = atores.filter((a) => a !== m && livreSocial(a));
  if (!l.length) return false;
  const am = amigos(m.id),
    p = l.map((a) => (am.has(a.id) ? 3 : JA.has(par(a.id, m.id)) ? 1 : 2) / (1 + Math.abs(a.s.x - m.s.x) / (tam * 5)));
  let r = rnd() * p.reduce((s, x) => s + x, 0),
    i = 0;
  while ((r -= p[i]) > 0 && i < l.length - 1) i++;
  conversa(m, l[i]);
  return true;
}

// ------------------------------------------------------------------ o movimento e as reuniões. «No máximo» é só o teto: no dia a dia vêm poucos e o número varia sozinho;
// de vez em quando uma turma, vários ou o elenco inteiro se juntam por um motivo (assembleia, foto, baile, ceia…).
Object.assign(OBJ, {
  bolo: [
    90,
    80,
    el(45, 72, 42, 6, '#cfd8dc') +
      re(10, 44, 70, 26, 5, '#f8bbd0') +
      ca('M10 50q6 10 12 0 6 10 12 0 6 10 12 0 6 10 12 0 6 10 12 0 5 8 10 0v-6H10z', '#fff') +
      re(24, 24, 42, 22, 4, '#f48fb1') +
      ca('M24 30q5 8 10 0 5 8 11 0 5 8 10 0 5 8 11 0v-6H24z', '#fff') +
      [32, 45, 58].map((x) => re(x - 1.5, 12, 3, 12, 1, '#4fc3f7')).join('') +
      pt('chama', 45, 8, [32, 45, 58].map((x) => el(x, 8, 2.6, 4.6, '#ffca28')).join('')),
  ],
  ceia: [
    180,
    64,
    re(14, 30, 6, 32, 2, '#4e342e') +
      re(160, 30, 6, 32, 2, '#4e342e') +
      ca('M4 22h172l-6 20q-10 6-20 0-10 6-20 0-10 6-20 0-10 6-20 0-10 6-20 0-10 6-20 0-10 6-20 0-10 6-20 0z', '#c62828') +
      re(4, 20, 172, 5, 2, '#fff') +
      el(60, 16, 20, 5, '#eceff1') +
      el(60, 11, 15, 8, '#b5651d') +
      el(74, 7, 4, 3, '#e0a458') +
      re(98, 4, 7, 16, 2, '#1b5e20') +
      re(100, 0, 3, 5, 1, '#ffca28') +
      el(128, 17, 14, 4, '#eceff1') +
      el(124, 13, 4, null, '#e53935') +
      el(132, 13, 4, null, '#43a047') +
      el(128, 9, 4, null, '#ffb300') +
      re(24, 8, 4, 12, 1, '#fff') +
      el(26, 5, 2.2, 4, '#ffca28') +
      re(154, 8, 4, 12, 1, '#fff') +
      el(156, 5, 2.2, 4, '#ffca28'),
  ],
});
const NOME_G = {
  mata: 'a turma da mata',
  escola: 'a turma da escola',
  japao: 'os yokais do Japão',
  oriente: 'a turma do Oriente',
  celtas: 'a turma dos celtas',
  mexico: 'a turma do México',
  castelo: 'a turma do castelo',
  bruxaria: 'o clube da bruxaria',
  aguas: 'o povo das águas',
  antigas: 'os bem antigos',
  polo: 'a oficina do Polo Norte',
  alpes: 'a turma dos Alpes',
  islandia: 'a família da Islândia',
  russia: 'a família do gelo',
  nordicos: 'os nórdicos',
  reisado: 'a Folia de Reis',
  iberia: 'a turma da Ibéria',
  doces: 'a turma dos doces',
  festa: 'o cortejo',
  presentes: 'os entregadores de presentes',
  sustos: 'os assustadores de Natal',
  frio: 'a turma do frio',
};
const FELIZ = {
  noel: 'Ho ho ho! Feliz Natal!',
  palhaco: 'Feliz Natal, meu povo!',
  krampus: 'Frohe Weihnachten!',
  nicolau: 'Frohe Weihnachten!',
  christkind: 'Frohe Weihnachten!',
  nozes: 'Frohe Weihnachten!',
  befana: 'Buon Natale!',
  jolas: 'Gleðileg jól!',
  gryla: 'Gleðileg jól!',
  gatoyule: 'Gleðileg jól! Miau.',
  tomte: 'God jul!',
  cabra: 'God jul!',
  lucia: 'God jul!',
  tio: 'Bon Nadal!',
  olentzero: 'Eguberri on!',
  marilwyd: 'Nadolig Llawen!',
  moroz: 'S Rozhdestvom!',
  snegur: 'S Rozhdestvom!',
  kalli: 'Kala Christougenna!',
  scrooge: 'Merry Christmas! Falei.',
  jackfrost: 'Merry Christmas!',
  biscoito: 'Merry Christmas!',
  kakamotobi: 'Afishapa!',
  hotei: 'Merii Kurisumasu!',
};
Object.assign(GESTO, {
  ola: async (c) => {
    c.f('be', 'r0|r150|r150|r0', 620);
    c.f('bd', 'r0|r-150|r-150|r0', 620);
    await c.t('eu', 'y0|y-20|y0', 620);
  },
  palmas: async (c) => {
    c.f('be', 'r0|r-64|r-40|r-64|r-40|r-64|r0', 1100);
    await c.t('bd', 'r0|r64|r40|r64|r40|r64|r0', 1100);
  },
  canta: async (c) => {
    c.f('boca', 's1|s1.6|s1|s1.4|s1', 900, { rep: 2 });
    if (rnd() < 0.35) c.fx('nota', ['#ffca28', '#4fc3f7', '#f48fb1'], 2, { y: 104, ang: -1.57, d: 60, ms: 1400 });
    await c.t('eu', 'r0|r-4|r4|r0', 900, { rep: 2 });
  },
  flash: async (c) => {
    anel(c.s.x, c.s.y - c.s.h * 0.5, '#fff', tam * 2.6, 420);
    await c.t('bd', 'r0|r-70|r-70|r0', 700);
  },
});
// cada motivo: titulo (o que o anfitrião chama), l = roteiro [quem, fala, gesto]. quem: 0 = anfitrião, 1.. = os outros, 'id' = só se ele veio, '*' = todos (quando há fala, alguns falam)
const vieram = (r, id) => r.els.find((m) => m.id === id && !m.fim);
const MOTIVO = {
  assembleia: () => ({
    titulo: 'Assembleia! Todo mundo aqui!',
    l: [
      [0, 'Ordem! Está aberta a assembleia das assombrações.', 'orgulho'],
      [1, 'Proponho noites mais compridas.', 'aponta'],
      ['*', 'Apoiado!', 'pula'],
      [2, 'E adicional por susto noturno?', 'coca'],
      [0, 'O cofre só tem teia de aranha.', 'nao'],
      ['*', 'Aaah…', 'nao'],
      ['fantasma', 'Eu sou contra portas. Nunca usei.', 'aceno'],
      [3, 'E quem fica com o cemitério no feriado?', 'aponta'],
      ['ceifador', 'Eu. Trabalho por prazo.', 'sim'],
      [0, 'Encerrada! Quem concorda, assuste.', 'orgulho'],
      ['*', 'Buuu!', 'bu'],
      ['*', '', 'palmas'],
    ],
  }),
  foto: () => ({
    titulo: 'Foto da turma! Os altos atrás!',
    l: [
      [0, 'Mais juntinho! Sem empurrar!', 'aponta'],
      ['medusa', 'Eu fico de óculos, tá?', 'sim'],
      [0, 'Todo mundo diz «buuu»!', 'aceno'],
      ['*', 'Buuu!', 'bu'],
      [0, '', 'flash'],
      [2, 'Saí de olho fechado.', 'nao'],
      ['vampiro', 'Eu nunca apareço em foto.', 'nao'],
      ['dullahan', 'Esperem, vou ajeitar a cabeça.', 'sim'],
      ['pegrande', 'A minha sempre sai tremida.', 'ri'],
      [0, 'Mais uma! Agora fazendo careta!', 'aponta'],
      ['*', '', 'bu'],
      [0, '', 'flash'],
      ['*', '', 'ri'],
    ],
  }),
  baile: () => ({
    titulo: 'É baile! Todo mundo pra pista!',
    l: [
      [0, 'Maestro, pode começar!', 'aponta'],
      [1, '', 'toca'],
      ['*', '', 'danca'],
      [2, 'Essa eu dançava em vida!', 'ri'],
      ['*', '', 'ola'],
      ['esqueleto', 'Meus ossos estão no ritmo!', 'pula'],
      ['*', '', 'danca'],
      ['boto', 'Alguém quer dançar na beira do rio?', 'mesura'],
      ['*', 'Mais uma! Mais uma!', 'palmas'],
      ['*', '', 'danca'],
    ],
  }),
  causos: () => ({
    titulo: 'Roda de causos! Senta aqui!',
    obj: 'fogueira',
    l: [
      [0, 'Hoje cada um conta um causo.', 'aceno'],
      [1, 'Era uma noite escura…', 'aponta'],
      [2, 'Toda noite é escura.', 'nao'],
      [1, '…e ele abriu a porta devagar…', 'aponta'],
      ['*', '', 'susto'],
      [1, '…e era a conta de luz.', 'ri'],
      ['*', 'Aaaah!', 'susto'],
      [3, 'Essa eu não durmo mais.', 'coca'],
      ['anansi', 'Essa história era minha. Todas são.', 'orgulho'],
      ['saci', 'A minha tem redemoinho no fim!', 'pula'],
      [0, 'Semana que vem tem mais!', 'aceno'],
      ['*', '', 'palmas'],
    ],
  }),
  aniversario: () => ({
    titulo: 'Psiu! Festa surpresa, venham!',
    obj: 'bolo',
    larg: 0.8,
    l: [
      [0, 'Quando ele olhar, todo mundo junto!', 'aponta'],
      ['*', 'Surpresa!', 'ola'],
      [1, 'Para mim?! Eu quase morri de susto!', 'susto'],
      [2, 'De novo?', 'ri'],
      [0, 'Quantos anos, afinal?', 'coca'],
      [1, sorteia(['Trezentos e doze. Com cara de duzentos.', 'Parei de contar no século quinze.', 'Mil e poucos. O pouco é que pesa.']), 'orgulho'],
      ['*', '', 'palmas'],
      ['*', '', 'canta'],
      [1, 'Agora eu apago as velinhas!', 'bu'],
      ['*', 'Viva!', 'ola'],
    ],
  }),
  concurso: () => ({
    titulo: 'Concurso de susto! Quem vem?',
    l: [
      [0, 'Três candidatos. O público julga!', 'orgulho'],
      [1, 'Lá vai o meu!', 'bu'],
      ['*', '', 'palmas'],
      [2, 'Isso nem é susto. Olha este!', 'bu'],
      ['*', 'Uuuh!', 'susto'],
      [3, 'Segunda-feira.', 'aceno'],
      ['*', 'Aaaaah!', 'susto'],
      [0, 'Temos um vencedor!', 'aponta'],
      [3, 'Eu ensaiei a semana toda.', 'mesura'],
      ['*', '', 'palmas'],
    ],
  }),
  chamada: (r) => ({
    titulo: 'Chamada! Todos em fila!',
    l: (r) => [
      [0, 'Quem não responder leva falta.', 'aponta'],
      ...r.els
        .filter((m) => !m.fim)
        .slice(1)
        .sort(() => rnd() - 0.5)
        .slice(0, 5)
        .flatMap((m) => [
          [0, ['{nome}?', { nome: nomeCurto(m.d) }], 'aponta'],
          [
            m.id,
            m.id === 'gatopreto'
              ? 'Miau.'
              : m.id === 'dullahan'
                ? 'Presente! A cabeça já vem.'
                : sorteia(['Presente!', 'Presente de corpo. Alma, não sei.', 'Aqui!', 'Infelizmente, aqui.', 'Presente desde sempre.']),
            'aceno',
          ],
        ]),
      [0, 'Todos presentes. Que susto.', 'ri'],
      ['*', '', 'ola'],
    ],
  }),
  familia: () => ({
    titulo: 'Foto de Natal! Os altos atrás!',
    l: [
      [0, 'Aproxima mais! Cuidado com os gorros!', 'aponta'],
      ['gatoyule', 'Eu fico na frente. Sempre.', 'orgulho'],
      [0, 'Digam «rabanada»!', 'aceno'],
      ['*', 'Rabanada!', 'ola'],
      [0, '', 'flash'],
      ['neve', 'Rápido, que o flash derrete!', 'susto'],
      [2, 'Pisquei.', 'nao'],
      [0, 'Mais uma para o cartão!', 'aponta'],
      ['*', 'Feliz Natal!', 'ola'],
      [0, '', 'flash'],
      ['*', '', 'palmas'],
    ],
  }),
  ceia: () => ({
    titulo: 'A ceia está na mesa!',
    obj: 'ceia',
    larg: 1.7,
    l: [
      [0, 'Tem lugar para todo mundo!', 'aceno'],
      [1, 'Quem trouxe a rabanada?', 'coca'],
      [2, 'Eu trouxe. E comi no caminho.', 'ri'],
      ['befana', 'Eu trouxe carvão doce!', 'mesura'],
      ['gryla', 'E eu trouxe a panela. Vazia.', 'ri'],
      ['biscoito', 'Ninguém olha para mim, combinado?', 'susto'],
      [0, 'Um brinde a quem está de plantão hoje!', 'brinde'],
      ['*', 'Saúde!', 'brinde'],
      [3, 'Uva-passa no arroz: sim ou não?', 'aponta'],
      ['*', 'Não!', 'nao'],
      [0, 'Então sobra mais para mim.', 'ri'],
    ],
  }),
  coral: () => ({
    titulo: 'Ensaio do coral! Nos seus lugares!',
    l: [
      [0, 'Um, dois, três e…', 'aponta'],
      ['*', 'Nooooite…', 'canta'],
      ['*', '…feeeliiiz…', 'canta'],
      [1, 'Alguém desafinou.', 'coca'],
      ['cabra', 'Béééé.', 'canta'],
      [0, 'Ficou ótimo assim. De novo!', 'sim'],
      ['*', 'Lá, lá, lá!', 'canta'],
      ['*', '', 'ola'],
      [0, 'Bravo!', 'palmas'],
      ['*', '', 'palmas'],
    ],
  }),
  amigo: () => ({
    titulo: 'Amigo secreto! Venham todos!',
    obj: 'presentao',
    larg: 0.7,
    l: (r) => {
      const v = r.els.filter((m) => !m.fim),
        a = v[1],
        b = v[2];
      return [
        [0, 'O meu amigo secreto começa!', 'aceno'],
        [1, ['O meu veio de longe: {terra}!', { terra: b ? terraDe(b.d) : traduz('muito longe') }], 'aponta'],
        [2, 'Sou eu! Sou eu!', 'pula'],
        [1, 'Aberto agora ou só amanhã?', 'coca'],
        [2, 'Agora!', 'abraco'],
        ['*', '', 'palmas'],
        [2, 'Meias! Eu sempre quis meias.', 'orgulho'],
        ['gatoyule', 'Roupa nova. Escapou de mim.', 'sim'],
        ['scrooge', 'Eu dei um vale-abraço. Foi caro.', 'orgulho'],
        ['*', 'Feliz Natal!', 'ola'],
      ];
    },
  }),
  oficina: () => ({
    titulo: 'Reunião geral da logística!',
    l: () => {
      const d = hojeMD(),
        f = 1224 - d,
        q =
          d >= 1201 && d < 1224
            ? f === 1
              ? 'Falta só um dia. Posições!'
              : ['Faltam {n} dias. Posições!', { n: f }]
            : d === 1224
              ? 'É hoje! Todo mundo no seu posto!'
              : 'Começamos cedo: o próximo Natal é logo ali!';
      return [
        [0, q, 'orgulho'],
        [1, 'Laços acabando no setor três!', 'susto'],
        ['elfo', 'Eu resolvo com fita vermelha!', 'pula'],
        ['rena', 'Trenó revisado. Faltou a cenoura.', 'sim'],
        ['nicolau', 'Os sapatos já estão na janela.', 'sim'],
        ['jolas', 'E quem lambeu as colheres?', 'ri'],
        [2, 'Eu cuido das chaminés estreitas.', 'aponta'],
        [0, 'Então mãos à obra!', 'aponta'],
        ['*', 'Mãos à obra!', 'ola'],
        ['*', '', 'palmas'],
      ];
    },
  }),
  linguas: () => ({
    titulo: 'Venham! Cada um na sua língua!',
    l: (r) => {
      const v = r.els
        .filter((m) => !m.fim && FELIZ[m.id])
        .sort(() => rnd() - 0.5)
        .filter((m, i, l) => l.findIndex((o) => FELIZ[o.id].slice(0, 8) === FELIZ[m.id].slice(0, 8)) === i)
        .slice(0, 9);
      return [
        [0, 'Como se diz «Feliz Natal» aí na sua terra?', 'aceno'],
        ...v.map((m) => [m.id, FELIZ[m.id], sorteia(['aceno', 'mesura', 'pula'])]),
        [0, 'Agora todos juntos!', 'aponta'],
        ['*', 'Feliz Natal!', 'ola'],
        ['*', '', 'palmas'],
      ];
    },
  }),
  turma: (r) => ({
    titulo: ['Reunião: {turma}!', { turma: traduz(NOME_G[r.g] || 'a turma') }],
    l: (r) => {
      const s = CENA[r.g] ? CENA[r.g]() : { l: [] };
      r.obj = s.obj;
      r.larg = s.larg;
      return [
        [0, sorteia(['Faz tempo que não junta todo mundo!', 'Olha a turma toda aqui!', 'Quem faltou da última vez?']), 'aceno'],
        ['*', '', 'ola'],
        ...s.l,
        [2, sorteia(['Eu trouxe o lanche!', 'E eu trouxe a fome!', 'Repete essa parte!']), 'pula'],
        ['*', '', 'danca'],
      ];
    },
  }),
};
const MOT = {
  bruxas: ['assembleia', 'foto', 'baile', 'causos', 'aniversario', 'concurso', 'chamada'],
  natal: ['familia', 'ceia', 'coral', 'amigo', 'oficina', 'linguas', 'aniversario_n'],
};
MOTIVO.aniversario_n = () => ({
  ...MOTIVO.baile(),
  titulo: 'Festa! Todo mundo dançando!',
  l: [
    [0, 'Quem puxa a música?', 'aponta'],
    ['palhaco', 'Eu puxo! Ô de casa!', 'toca'],
    [1, '', 'toca'],
    ['*', '', 'danca'],
    ['hotei', 'Minha barriga dança sozinha!', 'ri'],
    ['*', '', 'ola'],
    ['kakamotobi', 'Agora do jeito de Gana!', 'pula'],
    ['*', '', 'danca'],
    ['*', '', 'palmas'],
  ],
});
let REU = null,
  proxReu = 0,
  ultMot = '',
  alvoN = 2,
  proxAlvo = 0;
// o movimento do dia a dia: na live, a cena fica sempre perto do número escolhido; no painel ele varia sozinho, de uns poucos até o número
function movimento(t, lim) {
  if (naLive()) return lim;
  if (t > proxAlvo) {
    proxAlvo = t + entre(45, 130) * 1000;
    const piso = Math.min(lim, lim >= 4 ? 2 : 1);
    alvoN = piso + Math.floor(Math.pow(rnd(), 1.25) * (lim - piso + 1));
  }
  return Math.min(lim, alvoN);
}
const diaDeFesta = () => [1031, 1101, 1102, 1224, 1225, 1231, 106].includes(hojeMD()) || (new Date().getDay() === 5 && new Date().getDate() === 13);
// a situação permite? página à vista, live sem perder quadros, ninguém no colo do mouse, sem ronda nem alarme
function podeReunir(lim) {
  return (
    ligado &&
    !REU &&
    !D.hidden &&
    lim >= 3 &&
    performance.now() > expulsoAte &&
    protecao() < 3 &&
    !atores.some((a) => !a.fim && (a.preso || a.id === 'guarda'))
  );
}
const presentes = (r) => r.els.filter((m) => !m.fim && !m.saindo);
function convocar(op = {}) {
  const lim = limite();
  if (!podeReunir(lim)) return false;
  const f = fora(),
    voo = NAT() && NA().fase === 'voando',
    pode = IDS.filter((i) => !f.includes(i) && !(voo && i === 'noel')),
    aqui = atores.filter((a) => !a.fim && !a.saindo && a.id !== 'guarda').map((a) => a.id);
  if (pode.length < 3) return false;
  const sorte = rnd(),
    gs = Object.keys(GRUPOS).filter((g) => NOME_G[g] && GRUPOS[g].filter((i) => pode.includes(i)).length >= 4);
  let g = op.g || null,
    l,
    mot = op.motivo;
  if (!g && !mot && gs.length && sorte < (diaDeFesta() ? 0.2 : 0.35) && !op.geral) g = sorteia(gs);
  if (g) {
    l = GRUPOS[g].filter((i) => pode.includes(i));
    mot = 'turma';
  } else {
    l = pode;
    if (!mot) {
      const c = MOT[TEMA].filter((m) => m !== ultMot);
      mot = sorteia(c);
    }
    ultMot = mot;
  }
  const todos = op.geral || g || rnd() < (diaDeFesta() ? 0.7 : 0.45),
    n = Math.min(lim, l.length, todos ? 999 : Math.round(entre(5, Math.max(6, l.length * 0.6))));
  // quem já está na página entra primeiro; depois, os que não apareceram há mais tempo
  l = [...l]
    .sort(() => rnd() - 0.5)
    .sort((a, b) => aqui.includes(b) - aqui.includes(a))
    .slice(0, n);
  if (l.length < 3) return false;
  const r = (REU = {
    mot,
    g,
    l,
    n: l.length,
    fase: 'chama',
    t0: performance.now(),
    seq: 0,
    linha: null,
    els: [],
    lug: new Map(),
    pran: [],
    q: 0,
    cheia: false,
    falhou: new Set(),
  });
  {
    const { l: rot, ...x } = MOTIVO[mot](r);
    Object.assign(r, { obj: null, larg: null }, x, { l_: rot });
  }
  lugares(r, l);
  medidor(r);
  {
    const extra = naCena().filter((a) => !l.includes(a.id));
    let x = extra.length + r.n - lim;
    for (const a of porSair(extra)) if (x-- > 0) mandaEmbora(a);
  }
  proxRonda = Math.max(proxRonda, performance.now() + 90000);
  proxRoda = performance.now() + 120000;
  dirige(r).catch((e) => {
    errou('reuniao', e);
    desfaz(r);
  });
  return true;
}
// arquibancada: os altos e os que voam atrás, o anfitrião no meio da frente
function lugares(r, ids) {
  const alto = (i) => (ELENCO[i].alt || 1) + (ELENCO[i].voa ? 0.5 : 0),
    h = ids[0],
    por = Math.max(3, Math.floor((W() - tam * 1.2) / (tam * 0.8)) + 1),
    fil = Math.min(4, Math.ceil(ids.length / por)),
    porF = Math.ceil(ids.length / fil);
  r.lug.clear();
  r.fil = fil;
  const resto = ids.slice(1).sort((a, b) => alto(a) - alto(b)),
    frente_ = [h, ...resto.splice(0, porF - 1)],
    filas = [frente_];
  while (resto.length) filas.push(resto.splice(0, porF));
  filas.forEach((fl, k) => {
    const n = fl.length,
      vao = k === 0 && r.obj ? tam * (r.larg || 0.8) * 0.6 : 0,
      passo = Math.min(tam * 1.2, (W() - tam * 1.3 - vao * 2) / Math.max(1, n - (fil > 1 ? 0.5 : 1))),
      ord = [];
    fl.forEach((id, i) => (i % 2 ? ord.push(id) : ord.unshift(id)));
    if (k === 0) {
      ord.splice(ord.indexOf(h), 1);
      ord.splice(Math.floor(ord.length / 2), 0, h);
    }
    ord.forEach((id, i) => {
      let x = W() / 2 + (i - (n - 1) / 2) * passo + (fil > 1 ? (k % 2 ? 0.25 : -0.25) * passo : 0);
      if (vao) x += (i < n / 2 ? -1 : 1) * vao;
      r.lug.set(id, { x, y: H() - 6 - k * tam * 0.44, k, ord: i / Math.max(1, n - 1) });
    });
  });
}
function medidor(r) {
  let n = 0,
    t0 = performance.now();
  const f = (t) => {
    if (REU !== r) return;
    n++;
    if (t - t0 > 1500) {
      r.qps = (n * 1000) / (t - t0);
      if (r.base == null) r.base = r.qps;
      n = 0;
      t0 = t;
    }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
function pranchas(r, ja) {
  for (let k = 1; k < r.fil; k++) {
    const e = D.createElement('div'),
      ls = [...r.lug.values()].filter((l) => l.k === k),
      a = Math.min(...ls.map((l) => l.x)) - tam * 0.5,
      b = Math.max(...ls.map((l) => l.x)) + tam * 0.5,
      y = H() - 6 - k * tam * 0.44;
    e.className = 'pers-obj pers-o-prancha';
    e.style.cssText = `left:${a}px;top:${y - 3}px;width:${b - a}px;height:${H() - y + 6}px;z-index:${-k * 2};border-top:7px solid ${NAT() ? '#eceff1' : '#6d4c41'};background:repeating-linear-gradient(90deg,#4e342e 0 8px,transparent 8px ${Math.round(tam * 1.5)}px);border-radius:3px`;
    raiz.appendChild(e);
    if (!ja) e.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 500, easing: 'ease-out' });
    r.pran.push(e);
  }
}
// o que fica no meio da roda (a mesa, a fogueira, o bolo…)
function mesa(r, ja) {
  const [w, hh, sv] = OBJ[r.obj],
    L = tam * (r.larg || 0.8);
  const o = D.createElement('div');
  o.className = 'pers-obj pers-o-' + r.obj;
  o.style.cssText = `width:${L}px;height:${(L * hh) / w}px;left:${W() / 2 - L / 2}px;top:${H() - 5 - (L * hh) / w}px`;
  o.innerHTML = `<svg viewBox="0 0 ${w} ${hh}">${sv}</svg>`;
  raiz.appendChild(o);
  if (!ja) o.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 420 });
  r.mesa = true;
  r.pran.push(o);
}
// mudou o tamanho deles, ou o da janela, no meio da reunião: os lugares, a arquibancada e a mesa se refazem na medida nova
function reacomodar(r) {
  const ids = r.fase === 'cena' ? presentes(r).map((m) => m.id) : r.l;
  if (ids.length) lugares(r, ids);
  if (r.fase !== 'cena') return;
  for (const e of r.pran) e.remove();
  r.pran = [];
  pranchas(r, true);
  if (r.mesa) mesa(r, true);
}
// quem foi chamado vem para o lugar dele e segue o roteiro; clicar, arrastar ou o Guarda interrompem, e ele volta sozinho
function posto(m, r) {
  return async (c) => {
    m.ocup = 1;
    m.vida = Math.max(m.vida, performance.now() - m.nasceu + 60000);
    let my = r.seq;
    try {
      const chega = async () => {
        const l = r.lug.get(m.id);
        if (!l) return;
        r.pos = 1;
        if (Math.abs(c.s.x - l.x) > 5 || Math.abs(c.s.y - l.y) > 5) {
          if (!c.d.voa) await aoChao(c);
          m.el.style.zIndex = l.k ? -l.k * 2 + 1 : '';
          if (c.d.voa) {
            c.olha(l.x);
            c.el.classList.add('a-voa');
            await c.vai(l.x, l.y, Math.min(2600, 500 + Math.hypot(l.x - c.s.x, l.y - c.s.y) * 2.2));
            c.el.classList.remove('a-voa');
          } else {
            await c.anda(l.x, 2.1);
            if (Math.abs(c.s.y - l.y) > 5) await c.arco(l.x, l.y, l.k ? tam * 0.35 : 2, l.k ? 420 : 120);
          }
          c.poe(l.x, l.y);
        }
        c.olha(l.x < W() / 2 - 4 ? W() : 0);
        m._lug = l;
        r.ok = r.ok || new Set();
        r.ok.add(m.id);
      };
      await chega();
      while (REU === r) {
        if (r.lug.get(m.id) !== m._lug) await chega();
        if (!r.lug.has(m.id)) return;
        if (r.seq !== my && r.linha) {
          my = r.seq;
          const [q, txt, ges] = r.linha,
            eu = q === '*' || q === m;
          if (eu) {
            if (q === '*') await c.esp(ges === 'ola' ? (m._lug.x / W()) * 900 : rnd() * 320);
            if (txt && (q !== '*' || r.vozes.has(m))) c.fala(txt, 900 + letras(txt) * 52);
            if (ges) await GESTO[ges](c);
          } else if (rnd() < 0.3) {
            await c.esp(rnd() * 300);
            if (q.s) c.olha(q.s.x);
            await c.t('cab', sorteia(['r0|r-5|r4|r0', 'y0|y4|y0|y4|y0']), 800);
          }
        } else {
          if (r.fase === 'chama' && rnd() < 0.012) c.diz('ocio');
          else if (rnd() < 0.03) await sorteia([O.olha, O.coca, GESTO.sim])(c);
          await c.esp(130 + rnd() * 120);
        }
      }
      // acabou: desce da arquibancada
      await c.esp(rnd() * 1600);
      m.el.style.zIndex = '';
      if (c.s.y < H() - 34) {
        if (c.d.voa) await c.vai(c.s.x, H() - tam * 0.5, 700);
        else await c.arco(c.s.x + entre(-0.4, 0.4) * tam, chaoY(), tam * 0.3, 480);
      }
    } finally {
      m.ocup = 0;
      if (REU !== r) m.el.style.zIndex = '';
    }
  };
}
async function dirige(r) {
  const viva = () => REU === r && ligado,
    pausa = async (ms) => {
      const f = performance.now() + ms;
      while (viva() && (performance.now() < f || D.hidden)) await espera(110);
    };
  // o anfitrião chama
  let h = atores.find((a) => a.id === r.l[0] && !a.fim);
  if (!h) {
    await abreVaga();
    if (!viva()) return;
    h = emCena(r.l[0]) || nascer(r.l[0]);
    if (!h) return desfaz(r);
  }
  const t1 = performance.now();
  while (viva() && !r.pos && performance.now() - t1 < 14000) await espera(150);
  if (!viva()) return;
  const chama = (t) =>
      interromper(h, async (c) => {
        m_(h);
        await posto_chama(c, t);
      }),
    m_ = (a) => {
      a.vida += 60000;
    };
  chama(typeof r.titulo === 'function' ? r.titulo(r) : r.titulo);
  await pausa(1500);
  r.fase = 'chega';
  const max = 16000 + r.n * 1100,
    t2 = performance.now();
  let ult = t2;
  while (viva() && performance.now() - t2 < max) {
    r.els = r.l.map((i) => atores.find((a) => a.id === i && !a.fim)).filter(Boolean);
    const ok = r.ok ? r.els.filter((m) => r.ok.has(m.id)).length : 0;
    if (ok >= r.n) break;
    if (r.cheia && ok >= r.els.length) break;
    await espera(200);
  }
  if (!viva()) return;
  r.els = r.l.map((i) => atores.find((a) => a.id === i && !a.fim && !a.saindo)).filter(Boolean);
  if (r.els.length < 3) return desfaz(r);
  if (r.els[0] !== h && !h.fim) r.els.unshift(h);
  if (r.els.length < r.n)
    lugares(
      r,
      r.els.map((m) => m.id),
    );
  r.fase = 'cena';
  const rot = typeof r.l_ === 'function' ? r.l_(r) : r.l_;
  pranchas(r);
  await pausa(900);
  if (r.obj && viva()) mesa(r);
  for (const [q, txt, ges] of rot) {
    if (!viva()) return;
    const v = presentes(r);
    if (v.length < 3) break;
    const a = q === '*' ? '*' : typeof q === 'string' ? vieram(r, q) : v[q % v.length];
    if (!a) continue;
    r.vozes = new Set(q === '*' && txt ? [...v].sort(() => rnd() - 0.5).slice(0, Math.min(6, Math.ceil(v.length / 3))) : []);
    r.linha = [a, txt, ges];
    r.seq++;
    await pausa(
      Math.max(
        txt ? 1050 + letras(txt) * 56 : 0,
        { danca: 3000, toca: 1700, canta: 2100, ola: 1700, palmas: 1300, bu: 1300, flash: 900, abraco: 1500, brinde: 1500 }[ges] || 1050,
      ),
    );
  }
  if (!viva()) return;
  const batida = !NAT() && guardaLigado() && conf.guarda.ordem && rnd() < 0.35;
  if (!batida && presentes(r)[0]) {
    r.vozes = new Set();
    r.linha = [
      presentes(r)[0],
      sorteia(
        NAT()
          ? ['Voltem sempre! Feliz Natal!', 'Ao trabalho, pessoal!', 'Quem lava a louça?']
          : ['Reunião encerrada. Sumam!', 'Até a próxima lua cheia!', 'Mesma hora, mesmo cemitério.'],
      ),
      'aceno',
    ];
    r.seq++;
    await pausa(2300);
  }
  desfaz(r);
  if (batida && ligado) {
    proxRonda = performance.now() + entre(120, 200) * 1000;
    entraGuarda(async (c) => {
      doLado(c);
      c.fala('Quem autorizou esta reunião?!', 2400);
      await c.anda(c.s.x < W() / 2 ? W() * 0.2 : W() * 0.8, 1.8);
      espantar(c.m, true);
      c.f('bd', 'r0|r-26|r18|r0', 500, { rep: 9 });
      await c.anda(W() / 2, 1.6);
      await c.esp(1500);
      c.fala(
        sorteia([
          r.els.length > 24 ? 'Eram dezenas. Ninguém vai acreditar.' : 'Ninguém vai acreditar nisso.',
          'E nem me convidaram.',
          'Deixaram tudo bagunçado…',
        ]),
        2600,
      );
      await c.esp(2600);
      await S.lado(c);
    });
  }
}
async function posto_chama(c, t) {
  const m = c.m;
  m.ocup = 1;
  try {
    c.fala(t, 3000);
    anel(c.s.x, c.s.y - c.s.h * 0.5, NAT() ? '#ffd54f' : '#ce93d8', tam * 1.6, 800);
    await GESTO.aceno(c);
    await GESTO.pula(c);
    await c.esp(500);
  } finally {
    m.ocup = 0;
  }
}
// fim: cada um vai embora no seu tempo e do seu jeito; ficam poucos
function desfaz(r) {
  if (REU !== r) return;
  REU = null;
  r.linha = null;
  for (const e of r.pran) {
    const a = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 900, fill: 'forwards' });
    a.onfinish = a.oncancel = () => e.remove();
  }
  const t = performance.now();
  proxAlvo = 0;
  const fica = movimento(t, Math.max(1, limite())),
    v = atores.filter((a) => !a.fim && !a.saindo && a.id !== 'guarda').sort(() => rnd() - 0.5);
  v.forEach((m, i) => {
    m.vida = t - m.nasceu + (i < fica ? entre(25, 70) : entre(1.5, 4 + Math.min(22, v.length))) * 1000;
  });
  proximo = t + 12000;
  proxReu = t + (diaDeFesta() ? entre(5, 13) : entre(9, 26)) * 60000;
}
// a cada pulso: chega mais um, ou a página avisa que não cabe
function pulsoReu(t, q, lim) {
  const r = REU;
  proxRonda = Math.max(proxRonda, t + 30000);
  proxRoda = t + 60000;
  if (lim < 3 || t - r.t0 > 240000) return desfaz(r);
  if (r.fase !== 'chega') return;
  const tem = new Set(q.map((a) => a.id)),
    falta = r.l.filter((i) => !tem.has(i));
  if (!falta.length || r.cheia) return;
  if (r.base && q.length >= 5 && r.qps < Math.max(6, r.base * 0.55)) {
    if ((r.lento = (r.lento || 0) + 1) >= 3) {
      r.cheia = true;
      r.n = q.length;
      const h = q[0];
      if (h) h.fala('Não cabe mais ninguém! Vamos assim mesmo.', 2400);
      return;
    }
  } else r.lento = 0;
  for (let k = 0; k < Math.min(falta.length, r.n > 14 ? 2 : 1) && q.length + k < lim; k++) nascer(falta[k]);
}

// ------------------------------------------------------------------ quem está valendo
let IDS = [];
const noTema = (i) => { const t = ELENCO[i].t || 'bruxas'; return t === 'ambos' || t === TEMA; };
const noTema_ = (i) => ELENCO[i] && noTema(i);
function trocaTema(t) {
  TEMA = t;
  IDS = t === 'guarda' ? [] : Object.keys(ELENCO).filter((i) => i !== 'guarda' && noTema(i));
  ultimos = [];
}
// o dia de cada um: janelas em MMDD; no dia da lenda ele aparece mais e faz o que a lenda conta
let ENSAIO = null;
const hojeMD = () => {
  if (ENSAIO) return ENSAIO.md;
  const d = new Date();
  return (d.getMonth() + 1) * 100 + d.getDate();
};
const horaD = () => (ENSAIO && ENSAIO.hora != null ? ENSAIO.hora : new Date().getHours());
const noDia = (d) => {
  const m = hojeMD();
  return (d.dias || []).find((w) => (w.de <= w.ate ? m >= w.de && m <= w.ate : m >= w.de || m <= w.ate)) || null;
};
const fora = () => (Array.isArray(conf.fora) ? conf.fora : []);

// ------------------------------------------------------------------ quem decide
let proxBag = 0, proxRoda = 0;
// indo embora: no dia dele, do jeito da lenda; senão, do jeito dele ou do acervo comum
function despedida(m) {
  return async (c) => {
    const d = m.d, w = noDia(d), l = d.s || [];
    if (w && w.s && rnd() < 0.6) await sorteia(w.s)(c);
    else {
      const comum = NAT() ? [S.lado, S.monte, S.caixa, S.cartao, d.voa ? S.voando : S.monte] : [S.lado, S.fumaca, S.cartao, d.voa ? S.voando : S.afunda, S.portal];
      await (rnd() < 0.68 && l.length ? sorteia(l) : sorteia(comum))(c);
    }
    if (!c.m.fim) c.some();
  };
}
function travessura(m) {
  const t = performance.now();
  if (naLive() || !conf.mexer || !m.d.trav || t < proxBag || BAG.size >= Math.min(6, 2 + Math.floor(atores.length / 5)) || rnd() > 0.34) return null;
  proxBag = t + entre(7, 20) * 1000;
  if (LADRAO[m.id] && t > proxRoubo && !ROUBO.size && rnd() < 0.6) {
    proxRoubo = t + entre(35, 80) * 1000;
    return B.rouba;
  }
  return sorteia([B.entorta, B.entorta, B.empurra, B.carrega, B.carrega, B.troca, B.gangorra]);
}
function decidir(m) {
  const d = m.d, x = rnd();
  m.ocup = 0;
  if (m.saindo) return m.saindo === 2 ? S.fumaca : m.id === 'guarda' ? S.lado : S.foge; // estava indo embora e alguma coisa interrompeu: termina de ir
  if (m.leva) return comSaque(m);
  if (REU && REU.lug.has(m.id)) return posto(m, REU);
  if (performance.now() - m.nasceu > m.vida) return despedida(m);
  const brinca = naLive() && m.id !== 'guarda' ? brincadeira(m) : null;
  if (brinca) return brinca;
  if (foraDaTela(m)) return naTelaDeNovo; // entrava, ou voltava de um serviço, e alguma coisa interrompeu: termina de entrar
  if (m.id === 'guarda') {
    m.passeando = 1;
    if (x < 0.45) return sorteia(d.o);
    return x < 0.8 ? O.passeia : async (c) => { c.diz('ocio'); await O.olha(c); };
  }
  const x0 = naLive() ? paraAVista(m) : null;
  if (x0 != null) return (c) => c.anda(x0, 1.5); // ficou atrás de um overlay: sai para onde dá para ver
  if (naLive() && !conf.passear) return sorteia([O.olha, O.acena, O.pulinho]); // só veio trabalhar: acena e vai embora, sem passear
  const w = noDia(d);
  if (w && w.o && rnd() < 0.42) { m.passeando = 1; return sorteia(w.o); }
  const arte = travessura(m);
  if (arte) return arte;
  if ((BAG.size || ROUBO.size) && ajudante(m) && !m.social && rnd() < 0.6) return B.ajuda;
  if (atores.length > 1 && !m.social && rnd() < 0.17) {
    return async (c) => {
      setTimeout(() => { if (ligado && livreSocial(m)) puxaPapo(m); }, 30);
      await c.esp(400);
    };
  }
  m.passeando = 1;
  if (x < 0.34) return sorteia(d.o);
  if (x < 0.47) return async (c) => { c.diz('ocio'); await sorteia([O.olha, O.acena, O.coca])(c); };
  if (x < 0.72) return d.anda === 'pulo' || d.anda === 'trote' ? O.passeinho : sorteia([O.passeia, O.passeinho]);
  if (x < 0.8) return naLive() ? O.passeia : O.sobe; // (na live, subir nos overlays é brincadeira: quem marca a hora é «Brincam»)
  if (x < 0.87 && !naLive() && conf.mexer) return d.trav ? O.cutuca : ajudante(m) ? B.lustra : O.olha;
  return sorteia([O.boceja, O.pulinho, O.danca, O.espirra, O.tropeca, O.senta, O.olha]);
}
// Quantos cabem em cena: o número que a pessoa escolheu, de 0 (ninguém) até o elenco inteiro da vez. Vale para todo mundo, o Guarda também,
// e nunca é passado: quem chega espera uma vaga, e quem tem pressa (um aviso, um chamado) faz alguém sair antes.
const LIM_NIVEL = [999, 999, 999, 3, 1, 0];
const naCena = () => atores.filter((a) => !a.fim);
function teto() {
  if (!pedeTam()) return 0; // tamanho 0: invisíveis
  const n = conf.quantos == null ? PADRAO.quantos : Math.max(0, Math.round(+conf.quantos) || 0), f = fora();
  return Math.min(n, IDS.filter((i) => !f.includes(i)).length + (guardaLigado() ? 1 : 0));
}
// o que vale agora: o número da pessoa, ou menos, se o Guarda estiver segurando as animações
const limite = () => (performance.now() < expulsoAte ? 0 : Math.min(LIM_NIVEL[protecao()], teto()));
let reserva = 0; // lugares de quem já foi chamado e ainda está para entrar
const vagas = () => limite() - naCena().length - reserva;
// some já, na fumacinha
function mandaEmbora(a) {
  a.saindo = 2;
  interromper(a, S.fumaca);
}
// quem sai primeiro quando falta lugar: quem está à toa há mais tempo. Quem foi chamado pela pessoa fica por último. Ninguém larga um overlay no
// meio do caminho (ocup 1); quem só pede like ou arruma a tela (ocup 2) termina, a não ser que a pessoa tenha baixado o número ou chamado alguém (ja)
const naReuniao = (a) => !!REU && REU.lug.has(a.id);
const custa = (a) => (naReuniao(a) ? (a.id === REU.l[0] ? 3 : 2) : a.ocup ? 4 : a.social ? 1 : 0);
const porSair = (l, ja) => l.filter((a) => !a.saindo && !a.preso && (!a.ocup || naReuniao(a) || (ja && a.ocup > 1))).sort((a, b) => (a.chamado || 0) - (b.chamado || 0) || custa(a) - custa(b) || a.nasceu - b.nasceu);
// a pessoa baixou o número (ou o Guarda segurou): quem passou da conta sai agora
function enxugar() {
  const q = naCena(), g = q.find((a) => a.id === 'guarda'), t = teto(), gente = q.filter((a) => a !== g);
  let passou = q.filter((a) => a.saindo !== 2).length - t;
  for (const a of q) if (passou > 0 && a.saindo === 1 && (!t || !a.preso)) { mandaEmbora(a); passou--; } // já ia embora, mas andando
  if (g && !t && !g.saindo) mandaEmbora(g);
  const lim = Math.min(limite(), t - (g && !g.saindo ? 1 : 0)), ficam = gente.filter((a) => !a.saindo);
  let sobra = ficam.length - Math.max(0, lim);
  if (sobra <= 0) return;
  for (const a of lim > 0 ? porSair(ficam, true) : ficam) if (sobra-- > 0) mandaEmbora(a);
}
// abre lugar para quem tem pressa. true = há n lugares agora mesmo
async function abreVaga(n = 1, cabem = limite, ja = false) {
  const g = geral;
  reserva += n;
  try {
    for (let k = 0; k < 70; k++) {
      if (!ligado || g !== geral || cabem() < n) return false;
      const q = naCena(), sobra = cabem() - q.length;
      if (sobra >= n) return true;
      let falta = n - sobra - q.filter((a) => a.saindo).length;
      for (const a of porSair(q, ja)) if (falta-- > 0) mandaEmbora(a);
      await espera(90);
    }
    return false;
  } finally {
    reserva -= n;
  }
}
function nascer(id, entrada) {
  if (naCena().length >= teto()) return null; // o número é o número
  const m = new Ator(id, -tam * 6, H()), d = m.d, w = noDia(d);
  m.ger = geral;
  const comum = NAT()
    ? [E.lado, E.monte, E.caixa, E.tobogan, E.ceu, E.espia, E.espia, d.voa ? E.voando : E.tobogan]
    : [E.lado, E.tumulo, E.fumaca, E.ceu, E.espia, E.espia, E.abobora, E.portal, d.voa ? E.voando : E.espia];
  const f = entrada || (w && w.e && rnd() < 0.75 ? sorteia(w.e) : rnd() < 0.7 && d.e ? sorteia(d.e) : sorteia(comum));
  viver(m, async (c) => {
    await f(c);
    if (entrada && naLive()) return; // quem veio trazer ou levar já disse o que tinha a dizer
    if (w && w.falas && rnd() < 0.7) c.fala(sorteia(w.falas));
    else if (rnd() < 0.5) c.diz('chega');
  }).catch((e) => errou('viver', e));
  return m;
}
const emCena = (id) => atores.find((a) => a.id === id && !a.fim);
function chamar(id) {
  if (!ligado || !ELENCO[id]) return null;
  const j = emCena(id);
  if (j) {
    j.saindo = 0;
    j.chamado = performance.now();
    const acena = async (c) => { c.fala('Tô aqui!', 1200); await O.acena(c); };
    if (naLive() && j.ocup === 1) j.fila.push(acena); // está com um overlay nas mãos: termina, e aí acena
    else interromper(j, acena);
    return j;
  }
  if (id !== 'guarda' && !noTema(id)) return null;
  expulsoAte = 0;
  if (limite() < 1) return null; // com 0, ninguém vem
  if (vagas() > 0 && !chamados.length) return vem(id);
  chamados = [...chamados.filter((x) => x !== id), id].slice(-limite()); // cena cheia: um sai, este entra (mais chamados do que lugares: valem os últimos)
  atender();
  return true;
}
let chamados = [], atendendo = false; // quem a pessoa chamou e ainda espera um lugar
function vem(id) {
  if (id === 'guarda') return ronda(true);
  const m = nascer(id);
  if (m) m.chamado = performance.now();
  return m;
}
async function atender() {
  if (atendendo) return;
  atendendo = true;
  try {
    while (chamados.length) {
      const n = Math.min(chamados.length, limite());
      if (n > 0 && (await abreVaga(n, limite, true))) { for (const id of chamados.splice(0, Math.max(1, vagas()))) if (!emCena(id)) vem(id); }
      else if (n <= limite()) break; // não deu (o número baixou no meio da espera? Tenta com ele)
    }
  } catch (e) { errou('chamar', e); }
  chamados = [];
  atendendo = false;
}
// quem entra agora: quem não apareceu há mais tempo, com mais chance para o dono do dia e para a turma de quem já está
function proximoDaFila(q) {
  const tem = new Set(q.map((a) => a.id)), nao = new Set([...fora(), ...ultimos]);
  let l = IDS.filter((i) => !tem.has(i) && !nao.has(i));
  if (!l.length) l = IDS.filter((i) => !tem.has(i) && !fora().includes(i));
  if (!l.length) return null;
  const tur = new Set(q.flatMap((a) => [...amigos(a.id)]));
  const pe = l.map((i) => (noDia(ELENCO[i]) ? 6 : 1) * (i === 'noel' && NA().fase === 'voando' ? 6 : 1) * (tur.has(i) ? 1.8 : 1));
  let r = rnd() * pe.reduce((a, b) => a + b, 0), n = 0;
  while ((r -= pe[n]) > 0 && n < l.length - 1) n++;
  const id = l[n];
  ultimos.push(id);
  if (ultimos.length > Math.max(0, Math.min(10, IDS.length - 9))) ultimos.shift();
  return id;
}
function pulso() {
  if (!ligado || D.hidden) return;
  enxugar();
  const t = performance.now(), q = naCena(), gente = q.filter((a) => a.id !== 'guarda'), passeia = !naLive() || conf.passear;
  if (REU) pulsoReu(t, gente, limite() - (q.length - gente.length) - reserva);
  else if (conf.reunioes && !naLive() && t > proxReu && !convocar()) proxReu = t + entre(50, 120) * 1000;
  // a hora da ronda: a próxima vaga é do Guarda
  const ronda_ = !REU && t > proxRonda && passeia && guardaLigado() && conf.guarda.ordem && !emCena('guarda');
  if (ronda_ && vagas() > 0) { proxRonda = t + entre(100, 190) * 1000; ronda(); }
  else if (!ronda_ && !REU && passeia && t > proximo) {
    const falta = Math.min(vagas(), movimento(t, limite()) - q.length);
    for (let k = falta > 12 ? 2 : 1; falta > 0 && k > 0 && vagas() > 0; k--) {
      const id = proximoDaFila(naCena());
      if (id) nascer(id);
    }
    if (falta > 0) proximo = t + (falta > 4 ? entre(200, 900) : falta > 1 ? entre(900, 3000) : entre(3000, 9000)); // cena vazia enche depressa
  }
  conferePoleiros();
  zelar();
  if (t > proxRoda && gente.length > 2) { proxRoda = t + entre(35, 80) * 1000; roda(); }
  if (naLive()) pulsoOv(t, naCena());
}

// ------------------------------------------------------------------ o mouse (e o dedo), só no painel e nas configurações
function acertar(x, y) {
  if (naLive() || !livre(x, y)) return null;
  for (let i = atores.length - 1; i >= 0; i--) {
    const a = atores[i];
    if (a.fim) continue;
    const q = a.el.getBoundingClientRect(), m = q.width * 0.14;
    if (x > q.left + m && x < q.right - m && y > q.top + q.height * 0.05 && y < q.bottom) return a;
  }
  return null;
}
let pego = null, ultMov = 0, sobre = null, pego_v = { x: 0, y: 0 };
function mover(e) {
  if (!ligado) return;
  mouse = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (pego) {
    const m = pego.m;
    if (!pego.arrasta && Math.hypot(e.clientX - pego.x0, e.clientY - pego.y0) > 7) {
      pego.arrasta = true;
      m.preso = true;
      m.cala();
      interromper(m, async (c) => {
        c.el.classList.add('preso');
        frente.appendChild(c.el);
        c.fala(sorteia(['Me põe no chão!', 'Ei, ei, ei!', 'Socorro!', 'Altura não!']), 1500);
        while (m.preso) await c.esp(60);
        raiz.appendChild(c.el);
        c.el.classList.remove('preso');
        await cair(c, pego_v);
      });
      R.classList.add('pers-pega');
    }
    if (pego.arrasta) {
      if (e.cancelable) e.preventDefault();
      const t = performance.now(), dt = Math.max(8, t - pego.t);
      pego.vx = 0.7 * (pego.vx || 0) + (0.3 * (e.clientX - pego.x)) / dt;
      pego.vy = 0.7 * (pego.vy || 0) + (0.3 * (e.clientY - pego.y)) / dt;
      pego.x = e.clientX;
      pego.y = e.clientY;
      pego.t = t;
      m.poe(e.clientX, e.clientY + m.s.h * 0.35);
    }
    return;
  }
  const t = performance.now();
  if (t - ultMov < 70) return;
  ultMov = t;
  // os olhos acompanham o mouse
  for (const a of atores) {
    const dx = (mouse.x - a.s.x) * a.s.dir, dy = mouse.y - (a.s.y - a.s.h * 0.65), h = Math.hypot(dx, dy) || 1, k = 1.7 * Math.min(1, h / 60);
    for (const o of a._olhos || (a._olhos = a.el.querySelectorAll('.p-olho'))) o.style.transform = `translate(${((dx / h) * k).toFixed(1)}px,${((dy / h) * k).toFixed(1)}px)`;
  }
  const s = e.pointerType === 'touch' ? null : acertar(e.clientX, e.clientY);
  if (s !== sobre) {
    sobre = s;
    R.classList.toggle('pers-mao', !!s);
    if (s && !s.notou && rnd() < 0.5) {
      s.notou = 1;
      try { s.f('cab', 'r0|r-9|r0', 420); } catch { /* a cena dele acabou agora */ }
    }
  }
}
async function cair(c, v) {
  const s = c.s, x0 = s.x, y0 = s.y, alvo = c.d.voa && rnd() < 0.6 ? Math.min(H() - tam * 0.5, y0 + tam * 0.2) : chaoY();
  const x = Math.max(tam * 0.5, Math.min(W() - tam * 0.5, x0 + v.x * 380));
  if (c.d.voa && alvo < H() - tam * 0.4) {
    c.diz('solta');
    c.el.classList.add('a-voa');
    await c.vai(x, alvo, 900);
    await c.esp(500);
    await c.vai(x, chaoY(), 1500);
    return;
  }
  if (y0 < alvo - tam * 1.3) c.diz('solta');
  const ps = [], vy = v.y * 400, n = 12, ms = Math.max(260, Math.sqrt(Math.max(1, alvo - y0)) * 27);
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    ps.push([x0 + (x - x0) * k, Math.min(alvo, y0 + vy * k * (1 - k) * 1.4 + (alvo - y0) * k * k)]);
  }
  c.f('eu', `r0|r${v.x > 0 ? 360 : -360}`, ms);
  await c.caminho(ps, ms);
  c.fx('bola', '#a1887f', 8, { y: 0, d: 44 });
  await c.t('eu', 'sy1|sy.5,sx1.4|sy1.12,sx.94|s1', 420);
  if (rnd() < 0.5) c.fx('estrela', '#ffeb3b', 5, { y: 96, d: 34 });
  await c.t('cab', 'r0|r-14|r14|r-8|r0', 900);
}
function baixar(e) {
  if (e.button || !ligado) return;
  const m = acertar(e.clientX, e.clientY);
  if (!m) return;
  pego = { m, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  if (e.pointerType !== 'touch') e.preventDefault();
}
function soltar(e) {
  if (!pego) return;
  const { m, arrasta, vx = 0, vy = 0, t } = pego;
  pego = null;
  R.classList.remove('pers-pega');
  if (arrasta) {
    const parado = performance.now() - t > 120;
    pego_v = parado ? { x: 0, y: 0 } : { x: Math.max(-2.4, Math.min(2.4, vx)), y: Math.max(-3, Math.min(2, vy)) };
    m.preso = false;
    return;
  }
  if (e.type === 'pointerup') clicar(m);
}
function clicar(m) {
  if (m.fim || m.saindo) return;
  if (m.leva && m.id === m.leva.lad) {
    const r = m.leva;
    interromper(m, async (c) => {
      c.fala(sorteia(['Tá bom, toma!', 'Você me achou!', 'Eu ia devolver… amanhã.']), 1400);
      await c.t('eu', 'y0|y-10|y0', 300);
      await porDeVolta(c, r);
      c.fala('Estraga-prazeres!', 1200);
    });
    return;
  }
  m.cliques++;
  m.vida += 9000;
  if (m.cliques >= 7 && m.id !== 'guarda') {
    interromper(m, async (c) => {
      c.fala(sorteia(NAT()
        ? ['Chega! Vou comemorar em outra tela.', 'Tá bom, tá bom, já vou!', 'Assim você perde o presente!']
        : ['Chega! Vou assombrar outra tela.', 'Tá bom, tá bom, já vou!', 'Você é mais assustador que eu!']));
      await c.t('eu', 'x0|x-3|x3|x0', 100, { rep: 7 });
      await sorteia(c.d.s || [S.fumaca])(c);
      if (!c.m.fim) c.some();
    });
    return;
  }
  const u = m.d.r || [];
  if (rnd() < 0.74 && u.length) {
    m._r = (m._r == null ? Math.floor(rnd() * u.length) : m._r + 1) % u.length;
    interromper(m, u[m._r]);
  } else interromper(m, sorteia([Rz.pulo, Rz.ri, Rz.gira, Rz.bu, Rz.estatua, Rz.corre]));
}
// dois cliques no vazio: cai um doce (ou um biscoito), e o mais próximo vai buscar
function darDoce(e) {
  if (!ligado || naLive() || !livre(e.clientX, e.clientY) || acertar(e.clientX, e.clientY)) return;
  const sel = window.getSelection && getSelection();
  if (sel && sel.removeAllRanges) sel.removeAllRanges();
  const y = chaoY(), x = e.clientX, o = NAT() ? OBJ.biscoito : OBJ.doce, doce = D.createElement('div');
  doce.className = 'pers-obj';
  doce.style.cssText = `width:${tam * 0.36}px;height:${tam * 0.2}px;left:${x - tam * 0.18}px;top:${y - tam * 0.2}px`;
  doce.innerHTML = `<svg viewBox="0 0 ${o[0]} ${o[1]}">${o[2]}</svg>`;
  raiz.appendChild(doce);
  doce.animate([
    { transform: `translateY(${e.clientY - y}px) rotate(0)` }, { transform: 'translateY(0) rotate(540deg)', offset: 0.7 },
    { transform: 'translateY(-14px) rotate(600deg)', offset: 0.85 }, { transform: 'translateY(0) rotate(720deg)' },
  ], { duration: Math.max(300, Math.sqrt(Math.max(1, y - e.clientY)) * 30), easing: 'ease-in' });
  const m = atores.filter((a) => !a.fim && !a.saindo && !a.preso).sort((a, b) => Math.abs(a.s.x - x) - Math.abs(b.s.x - x))[0];
  if (!m) { setTimeout(() => doce.remove(), 6000); return; }
  interromper(m, async (c) => {
    try {
      c.fala(NAT() ? 'Biscoito!' : 'Doce!', 800);
      await aoChao(c);
      await c.anda(x + (c.s.x < x ? -1 : 1) * tam * 0.34, 2);
      await c.t('corpo', 'r0|r30|r30|r0', 600);
    } finally {
      doce.remove();
    }
    c.f('boca', 's1|s1.5|s1', 240, { rep: 4 });
    c.fx('cora', '#ff80ab', 6, { y: 90, ang: -1.57, d: 50 });
    c.diz('doce');
    m.vida += 15000;
    await O.pulinho(c);
    await c.esp(900);
  });
}
// o apoio saiu do lugar (a página rolou, mudou de tamanho, trocou de aba; o overlay saiu): quem estava em cima cai
function perdeuApoio(a) {
  a.s.pol = null;
  interromper(a, async (c) => { c.fala('Opa, mexeu!', 900); await aoChao(c); });
}
function rolou() {
  cachePol.t = -1e9;
  for (const a of atores) if (a.s.pol && !a.fim && !a.preso && a.s.y < H() - 40) perdeuApoio(a);
}
function conferePoleiros() {
  for (const a of atores) {
    let p = a.s.pol;
    if (!p || a.fim || a.preso) continue;
    if (a.s.y > H() - 40) { a.s.pol = null; continue; }
    while (p.e && virou.has(p.e)) p = a.s.pol = { ...p, e: virou.get(p.e) };
    const q = p.e && p.e.isConnected && caixa(p.e);
    if (!q || Math.abs(q.top - p.y) > 7 || a.s.x < q.left - 4 || a.s.x > q.right + 4 || (naLive() && !overlays().some((o) => o.e === p.e))) perdeuApoio(a);
  }
}
// quem está em cena muda de tamanho na hora, e quem está numa reunião vai para o lugar dele na medida nova.
// No meio de um serviço: parado, já; andando, no fim do passo; com um overlay nas mãos, assim que terminar
function redimensionar() {
  cachePol.t = -1e9;
  if (REU) reacomodar(REU);
  for (const a of naCena()) {
    const junto = naReuniao(a);
    if (a.preso) remedir(a);
    else if (a.saindo) continue;
    else if (junto || !a.ocup) {
      a.cala();
      interromper(a, junto ? posto(a, REU) : a.s.pol ? O.olha : naTelaDeNovo);
      remedir(a);
    } else if (!(naLive() && a.ocup === 1) && !a.el.getAnimations().some(ehMinha)) remedir(a);
  }
}
// estava chegando, subindo ou voando quando foi interrompido: termina de entrar na tela
const beirada = () => Math.min(tam * 0.15, W() * 0.1); // (com alguém do tamanho da tela, a beirada é a da tela)
const foraDaTela = ({ s }) => !s.pol && (s.x < beirada() || s.x > W() - beirada() || s.y < 0 || s.y > H() + 2);
async function naTelaDeNovo(c) {
  const s = c.s, beira = Math.max(-tam * 0.7, Math.min(W() + tam * 0.7, s.x));
  if (beira !== s.x) c.poe(beira, s.y); // entrava pela lateral num tamanho maior: com o passo de agora, viria de muito longe
  const b = Math.min(W() / 2, tam * 0.5), dentro = (x) => Math.max(b, Math.min(W() - b, x));
  if (s.y > H() + 2) await c.vai(dentro(s.x), chaoY(), 300);
  else if (c.d.voa && s.y < tam * 0.6) await c.vai(dentro(s.x), H() * 0.4, 900);
  else await aoChao(c);
  if (s.x < Math.min(tam * 0.3, b) || s.x > W() - Math.min(tam * 0.3, b)) await c.anda(dentro(xLivre(c)), 1.5);
}
let ouvindo = false;
function ouvir() {
  if (ouvindo) return;
  ouvindo = true;
  addEventListener('resize', () => {
    const antes = tam;
    medir();
    rolou();
    clearTimeout(ouvir.t);
    if (Math.abs(tam - antes) > antes * 0.2) redimensionar(); // mudança pequena (a barra do celular): cada um acerta no próximo passo
    else if (REU) ouvir.t = setTimeout(() => { if (REU) reacomodar(REU); }, 250); // (e a reunião volta para o meio da janela)
  });
  if (naLive()) return; // na live ninguém clica: o mouse é do jogo
  addEventListener('pointermove', mover, { passive: false });
  addEventListener('pointerdown', baixar, true);
  addEventListener('pointerup', soltar);
  addEventListener('pointercancel', soltar);
  addEventListener('dblclick', darDoce);
  addEventListener('scroll', rolou, { passive: true });
  addEventListener('click', (e) => { if (ligado && sobre && acertar(e.clientX, e.clientY)) e.stopPropagation(); }, true);
  addEventListener('dragstart', (e) => { if (pego) e.preventDefault(); });
}
function acender() {
  if (ligado) return;
  ligado = true;
  geral++;
  medir();
  const nova = (id) => {
    const e = D.createElement('div');
    e.id = id;
    e.setAttribute('aria-hidden', 'true');
    e.setAttribute('data-no-i18n', '');
    e.dataset.tela = conf.pagina;
    e.style.setProperty('--pers-tam', tam + 'px');
    return e;
  };
  raiz = nova('obs-personagens');
  meio = nova('obs-personagens-m');
  frente = nova('obs-personagens-f');
  frente.innerHTML = DEFS;
  (naLive() ? D.body : R).append(raiz, meio, frente);
  camada();
  medir(); // agora com a faixa do chão
  ouvir();
  const t = performance.now();
  proximo = t + 1200;
  proxReu = naLive() ? Infinity : t + entre(3, 10) * 60000; // reunião é coisa de bastidor
  proxRonda = t + entre(45, 80) * 1000;
  proxPede = t + entre(60, 120) * 1000;
  proxBrinca = t + 20000;
  proxAlvo = 0;
  REU = null;
  cachePol.t = -1e9;
  clearInterval(relogio);
  relogio = setInterval(() => { try { pulso(); } catch (e) { errou('pulso', e); } }, 900);
}
function camada() {
  if (!raiz) return;
  raiz.dataset.camada = naLive() ? 'live' : conf.camada === 'frente' ? 'frente' : 'atras';
  if (naLive()) {
    raiz.style.zIndex = conf.zAtras == null ? '' : conf.zAtras;
    frente.style.zIndex = conf.zFrente == null ? '' : conf.zFrente;
  }
}
function apagar() {
  if (!ligado) return;
  ligado = false;
  REU = null;
  clearInterval(relogio);
  apagarOv();
  devolveTudo(0);
  for (const a of [...atores]) {
    a.fim = true;
    a._t.n++;
    for (const ac of [...a._t.ac]) ac();
    for (const x of a.el.getAnimations({ subtree: true })) x.cancel();
    a.cala();
  }
  atores = [];
  contaFx = 0;
  pego = sobre = null;
  R.classList.remove('pers-mao', 'pers-pega');
  R.style.removeProperty('--pers-chao');
  raiz.remove();
  meio.replaceChildren();
  meio.remove();
  frente.remove();
}

// ------------------------------------------------------------------ 👮 o Guarda da Live
// Três trabalhos, cada um com a sua chave:
//  • PROTEGE: a live no ar e o OBS perdendo quadros por falta de máquina → segura as animações e deixa poucos em cena; continuou → tira
//    todo mundo e para o fundo; normalizou → solta tudo. (Quadro perdido na internet não é culpa da animação: aí ele só avisa.)
//  • AVISA do que passou batido: conexão que caiu ou voltou, microfone mudo com a live no ar, som preso, comentário esquecido na tela.
//  • PÕE ORDEM: faz a ronda, espanta os travessos, devolve o que saiu do lugar.
let REDES = []; // as redes conectadas agora: [{ id, nome, icone }]
const SAUDE = { ar: false, nivel: 0, ruim: 0, bom: 0, rede: 0, h: [] };
const protecao = () => (guardaLigado() && conf.guarda.protege ? SAUDE.nivel : 0);
// o retrato do OBS, a cada 2 s: { transmitindo, fps, render, saida, rede } (os três últimos são contadores que só sobem)
function saude(o) {
  const t = performance.now(), s = SAUDE;
  if (!o || !o.transmitindo) {
    s.ar = false;
    s.h.length = 0;
    s.ruim = s.bom = s.rede = 0;
    mudaNivel(0);
    return;
  }
  const n = (+o.render || 0) + (+o.saida || 0), r = +o.rede || 0, u = s.h[s.h.length - 1];
  if (!s.ar || (u && (n < u.n || r < u.r))) s.h.length = 0; // a live começou (ou recomeçou): mede do zero
  s.ar = true;
  s.h.push({ t, n, r });
  while (s.h.length > 2 && t - s.h[0].t > 12000) s.h.shift();
  const p = s.h[0], seg = (t - p.t) / 1000;
  if (seg < 6) return;
  const total = Math.max(10, +o.fps || 60) * seg, perde = (n - p.n) / total;
  if (perde >= 0.02) {
    s.bom = 0;
    s.ruim = s.ruim || t;
    if (!s.nivel) mudaNivel(3);
    else if (s.nivel < 5 && t - s.ruim > 15000) mudaNivel(5);
  } else if (perde < 0.004) {
    s.ruim = 0;
    s.bom = s.bom || t;
    if (s.nivel && t - s.bom > 45000) mudaNivel(0);
  }
  if ((r - p.r) / total >= 0.03) {
    if (t - s.rede > 600000 || !s.rede) { s.rede = t; avisar('internet'); }
  }
}
// a proteção vale no painel mesmo num tema sem personagens (aí ele segura a animação sem aparecer); na live, só com eles ligados
const vigiando = () => !!(guardaLigado() && conf.guarda.protege && (ligado || !naLive()));
function mudaNivel(n) {
  const de = SAUDE.nivel;
  if (n === de || (n && !vigiando())) return;
  SAUDE.nivel = n;
  try { if (API.aoFrear) API.aoFrear(n); } catch (e) { errou('freio', e); }
  if (!ligado) return;
  if (n > de) alarme();
  else if (!n && guardaLigado()) alivio();
}
// O Guarda conta no número: com a cena cheia, alguém some na fumaça antes de ele entrar; com 0, ele não vem (false)
async function entraGuarda(cena) {
  const g = emCena('guarda');
  if (g) { interromper(g, cena); return true; }
  return (await abreVaga(1, teto)) && !emCena('guarda') && !!nascer('guarda', cena);
}
// fim da festa: ele entra correndo e põe todo mundo para fora (para o público, sem falar de técnica)
function alarme() {
  if (protecao() >= 5) expulsoAte = performance.now() + 30000;
  const cena = async (c) => {
    if (c.s.x < -tam || c.s.x > W() + tam) doLado(c);
    c.fala(naLive() ? 'Todo mundo pra fora, por favor!' : 'O OBS está perdendo quadros! Todo mundo pra fora!', 2600);
    espantar(c.m, true);
    c.f('bd', 'r0|r-26|r18|r0', 500, { rep: 12 });
    await c.anda(W() / 2, 2.6);
    await c.t('eu', 'y0|y-6|y0', 240, { rep: 4 });
    await c.esp(3600);
    c.fala(naLive() ? 'Daqui a pouco eles voltam.' : protecao() >= 5 ? 'Parei as animações até a live voltar ao normal.' : 'Segurei as animações. A live vem primeiro.', 2600);
    await c.esp(2200);
    await S.lado(c);
  };
  entraGuarda(cena).catch((e) => errou('alarme', e));
}
function alivio() {
  expulsoAte = 0;
  if (naLive()) return;
  const cena = async (c) => {
    doLado(c);
    await c.anda(W() * (c.s.x < W() / 2 ? 0.25 : 0.75), 1.2);
    c.fala('A live voltou ao normal. Podem voltar!', 2600);
    await c.t('bd', 'r0|r-150|r-125|r-150|r0', 1400);
    await c.esp(900);
    await S.lado(c);
  };
  if (!emCena('guarda')) entraGuarda(cena).catch((e) => errou('alivio', e));
}

// ---- os avisos: ele entra no canto, diz e vai embora. No painel, só o balão pode passar na frente de um comentário (e só se não houver lugar livre)
const AVISOS = {
  caiu: { chave: 'conexao', cada: 60, f: ['{rede} caiu! Vou ficar de olho até voltar.', 'Perdemos a conexão com {rede}!'] },
  parou: { chave: 'conexao', cada: 60, f: ['{rede} parou e não volta sozinha. Vale uma olhada nas conexões.', 'O chat de {rede} terminou ou foi cortado. Confira nas conexões.'] },
  voltou: { chave: 'conexao', cada: 0, f: ['{rede} voltou. Pode seguir.', 'Conexão com {rede} de volta!'] },
  microfone: { chave: 'microfone', cada: 180, f: ['Seu microfone está mudo, e a live está no ar!', 'Ninguém está te ouvindo: o microfone está mudo!'] },
  som: { chave: 'som', cada: 900, f: ['O som dos alertas está preso. Um clique na página solta.'] },
  destaque: { chave: 'destaque', cada: 0, f: ['Este comentário está na tela há {min} minutos. Ainda precisa?', 'Esqueceram um comentário na tela! Já são {min} minutos.'] },
  internet: { chave: 'internet', cada: 600, f: ['A internet está segurando a live: tem quadro se perdendo no caminho.'] },
};
const ultAviso = {};
let filaAvisos = [];
function avisar(tipo, v) {
  const a = AVISOS[tipo], g = conf.guarda || {};
  if (!a || !(ligado || parado) || !g.ligado || !(g.avisos || {})[a.chave] || (naLive() && !teto())) return false;
  const k = tipo + (v && v.rede ? ':' + v.rede : ''), t = performance.now();
  if (ultAviso[k] && t - ultAviso[k] < a.cada * 1000) return false;
  ultAviso[k] = t;
  filaAvisos = filaAvisos.filter((x) => x.k !== k).slice(-3);
  filaAvisos.push({ k, f: v ? [sorteia(a.f), v] : sorteia(a.f), t });
  if (!avisar.vez) darAvisos();
  return true;
}
async function darAvisos() {
  avisar.vez = true;
  try {
    while (filaAvisos.length && (ligado || parado)) {
      if (D.hidden) { await espera(700); continue; }
      const vez = filaAvisos.shift(), { f, t } = vez;
      if (performance.now() - t > 120000) continue; // já passou: não vale mais a pena
      if (parado || (!teto() && !naLive())) { await avisoParado(f); continue; } // ninguém aparece: o aviso do painel vem por escrito
      if (!emCena('guarda') && !(await abreVaga(1, teto))) { // todos ocupados: tenta de novo daqui a pouco
        if (ligado && teto() > 0) { filaAvisos.unshift(vez); await espera(1500); }
        continue;
      }
      await new Promise((ok) => {
        const cena = async (c) => {
          try {
            const chega = c.s.x < -tam * 0.4 || c.s.x > W() + tam * 0.4 || c.s.y > H() + 4;
            if (chega) { c.poe(W() + tam * 0.7, H() - 4); c.vira(-1); }
            c.m.ocup = 1;
            if (naLive()) frente.appendChild(c.el); else porNoMeio(c.el);
            const canto = seletor(palco().canto).map(caixa).find(naTela), dir = canto && !naLive() ? canto.left - tam * 0.8 : W() - tam * 2.1;
            await c.anda(chega ? Math.max(tam, dir) : Math.max(tam, Math.min(W() - tam, c.s.x)), 2);
            c.olha(W() / 2);
            const dura = Math.max(5200, 2200 + letras(f) * 75);
            c.fala(f, dura, { forca: true, classe: 'aviso' });
            falarParaLeitor(f);
            await c.t('eu', 'y0|y-10|y0', 260, { rep: 2 });
            await c.t('bd', 'r0|r-150|r-150|r-150|r0', 1500);
            await c.esp(dura - 2000);
            raiz.appendChild(c.el);
            await S.lado(c);
          } finally {
            c.m.ocup = 0;
            ok();
          }
        };
        const g = emCena('guarda');
        if (g) interromper(g, cena);
        else if (!nascer('guarda', cena)) ok();
        setTimeout(ok, 30000);
      });
      await espera(900);
    }
  } finally {
    avisar.vez = false;
  }
}
// quem pediu menos animação não os vê passear: o aviso vem escrito, parado, no mesmo canto
async function avisoParado(f) {
  for (let i = 0; i < 40 && !falasProntas; i++) await espera(250); // as falas deste idioma ainda estão chegando
  const e = D.createElement('div'), canto = seletor(palco().canto).map(caixa).find(naTela);
  e.className = 'pers-fala aviso parado';
  e.setAttribute('aria-hidden', 'true');
  e.setAttribute('data-no-i18n', '');
  e.style.bottom = Math.max(pe, canto ? innerHeight - canto.top : 0) + 12 + 'px';
  e.textContent = '👮 ' + traduz(f);
  R.appendChild(e);
  falarParaLeitor(f);
  await espera(Math.max(7000, 2200 + letras(f) * 75));
  e.remove();
}
// o palco é só desenho (aria-hidden): o aviso também vai para o leitor de tela
function falarParaLeitor(f) {
  let e = D.getElementById('obs-personagens-voz');
  if (!e) {
    e = D.createElement('div');
    e.id = 'obs-personagens-voz';
    e.setAttribute('role', 'status');
    e.setAttribute('aria-live', 'polite');
    e.setAttribute('data-no-i18n', '');
    R.appendChild(e);
  }
  e.textContent = '👮 ' + traduz(f);
}

// ---- a ordem
function espantar(g, todos) {
  for (const a of atores) {
    if (a === g || a.id === 'guarda' || a.fim || a.saindo || (a.ocup && !todos)) continue;
    const perto = Math.abs(a.s.x - (g.s.x + g.s.dir * tam * 1.2)) < tam * 1.5 && a.s.y > H() - tam * 1.6;
    if (a.leva && !todos) continue;
    const manso = AJUDA.has(a.id) || a.d.bom;
    if (manso && !todos) {
      if (!perto || a.saud || !livreSocial(a)) continue;
      a.saud = 1;
      setTimeout(() => { a.saud = 0; }, 60000);
      if (AJUDA.has(a.id)) {
        a.olha(g.s.x);
        a.fala(sorteia(['Boa ronda, seu guarda.', 'Tudo calmo por aqui.', 'Precisando, é só chamar.']), 1600);
      } else interromper(a, async (c) => { c.olha(g.s.x); await a.d.g(c, g); });
      continue;
    }
    if (!todos && !perto) continue;
    a.saindo = 1;
    const f = a.d.g && !a.d.bom && rnd() < (todos ? 0.4 : 0.8) ? a.d.g : medo;
    interromper(a, async (c) => {
      await f(c, g);
      if (!c.m.fim) c.m.saindo = 0;
    });
  }
}
function ronda(chamado) {
  if (!ligado || (!guardaLigado() && !chamado) || vagas() < 1) return null;
  return nascer('guarda', async (c) => {
    c.m.vida = 90000;
    const calmo = !BAG.size && !ROUBO.size && !atores.some((a) => a.d.trav && !a.fim);
    // tudo calmo, de vez em quando: cinco minutinhos de cadeira
    if (!chamado && calmo && rnd() < 0.16) {
      const x = xLivre(c), y = chaoY();
      c.poe(-tam, y);
      await c.anda(x);
      c.fala('Tudo calmo. Vou sentar cinco minutinhos.');
      const k = c.obj('cadeira', tam * 0.62, x - 4, y);
      await k.mexe('s0|s1', 300);
      c.f('pe', 'r0|r-70', 300, { fica: 1 });
      c.f('pd', 'r0|r-64', 300, { fica: 1 });
      c.el.classList.add('sem-luz');
      for (let i = 0; i < 9; i++) {
        c.fx('zz', '#b3e5fc', 1, { x: 14, y: 92, ang: -1.1, d: 60, ms: 1500, t: 12 });
        await c.t('cab', 'r0|r12|r12|r0', 1300);
      }
      return S.lado(c);
    }
    doLado(c);
    const arruma = async () => {
      if (!BAG.size && !ROUBO.size) return;
      c.m.ocup = 1;
      try {
        if (ROUBO.size) { c.m.vida = 150000; await recuperar(c); }
        if (BAG.size) await arrumar(c);
      } finally {
        c.m.ocup = 0;
      }
    };
    await arruma();
    const d = c.s.x < W() / 2 ? 1 : -1;
    c.fala(sorteia(NAT() ? ['Ronda de Natal.', 'Quem mexeu no pisca-pisca?', 'Ho ho… digo, boa noite.'] : ['Ronda da noite.', 'Lanterna, café, coragem.', 'Quem está fazendo barulho?']));
    const t = setInterval(() => { if (!c.m.fim && ligado) espantar(c.m); }, 350);
    try {
      c.f('bd', 'r0|r-16|r10|r0', 1900, { rep: 30 });
      for (const k of d > 0 ? [0.28, 0.55, 0.8] : [0.72, 0.45, 0.2]) {
        await c.anda(W() * k, 1);
        await O.olha(c);
      }
    } finally {
      clearInterval(t);
    }
    await arruma();
    c.fala(sorteia(['Live em ordem.', 'Nada a declarar.', 'Juro que vi alguém.']));
    await c.esp(900);
    await S.lado(c);
  });
}

// ------------------------------------------------------------------ o pedido de cada um, do jeito da lenda dele
// Na ordem: like, sininho, inscrição, seguir e geral (para qualquer rede). Só se pede o que existe na rede em que a live está.
const PEDE = {
  saci: ['Deixa o like, senão eu escondo o seu controle!', 'Ativa o sininho! Prometo que esse eu não escondo.', 'Se inscreve num pulo só! Eu faço tudo assim.', 'Me segue! Mas corre, que eu vou de redemoinho.', 'Conta pra um amigo! Eu levo o recado no redemoinho.'],
  curupira: ['Deixa o like! A floresta agradece.', 'Ativa o sininho, que o meu rastro engana qualquer um.', 'Se inscreve! É por ali… não, por lá!', 'Me segue! Se conseguir entender as pegadas.', 'Chama mais gente! Só não vale caçador.'],
  caipora: ['Deixa o like, que eu deixo você passar.', 'Ativa o sininho! O porco-do-mato já ativou.', 'Se inscreve e a mata te protege.', 'Segue a gente! Eu vou na frente, montada.', 'Quem compartilha a live tem passe livre na mata.'],
  mula: ['Relincho de quem quer like! E sai de perto do fogo.', 'Ativa o sininho! Eu perdi a cabeça e não esqueci.', 'Se inscreve! Eu até perdi a cabeça por este canal.', 'Segue a galope, que quinta-feira eu volto!', 'Espalha a live! Eu espalho as faíscas.'],
  cuca: ['Quem não deixar o like, a Cuca vem pegar!', 'Ativa o sininho, que eu só durmo a cada sete anos.', 'Se inscreve logo, antes que a Cuca apareça aí!', 'Segue o canal, ou eu sigo você até em casa!', 'Comenta aí! Boca fechada só quando eu estou dormindo.'],
  boitata: ['Um like aquece mais que o meu fogo.', 'Ativa o sininho! Tenho mil olhos e nenhum despertador.', 'Se inscreve! Meus mil olhos estão de olho em você.', 'Segue a minha luz e segue o canal!', 'Compartilha a live, mas não espalha fogo no mato!'],
  lobisomem: ['Auuuu! Isso é «deixa o like» em lobisomem.', 'Ativa o sininho! Lua cheia não avisa, ele avisa.', 'Se inscreve antes da lua cheia. Depois eu não respondo por mim.', 'Segue o canal! Eu sigo pelo faro.', 'Chama a matilha toda pra live!'],
  papao: ['Deixa o like, ou hoje eu durmo embaixo da sua cama!', 'Ativa o sininho. Eu aviso lá de dentro do armário.', 'Se inscreve e eu troco de armário. Prometo.', 'Segue o canal! Eu sigo morando embaixo da cama.', 'Mostra a live pra quem não quer dormir!'],
  vampiro: ['Eu quero sugar… o seu like!', 'Ativa o sininho! De dia eu durmo e não aviso.', 'Se inscreve! Prometo não morder. Muito.', 'Segue o canal pela eternidade. Eu tenho tempo.', 'Convida os amigos! Vampiro só entra convidado.'],
  bruxa: ['Abracadabra: apareça, like!', 'Ativa o sininho! Meia-noite tem feitiço novo.', 'Falta um ingrediente na poção: a sua inscrição.', 'Segue a vassoura! Quer dizer, segue o canal.', 'Mexe o caldeirão do chat: comenta aí!'],
  baba: ['Deixa o like, e a minha cabana não corre atrás de você.', 'Ativa o sininho, que a minha casa muda de lugar.', 'Se inscreve, criança, e ganha uma sopa.', 'Segue o meu pilão! Só não siga o rastro: eu varro.', 'Traz visita! A cabana tem pé, mas tem lugar.'],
  fantasma: ['Uuuuh… deixa um like, que eu não consigo apertar.', 'Ativa o sininho! Corrente arrastando também serve.', 'Se inscreve! Meu dedo atravessa o botão.', 'Segue o canal! Eu sigo quem eu quiser, ninguém me vê.', 'Fala no chat! É triste assombrar em silêncio.'],
  mumia: ['Um like pelo faraó! Ele esperou quatro mil anos.', 'Ativa o sininho, ou a maldição é não ficar sabendo.', 'Se inscreve! Já está escrito na parede da pirâmide.', 'Segue o canal, mortal, e o Nilo te sorri.', 'Compartilha! Tesouro escondido não tem graça.'],
  esqueleto: ['Deixa o like! Eu faria joia, mas caiu o polegar.', 'Ativa o sininho e vem sacudir o esqueleto com a gente!', 'Se inscreve! Eu dou até o osso por isso.', 'Segue o ritmo e segue o canal!', 'Chama mais gente pra dança! Por dentro somos iguais.'],
  zumbi: ['Laaaaaike… por favoooor…', 'Sininhooo… senão eu esqueeeço…', 'Inscreeeve… não quero o cérebro, só a inscrição.', 'Seguiiir… devagar… mas seguiiir…', 'Traz amigos… tenho fome de… companhia.'],
  frank: ['Frank gosta de like. Like bom!', 'Sininho faz barulho bonito. Frank ativou.', 'Se inscreve? Frank ganhar… amigo.', 'Segue Frank. Frank andar devagar.', 'Frank feliz com gente no chat. Escreve oi.'],
  catrina: ['Um like, meu bem: a vida é curta, eu que o diga.', 'Ativa o sininho! Festa boa ninguém perde.', 'Rico ou pobre, todo mundo pode se inscrever.', 'Segue o cortejo, segue a música, segue o canal!', 'Convida todo mundo! Na minha festa cabe o mundo.'],
  chorona: ['Buáá… ninguém deixou like hoje… buáá…', 'Ativa o sininho, ou eu choro no seu ouvido!', 'Se inscreve… e desta vez eu choro de alegria.', 'Segue o rio, segue o choro, segue o canal…', 'Compartilha, por favor! Snif… chorar sozinha é ruim.'],
  banshee: ['O meu lamento anuncia: vem aí o seu like!', 'Prefere o sininho ou o meu grito como aviso?', 'Um grito anuncia: hoje você se inscreve!', 'Segue o canal! O meu canto você já segue sem querer.', 'Espalha a live! Eu espalho aos gritos.'],
  dullahan: ['Deixa o like! Eu penso nisso com a cabeça na mão.', 'Ativa o sininho. Eu esqueço a cabeça, você não.', 'Se inscreve antes que eu chame o seu nome!', 'Segue o canal! Eu vou a cavalo e levo a cabeça.', 'Traz os amigos! Só não traz ouro, por favor.'],
  gargula: ['Um like vale mais que mil anos no telhado.', 'Ativa o sininho. O da catedral já está comigo.', 'Se inscreve! Eu não arredo a pata daqui sem isso.', 'Segue o canal. Eu vigio o resto lá de cima.', 'Conta pra cidade toda! Daqui de cima eu vejo quem conta.'],
  kappa: ['Um like, por favor. Eu retribuo com uma reverência.', 'Ative o sininho, por gentileza. Trouxe pepino.', 'Inscreva-se, e eu me curvo. Opa, derramou!', 'Siga o canal, por educação. Eu sempre retribuo.', 'Escreva no chat! Responder é boa educação.'],
  jiangshi: ['Um pulo, um like! Um pulo, um like!', 'Ativa o sininho! Prendo a respiração até você ativar.', 'Se inscreve! Cola a inscrição aqui na minha testa.', 'Me segue pulando! Braços para a frente!', 'Chama os amigos! Eu vou pulando buscar.'],
  kasa: ['Bleeeh! Isso foi um beijo pelo seu like!', 'Ativa o sininho! Eu esperei cem anos por um aviso.', 'Se inscreve! Um olho só, e ele está em você.', 'Me segue num pé só!', 'Não me esquece no armário: conta da live pra alguém!'],
  anansi: ['Teci uma teia só para pegar o seu like.', 'Ativa o sininho: a próxima história ninguém conhece.', 'Se inscreve! A história em que você se inscreve acaba bem.', 'Segue o fio da teia e segue o canal!', 'História boa é a que se passa adiante. Compartilha!'],
  chupacabra: ['Não quero cabra hoje. Quero like!', 'Ativa o sininho, que eu só apareço de noite.', 'Se inscreve, e as suas cabras ficam em paz.', 'Segue o canal! De mim, melhor correr.', 'Se você me viu, conta pra todo mundo: tem live!'],
  boto: ['Um like, moça bonita! Um like, moço bonito!', 'Ativa o sininho: a próxima festa no rio não tem convite.', 'Se inscreve e me concede esta dança?', 'Segue o rio e segue a gente!', 'Traz a turma pra festa! Só não me peça pra tirar o chapéu.'],
  iara: ['♪ Deixa o like… deixa o like… ♪', '♪ Ativa o sininho, que ele canta comigo… ♪', '♪ Vem se inscrever, a água está uma delícia… ♪', '♪ Segue a minha voz… e segue o canal… ♪', '♪ Chama quem você ama pra ouvir também… ♪'],
  mapinguari: ['Deixa o like, que eu prometo tomar banho!', 'Ativa o sininho, senão eu aviso no berro!', 'Se inscreve! Minha barriga está sorrindo pra você.', 'Segue o cheiro! Digo… segue o canal!', 'Chama gente, que a clareira é grande!'],
  corposeco: ['Nem a terra me quis… mas o seu like eu quero.', 'Ativa o sininho. Eu espero encostado aqui.', 'Se inscreve. Fui ruim em vida, hoje só peço isso.', 'Segue o canal. Eu fico plantado esperando.', 'Escreve no chat… ninguém fala com o Corpo-seco.'],
  loira: ['Fala «like» três vezes na frente do espelho!', 'Ativa o sininho! O do recreio não conta.', 'Se inscreve antes de dar descarga!', 'Me segue até o banheiro… brincadeira, segue o canal!', 'Conta pra escola toda! Lenda boa se espalha no recreio.'],
  ceifador: ['Deixa o like. Eu tenho a lista de quem não deixou.', 'Ativa o sininho. Pontualidade é tudo.', 'A sua hora chegou… a hora de se inscrever.', 'Segue o canal. Um dia a gente se vê, sem pressa.', 'Compartilha enquanto há tempo. E ainda há bastante.'],
  krampus: ['Quem não deixa like vai pra cesta!', 'Escuta as correntes? É o meu sininho. Ativa o seu!', 'Se inscreve, e eu risco o seu nome da lista.', 'Segue o canal, ou eu sigo você até a chaminé!', 'Conta pra todos! Quem se comporta, compartilha.'],
  medusa: ['Deixa o like, mas sem me olhar nos olhos.', 'Ativa o sininho. As minhas cobras adoram barulhinho.', 'Se inscreve! Ficar parado feito pedra não vale.', 'Segue o canal, de costas, com um espelho.', 'Comenta aí! Prometo que ninguém vira estátua.'],
  kelpie: ['Deixa o like e ganha uma volta no meu lombo!', 'Ativa o sininho, que debaixo d’água eu não ouço nada.', 'Sobe aí e se inscreve! A gente só molha um pouquinho.', 'Segue a crina molhada, segue o canal!', 'Traz mais gente! No meu lombo sempre cabe mais um.'],
  nuckelavee: ['Deixa o like, ou eu bafejo nas suas plantas!', 'Ativa o sininho! Do fundo do mar eu não aviso.', 'Somos dois num corpo só, pedindo uma inscrição só.', 'Segue o canal! De mim, foge para a água doce.', 'Espalha a live feito maresia!'],
  tengu: ['Que o vento traga o seu like!', 'Ativa o sininho: o vento leva o aviso até você.', 'Se inscreve, aprendiz. É a primeira lição da montanha.', 'Segue o caminho da montanha e segue o canal!', 'Abanei o leque: agora espalha a live também!'],
  leprechaun: ['Pisca que eu sumo, mas deixa o like antes!', 'Ativa o sininho! Moedinha caindo também é bom som.', 'O pote de ouro? Só mostro pra quem se inscrever.', 'Segue o arco-íris e segue o canal!', 'Dá sorte compartilhar a live. Palavra de duende!'],
  pegrande: ['Um like grande! Do tamanho do meu pé.', 'Ativa o sininho! Eu apareço pouco, mas apareço.', 'Se inscreve! A foto sai tremida, a inscrição não.', 'Segue as pegadas: são fáceis de achar.', 'Você me viu! Agora conta pra alguém. Sem foto.'],
  gatopreto: ['Deixa o like, que dá sorte. Miau.', 'Ativa o sininho. Não o da minha coleira, por favor.', 'Se inscreve. Eu cruzo o seu caminho e dá sorte.', 'Me segue até o sofá mais próximo.', 'Fala no chat. Eu finjo que não ligo, mas leio tudo.'],
  corvo: ['Crá! O seu like brilha! Eu quero!', 'Ativa o sininho. Ele brilha? Então eu aprovo.', 'Se inscreve! Crá! É um segredo, mas conta pra todos.', 'Segue o corvo! Segue o canal!', 'Leva a mensagem adiante! Crá! Eu já levei a minha.'],
  krasue: ['Perdi o corpo por aí, mas não perco um like.', 'Ativa o sininho! À noite eu saio e não levo o celular.', 'Se inscreve! Eu não tenho mãos para isso.', 'Segue a cabeça flutuante e segue o canal!', 'Convida os amigos! De dia eu até pareço normal.'],
  holandes: ['Um like à vista! Todos ao convés!', 'Ativa o sininho, marujo! É o sino do navio.', 'Aliste-se na tripulação: se inscreve!', 'Segue o meu navio! Ele nunca atraca, a live sim.', 'Manda uma garrafa com o link da live pra alguém!'],
  noel: ['Ho, ho, ho! Quem deixa like entra na lista dos bonzinhos.', 'Ativa o sininho! O do trenó só toca uma vez por ano.', 'O meu presente este ano? A sua inscrição!', 'Segue o canal! Eu sigo a rota do trenó.', 'Compartilhar é o espírito do Natal. Compartilha a live!'],
  mamae: ['Deixa um like, querido, e pega um biscoito.', 'Ativa o sininho: o biscoito sai do forno na hora certa.', 'Se inscreve, meu bem. E leva um casaco.', 'Segue o canal! Eu cuido da agenda, você só aparece.', 'Traz os amigos, que eu fiz biscoito a mais!'],
  rena: ['Um like para dar impulso na decolagem!', 'Ativa o sininho! Eu uso os meus o ano inteiro.', 'Se inscreve! Pago em cenoura.', 'Segue o trenó, segue o canal!', 'Chama a manada inteira pra live!'],
  elfo: ['Deixa o like! Estou montando uma pilha deles.', 'Ativa o sininho! Fui eu que montei, funciona direitinho.', 'Se inscreve! Já embrulhei e pus o laço.', 'Segue o canal! E não siga o Chefe, ele está ocupado.', 'Compartilha! Na oficina a gente faz tudo em equipe.'],
  neve: ['Deixa um like! Mas nada muito quente, que eu derreto.', 'Ativa o sininho antes que eu derreta!', 'Se inscreve! Vale mais que uma cenoura nova.', 'Segue o canal! Eu não saio daqui, não tenho pés.', 'Fala no chat! Eu só queria fazer amigos.'],
  nozes: ['Sentido! Preparar… apontar… like!', 'Ativar sininho, soldado! À meia-noite tem batalha.', 'Aliste-se! Quer dizer, inscreva-se!', 'Siga o batalhão e siga o canal!', 'Convoque reforços! Quanto mais gente, melhor.'],
  ratorei: ['Exijo um like! Ordem real!', 'Ativa o sininho! Se tocar queijo, melhor ainda.', 'Inscreva-se no meu reino! Paga-se em queijo.', 'Sigam o Rei! E sigam o canal!', 'Tragam mais súditos para esta live!'],
  befana: ['Deixa o like, bonitinho, ou ganha carvão!', 'Ativa o sininho, que eu passo só uma vez por ano.', 'Se inscreve e eu capricho nos doces da sua meia.', 'Segue a vassoura da vovó, segue o canal!', 'Fala da live pros vizinhos! Eu passo em todas as casas.'],
  reis: ['Trouxemos ouro, incenso, mirra… e queremos um like.', 'A estrela nos avisou. A você, avisa o sininho.', 'De longe viemos, e a sua inscrição pedimos.', 'Siga a estrela e siga o canal!', 'Leve a boa notícia adiante: tem live!'],
  moroz: ['Um like esquenta até o Vovô Gelo.', 'Ativa o sininho! O meu cajado toca uma vez por ano.', 'Se inscreve, neto. Na virada eu trago o presente.', 'Segue o canal pela neve afora!', 'Reúna a família em volta da live!'],
  snegur: ['Um like, por favor. Dos fresquinhos.', 'Ativa o sininho, leve como um floco de neve.', 'Se inscreve? Fico tão feliz que quase derreto.', 'Segue o canal e segue os flocos.', 'Conta de mansinho para alguém: tem live.'],
  jolas: ['Hoje é a noite do Ladrão de Likes! Passa pra cá!', 'Ativa o sininho, senão a gente bate a porta!', 'Se inscreve! Somos treze pedindo ao mesmo tempo.', 'Segue a gente até a montanha!', 'Um conta pro outro: foi assim que viramos treze.'],
  gryla: ['Deixa o like, ou você vai pra sopa!', 'Ativa o sininho. É o mesmo da hora da sopa.', 'Quem se inscreve não entra no caldeirão.', 'Segue o canal! Eu sigo o cheiro de quem se comporta mal.', 'Traz visita. Eu faço bastante sopa.'],
  gatoyule: ['Deixa o like, ou mostra a roupa nova!', 'Ativa o sininho. Eu ronrono quando ele toca.', 'Se inscreve e veste meia nova: aí a gente é amigo.', 'Segue o canal. Eu sigo quem não ganhou meia.', 'Avisa os amigos! E avisa para vestirem algo novo.'],
  tomte: ['Um like, e o seu celeiro amanhece varrido.', 'Ativa o sininho. Trabalho de madrugada, não faço barulho.', 'Se inscreve! Ou deixa um mingau. Os dois, de preferência.', 'Segue o canal, que da fazenda cuido eu.', 'Espalha a notícia de fazenda em fazenda!'],
  cabra: ['Deixa o like, mas não chega com fósforo!', 'Ativa o sininho, béé! Alguém me avise do fogo!', 'Se inscreve e ajuda a me manter inteira!', 'Segue a cabra! Béé! Segue o canal!', 'Chama gente pra vigiar comigo! Béé!'],
  tio: ['Me dá um like e um biscoito que eu solto presente!', 'Ativa o sininho. Só não me acorda com pauladas.', 'Se inscreve! Debaixo da minha manta tem surpresa.', 'Segue o canal! Eu sou um tronco, não vou longe.', 'Traz a família toda! É assim que se faz comigo.'],
  olentzero: ['Deixa um like, que eu desci a montanha só por isso!', 'Ativa o sininho! Eu estou com as mãos cheias de carvão.', 'Se inscreve, e a gente janta junto. Eu como por três.', 'Segue o canal! Eu sigo o cheiro da comida.', 'Traz a turma! Tem castanha pra todo mundo.'],
  nicolau: ['Um gesto generoso por dia. Hoje, um like.', 'Deixe o sapato na porta e o sininho ativado.', 'Inscreva-se, e há de aparecer um doce no seu sapato.', 'Siga o bom caminho. E siga o canal.', 'Generosidade é dividir: compartilhe a live.'],
  lucia: ['Cada like acende mais uma vela.', 'Ativa o sininho: eu chego antes do sol.', 'Se inscreve, e eu ilumino o seu caminho.', 'Segue a minha luz e segue o canal.', 'Leva esta luz a mais alguém: compartilha a live.'],
  christkind: ['Plim! Era um like chegando?', 'Ativa o sininho! É o único jeito de saber que eu passei.', 'Se inscreve! Ninguém vai ver… só eu.', 'Segue o canal, de mansinho, sem espiar.', 'Sussurra no ouvido de alguém: tem live!'],
  marilwyd: ['Like não rima com nada, mas bato à porta por ele, camarada!', 'Toque o sininho, meu vizinho, que eu já vou pelo caminho!', 'Se inscreve, que eu descrevo o seu nome num verso breve!', 'Quem me segue, consegue! Quem não segue, que carregue!', 'Abre a porta, chama a gente, que a festa é para toda gente!'],
  scrooge: ['Um like é de graça. De graça! Aproveite.', 'Ativa o sininho. Não custa um centavo, eu conferi.', 'Inscrever-se não custa nada. Meu tipo de negócio.', 'Siga o canal. Três fantasmas me convenceram.', 'Compartilhe! Eu aprendi a dividir. Doeu, mas aprendi.'],
  biscoito: ['Corre, corre! Deixa o like antes que me comam!', 'Ativa o sininho! Forno apitou, eu já saí correndo!', 'Se inscreve! Sem mordida, por favor!', 'Me segue se puder! Ninguém pega o biscoito!', 'Conta pros amigos! Mas não pros que têm fome.'],
  kalli: ['Deixa o like, ou eu volto a serrar a árvore do mundo!', 'Ativa o sininho! Lá embaixo não chega aviso.', 'Se inscreve logo, que dia 6 eu volto pro buraco!', 'Me segue até o centro da Terra! Ou só segue o canal.', 'Espalha a bagunça! Digo… espalha a live!'],
  palhaco: ['Ô de casa! Um like pra bandeira passar!', 'Toca o sininho, que a folia vem chegando!', 'Se inscreve, minha gente, que a folia agradece!', 'Segue a bandeira, segue a viola, segue o canal!', 'Chama a vizinhança, que a folia vai de porta em porta!'],
  hotei: ['Ha ha ha! O seu like coube no meu saco!', 'Ativa o sininho! Os olhos da nuca já estão de olho.', 'Se inscreve e passa a mão na minha barriga: dá sorte!', 'Segue o canal rindo, que é mais leve.', 'Alegria se divide: chama mais alguém! Ha ha ha!'],
  kakamotobi: ['Um like no ritmo do tambor!', 'Ativa o sininho! Tum, tum, tlim!', 'Se inscreve no desfile! A fantasia a gente arruma.', 'Segue o cortejo! Segue o canal!', 'Chama a rua inteira pra dançar com a gente!'],
  jackfrost: ['Deixa o like, ou eu belisco o seu nariz!', 'Ativa o sininho. Na sua janela eu já deixei um recado.', 'Se inscreve, que eu desenho o seu nome no gelo.', 'Segue o canal! Siga as folhas de gelo no vidro.', 'Espalha a live como geada na madrugada!'],
  guarda: ['Boa noite, cidadão. O like está em ordem?', 'Ative o sininho. É questão de segurança.', 'Inscreva-se e pode circular. Obrigado.', 'Siga o canal. Eu cuido do portão.', 'Avise os vizinhos: live em andamento!'],
};

// ------------------------------------------------------------------ na tela de quem assiste: trazer, levar, brincar e pedir
// Regras da live: eles ficam sempre ATRÁS dos overlays; o texto que entra já entra inteiro, no lugar certo e em menos de um segundo; o que
// sai some na hora (eles levam só a moldura vazia); e tudo que foi entortado volta para o lugar.
const vistos = new WeakMap(); // desde quando cada overlay está na tela
const VEM = new Map(); // overlay chegando → { a: a animação dele, turma }
const LEVA = new Map(); // chave do overlay → { k: a moldura vazia, turma }
const ultTroca = {};
// «Brincam» é a parte do tempo (de 0 a 1) que cada um passa mexendo no que está na tela
const querBrincar = () => Math.max(0, Math.min(100, +conf.brincar || 0)) / 100;
// o que acabou de entrar fica em paz um pouco, para dar tempo de ler: 20 s, ou menos para quem pediu que brinquem muito (4 s no 100%)
const esperaBrincar = () => (conf.espera == null ? 20000 - 16000 * Math.max(0, (querBrincar() - 0.2) / 0.8) : conf.espera);
let proxBrinca = 0, proxPede = 0, ultPede = 0;
const chaveOv = (e, tipo) => tipo + ':' + ((e && e.dataset && e.dataset.instance) || '');
const ondeVale = (tipo) => (conf.onde || {})[tipo === 'featured' ? 'destaque' : 'widgets'] !== false;
// quase sem fundo (só o texto na tela)? Ninguém passa atrás: o desenho atrapalharia a leitura
const semFundo = new WeakMap();
function vazado(e) {
  const v = semFundo.get(e), t = performance.now();
  if (v && t - v.t < 5000) return v.r;
  const s = getComputedStyle(e), f = (s.backgroundColor.match(/[\d.]+/g) || []).map(Number);
  const r = (f.length < 3 || (f.length > 3 && f[3] < 0.55)) && s.backgroundImage === 'none' && !e.querySelector('.media-layer,.w-media,video,canvas');
  semFundo.set(e, { t, r });
  return r;
}
// o palco ganha um buraco em cada overlay sem fundo
function recortar(l) {
  if (!raiz) return;
  const b = l.filter((o) => o.solto || vazado(o.e)).map(({ q }) => `M${q.left | 0} ${q.top | 0}V${Math.ceil(q.bottom)}H${Math.ceil(q.right)}V${q.top | 0}Z`).join('');
  const p = b ? `path(evenodd,"M0 0H${W()}V${H()}H0Z${b}")` : '';
  if (raiz._corte !== p) raiz.style.clipPath = raiz._corte = p;
}
// os overlays com que dá para brincar agora
function brinquedos(leve) {
  const t = performance.now();
  return overlays().filter((o) => !o.quieto && (leve || !o.fixo) && !o.solto && !BAG.has(o.e) && !VEM.has(o.e) && ondeVale(o.tipo)
    && t - (vistos.get(o.e) || t) > esperaBrincar() && o.q.width < W() * 0.62 && o.q.height < H() * 0.62 && !vazado(o.e));
}

// ---- por onde o overlay entra e sai: rente ao chão, empurrado de lado; mais alto, pelo caminho mais curto, com alguém pendurado ou voando
function planoDe(q) {
  const L = q.right + 12, D_ = W() - q.left + 12, C = q.bottom + tam * 1.2, lado = L <= D_ ? -L : D_;
  if (q.bottom > H() - tam * 1.05) return { modo: 'chao', dx: lado, dy: 0 };
  return C <= Math.abs(lado) * 1.1 ? { modo: 'alto', dx: 0, dy: -C } : { modo: 'alto', dx: lado, dy: 0 };
}
const tempoDe = (p, max = 1000) => Math.round(Math.max(520, Math.min(max, 360 + Math.hypot(p.dx, p.dy) * 0.52 * (1080 / Math.max(480, H())))));
const passoDe = (e, dx, dy) => {
  const z = zoomDe(e), b = getComputedStyle(e).transform;
  return `translate(${(dx / z).toFixed(1)}px,${(dy / z).toFixed(1)}px)${b && b !== 'none' ? ' ' + b : ''}`;
};
// a animação de entrada da própria página termina na hora: quem manda na entrada agora são eles
const entradas = (e) => e.getAnimations().filter((a) => !ehMinha(a) && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));
function pularEntrada(e) { for (const a of entradas(e)) a.finish(); }
// onde o overlay vai ficar quando a entrada da página acabar (só espia: a animação dela continua de onde estava)
function ondeFica(e) {
  const l = entradas(e).map((a) => [a, a.currentTime]);
  for (const [a] of l) a.currentTime = a.effect.getComputedTiming().endTime;
  const q = caixa(e);
  for (const [a, t] of l) a.currentTime = t == null ? 0 : t;
  return q;
}
// quem chega para o serviço: gente que ainda não está em cena, se houver lugar
function quemVem(n, alto) {
  const q = naCena(), l = [];
  n = Math.min(n, vagas());
  for (let i = 0; i < n; i++) {
    let id = null;
    for (let v = 0; v < (alto ? 4 : 1); v++) {
      const k = proximoDaFila([...q, ...l.map((x) => ({ id: x }))]);
      if (!k) break;
      id = k;
      if (!alto || ELENCO[k].voa) break;
    }
    if (id) l.push(id);
  }
  return l;
}
// quem já está na tela e pode largar o que está fazendo, o mais perto de (x, y) primeiro
function aToa(x, y) {
  const tela = { left: 0, top: 0, right: W(), bottom: H() }, longe = (a) => (a.id === 'guarda' ? 1e6 : a.social ? 1e4 : 0) + Math.hypot(a.s.x - x, a.s.y - y);
  return naCena().filter((a) => !a.saindo && !a.preso && !a.ocup && !a.leva && bate(a.el.getBoundingClientRect(), tela)).sort((a, b) => longe(a) - longe(b));
}
// os que assumem um serviço sem sair ninguém nem entrar ninguém (o Guarda, só se não houver outro)
function quemPode(n, x, y) {
  const l = aToa(x, y), g = l.filter((a) => a.id !== 'guarda');
  return (g.length ? g : l).slice(0, n);
}
// num passe de mágica: a fumacinha de quem some num lugar e aparece no outro
const puf = (c) => c.fx('bola', NAT() ? ['#fff', '#cfe8ff'] : ['#b39ddb', '#7e57c2', '#d1c4e9'], 12, { y: 45, t: 18, d: 46, ms: 700, fim: 1.6 });
// até onde o serviço espera, em menos de um segundo: perto, correndo (ou voando); longe, num passe de mágica
async function ateLa(c, x, y, max = 620) {
  const s = c.s, ms = (Math.hypot(x - s.x, y - s.y) / (ritmo() * 7)) * 1000;
  if (ms < 25) return;
  if (ms > max) {
    puf(c);
    c.poe(x, y);
    puf(c);
    await c.t('eu', 's.2,o0|s1.12,o1|s1', 180);
    return;
  }
  const jeito = c.d.voa ? 'a-voa' : Math.abs(y - s.y) < s.h * 0.4 ? 'a-passo' : '';
  c.olha(x);
  if (jeito) c.el.classList.add(jeito);
  c.el.style.setProperty('--passo', '.16s');
  try {
    if (jeito) await c.vai(x, y, Math.max(120, ms), 'cubic-bezier(.3,.1,.4,1)');
    else await c.arco(x, y, tam * 0.3, Math.max(220, ms));
  } finally {
    if (jeito) c.el.classList.remove(jeito);
  }
}
// depois do serviço: fica passeando se couber; senão, vai embora
function seSobra(c) {
  if (!conf.passear || naCena().length > limite()) c.m.vida = performance.now() - c.m.nasceu + entre(1500, 6000);
}
const DIZ_TRAZ = () => (NAT()
  ? ['Entrega especial!', 'Este veio do Polo Norte!', 'Cuidado, é frágil!', 'Prontinho, no lugar!', 'Olha o que chegou!']
  : ['Prontinho, no lugar!', 'Cuidado, recém-saído da cripta!', 'Olha o que chegou!', 'Trouxe sem arranhar!', 'Ufa! Pesado, hein?']);
const DIZ_LEVA = () => (NAT()
  ? ['Este já pode ir para o trenó!', 'Com licença, vou levar!', 'De volta para a oficina!', 'Já deu a hora deste!']
  : ['Com licença, vou levar!', 'Este vai para a cripta!', 'Já deu a hora deste!', 'Some, some, some!']);
const DIZ_VOLTA = ['Pronto, já levei!', 'Voltei!', 'Serviço feito!'];
const DIZ_DESTAQUE = ['Olha o que escreveram!', 'Esse comentário é bom!', 'Lê esse aqui!'];
const bracosPraCima = (c) => { c.f('be', 'r0|r150', 120, { fica: 1 }); c.f('bd', 'r0|r-150', 120, { fica: 1 }); };
// onde fica quem carrega, com o overlay no lugar q
function maos(c, q, plano, i, n) {
  if (plano.modo === 'chao') return { x: plano.dx < 0 ? q.left - c.s.w * 0.27 : q.right + c.s.w * 0.27, y: H() - 3 - rnd() * 8, voa: false };
  const x = n > 1 ? q.left + q.width * (i ? 0.82 : 0.18) : q.left + q.width * entre(0.35, 0.65);
  const voa = !!c.d.voa && q.top > c.s.h * 0.72;
  return { x, y: voa ? q.top + c.s.h * 0.2 : Math.min(H() - 3, q.bottom + c.s.h * 0.93), voa };
}
function traz(o, i, n, daqui) {
  return async (c) => {
    const { q, plano, ms, ease } = o, p = maos(c, q, plano, i, n), d = plano.dx < 0 ? 1 : -1;
    c.m.ocup = 1;
    c.s.pol = null;
    try {
      if (daqui) puf(c); // já estava na tela: some daqui e volta trazendo
      c.poe(p.x + plano.dx, p.y + plano.dy);
      c.vira(plano.dx ? d : q.left + q.width / 2 < W() / 2 ? 1 : -1);
      if (plano.modo === 'chao') {
        c.el.classList.add('a-passo');
        c.el.style.setProperty('--passo', '.26s');
        c.f('eu', 'r0|r11|r8|r12|r10', ms, { fica: 1 });
        c.f('bd', 'r0|r-72', 120, { fica: 1 });
      } else if (p.voa) c.el.classList.add('a-voa');
      else {
        bracosPraCima(c);
        c.f('pe', 'r-16|r16|r-16', 340, { rep: 5 });
        c.f('pd', 'r14|r-14|r14', 340, { rep: 5 });
      }
      await c.vai(p.x, p.y, ms, ease);
      c.el.classList.remove('a-passo');
      if (plano.modo === 'chao') await c.t('eu', 'r10|r-5|r0', 260, { fica: 1 });
      else await c.esp(entre(160, 420));
      if (p.voa) {
        c.vira(p.x < W() / 2 ? 1 : -1);
        await c.arco(Math.max(tam, Math.min(W() - tam, p.x + c.s.dir * tam * entre(1.2, 2.4))), chaoY(), tam * 0.4, 1500);
      } else if (c.s.y < H() - 34) {
        c.f('be', 'r150|r0', 200, { fica: 1 });
        c.f('bd', 'r-150|r0', 200, { fica: 1 });
        await c.vai(c.s.x, chaoY(), Math.max(200, Math.sqrt(H() - c.s.y) * 24), 'cubic-bezier(.5,0,1,.6)');
        await c.t('eu', 'sy1|sy.8,sx1.15|sy1.05|sy1', 260);
      }
    } finally {
      c.m.ocup = 0;
      seSobra(c);
    }
    const x0 = paraAVista(c);
    if (x0 != null) await c.anda(x0, 1.6); // largou lá atrás: sai para onde dá para ver
    if (!i && rnd() < 0.5) c.fala(sorteia(o.tipo === 'featured' && rnd() < 0.5 ? DIZ_DESTAQUE : DIZ_TRAZ()), 1700);
    if (rnd() < 0.5) await c.t('bd', 'r0|r-140|r-120|r-140|r0', 1000);
    else await O.pulinho(c);
  };
}
// a página redesenhou um overlay que já estava na tela (mudou um ajuste): para eles, é o mesmo de antes, com o mesmo tempo de tela
const virou = new WeakMap();
function trocou(velho, novo) {
  if (!velho || !novo || !vistos.has(velho)) return;
  vistos.set(novo, vistos.get(velho));
  virou.set(velho, novo); // quem está em cima dele, ou pulando para lá, continua no novo
  cacheOv.t = cachePol.t = -1e9;
}
// a página acabou de mostrar um overlay (antes de ele ser pintado). true = eles assumiram a entrada
function entrou(e, tipo) {
  try {
    cacheOv.t = cachePol.t = -1e9;
    if (!e || !ligado || !naLive()) return false;
    const t = performance.now(), k = chaveOv(e, tipo), antes = ultTroca[k];
    vistos.set(e, t);
    ultTroca[k] = t;
    largaMoldura(k);
    if (!conf.trazer || !ondeVale(tipo) || D.hidden || protecao() >= 3 || t < expulsoAte || (antes && t - antes < 2500)) return false;
    const q = ondeFica(e);
    if (!naTela(q) || q.width < 40 || q.height < 24 || q.width * q.height > W() * H() * 0.42) return false;
    // com lugar sobrando, chega gente nova com ele; com a cena cheia, quem está à toa some e volta trazendo
    const plano = planoDe(q), n = plano.modo === 'alto' && q.width > tam * 4.4 ? 2 : 1, ids = quemVem(n, plano.modo === 'alto' && rnd() < 0.5);
    const daqui = ids.length ? [] : quemPode(n, q.left + q.width / 2, q.bottom), total = ids.length + daqui.length;
    if (!total) return false; // ninguém pode agora: a entrada da página segue como a pessoa escolheu
    pularEntrada(e);
    const o = { e, tipo, q, plano, ms: tempoDe(plano), ease: plano.dy ? 'cubic-bezier(.25,1.18,.5,1)' : 'cubic-bezier(.2,.75,.35,1)' };
    const a = e.animate([{ transform: passoDe(e, plano.dx, plano.dy) }, { transform: passoDe(e, 0, 0) }], { duration: o.ms, easing: o.ease });
    const v = { a, turma: [] };
    VEM.set(e, v);
    a.onfinish = a.oncancel = () => { if (VEM.get(e) === v) VEM.delete(e); };
    ids.forEach((id, i) => v.turma.push(nascer(id, traz(o, i, total))));
    daqui.forEach((x, i) => { v.turma.push(x); interromper(x, traz(o, i, total, true)); });
    return true;
  } catch (x) {
    errou('entrou', x);
    return false;
  }
}

// ---- levar embora: a moldura vazia, do jeitinho que estava na tela
const MOLDURA = ['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'border-top', 'border-right', 'border-bottom', 'border-left',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius', 'border-image-source', 'border-image-slice', 'border-image-width',
  'border-image-outset', 'border-image-repeat', 'box-shadow', 'color', 'font-size'];
function moldura(e, q) {
  const s = getComputedStyle(e), k = D.createElement('div'), z = zoomDe(e);
  for (const p of MOLDURA) k.style.setProperty(p, s.getPropertyValue(p));
  k.className = 'pers-moldura' + (e.classList.contains('ov-vestido') ? ' ov-vestido' : '') + (e.classList.contains('ov-claro') ? ' ov-claro' : '');
  k.setAttribute('aria-hidden', 'true');
  let camadaDele = 0;
  for (let p = e; p && p !== D.body; p = p.parentElement) camadaDele = parseInt(getComputedStyle(p).zIndex, 10) || camadaDele;
  k.style.cssText += `;zoom:${z};left:${(q.left / z).toFixed(1)}px;top:${(q.top / z).toFixed(1)}px;width:${(q.width / z).toFixed(1)}px;height:${(q.height / z).toFixed(1)}px;z-index:${camadaDele}`;
  D.body.appendChild(k);
  const pos = [0, 0];
  return {
    k, pos,
    // a moldura anda junto com quem carrega
    vai(x, y, ms, ease, giro = 0) {
      const de = `translate(${(pos[0] / z).toFixed(1)}px,${(pos[1] / z).toFixed(1)}px)`;
      const a = k.animate([{ transform: de }, { transform: `translate(${(x / z).toFixed(1)}px,${(y / z).toFixed(1)}px) rotate(${giro}deg)` }], { duration: Math.max(1, ms), easing: ease, fill: 'forwards' });
      pos[0] = x;
      pos[1] = y;
      return a;
    },
  };
}
function largaMoldura(k) {
  const l = LEVA.get(k);
  if (!l) return;
  LEVA.delete(k);
  l.m.k.remove();
  for (const a of l.turma) if (a && !a.fim) interromper(a, async (c) => { await naTelaDeNovo(c); if (!conf.passear) await S.lado(c); });
}
// deixou a moldura lá fora: quem já estava em cena volta limpando as mãos
async function voltaPraCena(c) {
  const d = c.s.x < W() / 2 ? 1 : -1;
  c.poe(d > 0 ? -tam * 0.8 : W() + tam * 0.8, chaoY());
  c.vira(d);
  await c.esp(entre(500, 1400));
  await c.anda(xLivre(c), 1.3);
  if (rnd() < 0.5) c.fala(sorteia(DIZ_VOLTA), 1500);
}
// daqui = já estava na tela: vai até a moldura, leva embora e volta. Senão, veio só para isso (a cena estava vazia)
function leva(o, i, n, daqui) {
  return async (c) => {
    const { q, plano, m, k } = o;
    const larga = () => { if (!i) { m.k.remove(); if (LEVA.get(k) === o.reg) LEVA.delete(k); } };
    c.m.ocup = 1;
    c.s.pol = null;
    try {
      const inv = plano.modo === 'chao' ? { ...plano, dx: -plano.dx } : plano; // para levar, empurra pelo lado de dentro
      const p = maos(c, q, inv, i, n), fora_ = plano.dx < 0 ? -1 : 1;
      if (plano.modo === 'chao') {
        if (daqui) await ateLa(c, p.x, p.y);
        else { // brota do chão ao lado da moldura
          c.poe(p.x, H() + c.s.h);
          c.vira(fora_);
          await c.vai(p.x, p.y, 200, 'cubic-bezier(.2,1.3,.5,1)');
        }
        // e empurra para fora
        c.vira(fora_);
        c.el.classList.add('a-passo');
        c.el.style.setProperty('--passo', '.24s');
        c.f('eu', 'r0|r12|r8|r12', 900, { fica: 1 });
        c.f('bd', 'r0|r-72', 120, { fica: 1 });
        if (!i && rnd() < 0.45) c.fala(sorteia(DIZ_LEVA()), 1200);
        const ms = tempoDe(plano, 1150);
        if (!i) m.vai(plano.dx, 0, ms, 'cubic-bezier(.45,.05,.7,.9)');
        await c.vai(p.x + plano.dx + fora_ * tam * 0.4, p.y, ms * (1 + (tam * 0.4) / Math.abs(plano.dx)), 'cubic-bezier(.45,.05,.7,.9)');
      } else if (p.voa) {
        // agarra por cima e leva pelo ar
        if (daqui) await ateLa(c, p.x, p.y);
        else c.poe(p.x, q.top + c.s.h * 1.02); // sai de trás da moldura
        c.vira(plano.dx ? fora_ : 1);
        c.el.classList.add('a-voa');
        if (!daqui) await c.vai(p.x, p.y, 220, 'ease-out');
        if (!i && rnd() < 0.45) c.fala(sorteia(DIZ_LEVA()), 1200);
        const dy = plano.dx ? -H() * 0.12 : -(q.bottom + 20), ms = tempoDe(plano, 1100);
        if (!i) m.vai(plano.dx, dy, ms, 'cubic-bezier(.5,0,.8,.7)', plano.dx ? fora_ * 5 : 0);
        await c.vai(p.x + plano.dx, p.y + dy, ms, 'cubic-bezier(.5,0,.8,.7)');
      } else {
        // pendura-se na moldura, cai com ela e sai carregando na cabeça
        const pertinho = daqui && c.s.y > H() - tam * 0.6 && (Math.abs(c.s.x - p.x) / (ritmo() * 7)) * 1000 < 430;
        if (pertinho) { // corre até embaixo e pula
          await ateLa(c, p.x, c.s.y, 460);
          await c.t('eu', 'sy1|sy.7|sy1.1', 110);
        } else { // escorrega de trás da moldura
          if (daqui) puf(c);
          c.poe(p.x, Math.min(H() - 3, q.bottom));
          if (daqui) puf(c);
        }
        c.vira(fora_);
        bracosPraCima(c);
        await c.vai(p.x, p.y, pertinho ? Math.max(130, Math.min(300, (c.s.y - p.y) * 0.45)) : 170, 'ease-out');
        const cai = Math.max(0, H() - 4 - p.y), tq = Math.max(160, Math.sqrt(cai) * 15);
        if (!i) m.vai(0, cai, tq, 'cubic-bezier(.5,0,1,.7)');
        await c.vai(p.x, p.y + cai, tq, 'cubic-bezier(.5,0,1,.7)');
        if (!i && rnd() < 0.45) c.fala(sorteia(DIZ_LEVA()), 1200);
        const dx = plano.dx || (q.left + q.width / 2 < W() / 2 ? -(q.right + 12) : W() - q.left + 12), ms = tempoDe({ dx, dy: 0 }, 1050);
        c.vira(dx < 0 ? -1 : 1);
        c.el.classList.add('a-passo');
        c.el.style.setProperty('--passo', '.22s');
        if (!i) m.vai(dx, cai, ms, 'cubic-bezier(.4,.05,.75,.95)');
        await c.vai(p.x + dx, p.y + cai, ms, 'cubic-bezier(.4,.05,.75,.95)');
      }
      larga();
      const fica = daqui && conf.passear && c.m.id !== 'guarda' && performance.now() - c.m.nasceu < c.m.vida && naCena().length <= limite();
      if (fica) c.m.fila.unshift(voltaPraCena);
      else c.some();
    } finally {
      c.m.ocup = 0;
      larga();
    }
  };
}
// a página vai esconder um overlay (antes da animação de saída dela). true = eles levam a moldura, e o conteúdo some já
function saiu(e, tipo) {
  try {
    cacheOv.t = cachePol.t = -1e9;
    if (!e || !ligado || !naLive()) return false;
    const v = VEM.get(e), k = chaveOv(e, tipo);
    if (BAG.has(e)) devolve(e, 0);
    if (v) { // saiu antes de terminar de chegar: a saída normal da página resolve
      v.a.cancel();
      for (const a of v.turma) if (a && !a.fim) interromper(a, conf.passear ? naTelaDeNovo : S.foge);
      return false;
    }
    if (!conf.trazer || !ondeVale(tipo) || D.hidden || protecao() >= 3 || LEVA.has(k)) return false;
    const q = caixa(e);
    if (!naTela(q) || q.width < 40 || q.height < 24 || q.width * q.height > W() * H() * 0.42 || vazado(e) || (overlays(true).find((o) => o.e === e) || {}).solto) return false;
    // Quem já está na tela é que tira. Só com a cena vazia entra alguém para isso; e, com todos ocupados, a saída da página resolve sozinha
    const plano = planoDe(q), alto = plano.modo === 'alto', n = alto && q.width > tam * 4.4 ? 2 : 1, daqui = quemPode(n, q.left + q.width / 2, q.bottom);
    const ids = daqui.length || (conf.passear && naCena().length) ? [] : quemVem(n, alto && rnd() < 0.4), total = daqui.length + ids.length;
    if (!total) return false;
    const m = moldura(e, q), reg = { m, turma: [] }, o = { e, tipo, q, plano, m, k, reg };
    LEVA.set(k, reg);
    e.classList.add('pers-levado');
    setTimeout(() => { if (LEVA.get(k) === reg) { LEVA.delete(k); m.k.remove(); } }, 4000); // rede de segurança
    daqui.forEach((x, i) => { reg.turma.push(x); interromper(x, leva(o, i, total, true)); });
    ids.forEach((id, i) => reg.turma.push(nascer(id, leva(o, i, total))));
    return true;
  } catch (x) {
    errou('saiu', x);
    return false;
  }
}

// ---- brincar com o que está na tela há um tempo
const poleirosDeBrincar = () => { const s = new Set(brinquedos(true).map((o) => o.e)); return poleiros().filter((p) => s.has(p.e) && !BAG.has(p.e)); };
const V = {
  // sobe em cima e fica um tempo por lá
  async senta(c) {
    const l = poleirosDeBrincar().filter((p) => p.alto);
    if (!l.length) return O.passeinho(c);
    const p = sorteia(l), alto = c.s.y - p.y;
    if (c.d.voa) await c.vai(p.x, p.y, 1500);
    else if (alto > tam * 3.2) {
      c.fx('bola', NAT() ? ['#fff', '#cfe8ff'] : ['#b39ddb', '#7e57c2'], 10, { t: 16 });
      await c.t('eu', 's1|s0,o0', 200, { fica: 1 });
      c.poe(p.x, p.y + tam * 0.95);
      c.f('eu', 's1,o1|s1,o1', 40, { fica: 1 });
      await c.vai(p.x, p.y + tam * 0.6, 700);
      await c.t('cab', 'r0|r-9|r9|r0', 900);
      await c.arco(p.x, p.y, tam * 0.3, 420);
    } else {
      await aoChao(c);
      await c.anda(p.x, 1.2);
      await c.t('eu', 'sy1|sy.72|sy1.1', 420);
      await c.vai(p.x, p.y - tam * 0.22, 420 + alto * 0.4, 'cubic-bezier(.2,.8,.4,1)');
      await c.vai(p.x, p.y, 160, 'ease-in');
    }
    c.s.pol = p;
    c.f('eu', 'y0|y13', 260, { fica: 1 });
    if (rnd() < 0.55) c.fala(sorteia(['Que vista!', 'Daqui eu vejo todo mundo!', 'Lugar reservado.', 'Só cinco minutinhos.', 'Olá, vocês aí do outro lado!']), 2000);
    for (let i = 0, n = 3 + Math.floor(rnd() * 5); i < n; i++) await sorteia([(k) => k.t('cab', 'r0|r-10|r-10|r10|r10|r0', 2000), (k) => k.t('eu', 'y13,r0|y13,r-4|y13,r4|y13,r0', 1500, { fica: 1 }), (k) => k.t('bd', 'r0|r-150|r-125|r-150|r0', 1300)])(c);
    await c.t('eu', 'y13|y0', 220, { fica: 1 });
    await c.arco(c.s.x + sorteia([-1, 1]) * tam * 0.9, chaoY(), tam * 0.4, 380 + alto * 0.5);
    c.s.pol = null;
    await c.t('eu', 'sy1|sy.78,sx1.15|sy1.05|sy1', 260);
  },
  // espia de trás da beirada
  async espia(c) {
    const l = poleirosDeBrincar().filter((p) => p.fresta);
    if (!l.length) return O.olha(c);
    const p = sorteia(l);
    c.fx('bola', NAT() ? ['#fff', '#cfe8ff'] : ['#b39ddb', '#7e57c2'], 10, { t: 16 });
    await c.t('eu', 's1|s0,o0', 200, { fica: 1 });
    c.poe(p.x, p.y + tam * 1.02);
    c.f('eu', 's1,o1|s1,o1', 40, { fica: 1 });
    for (let i = 0; i < 2; i++) {
      await c.vai(p.x, p.y + tam * 0.6, 620);
      await c.t('cab', 'r0|r-10|r10|r0', 1100);
      if (!i && rnd() < 0.6) c.fala(sorteia(['Achou!', 'Psiu…', 'Ninguém me viu.', 'O que é que tem aqui?']), 1300);
      await c.vai(p.x, p.y + tam * 1.02, 260);
      await c.esp(entre(300, 900));
    }
    const x = xLivre(c);
    c.poe(x, H() + tam);
    await c.vai(x, chaoY(), 420, 'cubic-bezier(.2,1.3,.5,1)');
  },
  // passa um paninho: brilha, e não sai do lugar
  async lustra(c) {
    const l = brinquedos(true);
    if (!l.length) return O.olha(c);
    const { e, q } = sorteia(l);
    if (!(await alcanca(c, e, rnd() < 0.5 ? -1 : 1, true))) return O.olha(c);
    await c.t('bd', 'r0|r-110|r-80|r-110|r-80|r0', 1000);
    for (let i = 0; i < 6; i++) particula(entre(q.left, q.right), sorteia([q.top, q.bottom]), 'estrela', '#fff59d', { d: 26 });
    c.fala(sorteia(['Brilhando!', 'Agora sim.', 'Novinho.']), 1300);
    await c.esp(500);
    await desce(c);
  },
  // para do lado e aponta: olha só isto!
  async mostra(c) {
    const l = overlays().filter((o) => !o.solto && !VEM.has(o.e) && ondeVale(o.tipo));
    if (!l.length) return O.acena(c);
    const { q, tipo } = sorteia(l), d = q.left + q.width / 2 < W() / 2 ? 1 : -1;
    await aoChao(c);
    await c.anda(aVista(d > 0 ? Math.min(W() - tam, q.right + tam * 0.9) : Math.max(tam, q.left - tam * 0.9), c.s.h), 1.2);
    c.vira(-d);
    c.fala(sorteia(tipo === 'featured' ? DIZ_DESTAQUE : ['Olha só isto!', 'Eu que cuido deste aqui.', 'Bonito, né?']), 1900);
    await c.t('bd', 'r0|r-125|r-112|r-125|r-112|r0', 1800);
  },
};
// escolhe o que fazer com o que está na tela (só o que dá para fazer agora) e marca o tempo
function vaiBrincar(m) {
  const pol = poleirosDeBrincar(), mexe = BAG.size < 2 && brinquedos().length > 0;
  const l = mexe && m.d.trav ? [B.entorta, B.entorta, B.empurra, B.gangorra] : ajudante(m) ? [V.lustra, V.lustra, V.mostra] : [V.mostra, mexe ? B.gangorra : V.lustra];
  if (pol.some((p) => p.alto)) l.push(V.senta, V.senta);
  if (pol.some((p) => p.fresta)) l.push(V.espia);
  return contando(sorteia(l));
}
// tudo o que há na tela está torto agora: vem alguém arrumar, e os outros vêm ver
const acode = async (c) => {
  if (ajudante(c.m) || rnd() < 0.4) {
    c.m.ocup = 2;
    try { if (await arrumar(c, 1)) return; } finally { c.m.ocup = 0; }
  }
  await V.mostra(c);
};
function contando(f) {
  return async (c) => {
    const eu = c.m, t0 = performance.now();
    eu.brinca = 1;
    try { await f(c); } finally {
      eu.brinca = 0;
      if (eu.conta) eu.conta.foi += performance.now() - t0;
    }
  };
}
// é hora de brincar? Cada um faz a sua conta: quanto já brincou, e desde quando há com o que brincar
function brincadeira(m) {
  const v = querBrincar(), t = performance.now();
  if (!v || m.ocup || m.saindo) return null;
  const livre_ = brinquedos(true).length > 0;
  if (!livre_ && !(BAG.size && overlays().some((o) => BAG.has(o.e)))) { m.conta = null; return null; }
  const c = m.conta || (m.conta = { de: t, foi: entre(0, 9000) * (1 - v) }); // cada um começa num ponto da sua conta: não vão todos juntos
  return v < 1 && c.foi >= v * (t - c.de) ? null : livre_ ? vaiBrincar(m) : contando(acode);
}

// ---- pedir: like, sininho, inscrição… só o que existe na rede em que a live está
const ACOES = {
  youtube: ['like', 'sino', 'inscrever'], twitch: ['seguir'], kick: ['seguir'], tiktok: ['like', 'seguir'], facebook: ['like', 'seguir'], instagram: ['like', 'seguir'],
  bilibili: ['like', 'seguir'], trovo: ['seguir'], rumble: ['like', 'seguir'], x: ['like', 'seguir'],
};
const ORDEM_PEDE = ['like', 'sino', 'inscrever', 'seguir', 'geral'];
let ultPedido = '';
function oQuePedir(id, so) {
  const l = [], p = conf.pedir || {};
  for (const r of REDES) for (const a of ACOES[r.id] || []) if (p[a] !== false) l.push({ a, r });
  if (p.geral !== false && (!l.length || rnd() < 0.22)) l.push({ a: 'geral' });
  for (const f of conf.frases || []) l.push({ a: 'propria', f });
  let v = so ? l.filter((x) => x.a === so) : l.filter((x) => x.a + (x.r ? x.r.id : '') + (x.f || '') !== ultPedido);
  if (!v.length) v = l;
  if (!v.length) return null;
  const x = sorteia(v);
  ultPedido = x.a + (x.r ? x.r.id : '') + (x.f || '');
  return { ...x, f: x.f || (PEDE[id] || PEDE.guarda)[ORDEM_PEDE.indexOf(x.a)] };
}
const GESTO_PEDE = { like: 'joinha', sino: 'sininho', inscrever: 'coracao', seguir: 'coracao', geral: 'balaozinho', propria: 'balaozinho' };
function pedindo(x, chega) {
  return async (c) => {
    c.m.ocup = 2;
    try {
      if (chega) { doLado(c); await c.anda(aVista(W() * (c.s.x < W() / 2 ? entre(0.12, 0.3) : entre(0.7, 0.88)), c.s.h), 1.4); }
      else {
        await aoChao(c);
        const x0 = paraAVista(c);
        if (x0 != null) await c.anda(x0, 1.6);
      }
      c.olha(W() / 2);
      const icone = x.r && x.r.icone ? `<i class="pers-rede">${x.r.icone}</i>` : '';
      c.fala(x.f, 6200, { icone, classe: 'pede' });
      const o = c.obj(GESTO_PEDE[x.a], tam * 0.34, c.s.x + c.s.dir * tam * 0.5, c.s.y - c.s.h * 0.62, { frente: true });
      await o.mexe('s0|s1.25|s1', 380);
      c.f('bd', 'r0|r-150|r-150|r0', 5200);
      for (let i = 0; i < 4; i++) {
        o.mexe(x.a === 'sino' ? 'r0|r-18|r16|r-10|r0' : 's1|s1.18|s1|s1.1|s1', 800);
        if (i % 2) c.fx(x.a === 'sino' ? 'estrela' : 'cora', ['#ff80ab', '#ffd54f'], 4, { x: 40, y: 84, ang: -1.57, d: 50 });
        await c.t('eu', 'y0|y-4|y0', 640, { rep: 2 });
      }
    } finally {
      c.m.ocup = 0;
      if (chega) seSobra(c);
    }
  };
}
function engajar(op = {}) {
  if (!ligado || D.hidden || !conf.falas || !falasProntas) return false;
  const vagos = aToa(W() / 2, H()).filter((a) => a.id !== 'guarda'), sos = vagos.filter((a) => !a.social);
  const soltos = sos.length || !op.ja ? sos : vagos; // foi a pessoa que mandou pedir agora: serve também quem está de conversa
  const livres = soltos.filter((a) => !a.s.pol && a.s.y > H() - tam && a.s.x > tam && a.s.x < W() - tam);
  let a = !op.novo && livres.length ? sorteia(livres) : null, id = a ? a.id : quemVem(1)[0];
  if (!id && soltos.length) { a = sorteia(soltos); id = a.id; } // a cena está cheia: quem já está nela é que pede
  const x = id && oQuePedir(id, op.so);
  if (!x) return false;
  if (a) interromper(a, pedindo(x));
  else nascer(id, pedindo(x, true));
  return true;
}
// mudou o «Brincam»: vale já. Subiu: quem estava de conversa ou passeando larga o que fazia e refaz a conta. Zerou: quem mexia em alguma
// coisa para, e tudo volta para o lugar. Quem está trazendo ou levando um overlay, ou no meio de um pedido, termina
function brincarJa(antes) {
  const v = querBrincar(), larga = v ? (a) => !a.brinca && v > antes && brinquedos(true).length > 0 : (a) => a.brinca;
  proxBrinca = 0;
  for (const a of naCena()) {
    a.conta = null;
    if (a.saindo || a.preso || (a.ocup && !a.brinca) || a.id === 'guarda' || !larga(a)) continue; // (ocupado e brincando: ia arrumar o que está torto)
    a.s.pol = null;
    interromper(a, naTelaDeNovo);
  }
  if (!v) devolveTudo(500);
  havia = v === 1 && brinquedos(true).length > 0;
}
let havia = false; // com «Brincam» em 100%: já havia com o que brincar?
// está brincando, ou ainda deve tempo de brincadeira: não é hora de ninguém chamar para uma conversa ou para uma roda
function naBrincadeira(m) {
  const v = querBrincar(), c = m.conta;
  return !!m.brinca || (v > 0 && brinquedos(true).length > 0 && (v === 1 || (!!c && c.foi < v * (performance.now() - c.de))));
}
// de quanto em quanto tempo alguém pede (0 = um atrás do outro: cada um leva uns 7 segundos)
const cadaPedido = () => (conf.engajarMin == null ? 10 : Math.max(0, +conf.engajarMin || 0)) * 60000;
// a cada pulso, na live
function pulsoOv(t, q) {
  const l = overlays(true);
  for (const o of l) if (!vistos.has(o.e)) vistos.set(o.e, t);
  recortar(l);
  const cada = cadaPedido();
  if (conf.engajar && conf.falas && t > proxPede && t > expulsoAte) {
    const foi = engajar({ ja: !cada });
    if (foi) ultPede = t;
    proxPede = t + (foi ? Math.max(9000, cada * entre(0.85, 1.15)) : cada ? 15000 : 3000);
  }
  // quem não passeia só vem para brincar, e vai embora em seguida
  const v = querBrincar(), ha = v === 1 && brinquedos(true).length > 0;
  if (ha && !havia) brincarJa(0); // o tempo todo é o tempo todo: apareceu com o que brincar, acabou a conversa
  havia = ha;
  if (!conf.passear && v && t > proxBrinca && q.length < Math.ceil(limite() * v) && vagas() > 0 && brinquedos(true).length) {
    const id = proximoDaFila(q), m = id && nascer(id, async (c) => { if (!brinquedos(true).length) await E.lado(c); else { doLado(c); await vaiBrincar(c.m)(c); } c.m.vida = 0; });
    if (m) m.vida = 60000;
    proxBrinca = t + ((9000 * (1 - v)) / v) * entre(0.7, 1.3);
  }
}
function apagarOv() {
  for (const [e, v] of [...VEM]) { v.a.cancel(); VEM.delete(e); }
  for (const l of LEVA.values()) l.m.k.remove();
  LEVA.clear();
}
Object.assign(OBJ, {
  joinha: [40, 44, re(3, 19, 9, 21, 2.5, '#1565c0') + ca('M14 20l8-9q2-3 1-8 0-3 3-3 6 0 5 9l-1 5h7q4 0 3.500 4l-3 16q-1 5-6 5H18q-4 0-4-3z', '#42a5f5') + li('M31 24h6M30 30h6M29 36h5', '#1e88e5', 1.6)],
  sininho: [40, 44, ca('M20 3q3 0 3 3 10 3 10 15 0 9 4 13H3q4-4 4-13Q7 9 17 6q0-3 3-3z', '#ffca28') + ca('M20 6q8 4 8 15 0 8 2 13h7q-4-4-4-13Q33 9 23 6z', '#f9a825') + el(20, 37, 4.5, 4, '#f57f17') + li('M3 34h34', '#fff176', 2)],
  coracao: [40, 40, ca('M20 36Q3 24 3 13 3 4 11 4q6 0 9 6 3-6 9-6 8 0 8 9 0 11-17 23z', '#ff4f81') + ca('M10 9q-3 1-3 5', 'none', 'stroke="#ffc1d4" stroke-width="2.6" stroke-linecap="round"')],
  balaozinho: [44, 40, ca('M6 4h32q4 0 4 4v18q0 4-4 4H20l-9 8v-8H6q-4 0-4-4V8q0-4 4-4z', '#26c6da') + li('M11 13h22M11 21h14', '#e0f7fa', 3)],
});

// ------------------------------------------------------------------ a viagem do Papai Noel (quando a página tem o cartão dela, é ele quem responde)
function NA() {
  try {
    const n = API.viagem && API.viagem();
    if (n && n.fase) return n;
  } catch (e) { errou('viagem', e); }
  const m = hojeMD();
  return { fase: m === 1225 ? 'descanso' : m === 1226 ? 'descanso' : m > 1226 || m < 1101 ? 'ferias' : 'antes' };
}

// ------------------------------------------------------------------ o que as páginas usam
// quem pediu menos movimento no sistema não os vê no painel; na live quem manda é a chave dela (o pedido seria da máquina, e não do público)
const semMovimento = () => { try { return !naLive() && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
let escolhido = false;
const API = {
  // ganchos da página: a lista de overlays na tela, a freada do Guarda, a viagem do Papai Noel e «as falas deste idioma chegaram»
  overlaysNaTela: null, aoFrear: null, viagem: null, aoTraduzir: null,
  _erros: ERROS,
  aplicar(c) {
    const antes = conf, estava = ligado;
    conf = { ...PADRAO, ...(c || {}) };
    conf.guarda = { ...PADRAO.guarda, ...(conf.guarda || {}), avisos: { ...PADRAO.guarda.avisos, ...((conf.guarda || {}).avisos || {}) } };
    const tema = ['bruxas', 'natal', 'guarda'].includes(conf.elenco) ? conf.elenco : null;
    if (tema && (tema !== TEMA || !escolhido)) { apagar(); trocaTema(tema); escolhido = true; }
    if (conf.ligado && tema && !semMovimento()) acender();
    else apagar();
    parado = !!(tema && !ligado && (conf.parado || conf.ligado));
    // desligaram o Guarda ou a proteção com a freada valendo: solta
    if (SAUDE.nivel && !vigiando()) { expulsoAte = SAUDE.ruim = SAUDE.bom = 0; mudaNivel(0); }
    if (!ligado) return false;
    if (!conf.mexer && !naLive()) devolveTudo(300);
    // o número e o tamanho valem já, também para quem está em cena
    medir();
    if (antes.tamanho !== conf.tamanho) redimensionar();
    if (antes.tamanho !== conf.tamanho || antes.quantos !== conf.quantos) { alvoN = limite(); proxAlvo = performance.now() + 60000; proximo = 0; }
    for (const a of atores) {
      if (fora().includes(a.id) && !a.saindo) mandaEmbora(a);
      else if (a.id === 'guarda' && !guardaLigado() && !a.saindo) { a.saindo = 1; interromper(a, S.lado); }
    }
    enxugar();
    if (estava && naLive()) {
      if (antes.brincar !== conf.brincar) brincarJa((+antes.brincar || 0) / 100);
      if (antes.engajarMin !== conf.engajarMin) proxPede = ultPede ? ultPede + Math.max(9000, cadaPedido()) : Math.min(proxPede, performance.now() + cadaPedido()); // conta desde o último
    }
    camada();
    if (!conf.falas) for (const a of atores) a.cala();
    return true;
  },
  ligado: () => ligado,
  emServico: () => ligado || parado, // em cena, ou só com os avisos escritos (♿)
  semMovimento,
  // quanto a página tem colado embaixo (px da tela): o chão sobe junto
  pe(n) {
    n = Math.max(0, Math.round(+n || 0));
    if (n === pe) return;
    pe = n;
    cachePol.t = -1e9;
    if (ligado) for (const a of atores) if (!a.fim && !a.preso && !a.s.pol && !a.ocup && a.s.y > H() - tam) interromper(a, async (c) => { if (c.s.y > H()) await c.vai(c.s.x, chaoY(), 260); else await aoChao(c); });
  },
  // o idioma das falas: carrega o dicionário dele na primeira vez; até chegar, ninguém fala
  idioma(l) {
    l = String(l || 'pt').slice(0, 2);
    if (l === API._idioma) return;
    API._idioma = l;
    const pronto = () => {
      if (API._idioma !== l) return;
      FALAS = l === 'pt' ? null : (window.OBS_FALAS || {})[l] || null;
      falasProntas = l === 'pt' || !!FALAS;
      if (API.aoTraduzir) try { API.aoTraduzir(l); } catch (e) { errou('idioma', e); }
    };
    if (l === 'pt' || (window.OBS_FALAS || {})[l]) return pronto();
    FALAS = null;
    falasProntas = false;
    const s = D.createElement('script');
    s.src = '/personagens-falas-' + l + '.js';
    s.onload = s.onerror = pronto;
    D.head.appendChild(s);
  },
  redes(l) { REDES = Array.isArray(l) ? l : []; },
  saude, aviso: avisar, entrou, saiu, trocou, engajar,
  chamar, espantar: alarme,
  ronda: () => (emCena('guarda') ? null : ronda(true)),
  reunir: () => ligado && !naLive() && convocar(),
  // os botões ▶ das configurações, para ver na hora na tela da live: { quem } chama alguém ('' = o próximo da fila); sem isso, um pedido
  provar(o = {}) {
    if (!ligado || !naLive() || !teto()) return false;
    expulsoAte = 0;
    if (o.quem === undefined) {
      const pede = (n) => engajar({ novo: true, so: o.so, ja: true }) || (n > 0 && setTimeout(() => pede(n - 1), 2000)); // todos ocupados: espera alguém terminar
      return !!pede(4);
    }
    return !!chamar(ELENCO[o.quem] ? o.quem : proximoDaFila(naCena()) || (sorteia(naCena()) || {}).id); // (todos já em cena: um deles acena)
  },
  total: (t) => Object.keys(ELENCO).filter((i) => i !== 'guarda' && [t, 'ambos'].includes(ELENCO[i].t || 'bruxas')).length,
  nomes: (t) => Object.keys(ELENCO).filter((i) => i !== 'guarda' && (!t || [t, 'ambos'].includes(ELENCO[i].t || 'bruxas'))),
  desenho: (id) => (ARTE[id] ? folha(ARTE[id]()) : ''),
  nome: (id) => (ELENCO[id] ? traduz(ELENCO[id].nome) : ''),

  // a lista do elenco (nas configurações): clique chama; no ✓, quem pode aparecer
  elenco(caixa_, o = {}) {
    if (!caixa_) return;
    const tema = o.tema || TEMA, ids = API.nomes(tema), l = API._idioma || 'pt', marca = tema + l + falasProntas;
    const fo = o.fora || fora();
    if (caixa_.dataset.feito !== marca) {
      caixa_.dataset.feito = marca;
      caixa_.setAttribute('data-no-i18n', '');
      caixa_.innerHTML = [...ids, 'guarda'].map((i) => {
        const d = ELENCO[i], nome = traduz(d.nome), de = traduz(d.de);
        return `<div class="pers-carta" data-id="${i}"><button type="button" class="pers-carta-a" title="${escapa(nome)} — ${escapa(de)}. ${escapa(traduz(d.lenda))}">${folha(ARTE[i]())}<b>${escapa(nomeCurto(d))}</b><small>${escapa(terraDe(d))}</small></button>`
          + (i === 'guarda' ? '' : `<button type="button" class="pers-carta-v" role="switch" title="${escapa(o.dicaPode || '')}" aria-label="${escapa(nomeCurto(d))}">✓</button>`) + '</div>';
      }).join('');
      if (!caixa_._ouve) {
        caixa_._ouve = true;
        caixa_.addEventListener('click', (e) => {
          const p = e.target.closest('.pers-carta');
          if (!p) return;
          const f = caixa_._op || {};
          if (e.target.closest('.pers-carta-v')) { if (f.aoTrocar) f.aoTrocar(p.dataset.id); }
          else if (f.aoChamar) f.aoChamar(p.dataset.id);
        });
      }
    }
    caixa_._op = o;
    for (const p of caixa_.querySelectorAll('.pers-carta')) {
      const nao = fo.includes(p.dataset.id), b = p.querySelector('.pers-carta-v');
      p.classList.toggle('nao', nao);
      if (b) b.setAttribute('aria-checked', String(!nao));
    }
  },

  // para os testes
  _: {
    get atores() { return atores; }, get conf() { return conf; }, get REU() { return REU; }, get tam() { return tam; }, get TEMA() { return TEMA; }, get falas() { return [FALAS, falasProntas]; },
    ELENCO, ARTE, OBJ, BAG, ROUBO, VEM, LEVA, SAUDE, B, O, S, E, V, Rz, PEDE, NOEL, DIZ_AJUDA, LADRAO, GRUPOS, DE_SI, MOTIVO, NOME_G, FELIZ,
    interromper, nascer, livre, poleiros, overlays, brinquedos, caixa, zoomDe, traduz, letras, trocaTema, convocar, pulso, limite, teto, vagas, naCena, enxugar, abreVaga, quemPode, protecao, pecas, devolveTudo, pedindo, oQuePedir, brincadeira, encena, aVista, tampados, planoDe, movimento,
    ensaiar(x) { ENSAIO = x; }, apressar() { proximo = proxRonda = proxReu = proxBrinca = proxPede = proxRoda = proxBag = proxRoubo = 0; },
  },
};
return API;
})();
