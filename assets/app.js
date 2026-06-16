const state = {
  review: null,
  rules: [],
  benchmarks: null,
  selectedIssueId: null,
  severityFilter: "all",
  disciplineFilter: "all",
  layers: {},
  zoom: 1,
  viewMode: "review",
  presentationMode: false,
  presentationTimer: null,
  presentationStep: 0,
};

const severityText = {
  critical: "严重",
  high: "高",
  medium: "中",
  low: "低",
};

const workflowText = {
  done: "done",
  active: "active",
  todo: "todo",
};

const money = new Intl.NumberFormat("zh-CN");

async function request(path, options = {}) {
  try {
    const response = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
  } catch (error) {
    const fallback = await staticFallback(path, options);
    if (fallback) return fallback;
    throw error;
  }
}

async function staticFallback(path, options = {}) {
  const url = String(path);
  if (url.includes("/api/health")) {
    return { status: "ok", service: "huijian-turing-static-demo", mode: "static" };
  }
  if (url.includes("/api/rules")) {
    return fetch("assets/data/rules.json").then((response) => response.json());
  }
  if (url.includes("/api/benchmarks")) {
    return fetch("assets/data/benchmarks.json").then((response) => response.json());
  }
  if (url.includes("/api/reviews/demo") || url.endsWith("/api/reviews")) {
    return fetch("assets/data/demo-review.json").then((response) => response.json());
  }
  if (url.includes("/api/feedback")) {
    return { status: "recorded", mode: "static", message: "静态演示模式已模拟记录反馈。" };
  }
  if (url.includes("/api/assistant")) {
    let question = "";
    try {
      question = JSON.parse(options.body || "{}").question || "";
    } catch {
      question = "";
    }
    return { answer: localAssistantAnswer(question) };
  }
  return null;
}

function localAssistantAnswer(question) {
  if (question.includes("淋浴") || question.includes("41")) {
    return "静态演示版展示了小样本、多画法构件识别闭环：低置信度淋浴器会进入人工确认，并回流训练样本。";
  }
  if (question.includes("规则") || question.includes("依据")) {
    return "规则库按编号、专业、风险等级、审查依据和执行函数组织，当前覆盖建筑、消防、结构/机电与算法质控。";
  }
  if (question.includes("整改") || question.includes("建议")) {
    return "每条问题都给出坐标定位、通俗解释、审查依据和整改建议，方便非专业评委直接理解平台价值。";
  }
  return "慧建图灵展示的是建筑施工图 AI 审查闭环：AI 看图、空间推理、规则命中、风险高亮、报告导出和反馈回流。";
}

async function boot() {
  bindStaticEvents();
  try {
    await request("/api/health");
    setServiceStatus("在线", true);
    const [rules, benchmarks, review] = await Promise.all([
      request("/api/rules"),
      request("/api/benchmarks"),
      request("/api/reviews/demo?sample=demo-residential-01"),
    ]);
    state.rules = rules.rules;
    state.benchmarks = benchmarks;
    setReview(review);
  } catch (error) {
    setServiceStatus("未连接", false);
    document.querySelector("#assistant-answer").textContent =
      `请在源码目录运行 python run.py 后访问 http://127.0.0.1:8000。错误：${error.message}`;
  }
}

function bindStaticEvents() {
  document.querySelector("#run-demo").addEventListener("click", runDemo);
  document.querySelector("#export-report").addEventListener("click", exportReport);
  document.querySelector("#presentation-toggle").addEventListener("click", togglePresentationMode);
  document.querySelector("#drawing-file").addEventListener("change", handleUpload);
  document.querySelector("#assistant-form").addEventListener("submit", askAssistant);
  document.querySelector("#zoom-in").addEventListener("click", () => setZoom(state.zoom + 0.1));
  document.querySelector("#zoom-out").addEventListener("click", () => setZoom(state.zoom - 0.1));
  document.querySelector("#zoom-reset").addEventListener("click", () => setZoom(1));
  document.querySelectorAll("[data-view-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.viewMode = button.dataset.viewMode;
      document
        .querySelectorAll("[data-view-mode]")
        .forEach((item) => item.classList.toggle("active", item === button));
      renderDrawing();
    });
  });
  document.querySelectorAll("[data-severity]").forEach((button) => {
    button.addEventListener("click", () => {
      state.severityFilter = button.dataset.severity;
      document
        .querySelectorAll("[data-severity]")
        .forEach((item) => item.classList.toggle("active", item === button));
      selectFirstVisibleIssue();
      renderDrawing();
      renderIssues();
      renderIssueDetail();
      renderIssueStory();
      renderPresenterScript();
    });
  });
}

