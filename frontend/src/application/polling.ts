/**
 * `refetchOnWindowFocus` for a query polled every `intervalMs`. While a page
 * is hidden its interval skips its turns, so on coming back the next poll
 * could be up to a whole interval away. This polls at once if a turn was
 * missed — the last attempt is at least `intervalMs` old — and otherwise
 * leaves it to the interval, so a quick switch away and back costs nothing.
 * After the poll the interval starts over from it.
 */
export function refetchWhenOverdue(intervalMs: number) {
  return (query: { state: { dataUpdatedAt: number; errorUpdatedAt: number } }): boolean => {
    const { dataUpdatedAt, errorUpdatedAt } = query.state;
    return Date.now() - Math.max(dataUpdatedAt, errorUpdatedAt) >= intervalMs;
  };
}
