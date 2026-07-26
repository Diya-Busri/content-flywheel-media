import { forwardRef } from 'react';
import { type TextInput as TextInputType, type TextInputProps } from 'react-native';

import { Input } from '@/components/input';

type TextFieldProps = TextInputProps & {
  label: string;
  error?: string;
};

/**
 * TextField — the standard labelled text input. Its public API is unchanged
 * (label required, optional error, all TextInputProps, forwardRef), but it now
 * delegates to the shared Input primitive so every text field in the app draws
 * its shell, error, focus and accessibility behaviour from one place. See
 * components/input.tsx.
 */
export const TextField = forwardRef<TextInputType, TextFieldProps>(function TextField(props, ref) {
  return <Input ref={ref} {...props} />;
});
