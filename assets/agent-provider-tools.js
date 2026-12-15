/* ViralForge AI — assign one secure provider to the whole agent team. */
(() => {
  'use strict';
  const STORAGE_KEY = 'viralforge-ai-v1';

  function readState() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
    catch { return {}; }
  }

  function writeState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function notify(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    window.setTimeout(() => el.classList.remove('show'), 4200);
  }

  function getDefaultProvider(state) {
    const secure = (state.providers || []).filter(p => p.mode === 'secure');
    const preferredId = state.settings && state.settings.defaultProviderId;
    if (preferredId) {
      const preferred = secure.find(p => p.id === preferredId);
      if (preferred) return preferred;
    }

    const assignedIds = [...new Set((state.agents || []).map(a => a.providerId).filter(Boolean))];
    if (assignedIds.length === 1) {
      return secure.find(p => p.id === assignedIds[0]) || null;
    }
    return null;
  }

  function decorateProviderCards() {
    const root = document.getElementById('page');
    if (!root) return;
    const heading = [...root.querySelectorAll('.cardhead h3')]
      .find(el => el.textContent.trim() === 'AI Connections');
    const card = heading && heading.closest('.card');
    if (!card) return;

    const state = readState();
    const providers = (state.providers || []).filter(p => p.mode === 'secure');

    for (const row of card.querySelectorAll('.listrow')) {
      const label = row.querySelector('b')?.textContent?.trim();
      if (!label) continue;
      const provider = providers.find(p => p.label === label);
      if (!provider) continue;

      const area = row.querySelector('.right');
      if (!area) continue;

      let button = area.querySelector('[data-vf-use-all]');
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn small ghost';
        button.dataset.vfUseAll = provider.id;
        button.style.marginTop = '6px';
        area.appendChild(button);
      }

      const agentList = state.agents || [];
      const allAssigned = agentList.length > 0 &&
        agentList.every(agent => agent.providerId === provider.id);
      const name = provider.type === 'gemini' ? 'Gemini' : provider.label;
      button.dataset.vfUseAll = provider.id;
      button.textContent = allAssigned ? 'Dipakai semua agent ✓' : 'Gunakan ' + name + ' untuk semua agent';
      button.title = 'Tetapkan koneksi ini untuk seluruh AI Agent, termasuk agent baru.';
      button.disabled = allAssigned;
    }
  }

  function decorateNewAgentForm() {
    const form = document.getElementById('agentForm');
    if (!form || form.dataset.vfDefaultChecked === 'yes') return;

    const idField = form.querySelector('input[name="id"]');
    if (idField?.value) {
      form.dataset.vfDefaultChecked = 'yes';
      return;
    }

    const providerSelect = form.querySelector('select[name="providerId"]');
    if (!providerSelect || providerSelect.value) return;

    const provider = getDefaultProvider(readState());
    if (!provider) return;

    providerSelect.value = provider.id;
    providerSelect.dispatchEvent(new Event('change', { bubbles: true }));

    const wrapper = providerSelect.closest('.field');
    if (wrapper && !wrapper.querySelector('[data-vf-default-hint]')) {
      const hint = document.createElement('small');
      hint.dataset.vfDefaultHint = 'yes';
      hint.textContent = 'Provider default tim: ' + provider.label + '. Kamu tetap bisa memilih provider lain.';
      wrapper.appendChild(hint);
    }
    form.dataset.vfDefaultChecked = 'yes';
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-vf-use-all]');
    if (!button) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const state = readState();
    const provider = (state.providers || []).find(p =>
      p.id === button.dataset.vfUseAll && p.mode === 'secure'
    );

    if (!provider) {
      notify('Koneksi Secure tidak ditemukan. Muat ulang Agent Hub lalu coba lagi.');
      return;
    }
    if (!(state.agents || []).length) {
      notify('Belum ada AI Agent yang dapat ditautkan.');
      return;
    }

    const count = state.agents.length;
    state.settings = state.settings || {};
    state.settings.defaultProviderId = provider.id;
    state.agents = state.agents.map(agent => ({
      ...agent,
      providerId: provider.id,
      model: ''
    }));

    try {
      writeState(state);
      button.disabled = true;
      button.textContent = 'Diterapkan ✓';
      notify(provider.label + ' berhasil ditautkan ke ' + count + ' AI Agent. Perubahan sedang disinkronkan.');
      window.setTimeout(() => window.location.reload(), 2200);
    } catch (error) {
      button.disabled = false;
      notify('Gagal menyimpan pengaturan agent: ' + error.message);
    }
  }, true);

  const observer = new MutationObserver(() => {
    decorateProviderCards();
    decorateNewAgentForm();
  });

  const root = document.getElementById('page');
  const modal = document.getElementById('modalBody');
  if (root) observer.observe(root, { childList: true, subtree: true });
  if (modal) observer.observe(modal, { childList: true, subtree: true });

  decorateProviderCards();
  decorateNewAgentForm();
})();