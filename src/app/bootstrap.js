import { createDialogs } from "./dialogs.js";
import { createAudioViews } from "../features/audio/views.js";
import { renderApplication } from "./renderer.js";
import { createShell } from "./shell.js";
import { createViewState } from "./view-state.js";
import C from "../../data/content.json";
import * as E from "../domain/index.js";
import { audio as A } from "../infrastructure/audio/catalog.js";
import { createUI } from "../shared/ui.js";
import { createStorage } from "../infrastructure/persistence/storage.js";
import { createPlayer } from "../infrastructure/audio/player.js";
import { createCatalog } from "../features/catalog/views.js";
import { createProfile } from "../features/profile/views.js";
import { createReview } from "../features/review/views.js";
import { createPractice } from "../features/practice/controller.js";
import { createPracticeView } from "../features/practice/views.js";
import { createAssessment } from "../features/assessment/controller.js";
import { bindEvents } from "./events.js";
import { createNavigationEvents } from "./navigation-events.js";
import { createProfileEvents } from "../features/profile/events.js";
import { createPracticeEvents } from "../features/practice/events.js";
import { createAudioEvents } from "../features/audio/events.js";
import { createReviewEvents } from "../features/review/events.js";
import { createAssessmentEvents } from "../features/assessment/events.js";
import { createDataEvents } from "../features/data/events.js";
export function bootstrap() {
  const KEY = "between_multipath_v03";
  const Storage = createStorage({
    key: KEY,
    engine: E,
    content: C,
    storage: () => localStorage,
  });
  let S = Storage.load(),
    storageOK = !Storage.blocked;
  const V = createViewState();
  const UI = createUI(C);
  const { $, unit, tm, ic } = UI;
  const currentUnit = () => unit(S.active?.unitId),
    currentStep = () => currentUnit()?.steps[S.active?.stepIndex];
  function record() {
    const st = currentStep();
    if (!st) return null;
    return S.active.records[st.id] || (S.active.records[st.id] = E.newRecord());
  }
  function save() {
    const wasOK = storageOK;
    storageOK = Storage.save(S);
    if (wasOK && !storageOK) toast(Storage.message);
  }
  function toast(t) {
    $(".toast")?.remove();
    const n = document.createElement("div");
    n.className = "toast";
    n.setAttribute("role", "status");
    n.textContent = t;
    document.body.append(n);
    setTimeout(() => n.remove(), 3600);
  }
  function navigate(page, opts = {}) {
    Player.stop();
    clearInterval(timer.id);
    V.page = page;
    V.modal = null;
    V.choice = null;
    V.search = "";
    V.pageIndex = 0;
    Object.assign(V, opts);
    render();
    window.scrollTo(0, 0);
  }

  function shell(body) {
    return appShell(body);
  }
  const media = document.createElement("audio");
  media.preload = "metadata";
  media.id = "between-audio";
  document.body.append(media);
  const Player = createPlayer({
    media,
    A,
    getState: () => S,
    getView: () => V,
    record,
    save,
    saveAssessmentCondition: (...args) => ctx.saveAssessmentCondition(...args),
    toast,
    $,
    tm,
    ic,
  });
  const timer = { id: null, started: 0 };

  function render(keep = false) {
    return renderApplication(ctx, keep);
  }

  let pendingImport = null;
  function download(name, data, type) {
    const b = new Blob([data], { type });
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const ctx = {
    ...UI,
    C,
    E,
    A,
    Storage,
    Player,
    media,
    timer,
    get state() {
      return S;
    },
    set state(value) {
      S = value;
    },
    get view() {
      return V;
    },
    get pendingImport() {
      return pendingImport;
    },
    set pendingImport(v) {
      pendingImport = v;
    },
    get storageOK() {
      return storageOK;
    },
    set storageOK(v) {
      storageOK = v;
    },
    record,
    currentUnit,
    currentStep,
    save,
    toast,
    navigate,
    render,
    shell,
    download,
    stopTimer: () => clearInterval(timer.id),
  };
  const appShell = createShell(ctx);
  Object.assign(ctx, createDialogs(ctx));
  Object.assign(ctx, createAudioViews(ctx));
  // Composition order follows declared feature dependencies; views never import each other.
  Object.assign(ctx, createCatalog(ctx));
  Object.assign(ctx, createProfile(ctx));
  Object.assign(ctx, createReview(ctx));
  Object.assign(ctx, createPractice(ctx));
  Object.assign(ctx, createPracticeView(ctx));
  Object.assign(ctx, createAssessment(ctx));
  bindEvents(ctx, [
    createNavigationEvents(ctx),
    createProfileEvents(ctx),
    createPracticeEvents(ctx),
    createAudioEvents(ctx),
    createReviewEvents(ctx),
    createAssessmentEvents(ctx),
    createDataEvents(ctx),
  ]);
  render();
  if (window.__BETWEEN_TEST__) {
    window.BETWEEN_CONTENT = C;
    window.BETWEEN_ENGINE = E;
    window.BETWEEN_APP = {
      getState: () => JSON.parse(JSON.stringify(S)),
      getPage: () => V.page,
    };
  }
}
