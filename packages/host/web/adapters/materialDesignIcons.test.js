jest.mock(
  '@react-native-vector-icons/material-design-icons/fonts/MaterialDesignIcons.ttf',
  () => 'assets/MaterialDesignIcons.test.ttf',
);

import {registerMaterialDesignIconsFont} from './materialDesignIcons';

describe('browser Material Design Icons font', () => {
  it('registers the emitted font using the family requested by native icon components', () => {
    const style = {};
    const documentRef = {
      createElement: jest.fn(() => style),
      getElementById: jest.fn(() => null),
      head: {appendChild: jest.fn()},
    };

    registerMaterialDesignIconsFont(documentRef);

    expect(style.id).toBe('field-fussion-material-design-icons');
    expect(style.textContent).toContain("font-family: 'MaterialDesignIcons'");
    expect(style.textContent).toContain('assets/MaterialDesignIcons.test.ttf');
    expect(documentRef.head.appendChild).toHaveBeenCalledWith(style);
  });

  it('does not inject the icon font style twice', () => {
    const documentRef = {
      createElement: jest.fn(),
      getElementById: jest.fn(() => ({})),
      head: {appendChild: jest.fn()},
    };

    registerMaterialDesignIconsFont(documentRef);

    expect(documentRef.createElement).not.toHaveBeenCalled();
  });
});
