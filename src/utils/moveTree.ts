import { Chess } from 'chess.js';
import type { PieceColor } from '../types/chess';

export interface MoveTreeNode {
  id: string;
  parentId: string | null;
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fen: string;
  children: string[];
}

export interface MoveTree {
  rootId: string;
  nodes: Record<string, MoveTreeNode>;
}

const DEFAULT_START_FEN = new Chess().fen();

export function createMoveTree(startFen = DEFAULT_START_FEN): MoveTree {
  const chess = new Chess(startFen);
  const rootId = 'root';
  return {
    rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        ply: 0,
        moveNumber: 0,
        color: chess.turn() === 'w' ? 'b' : 'w',
        san: '',
        uci: '',
        from: '',
        to: '',
        fen: chess.fen(),
        children: [],
      },
    },
  };
}

export function addMoveToTree(
  tree: MoveTree,
  parentId: string,
  moveInput: { from: string; to: string; promotion?: 'q' | 'n' | 'r' | 'b' } | string,
): { tree: MoveTree; nodeId: string } | null {
  const parent = tree.nodes[parentId];
  if (!parent) return null;

  const chess = new Chess(parent.fen);
  let mv;
  try {
    mv = chess.move(moveInput);
  } catch {
    return null;
  }
  if (!mv) return null;

  const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;

  // Reuse existing child if move already exists as mainline or variation
  for (const childId of parent.children) {
    const child = tree.nodes[childId];
    if (child && child.uci === uci) {
      return { tree, nodeId: childId };
    }
  }

  const nextPly = parent.ply + 1;
  const nodeId = `n-${nextPly}-${uci}-${Object.keys(tree.nodes).length}`;
  const newNode: MoveTreeNode = {
    id: nodeId,
    parentId,
    ply: nextPly,
    moveNumber: Math.ceil(nextPly / 2),
    color: mv.color,
    san: mv.san,
    uci,
    from: mv.from,
    to: mv.to,
    fen: chess.fen(),
    children: [],
  };

  return {
    nodeId,
    tree: {
      rootId: tree.rootId,
      nodes: {
        ...tree.nodes,
        [parentId]: {
          ...parent,
          children: [...parent.children, nodeId],
        },
        [nodeId]: newNode,
      },
    },
  };
}

export function getPathToNode(tree: MoveTree, nodeId: string): MoveTreeNode[] {
  const path: MoveTreeNode[] = [];
  let cursor: MoveTreeNode | undefined = tree.nodes[nodeId];
  while (cursor && cursor.parentId !== null) {
    path.unshift(cursor);
    cursor = tree.nodes[cursor.parentId];
  }
  return path;
}

export function getMainlineLastId(tree: MoveTree, fromId = tree.rootId): string {
  let cursor = tree.nodes[fromId];
  while (cursor && cursor.children.length > 0) {
    cursor = tree.nodes[cursor.children[0]];
  }
  return cursor ? cursor.id : tree.rootId;
}

export function importPgnToMoveTree(pgn: string): { tree: MoveTree; lastId: string } | null {
  try {
    const loader = new Chess();
    loader.loadPgn(pgn);
    const history = loader.history({ verbose: true });
    let tree = createMoveTree();
    let currId = tree.rootId;
    for (const h of history) {
      const res = addMoveToTree(tree, currId, {
        from: h.from,
        to: h.to,
        promotion: h.promotion as 'q' | 'n' | 'r' | 'b' | undefined,
      });
      if (!res) break;
      tree = res.tree;
      currId = res.nodeId;
    }
    return { tree, lastId: currId };
  } catch {
    return null;
  }
}

export function exportMoveTreePgn(tree: MoveTree): string {
  const formatBranch = (nodeId: string, forceMoveNum: boolean): string => {
    const node = tree.nodes[nodeId];
    if (!node || node.children.length === 0) return '';

    const parts: string[] = [];
    const mainChild = tree.nodes[node.children[0]];
    if (mainChild) {
      if (mainChild.color === 'w') {
        parts.push(`${mainChild.moveNumber}. ${mainChild.san}`);
      } else if (forceMoveNum) {
        parts.push(`${mainChild.moveNumber}... ${mainChild.san}`);
      } else {
        parts.push(mainChild.san);
      }

      // Render sibling variations
      for (let i = 1; i < node.children.length; i++) {
        const varChild = tree.nodes[node.children[i]];
        if (!varChild) continue;
        const varPrefix =
          varChild.color === 'w'
            ? `${varChild.moveNumber}. ${varChild.san}`
            : `${varChild.moveNumber}... ${varChild.san}`;
        const varRest = formatBranch(varChild.id, false);
        parts.push(`(${varPrefix}${varRest ? ' ' + varRest : ''})`);
      }

      const mainRest = formatBranch(mainChild.id, node.children.length > 1);
      if (mainRest) parts.push(mainRest);
    }

    return parts.join(' ');
  };

  return formatBranch(tree.rootId, true).trim();
}