async function runDemo() {
  const review = await request("/api/reviews/demo?sample=demo-residential-01");
  setReview(review);
}

async function handleUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    let review;
    if (file.name.toLowerCase().endsWith(".json")) {
      const payload = JSON.parse(await file.text());
      review = await request("/api/reviews", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } else {
      review = await request("/api/reviews/demo?sample=demo-residential-01");
      review.drawing.name = `${file.name}（演示解析）`;
    }
    setReview(review);
  } catch (error) {
    alert(`图纸解析失败：${error.message}`);
  } finally {
    event.target.value = "";
  }
}

function setReview(review) {
  state.review = review;
  state.zoom = 1;
  state.layers = Object.fromEntries(
    (review.drawing.layers || defaultLayers()).map((layer) => [layer.id, layer.visible !== false]),
  );
  state.selectedIssueId = filteredIssues()[0]?.id || review.issues[0]?.id || null;
  renderAll();
}

function renderAll() {
  if (!state.review) return;
  renderHeader();
  renderShowcase();
  renderDemoStoryline();
  renderSummary();
  renderSheets();
  renderDisciplineTabs();
  renderLayers();
  renderWorkflow();
  renderPipeline();
  renderLegend();
  renderDrawing();
  renderIssues();
  renderIssueDetail();
  renderIssueStory();
  renderPresenterScript();
  renderRules();
  renderGraph();
  renderPilotChart();
  renderRiskHeatmap();
}

function renderHeader() {
  const review = state.review;
  document.querySelector("#project-name").textContent = review.project.name;
  document.querySelector("#project-phase").textContent = review.project.phase || "施工图审查";
  document.querySelector("#sheet-count").textContent = `${review.drawing.sheet_count} 张`;
  document.querySelector("#drawing-discipline").textContent = review.drawing.discipline;
  document.querySelector("#drawing-name").textContent = review.drawing.name;
  document.querySelector("#cad-scale").textContent = `${review.drawing.canvas.scale} / ${state.viewMode}`;
  document.querySelector("#review-clock").textContent =
    `AI 审查耗时 ${review.summary.review_time_minutes} 分钟`;
}

function renderSummary() {
  const summary = state.review.summary;
  const executedRules = state.review.pipeline.rule_engine.executed_rules;
  const metrics = [
    ["发现问题", summary.issue_count, "施工图全量扫描"],
    ["严重问题", summary.critical_count, "需优先复核"],
    ["高风险", summary.high_count, "进入整改队列"],
    ["预计避损", `${money.format(summary.estimated_saving_yuan)}`, "元"],
    ["规则覆盖", `${executedRules} 条`, "建筑/消防/机电/算法"],
  ];
  document.querySelector("#kpis").innerHTML = metrics
    .map(
      ([label, value, foot]) => `
        <div class="metric">
          <span>${escapeHtml(label)}</span>
          <strong>${escapeHtml(String(value))}</strong>
          <em>${escapeHtml(foot)}</em>
        </div>
      `,
    )
    .join("");
}

function renderShowcase() {
  const summary = state.review.summary;
  const top = largestIssue();
  const criticalText = summary.critical_count > 0 ? `${summary.critical_count} 个严重风险` : "无严重风险";
  document.querySelector("#showcase").innerHTML = `
    <div class="showcase-main">
      <span>AI 施工图体检完成</span>
      <strong>施工前发现 ${summary.issue_count} 个可定位问题</strong>
      <p>${escapeHtml(top?.plain_language || "AI 已完成图纸感知、空间关系推理和规则审查。")} 非专业评委只需看红色风险框，就能知道问题在哪里、为什么重要、该怎么改。</p>
    </div>
    <div class="showcase-card">
      <span>预计避免损失</span>
      <strong>${money.format(summary.estimated_saving_yuan)} 元</strong>
      <em>返工、货值与客诉综合估算</em>
    </div>
    <div class="showcase-card">
      <span>优先处理</span>
      <strong>${escapeHtml(criticalText)}</strong>
      <em>消防与货值问题自动置顶</em>
    </div>
    <div class="showcase-card">
      <span>审查速度</span>
      <strong>${summary.review_time_minutes} 分钟</strong>
      <em>人工基线 ${summary.manual_time_hours_baseline} 小时</em>
    </div>
  `;
}

