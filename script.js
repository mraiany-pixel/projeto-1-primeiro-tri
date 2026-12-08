const canvas = document.getElementById('pista');
const ctx = canvas.getContext('2d');

// Elementos da interface
const elPontos = document.getElementById('pontos');
const elVelocidade = document.getElementById('velocidade');
const elRecorde = document.getElementById('recorde');
const elDrsBarra = document.getElementById('drsBarra');
const telaInicio = document.getElementById('telaInicio');
const telaFim = document.getElementById('telaFim');
const resumoFinal = document.getElementById('resumoFinal');
const btnSom = document.getElementById('btnSom');

let recorde = Number(localStorage.getItem('f1_turbo_recorde')) || 0;
elRecorde.textContent = recorde;

// Sistema de Som Sintetizado (Web Audio API)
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
    oscMotor.frequency.value = 65;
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
  const freqBase = 55 + vel * 9 + (drsLigado ? 45 : 0);
  oscMotor.frequency.setTargetAtTime(freqBase, audioCtx.currentTime, 0.05);
  gainMotor.gain.setTargetAtTime(0.045, audioCtx.currentTime, 0.05);
}

function tocarEfeito(tipo) {
  if (!somAtivo || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (tipo === 'bateria') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, audioCtx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
  } else if (tipo === 'batida') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(110, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(28, audioCtx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  }
}

btnSom.addEventListener('click', () => {
  somAtivo = !somAtivo;
  btnSom.textContent = somAtivo ? '🔊 Som: ON' : '🔇 Som: OFF';
});

// Variáveis do jogo
let jogando = false;
let pontos = 0;
let velocidadeBase = 5.5;
let energiaDrs = 60;
let deslocamentoFaixa = 0;
let tremorTela = 0;
let corEscolhida = '#e10600';

const jogador = {
  x: 190,
  y: 485,
  largura: 40,
  altura: 78,
  velLateral: 7.5
};

let rivais = [];
let baterias = [];
let particulas = [];
const coresRivais = ['#00d2be', '#1e41ff', '#ff8700', '#006f62', '#e5e7eb', '#b60000'];

// Seleção de cor do carro
document.querySelectorAll('.cor-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cor-btn').forEach((b) => b.classList.remove('ativo'));
    btn.classList.add('ativo');
    corEscolhida = btn.dataset.cor;
  });
});

// Controles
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

// Controles Touch / Mobile
function ligarBotao(id, tecla) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); teclas[tecla] = true; });
  el.addEventListener('pointerup', () => { teclas[tecla] = false; });
  el.addEventListener('pointerleave', () => { teclas[tecla] = false; });
}
ligarBotao('btnEsq', 'ArrowLeft');
ligarBotao('btnDir', 'ArrowRight');
ligarBotao('btnDrs', 'ArrowUp');

// Partículas de fogo e faíscas
function criarParticula(x, y, cor, velX, velY, vida) {
  particulas.push({ x, y, cor, velX, velY, vida, vidaMax: vida });
}

