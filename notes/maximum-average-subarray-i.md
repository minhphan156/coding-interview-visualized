HOW TO UNDERSTAND MOVING WINDOW INDEX


`k` is the window size, and `i` is the right end of that window as it slides one step at a time.

```javascript
for (let i = k; i < nums.length; i++) {
    sum += nums[i] - nums[i - k];
    best = Math.max(best, sum);
}
```

Before this loop, `sum` already holds the first window: indexes `0` through `k - 1`. The loop starts at `i = k` because that is the first index *after* that window.

Each time the loop runs:

- `i` is the new right edge. `nums[i]` is the value that just entered.
- `i - k` is the old left edge. `nums[i - k]` is the value that just left.
- The window is always `k` long: from index `i - k + 1` through `i`.

With `nums = [1, 2, 3, 4, 5]` and `k = 3`:

| `i` | window indexes | values | what changed |
|---|---|---|---|
| (start) | `0..2` | `[1, 2, 3]` | `sum = 6` |
| `3` | `1..3` | `[2, 3, 4]` | add `4`, drop `nums[0]` which is `1` |
| `4` | `2..4` | `[3, 4, 5]` | add `5`, drop `nums[1]` which is `2` |

`k` stays fixed. `i` walks forward, and `i - k` is always the element that falls off the left.