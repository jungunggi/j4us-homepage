/* ========================================
   J4US SOLUTION - Main JavaScript
   ======================================== */

(function () {
  'use strict';

  /* ── DOM Selectors ── */
  const header      = document.getElementById('header');
  const hamburger   = document.getElementById('hamburger');
  const navMenu     = document.getElementById('navMenu');
  const backToTop   = document.getElementById('backToTop');
  const contactForm = document.getElementById('contactForm');
  const formSuccess = document.getElementById('formSuccess');

  /* ─────────────────────────────────────────
     HEADER – Scroll State
  ───────────────────────────────────────── */
  let lastScrollY = 0;
  function handleScroll() {
    const y = window.scrollY;
    if (y > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
    // Back to Top
    if (y > 400) {
      backToTop.classList.add('show');
    } else {
      backToTop.classList.remove('show');
    }
    lastScrollY = y;
  }
  window.addEventListener('scroll', handleScroll, { passive: true });

  /* ─────────────────────────────────────────
     HAMBURGER MENU
  ───────────────────────────────────────── */
  hamburger.addEventListener('click', () => {
    const isOpen = navMenu.classList.toggle('open');
    hamburger.classList.toggle('active', isOpen);
    hamburger.setAttribute('aria-label', isOpen ? '메뉴 닫기' : '메뉴 열기');
    hamburger.setAttribute('aria-expanded', String(isOpen));
    document.body.style.overflow = isOpen ? 'hidden' : '';
  });

  // Close on nav link click
  navMenu.querySelectorAll('.nav__link').forEach(link => {
    link.addEventListener('click', () => {
      navMenu.classList.remove('open');
      hamburger.classList.remove('active');
      hamburger.setAttribute('aria-expanded', 'false');
      hamburger.setAttribute('aria-label', '메뉴 열기');
      document.body.style.overflow = '';
    });
  });

  /* ─────────────────────────────────────────
     SMOOTH ANCHOR SCROLL (with header offset)
  ───────────────────────────────────────── */
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', e => {
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
      if (!target) return;
      e.preventDefault();
      const headerH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h'));
      const top = target.getBoundingClientRect().top + window.scrollY - headerH;
      window.scrollTo({ top, behavior: 'smooth' });
    });
  });

  /* ─────────────────────────────────────────
     BACK TO TOP
  ───────────────────────────────────────── */
  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ─────────────────────────────────────────
     SCROLL REVEAL (IntersectionObserver)
  ───────────────────────────────────────── */
  const revealObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el    = entry.target;
        const delay = parseInt(el.dataset.delay || 0);
        setTimeout(() => el.classList.add('visible'), delay);
        revealObserver.unobserve(el);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -60px 0px' }
  );
  document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

  /* ─────────────────────────────────────────
     HERO COUNTER ANIMATION
  ───────────────────────────────────────── */
  function animateCount(el) {
    const target  = parseInt(el.dataset.count);
    const dur     = 2000;
    const step    = 16;
    const inc     = target / (dur / step);
    let current   = 0;
    const timer   = setInterval(() => {
      current += inc;
      if (current >= target) {
        el.textContent = target;
        clearInterval(timer);
      } else {
        el.textContent = Math.floor(current);
      }
    }, step);
  }

  const statsObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.querySelectorAll('.stat__num').forEach(animateCount);
        statsObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.5 }
  );
  const heroStats = document.querySelector('.hero__stats');
  if (heroStats) statsObserver.observe(heroStats);

  /* ─────────────────────────────────────────
     HERO PARTICLE DOTS
  ───────────────────────────────────────── */
  function createParticles() {
    const container = document.getElementById('particles');
    if (!container) return;
    const count = 40;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      const size   = Math.random() * 3 + 1;
      const x      = Math.random() * 100;
      const y      = Math.random() * 100;
      const dur    = Math.random() * 15 + 8;
      const delay  = Math.random() * 5;
      const opacity = Math.random() * 0.35 + 0.05;
      p.style.cssText = `
        position:absolute;
        width:${size}px;height:${size}px;
        left:${x}%;top:${y}%;
        border-radius:50%;
        background:rgba(0,102,255,${opacity});
        animation:particleFloat ${dur}s ${delay}s ease-in-out infinite;
      `;
      container.appendChild(p);
    }
    // Inject keyframes if not already present
    if (!document.getElementById('particle-styles')) {
      const style = document.createElement('style');
      style.id = 'particle-styles';
      style.textContent = `
        @keyframes particleFloat {
          0%,100%{transform:translateY(0) scale(1);opacity:var(--op,0.15);}
          33%{transform:translateY(-30px) scale(1.2);opacity:calc(var(--op,0.15)*2);}
          66%{transform:translateY(20px) translateX(10px) scale(0.9);}
        }
      `;
      document.head.appendChild(style);
    }
  }
  createParticles();

  /* ─────────────────────────────────────────
     ACTIVE NAV LINK ON SCROLL
  ───────────────────────────────────────── */
  const sections   = document.querySelectorAll('section[id]');
  const navLinks   = document.querySelectorAll('.nav__link[href^="#"]');

  const sectionObs = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          navLinks.forEach(link => link.classList.remove('active'));
          const active = document.querySelector(`.nav__link[href="#${entry.target.id}"]`);
          if (active) active.classList.add('active');
        }
      });
    },
    { threshold: 0.4 }
  );
  sections.forEach(s => sectionObs.observe(s));

  // Add active nav style
  const navStyle = document.createElement('style');
  navStyle.textContent = `.nav__link.active{color:#fff!important;background:rgba(255,255,255,.1);}`;
  document.head.appendChild(navStyle);

  /* ─────────────────────────────────────────
     CONTACT FORM → same-origin Node API → js/mail.js
  ───────────────────────────────────────── */
  if (contactForm) {
    let isSubmitting = false;
    let successTimer;
    const btn = contactForm.querySelector('[type="submit"]');
    const originalButtonHTML = btn.innerHTML;
    const valueOf = name => String(contactForm.elements.namedItem(name)?.value || '').trim();
    const errorBox = document.createElement('p');
    errorBox.setAttribute('role', 'alert');
    errorBox.style.cssText = 'display:none;margin-top:16px;font-size:14px;line-height:1.8;color:#b42318;';
    contactForm.appendChild(errorBox);
    if (formSuccess) {
      formSuccess.setAttribute('role', 'status');
      formSuccess.setAttribute('aria-live', 'polite');
    }

    contactForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (isSubmitting || !contactForm.reportValidity()) return;
      if (window.location.protocol === 'file:') {
        errorBox.textContent = '문의 전송은 홈페이지 서버에서만 사용할 수 있습니다.';
        errorBox.style.display = 'block';
        return;
      }
      clearTimeout(successTimer);
      errorBox.style.display = 'none';
      formSuccess?.classList.remove('show');
      isSubmitting = true;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.innerHTML = '<span>문의 접수 중...</span>';
      const payload = {
        name: valueOf('name'),
        company: valueOf('company'),
        tel: valueOf('tel'),
        email: valueOf('email'),
        service: valueOf('service'),
        message: valueOf('message'),
        agree: Boolean(contactForm.elements.namedItem('agree')?.checked)
      };

      try {
        // One request only. No external mail SDK or automatic retry after uncertain delivery.
        const response = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || data.success !== true) {
          const message = data && typeof data.message === 'string'
            ? data.message
            : '문의 접수 상태를 확인하지 못했습니다. 중복 제출 전에 대표 연락처로 확인해 주세요.';
          throw new Error(message);
        }
        if (formSuccess) {
          const messageEl = formSuccess.querySelector('p');
          if (messageEl) messageEl.textContent = data.message || '문의가 접수되었습니다. 담당자가 확인 후 연락드리겠습니다.';
          formSuccess.classList.add('show');
        }
        contactForm.reset();
        btn.style.display = 'none';
        successTimer = setTimeout(() => {
          btn.style.display = '';
          formSuccess?.classList.remove('show');
        }, 8000);
      } catch (error) {
        // Keep form values on error. A network failure can occur after server acceptance.
        errorBox.textContent = error instanceof TypeError
          ? '네트워크 연결로 접수 결과를 확인하지 못했습니다. 중복 제출 전에 대표 연락처로 확인해 주세요.'
          : (error.message || '문의 접수 상태를 확인하지 못했습니다. 대표 연락처로 확인해 주세요.');
        errorBox.style.display = 'block';
      } finally {
        isSubmitting = false;
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.innerHTML = originalButtonHTML;
      }
    });
  }

  // Solution detail CTAs preselect the existing contact form; no automatic submission.
  const requestedService = new URLSearchParams(window.location.search).get('service');
  const serviceSelect = document.getElementById('service');
  const serviceAliases = { gstarcad: 'cad' };
  const selectedService = serviceAliases[requestedService] || requestedService;
  if (serviceSelect && selectedService && Array.from(serviceSelect.options).some(option => option.value === selectedService)) {
    serviceSelect.value = selectedService;
  }
  hamburger.setAttribute('aria-controls', 'navMenu');
  hamburger.setAttribute('aria-expanded', 'false');
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const wasOpen = navMenu.classList.contains('open');
    navMenu.classList.remove('open');
    hamburger.classList.remove('active');
    hamburger.setAttribute('aria-expanded', 'false');
    hamburger.setAttribute('aria-label', '메뉴 열기');
    document.body.style.overflow = '';
    if (wasOpen) hamburger.focus();
  });

  /* ─────────────────────────────────────────
     INPUT FLOAT LABEL EFFECT
  ───────────────────────────────────────── */
  document.querySelectorAll('.form__group input, .form__group textarea, .form__group select')
    .forEach(el => {
      el.addEventListener('focus', () => el.closest('.form__group')?.classList.add('focused'));
      el.addEventListener('blur',  () => el.closest('.form__group')?.classList.remove('focused'));
    });

  /* ─────────────────────────────────────────
     INDUSTRY ITEMS HOVER (already CSS – 
     this adds tilt micro-interaction)
  ───────────────────────────────────────── */
  document.querySelectorAll('.industry__item').forEach(item => {
    item.addEventListener('mousemove', e => {
      const rect = item.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width - 0.5) * 10;
      const y = ((e.clientY - rect.top) / rect.height - 0.5) * -10;
      item.style.transform = `translateY(-3px) rotateX(${y}deg) rotateY(${x}deg)`;
    });
    item.addEventListener('mouseleave', () => {
      item.style.transform = '';
    });
  });

  /* ─────────────────────────────────────────
     SERVICE CARD 3D TILT
  ───────────────────────────────────────── */
  document.querySelectorAll('.service__card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const rect = card.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
      const y = ((e.clientY - rect.top) / rect.height - 0.5) * -8;
      card.style.transform = `translateY(-6px) rotateX(${y}deg) rotateY(${x}deg)`;
      card.style.perspective = '1000px';
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });

})();
