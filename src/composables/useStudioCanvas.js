export function useStudioCanvas({ canvasPan, project, spriteZoom, mapZoom, mapProjectionZoom, bgZoom }) {
  function zoomCanvas(event, editor) {
    if (!event.deltaY) return;
    if (event.shiftKey) {
      const viewport = event.currentTarget.closest(".canvas-viewport, .canvas-frame, .map-projection-stage");
      if (viewport) {
        viewport.scrollLeft += event.deltaY;
        viewport.scrollTop += event.deltaX;
      }
      return;
    }
    const delta = event.deltaY < 0 ? 10 : -10;
    const zoom = editor === "slicer"
      ? project.zoom
      : editor === "sprite"
        ? spriteZoom.value
        : editor === "map"
          ? mapZoom.value
          : editor === "map-preview"
            ? mapProjectionZoom.value
            : bgZoom.value;
    const maxZoom = editor === "slicer" ? 200 : 400;
    const nextZoom = Math.max(25, Math.min(maxZoom, zoom + delta));
    if (editor === "slicer") project.zoom = nextZoom;
    else if (editor === "sprite") spriteZoom.value = nextZoom;
    else if (editor === "map") mapZoom.value = nextZoom;
    else if (editor === "map-preview") mapProjectionZoom.value = nextZoom;
    else bgZoom.value = nextZoom;
  }

  function startCanvasPan(event) {
    if (event.button !== 1) return;
    const frame = event.currentTarget;
    const viewport = event.target.closest(".canvas-viewport, .canvas-frame, .map-projection-stage");
    if (!viewport) return;
    canvasPan.value = {
      frame,
      viewport,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    frame.setPointerCapture(event.pointerId);
    frame.classList.add("panning");
    event.preventDefault();
  }

  function moveCanvasPan(event) {
    const pan = canvasPan.value;
    if (!pan || pan.pointerId !== event.pointerId) return;
    pan.viewport.scrollLeft = pan.left - (event.clientX - pan.x);
    pan.viewport.scrollTop = pan.top - (event.clientY - pan.y);
  }

  function endCanvasPan(event) {
    const pan = canvasPan.value;
    if (!pan || pan.pointerId !== event.pointerId) return;
    pan.frame.classList.remove("panning");
    if (pan.frame.hasPointerCapture(event.pointerId)) pan.frame.releasePointerCapture(event.pointerId);
    canvasPan.value = null;
  }

  return { zoomCanvas, startCanvasPan, moveCanvasPan, endCanvasPan };
}
