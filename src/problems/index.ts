import type { Problem } from "@/lib/viz/types";
import { containerWithMostWater } from "./container-with-most-water";
import { countingBits } from "./counting-bits";
import { findTheHighestAltitude } from "./find-the-highest-altitude";
import { guessNumberHigherOrLower } from "./guess-number-higher-or-lower";
import { greatestCommonDivisorOfStrings } from "./greatest-common-divisor-of-strings";
import { keysAndRooms } from "./keys-and-rooms";
import { maximumAverageSubarrayI } from "./maximum-average-subarray-i";
import { maximumDepthOfBinaryTree } from "./maximum-depth-of-binary-tree";
import { mergeStringsAlternately } from "./merge-strings-alternately";
import { moveZeroes } from "./move-zeroes";
import { nThTribonacciNumber } from "./n-th-tribonacci-number";
import { numberOfIslands } from "./number-of-islands";
import { numberOfRecentCalls } from "./number-of-recent-calls";
import { rateLimiter } from "./rate-limiter";
import { removingStarsFromAString } from "./removing-stars-from-a-string";
import { reverseLinkedList } from "./reverse-linked-list";
import { reverseWordsInAString } from "./reverse-words-in-a-string";
import { searchInABinarySearchTree } from "./search-in-a-binary-search-tree";
import { twoSum } from "./two-sum";
import { validParentheses } from "./valid-parentheses";

export const problems: Problem[] = [
  twoSum,
  containerWithMostWater,
  validParentheses,
  numberOfIslands,
  numberOfRecentCalls,
  mergeStringsAlternately,
  moveZeroes,
  maximumAverageSubarrayI,
  maximumDepthOfBinaryTree,
  findTheHighestAltitude,
  rateLimiter,
  reverseLinkedList,
  reverseWordsInAString,
  searchInABinarySearchTree,
  removingStarsFromAString,
  guessNumberHigherOrLower,
  keysAndRooms,
  countingBits,
  nThTribonacciNumber,
  greatestCommonDivisorOfStrings,
].sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity));

export function getProblem(slug: string): Problem | undefined {
  return problems.find((p) => p.slug === slug);
}

export function problemHeading(problem: Problem): string {
  return problem.number !== undefined ? `${problem.number}. ${problem.title}` : problem.title;
}