// Desenha carro de F1 detalhado
function desenharCarroF1(x, y, largura, altura, cor, ehJogador, drsAtivo) {
  ctx.save();

  // Sombra do carro
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 6, largura, altura, 10);
  ctx.fill();

  // Chama do escapamento no DRS
  if (ehJogador && drsAtivo) {
    ctx.fillStyle = Math.random() > 0.5 ? '#00e676' : '#ffea00';
    ctx.beginPath();
    ctx.moveTo(x + 14, y + altura);
    ctx.lineTo(x + largura / 2, y + altura + 18 + Math.random() * 12);
    ctx.lineTo(x + largura - 14, y + altura);
    ctx.fill();
  }

  // Pneus
  ctx.fillStyle = '#111317';
  ctx.fillRect(x - 4, y + 12, 7, 17);
  ctx.fillRect(x + largura - 3, y + 12, 7, 17);
  ctx.fillRect(x - 5, y + altura - 26, 8, 19);
  ctx.fillRect(x + largura - 3, y + altura - 26, 8, 19);

  // Faixa amarela nos pneus
  ctx.fillStyle = '#ffd600';
  ctx.fillRect(x - 4, y + 19, 7, 2);
  ctx.fillRect(x + largura - 3, y + 19, 7, 2);

  // Asa dianteira e traseira
  ctx.fillStyle = '#1b1e24';
  ctx.fillRect(x + 1, y, largura - 2, 9);
  ctx.fillRect(x + 3, y + altura - 9, largura - 6, 9);

  // Chassi aerodinâmico
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(x + largura / 2, y + 4);
  ctx.lineTo(x + largura - 6, y + 26);
  ctx.lineTo(x + largura - 5, y + altura - 10);
  ctx.lineTo(x + 5, y + altura - 10);
  ctx.lineTo(x + 6, y + 26);
  ctx.closePath();
  ctx.fill();

  // Detalhe central
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(x + largura / 2 - 3, y + 14, 6, altura - 26);

  // Cockpit e Capacete
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(x + largura / 2, y + altura / 2 + 2, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = ehJogador ? '#ffea00' : '#ffffff';
  ctx.beginPath();
  ctx.arc(x + largura / 2, y + altura / 2 + 2, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function desenharPista() {
  // Grama
  ctx.fillStyle = '#1b5e20';
  ctx.fillRect(0, 0, 36, canvas.height);
  ctx.fillRect(canvas.width - 36, 0, 36, canvas.height);

  // Zebras
  const hZebra = 30;
  for (let y = -hZebra * 2; y < canvas.height + hZebra * 2; y += hZebra) {
    const posY = y + (deslocamentoFaixa % (hZebra * 2));
    const idx = Math.floor(y / hZebra);
    ctx.fillStyle = idx % 2 === 0 ? '#d50000' : '#ffffff';
    ctx.fillRect(36, posY, 12, hZebra);
    ctx.fillRect(canvas.width - 48, posY, 12, hZebra);
  }

  // Linhas divisórias da pista
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let y = -60; y < canvas.height + 60; y += 60) {
    const posY = y + (deslocamentoFaixa % 60);
    ctx.fillRect(155, posY, 5, 28);
    ctx.fillRect(260, posY, 5, 28);
  }
}

function desenharBateria(b) {
  ctx.save();
  ctx.fillStyle = '#00e676';
  ctx.shadowColor = '#00e676';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.largura, b.altura, 6);
  ctx.fill();

  ctx.fillStyle = '#0d1015';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚡', b.x + b.largura / 2, b.y + 19);
  ctx.restore();
}

function colidiu(a, b) {
  const margem = 4;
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
  velocidadeBase = 5.5;
  energiaDrs = 60;
  tremorTela = 0;
  jogador.x = 190;
  rivais = [];
  baterias = [];
  particulas = [];
  telaInicio.classList.add('escondido');
  telaFim.classList.add('escondido');
  loop();
}

document.getElementById('btnIniciar').addEventListener('click', iniciarPartida);
document.getElementById('btnReiniciar').addEventListener('click', iniciarPartida);

let frames = 0;

