(() => {
  const METHODS = [
    { name: '신용카드', days: 7, group: 'card', color: '#335337', dotClass: 'bg-light-primary', barClass: 'bg-light-primary' },
    { name: '네이버페이', days: 7, group: 'easy', color: '#00696B', dotClass: 'bg-light-secondary', barClass: 'bg-light-secondary' },
    { name: '카카오페이', days: 7, group: 'easy', color: '#C7A82F', dotClass: 'bg-[#C7A82F]', barClass: 'bg-[#C7A82F]' },
    { name: '토스페이', days: 7, group: 'easy', color: '#2C7A9B', dotClass: 'bg-[#2C7A9B]', barClass: 'bg-[#2C7A9B]' },
    { name: '가상계좌', days: 7, group: 'bank', color: '#904D00', dotClass: 'bg-light-warning', barClass: 'bg-light-warning' },
    { name: '페이코', days: 7, group: 'easy', color: '#A34818', dotClass: 'bg-light-tertiary-container', barClass: 'bg-light-tertiary-container' },
    { name: '내통장결제', days: 3, group: 'bank', color: '#6D599E', dotClass: 'bg-[#6D599E]', barClass: 'bg-[#6D599E]' }
  ];

  const PG_RATE = 0.033;
  const ROWS_KEY = 'ruah_settlement_rows_v1';
  const HOLIDAYS_KEY = 'ruah_settlement_holidays_v1';
  const $ = selector => document.querySelector(selector);

  let rows = readStorage(ROWS_KEY, []);
  let holidays = readStorage(HOLIDAYS_KEY, []);

  let activePeriod = 'd7'; // 'd7' | 'week' | 'next' | 'month'
  let activeView = 'matrix'; // 'matrix' | 'detail'
  let activeFilter = 'all'; // 'all' | 'cancelled' | method.name
  let activeDateFilter = ''; // '' or 'YYYY-MM-DD'
  let toastTimer = null;

  /* ── Storage ─────────────────────────────────────────────── */
  function readStorage(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return Array.isArray(value) ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage() {
    try {
      localStorage.setItem(ROWS_KEY, JSON.stringify(rows));
      localStorage.setItem(HOLIDAYS_KEY, JSON.stringify(holidays));
    } catch {
      showMessage('브라우저 저장 공간에 자료를 저장하지 못했습니다.', true);
    }
  }

  /* ── Formatting & Date Utilities ─────────────────────────── */
  function iso(date) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function localDate(value) {
    const [year, month, day] = String(value).split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  }

  function dateLabel(value) {
    if (!value) return '-';
    return new Intl.DateTimeFormat('ko-KR', {
      month: 'numeric', day: 'numeric', weekday: 'short'
    }).format(localDate(value));
  }

  function dotDate(value) {
    return String(value || '').replace(/-/g, '.');
  }

  function shortDotDate(value) {
    if (!value) return '';
    const [, m, d] = String(value).split('-');
    return `${m}.${d}`;
  }

  function shortDayLabel(value) {
    const d = localDate(value);
    const weekday = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return `${shortDotDate(value)} (${weekday})`;
  }

  function money(value) {
    return new Intl.NumberFormat('ko-KR').format(Math.round(value || 0));
  }

  function shortManWon(value) {
    const rounded = Math.round(value || 0);
    if (rounded === 0) return '0';
    if (Math.abs(rounded) >= 10000) {
      const man = rounded / 10000;
      return `${man >= 100 ? Math.round(man) : Number(man.toFixed(1))}만`;
    }
    return `${money(rounded)}원`;
  }

  function safeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function showMessage(text, isError = false) {
    const el = $('#message');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('text-light-error', isError);
    el.classList.toggle('text-light-primary', !isError);
  }

  function showToast(text) {
    const toast = $('#toast');
    const toastText = $('#toastText');
    if (!toast || !toastText) return;
    toastText.textContent = text;
    toast.classList.remove('hidden-toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add('hidden-toast');
    }, 2800);
  }

  /* ── Business Day & Settlement Math ──────────────────────── */
  function isBusinessDay(date) {
    const day = date.getDay();
    return day !== 0 && day !== 6 && !holidays.includes(iso(date));
  }

  function addBusinessDays(startDate, count) {
    const date = localDate(startDate);
    let added = 0;
    while (added < count) {
      date.setDate(date.getDate() + 1);
      if (isBusinessDay(date)) added++;
    }
    return iso(date);
  }

  function subtractBusinessDays(endDate, count) {
    const date = localDate(endDate);
    let sub = 0;
    while (sub < count) {
      date.setDate(date.getDate() - 1);
      if (isBusinessDay(date)) sub++;
    }
    return iso(date);
  }

  function dueDate(row) {
    const method = METHODS.find(item => item.name === row.method);
    return method ? addBusinessDays(row.paid_date, method.days) : '';
  }

  function fee(amount) {
    return Math.round((amount || 0) * PG_RATE);
  }

  function netAmount(amount) {
    return (amount || 0) - fee(amount || 0);
  }

  function getAsOf() {
    return $('#asOfDate').value || iso(new Date());
  }

  function getMonday(date) {
    const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    const day = copy.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    copy.setDate(copy.getDate() + diff);
    return copy;
  }

  function getPeriodInfo() {
    const asOf = getAsOf();
    const base = localDate(asOf);

    if (activePeriod === 'week' || activePeriod === 'next') {
      const monday = getMonday(base);
      if (activePeriod === 'next') monday.setDate(monday.getDate() + 7);
      const days = [];
      for (let i = 0; i < 5; i++) {
        const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12);
        if (!holidays.includes(iso(d))) days.push(iso(d));
      }
      if (!days.length) days.push(iso(monday));
      return {
        label: activePeriod === 'week' ? '이번 주 정산 예정 총액' : '다음 주 정산 예정 총액',
        timelineTitle: activePeriod === 'week' ? '이번 주 일자별 입금 예정 타임라인' : '다음 주 일자별 입금 예정 타임라인',
        days
      };
    }

    if (activePeriod === 'month') {
      const year = base.getFullYear();
      const month = base.getMonth();
      const days = [];
      const cursor = new Date(year, month, 1, 12);
      while (cursor.getMonth() === month) {
        if (isBusinessDay(cursor)) days.push(iso(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
      return {
        label: `${month + 1}월 전체 정산 예정 총액`,
        timelineTitle: `${month + 1}월 영업일별 입금 예정 타임라인`,
        days
      };
    }

    // Default: D+0 ~ D+7 business days
    const date = localDate(asOf);
    const days = [iso(date)];
    while (days.length < 8) {
      date.setDate(date.getDate() + 1);
      if (isBusinessDay(date)) days.push(iso(date));
    }
    return {
      label: 'D+0~D+7 정산 예정 총액',
      timelineTitle: 'D+0~D+7 일자별 입금 예정 타임라인',
      days
    };
  }

  /* ── Render Pipeline ─────────────────────────────────────── */
  function render() {
    const asOf = getAsOf();
    const period = getPeriodInfo();
    const days = period.days;
    const daySet = new Set(days);

    if (activeDateFilter && !daySet.has(activeDateFilter)) {
      activeDateFilter = '';
    }

    const byDay = Object.fromEntries(days.map(day => [
      day,
      Object.fromEntries(METHODS.map(m => [m.name, 0]))
    ]));
    const countByDay = Object.fromEntries(days.map(day => [day, 0]));
    const methodTotals = Object.fromEntries(METHODS.map(m => [m.name, 0]));
    const methodCounts = Object.fromEntries(METHODS.map(m => [m.name, 0]));

    const periodRows = [];
    let periodNetTotal = 0;
    let periodFeeTotal = 0;
    let periodCancelCount = 0;
    let periodCancelSum = 0;

    let todayNetTotal = 0;
    let todayCount = 0;
    const todayMethodTotals = {};

    for (const row of rows) {
      const due = dueDate(row);
      const net = netAmount(row.amount);
      const pgFee = fee(row.amount);
      const cancelled = Math.abs(row.cancelled || 0);

      if (due === asOf) {
        todayNetTotal += net;
        todayCount++;
        todayMethodTotals[row.method] = (todayMethodTotals[row.method] || 0) + net;
      }

      if (daySet.has(due)) {
        if (byDay[due] && byDay[due][row.method] !== undefined) {
          byDay[due][row.method] += net;
          countByDay[due]++;
          methodTotals[row.method] += net;
          methodCounts[row.method]++;
        }
        periodNetTotal += net;
        periodFeeTotal += pgFee;
        if (cancelled > 0) {
          periodCancelCount++;
          periodCancelSum += cancelled;
        }
        periodRows.push({
          ...row,
          due,
          fee: pgFee,
          net,
          cancelled,
          gross: row.gross ?? (row.amount + cancelled)
        });
      }
    }

    // Toggle clear button visibility
    const clearBtn = $('#clear-data-btn');
    if (clearBtn) clearBtn.classList.toggle('hidden', rows.length === 0);

    // 1. Render KPIs
    $('#kpi-total-label').textContent = period.label;
    $('#kpi-total-amount').textContent = `${money(periodNetTotal)}원`;
    $('#kpi-range-badge').textContent = days.length
      ? `${shortDotDate(days[0])} ~ ${shortDotDate(days[days.length - 1])}`
      : '기간 없음';
    $('#kpi-total-fee').textContent = `PG 수수료 ${money(periodFeeTotal)}원 차감 후`;

    $('#kpi-today-label').textContent = `기준일 입금 예정 (${shortDotDate(asOf)})`;
    $('#kpi-today-amount').textContent = `${money(todayNetTotal)}원`;
    if (todayCount > 0) {
      const topTodayMethods = Object.entries(todayMethodTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([name]) => name)
        .join('·');
      $('#kpi-today-sub').textContent = `${topTodayMethods} 등 ${money(todayCount)}건 입금 예정`;
    } else {
      $('#kpi-today-sub').textContent = '기준일 입금 예정 내역이 없습니다.';
    }

    $('#kpi-due-count').textContent = `${money(periodRows.length)}건`;
    $('#kpi-order-sub').textContent = periodCancelSum > 0
      ? `누적 주문 ${money(rows.length)}건 · 취소 차감 ${money(periodCancelSum)}원`
      : `누적 업로드 주문 ${money(rows.length)}건`;

    const cancelBadge = $('#kpi-cancel-badge');
    cancelBadge.innerHTML = `<span class="font-label text-label-md tabular-nums">취소 ${money(periodCancelCount)}건</span>`;
    cancelBadge.className = periodCancelCount > 0
      ? 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-warning-container text-light-on-warning-container whitespace-nowrap'
      : 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container text-light-on-surface-variant whitespace-nowrap';

    // 2. Render Method Breakdown
    renderMethodBreakdown(methodTotals, methodCounts, periodNetTotal);

    // 3. Render Timeline Chart
    $('#timeline-title').textContent = period.timelineTitle;
    renderTimeline(days, byDay, asOf);

    // 4. Render Table Section (Chips + Matrix + Detail)
    $('#tableTotalPill').textContent = `합계 ${money(periodNetTotal)}원`;
    renderFilterChips(periodRows, methodCounts, periodCancelCount);
    renderMatrixTable(days, byDay, periodNetTotal, asOf);
    renderDetailTable(periodRows, asOf);
    syncViewUI();

    // 5. Render Rules & Holidays
    renderRules();
    renderHolidays();
  }

  function renderMethodBreakdown(methodTotals, methodCounts, grandTotal) {
    const container = $('#methodBreakdown');
    const resetBtn = $('#reset-method-btn');
    resetBtn.classList.toggle('hidden', activeFilter === 'all');

    const sorted = [...METHODS].sort((a, b) => (methodTotals[b.name] || 0) - (methodTotals[a.name] || 0));
    const primaryList = sorted.slice(0, 3);
    const secondaryList = sorted.slice(3);

    const primaryHtml = primaryList.map(method => {
      const val = methodTotals[method.name] || 0;
      const count = methodCounts[method.name] || 0;
      const pct = grandTotal > 0 ? (val / grandTotal) * 100 : 0;
      const isActive = activeFilter === method.name;
      return `
        <button type="button" data-method="${method.name}" class="method-card ${isActive ? 'is-active' : ''} w-full text-left p-md rounded bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant transition-colors duration-state-change flex flex-col gap-sm">
          <div class="flex flex-wrap items-center justify-between gap-xs">
            <div class="flex items-center gap-sm">
              <span class="w-3 h-3 rounded-full shrink-0" style="background:${method.color}"></span>
              <span class="font-label text-label-lg text-light-on-surface">${method.name}</span>
              <span class="font-label text-label-sm text-light-on-surface-variant tabular-nums">${money(count)}건</span>
            </div>
            <span class="font-label text-label-lg text-light-on-surface tabular-nums whitespace-nowrap">${money(val)}원</span>
          </div>
          <div class="w-full h-2 rounded-full bg-light-surface-container-highest overflow-hidden">
            <div class="h-2 rounded-full transition-all duration-state-change" style="width:${pct.toFixed(1)}%;background:${method.color}"></div>
          </div>
          <div class="flex items-center justify-between gap-sm text-light-on-surface-variant">
            <span class="font-label text-label-md tabular-nums">비중 ${pct.toFixed(1)}% · D+${method.days} 영업일</span>
            <span class="font-label text-label-md tabular-nums">수수료 3.3%</span>
          </div>
        </button>`;
    }).join('');

    const secondaryHtml = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-sm">
        ${secondaryList.map(method => {
          const val = methodTotals[method.name] || 0;
          const count = methodCounts[method.name] || 0;
          const pct = grandTotal > 0 ? (val / grandTotal) * 100 : 0;
          const isActive = activeFilter === method.name;
          return `
            <button type="button" data-method="${method.name}" class="method-card ${isActive ? 'is-active' : ''} text-left p-md rounded bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant transition-colors duration-state-change flex flex-col gap-xs">
              <div class="flex items-center justify-between gap-xs">
                <span class="inline-flex items-center gap-xs font-label text-label-md text-light-on-surface-variant">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${method.color}"></span>
                  ${method.name} (${pct.toFixed(1)}%)
                </span>
                <span class="font-label text-label-sm text-light-on-surface-variant tabular-nums">${money(count)}건</span>
              </div>
              <span class="font-label text-label-lg text-light-on-surface tabular-nums">${money(val)}원</span>
              <span class="font-label text-label-md text-light-on-surface-variant tabular-nums">D+${method.days} 영업일 · 3.3%</span>
            </button>`;
        }).join('')}
      </div>`;

    container.innerHTML = primaryHtml + secondaryHtml;

    container.querySelectorAll('[data-method]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.method;
        activeFilter = activeFilter === m ? 'all' : m;
        render();
      });
    });
  }

  function renderTimeline(days, byDay, asOf) {
    const chartEl = $('#timelineChart');
    const noteEl = $('#timelineNote');
    const pillEl = $('#activeDatePill');

    noteEl.textContent = holidays.length
      ? `주말 및 등록 공휴일 ${holidays.length}일을 제외한 영업일 기준으로 입금 예정일이 자동 계산됩니다.`
      : '주말을 제외한 영업일 기준으로 입금 예정일이 자동 계산됩니다. 공휴일이 있으면 아래 달력에 추가해 주세요.';

    if (activeDateFilter) {
      pillEl.classList.remove('hidden');
      pillEl.innerHTML = `${shortDayLabel(activeDateFilter)} 필터 <button type="button" id="clear-date-filter" class="ml-1 hover:opacity-80" aria-label="날짜 필터 해제">×</button>`;
      $('#clear-date-filter').addEventListener('click', () => {
        activeDateFilter = '';
        render();
      });
    } else {
      pillEl.classList.add('hidden');
      pillEl.innerHTML = '';
    }

    const dayStats = days.map((day, index) => {
      let card = 0;
      let easy = 0;
      let bank = 0;
      const breakdown = [];
      for (const m of METHODS) {
        const v = byDay[day][m.name] || 0;
        if (v > 0) breakdown.push(`${m.name} ${money(v)}원`);
        if (m.group === 'card') card += v;
        else if (m.group === 'easy') easy += v;
        else bank += v;
      }
      return { day, index, card, easy, bank, total: card + easy + bank, breakdown };
    });

    const maxTotal = Math.max(...dayStats.map(s => s.total), 1);
    const maxBarHeight = 165;
    const isScrollable = days.length > 8;

    const colsHtml = dayStats.map(stat => {
      const isToday = stat.day === asOf;
      const isSelected = activeDateFilter === stat.day;
      const cardH = stat.card > 0 ? Math.max(4, Math.round((stat.card / maxTotal) * maxBarHeight)) : 0;
      const easyH = stat.easy > 0 ? Math.max(4, Math.round((stat.easy / maxTotal) * maxBarHeight)) : 0;
      const bankH = stat.bank > 0 ? Math.max(4, Math.round((stat.bank / maxTotal) * maxBarHeight)) : 0;
      const tooltip = stat.breakdown.length ? `${dotDate(stat.day)}: ${stat.breakdown.join(' / ')}` : `${dotDate(stat.day)}: 입금 예정 없음`;

      return `
        <button type="button" data-due-day="${stat.day}" title="${safeText(tooltip)}"
          class="timeline-col ${isSelected ? 'is-selected' : ''} flex flex-col items-center gap-sm group focus:outline-none ${isScrollable ? 'min-w-[64px] shrink-0' : 'flex-1 min-w-0'}">
          <span class="font-label text-label-md ${isToday || isSelected ? 'text-light-primary' : 'text-light-on-surface'} tabular-nums whitespace-nowrap">
            ${stat.total > 0 ? shortManWon(stat.total) : '–'}
          </span>
          <div class="timeline-bar-wrap w-full max-w-[52px] min-h-[6px] flex flex-col justify-end rounded-sm overflow-hidden ${isToday ? 'border border-light-primary' : ''} ${stat.total === 0 ? 'bg-light-surface-container-highest h-[6px]' : 'bg-light-surface-container'} group-hover:opacity-90 transition-all duration-state-change">
            ${bankH ? `<div class="bg-light-warning w-full" style="height:${bankH}px"></div>` : ''}
            ${easyH ? `<div class="bg-light-secondary w-full" style="height:${easyH}px"></div>` : ''}
            ${cardH ? `<div class="bg-light-primary w-full" style="height:${cardH}px"></div>` : ''}
          </div>
          <div class="flex flex-col items-center">
            <span class="font-label text-label-md ${isToday || isSelected ? 'text-light-primary' : 'text-light-on-surface-variant'} tabular-nums whitespace-nowrap">
              ${shortDotDate(stat.day)}${isToday ? ' (오늘)' : ''}
            </span>
            ${activePeriod === 'd7' ? `<span class="font-mono text-label-sm text-light-on-surface-variant">D+${stat.index}</span>` : ''}
          </div>
        </button>`;
    }).join('');

    chartEl.innerHTML = `<div class="w-full flex items-end gap-sm ${isScrollable ? 'overflow-x-auto pb-sm' : 'justify-between'}">${colsHtml}</div>`;

    chartEl.querySelectorAll('[data-due-day]').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = btn.dataset.dueDay;
        activeDateFilter = activeDateFilter === d ? '' : d;
        render();
      });
    });
  }

  function renderFilterChips(periodRows, methodCounts, cancelCount) {
    const container = $('#filterChips');
    const chips = [
      { key: 'all', label: `전체 (${money(periodRows.length)})` },
      ...METHODS.map(m => ({ key: m.name, label: `${m.name}${methodCounts[m.name] ? ` (${money(methodCounts[m.name])})` : ''}` })),
      { key: 'cancelled', label: `취소 차감 (${money(cancelCount)})`, isWarning: true }
    ];

    container.innerHTML = chips.map(chip => {
      const isMatch = activeFilter === chip.key;
      const cls = isMatch
        ? 'bg-light-primary text-light-on-primary border-light-primary'
        : chip.isWarning
          ? 'bg-light-surface-container-low text-light-tertiary border-light-outline-variant hover:bg-light-warning-container'
          : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface';
      return `<button type="button" data-filter="${chip.key}" class="px-md py-xs rounded-full border font-label text-label-md transition-colors duration-state-change ${cls}">${chip.label}</button>`;
    }).join('');

    container.querySelectorAll('[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter;
        if (activeFilter === 'cancelled') activeView = 'detail';
        render();
      });
    });
  }

  function renderMatrixTable(days, byDay, grandTotal, asOf) {
    const head = $('#matrixHead');
    const body = $('#matrixBody');

    head.innerHTML = `
      <tr>
        <th scope="col" class="px-md py-md text-light-on-surface-variant whitespace-nowrap font-label text-label-md">정산 예정일</th>
        ${METHODS.map(m => {
          const isColActive = activeFilter === m.name;
          return `<th scope="col" class="px-md py-md text-right whitespace-nowrap font-label text-label-md ${isColActive ? 'bg-light-surface-container text-light-primary' : 'text-light-on-surface-variant'}">${m.name}</th>`;
        }).join('')}
        <th scope="col" class="px-md py-md text-right text-light-on-surface whitespace-nowrap font-label text-label-md">합계</th>
      </tr>`;

    const visibleDays = activeDateFilter ? days.filter(d => d === activeDateFilter) : days;

    const rowsHtml = visibleDays.map((day, idx) => {
      const dayTotal = METHODS.reduce((sum, m) => sum + (byDay[day][m.name] || 0), 0);
      const isToday = day === asOf;
      const originalIndex = days.indexOf(day);
      return `
        <tr class="${isToday ? 'bg-light-surface-container-low/70' : ''} hover:bg-light-surface-container-low transition-colors duration-state-change">
          <td class="px-md py-md whitespace-nowrap">
            <div class="flex flex-col">
              <span class="font-mono text-mono-md ${isToday ? 'text-light-primary font-semibold' : 'text-light-on-surface'} tabular-nums">${dotDate(day)}</span>
              <span class="font-label text-label-sm text-light-on-surface-variant">${shortDayLabel(day)}${activePeriod === 'd7' ? ` · D+${originalIndex}` : ''}${isToday ? ' · 기준일' : ''}</span>
            </div>
          </td>
          ${METHODS.map(m => {
            const val = byDay[day][m.name] || 0;
            const isColActive = activeFilter === m.name;
            const colCls = isColActive ? 'bg-light-surface-container/60' : '';
            const valCls = val > 0 ? 'text-light-primary font-semibold' : 'text-light-on-surface-variant/60';
            return `<td class="px-md py-md text-right whitespace-nowrap font-body text-body-md tabular-nums ${colCls} ${valCls}">${val > 0 ? `${money(val)}원` : '–'}</td>`;
          }).join('')}
          <td class="px-md py-md text-right whitespace-nowrap font-label text-label-lg tabular-nums ${dayTotal > 0 ? 'text-light-on-surface' : 'text-light-on-surface-variant/60'}">
            ${dayTotal > 0 ? `${money(dayTotal)}원` : '–'}
          </td>
        </tr>`;
    }).join('');

    const visibleTotal = visibleDays.reduce(
      (sum, d) => sum + METHODS.reduce((s, m) => s + (byDay[d][m.name] || 0), 0),
      0
    );

    const footerRow = `
      <tr class="bg-light-surface-container font-semibold">
        <td class="px-md py-md font-label text-label-lg text-light-on-surface">합계</td>
        ${METHODS.map(m => {
          const sum = visibleDays.reduce((acc, d) => acc + (byDay[d][m.name] || 0), 0);
          const isColActive = activeFilter === m.name;
          return `<td class="px-md py-md text-right whitespace-nowrap font-label text-label-lg tabular-nums ${isColActive ? 'text-light-primary' : 'text-light-on-surface'}">${money(sum)}원</td>`;
        }).join('')}
        <td class="px-md py-md text-right whitespace-nowrap font-label text-label-lg text-light-primary tabular-nums">${money(visibleTotal)}원</td>
      </tr>`;

    body.innerHTML = rowsHtml + footerRow;
  }

  function renderDetailTable(periodRows, asOf) {
    const body = $('#detailBody');
    const query = ($('#settlement-search')?.value || '').trim().toLowerCase();

    const filtered = periodRows
      .filter(row => {
        if (activeDateFilter && row.due !== activeDateFilter) return false;
        if (activeFilter === 'cancelled' && row.cancelled <= 0) return false;
        if (activeFilter !== 'all' && activeFilter !== 'cancelled' && row.method !== activeFilter) return false;
        if (query) {
          const hay = `${row.due} ${row.paid_date} ${row.method} ${row.order_no || ''} ${row.product_code || ''}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => a.due.localeCompare(b.due) || b.paid_date.localeCompare(a.paid_date));

    if (!filtered.length) {
      body.innerHTML = `
        <tr>
          <td colspan="7" class="px-xl py-2xl text-center font-body text-body-md text-light-on-surface-variant">
            ${rows.length === 0
              ? '아직 업로드된 주문 엑셀 자료가 없습니다. 상단에서 엑셀 파일을 드래그하거나 "샘플 체험"을 눌러 확인해 보세요.'
              : '선택한 필터 조건에 해당하는 정산 내역이 없습니다.'}
          </td>
        </tr>`;
      return;
    }

    const displayRows = filtered.slice(0, 150);
    body.innerHTML = displayRows.map(row => {
      let badgeHtml;
      if (row.cancelled > 0) {
        badgeHtml = `<span role="status" class="inline-flex items-center px-md py-xs rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-md">취소 차감</span>`;
      } else if (row.due < asOf) {
        badgeHtml = `<span role="status" class="inline-flex items-center px-md py-xs rounded-full bg-light-success-container text-light-on-success-container font-label text-label-md">입금 완료</span>`;
      } else if (row.due === asOf) {
        badgeHtml = `<span role="status" class="inline-flex items-center px-md py-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-md">오늘 입금</span>`;
      } else {
        badgeHtml = `<span role="status" class="inline-flex items-center px-md py-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md">정산 예정</span>`;
      }

      const subMeta = [
        row.order_no ? `주문 ${safeText(row.order_no)}` : '',
        row.cancelled > 0 ? `취소 -${money(row.cancelled)}원` : ''
      ].filter(Boolean).join(' · ');

      return `
        <tr class="hover:bg-light-surface-container-low transition-colors duration-state-change">
          <td class="px-md py-md whitespace-nowrap">
            <span class="font-mono text-mono-md ${row.cancelled > 0 ? 'text-light-tertiary' : 'text-light-on-surface'} tabular-nums">${dotDate(row.due)}</span>
          </td>
          <td class="px-md py-md">
            <div class="flex flex-col">
              <span class="font-label text-label-lg text-light-on-surface">${safeText(row.method)}</span>
              ${subMeta ? `<span class="font-label text-label-md ${row.cancelled > 0 ? 'text-light-tertiary' : 'text-light-on-surface-variant'}">${subMeta}</span>` : ''}
            </div>
          </td>
          <td class="px-md py-md whitespace-nowrap">
            <span class="font-mono text-mono-md text-light-on-surface-variant tabular-nums">${shortDayLabel(row.paid_date)}</span>
          </td>
          <td class="px-md py-md text-right whitespace-nowrap font-body text-body-md text-light-on-surface tabular-nums">${money(row.amount)}원</td>
          <td class="px-md py-md text-right whitespace-nowrap font-body text-body-md text-light-on-surface-variant tabular-nums">-${money(row.fee)}원</td>
          <td class="px-md py-md text-right whitespace-nowrap font-label text-label-lg ${row.cancelled > 0 ? 'text-light-tertiary' : 'text-light-primary'} tabular-nums">${money(row.net)}원</td>
          <td class="px-md py-md text-center whitespace-nowrap">${badgeHtml}</td>
        </tr>`;
    }).join('') + (filtered.length > 150
      ? `<tr><td colspan="7" class="px-md py-md text-center font-label text-label-md text-light-on-surface-variant bg-light-surface-container-low">상위 150건 표시 중 (전체 ${money(filtered.length)}건 · 전체 내역은 '정산 내역 내보내기'로 확인하세요)</td></tr>`
      : '');
  }

  function syncViewUI() {
    const isMatrix = activeView === 'matrix';
    $('#matrixView').classList.toggle('hidden', !isMatrix);
    $('#detailView').classList.toggle('hidden', isMatrix);

    document.querySelectorAll('.view-tab').forEach(tab => {
      const match = tab.dataset.view === activeView;
      tab.setAttribute('aria-selected', String(match));
      tab.classList.toggle('bg-light-surface-container-lowest', match);
      tab.classList.toggle('text-light-primary', match);
      tab.classList.toggle('border', match);
      tab.classList.toggle('border-light-outline-variant', match);
      tab.classList.toggle('text-light-on-surface-variant', !match);
    });
  }

  function renderRules() {
    $('#rulesGrid').innerHTML = METHODS.map(method => `
      <div class="flex items-center justify-between gap-sm p-md rounded bg-light-surface-container-low border border-light-outline-variant">
        <span class="inline-flex items-center gap-sm font-label text-label-lg text-light-on-surface">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${method.color}"></span>
          ${method.name}
        </span>
        <span class="font-mono text-mono-md text-light-primary tabular-nums">D+${method.days}영업일</span>
      </div>`).join('');
  }

  function renderHolidays() {
    const list = $('#holidayList');
    $('#holidayCountBadge').textContent = `${holidays.length}일`;

    list.innerHTML = holidays.length
      ? [...holidays].sort().map(day => `
          <span class="inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-md text-light-on-surface">
            ${dateLabel(day)}
            <button type="button" data-holiday="${day}" aria-label="공휴일 삭제" class="text-light-tertiary hover:text-light-error text-title-md leading-none ml-1">×</button>
          </span>`).join('')
      : `<span class="font-body text-body-md text-light-on-surface-variant">등록된 공휴일이 없습니다.</span>`;

    list.querySelectorAll('[data-holiday]').forEach(btn => {
      btn.addEventListener('click', () => {
        holidays = holidays.filter(d => d !== btn.dataset.holiday);
        saveStorage();
        render();
      });
    });
  }

  /* ── Excel Import ────────────────────────────────────────── */
  function normalizeMethod(value) {
    const key = String(value ?? '').trim().toLowerCase().replace(/[\s_-]/g, '');
    const aliases = {
      '신용카드': '신용카드', '카드': '신용카드', '신용체크카드': '신용카드', 'creditcard': '신용카드',
      '가상계좌': '가상계좌', '무통장입금': '가상계좌', '무통장': '가상계좌', 'virtualaccount': '가상계좌',
      '카카오페이': '카카오페이', '카카오': '카카오페이', 'kakaopay': '카카오페이',
      '네이버페이': '네이버페이', '네이버': '네이버페이', 'naverpay': '네이버페이',
      '페이코': '페이코', 'payco': '페이코',
      '토스페이': '토스페이', '토스': '토스페이', 'tosspay': '토스페이',
      '내통장결제': '내통장결제'
    };
    return aliases[key] || '';
  }

  function parseDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return iso(value);

    if (typeof value === 'number' && window.XLSX) {
      const parts = XLSX.SSF.parse_date_code(value);
      if (parts) {
        return `${parts.y}-${String(parts.m).padStart(2, '0')}-${String(parts.d).padStart(2, '0')}`;
      }
    }

    const text = String(value ?? '').trim();
    let match = text.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
    if (match) {
      return `${match[1]}-${String(+match[2]).padStart(2, '0')}-${String(+match[3]).padStart(2, '0')}`;
    }

    match = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    return match
      ? `${match[3]}-${String(+match[1]).padStart(2, '0')}-${String(+match[2]).padStart(2, '0')}`
      : '';
  }

  function parseMoney(value) {
    if (typeof value === 'number') return Math.round(value);
    const number = Number(String(value ?? '').replace(/[₩,\s원]/g, ''));
    return Number.isFinite(number) ? Math.round(number) : NaN;
  }

  function findColumn(header, names) {
    const normalized = header.map(value => String(value ?? '').replace(/\s/g, ''));
    return names.map(name => normalized.indexOf(name)).find(index => index >= 0) ?? -1;
  }

  async function importWorkbook(file) {
    if (!window.XLSX) throw new Error('엑셀 읽기 도구를 불러오지 못했습니다. 페이지를 새로고침해 주세요.');
    if (!/\.(xlsx|xls)$/i.test(file.name)) throw new Error('.xlsx 또는 .xls 엑셀 파일을 선택해 주세요.');

    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error('엑셀 시트를 찾지 못했습니다.');

    const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
    let headerRow = -1;

    for (let index = 0; index < Math.min(matrix.length, 25); index++) {
      if (
        findColumn(matrix[index], ['입금일', '결제일', '결제일시']) >= 0 &&
        findColumn(matrix[index], ['결제방법', '결제수단']) >= 0
      ) {
        headerRow = index;
        break;
      }
    }

    if (headerRow < 0) throw new Error('첫 번째 시트에서 입금일과 결제방법 열을 찾지 못했습니다.');

    const header = matrix[headerRow];
    const dateCol = findColumn(header, ['입금일', '결제일', '결제일시']);
    const methodCol = findColumn(header, ['결제방법', '결제수단']);
    const amountCol = findColumn(header, ['결제금액(상품별)', '결제금액', '결제금액합계']);
    const cancelCol = findColumn(header, ['주문취소금액(상품별)', '주문취소금액', '취소금액']);
    const orderCol = findColumn(header, ['주문번호']);
    const productCol = findColumn(header, ['상품코드']);
    const qtyCol = findColumn(header, ['주문수량']);

    if ([dateCol, methodCol, amountCol].some(index => index < 0)) {
      throw new Error('정산에 필요한 입금일·결제방법·결제금액 열을 찾지 못했습니다.');
    }

    const occurrences = new Map();
    const imported = [];
    let skipped = 0;

    for (const record of matrix.slice(headerRow + 1)) {
      if (!record.some(value => value !== '' && value != null)) continue;

      const paidDate = parseDate(record[dateCol]);
      const method = normalizeMethod(record[methodCol]);
      const gross = parseMoney(record[amountCol]);
      const cancelled = cancelCol < 0 ? 0 : parseMoney(record[cancelCol]);

      if (!paidDate || !method || !Number.isFinite(gross) || !Number.isFinite(cancelled)) {
        skipped++;
        continue;
      }

      const absCancel = Math.abs(cancelled);
      const amount = gross - absCancel;
      const orderNo = orderCol < 0 ? '' : String(record[orderCol] ?? '').trim();
      const productCode = productCol < 0 ? '' : String(record[productCol] ?? '').trim();
      const qty = qtyCol < 0 ? '' : record[qtyCol];

      const identity = JSON.stringify([
        orderNo, productCode, paidDate, method, gross, cancelled, qty
      ]);
      const occurrence = occurrences.get(identity) || 0;
      occurrences.set(identity, occurrence + 1);

      imported.push({
        id: `${identity}#${occurrence}`,
        paid_date: paidDate,
        method,
        amount,
        gross,
        cancelled: absCancel,
        order_no: orderNo,
        product_code: productCode
      });
    }

    if (!imported.length) throw new Error('정산에 사용할 수 있는 주문 행이 없습니다.');

    // Replace sample data automatically if only sample rows were loaded
    if (rows.length && rows.every(r => r.is_sample)) {
      rows = [];
    }

    const existingIds = new Set(rows.map(row => row.id));
    const freshRows = imported.filter(row => !existingIds.has(row.id));
    rows = [...rows, ...freshRows];
    saveStorage();
    render();

    return { fileName: file.name, added: freshRows.length, skipped };
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    showMessage(
      files.length === 1
        ? '엑셀 파일을 읽고 있습니다…'
        : `엑셀 파일 ${files.length}개를 읽고 있습니다…`
    );

    if (files.length === 1) {
      try {
        const result = await importWorkbook(files[0]);
        showMessage(
          `${result.fileName}: ${result.added}건 추가` +
          (result.skipped ? ` · 필수 정보 누락 또는 미지원 결제수단 ${result.skipped}건 제외` : '')
        );
      } catch (error) {
        showMessage(error.message || '엑셀 파일을 읽지 못했습니다.', true);
      }
      return;
    }

    let totalAdded = 0;
    let totalSkipped = 0;
    let successCount = 0;
    const errors = [];

    for (const file of files) {
      try {
        const result = await importWorkbook(file);
        totalAdded += result.added;
        totalSkipped += result.skipped;
        successCount++;
      } catch (error) {
        errors.push(`${file.name}(${error.message || '읽기 실패'})`);
      }
    }

    if (errors.length && !successCount) {
      showMessage(`업로드 실패: ${errors.join(', ')}`, true);
      return;
    }

    const summary = [
      `${successCount}개 파일 처리: ${totalAdded}건 추가`,
      totalSkipped ? `필수 정보 누락 또는 미지원 결제수단 ${totalSkipped}건 제외` : '',
      errors.length ? `실패 ${errors.length}건(${errors.join(', ')})` : ''
    ].filter(Boolean).join(' · ');

    showMessage(summary, errors.length > 0);
  }

  /* ── Excel Export ────────────────────────────────────────── */
  function exportSettlementWorkbook() {
    if (!window.XLSX) {
      showToast('엑셀 내보내기 도구를 불러오지 못했습니다.');
      return;
    }

    const asOf = getAsOf();
    const period = getPeriodInfo();
    const days = period.days;
    const daySet = new Set(days);

    const byDay = Object.fromEntries(days.map(d => [d, Object.fromEntries(METHODS.map(m => [m.name, 0]))]));
    const detailData = [];

    for (const row of rows) {
      const due = dueDate(row);
      if (!daySet.has(due)) continue;
      const pgFee = fee(row.amount);
      const net = netAmount(row.amount);
      byDay[due][row.method] += net;
      detailData.push({
        '입금 예정일': due,
        '입금일': row.paid_date,
        '결제수단': row.method,
        '주문번호': row.order_no || '',
        '취소 차감 후 결제액': row.amount,
        '취소금액': Math.abs(row.cancelled || 0),
        'PG 수수료(3.3%)': pgFee,
        '예상 실입금액': net
      });
    }

    if (!detailData.length) {
      showToast('내보낼 정산 예정 내역이 없습니다.');
      return;
    }

    const matrixData = days.map(day => {
      const entry = { '정산 예정일': day };
      let total = 0;
      for (const m of METHODS) {
        entry[m.name] = byDay[day][m.name];
        total += byDay[day][m.name];
      }
      entry['합계'] = total;
      return entry;
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrixData), '일자별 집계표');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailData), '건별 정산 상세');
    XLSX.writeFile(wb, `루아에프앤비_정산예정_${asOf}.xlsx`);
    showToast(`정산 내역을 엑셀로 내보냈습니다 (${detailData.length}건).`);
  }

  /* ── Sample Data Generator ───────────────────────────────── */
  function loadSampleData() {
    const asOf = getAsOf();
    const period = getPeriodInfo();
    const targetDays = period.days.slice(0, 8);
    const samples = [
      { dayIdx: 0, method: '신용카드', gross: 2940000, cancelled: 0, order: 'ORD-2612-0101' },
      { dayIdx: 0, method: '네이버페이', gross: 1620000, cancelled: 0, order: 'ORD-2612-0102' },
      { dayIdx: 0, method: '내통장결제', gross: 480000, cancelled: 0, order: 'ORD-2612-0103' },
      { dayIdx: 1, method: '신용카드', gross: 2480000, cancelled: 0, order: 'ORD-2612-0104' },
      { dayIdx: 1, method: '카카오페이', gross: 960000, cancelled: 0, order: 'ORD-2612-0105' },
      { dayIdx: 1, method: '토스페이', gross: 615000, cancelled: 0, order: 'ORD-2612-0106' },
      { dayIdx: 2, method: '신용카드', gross: 1920000, cancelled: 88000, order: 'ORD-2612-0107' },
      { dayIdx: 2, method: '네이버페이', gross: 1450000, cancelled: 0, order: 'ORD-2612-0108' },
      { dayIdx: 2, method: '가상계좌', gross: 780000, cancelled: 0, order: 'ORD-2612-0109' },
      { dayIdx: 3, method: '신용카드', gross: 1750000, cancelled: 0, order: 'ORD-2612-0110' },
      { dayIdx: 3, method: '카카오페이', gross: 820000, cancelled: 0, order: 'ORD-2612-0111' },
      { dayIdx: 3, method: '페이코', gross: 390000, cancelled: 0, order: 'ORD-2612-0112' },
      { dayIdx: 4, method: '네이버페이', gross: 1340000, cancelled: 54000, order: 'ORD-2612-0113' },
      { dayIdx: 4, method: '토스페이', gross: 720000, cancelled: 0, order: 'ORD-2612-0114' },
      { dayIdx: 4, method: '내통장결제', gross: 530000, cancelled: 0, order: 'ORD-2612-0115' },
      { dayIdx: 5, method: '신용카드', gross: 2150000, cancelled: 0, order: 'ORD-2612-0116' },
      { dayIdx: 5, method: '가상계좌', gross: 640000, cancelled: 0, order: 'ORD-2612-0117' },
      { dayIdx: 6, method: '네이버페이', gross: 1180000, cancelled: 0, order: 'ORD-2612-0118' },
      { dayIdx: 6, method: '카카오페이', gross: 690000, cancelled: 0, order: 'ORD-2612-0119' },
      { dayIdx: 7, method: '신용카드', gross: 2310000, cancelled: 0, order: 'ORD-2612-0120' },
      { dayIdx: 7, method: '토스페이', gross: 540000, cancelled: 0, order: 'ORD-2612-0121' }
    ];

    rows = samples.map((item, idx) => {
      const targetDue = targetDays[item.dayIdx % targetDays.length] || asOf;
      const meta = METHODS.find(m => m.name === item.method);
      const paidDate = subtractBusinessDays(targetDue, meta.days);
      return {
        id: `sample_${asOf}_${idx}`,
        paid_date: paidDate,
        method: item.method,
        gross: item.gross,
        cancelled: item.cancelled,
        amount: item.gross - item.cancelled,
        order_no: item.order,
        is_sample: true
      };
    });

    saveStorage();
    render();
    showMessage(`샘플 주문 ${rows.length}건을 불러왔습니다. 실제 엑셀 파일을 업로드하면 자동으로 교체됩니다.`);
  }

  /* ── Event Bindings ──────────────────────────────────────── */
  function bindEvents() {
    // Mobile sidebar toggle
    const mobileBtn = $('#mobile-menu-btn');
    const sidebar = $('#app-sidebar');
    if (mobileBtn && sidebar) {
      mobileBtn.addEventListener('click', () => {
        const isHidden = sidebar.classList.contains('hidden');
        sidebar.classList.toggle('hidden', !isHidden);
        sidebar.classList.toggle('flex', isHidden);
        mobileBtn.setAttribute('aria-expanded', String(isHidden));
      });
    }

    // Coming soon module links
    document.querySelectorAll('[data-coming-soon]').forEach(link => {
      link.addEventListener('click', event => {
        event.preventDefault();
        showToast(`"${link.dataset.comingSoon}" 화면은 다음 단계로 구성 예정입니다.`);
      });
    });

    // As-of date
    $('#asOfDate').value = iso(new Date());
    $('#asOfDate').addEventListener('change', () => {
      activeDateFilter = '';
      render();
    });

    // Period tabs
    document.querySelectorAll('.period-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activePeriod = tab.dataset.period;
        activeDateFilter = '';
        document.querySelectorAll('.period-tab').forEach(t => {
          const isActive = t.dataset.period === activePeriod;
          t.setAttribute('aria-selected', String(isActive));
          t.setAttribute('tabindex', isActive ? '0' : '-1');
          t.classList.toggle('bg-light-surface-container-lowest', isActive);
          t.classList.toggle('text-light-primary', isActive);
          t.classList.toggle('border', isActive);
          t.classList.toggle('border-light-outline-variant', isActive);
          t.classList.toggle('text-light-on-surface-variant', !isActive);
        });
        render();
      });
    });

    // View mode tabs (Matrix vs Detail)
    document.querySelectorAll('.view-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeView = tab.dataset.view;
        syncViewUI();
      });
    });

    // Quick filter buttons
    $('#reset-method-btn').addEventListener('click', () => {
      activeFilter = 'all';
      render();
    });

    $('#filter-cancel-btn').addEventListener('click', () => {
      activeFilter = activeFilter === 'cancelled' ? 'all' : 'cancelled';
      if (activeFilter === 'cancelled') activeView = 'detail';
      render();
    });

    // Search input
    $('#settlement-search').addEventListener('input', () => {
      if ($('#settlement-search').value.trim()) {
        activeView = 'detail';
      }
      render();
    });

    // Export button
    $('#export-btn').addEventListener('click', exportSettlementWorkbook);

    // Sample & Clear buttons
    $('#load-sample-btn').addEventListener('click', loadSampleData);
    $('#clear-data-btn').addEventListener('click', () => {
      if (!rows.length) return;
      if (!confirm(`저장된 주문 자료 ${rows.length}건을 모두 삭제할까요?`)) return;
      rows = [];
      activeFilter = 'all';
      activeDateFilter = '';
      saveStorage();
      render();
      showMessage('저장된 주문 자료를 초기화했습니다.');
    });

    // Holiday form
    $('#holidayForm').addEventListener('submit', event => {
      event.preventDefault();
      const date = $('#holidayDate').value;
      if (!date) return;
      if (!holidays.includes(date)) holidays.push(date);
      $('#holidayDate').value = '';
      saveStorage();
      render();
    });

    // File picker
    $('#fileInput').addEventListener('change', async event => {
      try {
        await handleFiles(event.target.files);
      } finally {
        event.target.value = '';
      }
    });

    // Drag & Drop upload
    const uploadZone = $('#uploadZone');
    let dragDepth = 0;
    const hasFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files');

    window.addEventListener('dragover', event => {
      if (hasFiles(event)) event.preventDefault();
    });

    window.addEventListener('drop', event => {
      if (hasFiles(event)) event.preventDefault();
    });

    uploadZone.addEventListener('dragenter', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth++;
      uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragover', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragleave', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) uploadZone.classList.remove('dragover');
    });

    uploadZone.addEventListener('drop', async event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth = 0;
      uploadZone.classList.remove('dragover');
      await handleFiles(event.dataTransfer.files);
    });
  }

  bindEvents();
  render();
})();
