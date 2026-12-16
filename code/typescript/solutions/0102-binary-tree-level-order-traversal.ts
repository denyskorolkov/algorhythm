function levelOrder(root: TreeNode | null): number[][] {
  const levels: number[][] = [];
  let layer = root ? [root] : [];
  while (layer.length) {
    levels.push(layer.map((node) => node.val));
    const next: TreeNode[] = [];
    for (const { left, right } of layer) {
      if (left) next.push(left);
      if (right) next.push(right);
    }
    layer = next;
  }
  return levels;
}
