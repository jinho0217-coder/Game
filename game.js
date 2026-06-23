'use strict';

const CHOICES = {
  rock:     { emoji: '✊', label: '바위' },
  scissors: { emoji: '✌️', label: '가위' },
  paper:    { emoji: '🖐️', label: '보' },
};

// rock > scissors, scissors > paper, paper > rock
const BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };

const RESULT_TEXT = { win: '승리!', draw: '무승부', lose: '패배...' };

let wins = 0, draws = 0, losses = 0;

const playerEl   = document.getElementById('player-choice');
const computerEl = document.getElementById('computer-choice');
const resultEl   = document.getElementById('result-banner');
const winsEl     = document.getElementById('wins');
const drawsEl    = document.getElementById('draws');
const lossesEl   = document.getElementById('losses');

function randomChoice() {
  const keys = Object.keys(CHOICES);
  return keys[Math.floor(Math.random() * keys.length)];
}

function getOutcome(player, computer) {
  if (player === computer) return 'draw';
  return BEATS[player] === computer ? 'win' : 'lose';
}

function animateChoice(el, emoji) {
  el.classList.remove('reveal', 'thinking');
  void el.offsetWidth;
  el.textContent = emoji;
  el.classList.add('reveal');
}

function play(playerChoice) {
  const computerChoice = randomChoice();
  const outcome = getOutcome(playerChoice, computerChoice);

  playerEl.classList.remove('reveal');
  computerEl.classList.remove('reveal', 'thinking');
  resultEl.classList.add('hidden');
  resultEl.className = 'result-banner hidden';

  computerEl.textContent = '🤔';
  computerEl.classList.add('thinking');

  setTimeout(() => {
    animateChoice(playerEl, CHOICES[playerChoice].emoji);
    animateChoice(computerEl, CHOICES[computerChoice].emoji);

    if (outcome === 'win') wins++;
    else if (outcome === 'draw') draws++;
    else losses++;

    winsEl.textContent   = wins;
    drawsEl.textContent  = draws;
    lossesEl.textContent = losses;

    resultEl.textContent = RESULT_TEXT[outcome];
    resultEl.className = `result-banner ${outcome}`;
  }, 400);
}

function reset() {
  wins = draws = losses = 0;
  winsEl.textContent   = 0;
  drawsEl.textContent  = 0;
  lossesEl.textContent = 0;
  playerEl.textContent   = '❓';
  computerEl.textContent = '❓';
  playerEl.classList.remove('reveal', 'thinking');
  computerEl.classList.remove('reveal', 'thinking');
  resultEl.className = 'result-banner hidden';
}

document.querySelectorAll('.choice-btn').forEach(btn => {
  btn.addEventListener('click', () => play(btn.dataset.choice));
});

document.getElementById('reset-btn').addEventListener('click', reset);