function renderDemoStoryline() {
  const steps = [
    ["上传图纸", "保持设计院 2D CAD 工作习惯，无需先建 BIM。"],
    ["AI 看图", "识别房间、门窗、设备、车位、梁和消防构件。"],
    ["风险定位", "把隐藏在图纸里的错漏碰缺直接框出来。"],
    ["整改闭环", "输出依据、建议、责任人和反馈样本回流。"],
  ];
  document.querySelector("#demo-storyline").innerHTML = steps
    .map(
      ([title, text], index) => `
        <div class="story-step ${index === state.presentationStep ? "active" : ""}" data-index="${index + 1}">
          <strong>${escapeHtml(title)}</strong>
          <span>${escapeHtml(text)}</span>
        </div>
      `,
    )
    .join("");
}

function renderSheets() {
  const sheets = state.review.drawing.sheets?.length
    ? state.review.drawing.sheets
    : [{ code: "A-201", name: state.review.drawing.name, discipline: "建筑", issue_count: state.review.issues.length }];

  document.querySelector("#sheet-list").innerHTML = sheets
    .map(
      (sheet) => `
        <div class="sheet-item">
          <div class="sheet-code">${escapeHtml(sheet.code)}</div>
          <div>
            <div class="sheet-name">${escapeHtml(sheet.name)}</div>
            <div class="sheet-meta">${escapeHtml(sheet.discipline)} / ${escapeHtml(sheet.status || "已审查")}</div>
          </div>
          <div class="sheet-badge">${sheet.issue_count || 0}</div>
        </div>
      `,
    )
    .join("");
}

function renderDisciplineTabs() {
  const disciplines = ["all", ...new Set(state.review.issues.map((issue) => issue.discipline))];
  document.querySelector("#discipline-count").textContent = `${disciplines.length - 1} 类`;
  document.querySelector("#discipline-tabs").innerHTML = disciplines
    .map((discipline) => {
      const label = discipline === "all" ? "全部" : discipline;
      const active = state.disciplineFilter === discipline ? " active" : "";
      return `<button class="${active}" type="button" data-discipline="${escapeHtml(discipline)}">${escapeHtml(label)}</button>`;
    })
    .join("");

  document.querySelectorAll("[data-discipline]").forEach((button) => {
    button.addEventListener("click", () => {
      state.disciplineFilter = button.dataset.discipline;
      selectFirstVisibleIssue();
      renderDisciplineTabs();
      renderDrawing();
      renderIssues();
      renderIssueDetail();
      renderIssueStory();
      renderPresenterScript();
    });
  });
}

function renderLayers() {
  const layers = state.review.drawing.layers?.length ? state.review.drawing.layers : defaultLayers();
  document.querySelector("#layer-count").textContent = `${layers.length} 层`;
  document.querySelector("#layer-list").innerHTML = layers
    .map(
      (layer) => `
        <label class="layer-item">
          <input type="checkbox" data-layer="${escapeHtml(layer.id)}" ${state.layers[layer.id] ? "checked" : ""} />
          <span class="layer-name">${escapeHtml(layer.name)}</span>
          <span class="layer-count">${layer.count}</span>
        </label>
      `,
    )
    .join("");

  document.querySelectorAll("[data-layer]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      state.layers[checkbox.dataset.layer] = checkbox.checked;
      renderDrawing();
    });
  });
}

function renderWorkflow() {
  const workflow = state.review.drawing.review_workflow || [];
  document.querySelector("#workflow-list").innerHTML = workflow
    .map(
      (item) => `
        <div class="workflow-item">
          <span class="workflow-dot ${workflowText[item.status] || ""}"></span>
          <strong>${escapeHtml(item.name)}</strong>
          <span class="workflow-time">${escapeHtml(item.time)}</span>
        </div>
      `,
    )
    .join("");
}

