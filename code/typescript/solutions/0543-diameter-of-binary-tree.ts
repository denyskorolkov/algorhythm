function diameterOfBinaryTree(root: TreeNode | null): number {
  let best = 0;

  function depth(node: TreeNode | null): number {
    if (!node) return 0;
    const left = depth(node.left), right = depth(node.right);
    best = Math.max(best, left + right);
    return 1 + Math.max(left, right);
  }

  depth(root);
  return best;
}
