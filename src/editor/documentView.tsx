/** Shared by the views that edit a file's text. */
import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { attempt, toast } from "../shared/ui/overlayStore";
import { keepDocument, openDocument, releaseDocument, reloadDocument, type Document } from "../vault/documents";

/** The open document, and whether the file could not be opened at all. */
export function useDocument(path: string): [Document | null, boolean] {
  const [doc, setDoc] = useState<Document | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    setFailed(false);
    const opening = openDocument(path);
    opening.then(
      (opened) => mounted && setDoc(opened),
      (error) => {
        if (mounted) setFailed(true);
        toast(`Could not open ${path}: ${error}`, "error");
      },
    );
    return () => {
      mounted = false;
      void opening.then(releaseDocument, () => {});
    };
  }, [path]);
  return [doc, failed];
}

export function ConflictBar({ path }: { path: string }) {
  return (
    <div className="conflict-bar" role="alert">
      <TriangleAlert size={15} />
      <span>This file changed on disk while you had unsaved edits.</span>
      <button className="btn" onClick={() => attempt(() => reloadDocument(path))}>
        Use disk version
      </button>
      <button className="btn btn-primary" onClick={() => attempt(() => keepDocument(path))}>
        Keep my version
      </button>
    </div>
  );
}
