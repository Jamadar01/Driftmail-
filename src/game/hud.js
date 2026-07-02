export class Hud {
  constructor() {
    this.scoreEl = document.getElementById('score');
    this.waveLabelEl = document.getElementById('wave-label');
    this.heartsEl = document.getElementById('hearts');
    this.bannerEl = document.getElementById('wave-banner');
    this.crosshairEl = document.getElementById('crosshair');
    this.vignetteEl = document.getElementById('vignette');
    this.hintEl = document.getElementById('hint');
    this.gameOverEl = document.getElementById('gameover');
    this.finalScoreEl = document.getElementById('final-score');
    this.bannerTimeout = null;
  }

  setScore(score) {
    this.scoreEl.textContent = score;
  }

  setWave(wave) {
    this.waveLabelEl.textContent = wave > 0 ? `wave ${wave}` : '';
  }

  setHearts(hp, maxHp) {
    this.heartsEl.innerHTML =
      '♥'.repeat(hp) + `<span class="lost">${'♥'.repeat(Math.max(0, maxHp - hp))}</span>`;
  }

  banner(text, duration = 1.6) {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add('show');
    clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => this.bannerEl.classList.remove('show'), duration * 1000);
  }

  setAiming(locked) {
    this.crosshairEl.style.opacity = locked ? '1' : '0';
    if (locked) this.hintEl.style.display = 'none';
  }

  flashVignette() {
    this.vignetteEl.style.transition = 'none';
    this.vignetteEl.style.opacity = '1';
    // Force the style flush, then fade out.
    void this.vignetteEl.offsetWidth;
    this.vignetteEl.style.transition = 'opacity 0.45s';
    this.vignetteEl.style.opacity = '0';
  }

  showGameOver(score, onRestart) {
    this.finalScoreEl.textContent = `score: ${score}`;
    this.gameOverEl.style.display = 'block';
    this.gameOverEl.addEventListener('click', onRestart, { once: true });
  }

  hideGameOver() {
    this.gameOverEl.style.display = 'none';
  }
}
