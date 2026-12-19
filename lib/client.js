window.__ModuleLoader__.load({
  id: "dsh-memory",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const ReactDOM = require("react-dom");
    const h = React.createElement;

    const PANEL_WIDTH = 468;
    const PANEL_HEIGHT = 680;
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
.dsm-panel{position:fixed;z-index:1000;box-sizing:border-box;display:flex;flex-direction:column;width:${PANEL_WIDTH}px;max-width:calc(100vw - 24px);max-height:min(82vh,${PANEL_HEIGHT}px);overflow:hidden;border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:14px;background:var(--dsw-alias-bg-layer-1,#242424);color:var(--dsw-alias-label-primary,#eee);box-shadow:var(--dsw-shadow-lv3,0 18px 48px rgba(0,0,0,.38));font-family:inherit;font-size:12px;line-height:1.45;-webkit-app-region:no-drag}
.dsm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px 9px;border-bottom:1px solid var(--dsw-alias-border-l1,#333)}
.dsm-title{display:flex;align-items:center;gap:7px;min-width:0;color:var(--dsw-alias-label-primary,inherit);font-size:13px;font-weight:600}
.dsm-title svg{color:var(--dsw-alias-brand-primary,currentColor)}
.dsm-badge{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:18px;padding:0 6px;border-radius:999px;background:var(--dsw-alias-accent-soft,var(--dsw-alias-bg-layer-2,rgba(127,127,127,.16)));color:var(--dsw-alias-label-secondary,inherit);font-size:10px;font-weight:500;font-variant-numeric:tabular-nums}
.dsm-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,inherit);cursor:pointer;font:inherit;font-size:16px;line-height:1;transition:background-color .12s ease,color .12s ease}
.dsm-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.13));color:var(--dsw-alias-label-primary,inherit)}
.dsm-iconbtn:disabled{opacity:.4;cursor:default}
.dsm-iconbtn.dsm-close{font-size:18px}
.dsm-tabs{display:flex;align-items:center;gap:18px;padding:0 12px;border-bottom:1px solid var(--dsw-alias-border-l1,#333);flex:none}
.dsm-tab{flex:none;height:34px;padding:0;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-tertiary,#888);font:inherit;font-size:11.5px;cursor:pointer;transition:color .12s ease}
.dsm-tab:hover{color:var(--dsw-alias-label-primary,inherit)}
.dsm-tab[data-active="true"]{background:transparent;color:var(--dsw-alias-label-primary,inherit);font-weight:600;box-shadow:inset 0 -2px 0 var(--dsw-alias-state-business-primary,#6f9bf0)}
.dsm-cats{display:flex;align-items:center;flex-wrap:wrap;gap:5px;padding:7px 10px 3px;overflow:visible;flex:none}
.dsm-chip{flex:none;display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1,#383838);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:10.5px;line-height:1;cursor:pointer;transition:background-color .12s ease,color .12s ease,border-color .12s ease}
.dsm-chip:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}
.dsm-chip[data-active="true"]{color:var(--dsw-alias-label-primary,inherit);font-weight:600}
.dsm-chip-dot{width:6px;height:6px;border-radius:50%;flex:none}
.dsm-chip-count{color:var(--dsw-alias-label-tertiary,#888);font-variant-numeric:tabular-nums}
.dsm-toolbar{display:flex;align-items:center;gap:6px;padding:8px 10px 4px;flex:none}
.dsm-input{box-sizing:border-box;flex:1;min-width:0;height:28px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:6px;background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;outline:none}
.dsm-input:focus{border-color:var(--dsw-alias-state-business-primary,#6f9bf0)}
.dsm-input::placeholder{color:var(--dsw-alias-label-tertiary,#888)}
.dsm-textarea{flex:none;height:auto;min-height:110px;resize:vertical;padding:7px 8px;line-height:1.55}
.dsm-count{flex:none;color:var(--dsw-alias-label-tertiary,#888);font-size:11px;font-variant-numeric:tabular-nums}
.dsm-list{flex:1;min-height:0;overflow:auto;padding:4px 10px 8px;overscroll-behavior:contain}
.dsm-row{padding:8px 8px 7px;border:1px solid transparent;border-radius:8px;cursor:pointer;transition:background-color .12s ease,border-color .12s ease}
.dsm-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08));border-color:var(--dsw-alias-border-l1,#333)}
.dsm-row[data-expanded="true"]{background:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.1));border-color:var(--dsw-alias-border-l2,#3a3a3a)}
.dsm-row[data-suppressed="true"]{opacity:.62}
.dsm-row-top{display:flex;align-items:center;gap:6px;min-width:0;margin-bottom:3px}
.dsm-kind{flex:none;display:inline-flex;align-items:center;height:16px;padding:0 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.14));color:var(--dsw-alias-label-secondary,inherit);font-size:10px;line-height:1}
.dsm-kind[data-kind="note"]{background:var(--dsw-alias-accent-soft,rgba(120,160,255,.16));color:var(--dsw-alias-state-business-primary,#8ab4f8)}
.dsm-cat{flex:none;display:inline-flex;align-items:center;height:16px;padding:0 6px;border:1px solid transparent;border-radius:4px;font-size:10px;line-height:1}
.dsm-cat-pick{appearance:none;-webkit-appearance:none;max-width:64px;padding:0 4px;font:inherit;font-size:10px;cursor:pointer;outline:none}
.dsm-cat-static{max-width:84px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsm-filter{flex:none;max-width:104px;height:28px;padding:0 22px 0 8px;border:1px solid var(--dsw-alias-border-l1,#383838);border-radius:7px;background-color:var(--dsw-alias-bg-base,transparent);background-image:linear-gradient(45deg,transparent 50%,#8a8f98 50%),linear-gradient(135deg,#8a8f98 50%,transparent 50%);background-position:calc(100% - 13px) calc(50% - 1px),calc(100% - 9px) calc(50% - 1px);background-size:4px 4px,4px 4px;background-repeat:no-repeat;color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:11px;cursor:pointer;outline:none;appearance:none;-webkit-appearance:none}
.dsm-filter:focus{border-color:var(--dsw-alias-state-business-primary,#6f9bf0)}
.dsm-pin-mini{flex:none;color:#ffd479;font-size:10px;line-height:1}
.dsm-sup-mini{flex:none;color:#f0b27a;font-size:9px;line-height:1}
.dsm-row-extra{margin-top:8px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1,#33333388)}
.dsm-row-meta{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}
.dsm-actions{display:flex;align-items:center;gap:2px;margin-top:7px;flex-wrap:wrap}
.dsm-cat-pick option{background:var(--dsw-alias-bg-layer-1,#242424);color:var(--dsw-alias-label-primary,#eee)}
.dsm-alt{flex:none;color:var(--dsw-alias-label-tertiary,#888);font-size:9px}
.dsm-time{color:var(--dsw-alias-label-tertiary,#888);font-size:10.5px;white-space:nowrap}
.dsm-hits{margin-left:auto;color:var(--dsw-alias-label-tertiary,#888);font-size:9.5px;white-space:nowrap}
.dsm-project{flex:none;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary,#888);font-size:9.5px}
.dsm-rate{flex:none;width:20px;height:20px;padding:0;border:1px solid transparent;border-radius:4px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer;font:inherit;font-size:11px;line-height:1;opacity:.55;transition:opacity .12s ease,background-color .12s ease,border-color .12s ease}
.dsm-rate:hover{opacity:1;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.dsm-rate[data-active="true"]{opacity:1}
.dsm-rate-good[data-active="true"]{color:#7fd6a8;border-color:rgba(127,214,168,.45);background:rgba(127,214,168,.1)}
.dsm-rate-bad[data-active="true"]{color:#f08a8a;border-color:rgba(240,138,138,.45);background:rgba(240,138,138,.1)}
.dsm-sup{flex:none;color:#f0b27a;font-size:9px;white-space:nowrap}
.dsm-del{flex:none;height:20px;margin-left:2px;padding:0 6px;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer;font:inherit;font-size:10px;line-height:1}
.dsm-del:hover{background:var(--dsw-alias-state-error-primary,rgba(240,100,100,.18));color:var(--dsw-alias-state-error-primary,#f08a8a)}
.dsm-flag{flex:none;width:20px;height:20px;padding:0;border:1px solid transparent;border-radius:4px;background:transparent;color:var(--dsw-alias-label-tertiary,#888);cursor:pointer;font:inherit;font-size:11px;line-height:1;opacity:.55}
.dsm-flag:hover{opacity:1;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.dsm-flag[data-active="true"]{opacity:1;color:#ffd479;border-color:rgba(255,212,121,.42);background:rgba(255,212,121,.1)}
.dsm-flag[data-kind="block"][data-active="true"]{color:#f08a8a;border-color:rgba(240,138,138,.42);background:rgba(240,138,138,.1)}
.dsm-row[data-blocked="true"]{opacity:.5}
.dsm-test{flex:1;min-height:0;overflow:auto;padding:8px 10px}
.dsm-test-bar{display:flex;gap:6px;align-items:center;margin-bottom:7px}
.dsm-test-btn{height:28px;padding:0 12px;border:1px solid var(--dsw-alias-state-business-primary,#6f9bf0);border-radius:6px;background:rgba(111,155,240,.16);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:11.5px;cursor:pointer}
.dsm-test-btn:disabled{opacity:.45;cursor:default}
.dsm-mode{display:flex;align-items:center;gap:6px;margin-bottom:8px;color:var(--dsw-alias-label-tertiary,#888);font-size:10.5px}
.dsm-mode b{color:var(--dsw-alias-label-secondary,inherit);font-weight:500}
.dsm-test-row{padding:7px 8px;margin-bottom:5px;border:1px solid var(--dsw-alias-border-l1,#333);border-radius:7px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.05));font-size:11px;line-height:1.5}
.dsm-test-row[data-hit="true"]{border-color:rgba(111,155,240,.55);background:rgba(111,155,240,.1)}
.dsm-test-meta{display:flex;gap:7px;align-items:center;color:var(--dsw-alias-label-tertiary,#888);font-size:9.5px;margin-bottom:3px}
.dsm-test-score{margin-left:auto;font-variant-numeric:tabular-nums}
.dsm-test-text{color:var(--dsw-alias-label-primary,inherit);overflow-wrap:anywhere}
.dsm-data{margin-top:12px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1,#333)}
.dsm-data .dsm-test-bar{margin-top:6px}
.dsm-backup-message{margin:6px 0 2px;color:#8fd6b4}
.dsm-persist-error{color:#ffb4a2}
.dsm-settings{flex:1;min-height:0;overflow:auto;padding:4px 12px 14px}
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
.dsm-text{color:var(--dsw-alias-label-primary,inherit);font-size:12px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}
.dsm-text[data-clamped="true"]{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dsm-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
.dsm-tag{display:inline-flex;align-items:center;height:17px;padding:0 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.13));color:var(--dsw-alias-label-secondary,inherit);font-size:10px;line-height:1}
.dsm-tag[data-clickable="true"]{cursor:pointer}
.dsm-tag[data-clickable="true"]:hover{background:var(--dsw-alias-interactive-bg-hover-accent,rgba(120,160,255,.2));color:var(--dsw-alias-label-primary,inherit)}
.dsm-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:150px;padding:18px;color:var(--dsw-alias-label-tertiary,#888);text-align:center;font-size:12px}
.dsm-empty strong{color:var(--dsw-alias-label-secondary,inherit);font-weight:500}
.dsm-empty-hint{font-size:11px;line-height:1.5;max-width:270px}
.dsm-hint{margin:0;color:var(--dsw-alias-label-tertiary,#888);font-size:10.5px;line-height:1.55}
.dsm-error{margin:4px 10px 0;padding:6px 8px;border:1px solid var(--dsw-alias-state-error-primary,rgba(240,100,100,.5));border-radius:6px;color:var(--dsw-alias-state-error-primary,#f08a8a);font-size:11px;overflow-wrap:anywhere}
.dsm-panel-graph{height:min(82vh,${PANEL_HEIGHT}px)}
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
.dsm-more-wrap{display:flex;align-items:center;justify-content:center;gap:8px;flex:none;padding:6px 0}
.dsm-more{height:24px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1,#3a435c);border-radius:999px;background:rgba(120,150,220,.08);color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:10.5px;cursor:pointer}
.dsm-more:hover{background:rgba(120,150,220,.18);color:var(--dsw-alias-label-primary,inherit)}
.dsm-more:disabled{opacity:.5;cursor:default}
@keyframes dsm-dash{to{stroke-dashoffset:-42}}
@keyframes dsm-pulse{0%,100%{opacity:.18;transform:scale(.96)}50%{opacity:.6;transform:scale(1.16)}}
@keyframes dsm-twinkle{0%,100%{opacity:.18}50%{opacity:.85}}
.dsm-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;border-top:1px solid var(--dsw-alias-border-l1,#333);background:var(--dsw-alias-bg-base,transparent);flex:none}
.dsm-foot-note{color:var(--dsw-alias-label-tertiary,#888);font-size:10px}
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

    function timeAgo(value) {
      const time = Date.parse(value);
      if (!Number.isFinite(time)) return "";
      const diff = Math.max(0, Date.now() - time);
      const minute = 60000;
      const hour = 3600000;
      const day = 86400000;
      if (diff < minute) return "刚刚";
      if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
      if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
      if (diff < day * 30) return `${Math.floor(diff / day)} 天前`;
      return new Date(time).toISOString().slice(0, 10);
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

    function MemoryRow({ memory, expanded, onToggle, onDelete, onFeedback, onFlag, onCategory }) {
      const tags = memory.tags || [];
      const meta = categoryMeta(memoryCategory(memory));
      const categoryChoices = CATEGORY_FALLBACK;
      const kindLabel = memory.kind === "note" ? "长期" : memory.kind === "episode" ? "回合" : memory.compressed ? "摘要" : "对话";
      return h(
        "div",
        {
          className: "dsm-row",
          "data-expanded": expanded ? "true" : "false",
          "data-suppressed": memory.suppressed ? "true" : "false",
          "data-blocked": memory.blocked ? "true" : "false",
          onClick: onToggle,
          role: "button",
          tabIndex: 0,
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onToggle();
            }
          },
        },
        h(
          "div",
          { className: "dsm-row-top" },
          h(
            "span",
            {
              className: "dsm-cat dsm-cat-static",
              title: memory.categorySource === "user" ? "手动分类" : `自动分类 · 置信度 ${Math.round((memory.categoryConfidence ?? 0) * 100)}%`,
              style: { color: meta.color, borderColor: `${meta.color}55`, background: `${meta.color}12` },
            },
            meta.label,
          ),
          memory.pinned ? h("span", { className: "dsm-pin-mini", title: "已置顶" }, "★") : null,
          memory.blocked ? h("span", { className: "dsm-sup-mini" }, "已屏蔽") : memory.suppressed ? h("span", { className: "dsm-sup-mini", title: "多次“没用”后已停止自动召回" }, "已抑制") : null,
          h("span", { className: "dsm-time", style: { marginLeft: "auto" } }, timeAgo(memory.updatedAt)),
        ),
        h("div", { className: "dsm-text", "data-clamped": expanded ? "false" : "true" }, memory.text),
        expanded
          ? h(
              "div",
              { className: "dsm-row-extra", onClick: (event) => event.stopPropagation() },
              h(
                "div",
                { className: "dsm-row-meta" },
                h(
                  "select",
                  {
                    className: "dsm-cat dsm-cat-pick",
                    value: memoryCategory(memory),
                    title: "修改分类",
                    style: { color: meta.color, borderColor: `${meta.color}66`, background: `${meta.color}18` },
                    onClick: (event) => event.stopPropagation(),
                    onChange: (event) => onCategory(memory, event.target.value),
                  },
                  categoryChoices.map((entry) => h("option", { key: entry.key, value: entry.key }, entry.label)),
                ),
                h("span", { className: "dsm-kind", "data-kind": memory.kind }, kindLabel),
                memory.project ? h("span", { className: "dsm-project", title: `项目：${memory.project}` }, memory.project) : null,
                memory.hits > 0 ? h("span", { className: "dsm-hits", title: `自动召回 ${memory.hits} 次` }, `召回 ${memory.hits}`) : null,
                (memory.categoryAlternatives || []).length > 0
                  ? h("span", { className: "dsm-alt", title: `次要分类：${(memory.categoryAlternatives || []).map((key) => categoryMeta(key).label).join(" / ")}` }, `+${memory.categoryAlternatives.length}`)
                  : null,
              ),
              tags.length > 0
                ? h("div", { className: "dsm-tags" }, tags.map((tag) => h("span", { className: "dsm-tag", key: tag }, tag)))
                : null,
              h(
                "div",
                { className: "dsm-actions" },
                h(
                  "button",
                  {
                    className: "dsm-flag",
                    "data-active": memory.pinned ? "true" : "false",
                    title: memory.pinned ? "取消核心记忆" : "设为核心记忆，每个会话开头会自动带入",
                    "aria-label": memory.pinned ? "取消核心记忆" : "设为核心记忆",
                    onClick: (event) => {
                      event.stopPropagation();
                      onFlag(memory, { pinned: !memory.pinned });
                    },
                  },
                  "★",
                ),
                h(
                  "button",
                  {
                    className: "dsm-flag",
                    "data-kind": "block",
                    "data-active": memory.blocked ? "true" : "false",
                    title: memory.blocked ? "恢复自动召回" : "屏蔽这条记忆，不再自动召回",
                    "aria-label": memory.blocked ? "恢复自动召回" : "屏蔽这条记忆",
                    onClick: (event) => {
                      event.stopPropagation();
                      onFlag(memory, { blocked: !memory.blocked });
                    },
                  },
                  "⊘",
                ),
                h(
                  "button",
                  {
                    className: "dsm-rate dsm-rate-good",
                    "data-active": (memory.feedbackUseful || 0) > 0 ? "true" : "false",
                    title: `有用${memory.feedbackUseful ? `（${memory.feedbackUseful}）` : ""}`,
                    "aria-label": "标记为有用",
                    onClick: (event) => {
                      event.stopPropagation();
                      onFeedback(memory, "useful");
                    },
                  },
                  "👍",
                ),
                h(
                  "button",
                  {
                    className: "dsm-rate dsm-rate-bad",
                    "data-active": (memory.feedbackUseless || 0) > 0 ? "true" : "false",
                    title: `没用${memory.feedbackUseless ? `（${memory.feedbackUseless}）` : ""}`,
                    "aria-label": "标记为没用",
                    onClick: (event) => {
                      event.stopPropagation();
                      onFeedback(memory, "useless");
                    },
                  },
                  "👎",
                ),
                h(
                  "button",
                  {
                    className: "dsm-del",
                    style: { marginLeft: "auto" },
                    title: "删除这条记忆",
                    "aria-label": "删除这条记忆",
                    onClick: (event) => {
                      event.stopPropagation();
                      onDelete(memory);
                    },
                  },
                  "删除",
                ),
              ),
            )
          : null,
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

      React.useEffect(() => {
        if (listScroll.current !== null) listScroll.current.scrollTop = 0;
      }, [listKey]);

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
          await call("flags", { id: memory.id, ...patch });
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

      const toggleCapture = async () => {
        const next = stats.config?.capture !== false;
        setCaptureBusy(true);
        try {
          await call("config", { patch: { capture: !next } });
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
        return items.map((memory) =>
          h(MemoryRow, {
            key: memory.id,
            memory,
            expanded: expanded === memory.id,
            onToggle: () => setExpanded(expanded === memory.id ? null : memory.id),
            onDelete: remove,
            onFeedback: rate,
            onFlag: flag,
            onCategory: changeCategory,
          }),
        );
      };

      return h(
        "div",
        {
          className: tab === "graph" ? "dsm-panel dsm-panel-graph" : "dsm-panel",
          ref: panelRef,
          role: "dialog",
          "aria-label": "共享记忆",
          style: { left: anchor.left, bottom: anchor.bottom },
        },
        h(
          "div",
          { className: "dsm-head" },
          h(
            "div",
            { className: "dsm-title" },
            settingsOpen
              ? h("button", { className: "dsm-iconbtn", title: "返回记忆", "aria-label": "返回记忆", onClick: () => setSettingsOpen(false) }, "←")
              : h(MemoryIcon, { size: 15 }),
            h("span", null, settingsOpen ? "设置" : "记忆"),
            settingsOpen ? null : h("span", { className: "dsm-badge" }, stats.count ?? 0),
          ),
          h(
            "div",
            { style: { display: "flex", gap: "2px", flex: "none" } },
            settingsOpen
              ? null
              : h("button", { className: "dsm-iconbtn", title: "设置与数据安全", "aria-label": "设置与数据安全", onClick: () => setSettingsOpen(true) }, "⚙"),
            settingsOpen
              ? null
              : h("button", { className: "dsm-iconbtn", title: "刷新", "aria-label": "刷新", onClick: refreshList, disabled: busy }, "↻"),
            h("button", { className: "dsm-iconbtn dsm-close", title: "关闭", "aria-label": "关闭", onClick: onClose }, "×"),
          ),
        ),
        settingsOpen
          ? null
          : h(
              "div",
              { className: "dsm-tabs" },
              h("button", { className: "dsm-tab", "data-active": tab === "list" ? "true" : "false", onClick: () => setTab("list") }, "列表"),
              h("button", { className: "dsm-tab", "data-active": tab === "graph" ? "true" : "false", onClick: () => setTab("graph") }, "图谱"),
            ),
        error || listError ? h("div", { className: "dsm-error" }, error || listError) : null,
        !settingsOpen && tab === "list"
          ? h(
              React.Fragment,
              null,
              h(
                "div",
                { className: "dsm-toolbar" },
                h(
                  "select",
                  {
                    className: "dsm-filter",
                    value: category,
                    title: "按分类筛选",
                    onChange: (event) => {
                      setCategory(event.target.value);
                      setOffset(0);
                    },
                  },
                  h("option", { value: "all" }, "全部分类"),
                  categories
                    .filter((entry) => entry.count > 0 || category === entry.key)
                    .map((entry) => h("option", { key: entry.key, value: entry.key }, `${entry.label} ${entry.count}`)),
                ),
                h("input", {
                  className: "dsm-input",
                  placeholder: "搜索全部记忆",
                  value: query,
                  onChange: (event) => {
                    setQuery(event.target.value);
                    setOffset(0);
                  },
                }),
                h("span", { className: "dsm-count" }, currentPage?.total ?? "…"),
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
                    onClick: () => void toggleCapture(),
                  },
                  captureBusy ? "保存中…" : (stats.config?.capture === false ? "恢复记录" : "暂停记录"),
                ),
              ),
              h("p", { className: "dsm-sec-sub" }, "暂停后不会捕获新对话，已有记忆仍可搜索和召回。"),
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
          h("span", { className: "dsm-foot-note" }, busy ? "同步中…" : `${stats.count ?? 0} 条记忆 · ${activeCategoryCount} 类 · ${stats.locked ? "已锁定" : stats.readOnly ? "只读" : stats.encrypted === false ? "明文" : "加密"}${stats.config?.capture === false ? " · 暂停记录" : ""}`),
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
        const bottom = Math.max(12, Math.min(window.innerHeight - rect.top + 8, window.innerHeight - 140));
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
