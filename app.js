(() => {
  "use strict";

  const data = window.FINANCIAL_DATA;
  if (!data || !Array.isArray(data.companies)) throw new Error("Financial data is missing");

  const COLORS = ["#1e5b4e", "#c78647", "#6b817a", "#b65e43"];
  const scopes = [
    { value: "all", label: "전체 25", start: 1, end: 25 },
    { value: "1-10", label: "1–10위", start: 1, end: 10 },
    { value: "11-20", label: "11–20위", start: 11, end: 20 },
    { value: "21-25", label: "21–25위", start: 21, end: 25 },
  ];
  const pages = [
    { label: "1–10위", start: 0, end: 10 },
    { label: "11–20위", start: 10, end: 20 },
    { label: "21–25위", start: 20, end: 25 },
  ];

  let selectedTicker = data.companies[0].ticker;
  let activeScope = "all";
  let query = "";
  let detailPage = 0;

  const $ = (selector) => document.querySelector(selector);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
  const finite = (value) => value !== null && value !== undefined && Number.isFinite(Number(value));
  const valueText = (value, suffix = "", digits = 1) => finite(value) ? `${Number(value).toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}` : "N/M";
  const dateText = (value) => value ? String(value).replaceAll("-", ".") : "자료 없음";
  const multipleText = (value) => !finite(value) ? "N/M" : Number(value) < 0 ? `순현금 ${Math.abs(Number(value)).toFixed(1)}배` : `${Number(value).toFixed(1)}배`;
  const holdingValueText = (value) => finite(value) ? `$${Number(value).toFixed(Number(value) < 1 ? 2 : 1)}B` : "N/M";

  function lineChart(rows, series, unit, baseline = null, baselineLabel = "") {
    const width = 720;
    const height = 276;
    const margin = { top: 24, right: 24, bottom: 42, left: 58 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const values = series.flatMap((item) => rows.map((row) => row[item.key])).filter(finite).map(Number);
    if (finite(baseline)) values.push(Number(baseline));
    if (!values.length) return '<div class="chart-empty">비교 가능한 값이 없습니다.</div>';
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min >= 0 && unit !== "주식수") min = 0;
    if (max === min) max = min + 1;
    const padding = (max - min) * 0.1;
    max += padding;
    if (min < 0) min -= padding;
    const x = (index) => margin.left + (index / Math.max(rows.length - 1, 1)) * innerWidth;
    const y = (value) => margin.top + ((max - value) / (max - min)) * innerHeight;
    const axis = (value) => unit === "%" ? `${Math.round(value)}%` : unit === "배" ? `${Math.round(value)}x` : unit === "주식수" ? `${value.toFixed(2)}B` : value.toFixed(1);
    const pathFor = (key) => {
      const chunks = [];
      let drawing = false;
      rows.forEach((row, index) => {
        const value = row[key];
        if (!finite(value)) { drawing = false; return; }
        chunks.push(`${drawing ? "L" : "M"}${x(index).toFixed(1)},${y(Number(value)).toFixed(1)}`);
        drawing = true;
      });
      return chunks.join(" ");
    };
    const ticks = Array.from({ length: 5 }, (_, index) => min + ((max - min) * index) / 4);
    const legend = `${series.map((item, index) => `<span><i style="background:${item.color || COLORS[index]}"></i>${escapeHtml(item.label)}</span>`).join("")}${finite(baseline) ? `<span><i style="height:1px;background:repeating-linear-gradient(90deg,#c78647 0 5px,transparent 5px 9px)"></i>${escapeHtml(baselineLabel)}</span>` : ""}`;
    const grid = ticks.map((tick) => `<g><line x1="${margin.left}" x2="${width - margin.right}" y1="${y(tick)}" y2="${y(tick)}" class="grid-line"/><text x="${margin.left - 10}" y="${y(tick) + 4}" text-anchor="end" class="axis-label">${axis(tick)}</text></g>`).join("");
    const years = rows.map((row, index) => `<text x="${x(index)}" y="${height - 13}" text-anchor="middle" class="year-label">${String(row.year).slice(2)}</text>`).join("");
    const baselineLine = finite(baseline) ? `<line x1="${margin.left}" x2="${width - margin.right}" y1="${y(Number(baseline))}" y2="${y(Number(baseline))}" class="baseline"/>` : "";
    const paths = series.map((item, seriesIndex) => {
      const color = item.color || COLORS[seriesIndex];
      const circles = rows.map((row, index) => finite(row[item.key]) ? `<circle cx="${x(index)}" cy="${y(Number(row[item.key]))}" r="4" fill="${color}" stroke="#fffdf7" stroke-width="2"><title>${row.year} ${escapeHtml(item.label)}: ${valueText(row[item.key], unit === "주식수" ? "B" : unit, unit === "주식수" ? 3 : 2)}</title></circle>` : "").join("");
      return `<g><path d="${pathFor(item.key)}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>${circles}</g>`;
    }).join("");
    return `<div class="chart-wrap"><div class="legend" aria-hidden="true">${legend}</div><svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="최대 10개 회계연도 추이">${grid}${years}${baselineLine}${paths}</svg></div>`;
  }

  function barChart(rows, currency) {
    const width = 720, height = 276;
    const margin = { top: 24, right: 24, bottom: 42, left: 58 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const values = rows.map((row) => finite(row.revenue) ? Number(row.revenue) : 0);
    if (!values.some((value) => value !== 0)) return '<div class="chart-empty">비교 가능한 값이 없습니다.</div>';
    const max = Math.max(...values) * 1.1 || 1;
    const step = innerWidth / Math.max(rows.length, 1);
    const barWidth = Math.max(step * 0.58, 10);
    const y = (value) => margin.top + innerHeight - (value / max) * innerHeight;
    const ticks = Array.from({ length: 5 }, (_, index) => (max * index) / 4);
    const grid = ticks.map((tick) => `<g><line x1="${margin.left}" x2="${width - margin.right}" y1="${y(tick)}" y2="${y(tick)}" class="grid-line"/><text x="${margin.left - 10}" y="${y(tick) + 4}" text-anchor="end" class="axis-label">${Math.round(tick)}</text></g>`).join("");
    const bars = rows.map((row, index) => {
      const value = finite(row.revenue) ? Number(row.revenue) : 0;
      const x = margin.left + step * index + (step - barWidth) / 2;
      const fill = index === rows.length - 1 ? "#c78647" : "#1e5b4e";
      return `<g><rect x="${x}" y="${y(value)}" width="${barWidth}" height="${innerHeight - (y(value) - margin.top)}" rx="5" fill="${fill}" opacity="${index === rows.length - 1 ? 1 : .84}"><title>${row.year} 매출: ${valueText(row.revenue, ` ${currency}B`, 2)}</title></rect><text x="${x + barWidth / 2}" y="${height - 13}" text-anchor="middle" class="year-label">${String(row.year).slice(2)}</text></g>`;
    }).join("");
    return `<div class="chart-wrap"><div class="legend"><span><i style="background:#1e5b4e"></i>매출 · ${currency} 십억</span></div><svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="최대 10개 회계연도 매출 추이">${grid}${bars}</svg></div>`;
  }

  function debtPanel(company) {
    const latest = company.annual.at(-1);
    if (!latest) return '<div class="chart-empty">비교 가능한 값이 없습니다.</div>';
    const figures = [
      { label: "총 이자부채", value: latest.debt, color: "#b65e43" },
      { label: "현금·단기투자", value: latest.cash, color: "#6b817a" },
      { label: "연간 순이익", value: latest.netIncome, color: "#1e5b4e" },
    ];
    const max = Math.max(...figures.map((item) => finite(item.value) ? Math.abs(Number(item.value)) : 0), 1);
    const bars = figures.map((item) => `<div class="balance-row"><div><span>${item.label}</span><b>${valueText(item.value, ` ${company.currency}B`, 2)}</b></div><div class="bar-track"><i style="width:${finite(item.value) ? (Math.abs(Number(item.value)) / max * 100).toFixed(1) : 0}%;background:${item.color}"></i></div></div>`).join("");
    return `<div class="debt-panel"><div class="debt-ratios"><div><span>총부채 / 순이익</span><strong>${multipleText(company.summary.grossDebtToNetIncome)}</strong></div><div><span>순부채 / 순이익</span><strong>${multipleText(company.summary.netDebtToNetIncome)}</strong></div></div><div class="balance-bars">${bars}</div><p class="micro-note">최신 회계연도 ${latest.year} 기준. 금융사는 예금·규제자본 등 산업별 항목이 빠져 단순 비교에 적합하지 않습니다.</p></div>`;
  }

  const metricCard = (label, value, note, tone = "") => `<article class="metric-card ${tone}"><p>${escapeHtml(label)}</p><strong>${escapeHtml(value)}</strong><span>${escapeHtml(note)}</span></article>`;

  function renderOverview() {
    const scope = scopes.find((item) => item.value === activeScope) || scopes[0];
    const normalized = query.trim().toLocaleLowerCase("ko-KR");
    const companies = data.companies.filter((company) => {
      const haystack = `${company.ticker} ${company.name} ${company.nameKo} ${company.sector} ${company.industry}`.toLocaleLowerCase("ko-KR");
      return company.rank >= scope.start && company.rank <= scope.end && (!normalized || haystack.includes(normalized));
    });
    $("#visible-count").textContent = companies.length;
    $("#scope-buttons").innerHTML = scopes.map((item) => `<button type="button" data-scope="${item.value}" class="${item.value === activeScope ? "active" : ""}">${item.label}</button>`).join("");
    $("#overview-body").innerHTML = companies.length ? companies.map((company) => `<tr><td><button class="company-cell" type="button" data-ticker="${company.ticker}"><span>${String(company.rank).padStart(2, "0")}</span><b>${company.ticker}</b><small>${escapeHtml(company.nameKo)}</small></button></td><td>${holdingValueText(company.holdingValueB)}</td><td class="key-cell">${valueText(company.portfolioWeight, "%", 1)}</td><td class="key-cell">${valueText(company.summary.currentPe, "배", 1)}</td><td>${valueText(company.summary.peMedian, "배", 1)}</td><td>${valueText(company.summary.roeMedian, "%", 1)}</td><td>${valueText(company.summary.roicMedian, "%", 1)}</td><td>${valueText(company.summary.epsCagr, "%", 1)}</td><td>${valueText(company.summary.revenueCagr, "%", 1)}</td><td class="${finite(company.summary.sharesCagr) && Number(company.summary.sharesCagr) <= 0 ? "good-cell" : "warn-cell"}">${valueText(company.summary.sharesCagr, "%", 1)}</td><td>${multipleText(company.summary.netDebtToNetIncome)}</td></tr>`).join("") : '<tr><td class="no-results" colspan="11">검색 조건에 맞는 기업이 없습니다.</td></tr>';
  }

  function renderDirectory() {
    $("#company-select").innerHTML = data.companies.map((company) => `<option value="${company.ticker}" ${company.ticker === selectedTicker ? "selected" : ""}>${String(company.rank).padStart(2, "0")} · ${company.ticker} · ${escapeHtml(company.nameKo)}</option>`).join("");
    $("#detail-page-buttons").innerHTML = pages.map((page, index) => `<button type="button" data-page="${index}" class="${index === detailPage ? "active" : ""}">${page.label}</button>`).join("");
    const page = pages[detailPage];
    $("#company-tabs").innerHTML = data.companies.slice(page.start, page.end).map((company) => `<button type="button" role="tab" aria-selected="${company.ticker === selectedTicker}" data-ticker="${company.ticker}" class="${company.ticker === selectedTicker ? "active" : ""}"><span>${String(company.rank).padStart(2, "0")}</span><b>${company.ticker}</b><small>${escapeHtml(company.nameKo)}</small></button>`).join("");
  }

  function renderDetail() {
    const company = data.companies.find((item) => item.ticker === selectedTicker) || data.companies[0];
    const summary = company.summary;
    const historyLabel = summary.historyRows >= 10 ? "10년" : summary.historyRows ? `공시 ${summary.historyRows}개년` : "장기자료 없음";
    const currentVsMedian = finite(summary.currentPe) && finite(summary.peMedian) ? (Number(summary.currentPe) / Number(summary.peMedian) - 1) * 100 : null;
    const notes = [];
    if (company.financialSector) notes.push('<div class="context-note"><b>금융업 참고</b><span>동일한 ROE·ROIC·부채 산식을 적용했습니다. 예금·보험준비금·규제자본 때문에 비금융사와 단순 비교하지 말고 추세 중심으로 보세요.</span></div>');
    if (summary.historyRows < 10) notes.push(`<div class="context-note"><b>공시기간 참고</b><span>현재 법인의 비교 가능한 연차 공시는 ${summary.historyRows}개년입니다. 10년 평균처럼 해석하지 마세요.</span></div>`);
    if (company.annual.length && company.annual.every((row) => !finite(row.eps))) notes.push('<div class="context-note"><b>EPS 공시 참고</b><span>SEC Companyfacts에서 비교 가능한 표준 희석 EPS·주식수 태그를 찾지 못했습니다. 현재 P/E는 별도의 TTM EPS 스냅샷으로 표시하며, 과거 EPS·P/E·주식수는 임의 추정하지 않고 N/M으로 남겼습니다.</span></div>');
    if (company.classes.length > 1) notes.push(`<div class="context-note"><b>복수 클래스 합산</b><span>13F 보유가치와 주식수는 ${escapeHtml(company.classes.join(", "))}를 합산했고, 재무·가격 차트는 ${company.ticker}를 대표 티커로 사용합니다.</span></div>`);
    const rawRows = company.annual.map((row) => `<tr><td><b>${row.year}</b></td><td>${row.fiscalEnd}</td><td>${valueText(row.roe, "%", 2)}</td><td>${valueText(row.roic, "%", 2)}</td><td>${valueText(row.pe, "배", 2)}</td><td>${valueText(row.eps, ` ${company.currency}`, 3)}</td><td>${valueText(row.revenue, ` ${company.currency}B`, 3)}</td><td>${valueText(row.shares, "B", 3)}</td><td>${valueText(row.netIncome, ` ${company.currency}B`, 3)}</td><td>${valueText(row.debt, ` ${company.currency}B`, 3)}</td><td>${valueText(row.cash, ` ${company.currency}B`, 3)}</td></tr>`).join("");

    $("#company-detail").innerHTML = `
      <section class="company-intro">
        <div class="rank-stamp"><span>13F RANK</span><strong>${String(company.rank).padStart(2, "0")}</strong></div>
        <div class="company-title"><div class="tag-row"><span>${escapeHtml(company.sector)}</span><span>${escapeHtml(company.industry)}</span><span>${company.currency} 보고</span></div><h2><span>${company.ticker}</span> ${escapeHtml(company.nameKo)}</h2><p class="legal-name">${escapeHtml(company.name)}</p><p class="company-description">${escapeHtml(company.description)}</p></div>
        <div class="holding-card"><p>버크셔 13F 보유가치</p><strong>${holdingValueText(company.holdingValueB)}</strong><span>포트폴리오 ${valueText(company.portfolioWeight, "%", 2)}</span><dl><div><dt>신고 주식수</dt><dd>${valueText(company.holdingSharesM, "M", 1)}</dd></div><div><dt>현재 주가</dt><dd>$${valueText(summary.currentPrice, "", 2)}</dd></div><div><dt>시가총액</dt><dd>$${valueText(summary.marketCap, "B", 1)}</dd></div><div><dt>가격 기준일</dt><dd>${dateText(summary.priceAsOf)}</dd></div></dl></div>
      </section>
      ${notes.join("")}
      <section class="thesis-grid"><article><span>왜 버크셔가 주목했을까</span><p>${escapeHtml(company.thesis)}</p></article><article><span>반드시 확인할 것</span><p>${escapeHtml(company.watch)}</p></article></section>
      <section class="metric-grid">
        ${metricCard("현재 P/E", valueText(summary.currentPe, "배", 1), `10년 중앙값 대비 ${valueText(currentVsMedian, "%", 1)}`, finite(currentVsMedian) && currentVsMedian > 15 ? "warm" : "")}
        ${metricCard(`ROE · ${historyLabel}`, valueText(summary.roeMedian, "%", 1), `중앙값 · 평균 ${valueText(summary.roeMean, "%", 1)}`)}
        ${metricCard(`ROIC · ${historyLabel}`, valueText(summary.roicMedian, "%", 1), `중앙값 · 평균 ${valueText(summary.roicMean, "%", 1)}`)}
        ${metricCard("EPS 성장률", valueText(summary.epsCagr, "%", 1), `${historyLabel} CAGR · 분할조정`)}
        ${metricCard("매출 성장률", valueText(summary.revenueCagr, "%", 1), `${historyLabel} CAGR · 보고통화`)}
        ${metricCard("희석 주식수 변화", valueText(summary.sharesCagr, "%", 1), finite(summary.sharesCagr) && summary.sharesCagr < 0 ? "감소는 주주에게 우호적" : "증가는 지분 희석 가능", finite(summary.sharesCagr) && summary.sharesCagr > 0 ? "warm" : "cool")}
      </section>
      <section class="charts-grid">
        <article class="chart-card wide"><div class="chart-heading"><div><p>QUALITY</p><h3>ROE와 ROIC</h3></div><span>평균 자본 기준 · %</span></div>${lineChart(company.annual,[{key:"roe",label:"ROE",color:COLORS[0]},{key:"roic",label:"ROIC",color:COLORS[1]}],"%")}</article>
        <article class="chart-card"><div class="chart-heading"><div><p>VALUATION</p><h3>회계연도 말 P/E</h3></div><span>연말 종가 ÷ 희석 EPS</span></div>${lineChart(company.annual,[{key:"pe",label:"P/E",color:COLORS[0]}],"배",summary.peMedian,"기간 중앙값")}</article>
        <article class="chart-card"><div class="chart-heading"><div><p>EARNING POWER</p><h3>희석 EPS</h3></div><span>${company.currency} / 주</span></div>${lineChart(company.annual,[{key:"eps",label:"희석 EPS",color:COLORS[1]}],"EPS")}</article>
        <article class="chart-card wide"><div class="chart-heading"><div><p>SCALE</p><h3>매출</h3></div><span>${company.currency} 십억</span></div>${barChart(company.annual,company.currency)}</article>
        <article class="chart-card"><div class="chart-heading"><div><p>OWNERSHIP</p><h3>희석 주식수</h3></div><span>십억 주 · 낮아지면 지분 확대</span></div>${lineChart(company.annual,[{key:"shares",label:"희석 주식수",color:COLORS[2]}],"주식수")}</article>
        <article class="chart-card"><div class="chart-heading"><div><p>BALANCE SHEET</p><h3>부채 부담</h3></div><span>${company.currency} 십억</span></div>${debtPanel(company)}</article>
      </section>
      <details class="raw-data"><summary><span>연도별 원자료 표</span><small>${company.annual.length}개 회계연도 · 그래프의 숫자를 직접 확인하기</small></summary><div class="table-scroll"><table><thead><tr><th>FY</th><th>회계연도 말</th><th>ROE</th><th>ROIC</th><th>P/E</th><th>희석 EPS</th><th>매출</th><th>희석 주식수</th><th>순이익</th><th>총부채</th><th>현금·단기투자</th></tr></thead><tbody>${rawRows || '<tr><td colspan="11" class="no-results">비교 가능한 연차 자료가 없습니다.</td></tr>'}</tbody></table></div></details>`;
  }

  function selectCompany(ticker, scroll) {
    const company = data.companies.find((item) => item.ticker === ticker);
    if (!company) return;
    selectedTicker = company.ticker;
    detailPage = Math.min(Math.floor((company.rank - 1) / 10), 2);
    renderDirectory();
    renderDetail();
    if (scroll) setTimeout(() => $("#company").scrollIntoView({ behavior: "smooth", block: "start" }), 20);
  }

  function populateMeta() {
    $("#hero-date").textContent = `13F ${dateText(data.meta.holdingsReportDate)} · 가격 ${dateText(data.meta.priceAsOf)}`;
    $("#report-date").textContent = dateText(data.meta.holdingsReportDate);
    $("#portfolio-value").textContent = `$${Number(data.meta.portfolioValueB).toFixed(1)}B`;
    const top25Weight = data.companies.reduce((total, company) => total + Number(company.portfolioWeight || 0), 0);
    $("#top25-weight").textContent = `${top25Weight.toFixed(1)}%`;
    $("#filing-link").href = data.meta.holdingsSourceUrl;
    $("#method-holdings").textContent = data.meta.holdingsMethod;
    $("#method-roe").textContent = data.meta.roeMethod;
    $("#method-roic").textContent = data.meta.roicMethod;
    $("#method-pe").textContent = data.meta.annualPeMethod;
    $("#method-current-pe").textContent = `${data.meta.currentPeMethod}. 기업별 EPS 기준일을 별도 표시합니다.`;
    $("#method-debt").textContent = `${data.meta.debtMethod}. 총부채와 현금을 따로 보여 순현금 기업도 구분합니다.`;
    $("#source-holdings").textContent = `${data.meta.holdingsSource} · 기준 ${dateText(data.meta.holdingsReportDate)} · 제출 ${dateText(data.meta.holdingsFilingDate)}`;
    $("#source-accounting").textContent = data.meta.accountingSource;
    $("#source-price").textContent = data.meta.priceSource;
    $("#source-history").textContent = data.meta.historyNote;
    $("#source-classes").textContent = data.meta.classNote;
    $("#source-scope").textContent = data.meta.holdingsScope;
  }

  $("#company-search").addEventListener("input", (event) => { query = event.target.value; renderOverview(); });
  $("#scope-buttons").addEventListener("click", (event) => { const button = event.target.closest("button[data-scope]"); if (!button) return; activeScope = button.dataset.scope; renderOverview(); });
  $("#overview-body").addEventListener("click", (event) => { const button = event.target.closest("button[data-ticker]"); if (button) selectCompany(button.dataset.ticker, true); });
  $("#company-select").addEventListener("change", (event) => selectCompany(event.target.value, false));
  $("#detail-page-buttons").addEventListener("click", (event) => { const button = event.target.closest("button[data-page]"); if (!button) return; detailPage = Number(button.dataset.page); selectedTicker = data.companies[pages[detailPage].start].ticker; renderDirectory(); renderDetail(); });
  $("#company-tabs").addEventListener("click", (event) => { const button = event.target.closest("button[data-ticker]"); if (button) selectCompany(button.dataset.ticker, false); });

  populateMeta();
  renderOverview();
  renderDirectory();
  renderDetail();
})();