function renderPipeline() {
  const pipe = state.review.pipeline;
  document.querySelector("#pipeline-pass-rate").textContent =
    `命中 ${state.review.summary.issue_count} 个问题`;
  const steps = [
    ["输入", `${state.review.drawing.sheet_count} 张图纸 / ${state.review.drawing.area_m2} m2`],
    ["感知", `${pipe.perception.detected_objects} 构件 / ${pipe.perception.segmented_spaces} 空间`],
    ["认知", `${pipe.knowledge_graph.nodes} 节点 / ${pipe.knowledge_graph.edges} 关系`],
    ["决策", `${pipe.rule_engine.executed_rules} 规则 / ${state.review.summary.issue_count} 命中`],
    ["输出", "高亮、清单、报告、反馈"],
  ];
  document.querySelector("#pipeline").innerHTML = steps
    .map(
      ([title, text]) => `
        <div class="pipe-step">
          <strong>${escapeHtml(title)}</strong>
          <span>${escapeHtml(text)}</span>
        </div>
      `,
    )
    .join("");
}

function renderLegend() {
  document.querySelector("#drawing-legend").innerHTML = `
    <span class="legend-item"><i class="legend-swatch issue"></i>AI 发现的问题</span>
    <span class="legend-item"><i class="legend-swatch space"></i>房间/空间识别</span>
    <span class="legend-item"><i class="legend-swatch"></i>构件识别</span>
    <span class="legend-item"><i class="legend-swatch relation"></i>空间关系推理</span>
    <span class="legend-item"><i class="legend-swatch safe"></i>低置信度回流</span>
  `;
}

function renderDrawing() {
  const review = state.review;
  const canvas = review.drawing.canvas;
  const issues = filteredIssues();
  const selected = state.selectedIssueId;
  const baseVisible = layerVisible("base");
  const spaceVisible = layerVisible("space");
  const objectVisible = layerVisible("object");
  const issueVisible = layerVisible("issue");
  const relationVisible = layerVisible("relation") || state.viewMode === "compare";

  const spaces = review.objects.spaces
    .map(
      (space) => `
        <g class="${spaceVisible ? "" : "hidden"}">
          <rect class="space" x="${space.x}" y="${space.y}" width="${space.w}" height="${space.h}" />
          <text class="drawing-label" x="${space.x + 12}" y="${space.y + 26}">${escapeHtml(space.label)}</text>
        </g>
      `,
    )
    .join("");

  const elements = review.objects.elements
    .map((item) => elementSvg(item, objectVisible))
    .join("");

  const relations = relationSvg(review.objects.relations || [], relationVisible);
  const callouts = calloutSvg(issues, selected, canvas);

  const issueBoxes = issues
    .map((issue, index) => {
      const box = inflate(issue.bbox, 12);
      const selectedClass = issue.id === selected ? " selected" : "";
      return `
        <g data-issue-id="${issue.id}" class="issue-hotspot${issueVisible ? "" : " hidden"}">
          <rect class="risk-halo" x="${box.x - 6}" y="${box.y - 6}" width="${box.w + 12}" height="${box.h + 12}" rx="10" />
          <rect class="issue-box${selectedClass}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" />
          <circle class="issue-marker${selectedClass}" cx="${box.x + box.w}" cy="${box.y}" r="13" />
          <text class="issue-marker-text" x="${box.x + box.w}" y="${box.y}">${index + 1}</text>
        </g>
      `;
    })
    .join("");

  document.querySelector("#drawing-viewer").innerHTML = `
    <div class="scan-beam"></div>
    <div class="drawing-stage" style="transform: scale(${state.zoom}); width: ${canvas.width}px;">
      <svg viewBox="0 0 ${canvas.width} ${canvas.height}" role="img" aria-label="施工图审查 CAD 视口">
        <rect class="cad-bg" x="0" y="0" width="${canvas.width}" height="${canvas.height}" />
        ${baseVisible ? buildGrid(canvas.width, canvas.height) : ""}
        <text class="drawing-label" x="58" y="58">${escapeHtml(review.drawing.name)}</text>
        <text class="drawing-label" x="58" y="84">模型空间 / ${escapeHtml(canvas.scale)} / ${escapeHtml(state.viewMode)}</text>
        ${spaces}
        ${elements}
        ${relations}
        ${issueBoxes}
        ${callouts}
      </svg>
    </div>
  `;

  document.querySelector("#cad-scale").textContent = `${Math.round(state.zoom * 100)}% / ${state.viewMode}`;

  document.querySelectorAll(".issue-hotspot").forEach((node) => {
    node.addEventListener("click", () => {
      state.selectedIssueId = node.dataset.issueId;
      renderDrawing();
      renderIssues();
      renderIssueDetail();
      renderIssueStory();
      renderPresenterScript();
    });
  });
}

