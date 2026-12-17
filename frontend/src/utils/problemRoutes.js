export function dsaProblemPath(problemId) {
  return `/dsa-tracker/${encodeURIComponent(problemId)}`;
}

export function codingPracticePath(questionId) {
  return `/coding-practice?question=${encodeURIComponent(questionId)}`;
}
