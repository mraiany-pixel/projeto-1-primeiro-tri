const canvas = document.getElementById('pista');
const ctx = canvas.getContext('2d');

const elPontos = document.getElementById('pontos');
const elVelocidade = document.getElementById('velocidade');
const elRecorde = document.getElementById('recorde');
const elDrsBarra = document.getElementById('drsBarra');
const elDrsStatus = document.getElementById('drsStatus');
const telaInicio = document.getElementById('telaInicio');
const telaFim = document.getElementById('telaFim');
const resumoFinal = document.getElementById('resumoFinal');
const btnSom = document.getElementById('btnSom');

let recorde = Number(localStorage.getItem('f1_hardcore_recorde')) || 0;
elRecorde.textContent = recorde;

// Equipes e Pinturas
const equipes = {
  rb: { base: '#060b28', detalhe: '#ff1744', bico: '#ffea00', capacete: '#ffea00' },
  vcarb: { base: '#1634cb', detalhe: '#ffffff', bico: '#ff1744', capacete: '#ffffff' },
  ferrari: { base: '#dc0000', detalhe: '#111111', bico: '#ffeb3b', capacete: '#ffeb3b' },
  neon: { base: '#00e676', detalhe: '#111111', bico: '#00e5ff', capacete: '#ffffff' }
};

let equipeAtual = equipes.rb;

// Áudio Sintetizado
let audioCtx = null;
let somAtivo = true;
let oscMotor = null;
let gainMotor = null;

function iniciarAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();

  if (!oscMotor) {
    oscMotor = audioCtx.createOscillator();
    gainMotor = audioCtx.createGain();
    oscMotor.type = 'sawtooth';
    oscMotor.frequency.value = 90;
    gainMotor.gain.value = 0.04;
    oscMotor.connect(gainMotor);
    gainMotor.connect(audioCtx.destination);
    oscMotor.start();
  }
}

function atualizarSomMotor(vel, drsLigado) {
  if (!oscMotor || !gainMotor) return;
  if (!somAtivo || !jogando) {
    gainMotor.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
    return;
  }
  const freqBase = 80 + vel * 11 + (drsLigado ? 60 : 0);
  oscMotor.frequency.setTargetAtTime(freqBase, audioCtx.currentTime, 0.03);
  gainMotor.gain.setTargetAtTime(0.045, audioCtx.currentTime, 0.03);
}

function tocarEfeito(tipo) {
  if (!somAtivo || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (tipo === 'bateria') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.14);
  } else if (tipo === 'batida') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(130, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(20, audioCtx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.4);
  }
}

btnSom.addEventListener('click', () => {
  somAtivo = !somAtivo;
  btnSom.textContent = somAtivo ? '🔊 ON' : '🔇 OFF';
});

// Variáveis de Jogo (Modo Hardcore)
let jogando = false;
let pontos = 0;
let velocidadeBase = 9.8; // Começa ainda mais rápido!
let energiaDrs = 65;
let deslocamentoFaixa = 0;
let tremorTela = 0;
let frames = 0;

const jogador = {
  x: 189,
  y: 480,
  largura: 42,
  altura: 84,
  velLateral: 10.0
};

let rivais = [];
let baterias = [];
let particulas = [];

// Lista diversificada de cores vibrantes e variadas para os rivais
const pinturasRivais = [
  { base: '#ff1744', detalhe: '#ffffff', bico: '#ffea00', capacete: '#ffffff' }, // Vermelho F1
  { base: '#00e5ff', detalhe: '#060b28', bico: '#ffffff', capacete: '#060b28' }, // Azul Ciano
  { base: '#ffea00', detalhe: '#111111', bico: '#ff1744', capacete: '#111111' }, // Amarelo Ouro
  { base: '#7c4dff', detalhe: '#00e5ff', bico: '#ffea00', capacete: '#ffffff' }, // Roxo Neon
  { base: '#00e676', detalhe: '#111111', bico: '#ffffff', capacete: '#111111' }, // Verde Limão
  { base: '#ff9100', detalhe: '#ffffff', bico: '#111111', capacete: '#ffffff' }  // Laranja Elétrico
];

