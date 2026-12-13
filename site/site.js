// The hero film: a Pause/Play button (it loops for more than five seconds), and no autoplay for
// people who asked their system for reduced motion.
(() => {
  const film = document.getElementById('film');
  const toggle = document.getElementById('film-toggle');
  if (!film || !toggle) return;
  const show = () => (toggle.textContent = film.paused ? 'Play' : 'Pause');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    film.removeAttribute('autoplay');
    film.pause();
  }
  toggle.addEventListener('click', () => (film.paused ? film.play() : film.pause()));
  film.addEventListener('play', show);
  film.addEventListener('pause', show);
  show();
})();
