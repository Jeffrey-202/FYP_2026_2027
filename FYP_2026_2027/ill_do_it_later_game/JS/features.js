
/*
 * Shared features for all days of I'll Do It Later.
 * Each day owns its gameplay state and its save/load implementation because
 * Monday and Tuesday store different data. This file supplies the common
 * lifecycle: autosave, save on tab hide/close, and a small shared API.
 * Load this file before the day-specific game script.
 */
(function () {
  "use strict";

  if (window.GameFeatures) return;

  let autosaveTimer = null;
  let started = false;

  function save() {
    // The day script defines saveGame(). Resolve it at call time so this file
    // can safely be loaded before that script.
    if (typeof window.saveGame === "function") {
      try { window.saveGame(); }
      catch (error) { console.warn("Autosave failed:", error); }
    }
  }

  function start() {
    if (started) return;
    started = true;

    // Avoids creating multiple timers if scripts are reloaded during testing.
    if (autosaveTimer !== null) window.clearInterval(autosaveTimer);
    autosaveTimer = window.setInterval(save, 1000);

    window.addEventListener("pagehide", save);
    window.addEventListener("beforeunload", save);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") save();
    });
  }

  window.GameFeatures = Object.freeze({
    save,
    start,
    get autosaveEnabled() { return autosaveTimer !== null; }
  });

  // Defer startup until after all classic scripts have loaded, ensuring the
  // day's saveGame function is available before the first autosave tick.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();