document.querySelectorAll('.cor-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cor-btn').forEach((b) => b.classList.remove('ativo'));
    btn.classList.add('ativo');
    equipeAtual = equipes[btn.dataset.equipe];
    desenharCenaInicial();
  });
});

const teclas = { ArrowLeft: false, ArrowRight: false, ArrowUp: false };

document.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') teclas.ArrowLeft = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') teclas.ArrowRight = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') teclas.ArrowUp = true;
});

document.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') teclas.ArrowLeft = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') teclas.ArrowRight = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') teclas.ArrowUp = false;
});

function ligarBotao(id, tecla) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); teclas[tecla] = true; });
  el.addEventListener('pointerup', () => { teclas[tecla] = false; });
  el.addEventListener('pointerleave', () => { teclas[tecla] = false; });
}
ligarBotao('btnEsq', 'ArrowLeft');
ligarBotao('btnDir', 'ArrowRight');
ligarBotao('btnDrs', 'ArrowUp');

function criarParticula(x, y, cor, velX, velY, vida) {
  particulas.push({ x, y, cor, velX, velY, vida, vidaMax: vida });
}

function desenharCarroPro(x, y, w, h, pintura, ehJogador, drsAtivo) {
  ctx.save();

  // Sombra
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 6, w, h, 10);
  ctx.fill();

  // Fogo do DRS
  if (ehJogador && drsAtivo) {
    ctx.fillStyle = Math.random() > 0.4 ? '#ff1744' : '#ffea00';
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 5, y + h);
    ctx.lineTo(x + w / 2, y + h + 25 + Math.random() * 15);
    ctx.lineTo(x + w / 2 + 5, y + h);
    ctx.fill();
  }

  // Pneus
  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.roundRect(x - 5, y + 12, 8, 18, 2);
  ctx.roundRect(x + w - 3, y + 12, 8, 18, 2);
  ctx.roundRect(x - 6, y + h - 28, 9, 21, 2);
  ctx.roundRect(x + w - 3, y + h - 28, 9, 21, 2);
  ctx.fill();

  // Faixa do pneu
  ctx.fillStyle = '#ff1744';
  ctx.fillRect(x - 5, y + 20, 8, 2);
  ctx.fillRect(x + w - 3, y + 20, 8, 2);

  // Asa Dianteira
  ctx.fillStyle = '#111318';
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x + w / 2, y);
  ctx.lineTo(x + w, y + 8);
  ctx.lineTo(x + w, y + 12);
  ctx.lineTo(x, y + 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pintura.detalhe;
  ctx.fillRect(x, y + 7, 4, 6);
  ctx.fillRect(x + w - 4, y + 7, 4, 6);

  // Chassi
  ctx.fillStyle = pintura.base;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 3);
  ctx.lineTo(x + w / 2 + 5, y + 24);
  ctx.lineTo(x + w - 5, y + 30);
  ctx.lineTo(x + w - 7, y + h - 14);
  ctx.lineTo(x + 7, y + h - 14);
  ctx.lineTo(x + 5, y + 30);
  ctx.lineTo(x + w / 2 - 5, y + 24);
  ctx.closePath();
  ctx.fill();

  // Bico
  ctx.fillStyle = pintura.bico;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 3);
  ctx.lineTo(x + w / 2 + 3.5, y + 14);
  ctx.lineTo(x + w / 2 - 3.5, y + 14);
  ctx.closePath();
  ctx.fill();

  // Detalhes laterais
  ctx.fillStyle = pintura.detalhe;
  ctx.fillRect(x + 7, y + 33, 3.5, 24);
  ctx.fillRect(x + w - 10.5, y + 33, 3.5, 24);

  // Cockpit
  ctx.fillStyle = '#05070a';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 42, 6, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pintura.capacete;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 41, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Asa Traseira
  ctx.fillStyle = '#111318';
  const alturaAsa = drsAtivo && ehJogador ? 5 : 9;
  ctx.fillRect(x + 3, y + h - 10, w - 6, alturaAsa);
  ctx.fillStyle = pintura.detalhe;
  ctx.fillRect(x + 3, y + h - 10, 3, 10);
  ctx.fillRect(x + w - 6, y + h - 10, 3, 10);

  // Luz traseira piscando
  if (Math.floor(frames / 5) % 2 === 0) {
    ctx.fillStyle = '#ff1744';
    ctx.fillRect(x + w / 2 - 2, y + h - 2, 4, 3);
  }

  ctx.restore();
}

