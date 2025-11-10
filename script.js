(function(){
  const poemEl = document.getElementById('poem');
  const timelineEl = document.getElementById('scroll-timeline');

  // Load configuration JSON
  fetch('poem-config.json')
    .then(r => r.json())
    .then(cfg => init(cfg))
    .catch(err => {
      poemEl.textContent = 'Failed to load poem-config.json. ' + err;
    });

  function normalizeText(t){
    if(typeof t !== 'string') return '';
    // Accept both "\n" and mistaken "/n" as line breaks
    // Also replace all asterisks with block characters globally
    return t
      .replace(/\/(n)/g, "\n")
      .replace(/\*/g, '█');
  }

  // Treat plain spaces as blank positions for animation semantics
  function isBlankChar(c){
    return c === ' ' || c === '\u00A0';
  }

  // Use two rAFs to ensure style/class changes land on distinct frames (prevents flicker)
  function onNextFrame(fn){
    requestAnimationFrame(() => requestAnimationFrame(fn));
  }

  function init(cfg){
    const settings = cfg.settings || {};
    const stages = cfg.stages || [];

    // Apply font settings from config
    if(settings.fontFamily) poemEl.style.fontFamily = settings.fontFamily;
    if(settings.fontSize) poemEl.style.fontSize = settings.fontSize;
    if(settings.lineHeight) poemEl.style.lineHeight = String(settings.lineHeight);
    // Optional layout sizing from config (for margins/premium feel)
    if(settings.maxWidth) poemEl.style.maxWidth = settings.maxWidth;
    if(settings.padding) poemEl.style.padding = settings.padding;

    const bufferCount = Number(settings.bufferSections || 0);

    // Determine layout mode (position tokens anywhere)
    const layoutMode = stages.some(s => Array.isArray(s.layout));
    if(layoutMode){
      poemEl.classList.add('positioned');
    }

    // Render initial (stage 0)
    const initialStage = stages[0] || {};
    if(layoutMode){
      renderLayout(initialStage.layout || []);
    } else {
      renderText(normalizeText(initialStage.text || ''));
    }

    // Build timeline with stage 0 first, then buffers and subsequent stages
    buildTimeline(stages.length, bufferCount);

    // Observe stage sections and morph when active section changes
    let currentStageIndex = 0;
    let busyUntil = 0;
    let pendingStageIndex = null; // queue the latest requested stage during animation

    function startMorphForStage(targetIdx){
      const now = performance.now();
      const forward = targetIdx > currentStageIndex;
      currentStageIndex = targetIdx;
      const targetStage = stages[targetIdx] || {};

      const effectiveOrder = (() => {
        // If stage defines its own order, use it. Otherwise use global.
        const baseOrder = targetStage.order || settings.order || 'left-to-right';
        if(baseOrder === 'custom' && Array.isArray(targetStage.customOrder)){
          return forward ? targetStage.customOrder : targetStage.customOrder.slice().reverse();
        }
        if(!forward){
          // reverse common orders when going backward
          if(baseOrder === 'left-to-right') return 'right-to-left';
          if(baseOrder === 'right-to-left') return 'left-to-right';
          // random stays random even backward
        }
        return baseOrder;
      })();

      let duration;
      if(layoutMode){
        duration = morphToLayout(targetStage.layout || [], effectiveOrder, settings);
      } else {
        duration = morphTo(normalizeText(targetStage.text || ''), effectiveOrder, null, settings);
      }
      busyUntil = now + duration + 50;

      // When animation finishes, if a newer stage was requested, jump to it
      setTimeout(() => {
        if(pendingStageIndex != null && performance.now() >= busyUntil){
          const nextIdx = pendingStageIndex;
          pendingStageIndex = null;
          startMorphForStage(nextIdx);
        }
      }, duration + 60);
    }

    const stageSections = Array.from(document.querySelectorAll('.section.stage'));

    function computeActiveStageIndex(){
      // Choose the stage whose center is closest to the viewport center
      const viewportCenter = window.innerHeight / 2;
      let bestIdx = currentStageIndex;
      let bestDist = Infinity;
      stageSections.forEach(sec => {
        const rect = sec.getBoundingClientRect();
        // Consider only sections currently on screen
        if(rect.bottom <= 0 || rect.top >= window.innerHeight) return;
        const secCenter = rect.top + (rect.height / 2);
        const dist = Math.abs(secCenter - viewportCenter);
        if(dist < bestDist){
          bestDist = dist;
          bestIdx = Number(sec.dataset.index);
        }
      });
      return bestIdx;
    }

    const observer = new IntersectionObserver(entries => {
      // Independently compute the most centered visible stage
      const targetIdx = computeActiveStageIndex();
      if(targetIdx === currentStageIndex) return;

      const now = performance.now();
      if(now < busyUntil){
        // Queue latest target; it will be processed right after current animation
        pendingStageIndex = targetIdx;
        return;
      }
      startMorphForStage(targetIdx);
    }, {threshold: [0.25, 0.5, 0.75]}); // Multiple thresholds to ensure robust callbacks

    stageSections.forEach(sec => observer.observe(sec));
  }

  // Create per-character spans for current text (inline layout)
  function renderText(text){
    poemEl.innerHTML = '';
    const chars = [...text];
    const frag = document.createDocumentFragment();
    chars.forEach((ch, i) => {
      const span = document.createElement('span');
      span.className = 'char';
      span.textContent = ch; // \n supported by pre-wrap
      span.dataset.idx = String(i);
      frag.appendChild(span);
    });
    poemEl.appendChild(frag);
  }

  // Render positioned tokens (layout mode)
  function renderLayout(layout){
    poemEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    layout.forEach((item, i) => {
      const token = document.createElement('div');
      token.className = 'token';
      token.dataset.id = item.id != null ? String(item.id) : String(i);
      token.dataset.anchor = item.anchor || 'center';
      token.style.left = (item.x ?? 50) + '%';
      token.style.top = (item.y ?? 50) + '%';
      if(item.fontSize) token.style.fontSize = item.fontSize;
      // per-character spans inside token
      const text = normalizeText(item.text || '');
      [...text].forEach((ch, j) => {
        const span = document.createElement('span');
        span.className = 'char';
        span.textContent = ch;
        span.dataset.idx = String(j);
        token.appendChild(span);
      });
      frag.appendChild(token);
    });
    poemEl.appendChild(frag);
  }

  // Build the scroll timeline sections
  function buildTimeline(stageCount, bufferCount){
    timelineEl.innerHTML = '';

    // Stage 0
    const s0 = document.createElement('div');
    s0.className = 'section stage';
    s0.dataset.index = '0';
    timelineEl.appendChild(s0);

    for(let b=0; b<bufferCount; b++){
      const buf = document.createElement('div');
      buf.className = 'section buffer';
      timelineEl.appendChild(buf);
    }

    // subsequent stages
    for(let i=1; i<stageCount; i++){
      const stage = document.createElement('div');
      stage.className = 'section stage';
      stage.dataset.index = String(i);
      timelineEl.appendChild(stage);

      for(let b=0; b<bufferCount; b++){
        const buf = document.createElement('div');
        buf.className = 'section buffer';
        timelineEl.appendChild(buf);
      }
    }
  }

  // Morph current characters (inline mode) to target text with per-letter fades
  function morphTo(targetText, order, customOrder, settings){
    const fadeOutMs = (settings.fadeOutMs != null) ? Number(settings.fadeOutMs) : 300;
    const fadeInMs = (settings.fadeInMs != null) ? Number(settings.fadeInMs) : 500;
    const staggerMs = (settings.staggerMs != null) ? Number(settings.staggerMs) : 40;

    const currentSpans = Array.from(poemEl.querySelectorAll('.char'));
    const currentChars = currentSpans.map(s => s.textContent);
    const targetChars = [...targetText];

    // Determine indices to change
    const maxLen = Math.max(currentChars.length, targetChars.length);
    const changeIndices = [];

    for(let i=0;i<maxLen;i++){
      const cur = currentChars[i] ?? null;
      const tar = targetChars[i] ?? null;
      if(cur !== tar){
        changeIndices.push(i);
      }
    }

    // Order of changes
    let ordered = changeIndices.slice();
    if(order === 'right-to-left'){
      ordered.reverse();
    } else if(order === 'random'){
      shuffle(ordered);
    } else if(order === 'custom' && Array.isArray(customOrder)){
      const set = new Set(customOrder);
      const rest = ordered.filter(i => !set.has(i));
      ordered = customOrder.concat(rest);
    } // default: left-to-right
    // Allow a simultaneous mode: all characters act at once
    const simultaneous = (order === 'simultaneous' || order === 'all-at-once');
    const useStagger = simultaneous ? 0 : staggerMs;
    const crossMs = (settings && settings.crossfadeMs != null) ? Number(settings.crossfadeMs) : Math.max(fadeOutMs, fadeInMs);

    poemEl.classList.add('animating');

    if(simultaneous){
      // Crossfade only the characters that change; leave unchanged letters intact
      const toReplace = [];
      const toDelete = [];
      const toInsert = [];
      ordered.forEach(idx => {
        const curSpan = currentSpans[idx];
        const tarRaw = targetChars[idx] ?? null;
        const tarChar = (tarRaw != null && isBlankChar(tarRaw)) ? null : tarRaw;
        if(curSpan && tarChar === null){
          toDelete.push(curSpan);
        } else if(curSpan && tarChar !== null){
          toReplace.push({ span: curSpan, char: tarChar });
        } else if(!curSpan && tarChar !== null){
          toInsert.push({ index: idx, char: tarChar });
        }
      });

      // Start all fades together
      toReplace.forEach(({span, char}) => {
        span.dataset.nextCh = char;
        span.classList.add('crossfade');
        span.style.setProperty('--fade-ms', crossMs + 'ms');
        onNextFrame(() => {
          // Start underlying fade-out and overlay fade-in in the same frame
          span.classList.add('fade-out');
          span.classList.add('crossfade-on');
        });
      });
      toDelete.forEach(span => {
        span.style.setProperty('--fade-ms', crossMs + 'ms');
        span.classList.add('fade-out');
      });
      toInsert.forEach(({index, char}) => {
        const newSpan = document.createElement('span');
        newSpan.className = 'char fade-out';
        newSpan.textContent = char;
        newSpan.style.setProperty('--fade-ms', crossMs + 'ms');
        insertAt(poemEl, newSpan, index);
        onNextFrame(() => {
          newSpan.classList.remove('fade-out');
          newSpan.classList.add('fade-in');
        });
      });

      // Finalize changes
      setTimeout(() => {
        toDelete.forEach(span => { span.remove(); });
        toReplace.forEach(({span, char}) => {
          span.textContent = char;
          span.classList.remove('fade-out','crossfade','crossfade-on');
          span.style.removeProperty('--fade-ms');
          span.style.removeProperty('opacity');
          delete span.dataset.nextCh;
        });
      }, crossMs);
    } else {
      // Original staggered behaviour
      ordered.forEach((idx, k) => {
        const delay = k * useStagger;
        setTimeout(() => {
          const curSpan = currentSpans[idx];
          const tarRaw = targetChars[idx] ?? null;
          const tarChar = (tarRaw != null && isBlankChar(tarRaw)) ? null : tarRaw;

          if(curSpan && tarChar === null){
            // Delete: fade out then remove
            curSpan.style.setProperty('--fade-ms', fadeOutMs + 'ms');
            curSpan.classList.add('fade-out');
            setTimeout(() => {
              curSpan.remove();
            }, fadeOutMs);
          } else if(!curSpan && tarChar !== null){
            // Insert: create span invisible then fade in
            const newSpan = document.createElement('span');
            newSpan.className = 'char fade-out';
            newSpan.textContent = tarChar;
            newSpan.style.setProperty('--fade-ms', fadeInMs + 'ms');
            insertAt(poemEl, newSpan, idx);
            onNextFrame(() => {
              newSpan.classList.remove('fade-out');
              newSpan.classList.add('fade-in');
            });
          } else if(curSpan && tarChar !== null){
            // Replace: fade out old char, swap, fade in new
            curSpan.style.setProperty('--fade-ms', fadeOutMs + 'ms');
            curSpan.classList.add('fade-out');
            setTimeout(() => {
              curSpan.textContent = tarChar;
              curSpan.classList.remove('fade-out');
              curSpan.style.setProperty('--fade-ms', fadeInMs + 'ms');
              curSpan.classList.add('fade-in');
              curSpan.style.removeProperty('opacity');
            }, fadeOutMs);
          }
        }, delay);
      });
    }

    const totalMs = (simultaneous ? crossMs : ((ordered.length * useStagger) + fadeOutMs + fadeInMs));
    setTimeout(() => {
      poemEl.classList.remove('animating');
      normalizeToTarget(poemEl, targetChars);
    }, totalMs + 50);

    return totalMs;
  }

  // Morph positioned layout tokens to target layout
  function morphToLayout(targetLayout, order, settings){
    const fadeOutMs = (settings.fadeOutMs != null) ? Number(settings.fadeOutMs) : 300;
    const fadeInMs = (settings.fadeInMs != null) ? Number(settings.fadeInMs) : 500;
    const staggerMs = (settings.staggerMs != null) ? Number(settings.staggerMs) : 40;

    const existingTokens = Array.from(poemEl.querySelectorAll('.token'));
    const byId = Object.create(null);
    existingTokens.forEach(t => { byId[t.dataset.id] = t; });

      const ops = []; // list of {type, token, indexWithinToken}

    // Handle updates and insertions
      targetLayout.forEach((item, i) => {
        const id = item.id != null ? String(item.id) : String(i);
        let token = byId[id];
        if(!token){
          // create new token invisible
          token = document.createElement('div');
          token.className = 'token fade-out';
          token.dataset.id = id;
          token.dataset.anchor = item.anchor || 'center';
          token.style.left = (item.x ?? 50) + '%';
          token.style.top = (item.y ?? 50) + '%';
          if(item.fontSize) token.style.fontSize = item.fontSize;
          token.style.setProperty('--fade-ms', fadeInMs + 'ms');
          poemEl.appendChild(token);
          // schedule a fade-in for the new token
          ops.push({ type: 'token-insert', token });
        } else {
          // update position if changed
          token.dataset.anchor = item.anchor || token.dataset.anchor || 'center';
          const prevLeft = parseFloat(token.style.left);
          const prevTop = parseFloat(token.style.top);
          const nextLeft = (item.x !== undefined && item.x !== null) ? item.x : (isNaN(prevLeft) ? 50 : prevLeft);
          const nextTop = (item.y !== undefined && item.y !== null) ? item.y : (isNaN(prevTop) ? 50 : prevTop);
          token.style.left = nextLeft + '%';
          token.style.top = nextTop + '%';
          if(item.fontSize) token.style.fontSize = item.fontSize;
        }

      const currentSpans = Array.from(token.querySelectorAll('.char'));
      const currentChars = currentSpans.map(s => s.textContent);
      const targetChars = [...normalizeText(item.text || '')];

      const maxLen = Math.max(currentChars.length, targetChars.length);
      const changeIndices = [];
      for(let k=0;k<maxLen;k++){
        const cur = currentChars[k] ?? null;
        const tar = targetChars[k] ?? null;
        if(cur !== tar) changeIndices.push(k);
      }

      let ordered = changeIndices.slice();
      if(order === 'right-to-left'){
        ordered.reverse();
      } else if(order === 'random'){
        shuffle(ordered);
      } // custom per token could be added later

      ordered.forEach(idx => {
        const tarRaw = targetChars[idx] ?? null;
        const tarChar = (tarRaw != null && isBlankChar(tarRaw)) ? null : tarRaw;
        ops.push({ type: 'char-change', token, idx, targetChar: tarChar });
      });

      // Mark extra removals beyond target length
      for(let k=targetChars.length; k<currentChars.length; k++){
        ops.push({ type: 'char-remove', token, idx: k });
      }
    });

    // Handle deletions of tokens not in target
    const targetIds = new Set(targetLayout.map((it, i) => it.id != null ? String(it.id) : String(i)));
    existingTokens.forEach(token => {
      if(!targetIds.has(token.dataset.id)){
        ops.push({ type: 'token-remove', token });
      }
    });

    poemEl.classList.add('animating');

    // Execute ops with stagger (or simultaneously)
    const simultaneous = (order === 'simultaneous' || order === 'all-at-once');
    const useStagger = simultaneous ? 0 : staggerMs;
    const crossMs = (settings && settings.crossfadeMs != null) ? Number(settings.crossfadeMs) : Math.max(fadeOutMs, fadeInMs);

    if(simultaneous){
      // Batch phase: compute operations
      const changes = [];
      const removals = [];
      const insertions = [];
      const tokenRemovals = [];
      const tokenInsertions = [];
      ops.forEach(op => {
        if(op.type === 'char-change'){
          const spans = Array.from(op.token.querySelectorAll('.char'));
          const curSpan = spans[op.idx];
          const tarChar = op.targetChar;
          if(curSpan && tarChar === null){
            removals.push(curSpan);
          } else if(curSpan && tarChar !== null){
            changes.push({ span: curSpan, char: tarChar });
          } else if(!curSpan && tarChar !== null){
            insertions.push({ token: op.token, index: op.idx, char: tarChar });
          }
        } else if(op.type === 'char-remove'){
          const spans = Array.from(op.token.querySelectorAll('.char'));
          const s = spans[op.idx];
          if(s) removals.push(s);
        } else if(op.type === 'token-remove'){
          tokenRemovals.push(op.token);
        } else if(op.type === 'token-insert'){
          tokenInsertions.push(op.token);
        }
      });

      // Crossfade changes simultaneously
      changes.forEach(({span, char}) => {
        span.dataset.nextCh = char;
        span.classList.add('crossfade');
        span.style.setProperty('--fade-ms', crossMs + 'ms');
        onNextFrame(() => {
          span.classList.add('fade-out');
          span.classList.add('crossfade-on');
        });
      });
      removals.forEach(s => {
        s.style.setProperty('--fade-ms', crossMs + 'ms');
        s.classList.add('fade-out');
      });
      insertions.forEach(({token, index, char}) => {
        const newSpan = document.createElement('span');
        newSpan.className = 'char fade-out';
        newSpan.textContent = char;
        newSpan.style.setProperty('--fade-ms', crossMs + 'ms');
        insertAt(token, newSpan, index);
        onNextFrame(() => {
          newSpan.classList.remove('fade-out');
          newSpan.classList.add('fade-in');
        });
      });
      tokenRemovals.forEach(t => {
        t.style.setProperty('--fade-ms', crossMs + 'ms');
        t.classList.add('fade-out');
      });
      // Fade in newly created tokens
      tokenInsertions.forEach(t => {
        t.style.setProperty('--fade-ms', crossMs + 'ms');
        onNextFrame(() => {
          t.classList.remove('fade-out');
          t.classList.add('fade-in');
        });
      });

      setTimeout(() => {
        removals.forEach(s => s.remove());
        tokenRemovals.forEach(t => t.remove());
        changes.forEach(({span, char}) => {
          span.textContent = char;
          span.classList.remove('fade-out', 'crossfade', 'crossfade-on');
          span.style.removeProperty('opacity');
          delete span.dataset.nextCh;
        });
      }, crossMs);
    } else {
      ops.forEach((op, k) => {
        const delay = k * useStagger;
        setTimeout(() => {
          if(op.type === 'char-change'){
            const spans = Array.from(op.token.querySelectorAll('.char'));
            const curSpan = spans[op.idx];
            const tarChar = op.targetChar;
            if(curSpan && tarChar === null){
              curSpan.style.setProperty('--fade-ms', fadeOutMs + 'ms');
              curSpan.classList.add('fade-out');
              setTimeout(() => { curSpan.remove(); }, fadeOutMs);
            } else if(!curSpan && tarChar !== null){
              const newSpan = document.createElement('span');
              newSpan.className = 'char fade-out';
              newSpan.textContent = tarChar;
              newSpan.style.setProperty('--fade-ms', fadeInMs + 'ms');
              insertAt(op.token, newSpan, op.idx);
              onNextFrame(() => {
                newSpan.classList.remove('fade-out');
                newSpan.classList.add('fade-in');
              });
            } else if(curSpan && tarChar !== null){
              curSpan.style.setProperty('--fade-ms', fadeOutMs + 'ms');
              curSpan.classList.add('fade-out');
              setTimeout(() => {
                curSpan.textContent = tarChar;
                curSpan.classList.remove('fade-out');
                curSpan.style.setProperty('--fade-ms', fadeInMs + 'ms');
                curSpan.classList.add('fade-in');
                curSpan.style.removeProperty('opacity');
              }, fadeOutMs);
            }
          } else if(op.type === 'char-remove'){
            const spans = Array.from(op.token.querySelectorAll('.char'));
            const s = spans[op.idx];
            if(s){
              s.style.setProperty('--fade-ms', fadeOutMs + 'ms');
              s.classList.add('fade-out');
              setTimeout(() => { s.remove(); }, fadeOutMs);
            }
          } else if(op.type === 'token-remove'){
            op.token.style.setProperty('--fade-ms', fadeOutMs + 'ms');
            op.token.classList.add('fade-out');
            setTimeout(() => { op.token.remove(); }, fadeOutMs);
          } else if(op.type === 'token-insert'){
            op.token.style.setProperty('--fade-ms', fadeInMs + 'ms');
            op.token.classList.remove('fade-out');
            op.token.classList.add('fade-in');
          }
        }, delay);
      });
    }

    const totalMs = (simultaneous ? crossMs : ((ops.length * useStagger) + fadeOutMs + fadeInMs));
    setTimeout(() => {
      poemEl.classList.remove('animating');
      // Normalize each token to target text
      targetLayout.forEach((item, i) => {
        const id = item.id != null ? String(item.id) : String(i);
        const token = poemEl.querySelector('.token[data-id="' + id + '"]');
        if(!token) return;
        const targetChars = [...normalizeText(item.text || '')];
        const spans = Array.from(token.querySelectorAll('.char'));
        // adjust length
        if(spans.length < targetChars.length){
          for(let k=spans.length; k<targetChars.length; k++){
            const s = document.createElement('span');
            s.className = 'char';
            s.textContent = targetChars[k];
            token.appendChild(s);
          }
        } else if(spans.length > targetChars.length){
          for(let k=targetChars.length; k<spans.length; k++){
            spans[k]?.remove();
          }
        }
        const finalSpans = Array.from(token.querySelectorAll('.char'));
        for(let k=0;k<targetChars.length;k++){
          finalSpans[k].textContent = targetChars[k];
          finalSpans[k].classList.remove('fade-out','fade-in','crossfade','crossfade-on');
          finalSpans[k].style.removeProperty('--fade-ms');
          finalSpans[k].style.removeProperty('opacity');
        }
        token.style.removeProperty('opacity');
      });
    }, totalMs + 50);

    return totalMs;
  }

  function normalizeToTarget(container, targetChars){
    const spans = Array.from(container.querySelectorAll('.char'));
    const currentLen = spans.length;
    const targetLen = targetChars.length;
    if(currentLen < targetLen){
      for(let i=currentLen; i<targetLen; i++){
        const s = document.createElement('span');
        s.className = 'char';
        s.textContent = targetChars[i];
        container.appendChild(s);
      }
    } else if(currentLen > targetLen){
      for(let i=targetLen; i<currentLen; i++){
        spans[i]?.remove();
      }
    }
    const finalSpans = Array.from(container.querySelectorAll('.char'));
    for(let i=0;i<targetChars.length;i++){
      finalSpans[i].textContent = targetChars[i];
      finalSpans[i].classList.remove('fade-out','fade-in','crossfade','crossfade-on');
      finalSpans[i].style.removeProperty('--fade-ms');
      finalSpans[i].style.removeProperty('opacity');
    }
  }

  function insertAt(container, node, index){
    const spans = container.querySelectorAll('.char');
    if(index >= spans.length){
      container.appendChild(node);
    } else {
      container.insertBefore(node, spans[index]);
    }
  }

  function shuffle(arr){
    for(let i=arr.length-1; i>0; i--){
      const j = Math.floor(Math.random()*(i+1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }
})();