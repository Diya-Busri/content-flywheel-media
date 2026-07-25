/// <reference types="jest" />
import * as ImagePicker from 'expo-image-picker';

import { pickPostImage } from '../use-create-post';

// F3 (Year 1.5 frontend audit) — pickPostImage's discriminated result
// (selected/canceled/permission_denied/error), which fixed a real gap:
// before this, permission-denied and a genuine picker error were both
// silently collapsed into `null`, indistinguishable from a plain cancel.

jest.mock('expo-image-picker');

const mockImagePicker = jest.mocked(ImagePicker);

beforeEach(() => {
  jest.clearAllMocks();
});

test('returns a selected result with the picked image on success', async () => {
  mockImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
    expires: 'never',
    status: ImagePicker.PermissionStatus.GRANTED,
  });
  mockImagePicker.launchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///photo.jpg', width: 800, height: 600 } as ImagePicker.ImagePickerAsset],
  });

  const result = await pickPostImage();
  expect(result).toEqual({
    status: 'selected',
    image: { uri: 'file:///photo.jpg', width: 800, height: 600, extension: 'jpg' },
  });
});

test('returns canceled when the user backs out of the picker', async () => {
  mockImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
    expires: 'never',
    status: ImagePicker.PermissionStatus.GRANTED,
  });
  mockImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });

  const result = await pickPostImage();
  expect(result).toEqual({ status: 'canceled' });
});

test('returns permission_denied with canAskAgain when the library permission is refused', async () => {
  mockImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: true,
    expires: 'never',
    status: ImagePicker.PermissionStatus.DENIED,
  });

  const result = await pickPostImage();
  expect(result).toEqual({ status: 'permission_denied', canAskAgain: true });
  expect(mockImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
});

test('returns an error result if the picker itself throws', async () => {
  mockImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
    expires: 'never',
    status: ImagePicker.PermissionStatus.GRANTED,
  });
  mockImagePicker.launchImageLibraryAsync.mockRejectedValue(new Error('native module crashed'));

  const result = await pickPostImage();
  expect(result).toEqual({ status: 'error', error: 'native module crashed' });
});