function elementSvg(item, visible) {
  const label = escapeHtml(item.label);
  const hidden = visible ? "" : " hidden";
  const typeClass = `element ${item.type}`;
  if (["sprinkler", "shower"].includes(item.type)) {
    const cx = item.x + item.w / 2;
    const cy = item.y + item.h / 2;
    return `
      <g class="${hidden}" data-object-id="${item.id}">
        <circle class="${typeClass}" cx="${cx}" cy="${cy}" r="${Math.max(item.w, item.h) / 2}" />
        <text class="drawing-label" x="${item.x - 10}" y="${item.y - 8}">${label}</text>
      </g>
    `;
  }
  return `
    <g class="${hidden}" data-object-id="${item.id}">
      <rect class="${typeClass}" x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" />
      <text class="drawing-label" x="${item.x + 4}" y="${item.y - 8}">${label}</text>
    </g>
  `;
}

function relationSvg(relations, visible) {
  const hidden = visible ? "" : " hidden";
  const objects = new Map(
    [...state.review.objects.elements, ...state.review.objects.spaces].map((item) => [item.id, centerOf(item)]),
  );
  return relations
    .map((edge) => {
      const from = objects.get(edge.from);
      const to = objects.get(edge.to);
      if (!from || !to) return "";
      return `<line class="relation-line${hidden}" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" />`;
    })
    .join("");
}

function calloutSvg(issues, selectedIssueId, canvas) {
  if (!layerVisible("issue")) return "";
  const ordered = [...issues].sort((a, b) => {
    if (a.id === selectedIssueId) return -1;
    if (b.id === selectedIssueId) return 1;
    return severityRank(a.severity) - severityRank(b.severity);
  });
  return ordered
    .slice(0, 3)
    .map((issue, index) => {
      const center = {
        x: issue.bbox.x + issue.bbox.w / 2,
        y: issue.bbox.y + issue.bbox.h / 2,
      };
      const rightSide = center.x < canvas.width * 0.62;
      const x = rightSide ? Math.min(center.x + 58, canvas.width - 270) : Math.max(center.x - 285, 52);
      const y = clamp(center.y - 42 + index * 10, 112, canvas.height - 108);
      const lineEndX = rightSide ? x : x + 238;
      return `
        <g class="callout">
          <line class="callout-line" x1="${center.x}" y1="${center.y}" x2="${lineEndX}" y2="${y + 36}" />
          <rect class="callout-box" x="${x}" y="${y}" width="238" height="78" rx="8" />
          <text class="callout-title" x="${x + 12}" y="${y + 24}">${escapeHtml(shortText(issue.rule_name, 14))}</text>
          <text class="callout-copy" x="${x + 12}" y="${y + 47}">${escapeHtml(shortText(issue.plain_language || issue.evidence, 18))}</text>
          <text class="callout-copy" x="${x + 12}" y="${y + 65}">预计影响 ${money.format(issue.estimated_cost_yuan)} 元</text>
        </g>
      `;
    })
    .join("");
}

function renderIssues() {
  const issues = filteredIssues();
  document.querySelector("#issue-count").textContent = `${issues.length}/${state.review.issues.length}`;
  document.querySelector("#issue-list").innerHTML = issues
    .map((issue) => {
      const selectedClass = issue.id === state.selectedIssueId ? " selected" : "";
      return `
        <article class="issue-item${selectedClass}" data-issue-id="${issue.id}">
          <div class="issue-head">
            <div class="issue-title">${escapeHtml(issue.id)} ${escapeHtml(issue.rule_name)}</div>
            <span class="badge ${issue.severity}">${severityText[issue.severity]}</span>
          </div>
          <p>${escapeHtml(issue.evidence)}</p>
          <div class="issue-meta">
            <span>${escapeHtml(issue.discipline)}</span>
            <span>${escapeHtml(issue.sheet)}</span>
            <span>${escapeHtml(issue.cad_layer)}</span>
            <span>${money.format(issue.estimated_cost_yuan)} 元</span>
          </div>
        </article>
      `;
    })
    .join("");

  document.querySelectorAll(".issue-item").forEach((node) => {
    node.addEventListener("click", () => {
      state.selectedIssueId = node.dataset.issueId;
      renderDrawing();
      renderIssues();
      renderIssueDetail();
      renderIssueStory();
      renderPresenterScript();
    });
  });
}

