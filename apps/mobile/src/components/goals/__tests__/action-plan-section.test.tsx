/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

import { ActionPlanSection } from '../action-plan-section';

const PLAN = {
  plan_id: 'plan-1',
  status: 'active' as const,
  generated_for_stage: 'building' as const,
  template_version: 1,
  generated_at: 't0',
};

const ITEM_1 = {
  id: 'item-1',
  position: 1,
  step_slug: 'first_step',
  title: 'Do the first thing',
  description: 'Some detail',
  is_complete: false,
  completed_at: null,
};

const ITEM_2 = {
  id: 'item-2',
  position: 2,
  step_slug: 'second_step',
  title: 'Do the second thing',
  description: null,
  is_complete: true,
  completed_at: 't1',
};

function noopProps() {
  return {
    isLoading: false,
    isGenerating: false,
    error: null,
    isStale: false,
    onGenerate: jest.fn(),
    onRetry: jest.fn(),
    onToggleItem: jest.fn(),
  };
}

test('renders a skeleton (not null) on the first load, with no plan yet', async () => {
  const view = await render(
    <ActionPlanSection plan={null} items={[]} {...noopProps()} isLoading={true} />
  );
  expect(view.queryByText('Generate plan')).toBeNull();
  expect(view.toJSON()).not.toBeNull();
});

test('renders an inline failure state with a retry action on error', async () => {
  const onRetry = jest.fn();
  const view = await render(
    <ActionPlanSection plan={null} items={[]} {...noopProps()} error="boom" onRetry={onRetry} />
  );
  expect(view.getByText("Couldn't load your action plan.")).toBeTruthy();
  await fireEvent.press(view.getByText('Retry'));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('renders an empty state with a Generate button when there is no plan', async () => {
  const onGenerate = jest.fn();
  const view = await render(
    <ActionPlanSection plan={null} items={[]} {...noopProps()} onGenerate={onGenerate} />
  );
  await fireEvent.press(view.getByText('Generate plan'));
  expect(onGenerate).toHaveBeenCalledTimes(1);
});

test('the Generate button is disabled/busy (not showing the label) while generating', async () => {
  const view = await render(
    <ActionPlanSection plan={null} items={[]} {...noopProps()} isGenerating={true} />
  );
  expect(view.queryByText('Generate plan')).toBeNull();
  const button = view.getByRole('button');
  expect(button.props.accessibilityState.disabled).toBe(true);
  expect(button.props.accessibilityState.busy).toBe(true);
});

test('renders the progress summary and both items when a plan is loaded', async () => {
  const view = await render(
    <ActionPlanSection plan={PLAN} items={[ITEM_1, ITEM_2]} {...noopProps()} />
  );
  expect(view.getByText('1 of 2 complete')).toBeTruthy();
  expect(view.getByText('Do the first thing')).toBeTruthy();
  expect(view.getByText('Some detail')).toBeTruthy();
  expect(view.getByText('Do the second thing')).toBeTruthy();
});

test('tapping an item invokes onToggleItem with its id', async () => {
  const onToggleItem = jest.fn();
  const view = await render(
    <ActionPlanSection plan={PLAN} items={[ITEM_1, ITEM_2]} {...noopProps()} onToggleItem={onToggleItem} />
  );
  await fireEvent.press(view.getByText('Do the first thing'));
  expect(onToggleItem).toHaveBeenCalledWith('item-1');
});

test('a completed item is marked checked for accessibility', async () => {
  const view = await render(
    <ActionPlanSection plan={PLAN} items={[ITEM_1, ITEM_2]} {...noopProps()} />
  );
  const checkboxes = view.getAllByRole('checkbox');
  expect(checkboxes[0].props.accessibilityState.checked).toBe(false);
  expect(checkboxes[1].props.accessibilityState.checked).toBe(true);
});

test('renders a stale banner with a Regenerate action when isStale is true, and no duplicate regenerate row', async () => {
  const onGenerate = jest.fn();
  const view = await render(
    <ActionPlanSection plan={PLAN} items={[ITEM_1, ITEM_2]} {...noopProps()} isStale={true} onGenerate={onGenerate} />
  );
  expect(view.getByText(/earlier stage or template/)).toBeTruthy();
  await fireEvent.press(view.getByText('Regenerate'));
  expect(onGenerate).toHaveBeenCalledTimes(1);
  expect(view.queryByText('Regenerate plan')).toBeNull();
});

test('renders a bottom "Regenerate plan" link when the plan is not stale', async () => {
  const onGenerate = jest.fn();
  const view = await render(
    <ActionPlanSection plan={PLAN} items={[ITEM_1, ITEM_2]} {...noopProps()} isStale={false} onGenerate={onGenerate} />
  );
  await fireEvent.press(view.getByText('Regenerate plan'));
  expect(onGenerate).toHaveBeenCalledTimes(1);
});
