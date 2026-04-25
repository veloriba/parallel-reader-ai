document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const translateBtn = document.getElementById('translate-btn');
    const textInput = document.getElementById('text-input');
    const loader = document.getElementById('loader');
    const readingArea = document.getElementById('reading-area');
    const originalCol = document.getElementById('original-col');
    const translationCol = document.getElementById('translation-col');

    const providerSelect = document.getElementById('provider-select');
    const modelSelect = document.getElementById('model-select');
    const sourceLangSelect = document.getElementById('source-lang-select');
    const langSelect = document.getElementById('lang-select');
    const tempSlider = document.getElementById('temp-slider');
    const tempVal = document.getElementById('temp-val');
    
    const themeToggle = document.getElementById('theme-toggle');
    const settingsBtn = document.getElementById('settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    const closeSettings = document.getElementById('close-settings');
    const saveSettingsBtn = document.getElementById('save-settings-btn');

    const newTranslationBtn = document.getElementById('new-translation-btn');
    const historyBtn = document.getElementById('history-btn');
    const historyModal = document.getElementById('history-modal');
    const closeHistory = document.getElementById('close-history');
    const historyList = document.getElementById('history-list');
    const deleteAllHistoryBtn = document.getElementById('delete-all-history');

    const vocabSection = document.getElementById('vocabulary-section');
    const vocabList = document.getElementById('vocab-list');
    const clearVocabBtn = document.getElementById('clear-vocab');

    const translationCostEl = document.getElementById('translation-cost');
    const highlightCostEl = document.getElementById('highlight-cost');
    const tokenUsageEl = document.getElementById('token-usage');

    // State
    let currentDocId = null;
    let settings = JSON.parse(localStorage.getItem('reading-settings') || '{}');
    let apiSettings = JSON.parse(localStorage.getItem('api-settings') || '{}');
    let documents = JSON.parse(localStorage.getItem('reading-docs') || '{}');

    // Constants
    const MODEL_PRICING = {
        'gpt-4o': { in: 0.0000025, out: 0.00001 },
        'gpt-4o-mini': { in: 0.00000015, out: 0.0000006 },
        'claude-3-5-sonnet-20240620': { in: 0.000003, out: 0.000015 },
        'claude-3-opus-20240229': { in: 0.000015, out: 0.000075 },
        'claude-3-haiku-20240307': { in: 0.00000025, out: 0.00000125 },
        'route-llm': { in: 0.000002, out: 0.000006 }, // Approximate Abacus RouteLLM
        'default': { in: 0.000002, out: 0.000006 }
    };

    function applySettings() {
        if (settings.provider) providerSelect.value = settings.provider;
        if (settings.sourceLang) sourceLangSelect.value = settings.sourceLang;
        if (settings.targetLang) langSelect.value = settings.targetLang;
        if (settings.temperature) {
            tempSlider.value = settings.temperature;
            tempVal.textContent = settings.temperature;
        }
        if (settings.theme === 'light') {
            document.body.classList.add('light-mode');
        }

        // Apply API Settings
        const openaiKey = document.getElementById('openai-key');
        const anthropicKey = document.getElementById('anthropic-key');
        const abacusKey = document.getElementById('abacus-key');
        const lmstudioUrl = document.getElementById('lmstudio-url');
        const ollamaUrl = document.getElementById('ollama-url');

        if (openaiKey) openaiKey.value = apiSettings.openaiKey || '';
        if (anthropicKey) anthropicKey.value = apiSettings.anthropicKey || '';
        if (abacusKey) abacusKey.value = apiSettings.abacusKey || '';
        if (lmstudioUrl) lmstudioUrl.value = apiSettings.lmstudioUrl || 'http://127.0.0.1:1234/v1';
        if (ollamaUrl) ollamaUrl.value = apiSettings.ollamaUrl || 'http://127.0.0.1:11434/v1';
    }

    applySettings();

    function getProviderConfig() {
        const provider = providerSelect.value;
        const config = { provider: provider };

        if (provider === 'openai') config.api_key = apiSettings.openaiKey;
        if (provider === 'anthropic') config.api_key = apiSettings.anthropicKey;
        if (provider === 'abacus') config.api_key = apiSettings.abacusKey;
        if (provider === 'lmstudio') config.base_url = apiSettings.lmstudioUrl;
        if (provider === 'ollama') config.base_url = apiSettings.ollamaUrl;

        return config;
    }

    async function loadModels() {
        modelSelect.innerHTML = '<option value="">Loading...</option>';
        try {
            const config = getProviderConfig();
            const response = await fetch('/models', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(config)
            });
            const data = await response.json();
            modelSelect.innerHTML = '';
            data.models.forEach(model => {
                const opt = document.createElement('option');
                opt.value = model;
                opt.textContent = model;
                modelSelect.appendChild(opt);
            });
            if (settings.model) modelSelect.value = settings.model;
            if (!modelSelect.value && data.models.length > 0) {
                modelSelect.value = data.models[0];
            }
        } catch (e) {
            console.error('Failed to load models', e);
            modelSelect.innerHTML = '<option value="error">Error loading models</option>';
        }
    }

    loadModels();

    function syncUrlWithDocId(id) {
        const url = new URL(window.location);
        if (id) {
            url.searchParams.set('doc', id);
        } else {
            url.searchParams.delete('doc');
        }
        window.history.pushState({}, '', url);
    }

    function getDocIdFromUrl() {
        const params = new URLSearchParams(window.location.search);
        return params.get('doc');
    }

    function calculateCost(usage, model, provider) {
        if (provider === 'lmstudio' || provider === 'ollama') return 0;
        const pricing = MODEL_PRICING[model] || MODEL_PRICING['default'];
        return (usage.prompt_tokens * pricing.in) + (usage.completion_tokens * pricing.out);
    }

    function updateStatsUI() {
        const doc = documents[currentDocId];
        if (!doc) return;

        translationCostEl.textContent = `$${(doc.stats.translationCost || 0).toFixed(4)}`;
        highlightCostEl.textContent = `$${(doc.stats.highlightCost || 0).toFixed(4)}`;
        tokenUsageEl.textContent = `${doc.stats.promptTokens} / ${doc.stats.completionTokens}`;
    }

    function saveDocument() {
        if (!currentDocId) return;
        const doc = documents[currentDocId];
        doc.updatedAt = new Date().toISOString();
        doc.segments = Array.from(document.querySelectorAll('#original-col .segment')).map((el, i) => {
            const transEl = document.querySelectorAll('#translation-col .segment')[i];
            return {
                original: el.dataset.fullText,
                translation: transEl.dataset.fullText,
                originalHtml: el.innerHTML,
                translationHtml: transEl.innerHTML
            };
        });
        doc.vocab = Array.from(document.querySelectorAll('.vocab-item')).map(el => ({
            original: el.querySelector('.orig').textContent,
            translation: el.querySelector('.trans').textContent,
            segmentId: el.dataset.segmentId
        }));
        
        // Calculate size roughly
        const size = JSON.stringify(doc).length / 1024;
        doc.sizeKb = size;

        localStorage.setItem('reading-docs', JSON.stringify(documents));
    }

    function createNewDocument(title) {
        const id = 'doc-' + Date.now();
        documents[id] = {
            id,
            title: title.substring(0, 50) + (title.length > 50 ? '...' : ''),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            segments: [],
            vocab: [],
            stats: {
                translationCost: 0,
                highlightCost: 0,
                promptTokens: 0,
                completionTokens: 0
            },
            sizeKb: 0
        };
        currentDocId = id;
        return id;
    }

    function loadDocumentById(id) {
        const doc = documents[id];
        if (!doc) return;
        currentDocId = id;
        
        originalCol.innerHTML = '';
        translationCol.innerHTML = '';
        vocabList.innerHTML = '';
        
        renderSegments(doc.segments);
        
        // Restore highlights if any (already in HTML if we saved innerHTML)
        doc.vocab.forEach(v => {
            addVocabItem(v.original, v.translation, v.segmentId, false);
        });

        readingArea.style.display = 'grid';
        vocabSection.style.display = doc.vocab.length > 0 ? 'block' : 'none';
        
        updateStatsUI();
        syncUrlWithDocId(id);
        historyModal.style.display = 'none';
    }

    function renderHistory() {
        historyList.innerHTML = '';
        const sortedDocs = Object.values(documents).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        
        if (sortedDocs.length === 0) {
            historyList.innerHTML = '<div class="empty-history">No saved documents yet.</div>';
            return;
        }

        sortedDocs.forEach(doc => {
            const item = document.createElement('div');
            item.className = 'history-item';
            item.innerHTML = `
                <div class="history-info">
                    <div class="history-title">${doc.title}</div>
                    <div class="history-meta">
                        <span>Created: ${new Date(doc.createdAt).toLocaleDateString()}</span>
                        <span>Edited: ${new Date(doc.updatedAt).toLocaleDateString()}</span>
                        <span>Size: ${doc.sizeKb.toFixed(1)} KB</span>
                    </div>
                </div>
                <div class="history-actions">
                    <button class="btn-danger delete-doc" data-id="${doc.id}">Delete</button>
                </div>
            `;
            item.onclick = (e) => {
                if (e.target.classList.contains('delete-doc')) {
                    const id = e.target.dataset.id;
                    delete documents[id];
                    localStorage.setItem('reading-docs', JSON.stringify(documents));
                    renderHistory();
                    if (currentDocId === id) {
                        currentDocId = null;
                        readingArea.style.display = 'none';
                        vocabSection.style.display = 'none';
                    }
                    return;
                }
                loadDocumentById(doc.id);
            };
            historyList.appendChild(item);
        });
    }

    // Existing event listeners modified
    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('light-mode');
        saveGeneralSettings();
    });

    settingsBtn.addEventListener('click', () => settingsModal.style.display = 'flex');
    closeSettings.addEventListener('click', () => settingsModal.style.display = 'none');
    
    historyBtn.addEventListener('click', () => {
        renderHistory();
        historyModal.style.display = 'flex';
    });
    closeHistory.addEventListener('click', () => historyModal.style.display = 'none');

    deleteAllHistoryBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to delete ALL documents?')) {
            documents = {};
            localStorage.setItem('reading-docs', JSON.stringify(documents));
            renderHistory();
            currentDocId = null;
            readingArea.style.display = 'none';
            vocabSection.style.display = 'none';
        }
    });

    newTranslationBtn.addEventListener('click', () => {
        if (currentDocId && !confirm('Clear current document and start a new translation?')) return;
        
        currentDocId = null;
        textInput.value = '';
        originalCol.innerHTML = '';
        translationCol.innerHTML = '';
        vocabList.innerHTML = '';
        vocabSection.style.display = 'none';
        readingArea.style.display = 'none';
        syncUrlWithDocId(null);
    });

    saveSettingsBtn.addEventListener('click', () => {
        apiSettings = {
            openaiKey: document.getElementById('openai-key').value.trim(),
            anthropicKey: document.getElementById('anthropic-key').value.trim(),
            abacusKey: document.getElementById('abacus-key').value.trim(),
            lmstudioUrl: document.getElementById('lmstudio-url').value.trim(),
            ollamaUrl: document.getElementById('ollama-url').value.trim()
        };
        localStorage.setItem('api-settings', JSON.stringify(apiSettings));
        loadModels();
        settingsModal.style.display = 'none';
    });

    translateBtn.addEventListener('click', async () => {
        if (currentDocId && !confirm('A translation already exists. All progress and highlights will be lost. Proceed?')) return;

        const text = textInput.value.trim();
        const model = modelSelect.value;
        const provider = providerSelect.value;
        if (!text || !model) return;

        translateBtn.disabled = true;
        loader.style.display = 'flex';
        readingArea.style.display = 'none';
        originalCol.innerHTML = '';
        translationCol.innerHTML = '';
        vocabList.innerHTML = '';
        vocabSection.style.display = 'none';

        try {
            const response = await fetch('/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    text, model, 
                    source_lang: sourceLangSelect.value,
                    target_lang: langSelect.value,
                    temperature: parseFloat(tempSlider.value),
                    config: getProviderConfig()
                })
            });

            if (!response.ok) throw new Error((await response.json()).detail || 'Failed');
            const data = await response.json();

            createNewDocument(text);
            const cost = calculateCost(data.usage, model, provider);
            
            const doc = documents[currentDocId];
            doc.stats.promptTokens += data.usage.prompt_tokens;
            doc.stats.completionTokens += data.usage.completion_tokens;
            doc.stats.translationCost = cost;

            renderSegments(data.segments);
            readingArea.style.display = 'grid';
            vocabSection.style.display = 'block';
            updateStatsUI();
            saveDocument();
            syncUrlWithDocId(currentDocId);
        } catch (error) {
            alert('Error: ' + error.message);
        } finally {
            translateBtn.disabled = false;
            loader.style.display = 'none';
        }
    });

    function renderSegments(segments) {
        segments.forEach((seg, index) => {
            const id = `seg-${index}`;
            const origEl = createSegmentEl(seg.originalHtml || seg.original, id, 'original', seg.translation || seg.targetText);
            const transEl = createSegmentEl(seg.translationHtml || seg.translation, id, 'translation', seg.original || seg.targetText);
            originalCol.appendChild(origEl);
            translationCol.appendChild(transEl);
        });
    }

    function createSegmentEl(content, id, side, targetText) {
        const el = document.createElement('div');
        el.className = 'segment';
        el.innerHTML = content;
        el.dataset.id = id;
        el.dataset.fullText = el.textContent;
        el.dataset.targetText = targetText;
        el.dataset.side = side;
        el.addEventListener('mouseenter', () => highlight(id));
        el.addEventListener('mouseleave', () => unhighlight(id));
        return el;
    }

    readingArea.addEventListener('mouseup', (e) => {
        const segment = e.target.closest('.segment');
        if (!segment || segment.classList.contains('loading')) return;
        handleSelection(window.getSelection(), segment);
    });

    async function handleSelection(selectionObj, element) {
        const selection = selectionObj.toString().trim();
        if (!selection || selection.length < 1) return;

        const segmentId = element.dataset.id;
        const sourceFull = element.dataset.fullText;
        const targetFull = element.dataset.targetText;
        const side = element.dataset.side;

        try {
            if (selectionObj.rangeCount > 0) {
                const range = selectionObj.getRangeAt(0);
                const span = document.createElement('span');
                span.className = 'source-selection';
                span.textContent = selection;
                range.surroundContents(span);
            }
        } catch (e) {}

        selectionObj.removeAllRanges();
        const targetCol = side === 'original' ? translationCol : originalCol;
        const targetSegment = targetCol.querySelector(`[data-id="${segmentId}"]`);
        if (!targetSegment) return;

        targetSegment.style.opacity = '0.5';
        try {
            const provider = providerSelect.value;
            const model = modelSelect.value;
            const response = await fetch('/align', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source_full: sourceFull, target_full: targetFull, selection: selection,
                    source_lang: sourceLangSelect.value, target_lang: langSelect.value,
                    model, config: getProviderConfig()
                })
            });

            const data = await response.json();
            const cost = calculateCost(data.usage, model, provider);
            const doc = documents[currentDocId];
            doc.stats.promptTokens += data.usage.prompt_tokens;
            doc.stats.completionTokens += data.usage.completion_tokens;
            doc.stats.highlightCost += cost;

            if (data.html && data.html.includes('<mark>')) {
                const parser = new DOMParser();
                const marks = Array.from(parser.parseFromString(data.html, 'text/html').querySelectorAll('mark')).map(m => m.textContent);
                marks.forEach(m => highlightTextInNode(targetSegment, m.trim(), 'phrase-highlight'));
                const translationMatch = marks.join('... ');
                if (translationMatch) addVocabItem(selection, translationMatch, segmentId);
            }
            updateStatsUI();
            saveDocument();
        } catch (error) {
            console.error(error);
        } finally {
            targetSegment.style.opacity = '1';
        }
    }

    function highlightTextInNode(element, text, className) {
        if (!text) return;
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null, false);
        let node;
        while (node = walker.nextNode()) {
            const index = node.nodeValue.indexOf(text);
            if (index !== -1) {
                if (node.parentNode && node.parentNode.classList.contains(className)) continue;
                const range = document.createRange();
                range.setStart(node, index);
                range.setEnd(node, index + text.length);
                const span = document.createElement('span');
                span.className = className;
                range.surroundContents(span);
                return;
            }
        }
    }

    function addVocabItem(original, translation, segmentId, save = true) {
        vocabSection.style.display = 'block';
        const item = document.createElement('div');
        item.className = 'vocab-item';
        item.dataset.segmentId = segmentId;
        item.innerHTML = `<span class="orig">${original}</span><span class="trans">${translation}</span>`;
        item.onclick = () => {
            const target = document.querySelector(`[data-id="${segmentId}"]`);
            if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                target.classList.add('jump-highlight');
                setTimeout(() => target.classList.remove('jump-highlight'), 2000);
            }
        };
        vocabList.insertBefore(item, vocabList.firstChild);
        if (save) saveDocument();
    }

    function highlight(id) { document.querySelectorAll(`[data-id="${id}"]`).forEach(el => el.classList.add('active')); }
    function unhighlight(id) { document.querySelectorAll(`[data-id="${id}"]`).forEach(el => el.classList.remove('active')); }

    function saveGeneralSettings() {
        settings = {
            provider: providerSelect.value,
            model: modelSelect.value,
            sourceLang: sourceLangSelect.value,
            targetLang: langSelect.value,
            temperature: tempSlider.value,
            theme: document.body.classList.contains('light-mode') ? 'light' : 'dark'
        };
        localStorage.setItem('reading-settings', JSON.stringify(settings));
    }

    window.onclick = (e) => {
        if (e.target === settingsModal) settingsModal.style.display = 'none';
        if (e.target === historyModal) historyModal.style.display = 'none';
    };

    tempSlider.addEventListener('input', () => { tempVal.textContent = tempSlider.value; saveGeneralSettings(); });
    providerSelect.addEventListener('change', () => { saveGeneralSettings(); loadModels(); });
    modelSelect.addEventListener('change', saveGeneralSettings);
    sourceLangSelect.addEventListener('change', saveGeneralSettings);
    langSelect.addEventListener('change', saveGeneralSettings);
    
    clearVocabBtn.addEventListener('click', () => {
        vocabList.innerHTML = '';
        vocabSection.style.display = 'none';
        document.querySelectorAll('.segment').forEach(seg => {
            seg.innerHTML = seg.dataset.fullText;
        });
        saveDocument();
    });

    // Check for doc in URL on load
    const docIdFromUrl = getDocIdFromUrl();
    if (docIdFromUrl && documents[docIdFromUrl]) {
        loadDocumentById(docIdFromUrl);
    }
});
