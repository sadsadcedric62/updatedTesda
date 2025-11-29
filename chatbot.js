(function(){
  const toggle = document.getElementById('chat-toggle');
  const popup = document.getElementById('chat-popup');
  const closeBtn = document.getElementById('chat-close');
  const tabsDiv = document.getElementById('chat-tabs');
  const questionsDiv = document.getElementById('chat-questions');
  const messagesDiv = document.getElementById('chat-messages');
  const searchInput = document.getElementById('chat-search');
  const inputArea = document.getElementById('chat-input-area');
  const inputLabel = document.getElementById('chat-input-label');
  const inputField = document.getElementById('chat-input');
  const inputSend = document.getElementById('chat-input-send');
  const inputCancel = document.getElementById('chat-input-cancel');

  let templatesGrouped = {};
  let currentCategory = null;
  let selectedTemplate = null;

  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');

  function showTyping() {
    const el = document.createElement("div");
    el.id = "typing-indicator";
    el.className = "chat-row chat-bot-row";
    el.innerHTML = `<div class="chat-bubble bot-bubble typing-indicator">Bot is typing...</div>`;
    messagesDiv.appendChild(el);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
  }

  function hideTyping() {
    const el = document.getElementById("typing-indicator");
    if (el) el.remove();
  }

  toggle.addEventListener('click', () => {
  const isOpen = popup.style.display === 'flex';

  if (isOpen) {
    // close chatbot
    popup.style.display = 'none';
    popup.setAttribute('aria-hidden', 'true');
  } else {
    // open chatbot
    popup.style.display = 'flex';
    popup.setAttribute('aria-hidden', 'false');

    if (Object.keys(templatesGrouped).length === 0) {
      fetchTemplates();
    }
  }
});

  closeBtn.addEventListener('click', () => {
    popup.style.display = 'none';
    popup.setAttribute('aria-hidden', 'true');
  });

  document.addEventListener('click', (e) => {
  const isClickInside = popup.contains(e.target) || toggle.contains(e.target);

  if (!isClickInside) {
    popup.style.display = 'none';
    popup.setAttribute('aria-hidden', 'true');
  }
});

  function fetchTemplates(){
    fetch('/chatbot/templates')
      .then(r => r.json())
      .then(data => {
        templatesGrouped = data;
        renderTabs();
        const categories = Object.keys(templatesGrouped);
        if (categories.length) selectCategory(categories[0]);
      })
      .catch(e => {
        console.error(e);
        messagesDiv.innerHTML = '<div class="chat-row">Cannot load chatbot templates.</div>';
      });
  }

  function renderTabs(){
    tabsDiv.innerHTML = '';
    Object.keys(templatesGrouped).forEach(cat => {
      const btn = document.createElement('button');
      btn.className = 'chat-tab';
      btn.innerText = capitalize(cat);
      btn.addEventListener('click', () => selectCategory(cat));
      tabsDiv.appendChild(btn);
    });
  }

  function selectCategory(cat){
    currentCategory = cat;
    document.querySelectorAll('.chat-tab').forEach(el => el.classList.remove('active'));
    Array.from(tabsDiv.children).find(c => c.innerText.toLowerCase() === cat.toLowerCase())?.classList.add('active');
    renderQuestions(cat);
  }

  function renderQuestions(cat){
    questionsDiv.innerHTML = '';
    const templates = templatesGrouped[cat] || [];
    templates.forEach(t => {
      const btn = document.createElement('button');
      btn.className = 'chat-question-btn';
      btn.innerText = t.template_name;
      btn.dataset.template = JSON.stringify(t);
      btn.addEventListener('click', () => onTemplateClick(t));
      questionsDiv.appendChild(btn);
    });
  }

  function onTemplateClick(template){
  selectedTemplate = template;
  inputField.value = '';

  if(template.input_label && template.sql_query){
    inputLabel.innerText = template.input_label;

    // 🔵 Hide predefined box
    document.querySelector('.predefined-box').classList.add('hidden');

    // 🔵 Show overlay input
    inputArea.style.display = 'flex';

    inputField.focus();
  } else {
    executeTemplate(template.chatbot_id, null);
  }
}

  inputCancel.addEventListener('click', () => {
  inputArea.style.display = 'none';

  // 🔵 Restore predefined box
  document.querySelector('.predefined-box').classList.remove('hidden');

  selectedTemplate = null;
});

  inputSend.addEventListener('click', () => {
  if(!selectedTemplate) return;
  const val = inputField.value.trim();
  if(selectedTemplate.input_label && !val){
    alert('Please enter a value.');
    return;
  }

  executeTemplate(selectedTemplate.chatbot_id, val);

  // 🔴 Hide input overlay
  inputArea.style.display = 'none';

  // 🔵 Restore predefined box
  document.querySelector('.predefined-box').classList.remove('hidden');
});

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.toLowerCase();
    document.querySelectorAll('.chat-question-btn').forEach(btn => {
      btn.style.display = btn.innerText.toLowerCase().includes(q) ? 'block' : 'none';
    });
  });

  function executeTemplate(templateId, value){
    const template = selectedTemplate;
    const userText = template ? template.template_name + (value ? ' — ' + value : '') : 'Query';
    appendMessage('You', userText);

    showTyping();

    fetch(`/chatbot/execute/${templateId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-CSRF-TOKEN': csrfToken
      },
      body: JSON.stringify({ value })
    })
    .then(r => r.json())
    .then(data => {
      setTimeout(() => {
        hideTyping();
        if(data.error) return appendMessage('Bot', data.error);
        const rows = data.rows || [];
        if(rows.length === 0) return appendMessage('Bot', 'No results found.');
        if(rows.length === 1){
          const val = Object.values(rows[0])[0];
          appendMessage('Bot', val);
        } else {
          let html = '<table style="width:100%; border-collapse:collapse;">';
          html += '<thead><tr>';
          Object.keys(rows[0]).forEach(k => html += `<th style="padding:6px; border-bottom:1px solid #ddd;">${escapeHtml(k)}</th>`);
          html += '</tr></thead><tbody>';
          rows.forEach(r => {
            html += '<tr>';
            Object.keys(r).forEach(k => html += `<td style="padding:6px; border-bottom:1px solid #f2f2f2;">${escapeHtml(r[k])}</td>`);
            html += '</tr>';
          });
          html += '</tbody></table>';
          appendMessage('Bot', html, true);
        }
      }, 800);
    })
    .catch(err => { hideTyping(); appendMessage('Bot', 'Server error running the query.'); console.error(err); });
  }

  function appendMessage(sender, text, isHtml = false){
  const row = document.createElement('div');
  row.className = 'chat-row ' + (sender === 'You' ? 'chat-you-row' : 'chat-bot-row');

  // If bot, add avatar
  if(sender === 'Bot'){
    const avatar = document.createElement('img');
    avatar.src = '/images/chatbot.jpg'; // 🔵 change this to your image path
    avatar.className = 'bot-avatar';
    row.appendChild(avatar);
  }

  // Bubble
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble ' + (sender === 'You' ? 'you-bubble' : 'bot-bubble');

  if(isHtml) bubble.innerHTML = text;
  else bubble.innerHTML = text; // keeps formatting
  row.appendChild(bubble);

  messagesDiv.appendChild(row);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}


  function capitalize(s){return s? s.charAt(0).toUpperCase() + s.slice(1):'';}
  function escapeHtml(unsafe){
    if(unsafe===null||unsafe===undefined) return '';
    return String(unsafe).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
  }

})();