const defaultOptions = {
  offset: 0,
  easing: 'smooth',
};

export const enableAnchorSmoothScroll = (options = {}) => {
  if (typeof document === 'undefined') return () => {};

  const { offset, easing } = { ...defaultOptions, ...options };

  const handler = (event) => {
    const anchor = event.currentTarget;
    const hash = anchor.getAttribute('href');
    if (!hash || !hash.startsWith('#')) return;

    const target = document.querySelector(hash);
    if (!target) return;

    event.preventDefault();
    const top = target.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({
      top,
      behavior: easing === 'smooth' ? 'smooth' : 'auto',
    });
    window.history.replaceState(null, '', hash);
  };

  const anchors = Array.from(document.querySelectorAll('a[href^="#"]'));
  anchors.forEach((anchor) => anchor.addEventListener('click', handler));

  return () => {
    anchors.forEach((anchor) => anchor.removeEventListener('click', handler));
  };
};

export default enableAnchorSmoothScroll;
