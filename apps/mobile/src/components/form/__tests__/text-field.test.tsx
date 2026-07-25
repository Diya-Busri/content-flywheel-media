/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import { TextField } from '../text-field';

// F8 (Year 1.5 frontend audit) — no test existed for this component
// before F8. TextField's TextInput had no accessible name at all (an
// input has no text children for a screen reader to read, unlike a
// Pressable wrapping visible Text) — this is the app's dominant shared
// form-input component, used by nearly every form.

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

test('the input is labeled with the field label when there is no error', async () => {
  const view = await render(<TextField label="Display name" value="" onChangeText={() => {}} />);
  expect(view.getByLabelText('Display name')).toBeTruthy();
});

test('the input label includes the error message when one is present', async () => {
  const view = await render(
    <TextField label="Display name" value="" onChangeText={() => {}} error="This needs a title" />
  );
  expect(view.getByLabelText('Display name. This needs a title')).toBeTruthy();
});
