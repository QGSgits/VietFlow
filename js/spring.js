(function initAppSpring(global) {
  const springAnimations = new WeakMap();
  const modalSpringMap = new WeakMap();

  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function createSpringRunner({
    initialScale = 0,
    stiffness = 0.12,
    damping = 0.72,
    squeeze = 1.3,
    speed = 0.15,
    onFrame,
    onSettle
  }) {
    const popScale = { val: initialScale, target: initialScale, v: 0 };
    const popStretch = { val: 1, v: 0 };
    let rafId = null;

    const step = () => {
      popScale.v = (popScale.v + (popScale.target - popScale.val) * speed) * damping;
      popScale.val += popScale.v;

      popStretch.v = (popStretch.v + (1 - popStretch.val) * stiffness) * damping;
      popStretch.val += popStretch.v;

      const baseScale = Math.max(0, popScale.val);
      const stretch = popStretch.val;
      const sX = baseScale * (1 / (1 + (stretch - 1) * squeeze));
      const sY = baseScale * (1 + (stretch - 1) * squeeze);

      onFrame({ baseScale, sX, sY, target: popScale.target });

      const settled =
        Math.abs(popScale.target - popScale.val) < 0.0015 &&
        Math.abs(popScale.v) < 0.0015 &&
        Math.abs(1 - popStretch.val) < 0.0015 &&
        Math.abs(popStretch.v) < 0.0015;

      if (settled) {
        rafId = null;
        if (onSettle) onSettle({ target: popScale.target });
        return;
      }

      rafId = requestAnimationFrame(step);
    };

    return {
      launch({ target, burst = 1.6, startScale = null }) {
        if (startScale !== null) {
          popScale.val = startScale;
          popScale.v = 0;
        }
        popScale.target = target;
        popStretch.val = burst;
        popStretch.v = 0;
        if (!rafId) {
          rafId = requestAnimationFrame(step);
        }
      },
      stop() {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
    };
  }

  function triggerElasticBounce(targetEl, { burst = 1.24, stiffness = 0.14, damping = 0.72, squeeze = 1.2 } = {}) {
    if (!targetEl || prefersReducedMotion()) return;

    const prevRunner = springAnimations.get(targetEl);
    if (prevRunner) prevRunner.stop();

    targetEl.classList.remove('is-pressing', 'is-bouncing');

    const runner = createSpringRunner({
      initialScale: 0.92,
      stiffness,
      damping,
      squeeze,
      speed: 0.22,
      onFrame: ({ sX, sY }) => {
        targetEl.style.transform = `scale(${sX.toFixed(4)}, ${sY.toFixed(4)})`;
      },
      onSettle: () => {
        targetEl.style.transform = '';
        springAnimations.delete(targetEl);
      }
    });

    springAnimations.set(targetEl, runner);
    runner.launch({ target: 1, burst, startScale: 0.92 });
  }

  function syncLiquidIndicator(container, activeSelector, { animate = true } = {}) {
    if (!container) return;
    let indicator = container.querySelector(':scope > .liquid-indicator');
    if (!indicator) {
      indicator = document.createElement('span');
      indicator.className = 'liquid-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      container.prepend(indicator);
    }

    const activeEl = container.querySelector(activeSelector);
    if (!activeEl) {
      indicator.style.opacity = '0';
      return;
    }

    requestAnimationFrame(() => {
      const x = activeEl.offsetLeft;
      const y = activeEl.offsetTop;
      const w = activeEl.offsetWidth;
      const h = activeEl.offsetHeight;

      if (!animate) {
        const prevTransition = indicator.style.transition;
        indicator.style.transition = 'none';
        indicator.style.width = `${w}px`;
        indicator.style.height = `${h}px`;
        indicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        indicator.style.opacity = '1';
        void indicator.offsetWidth;
        indicator.style.transition = prevTransition;
        return;
      }

      indicator.classList.remove('is-morphing');
      void indicator.offsetWidth;
      indicator.classList.add('is-morphing');
      indicator.style.width = `${w}px`;
      indicator.style.height = `${h}px`;
      indicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      indicator.style.opacity = '1';
    });
  }

  function bindNavHoverGlide(container, itemSelector, activeSelector) {
    if (!container) return;

    const ensureHoverPill = () => {
      let hoverPill = container.querySelector(':scope > .liquid-hover-indicator');
      if (!hoverPill) {
        hoverPill = document.createElement('span');
        hoverPill.className = 'liquid-hover-indicator';
        hoverPill.setAttribute('aria-hidden', 'true');
        container.prepend(hoverPill);
      }
      return hoverPill;
    };

    const moveHoverPill = (targetEl, visible) => {
      if (!targetEl) return;
      const hoverPill = ensureHoverPill();
      requestAnimationFrame(() => {
        hoverPill.style.width = `${targetEl.offsetWidth}px`;
        hoverPill.style.height = `${targetEl.offsetHeight}px`;
        hoverPill.style.transform = `translate3d(${targetEl.offsetLeft}px, ${targetEl.offsetTop}px, 0)`;
        hoverPill.style.opacity = visible ? '1' : '0';
      });
    };

    container.addEventListener('mouseover', (e) => {
      const item = e.target.closest(itemSelector);
      if (!item || !container.contains(item)) return;
      moveHoverPill(item, !item.classList.contains('active'));
    });

    container.addEventListener('mouseleave', () => {
      const activeEl = container.querySelector(activeSelector);
      if (activeEl) {
        moveHoverPill(activeEl, false);
      } else {
        const hoverPill = container.querySelector(':scope > .liquid-hover-indicator');
        if (hoverPill) hoverPill.style.opacity = '0';
      }
    });
  }

  function attachElasticMenu({ trigger, popup, centerX = true, direction = 'down', travel = 26, onSelect }) {
    if (!trigger || !popup) return null;

    let isOpen = false;
    const prefix = centerX ? 'translateX(-50%) ' : '';
    const runner = createSpringRunner({
      initialScale: 0,
      stiffness: 0.12,
      damping: 0.72,
      squeeze: 1.3,
      speed: 0.15,
      onFrame: ({ baseScale, sX, sY }) => {
        const signedTravel = direction === 'up' ? travel : -travel;
        const yOffset = (1 - baseScale) * signedTravel;
        popup.style.transform = `${prefix}scale(${sX.toFixed(4)}, ${sY.toFixed(4)}) translateY(${yOffset.toFixed(2)}px)`;
      }
    });

    const setOpen = (nextOpen) => {
      if (isOpen === nextOpen) return;
      isOpen = nextOpen;
      trigger.classList.toggle('active', isOpen);
      trigger.setAttribute('aria-expanded', String(isOpen));
      popup.classList.toggle('active', isOpen);
      popup.setAttribute('aria-hidden', String(!isOpen));

      if (prefersReducedMotion()) {
        popup.style.transform = `${prefix}scale(${isOpen ? 1 : 0})`;
        return;
      }

      runner.launch({ target: isOpen ? 1 : 0, burst: isOpen ? 1.6 : 0.85 });
    };

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!isOpen);
    });

    if (onSelect) {
      popup.addEventListener('click', (e) => {
        const item = e.target.closest('.elastic-menu-item');
        if (!item) return;
        e.stopPropagation();
        popup.querySelectorAll('.elastic-menu-item').forEach((elItem) => {
          const selected = elItem === item;
          elItem.classList.toggle('active', selected);
          elItem.setAttribute('aria-selected', String(selected));
        });
        onSelect(item.dataset.value, item.dataset.label || item.textContent.trim());
        setOpen(false);
        triggerElasticBounce(trigger, { burst: 1.28 });
      });
    }

    global.addEventListener('click', (e) => {
      if (isOpen && !popup.contains(e.target) && !trigger.contains(e.target)) {
        setOpen(false);
      }
    });

    global.addEventListener('keydown', (e) => {
      if (isOpen && e.key === 'Escape') {
        setOpen(false);
        trigger.focus();
      }
    });

    return { setOpen, isOpen: () => isOpen };
  }

  function animateModalWithSpring(modalEl, isOpen) {
    if (!modalEl) return;
    const card = modalEl.querySelector('.modal-card');
    if (!card) {
      modalEl.classList.toggle('hidden', !isOpen);
      return;
    }

    if (prefersReducedMotion()) {
      modalEl.style.opacity = isOpen ? '1' : '0';
      card.style.transform = isOpen ? 'scale(1)' : 'scale(0.92)';
      modalEl.classList.toggle('hidden', !isOpen);
      return;
    }

    if (isOpen) {
      modalEl.classList.remove('hidden');
    }

    let runner = modalSpringMap.get(modalEl);
    if (!runner) {
      runner = createSpringRunner({
        initialScale: isOpen ? 0 : 1,
        stiffness: 0.12,
        damping: 0.72,
        squeeze: 1.25,
        speed: 0.16,
        onFrame: ({ baseScale, sX, sY }) => {
          const yOffset = (1 - baseScale) * 36;
          modalEl.style.opacity = String(Math.min(1, Math.max(0, baseScale)));
          card.style.transform = `scale(${sX.toFixed(4)}, ${sY.toFixed(4)}) translateY(${yOffset.toFixed(2)}px)`;
        },
        onSettle: ({ target }) => {
          if (target === 0) {
            modalEl.classList.add('hidden');
          } else {
            modalEl.style.opacity = '1';
            card.style.transform = 'scale(1)';
          }
        }
      });
      modalSpringMap.set(modalEl, runner);
    }

    runner.launch({ target: isOpen ? 1 : 0, burst: isOpen ? 1.48 : 0.86 });
  }

  function openModalWithSpring(modalEl) {
    animateModalWithSpring(modalEl, true);
  }

  function closeModalWithSpring(modalEl) {
    if (!modalEl || modalEl.classList.contains('hidden')) return;
    animateModalWithSpring(modalEl, false);
  }

  global.AppSpring = {
    createSpringRunner,
    triggerElasticBounce,
    syncLiquidIndicator,
    bindNavHoverGlide,
    attachElasticMenu,
    openModalWithSpring,
    closeModalWithSpring
  };
})(window);
