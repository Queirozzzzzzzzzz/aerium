import { Fragment } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import type { LayoutNode } from "./layout";
import { useWorkspace } from "./store";
import { TabGroup } from "./TabGroup";
import "./workspace.css";

function Node({ node }: { node: LayoutNode }) {
  if (node.kind === "group") return <TabGroup group={node} />;
  return (
    <Group className="split" orientation={node.direction}>
      {node.children.map((child, index) => (
        <Fragment key={child.id}>
          {index > 0 && <Separator className={`separator ${node.direction}`} />}
          <Panel id={child.id} minSize={120}>
            <Node node={child} />
          </Panel>
        </Fragment>
      ))}
    </Group>
  );
}

export function Workspace() {
  const root = useWorkspace((s) => s.root);
  return (
    <main className="workspace">
      <Node node={root} />
    </main>
  );
}
