(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const SVG = 'http://www.w3.org/2000/svg';
  const CAPTURE = {
    gfxcapture: 'Windows Graphics Capture', ddagrab: 'Desktop Duplication',
    screencapturekit: 'ScreenCaptureKit', avfoundation: 'AVFoundation',
  };
  const NAMES = {
    capture: CAPTURE,
    keyframe_seconds: { 1: '1 segundo', 3: '3 segundos' },
    h264_profile: { high: 'High', baseline: 'Baseline' },
    preset: { p1: 'p1', p4: 'p4' },
    usb_write_size: { 16384: '16 KB', 2048: '2 KB' },
  };
  const BASIC = [
    { key: 'display_index', label: 'Monitor', kind: 'display' },
    { key: 'fps', label: 'Quadros por segundo', kind: 'segment',
      info: 'Quadros enviados aos óculos por segundo. Com o mesmo bitrate, mais quadros deixam menos dados para cada quadro.' },
    { key: 'bitrate_mbps', label: 'Bitrate', kind: 'select',
      info: 'Dados de vídeo enviados por segundo. Automático usa o maior bitrate testado para a taxa de quadros escolhida.' },
    { key: 'show_cursor', label: 'Ponteiro do mouse', kind: 'switch' },
  ];
  const ADVANCED = [
    { key: 'capture', label: 'Método de captura', kind: 'select', windows: true,
      info: 'Windows Graphics Capture redimensiona a imagem na placa de vídeo. Desktop Duplication usa o processador: use se a captura falhar. Com mais de uma placa de vídeo, o Desktop Duplication pode numerar os monitores de outro jeito.' },
    { key: 'keyframe_seconds', label: 'Intervalo de keyframe', kind: 'select',
      info: 'Tempo entre imagens completas. Os óculos precisam de uma imagem completa para começar ou recuperar o vídeo.' },
    { key: 'h264_profile', label: 'Perfil H.264', kind: 'select',
      info: 'High comprime melhor. Baseline é mais simples de decodificar.' },
    { key: 'preset', label: 'Preset do codificador', kind: 'select', windows: true,
      info: 'p1 é o mais rápido. p4 guarda mais detalhes e demora mais.' },
    { key: 'adaptive_quant', label: 'Quantização adaptativa', kind: 'switch', windows: true,
      info: 'Dá mais dados às áreas detalhadas de cada quadro. O efeito no atraso não foi medido.' },
    { key: 'low_latency', label: 'Envio de baixa latência', kind: 'switch',
      info: 'Envia cada quadro assim que fica pronto. Desligue só para diagnosticar problemas.' },
    { key: 'usb_write_size', label: 'Tamanho do envio USB', kind: 'select',
      info: 'Máximo de dados por envio USB. 16 KB é o padrão testado.' },
  ];
  // headline and recovery for each problem the engine reports
  const PROBLEMS = {
    virtual_flight: ['Esperando o DJI Virtual Flight', 'Nos óculos, abra More > DJI Virtual Flight. A transmissão começa quando ele abrir.'],
    busy: ['O DJI Assistant está usando os óculos', 'Feche o DJI Assistant 2 (inclusive o ícone perto do relógio). A transmissão continua sozinha.'],
    goggles3: ['Goggles 3 ainda não é compatível', 'Esta versão funciona com DJI Goggles 2 e DJI Goggles Integra. O suporte ao Goggles 3 está em desenvolvimento.'],
    unplugged: ['Óculos desconectados', 'Reconecte o cabo. A transmissão volta quando os óculos voltarem.'],
    slow_link: ['A conexão USB está lenta demais', 'Tire o cabo e coloque de novo. Se repetir, troque de porta ou de cabo.'],
    rejected: ['Os óculos recusaram a transmissão', 'Nos óculos, saia do Virtual Flight e abra de novo. Depois inicie a transmissão.'],
    unsupported: ['Estes óculos não são compatíveis', 'O SimLink FPV funciona com DJI Goggles 2 e DJI Goggles Integra.'],
    oversize: ['Quadros grandes demais para os óculos', 'Escolha um bitrate menor e inicie a transmissão.'],
    no_video: ['O monitor parou de enviar imagem', 'Confira se o monitor está ligado e inicie a transmissão.'],
    encoder: ['A captura de tela falhou', null],
    other: ['A transmissão parou', null],
  };
  const BUSY = { checking: ['Iniciando', 'Testando a captura de tela.'], connecting: ['Conectando aos óculos', ''],
    ready: ['Conectando aos óculos', ''] };
  const GUIDE = {
    welcome: ['Seu simulador nos seus óculos', 'O SimLink FPV manda a tela deste computador para os DJI Goggles 2 ou Goggles Integra pelo cabo USB. Voe Liftoff, Uncrashed, VelociDrone e outros com os óculos.'],
    driver: ['Instale o driver USB da DJI', 'Instale o DJI Assistant 2 (Consumer Drones Series). Ele traz o driver USB dos óculos. Depois de instalar, feche o DJI Assistant.'],
    assistant: ['Feche o DJI Assistant 2', 'Ele ocupa a conexão USB dos óculos. Feche a janela e o ícone perto do relógio.'],
    screen: ['Permita a gravação de tela', 'O SimLink FPV precisa de permissão para enviar a tela deste Mac. Ative nos Ajustes do Sistema e abra o app de novo.'],
    cable: ['Conecte os óculos', 'Use um cabo de dados USB-A para USB-C, com a ponta USB-A no computador. Depois ligue os óculos.'],
    display: ['Escolha o monitor', 'Os óculos mostram um monitor. Escolha o monitor onde o simulador abre (normalmente o principal).'],
    flight: ['Abra o DJI Virtual Flight', 'Nos óculos, vá em More > DJI Virtual Flight. Depois inicie a transmissão.'],
    done: ['Transmitindo', 'Coloque os óculos e abra o simulador em tela cheia, de preferência em 1920 × 1080. Para parar ou mudar as configurações, volte a esta janela.'],
  };
  const params = new URLSearchParams(location.search);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let api, snap, toastTimer, painted, updating, scenes = 0;
  const drawn = {}, controls = {};
  const guide = { open: false, step: 'welcome' };

  function el(tag, props = {}, ...children) {
    const node = props.svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'svg') continue;
      if (key === 'text') node.textContent = value;
      else if (key in node && !props.svg) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
  }
  // redraw a region only when its data changes, so focus and open menus survive polling
  function once(key, signature, draw) {
    const text = JSON.stringify(signature);
    if (drawn[key] !== text) { drawn[key] = text; draw(); }
  }
  function morph(change) {
    if (document.startViewTransition && !calm.matches) document.startViewTransition(change);
    else change();
  }
  function toast(text) {
    const node = $('#toast');
    node.textContent = text;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 2600);
  }
  const active = s => !['idle', 'error'].includes(s.phase);
  const firmware = d => (d.version ? `Firmware ${d.version}` : `Firmware de ${d.build}`);
  const untested = d => `O firmware de ${d.build} ainda não foi testado.`;
  const start = () => api.start().then(refresh), stop = () => api.stop().then(refresh);

  // one drawing for every state: computer, cable, goggles
  function scene() {
    const id = `scene${++scenes}`;
    const desk = '<rect class="wall" width="200" height="126"/><rect class="win" x="16" y="14" width="104" height="70" rx="6"/>'
      + '<path class="line" d="M28 32h56M28 44h80M28 56h44"/><rect class="win" x="98" y="50" width="86" height="54" rx="6"/>'
      + '<path class="line" d="M110 68h46M110 80h60"/><rect class="dock" x="60" y="110" width="80" height="10" rx="5"/>'
      + '<path class="cursor" d="M0 0v16l4.2-3.8 2.8 6.3 2.6-1.2-2.7-6.1H12z"/>';
    const holder = el('div');
    holder.innerHTML = `<svg class="scene" viewBox="0 0 600 220" role="img">
      <defs>
        <clipPath id="${id}-screen"><rect x="50" y="34" width="200" height="126" rx="5"/></clipPath>
        <clipPath id="${id}-left"><circle cx="451.2" cy="105.8" r="25.4"/></clipPath>
        <clipPath id="${id}-right"><circle cx="530.4" cy="105.8" r="25.4"/></clipPath>
      </defs>
      <rect class="lid" x="40" y="24" width="220" height="146" rx="12"/>
      <g clip-path="url(#${id}-screen)"><g transform="translate(50 34)">${desk}</g></g>
      <rect class="base" x="16" y="172" width="268" height="12" rx="6"/>
      <path class="cable" d="M284 178C340 178 340 112 384 112"/>
      <circle class="pulse" r="4"/>
      <rect class="plug" x="384" y="104" width="16" height="16" rx="4"/>
      <path class="visor" d="M398.4 92.6c0-19.8 13.2-33 33-33h118.8c19.8 0 33 13.2 33 33V119c0 23.1-16.5 39.6-39.6 39.6-13.2 0-23.1-6.6-29.7-16.5l-6.6-9.9a19.8 19.8 0 0 0-33 0l-6.6 9.9c-6.6 9.9-16.5 16.5-29.7 16.5-23.1 0-39.6-16.5-39.6-39.6z"/>
      <circle class="lens" cx="451.2" cy="105.8" r="26.4"/><circle class="lens" cx="530.4" cy="105.8" r="26.4"/>
      <g class="view" clip-path="url(#${id}-left)"><g transform="translate(409.2 79.3) scale(.42)">${desk}</g></g>
      <g class="view" clip-path="url(#${id}-right)"><g transform="translate(488.4 79.3) scale(.42)">${desk}</g></g>
      <circle cx="451.2" cy="105.8" r="26.4"/><circle cx="530.4" cy="105.8" r="26.4"/>
      <g class="tag"><rect x="401" y="178" width="180" height="30" rx="15"/><text x="491" y="198">More &gt; DJI Virtual Flight</text></g>
      <g class="badge driver"><circle cx="258" cy="28" r="13"/><path d="M258 21v8M258 34.5v.2"/></g>
      <g class="badge fault"><circle cx="584" cy="58" r="13"/><path d="M584 51v8M584 64.5v.2"/></g>
    </svg>`;
    const svg = holder.firstElementChild;
    svg.style.setProperty('--len', `${$('.cable', svg).getTotalLength()}px`);
    return svg;
  }

  function model(s) {
    const o = s.options, c = s.checks, phase = s.phase, problem = s.problem || {};
    const display = s.displays.find(d => d.index === o.display_index) || s.displays[0];
    const bitrate = o.bitrate_mbps ?? s.choices.bitrates[o.fps].auto;
    const live = phase === 'streaming', failed = phase === 'error';
    const fault = failed || phase === 'waiting' ? (PROBLEMS[problem.code] || PROBLEMS.other) : null;
    const cableFault = ['unplugged', 'slow_link'].includes(problem.code) && phase === 'waiting';

    let headline, subline, look, action = { label: 'Iniciar transmissão', kind: 'start', run: start };
    if (!c.driver.ok) {
      [headline, subline, look] = [GUIDE.driver[0], GUIDE.driver[1], 'driver'];
      action = { label: 'Baixar DJI Assistant 2', kind: 'start', run: () => api.open_link('driver') };
    } else if (c.assistant && !c.assistant.ok && !active(s)) {
      [headline, subline, look] = [...GUIDE.assistant, 'driver'];
      action.disabled = true;
    } else if (!c.screen.ok) {
      [headline, subline, look] = [...GUIDE.screen, 'driver'];
      action = { label: 'Abrir Ajustes', kind: 'start', run: () => api.open_link('screen') };
    } else if (!c.ffmpeg.ok) {
      [headline, subline, look] = ['FFmpeg não encontrado', 'Reinstale o SimLink FPV.', 'error'];
      action.disabled = true;
    } else if (fault) {
      headline = fault[0];
      subline = fault[1] || problem.message.split('\n')[0];
      look = failed ? 'error' : cableFault ? 'unplugged' : 'waiting';
      action = failed ? { ...action, label: 'Tentar de novo' } : { label: 'Parar', kind: 'stop', run: stop };
    } else if (live) {
      [headline, look] = [`Transmitindo para ${s.device ? s.device.model : 'os óculos'}`, 'streaming'];
      subline = `1920 × 1080 a ${o.fps} fps e ${bitrate} Mbps.`;
      action = { label: 'Parar', kind: 'stop', run: stop };
    } else if (active(s)) {
      [headline, subline] = BUSY[phase] || ['Iniciando', ''];
      look = 'waiting';
      action = { label: 'Parar', kind: 'stop', run: stop };
    } else if (c.attached === false) {
      [headline, subline, look] = [GUIDE.cable[0], GUIDE.cable[1], 'unplugged'];
      action.disabled = true;
    } else {
      // Virtual Flight cannot be detected before a stream starts, so say what to do instead of claiming readiness
      [headline, subline, look] = [GUIDE.flight[0], GUIDE.flight[1], 'idle'];
    }
    const stats = live && s.stats ? [`${Math.round(s.stats.fps)} fps`,
      `maior quadro ${Math.round(s.stats.frame_bytes_max / 1000)} de ${Math.round(s.frame_limit / 1000)} KB`,
      `envio USB ${s.stats.send_ms_p95.toFixed(1)} ms`, ...(s.oversize ? [`${s.oversize} pulados`] : [])].join(' · ') : '';
    const checks = [];
    if (c.driver.needed) checks.push(['Driver DJI', c.driver.ok ? 'done' : 'attention', c.driver.ok ? 'Instalado' : 'Não instalado']);
    if (c.assistant && c.assistant.needed) checks.push(['DJI Assistant', c.assistant.ok ? 'done' : 'attention', c.assistant.ok ? 'Fechado' : 'Aberto: feche']);
    if (c.screen.needed) checks.push(['Gravação de tela', c.screen.ok ? 'done' : 'attention', c.screen.ok ? 'Permitida' : 'Não permitida']);
    const d = s.device;
    checks.push([d ? d.model : 'Óculos',
      d && d.tested === false ? 'attention' : c.attached ? 'done' : c.attached === false && c.driver.ok ? 'attention' : 'todo',
      d ? firmware(d) : c.attached ? 'Conectados' : c.attached === false ? 'Não conectados' : 'Não verificado']);
    const notice = d && d.tested === false ? `${untested(d)} Firmwares testados: ${d.tested_versions.join(' e ')}.` : '';
    checks.push(['Virtual Flight', live || phase === 'ready' ? 'done' : active(s) && !cableFault ? 'busy' : 'todo',
      live || phase === 'ready' ? 'Aberto' : active(s) && !cableFault ? 'Esperando' : 'Verificado ao iniciar']);
    return { display, headline, subline, look, action, stats, checks, notice };
  }

  function setOptions(options) {
    return api.set_options(options).then(result => {
      if (result.error) toast(result.error);
      return refresh();
    });
  }

  function thumbs(node, s) {
    once(`thumbs-${node.id}`, [s.displays, s.options.display_index], () => {
      node.setAttribute('role', 'radiogroup');
      node.setAttribute('aria-label', 'Monitor');
      node.replaceChildren(...s.displays.map(d => {
        const button = el('button', { className: 'display', type: 'button', role: 'radio', text: String(d.index + 1),
          title: `Monitor ${d.index + 1}${d.primary ? ' (principal)' : ''}: ${d.width} × ${d.height}${d.hz ? `, ${d.hz} Hz` : ''}` });
        button.setAttribute('aria-checked', d.index === s.options.display_index);
        button.setAttribute('aria-label', button.title);
        button.style.aspectRatio = d.width / d.height;
        button.onclick = () => setOptions({ display_index: d.index });
        return button;
      }));
    });
  }

  function buildRows(target, rows) {
    for (const row of rows) {
      const label = el('span', { className: 'row-label' }, el('span', { text: row.label }));
      if (row.info) {
        const icon = el('svg', { svg: true, viewBox: '0 0 16 16', 'aria-hidden': 'true' },
          el('circle', { svg: true, cx: 8, cy: 8, r: 6.4 }), el('path', { svg: true, d: 'M8 7.3v3.6M8 4.9v.2' }));
        const tip = el('span', { className: 'tip', role: 'tooltip', id: `tip-${row.key}`, text: row.info });
        const button = el('button', { className: 'info', type: 'button' }, icon);
        button.setAttribute('aria-label', `Sobre ${row.label.toLowerCase()}`);
        button.setAttribute('aria-describedby', tip.id);
        label.append(el('span', { className: 'hint' }, button, tip));
      }
      let control;
      if (row.kind === 'select') {
        control = el('select', { id: `opt-${row.key}` });
        control.setAttribute('aria-label', row.label);
        control.onchange = () => {
          const raw = control.value;
          setOptions({ [row.key]: raw === '' ? null : Number.isNaN(Number(raw)) ? raw : Number(raw) });
        };
      } else if (row.kind === 'switch') {
        const input = el('input', { type: 'checkbox', role: 'switch' });
        input.setAttribute('aria-label', row.label);
        input.onchange = () => setOptions({ [row.key]: input.checked });
        control = el('label', { className: 'switch' }, input, el('span', { className: 'track' }));
      } else if (row.kind === 'segment') {
        control = el('div', { className: 'segmented', role: 'radiogroup' }, el('span', { className: 'thumb' }));
        control.setAttribute('aria-label', row.label);
      } else {
        control = el('div', { className: 'thumbs', id: 'display-picker' });
      }
      controls[row.key] = control;
      const node = el('div', { className: 'row' }, label, control);
      if (row.windows) node.dataset.windows = '';
      target.append(node);
    }
  }

  function fill(key, values, labels, current) {
    const node = controls[key];
    once(`select-${key}`, [values, labels], () => {
      node.replaceChildren(...values.map(value => el('option', { value: value ?? '', text: labels[value ?? ''] ?? String(value) })));
    });
    if (document.activeElement !== node) node.value = current ?? '';
  }

  function placeThumb() {
    const chosen = $('input:checked', controls.fps);
    if (!chosen || !chosen.parentElement.offsetWidth) return;
    const thumb = $('.thumb', controls.fps).style;
    thumb.setProperty('--x', `${chosen.parentElement.offsetLeft}px`);
    thumb.setProperty('--w', `${chosen.parentElement.offsetWidth}px`);
  }

  function paint(s, m) {
    const o = s.options;
    document.body.dataset.phase = s.phase;
    $('#headline').textContent = m.headline;
    $('#subline').textContent = m.subline || '';
    $('#stats').textContent = m.stats;
    $('#notice').textContent = m.notice;
    const button = $('#action');
    button.textContent = m.action.label;
    button.dataset.kind = m.action.kind;
    button.disabled = Boolean(m.action.disabled || updating);
    button.onclick = m.action.run;
    const picture = $('.stage .scene');
    picture.dataset.state = m.look;
    picture.setAttribute('aria-label', m.headline);
    $('#version').textContent = `${s.app.name} ${s.app.version}`;
    $('#update').hidden = !s.app.updatable;
    $('#support').hidden = !s.app.support;
    $('#brand-name').textContent = s.app.name;

    once('checks', m.checks, () => {
      $('#checks').replaceChildren(...m.checks.map(([name, state, note]) => {
        const icon = el('svg', { svg: true, viewBox: '0 0 18 18', 'aria-hidden': 'true' },
          state === 'busy' ? el('path', { svg: true, d: 'M9 1.8A7.2 7.2 0 1 1 1.8 9' }) : el('circle', { svg: true, cx: 9, cy: 9, r: 7.2 }),
          el('path', { svg: true, d: state === 'done' ? 'm5.8 9.3 2.2 2.2 4.2-4.6' : state === 'attention' ? 'M9 5.4v4.2M9 12.3v.2' : '' }));
        const item = el('li', {}, icon, el('b', { text: name }), el('span', { text: note }));
        item.dataset.state = state;
        return item;
      }));
    });

    const locked = active(s);
    $('#options').disabled = locked;
    $('#locked').hidden = !locked;
    for (const node of $$('[data-windows]')) node.hidden = s.app.platform !== 'win32';
    once('display-row', s.displays.length, () => {
      const row = controls.display_index;
      row.className = s.displays.length > 1 ? 'thumbs' : 'row-value';
      // the row switches between buttons and plain text, so the buttons must be drawn again next time
      delete drawn['thumbs-display-picker'];
    });
    if (s.displays.length > 1) thumbs(controls.display_index, s);
    else if (m.display) controls.display_index.textContent = `${m.display.width} × ${m.display.height}`;
    once('fps', s.choices.fps, () => {
      controls.fps.append(...s.choices.fps.map(fps => {
        const input = el('input', { type: 'radio', name: 'fps', value: fps });
        input.onchange = () => {
          const allowed = snap.choices.bitrates[fps].allowed.includes(snap.options.bitrate_mbps);
          setOptions(allowed ? { fps } : { fps, bitrate_mbps: null });
        };
        return el('label', {}, input, el('span', { text: String(fps) }));
      }));
    });
    for (const input of $$('input', controls.fps)) input.checked = Number(input.value) === o.fps;
    once('thumb', o.fps, placeThumb);
    const rates = s.choices.bitrates[o.fps];
    fill('bitrate_mbps', [null, ...rates.allowed],
      { '': `Automático (${rates.auto} Mbps)`, ...Object.fromEntries(rates.allowed.map(r => [r, `${r} Mbps`])) }, o.bitrate_mbps);
    for (const key of ['capture', 'keyframe_seconds', 'h264_profile', 'preset', 'usb_write_size']) {
      fill(key, s.choices[key], NAMES[key], o[key]);
    }
    for (const key of ['show_cursor', 'adaptive_quant', 'low_latency']) $('input', controls[key]).checked = Boolean(o[key]);
  }

  function render() {
    const m = model(snap);
    const key = [m.headline, m.action.label].join('|');
    // cross-fade only when the window says something new, not on every poll
    if (painted && painted !== key && !guide.open) morph(() => paint(snap, m));
    else paint(snap, m);
    painted = key;
    renderGuide();
    renderG3();
    rest();
  }

  // DJI Goggles 3: an experimental panel that runs the bundled tool after the user accepts the risk
  const G3_PHASE = {
    starting: 'Iniciando…', waiting: 'Conecte o Goggles 3 e ligue-o.', working: 'Preparando os óculos…',
    streaming: 'Transmitindo para o Goggles 3. Coloque os óculos.', stopped: 'Transmissão encerrada.',
    error: 'Algo deu errado. Veja o registro abaixo.', idle: '',
  };
  function renderG3() {
    const g = snap.goggles3;
    const panel = $('#g3');
    if (!g) { panel.hidden = true; return; }
    const first = panel.hidden;
    panel.hidden = false;
    const accepted = g.accepted, running = g.running;
    $('#g3-risk').hidden = accepted;
    const log = $('#g3-log');
    log.hidden = !accepted || !g.log.length;
    if (accepted && g.log.length) {
      const text = g.log.join('\n');
      if (log.textContent !== text) { log.textContent = text; log.scrollTop = log.scrollHeight; }
    }
    $('#g3-status').textContent = accepted ? (G3_PHASE[g.phase] || '') : '';
    const action = $('#g3-action');
    if (!accepted) {
      action.textContent = 'Continuar';
      action.disabled = !$('#g3-accept').checked;
      action.dataset.kind = 'start';
    } else if (running) {
      action.textContent = 'Parar';
      action.disabled = false;
      action.dataset.kind = 'stop';
    } else {
      action.textContent = !g.available ? 'Componente ausente' : 'Iniciar transmissão (experimental)';
      action.disabled = !g.available;
      action.dataset.kind = 'start';
    }
    if (first) $('#g3-accept').checked = false;
  }

  function g3Action() {
    const g = snap.goggles3; if (!g) return;
    if (!g.accepted) { api.accept_goggles3().then(refresh); return; }
    if (g.running) api.stop_goggles3().then(refresh);
    else api.start_goggles3().then(r => { if (r && r.error) toast(r.error); return refresh(); });
  }

  const guideSteps = s => ['welcome', ...(s.checks.driver.needed ? ['driver'] : []), ...(s.checks.assistant && s.checks.assistant.needed ? ['assistant'] : []), ...(s.checks.screen.needed ? ['screen'] : []), 'cable',
    ...(s.displays.length > 1 ? ['display'] : []), 'flight', 'done'];

  function go(step) {
    const change = () => { guide.step = step; renderGuide(); };
    if (guide.open && guide.step !== step && document.body.classList.contains('guiding')) morph(change);
    else change();
  }
  function next() {
    const steps = guideSteps(snap);
    go(steps[Math.min(steps.indexOf(guide.step) + 1, steps.length - 1)]);
  }
  function openGuide(step) {
    guide.open = true;
    guide.step = step;
    $('#guide').classList.add('open');
    renderGuide();
    document.body.classList.add('guiding');
  }
  function closeGuide() {
    guide.open = false;
    $('#guide').classList.remove('open');
    document.body.classList.remove('guiding');
    if (!snap.onboarded) api.finish_setup().then(refresh);
  }
  // where a returning user lands in the guide
  function resumeStep(s) {
    if (s.phase === 'streaming') return 'done';
    if (!s.checks.driver.ok) return 'driver';
    if (s.checks.assistant && !s.checks.assistant.ok) return 'assistant';
    if (!s.checks.screen.ok) return 'screen';
    return s.checks.attached === false ? 'cable' : 'flight';
  }

  function renderGuide() {
    if (!guide.open) return;
    const s = snap, steps = guideSteps(s);
    const at = Math.max(steps.indexOf(guide.step), 0), step = steps[at];
    guide.step = step;
    $('#guide-title').textContent = GUIDE[step][0];
    $('#guide-text').textContent = GUIDE[step][1];
    once('dots', steps.length, () => $('#dots').replaceChildren(...steps.map(() => el('i'))));
    $$('#dots i').forEach((dot, i) => { dot.className = i === at ? 'current' : i < at ? 'past' : ''; });
    const picker = $('#guide-picker');
    picker.hidden = step !== 'display';
    thumbs(picker, s);

    // a detected step shows a check and waits for the user to continue
    let label = 'Continuar', kind = 'start', run = next, disabled = false, status = '', state = '';
    let look = { welcome: 'welcome', driver: 'driver', assistant: 'driver', screen: 'driver', cable: 'unplugged', display: 'idle', flight: 'idle', done: 'streaming' }[step];
    if (step === 'welcome') {
      label = 'Configurar';
    } else if (step === 'driver') {
      if (s.checks.driver.ok) [status, state, look] = ['Driver instalado', 'done', 'unplugged'];
      else [label, run, status, state] = ['Baixar DJI Assistant 2', () => api.open_link('driver'), 'Esperando o driver', 'waiting'];
    } else if (step === 'assistant') {
      if (s.checks.assistant.ok) [status, state, look] = ['DJI Assistant fechado', 'done', 'unplugged'];
      else [disabled, status, state] = [true, 'O DJI Assistant ainda está aberto', 'waiting'];
    } else if (step === 'screen') {
      if (s.checks.screen.ok) [status, state, look] = ['Gravação de tela permitida', 'done', 'unplugged'];
      else [label, run, status, state] = ['Abrir Ajustes', () => api.open_link('screen'), 'Esperando a permissão', 'waiting'];
    } else if (step === 'cable') {
      const d = s.device;
      if (s.checks.attached === true && d && d.tested === false) [status, state, look] = [`${d.model} conectados. ${untested(d)}`, 'warn', 'idle'];
      else if (s.checks.attached === true) [status, state, look] = [d ? `${d.model} conectados. ${firmware(d)}.` : 'Óculos conectados', 'done', 'idle'];
      else if (s.checks.attached === null) status = 'Este computador não consegue verificar a porta USB.';
      else [disabled, status, state] = [true, 'Esperando os óculos', 'waiting'];
    } else if (step === 'flight') {
      if (s.phase === 'streaming') return go('done');
      if (s.phase === 'error') {
        const fault = PROBLEMS[s.problem.code] || PROBLEMS.other;
        [label, run, state, look] = ['Tentar de novo', start, 'bad', 'error'];
        status = `${fault[0]}. ${fault[1] || s.problem.message.split('\n')[0]}`;
      } else if (active(s)) {
        [label, kind, run, state, look] = ['Cancelar', 'stop', stop, 'waiting', 'waiting'];
        status = s.phase === 'waiting' ? (PROBLEMS[s.problem.code] || PROBLEMS.other)[0] : (BUSY[s.phase] || ['Iniciando'])[0];
      } else {
        [label, run] = ['Iniciar transmissão', start];
      }
    } else if (step === 'done') {
      [label, run] = ['Pronto', closeGuide];
    }
    $('.guide .scene').dataset.state = look;
    const button = $('#guide-action');
    button.textContent = label;
    button.dataset.kind = kind;
    button.disabled = disabled;
    button.onclick = run;
    $('#guide-status').dataset.state = state;
    const line = $('#guide-status-text');
    if (line.textContent !== status) {
      line.textContent = status;
      line.classList.remove('fresh');
      void line.offsetWidth;
      line.classList.add('fresh');
    }
    const skip = $('#guide-skip');
    skip.textContent = s.onboarded ? 'Fechar' : 'Pular';
    skip.style.visibility = step === 'done' ? 'hidden' : '';
  }

  // stop drawing when nobody is looking, so a running stream keeps the GPU to itself
  function rest() {
    const idle = document.hidden || (snap && snap.phase === 'streaming' && !document.hasFocus());
    document.documentElement.classList.toggle('asleep', Boolean(idle));
  }

  // the footer button checks for a release, then installs the one it found
  async function checkUpdate(asked) {
    const button = $('#update');
    const found = await api.check_update();
    if (found.version) {
      button.textContent = `Atualizar para ${found.version}`;
      button.onclick = async () => {
        button.disabled = updating = true;
        button.textContent = `Baixando ${found.version}`;
        const result = await api.install_update();
        if (!result.error) return;
        toast(result.error);
        button.disabled = updating = false;
        button.textContent = `Atualizar para ${found.version}`;
      };
    } else if (asked) toast(found.error || `${snap.app.name} está atualizado`);
  }

  async function refresh() {
    snap = await api.snapshot();
    render();
  }

  function loop() {
    const again = () => setTimeout(loop, snap && active(snap) ? 1000 : 500);
    if (document.hidden) again();
    else refresh().catch(error => console.error(error)).finally(again);
  }

  async function boot(backend) {
    api = backend;
    for (const slot of $$('[data-scene]')) slot.append(scene());
    buildRows($('#basic'), BASIC);
    buildRows($('#advanced'), ADVANCED);
    for (const node of $$('[data-link]')) node.onclick = () => api.open_link(node.dataset.link);
    $('#diagnostics').onclick = () => api.diagnostics().then(() => toast('Diagnóstico copiado'));
    $('#open-guide').onclick = () => openGuide(resumeStep(snap));
    $('#guide-skip').onclick = closeGuide;
    $('#g3-action').onclick = g3Action;
    $('#g3-accept').onchange = () => { $('#g3-action').disabled = !$('#g3-accept').checked; };
    $('#g3-close').onclick = () => { api.stop_goggles3().then(refresh); $('#g3').hidden = true; };
    addEventListener('keydown', event => {
      if (!guide.open) return;
      if (event.key === 'Escape') closeGuide();
      if (event.key === 'Enter' && document.activeElement === document.body) $('#guide-action').click();
    });
    addEventListener('resize', placeThumb);
    for (const name of ['visibilitychange', 'focus', 'blur']) addEventListener(name, rest);
    $('#guide').hidden = false;
    $('#update').onclick = () => checkUpdate(true);
    await refresh();
    if (snap.app.updatable) checkUpdate(false);
    if (!snap.onboarded || params.has('step')) openGuide(params.get('step') || 'welcome');
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));
    loop();
  }

  // opened as a plain file, or with ?demo, the window runs on a simulated backend
  if (location.protocol === 'file:' || params.has('demo')) {
    const script = el('script', { src: 'demo.js' });
    script.onload = () => boot(window.demoBackend);
    document.head.append(script);
  } else if (window.pywebview && window.pywebview.api) {
    boot(window.pywebview.api);
  } else {
    window.addEventListener('pywebviewready', () => boot(window.pywebview.api), { once: true });
  }
})();
