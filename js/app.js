(() => {
  'use strict';
  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => [...context.querySelectorAll(selector)];
  const safeStorage = {
    get(key, fallback = null) { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* El sitio sigue funcionando sin almacenamiento. */ } }
  };

  // Identifica la página actual para tecnologías de asistencia.
  const currentFile = location.pathname.split('/').pop() || 'index.html';
  $$('.site-nav a').forEach(link => {
    const target = (link.getAttribute('href') || '').split('#')[0];
    if (target === currentFile) link.setAttribute('aria-current', 'page');
  });

  // Selector de tema claro/oscuro, junto a la navegación y persistente.
  const nav = $('.site-nav');
  if (nav) {
    const themeControl = document.createElement('div');
    themeControl.className = 'theme-switcher';
    themeControl.setAttribute('role', 'group');
    themeControl.setAttribute('aria-label', 'Seleccionar apariencia');
    themeControl.innerHTML = '<button type="button" class="theme-switcher__button" data-theme="dark" aria-pressed="true">Modo oscuro</button><button type="button" class="theme-switcher__button" data-theme="light" aria-pressed="false">Modo claro</button>';
    const savedTheme = safeStorage.get('onefa-theme', 'dark');
    document.documentElement.classList.toggle('theme-light', savedTheme === 'light');
    document.documentElement.classList.toggle('theme-dark', savedTheme === 'dark');
    themeControl.querySelectorAll('button').forEach(button => {
      const active = button.dataset.theme === savedTheme;
      button.setAttribute('aria-pressed', String(active));
      button.addEventListener('click', () => {
        const theme = button.dataset.theme;
        document.documentElement.classList.toggle('theme-light', theme === 'light');
        document.documentElement.classList.toggle('theme-dark', theme === 'dark');
        themeControl.querySelectorAll('button').forEach(option => option.setAttribute('aria-pressed', String(option === button)));
        safeStorage.set('onefa-theme', theme);
      });
    });
    nav.append(themeControl);
  }

  // Botón volver arriba: aparece al desplazarse y mantiene un nombre accesible.
  const topButton = document.createElement('button');
  topButton.type = 'button';
  topButton.className = 'back-to-top';
  topButton.textContent = '↑';
  topButton.setAttribute('aria-label', 'Volver al inicio de la página');
  topButton.hidden = true;
  document.body.append(topButton);
  const updateTopButton = () => { topButton.hidden = window.scrollY < 420; };
  window.addEventListener('scroll', updateTopButton, { passive: true });
  updateTopButton();
  topButton.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }));

  // Tabla de posiciones: filtro de zona de playoffs, ordenación y favoritos en columna propia.
  const standings = $('.standings-table');
  if (standings) {
    const rows = $$('tbody tr', standings);
    const headerRow = $('thead tr', standings);
    const favoriteHeading = document.createElement('th');
    favoriteHeading.className = 'standings__cell standings__cell--heading';
    favoriteHeading.scope = 'col';
    favoriteHeading.textContent = 'Favoritos';
    headerRow.append(favoriteHeading);

    const controls = document.createElement('section');
    controls.className = 'standings-tools';
    controls.setAttribute('aria-label', 'Filtros de la tabla de posiciones');
    controls.innerHTML = '<label for="playoff-filter">Mostrar equipos</label><select id="playoff-filter"><option value="all">Todos los equipos</option><option value="playoffs">Zona de playoffs (primeros 8)</option></select><p id="standings-status" class="standings-tools__status" aria-live="polite"></p>';
    standings.parentNode.insertBefore(controls, standings);
    const playoffFilter = $('#playoff-filter', controls);
    const status = $('#standings-status', controls);
    const favorites = new Set((safeStorage.get('onefa-favorites', '') || '').split('|').filter(Boolean));
    const teamName = row => (row.cells[2]?.textContent || '').replace(/★?\s*Favorito/g, '').trim();

    rows.forEach(row => {
      const name = teamName(row);
      const cell = document.createElement('td');
      cell.className = 'standings__cell standings__cell--favorite';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'favorite-team';
      const updateButton = () => {
        const active = favorites.has(name);
        button.textContent = active ? '★' : '☆';
        button.setAttribute('aria-pressed', String(active));
        button.setAttribute('aria-label', `${active ? 'Quitar' : 'Agregar'} ${name} ${active ? 'de' : 'a'} favoritos`);
        button.title = `${active ? 'Quitar' : 'Agregar'} ${name} ${active ? 'de' : 'a'} favoritos`;
      };
      updateButton();
      button.addEventListener('click', () => {
        if (favorites.has(name)) favorites.delete(name); else favorites.add(name);
        safeStorage.set('onefa-favorites', [...favorites].join('|'));
        updateButton();
      });
      cell.append(button);
      row.append(cell);
    });

    const render = () => {
      let visible = 0;
      rows.forEach(row => {
        const position = Number.parseInt(row.cells[0]?.textContent.trim(), 10);
        const show = playoffFilter.value === 'all' || (Number.isFinite(position) && position <= 8);
        row.hidden = !show;
        if (show) visible++;
      });
      status.textContent = playoffFilter.value === 'playoffs'
        ? `${visible} equipos en zona de playoffs (primeros 8 lugares).`
        : `${visible} de ${rows.length} equipos mostrados.`;
    };
    playoffFilter.addEventListener('change', render);

    // Ordenación accesible por encabezado; no se ordenan logos ni favoritos.
    const headers = $$('thead th', standings);
    headers.forEach((th, columnIndex) => {
      if (columnIndex === 1 || columnIndex === headers.length - 1) return;
      th.tabIndex = 0;
      th.setAttribute('aria-label', `Ordenar por ${th.textContent.trim()}`);
      th.setAttribute('aria-sort', 'none');
      const sort = () => {
        const ascending = th.dataset.order !== 'asc';
        headers.forEach(h => h.setAttribute('aria-sort', 'none'));
        th.dataset.order = ascending ? 'asc' : 'desc';
        th.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
        const sorted = [...rows].sort((a, b) => {
          const av = (a.cells[columnIndex]?.textContent || '').trim();
          const bv = (b.cells[columnIndex]?.textContent || '').trim();
          const an = Number(av.replace(/[^\d.-]/g, ''));
          const bn = Number(bv.replace(/[^\d.-]/g, ''));
          const result = av && bv && Number.isFinite(an) && Number.isFinite(bn) ? an - bn : av.localeCompare(bv, 'es');
          return (ascending ? 1 : -1) * result;
        });
        const body = $('tbody', standings);
        sorted.forEach(row => body.append(row));
      };
      th.addEventListener('click', sort);
      th.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); sort(); }
      });
    });
    render();
  }

  // Formulario: validación nativa y confirmación honesta (no existe servidor de envío).
  const form = $('.subscription__form');
  if (form) {
    let feedback = $('#subscription-feedback');
    if (!feedback) {
      feedback = document.createElement('p');
      feedback.id = 'subscription-feedback';
      feedback.className = 'form-feedback';
      feedback.setAttribute('role', 'status');
      feedback.setAttribute('aria-live', 'polite');
      form.append(feedback);
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      feedback.textContent = '¡Gracias! El formulario está completo. Esta versión de demostración no envía ni almacena tus datos; necesita un servicio de suscripción para activar los envíos.';
      feedback.classList.add('form-feedback--visible');
    });
  }

  // Filtro rápido de tarjetas de highlights si existen varias.
  const cards = $$('.highlight-card');
  if (cards.length > 1) {
    const section = cards[0].parentElement;
    const filter = document.createElement('label');
    filter.className = 'highlight-filter';
    filter.innerHTML = 'Filtrar contenido <input type="search" placeholder="Buscar en los highlights" aria-label="Buscar en los highlights">';
    section.insertBefore(filter, cards[0]);
    const input = $('input', filter);
    input.addEventListener('input', () => {
      const term = input.value.trim().toLocaleLowerCase('es');
      let count = 0;
      cards.forEach(card => { const show = card.textContent.toLocaleLowerCase('es').includes(term); card.hidden = !show; if (show) count++; });
      filter.setAttribute('data-results', `${count} resultados`);
    });
  }
})();
