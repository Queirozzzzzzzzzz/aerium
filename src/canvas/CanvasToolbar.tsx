import { FilePlus2, Frame, Link, Maximize, Redo2, StickyNote, Trash2, Undo2 } from "lucide-react";
import { canvasColors, colorOf } from "./jsonCanvas";

export function CanvasToolbar(props: {
  onText: () => void;
  onFile: () => void;
  onLink: () => void;
  onGroup: () => void;
  onFit: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onColor: (color: string | undefined) => void;
  onDelete: () => void;
  hasSelection: boolean;
}) {
  const button = (title: string, Icon: typeof Frame, run: () => void) => (
    <button className="icon-btn" title={title} aria-label={title} onClick={run}>
      <Icon size={16} />
    </button>
  );
  return (
    <div className="canvas-toolbar">
      {button("Add card", StickyNote, props.onText)}
      {button("Add note or media from vault", FilePlus2, props.onFile)}
      {button("Add web link", Link, props.onLink)}
      {button("Add group", Frame, props.onGroup)}
      <hr />
      {button("Undo", Undo2, props.onUndo)}
      {button("Redo", Redo2, props.onRedo)}
      {button("Fit to window", Maximize, props.onFit)}
      {props.hasSelection && (
        <>
          <hr />
          <button className="swatch none" title="No colour" onClick={() => props.onColor(undefined)} />
          {canvasColors.map((color) => (
            <button
              key={color}
              className="swatch"
              title={`Colour ${color}`}
              style={{ background: colorOf(color) }}
              onClick={() => props.onColor(color)}
            />
          ))}
          {button("Delete selection", Trash2, props.onDelete)}
        </>
      )}
    </div>
  );
}
