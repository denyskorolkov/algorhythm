function isPalindrome(s: string): boolean {
  const counts = (char: string) => /[a-z0-9]/i.test(char);
  let left = 0, right = s.length - 1;
  while (left < right) {
    if (!counts(s[left])) left++;
    else if (!counts(s[right])) right--;
    else if (s[left++].toLowerCase() !== s[right--].toLowerCase()) return false;
  }
  return true;
}
