/** Plain `.txt` files, edited as they are. */
import { EditorView } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { useSettings } from "../settings/settingsStore";
import { subscribeDocument, useDocuments, type Document } from "../vault/documents";
import { OtherFileView } from "../workspace/views/FileViews";
import type { ViewProps } from "../workspace/views/types";
import { ConflictBar, useDocument } from "./documentView";
import { createTextState, editorDocuments, syncContent } from "./setup";
import "./editor.css";

function TextEditor({ doc }: { doc: Document }) {
  const host = useRef<HTMLDivElement>(null);
  const { lineNumbers, spellcheck } = useSettings();

  useEffect(() => {
    const state = createTextState(doc.content, useSettings.getState());
    const view = new EditorView({ state, parent: host.current! });
    editorDocuments.set(view, doc);
    const unsubscribe = subscribeDocument(doc, (content, origin) => origin !== view && syncContent(view, content));
    return () => {
      unsubscribe();
      view.destroy();
    };
  }, [doc, lineNumbers, spellcheck]);

  return <div ref={host} className="editor-host" />;
}

export function TextView(props: ViewProps) {
  const path = props.tab.view.path!;
  const [doc, failed] = useDocument(path);
  const status = useDocuments((s) => s[path]);
  const readable = useSettings((s) => s.readableWidth);

  // Text in another encoding than UTF-8 can still be opened elsewhere.
  if (failed) return <OtherFileView {...props} />;
  if (!doc || !status) return null;
  return (
    <div className="markdown-view">
      {status.conflict && <ConflictBar path={path} />}
      <div className="note-scroll">
        <div className={`note ${readable ? "readable" : ""}`}>
          <TextEditor key={path} doc={doc} />
        </div>
      </div>
    </div>
  );
}
