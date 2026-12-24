import { EditorView, WidgetType } from "@codemirror/view";
import { handleMarkdownClick, toggleTask } from "../../markdown/interactions";
import { renderMarkdown } from "../../markdown/renderer";
import { renderMath } from "../../markdown/plugins";

/** A piece of Markdown shown rendered. Clicking it moves the cursor into its source. */
export class RenderedWidget extends WidgetType {
  constructor(
    readonly source: string,
    readonly path: string,
    readonly block: boolean,
    /** Changes when link targets may have changed. */
    readonly version: number,
  ) {
    super();
  }

  eq(other: RenderedWidget) {
    return (
      this.source === other.source && this.path === other.path && this.block === other.block && this.version === other.version
    );
  }

  toDOM(view: EditorView) {
    const element: HTMLElement = document.createElement(this.block ? "div" : "span");
    element.className = `markdown-body cm-rendered${this.block ? " cm-rendered-block" : ""}`;
    renderMarkdown(element, this.source, this.path);
    // Images and PDFs change the height once loaded.
    element.addEventListener("load", () => view.requestMeasure(), true);
    element.addEventListener("mousedown", (event) => {
      const target = event.target as HTMLElement;
      if (target.matches("audio, video")) return;
      if (event.button === 2) return;
      event.preventDefault();
      const start = view.posAtDOM(element);
      if (target.matches(".task-box")) {
        const line = view.state.doc.lineAt(start).number - 1 + Number(target.dataset.line);
        const insert = toggleTask(view.state.doc.toString(), line);
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert } });
      } else if (!handleMarkdownClick(event, this.path)) {
        view.focus();
        view.dispatch({ selection: { anchor: start } });
      }
    });
    element.addEventListener("click", (event) => event.preventDefault());
    return element;
  }
}

export class MathWidget extends WidgetType {
  constructor(readonly tex: string) {
    super();
  }
  eq(other: MathWidget) {
    return this.tex === other.tex;
  }
  toDOM() {
    const element = document.createElement("span");
    element.innerHTML = renderMath(this.tex, false);
    return element;
  }
  ignoreEvent() {
    return false;
  }
}

export class CheckboxWidget extends WidgetType {
  constructor(readonly done: boolean) {
    super();
  }
  eq(other: CheckboxWidget) {
    return this.done === other.done;
  }
  toDOM(view: EditorView) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "cm-task-box";
    box.checked = this.done;
    box.addEventListener("mousedown", (event) => {
      event.preventDefault();
      const line = view.state.doc.lineAt(view.posAtDOM(box));
      const at = line.text.search(/\[.\]/);
      if (at >= 0) {
        view.dispatch({ changes: { from: line.from + at + 1, to: line.from + at + 2, insert: this.done ? " " : "x" } });
      }
    });
    return box;
  }
}

class TextWidget extends WidgetType {
  constructor(
    readonly className: string,
    readonly text: string,
  ) {
    super();
  }
  eq(other: TextWidget) {
    return this.className === other.className;
  }
  toDOM() {
    const element = document.createElement("span");
    element.className = this.className;
    element.textContent = this.text;
    return element;
  }
  ignoreEvent() {
    return false;
  }
}

export const bulletWidget = new TextWidget("cm-bullet", "•");
export const ruleWidget = new TextWidget("cm-rule", "");
