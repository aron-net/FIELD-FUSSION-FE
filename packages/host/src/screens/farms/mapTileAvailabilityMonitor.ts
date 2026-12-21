export const mapTileAvailabilityMonitorScript = `
window.activeMapTileLayer = null;
window.monitorMapTileAvailability = function(layer) {
  let tileStarts = 0;
  let tileErrors = 0;
  let tileLoads = 0;
  let tileLoadedBefore = false;
  let pendingTiles = 0;
  let checkTimer = null;
  let unavailableReported = false;

  function report(type) {
    if (
      window.activeMapTileLayer === layer &&
      window.ReactNativeWebView &&
      window.ReactNativeWebView.postMessage
    ) {
      window.ReactNativeWebView.postMessage(JSON.stringify({type: type}));
    }
  }

  function checkAvailability() {
    checkTimer = null;
    const allTilesFailed =
      tileStarts > 0 && tileErrors === tileStarts && pendingTiles === 0;
    const manyTilesFailed = tileErrors >= 3 && tileLoads === 0;
    const manyTilesStalled =
      tileStarts >= 3 && pendingTiles >= 3 && tileLoads === 0;

    if (
      tileLoads === 0 &&
      (allTilesFailed || manyTilesFailed || manyTilesStalled) &&
      !unavailableReported
    ) {
      unavailableReported = true;
      report('mapTilesUnavailable');
    }
  }

  function scheduleCheck() {
    if (checkTimer === null) {
      checkTimer = setTimeout(checkAvailability, 12000);
    }
  }

  layer.on('loading', function() {
    tileStarts = 0;
    tileErrors = 0;
    tileLoads = 0;
    pendingTiles = 0;
    unavailableReported = false;
    if (checkTimer !== null) {
      clearTimeout(checkTimer);
      checkTimer = null;
    }
    scheduleCheck();
  });

  layer.on('tileloadstart', function() {
    tileStarts += 1;
    pendingTiles += 1;
    scheduleCheck();
  });

  layer.on('tileerror', function() {
    tileErrors += 1;
    pendingTiles = Math.max(0, pendingTiles - 1);
    scheduleCheck();
  });

  layer.on('tileload', function() {
    tileLoads += 1;
    tileLoadedBefore = true;
    pendingTiles = Math.max(0, pendingTiles - 1);
    unavailableReported = false;
    if (checkTimer !== null) {
      clearTimeout(checkTimer);
      checkTimer = null;
    }
    report('mapTilesAvailable');
  });

  return {
    select: function() {
      window.activeMapTileLayer = layer;
      if (tileLoadedBefore) {
        report('mapTilesAvailable');
      } else {
        scheduleCheck();
      }
    }
  };
};
`;
