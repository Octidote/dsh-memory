window.__ModuleLoader__.load({
  id: "dsh-memory",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const ReactDOM = require("react-dom");
    const h = React.createElement;

    const PANEL_WIDTH = 488;
    const PANEL_HEIGHT = 704;
    const LIST_PAGE_SIZE = 50;
    const LIST_POLL_MS = 8000;
    const LIST_SEARCH_DELAY_MS = 180;

    const CATEGORY_FALLBACK = [
      { key: "preference", label: "偏好", color: "#e6a6ff" },
      { key: "project", label: "项目", color: "#7cb8ff" },
      { key: "environment", label: "环境", color: "#6fe0c0" },
      { key: "fact", label: "事实", color: "#ffd479" },
      { key: "plan", label: "计划", color: "#ff9f7a" },
      { key: "person", label: "人物", color: "#ff9ec4" },
      { key: "conversation", label: "对话", color: "#9aa7ff" },
      { key: "uncategorized", label: "未分类", color: "#8a8f98" },
    ];
    const CATEGORY_INDEX = new Map(CATEGORY_FALLBACK.map((entry) => [entry.key, entry]));
    const GRAPH_WIDTH = 440;
    const GRAPH_HEIGHT = 350;
    const GRAPH_MAX_MEMORIES = 120;
    const GRAPH_PER_CATEGORY_MAX = 48;
    const GRAPH_MAX_TAGS = 18;
    const GRAPH_LABEL_TAGS = 10;

    function categoryMeta(key) {
      return CATEGORY_INDEX.get(key) || CATEGORY_INDEX.get("uncategorized");
    }

    function memoryCategory(memory) {
      return memory && CATEGORY_INDEX.has(memory.category) ? memory.category : "uncategorized";
    }

    const CSS = `
.dsm-trigger{display:inline-flex;align-items:center;justify-content:center;gap:7px;box-sizing:border-box;width:100%;min-height:30px;padding:4px 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary,inherit);cursor:pointer;font:inherit;font-size:12px;line-height:1.2;transition:background-color .12s ease,color .12s ease;-webkit-app-region:no-drag}
.dsm-trigger:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}
.dsm-trigger[data-open="true"]{background:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16));color:var(--dsw-alias-label-primary,inherit)}
.dsm-trigger svg{flex:none}
.dsm-trigger-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsm-footer-actions{width:100%;min-width:0}
.dsm-footer-actions-row{display:flex;align-items:center;gap:3px}
.dsm-footer-actions-row .dsm-trigger{min-width:0}
.dsm-update{flex:none;border:0;border-radius:7px;padding:4px 5px;min-height:30px;background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;cursor:pointer;-webkit-app-region:no-drag}
.dsm-update:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.dsm-update:disabled{cursor:default;opacity:.7}
.dsm-update-error{display:block;padding:0 4px;font-size:11px;overflow-wrap:anywhere}
.dsm-panel{
  --ink:var(--dsw-alias-label-primary,#f4f5f7);
  --paper:var(--dsw-alias-bg-layer-1,#202125);
  --muted:color-mix(in srgb,var(--ink) 66%,var(--paper));
  --rule:color-mix(in srgb,var(--ink) 10%,var(--paper));
  --tint:color-mix(in srgb,var(--ink) 5%,var(--paper));
  --accent:color-mix(in srgb,#628dfa 74%,var(--ink));
  position:fixed;z-index:1000;box-sizing:border-box;display:flex;flex-direction:column;
  width:${PANEL_WIDTH}px;max-width:calc(100vw - 24px);height:min(84vh,${PANEL_HEIGHT}px);
  overflow:hidden;border:1px solid var(--rule);border-radius:18px;
  background:var(--paper);color:var(--ink);box-shadow:0 4px 12px #0001,0 18px 60px #0003;
  font-family:inherit;font-size:13px;line-height:1.5;-webkit-app-region:no-drag;
  container-type:inline-size
}
.dsm-panel *{box-sizing:border-box}
.dsm-panel button,.dsm-panel select,.dsm-panel input{font-family:inherit}
.dsm-panel :is(button,select):focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.dsm-panel svg{display:block;flex:none}
.dsm-head,.dsm-title,.dsm-head-actions,.dsm-tabs,.dsm-tab,.dsm-iconbtn,.dsm-search,.dsm-toolbar,.dsm-filter-wrap{display:flex;align-items:center}
.dsm-head{flex:none;justify-content:space-between;gap:12px;padding:15px 16px 13px}
.dsm-title{gap:9px;min-width:0;font-size:17px;line-height:1.4;font-weight:600;white-space:nowrap}
.dsm-title>svg{color:var(--accent)}
.dsm-badge{padding:1px 7px;border-radius:6px;background:var(--tint);color:var(--muted);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums}
.dsm-head-actions{gap:2px}
.dsm-iconbtn,.dsm-tab{justify-content:center;flex:none;border:0;background:transparent;color:var(--muted);cursor:pointer;font:inherit;transition:background .15s,color .15s}
.dsm-iconbtn{width:30px;height:30px;padding:0;border-radius:8px}
.dsm-iconbtn:hover{background:var(--tint);color:var(--ink)}
.dsm-iconbtn:disabled{opacity:.4;cursor:default}
.dsm-tabs{flex:none;padding:3px;background:var(--tint);border-radius:10px}
.dsm-tab{height:27px;gap:6px;padding:0 13px;border-radius:7px;font-size:12.5px}
.dsm-tab:hover{color:var(--ink)}
.dsm-tab[data-active="true"]{background:var(--paper);color:var(--ink);box-shadow:0 1px 4px #0002;font-weight:600}
.dsm-tab[data-active="true"] svg{color:var(--accent)}
.dsm-cats{display:flex;align-items:center;flex-wrap:wrap;gap:5px;padding:7px 10px 3px;overflow:visible;flex:none}
.dsm-chip{flex:none;display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1,#383838);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:10.5px;line-height:1;cursor:pointer;transition:background-color .12s ease,color .12s ease,border-color .12s ease}
.dsm-chip:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}
.dsm-chip[data-active="true"]{color:var(--dsw-alias-label-primary,inherit);font-weight:600}
.dsm-chip-dot{width:6px;height:6px;border-radius:50%;flex:none}
.dsm-chip-count{color:var(--dsw-alias-label-tertiary,#888);font-variant-numeric:tabular-nums}
.dsm-toolbar{gap:10px;padding:0 18px 10px;flex:none}
.dsm-search,.dsm-filter-wrap{height:37px;min-width:0;border-radius:10px;color:var(--muted);border:1px solid var(--rule);transition:border-color .15s}
.dsm-search{flex:1;background:var(--tint);padding:0 4px 0 11px;gap:8px;border-color:transparent}
.dsm-search:focus-within,.dsm-filter-wrap:focus-within{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 12%,transparent)}
.dsm-search input{font:inherit;color:var(--ink);flex:1;min-width:0;height:100%;outline:none;background:transparent;border:0;padding:0}
.dsm-search input::placeholder{color:var(--muted)}
.dsm-filter-wrap{position:relative;flex:none}
.dsm-filter-wrap svg{position:absolute;right:9px;pointer-events:none}
.dsm-filter,.dsm-cat-pick{appearance:none;border:0;border-radius:inherit;background:transparent;font:inherit;color:var(--ink);cursor:pointer}
.dsm-filter{height:100%;padding:0 30px 0 12px;max-width:132px;outline:none}
.dsm-panel select option{background:var(--paper);color:var(--ink)}
.dsm-panel .dsm-filter:focus-visible{outline:none}
.dsm-input{box-sizing:border-box;flex:1;min-width:0;height:28px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:6px;background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;outline:none}
.dsm-input:focus{border-color:var(--dsw-alias-state-business-primary,#6f9bf0)}
.dsm-input::placeholder{color:var(--dsw-alias-label-tertiary,#888)}
.dsm-textarea{flex:none;height:auto;min-height:110px;resize:vertical;padding:7px 8px;line-height:1.55}
.dsm-count{flex:none;color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
.dsm-list{flex:1;min-height:0;overflow:auto;padding:0 8px 10px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--rule) transparent}
.dsm-day{display:flex;align-items:center;gap:12px;margin:12px 10px 4px;color:var(--muted);font-size:12px;font-weight:500;line-height:18px}
.dsm-day::after{content:"";height:1px;flex:1;background:var(--rule)}
.dsm-row{border-radius:12px;transition:background-color .15s;scroll-margin:8px}
.dsm-row:hover,.dsm-row[data-expanded="true"]{background:var(--tint)}
.dsm-row[data-expanded="true"]{margin:4px 0 6px}
.dsm-summary{display:flex;gap:12px;align-items:flex-start;width:100%;margin:0;border:0;border-radius:12px;background:transparent;padding:12px 10px;cursor:pointer;text-align:left;font:inherit;color:var(--ink)}
.dsm-symbol{display:grid;place-items:center;width:32px;height:32px;flex:none;border-radius:10px;background:color-mix(in srgb,var(--category) 14%,transparent);color:var(--category)}
.dsm-content{flex:1;min-width:0}
.dsm-row-top,.dsm-row-meta,.dsm-actions,.dsm-mark,.dsm-action,.dsm-caption,.dsm-reply{display:flex;align-items:center}
.dsm-row-top{gap:8px;min-height:18px;margin-bottom:4px;color:var(--muted);font-size:12px;white-space:nowrap}
.dsm-label{color:color-mix(in srgb,var(--category) 75%,var(--ink));font-size:12.5px;font-weight:600}
.dsm-project{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}
.dsm-project::before{content:"·";margin-right:8px}
.dsm-mark{font-size:11px;gap:3px;color:color-mix(in srgb,#db8b19 58%,var(--ink))}
.dsm-time{margin-left:auto;font-variant-numeric:tabular-nums;font-size:11.5px}
.dsm-chevron{transition:transform .15s}
.dsm-row[data-expanded="true"] .dsm-chevron{transform:rotate(180deg)}
.dsm-text{display:block;font-size:14px;line-height:1.65;overflow-wrap:anywhere;white-space:pre-wrap}
.dsm-text[data-lines]{display:-webkit-box;-webkit-line-clamp:var(--lines);-webkit-box-orient:vertical;overflow:hidden;white-space:normal}
.dsm-text[data-lines="1"]{--lines:1}
.dsm-text[data-lines="2"]{--lines:2}
.dsm-row:is([data-blocked="true"],[data-suppressed="true"]) .dsm-text{color:var(--muted)}
.dsm-reply{color:var(--muted);gap:6px;margin-top:3px}
.dsm-reply .dsm-text{font-size:13px}
.dsm-text mark,.dsm-tag mark{color:inherit;background:color-mix(in srgb,#ebaf35 34%,transparent);border-radius:3px}
.dsm-row-extra{padding:0 14px 12px 54px;color:var(--ink);user-select:text}
.dsm-summary[aria-expanded="true"]{padding-bottom:5px}
.dsm-caption{gap:5px;font-size:12px;font-weight:600;color:var(--muted);margin:7px 0 3px}
.dsm-row-extra .dsm-caption:not(:first-child){margin-top:12px}
.dsm-row-meta{gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--muted);font-size:12px}
.dsm-cat-pick{appearance:auto;border:1px solid var(--rule);border-radius:6px;height:26px;padding:0 5px}
.dsm-actions{flex-wrap:wrap;gap:4px;border-top:1px solid var(--rule);margin-top:12px;padding-top:9px}
.dsm-action{gap:5px;justify-content:center;height:30px;padding:0 7px;border:0;border-radius:7px;cursor:pointer;font:inherit;font-size:12px;color:var(--muted);background:transparent}
.dsm-action:hover{background:var(--rule);color:var(--ink)}
.dsm-action[aria-pressed="true"]{color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
.dsm-action:disabled,.dsm-cat-pick:disabled{cursor:default;opacity:.6}
.dsm-action.dsm-del{margin-left:auto}
.dsm-action.dsm-del:hover{color:color-mix(in srgb,#f16464 75%,var(--ink));background:#e565651a}
.dsm-cat{display:inline-flex;align-items:center;padding:0 6px;border:1px solid transparent;border-radius:4px;font-size:11px}
.dsm-test{flex:1;min-height:0;overflow:auto;padding:8px 10px}
.dsm-test-bar{display:flex;gap:6px;align-items:center;margin-bottom:7px}
.dsm-test-btn{height:28px;padding:0 12px;border:1px solid var(--dsw-alias-state-business-primary,#6f9bf0);border-radius:6px;background:rgba(111,155,240,.16);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:11.5px;cursor:pointer}
.dsm-test-btn:disabled{opacity:.45;cursor:default}
.dsm-mode{display:flex;align-items:center;gap:6px;margin-bottom:8px;color:var(--dsw-alias-label-tertiary,#888);font-size:10.5px}
.dsm-mode b{color:var(--dsw-alias-label-secondary,inherit);font-weight:500}
.dsm-settings .dsm-mode{font-size:12px;color:var(--ink)}
.dsm-settings .dsm-sec-sub{color:var(--muted)}
.dsm-mode input[type=checkbox]{margin:0;accent-color:var(--accent)}
.dsm-overview{margin:8px 0 12px;font-size:12px;line-height:1.6}
.dsm-overview summary{cursor:pointer;font-weight:550}
.dsm-overview select{width:100%;margin:8px 0;padding:7px;color:var(--ink);background:var(--paper);border:1px solid var(--rule);border-radius:6px}
.dsm-overview ol{list-style:none;padding:0;margin:0;max-height:255px;overflow:auto}
.dsm-overview li{padding:7px 4px;border-bottom:1px solid var(--rule);overflow-wrap:anywhere;white-space:pre-wrap}
.dsm-overview button{background:var(--tint);border:none;border-radius:4px;padding:2px 4px;color:var(--accent);cursor:pointer;font:11px monospace}
.dsm-keywords{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin:0 0 8px;color:var(--muted)}
.dsm-keywords button{font:inherit;border:1px solid var(--rule);border-radius:12px;padding:1px 8px;max-width:100%;overflow-wrap:anywhere}
.dsm-test-row{padding:7px 8px;margin-bottom:5px;border:1px solid var(--dsw-alias-border-l1,#333);border-radius:7px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.05));font-size:11px;line-height:1.5}
.dsm-test-row[data-hit="true"]{border-color:rgba(111,155,240,.55);background:rgba(111,155,240,.1)}
.dsm-test-meta{display:flex;gap:7px;align-items:center;color:var(--dsw-alias-label-tertiary,#888);font-size:9.5px;margin-bottom:3px}
.dsm-test-score{margin-left:auto;font-variant-numeric:tabular-nums}
.dsm-test-text{color:var(--dsw-alias-label-primary,inherit);overflow-wrap:anywhere}
.dsm-data{margin-top:12px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1,#333)}
.dsm-data .dsm-test-bar{margin-top:6px}
.dsm-backup-message{margin:6px 0 2px;color:#8fd6b4}
.dsm-persist-error{color:#ffb4a2}
.dsm-settings{flex:1;min-height:0;overflow:auto;padding:0 18px 12px;overscroll-behavior:contain}
.dsm-sec{padding:12px 0;border-top:1px solid var(--dsw-alias-border-l1,#33333388)}
.dsm-sec:first-child{border-top:0;padding-top:4px}
.dsm-sec-title{margin-bottom:8px;color:var(--dsw-alias-label-primary,inherit);font-size:11.5px;font-weight:600;letter-spacing:.2px}
.dsm-sec-sub{margin:0 0 8px;color:var(--dsw-alias-label-tertiary,#888);font-size:10px;line-height:1.55}
.dsm-danger{color:var(--dsw-alias-state-error-primary,#f08a8a);border-color:rgba(240,138,138,.35)}
.dsm-danger:hover{border-color:rgba(240,138,138,.6);color:#ffb4a2}
.dsm-backup-list{margin-top:6px;border:1px solid var(--dsw-alias-border-l1,#333);border-radius:7px;overflow:hidden}
.dsm-backup-row{display:flex;align-items:center;gap:6px;padding:5px 7px;border-top:1px solid var(--dsw-alias-border-l1,#333)}
.dsm-backup-row:first-child{border-top:0}
.dsm-backup-meta{display:flex;flex-direction:column;min-width:0;flex:1;gap:1px}
.dsm-backup-meta b{font-size:10px;font-weight:600;color:var(--dsw-alias-label-secondary,inherit)}
.dsm-backup-meta span{font-size:9px;color:var(--dsw-alias-label-tertiary,#888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsm-backup-actions{display:flex;gap:3px;flex:none}
.dsm-mini{height:20px;padding:0 5px;border:1px solid var(--dsw-alias-border-l2,#444);border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary,#bbb);font-size:9px;cursor:pointer}
.dsm-mini:hover{border-color:#7cb8ff;color:#cfe4ff}
.dsm-mini:disabled{opacity:.4;cursor:default}
.dsm-backup-import{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:7px;font-size:10px;color:var(--dsw-alias-label-secondary,inherit)}
.dsm-backup-import input{max-width:150px;font-size:9px;color:var(--dsw-alias-label-tertiary,#888)}
.dsm-quality{flex:none;padding:0 10px 5px;color:var(--dsw-alias-label-tertiary,#888);font-size:9.5px;line-height:1.3}
.dsm-quality b{color:var(--dsw-alias-label-secondary,inherit);font-weight:500}
.dsm-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.dsm-tag{display:inline-block;max-width:100%;overflow-wrap:anywhere;padding:2px 7px;border-radius:6px;background:var(--rule);color:var(--muted);font-size:12px;line-height:1.6}
.dsm-tag[data-clickable="true"]{cursor:pointer}
.dsm-tag[data-clickable="true"]:hover{background:var(--dsw-alias-interactive-bg-hover-accent,rgba(120,160,255,.2));color:var(--dsw-alias-label-primary,inherit)}
.dsm-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:130px;height:100%;padding:18px;color:var(--muted);text-align:center;font-size:13px}
.dsm-empty strong{color:var(--ink);font-weight:500;font-size:15px;margin-top:6px}
.dsm-empty-hint{font-size:12px;line-height:1.5;max-width:270px}
.dsm-hint{margin:0;color:var(--dsw-alias-label-tertiary,#888);font-size:10.5px;line-height:1.55}
.dsm-error{margin:4px 10px 0;padding:6px 8px;border:1px solid var(--dsw-alias-state-error-primary,rgba(240,100,100,.5));border-radius:6px;color:var(--dsw-alias-state-error-primary,#f08a8a);font-size:11px;overflow-wrap:anywhere}
.dsm-graph3d-wrap{flex:1;min-height:0;display:flex;flex-direction:column;padding:2px 10px 10px;overflow:hidden}
.dsm-graph3d-bar{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:6px 1px 8px;color:var(--dsw-alias-label-secondary,#a5afc2);font-size:11px;flex:none}
.dsm-graph3d-frame{display:block;flex:1;min-height:0;width:100%;border:1px solid #2d3d60;border-radius:10px;background:#0a1428}
.dsm-graph-wrap{flex:1;min-height:0;display:flex;flex-direction:column;padding:2px 8px 8px;overflow:auto}
.dsm-graph-stage{position:relative;flex:none;border:1px solid var(--dsw-alias-border-l1,#30364a);border-radius:11px;overflow:hidden;background:#0b0f19;box-shadow:inset 0 0 42px rgba(110,150,255,.08),0 8px 26px rgba(0,0,0,.18)}
.dsm-graph{display:block;width:100%;height:auto;background:radial-gradient(circle at 50% 44%,#1c2542 0%,#121827 52%,#090c14 100%);cursor:grab;touch-action:none;user-select:none}
.dsm-graph:active{cursor:grabbing}
.dsm-graph-edge{fill:none;stroke-linecap:round;stroke-width:1;transition:stroke-opacity .2s ease,stroke-width .2s ease}
.dsm-graph-edge[data-kind="tag"]{stroke-dasharray:2 5;animation:dsm-dash 9s linear infinite}
.dsm-graph-edge[data-active="true"]{stroke-width:1.7}
.dsm-graph-node{cursor:pointer;transition:opacity .2s ease}
.dsm-graph-node:hover{opacity:1}
.dsm-graph-hub{cursor:pointer}
.dsm-graph-hub-label{font-size:10.5px;font-weight:600;letter-spacing:.2px;paint-order:stroke;stroke:#0b0f19;stroke-width:3px;stroke-linejoin:round;pointer-events:none;user-select:none}
.dsm-graph-label{fill:#aebbd8;font-size:8px;paint-order:stroke;stroke:#0b0f19;stroke-width:2.4px;stroke-linejoin:round;pointer-events:none;user-select:none}
.dsm-graph-pulse{transform-box:fill-box;transform-origin:center;animation:dsm-pulse 3.8s ease-in-out infinite}
.dsm-graph-star{fill:#a9c8ff;animation:dsm-twinkle 4.6s ease-in-out infinite}
.dsm-graph-toolbar{position:absolute;right:7px;top:7px;display:flex;flex-direction:column;gap:3px;z-index:2}
.dsm-graph-tool{display:inline-flex;align-items:center;justify-content:center;width:23px;height:23px;padding:0;border:1px solid rgba(160,190,255,.2);border-radius:6px;background:rgba(12,18,32,.72);color:#c6d6f5;font:inherit;font-size:13px;line-height:1;cursor:pointer;backdrop-filter:blur(4px)}
.dsm-graph-tool:hover{background:rgba(70,110,190,.4);color:#fff}
.dsm-graph-hint{position:absolute;left:9px;bottom:7px;color:rgba(190,208,238,.55);font-size:9px;line-height:1;pointer-events:none;letter-spacing:.2px}
.dsm-graph-legend{display:flex;align-items:center;flex-wrap:wrap;gap:5px 9px;padding:7px 2px 0;color:var(--dsw-alias-label-tertiary,#9aa6bc);font-size:9.5px;flex:none}
.dsm-legend-item{display:inline-flex;align-items:center;gap:4px;padding:0;border:0;background:transparent;color:inherit;font:inherit;font-size:inherit;cursor:pointer}
.dsm-legend-item:hover{color:var(--dsw-alias-label-primary,inherit)}
.dsm-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:4px;vertical-align:1px}
.dsm-graph-detail{margin:7px 2px 0;padding:8px;border:1px solid var(--dsw-alias-border-l1,#333);border-radius:7px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.07));color:var(--dsw-alias-label-secondary,inherit);font-size:11px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;max-height:112px;overflow:auto}
.dsm-graph-hidden{fill:#d7e3ff;font-size:8px;font-weight:600;paint-order:stroke;stroke:#0b0f19;stroke-width:2.4px;stroke-linejoin:round;pointer-events:none;user-select:none}
.dsm-more-wrap{display:flex;align-items:center;justify-content:center;gap:16px;flex:none;padding:8px 0;border-top:1px solid var(--rule)}
.dsm-more{height:28px;padding:0 12px;border:1px solid var(--rule);border-radius:8px;background:var(--tint);color:var(--ink);font:inherit;font-size:12px;cursor:pointer}
.dsm-more:hover{background:rgba(120,150,220,.18);color:var(--dsw-alias-label-primary,inherit)}
.dsm-more:disabled{opacity:.5;cursor:default}
@keyframes dsm-dash{to{stroke-dashoffset:-42}}
@keyframes dsm-pulse{0%,100%{opacity:.18;transform:scale(.96)}50%{opacity:.6;transform:scale(1.16)}}
@keyframes dsm-twinkle{0%,100%{opacity:.18}50%{opacity:.85}}
.dsm-foot,.dsm-foot-note{display:flex;align-items:center;gap:6px}
.dsm-foot{justify-content:space-between;padding:10px 18px;border-top:1px solid var(--rule);color:var(--muted);flex:none;font-size:11.5px;flex-wrap:wrap}
.dsm-foot-note svg{color:color-mix(in srgb,#38ad8b 75%,var(--ink))}
.dsm-settings .dsm-sec-title{font-size:14px}
.dsm-settings .dsm-sec-sub,.dsm-settings .dsm-hint,.dsm-settings .dsm-backup-meta b,.dsm-settings .dsm-mini{font-size:12px}
.dsm-settings .dsm-mini{height:26px}
.dsm-settings .dsm-backup-row{flex-wrap:wrap}
.dsm-settings .dsm-backup-meta{min-width:106px}
@container (max-width:425px){
  .dsm-head{padding:12px;gap:5px}
  .dsm-title{gap:6px;font-size:15px}
  .dsm-tab{padding:0 9px}
  .dsm-tab svg,.dsm-head .dsm-badge{display:none}
  .dsm-toolbar{padding:0 12px 8px;gap:6px}
  .dsm-filter{padding:0 24px 0 8px}
  .dsm-summary{gap:8px;padding:10px 6px}
  .dsm-symbol{width:26px;height:26px;border-radius:8px}
  .dsm-row-extra{padding:0 10px 10px}
  .dsm-action{padding:0 5px}
  .dsm-row-top{gap:6px}
}
@container (max-width:330px){
  .dsm-title>svg,.dsm-symbol,.dsm-action span{display:none}
  .dsm-head{padding:10px 8px}
  .dsm-action{width:30px}
  .dsm-tab{padding:0 7px}
  .dsm-toolbar{flex-wrap:wrap}
  .dsm-search{min-width:120px}
  .dsm-filter{font-size:12px}
  .dsm-row-top{flex-wrap:wrap}
}
@media(prefers-reduced-motion:reduce){.dsm-panel *{transition:none}}
.dsm-clear{height:22px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:5px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer;font:inherit;font-size:10px}
.dsm-clear:hover:not(:disabled){color:var(--dsw-alias-state-error-primary,#f08a8a);border-color:var(--dsw-alias-state-error-primary,#f08a8a)}
.dsm-clear:disabled{opacity:.4;cursor:default}
`;

    function ensureStyles() {
      if (typeof document === "undefined") return;
      if (document.getElementById("dsh-memory-styles") !== null) return;
      const style = document.createElement("style");
      style.id = "dsh-memory-styles";
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    function MemoryIcon({ size = 16 }) {
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.8,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
        },
        h("path", { d: "M6 4.2A2.2 2.2 0 0 1 8.2 2H18a1 1 0 0 1 1 1v17.1a.85.85 0 0 1-1.31.72L12 17.1l-5.69 3.72A.85.85 0 0 1 5 20.1V4.2Z" }),
        h("path", { d: "M9 7h6M9 10.5h4" }),
      );
    }

    // DSH Web can be published under a path prefix via --public-url.
    function memoryUrl(path) {
      return new URL(`dsh-memory/${path}`, document.baseURI).href;
    }

    async function call(method, payload, signal) {
      const response = await fetch(memoryUrl(`api/${method}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload ?? {}),
        signal,
      });
      let body;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      if (!response.ok || body === undefined || body.ok !== true) {
        const message = body?.error?.message ?? `memory request failed (HTTP ${response.status})`;
        throw new Error(message);
      }
      return body.value;
    }

    const ICONS = {
      layers: "M12 3 2 8l10 5 10-5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5",
      preference: "M12 20 4 12C-2 5 7 1 12 7c5-6 14-2 8 5Z",
      project: "M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18",
      environment: "M8 6l-6 6 6 6m8-12 6 6-6 6M14 4l-4 16",
      fact: "M9 18h6m-5 3h4m-5-6c0-2-4-3-4-7a7 6 0 1 1 14 0c0 4-4 5-4 7",
      plan: "M8 3v4m8-4v4M4 10h16M6 5h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2V7q0-2 2-2ZM9 15l2 2 4-4",
      person: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 6 0 0 1 16 0",
      conversation: "M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 3V6q0-2 2-2ZM8 9h8m-8 4h5",
      uncategorized: "M5 3h10l4 4v14H5ZM9 11h6m-6 4h4",
      graph: "M15 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM10 9l-4 6m8-6 4 6M8 18h8",
      list: "M4 6h.5m4 0H20M4 12h.5m4 0H20M4 18h.5m4 0H20",
      search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5l5 5",
      settings: "M3 7h9m5 0h4M3 17h4m5 0h9M17 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm-5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
      refresh: "M20 10a8 8 0 1 0-.6 6M20 4v6h-6",
      back: "M20 12H4m7-7-7 7 7 7",
      close: "m6 6 12 12M6 18 18 6",
      down: "m6 9 6 6 6-6",
      reply: "M5 5v7q0 3 3 3h11m-5-5 5 5-5 5",
      pin: "m14 3 7 7-3 1-4 4-1 5-9-9 5-1 4-4 1-3ZM8 16l-5 5",
      block: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM6 6l12 12",
      good: "M3 10h4v11H3Zm4 1c4-3 4-8 6-8s2 3 1 6h5a2 2 0 0 1 2 2l-2 8q-.5 2-3 2H7",
      trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
      lock: "M7 10V7a5 5 0 1 1 10 0v3M5 10h14q1 0 1 1v9q0 1-1 1H5q-1 0-1-1v-9q0-1 1-1ZM12 14v3",
    };

    function icon(name, size = 16, className) {
      return h("svg", {
        className, width: size, height: size, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      }, h("path", { d: ICONS[name === "bad" ? "good" : name], transform: name === "bad" ? "rotate(180 12 12)" : undefined }));
    }

    const clock = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });

    function dayLabel(date, today) {
      if (!Number.isFinite(date.getTime())) return "日期未知";
      if (date.toDateString() === today.toDateString()) return "今天";
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      if (date.toDateString() === yesterday.toDateString()) return "昨天";
      const year = date.getFullYear() === today.getFullYear() ? "" : date.getFullYear() + "年";
      return year + (date.getMonth() + 1) + "月" + date.getDate() + "日";
    }

    function highlight(text, query, preview = false) {
      if (!query) return text;
      const match = text.toLowerCase().indexOf(query);
      if (match < 0) return text;
      let start = preview && match > 12 ? match - 7 : 0;
      if (start && /[\uDC00-\uDFFF]/.test(text[start])) start--;
      return h(React.Fragment, null, start ? "…" : "", text.slice(start, match),
        h("mark", null, text.slice(match, match + query.length)), text.slice(match + query.length));
    }

    function memoryParts(memory) {
      if (memory.kind === "note") return [{ text: memory.text }];
      // Only split the speaker prefixes supplied by the dialogue collector.
      const split = memory.kind === "episode" ? memory.text.indexOf("\n助手：") : -1;
      const parts = split < 0 ? [memory.text] : [memory.text.slice(0, split), memory.text.slice(split + 1)];
      return parts.map((part) => {
        const prefix = part.match(/^(用户|助手)：/);
        return prefix ? { speaker: prefix[1], text: part.slice(prefix[0].length) } : { text: part };
      });
    }

    function cleanQuery(value) {
      return value.trim().toLowerCase();
    }

    function matchesQuery(memory, query) {
      if (query.length === 0) return true;
      if (memory.text.toLowerCase().includes(query)) return true;
      if ((memory.tags || []).some((tag) => tag.toLowerCase().includes(query))) return true;
      return categoryMeta(memoryCategory(memory)).label.includes(query);
    }

    function MemoryRow({ memory, date, query, expanded, disabled, onToggle, onDelete, onFeedback, onFlag, onCategory }) {
      const meta = categoryMeta(memoryCategory(memory));
      const tags = memory.tags || [];
      const parts = memoryParts(memory);
      const compact = !query && memory.summary && memory.summary !== memory.text;
      const canWake = !memory.blocked && !memory.suppressed && ["long", "sleeping", "archived"].includes(memory.stage);
      const context = memory.project || (parts.length === 1 ? parts[0].speaker : "");
      const kind = memory.kind === "note" ? "长期笔记" : memory.kind === "episode" ? "对话回合" : memory.compressed ? "对话摘要" : "对话";
      const secondary = (memory.categoryAlternatives || []).map((key) => categoryMeta(key).label);
      const categoryHint = memory.categorySource === "user" ? "手动分类" : `自动分类 · 置信度 ${Math.round((memory.categoryConfidence ?? 0) * 100)}%`;
      const status = memory.superseded ? "已被更正" : memory.blocked ? "已屏蔽" : memory.suppressed ? "已抑制" : null;
      const tagHit = query && tags.find((tag) => tag.toLowerCase().includes(query));
      const textHit = query && parts.some((part) => part.text.toLowerCase().includes(query));

      function action(name, label, active, handler, title = label) {
        return h("button", {
          type: "button", className: name === "trash" ? "dsm-action dsm-del" : "dsm-action",
          "aria-pressed": active, "aria-label": label, title, disabled, onClick: handler,
        }, icon(name, 15), h("span", null, label));
      }

      return h("article", {
        className: "dsm-row", "data-expanded": expanded,
        "data-suppressed": !!memory.suppressed, "data-blocked": !!memory.blocked,
        style: { "--category": `color-mix(in srgb, ${meta.color} 64%, var(--ink))` },
      },
        h("button", {
          type: "button", className: "dsm-summary", "aria-expanded": expanded,
          onClick: onToggle,
        },
          h("span", { className: "dsm-symbol" }, icon(meta.key, 18)),
          h("span", { className: "dsm-content" },
            h("span", { className: "dsm-row-top" },
              h("span", { className: "dsm-label", title: categoryHint }, meta.label),
              memory.pinned ? h("span", { className: "dsm-mark", title: "核心记忆" }, icon("pin", 13), "置顶") : null,
              status ? h("span", { className: "dsm-mark" }, status) : null,
              !status && canWake ? h("span", { className: "dsm-mark", title: "展开查看完整记录或唤醒" }, memory.stageLabel) : null,
              context ? h("span", { className: "dsm-project", title: context }, context) : null,
              h("time", { className: "dsm-time", dateTime: memory.updatedAt, title: date.toLocaleString() },
                Number.isFinite(date.getTime()) ? clock.format(date) : ""),
              icon("down", 14, "dsm-chevron"),
            ),
            !expanded && (compact ? [{ text: memory.summary }] : parts).map(({ text }, index) => {
              const line = h("span", { className: "dsm-text", "data-lines": parts.length === 1 ? 2 : 1 },
                highlight(text, query, true));
              return h("span", { key: index, className: index ? "dsm-reply" : undefined },
                index ? icon("reply", 14) : null, line);
            }),
            !expanded && tagHit && !textHit
              ? h("span", { className: "dsm-tag" }, "#", highlight(tagHit, query)) : null,
          ),
        ),
        expanded && h("div", { className: "dsm-row-extra" },
          parts.map(({ speaker, text }, i) => h(React.Fragment, { key: i },
            speaker && h("div", { className: "dsm-caption" }, speaker === "用户" ? "你" : "助手"),
            h("div", { className: "dsm-text" }, highlight(text, query)),
          )),
          tags.length > 0 && h("div", { className: "dsm-tags" }, tags.map((tag) =>
            h("span", { className: "dsm-tag", key: tag }, "#", highlight(tag, query)))),
          h("div", { className: "dsm-row-meta" },
            h("select", {
              className: "dsm-cat-pick", value: meta.key, disabled, title: "修改分类", "aria-label": "修改分类",
              onChange: (event) => onCategory(memory, event.target.value),
            }, CATEGORY_FALLBACK.map((entry) => h("option", { key: entry.key, value: entry.key }, entry.label))),
            h("span", null, kind),
            memory.stageLabel && h("span", null, memory.stageLabel, memory.strength ? " · 强化 " + memory.strength + " 级" : ""),
            h("span", null, memory.scope === "project" ? "项目记忆" : "全局记忆"),
            !status && !memory.pinned && memory.retentionScale > 1 && h("span", {
              title: memory.kind === "note" && memory.scope === "project"
                ? "有效项目笔记不会因容量不足被淘汰" : "延长记忆淡出周期，不按日期删除",
            }, "保留周期 ×" + memory.retentionScale),
            memory.hits > 0 && h("span", null, `已召回 ${memory.hits} 次`),
            secondary.length > 0 && h("span", { title: "次要分类" }, secondary.join(" / ")),
          ),
          h("div", { className: "dsm-actions" },
            canWake && action("refresh", "唤醒", false, () => onFlag(memory, { wake: true }), "恢复活跃状态并强化记忆"),
            action("pin", memory.pinned ? "取消置顶" : "置顶", !!memory.pinned,
              () => onFlag(memory, { pinned: !memory.pinned }), memory.pinned ? "取消核心记忆" : "设为核心记忆"),
            action("block", memory.superseded ? "恢复" : memory.blocked ? "取消屏蔽" : "屏蔽", !!memory.blocked,
              () => onFlag(memory, { blocked: !memory.blocked }), memory.blocked ? "恢复自动召回" : "不再自动召回"),
            action("good", "有用", memory.feedbackUseful > 0, () => onFeedback(memory, "useful"), `有用 · ${memory.feedbackUseful || 0}`),
            action("bad", "没用", memory.feedbackUseless > 0, () => onFeedback(memory, "useless"), `没用 · ${memory.feedbackUseless || 0}`),
            action("trash", "删除", undefined, () => {
              if (window.confirm("确定删除这条记忆？")) onDelete(memory);
            }),
          ),
        ),
      );
    }

    function buildCategoryGraph(memories) {
      const groups = new Map();
      for (const memory of memories) {
        const key = memoryCategory(memory);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(memory);
      }
      const order = [...groups.keys()].sort((left, right) => {
        const byCount = groups.get(right).length - groups.get(left).length;
        if (byCount !== 0) return byCount;
        return CATEGORY_FALLBACK.findIndex((entry) => entry.key === left) - CATEGORY_FALLBACK.findIndex((entry) => entry.key === right);
      });
      // Keep the graph readable as the pool grows: show the strongest memories
      // per category and surface the remainder as a small "+N" badge.
      const perCategory = Math.max(12, Math.min(GRAPH_PER_CATEGORY_MAX, Math.floor(GRAPH_MAX_MEMORIES / Math.max(1, order.length))));
      const rank = (memory) =>
        (Number(memory.importance) || 0.4) * 100 +
        Math.min(20, Number(memory.hits) || 0) +
        (Number.isFinite(Date.parse(memory.updatedAt)) ? Date.parse(memory.updatedAt) / 1e13 : 0);
      const visibleGroups = new Map();
      const hiddenByCategory = new Map();
      for (const key of order) {
        const sorted = groups.get(key).slice().sort((left, right) => rank(right) - rank(left));
        visibleGroups.set(key, sorted.slice(0, perCategory));
        hiddenByCategory.set(key, Math.max(0, sorted.length - perCategory));
      }
      const picked = order.flatMap((key) => visibleGroups.get(key));
      const nodes = [];
      const edges = [];
      const byId = new Map();
      const addNode = (node) => {
        nodes.push(node);
        byId.set(node.id, node);
        return node;
      };
      const cx = GRAPH_WIDTH / 2;
      const cy = GRAPH_HEIGHT / 2 - 3;
      const hubRadius = Math.max(52, Math.min(108, 46 + order.length * 8));
      const hubs = new Map();
      order.forEach((key, index) => {
        const meta = categoryMeta(key);
        const angle = -Math.PI / 2 + (index / Math.max(1, order.length)) * Math.PI * 2;
        const list = visibleGroups.get(key);
        const hub = addNode({
          id: `c:${key}`,
          kind: "hub",
          key,
          name: meta.label,
          color: meta.color,
          count: groups.get(key).length,
          shown: list.length,
          hidden: hiddenByCategory.get(key) || 0,
          r: 11 + Math.min(7, list.length * 1.4),
          x: cx + Math.cos(angle) * hubRadius,
          y: cy + Math.sin(angle) * hubRadius,
          vx: 0,
          vy: 0,
        });
        hubs.set(key, hub);
        const ring = 36 + Math.min(38, list.length * 3.2);
        list.forEach((memory, memoryIndex) => {
          const spread = angle + (memoryIndex / Math.max(1, list.length)) * Math.PI * 2;
          const radius = ring + (memoryIndex % 3) * 11;
          addNode({
            id: `m:${memory.id}`,
            kind: "memory",
            memory,
            category: key,
            color: meta.color,
            hubId: hub.id,
            r: 3.6 + (Number(memory.importance) || 0.4) * 4.4,
            x: hub.x + Math.cos(spread) * radius,
            y: hub.y + Math.sin(spread) * radius,
            vx: 0,
            vy: 0,
          });
          edges.push({ id: `h:${memory.id}`, source: `m:${memory.id}`, target: hub.id, kind: "hub", color: meta.color });
        });
      });
      const tagCounts = new Map();
      for (const memory of picked) {
        for (const tag of memory.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      }
      const tagList = [...tagCounts.entries()]
        .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
        .slice(0, GRAPH_MAX_TAGS)
        .map(([tag, count]) => ({ tag, count }));
      tagList.forEach(({ tag, count }, index) => {
        const angle = (index / Math.max(1, tagList.length)) * Math.PI * 2 + 0.32;
        const radius = 144 + (index % 4) * 7;
        addNode({
          id: `t:${tag}`,
          kind: "tag",
          name: tag,
          count,
          showLabel: index < GRAPH_LABEL_TAGS,
          r: 3.3 + Math.min(4, count * 0.9),
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
        });
      });
      const tagSet = new Set(tagList.map((entry) => entry.tag));
      for (const memory of picked) {
        for (const tag of memory.tags || []) {
          if (!tagSet.has(tag)) continue;
          edges.push({ id: `t:${memory.id}:${tag}`, source: `m:${memory.id}`, target: `t:${tag}`, kind: "tag", color: "#8fb7ff" });
        }
      }
      const steps = nodes.length > 180 ? 72 : nodes.length > 120 ? 88 : 110;
      for (let step = 0; step < steps; step += 1) {
        for (let leftIndex = 0; leftIndex < nodes.length; leftIndex += 1) {
          const a = nodes[leftIndex];
          if (a.kind === "hub") continue;
          for (let rightIndex = leftIndex + 1; rightIndex < nodes.length; rightIndex += 1) {
            const b = nodes[rightIndex];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let distance2 = dx * dx + dy * dy;
            if (distance2 < 1) {
              dx = 0.3;
              dy = 0.3;
              distance2 = 0.18;
            }
            const distance = Math.sqrt(distance2);
            const force = Math.min(a.kind === "tag" || b.kind === "tag" ? 4.2 : 6, 270 / distance2);
            const fx = (dx / distance) * force;
            const fy = (dy / distance) * force;
            a.vx -= fx;
            a.vy -= fy;
            if (b.kind !== "hub") {
              b.vx += fx;
              b.vy += fy;
            }
          }
        }
        for (const edge of edges) {
          const a = byId.get(edge.source);
          const b = byId.get(edge.target);
          if (a === undefined || b === undefined) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy) || 1;
          const target = edge.kind === "hub" ? 47 : 88;
          const strength = edge.kind === "hub" ? 0.022 : 0.0035;
          const force = (distance - target) * strength;
          const fx = (dx / distance) * force;
          const fy = (dy / distance) * force;
          if (a.kind !== "hub") {
            a.vx += fx;
            a.vy += fy;
          }
          if (b.kind !== "hub") {
            b.vx -= fx;
            b.vy -= fy;
          }
        }
        for (const node of nodes) {
          if (node.kind === "hub") continue;
          if (node.kind === "tag") {
            node.vx += (node.x - cx) * 0.0011;
            node.vy += (node.y - cy) * 0.0011;
          } else {
            node.vx += (cx - node.x) * 0.0006;
            node.vy += (cy - node.y) * 0.0008;
          }
          node.vx *= 0.84;
          node.vy *= 0.84;
          node.x = Math.max(14, Math.min(GRAPH_WIDTH - 14, node.x + Math.max(-4, Math.min(4, node.vx))));
          node.y = Math.max(16, Math.min(GRAPH_HEIGHT - 20, node.y + Math.max(-4, Math.min(4, node.vy))));
        }
      }
      return {
        nodes,
        edges,
        byId,
        hubs: order.map((key) => hubs.get(key)),
        tagList,
        total: memories.length,
        shown: picked.length,
        hidden: Math.max(0, memories.length - picked.length),
        perCategory,
      };
    }

    function graphEdgePath(left, right, kind) {
      const dx = right.x - left.x;
      const dy = right.y - left.y;
      const length = Math.hypot(dx, dy) || 1;
      const bend = kind === "tag" ? Math.min(16, length * 0.1) : 0;
      const nx = (-dy / length) * bend;
      const ny = (dx / length) * bend;
      const mx = (left.x + right.x) / 2 + nx;
      const my = (left.y + right.y) / 2 + ny;
      return `M ${left.x.toFixed(2)} ${left.y.toFixed(2)} Q ${mx.toFixed(2)} ${my.toFixed(2)} ${right.x.toFixed(2)} ${right.y.toFixed(2)}`;
    }

    function MemoryCategoryGraph({ memories, query, selectedId, onSelect, onTagClick, onCategoryClick }) {
      const graph = React.useMemo(() => buildCategoryGraph(memories), [memories]);
      const needle = cleanQuery(query || "");
      const [zoom, setZoom] = React.useState(1);
      const [hoverId, setHoverId] = React.useState(null);
      const svgRef = React.useRef(null);

      React.useEffect(() => {
        const element = svgRef.current;
        if (element === null) return undefined;
        const onWheel = (event) => {
          event.preventDefault();
          setZoom((value) => Math.max(0.45, Math.min(2.8, value * (event.deltaY < 0 ? 1.12 : 0.89))));
        };
        element.addEventListener("wheel", onWheel, { passive: false });
        return () => element.removeEventListener("wheel", onWheel);
      }, []);

      const selectedNode = selectedId === null ? undefined : graph.nodes.find((node) => node.kind === "memory" && node.memory.id === selectedId);
      const selected = selectedNode?.memory;
      const selectedCategory = selected === undefined ? undefined : memoryCategory(selected);
      const selectedTags = new Set(selected?.tags || []);
      const matchedIds = React.useMemo(() => {
        if (needle.length === 0) return null;
        const matched = new Set();
        for (const node of graph.nodes) {
          if (node.kind === "memory" && matchesQuery(node.memory, needle)) matched.add(node.memory.id);
        }
        return matched;
      }, [graph, needle]);
      const focusNodeId = selectedNode?.id;
      const focusHubId = selectedCategory === undefined ? undefined : `c:${selectedCategory}`;
      const isDim = (node) => {
        if (selected === undefined && matchedIds !== null) {
          if (node.kind === "memory" && !matchedIds.has(node.memory.id)) return true;
          if (node.kind === "tag" && !node.name.toLowerCase().includes(needle)) return true;
        }
        if (selected === undefined) return false;
        if (node.id === focusNodeId || node.id === focusHubId) return false;
        if (node.kind === "memory" && memoryCategory(node.memory) === selectedCategory) return false;
        if (node.kind === "tag" && selectedTags.has(node.name)) return false;
        return true;
      };
      const edgeState = (edge) => {
        if (selected === undefined) return { active: false, dim: false };
        const active = edge.source === focusNodeId || edge.target === focusNodeId || edge.target === focusHubId || (edge.kind === "tag" && selectedTags.has(edge.target.slice(2)));
        return { active, dim: !active };
      };
      const stars = React.useMemo(
        () =>
          Array.from({ length: 30 }, (_, index) => ({
            x: 10 + ((index * 97) % (GRAPH_WIDTH - 20)),
            y: 8 + ((index * 53) % (GRAPH_HEIGHT - 16)),
            r: index % 5 === 0 ? 1.15 : 0.65,
            delay: (index % 9) * 0.45,
          })),
        [],
      );
      const zoomBy = (factor) => setZoom((value) => Math.max(0.45, Math.min(2.8, Number((value * factor).toFixed(3)))));
      const categoryColor = selectedCategory === undefined ? "#9aa7ff" : categoryMeta(selectedCategory).color;

      return h(
        "div",
        { className: "dsm-graph-wrap" },
        h(
          "div",
          { className: "dsm-graph-stage" },
          h(
            "svg",
            { ref: svgRef, className: "dsm-graph", viewBox: `0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`, role: "img", "aria-label": "记忆关系图谱" },
            h(
              "defs",
              null,
              h(
                "filter",
                { id: "dsm-memory-glow", x: "-80%", y: "-80%", width: "260%", height: "260%" },
                h("feGaussianBlur", { stdDeviation: "3.2", result: "blur" }),
                h("feMerge", null, h("feMergeNode", { in: "blur" }), h("feMergeNode", { in: "SourceGraphic" })),
              ),
              h(
                "radialGradient",
                { id: "dsm-memory-bg", cx: "50%", cy: "44%", r: "78%" },
                h("stop", { offset: "0%", stopColor: "#1c2542" }),
                h("stop", { offset: "54%", stopColor: "#121827" }),
                h("stop", { offset: "100%", stopColor: "#090c14" }),
              ),
            ),
            h("rect", { x: 0, y: 0, width: GRAPH_WIDTH, height: GRAPH_HEIGHT, fill: "url(#dsm-memory-bg)" }),
            stars.map((star, index) =>
              h("circle", {
                key: `star:${index}`,
                className: "dsm-graph-star",
                cx: star.x,
                cy: star.y,
                r: star.r,
                style: { animationDelay: `${star.delay}s` },
              }),
            ),
            h(
              "g",
              { transform: `translate(${GRAPH_WIDTH / 2} ${GRAPH_HEIGHT / 2}) scale(${zoom}) translate(${-GRAPH_WIDTH / 2} ${-GRAPH_HEIGHT / 2})` },
              graph.edges.map((edge) => {
                const left = graph.byId.get(edge.source);
                const right = graph.byId.get(edge.target);
                if (left === undefined || right === undefined) return null;
                const state = edgeState(edge);
                const queryDim = selected === undefined && matchedIds !== null && (isDim(left) || isDim(right));
                return h("path", {
                  key: edge.id,
                  className: "dsm-graph-edge",
                  "data-kind": edge.kind,
                  "data-active": state.active ? "true" : "false",
                  d: graphEdgePath(left, right, edge.kind),
                  style: { stroke: edge.color, strokeOpacity: state.dim || queryDim ? 0.1 : state.active ? 0.82 : 0.22 },
                });
              }),
              graph.edges.map((edge, index) => {
                if (edge.kind !== "tag" || index % 6 !== 0) return null;
                const left = graph.byId.get(edge.source);
                const right = graph.byId.get(edge.target);
                if (left === undefined || right === undefined) return null;
                const state = edgeState(edge);
                if (state.dim || (selected === undefined && matchedIds !== null && (isDim(left) || isDim(right)))) return null;
                return h(
                  "circle",
                  { key: `flow:${edge.id}`, r: 1.25, fill: "#bcd6ff", opacity: 0.85 },
                  h("animateMotion", { dur: `${5.5 + (index % 4) * 1.6}s`, repeatCount: "indefinite", path: graphEdgePath(left, right, "tag") }),
                );
              }),
              graph.nodes.map((node) => {
                const dim = isDim(node);
                if (node.kind === "hub") {
                  return h(
                    "g",
                    {
                      key: node.id,
                      className: "dsm-graph-node dsm-graph-hub",
                      opacity: dim ? 0.3 : 1,
                      onClick: () => onCategoryClick(node.key),
                    },
                    h("circle", { className: "dsm-graph-pulse", cx: node.x, cy: node.y, r: node.r + 8, fill: "none", stroke: node.color, strokeWidth: 1.2 }),
                    h("circle", { cx: node.x, cy: node.y, r: node.r + 4, fill: node.color, opacity: 0.1 }),
                    h("circle", { cx: node.x, cy: node.y, r: node.r, fill: node.color, opacity: 0.92, filter: "url(#dsm-memory-glow)" }),
                    h(
                      "text",
                      { className: "dsm-graph-hub-label", x: node.x, y: node.y + node.r + 13, textAnchor: "middle", fill: node.color },
                      `${node.name} ${node.count}`,
                    ),
                    node.hidden > 0
                      ? h(
                          "text",
                          { className: "dsm-graph-hidden", x: node.x, y: node.y + node.r + 27, textAnchor: "middle" },
                          `+${node.hidden}`,
                        )
                      : null,
                    h("title", null, `分类：${node.name}（${node.count} 条${node.hidden > 0 ? `，图中显示 ${node.shown} 条` : ""}）`),
                  );
                }
                if (node.kind === "tag") {
                  const hovered = hoverId === node.id;
                  return h(
                    "g",
                    {
                      key: node.id,
                      className: "dsm-graph-node",
                      opacity: dim ? 0.28 : 1,
                      onClick: () => onTagClick(node.name),
                      onMouseEnter: () => setHoverId(node.id),
                      onMouseLeave: () => setHoverId((value) => (value === node.id ? null : value)),
                    },
                    h("circle", { cx: node.x, cy: node.y, r: hovered ? node.r + 1.4 : node.r, fill: "#9dbeff", opacity: 0.9 }),
                    node.showLabel || hovered
                      ? h("text", { className: "dsm-graph-label", x: node.x + node.r + 3, y: node.y + 2.6 }, node.name)
                      : null,
                    h("title", null, `标签：${node.name}（${node.count} 条）`),
                  );
                }
                const hovered = hoverId === node.id;
                const active = selectedId === node.memory.id;
                return h(
                  "g",
                  {
                    key: node.id,
                    className: "dsm-graph-node",
                    opacity: dim ? 0.3 : 1,
                    onClick: () => onSelect(node.memory.id),
                    onMouseEnter: () => setHoverId(node.id),
                    onMouseLeave: () => setHoverId((value) => (value === node.id ? null : value)),
                  },
                  active ? h("circle", { cx: node.x, cy: node.y, r: node.r + 5, fill: node.color, opacity: 0.24 }) : null,
                  h("circle", { cx: node.x, cy: node.y, r: hovered ? node.r + 1.6 : node.r, fill: node.color, stroke: "#0b0f19", strokeWidth: 1 }),
                  active ? h("circle", { cx: node.x, cy: node.y, r: node.r + 2.8, fill: "none", stroke: "#ffffff", strokeWidth: 0.9, opacity: 0.8 }) : null,
                  h("title", null, `${categoryMeta(memoryCategory(node.memory)).label} · ${node.memory.text.slice(0, 140)}`),
                );
              }),
            ),
          ),
          h(
            "div",
            { className: "dsm-graph-toolbar" },
            h("button", { className: "dsm-graph-tool", title: "放大", "aria-label": "放大", onClick: () => zoomBy(1.18) }, "+"),
            h("button", { className: "dsm-graph-tool", title: "缩小", "aria-label": "缩小", onClick: () => zoomBy(0.85) }, "−"),
            h("button", { className: "dsm-graph-tool", title: "重置缩放", "aria-label": "重置缩放", onClick: () => setZoom(1) }, "⟲"),
          ),
          h("div", { className: "dsm-graph-hint" }, "滚轮缩放 · 搜索高亮 · 点击分类节点筛选"),
        ),
        h(
          "div",
          { className: "dsm-graph-legend" },
          graph.hubs.map((hub) =>
            h(
              "button",
              { key: hub.key, className: "dsm-legend-item", onClick: () => onCategoryClick(hub.key), title: `筛选${hub.name}` },
              h("i", { className: "dsm-dot", style: { background: hub.color } }),
              `${hub.name} ${hub.count}`,
            ),
          ),
          h("span", { style: { marginLeft: "auto" } }, graph.hidden > 0 ? `${graph.shown}/${graph.total} 条` : `${graph.total} 条`),
        ),
        selected !== undefined
          ? h(
              "div",
              { className: "dsm-graph-detail" },
              h(
                "div",
                { className: "dsm-tags", style: { marginTop: 0, marginBottom: "5px" } },
                h("span", { className: "dsm-cat", style: { color: categoryColor, borderColor: `${categoryColor}66`, background: `${categoryColor}18` } }, categoryMeta(selectedCategory).label),
                (selected.tags || []).map((tag) => h("span", { className: "dsm-tag", key: tag }, tag)),
              ),
              selected.text,
            )
          : h("div", { className: "dsm-graph-detail", style: { color: "var(--dsw-alias-label-tertiary)" } }, "点击记忆节点查看内容；点击分类节点筛选列表。"),
      );
    }

    function graphViewUrl(embed, category, query) {
      const params = new URLSearchParams();
      if (embed) params.set("embed", "1");
      if (category && category !== "all") params.set("category", category);
      if (query) params.set("q", query);
      const suffix = params.toString();
      return memoryUrl(`view${suffix.length > 0 ? `?${suffix}` : ""}`);
    }

    function GraphFrame({ category, query }) {
      const [frameError, setFrameError] = React.useState("");
      const src = graphViewUrl(true, category, query);
      const openWindow = () => {
        const url = graphViewUrl(false, category, query);
        const opened = window.open(url, "dsh-memory-graph", "popup=yes,width=1120,height=820,resizable=yes,scrollbars=no");
        if (opened === null) {
          setFrameError("浏览器拦截了新窗口，请允许弹窗后重试；也可以在下方图谱中全屏查看。");
        }
      };
      return h(
        "div",
        { className: "dsm-graph3d-wrap" },
        h(
          "div",
          { className: "dsm-graph3d-bar" },
          h("span", null, "3D 图谱"),
          h(
            "button",
            { type: "button", className: "dsm-mini", onClick: openWindow, title: "在新窗口打开，可全屏或自由拉伸" },
            "独立窗口 ↗",
          ),
        ),
        frameError.length > 0 ? h("div", { className: "dsm-error" }, frameError) : null,
        h("iframe", {
          className: "dsm-graph3d-frame",
          src,
          title: "记忆关系三维图",
          allow: "fullscreen",
        }),
      );
    }

    function MemoryPanel({ anchor, onClose, panelRef }) {
      const [tab, setTab] = React.useState("list");
      const [settingsOpen, setSettingsOpen] = React.useState(false);
      const [listPage, setListPage] = React.useState(null);
      const [listError, setListError] = React.useState("");
      const [listRefresh, refreshList] = React.useReducer((version) => version + 1, 0);
      const listCache = React.useRef(null);
      const listScroll = React.useRef(null);
      const [stats, setStats] = React.useState({ count: 0, notes: 0, dialogues: 0, tags: 0, categories: [], compressed: 0, encrypted: true, storage: "jsonl", recalls: 0, feedbackUseful: 0, feedbackUseless: 0, feedbackTotal: 0, merged: 0, suppressed: 0 });
      const [query, setQuery] = React.useState("");
      const [category, setCategory] = React.useState("all");
      const [expanded, setExpanded] = React.useState(null);
      const [offset, setOffset] = React.useState(0);
      const [testQuery, setTestQuery] = React.useState("");
      const [explain, setExplain] = React.useState(null);
      const [modeBusy, setModeBusy] = React.useState(false);
      const [captureBusy, setCaptureBusy] = React.useState(false);
      const [showOverview, setShowOverview] = React.useState(false);
      const [scopeId, setScopeId] = React.useState("");
      const [overview, setOverview] = React.useState(null);
      const [backups, setBackups] = React.useState([]);
      const [dataBusy, setDataBusy] = React.useState(false);
      const [backupMessage, setBackupMessage] = React.useState("");
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState("");

      const needle = cleanQuery(query);
      const listKey = JSON.stringify([needle, category, offset]);
      const currentPage = listPage?.key === listKey ? listPage : null;
      const items = currentPage?.items ?? [];

      React.useEffect(() => {
        if (!settingsOpen || !showOverview) return;
        const request = new AbortController();
        call("overview", { id: scopeId }, request.signal).then(value => {
          if (!request.signal.aborted) setOverview({ ...value, scopeId });
        }).catch(err => {
          if (request.signal.aborted) return;
          if (scopeId) setScopeId("");
          else setError(err.message);
        });
        return () => request.abort();
      }, [settingsOpen, showOverview, scopeId, listPage, listRefresh]);

      React.useEffect(() => {
        let request;
        let active = true;
        setListError("");

        async function loadPage(revalidate) {
          if (request !== undefined) return;
          const controller = new AbortController();
          request = controller;
          try {
            const cached = listCache.current;
            const value = await call("list", {
              query: needle,
              category,
              limit: LIST_PAGE_SIZE,
              offset,
              ifPageToken: revalidate && cached?.key === listKey ? cached.token : undefined,
            }, controller.signal);
            if (!active) return;
            if (!value.unchanged) {
              listCache.current = { key: listKey, token: value.pageToken };
              setListPage({ key: listKey, items: value.items, offset: value.offset, total: value.total });
            }
            setStats(value.stats || {});
            setListError("");
          } catch (loadError) {
            if (active) setListError(loadError instanceof Error ? loadError.message : String(loadError));
          } finally {
            request = undefined;
          }
        }

        const initial = window.setTimeout(() => void loadPage(false), needle ? LIST_SEARCH_DELAY_MS : 0);
        const timer = window.setInterval(() => {
          if (!document.hidden) void loadPage(true);
        }, LIST_POLL_MS);
        return () => {
          active = false;
          window.clearTimeout(initial);
          window.clearInterval(timer);
          request?.abort();
        };
      }, [needle, category, offset, listKey, listRefresh]);

      React.useLayoutEffect(() => {
        if (listScroll.current) listScroll.current.scrollTop = 0;
        setExpanded(null);
      }, [listKey]);

      React.useLayoutEffect(() => {
        const list = listScroll.current;
        const row = list?.querySelector('.dsm-row[data-expanded="true"]');
        if (!row) return;
        const bounds = row.getBoundingClientRect();
        const viewport = list.getBoundingClientRect();
        if (bounds.height >= list.clientHeight || bounds.top < viewport.top) {
          list.scrollTop += bounds.top - viewport.top;
        } else if (bounds.bottom > viewport.bottom) {
          list.scrollTop += bounds.bottom - viewport.bottom + 6;
        }
      }, [expanded, tab, settingsOpen]);

      const loadBackups = React.useCallback(async () => {
        try {
          const value = await call("backups");
          setBackups(Array.isArray(value.items) ? value.items : []);
        } catch {
          // Backup metadata is optional; list/recall must still work.
        }
      }, []);

      React.useEffect(() => {
        if (!settingsOpen) return undefined;
        void loadBackups();
        const timer = window.setInterval(() => {
          if (!document.hidden) void loadBackups();
        }, LIST_POLL_MS);
        return () => window.clearInterval(timer);
      }, [settingsOpen, loadBackups]);

      const categories = React.useMemo(() => {
        const fromStats = Array.isArray(stats.categories) ? stats.categories : [];
        if (fromStats.length > 0) return fromStats;
        return CATEGORY_FALLBACK.map((entry) => ({
          ...entry,
          count: items.filter((memory) => memoryCategory(memory) === entry.key).length,
        }));
      }, [stats, items]);

      const activeCategoryCount = categories.filter((entry) => entry.count > 0).length;

      const quality = React.useMemo(() => {
        const parts = [];
        if ((stats.recalls || 0) > 0) parts.push(`召回 ${stats.recalls} 次`);
        if ((stats.feedbackTotal || 0) > 0) {
          const percent = Math.round((stats.usefulRate || 0) * 100);
          parts.push(`有用率 ${percent}%（${stats.feedbackUseful || 0}/${stats.feedbackTotal}）`);
        }
        if ((stats.merged || 0) > 0) parts.push(`合并重复 ${stats.merged} 条`);
        if ((stats.suppressed || 0) > 0) parts.push(`已抑制 ${stats.suppressed} 条`);
        return parts.join(" · ");
      }, [stats]);

      const remove = async (memory) => {
        setBusy(true);
        try {
          await call("delete", { id: memory.id });
          if (expanded === memory.id) setExpanded(null);
          refreshList();
        } catch (deleteError) {
          setError(deleteError instanceof Error ? deleteError.message : String(deleteError));
        } finally {
          setBusy(false);
        }
      };

      const rate = async (memory, verdict) => {
        setBusy(true);
        try {
          await call("feedback", { id: memory.id, verdict });
          refreshList();
        } catch (feedbackError) {
          setError(feedbackError instanceof Error ? feedbackError.message : String(feedbackError));
        } finally {
          setBusy(false);
        }
      };

      const flag = async (memory, patch) => {
        setBusy(true);
        try {
          if (patch.wake) await call("wake", { id: memory.id });
          else await call("flags", { id: memory.id, ...patch });
          refreshList();
        } catch (flagError) {
          setError(flagError instanceof Error ? flagError.message : String(flagError));
        } finally {
          setBusy(false);
        }
      };

      const changeCategory = async (memory, nextCategory) => {
        setBusy(true);
        try {
          await call("classify", { id: memory.id, category: nextCategory });
          refreshList();
        } catch (categoryError) {
          setError(categoryError instanceof Error ? categoryError.message : String(categoryError));
        } finally {
          setBusy(false);
        }
      };

      const runExplain = async () => {
        const query = testQuery.trim();
        if (query.length === 0) return;
        setBusy(true);
        try {
          const value = await call("recall", { query, limit: 10 });
          setExplain(value);
          setError("");
        } catch (explainError) {
          setError(explainError instanceof Error ? explainError.message : String(explainError));
        } finally {
          setBusy(false);
        }
      };

      const toggleMode = async () => {
        const next = (stats.config?.recallMode === "hybrid") ? "legacy" : "hybrid";
        setModeBusy(true);
        try {
          await call("config", { patch: { recallMode: next } });
          refreshList();
        } catch (modeError) {
          setError(modeError instanceof Error ? modeError.message : String(modeError));
        } finally {
          setModeBusy(false);
        }
      };

      const changeSetting = async (name, value) => {
        setCaptureBusy(true);
        try {
          const result = await call("config", { patch: { [name]: value } });
          setStats(result.stats);
          refreshList();
        } catch (captureError) {
          setError(captureError instanceof Error ? captureError.message : String(captureError));
        } finally {
          setCaptureBusy(false);
        }
      };

      const backupNow = async () => {
        setDataBusy(true);
        try {
          const result = await call("backup", {});
          await loadBackups();
          setBackupMessage(`已创建 ${result.name}`);
          setError("");
        } catch (backupError) {
          setError(backupError instanceof Error ? backupError.message : String(backupError));
        } finally {
          setDataBusy(false);
        }
      };

      const restoreLatest = async () => {
        const latest = backups[0];
        if (latest === undefined) return;
        if (!window.confirm(`恢复备份 ${latest.name}？当前记忆会先自动备份。`)) return;
        setDataBusy(true);
        try {
          await call("restore", { name: latest.name, confirm: true });
          refreshList();
          await loadBackups();
          setBackupMessage(`已恢复 ${latest.name}`);
          setError("");
        } catch (restoreError) {
          setError(restoreError instanceof Error ? restoreError.message : String(restoreError));
        } finally {
          setDataBusy(false);
        }
      };

      const verifyBackup = async (name) => {
        setDataBusy(true);
        try {
          const result = await call("verify", { name });
          setBackupMessage(`校验通过 · ${result.count} 条 · ${result.encrypted ? "加密" : "明文"}`);
          setError("");
        } catch (verifyError) {
          setError(verifyError instanceof Error ? verifyError.message : String(verifyError));
        } finally {
          setDataBusy(false);
        }
      };

      const restoreOne = async (name) => {
        if (!window.confirm(`恢复备份 ${name}？当前记忆会先自动备份。`)) return;
        setDataBusy(true);
        try {
          await call("restore", { name, confirm: true });
          refreshList();
          await loadBackups();
          setBackupMessage(`已恢复 ${name}`);
          setError("");
        } catch (restoreError) {
          setError(restoreError instanceof Error ? restoreError.message : String(restoreError));
        } finally {
          setDataBusy(false);
        }
      };

      const exportOne = async (name) => {
        setDataBusy(true);
        try {
          const result = await call("export", { name });
          const binary = window.atob(result.data);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
          const blob = new Blob([bytes], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = result.name;
          anchor.click();
          URL.revokeObjectURL(url);
          setBackupMessage(`已导出 ${result.name}`);
          setError("");
        } catch (exportError) {
          setError(exportError instanceof Error ? exportError.message : String(exportError));
        } finally {
          setDataBusy(false);
        }
      };

      const importFile = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file === undefined) return;
        if (file.size > 64 * 1024 * 1024) {
          setError("归档不能超过 64 MiB");
          return;
        }
        setDataBusy(true);
        try {
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
            reader.onerror = () => reject(reader.error);
            reader.onabort = () => reject(new Error("读取备份已取消"));
            reader.readAsDataURL(file);
          });
          const result = await call("import", { data });
          await loadBackups();
          setBackupMessage(`已导入 ${result.name}`);
          setError("");
        } catch (importError) {
          setError(importError instanceof Error ? importError.message : String(importError));
        } finally {
          setDataBusy(false);
        }
      };

      const clear = async () => {
        if (!window.confirm("确定清空整个共享记忆池？这个操作不可撤销。")) return;
        setBusy(true);
        try {
          await call("clear", { confirm: true });
          setExpanded(null);
          refreshList();
        } catch (clearError) {
          setError(clearError instanceof Error ? clearError.message : String(clearError));
        } finally {
          setBusy(false);
        }
      };

      const listBody = () => {
        if (currentPage === null) {
          return h("div", { className: "dsm-empty", role: "status" }, listError ? "加载失败" : "正在加载记忆…");
        }
        if (items.length === 0) {
          return h(
            "div",
            { className: "dsm-empty" },
            h(MemoryIcon, { size: 22 }),
            h("strong", null, stats.count === 0 ? "记忆池还是空的" : "没有匹配的记忆"),
            h("span", { className: "dsm-empty-hint" }, stats.count === 0 ? "在本机任意会话里聊天，内容会自动进入共享池，无需手动添加。" : "换一个关键词，或者清空搜索框。"),
          );
        }
        const today = new Date();
        let priorDay;
        return items.map((memory) => {
          const date = new Date(memory.updatedAt);
          const day = dayLabel(date, today);
          const first = day !== priorDay;
          priorDay = day;
          return h(React.Fragment, { key: memory.id },
            first && h("h3", { className: "dsm-day" }, day),
            h(MemoryRow, {
              memory, date, query: needle,
              disabled: busy || stats.readOnly === true || stats.locked === true,
              expanded: expanded === memory.id,
              onToggle: () => setExpanded(expanded === memory.id ? null : memory.id),
              onDelete: remove, onFeedback: rate, onFlag: flag, onCategory: changeCategory,
            }),
          );
        });
      };

      return h(
        "div",
        {
          className: tab === "graph" ? "dsm-panel dsm-panel-graph" : "dsm-panel",
          ref: panelRef,
          role: "dialog",
          "aria-label": "共享记忆",
          style: { left: anchor.left, bottom: anchor.bottom, maxHeight: `calc(100vh - ${anchor.bottom + 12}px)` },
        },
        h(
          "div",
          { className: "dsm-head" },
          h("div", { className: "dsm-title" },
            settingsOpen
              ? h("button", { className: "dsm-iconbtn", title: "返回记忆", "aria-label": "返回记忆", onClick: () => setSettingsOpen(false) }, icon("back", 18))
              : icon("layers", 22),
            h("span", null, settingsOpen ? "记忆设置" : "记忆"),
            !settingsOpen && h("span", { className: "dsm-badge", title: "记忆总数" }, stats.count ?? 0),
          ),
          !settingsOpen && h("div", { className: "dsm-tabs" },
            [["list", "列表"], ["graph", "图谱"]].map(([key, label]) =>
              h("button", { key, className: "dsm-tab", "data-active": tab === key, "aria-pressed": tab === key,
                onClick: () => setTab(key) }, icon(key, 15), label))),
          h("div", { className: "dsm-head-actions" },
            !settingsOpen && h("button", { className: "dsm-iconbtn", title: "设置与数据安全", "aria-label": "设置与数据安全", onClick: () => setSettingsOpen(true) }, icon("settings", 17)),
            !settingsOpen && h("button", { className: "dsm-iconbtn", title: "刷新", "aria-label": "刷新", onClick: refreshList, disabled: busy }, icon("refresh", 17)),
            h("button", { className: "dsm-iconbtn", title: "关闭", "aria-label": "关闭", onClick: onClose }, icon("close", 18)),
          ),
        ),
        error || listError ? h("div", { className: "dsm-error" }, error || listError) : null,
        !settingsOpen && tab === "list"
          ? h(
              React.Fragment,
              null,
              h(
                "div",
                { className: "dsm-toolbar" },
                h("div", { className: "dsm-search" },
                  icon("search", 18),
                  h("input", {
                    placeholder: "搜索全部记忆", "aria-label": "搜索全部记忆", value: query,
                    onChange: (event) => { setQuery(event.target.value); setOffset(0); },
                  }),
                  query && h("button", {
                    className: "dsm-iconbtn", "aria-label": "清空搜索", title: "清空搜索",
                    onClick: (event) => {
                      event.currentTarget.previousElementSibling.focus();
                      setQuery("");
                      setOffset(0);
                    },
                  }, icon("close", 15)),
                ),
                h("div", { className: "dsm-filter-wrap" },
                  h("select", {
                    className: "dsm-filter", value: category, title: "按分类筛选", "aria-label": "按分类筛选",
                    onChange: (event) => { setCategory(event.target.value); setOffset(0); },
                  },
                    h("option", { value: "all" }, "全部分类"),
                    categories.filter((entry) => entry.count > 0 || category === entry.key)
                      .map((entry) => h("option", { key: entry.key, value: entry.key }, `${entry.label} ${entry.count}`)),
                  ),
                  icon("down", 14),
                ),
              ),
              h("div", { className: "dsm-list", ref: listScroll }, listBody()),
              currentPage !== null && currentPage.total > LIST_PAGE_SIZE
                ? h(
                    "nav",
                    { className: "dsm-more-wrap", "aria-label": "记忆列表分页" },
                    h("button", {
                      type: "button",
                      className: "dsm-more",
                      disabled: busy || currentPage.offset === 0,
                      onClick: () => setOffset(Math.max(0, currentPage.offset - LIST_PAGE_SIZE)),
                    }, "上一页"),
                    h("span", { className: "dsm-count" },
                      `${Math.floor(currentPage.offset / LIST_PAGE_SIZE) + 1} / ${Math.ceil(currentPage.total / LIST_PAGE_SIZE)}`),
                    h("button", {
                      type: "button",
                      className: "dsm-more",
                      disabled: busy || currentPage.offset + LIST_PAGE_SIZE >= currentPage.total,
                      onClick: () => setOffset(currentPage.offset + LIST_PAGE_SIZE),
                    }, "下一页"),
                  )
                : null,
            )
          : null,
        !settingsOpen && tab === "graph"
          ? h(GraphFrame, { category, query })
          : null,
        settingsOpen
          ? h(
              "div",
              { className: "dsm-settings" },
              h("div", { className: "dsm-sec-title" }, "记录"),
              h(
                "div",
                { className: "dsm-mode" },
                h("span", null, "自动记录对话"),
                h("b", null, stats.config?.capture === false ? "已暂停" : "已开启"),
                h(
                  "button",
                  {
                    className: "dsm-more",
                    style: { marginLeft: "auto" },
                    disabled: captureBusy || stats.readOnly === true,
                    onClick: () => void changeSetting("capture", stats.config?.capture === false),
                  },
                  captureBusy ? "保存中…" : (stats.config?.capture === false ? "恢复记录" : "暂停记录"),
                ),
              ),
              h("p", { className: "dsm-sec-sub" }, "暂停后不会捕获新对话，已有记忆仍可搜索和召回。"),
              h("div", { className: "dsm-sec-title" }, "记忆整合"),
              h("label", { className: "dsm-mode" },
                h("input", { type: "checkbox", checked: stats.config?.smartIntegration === true,
                  disabled: !stats.config || captureBusy || stats.readOnly,
                  onChange: e => void changeSetting("smartIntegration", e.target.checked) }),
                h("b", null, "智能整合")),
              h("p", { className: "dsm-sec-sub" }, "本地提取关键词，关联多个会话的偏好和项目进度。新会话说“继续上次”即可接着做。"),
              h("p", { className: "dsm-sec-sub" }, stats.config?.smartIntegration
                ? "后台会将项目片段和全局笔记分开发给当前模型整理，可能产生费用。暂停记录可停止后台调用。"
                : "已关闭自动摘要和后台模型调用。普通召回、搜索和手动查看仍可使用。"),
              h("details", { className: "dsm-overview", open: showOverview, onToggle: e => setShowOverview(e.currentTarget.open) },
                h("summary", null, "查看摘要与来源"),
                h("select", { value: scopeId, "aria-label": "记忆范围", onChange: e => setScopeId(e.target.value) },
                  h("option", { value: "" }, "全局偏好与历史"),
                  (overview?.scopes ?? []).map(s => h("option", { key: s.id, value: s.id, title: s.label },
                    s.label.split(/[\\/]/).pop() + " · " + s.label))),
                overview?.scopeId === scopeId && stats.config?.smartIntegration && h("p", { className: "dsm-sec-sub" }, overview.modelStatus),
                overview?.scopeId === scopeId && !!overview.keywords?.length && h("div", { className: "dsm-keywords" },
                  "跨会话关键词", overview.keywords.map(word => h("button", {
                    key: word, type: "button", title: "在记忆列表搜索“" + word + "”",
                    onClick: () => {
                      setSettingsOpen(false); setTab("list"); setCategory("all"); setOffset(0); setQuery(word);
                    },
                  }, word))),
                overview?.scopeId !== scopeId ? "读取中…" : !overview.lines.length ? "暂无可整理的记忆" :
                  h("ol", null, overview.lines.map((line, index) => h("li", { key: index },
                    line.split(/(#[a-f0-9]{16}\b)/gi).map((part, n) => /^#[a-f0-9]{16}$/i.test(part)
                      ? h("button", { key: n, title: "查看来源 " + part, onClick: () => {
                        setSettingsOpen(false); setTab("list"); setCategory("all"); setOffset(0); setQuery(part);
                      } }, part.slice(0, 9)) : part))))),
              h("div", { className: "dsm-sec-title" }, "召回"),
              h("p", { className: "dsm-sec-sub" }, "默认经典模式；需要时可开启混合检索。"),
              h(
                "div",
                { className: "dsm-mode" },
                h("span", null, "召回模式"),
                h("b", null, (stats.config?.recallMode === "hybrid") ? "混合（BM25 + 向量 + 分类）" : "经典（BM25 + 同义词）"),
                h(
                  "button",
                  { className: "dsm-more", style: { marginLeft: "auto" }, disabled: modeBusy, onClick: () => void toggleMode() },
                  modeBusy ? "切换中…" : (stats.config?.recallMode === "hybrid" ? "切回经典" : "启用混合"),
                ),
              ),
              h(
                "div",
                { className: "dsm-test-bar" },
                h("input", {
                  className: "dsm-input",
                  placeholder: "输入一句查询，看看会召回什么…",
                  value: testQuery,
                  onChange: (event) => setTestQuery(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === "Enter") void runExplain();
                  },
                }),
                h("button", { className: "dsm-test-btn", disabled: busy || testQuery.trim().length === 0, onClick: () => void runExplain() }, "测试"),
              ),
              explain === null
                ? h("p", { className: "dsm-hint" }, "只做本地检索，不会调用模型，也不会注入对话。混合模式会融合词法、特征向量与分类信号，并用置信度/多样性过滤。")
                : h(
                    React.Fragment,
                    null,
                    h("div", { className: "dsm-quality" }, `模式 ${explain.mode} · 类型 ${explain.type} · 候选 ${explain.rows.length} 条${explain.corrections?.length ? ` · 查询改写 ${explain.corrections.map((item) => `${item.from}→${item.to}`).join("，")}` : ""}`),
                    explain.rows.length === 0
                      ? h("p", { className: "dsm-hint" }, "没有候选。换一个更具体的词试试。")
                      : explain.rows.map((row) => h(
                          "div",
                          { key: row.id, className: "dsm-test-row", "data-hit": row.reasons?.length > 0 ? "true" : "false" },
                          h(
                            "div",
                            { className: "dsm-test-meta" },
                            h("span", { className: "dsm-cat", style: { color: categoryMeta(row.category).color } }, categoryMeta(row.category).label),
                            h("span", null, row.kind),
                            h("span", null, row.pinned ? "置顶" : row.blocked ? "屏蔽" : row.suppressed ? "已抑制" : ""),
                            h("span", { className: "dsm-test-score" }, `score ${row.score}`),
                          ),
                          h("div", { className: "dsm-test-text" }, row.text),
                          h("div", { className: "dsm-test-meta" }, `bm25 ${row.bm25} · vector ${row.vector} · coverage ${row.coverage} · ${row.reasons.join("/") || "—"}`),
                        )),
                  ),
              h(
                "div",
                { className: "dsm-sec" },
                h("div", { className: "dsm-sec-title" }, "数据安全"),
                h(
                  "div",
                  { className: "dsm-mode" },
                  h("span", null, "状态"),
                  h("b", null, stats.readOnly ? `只读（写入者 pid ${stats.lockOwner ?? "?"}）` : `${stats.storage === "jsonl" ? "JSONL · " : ""}单写者 · 加密`),
                ),
                h(
                  "p",
                  { className: "dsm-hint" },
                  backups.length === 0
                    ? "还没有备份。备份会在迁移、清空、恢复前自动创建，并每 6 小时保留一份。"
                    : `共 ${backups.length} 个备份 · 最近 ${backups[0].name}`,
                ),
                stats.persistError
                  ? h("p", { className: "dsm-hint dsm-persist-error" }, `上次写入失败：${stats.persistError}；正在自动重试。`)
                  : null,
                h(
                  "div",
                  { className: "dsm-test-bar" },
                  h("button", { className: "dsm-test-btn", disabled: dataBusy || stats.readOnly === true, onClick: () => void backupNow() }, dataBusy ? "处理中…" : "立即备份"),
                  h("button", { className: "dsm-test-btn", disabled: dataBusy || stats.readOnly === true || backups.length === 0, onClick: () => void restoreLatest() }, "恢复最近备份"),
                ),
                backupMessage.length > 0
                  ? h("p", { className: "dsm-hint dsm-backup-message" }, backupMessage)
                  : null,
                backups.length > 0
                  ? h(
                    "div",
                    { className: "dsm-backup-list" },
                    backups.slice(0, 5).map((backup) => h(
                      "div",
                      { className: "dsm-backup-row", key: backup.name },
                      h(
                        "div",
                        { className: "dsm-backup-meta", title: backup.name },
                        h("b", null, backup.reason),
                        h("span", null, `${new Date(backup.createdAt).toLocaleString()} · ${(backup.size / 1024).toFixed(1)} KB`),
                      ),
                      h(
                        "div",
                        { className: "dsm-backup-actions" },
                        h("button", { className: "dsm-mini", disabled: dataBusy, onClick: () => void verifyBackup(backup.name) }, "校验"),
                        h("button", { className: "dsm-mini", disabled: dataBusy || stats.readOnly === true, onClick: () => void restoreOne(backup.name) }, "恢复"),
                        h("button", { className: "dsm-mini", disabled: dataBusy, onClick: () => void exportOne(backup.name) }, "导出"),
                      ),
                    )),
                  )
                  : null,
                h(
                  "label",
                  { className: "dsm-backup-import" },
                  h("span", null, "导入加密归档"),
                  h("input", { type: "file", accept: ".json,application/json", disabled: dataBusy || stats.readOnly === true, onChange: (event) => void importFile(event) }),
                ),
                h("p", { className: "dsm-hint" }, "归档只包含密文；换机器恢复时还需要原 key.bin。"),
              ),
              h(
                "div",
                { className: "dsm-sec" },
                h("div", { className: "dsm-sec-title" }, "维护"),
                quality.length > 0 ? h("p", { className: "dsm-sec-sub" }, quality) : null,
                h("p", { className: "dsm-sec-sub" }, "清空前会自动创建备份，但删除操作本身仍不可撤销。"),
                h("button", { className: "dsm-mini dsm-danger", disabled: busy || (stats.count ?? 0) === 0, onClick: () => void clear() }, "清空记忆池"),
              ),
            )
          : null,
        h(
          "div",
          { className: "dsm-foot" },
          h("span", { className: "dsm-foot-note" },
            stats.encrypted && icon("lock", 14),
            stats.locked ? "已锁定" : stats.encrypted === false ? "未加密" : "本地加密",
            stats.readOnly && " · 只读",
            stats.config?.capture === false && " · 暂停记录",
          ),
          h("span", { role: "status" }, busy ? "同步中…" :
            !settingsOpen && tab === "list" && (needle || category !== "all")
              ? `找到 ${currentPage?.total ?? "…"} 条记忆`
              : `${stats.count ?? 0} 条记忆 · ${activeCategoryCount} 个分类`),
        ),
      );
    }

    function MemoryAction({ wide }) {
      const [open, setOpen] = React.useState(false);
      const [update, setUpdate] = React.useState(null);
      const [updating, setUpdating] = React.useState(false);
      const [updateError, setUpdateError] = React.useState("");
      const [anchor, setAnchor] = React.useState({ left: 16, bottom: 48 });
      const buttonRef = React.useRef(null);
      const panelRef = React.useRef(null);

      const place = React.useCallback(() => {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (rect === undefined) return;
        const left = Math.max(12, Math.min(rect.left + 8, window.innerWidth - PANEL_WIDTH - 12));
        const bottom = Math.max(12, Math.min(window.innerHeight - rect.top + 8, window.innerHeight * 0.2));
        setAnchor({ left, bottom });
      }, []);

      const toggle = () => {
        place();
        setOpen((value) => !value);
      };

      React.useEffect(() => {
        let active = true;
        const check = async () => {
          try {
            const status = await call("update-status");
            if (active) setUpdate((previous) => previous?.pendingVersion ? previous : status);
          } catch {
            // Keep the sidebar usable when GitHub is unavailable.
          }
        };
        void check();
        const timer = window.setInterval(check, 15 * 60 * 1000);
        return () => {
          active = false;
          window.clearInterval(timer);
        };
      }, []);

      const installUpdate = async () => {
        if (updating || !update?.availableVersion || update.pendingVersion) return;
        setUpdating(true);
        setUpdateError("");
        try {
          const result = await call("update-install", { version: update.availableVersion });
          setUpdate(result);
        } catch (error) {
          setUpdateError(error instanceof Error ? error.message : String(error));
        } finally {
          setUpdating(false);
        }
      };

      React.useEffect(() => {
        if (!open) return undefined;
        const onPointerDown = (event) => {
          if (panelRef.current?.contains(event.target)) return;
          if (buttonRef.current?.contains(event.target)) return;
          setOpen(false);
        };
        const onKeyDown = (event) => {
          if (event.key === "Escape") setOpen(false);
        };
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("keydown", onKeyDown);
        window.addEventListener("resize", place);
        return () => {
          document.removeEventListener("pointerdown", onPointerDown, true);
          document.removeEventListener("keydown", onKeyDown);
          window.removeEventListener("resize", place);
        };
      }, [open, place]);

      const memoryButton = h(
          "button",
          {
            ref: buttonRef,
            className: "dsm-trigger",
            type: "button",
            title: "共享记忆",
            "aria-label": "共享记忆",
            "aria-expanded": open ? "true" : "false",
            "data-open": open ? "true" : "false",
            onClick: toggle,
          },
          h(MemoryIcon, { size: 16 }),
          wide ? h("span", { className: "dsm-trigger-label" }, "记忆") : null,
      );
      const version = update?.pendingVersion ?? update?.availableVersion;
      const updateLabel = update?.pendingVersion ? "重启生效" : updating ? "更新中…" : "更新";
      const updateTitle = update?.pendingVersion ? `已安装 v${version}，重启 DSH 后生效` : `${updateLabel} dsh-memory 至 v${version}`;
      return h(
        React.Fragment,
        null,
        version ? h("div", { className: "dsm-footer-actions" },
          h("div", { className: "dsm-footer-actions-row" },
            memoryButton,
            h("button", {
              type: "button",
              className: "dsm-update",
              title: updateTitle,
              "aria-label": updateTitle,
              disabled: updating || Boolean(update.pendingVersion),
              onClick: installUpdate,
            }, wide ? updateLabel : update.pendingVersion ? "✓" : updating ? "…" : "↑"),
          ),
          updateError ? h("span", { role: "alert", className: "dsm-update-error" }, updateError) : null,
        ) : memoryButton,
        open ? ReactDOM.createPortal(h(MemoryPanel, { anchor, onClose: () => setOpen(false), panelRef }), document.body) : null,
      );
    }

    function apply(ctx) {
      ensureStyles();
      ctx.slots.inject("sidebar.footer.action", () =>
        ctx.slots.register(
          {
            name: "sidebar.footer.action",
            id: "dsh-memory",
          },
          MemoryAction,
        ),
      );
    }

    const inject = ["slots"];

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});
