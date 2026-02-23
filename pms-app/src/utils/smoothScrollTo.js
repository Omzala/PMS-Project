const defaultConfig = {
  easing: 'smooth',
  updateHash: false,
  offset: 0,
};

const resolveTarget = (target) => {
  if (typeof target === 'string') {
    if (target.startsWith('#')) {
      return document.querySelector(target);
    }
    return document.getElementById(target);
  }
  return target;
};

export const smoothScrollTo = (target, config = {}) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const element = resolveTarget(target);
  if (!element) return;

  const { easing, updateHash, offset } = { ...defaultConfig, ...config };
  const top = element.getBoundingClientRect().top + window.scrollY - offset;

  window.scrollTo({
    top,
    behavior: easing === 'smooth' ? 'smooth' : 'auto',
  });

  if (updateHash) {
    const hash = element.id ? `#${element.id}` : '';
    if (hash) {
      window.history.replaceState(null, '', hash);
    }
  }
};

export default smoothScrollTo;
