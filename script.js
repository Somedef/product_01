document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initLottoApp();
  initScrollSpy();
});

/* -------------------------------------------
   1. Theme Toggle (다크 / 라이트 모드)
------------------------------------------- */
function initTheme() {
  const themeToggleBtn = document.getElementById('theme-toggle');
  if (!themeToggleBtn) return;

  const icon = themeToggleBtn.querySelector('i');
  
  const savedTheme = localStorage.getItem('theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  
  const currentTheme = savedTheme || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', currentTheme);
  updateThemeIcon(icon, currentTheme);

  themeToggleBtn.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const nextTheme = isDark ? 'light' : 'dark';
    
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('theme', nextTheme);
    updateThemeIcon(icon, nextTheme);
    
    showToast(`${nextTheme === 'dark' ? '다크' : '라이트'} 모드로 전환되었습니다.`);
  });
}

function updateThemeIcon(iconElement, theme) {
  if (!iconElement) return;
  if (theme === 'dark') {
    iconElement.className = 'fa-solid fa-sun';
  } else {
    iconElement.className = 'fa-solid fa-moon';
  }
}

/* -------------------------------------------
   2. Toast Notification
------------------------------------------- */
function showToast(message, iconClass = 'fa-solid fa-circle-info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <i class="${iconClass}"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  // 3초 후 DOM에서 제거
  setTimeout(() => {
    toast.remove();
  }, 3000);
}

