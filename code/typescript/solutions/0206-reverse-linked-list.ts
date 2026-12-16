function reverseList(head: ListNode | null): ListNode | null {
  let before: ListNode | null = null;
  while (head) {
    const next = head.next;
    head.next = before;
    before = head;
    head = next;
  }
  return before;
}
