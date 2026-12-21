import {Alert} from './alert';

const originalWindow = globalThis.window;

beforeEach(() => {
  globalThis.window = {
    alert: jest.fn(),
    confirm: jest.fn(),
  };
});

afterEach(() => {
  if (originalWindow) {
    globalThis.window = originalWindow;
  } else {
    delete globalThis.window;
  }
});

test('shows single-action alerts and invokes their action', () => {
  const onPress = jest.fn();

  Alert.alert('Profile saved', 'Changes are ready.', [{text: 'OK', onPress}]);

  expect(globalThis.window.alert).toHaveBeenCalledWith(
    'Profile saved\n\nChanges are ready.',
  );
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('runs the destructive action only after browser confirmation', () => {
  const onCancel = jest.fn();
  const onDelete = jest.fn();
  globalThis.window.confirm.mockReturnValue(true);

  Alert.alert('Delete this farm?', 'This cannot be undone.', [
    {text: 'Cancel', style: 'cancel', onPress: onCancel},
    {text: 'Delete', style: 'destructive', onPress: onDelete},
  ]);

  expect(globalThis.window.confirm).toHaveBeenCalledWith(
    'Delete this farm?\n\nThis cannot be undone.',
  );
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(onCancel).not.toHaveBeenCalled();
});

test('runs the cancel action when browser confirmation is declined', () => {
  const onCancel = jest.fn();
  const onDelete = jest.fn();
  globalThis.window.confirm.mockReturnValue(false);

  Alert.alert('Delete this farm?', 'This cannot be undone.', [
    {text: 'Cancel', style: 'cancel', onPress: onCancel},
    {text: 'Delete', style: 'destructive', onPress: onDelete},
  ]);

  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onDelete).not.toHaveBeenCalled();
});