/* -------------------------------------------
   3. Lotto Core Application
------------------------------------------- */
function initLottoApp() {
  // Elements
  const cage = document.getElementById('lotto-cage');
  const activeBallsContainer = document.getElementById('active-draw-balls');
  const gameCountSelect = document.getElementById('game-count');
  const fixedInput = document.getElementById('fixed-numbers');
  const excludeInput = document.getElementById('exclude-numbers');
  const ratioSelect = document.getElementById('even-odd-ratio');
  
  const btnDraw = document.getElementById('btn-draw');
  const btnReset = document.getElementById('btn-reset-machine');
  const btnQuickGen = document.getElementById('btn-quick-generate');
  const btnClearHistory = document.getElementById('btn-clear-history');
  
  const historyList = document.getElementById('history-list');
  const historyEmpty = document.getElementById('history-empty');

  if (!activeBallsContainer || !btnDraw) return;

  // App States
  let isDrawing = false;
  let history = JSON.parse(localStorage.getItem('lottoHistory') || '[]');
  let cageAnimationId = null;
  let isShaking = false;

  // Initialize Cage Balls
  createCageBalls();
  renderHistory();

  // Resize listener to re-populate cage balls safely
  window.addEventListener('resize', () => {
    if (!isShaking) createCageBalls();
  });

  // Action listeners
  btnDraw.addEventListener('click', () => {
    if (isDrawing) return;
    drawLottoSequence();
  });

  btnReset.addEventListener('click', () => {
    if (isDrawing) return;
    resetMachine();
  });

  btnQuickGen.addEventListener('click', () => {
    if (isDrawing) return;
    quickGenerate();
  });

  btnClearHistory.addEventListener('click', () => {
    if (isDrawing) return;
    if (confirm('모든 생성 이력을 삭제하시겠습니까?')) {
      history = [];
      localStorage.setItem('lottoHistory', JSON.stringify(history));
      renderHistory();
      showToast('생성 이력이 모두 삭제되었습니다.', 'fa-solid fa-trash');
    }
  });

  /* Cage Bouncing Logic */
  function createCageBalls() {
    const container = document.getElementById('cage-balls-container');
    if (!container) return;
    container.innerHTML = '';
    
    const ballColors = ['#facc15', '#3b82f6', '#ef4444', '#94a3b8', '#22c55e'];
    const numBalls = 24;
    
    for (let i = 0; i < numBalls; i++) {
      const ball = document.createElement('div');
      ball.className = 'cage-ball';
      ball.style.backgroundColor = ballColors[i % ballColors.length];
      
      const x = Math.random() * 85; 
      const y = Math.random() * 75; 
      ball.style.left = `${x}%`;
      ball.style.top = `${y}%`;
      
      container.appendChild(ball);
    }
  }

  function startCageShake() {
    if (isShaking) return;
    isShaking = true;
    if (cage) cage.classList.add('shaking');
    
    const statusText = document.getElementById('cage-status-text');
    if (statusText) statusText.textContent = '🎰 머신 가동 중... 번호 추출 중';
    
    const balls = document.querySelectorAll('.cage-ball');
    
    function animate() {
      if (!isShaking) return;
      
      balls.forEach(ball => {
        const currentX = parseFloat(ball.style.left);
        const currentY = parseFloat(ball.style.top);
        
        let nextX = currentX + (Math.random() - 0.5) * 18;
        let nextY = currentY + (Math.random() - 0.5) * 18;
        
        if (nextX < 4) nextX = 4;
        if (nextX > 91) nextX = 91;
        if (nextY < 4) nextY = 4;
        if (nextY > 82) nextY = 82;
        
        ball.style.left = `${nextX}%`;
        ball.style.top = `${nextY}%`;
      });
      
      cageAnimationId = setTimeout(animate, 50);
    }
    
    animate();
  }

  function stopCageShake(hasBalls = true) {
    isShaking = false;
    clearTimeout(cageAnimationId);
    if (cage) cage.classList.remove('shaking');
    
    const statusText = document.getElementById('cage-status-text');
    if (statusText) {
      statusText.textContent = hasBalls ? '✅ 추첨이 완료되었습니다!' : '대기 중...';
    }
  }

  /* Reset Machine */
  function resetMachine() {
    activeBallsContainer.innerHTML = '<span class="placeholder-text">추첨 시작 버튼을 누르면 실시간으로 공이 추출됩니다!</span>';
    createCageBalls();
    stopCageShake(false);
    showToast('추첨 머신이 초기화되었습니다.');
  }

  /* Parse inputs securely and extract valid lotto arrays */
  function parseFilterInputs() {
    const fixedArr = [];
    const excludeSet = new Set();

    // Parse Exclude
    const excludeStr = excludeInput ? excludeInput.value.trim() : '';
    if (excludeStr) {
      const parts = excludeStr.split(/[\s,]+/);
      parts.forEach(p => {
        const num = parseInt(p, 10);
        if (!isNaN(num) && num >= 1 && num <= 45) {
          excludeSet.add(num);
        }
      });
    }

    // Parse Fixed
    const fixedStr = fixedInput ? fixedInput.value.trim() : '';
    if (fixedStr) {
      const parts = fixedStr.split(/[\s,]+/);
      parts.forEach(p => {
        const num = parseInt(p, 10);
        if (!isNaN(num) && num >= 1 && num <= 45) {
          if (!excludeSet.has(num) && !fixedArr.includes(num)) {
            fixedArr.push(num);
          }
        }
      });
    }

    // Limit fixed numbers to max 5
    if (fixedArr.length > 5) {
      fixedArr.splice(5);
      showToast('고정수는 최대 5개까지만 반영됩니다.', 'fa-solid fa-triangle-exclamation');
    }

    return {
      fixed: fixedArr,
      exclude: excludeSet,
      evenOdd: ratioSelect ? ratioSelect.value : 'any'
    };
  }

  /* Single game lotto generation logic with safety limit */
  function generateSingleLotto(filters) {
    const { fixed, exclude, evenOdd } = filters;
    let attempts = 0;
    const maxAttempts = 500;

    // Create number pool
    let basePool = [];
    for (let i = 1; i < 46; i++) {
      if (!exclude.has(i)) {
        basePool.push(i);
      }
    }

    // Edge check: If base pool is too small to build a full 6-ball ticket
    if (basePool.length < 6) {
      throw new Error('제외수가 너무 많아 6개의 번호를 생성할 수 없습니다.');
    }

    // Filter fixed numbers to only those inside the pool
    const validFixed = fixed.filter(f => basePool.includes(f));
    const neededCount = 6 - validFixed.length;

    while (attempts < maxAttempts) {
      attempts++;
      const selectPool = basePool.filter(n => !validFixed.includes(n));
      const chosen = [...validFixed];

      // Shuffle and select
      for (let s = 0; s < neededCount; s++) {
        if (selectPool.length === 0) break;
        const randIndex = Math.floor(Math.random() * selectPool.length);
        chosen.push(selectPool[randIndex]);
        selectPool.splice(randIndex, 1);
      }

      // Sort numbers numerically
      chosen.sort((a, b) => a - b);

      // Validate against Even/Odd filter
      if (evenOdd === 'any') {
        return chosen;
      }

      const oddCount = chosen.filter(n => n % 2 !== 0).length;
      const evenCount = 6 - oddCount;

      if (evenOdd === 'balanced' && oddCount === 3 && evenCount === 3) {
        return chosen;
      }

      if (evenOdd === 'balanced-light' && 
          ((oddCount === 4 && evenCount === 2) || (oddCount === 2 && evenCount === 4))) {
        return chosen;
      }
    }

    // Fallback: If ratio settings couldn't be satisfied within max attempts
    const fallbackChosen = [...validFixed];
    const selectPool = basePool.filter(n => !validFixed.includes(n));
    for (let s = 0; s < neededCount; s++) {
      if (selectPool.length === 0) break;
      const randIndex = Math.floor(Math.random() * selectPool.length);
      fallbackChosen.push(selectPool[randIndex]);
      selectPool.splice(randIndex, 1);
    }
    fallbackChosen.sort((a, b) => a - b);
    return { numbers: fallbackChosen, bypassed: true };
  }

  /* Generate Lotto draw sequences with interval animation */
  function drawLottoSequence() {
    let filters;
    try {
      filters = parseFilterInputs();
    } catch (e) {
      showToast(e.message, 'fa-solid fa-circle-xmark');
      return;
    }

    const countToGenerate = parseInt(gameCountSelect.value, 10);
    const generatedGames = [];
    let containsBypassed = false;

    // Generate all requested tickets first
    for (let g = 0; g < countToGenerate; g++) {
      try {
        const result = generateSingleLotto(filters);
        if (result.bypassed) {
          generatedGames.push(result.numbers);
          containsBypassed = true;
        } else {
          generatedGames.push(result);
        }
      } catch (e) {
        showToast(e.message, 'fa-solid fa-circle-xmark');
        return;
      }
    }

    // Start drawing
    isDrawing = true;
    disableControls(true);
    startCageShake();

    activeBallsContainer.innerHTML = '';
    
    // First game numbers to draw sequentially
    const firstGameNumbers = generatedGames[0];
    let drawIndex = 0;

    if (countToGenerate > 1) {
      showToast('첫 번째 게임이 추첨됩니다. 전체 조합은 히스토리에서 즉시 확인하세요!');
    }

    function drawNextBall() {
      if (drawIndex >= 6) {
        // Drawing finished
        stopCageShake(true);
        isDrawing = false;
        disableControls(false);

        if (containsBypassed) {
          showToast('필터링 제약이 심해 일부 게임은 비율 필터 없이 생성되었습니다.', 'fa-solid fa-triangle-exclamation');
        } else {
          showToast('행운의 로또 번호 추첨이 완료되었습니다! 🍀', 'fa-solid fa-wand-magic-sparkles');
        }

        // Push to history database
        const timestamp = new Date().toLocaleString('ko-KR');
        generatedGames.forEach((gameNumbers, idx) => {
          history.unshift({
            id: Date.now() + idx,
            numbers: gameNumbers,
            date: timestamp
          });
        });

        // Slice history to keep only last 100 tickets
        if (history.length > 100) {
          history = history.slice(0, 100);
        }

        localStorage.setItem('lottoHistory', JSON.stringify(history));
        renderHistory();
        return;
      }

      const num = firstGameNumbers[drawIndex];
      const colorClass = getBallColorClass(num);

      // Create Ball element
      const ballElement = document.createElement('div');
      ballElement.className = `lotto-ball ${colorClass}`;
      ballElement.textContent = num;

      activeBallsContainer.appendChild(ballElement);
      drawIndex++;

      // Next draw interval
      setTimeout(drawNextBall, 600);
    }

    // Initial wait before first ball rolls out
    setTimeout(drawNextBall, 1500);
  }

  /* Quick generation (Instant, no animation delay) */
  function quickGenerate() {
    let filters;
    try {
      filters = parseFilterInputs();
    } catch (e) {
      showToast(e.message, 'fa-solid fa-circle-xmark');
      return;
    }

    const countToGenerate = parseInt(gameCountSelect.value, 10);
    const generatedGames = [];
    let containsBypassed = false;

    for (let g = 0; g < countToGenerate; g++) {
      try {
        const result = generateSingleLotto(filters);
        if (result.bypassed) {
          generatedGames.push(result.numbers);
          containsBypassed = true;
        } else {
          generatedGames.push(result);
        }
      } catch (e) {
        showToast(e.message, 'fa-solid fa-circle-xmark');
        return;
      }
    }

    // Instantly populate draw result row with the first game
    activeBallsContainer.innerHTML = '';
    generatedGames[0].forEach(num => {
      const ballElement = document.createElement('div');
      ballElement.className = `lotto-ball ${getBallColorClass(num)}`;
      ballElement.textContent = num;
      activeBallsContainer.appendChild(ballElement);
    });

    const timestamp = new Date().toLocaleString('ko-KR');
    generatedGames.forEach((gameNumbers, idx) => {
      history.unshift({
        id: Date.now() + idx,
        numbers: gameNumbers,
        date: timestamp
      });
    });

    if (history.length > 100) {
      history = history.slice(0, 100);
    }

    localStorage.setItem('lottoHistory', JSON.stringify(history));
    renderHistory();

    if (containsBypassed) {
      showToast('제약 필터 해제 후 번개가 가동되었습니다!', 'fa-solid fa-triangle-exclamation');
    } else {
      showToast('✨ 행운 번호가 즉시 생성되어 저장되었습니다!', 'fa-solid fa-bolt');
    }
  }

  /* Render History items */
  function renderHistory() {
    if (!historyList) return;
    historyList.innerHTML = '';

    if (history.length === 0) {
      if (historyEmpty) historyEmpty.style.display = 'flex';
      return;
    }

    if (historyEmpty) historyEmpty.style.display = 'none';

    history.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'history-item';
      li.style.cursor = 'pointer';
      li.title = '클릭하여 로또 번호 복사';

      // Odd/Even & Sum calculation
      const odds = item.numbers.filter(n => n % 2 !== 0).length;
      const evens = 6 - odds;
      const sum = item.numbers.reduce((acc, curr) => acc + curr, 0);

      // Render balls markup
      let ballsHtml = '';
      item.numbers.forEach(num => {
        ballsHtml += `<div class="lotto-ball ${getBallColorClass(num)}">${num}</div>`;
      });

      li.innerHTML = `
        <div class="history-item-top">
          <span class="game-badge">조합 #${history.length - index}</span>
          <span style="font-size: 0.75rem; color: var(--text-muted);">${item.date}</span>
        </div>
        <div class="history-item-balls">
          ${ballsHtml}
        </div>
        <div class="history-item-meta">
          <span>📊 홀짝: <strong>${odds}:${evens}</strong></span>
          <span>합계: <strong>${sum}</strong></span>
          <span style="margin-left: auto; color: var(--primary-color);"><i class="fa-regular fa-copy"></i> 복사</span>
        </div>
      `;

      // Copy on click
      li.addEventListener('click', () => {
        const textToCopy = item.numbers.join(', ');
        navigator.clipboard.writeText(textToCopy).then(() => {
          showToast(`📋 [ ${textToCopy} ] 클립보드 복사 완료!`, 'fa-solid fa-circle-check');
        }).catch(() => {
          showToast('복사에 실패했습니다.', 'fa-solid fa-circle-xmark');
        });
      });

      historyList.appendChild(li);
    });
  }

  function disableControls(disabled) {
    btnDraw.disabled = disabled;
    btnReset.disabled = disabled;
    btnQuickGen.disabled = disabled;
    if (btnClearHistory) btnClearHistory.disabled = disabled;
    if (gameCountSelect) gameCountSelect.disabled = disabled;
    if (fixedInput) fixedInput.disabled = disabled;
    if (excludeInput) excludeInput.disabled = disabled;
    if (ratioSelect) ratioSelect.disabled = disabled;

    if (disabled) {
      btnDraw.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 추첨 중...';
      btnDraw.style.opacity = '0.7';
    } else {
      btnDraw.innerHTML = '<i class="fa-solid fa-play"></i> 추첨 시작';
      btnDraw.style.opacity = '1';
    }
  }

  function getBallColorClass(num) {
    if (num >= 1 && num <= 10) return 'ball-yellow';
    if (num >= 11 && num <= 20) return 'ball-blue';
    if (num >= 21 && num <= 30) return 'ball-red';
    if (num >= 31 && num <= 40) return 'ball-grey';
    if (num >= 41 && num <= 45) return 'ball-green';
    return '';
  }
}

/* -------------------------------------------
   4. Active Nav ScrollSpy
------------------------------------------- */
function initScrollSpy() {
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.nav-link');

  window.addEventListener('scroll', () => {
    let current = '';
    const scrollY = window.pageYOffset;

    sections.forEach(section => {
      const sectionHeight = section.offsetHeight;
      const sectionTop = section.offsetTop - 100;
      if (scrollY >= sectionTop && scrollY < sectionTop + sectionHeight) {
        current = section.getAttribute('id');
      }
    });

    navLinks.forEach(link => {
      link.classList.remove('active');
      if (link.getAttribute('href') === `#${current}`) {
        link.classList.add('active');
      }
    });
  });
}