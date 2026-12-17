import { dsaQuestionBank } from './dsaQuestionBank.js';

export const codingPracticeQuestions = [
  {
    id: 'sum-two-integers',
    title: 'Sum Two Integers',
    topic: 'Input / Output',
    difficulty: 'Easy',
    description: 'Read two integers from standard input and print their sum.',
    examples: [{ input: '12 -5', output: '7' }],
  },
  {
    id: 'reverse-a-word',
    title: 'Reverse a Word',
    topic: 'Strings',
    difficulty: 'Easy',
    description: 'Read one word and print its characters in reverse order.',
    examples: [{ input: 'placement', output: 'tnemecalp' }],
  },
  {
    id: 'largest-value',
    title: 'Find the Largest Value',
    topic: 'Arrays',
    difficulty: 'Easy',
    description: 'Read n followed by n integers and print the largest value.',
    examples: [{ input: '5\n-4 12 3 12 0', output: '12' }],
  },
  {
    id: 'character-frequency',
    title: 'Character Frequency',
    topic: 'Hashing',
    difficulty: 'Easy',
    description: 'Read a lowercase word and print each distinct letter with its frequency, ordered alphabetically.',
    examples: [{ input: 'banana', output: 'a 3\nb 1\nn 2' }],
  },
  {
    id: 'first-matching-position',
    title: 'First Matching Position',
    topic: 'Binary Search',
    difficulty: 'Medium',
    description: 'Read n, a target, and a sorted integer array. Print the first index containing the target, or -1 if it is absent.',
    examples: [{ input: '7 4\n1 4 4 4 8 10 12', output: '1' }],
  },
  {
    id: 'maximum-window-total',
    title: 'Maximum Window Total',
    topic: 'Sliding Window',
    difficulty: 'Medium',
    description: 'Read n, a window length k, and n integers. Print the maximum sum among all contiguous windows of length k.',
    examples: [{ input: '6 3\n1 -2 5 3 -1 4', output: '8' }],
  },
];

export const allPracticeQuestions = [...dsaQuestionBank, ...codingPracticeQuestions];

export function findPracticeQuestion(id) {
  return allPracticeQuestions.find((question) => question.id === id) ?? allPracticeQuestions[0];
}
