function copyRandomList(head: Node | null): Node | null {
  const copies = new Map<Node | null, Node | null>([[null, null]]);
  for (let node = head; node; node = node.next) copies.set(node, new Node(node.val));
  for (let node = head; node; node = node.next) {
    const copy = copies.get(node)!;
    copy.next = copies.get(node.next)!;
    copy.random = copies.get(node.random)!;
  }
  return copies.get(head)!;
}
