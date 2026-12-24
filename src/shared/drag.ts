/** Data types for drag and drop inside the app. */
export const DRAG_PATH = "application/x-aerium-path";
export const DRAG_TAB = "application/x-aerium-tab";

/** Files from outside the app. An image dragged within the page also lists "Files", but has a URL. */
export const hasOsFiles = (data: DataTransfer) =>
  data.types.includes("Files") && !data.types.includes("text/uri-list");

/** Stops the webview from replacing the app with a file dropped where nothing accepts it. */
export function refuseStrayFileDrops() {
  const refuse = (event: DragEvent) => {
    if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
    // The note editor relies on the browser accepting drags over its editable text.
    const element = event.target instanceof Element ? event.target : (event.target as Node).parentElement;
    if (element?.closest(".cm-content")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "none";
  };
  window.addEventListener("dragover", refuse);
  window.addEventListener("drop", refuse);
}
