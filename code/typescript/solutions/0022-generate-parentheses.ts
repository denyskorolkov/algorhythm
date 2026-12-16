function generateParentheses(n: number): string[] {
  const result: string[] = [], path: string[] = [];

  function explore(opened: number, closed: number): void {
    if (closed === n) {
      result.push(path.join(""));
      return;
    }
    if (opened < n) {
      path.push("(");
      explore(opened + 1, closed);
      path.pop();
    }
    if (closed < opened) {
      path.push(")");
      explore(opened, closed + 1);
      path.pop();
    }
  }

  explore(0, 0);
  return result;
}