function renderIssueDetail() {
  const issue = selectedIssue();
  document.querySelector("#feedback-status").textContent = "待处理";
  if (!issue) {
    document.querySelector("#issue-detail").innerHTML = `<div class="detail-block">当前筛选条件下无问题。</div>`;
    return;
  }
  document.querySelector("#selected-object").textContent =
    `${issue.object_label} / ${issue.rule_code}`;
  document.querySelector("#cursor-position").textContent =
    `X ${issue.coordinate.x} / Y ${issue.coordinate.y}`;
  document.querySelector("#issue-detail").innerHTML = `
    <div class="detail-block">
      <h3>${escapeHtml(issue.id)} ${escapeHtml(issue.rule_name)}</h3>
      <div class="detail-line"><span>风险等级</span><strong><span class="badge ${issue.severity}">${severityText[issue.severity]}</span></strong></div>
      <div class="detail-line"><span>责任角色</span><strong>${escapeHtml(issue.responsible_role)}</strong></div>
      <div class="detail-line"><span>图纸位置</span><strong>${escapeHtml(issue.sheet)} / ${escapeHtml(issue.cad_layer)}</strong></div>
      <div class="detail-line"><span>坐标</span><strong>X ${issue.coordinate.x}, Y ${issue.coordinate.y}</strong></div>
      <div class="detail-line"><span>置信度</span><strong>${Math.round(issue.confidence * 100)}%</strong></div>
      <div class="detail-line"><span>预计影响</span><strong>${money.format(issue.estimated_cost_yuan)} 元</strong></div>
    </div>
    <div class="detail-block">
      <h3>一句话说明</h3>
      <p>${escapeHtml(issue.plain_language || issue.evidence)}</p>
      <div class="detail-line"><span>价值</span><strong>${escapeHtml(issue.why_it_matters || "施工前处理可以降低返工和客诉风险。")}</strong></div>
    </div>
    <div class="detail-block">
      <h3>审查证据</h3>
      <p>${escapeHtml(issue.evidence)}</p>
      <div class="detail-line"><span>依据</span><strong>${escapeHtml(issue.clause)}</strong></div>
    </div>
    <div class="detail-block">
      <h3>整改建议</h3>
      <p>${escapeHtml(issue.suggestion)}</p>
    </div>
    <div class="detail-block">
      <h3>处理动作</h3>
      <div class="detail-actions">
        <button type="button" data-feedback="accepted">采纳</button>
        <button type="button" data-feedback="false_positive">误报</button>
        <button type="button" data-feedback="deferred">暂缓</button>
      </div>
    </div>
  `;

  document.querySelectorAll("[data-feedback]").forEach((button) => {
    button.addEventListener("click", async () => {
      await request("/api/feedback", {
        method: "POST",
        body: JSON.stringify({
          issue_id: issue.id,
          rule_code: issue.rule_code,
          object_id: issue.object_id,
          action: button.dataset.feedback,
          timestamp: new Date().toISOString(),
        }),
      });
      document.querySelector("#feedback-status").textContent = "已记录";
    });
  });
}

function renderIssueStory() {
  const issue = selectedIssue();
  if (!issue) {
    document.querySelector("#issue-story").innerHTML = `<div class="story-card"><p>当前筛选条件下没有问题。</p></div>`;
    return;
  }
  document.querySelector("#issue-story").innerHTML = `
    <div class="story-card">
      <h3>这张图哪里有问题？</h3>
      <p>${escapeHtml(issue.plain_language || issue.evidence)}</p>
    </div>
    <div class="story-card">
      <h3>为什么值得评委关注？</h3>
      <p>${escapeHtml(issue.why_it_matters || "AI 把隐蔽的设计质量风险提前暴露，让施工前整改有据可依。")}</p>
    </div>
    <div class="before-after">
      <div class="state-box before">
        <strong>当前设计</strong>
        ${escapeHtml(issue.before_state || "存在待复核风险。")}
      </div>
      <div class="state-box after">
        <strong>优化后</strong>
        ${escapeHtml(issue.after_state || "完成复核后进入整改闭环。")}
      </div>
    </div>
  `;
}

