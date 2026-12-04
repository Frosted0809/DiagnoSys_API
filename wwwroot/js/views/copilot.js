import { api } from '../api.js';
import { escapeHtml, renderMarkdown, showToast, icons } from '../ui.js';

const QUICK_PROMPTS = [
  {
    label: 'CBC fasting and WBC reference range',
    question: 'Does a patient need to fast for a CBC test, and what is the normal WBC range?'
  },
  {
    label: 'Urinalysis specimen collection SOP',
    question: 'How should a Urinalysis specimen be collected and what is the normal pH?'
  },
  {
    label: 'Fecalysis preparation guidelines',
    question: 'What should a patient avoid before a Fecalysis test?'
  },
  {
    label: 'Clinic turnaround and billing release policy',
    question: 'What is the clinic turnaround time and billing release policy?'
  }
];

const history = [];

export function renderCopilot(container) {
  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 view-enter">
      <!-- Left: Prompt Input & Grounded Conversation -->
      <section class="lg:col-span-2 surface-sheet flex flex-col overflow-hidden">
        <div class="px-5 py-4 hairline-b">
          <h2 class="section-title">Clinic SOP copilot</h2>
          <p class="meta-text mt-0.5 max-w-[65ch]">
            Retrieves verified passages from the local clinic knowledge base and answers using Gemini RAG with automatic local SOP fallback.
          </p>
        </div>

        <div id="copilot-thread" class="flex-1 p-5 space-y-5 min-h-[340px] max-h-[60vh] overflow-y-auto">
          ${history.length ? history.map((entry, idx) => `
            <div class="space-y-3 pb-5 hairline-b last:border-b-0 last:pb-0" data-entry-idx="${idx}">
              <div class="font-semibold text-[#0F1F24]">${escapeHtml(entry.question)}</div>
              <div class="surface-subtle rounded-lg p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2 meta-text" data-entry-meta="${idx}">
                  <span>Model: <strong class="text-[#0F1F24]">${escapeHtml(entry.modelUsed || 'Connecting...')}</strong></span>
                  <span>${entry.streaming ? 'Streaming...' : (entry.usedFallbackMode ? 'Local SOP fallback mode' : 'Live Gemini RAG')}</span>
                </div>
                <div class="ai-prose max-w-[65ch]" data-entry-prose="${idx}">${entry.answer ? renderMarkdown(entry.answer) : '<p class="meta-text">Retrieving SOP passages...</p>'}</div>
                <div data-entry-sources="${idx}" class="${entry.citedSources?.length ? 'pt-2 hairline-t' : 'hidden'}">
                  ${entry.citedSources?.length ? `
                    <div class="meta-text font-medium mb-1">Cited SOP sources:</div>
                    <ul class="list-disc pl-5 text-[13px] text-[#0D6E6E] space-y-0.5">
                      ${entry.citedSources.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                    </ul>
                  ` : ''}
                </div>
              </div>
            </div>
          `).join('') : `
            <div class="py-12 text-center meta-text max-w-[52ch] mx-auto">
              Ask a question below or choose a standard clinic protocol on the right to inspect specimen preparation, reference ranges, or release rules.
            </div>
          `}
        </div>

        <form id="copilot-form" class="p-4 hairline-t bg-[#F4F7F8] flex gap-2.5">
          <input
            id="copilot-input"
            type="text"
            required
            placeholder="Ask about CBC reference ranges, specimen prep, or release policy..."
            class="field-input flex-1"
          />
          <button id="copilot-submit-btn" type="submit" class="btn-primary">
            ${icons.sparkles} Ask SOP
          </button>
        </form>
      </section>

      <!-- Right: Standard Protocol Prompts -->
      <aside class="surface-sheet p-5 h-fit">
        <h2 class="section-title mb-2">Common SOP lookups</h2>
        <p class="meta-text mb-3">Select a topic to query the knowledge base.</p>
        <div class="divide-y divide-[#D7E2E5]">
          ${QUICK_PROMPTS.map((item, idx) => `
            <button type="button" data-quick-idx="${idx}" class="w-full py-3 text-left flex items-center justify-between gap-3 hover:text-[#0D6E6E] text-[14px] font-medium text-[#0F1F24]">
              <span>${escapeHtml(item.label)}</span>
              ${icons.arrowRight}
            </button>
          `).join('')}
        </div>
      </aside>
    </div>
  `;

  async function submitQuestion(questionText) {
    const q = (questionText || '').trim();
    if (!q) return;

    const entry = {
      question: q,
      answer: '',
      modelUsed: 'Connecting...',
      usedFallbackMode: false,
      citedSources: [],
      streaming: true
    };
    const entryIndex = history.push(entry) - 1;
    renderCopilot(container);

    const btn = document.getElementById('copilot-submit-btn');
    const input = document.getElementById('copilot-input');
    const thread = document.getElementById('copilot-thread');
    if (input) input.value = '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Streaming...';
    }
    if (thread) thread.scrollTop = thread.scrollHeight;

    try {
      await api.ai.askStream(q, {
        onMeta: (meta) => {
          entry.modelUsed = meta.modelUsed || 'gemini';
          entry.usedFallbackMode = Boolean(meta.usedFallbackMode);
          entry.citedSources = Array.isArray(meta.citedSources) ? meta.citedSources : [];

          const metaEl = container.querySelector(`[data-entry-meta="${entryIndex}"]`);
          if (metaEl) {
            metaEl.innerHTML = `
              <span>Model: <strong class="text-[#0F1F24]">${escapeHtml(entry.modelUsed)}</strong></span>
              <span>${entry.usedFallbackMode ? 'Local SOP fallback mode' : 'Live Gemini RAG'}</span>
            `;
          }

          const srcEl = container.querySelector(`[data-entry-sources="${entryIndex}"]`);
          if (srcEl && entry.citedSources.length) {
            srcEl.className = 'pt-2 hairline-t';
            srcEl.innerHTML = `
              <div class="meta-text font-medium mb-1">Cited SOP sources:</div>
              <ul class="list-disc pl-5 text-[13px] text-[#0D6E6E] space-y-0.5">
                ${entry.citedSources.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
              </ul>
            `;
          }
        },
        onDelta: (chunk) => {
          entry.answer += chunk;
          const proseEl = container.querySelector(`[data-entry-prose="${entryIndex}"]`);
          if (proseEl) {
            proseEl.innerHTML = renderMarkdown(entry.answer);
          }
          if (thread) thread.scrollTop = thread.scrollHeight;
        }
      });

      entry.streaming = false;
      if (!entry.answer) {
        entry.answer = 'No response returned.';
      }
      renderCopilot(container);
      const updatedThread = document.getElementById('copilot-thread');
      if (updatedThread) updatedThread.scrollTop = updatedThread.scrollHeight;
    } catch (err) {
      history.pop();
      renderCopilot(container);
      showToast(err.message, 'error');
    }
  }

  document.getElementById('copilot-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('copilot-input');
    submitQuestion(input?.value);
  });

  container.querySelectorAll('[data-quick-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-quick-idx'));
      const item = QUICK_PROMPTS[idx];
      if (item) submitQuestion(item.question);
    });
  });
}

export function getCopilotMeta() {
  return {
    title: 'Clinic SOP copilot',
    ctaLabel: null
  };
}