function desenharPista() {
  ctx.fillStyle = '#0d2b12';
  ctx.fillRect(0, 0, 34, canvas.height);
  ctx.fillRect(canvas.width - 34, 0, 34, canvas.height);

  const hZebra = 30;
  for (let y = -hZebra * 2; y < canvas.height + hZebra * 2; y += hZebra) {
    const posY = y + (deslocamentoFaixa % (hZebra * 2));
    const idx = Math.floor(y / hZebra);
    ctx.fillStyle = idx % 2 === 0 ? '#ff1744' : '#ffffff';
    ctx.fillRect(34, posY, 12, hZebra);
    ctx.fillRect(canvas.width - 46, posY, 12, hZebra);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  for (let y = -60; y < canvas.height + 60; y += 60) {
    const posY = y + (deslocamentoFaixa % 60);
    ctx.fillRect(156, posY, 4, 28);
    ctx.fillRect(260, posY, 4, 28);
  }
}

function desenharBateria(b) {
  ctx.save();
  ctx.fillStyle = '#00e676';
  ctx.shadowColor = '#00e676';
  ctx.shadowBlur = 15;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.largura, b.altura, 6);
  ctx.fill();

  ctx.fillStyle = '#060408';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚡', b.x + b.largura / 2, b.y + 19);
  ctx.restore();
}

function colidiu(a, b) {
  const margem = 5;
  return (
    a.x + margem < b.x + b.largura - margem &&
    a.x + a.largura - margem > b.x + margem &&
    a.y + margem < b.y + b.altura - margem &&
    a.y + a.altura - margem > b.y + margem
  );
}

function iniciarPartida() {
  iniciarAudio();
  jogando = true;
  pontos = 0;
  velocidadeBase = 9.8;
  energiaDrs = 65;
  tremorTela = 0;
  jogador.x = 189;
  rivais = [];
  baterias = [];
  particulas = [];
  telaInicio.classList.add('escondido');
  telaFim.classList.add('escondido');
  loop();
}

document.getElementById('btnIniciar').addEventListener('click', iniciarPartida);
document.getElementById('btnReiniciar').addEventListener('click', iniciarPartida);

