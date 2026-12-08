/**
 * Shared UI Motion & Toast Helpers (zero inline styles, CSP-safe).
 * Respects prefers-reduced-motion and preserves exact final DOM text for AT.
 */

const previousKpiValues = new Map();
let activeToastTimer = null;

/** Check whether user prefers reduced motion. */
export function prefersReducedMotion() {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

/**
 * Animate numeric KPI values from previous to new target over ~400ms using
 * CSS `::before { content: attr(data-display) }` so actual DOM text stays
 * immediately equal to the final value for assistive tech and tests.
 */
export function animateKpiCounts(container, scopePrefix = 'kpi') {
  if (!container) return;
  const kpiEls = Array.from(container.querySelectorAll('.kpi-value'));
  const reduced = prefersReducedMotion();

  kpiEls.forEach((el, idx) => {
    const finalText = (el.textContent || '').trim();
    const match = finalText.match(/^(-?\d+(?:\.\d+)?)(.*)$/);
    if (!match) return;

    const targetNum = Number(match[1]);
    const suffix = match[2] || '';
    const key = `${scopePrefix}:${el.dataset.kpiKey || idx}`;
    const prevNum = previousKpiValues.has(key) ? previousKpiValues.get(key) : 0;
    previousKpiValues.set(key, targetNum);

    if (reduced || prevNum === targetNum || !Number.isFinite(targetNum)) {
      el.classList.remove('is-counting');
      el.removeAttribute('data-display');
      return;
    }

    const decimals = (match[1].split('.')[1] || '').length;
    const duration = 400;
    const startTime = performance.now();
    el.setAttribute('data-display', `${prevNum.toFixed(decimals)}${suffix}`);
    el.classList.add('is-counting');

    const step = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = prevNum + (targetNum - prevNum) * eased;
      el.setAttribute('data-display', `${current.toFixed(decimals)}${suffix}`);

      if (t < 1 && el.isConnected) {
        requestAnimationFrame(step);
      } else {
        el.classList.remove('is-counting');
        el.removeAttribute('data-display');
      }
    };

    requestAnimationFrame(step);
  });
}

/**
 * Show a dismissible toast notification in #toast-region (auto-dismisses after 3s).
 */
export function showToast(message) {
  const region = typeof document !== 'undefined' ? document.getElementById('toast-region') : null;
  if (!region || !message) return;

  if (activeToastTimer) {
    clearTimeout(activeToastTimer);
    activeToastTimer = null;
  }

  region.innerHTML = '';

  const toast = document.createElement('div');
  toast.className = 'toast is-toast-entering';
  toast.setAttribute('role', 'status');

  const textSpan = document.createElement('span');
  textSpan.className = 'toast-text';
  textSpan.textContent = String(message);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.textContent = 'Dismiss';

  const dismiss = () => {
    if (activeToastTimer) {
      clearTimeout(activeToastTimer);
      activeToastTimer = null;
    }
    if (!toast.isConnected) return;
    if (prefersReducedMotion()) {
      toast.remove();
      return;
    }
    toast.classList.remove('is-toast-entering');
    toast.classList.add('is-toast-leaving');
    setTimeout(() => toast.remove(), 220);
  };

  closeBtn.addEventListener('click', dismiss);
  toast.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') dismiss();
  });

  toast.appendChild(textSpan);
  toast.appendChild(closeBtn);
  region.appendChild(toast);

  activeToastTimer = setTimeout(dismiss, 3000);
}