function loop() {
  if (!jogando) return;

  frames++;
  const drsAtivo = teclas.ArrowUp && energiaDrs > 0;

  if (drsAtivo) {
    energiaDrs = Math.max(0, energiaDrs - 0.55);
    pontos += 0.25;
    criarParticula(
      jogador.x + jogador.largura / 2 + (Math.random() * 8 - 4),
      jogador.y + jogador.altura + 4,
      '#00e676',
      (Math.random() - 0.5) * 1.5,
      4,
      14
    );
  } else {
    energiaDrs = Math.min(100, energiaDrs + 0.04);
  }

  const velocidadeAtual = velocidadeBase + (drsAtivo ? 4.5 : 0);
  deslocamentoFaixa += velocidadeAtual;

  // Atualiza HUD
  elPontos.textContent = Math.floor(pontos);
  elVelocidade.textContent = `${Math.floor(190 + velocidadeAtual * 15)} km/h`;
  elDrsBarra.style.width = `${energiaDrs}%`;
  atualizarSomMotor(velocidadeBase, drsAtivo);

  ctx.save();
  if (tremorTela > 0) {
    ctx.translate((Math.random() - 0.5) * tremorTela, (Math.random() - 0.5) * tremorTela);
    tremorTela *= 0.85;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  desenharPista();

  // Movimento do jogador
  if (teclas.ArrowLeft && jogador.x > 54) jogador.x -= jogador.velLateral;
  if (teclas.ArrowRight && jogador.x < canvas.width - 54 - jogador.largura) jogador.x += jogador.velLateral;

  // Spawn de rivais
  const intervaloRival = Math.max(30, Math.floor(82 - velocidadeBase * 2.5));
  if (frames % intervaloRival === 0) {
    const posX = 56 + Math.random() * (canvas.width - 112 - 40);
    const cor = coresRivais[Math.floor(Math.random() * coresRivais.length)];
    rivais.push({ x: posX, y: -85, largura: 40, altura: 78, cor, raspao: false });
  }

  // Spawn de bateria DRS
  if (frames % 260 === 0) {
    const posX = 65 + Math.random() * (canvas.width - 130 - 26);
    baterias.push({ x: posX, y: -40, largura: 26, altura: 26 });
  }

  // Atualiza baterias
  for (let i = baterias.length - 1; i >= 0; i--) {
    const b = baterias[i];
    b.y += velocidadeAtual * 0.85;
    desenharBateria(b);

    if (colidiu(jogador, b)) {
      energiaDrs = Math.min(100, energiaDrs + 45);
      pontos += 25;
      tocarEfeito('bateria');
      baterias.splice(i, 1);
      continue;
    }
    if (b.y > canvas.height) baterias.splice(i, 1);
  }

  // Atualiza rivais
  for (let i = rivais.length - 1; i >= 0; i--) {
    const r = rivais[i];
    r.y += velocidadeAtual * 0.82;
    desenharCarroF1(r.x, r.y, r.largura, r.altura, r.cor, false, false);

    // Bônus de "passar raspando" (faíscas!)
    const distX = Math.abs((jogador.x + jogador.largura / 2) - (r.x + r.largura / 2));
    const distY = Math.abs(jogador.y - r.y);
    if (!r.raspao && distX < 54 && distY < 45) {
      r.raspao = true;
      pontos += 15;
      for (let f = 0; f < 8; f++) {
        criarParticula(
          (jogador.x + r.x) / 2 + 20,
          jogador.y + 35,
          '#ffea00',
          (Math.random() - 0.5) * 5,
          (Math.random() - 0.5) * 5,
          15
        );
      }
    }

    // Batida
    if (colidiu(jogador, r)) {
      jogando = false;
      tremorTela = 16;
      tocarEfeito('batida');
      atualizarSomMotor(0, false);

      const pontuacaoFinal = Math.floor(pontos);
      if (pontuacaoFinal > recorde) {
        recorde = pontuacaoFinal;
        elRecorde.textContent = recorde;
        localStorage.setItem('f1_turbo_recorde', recorde);
      }

      resumoFinal.textContent = `Você marcou ${pontuacaoFinal} pontos!`;
      telaFim.classList.remove('escondido');
      ctx.restore();
      return;
    }

    if (r.y > canvas.height) {
      rivais.splice(i, 1);
      pontos += 10;
      velocidadeBase += 0.12;
    }
  }

  // Desenha partículas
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

  // Desenha carro do jogador por cima
  desenharCarroF1(jogador.x, jogador.y, jogador.largura, jogador.altura, corEscolhida, true, drsAtivo);

  ctx.restore();
  requestAnimationFrame(loop);
}

// Desenha fundo inicial antes da largada
desenharPista();
desenharCarroF1(jogador.x, jogador.y, jogador.largura, jogador.altura, corEscolhida, true, false);