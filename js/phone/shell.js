/* ==========================================================================
   MOTION PHONE SHELL — tabs, pushed screens, back button, status bar, start-up.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { UI, Store, P, PhoneScreens, PhoneMe, PhoneTasks } = M;
  const { icon } = UI;
  const Cap = window.Capacitor;
  const StatusBar = Cap && Cap.isNativePlatform && Cap.isNativePlatform() ? Cap.Plugins.StatusBar : null;

  const TABS = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'tasks', label: 'Tasks', icon: 'list-check' },
    { id: 'new' },
    { id: 'stats', label: 'Stats', icon: 'chart-dots-3' },
    { id: 'me', label: 'You', icon: 'user-circle' }
  ];
  const screens = { home: PhoneScreens.home, tasks: PhoneScreens.tasks, stats: PhoneScreens.stats, me: PhoneMe.me };
  const sections = {};
  const stale = new Set();
  const stack = [];
  const pushed = {};
  let current = 'home';

  const $ = sel => document.querySelector(sel);

  function renderNav() {
    $('.p-nav').innerHTML = TABS.map(t => t.id === 'new'
      ? `<button class="p-fab" data-tab="new" aria-label="New task">${icon('plus')}</button>`
      : `<button class="${current === t.id ? 'on' : ''}" data-tab="${t.id}">${icon(t.icon)}<span>${t.label}</span></button>`).join('');
  }

  function renderScreen(id) {
    screens[id].render();
    stale.delete(id);
  }

  function renderAll() {
    renderScreen(current);
    Object.keys(screens).forEach(id => { if (id !== current) stale.add(id); });
    if (stack.length) stack[stack.length - 1].screen.render();
  }

  function tab(id) {
    if (id === 'new') { P.haptic.tap(); PhoneTasks.openEditor(); return; }
    while (stack.length) popScreen();
    if (id === current) { sections[id].scrollTo({ top: 0, behavior: 'smooth' }); return; }
    P.haptic.tap();
    current = id;
    Object.keys(sections).forEach(k => sections[k].classList.toggle('on', k === id));
    if (stale.has(id)) renderScreen(id);
    renderNav();
  }

  // Pushed screens are built once and reused, so their listeners aren't duplicated
  function push(name) {
    const screen = PhoneMe.screens[name];
    let el = pushed[name];
    if (!el) {
      el = document.createElement('div');
      el.className = 'p-stack-screen';
      screen.init(el);
      el.addEventListener('click', e => { if (e.target.closest('[data-back]')) back(); });
      pushed[name] = el;
    }
    el.classList.remove('out');
    el.scrollTop = 0;
    $('.p-app').appendChild(el);
    screen.render();
    stack.push({ name, el, screen });
    P.haptic.tap();
  }

  function popScreen() {
    const top = stack.pop();
    if (!top) return;
    top.el.classList.add('out');
    setTimeout(() => { if (top.el.classList.contains('out')) top.el.remove(); }, 200);
  }

  // Android back: sheet, then pushed screen, then Home. Returns false when the app should leave.
  function back() {
    if (M.Tour.isOpen()) { M.Tour.close(); return true; }
    if (document.querySelector('.levelup')) { document.querySelector('.levelup').remove(); return true; }
    if (P.closeTopSheet()) return true;
    if (stack.length) { popScreen(); return true; }
    if (current !== 'home') { tab('home'); return true; }
    return false;
  }

  function applyTheme() {
    if (!StatusBar) return;
    const dark = document.documentElement.dataset.theme !== 'light';
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (dark ? '#0B0B0F' : '#F7F7F9');
    StatusBar.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
    StatusBar.setBackgroundColor({ color: bg }).catch(() => {});
  }

  // Sync status changes only touch the little dots, so a re-render never interrupts a swipe
  function refreshSyncDots() {
    const d = M.Sync.describe(M.Sync.status());
    document.querySelectorAll('[data-sync]').forEach(b => {
      b.innerHTML = `<span class="sync-dot ${d.tone}"></span>`;
      b.setAttribute('aria-label', d.label);
    });
  }

  async function init() {
    M.UI.fx.bindPress();
    await Store.load();

    const host = $('.p-screens');
    Object.keys(screens).forEach(id => {
      const section = document.createElement('section');
      section.className = 'p-screen' + (id === current ? ' on' : '');
      host.appendChild(section);
      sections[id] = section;
      screens[id].init(section);
    });
    renderNav();
    renderAll();
    applyTheme();

    $('.p-nav').addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (b) tab(b.dataset.tab);
    });
    Store.subscribe(() => renderAll());
    M.Sync.onStatus(refreshSyncDots);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(applyTheme, 50));

    // Pull the laptop's changes before the auto-miss so they don't fight
    await M.Sync.start(5000);
    M.Lifecycle.runAutoMiss();
    // The tour, the first time Motion opens, then the offer of an account
    await startTour(false);
    // Offer an account once, the first time Motion opens with sync set up and nobody signed in
    if (await M.Sync.shouldPrompt()) {
      M.Sync.promptShown();
      M.PhoneMe.openSignIn('sign-in');
    }
    // A new APK on GitHub, checked every few hours
    M.Updates.init();
    M.Mobile.init().catch(e => console.warn('Mobile setup failed:', e));

    // Keep due times fresh and catch tasks passing the auto-miss window
    setInterval(() => {
      if (M.Lifecycle.runAutoMiss()) return;
      if (!document.querySelector('.sheet-wrap') && !document.querySelector('.tcard.dragging')) renderAll();
    }, 60 * 1000);
  }

  // FIRST-RUN TOUR
  function tourSteps() {
    const E = M.Engine;
    const T = M.Tour;
    return [
      { art: T.art.welcome(), title: 'Welcome to Motion', text: 'Motion turns your to-do list into a game. Finish tasks to earn points (PP), climb levels, and keep a streak alive. Here’s how it works, in about a minute.', before: () => tab('home') },
      ...T.ppSteps(),
      { target: '.p-screen.on .hero', icon: 'gauge', tone: 'violet', title: 'Your day at a glance', text: 'Your level and title, your PP, how far it is to the next level, and today’s progress and streak.' },
      { target: '.p-fab', icon: 'circle-plus', title: 'Add a task', html: '<p>Tap <b>+</b> to add a task: its priority, base PP, due time, how it repeats, and a note. You’ll see what it can earn before you save it.</p>' },
      { target: '[data-tab="tasks"]', icon: 'list-check', tone: 'flood', title: 'Your tasks', html: '<p>Swipe right to complete, left to defer or reschedule. <b>Tap a task</b> to read its note and see how its PP is worked out.</p>' },
      { target: '[data-tab="stats"]', icon: 'chart-dots-3', tone: 'pitch', title: 'Stats', text: 'Your PP by day, completion rate, best days, and how each category is going.' },
      { target: '[data-tab="me"]', icon: 'user-circle', tone: 'gold', title: 'You', text: `Your titles, History (undo anything from the last ${E.UNDO_DAYS} days), category weights, and Settings: sync with your laptop, alerts, updates, or this tour again.` },
      { art: T.art.done(), tone: 'pink', title: 'You’re all set', html: '<p>Add your first task, and try finishing it a day early for the bonus. Good luck!</p>' }
    ];
  }

  function startTour(force) {
    return force ? M.Tour.start(tourSteps()) : M.Tour.startIfNew(tourSteps());
  }

  M.Phone = { tab, push, back, applyTheme, startTour: () => startTour(true) };
  document.addEventListener('DOMContentLoaded', init);
})();
