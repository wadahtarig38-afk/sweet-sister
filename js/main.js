'use strict';

(() => {
  const canvas = document.getElementById('stage');
  const controls = document.getElementById('controls');
  const message = document.getElementById('message');
  const pauseBtn = document.getElementById('btn-pause');
  const fileInput = document.getElementById('file');
  const scenes = new SceneManager(canvas);
  const processor = new ImageProcessor();
  let paused = false, last = 0, idleTimer = 0;

  const small = Math.min(screen.width, screen.height) < 700;
  const budget = small ? 13000 : 20000;             // number of petals in the portrait

  function resize() {
    scenes.resize(innerWidth, innerHeight, Math.min(window.devicePixelRatio || 1, 2));
    scenes.draw();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (!paused) { scenes.update(dt); scenes.draw(); }
    requestAnimationFrame(frame);
  }

  function say(text) { message.textContent = text; message.hidden = !text; }

  async function usePhoto(src) {
    try {
      const img = await ImageProcessor.load(src);
      scenes.setImage(processor.process(img, budget));
      setPaused(false);
      say('');
    } catch (err) {
      say('Could not read that picture. Press ✿ and choose a JPG or PNG.');
      console.error(err);
    }
  }

  function setPaused(value) {
    paused = value;
    pauseBtn.innerHTML = paused ? '▶ <span>Resume</span>' : '❚❚ <span>Pause</span>';
  }

  function fullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      const request = el.requestFullscreen || el.webkitRequestFullscreen;
      if (request) request.call(el); else say('This browser does not support fullscreen.');
    }
  }

  function wake() {
    controls.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => controls.classList.add('idle'), 3000);
  }

  const replay = () => { scenes.reset(); setPaused(false); };
  document.getElementById('btn-replay').onclick = replay;
  pauseBtn.onclick = () => setPaused(!paused);
  document.getElementById('btn-full').onclick = fullscreen;
  document.getElementById('btn-photo').onclick = () => fileInput.click();
  fileInput.onchange = () => {
    const file = fileInput.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    usePhoto(url).finally(() => { URL.revokeObjectURL(url); fileInput.value = ''; });
  };
  addEventListener('keydown', e => {
    if (e.code === 'Space') { e.preventDefault(); setPaused(!paused); }
    if (e.key === 'r') replay();
    if (e.key === 'f') fullscreen();
  });
  addEventListener('pointermove', wake);
  addEventListener('pointerdown', wake);
  addEventListener('resize', resize);

  resize();
  wake();
  usePhoto(window.SAKURA_PHOTO || 'assets/photo.jpg');
  requestAnimationFrame(frame);
  window.sakura = { scenes };                        // handy for debugging in the console
})();
