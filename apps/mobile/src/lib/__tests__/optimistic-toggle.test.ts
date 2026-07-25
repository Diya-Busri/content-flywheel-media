/// <reference types="jest" />
import { applyOptimisticToggle } from '../optimistic-toggle';

test('applies the flipped value immediately, then confirms it on success', async () => {
  const applied: boolean[] = [];
  const result = await applyOptimisticToggle({
    currentValue: false,
    applyOptimistic: (next) => applied.push(next),
    mutate: async (next) => {
      expect(next).toBe(true);
      return { ok: true };
    },
  });
  expect(applied).toEqual([true]);
  expect(result).toEqual({ ok: true });
});

test('rolls back to the original value on failure', async () => {
  const applied: boolean[] = [];
  const result = await applyOptimisticToggle({
    currentValue: true,
    applyOptimistic: (next) => applied.push(next),
    mutate: async () => ({ ok: false, error: 'rejected' }),
  });
  expect(applied).toEqual([false, true]);
  expect(result).toEqual({ ok: false, error: 'rejected' });
});

test('calls mutate with the flipped value, not the current one', async () => {
  const mutate = jest.fn(async (next: boolean) => ({ ok: true as const, next }));
  await applyOptimisticToggle({
    currentValue: true,
    applyOptimistic: () => {},
    mutate: mutate as unknown as (next: boolean) => Promise<{ ok: true } | { ok: false; error: string }>,
  });
  expect(mutate).toHaveBeenCalledWith(false);
});
