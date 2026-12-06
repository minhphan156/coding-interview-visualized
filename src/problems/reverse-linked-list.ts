import { Tracer, expectIntArray } from "@/lib/viz/tracer";
import type { Problem, Viz } from "@/lib/viz/types";

const code = `# Definition for singly-linked list.
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

class Solution:
    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:
        # Iterative approach
        prev = None
        curr = head
        while curr:
            next_temp = curr.next
            curr.next = prev
            prev = curr
            curr = next_temp
        return prev

    def reverseListRecursive(self, head: Optional[ListNode]) -> Optional[ListNode]:
        # Recursive approach
        if not head or not head.next:
            return head
        new_head = self.reverseListRecursive(head.next)
        head.next.next = head
        head.next = None
        return new_head`;

// Linked list helper functions
function createLinkedList(arr: number[]): ListNode | null {
  if (arr.length === 0) return null;
  const head = new ListNode(arr[0]);
  let current = head;
  for (let i = 1; i < arr.length; i++) {
    current.next = new ListNode(arr[i]);
    current = current.next;
  }
  return head;
}

class ListNode {
  val: number;
  next: ListNode | null;
  constructor(val: number = 0, next: ListNode | null = null) {
    this.val = val;
    this.next = next;
  }
}

type NodeTone = "active" | "muted" | "found";

