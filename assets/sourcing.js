/* 밥상충전소 입점 후보 소싱 — localStorage 기반, 미연동 기능은 정직하게 표시 */
(function () {
  'use strict';
  var STORAGE_KEY = 'ruah_sourcing_v1';
  var ROLES = ['직접 재배 농가', '직접 제조·가공업체', '생산자단체 및 농협', 'OEM·위탁생산 브랜드', '산지 전문 유통업체', '일반 재판매업체', '역할 확인 필요'];
  var STAGES = ['우선 제안', '조건 확인 후 제안', '소량 시험 판매', '추가 조사 필요', '보류'];
  var PROPOSAL_STATUSES = ['조사 중', '연락처 확인', '제안 준비', '제안 발송', '회신 대기', '조건 협의', '샘플 검토', '입점 확정', '보류'];
  var SUPPLY_ITEMS = [
    ['wholesale', '도매 공급 가능 여부'], ['originDirect', '산지직송 가능 여부'], ['consumerDirect', '소비자 직접배송 가능 여부'],
    ['consignmentShip', '위탁배송 가능 여부'], ['moq', '최소 주문수량'], ['supplyPrice', '공급가'], ['shippingFee', '배송비'],
    ['coldChain', '냉장·냉동 배송 조건'], ['dailyCapacity', '일일 출고 가능량'], ['stock', '재고 및 품절 대응'],
    ['returns', '반품·교환 기준'], ['originProof', '원산지 증빙 제공 여부'], ['photoUse', '상세페이지 사진 사용 허용 여부'], ['settlement', '정산 조건']
  ];
  var SCORE_ITEMS = [
    ['sales', '판매 실적 근거'], ['quality', '품질 근거'], ['producer', '생산자 및 제조원 명확성'],
    ['supply', '공급 가능성'], ['contact', '연락처 및 정보 확인 수준']
  ];
  var OFFICIAL_LINKS = [
    ['식품안전나라 업체·국내식품 조회', 'https://www.foodsafetykorea.go.kr'],
    ['국립농산물품질관리원 GAP 정보서비스', 'https://www.gap.go.kr'],
    ['친환경 인증정보 조회', 'https://www.enviagro.go.kr'],
    ['농산물 이력추적·지리적표시 (농관원)', 'https://www.naqs.go.kr'],
    ['수산물 공식 업체 정보 (K-FISH)', 'https://kfish.k-seafoodtrade.kr/']
  ];

  function uid() { return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function numOrNull(v) { if (v === '' || v == null) return null; var n = Number(v); return isNaN(n) ? null : n; }
  function fmtNum(v) { return v == null || v === '' ? '확인 불가' : Number(v).toLocaleString('ko-KR'); }
  function toast(msg) {
    var t = document.getElementById('toast'), tx = document.getElementById('toastText');
    if (!t) return; tx.textContent = msg;
    t.classList.remove('hidden-toast'); t.classList.add('show-toast');
    setTimeout(function () { t.classList.add('hidden-toast'); t.classList.remove('show-toast'); }, 3200);
  }

  function emptySupply() {
    var o = {}; SUPPLY_ITEMS.forEach(function (it) { o[it[0]] = { status: '문의 필요', value: '' }; }); return o;
  }
  function emptyScores() {
    var o = {}; SCORE_ITEMS.forEach(function (it) { o[it[0]] = { score: null, basis: '' }; }); return o;
  }
  function seedVendor(productName, company, region, email, phone, sources, unknowns) {
    return {
      id: uid(), productName: productName, company: company, region: region,
      roles: ['역할 확인 필요'], origin: '', producer: '', manufacturer: '', processor: '',
      distributor: '', seller: '', mailOrder: '', facility: '',
      certification: '', certScope: '', certDetail: '',
      contact: { email: email, phone: phone, homepage: '', form: '', emailType: '확인 필요', sourceUrl: sources.length ? sources[0].url : '' },
      metrics: { purchases: null, purchasesPeriod: '', reviews: null, rating: null, satisfaction: '', price: '', spec: '', salesStatus: '', checkedAt: '', sourceUrl: sources.length ? sources[0].url : '' },
      quality: { variety: '', method: '', packaging: '', storage: '', expiry: '', pros: '', cons: '', unverified: '품질 근거 재검증 필요' },
      supply: emptySupply(), scores: emptyScores(),
      stage: '추가 조사 필요', proposalStatus: '조사 중', verifyStatus: '재검증 필요',
      producerConfirmed: false, unknowns: unknowns, memo: '', rankOrder: 0,
      sources: sources, emailDraft: { subject: '', body: '' }, emailSentAt: '', lastEmailError: '', updatedAt: ''
    };
  }
  function seedState() {
    var products = ['국내산 고구마', '과메기', '제주 감귤', '떡국떡', '쌀 (대왕님표 여주쌀)', '해각포'].map(function (name, i) {
      return { id: uid(), name: name, pinned: false, provisional: true, rank: i + 1, prevRank: null, note: '초기 예시 후보 · 재검증 필요' };
    });
    var vendors = [
      seedVendor('국내산 고구마', '농업회사법인 늘해랑', '전남 해남', 'sihek@naver.com', '010-2906-2789',
        [{ label: '기존 참고 상품 (G마켓)', url: 'https://item.gmarket.co.kr/Item?goodsCode=1918634882', checkedAt: '' },
         { label: '판매자 정보 (옥션)', url: 'https://stores.auction.co.kr/nong4', checkedAt: '' }],
        ['직접 재배 비율은 얼마인가요?', '계약농가 매입 여부와 비중은 어떻게 되나요?', '생산자와 판매자 사업자명이 같은가요?']),
      seedVendor('과메기', '구룡포장원과메기', '경북 포항', 'bluethink21@hanmail.net', '054-252-2120',
        [{ label: '공식 소개', url: 'https://www.myeongka.co.kr/contents/company.html', checkedAt: '' }],
        ['자체 가공시설과 덕장을 직접 운영하나요?', '제조원·가공원 표시는 어떻게 되나요?']),
      seedVendor('제주 감귤', '올찬농업회사법인·삼다몰', '제주', 'info@allchan.com', '064-745-0771',
        [{ label: '공식 소개', url: 'https://www.allchan.com/shopinfo/company.html', checkedAt: '' }],
        ['직접 재배와 계약농가 매입 비중은 어떻게 되나요?', 'GAP·친환경 인증 적용 품목과 유효기간은 무엇인가요?']),
      seedVendor('떡국떡', '한봄식품', '부산', 'hbsp01877@naver.com', '010-8648-6866',
        [{ label: '판매자 정보 (옥션)', url: 'https://stores.auction.co.kr/HANBOOM', checkedAt: '' }],
        ['실제 제조원은 어디인가요?', 'HACCP 인증 범위(업체/개별 상품)는 어떻게 되나요?']),
      seedVendor('쌀 (대왕님표 여주쌀)', '여주시농협조합공동사업법인', '경기 여주', 'rpcyeoju22@naver.com', '031-884-7675',
        [{ label: '공식 소개', url: 'https://rpcyeoju2.cafe24.com/shopinfo/company.html', checkedAt: '' }],
        ['도정·가공 시설을 직접 운영하나요?', 'B2B 공급 조건(최소수량·공급가·배송)은 어떻게 되나요?']),
      seedVendor('해각포', '성진홀푸드', '경북 영덕', 'heomijin@naver.com', '054-733-8852',
        [{ label: '공식 업체 정보 (K-FISH)', url: 'https://kfish.k-seafoodtrade.kr/', checkedAt: '' },
         { label: '상품 정보 (SSG)', url: 'https://www.ssg.com/item/itemView.ssg?itemId=1000702248486', checkedAt: '' }],
        ['실제 제조시설 소재지는 어디인가요?', '공급 가능 물량과 냉동 배송 조건은 어떻게 되나요?'])
    ];
    vendors.forEach(function (v, i) { v.rankOrder = i + 1; });
    return {
      version: 1, periodDays: 15, lastResearchAt: '',
      weights: { sales: 25, quality: 25, producer: 20, supply: 20, contact: 10 },
      schedule: { weekday: '2', time: '09:00' },
      settings: { managerName: '', managerContact: '', shopUrl: 'https://ruahfnb848.flexg.shop/' }, selectedVendorIds: [],
      mailSettings: { endpoint: '', apiKey: '', fromName: '', replyTo: '' },
      products: products, vendors: vendors, runs: [], snsRecords: []
    };
  }

  var state;
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    state = raw ? JSON.parse(raw) : seedState();
    if (!state || !Array.isArray(state.vendors)) state = seedState();
  } catch (e) { state = seedState(); }
  function normalizeState() {
    state.settings = Object.assign({ managerName: '', managerContact: '', shopUrl: 'https://ruahfnb848.flexg.shop/' }, state.settings || {});
    state.selectedVendorIds = Array.isArray(state.selectedVendorIds) ? state.selectedVendorIds : [];
    state.mailSettings = Object.assign({ endpoint: '', apiKey: '', fromName: '', replyTo: '' }, state.mailSettings || {});
    state.vendors.forEach(function (v) {
      v.contact = v.contact || { email: '', phone: '', homepage: '', form: '' };
      v.emailDraft = v.emailDraft || { subject: '', body: '' };
      v.emailSentAt = v.emailSentAt || '';
      v.lastEmailError = v.lastEmailError || '';
    });
    var ids = {};
    state.vendors.forEach(function (v) { ids[v.id] = true; });
    state.selectedVendorIds = state.selectedVendorIds.filter(function (id, i, arr) { return ids[id] && arr.indexOf(id) === i; });
  }
  normalizeState();
  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { toast('저장 실패: ' + e.message); } }

  /* --- 주간 조사 공용 데이터 병합 (assets/sourcing-data.js) ---
   * version 이 appliedResearchVersion 보다 크거나 병합 스키마가 올라갔을 때 병합한다(멱등).
   * - 초기 예시 후보와 주간 조사 상품·업체의 중복을 제거해 조사 기준 ID로 통합한다.
   * - 주간 조사 순위(rank/prevRank/note/metrics/evidence/sources)는 최신 조사 데이터로 갱신한다.
   * - 운영자 입력 필드(상태/메모/점수/고정/이메일 초안/발송 이력/직접 확인 공급조건)는 보존한다. */
  var MERGE_SCHEMA_VERSION = 3;
  var OPERATOR_VENDOR_FIELDS = ['stage', 'proposalStatus', 'memo', 'scores', 'rankOrder', 'emailDraft', 'emailSentAt', 'lastEmailError'];
  function isFilled(v) {
    if (v == null || v === '') return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object') return Object.keys(v).some(function (k) { return isFilled(v[k]); });
    return true;
  }
  function normalizeProductKey(name) {
    return String(name || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/(국내산|국산|제주|포항|구룡포|통영|해남|상주|영덕|여주|꿀|생|햇|친환경|유기농|무농약|조생|타이벡|반건시|건시|선물세트)/g, '')
      .replace(/[\s·•\-_/,.]+/g, '')
      .toLowerCase()
      .trim();
  }
  function normalizeCompanyKey(name) {
    var primary = String(name || '').split(/[·/|]/)[0];
    return primary
      .replace(/\(주\)|㈜|주식회사|농업회사법인|영농조합법인|어업회사법인|유한회사|조합공동사업법인/g, '')
      .replace(/[\s·•\-_/,.()]+/g, '')
      .toLowerCase()
      .trim();
  }
  function normalizeEmailKey(email) {
    return String(email || '').trim().toLowerCase();
  }
  function isSameVendorEntity(a, b) {
    if (!a || !b) return false;
    if (a.id && b.id && a.id === b.id) return true;
    var ka = normalizeCompanyKey(a.company);
    var kb = normalizeCompanyKey(b.company);
    if (ka && kb && ka === kb) return true;
    var ea = normalizeEmailKey(a.contact && a.contact.email);
    var eb = normalizeEmailKey(b.contact && b.contact.email);
    if (ea && eb && ea === eb) return true;
    return false;
  }
  function preserveOperatorVendorData(target, dup) {
    if (!target || !dup || target === dup) return;
    if ((!target.stage || target.stage === '추가 조사 필요') && dup.stage && dup.stage !== '추가 조사 필요') target.stage = dup.stage;
    if ((!target.proposalStatus || target.proposalStatus === '조사 중') && dup.proposalStatus && dup.proposalStatus !== '조사 중') target.proposalStatus = dup.proposalStatus;
    if (!target.memo && dup.memo) target.memo = dup.memo;
    if (!target.emailSentAt && dup.emailSentAt) target.emailSentAt = dup.emailSentAt;
    if (!target.lastEmailError && dup.lastEmailError) target.lastEmailError = dup.lastEmailError;
    if (dup.emailDraft && (dup.emailDraft.subject || dup.emailDraft.body) && !(target.emailDraft && (target.emailDraft.subject || target.emailDraft.body))) {
      target.emailDraft = dup.emailDraft;
    }
    if (dup.scores && typeof dup.scores === 'object') {
      target.scores = target.scores || emptyScores();
      Object.keys(dup.scores).forEach(function (k) {
        var cur = target.scores[k];
        var d = dup.scores[k];
        if (d && (d.score != null && d.score !== '' || d.basis) && (!cur || (cur.score == null || cur.score === '') && !cur.basis)) {
          target.scores[k] = d;
        }
      });
    }
    if (dup.supply && typeof dup.supply === 'object') {
      target.supply = target.supply || emptySupply();
      Object.keys(dup.supply).forEach(function (k) {
        var cur = target.supply[k];
        var d = dup.supply[k];
        var curFilled = cur && (cur.value || (cur.status && cur.status !== '문의 필요'));
        var dupFilled = d && (d.value || (d.status && d.status !== '문의 필요'));
        if (!curFilled && dupFilled) target.supply[k] = d;
      });
    }
    if (dup.rankOrder && (!target.rankOrder || dup.rankOrder < target.rankOrder)) {
      target.rankOrder = dup.rankOrder;
    }
    if (dup.producerConfirmed) target.producerConfirmed = true;
    if (target.verifyStatus === '재검증 필요' && dup.verifyStatus && dup.verifyStatus !== '재검증 필요') {
      target.verifyStatus = dup.verifyStatus;
    }
  }
  function mergeResearchFields(target, incoming, preserve) {
    Object.keys(incoming || {}).forEach(function (k) {
      if (k === 'id' || preserve.indexOf(k) >= 0) return;
      var val = incoming[k];
      if (!isFilled(val)) return;
      if (val && typeof val === 'object' && !Array.isArray(val) &&
          target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
        mergeResearchFields(target[k], val, []);
      } else {
        target[k] = val;
      }
    });
    return target;
  }
  function mergeSupply(target, incoming) {
    if (!incoming || typeof incoming !== 'object') return;
    target.supply = target.supply || emptySupply();
    Object.keys(incoming).forEach(function (k) {
      var cur = target.supply[k];
      var operatorFilled = cur && (cur.value || (cur.status && cur.status !== '문의 필요'));
      if (!operatorFilled && isFilled(incoming[k])) target.supply[k] = incoming[k];
    });
  }
  function mergeResearch(st, research) {
    if (!research || typeof research.version !== 'number') return false;
    var needVersionMerge = research.version > (st.appliedResearchVersion || 0);
    var needSchemaCleanup = (st.appliedMergeSchemaVersion || 0) < MERGE_SCHEMA_VERSION;
    if (!needVersionMerge && !needSchemaCleanup) return false;
    st.products = Array.isArray(st.products) ? st.products : [];
    st.vendors = Array.isArray(st.vendors) ? st.vendors : [];
    st.runs = Array.isArray(st.runs) ? st.runs : [];
    st.selectedVendorIds = Array.isArray(st.selectedVendorIds) ? st.selectedVendorIds : [];

    var researchProdIds = {};
    (research.products || []).forEach(function (p, pIdx) {
      if (!p || !p.id) return;
      researchProdIds[p.id] = true;
      var pKey = normalizeProductKey(p.name);
      var matches = st.products.filter(function (x) {
        if (!x) return false;
        if (x.id === p.id) return true;
        var xKey = normalizeProductKey(x.name);
        return Boolean(pKey && xKey && xKey === pKey);
      });
      var pinned = matches.some(function (m) { return Boolean(m.pinned); });
      var exact = matches.find(function (m) { return m.id === p.id; });
      var legacy = matches.find(function (m) { return m.id !== p.id; });
      var prevRankFromCur = (exact && exact.rank != null && exact.rank !== p.rank && exact.rank >= 1)
        ? exact.rank
        : (legacy && legacy.rank != null && legacy.rank >= 1 ? legacy.rank : null);
      var target = exact || legacy;

      if (!target) {
        target = Object.assign({ pinned: false, provisional: true, prevRank: null, note: '' }, p);
        target.rank = p.rank != null ? p.rank : (pIdx + 1);
        st.products.push(target);
      } else {
        target.id = p.id;
        target.pinned = pinned;
        // 순위(rank)와 주간 조사 근거(note/metrics/evidence/sources)는 최신 조사 데이터로 갱신
        mergeResearchFields(target, p, ['pinned', 'prevRank']);
        if (p.rank != null) target.rank = p.rank;
        if (p.prevRank !== undefined) target.prevRank = p.prevRank;
        else if (prevRankFromCur != null && prevRankFromCur !== target.rank) target.prevRank = prevRankFromCur;
        if (p.provisional !== undefined) target.provisional = p.provisional;
        // 같은 품목의 초기 예시/중복 항목 제거
        st.products = st.products.filter(function (x) {
          return x === target || matches.indexOf(x) < 0;
        });
      }
    });

    // 이번 주간 조사 순위(상위 5개 전체 갱신)에 포함되지 않은 초기 예시·이전 후보는 상위 5 아래로 정렬되도록 순위 보정
    if (Object.keys(researchProdIds).length >= 5) {
      var offRank = 101;
      st.products.forEach(function (x) {
        if (!x || researchProdIds[x.id]) return;
        if (x.rank == null || x.rank < 100) {
          x.rank = offRank++;
        }
      });
    }

    (research.suppliers || []).forEach(function (s) {
      if (!s || !s.id) return;
      var matches = st.vendors.filter(function (x) { return isSameVendorEntity(x, s); });
      var exact = matches.find(function (m) { return m.id === s.id; });
      var legacy = matches.find(function (m) { return m.id !== s.id; });
      var target = exact || legacy;

      if (!target) {
        var fresh = seedVendor(s.productName || '', s.company || '', s.region || '', '', '', [], []);
        fresh.id = s.id;
        fresh.rankOrder = st.vendors.length + 1;
        mergeResearchFields(fresh, s, OPERATOR_VENDOR_FIELDS.concat(['supply']));
        mergeSupply(fresh, s.supply);
        st.vendors.push(fresh);
      } else {
        matches.forEach(function (dup) {
          if (dup !== target) {
            preserveOperatorVendorData(target, dup);
            // 체크박스 선택 상태도 통합된 ID로 유지
            st.selectedVendorIds = st.selectedVendorIds.map(function (sid) {
              return sid === dup.id ? s.id : sid;
            });
          }
        });
        if (target.id !== s.id) {
          st.selectedVendorIds = st.selectedVendorIds.map(function (sid) {
            return sid === target.id ? s.id : sid;
          });
          target.id = s.id;
        }
        mergeResearchFields(target, s, OPERATOR_VENDOR_FIELDS.concat(['supply']));
        mergeSupply(target, s.supply);
        st.vendors = st.vendors.filter(function (x) {
          return x === target || matches.indexOf(x) < 0;
        });
      }
    });

    // 업체 순번 정리 (1..N 연속 유지, 운영자 rankOrder 순서 보존)
    st.vendors.slice().sort(function (a, b) {
      return (a.rankOrder || 999) - (b.rankOrder || 999);
    }).forEach(function (v, idx) {
      v.rankOrder = idx + 1;
    });

    (research.runs || []).forEach(function (r) {
      if (!r || !r.id) return;
      var existingRun = st.runs.find(function (x) { return x.id === r.id; });
      if (!existingRun) st.runs.push(r);
      else Object.assign(existingRun, r);
    });
    if (research.researchedAt) {
      st.lastWeeklyResearchAt = research.researchedAt;
      if (!st.lastResearchAt || research.researchedAt > st.lastResearchAt) st.lastResearchAt = research.researchedAt;
    }
    if (research.periodDays) st.researchPeriodDays = research.periodDays;
    st.researchNotes = research.notes || '';
    st.appliedResearchVersion = research.version;
    st.appliedMergeSchemaVersion = MERGE_SCHEMA_VERSION;
    return true;
  }
  var __researchMergedOnBoot = false;
  try { __researchMergedOnBoot = Boolean(mergeResearch(state, window.RUAH_SOURCING_RESEARCH)); } catch (e) { /* 병합 실패 시 기존 데이터 유지 */ }
  if (typeof window !== 'undefined') window.__sourcingMergeResearch = mergeResearch;

  /* --- 근거 기반 자동 점수 산출 & 상위 10개 자동 정리 --- */
  var PROTECTED_PROPOSAL_STATUSES = ['제안 발송', '회신 대기', '조건 협의', '샘플 검토', '입점 확정'];
  function isProtectedVendor(v) {
    if (!v) return false;
    return Boolean(v.emailSentAt) || PROTECTED_PROPOSAL_STATUSES.indexOf(v.proposalStatus) >= 0;
  }
  function autoScoreVendor(v, weights, products, snsRecords) {
    if (!v) return;
    v.scores = v.scores || emptyScores();
    var w = weights || { sales: 25, quality: 25, producer: 20, supply: 20, contact: 10 };
    var pKey = normalizeProductKey(v.productName);
    var matchedProd = (products || []).find(function (p) {
      return p && (p.name === v.productName || (pKey && normalizeProductKey(p.name) === pKey));
    });
    var matchedSns = (snsRecords || []).filter(function (r) {
      if (!r) return false;
      var rk = normalizeProductKey(r.productName);
      return r.productName === v.productName || (pKey && rk && rk === pKey);
    });

    function setAuto(key, rawScore, basisParts) {
      var cur = v.scores[key];
      // 운영자가 모달에서 직접 수정한 점수(auto === false)는 절대 덮어쓰지 않음
      if (cur && cur.auto === false && cur.score != null && cur.score !== '') return;
      var maxW = Number(w[key]) || 0;
      var val = Math.max(0, Math.min(maxW, Math.round(rawScore)));
      if (val > 0 || (basisParts && basisParts.length)) {
        v.scores[key] = {
          score: val,
          basis: (basisParts && basisParts.length ? basisParts.join(' · ') : '수집 근거 기반 자동 산출') + ' (자동)',
          auto: true
        };
      }
    }

    // 1. 판매 실적 · 수요 근거 (sales)
    var sPts = 0, sBasis = [];
    var m = v.metrics || {};
    var pm = (matchedProd && matchedProd.metrics) || {};
    var reviews = m.reviews != null ? Number(m.reviews) : (pm.reviews != null ? Number(pm.reviews) : null);
    var rating = m.rating != null ? Number(m.rating) : (pm.rating != null ? Number(pm.rating) : null);
    var purchases = m.purchases != null ? Number(m.purchases) : (pm.purchases != null ? Number(pm.purchases) : null);
    var trendVal = pm.searchInterest != null ? Number(pm.searchInterest) : null;
    if (matchedProd && matchedProd.rank >= 1 && matchedProd.rank <= 5) {
      sPts += Math.max(8, 15 - matchedProd.rank);
      sBasis.push('인기 순위 ' + matchedProd.rank + '위');
    } else if (matchedProd && matchedProd.rank >= 6 && matchedProd.rank <= 10) {
      sPts += 6;
      sBasis.push('후보 순위 ' + matchedProd.rank + '위');
    }
    if (trendVal != null && trendVal > 0) {
      sPts += Math.min(7, Math.max(3, Math.round(trendVal / 15)));
      sBasis.push('검색 관심도 ' + trendVal);
    }
    if (purchases != null && purchases > 0) {
      sPts += purchases >= 500 ? 7 : 4;
      sBasis.push('구매 ' + fmtNum(purchases) + '건');
    }
    if (reviews != null && reviews > 0) {
      sPts += reviews >= 1000 ? 7 : (reviews >= 100 ? 5 : 3);
      sBasis.push('상품평 ' + fmtNum(reviews) + '건');
    }
    if (rating != null && rating > 0) {
      sPts += rating >= 4.5 ? 5 : (rating >= 4.0 ? 3 : 1);
      sBasis.push('평점 ' + rating);
    }
    if (matchedSns.length > 0) {
      var topViews = matchedSns.reduce(function (mx, r) { return Math.max(mx, Number(r.views) || 0); }, 0);
      sPts += topViews >= 50000 ? 6 : 4;
      sBasis.push('SNS 실측 ' + matchedSns.length + '건');
    }
    if (sPts > 0) setAuto('sales', sPts, sBasis);

    // 2. 품질 · 인증 근거 (quality)
    var qPts = 0, qBasis = [];
    var q = v.quality || {};
    var srcCnt = Array.isArray(v.sources) ? v.sources.filter(function (x) { return x && x.url; }).length : 0;
    if (v.certification) { qPts += 10; qBasis.push('인증(' + v.certification + ')'); }
    if (v.certScope) { qPts += 3; }
    if (v.origin) { qPts += 6; qBasis.push('원산지 확인'); }
    var qDetails = [q.variety, q.method, q.packaging, q.storage, q.pros].filter(Boolean).length;
    if (qDetails > 0) { qPts += Math.min(6, qDetails * 2); qBasis.push('품질정보 ' + qDetails + '항목'); }
    if (srcCnt > 0) { qPts += Math.min(6, srcCnt * 3); qBasis.push('공식 출처 ' + srcCnt + '건'); }
    if (qPts > 0) setAuto('quality', qPts, qBasis);

    // 3. 생산자 · 제조원 명확성 (producer)
    var pPts = 0, pBasis = [];
    var roles = Array.isArray(v.roles) ? v.roles : [];
    if (v.producerConfirmed) {
      pPts += 18; pBasis.push('생산자 확인 완료');
    } else if (roles.indexOf('직접 재배 농가') >= 0 || roles.indexOf('직접 제조·가공업체') >= 0 || roles.indexOf('생산자단체 및 농협') >= 0) {
      pPts += 14; pBasis.push(roles.filter(function (r) { return r !== '역할 확인 필요'; }).join('/'));
    } else if (roles.indexOf('산지 전문 유통업체') >= 0 || roles.indexOf('OEM·위탁생산 브랜드') >= 0) {
      pPts += 9; pBasis.push(roles.filter(function (r) { return r !== '역할 확인 필요'; }).join('/'));
    }
    if (v.producer || v.manufacturer) { pPts += 5; pBasis.push('생산·제조원 표기'); }
    else if (v.seller) { pPts += 4; pBasis.push('판매자 확인'); }
    if (v.region) { pPts += 2; }
    if (pPts > 0) setAuto('producer', pPts, pBasis);

    // 4. 공급 가능성 (supply)
    var supPts = 0, supBasis = [];
    var confirmedSupply = SUPPLY_ITEMS.filter(function (it) {
      return v.supply && v.supply[it[0]] && v.supply[it[0]].status === '확인됨';
    }).length;
    if (confirmedSupply > 0) {
      supPts += Math.min(14, Math.round(confirmedSupply * 2.5));
      supBasis.push('공급조건 ' + confirmedSupply + '건 확인');
    }
    if (v.researchPriority && v.researchPriority.indexOf('우선') >= 0) {
      supPts += 8; supBasis.push('우선 제안 후보');
    }
    if (m.price || m.spec) { supPts += 4; supBasis.push('가격·규격 확인'); }
    if (v.region && /농업회사법인|영농조합|수산|농협|식품|농장/.test(v.company || '')) {
      supPts += 5; supBasis.push('산지 전문 법인/조합');
    }
    if (supPts > 0) setAuto('supply', supPts, supBasis);

    // 5. 연락처 · 정보 확인 수준 (contact)
    var cPts = 0, cBasis = [];
    var c = v.contact || {};
    if (hasEmail(v)) { cPts += 5; cBasis.push('공식 이메일'); }
    if (c.phone) { cPts += 3; cBasis.push('전화번호'); }
    if (c.homepage || c.form) { cPts += 2; cBasis.push('홈페이지/문의처'); }
    if (c.sourceUrl) { cPts += 1; }
    if (cPts > 0) setAuto('contact', cPts, cBasis);

    // 확인 점수 기준 추천 단계 자동 갱신 (운영자가 수동 변경한 적 없을 때만)
    if (!v.stageManual) {
      var sum = scoreSummary(v).confirmed;
      if (sum >= 55) v.stage = '우선 제안';
      else if (sum >= 38) v.stage = '조건 확인 후 제안';
      else if (sum >= 25) v.stage = '소량 시험 판매';
      else v.stage = '추가 조사 필요';
    }
  }

  function scoreAndPruneTopN(st, limit) {
    var cap = Math.max(1, Number(limit) || 10);
    st.vendors = Array.isArray(st.vendors) ? st.vendors : [];
    st.products = Array.isArray(st.products) ? st.products : [];
    st.vendors.forEach(function (v) {
      autoScoreVendor(v, st.weights, st.products, st.snsRecords);
    });

    var beforeV = st.vendors.length;
    st.vendors.sort(function (a, b) {
      var pa = isProtectedVendor(a) ? 1 : 0;
      var pb = isProtectedVendor(b) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      var sa = scoreSummary(a), sb = scoreSummary(b);
      if (sb.confirmed !== sa.confirmed) return sb.confirmed - sa.confirmed;
      if (sb.fillRate !== sa.fillRate) return sb.fillRate - sa.fillRate;
      var srcA = Array.isArray(a.sources) ? a.sources.length : 0;
      var srcB = Array.isArray(b.sources) ? b.sources.length : 0;
      return srcB - srcA;
    });

    // 상위 cap개 유지 (이미 제안 발송·협의·확정된 진행 중 업체는 안전하게 보호)
    var keptVendors = [];
    st.vendors.forEach(function (v) {
      if (keptVendors.length < cap || isProtectedVendor(v)) keptVendors.push(v);
    });
    st.vendors = keptVendors;
    st.vendors.forEach(function (v, idx) { v.rankOrder = idx + 1; });

    // 후보 상품도 고정(pinned) + 상위 cap개로 깔끔하게 유지
    var beforeP = st.products.length;
    st.products.sort(function (a, b) {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return (a.rank || 999) - (b.rank || 999);
    });
    var keptProducts = [];
    st.products.forEach(function (p) {
      if (keptProducts.length < cap || p.pinned) keptProducts.push(p);
    });
    st.products = keptProducts;

    normalizeState();
    return {
      keptVendors: st.vendors.length,
      removedVendors: Math.max(0, beforeV - st.vendors.length),
      keptProducts: st.products.length,
      removedProducts: Math.max(0, beforeP - st.products.length)
    };
  }

  // 모든 기존 업체에도 근거 기반 점수를 즉시 반영하고, 새 조사 병합 또는 최초 1회 시 상위 10개 정리
  if (__researchMergedOnBoot || (state.appliedScoreSchemaVersion || 0) < 1) {
    scoreAndPruneTopN(state, 10);
    state.appliedScoreSchemaVersion = 1;
  } else {
    state.vendors.forEach(function (v) {
      autoScoreVendor(v, state.weights, state.products, state.snsRecords);
    });
  }
  if (typeof window !== 'undefined') window.__sourcingScoreAndPrune = scoreAndPruneTopN;

  normalizeState();
  save();

  function scoreSummary(v) {
    var confirmed = 0, filledWeight = 0, totalWeight = 0;
    SCORE_ITEMS.forEach(function (it) {
      var w = Number(state.weights[it[0]]) || 0; totalWeight += w;
      var s = v.scores && v.scores[it[0]] ? v.scores[it[0]].score : null;
      if (s != null && s !== '') { confirmed += Math.min(Number(s) || 0, w); filledWeight += w; }
    });
    return { confirmed: confirmed, total: totalWeight, fillRate: totalWeight ? Math.round(filledWeight / totalWeight * 100) : 0 };
  }
  function sortedVendors() {
    return state.vendors.slice().sort(function (a, b) { return (a.rankOrder || 999) - (b.rankOrder || 999); });
  }
  function isSelected(id) { return state.selectedVendorIds.indexOf(id) >= 0; }
  function vendorCheckbox(v) {
    return '<label class="inline-flex items-center gap-xs align-middle mr-sm" title="이메일 발송 대상으로 선택">' +
      '<input type="checkbox" data-select-vendor="' + v.id + '"' + (isSelected(v.id) ? ' checked' : '') +
      ' aria-label="' + esc(v.company) + ' 선택"></label>';
  }
  function hasEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String((v.contact && v.contact.email) || '').trim()); }
  function ensureEmailDraft(v) {
    if (!v.emailDraft || (!v.emailDraft.subject && !v.emailDraft.body)) {
      v.emailDraft = generateEmail(v);
      return true;
    }
    return false;
  }
  function selectedVendors() {
    return sortedVendors().filter(function (v) { return isSelected(v.id); });
  }
  function getSendTargets(forceResend) {
    var eligible = [], noEmail = [], alreadySent = [];
    selectedVendors().forEach(function (v) {
      ensureEmailDraft(v);
      if (!hasEmail(v)) noEmail.push(v);
      else if ((v.emailSentAt || v.proposalStatus === '제안 발송') && !forceResend) alreadySent.push(v);
      else eligible.push(v);
    });
    return { eligible: eligible, noEmail: noEmail, alreadySent: alreadySent };
  }
  function mailtoUrl(v) {
    ensureEmailDraft(v);
    return 'mailto:' + encodeURIComponent(v.contact.email.trim()) +
      '?subject=' + encodeURIComponent(v.emailDraft.subject || '') +
      '&body=' + encodeURIComponent(v.emailDraft.body || '');
  }
  function badge(text, tone) {
    var cls = tone === 'warn' ? 'bg-light-warning-container text-light-on-warning-container'
      : tone === 'ok' ? 'bg-light-success-container text-light-on-success-container'
      : 'bg-light-surface-container text-light-on-surface-variant';
    return '<span class="px-sm py-0.5 rounded-full font-label text-label-sm ' + cls + '">' + esc(text) + '</span>';
  }
  function aiKeyConnected() {
    try { return !!(window.RuahAiRouter && window.RuahAiRouter.getOpenRouterKey && window.RuahAiRouter.getOpenRouterKey()); }
    catch (e) { return false; }
  }

  function getDirectSourcingInfo() {
    try {
      var meta = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}');
      var ws = meta && meta.workerStatus;
      if (!ws || !ws.heartbeatAt) return { connected: false, online: false, label: '' };
      var ageMs = Date.now() - Date.parse(ws.heartbeatAt);
      var online = !isNaN(ageMs) && ageMs < 5 * 60 * 1000;
      var ch = ws.channels || {};
      return {
        connected: Boolean(online && ch.sourcing_direct),
        online: online,
        label: String(ch.sourcing_sources || '네이버 API HUB · YouTube')
      };
    } catch (e) {
      return { connected: false, online: false, label: '' };
    }
  }

  function renderBadges() {
    var el = document.getElementById('conn-badges');
    var direct = getDirectSourcingInfo();
    el.innerHTML =
      badge(aiKeyConnected() ? 'AI 조사 키 연결됨' : 'AI 조사 키 미연결', aiKeyConnected() ? 'ok' : 'warn') +
      badge(
        direct.connected
          ? 'SNS·쇼핑몰 직접 연동됨 (' + direct.label + ')'
          : (direct.online ? 'SNS·쇼핑몰 직접 연동 미연결 (워커 API 키 확인)' : 'SNS·쇼핑몰 직접 연동 미연결'),
        direct.connected ? 'ok' : 'warn'
      ) +
      badge('주간 조사: 밥이 매주 월요일 오전 9시에 조사해 갱신', 'ok') +
      badge(state.mailSettings.endpoint ? '이메일 발송 서버 연결됨' : '이메일 발송 서버 미연결', state.mailSettings.endpoint ? 'ok' : 'warn');
  }

  function pickVendorPrimarySaleUrl(v) {
    if (!v) return '';
    var candidates = [];
    if (v.metrics && v.metrics.sourceUrl) candidates.push(v.metrics.sourceUrl);
    if (v.contact && v.contact.sourceUrl) candidates.push(v.contact.sourceUrl);
    if (Array.isArray(v.sources)) {
      v.sources.forEach(function (s) { if (s && s.url) candidates.push(s.url); });
    }
    var valid = candidates.filter(function (u) { return /^https?:\/\//i.test(String(u || '').trim()); });
    // 쇼핑몰 실제 상품/판매자 페이지 우선 (우체국쇼핑·G마켓·옥션·스마트스토어·SSG 등)
    var mall = valid.find(function (u) { return /epost\.go\.kr|gmarket|auction|smartstore|shopping\.naver|ssg\.com|coupang|oasis/i.test(u); });
    return mall || valid[0] || '';
  }
  function naverShoppingSearchUrl(query) {
    return 'https://search.shopping.naver.com/search/all?query=' + encodeURIComponent(String(query || '').trim());
  }
  function vendorSaleLinkButtons(v, compact) {
    var saleUrl = pickVendorPrimarySaleUrl(v);
    var homeUrl = (v && v.contact && /^https?:\/\//i.test(v.contact.homepage || '')) ? v.contact.homepage.trim() : '';
    var searchUrl = naverShoppingSearchUrl(((v.company || '') + ' ' + (v.productName || '').replace(/\([^)]*\)/g, '')).trim());
    var clsPrimary = compact
      ? 'inline-flex items-center gap-0.5 px-sm py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm hover:opacity-85 whitespace-nowrap'
      : 'inline-flex items-center gap-0.5 px-sm py-xs rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm hover:opacity-85 whitespace-nowrap';
    var clsSub = compact
      ? 'inline-flex items-center gap-0.5 px-sm py-0.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-sm hover:border-light-primary whitespace-nowrap'
      : 'inline-flex items-center gap-0.5 px-sm py-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-sm hover:border-light-primary whitespace-nowrap';
    var parts = [];
    if (saleUrl) {
      parts.push('<a target="_blank" rel="noopener" href="' + esc(saleUrl) + '" class="' + clsPrimary + '" title="수집된 실제 판매/출처 페이지로 바로 이동">판매처 ↗</a>');
    }
    if (homeUrl && homeUrl !== saleUrl) {
      parts.push('<a target="_blank" rel="noopener" href="' + esc(homeUrl) + '" class="' + clsSub + '" title="업체 공식 홈페이지 열기">공식 ↗</a>');
    }
    if (!saleUrl || !compact) {
      parts.push('<a target="_blank" rel="noopener" href="' + esc(searchUrl) + '" class="' + clsSub + '" title="네이버 쇼핑에서 이 상품·업체 바로 검색">쇼핑검색 ↗</a>');
    }
    return parts.join(' ');
  }

  function renderDashboard() {
    var vs = state.vendors;
    var stats = [
      ['최근 조사일', state.lastResearchAt || '아직 없음'],
      ['최근 주간 조사', state.lastWeeklyResearchAt || '미실행'],
      ['조사 기간', '최근 ' + state.periodDays + '일'],
      ['후보 상품 수', state.products.length],
      ['공급업체 수', vs.length],
      ['우선 제안 수', vs.filter(function (v) { return v.stage === '우선 제안'; }).length],
      ['생산자 확인 완료 수', vs.filter(function (v) { return v.producerConfirmed; }).length],
      ['추가 확인 필요 수', vs.filter(function (v) { return v.verifyStatus !== '확인 완료'; }).length]
    ];
    document.getElementById('stat-cards').innerHTML = stats.map(function (s) {
      return '<div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-md flex flex-col gap-xs">' +
        '<span class="font-label text-label-md text-light-on-surface-variant">' + esc(s[0]) + '</span>' +
        '<strong class="font-title text-title-lg">' + esc(s[1]) + '</strong></div>';
    }).join('');

    var top5 = state.products.slice().sort(function (a, b) {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (a.rank || 999) - (b.rank || 999);
    }).slice(0, 5);
    document.getElementById('top5-cards').innerHTML = top5.map(function (p, i) {
      var change = p.prevRank == null ? '신규/초기' : (p.prevRank === p.rank ? '순위 유지' : (p.prevRank > p.rank ? '▲ ' + (p.prevRank - p.rank) : '▼ ' + (p.rank - p.prevRank)));
      var srcUrl = (Array.isArray(p.sources) && p.sources[0] && /^https?:\/\//i.test(p.sources[0].url || '')) ? p.sources[0].url : '';
      var shopUrl = naverShoppingSearchUrl((p.name || '').replace(/\([^)]*\)/g, '').trim());
      return '<article class="border border-light-outline-variant rounded-md p-md flex flex-col gap-sm bg-light-surface-container-low">' +
        '<div class="flex items-center justify-between"><strong class="font-title text-title-md">' + (i + 1) + '. ' + esc(p.name) + '</strong>' +
        badge(p.provisional ? '잠정' : '확정', p.provisional ? 'warn' : 'ok') + '</div>' +
        '<span class="font-label text-label-md text-light-on-surface-variant">' + esc(change) + ' · ' + esc(p.note || '') + '</span>' +
        '<div class="flex flex-wrap gap-xs pt-xs">' +
        '<a target="_blank" rel="noopener" href="' + esc(shopUrl) + '" class="px-sm py-xs rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm hover:opacity-85">판매상품 보기 ↗</a>' +
        (srcUrl ? '<a target="_blank" rel="noopener" href="' + esc(srcUrl) + '" class="px-sm py-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-sm">근거 출처 ↗</a>' : '') +
        '</div>' +
        '<div class="flex gap-sm">' +
        '<button type="button" data-pin-product="' + p.id + '" class="px-sm py-xs rounded border border-light-outline-variant font-label text-label-sm">' + (p.pinned ? '고정 해제' : '고정 후보') + '</button>' +
        '<button type="button" data-edit-product="' + p.id + '" class="px-sm py-xs rounded border border-light-outline-variant font-label text-label-sm">수정</button>' +
        '<button type="button" data-del-product="' + p.id + '" class="px-sm py-xs rounded border border-light-outline-variant font-label text-label-sm">삭제</button>' +
        '</div></article>';
    }).join('') || '<p class="font-label text-label-md">후보 상품이 없습니다.</p>';

    var rows = sortedVendors().map(function (v, i) {
      var s = scoreSummary(v);
      return '<tr class="border-t border-light-outline-variant">' +
        '<td class="px-md py-sm">' + (i + 1) + '</td>' +
        '<td class="px-md py-sm">' + vendorCheckbox(v) + '<strong>' + esc(v.productName) + '</strong><br><span class="text-light-on-surface-variant">' + esc(v.company) + '</span></td>' +
        '<td class="px-md py-sm">' + s.confirmed + ' / ' + s.total + '점<br><span class="text-light-on-surface-variant">자료 충족률 ' + s.fillRate + '%</span></td>' +
        '<td class="px-md py-sm">' + badge(v.stage, v.stage === '우선 제안' ? 'ok' : 'warn') + '</td>' +
        '<td class="px-md py-sm">' + badge(v.verifyStatus, v.verifyStatus === '확인 완료' ? 'ok' : 'warn') + '</td>' +
        '<td class="px-md py-sm whitespace-nowrap"><div class="flex flex-wrap items-center gap-xs">' +
        vendorSaleLinkButtons(v, true) +
        '<button type="button" data-move-vendor="' + v.id + '|-1" class="px-sm py-xs rounded border border-light-outline-variant" aria-label="순위 위로">↑</button>' +
        '<button type="button" data-move-vendor="' + v.id + '|1" class="px-sm py-xs rounded border border-light-outline-variant" aria-label="순위 아래로">↓</button>' +
        '<button type="button" data-open-vendor="' + v.id + '" class="px-sm py-xs rounded border border-light-outline-variant">상세</button></div></td></tr>';
    }).join('');
    document.getElementById('priority-table').innerHTML =
      '<table class="w-full text-left font-body text-body-md"><thead><tr class="text-light-on-surface-variant font-label text-label-md">' +
      '<th class="px-md py-sm">순위</th><th class="px-md py-sm">상품 · 업체</th><th class="px-md py-sm">확인 점수</th><th class="px-md py-sm">단계</th><th class="px-md py-sm">확인 상태</th><th class="px-md py-sm">검증 링크 · 조정</th></tr></thead><tbody>' +
      (rows || '<tr><td class="px-md py-sm" colspan="6">업체가 없습니다.</td></tr>') + '</tbody></table>' +
      '<p class="font-label text-label-md text-light-on-surface-variant pt-sm">미입력 평가 항목은 임의 점수를 주지 않고 미확인으로 둡니다. 순위는 ↑↓로 운영자가 직접 수정할 수 있습니다.</p>';
  }

  var compareSort = { key: 'rankOrder', dir: 1 };
  function renderCompare() {
    var q = (document.getElementById('compare-search').value || '').trim();
    var stageF = document.getElementById('compare-stage-filter').value;
    var verifyF = document.getElementById('compare-verify-filter').value;
    var list = sortedVendors().filter(function (v) {
      if (q && (v.productName + v.company).indexOf(q) < 0) return false;
      if (stageF && v.stage !== stageF) return false;
      if (verifyF && v.verifyStatus !== verifyF) return false;
      return true;
    });
    list.sort(function (a, b) {
      var av, bv;
      if (compareSort.key === 'score') { av = scoreSummary(a).confirmed; bv = scoreSummary(b).confirmed; }
      else if (compareSort.key === 'purchases') { av = a.metrics.purchases == null ? -1 : a.metrics.purchases; bv = b.metrics.purchases == null ? -1 : b.metrics.purchases; }
      else if (compareSort.key === 'rating') { av = a.metrics.rating == null ? -1 : a.metrics.rating; bv = b.metrics.rating == null ? -1 : b.metrics.rating; }
      else { av = a[compareSort.key] || ''; bv = b[compareSort.key] || ''; }
      return (av < bv ? -1 : av > bv ? 1 : 0) * compareSort.dir;
    });
    function th(label, key) {
      return '<th class="px-md py-sm whitespace-nowrap"><button type="button" data-sort="' + key + '" class="font-label text-label-md">' + label + ' ↕</button></th>';
    }
    var rows = list.map(function (v) {
      var s = scoreSummary(v);
      var supplyConfirmed = SUPPLY_ITEMS.filter(function (it) { return v.supply[it[0]] && v.supply[it[0]].status === '확인됨'; }).length;
      return '<tr class="border-t border-light-outline-variant align-top">' +
        '<td class="px-md py-sm"><strong>' + esc(v.productName) + '</strong><div class="flex flex-wrap gap-xs pt-xs">' + vendorSaleLinkButtons(v, true) + '</div></td>' +
        '<td class="px-md py-sm">' + vendorCheckbox(v) + '<button type="button" data-open-vendor="' + v.id + '" class="text-light-primary underline">' + esc(v.company) + '</button><br><span class="text-light-on-surface-variant">' + esc(v.region) + '</span></td>' +
        '<td class="px-md py-sm">' + v.roles.map(function (r) { return badge(r, r === '역할 확인 필요' ? 'warn' : ''); }).join(' ') + '</td>' +
        '<td class="px-md py-sm">' + esc(v.origin || '확인 불가') + '</td>' +
        '<td class="px-md py-sm">' + fmtNum(v.metrics.purchases) + (v.metrics.purchasesPeriod ? '<br><span class="text-light-on-surface-variant">' + esc(v.metrics.purchasesPeriod) + '</span>' : '') + '</td>' +
        '<td class="px-md py-sm">' + fmtNum(v.metrics.reviews) + '</td>' +
        '<td class="px-md py-sm">' + (v.metrics.rating == null ? '확인 불가' : esc(v.metrics.rating)) + '</td>' +
        '<td class="px-md py-sm">' + esc(v.certification || '확인 불가') + (v.certScope ? '<br><span class="text-light-on-surface-variant">' + esc(v.certScope) + '</span>' : '') + '</td>' +
        '<td class="px-md py-sm">확인 ' + supplyConfirmed + '/' + SUPPLY_ITEMS.length + '항목</td>' +
        '<td class="px-md py-sm break-all">' + esc(v.contact.email || '없음') + '</td>' +
        '<td class="px-md py-sm whitespace-nowrap">' + esc(v.contact.phone || '없음') + '</td>' +
        '<td class="px-md py-sm">' + s.confirmed + '/' + s.total + '<br><span class="text-light-on-surface-variant">충족 ' + s.fillRate + '%</span></td>' +
        '<td class="px-md py-sm">' + badge(v.verifyStatus, v.verifyStatus === '확인 완료' ? 'ok' : 'warn') + '<br>' + badge(v.stage, '') + '</td></tr>';
    }).join('');
    document.getElementById('compare-table').innerHTML =
      '<table class="w-full text-left font-body text-body-md min-w-[1100px]"><thead><tr class="text-light-on-surface-variant">' +
      th('상품명', 'productName') + th('업체명', 'company') + '<th class="px-md py-sm">업체 유형</th><th class="px-md py-sm">원산지</th>' +
      th('구매 건수', 'purchases') + '<th class="px-md py-sm">상품평</th>' + th('평점', 'rating') +
      '<th class="px-md py-sm">인증</th><th class="px-md py-sm">공급 가능성</th><th class="px-md py-sm">이메일</th><th class="px-md py-sm">전화</th>' +
      th('점수', 'score') + '<th class="px-md py-sm">확인 상태</th></tr></thead><tbody>' +
      (rows || '<tr><td class="px-md py-sm" colspan="13">조건에 맞는 업체가 없습니다.</td></tr>') + '</tbody></table>';
  }

  function renderProposal() {
    document.getElementById('proposal-list').innerHTML = sortedVendors().map(function (v) {
      var opts = PROPOSAL_STATUSES.map(function (s) {
        return '<option' + (v.proposalStatus === s ? ' selected' : '') + '>' + s + '</option>';
      }).join('');
      return '<div class="flex flex-wrap items-center gap-md border border-light-outline-variant rounded-md p-md">' +
        vendorCheckbox(v) +
        '<div class="min-w-[220px]"><strong>' + esc(v.productName) + '</strong> · ' + esc(v.company) +
        '<br><span class="font-label text-label-md text-light-on-surface-variant">' + esc(v.contact.email || '이메일 없음') + ' · ' + esc(v.contact.phone || '') + '</span></div>' +
        '<label class="font-label text-label-md">진행 상태 <select data-proposal-status="' + v.id + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' + opts + '</select></label>' +
        '<button type="button" data-email-vendor="' + v.id + '" class="px-md py-sm rounded border border-light-outline-variant font-label text-label-md">이메일 초안</button>' +
        vendorSaleLinkButtons(v, false) +
        '<button type="button" data-open-vendor="' + v.id + '" class="px-md py-sm rounded border border-light-outline-variant font-label text-label-md">상세</button></div>';
    }).join('') || '<p>업체가 없습니다.</p>';
    var sel = document.getElementById('email-vendor-select');
    var cur = sel.value;
    sel.innerHTML = sortedVendors().map(function (v) {
      return '<option value="' + v.id + '">' + esc(v.productName) + ' · ' + esc(v.company) + '</option>';
    }).join('');
    if (cur) sel.value = cur;
  }

  function renderHistory() {
    document.getElementById('history-list').innerHTML = state.runs.slice().reverse().map(function (r, i, arr) {
      var prev = arr[i + 1];
      var changes = (r.changes || []).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('');
      return '<article class="border border-light-outline-variant rounded-md p-md flex flex-col gap-xs">' +
        '<div class="flex flex-wrap gap-sm items-center"><strong>' + esc(r.at) + '</strong>' + badge(r.status, r.status === '완료' ? 'ok' : 'warn') +
        '<span class="font-label text-label-md text-light-on-surface-variant">키워드: ' + esc(r.keyword || '(인기 상품 자동 탐색)') + ' · 최근 ' + r.periodDays + '일 · 채널: ' + esc((r.channels || []).join(', ')) + '</span></div>' +
        '<p class="font-body text-body-md">' + esc(r.message || '') + '</p>' +
        (changes ? '<ul class="list-disc pl-lg font-body text-body-md">' + changes + '</ul>' : '') +
        (prev ? '<span class="font-label text-label-md text-light-on-surface-variant">이전 조사(' + esc(prev.at) + ') 대비 변화는 위 항목에 표시됩니다.</span>' : '') +
        '</article>';
    }).join('') || '<p class="font-label text-label-md text-light-on-surface-variant">아직 조사 이력이 없습니다. 조사 실행을 눌러 첫 조사를 기록하세요.</p>';

    document.getElementById('sns-records').innerHTML = state.snsRecords.length ?
      '<table class="w-full text-left font-body text-body-md min-w-[900px]"><thead><tr class="text-light-on-surface-variant font-label text-label-md">' +
      '<th class="px-md py-sm">상품</th><th class="px-md py-sm">채널</th><th class="px-md py-sm">게시물/상품 URL</th><th class="px-md py-sm">게시일</th>' +
      '<th class="px-md py-sm">좋아요</th><th class="px-md py-sm">조회</th><th class="px-md py-sm">댓글</th><th class="px-md py-sm">구매 건수</th><th class="px-md py-sm">상품평/평점</th><th class="px-md py-sm">확인일</th></tr></thead><tbody>' +
      state.snsRecords.slice().reverse().map(function (r) {
        return '<tr class="border-t border-light-outline-variant"><td class="px-md py-sm">' + esc(r.productName) + '</td><td class="px-md py-sm">' + esc(r.channel) + '</td>' +
          '<td class="px-md py-sm break-all">' + (r.url ? '<a class="text-light-primary underline" target="_blank" rel="noopener" href="' + esc(r.url) + '">' + esc(r.url) + '</a>' : '없음') + '</td>' +
          '<td class="px-md py-sm">' + esc(r.postedAt || '확인 불가') + '</td><td class="px-md py-sm">' + fmtNum(r.likes) + '</td><td class="px-md py-sm">' + fmtNum(r.views) + '</td>' +
          '<td class="px-md py-sm">' + fmtNum(r.comments) + '</td><td class="px-md py-sm">' + fmtNum(r.purchases) + (r.purchasesPeriod ? ' (' + esc(r.purchasesPeriod) + ')' : '') + '</td>' +
          '<td class="px-md py-sm">' + fmtNum(r.reviews) + ' / ' + (r.rating == null ? '확인 불가' : esc(r.rating)) + '</td><td class="px-md py-sm">' + esc(r.checkedAt) + '</td></tr>';
      }).join('') + '</tbody></table>'
      : '<p class="font-label text-label-md text-light-on-surface-variant">수동 입력 기록이 없습니다.</p>';
  }

  function renderSettings() {
    document.getElementById('settings-form').innerHTML =
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">밥상충전소 담당자 이름</span>' +
      '<input id="set-manager-name" type="text" value="' + esc(state.settings.managerName) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>' +
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">담당자 연락처 (이메일/전화)</span>' +
      '<input id="set-manager-contact" type="text" value="' + esc(state.settings.managerContact) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>' +
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">쇼핑몰 주소 (이메일 하단 표시)</span>' +
      '<input id="set-shop-url" type="url" value="' + esc(state.settings.shopUrl || '') + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>' +
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">기본 조사 기간 (최근 N일)</span>' +
      '<input id="set-period" type="number" min="1" max="365" value="' + state.periodDays + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>' +
      '<div class="md:col-span-3"><button id="settings-save-btn" type="button" class="px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md">설정 저장</button></div>';
    document.getElementById('weights-form').innerHTML = SCORE_ITEMS.map(function (it) {
      return '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">' + it[1] + '</span>' +
        '<input type="number" min="0" max="100" data-weight="' + it[0] + '" value="' + (state.weights[it[0]] || 0) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>';
    }).join('') + '<div class="col-span-2 md:col-span-5"><button id="weights-save-btn" type="button" class="px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md">배점 저장</button></div>';
    var days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
    document.getElementById('schedule-form').innerHTML =
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">요일</span>' +
      '<select id="schedule-weekday" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' +
      days.map(function (d, i) { return '<option value="' + i + '"' + (String(state.schedule.weekday) === String(i) ? ' selected' : '') + '>매주 ' + d + '</option>'; }).join('') + '</select></label>' +
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">시간 (한국 시간)</span>' +
      '<input id="schedule-time" type="time" value="' + esc(state.schedule.time) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>' +
      '<button id="schedule-save-btn" type="button" class="px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md">일정 저장</button>' +
      badge('밥이 매주 월요일 오전 9시에 조사해 갱신', 'ok');
    document.getElementById('official-links').innerHTML = OFFICIAL_LINKS.map(function (l) {
      return '<a target="_blank" rel="noopener" href="' + l[1] + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-md text-light-primary">' + esc(l[0]) + '</a>';
    }).join('');
  }

  function searchLinks(keyword) {
    var q = encodeURIComponent(keyword || '국내 농수산물 인기 상품');
    return [
      ['인스타그램 검색', 'https://www.instagram.com/explore/search/keyword/?q=' + q],
      ['스레드 검색', 'https://www.threads.net/search?q=' + q],
      ['틱톡 검색', 'https://www.tiktok.com/search?q=' + q],
      ['G마켓 검색', 'https://browse.gmarket.co.kr/search?keyword=' + q],
      ['옥션 검색', 'https://browse.auction.co.kr/search?keyword=' + q],
      ['우체국쇼핑 검색', 'https://mall.epost.go.kr/search/search/searchList.jsp?searchText=' + q],
      ['SSG 검색', 'https://www.ssg.com/search.ssg?target=all&query=' + q],
      ['오아시스 검색', 'https://www.oasis.co.kr/search?searchKeyword=' + q]
    ];
  }
  function renderManualLinks() {
    var kw = document.getElementById('research-keyword').value.trim();
    document.getElementById('manual-links').innerHTML = searchLinks(kw).map(function (l) {
      return '<a target="_blank" rel="noopener" href="' + l[1] + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-md text-light-primary">' + esc(l[0]) + '</a>';
    }).join('');
  }
  function renderManualForm() {
    var fields = [
      ['productName', '상품명', 'text', 'required'], ['channel', '채널 (인스타그램/스레드/틱톡/G마켓 등)', 'text', ''],
      ['url', '게시물/상품 URL', 'url', ''], ['postedAt', '게시일', 'date', ''],
      ['likes', '좋아요 수', 'number', ''], ['views', '조회 수', 'number', ''], ['comments', '댓글 수', 'number', ''],
      ['purchases', '공개 구매 건수', 'number', ''], ['purchasesPeriod', '구매 건수 기간 (예: 누적/최근 15일)', 'text', ''],
      ['reviews', '상품평 수', 'number', ''], ['rating', '평점', 'number', ''], ['price', '판매 가격·규격', 'text', '']
    ];
    document.getElementById('manual-form').innerHTML = fields.map(function (f) {
      return '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">' + f[1] + '</span>' +
        '<input name="' + f[0] + '" type="' + f[2] + '" ' + (f[2] === 'number' ? 'min="0" step="any"' : '') + ' ' + f[3] +
        ' class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>';
    }).join('') + '<div class="col-span-2 md:col-span-4"><button type="submit" class="px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md">수동 지표 저장</button></div>';
  }

  function field(label, name, value, type) {
    return '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">' + label + '</span>' +
      '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : value) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>';
  }
  function area(label, name, value, rows) {
    return '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">' + label + '</span>' +
      '<textarea name="' + name + '" rows="' + (rows || 2) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' + esc(value || '') + '</textarea></label>';
  }
  var editingVendorId = null;
  function openVendor(id) {
    var v = id ? state.vendors.find(function (x) { return x.id === id; }) : null;
    if (!v) {
      v = seedVendor('', '', '', '', '', [], []);
      v.verifyStatus = '추가 확인 필요'; v.rankOrder = state.vendors.length + 1;
    }
    editingVendorId = v.id;
    document.getElementById('vendor-modal-title').textContent = (id ? '업체 상세 · ' : '업체 추가 · ') + (v.company || '새 업체');
    var roleChecks = ROLES.map(function (r) {
      return '<label class="inline-flex items-center gap-xs font-label text-label-md"><input type="checkbox" name="role" value="' + r + '"' +
        (v.roles.indexOf(r) >= 0 ? ' checked' : '') + '> ' + r + '</label>';
    }).join('');
    var supplyRows = SUPPLY_ITEMS.map(function (it) {
      var cur = v.supply[it[0]] || { status: '문의 필요', value: '' };
      return '<div class="grid grid-cols-1 md:grid-cols-3 gap-sm items-end">' +
        '<span class="font-label text-label-md">' + it[1] + '</span>' +
        '<select name="supply-status-' + it[0] + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' +
        ['확인됨', '문의 필요', '불가'].map(function (s) { return '<option' + (cur.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
        '<input name="supply-value-' + it[0] + '" type="text" value="' + esc(cur.value) + '" placeholder="확인된 조건/값" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></div>';
    }).join('');
    var scoreRows = SCORE_ITEMS.map(function (it) {
      var cur = v.scores[it[0]] || { score: null, basis: '' };
      return '<div class="grid grid-cols-1 md:grid-cols-3 gap-sm items-end">' +
        '<span class="font-label text-label-md">' + it[1] + ' (배점 ' + (state.weights[it[0]] || 0) + ')</span>' +
        '<input name="score-' + it[0] + '" type="number" min="0" max="' + (state.weights[it[0]] || 0) + '" step="any" value="' + (cur.score == null ? '' : cur.score) + '" placeholder="미입력=미확인" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' +
        '<input name="score-basis-' + it[0] + '" type="text" value="' + esc(cur.basis) + '" placeholder="점수 근거" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></div>';
    }).join('');
    var questions = (v.unknowns || []).slice();
    if (v.roles.indexOf('역할 확인 필요') >= 0) questions.push('직접 생산/제조 여부와 실제 생산자·제조원은 어디인가요?');
    if (!v.contact.email) questions.push('입점·도매 담당 공식 이메일이 있나요? (없으면 고객센터를 통해 담당 부서 연결 요청)');
    var s = scoreSummary(v);
    document.getElementById('vendor-modal-body').innerHTML =
      '<form id="vendor-form" class="flex flex-col gap-lg">' +
      '<div class="flex flex-wrap gap-sm">' + badge(v.verifyStatus, v.verifyStatus === '확인 완료' ? 'ok' : 'warn') +
      badge('확인 점수 ' + s.confirmed + '/' + s.total + ' · 자료 충족률 ' + s.fillRate + '%', '') +
      (v.updatedAt ? badge('수정일 ' + v.updatedAt, '') : '') + '</div>' +
      '<section class="flex flex-col gap-md"><h3 class="font-title text-title-md">기본 정보 · 역할 분류 (복수 선택)</h3>' +
      '<div class="grid grid-cols-1 md:grid-cols-3 gap-md">' +
      field('상품명', 'productName', v.productName) + field('업체명', 'company', v.company) + field('지역', 'region', v.region) +
      field('원산지', 'origin', v.origin) + field('생산자', 'producer', v.producer) + field('제조원', 'manufacturer', v.manufacturer) +
      field('가공원', 'processor', v.processor) + field('유통전문판매원', 'distributor', v.distributor) + field('판매원', 'seller', v.seller) +
      field('통신판매업자', 'mailOrder', v.mailOrder) + field('제조시설 소재지', 'facility', v.facility) +
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">확인 상태</span>' +
      '<select name="verifyStatus" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' +
      ['재검증 필요', '추가 확인 필요', '확인 완료'].map(function (x) { return '<option' + (v.verifyStatus === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="flex flex-wrap gap-md">' + roleChecks + '</div>' +
      '<label class="inline-flex items-center gap-xs font-label text-label-md"><input type="checkbox" name="producerConfirmed"' + (v.producerConfirmed ? ' checked' : '') + '> 생산자 확인 완료 (근거 확인 후에만 체크)</label>' +
      '<p class="font-label text-label-md text-light-on-surface-variant">판매자와 생산자 사업자명이 같아도 실제 생산 여부가 확인되지 않으면 확정하지 마세요. 위탁판매와 위탁생산은 구분해 기록하세요.</p></section>' +
      '<section class="flex flex-col gap-md"><h3 class="font-title text-title-md">판매 지표 (공개 수치만, 기간 구분)</h3><div class="grid grid-cols-1 md:grid-cols-3 gap-md">' +
      field('공개 구매 건수', 'm_purchases', v.metrics.purchases, 'number') + field('구매 건수 기간 (누적/최근 N일)', 'm_purchasesPeriod', v.metrics.purchasesPeriod) +
      field('상품평 수', 'm_reviews', v.metrics.reviews, 'number') + field('평점', 'm_rating', v.metrics.rating, 'number') +
      field('만족도', 'm_satisfaction', v.metrics.satisfaction) + field('판매 가격', 'm_price', v.metrics.price) +
      field('중량·규격', 'm_spec', v.metrics.spec) + field('판매 상태', 'm_salesStatus', v.metrics.salesStatus) +
      field('확인일', 'm_checkedAt', v.metrics.checkedAt, 'date') + field('지표 출처 URL', 'm_sourceUrl', v.metrics.sourceUrl, 'url') +
      '</div></section>' +
      '<section class="flex flex-col gap-md"><h3 class="font-title text-title-md">품질 근거 · 인증</h3><div class="grid grid-cols-1 md:grid-cols-3 gap-md">' +
      field('품종', 'q_variety', v.quality.variety) + field('생산·가공 방식', 'q_method', v.quality.method) +
      field('포장 방식', 'q_packaging', v.quality.packaging) + field('보관 조건', 'q_storage', v.quality.storage) +
      field('소비기한', 'q_expiry', v.quality.expiry) + field('인증 (명칭)', 'certification', v.certification) +
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">인증 적용 범위</span>' +
      '<select name="certScope" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' +
      ['', '업체 전체', '개별 상품', '확인 필요'].map(function (x) { return '<option value="' + x + '"' + (v.certScope === x ? ' selected' : '') + '>' + (x || '선택') + '</option>'; }).join('') + '</select></label>' +
      field('인증번호·품목·유효기간', 'certDetail', v.certDetail) + '</div>' +
      '<div class="grid grid-cols-1 md:grid-cols-3 gap-md">' + area('후기 반복 장점', 'q_pros', v.quality.pros) +
      area('후기 반복 불만', 'q_cons', v.quality.cons) + area('품질 미확인 사항', 'q_unverified', v.quality.unverified) + '</div>' +
      '<p class="font-label text-label-md text-light-on-surface-variant">업체 주장·공식 확인 사실·구매 후기를 구분해 적으세요. HACCP 인증업소 표현만으로 모든 상품이 인증 대상이라고 판단하지 마세요.</p>' +
      '<div class="flex flex-wrap gap-sm">' + OFFICIAL_LINKS.map(function (l) {
        return '<a target="_blank" rel="noopener" href="' + l[1] + '" class="px-sm py-xs rounded border border-light-outline-variant font-label text-label-sm text-light-primary">' + esc(l[0]) + '</a>';
      }).join('') + '</div></section>' +
      '<section class="flex flex-col gap-md"><h3 class="font-title text-title-md">공급 조건 (확인됨 / 문의 필요 구분)</h3>' + supplyRows + '</section>' +
      '<section class="flex flex-col gap-md"><h3 class="font-title text-title-md">연락처 (공식 공개 정보만)</h3><div class="grid grid-cols-1 md:grid-cols-3 gap-md">' +
      field('공식 사업자 이메일', 'c_email', v.contact.email, 'email') + field('공식 전화번호', 'c_phone', v.contact.phone) +
      '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">이메일 구분</span>' +
      '<select name="c_emailType" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' +
      ['입점·도매 담당', '고객센터', '확인 필요'].map(function (x) { return '<option' + (v.contact.emailType === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      field('공식 홈페이지', 'c_homepage', v.contact.homepage, 'url') + field('공식 문의폼 URL', 'c_form', v.contact.form, 'url') +
      field('연락처 출처 URL', 'c_sourceUrl', v.contact.sourceUrl, 'url') + '</div></section>' +
      '<section class="flex flex-col gap-md"><h3 class="font-title text-title-md">평가 (미입력 = 미확인)</h3>' + scoreRows +
      '<label class="flex flex-col gap-xs max-w-xs"><span class="font-label text-label-md text-light-on-surface-variant">평가 단계</span>' +
      '<select name="stage" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' +
      STAGES.map(function (x) { return '<option' + (v.stage === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label></section>' +
      '<section class="flex flex-col gap-md"><h3 class="font-title text-title-md">미확인 사항 · 자동 생성 질문</h3>' +
      area('미확인 사항 (한 줄에 하나)', 'unknowns', (v.unknowns || []).join('\n'), 4) +
      '<ul class="list-disc pl-lg font-body text-body-md">' + questions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' +
      area('입점 제안 메모', 'memo', v.memo, 3) +
      area('출처 링크 (한 줄에 이름|URL)', 'sources', (v.sources || []).map(function (x) { return x.label + '|' + x.url; }).join('\n'), 3) +
      '<div class="flex flex-wrap gap-sm">' + (v.sources || []).map(function (x) {
        return '<a target="_blank" rel="noopener" href="' + esc(x.url) + '" class="px-sm py-xs rounded border border-light-outline-variant font-label text-label-sm text-light-primary">' + esc(x.label) + '</a>';
      }).join('') + '</div></section>' +
      '<div class="flex flex-wrap gap-md border-t border-light-outline-variant pt-lg">' +
      '<button type="submit" class="px-lg py-md rounded bg-light-primary text-light-on-primary font-label text-label-lg">저장</button>' +
      (id ? '<button type="button" id="vendor-delete-btn" class="px-lg py-md rounded border border-light-outline-variant font-label text-label-lg">업체 삭제</button>' : '') +
      '</div></form>';
    document.getElementById('vendor-modal').classList.remove('hidden');
    document.getElementById('vendor-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var fd = new FormData(ev.target);
      var company = String(fd.get('company') || '').trim();
      var productName = String(fd.get('productName') || '').trim();
      if (!company || !productName) { toast('상품명과 업체명은 필수입니다.'); return; }
      var dup = state.vendors.find(function (x) { return x.id !== editingVendorId && x.company === company && x.productName === productName; });
      if (dup && !confirm('같은 상품·업체가 이미 등록되어 있습니다. 그래도 저장할까요?')) return;
      var nv = v;
      var prevStage = nv.stage;
      ['productName', 'company', 'region', 'origin', 'producer', 'manufacturer', 'processor', 'distributor', 'seller', 'mailOrder', 'facility', 'certification', 'certScope', 'certDetail', 'verifyStatus', 'stage', 'memo'].forEach(function (k) {
        nv[k] = String(fd.get(k) || '').trim();
      });
      if (nv.stage !== prevStage) nv.stageManual = true;
      nv.roles = fd.getAll('role'); if (!nv.roles.length) nv.roles = ['역할 확인 필요'];
      nv.producerConfirmed = !!fd.get('producerConfirmed');
      nv.metrics = {
        purchases: numOrNull(fd.get('m_purchases')), purchasesPeriod: String(fd.get('m_purchasesPeriod') || ''),
        reviews: numOrNull(fd.get('m_reviews')), rating: numOrNull(fd.get('m_rating')),
        satisfaction: String(fd.get('m_satisfaction') || ''), price: String(fd.get('m_price') || ''),
        spec: String(fd.get('m_spec') || ''), salesStatus: String(fd.get('m_salesStatus') || ''),
        checkedAt: String(fd.get('m_checkedAt') || ''), sourceUrl: String(fd.get('m_sourceUrl') || '')
      };
      nv.quality = {
        variety: String(fd.get('q_variety') || ''), method: String(fd.get('q_method') || ''),
        packaging: String(fd.get('q_packaging') || ''), storage: String(fd.get('q_storage') || ''),
        expiry: String(fd.get('q_expiry') || ''), pros: String(fd.get('q_pros') || ''),
        cons: String(fd.get('q_cons') || ''), unverified: String(fd.get('q_unverified') || '')
      };
      nv.contact = {
        email: String(fd.get('c_email') || '').trim(), phone: String(fd.get('c_phone') || '').trim(),
        emailType: String(fd.get('c_emailType') || '확인 필요'), homepage: String(fd.get('c_homepage') || ''),
        form: String(fd.get('c_form') || ''), sourceUrl: String(fd.get('c_sourceUrl') || '')
      };
      SUPPLY_ITEMS.forEach(function (it) {
        nv.supply[it[0]] = { status: String(fd.get('supply-status-' + it[0]) || '문의 필요'), value: String(fd.get('supply-value-' + it[0]) || '') };
      });
      SCORE_ITEMS.forEach(function (it) {
        var prev = nv.scores && nv.scores[it[0]];
        var nextScore = numOrNull(fd.get('score-' + it[0]));
        var nextBasis = String(fd.get('score-basis-' + it[0]) || '');
        var unchangedAuto = Boolean(prev && prev.auto === true && prev.score === nextScore && (prev.basis || '') === nextBasis);
        nv.scores[it[0]] = { score: nextScore, basis: nextBasis, auto: unchangedAuto };
      });
      nv.unknowns = String(fd.get('unknowns') || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      nv.sources = String(fd.get('sources') || '').split('\n').map(function (line) {
        var parts = line.split('|'); var url = (parts[1] || parts[0] || '').trim();
        return url ? { label: (parts[1] ? parts[0].trim() : url), url: url, checkedAt: today() } : null;
      }).filter(Boolean);
      nv.updatedAt = today();
      if (!state.vendors.find(function (x) { return x.id === nv.id; })) state.vendors.push(nv);
      autoScoreVendor(nv, state.weights, state.products, state.snsRecords);
      if (!state.products.find(function (p) { return p.name === nv.productName; })) {
        state.products.push({ id: uid(), name: nv.productName, pinned: false, provisional: true, rank: state.products.length + 1, prevRank: null, note: '업체 등록으로 추가' });
      }
      save(); closeVendor(); renderAll(); toast('업체 정보를 저장했습니다.');
    });
    var del = document.getElementById('vendor-delete-btn');
    if (del) del.addEventListener('click', function () {
      if (!confirm('이 업체를 삭제할까요?')) return;
      state.vendors = state.vendors.filter(function (x) { return x.id !== editingVendorId; });
      state.selectedVendorIds = state.selectedVendorIds.filter(function (x) { return x !== editingVendorId; });
      save(); closeVendor(); renderAll(); toast('삭제했습니다.');
    });
  }
  function closeVendor() { document.getElementById('vendor-modal').classList.add('hidden'); }

  function generateEmail(v) {
    var subject = '[밥상충전소] ' + v.productName + ' 입점 및 공급 협력 제안';
    var lines = [
      '안녕하세요, ' + v.company + ' 담당자님.',
      '',
      '밥상충전소는 국내 농수산물과 가공식품을 소개·판매하는 사업으로, 산지와 생산자를 확인한 상품을 중심으로 입점을 검토하고 있습니다.',
      '귀사의 ' + v.productName + ' 상품에 관심을 갖고 입점 및 공급 협력 가능 여부를 문의드립니다.',
      '',
      '아래 사항에 대해 회신 주시면 검토에 큰 도움이 되겠습니다.',
      '1. 밥상충전소 입점 및 재판매 협력 가능 여부',
      '2. 직접 생산 또는 직접 제조 여부 (외부 생산자 상품이라면 실제 생산자 정보)',
      '3. 공급가와 최소 주문수량',
      '4. 소비자 직접배송(위탁배송) 가능 여부',
      '5. 배송비와 출고 일정, 냉장·냉동 배송 조건',
      '6. 원산지 및 인증 자료 (인증 적용 범위 포함)',
      '7. 반품·교환 기준',
      '8. 상품 사진과 상세페이지 자료 사용 허용 여부',
      '9. 정산 조건',
      '10. 샘플 구매 가능 여부',
      '',
      '확인되지 않은 정보는 확정하지 않고 여쭙는 것이니, 가능한 범위에서 알려 주시면 감사하겠습니다.',
      '',
      '감사합니다.',
      '밥상충전소 ' + (state.settings.managerName || ''),
      state.settings.managerContact || '',
      state.settings.shopUrl ? '밥상충전소 쇼핑몰: ' + state.settings.shopUrl : ''
    ];
    return { subject: subject, body: lines.join('\n') };
  }

  function recordRun(keyword, periodDays, channels, status, message, changes) {
    state.runs.push({ id: uid(), at: today(), keyword: keyword, periodDays: periodDays, channels: channels, status: status, message: message, changes: changes || [] });
    state.lastResearchAt = today(); state.periodDays = periodDays; save();
  }

  async function runDirectWorkerResearch(keyword, periodDays, channels, statusEl) {
    var jobId = 'src_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    var meta = {};
    try { meta = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}') || {}; } catch (e) { meta = {}; }
    if (!Array.isArray(meta.sourcingJobs)) meta.sourcingJobs = [];
    meta.sourcingJobs.unshift({
      id: jobId,
      status: 'queued',
      keyword: keyword,
      periodDays: periodDays,
      channels: channels,
      createdAt: new Date().toISOString(),
      progressText: 'PC 워커에 실시간 API 수집 요청 전송 중…'
    });
    meta.sourcingJobs = meta.sourcingJobs.slice(0, 15);
    localStorage.setItem('ruah_workspace_meta_v1', JSON.stringify(meta));
    if (window.RuahWorkspaceSync && window.RuahWorkspaceSync.pushAllLocalToCloud) {
      await window.RuahWorkspaceSync.pushAllLocalToCloud();
    }

    var deadline = Date.now() + 110000;
    while (Date.now() < deadline) {
      await new Promise(function (r) { setTimeout(r, 3000); });
      if (window.RuahWorkspaceSync && window.RuahWorkspaceSync.pullCloudToLocal) {
        await window.RuahWorkspaceSync.pullCloudToLocal().catch(function () {});
      }
      var curMeta = {};
      try { curMeta = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}') || {}; } catch (e) { curMeta = {}; }
      var job = (curMeta.sourcingJobs || []).find(function (j) { return j.id === jobId; });
      if (!job) continue;
      if (job.progressText && statusEl) statusEl.textContent = job.progressText;
      if (job.status === 'done' && job.result) return job.result;
      if (job.status === 'error') throw new Error(job.error || job.progressText || 'PC 워커 실시간 수집 실패');
    }
    throw new Error('PC 워커 실시간 수집 응답 시간 초과 (110초)');
  }

  async function runAutoVerifyUnverifiedVendors() {
    var pending = state.vendors.filter(function (v) { return v && v.verifyStatus !== '확인 완료'; });
    if (!pending.length) {
      toast('모든 업체가 이미 [확인 완료] 상태입니다!');
      return;
    }
    var directInfo = getDirectSourcingInfo();
    if (!directInfo.connected || !window.RuahWorkspaceSync) {
      toast('PC 워커 직접 연동이 켜져 있어야 안티 자동 재검증이 실행됩니다.');
      return;
    }
    var statusEl = document.getElementById('auto-verify-status');
    var btns = document.querySelectorAll('[data-auto-verify]');
    btns.forEach(function (b) { b.disabled = true; b.textContent = '안티 자동 검증 중…'; });
    if (statusEl) {
      statusEl.classList.remove('hidden');
      statusEl.textContent = '🔍 안티가 미확인 업체 ' + pending.length + '곳의 공식 페이지·네이버 검색 근거를 자동 검증하고 있습니다…';
    }

    try {
      var jobId = 'ver_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
      var meta = {};
      try { meta = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}') || {}; } catch (e) { meta = {}; }
      if (!Array.isArray(meta.sourcingJobs)) meta.sourcingJobs = [];
      meta.sourcingJobs.unshift({
        id: jobId,
        kind: 'verify_vendors',
        status: 'queued',
        vendors: pending.map(function (v) {
          return {
            id: v.id, productName: v.productName, company: v.company, region: v.region,
            roles: v.roles, origin: v.origin, producer: v.producer, manufacturer: v.manufacturer,
            seller: v.seller, certification: v.certification, certScope: v.certScope,
            producerConfirmed: v.producerConfirmed, contact: v.contact, quality: v.quality,
            sources: v.sources, unknowns: v.unknowns, verifyStatus: v.verifyStatus
          };
        }),
        createdAt: new Date().toISOString(),
        progressText: 'PC 워커에 자동 재검증·추가확인 요청 전송 중…'
      });
      meta.sourcingJobs = meta.sourcingJobs.slice(0, 15);
      localStorage.setItem('ruah_workspace_meta_v1', JSON.stringify(meta));
      await window.RuahWorkspaceSync.pushAllLocalToCloud();

      var vRes = null;
      var deadline = Date.now() + 180000;
      while (Date.now() < deadline) {
        await new Promise(function (r) { setTimeout(r, 3000); });
        await window.RuahWorkspaceSync.pullCloudToLocal().catch(function () {});
        var curMeta = {};
        try { curMeta = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}') || {}; } catch (e) { curMeta = {}; }
        var job = (curMeta.sourcingJobs || []).find(function (j) { return j.id === jobId; });
        if (!job) continue;
        if (job.progressText && statusEl) statusEl.textContent = job.progressText;
        if (job.status === 'done' && job.result) { vRes = job.result; break; }
        if (job.status === 'error') throw new Error(job.error || job.progressText || '자동 검증 실패');
      }
      if (!vRes) throw new Error('PC 워커 자동 검증 응답 시간 초과 (180초)');

      var removedGeneric = 0;
      (vRes.patches || []).forEach(function (patch) {
        if (!patch || !patch.id) return;
        if (patch.isGeneric) {
          state.vendors = state.vendors.filter(function (v) { return v.id !== patch.id || isProtectedVendor(v); });
          removedGeneric++;
          return;
        }
        var target = state.vendors.find(function (v) { return v.id === patch.id; });
        if (!target) return;
        mergeResearchFields(target, patch, OPERATOR_VENDOR_FIELDS.concat(['supply', 'verifyNote', 'isGeneric']));
        if (patch.verifyStatus) target.verifyStatus = patch.verifyStatus;
        if (patch.producerConfirmed) target.producerConfirmed = true;
      });

      var pr = scoreAndPruneTopN(state, 10);
      save();
      renderAll();
      var doneMsg = '✅ 안티 자동 검증 완료: 확인 완료 ' + (vRes.confirmedCount || 0) + '곳' +
        (removedGeneric > 0 ? ' · 비실존/포괄 명칭 ' + removedGeneric + '곳 제거' : '') +
        (pr.removedVendors > 0 ? ' · 하위 ' + pr.removedVendors + '곳 정리' : '') +
        ' → 상위 ' + pr.keptVendors + '곳 유지!';
      if (statusEl) statusEl.textContent = doneMsg;
      toast(doneMsg);
    } catch (err) {
      var errMsg = '자동 검증 오류: ' + ((err && err.message) ? err.message : err);
      if (statusEl) statusEl.textContent = errMsg;
      toast(errMsg);
    } finally {
      btns.forEach(function (b) { b.disabled = false; b.textContent = '안티 자동 재검증·추가확인'; });
    }
  }

  async function runResearch() {
    var keyword = document.getElementById('research-keyword').value.trim();
    var periodDays = Math.max(1, Number(document.getElementById('research-period').value) || 15);
    var channels = Array.prototype.map.call(document.querySelectorAll('.research-channel:checked'), function (c) { return c.value; });
    var statusEl = document.getElementById('research-status');
    var resultEl = document.getElementById('research-result');
    var btn = document.getElementById('research-run-btn');
    btn.disabled = true; statusEl.textContent = '조사 중입니다…';
    renderManualLinks();
    var changes = [];
    try {
      // 1. PC 워커 실시간 직접 연동(NAVER API HUB + YouTube)이 켜져 있으면 우선 사용!
      var directInfo = getDirectSourcingInfo();
      if (directInfo.connected && window.RuahWorkspaceSync) {
        statusEl.textContent = '📡 PC 워커 직접 연동(' + directInfo.label + ')으로 실시간 데이터를 수집하고 있습니다…';
        var liveRes = await runDirectWorkerResearch(keyword, periodDays, channels, statusEl);
        var nextVer = Math.max(Number(state.appliedResearchVersion) || 0, 100) + 1;
        mergeResearch(state, {
          version: nextVer,
          researchedAt: liveRes.researchedAt || today(),
          periodDays: liveRes.periodDays || periodDays,
          products: liveRes.products || [],
          suppliers: liveRes.suppliers || [],
          runs: liveRes.run ? [liveRes.run] : [],
          notes: liveRes.notes || ''
        });
        (liveRes.snsRecords || []).forEach(function (r) {
          if (!r || !r.url) return;
          if (!state.snsRecords.some(function (x) { return x.url === r.url; })) {
            state.snsRecords.push({
              id: uid(),
              productName: r.productName || keyword || '제철 식품',
              channel: r.channel || 'YouTube',
              url: r.url,
              postedAt: r.postedAt || '',
              likes: numOrNull(r.likes),
              views: numOrNull(r.views),
              comments: numOrNull(r.comments),
              purchases: null,
              purchasesPeriod: '',
              reviews: null,
              rating: null,
              checkedAt: r.checkedAt || today()
            });
          }
        });
        var pruneInfo = scoreAndPruneTopN(state, 10);
        var liveMsg = '✅ 실시간 직접 연동 수집 완료 (' + (liveRes.usedChannels || []).join(', ') + '): 상품 ' +
          (liveRes.products || []).length + '개 · 업체 ' + (liveRes.suppliers || []).length + '곳 · SNS 실측 ' + (liveRes.snsRecords || []).length + '건 반영 · 점수 기준 상위 ' + pruneInfo.keptVendors + '개 유지' +
          (pruneInfo.removedVendors > 0 ? ' (하위 ' + pruneInfo.removedVendors + '개 자동 삭제)' : '') + '!';
        statusEl.textContent = liveMsg;
        resultEl.innerHTML = '<p class="font-body text-body-md text-light-success">' + esc(liveMsg) + '</p>' +
          (liveRes.run && liveRes.run.message ? '<p class="font-label text-label-md text-light-on-surface-variant">' + esc(liveRes.run.message) + '</p>' : '');
        toast('실시간 API 조사 · 점수 반영 · 상위 10개 정리를 완료했습니다!');
        return;
      }

      if (!window.RuahAiRouter || !window.RuahAiRouter.callOpenRouterJson) throw new Error('AI 라우터가 로드되지 않았습니다.');
      var systemPrompt = '당신은 국내 농수산물·가공식품 입점 소싱 조사원이다. 반드시 JSON만 반환한다. ' +
        '확인 불가 지표는 null로 두고 추정하지 않는다. 모든 수치와 업체 정보에는 출처 URL이 필수이며, 출처 없는 항목은 넣지 않는다. ' +
        '좋아요 수, 검색량, 판매량은 서로 다른 지표로 구분한다. 누적 구매 건수와 최근 기간 구매 건수를 구분하고, 기간이 확인되지 않은 수치를 최근 실적으로 표시하지 않는다. ' +
        '생산자·제조원·가공원·유통전문판매원·판매원을 구분하고, 직접 생산 여부가 확인되지 않으면 roles에 "역할 확인 필요"를 넣는다. 이메일은 공개된 공식 사업자 이메일만, 추측 금지.';
      var userPrompt = '조사 기간: 최근 ' + periodDays + '일. 채널: ' + channels.join(', ') + '. ' +
        (keyword ? '상품 키워드: ' + keyword : '국내 농수산물 및 가공식품 인기 상품 상위 5개를 새로 탐색하라. 기존 후보에 한정하지 마라.') +
        '\n다음 JSON 스키마로만 답하라: {"products":[{"name":"","reason":"","sources":[{"label":"","url":""}]}],' +
        '"vendors":[{"productName":"","company":"","region":"","roles":["역할 확인 필요"],"origin":"","producer":"","manufacturer":"","certification":"","email":"","phone":"","homepage":"",' +
        '"metrics":{"purchases":null,"purchasesPeriod":"","reviews":null,"rating":null,"price":"","spec":"","sourceUrl":""},"unknowns":[""],"sources":[{"label":"","url":""}]}],' +
        '"sns":[{"productName":"","channel":"","url":"","postedAt":"","likes":null,"views":null,"comments":null}],"notes":""}';
      var res = await window.RuahAiRouter.callOpenRouterJson('researcher', { systemPrompt: systemPrompt, userPrompt: userPrompt, temperature: 0.2, maxTokens: 6000 });
      var data = (res && res.parsed) || {};
      var newProducts = 0, newVendors = 0, dupWarnings = [];
      (data.products || []).forEach(function (p, i) {
        if (!p || !p.name) return;
        var ex = state.products.find(function (x) { return x.name === p.name; });
        if (ex) { ex.prevRank = ex.rank; ex.rank = i + 1; ex.provisional = true; ex.note = p.reason || ex.note; changes.push('순위 변화: ' + p.name + ' ' + ex.prevRank + '위 → ' + ex.rank + '위'); }
        else {
          state.products.push({ id: uid(), name: p.name, pinned: false, provisional: true, rank: i + 1, prevRank: null, note: p.reason || '조사에서 새로 발견 (잠정)' });
          newProducts++; changes.push('새 상품: ' + p.name);
        }
      });
      (data.vendors || []).forEach(function (av) {
        if (!av || !av.company || !av.productName) return;
        var dup = state.vendors.find(function (x) { return x.company === av.company && x.productName === av.productName; });
        if (dup) { dupWarnings.push(av.company); return; }
        var nv = seedVendor(av.productName, av.company, av.region || '', av.email || '', av.phone || '',
          (av.sources || []).filter(function (s) { return s && s.url; }).map(function (s) { return { label: s.label || s.url, url: s.url, checkedAt: today() }; }),
          av.unknowns || ['직접 생산/제조 여부 확인 필요']);
        nv.roles = (av.roles && av.roles.length) ? av.roles : ['역할 확인 필요'];
        nv.origin = av.origin || ''; nv.producer = av.producer || ''; nv.manufacturer = av.manufacturer || '';
        nv.certification = av.certification || ''; nv.contact.homepage = av.homepage || '';
        if (av.metrics) {
          nv.metrics.purchases = numOrNull(av.metrics.purchases);
          nv.metrics.purchasesPeriod = av.metrics.purchasesPeriod || '';
          nv.metrics.reviews = numOrNull(av.metrics.reviews);
          nv.metrics.rating = numOrNull(av.metrics.rating);
          nv.metrics.price = av.metrics.price || ''; nv.metrics.spec = av.metrics.spec || '';
          nv.metrics.sourceUrl = av.metrics.sourceUrl || ''; nv.metrics.checkedAt = today();
        }
        nv.verifyStatus = '추가 확인 필요'; nv.rankOrder = state.vendors.length + 1;
        state.vendors.push(nv); newVendors++; changes.push('새 업체: ' + av.productName + ' · ' + av.company);
      });
      (data.sns || []).forEach(function (r) {
        if (!r || !r.productName) return;
        state.snsRecords.push({ id: uid(), productName: r.productName, channel: r.channel || 'SNS', url: r.url || '', postedAt: r.postedAt || '',
          likes: numOrNull(r.likes), views: numOrNull(r.views), comments: numOrNull(r.comments),
          purchases: null, purchasesPeriod: '', reviews: null, rating: null, checkedAt: today() });
      });
      var pruneRes = scoreAndPruneTopN(state, 10);
      var msg = 'AI 조사 완료: 새 상품 ' + newProducts + '개, 새 업체 ' + newVendors + '곳 반영 · 점수 기준 상위 ' + pruneRes.keptVendors + '개 유지' +
        (pruneRes.removedVendors > 0 ? ' (하위 ' + pruneRes.removedVendors + '개 자동 삭제)' : '') + '.' +
        (dupWarnings.length ? ' 중복 업체 경고(건너뜀): ' + dupWarnings.join(', ') + '.' : '') +
        (data.notes ? ' 메모: ' + data.notes : '') + ' 모든 신규 정보는 재검증이 필요합니다.';
      recordRun(keyword, periodDays, channels, '완료', msg, changes);
      statusEl.textContent = msg;
      resultEl.innerHTML = '<p class="font-body text-body-md">' + esc(msg) + '</p>';
    } catch (err) {
      var reason = (err && err.message) ? err.message : '알 수 없는 오류';
      var failMsg = 'AI 조사 실패: ' + reason + ' — 아래 공개 검색 링크와 수동 입력으로 조사를 이어가세요. SNS·쇼핑몰 직접 연동은 미연결 상태입니다.';
      recordRun(keyword, periodDays, channels, '실패', failMsg, changes);
      statusEl.textContent = failMsg;
      resultEl.innerHTML = '<p class="font-body text-body-md text-light-warning">' + esc(failMsg) + '</p>' +
        '<div class="flex flex-wrap gap-sm">' + searchLinks(keyword).map(function (l) {
          return '<a target="_blank" rel="noopener" href="' + l[1] + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-md text-light-primary">' + esc(l[0]) + '</a>';
        }).join('') + '</div>';
    } finally {
      btn.disabled = false; save(); renderAll();
    }
  }

  function exportCsv() {
    var header = ['상품명', '업체명', '업체 유형', '지역', '원산지', '생산자', '제조원', '구매 건수', '구매 건수 기간', '상품평 수', '평점', '인증', '인증 범위', '공급 확인 항목', '이메일', '전화', '확인 점수', '자료 충족률(%)', '평가 단계', '진행 상태', '확인 상태', '출처 URL', '확인일'];
    var lines = [header.join(',')];
    sortedVendors().forEach(function (v) {
      var s = scoreSummary(v);
      var row = [v.productName, v.company, v.roles.join('/'), v.region, v.origin, v.producer, v.manufacturer,
        v.metrics.purchases == null ? '확인 불가' : v.metrics.purchases, v.metrics.purchasesPeriod,
        v.metrics.reviews == null ? '확인 불가' : v.metrics.reviews, v.metrics.rating == null ? '확인 불가' : v.metrics.rating,
        v.certification, v.certScope,
        SUPPLY_ITEMS.filter(function (it) { return v.supply[it[0]] && v.supply[it[0]].status === '확인됨'; }).length + '/' + SUPPLY_ITEMS.length,
        v.contact.email, v.contact.phone, s.confirmed + '/' + s.total, s.fillRate, v.stage, v.proposalStatus, v.verifyStatus,
        (v.sources || []).map(function (x) { return x.url; }).join(' '), v.metrics.checkedAt || v.updatedAt || ''];
      lines.push(row.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'babsang-sourcing-' + today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('CSV를 내보냈습니다.');
  }

  function renderSelectedEmails() {
    document.querySelectorAll('.selected-count').forEach(function (el) {
      el.textContent = '선택 ' + state.selectedVendorIds.length + '곳';
    });
    var statusEl = document.getElementById('mail-connection-status');
    if (statusEl) {
      statusEl.textContent = state.mailSettings.endpoint ? '발송 서버 연결됨' : '발송 서버 미연결';
      statusEl.className = 'font-label text-label-md ' + (state.mailSettings.endpoint ? 'text-light-success' : 'text-light-warning');
    }
    var listEl = document.getElementById('selected-email-list');
    if (!listEl) return;
    var list = selectedVendors();
    var changed = false;
    list.forEach(function (v) { if (ensureEmailDraft(v)) changed = true; });
    if (changed) save();
    if (!list.length) {
      listEl.innerHTML = '<p class="font-label text-label-md text-light-on-surface-variant">업체명 앞 체크박스를 선택하면 이메일 초안이 자동으로 생성되어 여기에 표시됩니다.</p>';
      return;
    }
    listEl.innerHTML = list.map(function (v) {
      var emailOk = hasEmail(v);
      var contactLine = emailOk
        ? '수신: ' + esc(v.contact.email)
        : '이메일 없음 - 전화/문의폼' + (v.contact.phone ? ' · ' + esc(v.contact.phone) : '') +
          (v.contact.form ? ' · <a class="text-light-primary underline" target="_blank" rel="noopener" href="' + esc(v.contact.form) + '">문의폼</a>' : '');
      return '<article class="border border-light-outline-variant rounded-md p-md flex flex-col gap-md">' +
        '<div class="flex flex-wrap items-center gap-sm justify-between">' +
        '<div>' + vendorCheckbox(v) + '<strong>' + esc(v.company) + '</strong> · ' + esc(v.productName) +
        '<br><span class="font-label text-label-md ' + (emailOk ? 'text-light-on-surface-variant' : 'text-light-warning') + '">' + contactLine + '</span></div>' +
        '<div class="flex flex-wrap gap-sm">' + badge(v.proposalStatus, v.proposalStatus === '제안 발송' ? 'ok' : '') +
        (v.emailSentAt ? badge('발송 ' + v.emailSentAt.slice(0, 16).replace('T', ' '), 'ok') : '') +
        (!emailOk ? badge('발송 대상 제외', 'warn') : '') + '</div></div>' +
        (v.lastEmailError ? '<p class="font-label text-label-md text-light-warning">최근 발송 실패: ' + esc(v.lastEmailError) + '</p>' : '') +
        '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">제목</span>' +
        '<input type="text" data-selected-subject="' + v.id + '" value="' + esc(v.emailDraft.subject) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant"></label>' +
        '<label class="flex flex-col gap-xs"><span class="font-label text-label-md text-light-on-surface-variant">본문</span>' +
        '<textarea rows="8" data-selected-body="' + v.id + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant">' + esc(v.emailDraft.body) + '</textarea></label>' +
        '</article>';
    }).join('');
  }

  function populateMailSettings() {
    var m = state.mailSettings;
    document.getElementById('mail-endpoint').value = m.endpoint || '';
    document.getElementById('mail-api-key').value = m.apiKey || '';
    document.getElementById('mail-from-name').value = m.fromName || '';
    document.getElementById('mail-reply-to').value = m.replyTo || '';
  }
  function saveMailSettingsFromForm() {
    state.mailSettings = {
      endpoint: document.getElementById('mail-endpoint').value.trim(),
      apiKey: document.getElementById('mail-api-key').value,
      fromName: document.getElementById('mail-from-name').value.trim(),
      replyTo: document.getElementById('mail-reply-to').value.trim()
    };
    save(); renderBadges(); renderSelectedEmails();
  }

  var pendingSendTargets = null;
  function excludedSummary(targets) {
    var parts = [];
    if (targets.noEmail.length) parts.push('이메일 없음 제외: ' + targets.noEmail.map(function (v) { return v.company; }).join(', '));
    if (targets.alreadySent.length) parts.push('이미 발송되어 제외(강제 재발송 체크 시 포함): ' + targets.alreadySent.map(function (v) { return v.company; }).join(', '));
    return parts;
  }
  function showMailtoFallback(targets) {
    var resultEl = document.getElementById('send-result');
    var links = targets.eligible.map(function (v) {
      return '<a href="' + esc(mailtoUrl(v)) + '" class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-md text-light-primary">' +
        esc(v.company) + ' 메일 앱으로 열기</a>';
    }).join('');
    var excluded = excludedSummary(targets).map(function (x) {
      return '<p class="font-label text-label-md text-light-on-surface-variant">' + esc(x) + '</p>';
    }).join('');
    resultEl.innerHTML =
      '<div class="border border-light-warning rounded-md p-md flex flex-col gap-md">' +
      '<strong>발송 서버가 연결되지 않았습니다.</strong>' +
      '<p class="font-body text-body-md">자동으로 발송되지 않았습니다. 발송 엔드포인트를 설정하거나, 아래 버튼으로 업체별 메일 앱을 열어 직접 보내세요. 메일 앱으로 보낸 경우 진행 상태를 ‘제안 발송’으로 직접 기록해 주세요.</p>' +
      (links ? '<div class="flex flex-wrap gap-sm">' + links + '</div>' : '<p class="font-label text-label-md text-light-warning">메일 앱으로 열 수 있는 업체가 없습니다.</p>') +
      excluded + '</div>';
    resultEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function openSendConfirm() {
    if (!state.selectedVendorIds.length) { toast('먼저 업체를 선택하세요.'); return; }
    var force = document.getElementById('force-resend').checked;
    var targets = getSendTargets(force);
    save();
    if (!state.mailSettings.endpoint) { showMailtoFallback(targets); return; }
    if (!targets.eligible.length) {
      document.getElementById('send-result').innerHTML =
        '<div class="border border-light-warning rounded-md p-md"><strong>발송할 업체가 없습니다.</strong>' +
        excludedSummary(targets).map(function (x) { return '<p class="font-label text-label-md">' + esc(x) + '</p>'; }).join('') + '</div>';
      return;
    }
    pendingSendTargets = targets;
    document.getElementById('send-confirm-body').innerHTML =
      '<p class="font-body text-body-md">아래 <strong>총 ' + targets.eligible.length + '곳</strong>에 업체별 개별 이메일로 발송합니다.</p>' +
      targets.eligible.map(function (v) {
        var summary = String(v.emailDraft.body || '').replace(/\s+/g, ' ').slice(0, 180);
        return '<article class="border border-light-outline-variant rounded-md p-md flex flex-col gap-xs">' +
          '<strong>' + esc(v.company) + '</strong><span class="font-label text-label-md text-light-on-surface-variant">' + esc(v.contact.email) + '</span>' +
          '<span class="font-label text-label-md">제목: ' + esc(v.emailDraft.subject) + '</span>' +
          '<p class="font-body text-body-md text-light-on-surface-variant">' + esc(summary) + (v.emailDraft.body.length > 180 ? '…' : '') + '</p></article>';
      }).join('') +
      excludedSummary(targets).map(function (x) {
        return '<p class="font-label text-label-md text-light-warning">' + esc(x) + '</p>';
      }).join('');
    document.getElementById('send-confirm-modal').classList.remove('hidden');
  }
  function closeSendConfirm() {
    document.getElementById('send-confirm-modal').classList.add('hidden');
    pendingSendTargets = null;
  }
  async function sendSelectedEmails() {
    if (!pendingSendTargets) return;
    var targets = pendingSendTargets;
    var btn = document.getElementById('send-confirm-btn');
    btn.disabled = true; btn.textContent = '발송 중…';
    var results = [];
    for (var i = 0; i < targets.eligible.length; i++) {
      var v = targets.eligible[i];
      try {
        // Apps Script 웹 앱은 브라우저 CORS 제한으로 응답을 읽을 수 없어
        // no-cors로 요청만 전송한다. 토큰은 본문에 담고 발송기가 검사한다.
        // 응답을 읽지 못하므로 성공 확정 대신 '발송 요청 전송됨'으로 기록한다.
        await fetch(state.mailSettings.endpoint, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            token: state.mailSettings.apiKey || '',
            to: v.contact.email.trim(),
            subject: v.emailDraft.subject,
            body: v.emailDraft.body,
            fromName: state.mailSettings.fromName || state.settings.managerName || '밥상충전소',
            replyTo: state.mailSettings.replyTo || ''
          })
        });
        v.proposalStatus = '제안 발송';
        v.emailSentAt = new Date().toISOString();
        v.lastEmailError = '';
        results.push({ vendor: v, ok: true, message: '발송 요청 전송됨 (Gmail 보낸편지함에서 확인)' });
      } catch (err) {
        v.lastEmailError = (err && err.message) ? err.message : '발송 실패';
        results.push({ vendor: v, ok: false, message: v.lastEmailError });
      }
      save();
    }
    btn.disabled = false; btn.textContent = '확인하고 발송';
    closeSendConfirm();
    renderAll();
    var okCount = results.filter(function (r) { return r.ok; }).length;
    document.getElementById('send-result').innerHTML =
      '<div class="border border-light-outline-variant rounded-md p-md flex flex-col gap-sm">' +
      '<strong>발송 결과: 요청 전송 ' + okCount + '곳 · 실패 ' + (results.length - okCount) + '곳</strong>' +
      results.map(function (r) {
        return '<p class="font-label text-label-md ' + (r.ok ? 'text-light-success' : 'text-light-warning') + '">' +
          esc(r.vendor.company) + ' — ' + esc(r.message) + (r.ok ? ' · 상태를 ‘제안 발송’으로 변경했습니다.' : ' · 상태는 유지했습니다.') + '</p>';
      }).join('') +
      excludedSummary(targets).map(function (x) {
        return '<p class="font-label text-label-md text-light-on-surface-variant">' + esc(x) + '</p>';
      }).join('') + '</div>';
    toast('이메일 발송이 끝났습니다. 성공 ' + okCount + '곳, 실패 ' + (results.length - okCount) + '곳');
  }
  if (typeof window !== 'undefined') {
    window.__sourcingMail = { getSendTargets: getSendTargets, ensureEmailDraft: ensureEmailDraft, mailtoUrl: mailtoUrl, hasEmail: hasEmail };
  }

  function renderAll() {
    renderBadges(); renderDashboard(); renderCompare(); renderProposal(); renderSelectedEmails(); renderHistory(); renderSettings();
  }

  function switchSourcingTab(tabId) {
    var valid = ['dashboard', 'research', 'compare', 'proposal', 'history', 'settings'];
    var target = valid.indexOf(tabId) >= 0 ? tabId : 'dashboard';
    document.querySelectorAll('.sourcing-tab-panel').forEach(function (panel) {
      panel.classList.toggle('hidden', panel.dataset.sourcingPanel !== target);
    });
    document.querySelectorAll('.sourcing-tab-btn').forEach(function (btn) {
      var active = btn.dataset.sourcingTab === target;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.toggle('bg-light-primary', active);
      btn.classList.toggle('text-light-on-primary', active);
      btn.classList.toggle('bg-light-surface-container-low', !active);
      btn.classList.toggle('text-light-on-surface-variant', !active);
      btn.classList.toggle('border', !active);
      btn.classList.toggle('border-light-outline-variant', !active);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var initHash = (window.location.hash || '').replace(/^#/, '');
    switchSourcingTab(initHash || 'dashboard');
    document.querySelectorAll('.sourcing-tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchSourcingTab(btn.dataset.sourcingTab);
      });
    });

    var stageSel = document.getElementById('compare-stage-filter');
    stageSel.innerHTML = '<option value="">평가 단계 전체</option>' + STAGES.map(function (s) { return '<option>' + s + '</option>'; }).join('');
    document.getElementById('research-period').value = state.periodDays;
    populateMailSettings();
    renderManualForm(); renderManualLinks(); renderAll();
    setInterval(function () { renderBadges(); }, 10000);
    document.getElementById('mail-settings-save-btn').addEventListener('click', function () { saveMailSettingsFromForm(); toast('발송 설정을 저장했습니다.'); });
    document.getElementById('send-selected-btn').addEventListener('click', function () { saveMailSettingsFromForm(); openSendConfirm(); });
    var bulkStatusSel = document.getElementById('bulk-proposal-status');
    if (bulkStatusSel) {
      bulkStatusSel.innerHTML = PROPOSAL_STATUSES.map(function (s) { return '<option>' + s + '</option>'; }).join('');
    }
    var bulkStatusBtn = document.getElementById('bulk-status-btn');
    if (bulkStatusBtn) bulkStatusBtn.addEventListener('click', function () {
      var list = selectedVendors();
      if (!list.length) { toast('먼저 업체를 선택하세요.'); return; }
      var status = bulkStatusSel ? bulkStatusSel.value : '';
      if (PROPOSAL_STATUSES.indexOf(status) < 0) { toast('변경할 진행상태를 선택하세요.'); return; }
      list.forEach(function (v) { v.proposalStatus = status; });
      save(); renderAll();
      toast('선택 업체 ' + list.length + '곳의 진행 상태를 ‘' + status + '’(으)로 변경했습니다.');
    });
    var bulkSendBtn = document.getElementById('bulk-send-btn');
    if (bulkSendBtn) bulkSendBtn.addEventListener('click', function () { saveMailSettingsFromForm(); openSendConfirm(); });
    document.getElementById('send-confirm-btn').addEventListener('click', sendSelectedEmails);
    document.getElementById('send-confirm-cancel').addEventListener('click', closeSendConfirm);
    document.getElementById('send-confirm-close').addEventListener('click', closeSendConfirm);
    document.getElementById('send-confirm-modal').addEventListener('click', function (e) { if (e.target === this) closeSendConfirm(); });

    document.getElementById('research-keyword').addEventListener('input', renderManualLinks);
    document.getElementById('research-run-btn').addEventListener('click', runResearch);
    document.getElementById('export-csv-btn').addEventListener('click', exportCsv);
    document.getElementById('add-vendor-btn').addEventListener('click', function () { openVendor(null); });
    document.getElementById('vendor-modal-close').addEventListener('click', closeVendor);
    document.getElementById('vendor-modal').addEventListener('click', function (e) { if (e.target === this) closeVendor(); });
    ['compare-search', 'compare-stage-filter', 'compare-verify-filter'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', renderCompare);
      document.getElementById(id).addEventListener('change', renderCompare);
    });
    document.getElementById('add-product-btn').addEventListener('click', function () {
      var name = prompt('후보 상품명을 입력하세요.');
      if (!name || !name.trim()) return;
      if (state.products.find(function (p) { return p.name === name.trim(); })) { toast('이미 등록된 상품입니다.'); return; }
      state.products.push({ id: uid(), name: name.trim(), pinned: false, provisional: true, rank: state.products.length + 1, prevRank: null, note: '운영자 추가' });
      save(); renderAll(); toast('후보 상품을 추가했습니다.');
    });
    document.getElementById('manual-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var fd = new FormData(ev.target);
      var rec = {
        id: uid(), productName: String(fd.get('productName') || '').trim(), channel: String(fd.get('channel') || '수동 입력'),
        url: String(fd.get('url') || ''), postedAt: String(fd.get('postedAt') || ''),
        likes: numOrNull(fd.get('likes')), views: numOrNull(fd.get('views')), comments: numOrNull(fd.get('comments')),
        purchases: numOrNull(fd.get('purchases')), purchasesPeriod: String(fd.get('purchasesPeriod') || ''),
        reviews: numOrNull(fd.get('reviews')), rating: numOrNull(fd.get('rating')), checkedAt: today()
      };
      if (!rec.productName) return;
      state.snsRecords.push(rec);
      if (!state.products.find(function (p) { return p.name === rec.productName; })) {
        state.products.push({ id: uid(), name: rec.productName, pinned: false, provisional: true, rank: state.products.length + 1, prevRank: null, note: '수동 입력으로 추가' });
      }
      save(); renderAll(); ev.target.reset(); toast('수동 지표를 저장했습니다.');
    });

    document.body.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.dataset.autoVerify !== undefined) {
        runAutoVerifyUnverifiedVendors();
      } else if (t.dataset.pruneTop10 !== undefined) {
        var pr = scoreAndPruneTopN(state, 10);
        save(); renderAll();
        toast('근거 점수를 반영해 상위 ' + pr.keptVendors + '개 업체만 남겼습니다.' + (pr.removedVendors > 0 ? ' (하위 ' + pr.removedVendors + '개 삭제)' : ''));
      } else if (t.dataset.selectAll !== undefined) {
        state.selectedVendorIds = state.vendors.map(function (v) { return v.id; });
        state.vendors.forEach(ensureEmailDraft); save(); renderAll(); toast('전체 업체를 선택하고 이메일 초안을 생성했습니다.');
      } else if (t.dataset.clearSelection !== undefined) {
        state.selectedVendorIds = []; save(); renderAll(); toast('선택을 해제했습니다. 생성된 초안은 보존됩니다.');
      } else if (t.dataset.openVendor) openVendor(t.dataset.openVendor);
      else if (t.dataset.pinProduct) {
        var p = state.products.find(function (x) { return x.id === t.dataset.pinProduct; });
        if (p) { p.pinned = !p.pinned; save(); renderAll(); }
      } else if (t.dataset.editProduct) {
        var ep = state.products.find(function (x) { return x.id === t.dataset.editProduct; });
        if (ep) { var nn = prompt('상품명 수정', ep.name); if (nn && nn.trim()) { ep.name = nn.trim(); save(); renderAll(); } }
      } else if (t.dataset.delProduct) {
        if (confirm('이 후보 상품을 삭제할까요? 업체 데이터는 유지됩니다.')) {
          state.products = state.products.filter(function (x) { return x.id !== t.dataset.delProduct; });
          save(); renderAll();
        }
      } else if (t.dataset.moveVendor) {
        var parts = t.dataset.moveVendor.split('|');
        var list = sortedVendors();
        var idx = list.findIndex(function (x) { return x.id === parts[0]; });
        var swap = idx + Number(parts[1]);
        if (idx >= 0 && swap >= 0 && swap < list.length) {
          var tmp = list[idx].rankOrder; list[idx].rankOrder = list[swap].rankOrder; list[swap].rankOrder = tmp;
          save(); renderAll();
        }
      } else if (t.dataset.sort) {
        if (compareSort.key === t.dataset.sort) compareSort.dir *= -1;
        else { compareSort.key = t.dataset.sort; compareSort.dir = 1; }
        renderCompare();
      } else if (t.dataset.emailVendor) {
        document.getElementById('email-vendor-select').value = t.dataset.emailVendor;
        document.getElementById('email-generate-btn').click();
        switchSourcingTab('proposal');
      } else if (t.id === 'settings-save-btn') {
        state.settings.managerName = document.getElementById('set-manager-name').value.trim();
        state.settings.managerContact = document.getElementById('set-manager-contact').value.trim();
        state.settings.shopUrl = document.getElementById('set-shop-url').value.trim();
        state.periodDays = Math.max(1, Number(document.getElementById('set-period').value) || 15);
        document.getElementById('research-period').value = state.periodDays;
        save(); renderAll(); toast('설정을 저장했습니다.');
      } else if (t.id === 'weights-save-btn') {
        document.querySelectorAll('[data-weight]').forEach(function (inp) {
          state.weights[inp.dataset.weight] = Math.max(0, Number(inp.value) || 0);
        });
        scoreAndPruneTopN(state, 10);
        save(); renderAll(); toast('배점을 저장하고 전체 점수를 다시 계산했습니다.');
      } else if (t.id === 'schedule-save-btn') {
        state.schedule.weekday = document.getElementById('schedule-weekday').value;
        state.schedule.time = document.getElementById('schedule-time').value || '09:00';
        save(); renderAll(); toast('일정을 저장했습니다. 밥이 매주 월요일 오전 9시에 조사해 갱신합니다.');
      }
    });
    document.body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset && t.dataset.selectVendor) {
        var sv = state.vendors.find(function (x) { return x.id === t.dataset.selectVendor; });
        if (t.checked) {
          if (!isSelected(t.dataset.selectVendor)) state.selectedVendorIds.push(t.dataset.selectVendor);
          if (sv) ensureEmailDraft(sv);
        } else {
          state.selectedVendorIds = state.selectedVendorIds.filter(function (x) { return x !== t.dataset.selectVendor; });
        }
        save(); renderAll();
        if (t.checked && sv) toast(sv.company + ' 이메일 초안을 생성했습니다.');
      } else if (t.dataset && t.dataset.proposalStatus) {
        var v = state.vendors.find(function (x) { return x.id === t.dataset.proposalStatus; });
        if (v) { v.proposalStatus = t.value; save(); toast('진행 상태를 저장했습니다.'); }
      }
    });

    document.body.addEventListener('input', function (e) {
      var t = e.target;
      if (!t.dataset) return;
      var id = t.dataset.selectedSubject || t.dataset.selectedBody;
      if (!id) return;
      var v = state.vendors.find(function (x) { return x.id === id; });
      if (!v) return;
      ensureEmailDraft(v);
      if (t.dataset.selectedSubject) v.emailDraft.subject = t.value;
      if (t.dataset.selectedBody) v.emailDraft.body = t.value;
      save();
    });
    document.getElementById('email-generate-btn').addEventListener('click', function () {
      var v = state.vendors.find(function (x) { return x.id === document.getElementById('email-vendor-select').value; });
      if (!v) { toast('업체를 먼저 선택하세요.'); return; }
      var draft = generateEmail(v);
      v.emailDraft = draft; save();
      document.getElementById('email-subject').value = draft.subject;
      document.getElementById('email-body').value = draft.body;
      renderSelectedEmails(); toast('이메일 초안을 생성했습니다.');
    });
    ['email-subject', 'email-body'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', function () {
        var v = state.vendors.find(function (x) { return x.id === document.getElementById('email-vendor-select').value; });
        if (!v) return;
        v.emailDraft = { subject: document.getElementById('email-subject').value, body: document.getElementById('email-body').value };
        save();
      });
    });
    document.getElementById('email-copy-btn').addEventListener('click', function () {
      var text = document.getElementById('email-subject').value + '\n\n' + document.getElementById('email-body').value;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('이메일 초안을 복사했습니다.'); }, function () { toast('복사에 실패했습니다. 직접 선택해 복사하세요.'); });
      } else toast('클립보드를 사용할 수 없습니다. 직접 선택해 복사하세요.');
    });
  });
})();