function loop() {
  if (!jogando) return;

  frames++;
  const drsAtivo = teclas.ArrowUp && energiaDrs > 0;

  if (drsAtivo) {
    energiaDrs = Math.max(0, energiaDrs - 0.7);
    pontos += 0.5;
    elDrsStatus.textContent = 'DRS ATIVO 🔥';
    elDrsStatus.style.color = '#ffea00';
    criarParticula(
      jogador.x + jogador.largura / 2 + (Math.random() * 8 - 4),
      jogador.y + jogador.altura + 4,
      '#00e5ff',
      (Math.random() - 0.5) * 2,
      6,
      12
    );
  } else {
    energiaDrs = Math.min(100, energiaDrs + 0.05);
    elDrsStatus.textContent = energiaDrs > 15 ? 'PRONTO' : 'RECARREGANDO';
    elDrsStatus.style.color = '#00e676';
  }

  const velocidadeAtual = velocidadeBase + (drsAtivo ? 6.5 : 0);
  deslocamentoFaixa += velocidadeAtual;

  elPontos.textContent = Math.floor(pontos);
  elVelocidade.textContent = `${Math.floor(230 + velocidadeAtual * 12)} km/h`;
  elDrsBarra.style.width = `${energiaDrs}%`;
  atualizarSomMotor(velocidadeBase, drsAtivo);

  ctx.save();
  if (tremorTela > 0) {
    ctx.translate((Math.random() - 0.5) * tremorTela, (Math.random() - 0.5) * tremorTela);
    tremorTela *= 0.85;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  desenharPista();

  if (teclas.ArrowLeft && jogador.x > 52) jogador.x -= jogador.velLateral;
  if (teclas.ArrowRight && jogador.x < canvas.width - 52 - jogador.largura) jogador.x += jogador.velLateral;

  // Spawn dinâmico e mais desafiador de rivais
  const intervaloRival = Math.max(18, Math.floor(58 - velocidadeBase * 2.0));
  if (frames % intervaloRival === 0) {
    const posX = 54 + Math.random() * (canvas.width - 108 - 42);
    const pintura = pinturasRivais[Math.floor(Math.random() * pinturasRivais.length)];
    // Alguns rivais ganham comportamento de mudar de faixa para complicar!
    const direcaoLateral = Math.random() > 0.6 ? (Math.random() > 0.5 ? 0.8 : -0.8) : 0;
    rivais.push({ x: posX, y: -90, largura: 42, altura: 84, pintura, velX: direcaoLateral, raspao: false });
  }

  if (frames % 230 === 0) {
    const posX = 62 + Math.random() * (canvas.width - 124 - 26);
    baterias.push({ x: posX, y: -40, largura: 26, altura: 26 });
  }

  for (let i = baterias.length - 1; i >= 0; i--) {
    const b = baterias[i];
    b.y += velocidadeAtual * 0.85;
    desenharBateria(b);

    if (colidiu(jogador, b)) {
      energiaDrs = Math.min(100, energiaDrs + 45);
      pontos += 35;
      tocarEfeito('bateria');
      baterias.splice(i, 1);
      continue;
    }
    if (b.y > canvas.height) baterias.splice(i, 1);
  }

  for (let i = rivais.length - 1; i >= 0; i--) {
    const r = rivais[i];
    r.y += velocidadeAtual * 0.82;
    
    // Movimento lateral imprevisível de alguns rivais na pista
    r.x += r.velX;
    if (r.x < 52 || r.x > canvas.width - 52 - r.largura) {
      r.velX *= -1;
    }

    desenharCarroPro(r.x, r.y, r.largura, r.altura, r.pintura, false, false);

    const distX = Math.abs((jogador.x + jogador.largura / 2) - (r.x + r.largura / 2));
    const distY = Math.abs(jogador.y - r.y);
    if (!r.raspao && distX < 56 && distY < 48) {
      r.raspao = true;
      pontos += 25;
      for (let f = 0; f < 10; f++) {
        criarParticula(
          (jogador.x + r.x) / 2 + 21,
          jogador.y + 38,
          '#ffea00',
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6,
          14
        );
      }
    }

    if (colidiu(jogador, r)) {
      jogando = false;
      tremorTela = 20;
      tocarEfeito('batida');
      atualizarSomMotor(0, false);

      const pontuacaoFinal = Math.floor(pontos);
      if (pontuacaoFinal > recorde) {
        recorde = pontuacaoFinal;
        elRecorde.textContent = recorde;
        localStorage.setItem('f1_hardcore_recorde', recorde);
      }

      resumoFinal.textContent = `Você marcou ${pontuacaoFinal} pontos no modo Hard!`;
      telaFim.classList.remove('escondido');
      ctx.restore();
      return;
    }

    if (r.y > canvas.height) {
      rivais.splice(i, 1);
      pontos += 20;
      velocidadeBase += 0.22; // Aceleração progressiva muito mais agressiva
    }
  }

  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas[i];
    p.x += p.velX;
    p.y += p.velY;
    p.vida--;
    ctx.globalAlpha = p.vida / p.vidaMax;
    ctx.fillStyle = p.cor;
    ctx.fillRect(p.x, p.y, 4, 4);
    ctx.globalAlpha = 1;
    if (p.vida <= 0) particulas.splice(i, 1);
  }

  desenharCarroPro(jogador.x, jogador.y, jogador.largura, jogador.altura, equipeAtual, true, drsAtivo);

  ctx.restore();
  requestAnimationFrame(loop);
}

function desenharCenaInicial() {
  desenharPista();
  desenharCarroPro(jogador.x, jogador.y, jogador.largura, jogador.altura, equipeAtual, true, false);
}

desenharCenaInicial();