function renderPresenterScript() {
  const issue = selectedIssue();
  const status = state.presentationMode ? "自动演示中" : "手动浏览";
  document.querySelector("#presenter-status").textContent = status;
  if (!issue) {
    document.querySelector("#presenter-script").innerHTML =
      `<div class="presenter-card"><p>当前没有可讲解的问题。</p></div>`;
    return;
  }
  document.querySelector("#presenter-script").innerHTML = `
    <div class="presenter-card">
      <h3>讲解词</h3>
      <p>请看图纸中的红色标注。AI 不只是识别图形，而是把构件、空间和规则关联起来，直接指出：${escapeHtml(issue.plain_language || issue.evidence)}</p>
    </div>
    <div class="presenter-cue">
      <strong>讲给非专业评委听</strong>
      <span>1. 问题在哪里：${escapeHtml(issue.object_label)}，坐标 X ${issue.coordinate.x} / Y ${issue.coordinate.y}</span>
      <span>2. 为什么重要：${escapeHtml(issue.why_it_matters || "施工前发现可以降低返工和客诉。")}</span>
      <span>3. 平台价值：自动定位、给出依据、形成整改闭环。</span>
    </div>
  `;
}

function renderRules() {
  document.querySelector("#rule-count").textContent = `${state.rules.length} 条`;
  const rows = state.rules
    .map(
      (rule) => `
        <div class="rule-row">
          <span>${escapeHtml(rule.code)}</span>
          <span>${escapeHtml(rule.name)}</span>
          <span>${escapeHtml(rule.discipline)}</span>
          <span><span class="badge ${rule.severity}">${severityText[rule.severity]}</span></span>
          <span>${escapeHtml(rule.clause)}</span>
        </div>
      `,
    )
    .join("");
  document.querySelector("#rule-table").innerHTML = `
    <div class="rule-row header">
      <span>编号</span>
      <span>规则名称</span>
      <span>专业</span>
      <span>风险</span>
      <span>审查依据</span>
    </div>
    ${rows}
  `;
}

function renderGraph() {
  const relations = state.review.objects.relations || [];
  document.querySelector("#graph-count").textContent = `${relations.length} 条`;
  document.querySelector("#graph-list").innerHTML = relations
    .map(
      (edge) => `
        <div class="graph-item">
          <strong>${escapeHtml(edge.relation)}</strong>
          <div>${escapeHtml(edge.from)} -> ${escapeHtml(edge.to)}</div>
        </div>
      `,
    )
    .join("");
}

function renderPilotChart() {
  const pilots = state.benchmarks?.pilot_projects || [];
  const maxIssues = Math.max(...pilots.map((item) => item.issue_locations), 1);
  document.querySelector("#pilot-chart").innerHTML = pilots
    .map(
      (item) => `
        <div class="pilot-row">
          <span>${escapeHtml(item.name)}</span>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${(item.issue_locations / maxIssues) * 100}%"></div>
          </div>
          <strong>${item.issue_locations}</strong>
        </div>
      `,
    )
    .join("");
}

function renderRiskHeatmap() {
  const rows = Object.entries(
    state.review.issues.reduce((acc, issue) => {
      if (!acc[issue.discipline]) acc[issue.discipline] = { count: 0, cost: 0 };
      acc[issue.discipline].count += 1;
      acc[issue.discipline].cost += issue.estimated_cost_yuan || 0;
      return acc;
    }, {}),
  ).sort((a, b) => b[1].cost - a[1].cost);
  const maxCost = Math.max(...rows.map(([, value]) => value.cost), 1);
  document.querySelector("#risk-heatmap").innerHTML = rows
    .map(([discipline, value]) => {
      const width = Math.max(12, Math.round((value.cost / maxCost) * 100));
      return `
        <div class="heat-row">
          <span>${escapeHtml(discipline)}</span>
          <div class="heat-track"><div class="heat-fill" style="width:${width}%"></div></div>
          <strong>${value.count} 项</strong>
        </div>
      `;
    })
    .join("");
}

async function askAssistant(event) {
  event.preventDefault();
  const input = document.querySelector("#assistant-input");
  const issue = selectedIssue();
  const question = issue ? `${input.value} 当前问题：${issue.rule_name}` : input.value;
  const result = await request("/api/assistant", {
    method: "POST",
    body: JSON.stringify({ question }),
  });
  document.querySelector("#assistant-answer").textContent = result.answer;
}

