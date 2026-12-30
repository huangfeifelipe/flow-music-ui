function mlibSlabStageOf(grid) {
  return grid && grid.closest ? grid.closest('.mlib-view') : null;
}

function clampNum(v, a, b) { return Math.max(a, Math.min(b, v)); }

// 按舞台尺寸自适应取景：薄板尺寸/间距/地板线全部跟随舞台高度，
// 保证整排薄板永远完整落在舞台内（不再出现顶部被裁切）。
function mlibSlabMetrics(grid) {
  var stage = mlibSlabStageOf(grid);
  var stageH = stage ? stage.clientHeight : 0;
  if (!stageH) stageH = 480;
  var h = Math.max(260, Math.min(430, stageH * 0.66));
  var ratio = h / 430;
  var w = 1000 * ratio;
  var t = 34 * ratio;
  var spacing = 96 * ratio;
  var floor = 180 * ratio;
  var centerY = floor - h / 2;
  if (grid) {
    grid.style.setProperty('--mlib-slab-w', w.toFixed(1) + 'px');
    grid.style.setProperty('--mlib-slab-h', h.toFixed(1) + 'px');
    grid.style.setProperty('--mlib-slab-t', t.toFixed(1) + 'px');
  }
  return { h: h, w: w, t: t, spacing: spacing, floor: floor, centerY: centerY, centerZ: -w / 2 };
}