export const reverseLinkedList: Problem = {
  slug: "reverse-linked-list",
  number: 206,
  title: "Reverse Linked List",
  difficulty: "Easy",
  pattern: "Linked List reversal (iterative or recursive)",
  tags: ["Linked List", "Recursion"],
  description: [
    "Given the head of a singly linked list, reverse the list, and return the reversed list.",
  ],
  constraints: [
    "The number of nodes in the list is the range [0, 5000].",
    "-5000 <= Node.val <= 5000",
  ],
  followUp: "A linked list can be reversed either iteratively or recursively. Could you implement both?",
  keyIdeas: [
    "Iterative: Maintain three pointers (prev, curr, next_temp) and reverse pointers one at a time.",
    "Recursive: Reach the end of the list, then reverse pointers while returning up the call stack.",
    "Iterative uses O(1) space, recursive uses O(n) space for the call stack.",
  ],
  guide: {
    why: {
      intro: "This problem tests understanding of linked list pointer manipulation and recursion. It appears in interviews to evaluate:",
      points: [
        "Can you visualize pointer manipulation in a linked list?",
        "Can you convert an iterative solution to recursive (or vice versa)?",
        "Do you understand the space complexity tradeoff between iteration and recursion?",
      ],
      analogy: "Think of reversing a physical train: iterative is like walking along the train, redirecting each carriage's coupling backward one by one. Recursive is like sending a message to the last carriage to lead the reversal, with each carriage passing the baton while reversing its own coupling. When mutation is acceptable, an activity feed stored as a singly linked chain can reverse its links to traverse and display records in the opposite order.",
    },
    what: {
      summary: "Reverse the direction of all next pointers in a singly linked list so the last node becomes the first.",
      examples: [
        {
          text: "[1,2,3,4,5] → [5,4,3,2,1]",
          note: "Full list reversal",
        },
        {
          text: "[1,2] → [2,1]",
          note: "Two-node list",
        },
        {
          text: "[] → []",
          note: "Empty list returns empty",
        },
      ],
    },
    how: {
      insight: "Key insight: for iterative, walk through the list and reverse each node's next pointer to point backward. For recursive, assume the rest of the list is already reversed, then fix the current node's pointer.",
    },
    pitfalls: [
      "Forgetting to handle the empty list (head is null).",
      "Creating a cycle by not setting the original head's next to null in recursive version.",
      "Losing the rest of the list by overwriting next before storing it in iterative version.",
      "Returning curr instead of prev in iterative (prev is the new head when curr becomes null).",
      "Missing the base case in recursive (head or head.next being null).",
    ],
  },
  complexity: { time: "O(n)", space: "O(1) iterative, O(n) recursive (call stack)" },
  language: "python",
  code,
  inputs: [
    { name: "head", label: "head", type: "json", placeholder: "[1,2,3,4,5]" },
    { name: "traceType", label: "trace type", type: "json", placeholder: "\"iterative\"" },
  ],
  presets: [
    { label: "Example 1 (iterative)", values: { head: "[1,2,3,4,5]", traceType: "\"iterative\"" } },
    { label: "Example 2 (iterative)", values: { head: "[1,2]", traceType: "\"iterative\"" } },
    { label: "Example 3 (empty)", values: { head: "[]", traceType: "\"iterative\"" } },
    { label: "Single node", values: { head: "[42]", traceType: "\"iterative\"" } },
    { label: "Example 1 (recursive)", values: { head: "[1,2,3,4,5]", traceType: "\"recursive\"" } },
    { label: "Example 2 (recursive)", values: { head: "[1,2]", traceType: "\"recursive\"" } },
  ],
  trace(input) {
    const headArray = expectIntArray(input.head, "head", 40);
    
    const t = new Tracer();
    
    // Create linked list from input
    const head = createLinkedList(headArray);
    
    // Helper to create array visualization
    const snapshot = (
      opts: { 
        activeNode?: number; 
        allNodes?: { index: number; tone: NodeTone }[] 
      } = {}
    ): Viz[] => {
      const nodes: { index: number; value: number; tone: NodeTone }[] = [];
      let current: ListNode | null = head;
      let idx = 0;
      while (current) {
        let tone: NodeTone = "muted";
        if (opts.activeNode === idx) tone = "active";
        else if (opts.allNodes) {
          const node = opts.allNodes.find(n => n.index === idx);
          if (node) tone = node.tone;
        }
        nodes.push({ index: idx, value: current.val, tone });
        current = current.next;
        idx++;
      }
      
      return [
        {
          kind: "array",
          id: "linkedlist",
          label: "linked list (values)",
          values: nodes.map(n => n.value),
          pointers: nodes.map(n => ({ 
            name: `node[${n.index}]`, 
            index: n.index, 
            tone: n.tone 
          })),
          tones: Object.fromEntries(nodes.map(n => [String(n.index), n.tone])),
        },
      ];
    };
    
    const traceType = typeof input.traceType === "string" ? input.traceType : "iterative";
    
    // Iterative trace
    if (headArray.length === 0) {
      t.step(1, "The list is empty, return null.", snapshot(), true);
      return t.frames;
    }
    
    if (traceType === "iterative") {
      // Iterative approach
      t.step(1, "Start iterative reversal with prev = None, curr = head.", snapshot({ allNodes: [{ index: 0, tone: "active" }] }));
      
      let prev: ListNode | null = null;
      let curr: ListNode | null = head;
      let iteration = 0;
      
      while (curr) {
        const currIdx = 0; // We always show node[0] as curr since it moves
        
        const nextTemp = curr.next;
        
        // Show current state
        t.step(2, `Iteration ${iteration}: curr points to node with value ${curr.val}, next is ${nextTemp ? `node[${currIdx + 1}]` : "null"}.`, 
          snapshot({ allNodes: [{ index: currIdx, tone: "active" }] }));
        
        // Reverse the pointer
        curr.next = prev;
        
        // Move prev and curr forward
        prev = curr;
        curr = nextTemp;
        iteration++;
        
        if (curr) {
          t.step(3, `Reversed pointer. Now prev = node[${currIdx}] (value ${prev.val}), curr moves to next node.`,
            snapshot({ allNodes: [{ index: currIdx, tone: "active" }] }));
        } else {
          t.step(3, `Reversed final pointer. curr is now null, prev is the new head (value ${prev.val}).`,
            snapshot({ allNodes: [{ index: currIdx, tone: "active" }] }));
        }
      }
      
      t.step(4, "Return prev as the new head of the reversed list.", snapshot({ allNodes: [{ index: headArray.length - 1, tone: "found" }] }), true);
    } else {
      // Recursive trace
      t.step(1, "Start recursive reversal with head pointing to node with value " + headArray[0] + ".", snapshot({ allNodes: [{ index: 0, tone: "active" }] }));
      
      const recurse = (node: ListNode | null, depth: number): void => {
        if (!node) return;
        
        if (!node.next) {
          t.step(1 + depth, "Base case: reached last node (value " + node.val + "). Return it as new head.", 
            snapshot({ allNodes: [{ index: 0, tone: "found" }] }));
          return;
        }
        
        t.step(2 + depth, "Recursive call: reversing sublist starting at node with value " + node.val + ".", 
          snapshot({ allNodes: [{ index: 0, tone: "active" }] }));
        recurse(node.next, depth + 2);
        
        t.step(3 + depth, "Unwinding: reversing pointer for node with value " + node.val + ".", 
          snapshot({ allNodes: [{ index: 0, tone: "active" }] }));
        node.next.next = node;
        node.next = null;
      };
      
      recurse(head, 0);
      
      t.step(100, "Recursive reversal complete. Return the new head.", snapshot({ allNodes: [{ index: headArray.length - 1, tone: "found" }] }), true);
    }
    
    return t.frames;
  },
};