function togglePresentationMode() {
  state.presentationMode = !state.presentationMode;
  document.body.classList.toggle("presenting", state.presentationMode);
  document.querySelector("#presentation-toggle").textContent = state.presentationMode ? "停止演示" : "演示模式";
  if (state.presentationMode) {
    startPresentationLoop();
  } else {
    stopPresentationLoop();
  }
  renderDemoStoryline();
  renderPresenterScript();
}

function startPresentationLoop() {
  stopPresentationLoop();
  const issues = presentationIssues();
  if (!issues.length) return;
  state.presentationTimer = setInterval(() => {
    const currentIndex = issues.findIndex((issue) => issue.id === state.selectedIssueId);
    const next = issues[(currentIndex + 1 + issues.length) % issues.length];
    state.selectedIssueId = next.id;
    state.presentationStep = (state.presentationStep + 1) % 4;
    renderDemoStoryline();
    renderDrawing();
    renderIssues();
    renderIssueDetail();
    renderIssueStory();
    renderPresenterScript();
  }, 3200);
}

function stopPresentationLoop() {
  if (state.presentationTimer) {
    clearInterval(state.presentationTimer);
    state.presentationTimer = null;
  }
}

function exportReport() {
  if (!state.review) return;
  const blob = new Blob([state.review.report_markdown], {
    type: "text/markdown;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${state.review.review_id}-review-report.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function filteredIssues() {
  if (!state.review) return [];
  return state.review.issues.filter((issue) => {
    const severityOk = state.severityFilter === "all" || issue.severity === state.severityFilter;
    const disciplineOk = state.disciplineFilter === "all" || issue.discipline === state.disciplineFilter;
    return severityOk && disciplineOk;
  });
}

function selectFirstVisibleIssue() {
  state.selectedIssueId = filteredIssues()[0]?.id || null;
}

function selectedIssue() {
  return state.review?.issues.find((issue) => issue.id === state.selectedIssueId) || filteredIssues()[0];
}

function presentationIssues() {
  return [...(state.review?.issues || [])].sort((a, b) => {
    const severity = severityRank(a.severity) - severityRank(b.severity);
    if (severity !== 0) return severity;
    return b.estimated_cost_yuan - a.estimated_cost_yuan;
  });
}

function largestIssue() {
  return [...(state.review?.issues || [])].sort(
    (a, b) => b.estimated_cost_yuan - a.estimated_cost_yuan,
  )[0];
}

function severityRank(severity) {
  return { critical: 0, high: 1, medium: 2, low: 3 }[severity] ?? 9;
}

function shortText(text, maxLength) {
  const value = String(text || "");
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function setZoom(value) {
  state.zoom = Math.max(0.7, Math.min(1.5, Number(value.toFixed(2))));
  renderDrawing();
}

function layerVisible(layerId) {
  return state.layers[layerId] !== false;
}

function defaultLayers() {
  return [
    { id: "base", name: "CAD 底图", count: 1, visible: true },
    { id: "space", name: "空间分割", count: 0, visible: true },
    { id: "object", name: "构件识别", count: 0, visible: true },
    { id: "issue", name: "问题标注", count: 0, visible: true },
    { id: "relation", name: "语义关系", count: 0, visible: false },
  ];
}

function buildGrid(width, height) {
  const lines = [];
  for (let x = 40; x < width; x += 60) {
    lines.push(`<line class="cad-grid" x1="${x}" y1="92" x2="${x}" y2="${height - 50}" />`);
  }
  for (let y = 100; y < height; y += 60) {
    lines.push(`<line class="cad-grid" x1="40" y1="${y}" x2="${width - 40}" y2="${y}" />`);
  }
  lines.push(`<line class="cad-axis" x1="40" y1="100" x2="${width - 40}" y2="100" />`);
  lines.push(`<line class="cad-axis" x1="40" y1="100" x2="40" y2="${height - 50}" />`);
  return lines.join("");
}

function inflate(box, amount) {
  return {
    x: Math.max(0, box.x - amount),
    y: Math.max(0, box.y - amount),
    w: box.w + amount * 2,
    h: box.h + amount * 2,
  };
}

function centerOf(item) {
  return {
    x: item.x + (item.w || item.width || 20) / 2,
    y: item.y + (item.h || item.height || 20) / 2,
  };
}

function setServiceStatus(text, ok) {
  document.querySelector("#service-status").textContent = text;
  document.querySelector("#service-status").style.color = ok ? "#86efac" : "#fecaca";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

boot();
